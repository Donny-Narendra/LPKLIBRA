# SPESIFIKASI SISTEM — LPK LIBRA v2 (`SPEC.md`)

| Atribut Dokumen | Keterangan |
| :--- | :--- |
| **Nama Proyek** | Peningkatan Sistem Web Marketing & Portal Akademik LPK Libra |
| **Status Spesifikasi** | **FINALIZED** |
| **Domain & Infrastruktur** | `https://lpklibra.com` (redirect satu arah 301 dari `www.lpklibra.com`), Cloudflare Pages (Vite + Tailwind), Cloudflare Edge Cache, dan Cloudflare D1 |
| **Dokumen Pendamping** | `.agents/product-marketing.md` sebagai acuan konsistensi *copywriting*, struktur halaman, dan optimasi konversi |

---

## 1. Visi & Profil Lembaga

LPK Libra (Libra Computer Ngawi) berlokasi di Jl. Raden Patah Gg Wijayakusuma No. 18, Ngawi (750 meter dari Benteng Van den Bosch), telah meluluskan lebih dari 2.500 alumni dengan keunggulan kelas kecil maksimal 8 peserta, fasilitas laptop dan internet cepat, area parkir aman, sertifikat resmi bervalidasi online, serta akses uji kompetensi gratis.

Versi 2 menyatukan dua fungsi strategis dalam satu aplikasi web yang ringan dan hemat biaya operasional:
* **Etalase Pemasaran yang Hangat & Terarah:** Meningkatkan tampilan publik agar ramah bagi pemula, rapi, dan memprioritaskan program Perkantoran Modern serta Aplikasi Bisnis (ERP, Toserba, Koperasi), diikuti Kelompok Robotika sebagai pilar inovasi.
* **Portal Akademik 3 Peran Hemat Kuota D1:** Menyediakan satu gerbang login untuk Admin, Instruktur, dan Siswa di atas Cloudflare D1 dengan disiplin ketat **0 *Read* D1 saat *reload*** melalui Penanda Versi di Cloudflare Edge, enkripsi data sensitif, serta delegasi materi belajar ke Google Classroom.

---

## 2. Hierarki Pemasaran & Struktur Halaman Publik

Seluruh alokasi ruang visual di beranda, urutan menu, dan bobot pesan pemasaran dikunci mengikuti piramida prioritas berikut:

| Urutan Prioritas | Kelompok Layanan | Audiens Utama | Janji Nilai & Fokus Utama |
| :--- | :--- | :--- | :--- |
| **Prioritas 1A (Panggung Utama)** | **Perkantoran Modern: Microsoft Office & Google Workspace** | Pencari kerja, karyawan, staf dinas/desa, pelajar & mahasiswa. | Pelatihan kilat 2 minggu menjadi *"Cendekiawan Digital"* yang menguasai standar kerja ganda (kantor konvensional & kolaborasi *cloud* modern) di kelas maks. 8 orang. |
| **Prioritas 1B (Panggung Utama — Spesialis Bisnis)** | **Aplikasi Bisnis: ERP, Pengelolaan Toserba & Koperasi** | Pencari kerja posisi admin/kasir/gudang/koperasi (B2C) serta pemilik toko ritel & pengurus koperasi (B2B). | Penguasaan alur operasional nyata kasir (POS), kontrol inventori, integrasi ERP dasar, pembukuan simpan pinjam, hingga laporan SHU koperasi (tersedia jalur individu & pelatihan staf lembaga). |
| **Prioritas 2 (Pilar Sekunder — STEM & Rekayasa)** | **Kelompok Robotika** dengan urutan sub-prioritas:<br>1. **Kelas & Ekskul Pelajar/Sekolah**<br>2. **Jasa Rancang Bangun & Otomasi Custom**<br>3. **Penjualan Kit Robotika** | Orang tua, siswa SD–SMK, sekolah mitra ekskul di Ngawi, instansi/UMKM pemesan alat otomasi, dan pembeli kit belajar. | Layar atas halaman Robotika fokus pada kelas & kemitraan ekskul sekolah; layar tengah menonjolkan studi kasus dan layanan rancang bangun custom sebagai bukti kepakaran; layar bawah menampilkan kit robotika siap rakit yang terhubung ke `/marketplace`. |

**Alur Konversi & Jembatan Navigasi:**
* **Rute WhatsApp Otomatis (*Pre-filled Routing*):** Tombol konsultasi/daftar menuju WhatsApp Admin (`0856-34-93-0-93`) membawa pesan pembuka berbeda sesuai minat (*Office & Google Workspace*, *ERP/Toserba/Koperasi*, *Kelas/Ekskul Robotika*, atau *Jasa Custom/Kit*) tanpa menyentuh kuota D1.
* **Sinergi Halaman Eksisting:** Mempertahankan `/blog` (artikel SEO lokal karier/bisnis & edukasi STEM), `/marketplace` (*Kreasi Alumni & Kit Robotika*), serta halaman Cek Keaslian Sertifikat Online yang menampilkan rincian kompetensi lulusan dari semua program.

---

## 3. Prinsip Desain UI/UX (*Warm Tech-Education*)

* **Palet Warna Hangat & Profesional:** Latar utama putih hangat (*off-white* / krem sangat muda) agar nyaman dibaca lama; warna primer biru tua tenang (*deep navy* / *slate blue*) untuk teks judul dan navigasi; aksen oranye terakota hangat atau kuning madu lembut khusus tombol aksi utama (*CTA*); hijau lembut untuk status valid/lulus/tersinkron.
* **Navigasi Publik Ringkas:** Maksimal 6–7 tautan di menu atas (*Beranda*, *Perkantoran & Bisnis*, *Robotika*, *Kreasi Alumni*, *Blog*, *Cek Sertifikat*, dan tombol **Masuk**).
* **Alur Layar Beranda:** Layar pertama didedikasikan penuh untuk Perkantoran Modern & Aplikasi Bisnis, diikuti dua kartu jalur Prioritas 1A & 1B, blok kepercayaan (2.500+ alumni, kelas maks. 8 orang, lokasi 750 m dari Benteng Van den Bosch), lalu blok sekunder Kelompok Robotika di bagian bawah.
* **Dasbor Internal Lugas:** Memakai *sidebar* bersih (desktop) dan menu bawah ringkas (ponsel) berbahasa Indonesia yang mudah dimengerti, sapaan personal, serta indikator status sinkronisasi yang jelas.
* **Pengamanan Laptop Lab Bersama:** Halaman login menyediakan centang *"Saya memakai komputer lab/bersama"* agar data hanya disimpan di memori sesi sementara (*sessionStorage*), dan tombol **Keluar (Logout)** wajib menghapus bersih seluruh cache lokal.

---

## 4. Hak Akses & Ruang Lingkup 3 Peran (RBAC)

Satu halaman login terpadu (`/login`) secara otomatis mengarahkan pengguna ke dasbor sesuai perannya:

| Grup Pengguna | Fitur Inti | Batasan Akses & Kontrol Kuota |
| :--- | :--- | :--- |
| **Pengunjung (Publik)** | Menjelajahi beranda, program Perkantoran & Bisnis, Robotika, `/marketplace`, `/blog`, Cek Sertifikat, dan tombol WhatsApp per minat. | 100% dilayani dari *static build* / *Edge Cache* (**0 *Read* D1** dari kunjungan halaman; 1 *Read* pertama per nomor sertifikat baru lalu masuk *Edge Cache*). |
| **Siswa** | Melihat raport nilai & catatan instruktur, mengunduh PDF e-sertifikat (dirakit di sisi browser), membuka tautan Google Classroom kelasnya, serta tombol cadangan **"Cek Pembaruan"**. | Hanya dapat mengakses data milik ID dirinya sendiri. Materi belajar, tugas, dan diskusi didelegasikan penuh ke Google Classroom. |
| **Instruktur** | Melihat daftar kelas aktif yang diampu (maks. 8 siswa/kelas), memperbarui 1 tautan Google Classroom per kelas, input nilai raport dengan draf lokal dan simpan serentak (*batch dirty save*). | Ruang lingkup terkunci ke kelas berstatus `aktif` miliknya saja; kelas lama masuk tab Arsip yang tidak dimuat otomatis. |
| **Admin** | Dasbor ringkasan 1 baris *counter*, kelola akun (Admin/Instruktur/Siswa), pembuatan kelas & penerbitan sertifikat massal per angkatan, pencarian eksplisit berbasis indeks, kelola konten publik + tombol **"Publikasikan ke Website"**. | Dilarang melakukan hitung ulang massal pada arsip 2.500+ alumni dan dilarang memuat seluruh menu sekaligus saat login. |

---

## 5. Aturan Mutlak Keamanan & Penghematan Kuota D1

Seluruh poin berikut bersifat mengikat (*non-negotiable constraints*) di seluruh tahap implementasi:

1. **Autentikasi *Stateless* & Enkripsi Data Pribadi (0-*Read* Session):**
   * Kata sandi memakai *hashing* satu arah.
   * Data pribadi sensitif (nomor WhatsApp, alamat, catatan kontak) disimpan dalam bentuk terenkripsi di D1, dengan kolom pendamping *blind index* (hash satu arah) hanya bila dibutuhkan untuk pencarian eksak.
   * Status login dan peran diverifikasi di server lewat token sesi *stateless* bertanda tangan kriptografi (cookie `HttpOnly`), sehingga navigasi antarhalaman memakan **0 *Read* D1**.
   * Semua kueri data disaring ketat di sisi server berdasarkan ID pemilik yang tertera di token sesi.
2. **Mekanisme Reload Pintar: Penanda Versi di Cloudflare Edge (Opsi B — Terkunci):**
   * Data portal yang sudah dimuat disimpan di cache persisten browser (`localStorage` / `IndexedDB`) beserta catatan angka versi terakhirnya.
   * Setiap kali Instruktur menyimpan perubahan raport/link Google Classroom atau Admin menerbitkan sertifikat, server sekaligus menaikkan **1 penanda versi ringan di Cloudflare Edge** (berdasarkan ruang lingkup siswa/kelas terkait).
   * Saat pengguna melakukan **reload (F5 / buka ulang aplikasi)**:
     1. Layar langsung tampil instan dari cache browser.
     2. Browser mencocokkan versi lokal dengan **Penanda Versi di Cloudflare Edge** (**0 *Read* ke D1**).
     3. Jika angka versi sama, proses berhenti seketika (**0 *Read* D1**).
     4. Jika angka versi di Edge lebih baru, barulah sistem menjalankan *Versioned Delta Sync* ke D1 untuk mengambil **hanya baris yang berubah** dan menambalnya ke cache lokal.
   * Tombol manual **"Cek Pembaruan"** tetap disediakan sebagai kendali tambahan bagi pengguna.
3. **Larangan Total Aktivitas Latar Belakang (*Zero Background Activity*):**
   * Pengecekan versi Edge di atas **hanya** terjadi saat halaman dimuat/di-*reload* atau saat tombol cek diklik.
   * Dilarang keras memasang *heartbeat*, *polling* berkala (`setInterval`), WebSocket, *auto-refetch* saat pindah tab, *live search* per ketikan huruf, *auto-save* tiap ketikan ke D1, maupun pencatatan *"terakhir aktif"*.
4. **Tulis Hanya Baris Berubah (*Patch-Only Write*) & 0 *Read* Pasca-Simpan:**
   * Peramban wajib membandingkan data formulir dengan salinan awalnya (*client-side diff*); jika tidak ada perubahan, permintaan dibatalkan (**0 *Write***).
   * Simpan perubahan hanya menulis baris yang berubah (*atomic row update* / *batch dirty save*). Tampilan layar dan cache lokal langsung diperbarui dari respons simpan tanpa pembacaan ulang ke D1.
5. **Publikasi Konten Publik Terkontrol:**
   * Perubahan konten marketing, `/blog`, dan `/marketplace` disimpan sebagai draf di Admin dan baru menyegarkan *Edge Cache* publik (beserta angka versi publikasi global) saat Admin menekan tombol **"Publikasikan ke Website"**.

---

## 6. Model Data Konseptual Cloudflare D1

Skema dikunci pada **8 tabel inti** dan **7 indeks sekunder esensial**, tanpa menyimpan file biner (PDF/gambar) di dalam D1:

* **8 Tabel Inti:**
  1. **Pengguna (`users`):** Identitas login, peran, nama tampilan, hash sandi, data kontak terenkripsi (+ *blind index* opsional), status aktif, versi baris.
  2. **Program & Jalur (`programs`):** Katalog program sesuai hierarki (`perkantoran`, `bisnis_erp`, `robotika`), urutan tampil, standar modul kompetensi, status aktif, versi baris.
  3. **Kelas / Angkatan (`classes`):** Relasi program & instruktur pengampu, kode angkatan, jadwal ringkas, **1 kolom tautan Google Classroom** (tingkat kelas), status (`aktif`/`selesai`/`arsip`), versi baris.
  4. **Kepesertaan & Raport (`enrollments_reports`):** Menggabungkan pendaftaran siswa dan seluruh nilai raport/catatan dalam **1 baris tunggal** (nilai diringkas dalam 1 kolom JSON terstruktur agar ubah beberapa nilai = 1 *Write*), versi baris.
  5. **Sertifikat (`certificates`):** Nomor sertifikat unik, ID siswa, nama lulusan, *snapshot* paten nama program & rincian kompetensi (cek sertifikat = 1 baris tanpa *join*), tanggal terbit, status validasi, versi baris.
  6. **Konten Publik & Etalase (`public_contents`):** Sumber `/blog`, Kreasi Alumni, studi kasus Rancang Bangun Custom, Kit Robotika, dan promo aktif dengan status `draf`/`terbit` serta tautan gambar statis, versi baris.
  7. **Ringkasan & Versi Global (`global_summary`):** Maksimal 1 baris penyimpan angka total rekap dasbor Admin (siswa aktif, kelas aktif, sertifikat terbit, versi publikasi global) agar pembukaan beranda Admin = **1 *Read***.
  8. **Pemantauan KPI & Progres Siswa (`student_progress`):** 1 siswa = 1 baris JSON (`student_id TEXT PRIMARY KEY REFERENCES users(id)`) memuat 5 pilar (`pembayaran_json`, `absensi_json`, `materi_json`, `tugas_tes_json`, `alumni_tasks_json`), `mentor_note`, `parent_pin_hash`, `row_version`, `updated_at`, dan `updated_by`. Seluruh akses langsung melalui Primary Key `student_id` sehingga **0 indeks sekunder tambahan**. Kolom `pembayaran_json` diisolasi ketat hanya untuk `admin` dan `orang_tua`.
* **7 Indeks Sekunder Esensial (Tetap 7):**
  1. Indeks unik identitas login pada *Pengguna* (1 *Read* per login).
  2. Indeks pencarian Admin (`peran + status aktif`) pada *Pengguna* (*pagination* maks. 20 baris).
  3. Indeks ruang lingkup Instruktur (`ID instruktur + status kelas + versi baris`) pada *Kelas*.
  4. Indeks *Delta Sync* Siswa (`ID siswa + versi baris`) pada *Kepesertaan & Raport*.
  5. Indeks daftar kelas Instruktur (`ID kelas + versi baris`) pada *Kepesertaan & Raport* (maks. 8 baris).
  6. Indeks unik nomor sertifikat pada *Sertifikat* (1 *Read* pertama, lalu *Edge Cache*).
  7. Indeks sertifikat milik siswa (`ID siswa + versi baris`) pada *Sertifikat*.

---

## 7. Batasan Ruang Lingkup (*Out of Scope*)

* Tidak membangun LMS internal untuk unggah tugas, materi video/file berat, forum diskusi, atau kuis (seluruhnya menggunakan Google Classroom).
* Tidak ada fitur *chat real-time*, notifikasi *push* latar belakang, atau indikator *online*.
* Tidak mengintegrasikan *payment gateway* otomatis (pendaftaran dan pembayaran dikonfirmasi lewat WhatsApp Admin).
* Tidak menyimpan gambar maupun PDF di dalam D1 (PDF sertifikat dirakit langsung di sisi browser siswa; aset visual publik memakai penyimpanan statis).

---

## 8. Peta Fase Pengerjaan & Bukti Verifikasi

| Fase | Ruang Lingkup Pengerjaan | Bukti Verifikasi Wajib |
| :--- | :--- | :--- |
| **Fase 1 — Marketing Publik & UI/UX Hangat** | Penyusunan `.agents/product-marketing.md`, redesain antarmuka hangat, penataan hierarki Perkantoran/Bisnis (Prioritas 1) dan Robotika (Prioritas 2: Ekskul → Custom → Kit), rute WhatsApp otomatis, serta penataan `/blog` dan `/marketplace`. | Uji tampilan desktop & ponsel, uji redirect `www` → root, dan bukti **0 transaksi ke D1** saat pengunjung menjelajahi seluruh halaman publik. |
| **Fase 2 — D1, Auth Terenkripsi, Edge Version & Portal 3 Peran** | Implementasi 7 tabel & 7 indeks D1, auth *stateless* + enkripsi kontak, mekanisme **Penanda Versi Cloudflare Edge**, dasbor Siswa, Instruktur (draf lokal & *batch dirty save*), dan Admin (1 baris *counter*). | Uji isolasi antar-siswa, uji *reload* tanpa perubahan menghasilkan **0 *Read* D1**, uji *reload* pasca-ubah raport hanya membaca **1 baris berubah**, uji simpan tanpa perubahan menghasilkan **0 *Write***, dan uji pembersihan cache saat Logout. |
| **Fase 3 — Sertifikasi Online, Publikasi Edge & Audit Kuota** | Penerbitan sertifikat massal per angkatan, perakitan unduh PDF sertifikat di browser, halaman Cek Keaslian Sertifikat dengan *Edge Cache*, dan tombol **Publikasikan ke Website** di panel Admin. | Uji validasi nomor sertifikat (1 *Read* pertama, 0 *Read* ulang), uji unduh PDF sertifikat di HP & laptop, serta audit ringkas baca/tulis D1 pada simulasi operasional harian. |