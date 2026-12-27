# Project State — LPK Libra v2

> **Last Updated:** 2026-12-27

## Current Position
- **Milestone:** LPK Libra v2 — Web Marketing Hangat & Portal Akademik Hemat Kuota D1
- **Current Phase:** Phase 4 — Pemantauan KPI & Progres Siswa + Portal Orang Tua (`student_progress`, 8 tabel inti, tetap 7 indeks sekunder)
- **Phase Status:** Complete (Kode, Build, `verify-phase3.mjs` 9/9 PASS, & `verify-progress-kpi.mjs` 6/6 PASS)
- **Spec Status:** `FINALIZED` (`.gsd/SPEC.md`)

## Progress Summary
| Phase | Name | Status |
|-------|------|--------|
| 1 | Marketing Publik & UI/UX Hangat (0 Read D1) | Complete (Kode & Verifikasi Otomatis Selesai) |
| 2 | Fondasi Database Cloudflare D1 (7 tabel, 7 indeks), Auth Stateless Terenkripsi, Penanda Versi Cloudflare Edge, & Portal 3 Peran | Complete (Kode & 9/9 Verifikasi Otomatis PASS) |
| 3 | Sertifikasi Online (PDF Client-Side + Edge Cache), Publikasi Edge Admin, & Audit Kuota D1 | Complete (Kode & 9/9 Verifikasi Otomatis PASS) |
| 4 | Pemantauan KPI & Progres Siswa + Portal Orang Tua (`student_progress`, 8 tabel inti, tetap 7 indeks sekunder) | Complete (Kode & 6/6 Verifikasi Otomatis PASS) |

## Completed Milestones / Setup
- [x] `.gsd/SPEC.md` berstatus `FINALIZED`.
- [x] `.agents/product-marketing.md` tersedia sebagai acuan copywriting, hierarki program, dan konversi.
- [x] `/map` selesai — `.gsd/ARCHITECTURE.md` dan `.gsd/STACK.md` terbentuk.
- [x] `.gsd/ROADMAP.md` dan `.gsd/STATE.md` diselaraskan 100% dengan 3 fase `.gsd/SPEC.md`.
- [x] `/plan 1` & `/execute 1` Tasks 1–5 selesai.
- [x] `/plan 2` selesai — 6 atomic plans (`01-PLAN.md` – `06-PLAN.md`) across 4 waves.
- [x] `/execute 2` Wave 1 (`789d049`) — D1 Schema (7 tabel, 7 indeks), Seed, Auth Stateless Web Crypto, Edge Version Marker.
- [x] `/execute 2` Wave 2 (`e445bc5`) — Backend API Siswa, Instruktur, & Admin.
- [x] `/execute 2` Wave 3 (`124f7e7`) — Client Sync Engine (0-Read Reload), Lab-Safe Login, & UI 3 Portal.
- [x] `/execute 2` Wave 4 Task 1 — `npm run test:phase2` lulus **9/9 skenario** (termasuk uji idempotensi run 2) terhadap local `wrangler pages dev` + local D1.
- [x] `/plan 3` selesai — 6 atomic plans (`01-PLAN.md` – `06-PLAN.md`) across 4 waves + indeks `.gsd/phases/3/PLAN.md`.
- [x] `/execute 3` Wave 1 (`fc6701f`..`53d46e8`) — Edge Cache helper, class roster GET, batch certificate issuance, public cert verify (1-Read → 0-Read).
- [x] `/execute 3` Wave 2 (`7bfd128`..`e25bcd3`) — Admin contents CRUD + Publish-to-Edge + Public Content GET (0-Read), client-side PDF (`jspdf`+`qrcode` dynamic import), StudentDashboard PDF button, live `/cek-sertifikat`.
- [x] `/execute 3` Wave 3 (`8adf387`..`094e721`) — Public content Edge consumer + integrasi `/`, `/blog`, `/marketplace`, `/robotika`, ring buffer audit D1, mobile nav 6 tab, 3 panel Admin modular + lazy tabs.
- [x] `/execute 3` Wave 4 Task 1 (`b23ad84`, `35e28b5`) — `npm run test:phase3` lulus 9/9 skenario E2E & audit kuota D1 terhadap local `wrangler pages dev` + local D1.

## Key Architectural Constraints (Active)
- **0 Read D1** untuk seluruh halaman publik & saat *reload* portal tanpa perubahan (via Penanda Versi Cloudflare Edge — Opsi B).
- **Zero Background Activity** (dilarang polling, heartbeat, WebSocket, live search per ketikan, auto-save ke D1, `last_active`).
- **Patch-Only Write** (*client-side diff*, 0 Write jika tidak ada perubahan) & **0 Read pasca-simpan**.
- **TEPAT 8 tabel inti + TEPAT 7 indeks sekunder esensial** di Cloudflare D1 (tabel ke-8 `student_progress` diakses langsung via Primary Key `student_id` tanpa indeks sekunder), tanpa menyimpan file biner (PDF/gambar).
- **Auth Stateless & Enkripsi Web Crypto Native:** PBKDF2-SHA256 (100k iterasi), AES-GCM-256 (`contact_encrypted`), HMAC-SHA256 (`contact_blind_index`), HS256 JWT `HttpOnly` cookie.

## Sisa Item Non-Kode (Pra-Deploy)
- [ ] Pengisian 3 placeholder di `.agents/product-marketing.md`.
- [ ] Checklist pra-deploy produksi (secrets/env Cloudflare, migrasi D1 remote, redirect 301 `www.lpklibra.com` → `https://lpklibra.com`, uji visual akhir).

## Next Action
Kode dan verifikasi otomatis Fase 1–3 telah selesai 100% PASS. Lanjutkan pengisian 3 placeholder `.agents/product-marketing.md` dan checklist pra-deploy produksi sebelum rilis.
