export const GOOGLE_REVIEWS_URL = 'https://maps.app.goo.gl/ibu2Q4YpUurLEC6y6';
export const GOOGLE_MAPS_LINK = GOOGLE_REVIEWS_URL;
export const GOOGLE_MAPS_EMBED_URL =
  'https://www.google.com/maps?q=LPK+Libra+Computer+Ngawi,+Jl.+Raden+Patah+Gg+Wijayakusuma+No.+18,+Ngawi&output=embed&hl=id&z=16';

export const SITE = {
  brandName: 'LPK Libra Ngawi',
  legalName: 'LKP Libra Computer Ngawi',
  subtitle: 'Perkantoran, Bisnis & Robotika • Est. 2007',
  domain: 'https://lpklibra.com',
  whatsappNumber: '628563493093',
  whatsappDisplay: '0856-34-93-0-93',
  address: 'Jl. Raden Patah Gg Wijayakusuma No. 18, Ngawi, Jawa Timur',
  landmark: '750 meter dari Benteng Van den Bosch',
  links: {
    maps: 'https://maps.app.goo.gl/9wUhqu1WdJEcMNPg6',
    instagram: 'https://www.instagram.com/libracomputerngawi/',
    facebook: 'https://www.facebook.com/libracomputerngawi',
  },
};

export const WA_INTENTS = {
  office:
    'Halo Admin LPK Libra, saya ingin info jadwal & promo Kursus Microsoft Office dan Google Workspace.',
  bisnis:
    'Halo Admin LPK Libra, saya tertarik info pelatihan Aplikasi ERP / Pengelolaan Toserba & Koperasi (untuk individu / staf lembaga).',
  robotika_kelas:
    'Halo Admin LPK Libra, saya ingin konsultasi Kelas / Kemitraan Ekstrakurikuler Robotika untuk pelajar/sekolah.',
  robotika_custom:
    'Halo Admin LPK Libra, saya ingin diskusi kebutuhan Jasa Rancang Bangun Otomasi / pemesanan Kit Robotika.',
  kunjungan:
    'Halo Admin LPK Libra, saya ingin menanyakan lokasi & jam kunjungan langsung ke LPK Libra Computer Ngawi.',
};

export function waUrl(intentOrMessage = 'office') {
  const message = WA_INTENTS[intentOrMessage] || intentOrMessage;
  return `https://wa.me/${SITE.whatsappNumber}?text=${encodeURIComponent(message)}`;
}

export const NAV_LINKS = [
  { to: '/', label: 'Beranda', end: true },
  { to: '/perkantoran-bisnis', label: 'Perkantoran & Bisnis' },
  { to: '/robotika', label: 'Robotika' },
  { to: '/marketplace', label: 'Kreasi Alumni' },
  { to: '/blog', label: 'Blog' },
  { to: '/cek-sertifikat', label: 'Cek Sertifikat' },
];

export const HERO_TRUST_POINTS = [
  { value: '2.500+', label: 'Alumni Lulus' },
  { value: 'Maks. 8', label: 'Peserta per Kelas' },
  { value: '2 Minggu', label: 'Program Kilat' },
  { value: 'Gratis', label: 'Akses Uji Kompetensi' },
];

export const PRIORITY_1A = {
  badge: 'Prioritas 1A • Panggung Utama',
  title: 'Perkantoran Modern: Microsoft Office & Google Workspace',
  tagline: 'Pelatihan kilat 2 minggu menjadi "Cendekiawan Digital" yang menguasai standar kerja ganda.',
  audience: 'Untuk pencari kerja, karyawan, staf dinas/desa, pelajar & mahasiswa.',
  ctaLabel: 'Cek Jadwal Office & Workspace',
  waIntent: 'office',
  highlights: [
    'Microsoft Office: Word dokumen resmi, Excel formula & laporan kerja, PowerPoint presentasi rapi.',
    'Google Workspace: Drive, Docs, Sheets, Slides, Forms, dan kolaborasi cloud real-time.',
    'Kelas kecil maksimal 8 peserta — dibimbing dari nol tanpa takut tertinggal.',
    'Laptop & internet cepat disediakan, ditambah materi pendamping di Google Classroom.',
  ],
};

export const PRIORITY_1B = {
  badge: 'Prioritas 1B • Spesialis Bisnis',
  title: 'Aplikasi Bisnis: ERP, Pengelolaan Toserba & Koperasi',
  tagline: 'Praktik langsung alur operasional kasir, stok gudang, pembukuan simpan pinjam, hingga laporan SHU.',
  audience: 'Tersedia jalur individu (pencari kerja kasir/admin/koperasi) & pelatihan staf lembaga (B2B).',
  ctaLabel: 'Tanya Jalur ERP, Toserba & Koperasi',
  waIntent: 'bisnis',
  highlights: [
    'Toserba / Ritel: operasional POS kasir, kontrol stok masuk-keluar, rekap harian, dan laba rugi.',
    'Koperasi: pencatatan anggota, simpan pinjam, angsuran, hingga penyusunan laporan SHU.',
    'ERP Dasar: integrasi alur pembelian, gudang, penjualan, dan keuangan tanpa selisih.',
    'Bisa untuk perorangan yang melamar kerja maupun pelatihan khusus staf toko & pengurus koperasi.',
  ],
};

export const TRUST_PILLARS = [
  {
    title: '2.500+ Alumni Terbukti',
    desc: 'Lulusan tersebar di perkantoran, ritel/toserba, koperasi, kantor desa, hingga instansi di Ngawi dan sekitarnya.',
  },
  {
    title: 'Kelas Kecil Maks. 8 Peserta',
    desc: 'Instruktur mendampingi langkah demi langkah. Pemula dari nol bisa bertanya kapan saja tanpa sungkan.',
  },
  {
    title: 'Laptop, WiFi & Parkir Aman',
    desc: 'Tidak wajib membawa laptop sendiri. Ruang belajar nyaman dilengkapi laptop siap pakai, internet cepat, dan area parkir aman.',
  },
  {
    title: 'Sertifikat Resmi Bervalidasi Online',
    desc: 'HRD perusahaan atau instansi dapat memverifikasi keaslian sertifikat dan rincian kompetensi langsung di lpklibra.com.',
  },
  {
    title: 'Akses Uji Kompetensi Gratis',
    desc: 'Setiap peserta mendapatkan akses uji kompetensi gratis untuk mengukur kesiapan kerja secara objektif.',
  },
  {
    title: 'Lokasi Strategis Pusat Ngawi',
    desc: 'Jl. Raden Patah Gg Wijayakusuma No. 18, Ngawi — hanya 750 meter dari Benteng Van den Bosch.',
  },
];

export const ROBOTICS_TIERS = {
  tier1: {
    badge: 'Sub-Prioritas #1 • Kelas & Ekskul',
    title: 'Kelas & Ekstrakurikuler Robotika Pelajar/Sekolah',
    desc: 'Mengarahkan minat anak SD–SMK dari sekadar pengguna gawai menjadi perakit yang terlatih logika dan pemecahan masalahnya. Tersedia kelas reguler dan kemitraan ekskul sekolah di Ngawi lengkap dengan raport perkembangan dan sertifikat resmi.',
    points: [
      'Praktik merakit langsung (hands-on) bersama praktisi rekayasa',
      'Kurikulum bertahap sesuai jenjang SD, SMP, hingga SMA/SMK',
      'Tersedia raport perkembangan siswa dan sertifikat resmi LPK Libra',
      'Skema kemitraan ekskul siap jalan untuk sekolah mitra di Ngawi',
    ],
    ctaLabel: 'Konsultasi Kelas / Ekskul Robotika',
    waIntent: 'robotika_kelas',
  },
  tier2: {
    badge: 'Sub-Prioritas #2 • Bukti Kepakaran Praktisi',
    title: 'Jasa Rancang Bangun & Otomasi Custom',
    desc: 'Mengerjakan prototipe alat otomasi, sistem kendali sensor, dan perangkat tepat guna sesuai kebutuhan instansi pendidikan, UMKM, pertanian lokal, maupun persiapan lomba teknologi.',
    cases: [
      {
        title: 'Sistem Otomasi & Kendali Sensor UMKM / Pertanian',
        desc: 'Perancangan pengontrol suhu, kelembapan, dan penjadwalan otomatis berbasis mikrokontroler yang mudah dirawat.',
      },
      {
        title: 'Prototipe Alat Peraga & Lomba Teknologi',
        desc: 'Pendampingan desain mekanik, perakitan elektronik, dan pemrograman untuk kebutuhan sekolah, mahasiswa, dan kompetisi.',
      },
    ],
    ctaLabel: 'Diskusi Proyek Otomasi Custom',
    waIntent: 'robotika_custom',
  },
  tier3: {
    badge: 'Sub-Prioritas #3 • Kit Belajar Siap Rakit',
    title: 'Penjualan Kit Robotika untuk Latihan Mandiri',
    desc: 'Kit komponen lengkap beserta panduan perakitan bagi siswa, sekolah mitra ekskul, maupun penghobi yang ingin melanjutkan praktik di rumah.',
    ctaLabel: 'Lihat Katalog Kit di Marketplace',
    waLabel: 'Pesan Kit via WhatsApp',
    waIntent: 'robotika_custom',
  },
};

export const FAQS = [
  {
    q: 'Saya benar-benar mulai dari nol, apakah bisa mengikuti kelas?',
    a: 'Bisa. Kelas kami dibatasi maksimal 8 peserta agar instruktur dapat membimbing langkah demi langkah dari dasar tanpa perlu sungkan bertanya.',
  },
  {
    q: 'Apakah saya harus membawa laptop sendiri?',
    a: 'Tidak perlu. Fasilitas laptop siap pakai, koneksi internet cepat, dan area parkir aman sudah disediakan di ruang belajar LPK Libra.',
  },
  {
    q: 'Apakah dua minggu cukup untuk menguasai Office & Google Workspace?',
    a: 'Kurikulum kami memangkas teori panjang dan langsung fokus pada studi kasus kerja nyata (laporan Excel, dokumen Word, kolaborasi Google Workspace, hingga alur kasir/koperasi), didukung materi pendamping di Google Classroom.',
  },
  {
    q: 'Apakah sertifikatnya diakui saat melamar kerja di perusahaan atau instansi?',
    a: 'Ya. Sertifikat resmi LPK Libra dilengkapi nomor validasi online di lpklibra.com sehingga HRD perusahaan maupun instansi dapat mengecek keaslian dan rincian kompetensinya secara transparan.',
  },
  {
    q: 'Untuk kelas atau ekskul robotika, apakah siswa harus beli alat sendiri di awal?',
    a: 'Siswa dapat langsung praktik menggunakan perangkat yang tersedia di kelas. Jika ingin melanjutkan latihan mandiri di rumah atau untuk inventaris ekskul sekolah, tersedia pilihan kit siap rakit di halaman Kreasi Alumni & Marketplace.',
  },
];
