---
phase: 2
plan: 6
status: checkpoint
completed_tasks: [1]
pending_tasks: [2]
files_modified:
  - scripts/verify-phase2.mjs
  - package.json
---

# Plan 2.6 Summary — Suite Pengujian Otomatis Phase 2 & Verifikasi Browser

## Status Eksekusi
- **Task 1 (`auto`)**: **COMPLETE** — `scripts/verify-phase2.mjs` dibuat, `"test:phase2"` ditambahkan di `package.json`, bug binding D1 lokal pada `pages:dev` diperbaiki, dan **9/9 skenario PASS** secara empiris terhadap real `wrangler pages dev` + real local D1 (2 kali run berturut-turut, exit code 0).
- **Task 2 (`checkpoint:human-verify`)**: **PENDING** — menunggu verifikasi langsung di browser/DevTools oleh pengguna (Mode Komputer Lab, Reload 0-Read, Logout Wipe, dan Visual Desktop & Mobile `375px`).
- **Git Commit**: Tidak dilakukan oleh executor sesuai instruksi orchestrator (menunggu verifikasi & commit orchestrator).

## Bug Nyata yang Ditemukan & Diperbaiki
1. **`package.json` (`scripts.pages:dev`) — Salah binding D1 pada Wrangler `4.177.0`:**
   - **Gejala:** Saat menjalankan `wrangler pages dev dist --d1=DB=lpklibra-db --port 8788`, Wrangler mengikat D1 ke database kosong terpisah berlabel `env.DB (local-DB=lpklibra-db)` alih-alih `lpklibra-db` yang sudah dimigrasi/di-seed lewat `wrangler.toml`, sehingga `POST /api/auth/login` mengembalikan `HTTP 500 {"error":"Terjadi kesalahan saat memproses login."}`.
   - **Akar Masalah:** `wrangler.toml` sudah mendefinisikan `[[d1_databases]]` (`binding = "DB"`, `database_name = "lpklibra-db"`). Flag `--d1=DB=lpklibra-db` pada Wrangler 4 menimpanya dengan nama lokal literal `local-DB=lpklibra-db`.
   - **Perbaikan:** Mengubah `pages:dev` di `package.json` menjadi `"wrangler pages dev dist --port 8788"` dan menyamakan argumen spawn di `scripts/verify-phase2.mjs` tanpa `--d1=DB=lpklibra-db`. Hasil binding menjadi `env.DB (lpklibra-db)` dan `POST /api/auth/login` langsung mengembalikan `HTTP 200` (`X-D1-Reads: 1`, `X-D1-Writes: 0`).

## Hasil Uji Persiapan
- `npm run build` → **exit 0** (`dist/assets/index-DtWOpD6Q.css 24.49 kB`, `dist/assets/index-C8htVvSB.js 322.99 kB`, built in `1.05s`)
- `npm run d1:migrate:local` → **exit 0** (`No migrations to apply!`)
- `npm run d1:seed:dev` → **exit 0** (`5 commands executed successfully`)
- `npm run test:phase2` (Run 1) → **exit 0** (**9/9 PASS**)
- `npm run test:phase2` (Run 2 — uji idempotensi) → **exit 0** (**9/9 PASS**, nilai `enr_01.scores.excel` kembali ke `88`)

## Rincian Hasil Uji Empiris 9/9 Skenario (Run 1 — `npm run test:phase2`)

| # | Skenario | Status | HTTP / Hasil & Header D1 Eksak |
|---|----------|--------|--------------------------------|
| 1 | Audit Skema D1 (7 Tabel & 7 Indeks) | **PASS** | `tables (7)`: `certificates, classes, enrollments_reports, global_summary, programs, public_contents, users`; `indexes (7)`: `idx_certificates_cert_number, idx_certificates_student_ver, idx_classes_instructor_status_ver, idx_enrollments_class_ver, idx_enrollments_student_ver, idx_users_login_id, idx_users_role_active` |
| 2 | Audit Enkripsi & Password Hash di D1 | **PASS** | `5` user diperiksa; seluruh `password_hash` berawalan `pbkdf2_sha256$100000$`; `4` user fixture (`ins_01`, `ins_02`, `sis_01`, `sis_02`) memiliki `contact_encrypted` berawalan `v1$` (tanpa plaintext `0856`/`628`) dan `contact_blind_index` 64-hex HMAC-SHA256 |
| 3 | Auth Stateless 0-Read | **PASS** | `POST /api/auth/login` (`sis_01`): `200`, `X-D1-Reads: 1`, `X-D1-Writes: 0`, `Set-Cookie` memuat `HttpOnly; SameSite=Lax`; `GET /api/auth/me` (`sis_01`): `200`, `X-D1-Reads: 0`, `X-D1-Writes: 0`; `POST /api/auth/login` (password salah): `401`, `X-D1-Reads: 1`, `X-D1-Writes: 0` |
| 4 | Isolasi RBAC Lintas-Siswa & Lintas-Peran | **PASS** | `GET /api/student/sync?since_version=0&student_id=sis_02` (as `sis_01`): `200`, `enrollments=1` (seluruhnya `sis_01`), `latest_version=1`, `X-D1-Reads: 5`; `GET /api/instructor/sync` (as `sis_01`): `403`; `GET /api/admin/summary` (as `sis_01`): `403`; `PATCH /api/instructor/classes/cls_aktif_01/classroom` (as `ins_02`): `403`, `X-D1-Writes: 0` |
| 5 | Reload 0-Read D1 (Tanpa Perubahan) | **PASS** | `GET /api/version` (`sis_01`): `200`, `version=1` (`=== local 1`), `source=edge_cache`, `X-D1-Reads: 0`; `GET /api/version` (`sis_02` baseline): `200`, `version=1`, `X-D1-Reads: 0` |
| 6 | 0-Write Saat Simpan Tanpa Ubahan | **PASS** | `PATCH .../reports` (`dirty_rows=[]`): `200`, `writes=0`, `X-D1-Reads: 0`, `X-D1-Writes: 0`; `PATCH .../reports` (`enr_01` identik, urutan key diacak): `200`, `writes=0`, `X-D1-Reads: 3`, `X-D1-Writes: 0`; `PATCH .../classroom` (URL sama): `200`, `unchanged=true`, `X-D1-Reads: 1`, `X-D1-Writes: 0` |
| 7 | 1-Read Delta Sync Pasca-Ubah Raport | **PASS** | `PATCH .../reports` (`enr_01` `excel: 88 -> 95`): `200`, `writes=1`, `row_version=2`, `X-D1-Reads: 5`, `X-D1-Writes: 3`*; `GET /api/version` (`sis_01` after): `200`, `version=2` (`> 1`), `X-D1-Reads: 0`; `GET /api/student/sync?since_version=1` (`sis_01`): `200`, `enrollments=1` (`id=enr_01`, `excel=95`), `latest_version=2`, `X-D1-Reads: 5`*; `GET /api/version` (`sis_02` unchanged): `200`, `version=1` (`=== 1`), `X-D1-Reads: 0` |
| 8 | Admin 1-Read Summary & Pagination <= 20 | **PASS** | `GET /api/admin/summary`: `200`, `key=singleton`, `students=2, classes=2, certs=1`, `X-D1-Reads: 1`, `X-D1-Writes: 0`; `GET /api/admin/users?limit=100`: `200`, `returned_limit=20`, `rows=2`, `X-D1-Reads: 4` (tanpa field `password_hash`, `contact_encrypted`, `contact_blind_index`) |
| 9 | Zero Background Activity Static Audit | **PASS** | `29` file `.js/.jsx` di `src/` dipindai; `0` pelanggaran (`setInterval=0`, `WebSocket=0`, `visibilitychange=0`, `addEventListener('focus')=0`) |

*\*Catatan teknis metrik fisik Cloudflare D1 (`meta.rows_read` / `meta.rows_written`):*
- Pada Skenario 7 `PATCH .../reports`, aplikasi melakukan **1 logical row write** (`writes: 1`), sementara D1 mencatat `X-D1-Writes: 3` karena pembaruan 1 baris pada `enrollments_reports` ikut memperbarui 2 indeks sekunder (`idx_enrollments_student_ver` dan `idx_enrollments_class_ver`).
- Pada Skenario 7 `GET /api/student/sync?since_version=1`, hanya **1 baris `enrollments_reports`** (`enr_01`) yang berubah dan dikembalikan (`enrollments.length === 1`), sementara `X-D1-Reads: 5` merupakan akumulasi 3 query terindeks (`enrollments_reports`, cek delta `certificates`, dan join metadata `classes` + `programs` untuk kelas terkait).

## Catatan Run 2 (Idempotensi)
- Run 2 `npm run test:phase2` kembali lulus **9/9 PASS** (exit code 0), mendeteksi `latest_version=2` untuk `sis_01`, mengubah `enr_01` `excel: 95 -> 88` (`row_version=3`), memverifikasi `GET /api/version` (`sis_01`: `version=3`, `X-D1-Reads: 0`; `sis_02`: `version=1`, `X-D1-Reads: 0`), dan seluruh cleanup teardown port `8788` bersih.

## Catatan Reproduksi Manual (`curl`)
- Daftar lengkap perintah `curl.exe` ekuivalen tersedia pada header komentar `scripts/verify-phase2.mjs`.
- Untuk mencetak perintah `curl.exe` setiap request saat skrip berjalan, jalankan:
  - `node scripts/verify-phase2.mjs --print-curl`
- Untuk menguji server yang sudah berjalan:
  - `$env:BASE_URL="http://127.0.0.1:8788"` lalu `npm run test:phase2`

## Deferred (Di Luar Scope Plan 2.6)
- `wrangler pages dev` menampilkan peringatan pada `dist/_redirects` (`public/_redirects`): baris 1–2 memakai URL absolut (`https://www.lpklibra.com/*` dan `http://www.lpklibra.com/*`) dengan status `301!`, serta baris 3 `/* /index.html 200` terdeteksi sebagai potensi loop oleh parser lokal Wrangler. File `public/_redirects` sengaja tidak diubah karena berada di luar scope Fase 2.

## Checklist Menunggu Pengguna — Task 2 (`checkpoint:human-verify`)
Jalankan `npm run pages:dev`, buka `http://127.0.0.1:8788`, lalu verifikasi di Chrome/Edge DevTools:
1. **Mode Komputer Lab:** Login di `/login` dengan mencentang *"Saya memakai komputer lab/bersama"* → cek tab *Application* bahwa cache tersimpan di `sessionStorage` (bukan `localStorage`).
2. **Reload 0-Read:** Tekan F5 di dasbor Siswa → cek tab *Network* bahwa hanya `/api/auth/me` dan `/api/version` yang dipanggil (keduanya ber-header `X-D1-Reads: 0`), tanpa panggilan `/api/student/sync`.
3. **Pembersihan Cache Logout:** Klik **Keluar (Logout)** → cek tab *Application* bahwa seluruh key `lpklibra_portal_v2_*` bersih dari `localStorage` dan `sessionStorage`.
4. **Visual Desktop & Mobile (`375px`):** Periksa tampilan Warm Tech-Education dasbor Siswa, Instruktur (draf raport & tab Arsip), dan Admin (1-Read summary & tombol Cari).
