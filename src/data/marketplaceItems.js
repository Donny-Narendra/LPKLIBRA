export const MARKETPLACE_CATEGORIES = [
  { id: 'semua', label: 'Semua' },
  { id: 'kreasi-alumni', label: 'Kreasi Alumni' },
  { id: 'kit-robotika', label: 'Kit Robotika' },
];

export const MARKETPLACE_ITEMS = [
  {
    id: 'template-rekap-toserba-alumni',
    category: 'kreasi-alumni',
    categoryLabel: 'Kreasi Alumni',
    title: 'Sistem Rekap Kasir & Stok Harian Toserba',
    creator: 'Karya Alumni Jalur Aplikasi Bisnis',
    summary:
      'Aplikasi pencatatan transaksi kasir, pemantauan stok masuk-keluar, dan laporan laba rugi harian siap pakai untuk toko ritel skala UMKM.',
    waIntent: 'bisnis',
    ctaLabel: 'Tanya Detail via WhatsApp',
  },
  {
    id: 'pembukuan-koperasi-simpan-pinjam',
    category: 'kreasi-alumni',
    categoryLabel: 'Kreasi Alumni',
    title: 'Modul Pembukuan Koperasi & Simulasi SHU',
    creator: 'Karya Alumni Jalur Koperasi & ERP',
    summary:
      'Pencatatan data anggota, jadwal angsuran simpan pinjam, dan rekap otomatis pembagian SHU tahunan yang rapi dan mudah diaudit.',
    waIntent: 'bisnis',
    ctaLabel: 'Tanya Detail via WhatsApp',
  },
  {
    id: 'dashboard-laporan-google-sheets',
    category: 'kreasi-alumni',
    categoryLabel: 'Kreasi Alumni',
    title: 'Template Dasbor Administrasi Kantor & Desa',
    creator: 'Karya Alumni Cendekiawan Digital',
    summary:
      'Paket lembar kerja Excel & Google Sheets terintegrasi untuk rekap surat, absensi kegiatan, dan laporan anggaran bulanan.',
    waIntent: 'office',
    ctaLabel: 'Tanya Detail via WhatsApp',
  },
  {
    id: 'kit-robot-line-follower-pemula',
    category: 'kit-robotika',
    categoryLabel: 'Kit Robotika',
    title: 'Kit Robot Line Follower Pemula (SD–SMP)',
    creator: 'Divisi Robotika LPK Libra',
    summary:
      'Paket lengkap sasis, motor DC, modul sensor garis, dan buku panduan rakit berbahasa Indonesia. Cocok untuk latihan mandiri maupun ekskul sekolah.',
    waIntent: 'robotika_custom',
    ctaLabel: 'Pesan Kit via WhatsApp',
  },
  {
    id: 'kit-smart-home-mikrokontroler',
    category: 'kit-robotika',
    categoryLabel: 'Kit Robotika',
    title: 'Kit Starter Otomasi & Sensor Pintar (SMP–SMK)',
    creator: 'Divisi Robotika LPK Libra',
    summary:
      'Berisi papan mikrokontroler, sensor suhu/kelembapan, relay, kabel jumper, serta 8 proyek praktik otomasi rumah dan pertanian.',
    waIntent: 'robotika_custom',
    ctaLabel: 'Pesan Kit via WhatsApp',
  },
  {
    id: 'kit-ekskul-paket-sekolah',
    category: 'kit-robotika',
    categoryLabel: 'Kit Robotika',
    title: 'Paket Kit Praktikum Ekstrakurikuler Sekolah',
    creator: 'Divisi Robotika LPK Libra',
    summary:
      'Bundel perangkat praktik siap pakai untuk 1 kelompok belajar ekskul sekolah mitra lengkap dengan modul ajar praktisi LPK Libra.',
    waIntent: 'robotika_kelas',
    ctaLabel: 'Tanya Paket Sekolah (WA)',
  },
];
