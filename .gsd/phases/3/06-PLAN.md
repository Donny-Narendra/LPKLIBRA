---
phase: 3
plan: 6
wave: 4
depends_on:
  - "3.4"
  - "3.5"
files_modified:
  - scripts/verify-phase3.mjs
  - package.json
autonomous: false
user_setup: []

must_haves:
  truths:
    - "Terbukti secara empiris via HTTP/local D1: skema tetap terkunci pada 7 tabel & 7 indeks tanpa kolom BLOB atau binding R2"
    - "Terbukti penerbitan sertifikat massal per angkatan berjalan batch, idempotent, mengisi program_snapshot_json paten, menaikkan global_summary.issued_certs_count, dan tertangkap oleh Delta Sync Portal Siswa"
    - "Terbukti /api/certificates/verify menghasilkan tepat 1 Read D1 tanpa JOIN pada pengecekan pertama (MISS) dan 0 Read D1 pada pengecekan ulang (HIT Edge Cache)"
    - "Terbukti draf konten & perubahan status tanpa tombol Publikasikan ke Website TIDAK muncul di /api/public/content, dan setelah POST /api/admin/publish langsung muncul dengan 0 Read D1 (Edge Cache HIT) dan public_publish_version naik"
    - "Terbukti ringkasan audit simulasi operasional harian (rows_read & rows_written) memenuhi seluruh target hemat kuota SPEC.md dan 0 aktivitas latar belakang"
    - "Terbukti di browser desktop & ponsel: unduh PDF sertifikat + scan/uji tautan QR ke /cek-sertifikat, alur publikasi konten Admin, serta tab Audit Kuota D1"
  artifacts:
    - "scripts/verify-phase3.mjs exists"
    - "package.json contains test:phase3 script"
  key_links:
    - "scripts/verify-phase3.mjs exercises real local wrangler pages dev + local Cloudflare D1 across all Phase 3 endpoints"
---

# Plan 3.6: Verifikasi Otomatis E2E (`verify-phase3.mjs`) & Checkpoint Browser Audit Kuota

<objective>
Membangun dan menjalankan suite pengujian otomatis E2E (`scripts/verify-phase3.mjs` / `npm run test:phase3`) terhadap `wrangler pages dev` + local D1 untuk membuktikan secara empiris seluruh 4 pilar Fase 3 (termasuk audit `rows_read` & `rows_written` simulasi operasional harian), lalu menjalankan checkpoint verifikasi manual di browser desktop & ponsel.

Purpose: Memastikan seluruh klaim penghematan kuota, keamanan Edge Cache, PDF client-side, dan publikasi terkontrol terbukti dengan angka nyata — bukan asumsi.
Output: `scripts/verify-phase3.mjs`, script npm `"test:phase3"`, tabel audit kuota D1 tercetak di terminal, dan checklist checkpoint browser.
</objective>

<context>
Load for context:
- `.gsd/SPEC.md` (Bagian 4, 5, 6, 8)
- `scripts/verify-phase2.mjs` (acuan pola helper HTTP, cookie jar, `--spawn`, `--print-curl`, dan cek `wrangler d1 execute`)
- `scripts/seed-dev-fixtures.sql`
- `functions/api/admin/certificates.js`, `functions/api/certificates/verify.js`
- `functions/api/admin/contents.js`, `functions/api/admin/contents/[id].js`, `functions/api/admin/publish.js`, `functions/api/public/content.js`
</context>

<tasks>

<task type="auto">
  <name>Task 1: Buat & Jalankan Suite Pengujian Otomatis Phase 3 (scripts/verify-phase3.mjs)</name>
  <files>
    scripts/verify-phase3.mjs
    package.json
  </files>
  <action>
    Buat `scripts/verify-phase3.mjs` (Node.js native `fetch` + cookie jar, mendukung flag `--spawn` dan `--print-curl` mengikuti konvensi `scripts/verify-phase2.mjs`), lalu tambahkan `"test:phase3": "node scripts/verify-phase3.mjs"` pada `package.json`.

    Skrip wajib menjalankan dan meng-assert SEMUA 9 skenario nyata berikut (gagal keras `process.exit(1)` jika satu pun meleset) dan mencetak tabel ringkasan `rows_read` & `rows_written`:
    1. **Audit Skema D1 & Zero R2/BLOB:**
       - Query local D1 via `wrangler d1 execute`: assert TEPAT 7 tabel inti, TEPAT 7 indeks `idx_*`, dan 0 kolom bertipe `BLOB`.
       - Cek `wrangler.toml`: pastikan tidak ada binding `[[r2_buckets]]`.
    2. **RBAC Endpoints Fase 3:**
       - Login Siswa 1 & Instruktur 1; assert `403` saat mengakses `GET /api/admin/classes/cls_aktif_01/enrollments`, `POST /api/admin/certificates`, `POST /api/admin/contents`, dan `POST /api/admin/publish`.
       - Assert tanpa cookie `GET /api/certificates/verify?cert_number=LBR-2026-0001` dan `GET /api/public/content` tetap merespons `200` (akses publik).
    3. **Verifikasi Sertifikat Publik — 1 Read Pertama (MISS) → 0 Read Ulang (HIT Edge Cache):**
       - Panggilan 1 (jika cache dingin / belum ada di `.wrangler/state/v3/cache`): `GET /api/certificates/verify?cert_number=LBR-2026-0001` → assert `200`, `found === true`, `valid === true`, `certificate.graduate_name === 'Andi Pratama'`, **tidak ada** `student_id` di payload publik, `X-Edge-Cache === 'MISS'`, **`X-D1-Reads === '1'`**, `X-D1-Writes === '0'` (jika run ulang memakai cache disk persisten Miniflare, verifikasi `MISS → 1 Read` wajib tetap lolos pada nomor sertifikat baru di Skenario 4!).
       - Panggilan 2 (nomor sama, atau huruf kecil `lbr-2026-0001` untuk menguji normalisasi): assert `200`, `X-Edge-Cache === 'HIT'`, **`X-D1-Reads === '0'`**, `X-D1-Writes === '0'`.
       - Panggilan nomor fiktif `LBR-9999-TIDAKADA`: assert `404`, `found === false`, `Number(X-D1-Reads) <= 1`.
    4. **Penerbitan Sertifikat Massal + Snapshot Paten + Idempotensi:**
       - Catat `issuedBefore` dari `GET /api/admin/summary`.
       - Pastikan `enr_02` (`sis_02`) berstatus `'lulus'` via Instruktur 1 `PATCH /api/instructor/classes/cls_aktif_01/reports` (jika belum lulus).
       - Panggil `GET /api/admin/classes/cls_aktif_01/enrollments` sebagai Admin → assert `enrollments.length <= 8`.
       - Catat versi awal Siswa 2 (`GET /api/student/sync?since_version=0` sebagai Siswa 2 → `sis2BeforeVer`).
       - Panggil `POST /api/admin/certificates` dengan `{ class_id: 'cls_aktif_01', student_ids: ['sis_01', 'sis_02'] }`:
         - Pada run pertama (db fresh): assert `201`, `skipped` memuat `'sis_01'`, `issued.length === 1`, `issued[0].student_id === 'sis_02'`, `program_snapshot_json` memuat `program_name`, `batch_code`, dan `modules`.
         - Cek `global_summary.issued_certs_count === issuedBefore + res.data.count`.
         - Panggil ulang payload yang sama persis → assert `200`, `count === 0`, `writes === 0` (idempotent, tidak menggandakan baris!).
         - Jika sertifikat baru terbit untuk `sis_02`, uji cek keaslian publik nomor baru tersebut: panggilan 1 `X-D1-Reads === '1'` (`MISS`), panggilan 2 `X-D1-Reads === '0'` (`HIT`)!
    5. **Delta Sync Sertifikat Baru di Portal Siswa:**
       - Pada run di mana sertifikat `sis_02` baru terbit: cek `GET /api/version` sebagai Siswa 2 → assert `version > sis2BeforeVer` dan `X-D1-Reads === '0'`.
       - Panggil `GET /api/student/sync?since_version=${sis2BeforeVer}` sebagai Siswa 2 → assert `certificates.length >= 1` dan nomor sertifikat baru muncul!
    6. **Isolasi Draf Konten Publik + Patch-Only 0-Write:**
       - Panggilan awal `GET /api/public/content` → assert **`X-D1-Reads === '0'`**.
       - Admin buat draf `blog` unik (`slug: 'uji-p3-draf-...'`, `status: 'draf'`) via `POST /api/admin/contents` → assert `201`.
       - Cek `GET /api/public/content` → assert **`X-D1-Reads === '0'`** dan slug draf **TIDAK** muncul.
       - Admin ubah `status` menjadi `'terbit'` via `PATCH /api/admin/contents/:id` (tanpa klik Publish!) → cek `GET /api/public/content` → assert slug **BELUM** muncul (Edge Cache tidak tersentuh!).
       - Admin kirim `PATCH` payload identik → assert `200`, `unchanged === true`, **`X-D1-Writes === '0'`**.
       - Uji penolakan `image_url: 'data:image/png;base64,...'` → assert `400`.
    7. **Tombol "Publikasikan ke Website" (`POST /api/admin/publish`):**
       - Catat `pubVerBefore` dari `GET /api/admin/summary`.
       - Panggil `POST /api/admin/publish` sebagai Admin → assert `200`, `publish_version === pubVerBefore + 1`, `counts.blog >= 1`.
       - Cek `GET /api/public/content` → assert `200`, **`X-D1-Reads === '0'`**, **`X-Edge-Cache === 'HIT'`**, dan slug artikel uji **MUNCUL** di `items.blog`.
       - Cleanup: hapus baris uji `public_contents` via `DELETE /api/admin/contents/:id` dan panggil `POST /api/admin/publish` sekali lagi agar Edge Cache kembali bersih tanpa data uji!
    8. **Audit Statis Zero Background Activity & Dynamic PDF Imports:**
       - Scan `src/**/*.{js,jsx}`: assert 0 kemunculan `setInterval`, `WebSocket`, `visibilitychange`, atau `addEventListener('focus'`.
       - Scan `functions/**/*.js`: assert 0 kemunculan `env.R2` atau `BLOB`.
       - Cek `src/lib/certificatePdf.js`: assert memakai `import('jspdf')` dan `import('qrcode')` dinamis (bukan static import di top-level).
       - Cek tidak ada `dangerouslySetInnerHTML` di `src/pages/`.
    9. **Cetak Laporan Audit Kuota Operasional Harian:**
       - Cetak tabel rapi membandingkan skenario, aktual `rows_read`, aktual `rows_written`, status Edge Cache, dan target `SPEC.md`, lalu simpulkan `PASS` / `FAIL`.

    AVOID: Menggunakan mock DB atau skipping assertion diam-diam. Semua cek wajib menembak `wrangler pages dev` + local D1 nyata dan tetap menjalankan regresi `npm run test:phase2`.
  </action>
  <verify>
    npm run build; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npm run d1:migrate:local; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npm run d1:seed:dev; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; node scripts/verify-phase3.mjs --spawn
  </verify>
  <done>
    Seluruh 9 skenario `scripts/verify-phase3.mjs` mencetak `PASS` dengan exit code 0 dan menampilkan tabel audit kuota D1 (`rows_read` & `rows_written`) yang lolos target `SPEC.md`.
  </done>
</task>

<task type="checkpoint:human-verify">
  <name>Task 2: Verifikasi Browser Desktop & Ponsel (PDF + QR, Edge Cache, Publish Flow, Audit Kuota)</name>
  <files>
    src/pages/portal/StudentDashboard.jsx
    src/pages/CertificateCheckPage.jsx
    src/pages/portal/AdminDashboard.jsx
    src/pages/HomePage.jsx
    src/pages/BlogPage.jsx
    src/pages/MarketplacePage.jsx
    src/pages/RoboticsPage.jsx
  </files>
  <action>
    Jalankan `npm run pages:dev` dan minta pengguna memverifikasi langsung di browser desktop serta emulasi ponsel (`375px`):
    1. **Unduh PDF Sertifikat Client-Side & QR (Portal Siswa):** Login sebagai Siswa (`andi@siswa.lpklibra.com` / `LibraSiswa!2026`), buka tab *Sertifikat Saya*, klik **"Unduh Sertifikat PDF"**. Pastikan:
       - File PDF A4 landscape terbuka rapi di laptop maupun ponsel (nama, nomor `LBR-2026-0001`, program, nilai modul, QR code tajam, dan tautan `https://lpklibra.com/cek-sertifikat`).
       - Di DevTools Network tab, **0 request** ke `/api/*` atau D1 saat merakit PDF.
    2. **Halaman Publik `/cek-sertifikat` (1-Read → 0-Read Edge Cache):**
       - Buka `/cek-sertifikat` tanpa query → 0 request `/api/*`.
       - Masukkan `LBR-2026-0001` lalu submit → tampil badge hijau **Sertifikat Asli & Valid** + rincian kompetensi (`X-D1-Reads: 1`, `X-Edge-Cache: MISS`).
       - Tekan cek ulang atau reload URL `/cek-sertifikat?nomor=LBR-2026-0001` → tetap valid dengan `X-D1-Reads: 0`, `X-Edge-Cache: HIT`.
    3. **Manajemen Konten Publik & Tombol "Publikasikan ke Website" (Portal Admin):**
       - Login sebagai Admin (`admin@lpklibra.com` / `LibraAdminDev!2026`). Pastikan beranda tetap 1-Read (`global_summary`).
       - Buka tab *Konten Publik*, buat 1 draf blog/promo → buka `/blog` atau `/` (pastikan draf belum tampil).
       - Ubah status ke `terbit`, lalu klik **"Publikasikan ke Website"** → buka `/blog` atau `/` (pastikan konten langsung muncul dengan `X-D1-Reads: 0`).
    4. **Panel Audit Kuota D1 & Mobile Nav 375px:**
       - Buka tab *Audit Kuota D1* → pastikan ringkasan `rows_read` dan `rows_written` tampil akurat dan dapat diekspor JSON.
       - Cek tampilan navigasi bawah ponsel (`375px`) agar keenam tab Admin dapat digeser rapi tanpa menumpuk.
       - Uji Logout → pastikan storage dan log audit bersih.
  </action>
  <verify>
    Konfirmasi lulus visual desktop/ponsel & DevTools dari pengguna
  </verify>
  <done>
    Pengguna mengonfirmasi seluruh 4 poin verifikasi browser Fase 3 lulus tanpa kendala.
  </done>
</task>

</tasks>

<verification>
After all tasks complete, verify:
- [ ] `node scripts/verify-phase3.mjs --spawn` lulus 9/9 skenario
- [ ] Regresi `npm run test:phase2` tetap lulus (tidak ada regresi Fase 2)
- [ ] Verifikasi browser desktop & ponsel disetujui pengguna
</verification>

<success_criteria>
- [ ] Fase 3 selesai dan siap ditutup dengan `/verify 3`
</success_criteria>
