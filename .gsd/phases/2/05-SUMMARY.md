# Summary — Plan 2.5: Client Sync Engine (0-Read Reload), Gerbang Login Lab-Safe, & UI 3 Portal

> **Executed:** 2026-12-26  
> **Phase:** 2 — Wave 3 (`05-PLAN.md`)  
> **Status:** Complete (Siap di-commit oleh orchestrator setelah Wave 3)

---

## Ringkasan Eksekusi

Seluruh 3 task pada `05-PLAN.md` telah diimplementasikan sesuai kontrak JSON backend (`functions/api/*`), token desain Warm Tech-Education (`tailwind.config.js`), serta aturan *Zero Background Activity*, *Patch-Only Write*, dan *0-Read Reload*.

### Task 1: Client Storage, Sync Engine (0-Read Reload), Login Integrasi, & PortalLayout
- **`src/lib/portalStorage.js`** (baru)
  - Prefix key tetap `lpklibra_portal_v2_`.
  - Pemilihan storage Lab-Safe: `sessionStorage` saat mode komputer lab/bersama (`lpklibra_portal_v2_mode = 'lab'`), `localStorage` saat normal (`'normal'`).
  - Helper `setPortalSession`, `readPortalSession`, `readPortalCache`, `writePortalCache` (`{ data, last_synced_version, synced_at }`), dan `clearAllPortalCaches()` yang menghapus **seluruh** key berawalan `lpklibra_portal_v2_` dari **kedua** `localStorage` dan `sessionStorage`.
- **`src/lib/portalApi.js`** (baru)
  - Wrapper `fetch` tunggal dengan `credentials: 'include'`, parsing JSON aman, penanganan error jaringan/status non-OK, dan ekstraksi header `x-d1-reads` / `x-d1-writes`.
- **`src/lib/syncEngine.js`** (baru)
  - `syncPortalWithEdge({ role, userId, isLabComputer, forceDelta = false, onLocalReady })`:
    1. Render instan dari cache lokal (`onLocalReady`).
    2. Panggil `GET /api/version` (**0 Read D1**).
    3. STOP seketika saat `!forceDelta && cached && edgeVersion !== null && edgeVersion <= cached.last_synced_version` (`status: 'up_to_date_0_read'`, `d1Reads: 0`).
    4. Jika perlu sinkronisasi, panggil `/api/student/sync?since_version=...` atau `/api/instructor/sync?scope=active&since_version=...`, merge baris berdasarkan `id` (mempertahankan metadata parsial), dan simpan kembali ke storage aktif.
- **`src/components/PortalLayout.jsx`** (baru)
  - Tata letak Warm Tech-Education (`bg-warm-canvas`, sidebar desktop `navy-primary`, navigasi bawah ponsel).
  - Sapaan `display_name`, badge peran (+ badge `Komputer Lab` bila aktif), badge status hijau `status-green`, tombol manual **Cek Pembaruan**, dan tombol **Keluar (Logout)** yang memanggil `clearAllPortalCaches()` + `POST /api/auth/logout` lalu redirect ke `/login`.
- **`src/pages/LoginPage.jsx`** (diperbarui)
  - Terintegrasi ke `POST /api/auth/login` (`{ login_id, password, shared_computer }`), membersihkan sisa cache lama sebelum menyimpan sesi baru sesuai flag `shared_computer`, menampilkan pesan error ramah Bahasa Indonesia, dan mengarahkan otomatis ke `/portal/siswa`, `/portal/instruktur`, atau `/portal/admin`.
- **`src/App.jsx`** (diperbarui)
  - Menambahkan rute `/portal/siswa`, `/portal/instruktur`, dan `/portal/admin` dengan guard `ProtectedPortalRoute` yang mengecek `readPortalSession()` terlebih dahulu dan fallback ke `GET /api/auth/me` (**0 Read D1**) bila memori/storage kosong.
  - Menyembunyikan `Navbar`, `Footer`, dan `FloatingWhatsApp` publik saat rute diawali `/portal`. Halaman publik tetap 0 transaksi ke `/api/*`.

### Task 2: UI Portal Siswa & Portal Instruktur
- **`src/pages/portal/StudentDashboard.jsx`** (baru)
  - Menjalankan `syncPortalWithEdge({ role: 'siswa', ... })` sekali saat mount (tanpa polling).
  - Banner status sinkronisasi (`Tersinkron (0 Read D1)` / `Diperbarui dari server`) + tombol manual **Cek Pembaruan** (`forceDelta = false`).
  - Daftar kelas & raport: nama program, kode angkatan, jadwal, status kelulusan, tombol **Buka Google Classroom** (`target="_blank" rel="noopener noreferrer"`), rincian nilai modul dari `report_json` (mendukung format `{ scores, notes }` maupun flat) dipetakan ke judul `modules_json`, serta catatan instruktur.
  - Daftar sertifikat milik siswa dengan nomor sertifikat, tanggal terbit, status valid/dicabut, dan badge `Unduh PDF aktif di Fase 3`.
- **`src/pages/portal/InstructorDashboard.jsx`** (baru)
  - Menjalankan `syncPortalWithEdge({ role: 'instruktur', ... })` sekali saat mount — hanya kelas `aktif`.
  - Tab **Kelas Aktif** (default) dan **Arsip Kelas** (*lazy load*: baru memanggil `GET /api/instructor/sync?scope=archive&limit=20&offset=0` saat tab Arsip diklik pertama kali, mendukung `Muat Lebih Banyak`).
  - Form tautan Google Classroom level kelas dengan *client-side diff* (0 Write bila sama), validasi `https://classroom.google.com/` atau kosong, serta patch langsung state & cache lokal dari respons (`0 Read pasca-simpan`).
  - Editor raport siswa (maks. 8 siswa): draf lokal terpisah (`originalReportsById` vs `draftReportsById`), *canonical JSON diff* identik dengan backend, tombol **Simpan Nilai** tetap aktif untuk membuktikan short-circuit **0 Write** bila `dirtyRows.length === 0`, banner peringatan jumlah siswa yang belum disimpan + tombol **Batalkan Draf**, dan *batch dirty save* ke `PATCH /api/instructor/classes/:id/reports` yang mem-patch state & cache lokal langsung (`last_synced_version` dinaikkan ke `instructor_version`) tanpa Read ulang (**0 Read pasca-simpan**).
  - Safeguard `hasDirtyRef`: menekan **Cek Pembaruan** saat `up_to_date_0_read` tidak menimpa draf lokal yang belum disimpan.

### Task 3: UI Portal Admin
- **`src/pages/portal/AdminDashboard.jsx`** (baru)
  - **Beranda (default):** hanya memanggil `GET /api/admin/summary` (**1 Read D1**), menampilkan kartu Siswa Aktif, Kelas Aktif, Sertifikat Terbit, dan Versi Publikasi Global. Tidak memuat pengguna/kelas/sertifikat saat tab Beranda aktif.
  - **4 Tab Lazy:** *Ringkasan*, *Kelola Pengguna*, *Kelas & Angkatan*, *Cari Sertifikat*. Data tiap tab baru di-fetch saat diklik pertama kali.
  - **Kelola Pengguna:** filter peran, pencarian eksplisit via `<form onSubmit>` (tombol **Cari** / `Enter`, tanpa live search), pagination maks. 20 baris (`limit=20`), form **Tambah Akun Baru** dengan keterangan enkripsi `AES-GCM-256`, pembaruan daftar & counter lokal tanpa refetch penuh.
  - **Kelas & Angkatan:** lazy load kelas + katalog `programs` & `instructors` (`include_programs=1`), filter status, pagination maks. 20 baris, form **Buat Kelas Baru** dengan pembaruan daftar & counter lokal, serta form **Tambah Siswa Angkatan (Batch)** dengan pencarian siswa eksplisit (`onSubmit`) dan batas pilihan maks. **8 siswa** ke `POST /api/admin/classes/:id/enrollments`.
  - **Cari Sertifikat:** pencarian nomor sertifikat eksak eksplisit via `<form onSubmit>` + pagination maks. 20 baris.

---

## Verifikasi Empiris

| Pemeriksaan | Perintah | Hasil |
|-------------|----------|-------|
| Production Build | `npm run build` | Lulus (`dist/assets/index-C8htVvSB.js 322.99 kB`, exit 0, `1.04s`) |
| Zero Background Activity | `Select-String -Pattern "setInterval\|WebSocket\|visibilitychange\|addEventListener\('focus'"` di seluruh `src/**/*.{js,jsx}` | `ZERO_BG_ACTIVITY_OK` (exit 0) |
| Audit Timer & Direct Fetch | `Select-String -Pattern "setTimeout\|EventSource\|fetch\("` di `src/lib`, `src/pages/portal`, `src/components/PortalLayout.jsx` | Hanya 1 `fetch(` terpusat di `src/lib/portalApi.js` |
| Pola InstructorDashboard | `Select-String -Pattern "dirtyRows\|originalReports\|scope=archive"` | Terverifikasi lengkap (exit 0) |
| Pola AdminDashboard | `Select-String -Pattern "onSubmit\|/api/admin/summary\|/enrollments"` | Terverifikasi lengkap (exit 0) |
| Halaman Publik 0 API | `Select-String -Pattern "/api/"` pada semua halaman publik `src/pages/*.jsx` selain `LoginPage.jsx` | `PUBLIC_PAGES_0_API_OK` (exit 0) |

---

## Deviations & Catatan

- **Penyesuaian urutan build:** Build Task 1 sempat menunggu file `src/pages/portal/*` karena `src/App.jsx` mengimpor ketiganya langsung; seluruh build diverifikasi lulus bersih setelah Task 2 & 3 selesai.
- **Safeguard Draf Lokal Instruktur:** Menambahkan `hasDirtyRef` pada `InstructorDashboard.jsx` agar klik manual **Cek Pembaruan** saat status Edge `up_to_date_0_read` tidak menimpa draf lokal yang belum disimpan.
- **Komitmen Git:** Sesuai instruksi orchestrator, **tidak ada** `git add` atau `git commit` yang dijalankan di subagent ini.

## Files Created / Modified
- Created: `src/lib/portalStorage.js`
- Created: `src/lib/portalApi.js`
- Created: `src/lib/syncEngine.js`
- Created: `src/components/PortalLayout.jsx`
- Modified: `src/pages/LoginPage.jsx`
- Modified: `src/App.jsx`
- Created: `src/pages/portal/StudentDashboard.jsx`
- Created: `src/pages/portal/InstructorDashboard.jsx`
- Created: `src/pages/portal/AdminDashboard.jsx`
- Created: `.gsd/phases/2/05-SUMMARY.md`

## Deferred (Out of Scope)
- Pengujian E2E live browser/Wrangler dev & audit kuota D1 aktual dilakukan di Wave 4 (`06-PLAN.md`).
- Pembuatan & unduh PDF sertifikat client-side berada pada Fase 3.
