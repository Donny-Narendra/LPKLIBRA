# Summary — Plan 2.3: API Backend Portal Siswa & Instruktur

- **Phase:** 2 (Wave 2)
- **Plan:** `.gsd/phases/2/03-PLAN.md`
- **Status:** Complete (awaiting orchestrator commit)
- **Commits:** None (per orchestrator instruction: do not run `git add` / `git commit` during Wave 2)

## Deliverables

1. **[functions/api/student/sync.js](file:///c:/LPKLIBRA/functions/api/student/sync.js)** (`GET /api/student/sync`)
   - Enforces `requireAuth(request, env, ['siswa'])`. Ignores any client-supplied `student_id` query param and filters strictly by `auth.userId`.
   - Validates `since_version` (non-negative safe integer, default `0`).
   - Uses `createD1Tracker(env.DB)` to report accurate `X-D1-Reads` and `X-D1-Writes: 0`.
   - Delta queries hit `idx_enrollments_student_ver` and `idx_certificates_student_ver` (`row_version > ?`).
   - Skips `classes`/`programs` lookup when `since_version > 0` and no enrollments changed — except when `certificates` is empty and `edgeVersion > since_version` (level-class updates such as Google Classroom link edits).
   - Never joins `users`.
   - Computes monotonic `latest_version` (seeding `1` when initial sync is empty) and calls `setEdgeVersion('student', auth.userId, latestVersion)` to prime Edge Cache for 0-Read reloads.
   - Returns `{ enrollments, classes, certificates, latest_version, delta }`.

2. **[functions/api/instructor/sync.js](file:///c:/LPKLIBRA/functions/api/instructor/sync.js)** (`GET /api/instructor/sync`)
   - Enforces `requireAuth(request, env, ['instruktur'])`, locked strictly to `auth.userId`.
   - Default `scope=active`: loads only `status = 'aktif'` classes via `idx_classes_instructor_status_ver` prefix `(instructor_id, status)`, then queries changed enrollments (`row_version > since_version`) via `idx_enrollments_class_ver`, capped at 8 students per class. Returns only `u.display_name` and `u.login_id` (never `password_hash`, `contact_encrypted`, or `contact_blind_index`).
   - Lazy `scope=archive` (also supports `include_archive=1`): loads `status IN ('selesai', 'arsip')` with pagination capped at 20 rows (`limit + 1` probe to avoid extra `COUNT(*)` reads) without overwriting active Edge Version.
   - Primes Edge Cache via `setEdgeVersion('instructor', auth.userId, latestVersion)` on active sync.
   - Returns `{ scope: 'active', classes, enrollments, latest_version, delta }` or `{ scope: 'archive', classes, enrollments: [], pagination: { limit, offset, has_more } }`.

3. **[functions/api/instructor/classes/[id]/classroom.js](file:///c:/LPKLIBRA/functions/api/instructor/classes/[id]/classroom.js)** (`PATCH /api/instructor/classes/:id/classroom`)
   - Enforces `requireAuth(request, env, ['instruktur'])` and verifies `existing.instructor_id === auth.userId` (`404` if missing, `403` if owned by another instructor).
   - Validates `classroom_url`: empty string `''` (remove link) or valid `https://classroom.google.com/...` URL (max 512 chars).
   - Patch-Only short-circuit: returns `200 { unchanged: true, class: existing, writes: 0 }` with `X-D1-Writes: 0` when unchanged.
   - On change: updates 1 row in `classes` (`X-D1-Writes: 1`), bumps Edge Version for instructor (`nextRowVersion >= instructorEdge + 1`) and every unique student in the class, and returns the updated class object directly (0 Read post-save).

4. **[functions/api/instructor/classes/[id]/reports.js](file:///c:/LPKLIBRA/functions/api/instructor/classes/[id]/reports.js)** (`PATCH /api/instructor/classes/:id/reports`)
   - Enforces `requireAuth(request, env, ['instruktur'])`.
   - 0-Read / 0-Write short-circuit when `dirty_rows` is empty or non-array (does not touch `env.DB`).
   - Validates batch cap (`<= 8`), deduplicates IDs, checks `completion_status` enum (`berjalan`, `lulus`, `belum_lulus`), and validates/canonicalizes `report_json` (sorted keys, plain object, `<= 16384` chars).
   - Verifies class ownership (`404`/`403`) and ensures every requested row ID belongs to `class_id` (`404` otherwise).
   - Performs server-side canonical diff against existing rows via `idx_enrollments_class_ver`; returns `200 { updated: [], writes: 0 }` with `X-D1-Writes: 0` if no effective change.
   - Writes only changed rows atomically via `db.batch(statements)`, bumps Edge Version for affected students (deduplicated per `student_id`) and instructor, and returns `{ updated, writes, instructor_version }` directly (0 Read post-save).

## Verification Proof

- **Task `<verify>` PowerShell commands:**
  - `Test-Path functions/api/student/sync.js` + `Select-String` (`auth\.userId|row_version >|setEdgeVersion`): `True`, matched lines 4, 6, 12, 49, 57, 72, 141.
  - `Test-Path functions/api/instructor/sync.js` + `Test-Path -LiteralPath "functions/api/instructor/classes/[id]/classroom.js"` + `Select-String -LiteralPath`: `True`, `True`, matched `instructor_id !== auth.userId`, `unchanged: true`, `bumpEdgeVersion`.
  - `Test-Path -LiteralPath "functions/api/instructor/classes/[id]/reports.js"` + `Select-String -LiteralPath`: `True`, matched `batch(`, `bumpEdgeVersion` (note: variable name is `dirtyRows.length === 0` in camelCase).
- **Syntax / ES module checks (`node --check`):**
  - `functions/api/student/sync.js` — exit 0
  - `functions/api/instructor/sync.js` — exit 0
  - `functions/api/instructor/classes/[id]/classroom.js` — exit 0
  - `functions/api/instructor/classes/[id]/reports.js` — exit 0
- **End-to-end verification (Node v24.21.0 + `node:sqlite` loaded with `migrations/0001_init_schema.sql`, real HS256 JWTs):**
  - Script: `C:\Users\Admin\.gemini\antigravity\brain\86efea57-1312-4447-b685-eb57651e58c1\scratch\verify-plan-2-3.mjs` — **exit 0 (`ALL PLAN 2.3 VERIFICATION CHECKS PASSED!`)**.
  - Verified `EXPLAIN QUERY PLAN` uses all 4 required indexes:
    - `SEARCH enrollments_reports USING INDEX idx_enrollments_student_ver (student_id=? AND row_version>?)`
    - `SEARCH certificates USING INDEX idx_certificates_student_ver (student_id=? AND row_version>?)`
    - `SEARCH classes USING INDEX idx_classes_instructor_status_ver (instructor_id=? AND status=?)`
    - `SEARCH enrollments_reports USING INDEX idx_enrollments_class_ver (class_id=? AND row_version>?)`
  - Verified 20 scenarios: RBAC 401/403, tampered `student_id`/`instructor_id` ignored, no-change delta sync (`X-D1-Reads: 0`, `X-D1-Writes: 0`), active vs lazy `scope=archive` & `include_archive=1`, cross-instructor 403, cross-class enrollment ID 404, invalid/`javascript:` classroom URL 400, clear classroom URL `''`, unchanged classroom 0-Write, changed classroom 1-Write + Edge Version propagation to student delta sync, empty `dirty_rows` 0-Read/0-Write, `> 8` dirty rows 400, canonical JSON key-reorder diff 0-Write, mixed batch dirty save (1 changed + 1 unchanged => strictly 1 Write + selective student Edge Version bump), and post-classroom report update visible to both student and instructor delta sync.

## Deviations (2 Auto-Fixes)

1. **Monotonic `row_version` vs Edge Version alignment (`classroom.js` & `reports.js`):**
   - *Cause found by end-to-end test:* Updating `classroom_url` bumped `instructor` and `student` Edge Versions to `2` while leaving `enrollments_reports.row_version` at `1`. A subsequent report save computed `row_version = 1 + 1 = 2` while bumping Edge Version to `3`, causing `row_version > since_version` (`2 > 2`) to miss the updated report on delta sync!
   - *Fix:* Read current Edge Version (`0 Read D1`) before computing `nextRowVersion = Math.max(current.row_version + 1, instructorEdge + 1[, studentEdge + 1])`. Keeps `row_version` strictly ahead of prior Edge Versions so delta sync never misses a change.
2. **Student delta sync class propagation (`student/sync.js`) & Instructor active-class scoping (`instructor/sync.js`):**
   - `student/sync.js`: When `since_version > 0`, `enrollments` is empty, `certificates` is empty, AND `currentEdgeVersion > since_version`, fetches student's active class metadata so 1-Write `classroom_url` updates propagate without writing to every `enrollments_reports` row. When no change exists, the class query is still skipped (0 reads).
   - `instructor/sync.js`: Queries active classes via `idx_classes_instructor_status_ver` prefix `(instructor_id, status = 'aktif')` before querying changed enrollments (`row_version > since_version`), ensuring delta sync catches enrollment changes even when `classes.row_version` did not change. Returns only changed classes in `classes` when `since_version > 0`. Also supports both `scope=archive` and `include_archive=1`.

## Deferred / Notes for Wave 3

- `reports.js` uses camelCase `dirtyRows.length === 0` internally while JSON input key is `dirty_rows` (matches API contract).
- Frontend Wave 3 should keep `classes` and `enrollments` as flat arrays in local cache patched by `id` (and `report_json` as canonical JSON string) to match the exact response shapes documented above.
- No files outside Plan 2.3 scope were modified; `git add` / `git commit` intentionally skipped as requested.
