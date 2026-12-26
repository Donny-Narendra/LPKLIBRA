# Summary — Plan 3.3: Perakitan PDF Sertifikat Client-Side & Halaman Publik `/cek-sertifikat`

- **Phase:** 3
- **Plan:** `03-PLAN.md` (Wave 2)
- **Status:** Complete
- **Tasks Completed:** 3/3
- **Deviations:** 0 (2 perbaikan bug minor internal pada Task 3 sebelum commit)

## Tasks & Commits

| Task | Deskripsi | Commit | Files |
| :--- | :--- | :--- | :--- |
| 1 | Pasang `jspdf` & `qrcode`, buat `src/lib/certificatePdf.js` dengan dynamic import, QR code kontras tinggi, dan tautan `https://lpklibra.com/cek-sertifikat` | `bf0fb0f` | `package.json`, `package-lock.json`, `src/lib/certificatePdf.js` |
| 2 | Aktifkan tombol **Unduh Sertifikat PDF** dan tautan **Cek Online** di Portal Siswa (`StudentDashboard.jsx`) menggantikan placeholder Fase 2 | `31c8ee5` | `src/pages/portal/StudentDashboard.jsx` |
| 3 | Hubungkan `/cek-sertifikat` ke `GET /api/certificates/verify` dengan dukungan query `?nomor=` hasil scan QR, Zero Background Activity, dan badge sumber Edge Cache | `7a73617` | `src/pages/CertificateCheckPage.jsx` |

## Ringkasan Implementasi

1. **`src/lib/certificatePdf.js`:**
   - Mengekspor `buildCertificateVerifyUrl(certNumber)` yang selalu mengarah ke domain resmi `${SITE.domain}/cek-sertifikat?nomor=...`.
   - Mengekspor `downloadCertificatePdf(cert)` dengan validasi status `valid`, parsing aman `program_snapshot_json`, **dynamic `import('jspdf')` dan `import('qrcode')`**, perakitan PDF A4 Landscape bergaya *Warm Tech-Education* (`#FAF8F5`, `#1B365D`, `#D96B27`, `#2E7D5B`), tabel ringkas maks. 8 modul kompetensi (2 kolom), tanggal terbit `id-ID`, badge `TERVALIDASI ONLINE`, tautan klik-able (`doc.textWithLink`), serta QR code PNG (`doc.addImage`, 28×28 mm).
   - 0 request ke server/D1/R2 dan 0 penyimpanan biner di D1/R2 maupun `localStorage`/`sessionStorage`.
2. **`src/pages/portal/StudentDashboard.jsx`:**
   - Mengganti placeholder `"Unduh PDF aktif di Fase 3"` dengan tombol **Unduh Sertifikat PDF** (nonaktif saat status dicabut atau sedang merakit) dan tautan sekunder **Cek Online** ke `/cek-sertifikat?nomor=...`.
   - Menambahkan state lokal `downloadingCertId` dan `certActionNotice` ramah berbahasa Indonesia (`"PDF sertifikat (...) berhasil dirakit di perangkat Anda (0 Read D1)."`).
   - Tidak menambah polling atau mengubah mekanisme Delta Sync eksisting.
3. **`src/pages/CertificateCheckPage.jsx`:**
   - Membaca `?nomor=` via `useSearchParams()`. Membuka `/cek-sertifikat` tanpa `?nomor=` memicu **0 fetch**.
   - Verifikasi hanya berjalan saat submit form eksplisit (`onSubmit`) atau sekali saat mount jika terdapat `?nomor=` (dijaga `autoCheckedNomorRef` agar aman dari StrictMode React dan tidak memicu fetch ganda saat `setSearchParams` memperbarui URL).
   - Dilarang/tidak ada live search pada `onChange`.
   - Menampilkan kartu hasil sesuai status: **Valid** (hijau lembut + rincian modul kompetensi dari `program.modules`), **Dicabut** (terakota tegas + tautan WhatsApp), **Tidak Ditemukan (404)** (+ saran cek penulisan & WhatsApp), dan **Error**.
   - Badge sumber membaca `res.edgeCache === 'HIT' || res.d1Reads === 0` (`Sumber: Edge Cache (0 Read D1)` vs `Terverifikasi langsung (N Read D1)`). `src/lib/portalApi.js` tidak diubah karena pembaruan header `x-edge-cache` berada di cakupan Plan 3.5.

## Bukti Verifikasi

- **Install dependencies:** `npm install jspdf qrcode` — exited 0 (`added 52 packages, 0 vulnerabilities`).
- **Build & Code Splitting (Task 1, 2, 3):** `npm run build` — exited 0 (`built in 1.93s`):
  - Entry chunk utama: `dist/assets/index-DX-4zALS.js` (`342.18 kB │ gzip: 97.80 kB`)
  - Lazy chunk `qrcode`: `dist/assets/browser-DlzZMmFA.js` (`25.79 kB │ gzip: 10.14 kB`)
  - Lazy chunk `jspdf`: `dist/assets/jspdf.es.min-DDnUTGvE.js` (`390.88 kB │ gzip: 128.86 kB`)
  - Lazy chunk pendukung `jspdf`: `html2canvas.esm-QH1iLAAe.js` (`202.38 kB`), `purify.es-BC5_sZzG.js` (`34.08 kB`), `index.es-Bi-LuVoc.js` (`169.76 kB`)
  - Pemeriksaan isi entry chunk: `Select-String -Path dist/assets/index-*.js -Pattern "QRErrorCorrectLevel|jsPDFAPI" -Quiet` → `False` (0 byte library PDF/QR di bundle awal publik).
- **Verifikasi pola wajib:**
  - `src/lib/certificatePdf.js`: memuat dynamic `import('jspdf')`, `import('qrcode')`, `textWithLink`, `addImage`, dan URL verifikasi domain resmi `SITE.domain` (`https://lpklibra.com/cek-sertifikat?nomor=...`).
  - `src/pages/portal/StudentDashboard.jsx`: 0 match untuk `aktif di Fase 3`, terhubung ke `downloadCertificatePdf` & label `Unduh Sertifikat PDF`.
  - `src/pages/CertificateCheckPage.jsx`: 0 match untuk `Sedang Disiapkan (Fase 3)`, terhubung ke `/api/certificates/verify`, `useSearchParams`, dan `program.modules`.
- **Smoke test runtime `jspdf` + `qrcode` (Node ESM):** menghasilkan `PDF_BYTES=200325 HEADER=%PDF-1.3` dengan `QRCode.toDataURL`, `doc.addImage`, dan `doc.textWithLink`.

## Perbaikan Minor & Catatan

- **Perbaikan bug duplikasi fetch saat submit (Task 3):** Mengisi `autoCheckedNomorRef.current = cleaned` sebelum `setSearchParams({ nomor: cleaned }, { replace: true })` agar pembaruan query URL pasca-submit tidak memicu ulang `useEffect` verifikasi `?nomor=`.
- **Perbaikan tampilan teks (Task 3):** Menghapus karakter backtick literal pada petunjuk tanda hubung `(/ dan -)`.

## Deferred (Di Luar Cakupan Plan 3.3)

- Ekspos header `x-edge-cache` secara eksplisit di `src/lib/portalApi.js` (cakupan Plan 3.5).
- Uji browser menyeluruh unduh PDF di perangkat desktop/mobile serta uji integrasi Edge Cache MISS→HIT (cakupan Plan 3.6).
- File modified/untracked dari Fase 1 dan `.gsd/` lainnya tidak disentuh maupun ikut di-commit.
