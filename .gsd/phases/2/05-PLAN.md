---
phase: 2
plan: 5
wave: 3
depends_on:
  - "2.3"
  - "2.4"
files_modified:
  - src/lib/portalStorage.js
  - src/lib/portalApi.js
  - src/lib/syncEngine.js
  - src/components/PortalLayout.jsx
  - src/pages/LoginPage.jsx
  - src/pages/portal/StudentDashboard.jsx
  - src/pages/portal/InstructorDashboard.jsx
  - src/pages/portal/AdminDashboard.jsx
  - src/App.jsx
autonomous: true

must_haves:
  truths:
    - "Engine cache lokal memilih sessionStorage saat centang komputer lab/bersama aktif dan localStorage saat normal, menyimpan data + last_synced_version"
    - "Saat reload (F5), portal merender cache lokal instan → cek GET /api/version (0 Read D1) → STOP jika versi sama, atau Delta Sync jika versi Edge lebih baru"
    - "ZERO aktivitas latar belakang di seluruh src/: tidak ada setInterval polling, WebSocket, window focus/visibilitychange auto-refetch, live search per ketikan, atau auto-save per ketikan"
    - "Logout membersihkan total seluruh cache portal di localStorage & sessionStorage serta memanggil POST /api/auth/logout"
    - "Portal Siswa, Instruktur (kelas aktif vs tab Arsip lazy, link Google Classroom, draf lokal + client-side diff 0-Write + batch dirty save + 0-Read pasca-simpan), dan Admin (1-Read summary, menu lazy, pencarian eksplisit tombol Cari/Enter maks 20 baris, form kelas & batch siswa) beroperasi penuh dengan UI Warm Tech-Education"
  artifacts:
    - "src/lib/portalStorage.js"
    - "src/lib/portalApi.js"
    - "src/lib/syncEngine.js"
    - "src/components/PortalLayout.jsx"
    - "src/pages/portal/StudentDashboard.jsx"
    - "src/pages/portal/InstructorDashboard.jsx"
    - "src/pages/portal/AdminDashboard.jsx"
---

# Plan 2.5: Client Sync Engine (0-Read Reload), Gerbang Login Lab-Safe, & UI 3 Portal

<objective>
Menghubungkan antarmuka React (Warm Tech-Education) dengan backend Cloudflare Pages Functions melalui engine cache lokal + Penanda Versi Edge (0-Read saat reload), gerbang `/login` tunggal yang mengarahkan ke 3 peran, serta dasbor lengkap untuk **Siswa**, **Instruktur**, dan **Admin** dengan disiplin *Zero Background Activity* dan *Patch-Only Write*.

Purpose: Memberikan pengalaman portal yang instan (render lokal dulu), aman untuk komputer lab bersama, dan terbukti hemat kuota D1.
Output: Modul `src/lib/*`, `src/components/PortalLayout.jsx`, 3 halaman dasbor di `src/pages/portal/*`, serta update `src/pages/LoginPage.jsx` dan `src/App.jsx`.
</objective>

<context>
Load for context:
- `.gsd/SPEC.md` (Bagian 3, 4, 5)
- `src/App.jsx`, `src/pages/LoginPage.jsx`, `tailwind.config.js`
- `functions/api/auth/*`, `functions/api/version.js`, `functions/api/student/sync.js`, `functions/api/instructor/*`, `functions/api/admin/*`
</context>

<tasks>

<task type="auto">
  <name>Task 1: Client Storage, Sync Engine (0-Read Reload), Login Integrasi, & PortalLayout</name>
  <files>
    src/lib/portalStorage.js
    src/lib/portalApi.js
    src/lib/syncEngine.js
    src/components/PortalLayout.jsx
    src/pages/LoginPage.jsx
    src/App.jsx
  </files>
  <action>
    1. `src/lib/portalStorage.js`:
       - Prefix key tetap: `lpklibra_portal_v2_`.
       - `getActiveStorage(isLabComputer)`: kembalikan `window.sessionStorage` jika `isLabComputer === true`, atau `window.localStorage` jika `false`. Simpan flag mode storage di `sessionStorage` (`lpklibra_portal_v2_mode = 'lab'`) / `localStorage` (`'normal'`).
       - `readPortalCache(userId)`, `writePortalCache(userId, payload)` (menyimpan `{ data, last_synced_version, synced_at }`).
       - `clearAllPortalCaches()`: hapus SEMUA key berawalan `lpklibra_portal_v2_` dari **keduanya** `localStorage` dan `sessionStorage` agar tidak ada sisa data saat Logout di komputer lab bersama.
    2. `src/lib/portalApi.js`:
       - Wrapper `fetch` dengan `credentials: 'include'` (mengirim cookie `HttpOnly` otomatis), parsing JSON aman, dan mengekstrak header diagnostic `x-d1-reads` & `x-d1-writes` untuk ditampilkan pada badge status sinkronisasi.
    3. `src/lib/syncEngine.js`:
       - `syncPortalWithEdge({ role, userId, isLabComputer, forceDelta = false, onLocalReady })`:
         1. Baca cache lokal → langsung panggil `onLocalReady(cached)` agar layar tampil instan.
         2. Panggil `GET /api/version` (**0 Read D1**).
         3. Jika `!forceDelta && cached && edgeVersion !== null && edgeVersion <= cached.last_synced_version`:
            - STOP seketika! Kembalikan `{ data: cached.data, version: cached.last_synced_version, status: 'up_to_date_0_read', d1Reads: 0 }`.
         4. Jika `forceDelta || !cached || edgeVersion === null || edgeVersion > cached.last_synced_version`:
            - Panggil endpoint Delta Sync (`/api/student/sync?since_version=...` atau `/api/instructor/sync?since_version=...`).
            - Patch/merge baris baru ke data lokal berdasarkan `id`, simpan ke storage dengan `last_synced_version = res.latest_version`.
            - Kembalikan `{ data: merged, version: res.latest_version, status: 'synced_delta', d1Reads: res.d1Reads }`.
    4. `src/components/PortalLayout.jsx`:
       - Tata letak dasbor *Warm Tech-Education* (`bg-warm-canvas`, sidebar desktop `navy-primary` / putih bersih, menu bawah ringkas untuk ponsel).
       - Sapaan personal (`display_name` + badge peran), indikator status sinkronisasi hijau lembut (`status-green`), tombol **Keluar (Logout)** yang memanggil `clearAllPortalCaches()` + `POST /api/auth/logout` lalu redirect ke `/login`.
    5. Perbarui `src/pages/LoginPage.jsx`:
       - Hubungkan form ke `POST /api/auth/login` dengan `{ login_id, password, shared_computer }`.
       - Simpan profil sesi ringan ke `sessionStorage` (jika `shared_computer=true`) atau `localStorage` dan redirect otomatis sesuai peran:
         - `siswa` → `/portal/siswa`
         - `instruktur` → `/portal/instruktur`
         - `admin` → `/portal/admin`
       - Tampilkan pesan error ramah berbahasa Indonesia jika kredensial salah.
    6. Perbarui `src/App.jsx`:
       - Tambahkan rute `/portal/siswa`, `/portal/instruktur`, `/portal/admin` dengan guard `ProtectedPortalRoute` yang mengecek `/api/auth/me` (0 Read D1) jika state sesi belum di memori, dan sembunyikan Navbar/Footer/FloatingWhatsApp publik saat berada di rute `/portal/*` agar dasbor bersih.

    AVOID: Memasang `setInterval`, `window.addEventListener('focus', ...)`, `document.addEventListener('visibilitychange', ...)`, atau `WebSocket` di `syncEngine.js` maupun komponen portal mana pun.
  </action>
  <verify>
    npm run build; $hits = Select-String -Path src\**\*.js, src\**\*.jsx -Pattern "setInterval|WebSocket|visibilitychange|addEventListener\('focus'"; if ($hits) { $hits; exit 1 } else { Write-Output "ZERO_BG_ACTIVITY_OK" }
  </verify>
  <done>
    Build lulus dan grep statis mengonfirmasi 0 aktivitas latar belakang di seluruh `src/`.
  </done>
</task>

<task type="auto">
  <name>Task 2: UI Portal Siswa & Portal Instruktur (Draf Lokal, Client-Side Diff 0-Write, Batch Dirty Save)</name>
  <files>
    src/pages/portal/StudentDashboard.jsx
    src/pages/portal/InstructorDashboard.jsx
  </files>
  <action>
    1. `src/pages/portal/StudentDashboard.jsx`:
       - Pada mount (hanya sekali, bukan polling), jalankan `syncPortalWithEdge({ role: 'siswa', ... })`.
       - Tampilkan:
         - Banner status sinkronisasi (mis. `"Tersinkron (0 Read D1)"` atau `"Diperbarui dari server"`) + tombol manual cadangan **"Cek Pembaruan"** (`forceDelta = false` cek Edge dulu, atau opsi cek ulang eksplisit).
         - Daftar kelas & raport nilai siswa: nama program, kode angkatan, jadwal, status kelulusan, **tombol buka tautan Google Classroom** (`target="_blank" rel="noopener noreferrer"` dari `classroom_url` kelas), rincian nilai modul & catatan instruktur dari `report_json`.
         - Daftar sertifikat miliknya (nomor sertifikat, tanggal terbit, status valid, badge "Unduh PDF aktif di Fase 3").
    2. `src/pages/portal/InstructorDashboard.jsx`:
       - Pada mount, jalankan `syncPortalWithEdge({ role: 'instruktur', ... })` — hanya memuat kelas berstatus `aktif`.
       - Sediakan 2 tab: **Kelas Aktif** (default) dan **Arsip Kelas** (lazy load: baru memanggil `GET /api/instructor/sync?scope=archive` saat tab Arsip diklik pertama kali!).
       - Pada kelas aktif yang dipilih:
         - **Form Tautan Google Classroom (level kelas):** bandingkan nilai input dengan `class.classroom_url` awal (*client-side diff*). Jika tidak berubah, batalkan request (**0 Write**) dan beri info *"Tidak ada perubahan"*. Jika berubah, panggil `PATCH /api/instructor/classes/:id/classroom` dan langsung patch cache lokal dari respons (**0 Read pasca-simpan**).
         - **Editor Raport 8 Siswa (Draf Lokal + Batch Dirty Save):**
           - Simpan salinan awal (`originalReportsById`) dan salinan editan lokal (`draftReportsById`) di state React (TIDAK ADA auto-save onChange!).
           - Hitung `dirtyRows` secara *client-side diff* (bandingkan `completion_status` dan canonical `report_json` tiap siswa terhadap `originalReportsById`).
           - Tampilkan indikator jumlah siswa yang belum disimpan (mis. *"2 siswa memiliki perubahan belum disimpan"*).
           - Klik tombol **"Simpan Nilai"**:
             - Jika `dirtyRows.length === 0` → JANGAN kirim fetch (**0 Write**), tampilkan notifikasi *"Tidak ada perubahan nilai untuk disimpan"*.
             - Jika `dirtyRows.length > 0` → kirim `PATCH /api/instructor/classes/:id/reports` berisi HANYA `dirtyRows`. Saat sukses, langsung update `originalReportsById`, `draftReportsById`, dan cache lokal (`writePortalCache`) dari respons simpan tanpa Read ulang ke D1 (**0 Read pasca-simpan**).

    AVOID: Melakukan `useEffect` auto-save saat mengetik nilai raport, memanggil `/api/instructor/sync` ulang setelah simpan nilai, atau memuat kelas Arsip secara otomatis saat halaman dibuka.
  </action>
  <verify>
    npm run build; Select-String -Path src/pages/portal/InstructorDashboard.jsx -Pattern "dirtyRows|originalReports|scope=archive"
  </verify>
  <done>
    Portal Siswa dan Instruktur ter-build bersih dengan draf lokal, client-side diff 0-Write, batch dirty save, lazy Arsip, dan 0-Read pasca-simpan.
  </done>
</task>

<task type="auto">
  <name>Task 3: UI Portal Admin (1-Read Summary, Lazy Menu, Explicit Search <=20, Batch Angkatan)</name>
  <files>
    src/pages/portal/AdminDashboard.jsx
  </files>
  <action>
    Buat `src/pages/portal/AdminDashboard.jsx`:
    1. **Tab Beranda (default saat buka):**
       - Hanya memanggil `GET /api/admin/summary` (**1 Read D1** — membaca 1 baris `global_summary`).
       - Menampilkan 3 kartu ringkasan: Siswa Aktif, Kelas Aktif, Sertifikat Terbit, plus versi publikasi global & tombol muat ulang manual.
       - DILARANG memuat daftar siswa, kelas, atau sertifikat saat tab Beranda aktif!
    2. **Navigasi Menu Lazy (4 tab):** *Ringkasan*, *Kelola Pengguna*, *Kelas & Angkatan*, *Cari Sertifikat*. Data tiap tab baru di-fetch saat tab tersebut diklik.
    3. **Tab Kelola Pengguna:**
       - Filter peran (`siswa`/`instruktur`/`admin`) + form pencarian eksplisit (input + tombol **Cari** / submit `Enter` — **DILARANG live search onChange**!).
       - Tabel terpaginasi maks. 20 baris per halaman (tombol Sebelumnya / Berikutnya).
       - Form **Tambah Akun Baru** (login_id, nama tampilan, peran, kata sandi, kontak WA/alamat dengan keterangan *"Kontak otomatis dienkripsi AES-GCM-256 di server"*). Setelah submit sukses, update daftar lokal & increment counter lokal tanpa refetch penuh.
    4. **Tab Kelas & Angkatan:**
       - Lazy load daftar kelas (maks 20 baris) + katalog program & instruktur saat tab dibuka.
       - Form **Buat Kelas Baru** (pilih program, pilih instruktur, kode angkatan, jadwal, link Google Classroom).
       - Form **Tambah Siswa Angkatan (Batch)** pada kelas terpilih: pilih hingga 8 siswa (checklist/multi-select dari hasil cari siswa), kirim sekali ke `POST /api/admin/classes/:id/enrollments`.
    5. **Tab Cari Sertifikat:**
       - Form pencarian nomor sertifikat eksplisit (submit via tombol **Cari** / `Enter`) + pagination maks 20 baris.

    AVOID: Memicu `fetch` di dalam `onChange` input pencarian (live search), memuat semua tab sekaligus saat Admin login, atau meminta `limit > 20`.
  </action>
  <verify>
    npm run build; Select-String -Path src/pages/portal/AdminDashboard.jsx -Pattern "onSubmit|/api/admin/summary|/enrollments"
  </verify>
  <done>
    Portal Admin ter-build bersih dengan beranda 1-Read, 4 tab lazy-loaded, pencarian eksplisit via `onSubmit`, pagination ≤ 20, dan form batch angkatan.
  </done>
</task>

</tasks>

<verification>
After all tasks, verify:
- [ ] `npm run build` lulus tanpa error/warning fatal
- [ ] Grep statis `src/` membuktikan ZERO `setInterval`, ZERO `WebSocket`, ZERO `visibilitychange` / `focus` auto-refetch
- [ ] Halaman publik (`/`, `/perkantoran-bisnis`, `/robotika`, `/marketplace`, `/blog`, `/cek-sertifikat`) tetap 0 transaksi ke `/api/*`
</verification>

<success_criteria>
- [ ] Semua 3 task terverifikasi
- [ ] Seluruh alur 3 portal siap diuji E2E & audit kuota D1 di Wave 4
</success_criteria>
