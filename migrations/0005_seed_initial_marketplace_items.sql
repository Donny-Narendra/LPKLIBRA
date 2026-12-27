-- LPK Libra v2 — Migrasi 0005: Seed 6 Item Awal Marketplace (Kreasi Alumni & Kit Robotika) ke tabel public_contents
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
  'mkt_init_01',
  'kreasi_alumni',
  'template-rekap-toserba-alumni',
  'bisnis_erp',
  'Sistem Rekap Kasir & Stok Harian Toserba',
  'Aplikasi pencatatan transaksi kasir, pemantauan stok masuk-keluar, dan laporan laba rugi harian siap pakai untuk toko ritel skala UMKM.',
  'Karya praktik alumni jalur Aplikasi Bisnis (ERP, Toserba & Koperasi) LPK Libra Ngawi untuk membantu pemilik toko ritel memantau pergerakan barang tanpa selisih.

Fitur utama meliputi pencatatan transaksi kasir harian, pemotongan stok gudang otomatis, peringatan barang menipis, serta rekap omzet dan laba rugi bulanan yang mudah dipahami.

Cocok dijadikan referensi hasil belajar bagi pencari kerja posisi admin/kasir maupun pemilik toserba yang ingin melatih stafnya.',
  '',
  'terbit',
  1,
  '2026-12-18T08:00:00.000Z'
WHERE NOT EXISTS (
  SELECT 1
  FROM public_contents
  WHERE (content_type = 'kreasi_alumni' AND slug = 'template-rekap-toserba-alumni')
     OR id = 'mkt_init_01'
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
  'mkt_init_02',
  'kreasi_alumni',
  'pembukuan-koperasi-simpan-pinjam',
  'bisnis_erp',
  'Modul Pembukuan Koperasi & Simulasi SHU',
  'Pencatatan data anggota, jadwal angsuran simpan pinjam, dan rekap otomatis pembagian SHU tahunan yang rapi dan mudah diaudit.',
  'Dikembangkan oleh alumni jalur Koperasi & ERP LPK Libra untuk memangkas waktu penyusunan laporan keuangan akhir bulan dan RAT koperasi.

Mencakup manajemen data anggota aktif, kartu simpanan pokok/wajib/sukarela, perhitungan angsuran pinjaman otomatis, hingga simulasi pembagian SHU per anggota.

Dapat dipelajari langsung melalui program pelatihan individu maupun kelas khusus pengurus & staf koperasi di Ngawi.',
  '',
  'terbit',
  1,
  '2026-12-16T08:00:00.000Z'
WHERE NOT EXISTS (
  SELECT 1
  FROM public_contents
  WHERE (content_type = 'kreasi_alumni' AND slug = 'pembukuan-koperasi-simpan-pinjam')
     OR id = 'mkt_init_02'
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
  'mkt_init_03',
  'kreasi_alumni',
  'dashboard-laporan-google-sheets',
  'perkantoran',
  'Template Dasbor Administrasi Kantor & Desa',
  'Paket lembar kerja Excel & Google Sheets terintegrasi untuk rekap surat, absensi kegiatan, dan laporan anggaran bulanan.',
  'Karya alumni program kilat 2 minggu Cendekiawan Digital (Microsoft Office & Google Workspace) yang dirancang mengikuti kebutuhan nyata kantor desa, dinas, dan perusahaan swasta.

Dilengkapi rumus otomatis (SUMIFS, XLOOKUP/VLOOKUP, Pivot Table), validasi input agar minim salah ketik, serta tampilan ringkasan cloud di Google Sheets yang dapat dipantau pimpinan dari ponsel.

Peserta kelas Perkantoran Modern akan mempraktikkan pembuatan sistem laporan serupa dari nol bersama instruktur.',
  '',
  'terbit',
  1,
  '2026-12-14T08:00:00.000Z'
WHERE NOT EXISTS (
  SELECT 1
  FROM public_contents
  WHERE (content_type = 'kreasi_alumni' AND slug = 'dashboard-laporan-google-sheets')
     OR id = 'mkt_init_03'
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
  'mkt_init_04',
  'kit_robotika',
  'kit-robot-line-follower-pemula',
  'robotika',
  'Kit Robot Line Follower Pemula (SD–SMP)',
  'Paket lengkap sasis, motor DC, modul sensor garis, dan buku panduan rakit berbahasa Indonesia. Cocok untuk latihan mandiri maupun ekskul sekolah.',
  'Kit belajar robotika siap rakit yang dirancang oleh Divisi Robotika LPK Libra Ngawi agar pelajar SD dan SMP bisa langsung mempraktikkan logika sensor dan penggerak motor.

Isi paket: sasis akrilik/plastik ringan, 2 motor DC + roda, modul sensor garis, driver motor, tempat baterai, kabel konektor, serta panduan perakitan langkah demi langkah berbahasa Indonesia.

Tersedia opsi pendampingan konsultasi perakitan dan pengadaan jumlah banyak untuk inventaris ekstrakurikuler sekolah.',
  '',
  'terbit',
  1,
  '2026-12-12T08:00:00.000Z'
WHERE NOT EXISTS (
  SELECT 1
  FROM public_contents
  WHERE (content_type = 'kit_robotika' AND slug = 'kit-robot-line-follower-pemula')
     OR id = 'mkt_init_04'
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
  'mkt_init_05',
  'kit_robotika',
  'kit-smart-home-mikrokontroler',
  'robotika',
  'Kit Starter Otomasi & Sensor Pintar (SMP–SMK)',
  'Berisi papan mikrokontroler, sensor suhu/kelembapan, relay, kabel jumper, serta 8 proyek praktik otomasi rumah dan pertanian.',
  'Paket praktikum mikrokontroler untuk pelajar SMP, SMA/SMK, mahasiswa, maupun penghobi yang ingin membangun prototipe sistem otomasi nyata.

Isi paket: papan mikrokontroler + kabel USB, breadboard, sensor suhu & kelembapan, sensor jarak/cahaya, modul relay, LED & buzzer, kabel jumper lengkap, serta modul 8 proyek terapan (lampu otomatis, pengontrol suhu, dan penyiram tanaman).

Hubungi Admin via WhatsApp untuk informasi ketersediaan stok, estimasi harga, dan paket latihan bersama instruktur.',
  '',
  'terbit',
  1,
  '2026-12-11T08:00:00.000Z'
WHERE NOT EXISTS (
  SELECT 1
  FROM public_contents
  WHERE (content_type = 'kit_robotika' AND slug = 'kit-smart-home-mikrokontroler')
     OR id = 'mkt_init_05'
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
  'mkt_init_06',
  'kit_robotika',
  'kit-ekskul-paket-sekolah',
  'robotika',
  'Paket Kit Praktikum Ekstrakurikuler Sekolah',
  'Bundel perangkat praktik siap pakai untuk 1 kelompok belajar ekskul sekolah mitra lengkap dengan modul ajar praktisi LPK Libra.',
  'Dirancang khusus untuk sekolah SD, SMP, hingga SMA/SMK di Ngawi dan sekitarnya yang ingin membuka atau meningkatkan kualitas ekstrakurikuler robotika.

Isi paket: bundel perangkat praktikum untuk 1 kelompok belajar, kotak penyimpanan komponen rapi, modul silabus semester, serta lembar evaluasi raport perkembangan siswa.

Tersedia skema kemitraan pengajar dari praktisi LPK Libra maupun pengadaan kit inventaris sekolah.',
  '',
  'terbit',
  1,
  '2026-12-09T08:00:00.000Z'
WHERE NOT EXISTS (
  SELECT 1
  FROM public_contents
  WHERE (content_type = 'kit_robotika' AND slug = 'kit-ekskul-paket-sekolah')
     OR id = 'mkt_init_06'
);
