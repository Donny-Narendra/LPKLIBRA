---
phase: 3
plan: 4
wave: 3
depends_on:
  - "3.2"
files_modified:
  - src/lib/publicContent.js
  - src/pages/HomePage.jsx
  - src/pages/BlogPage.jsx
  - src/pages/MarketplacePage.jsx
  - src/pages/RoboticsPage.jsx
autonomous: true
user_setup: []

must_haves:
  truths:
    - "src/lib/publicContent.js memuat GET /api/public/content sekali per sesi SPA (in-memory promise cache, 0 Read D1, 0 polling) dengan fallback aman ke data statis src/data/* jika belum ada publikasi atau offline"
    - "Promo terbit tampil di HomePage, blog terbit tampil di BlogPage, kreasi_alumni & kit_robotika terbit tampil di MarketplacePage, serta custom_project & kit_robotika terbit tampil di RoboticsPage"
    - "Draf konten tidak pernah muncul di halaman publik karena seluruh halaman hanya membaca Edge Cache /api/public/content"
  artifacts:
    - "src/lib/publicContent.js exists"
    - "src/pages/HomePage.jsx consumes usePublicContent"
    - "src/pages/BlogPage.jsx consumes usePublicContent"
    - "src/pages/MarketplacePage.jsx consumes usePublicContent"
    - "src/pages/RoboticsPage.jsx consumes usePublicContent"
  key_links:
    - "src/lib/publicContent.js fetches GET /api/public/content once and caches result in memory"
    - "Public pages merge published CMS items ahead of static defaults without removing Phase 1 copy"
---

# Plan 3.4: Integrasi Edge Cache Konten Publik ke `/`, `/blog`, `/marketplace`, & `/robotika`

<objective>
Membuat hook/consumer ringan `src/lib/publicContent.js` (single-fetch in-memory cache ke `/api/public/content`, **0 Read D1**) lalu menyambungkannya ke 4 halaman publik utama agar item yang baru diterbitkan Admin melalui tombol **"Publikasikan ke Website"** langsung tampil tanpa mengubah perilaku statis default Fase 1 saat belum ada publikasi CMS.

Purpose: Menyatukan alur penerbitan Admin → Edge Cache → halaman publik dengan 0 Read D1 dan 0 aktivitas latar belakang.
Output: `src/lib/publicContent.js` serta integrasi mulus pada `HomePage.jsx`, `BlogPage.jsx`, `MarketplacePage.jsx`, dan `RoboticsPage.jsx`.
</objective>

<context>
Load for context:
- `.gsd/SPEC.md` (Bagian 2, 3, 5.5)
- `src/pages/HomePage.jsx`
- `src/pages/BlogPage.jsx`
- `src/pages/MarketplacePage.jsx`
- `src/pages/RoboticsPage.jsx`
- `src/data/blogPosts.js`, `src/data/marketplaceItems.js`, `src/data/siteContent.js`
- `functions/api/public/content.js`
</context>

<tasks>

<task type="auto">
  <name>Task 1: Buat Consumer Konten Publik In-Memory Cache (src/lib/publicContent.js)</name>
  <files>
    src/lib/publicContent.js
  </files>
  <action>
    Buat `src/lib/publicContent.js`:
    1. Struktur default kosong (`EMPTY_ITEMS = { blog: [], kreasi_alumni: [], custom_project: [], kit_robotika: [], promo: [] }`).
    2. Cache in-memory modul (`cachedSnapshot = null`, `inFlightPromise = null`) agar berpindah antarhalaman `/`, `/blog`, `/marketplace`, `/robotika` hanya memicu **1 kali** `GET /api/public/content` per kunjungan tab browser (tanpa `localStorage` permanen yang basi dan tanpa polling).
    3. Ekspor `fetchPublishedPublicContent({ force = false } = {})`:
       - Jika `!force && cachedSnapshot`, kembalikan `cachedSnapshot` langsung.
       - Jika `!force && inFlightPromise`, kembalikan promise yang sama (deduplikasi strict mode / mount paralel).
       - Panggil `fetch('/api/public/content', { headers: { Accept: 'application/json' } })` — jika gagal atau respons tidak OK, kembalikan default `{ published: false, publish_version: 0, items: EMPTY_ITEMS }` tanpa melempar error ke UI!
    4. Ekspor helper murni:
       - `isSafeImageUrl(url)` (izinkan `/` relatif bukan `//` atau `http/https`, tolak `javascript:`/`data:`).
       - `splitParagraphs(text)` (pecah `body` per `\n\n` atau `\n` bersih).
       - `trackToWaIntent(trackCode)` (`perkantoran` → `'office'`, `bisnis_erp` → `'bisnis'`, `robotika` → `'robotika_kelas'`, default `'office'`).
    5. Ekspor hook `usePublicContent()`:
       - Inisialisasi state dari `cachedSnapshot` bila sudah ada, atau default kosong.
       - Di `useEffect` (sekali saat mount, tanpa `setInterval`/`visibilitychange`/`focus`), panggil `fetchPublishedPublicContent()` dan perbarui state jika komponen masih terpasang.

    AVOID: Memasang `setInterval`, `visibilitychange`, `focus` listener, atau melempar error fatal bila offline.
    USE: Module-level promise deduplication agar setiap navigasi halaman publik ringan dan instan.
  </action>
  <verify>
    node --check src/lib/publicContent.js; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; $bg = Select-String -Path src/lib/publicContent.js -Pattern "setInterval|WebSocket|visibilitychange|addEventListener\('focus'"; if ($bg) { $bg; exit 1 } else { Write-Output "PUBLIC_CONTENT_LIB_OK" }
  </verify>
  <done>
    `src/lib/publicContent.js` lolos `node --check` dan bebas aktivitas latar belakang (`PUBLIC_CONTENT_LIB_OK`).
  </done>
</task>

<task type="auto">
  <name>Task 2: Integrasikan Promo & Blog Terbit ke HomePage & BlogPage</name>
  <files>
    src/pages/HomePage.jsx
    src/pages/BlogPage.jsx
  </files>
  <action>
    1. Perbarui `src/pages/HomePage.jsx`:
       - Panggil `const { items } = usePublicContent();`.
       - Bila `items.promo.length > 0`, tampilkan banner promo hangat (`bg-cta-honeySoft border border-cta-honey/40`) yang ringkas di bawah `HeroSection` (tanpa menggeser fokus panggung utama Prioritas 1A & 1B!) memuat judul, ringkasan, dan tombol CTA WhatsApp `waUrl(trackToWaIntent(promo.track_code))` untuk promo terbaru (`items.promo[0]`). Bila kosong, tidak merender apa pun (tampilan identik 100% dengan Fase 1!).
    2. Perbarui `src/pages/BlogPage.jsx`:
       - Panggil `const { items } = usePublicContent();`.
       - Petakan `items.blog` ke format kartu `BLOG_POSTS`:
         - `id: \`cms-\${row.id}\``
         - `cluster: row.track_code === 'robotika' ? 'STEM & Robotika' : 'Karier & Bisnis'`
         - `date`: format `id-ID` dari `row.updated_at`
         - `readTime`: estimasi sederhana berdasarkan jumlah kata (`Math.max(1, Math.ceil(words / 180)) + ' menit baca'`)
         - `title: row.title`, `excerpt: row.summary || splitParagraphs(row.body)[0] || ''`
         - `content: splitParagraphs(row.body)`
         - `imageUrl: isSafeImageUrl(row.image_url) ? row.image_url : ''`
         - `waIntent: trackToWaIntent(row.track_code)`, `ctaLabel: 'Konsultasi via WhatsApp'`
       - Gabungkan `[...publishedPosts, ...BLOG_POSTS]` (deduplikasi berdasarkan `slug`/`id` bila perlu, dan gunakan `key={idx}` saat render paragraf `post.content.map`), dan tampilkan gambar `loading="lazy"` secara opsional bila `imageUrl` tersedia.
       - Jangan mengubah filter cluster maupun tata letak Fase 1.

    AVOID: Menghapus artikel statis `BLOG_POSTS` (akan membuat `/blog` kosong bila CMS belum dipublikasikan) atau menampilkan HTML mentah via `dangerouslySetInnerHTML`.
    USE: Render teks React aman + gambar opsional ber-validasi `isSafeImageUrl`.
  </action>
  <verify>
    npm run build; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; Select-String -Path src/pages/HomePage.jsx, src/pages/BlogPage.jsx -Pattern "usePublicContent|items\.promo|items\.blog"
  </verify>
  <done>
    `HomePage.jsx` dan `BlogPage.jsx` mengonsumsi `usePublicContent()` dengan fallback statis penuh dan lolos `npm run build`.
  </done>
</task>

<task type="auto">
  <name>Task 3: Integrasikan Kreasi Alumni, Custom Project, & Kit Robotika ke MarketplacePage & RoboticsPage</name>
  <files>
    src/pages/MarketplacePage.jsx
    src/pages/RoboticsPage.jsx
  </files>
  <action>
    1. Perbarui `src/pages/MarketplacePage.jsx`:
       - Panggil `const { items } = usePublicContent();`.
       - Petakan `items.kreasi_alumni` (`category: 'kreasi-alumni'`, `categoryLabel: 'Kreasi Alumni'`, `ctaLabel: 'Tanya Detail via WhatsApp'`) dan `items.kit_robotika` (`category: 'kit-robotika'`, `categoryLabel: 'Kit Robotika'`, `ctaLabel: 'Pesan Kit via WhatsApp'`).
       - Sertakan `imageUrl: isSafeImageUrl(row.image_url) ? row.image_url : ''` dan render thumbnail `<img loading="lazy" ... />` dengan rapi jika ada.
       - Gabungkan `[...publishedItems, ...MARKETPLACE_ITEMS]`, lalu filter mengikuti `?kategori=` eksisting.
    2. Perbarui `src/pages/RoboticsPage.jsx`:
       - Panggil `const { items } = usePublicContent();`.
       - Di Layar Tengah (Sub-Prioritas #2 — Jasa Rancang Bangun & Otomasi Custom): gabungkan studi kasus terbit `items.custom_project` di depan `ROBOTICS_TIERS.tier2.cases` (render `imageUrl` bila ada + deskripsi dari `summary || body`).
       - Di Layar Bawah (Sub-Prioritas #3 — Kit Robotika): gabungkan `items.kit_robotika` terbit di depan `roboticsKits` statis (maks. 6 kartu rapi di grid 3 kolom atau tampilkan semua).
       - Pertahankan 100% urutan sub-prioritas Robotika sesuai SPEC.md (Kelas/Ekskul → Jasa Custom → Kit).

    AVOID: Menggunakan `dangerouslySetInnerHTML`, memindahkan Kit Robotika ke atas Kelas/Ekskul, atau menghapus fallback statis Fase 1.
  </action>
  <verify>
    npm run build; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; Select-String -Path src/pages/MarketplacePage.jsx, src/pages/RoboticsPage.jsx -Pattern "usePublicContent|kreasi_alumni|custom_project|kit_robotika"
  </verify>
  <done>
    `MarketplacePage.jsx` dan `RoboticsPage.jsx` menampilkan item terbit dari Edge Cache bersama data statis dan lolos `npm run build`.
  </done>
</task>

</tasks>

<verification>
After all tasks complete, verify:
- [ ] `npm run build` lulus tanpa error
- [ ] Tidak ada `dangerouslySetInnerHTML` maupun aktivitas latar belakang pada 5 file yang diubah
- [ ] Hierarki pemasaran (Promo ringan → 1A/1B → Robotika: Ekskul → Custom → Kit) tetap terjaga
</verification>

<success_criteria>
- [ ] Semua 3 task terverifikasi
- [ ] Must-haves terkonfirmasi dan siap diuji E2E pada Plan 3.6
</success_criteria>
