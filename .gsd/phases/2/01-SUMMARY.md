---
phase: 2
plan: 1
completed_at: 2026-12-26T16:19:00Z
duration_minutes: 3
---

# Summary: Plan 2.1 — Fondasi Database Cloudflare D1 (7 Tabel, 7 Indeks), Wrangler & Seed

## Results
- 3/3 tasks completed
- All `<verify>` commands and extra constraint/roundtrip checks passed empirically
- No `git add` / `git commit` executed (deferred to orchestrator per Wave 1 parallel execution instruction)

## Tasks Completed
| Task | Description | Commit | Status |
|------|-------------|--------|--------|
| 1 | Konfigurasi Wrangler (`^4.177.0`), `wrangler.toml`, `.dev.vars.example`, `.dev.vars` (gitignored), `.gitignore`, & skrip npm dev lokal | Pending (orchestrator) | ✅ |
| 2 | Migrasi SQL `migrations/0001_init_schema.sql` — TEPAT 7 tabel inti & TEPAT 7 indeks esensial (tanpa BLOB, tanpa non-PK `UNIQUE` inline) | Pending (orchestrator) | ✅ |
| 3 | Generator Web Crypto `scripts/hash-password.mjs`, seed produksi minimal `migrations/0002_seed.sql`, & fixture lokal `scripts/seed-dev-fixtures.sql` | Pending (orchestrator) | ✅ |

## Deviations Applied
- [Rule 1 - Bug] `scripts/hash-password.mjs`: Added `process.argv[1] &&` guard on the CLI entrypoint check so programmatic ESM imports (`import { verifyPassword, decryptContact } from './scripts/hash-password.mjs'`) do not throw `TypeError: Cannot read properties of undefined (reading 'replace')`.
- [Rule 2 - Missing Critical] `.gitignore`: Added `.wrangler/` alongside `.dev.vars` so local Wrangler D1 state is not accidentally staged/committed.
- [Rule 3 - Extra requested by parent] Created local gitignored `.dev.vars` with 3× 32-byte cryptographically random base64 secrets (`JWT_SECRET`, `CONTACT_ENC_KEY_B64`, `CONTACT_HMAC_KEY_B64`) plus `ADMIN_BOOTSTRAP_NOTE`. Verified ignored via `git check-ignore -v .dev.vars`.

## Files Changed
- `wrangler.toml` (created) — Pages config (`pages_build_output_dir = "dist"`, `compatibility_date = "2026-01-01"`) & D1 binding `DB` (`lpklibra-db`, `migrations_dir = "migrations"`). Placeholder `database_id` for production setup.
- `.dev.vars.example` (created) — Placeholder template for `JWT_SECRET`, `CONTACT_ENC_KEY_B64`, `CONTACT_HMAC_KEY_B64`, `ADMIN_BOOTSTRAP_NOTE`.
- `.dev.vars` (created, gitignored) — Local random 32-byte dev secrets for immediate Wrangler & `hash-password.mjs` usage.
- `.gitignore` (modified) — Added `.dev.vars` and `.wrangler/`.
- `package.json` & `package-lock.json` (modified) — Added `wrangler@^4.177.0` devDependency and scripts `d1:migrate:local`, `d1:seed:dev`, `pages:dev`.
- `migrations/0001_init_schema.sql` (created) — 7 tables (`users`, `programs`, `classes`, `enrollments_reports`, `certificates`, `public_contents`, `global_summary`) and 7 explicit indexes (`idx_users_login_id`, `idx_users_role_active`, `idx_classes_instructor_status_ver`, `idx_enrollments_student_ver`, `idx_enrollments_class_ver`, `idx_certificates_cert_number`, `idx_certificates_student_ver`).
- `migrations/0002_seed.sql` (created) — Idempotent production seed: 1 admin (`usr_admin_01` / `admin@lpklibra.com`, dev password `LibraAdminDev!2026`, wajib ganti di produksi), 3 priority programs (`perkantoran`, `bisnis_erp`, `robotika`), and 1 `global_summary` singleton row (`public_publish_version = 1`).
- `scripts/hash-password.mjs` (created) — Zero-dependency Web Crypto CLI & ESM helper for PBKDF2-SHA256 (`100000` iterasi), password verification (`--verify`), and AES-GCM-256 + HMAC-SHA256 contact encryption (`--encrypt-contact`).
- `scripts/seed-dev-fixtures.sql` (created) — Dev-only fixture (outside `migrations/`): 2 instructors (`ins_01`, `ins_02`), 2 students (`sis_01`, `sis_02`), 3 classes (`cls_aktif_01`, `cls_arsip_01` for `ins_01`; `cls_aktif_02` for `ins_02`), 2 `enrollments_reports` (`enr_01`, `enr_02`), 1 certificate (`crt_01` / `LBR-2026-0001`), and updated `global_summary` (`active_students_count = 2`, `active_classes_count = 2`, `issued_certs_count = 1`).

## Crypto Payload Contract (Note for Plan 2.2 Parity)
- `password_hash`: `pbkdf2_sha256$100000$<salt_b64>$<hash_b64>` (16-byte random salt, 256-bit key)
- `contact_encrypted`: `v1$<iv_b64>$<ciphertext_b64>` (12-byte random IV, AES-GCM-256)
- `contact_blind_index`: lowercase hex HMAC-SHA256 of `String(contact).trim().toLowerCase()`

## Verification
- `npx wrangler --version; Test-Path wrangler.toml; Test-Path .dev.vars.example; git check-ignore -v .dev.vars`: ✅ `4.177.0`, `True`, `True`, `.gitignore:6:.dev.vars	.dev.vars`
- `npx wrangler d1 migrations apply lpklibra-db --local` (0001): ✅ `15 commands executed successfully`
- `sqlite_master` query (excluding `sqlite_%`, `_cf_%`, `d1_migrations`): ✅ EXACTLY 7 tables (`certificates`, `classes`, `enrollments_reports`, `global_summary`, `programs`, `public_contents`, `users`) & EXACTLY 7 indexes (`idx_certificates_cert_number`, `idx_certificates_student_ver`, `idx_classes_instructor_status_ver`, `idx_enrollments_class_ver`, `idx_enrollments_student_ver`, `idx_users_login_id`, `idx_users_role_active`)
- `sqlite_autoindex_*` audit: ✅ Strictly 1 per table (PK-only, zero duplicate non-PK unique autoindexes)
- `npx wrangler d1 migrations apply lpklibra-db --local` (0002): ✅ `4 commands executed successfully`
- Seed check query (`users`, `programs`, `global_summary`): ✅ 1 admin with `hash_prefix = pbkdf2_sha256$10000`, 3 programs ordered `1..3` (`perkantoran`, `bisnis_erp`, `robotika`), 1 `global_summary` singleton row (`public_publish_version = 1`)
- `global_summary` second-row rejection test: ✅ Failed as required with `CHECK constraint failed: key = 'singleton': SQLITE_CONSTRAINT (extended: SQLITE_CONSTRAINT_CHECK)`
- `npm run d1:seed:dev`: ✅ `5 commands executed successfully`; row counts: `users: 5`, `programs: 3`, `classes: 3` (`cls_aktif_01`, `cls_aktif_02`, `cls_arsip_01`), `enrollments_reports: 2`, `certificates: 1`, `public_contents: 0`, `global_summary: 1` (`active_students_count: 2`, `active_classes_count: 2`, `issued_certs_count: 1`)
- `npm run d1:migrate:local` (idempotency check): ✅ `No migrations to apply!`
- `node scripts/hash-password.mjs --verify` (`sis_01`): ✅ `VALID`
- PBKDF2 + AES-GCM roundtrip test (`verifyPassword` + `decryptContact` against `.dev.vars`): ✅ `{"adminOk":true,"adminBad":false,"decMatchesSis01":true}`
- `git status --short`: ✅ `.dev.vars` and `.wrangler/` excluded (not untracked)

## Deferred / Notes
- Production Cloudflare Pages setup (`user_setup` in `01-PLAN.md`): replace placeholder `database_id` in `wrangler.toml`, configure `JWT_SECRET`, `CONTACT_ENC_KEY_B64`, `CONTACT_HMAC_KEY_B64` in Cloudflare Pages Environment Variables, and rotate default `admin@lpklibra.com` password immediately.
- Note for Wave 1 integration: verify Plan 2.2's crypto helper (`functions/`) matches the `v1$<iv_b64>$<ct_b64>` & hex HMAC-SHA256 format used by `scripts/hash-password.mjs` and `scripts/seed-dev-fixtures.sql` (and note `seed-dev-fixtures.sql` is encrypted using this machine's local `.dev.vars`).
- `npm install -D wrangler` noted npm `allowScripts` warning for `esbuild` and `workerd` postinstall scripts; Wrangler `4.177.0` local D1 executed cleanly without issues.
