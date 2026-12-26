---
phase: 3
plan: 3
wave: 2
depends_on:
  - "3.1"
files_modified:
  - package.json
  - src/lib/certificatePdf.js
  - src/pages/portal/StudentDashboard.jsx
  - src/pages/CertificateCheckPage.jsx
autonomous: true
user_setup: []

must_haves:
  truths:
    - "Tombol Unduh Sertifikat PDF di Portal Siswa merakit file PDF resmi langsung di sisi browser (0 penyimpanan biner di D1/R2) via dynamic import jspdf & qrcode agar bundle halaman publik tidak membengkak"
    - "PDF sertifikat memuat identitas resmi LPK Libra Ngawi, nama lulusan, program & rincian modul kompetensi dari program_snapshot_json, nomor sertifikat unik, QR code yang dapat dipindai, serta tautan verifikasi ke https://lpklibra.com/cek-sertifikat?nomor=..."
    - "Halaman publik /cek-sertifikat terhubung ke GET /api/certificates/verify (1 Read pertama → 0 Read Edge Cache), menampilkan rincian kompetensi dari program_snapshot_json, mendukung parameter URL ?nomor=... hasil scan QR, dan tidak memicu request otomatis tanpa aksi user atau query ?nomor="
  artifacts:
    - "src/lib/certificatePdf.js exists"
    - "src/pages/portal/StudentDashboard.jsx renders active Unduh Sertifikat PDF button"
    - "src/pages/CertificateCheckPage.jsx calls GET /api/certificates/verify"
  key_links:
    - "StudentDashboard.jsx dynamically triggers downloadCertificatePdf(cert) from src/lib/certificatePdf.js"
    - "certificatePdf.js encodes https://lpklibra.com/cek-sertifikat?nomor=<cert_number> into QR and text link"
    - "CertificateCheckPage.jsx reads ?nomor= query param and verifies via /api/certificates/verify"
---

# Plan 3.3: Perakitan PDF Sertifikat Client-Side & Halaman Publik `/cek-sertifikat`

<objective>
Menginstal `jspdf` dan `qrcode` (dimuat secara dinamis saat tombol diklik), membangun generator PDF e-sertifikat resmi LPK Libra di sisi browser siswa (tanpa menyentuh D1/R2), mengaktifkan tombol **"Unduh Sertifikat PDF"** di Portal Siswa, serta menyambungkan halaman publik `/cek-sertifikat` ke API `GET /api/certificates/verify` ber-Edge Cache.

Purpose: Menyelesaikan pengalaman sertifikasi ujung-ke-ujung (QR pada PDF siswa langsung dapat dipindai HRD ke halaman `/cek-sertifikat`).
Output: `src/lib/certificatePdf.js`, pembaruan `package.json`, `StudentDashboard.jsx`, dan `CertificateCheckPage.jsx`.
</objective>

<context>
Load for context:
- `.gsd/SPEC.md` (Bagian 1, 2, 3, 4, 7)
- `src/data/siteContent.js` (`SITE.domain`, `SITE.address`, `SITE.landmark`, `waUrl`)
- `src/pages/portal/StudentDashboard.jsx` (lihat bagian tab `certificates` dan placeholder `"Unduh PDF aktif di Fase 3"`)
- `src/pages/CertificateCheckPage.jsx`
- `src/lib/portalApi.js`
- `tailwind.config.js` (token warna *Warm Tech-Education*: `#FAF8F5`, `#1B365D`, `#D96B27`, `#2E7D5B`)
</context>

<tasks>

<task type="auto">
  <name>Task 1: Pasang jspdf & qrcode + Buat Generator PDF Client-Side (src/lib/certificatePdf.js)</name>
  <files>
    package.json
    src/lib/certificatePdf.js
  </files>
  <action>
    1. Pasang dependensi client-side murni: `npm install jspdf qrcode`.
    2. Buat `src/lib/certificatePdf.js`:
       - Ekspor `buildCertificateVerifyUrl(certNumber)`: mengembalikan `${SITE.domain}/cek-sertifikat?nomor=${encodeURIComponent(String(certNumber || '').trim().toUpperCase())}` (selalu domain resmi `https://lpklibra.com/cek-sertifikat`).
       - Ekspor `async function downloadCertificatePdf(cert)`:
         - Validasi `cert && cert.cert_number && cert.status === 'valid'` (jika dicabut, lempar error ramah berbahasa Indonesia).
         - Parse `program_snapshot_json` secara aman (`modules`, `program_name`, `batch_code`, `track_code`).
         - **WAJIB dynamic import** di dalam fungsi:
           ```js
           const [{ jsPDF }, QRCodeModule] = await Promise.all([
             import('jspdf'),
             import('qrcode'),
           ]);
           const QRCode = QRCodeModule.default || QRCodeModule;
           ```
           (Agar 0 byte `jspdf`/`qrcode` ikut terbawa di bundle halaman publik!)
         - Generate QR code PNG data URL kontras tinggi:
           `const qrDataUrl = await QRCode.toDataURL(verifyUrl, { width: 256, margin: 1, color: { dark: '#1B365D', light: '#FFFFFF' } });`
         - Rakit PDF A4 Landscape (`new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })`, 297×210 mm) bergaya *Warm Tech-Education*:
           - Latar putih hangat (`#FAF8F5`), bingkai luar *deep navy* (`#1B365D`) ganda + garis aksen terakota (`#D96B27`).
           - Header lembaga: `LPK LIBRA NGAWI` (`LKP Libra Computer Ngawi`) + alamat `Jl. Raden Patah Gg Wijayakusuma No. 18, Ngawi • 750 m dari Benteng Van den Bosch`.
           - Judul utama: `SERTIFIKAT KOMPETENSI`, subjudul `Nomor: ${cert.cert_number}`.
           - Blok penerima: `Diberikan kepada:` → **nama lulusan** (`cert.graduate_name`), program (`program_name`), dan angkatan (`batch_code`).
           - Tabel ringkas rincian modul kompetensi dari `snapshot.modules` (maks. 6–8 modul rapi 2 kolom: nama modul + nilai bila ada).
           - Footer kiri: tanggal terbit (`id-ID`), status `TERVALIDASI ONLINE` (hijau `#2E7D5B`), tautan teks klik-able `doc.textWithLink(verifyUrl, ..., { url: verifyUrl })`.
           - Footer kanan: gambar QR code (`doc.addImage(qrDataUrl, 'PNG', x, y, 28, 28)`) dengan label kecil `"Pindai untuk cek keaslian"`.
         - Unduh file langsung di browser: `doc.save(\`Sertifikat-LPK-Libra-\${safeFileCode}.pdf\`)`.

    AVOID: Top-level static import `import { jsPDF } from 'jspdf'`, mengirim request ke server/D1/R2 saat merakit PDF, atau membuat QR manual tanpa `qrcode`.
    USE: Dynamic `import()` untuk `jspdf` dan `qrcode` agar kompatibel di desktop & browser ponsel sekaligus menjaga bundle awal ramping.
  </action>
  <verify>
    npm run build; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; Select-String -Path src/lib/certificatePdf.js -Pattern "import\('jspdf'\)|import\('qrcode'\)|lpklibra\.com/cek-sertifikat|textWithLink|addImage"
  </verify>
  <done>
    `npm run build` lulus dengan chunk terpisah untuk `jspdf`/`qrcode`, dan `src/lib/certificatePdf.js` memakai dynamic import serta menyematkan nomor sertifikat, QR code, dan tautan `https://lpklibra.com/cek-sertifikat`.
  </done>
</task>

<task type="auto">
  <name>Task 2: Aktifkan Tombol "Unduh Sertifikat PDF" di Portal Siswa</name>
  <files>
    src/pages/portal/StudentDashboard.jsx
  </files>
  <action>
    Perbarui tab `certificates` pada `src/pages/portal/StudentDashboard.jsx`:
    1. Import `buildCertificateVerifyUrl` dan `downloadCertificatePdf` dari `../../lib/certificatePdf`.
    2. Tambahkan state lokal `downloadingCertId` dan `certActionNotice` (sukses / error ramah berbahasa Indonesia).
    3. Ganti placeholder badge `"Unduh PDF aktif di Fase 3"` dengan:
       - Tombol utama **"Unduh Sertifikat PDF"** (disabled jika `!isValid` atau sedang `downloadingCertId === cert.id`), memanggil `await downloadCertificatePdf(cert)` tanpa request API/D1!
       - Tautan sekunder `<Link to={\`/cek-sertifikat?nomor=\${encodeURIComponent(cert.cert_number)}\`}>Cek Online</Link>` agar siswa dapat langsung mengetes validasi publiknya.
    4. Tampilkan notifikasi kecil bila perakitan PDF selesai (*"PDF sertifikat berhasil dirakit di perangkat Anda (0 Read D1)."*) atau jika gagal.
    5. Jangan menambah polling atau mengubah alur Delta Sync eksisting di `StudentDashboard.jsx`.

    AVOID: Menyimpan blob PDF ke `localStorage` / `sessionStorage` atau memicu panggilan `fetch` saat mengunduh PDF.
  </action>
  <verify>
    npm run build; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; $old = Select-String -Path src/pages/portal/StudentDashboard.jsx -Pattern "aktif di Fase 3"; if ($old) { $old; exit 1 } else { Select-String -Path src/pages/portal/StudentDashboard.jsx -Pattern "Unduh Sertifikat PDF|downloadCertificatePdf" }
  </verify>
  <done>
    Placeholder Fase 2 hilang, tombol **"Unduh Sertifikat PDF"** terhubung ke `downloadCertificatePdf`, dan `npm run build` lulus.
  </done>
</task>

<task type="auto">
  <name>Task 3: Hubungkan Halaman Publik `/cek-sertifikat` ke API Edge Cache</name>
  <files>
    src/pages/CertificateCheckPage.jsx
  </files>
  <action>
    Perbarui `src/pages/CertificateCheckPage.jsx` agar benar-benar memverifikasi keaslian sertifikat secara online:
    1. Gunakan `useSearchParams()` untuk membaca `?nomor=...` (hasil scan QR PDF!).
    2. Buat fungsi `verifyCertificate(rawNumber)` yang memanggil `portalGet(\`/api/certificates/verify?cert_number=\${encodeURIComponent(cleaned)}\`)` (catatan: `portalGet` sudah membaca header `x-d1-reads` dan `x-d1-writes`; baca juga `x-edge-cache` bila tersedia, atau gunakan properti dari response `res.edgeCache` yang akan ditambahkan di Plan 3.5 — untuk sementara tangani `res.d1Reads === 0` dengan ramah: tampilkan `"Edge Cache (0 Read D1)"` vs `"1 Read D1"`).
       - Jangan pernah mengirim request saat user sekadar mengetik (`onChange`) — **NO live search!**
       - Hanya panggil `verifyCertificate` saat form disubmit (`onSubmit` / tombol **Cek Keaslian Sertifikat**) ATAU sekali saat mount jika URL memiliki query `?nomor=...` tidak kosong (gunakan `useRef` guard agar StrictMode tidak memanggil dua kali tanpa sengaja).
       - Bila `/cek-sertifikat` dibuka **tanpa** `?nomor=`, lakukan **0 fetch** ke server!
    3. Sinkronkan URL query `?nomor=...` via `setSearchParams({ nomor: cleaned }, { replace: true })` saat submit berhasil/ditemukan agar tautan mudah disalin HRD.
    4. Render hasil dengan gaya *Warm Tech-Education*:
       - **Valid (`found && valid`):** kartu hijau lembut (`status-greenSoft`/`status-green`) dengan badge `Sertifikat Asli & Valid`, nama lulusan, nomor sertifikat (`font-mono`), tanggal terbit (`id-ID`), nama program, kode angkatan, tingkat kehadiran (bila ada), serta grid/tabel **Rincian Modul Kompetensi & Nilai** dari `certificate.program.modules`.
       - **Dicabut (`found && !valid`):** peringatan terracotta tegas bertuliskan `Sertifikat Dicabut` beserta tautan verifikasi WhatsApp Admin.
       - **Tidak ditemukan (`status === 404`):** pesan ramah bahwa nomor tidak ditemukan + saran cek penulisan huruf/angka + tautan WhatsApp Admin pre-filled.
       - Tampilkan badge kecil transparan (mis. `Sumber: Edge Cache (0 Read D1)` saat `d1Reads === 0`, atau `Terverifikasi langsung (1 Read D1)` saat `d1Reads > 0`).

    AVOID: Memanggil `/api/certificates/verify` di dalam `onChange`, menampilkan placeholder `"Fase 3"`, atau memanggil API saat `?nomor=` kosong.
  </action>
  <verify>
    npm run build; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; $old = Select-String -Path src/pages/CertificateCheckPage.jsx -Pattern "Sedang Disiapkan \(Fase 3\)"; if ($old) { $old; exit 1 } else { Select-String -Path src/pages/CertificateCheckPage.jsx -Pattern "/api/certificates/verify|useSearchParams|program\.modules" }
  </verify>
  <done>
    `/cek-sertifikat` ter-build bersih, bebas teks placeholder Fase 3, mendukung scan QR via `?nomor=`, dan hanya memanggil `/api/certificates/verify` secara eksplisit.
  </done>
</task>

</tasks>

<verification>
After all tasks complete, verify:
- [ ] `npm run build` lulus tanpa error
- [ ] `jspdf` dan `qrcode` menghasilkan lazy chunk terpisah (tidak masuk ke entry chunk publik)
- [ ] `StudentDashboard.jsx` dapat memicu unduh PDF tanpa request jaringan ke D1/R2
- [ ] `CertificateCheckPage.jsx` 0 fetch saat dibuka tanpa `?nomor=`, dan 1 fetch eksak saat submit atau scan QR `?nomor=`
</verification>

<success_criteria>
- [ ] Semua 3 task terverifikasi
- [ ] Must-haves terkonfirmasi dan siap diuji di Plan 3.6
</success_criteria>
