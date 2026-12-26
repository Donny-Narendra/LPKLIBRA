# Phase 2 Execution Plan Index — LPK Libra v2

> **Phase:** Phase 2 — Fondasi Database Cloudflare D1 (7 Tabel, 7 Indeks), Auth Stateless Terenkripsi, Penanda Versi Cloudflare Edge, & Portal 3 Peran  
> **Spec Reference:** `.gsd/SPEC.md` (Bagian 4, 5, 6)  
> **Execution Mode:** 6 Atomic Plans across 4 Waves (compatible with `/execute 2`)

---

## Wave & Dependency Graph

```text
Wave 1 (Parallel Foundation)
  ├── 01-PLAN.md : D1 Schema (7 tabel, 7 indeks), wrangler.toml, Seed & Dev Fixtures
  └── 02-PLAN.md : Web Crypto (PBKDF2/AES-GCM/HMAC), Stateless JWT Auth (0-Read), Edge Version Marker
        │
        ▼
Wave 2 (Parallel Backend APIs)
  ├── 03-PLAN.md : Portal Siswa & Instruktur APIs (Delta Sync, Classroom 1-Write, Batch Dirty Save)
  └── 04-PLAN.md : Portal Admin APIs (1-Read Summary, Lazy Paginated Search <=20, Batch Angkatan)
        │
        ▼
Wave 3 (Frontend Sync Engine & 3 Portals)
  └── 05-PLAN.md : Client Storage (Lab-Safe), Edge 0-Read Sync Engine, Login, & UI 3 Portal
        │
        ▼
Wave 4 (Empirical Verification)
  └── 06-PLAN.md : Automated curl/HTTP Audit Suite (RBAC, 0-Read, 1-Read Delta, 0-Write) + Browser Check
```

## Plan Inventory

| Plan File | Wave | Depends On | Tasks | Scope |
| :--- | :---: | :---: | :---: | :--- |
| [01-PLAN.md](01-PLAN.md) | 1 | — | 3 | `wrangler.toml`, `.dev.vars.example`, `0001_init_schema.sql` (7 tabel + 7 indeks), `0002_seed.sql`, `seed-dev-fixtures.sql` |
| [02-PLAN.md](02-PLAN.md) | 1 | — | 3 | `functions/_lib/{crypto,jwt,auth,d1Metrics,edgeVersion}.js`, `/api/auth/{login,me,logout}`, `/api/version` |
| [03-PLAN.md](03-PLAN.md) | 2 | 2.1, 2.2 | 3 | `/api/student/sync`, `/api/instructor/sync`, `/api/instructor/classes/[id]/{classroom,reports}` |
| [04-PLAN.md](04-PLAN.md) | 2 | 2.1, 2.2 | 3 | `/api/admin/{summary,users,classes,certificates}`, `/api/admin/classes/[id]/enrollments` |
| [05-PLAN.md](05-PLAN.md) | 3 | 2.3, 2.4 | 3 | `src/lib/{portalStorage,portalApi,syncEngine}.js`, `PortalLayout.jsx`, `LoginPage.jsx`, 3 Dashboard UIs |
| [06-PLAN.md](06-PLAN.md) | 4 | 2.5 | 2 | `scripts/verify-phase2.mjs` (9 skenario E2E/curl nyata) + `checkpoint:human-verify` DevTools |

## Non-Negotiable Constraints Coverage Matrix

- **7 Tabel Inti & 7 Indeks Esensial (tanpa autoindex duplikat):** `01-PLAN.md` Task 2, diaudit di `06-PLAN.md` Skenario 1.
- **PBKDF2-SHA256 (≤100k iterasi Workers-native), AES-GCM-256, HMAC-SHA256 Blind Index:** `02-PLAN.md` Task 1 & `04-PLAN.md` Task 2, diaudit di `06-PLAN.md` Skenario 2.
- **Stateless Signed JWT `HttpOnly` Cookie (0 Read D1 antarhalaman) & Isolasi `user_id` Sisi Server:** `02-PLAN.md` Task 1–2, `03-PLAN.md` Task 1–3, diaudit di `06-PLAN.md` Skenario 3 & 4.
- **Penanda Versi Cloudflare Edge (Reload 0-Read D1) & Versioned Delta Sync (1-Read):** `02-PLAN.md` Task 3, `03-PLAN.md` Task 1–3, `05-PLAN.md` Task 1, diaudit di `06-PLAN.md` Skenario 5 & 7.
- **Zero Background Activity (no polling/heartbeat/WS/focus-refetch/live-search/auto-save):** `05-PLAN.md` Task 1–3, diaudit statis di `06-PLAN.md` Skenario 9.
- **Patch-Only Write (0-Write tanpa ubahan) & 0-Read Pasca-Simpan:** `03-PLAN.md` Task 2–3, `05-PLAN.md` Task 2, diaudit di `06-PLAN.md` Skenario 6.
- **Admin 1-Read `global_summary`, Lazy Menu, & Pagination ≤ 20:** `04-PLAN.md` Task 1–3, `05-PLAN.md` Task 3, diaudit di `06-PLAN.md` Skenario 8.
- **Komputer Lab (`sessionStorage`) & Pembersihan Total Cache Saat Logout:** `05-PLAN.md` Task 1, diaudit di `06-PLAN.md` Task 2.
