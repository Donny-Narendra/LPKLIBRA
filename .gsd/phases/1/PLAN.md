---
phase: 1
plan: 1
wave: 1
depends_on: []
files_modified:
  - package.json
  - tailwind.config.js
  - index.html
  - public/_redirects
  - src/main.jsx
  - src/App.jsx
  - src/data/siteContent.js
  - src/data/blogPosts.js
  - src/data/marketplaceItems.js
  - src/components/Navbar.jsx
  - src/components/Footer.jsx
  - src/components/FloatingWhatsApp.jsx
  - src/components/HeroSection.jsx
  - src/components/TrustStrip.jsx
  - src/components/FaqSection.jsx
  - src/pages/HomePage.jsx
  - src/pages/OfficeBusinessPage.jsx
  - src/pages/RoboticsPage.jsx
  - src/pages/MarketplacePage.jsx
  - src/pages/BlogPage.jsx
  - src/pages/CertificateCheckPage.jsx
  - src/pages/LoginPage.jsx
autonomous: false
gap_closure: false

must_haves:
  truths:
    - "Seluruh halaman publik memakai palet Warm Tech-Education (latar putih hangat #FAF8F5, biru tua tenang #1B365D, aksen CTA oranye terakota #D96B27 / kuning madu, hijau lembut #2E7D5B untuk status)"
    - "Navigasi atas ringkas berisi 7 item: Beranda, Perkantoran & Bisnis, Robotika, Kreasi Alumni (/marketplace), Blog (/blog), Cek Sertifikat (/cek-sertifikat), dan tombol tegas Masuk (/login)"
    - "Layar pertama Beranda (desktop & mobile) 100% fokus pada Prioritas 1A (Perkantoran Modern: MS Office & Google Workspace 2 minggu, maks. 8 peserta, laptop disediakan) dan Prioritas 1B (Aplikasi Bisnis: ERP, Toserba & Koperasi B2C/B2B)"
    - "Halaman /robotika berurutan tegas: (1) Atas: Kelas & Ekskul Pelajar/Sekolah, (2) Tengah: Jasa Rancang Bangun & Otomasi Custom, (3) Bawah: Penjualan Kit Robotika terhubung ke /marketplace"
    - "Seluruh 4 rute WhatsApp pre-filled ke 628563493093 membawa pesan pembuka berbeda sesuai minat tanpa menyentuh D1"
    - "Seluruh halaman publik disajikan 100% dari static build / Edge Cache (0 transaksi D1 saat pengunjung menjelajah)"
    - "File public/_redirects memuat redirect 301 www.lpklibra.com -> https://lpklibra.com dan SPA fallback"
  artifacts:
    - "public/_redirects"
    - "src/data/siteContent.js"
    - "src/data/blogPosts.js"
    - "src/data/marketplaceItems.js"
    - "src/pages/HomePage.jsx"
    - "src/pages/OfficeBusinessPage.jsx"
    - "src/pages/RoboticsPage.jsx"
    - "src/pages/MarketplacePage.jsx"
    - "src/pages/BlogPage.jsx"
    - "src/pages/CertificateCheckPage.jsx"
    - "src/pages/LoginPage.jsx"
---

# Plan 1.1: Marketing Publik & UI/UX Hangat (0 Read D1)

## Objective
Membangun ulang seluruh etalase pemasaran publik **LPK Libra Ngawi v2** dengan sistem desain **Warm Tech-Education**, hierarki konten terkunci (Prioritas 1A Perkantoran Modern & 1B Aplikasi Bisnis di panggung utama, Prioritas 2 Kelompok Robotika sebagai pilar sekunder), 4 rute WhatsApp otomatis (*pre-filled*), halaman `/blog`, `/marketplace`, serta placeholder rapi untuk `/cek-sertifikat` dan `/login` — sepenuhnya dari *static build* dengan **0 transaksi ke Cloudflare D1**.

## Context
Load these files for context before executing:
- `.gsd/SPEC.md` (`FINALIZED` — acuan kontrak arsitektur, hierarki, & aturan kuota D1)
- `.agents/product-marketing.md` (acuan persona, bahasa pelanggan, *positioning*, *objection handling*, & pesan pre-filled WA)
- `.gsd/ARCHITECTURE.md` & `.gsd/STACK.md`
- `tailwind.config.js`, `src/App.jsx`, `src/data/siteContent.js`

### Panduan Copywriting & CRO (Wajib Diterapkan di Semua Task)
- **Diagnosis Copywriting:** Situasi B (suara merek hangat, sabar, praktis, membumi sudah ditetapkan di `.agents/product-marketing.md`). Pertahankan bahasa alami calon peserta & orang tua di Ngawi.
- **Aturan Anti-AI-Tell & Kejelasan:** Dilarang menulis pola klise (*"bukan sekadar X, melainkan Y"*, *"tanpa X, tanpa Y, tanpa Z"*), klaim kosong tanpa bukti (*"dijamin langsung kerja/PNS"*), atau tombol ambigu (*"Pelajari Lebih Lanjut"*).
- **CRO Phone-First Above-the-Fold:** Pada lebar HP (`375px`) sebelum *scroll*, pengunjung wajib langsung melihat: (1) janji nilai utama Perkantoran & Bisnis, (2) minimal satu sinyal bukti (*2.500+ alumni* / *kelas maks. 8 peserta* / *2 minggu*), dan (3) tombol CTA WhatsApp yang spesifik nilainya (*"Cek Jadwal Office & Workspace"*).
- **Hierarki Visual:** Maksimal 1 CTA utama beraksen oranye terakota (`#D96B27`) per layar agar perhatian tidak terpecah; CTA sekunder memakai garis tepi biru tua (`#1B365D`).

### Token Sistem Desain "Warm Tech-Education"
| Peran Token | Nilai Hex | Penggunaan |
| :--- | :--- | :--- |
| `warm-canvas` | `#FAF8F5` | Latar belakang utama halaman (*off-white* krem sangat muda) |
| `warm-surface` | `#FFFFFF` | Kartu konten, header, dan modal |
| `warm-alt` | `#F3EFE8` | Pita section selang-seling & kotak info lembut |
| `warm-border` | `#E7E1D6` | Garis tepi kartu & pemisah halus (`1px`) |
| `navy-primary` | `#1B365D` | Judul utama, navigasi aktif, footer, & elemen wibawa lembaga |
| `navy-dark` | `#122642` | Hover navy & latar footer |
| `navy-soft` | `#EEF2F7` | Badge lembaga & highlight ringan |
| `cta-terracotta` | `#D96B27` | Tombol aksi utama (CTA WhatsApp & pendaftaran) |
| `cta-terracotta-dark` | `#B8561B` | Hover tombol CTA utama |
| `cta-honey` | `#D99B26` | Aksen sekunder hangat (bintang/sorotan lembut) |
| `status-green` | `#2E7D5B` | Status valid, lulus, tersinkron, & ikon checklist |
| `status-green-soft` | `#ECFDF5` | Latar badge status positif |

---

## Tasks

<task type="auto">
  <name>Task 1: Setup Client-Side Routing, Warm Tech-Education Tokens, & Cloudflare _redirects</name>
  <files>
    package.json
    tailwind.config.js
    index.html
    public/_redirects
    src/main.jsx
    src/App.jsx
  </files>
  <action>
    Siapkan fondasi multi-halaman SPA dan sistem warna Warm Tech-Education.

    Steps:
    1. Install `react-router-dom` via `npm install react-router-dom`.
    2. Perbarui `tailwind.config.js` dengan token palet Warm Tech-Education (`warm.canvas: '#FAF8F5'`, `warm.alt: '#F3EFE8'`, `warm.border: '#E7E1D6'`, `navy.primary: '#1B365D'`, `navy.dark: '#122642'`, `navy.soft: '#EEF2F7'`, `cta.terracotta: '#D96B27'`, `cta.terracottaDark: '#B8561B'`, `cta.honey: '#D99B26'`, `status.green: '#2E7D5B'`, `status.greenSoft: '#ECFDF5'`) serta font `Plus Jakarta Sans` (`display`) dan `Inter` (`sans`).
    3. Perbarui `index.html`: set `lang="id"`, meta title & description sesuai LPK Libra v2 (Perkantoran Modern MS Office & Google Workspace, Aplikasi Bisnis ERP/Toserba/Koperasi, & Robotika Ngawi), serta body class `bg-warm-canvas text-slate-800`.
    4. Buat `public/_redirects` berisi aturan redirect satu arah 301 dan SPA fallback Cloudflare Pages:
       - `https://www.lpklibra.com/* https://lpklibra.com/:splat 301!`
       - `http://www.lpklibra.com/* https://lpklibra.com/:splat 301!`
       - `/* /index.html 200`
    5. Bungkus aplikasi di `src/main.jsx` dengan `BrowserRouter` dan konfigurasikan seluruh rute di `src/App.jsx`: `/`, `/perkantoran-bisnis`, `/robotika`, `/marketplace`, `/blog`, `/cek-sertifikat`, `/login`, serta fallback `*` ke `/` (dengan scroll-to-top saat pindah rute).

    AVOID: Memasang pemanggilan `/api/*`, `wrangler.toml`, atau binding D1 karena itu ruang lingkup Fase 2 (halaman publik wajib 0 Read D1).
    USE: `react-router-dom` v6+ untuk navigasi instan sisi klien tanpa reload penuh.
  </action>
  <verify>
    npm run build; Test-Path "dist/_redirects"; Get-Content "dist/_redirects"
  </verify>
  <done>
    `npm run build` sukses tanpa error; `dist/_redirects` memuat aturan 301 `www.lpklibra.com` → `https://lpklibra.com` dan SPA fallback `/* /index.html 200`; 7 rute utama terdaftar di `src/App.jsx`.
  </done>
</task>

<task type="auto">
  <name>Task 2: Author Conversion Copywriting Data Layer & 4 Pre-filled WhatsApp Routes</name>
  <files>
    src/data/siteContent.js
    src/data/blogPosts.js
    src/data/marketplaceItems.js
  </files>
  <action>
    Susun seluruh konten teks, hierarki program, blok kepercayaan, FAQ, artikel blog, dan katalog marketplace dalam modul data statis (0 Read D1) mengikuti skill `copywriting` dan `cro`.

    Steps:
    1. Perbarui `src/data/siteContent.js`:
       - Identitas & lokasi akurat sesuai SPEC: `LPK Libra (Libra Computer Ngawi)`, alamat `Jl. Raden Patah Gg Wijayakusuma No. 18, Ngawi, Jawa Timur (750 meter dari Benteng Van den Bosch)`, WhatsApp `628563493093` (`0856-34-93-0-93`), tautan Google Maps (`https://maps.app.goo.gl/9wUhqu1WdJEcMNPg6`), Instagram, dan Facebook.
       - Helper `waUrl(intentKey)` dengan 4 pesan pre-filled eksak sesuai `.agents/product-marketing.md`:
         - `office`: "Halo Admin LPK Libra, saya ingin info jadwal & promo Kursus Microsoft Office dan Google Workspace."
         - `bisnis`: "Halo Admin LPK Libra, saya tertarik info pelatihan Aplikasi ERP / Pengelolaan Toserba & Koperasi (untuk individu / staf lembaga)."
         - `robotika_kelas`: "Halo Admin LPK Libra, saya ingin konsultasi Kelas / Kemitraan Ekstrakurikuler Robotika untuk pelajar/sekolah."
         - `robotika_custom`: "Halo Admin LPK Libra, saya ingin diskusi kebutuhan Jasa Rancang Bangun Otomasi / pemesanan Kit Robotika."
       - Data Prioritas 1A (*Perkantoran Modern: Microsoft Office & Google Workspace* — pelatihan kilat 2 minggu "Cendekiawan Digital", kelas maks. 8 peserta, laptop disediakan) & Prioritas 1B (*Aplikasi Bisnis: ERP, Pengelolaan Toserba & Koperasi* — jalur individu pencari kerja & pelatihan staf lembaga/B2B).
       - Data Blok Kepercayaan: `2.500+ alumni`, `kelas maks. 8 peserta`, `fasilitas laptop & internet cepat`, `area parkir aman`, `sertifikat resmi bervalidasi online`, `akses uji kompetensi gratis`, `lokasi 750 m dari Benteng Van den Bosch`.
       - Data Prioritas 2 (*Kelompok Robotika*) berurutan 3 sub-prioritas: (1) Kelas & Ekskul Pelajar/Sekolah, (2) Jasa Rancang Bangun & Otomasi Custom, (3) Penjualan Kit Robotika.
       - FAQ berbasis keberatan nyata dari `.agents/product-marketing.md` (mulai dari nol, tidak punya laptop, efektivitas 2 minggu, pengakuan sertifikat online, biaya alat robotika).
    2. Buat `src/data/blogPosts.js` berisi 4–6 artikel SEO lokal Ngawi terbagi dalam 2 klaster: (1) Karier, Excel/Google Workspace, pembukuan toserba/koperasi (prioritas utama), dan (2) Edukasi STEM & merakit robotika.
    3. Buat `src/data/marketplaceItems.js` berisi daftar statis item untuk kategori `Kreasi Alumni` dan `Kit Robotika` (lengkap dengan judul, ringkasan manfaat, kategori, dan CTA WhatsApp pre-filled).

    AVOID: Kalimat klise AI (*"bukan sekadar X, melainkan Y"*), klaim tanpa bukti (*"dijamin diterima PNS"*), atau tombol generik *"Pelajari Lebih Lanjut"*.
    USE: Bahasa Indonesia yang hangat, spesifik, konkret, dan mencerminkan keluhan asli pencari kerja, pengelola toserba/koperasi, serta orang tua di Ngawi.
  </action>
  <verify>
    node -e "Promise.all([import('./src/data/siteContent.js'), import('./src/data/blogPosts.js'), import('./src/data/marketplaceItems.js')]).then(([s, b, m]) => { console.log('WA intents:', Object.keys(s.WA_INTENTS)); console.log('Blog count:', b.BLOG_POSTS.length); console.log('Marketplace count:', m.MARKETPLACE_ITEMS.length); })"
  </verify>
  <done>
    Keempat intent WhatsApp (`office`, `bisnis`, `robotika_kelas`, `robotika_custom`) menghasilkan URL `https://wa.me/628563493093?text=...` yang valid; data blog dan marketplace ter-export tanpa error.
  </done>
</task>

<task type="auto">
  <name>Task 3: Build Shared Warm Navigation (Navbar), Footer, & FloatingWhatsApp</name>
  <files>
    src/components/Navbar.jsx
    src/components/Footer.jsx
    src/components/FloatingWhatsApp.jsx
  </files>
  <action>
    Bangun komponen navigasi bersama dan footer yang ringkas, hangat, dan responsif di desktop maupun ponsel.

    Steps:
    1. Perbarui `src/components/Navbar.jsx`:
       - Sticky header (`bg-white/95 backdrop-blur border-b border-warm-border`).
       - Tepat 6 tautan navigasi + 1 tombol tegas **Masuk**:
         1. `Beranda` (`/`)
         2. `Perkantoran & Bisnis` (`/perkantoran-bisnis`)
         3. `Robotika` (`/robotika`)
         4. `Kreasi Alumni` (`/marketplace`)
         5. `Blog` (`/blog`)
         6. `Cek Sertifikat` (`/cek-sertifikat`)
         7. Tombol tegas **Masuk** (`/login`, gaya solid `bg-navy-primary hover:bg-navy-dark text-white`).
       - Gunakan `NavLink` agar halaman aktif terlihat jelas (`text-navy-primary font-semibold`).
       - Sediakan drawer menu mobile yang lega dan mudah disentuh (min. target sentuh `44px`).
    2. Perbarui `src/components/Footer.jsx`:
       - Latar `bg-navy-dark text-slate-200`, menampilkan alamat lengkap `Jl. Raden Patah Gg Wijayakusuma No. 18, Ngawi (750 m dari Benteng Van den Bosch)`, nomor WhatsApp `0856-34-93-0-93`, tautan cepat program, serta tautan resmi Google Maps, Instagram, dan Facebook.
    3. Perbarui `src/components/FloatingWhatsApp.jsx`:
       - Tombol melayang di pojok kanan bawah (`bg-cta-terracotta` atau `bg-status-green` yang kontras & tidak menutupi teks penting di mobile), membuka WhatsApp Admin dengan pesan konsultasi umum atau sesuai halaman aktif.

    AVOID: Menambah lebih dari 7 item di navbar atas atau menyembunyikan tombol **Masuk** di dalam submenu desktop.
    USE: `NavLink` dari `react-router-dom` untuk navigasi antarhalaman.
  </action>
  <verify>
    npm run build
  </verify>
  <done>
    Navbar memuat tepat 6 tautan + tombol Masuk (`/login`), menu mobile berfungsi baik, Footer menampilkan alamat & kontak akurat sesuai SPEC, dan build bersih.
  </done>
</task>

<task type="auto">
  <name>Task 4: Build Beranda (/) & Halaman Perkantoran & Bisnis (/perkantoran-bisnis)</name>
  <files>
    src/components/HeroSection.jsx
    src/components/TrustStrip.jsx
    src/components/FaqSection.jsx
    src/pages/HomePage.jsx
    src/pages/OfficeBusinessPage.jsx
  </files>
  <action>
    Implementasikan Beranda (`/`) dan halaman khusus `/perkantoran-bisnis` dengan alur CRO tinggi dan ruang napas visual (*whitespace*) yang nyaman.

    Steps:
    1. Perbarui `src/components/HeroSection.jsx` agar layar pertama (desktop & mobile) **100% fokus pada Prioritas 1**:
       - Badge lembut: *"Kelas Kecil Maks. 8 Peserta • 750 m dari Benteng Van den Bosch"*.
       - Headline konkret & bernilai: menyoroti penguasaan **Microsoft Office, Google Workspace, & Aplikasi Bisnis (ERP, Toserba, Koperasi)** dalam pelatihan kilat 2 minggu siap kerja.
       - Subheadline singkat dalam bahasa pelanggan (pemula dari nol, laptop & internet cepat disediakan, sertifikat bervalidasi online).
       - 1 CTA Utama beraksen `bg-cta-terracotta`: *"Cek Jadwal Office & Workspace (WhatsApp)"* (`waUrl('office')`) + 1 CTA Sekunder outline `border-navy-primary`: *"Lihat Jalur ERP, Toserba & Koperasi"* (scroll ke jalur 1B / ke `/perkantoran-bisnis`).
       - Ringkasan bukti langsung terlihat di atas lipatan HP (`2.500+ Alumni`, `Maks. 8 Peserta/Kelas`, `Laptop Disediakan`).
    2. Buat `src/components/TrustStrip.jsx` yang menampilkan seluruh 6 pilar kepercayaan SPEC: **2.500+ alumni**, **kelas maks. 8 peserta**, **laptop & internet cepat disediakan**, **area parkir aman**, **sertifikat resmi bervalidasi online**, **akses uji kompetensi gratis**, dan **lokasi 750 m dari Benteng Van den Bosch**.
    3. Buat `src/pages/HomePage.jsx` dengan urutan layar tegas sesuai SPEC:
       - Layar 1: `HeroSection` (100% Prioritas 1).
       - Layar 2: Dua kartu jalur panggung utama berdampingan — **Prioritas 1A (Perkantoran Modern: MS Office & Google Workspace)** dengan CTA `waUrl('office')` dan **Prioritas 1B (Aplikasi Bisnis: ERP, Pengelolaan Toserba & Koperasi — Individu & Staf Lembaga)** dengan CTA `waUrl('bisnis')`.
       - Layar 3: `TrustStrip` (blok kepercayaan & lokasi).
       - Layar 4: `FaqSection` (menjawab keberatan utama pemula, laptop, durasi 2 minggu, & sertifikat).
       - Layar 5 (Bagian Bawah — Pilar Sekunder): Blok **Kelompok Robotika** yang ringkas dan hangat (menjelaskan Kelas & Ekskul, Jasa Rancang Bangun Custom, serta Kit Robotika) dengan tombol navigasi ke `/robotika`.
    4. Buat `src/pages/OfficeBusinessPage.jsx` (`/perkantoran-bisnis`):
       - Rincian mendalam modul Prioritas 1A (Word, Excel formula/laporan, PowerPoint + Google Drive, Docs, Sheets, Slides, Forms) dan Prioritas 1B (POS/kasir & stok Toserba, simpan pinjam & SHU Koperasi, alur ERP dasar).
       - Pemisahan jelas jalur **Individu (B2C)** vs **Pelatihan Staf Lembaga / In-House (B2B)** dengan CTA `waUrl('office')` dan `waUrl('bisnis')`.

    AVOID: Menaruh promosi Robotika di atas lipatan Beranda atau menumpuk lebih dari 1 CTA utama oranye pada area yang sama.
    USE: Whitespace lapang (`py-14 sm:py-20`), kartu putih dengan border `border-warm-border`, dan tipografi yang mudah dipindai di ponsel.
  </action>
  <verify>
    npm run build
  </verify>
  <done>
    Beranda menampilkan 100% Prioritas 1 di layar pertama, diikuti 2 kartu 1A & 1B, blok kepercayaan lengkap, FAQ, dan blok sekunder Robotika di bawah; halaman `/perkantoran-bisnis` merinci jalur B2C & B2B dengan CTA WA terpisah.
  </done>
</task>

<task type="auto">
  <name>Task 5: Build /robotika (3-Tier Order), /marketplace, /blog, /cek-sertifikat & /login Placeholders</name>
  <files>
    src/pages/RoboticsPage.jsx
    src/pages/MarketplacePage.jsx
    src/pages/BlogPage.jsx
    src/pages/CertificateCheckPage.jsx
    src/pages/LoginPage.jsx
  </files>
  <action>
    Bangun 5 halaman publik dan portal placeholder tersisa secara 100% statis (0 Read D1).

    Steps:
    1. Buat `src/pages/RoboticsPage.jsx` (`/robotika`) dengan urutan layar **mutlak sesuai SPEC**:
       - **Layar Atas (Sub-Prioritas #1):** *Kelas & Ekskul Pelajar/Sekolah* (SD–SMK, praktik merakit & logika hands-on, raport & sertifikat resmi) → CTA `waUrl('robotika_kelas')`.
       - **Layar Tengah (Sub-Prioritas #2):** *Jasa Rancang Bangun & Otomasi Custom* (studi kasus & layanan prototipe untuk instansi/UMKM/lomba sebagai bukti kepakaran praktisi) → CTA `waUrl('robotika_custom')`.
       - **Layar Bawah (Sub-Prioritas #3):** *Penjualan Kit Robotika Siap Rakit* → kartu pratinjau kit dengan tautan langsung ke `/marketplace?kategori=kit-robotika` dan CTA `waUrl('robotika_custom')`.
    2. Buat `src/pages/MarketplacePage.jsx` (`/marketplace`):
       - Etalase **Kreasi Alumni & Kit Robotika** dari `src/data/marketplaceItems.js` dengan filter tab sisi klien (`Semua`, `Kreasi Alumni`, `Kit Robotika`) dan dukungan query string `?kategori=`.
    3. Buat `src/pages/BlogPage.jsx` (`/blog`):
       - Daftar artikel SEO lokal dari `src/data/blogPosts.js` dengan filter klaster (`Semua`, `Karier & Bisnis`, `STEM & Robotika`) serta tampilan baca artikel ringkas (modal atau panel ekspansi) tanpa request backend.
    4. Buat `src/pages/CertificateCheckPage.jsx` (`/cek-sertifikat`):
       - Antarmuka pencarian nomor sertifikat yang rapi dan terpercaya (input nomor sertifikat + tombol Cek Keaslian), menampilkan pemberitahuan ramah bahwa integrasi validasi langsung ke Cloudflare D1 & Edge Cache sedang disiapkan untuk rilis Fase 3 (0 request jaringan/D1).
    5. Buat `src/pages/LoginPage.jsx` (`/login`):
       - Gerbang login terpadu 3 peran (Admin, Instruktur, Siswa) dengan input identitas & kata sandi, **checkbox pengamanan komputer lab: *"Saya memakai komputer lab/bersama"*** (sesuai SPEC Bagian 3), serta pemberitahuan bahwa autentikasi *stateless* aktif di Fase 2 (0 request jaringan/D1).

    AVOID: Melakukan `fetch()` ke endpoint backend apa pun atau menukar urutan 3 sub-prioritas di `/robotika`.
    USE: State React lokal (`useState`, `useSearchParams`) sehingga semua filter berjalan instan di browser.
  </action>
  <verify>
    npm run build
  </verify>
  <done>
    Semua 5 rute (`/robotika`, `/marketplace`, `/blog`, `/cek-sertifikat`, `/login`) ter-render rapi tanpa error build maupun console error, dengan 0 transaksi jaringan ke D1.
  </done>
</task>

<task type="checkpoint:human-verify">
  <name>Task 6: Visual Verification (Desktop & Mobile) & 0-D1-Read Audit</name>
  <files>
    dist/index.html
    dist/_redirects
  </files>
  <action>
    Jalankan `npm run preview` dan lakukan pemeriksaan langsung di browser pada dua ukuran layar:
    1. **Desktop (`1280px+`):**
       - Cek palet *Warm Tech-Education* (latar krem hangat `#FAF8F5`, navy `#1B365D`, CTA terakota `#D96B27`, status hijau lembut `#2E7D5B`).
       - Cek Navbar memuat tepat 6 tautan + tombol **Masuk**.
       - Cek Beranda layar pertama 100% fokus Prioritas 1A & 1B, dan Robotika berada di bagian bawah.
       - Cek `/robotika` berurutan: Atas (Kelas/Ekskul) → Tengah (Jasa Custom) → Bawah (Kit → `/marketplace`).
    2. **Mobile (`375px`):**
       - Cek tidak ada *horizontal scroll/overflow* di seluruh 7 rute.
       - Cek di layar pertama Beranda (sebelum scroll) terlihat: janji nilai utama, minimal 1 bukti sosial (`2.500+ alumni` / `maks. 8 peserta`), dan CTA utama WhatsApp.
       - Cek menu hamburger & akordeon FAQ nyaman disentuh.
    3. **Audit 0 Read D1 & Rute WhatsApp:**
       - Buka DevTools → tab **Network (Fetch/XHR)**, jelajahi seluruh 7 rute, pastikan **0 request ke `/api/*` atau D1**.
       - Klik/inspeksi 4 tombol WhatsApp (Office, Bisnis, Kelas Robotika, Custom/Kit) dan pastikan mengarah ke `wa.me/628563493093` dengan teks pre-filled yang berbeda.
  </action>
  <verify>
    npm run build; npm run preview
  </verify>
  <done>
    User menyetujui tampilan desktop & mobile, 0 transaksi D1 terverifikasi di DevTools, dan aturan `_redirects` 301 `www` → root terkonfirmasi siap deploy.
  </done>
</task>

---

## Must-Haves
After all tasks complete, verify:
- [ ] Palet *Warm Tech-Education* aktif konsisten di seluruh halaman.
- [ ] Navigasi atas ringkas (6 tautan + tombol Masuk) dan responsif di mobile.
- [ ] Hierarki Prioritas 1A/1B di layar pertama Beranda, serta urutan 3 tingkat di `/robotika` (Ekskul → Custom → Kit) sesuai `.gsd/SPEC.md`.
- [ ] 4 rute WhatsApp pre-filled ke `628563493093` aktif dan terpisah per minat.
- [ ] Blok kepercayaan lengkap (2.500+ alumni, maks. 8 peserta, laptop & WiFi, parkir aman, sertifikat online, uji kompetensi gratis, 750 m dari Benteng Van den Bosch).
- [ ] 0 transaksi D1 saat menjelajahi seluruh halaman publik (termasuk `/blog`, `/marketplace`, `/cek-sertifikat`, `/login`).
- [ ] `dist/_redirects` memuat redirect 301 `www.lpklibra.com` → `https://lpklibra.com`.

## Success Criteria
- [ ] Semua 5 task `auto` lulus `npm run build` tanpa error.
- [ ] Task 6 (`checkpoint:human-verify`) desktop (`1280px`) & mobile (`375px`) disetujui.
- [ ] Siap lanjut ke `/verify 1` dan kemudian `/plan 2`.
