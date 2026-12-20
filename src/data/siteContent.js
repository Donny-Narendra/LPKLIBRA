export const SITE = {
  brandName: 'LPK Libra Ngawi',
  subtitle: 'Libra Computer • Est. 2007',
  whatsappNumber: '628563493093',
  whatsappDisplay: '0856-3493-093',
  address:
    'Jl. Raden Patah No. 18, RT 25/RW 06, Kel. Ketanggi, Kec. Ngawi, Kab. Ngawi, Jawa Timur 63211',
  links: {
    maps: 'https://maps.app.goo.gl/9wUhqu1WdJEcMNPg6',
    instagram: 'https://www.instagram.com/libracomputerngawi/',
    facebook: 'https://www.facebook.com/libracomputerngawi',
  },
};

export function waUrl(message) {
  return `https://wa.me/${SITE.whatsappNumber}?text=${encodeURIComponent(message)}`;
}

export const NAV_LINKS = [
  { href: '#keunggulan', label: 'Keunggulan' },
  { href: '#program', label: 'Program' },
  { href: '#biaya', label: 'Jadwal & Biaya' },
  { href: '#ulasan', label: 'Ulasan' },
  { href: '#faq', label: 'FAQ' },
  { href: '#lokasi', label: 'Lokasi' },
];

export const TRUST_ITEMS = [
  { value: '2.000+', label: 'Alumni Lulus', highlight: false },
  { value: '★ 5,0 / 5,0', label: '90 Google Reviews', highlight: true },
  { value: 'NPSN & VIN', label: 'Sertifikat Resmi', highlight: false },
  { value: 'Tiap Minggu', label: 'Batch Baru Dibuka', highlight: false },
];

export const COMPARISON = {
  others: [
    'Durasi panjang 6 bulan – 1 tahun untuk jumlah pertemuan yang sama',
    'Kelas besar sehingga kurang bimbingan personal',
    'Sering kali harus membawa laptop sendiri',
    'Terlalu banyak teori, kurang praktik kasus kerja',
  ],
  libra: [
    'Dipadatkan menjadi 3 minggu (setara jumlah pertemuan 6 bulan)',
    'Kelas kecil dibatasi maksimal 8 peserta',
    'Laptop & internet cepat disediakan di kelas',
    'Fokus praktik dunia kerja + sertifikat resmi NPSN & VIN',
  ],
};

export const PILLARS = [
  {
    num: '01',
    title: 'Presentasi yang Menjual',
    desc: 'Merancang narasi visual dan slide presentasi yang rapi serta meyakinkan untuk atasan maupun klien.',
  },
  {
    num: '02',
    title: 'Master Data & Spreadsheet',
    desc: 'Mengolah angka mentah di Excel menjadi laporan bisnis dan administrasi yang cepat serta akurat.',
  },
  {
    num: '03',
    title: 'Teknologi Perkantoran Esensial',
    desc: 'Penguasaan surat-menyurat digital, manajemen dokumen, dan alur kerja kantor modern.',
  },
  {
    num: '04',
    title: 'Praktik Kasus Dunia Kerja',
    desc: 'Latihan langsung berbasis studi kasus nyata dan soal praktik dari modul digital kelas online.',
  },
];

export const PACKAGE_INCLUDES = [
  'Sertifikat cetak resmi dengan nomor NPSN dan VIN',
  'Modul digital berisi soal-soal praktik dari kelas online untuk semua siswa',
  'Fasilitas laptop & internet cepat selama kelas berlangsung',
  'Fasilitas konsultasi setelah lulus untuk seluruh alumni',
];

export const REVIEWS = [
  {
    name: 'Rizky Aditya',
    role: 'Alumni LPK Libra Ngawi',
    quote:
      'Materinya padat dan langsung praktik. Tidak perlu menunggu berbulan-bulan untuk bisa menguasai Excel dan PowerPoint.',
  },
  {
    name: 'Siti Nurhaliza',
    role: 'Alumni LPK Libra Ngawi',
    quote:
      'Kelasnya kecil jadi instrukturnya sabar membimbing satu per satu. Laptop juga sudah disediakan, sangat membantu pemula.',
  },
  {
    name: 'Budi Prasetyo',
    role: 'Alumni LPK Libra Ngawi',
    quote:
      'Sertifikat resminya jelas dan setelah lulus pun masih bisa konsultasi. Sangat direkomendasikan untuk persiapan kerja.',
  },
];

export const FAQS = [
  {
    q: 'Apakah saya harus membawa laptop sendiri?',
    a: 'Tidak wajib. Fasilitas laptop dan internet berkecepatan tinggi sudah disediakan oleh LPK Libra selama kelas berlangsung.',
  },
  {
    q: 'Apakah pemula dari nol bisa ikut?',
    a: 'Sangat bisa. Kelas dibatasi maksimal 8 peserta sehingga instruktur bisa membimbing lebih fokus dan intensif sesuai kemampuan peserta.',
  },
  {
    q: 'Kapan batch baru dibuka dan bagaimana jadwalnya?',
    a: 'Batch baru dibuka setiap awal minggu. Kelas berlangsung Senin–Jumat selama 2 jam per pertemuan, dengan pilihan sesi pagi, sore, atau malam.',
  },
  {
    q: 'Apakah sertifikatnya resmi dan bisa untuk melamar kerja?',
    a: 'Ya. Lulusan mendapatkan sertifikat cetak dengan nomor resmi NPSN dan VIN dari LKP Libra Computer yang terdaftar resmi di Ngawi.',
  },
  {
    q: 'Berapa biaya totalnya? Apakah ada biaya tambahan?',
    a: 'Biaya total adalah Rp500.000 all-in, sudah termasuk kelas 3 minggu, sertifikat cetak NPSN & VIN, modul digital soal praktik, fasilitas laptop & WiFi, serta konsultasi alumni setelah lulus.',
  },
];
