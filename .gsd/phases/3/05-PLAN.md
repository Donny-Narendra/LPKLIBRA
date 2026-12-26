---
phase: 3
plan: 5
wave: 3
depends_on:
  - "3.1"
  - "3.2"
files_modified:
  - src/lib/d1AuditLog.js
  - src/lib/portalApi.js
  - src/components/PortalLayout.jsx
  - src/components/admin/AdminQuotaAuditPanel.jsx
  - src/components/admin/AdminCertIssuePanel.jsx
  - src/components/admin/AdminPublicContentPanel.jsx
  - src/pages/portal/AdminDashboard.jsx
autonomous: true
user_setup: []

must_haves:
  truths:
    - "Seluruh panggilan portal API mencatat jumlah rows_read (x-d1-reads), rows_written (x-d1-writes), dan status x-edge-cache ke ring buffer memori src/lib/d1AuditLog.js (tanpa query D1 tambahan, dibersihkan saat Logout)"
    - "Panel Admin menyediakan penerbitan sertifikat massal per angkatan: pilih kelas -> muat siswa (maks. 8) -> centang siswa berstatus lulus -> terbitkan batch ke POST /api/admin/certificates (update counter global lokal tanpa refetch)"
    - "Panel Admin menyediakan CRUD draf konten publik (blog, kreasi_alumni, custom_project, kit_robotika, promo) di public_contents serta tombol Publikasikan ke Website (POST /api/admin/publish) yang menaikkan public_publish_version dan menyegarkan Edge Cache publik"
    - "Panel Audit Kuota D1 (tab Admin) menampilkan ringkasan transparan rows_read & rows_written sesi terhadap target efisiensi SPEC.md"
    - "Menu bawah ponsel di PortalLayout mendukung 6 tab Admin secara rapi (scrollable horizontal tanpa menumpuk 2 baris di layar 375px)"
  artifacts:
    - "src/lib/d1AuditLog.js exists"
    - "src/components/admin/AdminQuotaAuditPanel.jsx exists"
    - "src/components/admin/AdminCertIssuePanel.jsx exists"
    - "src/components/admin/AdminPublicContentPanel.jsx exists"
    - "src/pages/portal/AdminDashboard.jsx integrates all 3 panels as lazy tabs"
  key_links:
    - "src/lib/portalApi.js logs every request into src/lib/d1AuditLog.js and exposes edgeCache + portalDelete"
    - "AdminCertIssuePanel calls GET /api/admin/classes/:id/enrollments and POST /api/admin/certificates"
    - "AdminPublicContentPanel calls /api/admin/contents, /api/admin/contents/:id, and POST /api/admin/publish"
    - "AdminDashboard keeps Beranda as strict 1-Read summary and lazy-loads all 6 tabs"
---

# Plan 3.5: Panel Admin (Sertifikat Massal, Konten Publik & Publish Edge, Audit Kuota D1)

<objective>
Melengkapi Portal Admin dengan 3 sub-panel modular yang bersih dan lazy-loaded: **Penerbitan Sertifikat Massal per Angkatan**, **Manajemen Konten Publik + Tombol "Publikasikan ke Website"**, dan **Audit Kuota D1 (`rows_read` / `rows_written`)**, sambil menambahkan perekaman metrik in-memory di `portalApi.js` dan merapikan navigasi bawah ponsel `PortalLayout.jsx` agar mampu menampung 6 tab Admin dengan mulus.

Purpose: Menyatukan seluruh kontrol operasional Fase 3 ke dalam Portal Admin tanpa membebani `AdminDashboard.jsx` maupun merusak disiplin 1-Read Beranda & *Zero Background Activity*.
Output: `src/lib/d1AuditLog.js`, pembaruan `portalApi.js`, `PortalLayout.jsx`, `AdminDashboard.jsx`, serta 3 komponen baru di `src/components/admin/`.
</objective>

<context>
Load for context:
- `.gsd/SPEC.md` (Bagian 3, 4, 5, 6, 8)
- `src/lib/portalApi.js`
- `src/components/PortalLayout.jsx`
- `src/pages/portal/AdminDashboard.jsx`
- `functions/api/admin/classes/[id]/enrollments.js`
- `functions/api/admin/certificates.js`
- `functions/api/admin/contents.js`
- `functions/api/admin/contents/[id].js`
- `functions/api/admin/publish.js`
</context>

<tasks>

<task type="auto">
  <name>Task 1: Audit Log D1 In-Memory, Perluasan portalApi, Fix Mobile Nav PortalLayout, & AdminQuotaAuditPanel</name>
  <files>
    src/lib/d1AuditLog.js
    src/lib/portalApi.js
    src/components/PortalLayout.jsx
    src/components/admin/AdminQuotaAuditPanel.jsx
  </files>
  <action>
    1. Buat `src/lib/d1AuditLog.js`:
       - Ring buffer murni in-memory (tanpa `localStorage`, tanpa D1, maks. 50 entri terbaru):
         - `recordD1AuditEntry({ method, path, status, d1Reads, d1Writes, edgeCache })`
         - `getD1AuditEntries()` (salinan array terbaru dulu)
         - `getD1AuditSummary()` (`totalRequests`, `totalReads`, `totalWrites`, `zeroReadCount`, `edgeHitCount`)
         - `clearD1AuditLog()`
       - Jaga sanitasi `path`: buang origin jika ada, simpan pathname + query string ringkas.
    2. Perbarui `src/lib/portalApi.js`:
       - Parse header `x-edge-cache` (uppercase `'HIT' | 'MISS' | 'BYPASS'` atau `null`).
       - Sertakan field `edgeCache` di objek respons `portalRequest` (baik sukses maupun gagal).
       - Panggil `recordD1AuditEntry(...)` di akhir `portalRequest` (di dalam `try/catch` aman).
       - Ekspor helper `portalDelete(url, options = {})` (`method: 'DELETE'`).
    3. Perbarui `src/components/PortalLayout.jsx`:
       - Impor dan panggil `clearD1AuditLog()` di dalam `handleLogout()` tepat bersama `clearAllPortalCaches()`.
       - Perbaiki navigasi bawah ponsel (`nav` fixed bottom): jika `navItems.length <= 4` tetap gunakan grid rata; jika `navItems.length > 4`, gunakan `flex items-center gap-1 overflow-x-auto` dengan tiap tombol `shrink-0 min-w-[68px]` agar 6 tab Admin rapi 1 baris dan dapat digeser mulus di layar 375px!
    4. Buat `src/components/admin/AdminQuotaAuditPanel.jsx`:
       - Tampilkan badge mode (`import.meta.env.DEV ? 'Mode Pengembangan' : 'Inspeksi Admin'`).
       - 4 kartu ringkasan sesi: Total Permintaan, Total `rows_read`, Total `rows_written`, Permintaan `0 Read / Edge HIT`.
       - Tabel acuan target kuota `SPEC.md` (Halaman publik = 0 Read, Reload portal tanpa ubah = 0 Read, Cek sertifikat ulang = 0 Read Edge Cache, Beranda Admin = 1 Read, Simpan tanpa ubahan = 0 Write).
       - Tombol **Segarkan Tampilan** (baca memori, 0 Read D1), **Salin / Ekspor JSON** (download client-side file JSON log), dan **Bersihkan Log**.
       - Tabel kronologis panggilan API: Waktu, Method, Path, HTTP Status, `rows_read`, `rows_written`, `X-Edge-Cache`.

    AVOID: Menyimpan log audit ke `localStorage`/D1 atau memasang `setInterval` auto-refresh pada `AdminQuotaAuditPanel.jsx`.
  </action>
  <verify>
    npm run build; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; Select-String -Path src/lib/portalApi.js, src/components/PortalLayout.jsx, src/components/admin/AdminQuotaAuditPanel.jsx -Pattern "recordD1AuditEntry|portalDelete|x-edge-cache|clearD1AuditLog|overflow-x-auto"
  </verify>
  <done>
    `d1AuditLog.js` dan `AdminQuotaAuditPanel.jsx` ter-build bersih, `portalApi.js` mencatat `rows_read`/`rows_written`/`edgeCache` serta mengekspor `portalDelete`, dan mobile nav `PortalLayout.jsx` mendukung > 4 tab dengan rapi.
  </done>
</task>

<task type="auto">
  <name>Task 2: Buat Panel Penerbitan Sertifikat Massal & Panel Konten Publik / Publish Edge</name>
  <files>
    src/components/admin/AdminCertIssuePanel.jsx
    src/components/admin/AdminPublicContentPanel.jsx
  </files>
  <action>
    1. Buat `src/components/admin/AdminCertIssuePanel.jsx`:
       - Props: `{ onIssuedSuccess, onUnauthorized, onMetricBadge }`.
       - Saat user membuka/mengklik muat daftar kelas (lazy: fetch `GET /api/admin/classes?limit=20&include_programs=1` sekali ketika panel ter-render di tab Sertifikat):
         - Dropdown pilih kelas/angkatan (`batch_code — program_name`).
         - Tombol **Muat Siswa Kelas** (atau saat dropdown kelas berubah secara eksplisit) → panggil `GET /api/admin/classes/:id/enrollments`.
       - Tampilkan daftar maks. 8 siswa dalam tabel/kartu responsif:
         - Checkbox (hanya aktif jika `completion_status === 'lulus'` **dan** `!existing_cert_number`!).
         - Nama, `login_id`, badge status kelulusan (`lulus` hijau / `berjalan` honey / `belum_lulus` terracotta), dan badge bila sertifikat sudah terbit (`existing_cert_number`).
         - Tombol bantu **Pilih Semua Lulus Belum Bersertifikat**.
       - Form tanggal terbit opsional (default hari ini) + tombol utama **"Terbitkan Sertifikat Massal (N Siswa)"** → kirim `POST /api/admin/certificates` dengan `{ class_id, student_ids, issued_at }`.
       - Saat sukses: tandai langsung siswa tersebut memiliki `existing_cert_number` di state lokal (**0 Read pasca-simpan!**), panggil `onIssuedSuccess(issuedRows, count)` agar tabel daftar sertifikat & counter `global_summary.issued_certs_count` lokal langsung bertambah, dan tampilkan notifikasi jumlah diterbitkan + dilewati + `rows_written`.
    2. Buat `src/components/admin/AdminPublicContentPanel.jsx`:
       - Props: `{ publishVersion, onPublishedSuccess, onUnauthorized, onMetricBadge }`.
       - **Banner Publikasi Terkontrol (atas panel):**
         - Menampilkan **Versi Publikasi Global saat ini (`v{publishVersion}`)** + penjelasan tegas: *"Perubahan draf tidak menyentuh website publik. Klik tombol di samping untuk menyegarkan Edge Cache publik."*
         - Tombol prominent CTA terracotta **"Publikasikan ke Website"** → panggil `POST /api/admin/publish`. Saat sukses, panggil `onPublishedSuccess(res.data.publish_version, res.data.counts, res.d1Writes)` dan tampilkan ringkasan jumlah item yang terbit (`blog`, `kreasi_alumni`, `custom_project`, `kit_robotika`, `promo`).
       - **Form Tambah / Edit Konten (draf default):**
         - Pilihan `content_type`: `blog` (*Artikel Blog*), `kreasi_alumni` (*Kreasi Alumni*), `custom_project` (*Studi Kasus Otomasi Custom*), `kit_robotika` (*Kit Robotika*), `promo` (*Promo Beranda*).
         - Pilihan `track_code`: `''` (*Umum*), `perkantoran`, `bisnis_erp`, `robotika`.
         - Input `title`, `slug` (opsional otomatis kebab-case), `summary`, `body` (textarea multi-paragraf), `image_url` (tautan statis `/images/...` atau `https://...`, **tanpa upload biner!**), `status` (`draf` / `terbit`).
         - Simpan baru via `POST /api/admin/contents`, atau update editan via `PATCH /api/admin/contents/:id` (lakukan client-side diff terhadap data awal item yang diedit; jika sama persis, batalkan request = **0 Write**!).
       - **Daftar Konten Publik (terpaginasi maks. 20 baris):**
         - Filter `content_type` & `status` (`Semua`, `Draf`, `Terbit`).
         - Aksi tiap baris: **Edit**, **Toggle Draf/Terbit** (patch 1 field), **Hapus** (`portalDelete` dengan konfirmasi singkat `window.confirm`).
         - Semua pembaruan tabel dilakukan di state lokal pasca-respons API (tanpa refetch penuh).

    AVOID: Mengirim request `POST /api/admin/publish` otomatis saat Admin menyimpan draf, melakukan live search `onChange`, atau menyediakan `<input type="file">` unggah gambar ke D1.
  </action>
  <verify>
    npm run build; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; Select-String -Path src/components/admin/AdminCertIssuePanel.jsx, src/components/admin/AdminPublicContentPanel.jsx -Pattern "POST|/api/admin/certificates|/api/admin/publish|Publikasikan ke Website|Terbitkan Sertifikat"
  </verify>
  <done>
    Kedua komponen panel Admin ter-build bersih tanpa error, bebas live search & file upload biner, dan menerapkan client-side diff + update lokal pasca-simpan.
  </done>
</task>

<task type="auto">
  <name>Task 3: Integrasikan 3 Panel Baru ke Tab Lazy AdminDashboard.jsx</name>
  <files>
    src/pages/portal/AdminDashboard.jsx
  </files>
  <action>
    Perbarui `src/pages/portal/AdminDashboard.jsx` dengan perubahan terfokus (JANGAN merusak fitur Ringkasan 1-Read, Kelola Pengguna, Kelas & Angkatan, maupun Cari Sertifikat yang sudah lulus Fase 2!):
    1. Import `AdminCertIssuePanel`, `AdminPublicContentPanel`, dan `AdminQuotaAuditPanel`.
    2. Tambahkan 2 item navigasi baru di `navItems`:
       - `{ id: 'contents', label: 'Konten Publik', shortLabel: 'Konten', icon: <ContentIcon /> }`
       - `{ id: 'audit', label: 'Audit Kuota D1', shortLabel: 'Audit', icon: <AuditIcon /> }`
       (Total 6 tab: `summary`, `users`, `classes`, `certificates`, `contents`, `audit`.)
    3. Pada tab `certificates`:
       - Render `<AdminCertIssuePanel />` di atas bagian **Cari & Daftar Sertifikat** eksisting.
       - Saat `onIssuedSuccess(issuedRows, count)` dipanggil: prepend `issuedRows` ke `certsList` (maks 20), naikkan `summary.issued_certs_count` lokal sebanyak `+count` tanpa memanggil `/api/admin/summary` ulang!
    4. Pada tab `contents`:
       - Render `<AdminPublicContentPanel publishVersion={summary?.public_publish_version ?? 1} ... />` (lazy: baru di-mount & fetch saat tab `contents` diklik!).
       - Saat `onPublishedSuccess(nextVersion)` dipanggil: perbarui `summary.public_publish_version` lokal ke `nextVersion`.
    5. Pada tab `audit`:
       - Render `<AdminQuotaAuditPanel />` (0 Read D1 saat tab dibuka!).
    6. Pastikan saat Beranda (`summary`) pertama kali dibuka, **tetap HANYA** memanggil `GET /api/admin/summary` (1 Read D1) — ketiga panel baru tidak boleh di-mount/fetch sebelum tab-nya diklik!

    AVOID: Me-mount tab `contents` atau `certificates` saat `activeTab === 'summary'` (akan mematahkan jaminan Beranda Admin = 1 Read D1).
  </action>
  <verify>
    npm run build; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; Select-String -Path src/pages/portal/AdminDashboard.jsx -Pattern "AdminCertIssuePanel|AdminPublicContentPanel|AdminQuotaAuditPanel|activeTab === 'contents'|activeTab === 'audit'"
  </verify>
  <done>
    `AdminDashboard.jsx` ter-build bersih dengan 6 tab lazy-loaded, Beranda tetap 1-Read D1, dan seluruh alur Fase 2 tetap utuh.
  </done>
</task>

</tasks>

<verification>
After all tasks complete, verify:
- [ ] `npm run build` lulus tanpa error
- [ ] Grep statis memastikan ZERO `setInterval`, `WebSocket`, `visibilitychange`, `addEventListener('focus'` di seluruh `src/`
- [ ] Saat Admin membuka `/portal/admin` (tab Beranda), hanya `GET /api/admin/summary` yang terpanggil (1 Read D1)
- [ ] Logout menghapus bersih cache storage DAN ring buffer `d1AuditLog`
</verification>

<success_criteria>
- [ ] Semua 3 task terverifikasi
- [ ] Must-haves terkonfirmasi dan siap diaudit E2E pada Plan 3.6
</success_criteria>
