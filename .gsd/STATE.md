# Project State — LPK Libra v2

> **Last Updated:** 2026-12-26

## Current Position
- **Milestone:** LPK Libra v2 — Web Marketing Hangat & Portal Akademik Hemat Kuota D1
- **Current Phase:** Phase 2 — Fondasi Database Cloudflare D1 (7 tabel, 7 indeks), Auth Stateless Terenkripsi, Penanda Versi Cloudflare Edge, & Portal 3 Peran
- **Phase Status:** In Progress — Waves 1–3 & Wave 4 Task 1 Built & Verified (9/9 E2E Audit PASS); Paused at Plan 2.6 Task 2 (`checkpoint:human-verify`)
- **Spec Status:** `FINALIZED` (`.gsd/SPEC.md`)

## Progress Summary
| Phase | Name | Status |
|-------|------|--------|
| 1 | Marketing Publik & UI/UX Hangat (0 Read D1) | In Progress (Tasks 1–5 Built; Checkpoint Visual Pending) |
| 2 | Fondasi Database Cloudflare D1 (7 tabel, 7 indeks), Auth Stateless Terenkripsi, Penanda Versi Cloudflare Edge, & Portal 3 Peran | In Progress (9/9 Automated Audit PASS; Paused at Browser Checkpoint) |
| 3 | Sertifikasi Online (PDF Client-Side + Edge Cache), Publikasi Edge Admin, & Audit Kuota D1 | Not Started |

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

## Key Architectural Constraints (Active)
- **0 Read D1** untuk seluruh halaman publik & saat *reload* portal tanpa perubahan (via Penanda Versi Cloudflare Edge — Opsi B).
- **Zero Background Activity** (dilarang polling, heartbeat, WebSocket, live search per ketikan, auto-save ke D1, `last_active`).
- **Patch-Only Write** (*client-side diff*, 0 Write jika tidak ada perubahan) & **0 Read pasca-simpan**.
- **TEPAT 7 tabel inti + TEPAT 7 indeks esensial** di Cloudflare D1, tanpa menyimpan file biner (PDF/gambar).
- **Auth Stateless & Enkripsi Web Crypto Native:** PBKDF2-SHA256 (100k iterasi), AES-GCM-256 (`contact_encrypted`), HMAC-SHA256 (`contact_blind_index`), HS256 JWT `HttpOnly` cookie.

## Next Action
Selesaikan **Plan 2.6 Task 2 (`checkpoint:human-verify`)** di browser DevTools (`npm run pages:dev`), lalu jalankan `/verify 2` atau lanjut ke `/plan 3`.
