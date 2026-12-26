---
phase: 2
plan: 4
completed_at: 2026-12-26T16:23:00Z
duration_minutes: 4
---

# Summary: Plan 2.4 — API Backend Portal Admin (1-Read Summary, Lazy Paginated Search, Batch Kelas & Angkatan)

## Results
- 3/3 tasks completed (5 Cloudflare Pages Functions created in `functions/api/admin/`).
- All `<verify>` checks passed, plus full ES module import/export & behavioral smoke tests passed in Node.js v24.21.0 (50 SQL statements audited, 0 `COUNT(*)`, 0 `LIKE`).
- No `git add` / `git commit` executed per orchestrator instruction (Wave 2 orchestrator will commit after Wave 2 completes).

## Tasks Completed
| Task | Description | Commit | Status |
|------|-------------|--------|--------|
| 1 | Endpoint Beranda Admin 1-Read (`functions/api/admin/summary.js`) | Deferred to Wave 2 orchestrator | ✅ |
| 2 | Endpoint Kelola Akun & Pencarian Eksplisit (`functions/api/admin/users.js`) | Deferred to Wave 2 orchestrator | ✅ |
| 3 | Endpoint Kelas, Batch Tambah Siswa Angkatan, & Pencarian Sertifikat (`functions/api/admin/classes.js`, `functions/api/admin/classes/[id]/enrollments.js`, `functions/api/admin/certificates.js`) | Deferred to Wave 2 orchestrator | ✅ |

## Deviations Applied
- [Rule 2 - Missing Critical] Added defensive input & integrity validation across Admin endpoints:
  - `POST /api/admin/classes`: validates `classroom_url` uses `http://` or `https://` to prevent unsafe URL schemes (e.g., `javascript:`), and verifies `program_id` is active and `instructor_id` is an active `'instruktur'` via PK lookups before `DB.batch`.
  - `POST /api/admin/classes/[id]/enrollments`: validates class exists & has `status === 'aktif'`, deduplicates `student_ids`, skips already-enrolled students idempotently (`200`, `0` writes), rejects capacity > 8 with `409 Conflict`, and verifies each new student ID is an active `'siswa'` before `DB.batch`.
  - `GET /api/admin/users`: fails closed (`500`) if `CONTACT_HMAC_KEY_B64` is missing when searching with `q`, decrypts `contact_encrypted` gracefully per row without exposing `password_hash`, `contact_encrypted`, or `contact_blind_index`.
- [Note - Shell] Used `Test-Path -LiteralPath` and `Select-String -LiteralPath` for `functions/api/admin/classes/[id]/enrollments.js` because PowerShell treats `[id]` as a wildcard character class without `-LiteralPath`.
- [Note - Commit] Skipped `git add` / `git commit` explicitly as instructed by the Wave 2 orchestrator.

## Files Created
- `functions/api/admin/summary.js` — `onRequestGet`: RBAC `['admin']`, `createD1Tracker(env.DB)`, single query `FROM global_summary WHERE key = 'singleton' LIMIT 1` (1 Read, 0 Write, no `COUNT(*)`), fallback defaults if unseeded.
- `functions/api/admin/users.js` — `onRequestGet` (RBAC `['admin']`, `role`/`is_active` indexed via `idx_users_role_active`, exact `q` lookup via `login_id = ? OR contact_blind_index = ?` without `LIKE`, hard-cap `limit <= 20`, decrypts `contact`, omits `password_hash`/`contact_encrypted`/`contact_blind_index`) and `onRequestPost` (RBAC `['admin']`, PBKDF2-SHA256 `hashPassword`, AES-GCM-256 `encryptContact` + HMAC-SHA256 `computeBlindIndex`, atomic `d1.batch` insert + `global_summary.active_students_count` increment for `role === 'siswa'`, `409` on duplicate `login_id`).
- `functions/api/admin/classes.js` — `onRequestGet` (RBAC `['admin']`, paginated `limit <= 20`, optional `status` filter, optional `include_programs=1` loading active `programs` & active `instruktur` list via `idx_users_role_active` capped at 20) and `onRequestPost` (RBAC `['admin']`, validates program/instructor/URL, atomic `d1.batch` insert + `global_summary.active_classes_count` increment, calls `bumpEdgeVersion('instructor', instructorId)`).
- `functions/api/admin/classes/[id]/enrollments.js` — `onRequestPost` (RBAC `['admin']`, 1–8 unique `student_ids`, enforces max 8 students per class using `idx_enrollments_class_ver`, idempotent skip for already-enrolled students, validates active `'siswa'` records, batch insert into `enrollments_reports` via `d1.batch`, calls `bumpEdgeVersion` for instructor and every newly enrolled student).
- `functions/api/admin/certificates.js` — `onRequestGet` (RBAC `['admin']`, exact `cert_number` lookup via `idx_certificates_cert_number` for 1 Read, or paginated list hard-capped at `limit <= 20`).

## Verification
- Task 1 `<verify>`: `Test-Path functions/api/admin/summary.js` -> `True`; `Select-String` matched lines 36–37 (`FROM global_summary`, `WHERE key = 'singleton'`). ✅
- Task 2 `<verify>`: `Test-Path functions/api/admin/users.js` -> `True`; `Select-String` matched `Math.min`, `encryptContact`, `computeBlindIndex`, `hashPassword`, `global_summary`. ✅
- Task 3 `<verify>`: `Test-Path` returned `True` for all 3 files (with `-LiteralPath` for `[id]`); `Select-String -LiteralPath` matched `d1.batch(statements)` and `bumpEdgeVersion`. ✅
- Static forbidden-pattern audit (`COUNT\(`, `LIKE\s`, `password_hash`) across all 5 files: 0 SQL `COUNT(*)`, 0 SQL `LIKE`, `password_hash` appears only in `INSERT INTO users` column list (and doc comment). ✅
- Node.js v24.21.0 ESM import & behavioral smoke test (`scratch/verify_admin_api.mjs`):
  - `ESM exports check: OK`
  - `RBAC 401/403 checks: OK` (all 7 handlers return 401 unauth with `X-D1-Reads: 0`/`X-D1-Writes: 0`, 403 for `siswa` & `instruktur`)
  - `GET /api/admin/summary: OK` (`X-D1-Reads: 1`, `X-D1-Writes: 0`)
  - `POST /api/admin/users (crypto + batch + 409 rollback): OK` (PBKDF2 verified, AES-GCM decrypt verified, 64-hex HMAC blind index verified, atomic `global_summary` increment + rollback on 409, no `password_hash` / ciphertext leak)
  - `GET /api/admin/users (cap<=20 + blind index + exact login_id): OK` (`limit=999` -> `20`, normalized phone `+62 856 0000 0001` matched `0856-0000-0001`)
  - `POST/GET /api/admin/classes: OK` (`javascript:` rejected 400, `active_classes_count` incremented, `instructor` Edge Version bumped to 1, `include_programs=1` returns `programs` & `instructors`, `limit=100` -> `20`)
  - `POST /api/admin/classes/[id]/enrollments (cap 8 + batch + idempotent + edge version): OK` (9 students -> 400, 5 enrolled -> 201 with 5 writes & Edge Versions bumped, duplicate 2 -> 200 with 0 writes & skipped=2, 5+4 -> 409, +3 -> 201 total 8)
  - `GET /api/admin/certificates (1-read exact + cap<=20): OK` (exact lookup `X-D1-Reads: 1`, `limit=500` -> `20`)
  - `ALL CHECKS PASSED (50 SQL statements audited, 0 COUNT(*), 0 LIKE)` ✅

## Deferred
- Out-of-scope note: Wave 4 integration tests against real local Cloudflare D1 (`wrangler d1`) should verify `idx_users_role_active`, `idx_users_login_id`, `idx_enrollments_class_ver`, and `idx_certificates_cert_number` query plans using `EXPLAIN QUERY PLAN`.
- Existing `.gsd/STATE.md` was left untouched so parallel Wave 2 executors do not collide; Wave 2 orchestrator will update state and commit.
