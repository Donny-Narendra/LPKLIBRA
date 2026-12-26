# Phase 3 Execution Plan Index — LPK Libra v2

> **Phase:** Phase 3 — Sertifikasi Online (PDF Client-Side + Edge Cache), Publikasi Edge Admin, & Audit Kuota D1  
> **Spec Reference:** `.gsd/SPEC.md` (Bagian 1, 2, 3, 4, 5, 6, 7, 8)  
> **Execution Mode:** 6 Atomic Plans across 4 Waves (compatible with `/execute 3`)

---

## Wave & Dependency Graph

```text
Wave 1 (Backend Edge Cache & Sertifikasi Foundation)
  └── 01-PLAN.md : Shared Edge Cache Helper, Roster Kelas GET, Batch Cert Issuance POST, Public Cert Verify (1-Read → 0-Read)
        │
        ├────────────────────────────────────────────────────┐
        ▼                                                    ▼
Wave 2 (Parallel Backend CMS & Frontend Certification)
  ├── 02-PLAN.md : Admin Contents CRUD (Draft Isolated), Publish-to-Edge POST, Public Content GET (0-Read D1)
  └── 03-PLAN.md : Client-Side PDF (jspdf + qrcode dynamic import), StudentDashboard PDF Button, /cek-sertifikat Live
        │
        ▼
Wave 3 (Parallel Public Integration & Admin Panels)
  ├── 04-PLAN.md : Public Content Edge Consumer (src/lib/publicContent.js) + Home/Blog/Marketplace/Robotics Integration (deps: 3.2)
  └── 05-PLAN.md : D1 Quota Audit Ring Buffer + Admin Sub-Panels (Cert Issue, Content/Publish, Audit) + AdminDashboard (deps: 3.1, 3.2)
        │
        ▼
Wave 4 (Empirical Verification)
  └── 06-PLAN.md : Automated E2E Audit Suite (scripts/verify-phase3.mjs / npm run test:phase3) + Browser Checkpoint (deps: 3.4, 3.5)
```

## Plan Inventory

| Plan File | Wave | Depends On | Tasks | Scope |
| :--- | :---: | :---: | :---: | :--- |
| [01-PLAN.md](01-PLAN.md) | 1 | — | 3 | `functions/_lib/edgeCache.js`, `GET enrollments`, `POST /api/admin/certificates`, `GET /api/certificates/verify` |
| [02-PLAN.md](02-PLAN.md) | 2 | 3.1 | 3 | `/api/admin/contents`, `/api/admin/contents/[id]`, `/api/admin/publish`, `/api/public/content` |
| [03-PLAN.md](03-PLAN.md) | 2 | 3.1 | 3 | `package.json` (`jspdf`, `qrcode`), `src/lib/certificatePdf.js`, `StudentDashboard.jsx`, `CertificateCheckPage.jsx` |
| [04-PLAN.md](04-PLAN.md) | 3 | 3.2 | 3 | `src/lib/publicContent.js`, `HomePage.jsx`, `BlogPage.jsx`, `MarketplacePage.jsx`, `RoboticsPage.jsx` |
| [05-PLAN.md](05-PLAN.md) | 3 | 3.1, 3.2 | 3 | `src/lib/d1AuditLog.js`, `portalApi.js`, `PortalLayout.jsx`, 3 panel `src/components/admin/*`, `AdminDashboard.jsx` |
| [06-PLAN.md](06-PLAN.md) | 4 | 3.4, 3.5 | 2 | `scripts/verify-phase3.mjs` (9 skenario E2E + laporan kuota D1) + `checkpoint:human-verify` browser desktop/ponsel |

## Non-Negotiable Constraints Coverage Matrix

- **TEPAT 7 tabel inti + TEPAT 7 indeks esensial (0 tabel/indeks baru, 0 BLOB/R2):** `01-PLAN.md`, `02-PLAN.md`, `03-PLAN.md`, diaudit di `06-PLAN.md` Skenario 1 & 8.
- **Penerbitan Sertifikat Massal + `program_snapshot_json` Paten + `issued_certs_count` + Bump Edge Version Siswa:** `01-PLAN.md` Task 2, `05-PLAN.md` Task 2, diaudit di `06-PLAN.md` Skenario 4 & 5.
- **PDF Sertifikat Client-Side + QR & Tautan `https://lpklibra.com/cek-sertifikat` (0 server binary, dynamic import):** `03-PLAN.md` Task 1–2, diaudit di `06-PLAN.md` Skenario 8 & Task 2.
- **Cek Keaslian Sertifikat (1 Read pertama tanpa JOIN → 0 Read ulang via Edge Cache):** `01-PLAN.md` Task 3, `03-PLAN.md` Task 3, diaudit di `06-PLAN.md` Skenario 3.
- **Draf Konten Publik Terisolasi + Tombol "Publikasikan ke Website" + 0-Read Halaman Publik:** `02-PLAN.md` Task 1–3, `04-PLAN.md` Task 1–3, `05-PLAN.md` Task 2–3, diaudit di `06-PLAN.md` Skenario 6 & 7.
- **Audit Transparan `rows_read` & `rows_written` + Zero Background Activity + Patch-Only Write:** `05-PLAN.md` Task 1–3, diaudit di `06-PLAN.md` Skenario 6, 8, & 9.
- **Pengamanan Laptop Lab & Mobile Nav Responsif (375px untuk 6 tab Admin):** `05-PLAN.md` Task 1, diaudit di `06-PLAN.md` Task 2.
- **Zero File Overlap Within Same Wave:**
  - Wave 2: `02-PLAN.md` (`functions/api/**`) vs `03-PLAN.md` (`package.json`, `src/lib/certificatePdf.js`, `StudentDashboard.jsx`, `CertificateCheckPage.jsx`) — 0 konflik.
  - Wave 3: `04-PLAN.md` (`src/lib/publicContent.js`, 4 halaman publik) vs `05-PLAN.md` (`src/lib/d1AuditLog.js`, `portalApi.js`, `PortalLayout.jsx`, `src/components/admin/*`, `AdminDashboard.jsx`) — 0 konflik.
