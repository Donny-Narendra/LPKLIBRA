---
phase: 3
plan: 2
wave: 2
depends_on:
  - "3.1"
files_modified:
  - functions/api/admin/contents.js
  - functions/api/admin/contents/[id].js
  - functions/api/admin/publish.js
  - functions/api/public/content.js
autonomous: true
user_setup: []

must_haves:
  truths:
    - "Admin dapat membuat, melihat (pagination <= 20), mengubah (patch-only diff 0-Write jika tanpa ubahan), dan menghapus item konten publik di tabel public_contents (blog, kreasi_alumni, custom_project, kit_robotika, promo)"
    - "Menambah, mengubah, atau menghapus draf (termasuk mengubah status draf/terbit di D1) TIDAK menyegarkan Edge Cache publik sebelum Admin menekan tombol Publikasikan ke Website"
    - "POST /api/admin/publish (RBAC admin) menaikkan global_summary.public_publish_version, mengambil baris status='terbit', dan menyegarkan payload JSON di Cloudflare Edge Cache"
    - "GET /api/public/content (publik tanpa login) 100% dilayani dari Cloudflare Edge Cache dengan 0 Read D1 pada setiap kunjungan (bahkan saat cache dingin tidak melakukan query D1)"
  artifacts:
    - "functions/api/admin/contents.js exists"
    - "functions/api/admin/contents/[id].js exists"
    - "functions/api/admin/publish.js exists"
    - "functions/api/public/content.js exists"
  key_links:
    - "functions/api/admin/publish.js writes snapshot via putEdgeJsonCache('public', 'contents_v1', ...) and updates global_summary.public_publish_version"
    - "functions/api/public/content.js reads exclusively via getEdgeJsonCache('public', 'contents_v1') with 0 D1 reads"
---

# Plan 3.2: API Manajemen Konten Publik (Draf Terisolasi) & Publikasi Edge Cache

<objective>
Membangun API CRUD draf konten publik di panel Admin (untuk `blog`, `kreasi_alumni`, `custom_project`, `kit_robotika`, dan `promo`), endpoint **"Publikasikan ke Website"** (`POST /api/admin/publish`), serta endpoint publik `GET /api/public/content` yang murni membaca Cloudflare Edge Cache (**0 Read D1**).

Purpose: Menjaga disiplin SPEC.md bahwa perubahan draf pemasaran tidak menyentuh situs publik maupun membebani D1 pada kunjungan pengunjung harian.
Output: 4 Cloudflare Pages Functions di `functions/api/admin/` dan `functions/api/public/`.
</objective>

<context>
Load for context:
- `.gsd/SPEC.md` (Bagian 2, 4, 5.5, 6)
- `migrations/0001_init_schema.sql` (tabel `public_contents` & `global_summary`)
- `functions/_lib/edgeCache.js`
- `functions/_lib/edgeVersion.js`
- `functions/_lib/d1Metrics.js`
- `functions/_lib/auth.js`
</context>

<tasks>

<task type="auto">
  <name>Task 1: Endpoint CRUD Draf Konten Publik (/api/admin/contents & /api/admin/contents/[id])</name>
  <files>
    functions/api/admin/contents.js
    functions/api/admin/contents/[id].js
  </files>
  <action>
    1. Buat `functions/api/admin/contents.js` (`onRequestGet`, `onRequestPost`):
       - Guard RBAC: `requireAuth(request, env, ['admin'])`.
       - Enum validasi ketat sesuai CHECK constraint `public_contents`:
         - `ALLOWED_TYPES = ['blog', 'kreasi_alumni', 'custom_project', 'kit_robotika', 'promo']`
         - `ALLOWED_TRACKS = ['perkantoran', 'bisnis_erp', 'robotika']` (atau `null`/kosong)
         - `ALLOWED_STATUS = ['draf', 'terbit']`
       - Helper validasi `image_url`: izinkan string kosong `''`, path relatif berawalan `/` (tapi bukan `//`), atau URL `http://`/`https://`. TOLAK `data:`, `javascript:`, atau string > 500 karakter (dilarang menyimpan gambar biner/base64 di D1!).
       - **`onRequestGet`:**
         - Filter opsional `content_type`, `status`, pagination `page` + `limit` hard-cap `<= 20`.
         - Query: `SELECT id, content_type, slug, track_code, title, summary, body, image_url, status, row_version, updated_at FROM public_contents ... ORDER BY updated_at DESC LIMIT ? OFFSET ?`.
         - Return `200` `{ contents, page, limit }` dengan `d1Metrics: d1`.
       - **`onRequestPost`:**
         - Normalisasi `slug` ke kebab-case huruf kecil (`[a-z0-9-]`); jika kosong, turunkan dari `title`.
         - Default `status = 'draf'` (bila client mengirim `terbit`, tetap diperbolehkan tersimpan di D1 namun **DILARANG** memanggil `putEdgeJsonCache` atau menaikkan `public_publish_version`!).
         - Cek duplikasi `(content_type, slug)` via `SELECT id FROM public_contents WHERE content_type = ? AND slug = ? LIMIT 1`; jika sudah ada, return `409 Conflict`.
         - `INSERT INTO public_contents (...) VALUES (..., 1, ?)`.
         - Return `201` `{ content: createdRow }` dengan `d1Metrics: d1`.
    2. Buat `functions/api/admin/contents/[id].js` (`onRequestPatch`, `onRequestDelete`):
       - Guard RBAC: `requireAuth(request, env, ['admin'])`.
       - **`onRequestPatch` (Patch-Only Write):**
         - Ambil baris eksisting via `WHERE id = ? LIMIT 1`. Jika tidak ada, return `404`.
         - Validasi field yang dikirim (`content_type`, `slug`, `track_code`, `title`, `summary`, `body`, `image_url`, `status`).
         - Bandingkan setiap field terhadap baris eksisting. Jika **tidak ada satu pun field berubah**, kembalikan `200` `{ content: current, unchanged: true, writes: 0 }` (0 Write D1!).
         - Jika `content_type` atau `slug` berubah, cek tidak bentrok dengan baris lain (`id != ?`).
         - `UPDATE public_contents SET ..., row_version = row_version + 1, updated_at = ? WHERE id = ?`.
         - **JANGAN** menyentuh `edgeCache` atau `global_summary.public_publish_version`! Return `200` `{ content: updatedRow, unchanged: false, writes: 1 }`.
       - **`onRequestDelete`:**
         - `DELETE FROM public_contents WHERE id = ?`. Jika `changes === 0`, return `404`.
         - **JANGAN** menyentuh `edgeCache`! Return `200` `{ deleted: true, id }`.

    AVOID: Memanggil `putEdgeJsonCache` di `POST`/`PATCH`/`DELETE` konten (melanggar isolasi draf), menyimpan base64/data-URI gambar di `image_url`, atau mengizinkan `limit > 20`.
  </action>
  <verify>
    node --check functions/api/admin/contents.js; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; node --check "functions/api/admin/contents/[id].js"; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; $hit = Select-String -LiteralPath "functions/api/admin/contents.js", "functions/api/admin/contents/[id].js" -Pattern "putEdgeJsonCache"; if ($hit) { $hit; exit 1 } else { Write-Output "DRAFT_ISOLATION_OK" }
  </verify>
  <done>
    Kedua endpoint lolos `node --check` dan grep memastikan tidak ada panggilan `putEdgeJsonCache` di endpoint draf (`DRAFT_ISOLATION_OK`).
  </done>
</task>

<task type="auto">
  <name>Task 2: Endpoint Tombol "Publikasikan ke Website" (POST /api/admin/publish)</name>
  <files>
    functions/api/admin/publish.js
  </files>
  <action>
    Buat `functions/api/admin/publish.js` (`onRequestPost`):
    1. Guard RBAC: `requireAuth(request, env, ['admin'])`.
    2. Ambil seluruh konten berstatus `'terbit'` (maks. 100 baris agar konsumsi kuota terkendali):
       ```sql
       SELECT id, content_type, slug, track_code, title, summary, body, image_url, status, row_version, updated_at
       FROM public_contents
       WHERE status = 'terbit'
       ORDER BY updated_at DESC
       LIMIT 100
       ```
    3. Kelompokkan ke objek terstruktur:
       `items = { blog: [], kreasi_alumni: [], custom_project: [], kit_robotika: [], promo: [] }`
       (Buang kolom internal yang tidak perlu jika diinginkan, tapi pertahankan `id, content_type, slug, track_code, title, summary, body, image_url, updated_at`).
    4. Baca versi publikasi saat ini dari `global_summary` (`SELECT public_publish_version FROM global_summary WHERE key = 'singleton' LIMIT 1`), hitung `nextVersion = (Number(current?.public_publish_version) || 1) + 1`, lalu perbarui:
       ```sql
       UPDATE global_summary
       SET public_publish_version = ?, updated_at = ?
       WHERE key = 'singleton'
       ```
    5. Susun snapshot publik:
       ```js
       const snapshot = {
         published: true,
         publish_version: nextVersion,
         published_at: now,
         items,
       };
       ```
    6. Simpan snapshot ke Cloudflare Edge Cache: `await putEdgeJsonCache('public', 'contents_v1', snapshot, { ttlSeconds: 86400 })`.
    7. Sinkronkan Penanda Versi Edge publik: `await setEdgeVersion('public', 'content', nextVersion)`.
    8. Kembalikan `200` dengan `{ publish_version: nextVersion, published_at: now, counts: { blog, kreasi_alumni, custom_project, kit_robotika, promo, total }, cache_key: 'public:contents_v1' }` dan `d1Metrics: d1`.

    AVOID: Memasukkan baris berstatus `'draf'` ke snapshot publik atau melakukan `COUNT(*)` tambahan.
    USE: Query tunggal `WHERE status = 'terbit' LIMIT 100` dan hitung `counts` dari array hasil di memori.
  </action>
  <verify>
    node --check functions/api/admin/publish.js; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; Select-String -Path functions/api/admin/publish.js -Pattern "WHERE status = 'terbit'|public_publish_version|putEdgeJsonCache|setEdgeVersion"
  </verify>
  <done>
    `functions/api/admin/publish.js` lolos `node --check`, memfilter ketat `status = 'terbit'`, menaikkan `public_publish_version`, dan menyegarkan Edge Cache publik.
  </done>
</task>

<task type="auto">
  <name>Task 3: Endpoint Publik Konten Edge Cache 0-Read D1 (GET /api/public/content)</name>
  <files>
    functions/api/public/content.js
  </files>
  <action>
    Buat `functions/api/public/content.js` (`onRequestGet`):
    1. Endpoint PUBLIK (tanpa `requireAuth`), **STRICTLY 0 Read D1** — bahkan **tidak boleh** mengimpor `createD1Tracker` atau mengakses `env.DB`!
    2. Panggil `const cached = await getEdgeJsonCache('public', 'contents_v1')`.
    3. Jika HIT (`cached?.data`):
       - Kembalikan `200` `cached.data` dengan header:
         - `Cache-Control: public, max-age=300, s-maxage=86400, stale-while-revalidate=600`
         - `X-Edge-Cache: HIT`
         - `X-D1-Reads: 0`
         - `X-D1-Writes: 0`
    4. Jika MISS:
       - Kembalikan `200`:
         ```json
         {
           "published": false,
           "publish_version": 0,
           "published_at": null,
           "items": {
             "blog": [],
             "kreasi_alumni": [],
             "custom_project": [],
             "kit_robotika": [],
             "promo": []
           }
         }
         ```
         dengan header:
         - `Cache-Control: public, max-age=60`
         - `X-Edge-Cache: MISS`
         - `X-D1-Reads: 0`
         - `X-D1-Writes: 0`
       - Catatan: Di sisi browser (`src/lib/publicContent.js`), `published: false` otomatis tetap menampilkan konten statis default Fase 1 tanpa beban D1 sedikit pun.

    AVOID: Melakukan fallback query ke `env.DB` saat cache MISS karena akan memicu lonjakan Read D1 dari bot/crawler pada halaman publik.
  </action>
  <verify>
    node --check functions/api/public/content.js; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; $dbHit = Select-String -Path functions/api/public/content.js -Pattern "env\.DB|createD1Tracker"; if ($dbHit) { $dbHit; exit 1 } else { Write-Output "PUBLIC_CONTENT_ZERO_D1_OK" }
  </verify>
  <done>
    `functions/api/public/content.js` lolos `node --check` dan terbukti secara statis tidak memiliki referensi ke `env.DB` maupun `createD1Tracker` (`PUBLIC_CONTENT_ZERO_D1_OK`).
  </done>
</task>

</tasks>

<verification>
After all tasks complete, verify:
- [ ] Seluruh 4 file API lolos `node --check`
- [ ] `POST/PATCH/DELETE` draf konten tidak menyegarkan Edge Cache publik
- [ ] `POST /api/admin/publish` menaikkan `public_publish_version` dan menyegarkan `public:contents_v1` di Edge Cache
- [ ] `GET /api/public/content` 0 referensi ke `env.DB` (selalu 0 Read D1)
</verification>

<success_criteria>
- [ ] Semua 3 task terverifikasi
- [ ] Must-haves terkonfirmasi dan siap diintegrasikan di Plan 3.4 & 3.5
</success_criteria>
