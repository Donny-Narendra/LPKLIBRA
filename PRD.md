# PRD — Website Landing Page LPK Libra Ngawi (React + Vite)

**Versi:** 1.0  
**Tanggal:** 2026-12-20  
**Status:** Draft Siap Eksekusi  
**Referensi Konteks Produk:** [`.agents/product-marketing.md`](.agents/product-marketing.md) (`v6`)  
**Referensi Desain:** Stitch Project `LPK Libra Ngawi - Landing Page` (`projects/8599190221078155078`) & [`index.html`](index.html)

---

## 1. Latar Belakang & Tujuan

LPK Libra (Libra Computer Ngawi) adalah lembaga pelatihan komputer praktis yang telah mendukung pendidikan STEM di Ngawi sejak tahun 2007, dengan **2.000+ alumni** dan rating **5,0 bintang dari 90 Google Reviews**.

**Tujuan produk:**
1. Membangun landing page modern, cepat, dan responsif berbasis **React + Vite** yang siap di-deploy ke hosting statis (Netlify / Vercel / Cloudflare Pages / cPanel).
2. Mengomunikasikan diferensiasi utama LPK Libra secara jelas: **durasi dipadatkan menjadi 3 minggu** (setara jumlah pertemuan 6 bulan–1 tahun di LKP lain), kelas kecil maks. 8 peserta, laptop & WiFi disediakan, biaya transparan **Rp500.000 all-in**.
3. Memaksimalkan konversi calon peserta untuk menghubungi admin melalui **WhatsApp (`0856-3493-093`)**.

---

## 2. Target Pengguna

1. **Pencari Kerja / Lulusan Baru / Pelamar CPNS:** Butuh skill Excel, presentasi, dan sertifikat resmi bernomor **NPSN & VIN** dalam waktu cepat.
2. **Pemula Digital / Siswa / Orang Tua:** Butuh kelas kecil yang terbimbing, fasilitas laptop disediakan, dan jadwal fleksibel.
3. **Karyawan / Profesional:** Butuh peningkatan produktivitas kerja tanpa komitmen kursus 6–12 bulan.

---

## 3. Tech Stack & Arsitektur

| Layer | Teknologi | Keterangan |
|-------|-----------|------------|
| Package Manager | `npm` | Manajemen dependency & build scripts |
| Bundler & Dev Server | `Vite` | Fast HMR & optimized production build |
| UI Library | `React` (JSX / TSX) | Arsitektur berbasis komponen modular |
| Styling | `Tailwind CSS` | Sesuai token warna & tipografi design system `LPK Libra` |
| Font | Google Fonts | `Plus Jakarta Sans` (heading) & `Inter` (body/label) |
| Icons | `lucide-react` atau inline SVG | Ringan & konsisten |
| Hosting / Deploy | Static build (`dist/`) | Vercel, Netlify, Cloudflare Pages, atau cPanel |

---

## 4. Design System (Token Utama)

- **Primary (Blue):** `#1E3A8A` (hover/dark: `#00236F`, light bg: `#EFF6FF`)
- **CTA Conversion (WhatsApp Green):** `#16A34A` (hover: `#15803D`)
- **Navy Text / Footer:** `#0F172A`
- **Canvas Background:** `#F8FAFC`
- **Surface Card:** `#FFFFFF` dengan border `#E2E8F0`
- **Typography:**
  - Heading: `Plus Jakarta Sans` (600–800)
  - Body/UI: `Inter` (400–700)

---

## 5. Daftar Fitur & Struktur Halaman (MVP)

| No | Komponen | Kebutuhan Fungsional |
|----|----------|----------------------|
| 1 | `Navbar` | Sticky top bar, logo `LPK Libra Ngawi`, anchor navigation (`Keunggulan`, `Program`, `Jadwal & Biaya`, `Ulasan`, `FAQ`, `Lokasi`), tombol CTA WhatsApp. Menu hamburger responsif di mobile. |
| 2 | `HeroSection` | Badge *"Mendukung Pendidikan STEM di Ngawi sejak 2007"*, headline utama (*3 Minggu — Setara Kursus 6 Bulan*), subheadline (maks. 8 peserta, laptop & WiFi disediakan, Rp500.000), 2 CTA, Trust Strip (2.000+ Alumni, ★ 5,0 / 90 Google Reviews, NPSN & VIN, Batch Tiap Minggu), dan kartu highlight *Program Cendekiawan Digital*. |
| 3 | `ComparisonSection` | Komparasi 2 kolom: *LKP Konvensional Lain* (6–12 bulan) vs *LPK Libra Ngawi* (3 minggu, maks. 8 peserta, laptop & WiFi disediakan). |
| 4 | `CurriculumSection` | 4 Pilar Materi Praktis (*Presentasi yang Menjual*, *Master Data & Spreadsheet*, *Teknologi Perkantoran Esensial*, *Praktik Kasus Dunia Kerja*). |
| 5 | `PricingSection` | Kartu biaya **Rp500.000 All-in**, info jadwal (Senin–Jumat, 2 jam/pertemuan, pagi/sore/malam, batch tiap awal minggu), checklist sertifikat cetak **NPSN & VIN**, modul digital soal praktik, fasilitas laptop & WiFi, konsultasi alumni + CTA WhatsApp. |
| 6 | `ReviewsSection` | Ringkasan **5,0 / 5,0 (90 Google Reviews)**, 3 kartu ulasan alumni, dan tombol menuju Google Maps. |
| 7 | `FaqSection` | Akordeon interaktif (5 pertanyaan utama calon peserta). |
| 8 | `Footer` | Alamat lengkap (`Jl. Raden Patah No. 18, Ketanggi, Ngawi 63211`), WhatsApp (`0856-3493-093`), tautan resmi Google Maps, Instagram, Facebook, dan copyright © 2026 LPK Libra Ngawi. |
| 9 | `FloatingWhatsApp` | Tombol WhatsApp melayang di pojok kanan bawah di seluruh viewport dengan pesan prefill otomatis. |

---

## 6. Struktur Folder yang Direkomendasikan

```text
src/
├── components/
│   ├── Navbar.jsx
│   ├── HeroSection.jsx
│   ├── ComparisonSection.jsx
│   ├── CurriculumSection.jsx
│   ├── PricingSection.jsx
│   ├── ReviewsSection.jsx
│   ├── FaqSection.jsx
│   ├── Footer.jsx
│   └── FloatingWhatsApp.jsx
├── data/
│   └── siteContent.js       # Semua teks, harga, jadwal, FAQ, & link resmi terpusat
├── App.jsx
├── main.jsx
└── index.css
```

---

## 7. Tautan Eksternal Resmi

- **WhatsApp:** `https://wa.me/628563493093`
- **Google Business / Maps:** `https://maps.app.goo.gl/9wUhqu1WdJEcMNPg6`
- **Instagram:** `https://www.instagram.com/libracomputerngawi/`
- **Facebook:** `https://www.facebook.com/libracomputerngawi`

---

## 8. Non-Functional Requirements

- **Responsivitas:** Tampil optimal di mobile (`≥ 360px`), tablet, dan desktop (`1200px+`).
- **Performa:** Skor Lighthouse Performance & SEO minimal **90+**.
- **SEO Dasar:** Meta title, meta description, Open Graph tags, struktur heading semantik (`<h1>`–`<h3>`), `lang="id"`.
- **Aksesibilitas:** Kontras warna WCAG AA, `aria-label` pada tombol ikon, navigasi keyboard pada FAQ.

---

## 9. Kriteria Penerimaan (Acceptance Criteria)

- [ ] `npm install` dan `npm run dev` berjalan tanpa error.
- [ ] `npm run build` menghasilkan bundle statis di `dist/` tanpa error/warning kritis.
- [ ] Seluruh CTA WhatsApp membuka `wa.me/628563493093` dengan pesan pembuka otomatis.
- [ ] Seluruh tautan Google Maps, Instagram, dan Facebook valid dan terbuka di tab baru.
- [ ] Komponen FAQ dapat dibuka/tutup dengan mulus di desktop maupun mobile.
- [ ] Tidak ada hardcode teks yang sulit dirawat — semua konten utama berada di `src/data/siteContent.js`.

---

## 10. Rencana Pengembangan Berikutnya (Post-MVP)

1. Menambahkan foto asli lab komputer & suasana kelas LPK Libra (teroptimasi WebP).
2. Integrasi halaman detail kurikulum per minggu (Minggu 1, 2, 3).
3. Pelacakan konversi klik tombol WhatsApp (GA4 / Meta Pixel).
4. Penambahan halaman/artikel blog *Insights & Updates* untuk SEO lokal Ngawi.
