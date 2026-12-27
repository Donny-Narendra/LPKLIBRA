# Roadmap — LPK Libra v2

> **Spec Reference:** `.gsd/SPEC.md` (`FINALIZED`) & `.agents/product-marketing.md`  
> **Domain & Stack:** `https://lpklibra.com` (301 dari `www.lpklibra.com`), Cloudflare Pages (Vite + React + Tailwind), Cloudflare Pages Functions, Cloudflare Edge Cache, Cloudflare D1  
> **Last Updated:** 2026-12-27

---

## Milestone: LPK Libra v2 — Web Marketing Hangat & Portal Akademik Hemat Kuota D1

### Phase 1: Marketing Publik & UI/UX Hangat (0 Read D1)
- **Status:** `Complete (Kode & Verifikasi Otomatis Selesai; Sisa Non-Kode: 3 Placeholder .agents/product-marketing.md & Checklist Pra-Deploy)`
- **Objective:**
  - Menerapkan desain *Warm Tech-Education* (latar putih hangat / *off-white* krem sangat muda, biru tua tenang untuk judul/navigasi, aksen oranye terakota hangat atau kuning madu lembut untuk CTA utama, hijau lembut untuk status valid/lulus/tersinkron).
  - Menata navigasi publik ringkas (maks. 6–7 tautan: *Beranda*, *Perkantoran & Bisnis*, *Robotika*, *Kreasi Alumni*, *Blog*, *Cek Sertifikat*, dan tombol **Masuk**).
  - Menerapkan hierarki pemasaran sesuai `.gsd/SPEC.md` & `.agents/product-marketing.md`:
    - **Prioritas 1A (Panggung Utama):** Perkantoran Modern — Microsoft Office & Google Workspace (program kilat 2 minggu *"Cendekiawan Digital"*, kelas maks. 8 orang).
    - **Prioritas 1B (Panggung Utama — Spesialis Bisnis):** Aplikasi Bisnis — ERP, Pengelolaan Toserba & Koperasi (jalur B2C & B2B).
    - **Prioritas 2 (Pilar Sekunder — STEM & Rekayasa):** Kelompok Robotika dengan urutan sub-prioritas: *(1) Kelas & Ekskul Pelajar/Sekolah* → *(2) Jasa Rancang Bangun & Otomasi Custom* → *(3) Penjualan Kit Robotika* terhubung ke `/marketplace`.
  - Membangun blok kepercayaan (2.500+ alumni, kelas maks. 8 orang, fasilitas laptop & internet cepat, parkir aman, uji kompetensi gratis, lokasi 750 m dari Benteng Van den Bosch).
  - Menerapkan rute WhatsApp otomatis (*pre-filled routing* ke `0856-34-93-0-93`) berbeda per jalur minat tanpa menyentuh D1.
  - Menata halaman `/blog`, `/marketplace` (*Kreasi Alumni & Kit Robotika*), kerangka halaman Cek Keaslian Sertifikat, serta konfigurasi redirect satu arah 301 `www.lpklibra.com` → `https://lpklibra.com`.
- **Verification Criteria:**
  - Uji tampilan responsif desktop & ponsel untuk seluruh halaman publik.
  - Uji redirect 301 `www` → root domain.
  - Bukti **0 transaksi ke D1** saat pengunjung menjelajahi seluruh halaman publik.

---

### Phase 2: Fondasi Database Cloudflare D1 (7 tabel, 7 indeks), Auth Stateless Terenkripsi, Penanda Versi Cloudflare Edge, & Portal 3 Peran
- **Status:** `Complete (Kode & 9/9 Verifikasi Otomatis PASS)`
- **Objective:**
  - Menyiapkan fondasi Cloudflare Pages Functions (`functions/`) dan konfigurasi `wrangler.toml` + binding Cloudflare D1.
  - Mengimplementasikan skema D1 sesuai kontrak: **7 tabel inti** (*Pengguna*, *Program & Jalur*, *Kelas / Angkatan*, *Kepesertaan & Raport* 1 baris + JSON terstruktur, *Sertifikat*, *Konten Publik & Etalase*, *Ringkasan & Versi Global* maks. 1 baris) dan **7 indeks esensial** (tanpa file biner di D1).
  - Mengimplementasikan **Autentikasi Stateless & Enkripsi Data Pribadi**: password hashing satu arah, enkripsi data kontak sensitif (+ *blind index* opsional), cookie sesi `HttpOnly` bertanda tangan kriptografi (**0 Read D1** antarhalaman), dan filter isolasi pemilik di sisi server.
  - Mengimplementasikan **Mekanisme Reload Pintar — Penanda Versi di Cloudflare Edge (Opsi B)**: cache persisten browser (`localStorage`/`IndexedDB`), cek penanda versi Edge saat reload (**0 Read D1** jika sama), *Versioned Delta Sync* jika ada perubahan, tombol manual **"Cek Pembaruan"**, serta **larangan total aktivitas latar belakang** (*no polling, no heartbeat, no WebSocket, no live search per ketikan, no auto-save*).
  - Mengimplementasikan **Patch-Only Write** (*client-side diff*, batal jika tanpa perubahan = **0 Write**, update cache lokal dari respons tanpa baca ulang D1) dan **pengamanan laptop lab bersama** (centang `sessionStorage` di `/login` + pembersihan total cache saat Logout).
  - Membangun portal 3 peran dari satu gerbang `/login`:
    - **Siswa:** Raport nilai & catatan instruktur, tautan Google Classroom kelasnya, tombol "Cek Pembaruan", isolasi ID sendiri.
    - **Instruktur:** Daftar kelas berstatus `aktif` miliknya (maks. 8 siswa/kelas), tab Arsip tidak dimuat otomatis, update 1 tautan Google Classroom per kelas, input nilai raport dengan draf lokal & *batch dirty save*.
    - **Admin:** Dasbor ringkasan 1 baris *counter* (**1 Read**), kelola akun (pagination maks. 20 baris berbasis indeks), kelola kelas/angkatan, dan manajemen draf konten publik.
- **Verification Criteria:**
  - Uji isolasi akses antar-siswa (tidak dapat membaca data siswa lain).
  - Uji *reload* tanpa perubahan menghasilkan **0 Read D1**.
  - Uji *reload* pasca-perubahan raport hanya membaca **1 baris berubah**.
  - Uji simpan formulir tanpa perubahan menghasilkan **0 Write D1**.
  - Uji pembersihan penuh cache lokal (`localStorage` / `sessionStorage` / `IndexedDB`) saat Logout.

---

### Phase 3: Sertifikasi Online (PDF Client-Side + Edge Cache), Publikasi Edge Admin, & Audit Kuota D1
- **Status:** `Complete`
- **Objective:**
  - Mengimplementasikan penerbitan sertifikat massal per angkatan oleh Admin dengan *snapshot* paten nama program & rincian kompetensi (cek sertifikat = 1 baris tanpa *join*).
  - Mengimplementasikan perakitan dan unduh **PDF e-sertifikat di sisi browser (*client-side*)** pada dasbor Siswa (0 penyimpanan biner di D1).
  - Mengimplementasikan halaman publik **Cek Keaslian Sertifikat Online** dengan **Cloudflare Edge Cache** (1 *Read* D1 pertama untuk nomor sertifikat baru, lalu **0 Read D1** untuk pengecekan ulang).
  - Mengimplementasikan tombol **"Publikasikan ke Website"** di panel Admin untuk menyegarkan *Edge Cache* konten publik (`/blog`, `/marketplace`, dan konten marketing) beserta pembaruan versi publikasi global.
  - Melakukan **audit kuota baca/tulis D1** pada simulasi operasional harian (kunjungan publik, login, reload, input nilai, penerbitan & cek sertifikat).
- **Verification Criteria:**
  - Uji validasi nomor sertifikat: **1 Read D1** pada pengecekan pertama, **0 Read D1** pada pengecekan ulang via Edge Cache.
  - Uji unduh PDF e-sertifikat berjalan mulus di ponsel & laptop.
  - Laporan audit baca/tulis D1 pada simulasi operasional harian lolos batas efisiensi kuota.

---

### Phase 4: Pemantauan KPI & Progres Siswa + Portal Orang Tua (8 Tabel Inti, Tetap 7 Indeks Sekunder)
- **Status:** `Complete (Kode & Verifikasi Otomatis 100% PASS)`
- **Objective:**
  - Menambahkan secara resmi tabel ke-8 `student_progress` (1 siswa = 1 baris JSON, akses langsung via Primary Key `student_id`, **0 indeks sekunder baru** sehingga skema D1 tetap memiliki TEPAT 7 indeks sekunder esensial).
  - Membangun autentikasi stateless khusus Orang Tua (`libra_parent_session`, PBKDF2-SHA256 PIN + rate limit 5 gagal/15 menit di Edge Cache) dan halaman pantau khusus `/pantau-progres`.
  - Menerapkan isolasi ketat kolom `pembayaran_json` (hanya `admin` & `orang_tua`) dan Edge Cache terpisah peran (`parent` vs `student`) + Penanda Versi Edge (`progress:ver:<student_id>`) untuk **0 Read D1** saat reload tanpa perubahan.
  - Menerapkan endpoint tulis 1-Write column-scoped update untuk Admin (pembayaran, tugas alumni, reset PIN) & Instruktur (absensi, materi, tugas/tes, tugas alumni, catatan mentor + Smart Paste Google Sheets 100% client-side).
  - Menambahkan tab "Progres Belajar" di Portal Siswa (4 pilar akademik tanpa pembayaran).
- **Verification Criteria:**
  - `sqlite_master` memverifikasi TEPAT 8 tabel inti dan TEPAT 7 indeks sekunder.
  - Uji E2E `scripts/verify-progress-kpi.mjs` dan `scripts/verify-phase3.mjs` lulus 100%.

---

## Sisa Item Non-Kode (Pra-Deploy Produksi)
- [ ] Pengisian 3 placeholder di `.agents/product-marketing.md`.
- [ ] Checklist pra-deploy produksi (konfigurasi secrets/env Cloudflare, migrasi D1 remote, verifikasi redirect 301 `www.lpklibra.com` → `https://lpklibra.com`, dan uji visual akhir).
