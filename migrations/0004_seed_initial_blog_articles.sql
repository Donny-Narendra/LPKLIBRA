-- LPK Libra v2 — Migrasi 0004: Seed 4 Artikel Blog Awal ke tabel public_contents
-- Mempertahankan TEPAT 7 tabel inti dan TEPAT 7 indeks esensial (0 tabel/kolom/indeks baru).
-- Idempoten: aman dijalankan ulang di D1 lokal maupun --remote tanpa menduplikasi baris.

INSERT INTO public_contents (
  id,
  content_type,
  slug,
  track_code,
  title,
  summary,
  body,
  image_url,
  status,
  row_version,
  updated_at
)
SELECT
  'blog_init_01',
  'blog',
  'standar-kerja-ganda-office-google-workspace',
  'perkantoran',
  'Kenapa Pencari Kerja di Ngawi Sekarang Wajib Kuasai Excel & Google Sheets Sekaligus?',
  'Banyak kantor desa, dinas, dan perusahaan swasta kini menggabungkan file Microsoft Office dengan kolaborasi cloud Google Workspace. Simak rumus inti yang paling sering diujikan.',
  'Saat melamar posisi staf administrasi, kasir, atau operator kantor, penguasaan Microsoft Word dan Excel saja sering kali belum cukup. Banyak tim sudah menggunakan Google Sheets dan Google Drive untuk laporan harian agar pimpinan bisa memantau langsung dari ponsel.

Di LPK Libra Ngawi, pelatihan kilat 2 minggu menggabungkan standar kerja ganda: rumus inti Excel (SUMIFS, XLOOKUP/VLOOKUP, Pivot Table) sekaligus praktik berbagi dokumen dan formulir kerja di Google Workspace.

Dengan kelas maksimal 8 peserta dan latihan berbasis studi kasus nyata, pemula yang baru mulai dari nol bisa langsung terbiasa menyusun laporan kerja rapi tanpa panik saat tes praktik.',
  '',
  'terbit',
  1,
  '2026-12-15T08:00:00.000Z'
WHERE NOT EXISTS (
  SELECT 1
  FROM public_contents
  WHERE (content_type = 'blog' AND slug = 'standar-kerja-ganda-office-google-workspace')
     OR id = 'blog_init_01'
);

INSERT INTO public_contents (
  id,
  content_type,
  slug,
  track_code,
  title,
  summary,
  body,
  image_url,
  status,
  row_version,
  updated_at
)
SELECT
  'blog_init_02',
  'blog',
  'rapikan-stok-toserba-dan-laporan-shu-koperasi',
  'bisnis_erp',
  'Cara Mengurangi Selisih Stok Toserba dan Mempercepat Laporan SHU Koperasi',
  'Pencatatan manual di buku besar sering membuat antrean kasir lambat dan stok gudang meleset. Pahami alur dasar POS, inventori, dan pembukuan simpan pinjam terkomputerisasi.',
  'Masalah yang paling sering dikeluhkan pemilik toko ritel dan pengurus koperasi adalah selisih catatan barang masuk-keluar serta rekap angsuran yang memakan waktu berhari-hari di akhir bulan.

Kuncinya ada pada disiplin alur input: setiap barang masuk tercatat ke inventori, transaksi kasir otomatis memotong stok, dan pencatatan simpan pinjam koperasi terhubung langsung ke perhitungan SHU.

LPK Libra membuka kelas Aplikasi Bisnis (ERP, Pengelolaan Toserba & Koperasi) baik untuk pencari kerja individu maupun pelatihan khusus staf toko dan pengurus koperasi di Ngawi.',
  '',
  'terbit',
  1,
  '2026-12-10T08:00:00.000Z'
WHERE NOT EXISTS (
  SELECT 1
  FROM public_contents
  WHERE (content_type = 'blog' AND slug = 'rapikan-stok-toserba-dan-laporan-shu-koperasi')
     OR id = 'blog_init_02'
);

INSERT INTO public_contents (
  id,
  content_type,
  slug,
  track_code,
  title,
  summary,
  body,
  image_url,
  status,
  row_version,
  updated_at
)
SELECT
  'blog_init_03',
  'blog',
  'cek-sertifikat-komputer-online-untuk-hrd',
  'perkantoran',
  'Tips Menyiapkan Sertifikat Komputer Resmi yang Mudah Diverifikasi HRD',
  'HRD semakin teliti memeriksa keaslian sertifikat pelatihan. Pastikan sertifikat Anda mencantumkan rincian modul kompetensi dan dapat dicek secara online.',
  'Saat melamar kerja, sertifikat yang hanya bertuliskan "telah mengikuti kursus" sering kurang meyakinkan dibanding sertifikat yang merinci kompetensi spesifik seperti pengolahan data spreadsheet atau administrasi aplikasi kasir.

LPK Libra menyediakan sertifikat resmi bervalidasi online beserta akses uji kompetensi gratis bagi peserta agar bukti keahlian Anda transparan saat diverifikasi perekrut.',
  '',
  'terbit',
  1,
  '2026-11-20T08:00:00.000Z'
WHERE NOT EXISTS (
  SELECT 1
  FROM public_contents
  WHERE (content_type = 'blog' AND slug = 'cek-sertifikat-komputer-online-untuk-hrd')
     OR id = 'blog_init_03'
);

INSERT INTO public_contents (
  id,
  content_type,
  slug,
  track_code,
  title,
  summary,
  body,
  image_url,
  status,
  row_version,
  updated_at
)
SELECT
  'blog_init_04',
  'blog',
  'ekskul-robotika-melatih-logika-anak-ngawi',
  'robotika',
  'Mengalihkan Waktu Gawai Anak ke Perakitan Robotika yang Melatih Logika',
  'Kegiatan merakit sensor dan mikrokontroler membantu siswa SD–SMK memahami cara kerja teknologi secara nyata, bukan hanya menjadi pengguna pasif layar.',
  'Banyak orang tua di Ngawi mencari kegiatan positif agar anak tidak habis waktu untuk game di ponsel. Melalui praktik merakit robotika bertahap, siswa belajar menyusun rangkaian, menguji sensor, dan memperbaiki kesalahan secara mandiri.

Setiap peserta kelas maupun ekstrakurikuler sekolah mitra mendapatkan raport perkembangan dan sertifikat resmi, serta berkesempatan memajang karyanya di etalase Kreasi Alumni.',
  '',
  'terbit',
  1,
  '2026-11-15T08:00:00.000Z'
WHERE NOT EXISTS (
  SELECT 1
  FROM public_contents
  WHERE (content_type = 'blog' AND slug = 'ekskul-robotika-melatih-logika-anak-ngawi')
     OR id = 'blog_init_04'
);
