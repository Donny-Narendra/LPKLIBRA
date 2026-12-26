---
phase: 3
plan: 1
wave: 1
depends_on: []
files_modified:
  - functions/_lib/edgeCache.js
  - functions/api/admin/classes/[id]/enrollments.js
  - functions/api/admin/certificates.js
  - functions/api/certificates/verify.js
autonomous: true
user_setup: []

must_haves:
  truths:
    - "Helper Edge Cache mendukung get/put/delete via caches.default dan fallback Map in-memory dengan penghormatan TTL (tanpa R2 dan tanpa tabel D1 tambahan)"
    - "GET /api/admin/classes/:id/enrollments (RBAC admin) memuat maks. 8 siswa dalam satu kelas beserta completion_status dan status kepemilikan sertifikat untuk kelas tersebut"
    - "POST /api/admin/certificates (RBAC admin) menerbitkan sertifikat massal dalam 1 DB.batch berisi program_snapshot_json paten, menaikkan global_summary.issued_certs_count secara atomik, menjaga idempotensi duplikat siswa+kelas, dan menaikkan Edge Version siswa agar delta sync menangkap sertifikat baru"
    - "GET /api/certificates/verify?cert_number=... (publik tanpa login) memakai indeks unik idx_certificates_cert_number untuk tepat 1 Read D1 tanpa JOIN pada pengecekan pertama (X-Edge-Cache: MISS), lalu membungkus respons sertifikat valid dengan Cloudflare Edge Cache sehingga pengecekan ulang menghasilkan 0 Read D1 (X-Edge-Cache: HIT)"
  artifacts:
    - "functions/_lib/edgeCache.js exists"
    - "functions/api/admin/classes/[id]/enrollments.js exports onRequestGet and onRequestPost"
    - "functions/api/admin/certificates.js exports onRequestGet and onRequestPost"
    - "functions/api/certificates/verify.js exports onRequestGet"
  key_links:
    - "functions/api/certificates/verify.js reads/writes functions/_lib/edgeCache.js and queries certificates via idx_certificates_cert_number"
    - "functions/api/admin/certificates.js uses createD1Tracker, getEdgeVersion/bumpEdgeVersion, and updates global_summary.issued_certs_count"
---

# Plan 3.1: Shared Edge Cache, Penerbitan Sertifikat Massal, & API Verifikasi Sertifikat (1-Read → 0-Read)

<objective>
Membangun lapisan Edge Cache bersama (`functions/_lib/edgeCache.js`), endpoint daftar siswa per kelas untuk seleksi kelulusan, API penerbitan sertifikat massal per angkatan (batch write + snapshot paten + counter global + bump Edge Version siswa), serta API publik Cek Keaslian Sertifikat dengan Cloudflare Edge Cache.

Purpose: Memenuhi pilar 1 (backend) & pilar 2 (backend) Fase 3 dengan menjaga batas ketat 7 tabel + 7 indeks D1, 0 penyimpanan biner di D1/R2, dan target 1 Read pertama → 0 Read ulang untuk verifikasi sertifikat.
Output: 1 helper baru (`edgeCache.js`), 1 endpoint publik baru (`certificates/verify.js`), serta perluasan 2 endpoint Admin eksisting (`enrollments.js` dan `certificates.js`).
</objective>

<context>
Load for context:
- `.gsd/SPEC.md` (Bagian 4, 5, 6, 8)
- `migrations/0001_init_schema.sql` (tabel `classes`, `programs`, `enrollments_reports`, `certificates`, `global_summary` & indeks `idx_enrollments_class_ver`, `idx_certificates_cert_number`, `idx_certificates_student_ver`)
- `functions/_lib/d1Metrics.js`
- `functions/_lib/edgeVersion.js`
- `functions/_lib/auth.js`
- `functions/api/admin/classes/[id]/enrollments.js`
- `functions/api/admin/certificates.js`
- `scripts/seed-dev-fixtures.sql` (acuan format `program_snapshot_json` pada `crt_01`)
</context>

<tasks>

<task type="auto">
  <name>Task 1: Buat Helper Shared Public Edge Cache (functions/_lib/edgeCache.js)</name>
  <files>
    functions/_lib/edgeCache.js
  </files>
  <action>
    Buat `functions/_lib/edgeCache.js` mengikuti pola deterministik yang sudah ada di `functions/_lib/edgeVersion.js`:
    1. Konstanta `EDGE_CACHE_BASE_URL = 'https://lpklibra.com/__edge_cache/v1'` dan fallback store in-memory `globalThis.__LPK_PUBLIC_EDGE_CACHE__` (`Map`).
    2. Fungsi `buildEdgeCacheKey(namespace, key)`: validasi `namespace` dan `key` tidak kosong, hasilkan `${EDGE_CACHE_BASE_URL}/${encodeURIComponent(namespace.trim())}/${encodeURIComponent(String(key).trim())}`.
    3. Fungsi `getEdgeJsonCache(namespace, key)`:
       - Cek `globalThis.__LPK_PUBLIC_EDGE_CACHE__` terlebih dahulu (validasi `Date.now() < entry.expiresAt`; bila kedaluwarsa hapus dari Map).
       - Cek `caches.default.match(new Request(cacheUrl, { method: 'GET' }))` jika tersedia (bungkus `try/catch` agar aman di simulator lokal).
       - Kembalikan `{ data, cached_at, source: 'edge_cache' }` bila HIT, atau `null` bila MISS.
    4. Fungsi `putEdgeJsonCache(namespace, key, data, { ttlSeconds = 86400 } = {})`:
       - Simpan `{ data, cached_at, expiresAt: Date.now() + ttlSeconds * 1000 }` ke `Map` fallback.
       - Simpan `new Response(JSON.stringify({ data, cached_at }), { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': \`public, max-age=\${ttlSeconds}, s-maxage=\${ttlSeconds}\` } })` ke `caches.default.put(...)` jika tersedia (dalam `try/catch`).
    5. Fungsi `deleteEdgeJsonCache(namespace, key)`:
       - Hapus key dari `Map` fallback dan panggil `caches.default.delete(...)` jika tersedia.

    AVOID: Menyimpan data biner (PDF/gambar) atau menyentuh D1 di dalam helper ini.
    USE: `globalThis.__LPK_PUBLIC_EDGE_CACHE__` sebagai pendamping `caches.default` agar uji lokal `wrangler pages dev` maupun produksi Cloudflare Edge sama-sama membuktikan HIT 0-Read secara deterministik.
  </action>
  <verify>
    node --input-type=module -e "import { putEdgeJsonCache, getEdgeJsonCache, deleteEdgeJsonCache } from './functions/_lib/edgeCache.js'; await putEdgeJsonCache('cert','LBR-TEST',{ok:true},{ttlSeconds:60}); const hit = await getEdgeJsonCache('cert','LBR-TEST'); if (!hit || !hit.data.ok || hit.source !== 'edge_cache') process.exit(1); await deleteEdgeJsonCache('cert','LBR-TEST'); const miss = await getEdgeJsonCache('cert','LBR-TEST'); if (miss !== null) process.exit(1); console.log('EDGE_CACHE_HELPER_OK');"
  </verify>
  <done>
    Unit check Node.js mencetak `EDGE_CACHE_HELPER_OK` untuk siklus `put` → `get` (HIT) → `delete` → `get` (MISS).
  </done>
</task>

<task type="auto">
  <name>Task 2: Perluas Roster Kelas (GET enrollments) & Penerbitan Sertifikat Massal (POST certificates)</name>
  <files>
    functions/api/admin/classes/[id]/enrollments.js
    functions/api/admin/certificates.js
  </files>
  <action>
    1. Tambahkan `onRequestGet` pada `functions/api/admin/classes/[id]/enrollments.js` (biarkan `onRequestPost` yang sudah ada tetap utuh!):
       - Guard RBAC: `requireAuth(request, env, ['admin'])`.
       - Ambil metadata kelas (`SELECT c.id, c.program_id, c.batch_code, c.status, p.name AS program_name, p.track_code, p.modules_json FROM classes c INNER JOIN programs p ON p.id = c.program_id WHERE c.id = ? LIMIT 1`). Jika tidak ada, return `404`.
       - Ambil daftar siswa terdaftar via `idx_enrollments_class_ver` (`LIMIT 8`):
         `SELECT e.id, e.class_id, e.student_id, e.completion_status, e.report_json, e.row_version, u.display_name, u.login_id FROM enrollments_reports e INNER JOIN users u ON u.id = e.student_id WHERE e.class_id = ? ORDER BY u.display_name ASC LIMIT 8`
       - Bila ada siswa, cek sertifikat eksisting mereka via `idx_certificates_student_ver` (`SELECT id, cert_number, student_id, program_snapshot_json, status FROM certificates WHERE student_id IN (...) AND status = 'valid'`). Parse `program_snapshot_json` dan cocokkan `(snapshot.class_id === cls.id) || (snapshot.batch_code === cls.batch_code && snapshot.program_id === cls.program_id)` (kompatibel mundur dengan `crt_01` di `seed-dev-fixtures.sql` yang belum memiliki `class_id`).
       - Jangan pernah mengirim `password_hash`, `contact_encrypted`, atau `contact_blind_index`.
       - Return `200` `{ class: cls, enrollments: enrichedRows }` dengan `d1Metrics: d1`.
    2. Tambahkan `onRequestPost` pada `functions/api/admin/certificates.js` (biarkan `onRequestGet` yang sudah ada tetap utuh!):
       - Guard RBAC: `requireAuth(request, env, ['admin'])`.
       - Terima body `{ class_id: string, student_ids: string[], issued_at?: string }`. Validasi `student_ids` array unik berisi 1..8 string ID.
       - Ambil kelas + program (`classes` JOIN `programs`, `LIMIT 1`). Jika tidak ada, return `404`.
       - Ambil `enrollments_reports` JOIN `users.display_name` untuk `class_id` (`LIMIT 8`).
       - Pastikan semua `student_ids` terdaftar di kelas tersebut dan memiliki `completion_status === 'lulus'`; jika ada yang belum terdaftar / belum lulus, return `400` dengan `ineligible_student_ids`.
       - Cek duplikasi sertifikat via `idx_certificates_student_ver` untuk `student_ids` terpilih (cocokkan `snapshot.class_id === cls.id || (snapshot.batch_code === cls.batch_code && snapshot.program_id === cls.program_id)`). Siswa yang sudah punya sertifikat valid untuk kelas ini dimasukkan ke `skipped` (idempotent!). Jika `toIssue.length === 0`, return `200` `{ issued: [], skipped, count: 0 }` (0 Write D1!).
       - Baca `global_summary.issued_certs_count` (`WHERE key = 'singleton' LIMIT 1`) sebagai dasar nomor urut sertifikat agar rapi dan unik: format nomor uppercase `LBR-${year}-${batchSlug}-${seqPad}` (mis. `LBR-2026-OFF2026A1-02`, hanya huruf/angka/strip, maksimal 28 karakter). Jika secara kebetulan bertabrakan dengan baris di `certificates`, tambahkan suffix singkat 4 karakter hex dari `crypto.randomUUID()` dan tangani error duplikat `idx_certificates_cert_number` dengan status `409`.
       - Sebelum membangun `INSERT`, baca `getEdgeVersion('student', sid)` (0 Read D1) untuk setiap siswa yang akan diterbitkan agar `certRowVersion = Math.max((studentEdgeVer ?? 0) + 1, (Number(enrollment.row_version) || 0) + 1, 2)` — WAJIB agar `GET /api/student/sync?since_version=<lama>` selalu menangkap sertifikat baru!
       - Bangun `program_snapshot_json` paten langsung di server (JANGAN percaya data program/nilai dari client!):
         `{ class_id, program_id, track_code, program_name, batch_code, issued_at, attendance_pct, modules: [{ code, title, score }] }` (gabungkan `programs.modules_json` dengan `report_json.scores`).
       - Jalankan TEPAT 1 `d1.batch([...])`:
         - `INSERT INTO certificates (id, cert_number, student_id, graduate_name, program_snapshot_json, issued_at, status, row_version, updated_at) VALUES (...)` untuk setiap siswa baru.
         - `UPDATE global_summary SET issued_certs_count = issued_certs_count + ?, updated_at = ? WHERE key = 'singleton'`.
       - Panggil `bumpEdgeVersion('student', sid, certRowVersion)` untuk setiap siswa yang baru diterbitkan (dan `bumpEdgeVersion('admin', 'global')` agar versi global tercatat).
       - Kembalikan `201` `{ issued: issuedRows, skipped, count: issuedRows.length }` dengan `d1Metrics: d1` (0 Read pasca-simpan!).

    AVOID: Mempercayai `program_name`/`modules`/`graduate_name` dari body client, memasukkan `row_version = 1` statis (akan terlewat saat Delta Sync siswa), atau menambah indeks/tabel baru.
    USE: `idx_enrollments_class_ver` dan `idx_certificates_student_ver` yang sudah ada serta format `program_snapshot_json` yang kompatibel dengan `crt_01`.
  </action>
  <verify>
    node --check "functions/api/admin/classes/[id]/enrollments.js"; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; node --check "functions/api/admin/certificates.js"; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; Select-String -LiteralPath "functions/api/admin/certificates.js" -Pattern "onRequestPost|program_snapshot_json|issued_certs_count|bumpEdgeVersion|getEdgeVersion"; Select-String -LiteralPath "functions/api/admin/classes/[id]/enrollments.js" -Pattern "onRequestGet"
  </verify>
  <done>
    Kedua file lolos `node --check`, `enrollments.js` mengekspor `onRequestGet` & `onRequestPost`, `certificates.js` mengekspor `onRequestGet` & `onRequestPost` dengan `DB.batch`, snapshot paten, guard idempotensi, dan bump Edge Version siswa.
  </done>
</task>

<task type="auto">
  <name>Task 3: Buat Endpoint Publik Cek Keaslian Sertifikat (GET /api/certificates/verify)</name>
  <files>
    functions/api/certificates/verify.js
  </files>
  <action>
    Buat `functions/api/certificates/verify.js` (`onRequestGet`):
    1. Endpoint PUBLIK (tanpa `requireAuth`), menerima query param `cert_number`.
    2. Normalisasi `const certNumber = (url.searchParams.get('cert_number') || '').trim().toUpperCase()`. Jika kosong atau panjang > 64, return `400` `{ found: false, error: 'Nomor sertifikat wajib diisi (maks. 64 karakter).' }` dengan `X-D1-Reads: 0`, `X-D1-Writes: 0`, `X-Edge-Cache: BYPASS`.
    3. Langkah 1 — Cek Cloudflare Edge Cache (`await getEdgeJsonCache('cert', certNumber)`):
       - Jika HIT: return `200` `cached.data` dengan header:
         - `Cache-Control: public, max-age=3600, s-maxage=86400` (atau `max-age=300` bila `status === 'dicabut'`)
         - `X-Edge-Cache: HIT`
         - `X-D1-Reads: 0`
         - `X-D1-Writes: 0`
    4. Langkah 2 — Jika MISS, jalankan TEPAT 1 query D1 TANPA JOIN memakai indeks unik `idx_certificates_cert_number`:
       ```sql
       SELECT id, cert_number, graduate_name, program_snapshot_json, issued_at, status
       FROM certificates
       WHERE cert_number = ?
       LIMIT 1
       ```
       (Jangan pernah mengembalikan `student_id` privat ke respons publik!)
    5. Jika tidak ditemukan (`!row`): return `404` `{ found: false, cert_number: certNumber, error: 'Nomor sertifikat tidak ditemukan dalam arsip resmi LPK Libra.' }` dengan `Cache-Control: no-store`, `X-Edge-Cache: MISS`, dan `d1Metrics: d1` (TIDAK menyimpan 404 ke Edge Cache agar nomor yang baru diterbitkan langsung terbaca).
    6. Jika ditemukan: parse `program_snapshot_json` aman (fallback `{}`), susun payload:
       ```js
       const payload = {
         found: true,
         valid: row.status === 'valid',
         certificate: {
           cert_number: row.cert_number,
           graduate_name: row.graduate_name,
           issued_at: row.issued_at,
           status: row.status,
           program: snapshot,
         },
       };
       ```
       Simpan ke Edge Cache (`await putEdgeJsonCache('cert', certNumber, payload, { ttlSeconds: row.status === 'valid' ? 86400 : 300 })`).
    7. Return `200` `payload` dengan `Cache-Control` publik sesuai status, `X-Edge-Cache: MISS`, dan `d1Metrics: d1` (`X-D1-Reads: 1`, `X-D1-Writes: 0`).

    AVOID: Melakukan `JOIN` ke `users`/`classes`/`programs`, membocorkan `student_id` ke halaman publik, atau meng-cache respons `404` secara permanen.
    USE: `idx_certificates_cert_number` (1 Read pertama tanpa JOIN) lalu `edgeCache.js` (0 Read pada pengecekan ulang).
  </action>
  <verify>
    node --check functions/api/certificates/verify.js; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; Select-String -Path functions/api/certificates/verify.js -Pattern "getEdgeJsonCache|putEdgeJsonCache|X-Edge-Cache|FROM certificates|WHERE cert_number = \?"
  </verify>
  <done>
    `functions/api/certificates/verify.js` lolos `node --check`, tidak mengandung `JOIN` atau `student_id`, memeriksa Edge Cache terlebih dahulu, dan memberi header `X-Edge-Cache`, `X-D1-Reads`, `X-D1-Writes` yang akurat.
  </done>
</task>

</tasks>

<verification>
After all tasks complete, verify:
- [ ] Seluruh file JS di `functions/` lolos `node --check` tanpa error sintaks
- [ ] Tidak ada perubahan skema SQL / indeks / binding R2
- [ ] `GET /api/certificates/verify` membungkus hasil valid ke Edge Cache dengan 0 `JOIN` dan tanpa membocorkan `student_id`
- [ ] `POST /api/admin/certificates` menghitung `row_version` di atas Edge Version siswa dan mengupdate `global_summary.issued_certs_count` dalam 1 `DB.batch`
</verification>

<success_criteria>
- [ ] Semua 3 task terverifikasi
- [ ] Must-haves terkonfirmasi dan siap dikonsumsi Wave 2 (Plan 3.2 & 3.3) serta Wave 3 (Plan 3.5)
</success_criteria>
