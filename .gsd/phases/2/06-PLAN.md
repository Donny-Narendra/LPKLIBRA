---
phase: 2
plan: 6
wave: 4
depends_on:
  - "2.5"
files_modified:
  - scripts/verify-phase2.mjs
  - package.json
autonomous: false

must_haves:
  truths:
    - "Terbukti secara empiris via curl/HTTP terhadap wrangler pages dev + local D1: skema D1 memiliki tepat 7 tabel dan 7 indeks"
    - "Terbukti isolasi RBAC ketat: Siswa A tidak bisa membaca data Siswa B, Siswa ditolak (403) di endpoint Instruktur/Admin, Instruktur A ditolak (403) mengedit kelas Instruktur B"
    - "Terbukti 0-Read D1 saat reload tanpa perubahan (GET /api/auth/me dan GET /api/version mengembalikan X-D1-Reads: 0 dan versi sama)"
    - "Terbukti 1-Read delta sync pasca-ubah raport (hanya 1 baris enrollments_reports yang berubah yang dikembalikan dengan row_version > local_version)"
    - "Terbukti 0-Write D1 saat simpan raport atau Google Classroom tanpa ubahan (writes: 0 dan X-D1-Writes: 0)"
    - "Terbukti Admin summary = 1 Read D1 dan kontak user tersimpan terenkripsi (bukan plaintext) di D1"
    - "Terbukti di browser: mode komputer lab menyimpan ke sessionStorage, Logout menghapus bersih localStorage & sessionStorage, dan tampilan 3 portal rapi di desktop & ponsel"
  artifacts:
    - "scripts/verify-phase2.mjs"
---

# Plan 2.6: Pengujian Otomatis (`curl`/HTTP) & Verifikasi Browser Audit Kuota D1

<objective>
Menulis dan menjalankan skrip pengujian otomatis E2E terhadap `wrangler pages dev` + local Cloudflare D1 untuk membuktikan secara empiris seluruh ketentuan non-negotiable Fase 2 (skema 7 tabel/7 indeks, enkripsi & auth stateless 0-Read, isolasi RBAC, 0-Read saat reload, 1-Read delta sync, 0-Write saat simpan tanpa ubahan, Admin 1-Read summary), diikuti verifikasi visual & DevTools di browser.

Purpose: Menjamin "no trust me, it works" — setiap klaim keamanan dan penghematan kuota D1 dibuktikan dengan angka nyata (`X-D1-Reads`, `X-D1-Writes`, HTTP status, dan inspeksi SQLite).
Output: `scripts/verify-phase2.mjs`, skrip npm `"test:phase2"`, dan hasil uji empiris lulus 100%.
</objective>

<context>
Load for context:
- `.gsd/SPEC.md` (Bagian 4, 5, 6, 8)
- `scripts/seed-dev-fixtures.sql`
- `functions/api/*`
</context>

<tasks>

<task type="auto">
  <name>Task 1: Buat & Jalankan Suite Pengujian Otomatis Phase 2 (RBAC, 0-Read, 1-Read Delta, 0-Write)</name>
  <files>
    scripts/verify-phase2.mjs
    package.json
  </files>
  <action>
    Buat `scripts/verify-phase2.mjs` (Node.js native `fetch` + cookie jar, plus perintah `curl` ekuivalen terdokumentasi di header skrip) dan tambahkan `"test:phase2": "node scripts/verify-phase2.mjs"` di `package.json`.

    Skrip wajib menjalankan dan meng-assert SEMUA 9 skenario nyata berikut terhadap server `wrangler pages dev` lokal (mis. `http://127.0.0.1:8788`) yang terhubung ke local D1 hasil migrasi + `scripts/seed-dev-fixtures.sql`:
    1. **Audit Skema D1 (7 Tabel & 7 Indeks):**
       - Query local D1 via `wrangler d1 execute`: assert jumlah tabel inti === 7 dan jumlah indeks eksplisit `idx_*` === 7.
    2. **Audit Enkripsi & Password Hash di D1:**
       - Query `users` di local D1: assert `password_hash` dimulai dengan `pbkdf2_sha256$100000$`, dan `contact_encrypted` dimulai dengan `v1$` (TIDAK mengandung nomor WA plaintext `0856` / `628`).
    3. **Auth Stateless 0-Read:**
       - Login Siswa 1 (`POST /api/auth/login`) → assert `200`, header `Set-Cookie` memuat `HttpOnly` & `SameSite=Lax`, `X-D1-Writes === '0'`.
       - Panggil `GET /api/auth/me` dengan cookie Siswa 1 → assert `200` dan **`X-D1-Reads === '0'`**.
       - Uji login password salah → assert `401`.
    4. **Isolasi RBAC Lintas-Siswa & Lintas-Peran:**
       - Siswa 1 memanggil `GET /api/student/sync?since_version=0&student_id=sis_02` → assert seluruh baris `enrollments` yang kembali HANYA milik `sis_01` (TIDAK ADA `sis_02`!).
       - Siswa 1 memanggil `GET /api/instructor/sync` → assert `403`.
       - Siswa 1 memanggil `GET /api/admin/summary` → assert `403`.
       - Instruktur 2 mencoba `PATCH /api/instructor/classes/cls_aktif_01/classroom` (milik Instruktur 1) → assert `403`.
    5. **Reload 0-Read D1 (Tanpa Perubahan):**
       - Setelah sync awal Siswa 1 (`localVersion = latest_version`), simulasi reload: panggil `GET /api/version` dengan cookie Siswa 1 → assert `200`, `version === localVersion`, dan **`X-D1-Reads === '0'`** (sehingga client STOP tanpa memanggil `/api/student/sync`).
    6. **0-Write Saat Simpan Tanpa Ubahan:**
       - Login Instruktur 1, kirim `PATCH /api/instructor/classes/cls_aktif_01/reports` dengan `{ dirty_rows: [] }` → assert `200`, `writes === 0`, **`X-D1-Writes === '0'`**.
       - Kirim payload berisi baris raport `enr_01` dengan nilai yang sama persis dengan kondisi eksisting → assert `200`, `writes === 0`, **`X-D1-Writes === '0'`**.
       - Kirim `PATCH /api/instructor/classes/cls_aktif_01/classroom` dengan URL yang sama persis → assert `200`, `unchanged === true`, **`X-D1-Writes === '0'`**.
    7. **1-Read Delta Sync Pasca-Ubah Raport:**
       - Instruktur 1 mengubah nilai raport `enr_01` (milik Siswa 1) lewat `PATCH /api/instructor/classes/cls_aktif_01/reports` → assert `200`, `writes === 1`, dan respons mengembalikan baris terbaru (0 Read pasca-simpan).
       - Siswa 1 simulasi reload:
         - Panggil `GET /api/version` → assert `version > localVersion` dan `X-D1-Reads === '0'`.
         - Panggil `GET /api/student/sync?since_version=${localVersion}` → assert `enrollments.length === 1`, `enrollments[0].id === 'enr_01'`, nilai baru cocok, dan `latest_version > localVersion`.
       - Cek Siswa 2 (yang nilainya TIDAK diubah): `GET /api/version` tetap pada versi lama (**0 Read D1**!).
    8. **Admin 1-Read Summary & Pagination <= 20:**
       - Login Admin, panggil `GET /api/admin/summary` → assert `200`, `X-D1-Reads === '1'`, `summary.key === 'singleton'`.
       - Panggil `GET /api/admin/users?limit=100` → assert jumlah baris & `limit <= 20`.
    9. **Zero Background Activity Static Audit:**
       - Scan seluruh file `src/**/*.{js,jsx}`: assert 0 kemunculan `setInterval`, `WebSocket`, `visibilitychange`, atau `addEventListener('focus')`.

    AVOID: Membuat test dengan mock DB atau assertion tautologis (`assert response !== null`). Semua assertion WAJIB menembak local `wrangler pages dev` + local D1 nyata dan gagal keras (`process.exit(1)`) jika satu saja ketentuan meleset.
  </action>
  <verify>
    npm run build; npm run d1:migrate:local; npm run d1:seed:dev; npm run test:phase2
  </verify>
  <done>
    Seluruh 9 skenario di `scripts/verify-phase2.mjs` mencetak `PASS` dengan exit code 0 terhadap local `wrangler pages dev` + local D1.
  </done>
</task>

<task type="checkpoint:human-verify">
  <name>Task 2: Verifikasi Browser DevTools (Storage Mode Lab, Logout Wipe, & Visual 3 Portal)</name>
  <files>
    src/pages/LoginPage.jsx
    src/pages/portal/StudentDashboard.jsx
    src/pages/portal/InstructorDashboard.jsx
    src/pages/portal/AdminDashboard.jsx
  </files>
  <action>
    Jalankan `npm run pages:dev` dan minta pengguna memverifikasi langsung di browser (Chrome/Edge DevTools):
    1. **Mode Komputer Lab:** Login di `/login` dengan mencentang *"Saya memakai komputer lab/bersama"* → cek DevTools Application tab bahwa data tersimpan di `sessionStorage` (bukan `localStorage`).
    2. **Reload 0-Read:** Tekan F5 di dasbor Siswa → cek DevTools Network tab bahwa hanya `/api/auth/me` dan `/api/version` yang dipanggil (keduanya ber-header `X-D1-Reads: 0`), tidak ada panggilan `/api/student/sync`.
    3. **Pembersihan Cache Logout:** Klik tombol **Keluar (Logout)** → cek DevTools Application tab bahwa seluruh key `lpklibra_portal_v2_*` bersih dari `localStorage` dan `sessionStorage`.
    4. **Visual Desktop & Mobile (`375px`):** Cek tampilan Warm Tech-Education dasbor Siswa, Instruktur (termasuk draf raport & tab Arsip), dan Admin (1-Read summary & tombol Cari).
  </action>
  <verify>
    Konfirmasi lulus visual & DevTools dari pengguna
  </verify>
  <done>
    Pengguna mengonfirmasi seluruh 4 poin verifikasi browser lulus tanpa kendala.
  </done>
</task>

</tasks>

<verification>
After all tasks, verify:
- [ ] `npm run test:phase2` lulus 9/9 skenario secara empiris
- [ ] Verifikasi browser DevTools (storage lab, 0-Read reload, Logout wipe, visual responsif) disetujui
</verification>

<success_criteria>
- [ ] Fase 2 siap ditutup dan diverifikasi via `/verify 2`
</success_criteria>
