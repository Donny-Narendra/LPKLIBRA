---
phase: 2
plan: 1
wave: 1
depends_on: []
files_modified:
  - wrangler.toml
  - .dev.vars.example
  - package.json
  - migrations/0001_init_schema.sql
  - migrations/0002_seed.sql
  - scripts/hash-password.mjs
  - scripts/seed-dev-fixtures.sql
autonomous: true
user_setup:
  - service: cloudflare-d1
    why: "Binding database D1 produksi & secret environment variables saat deploy ke Cloudflare Pages"
    env_vars:
      - name: JWT_SECRET
        source: "Generate 32+ byte random string dan pasang di Cloudflare Pages -> Settings -> Environment Variables (dan .dev.vars untuk lokal)"
      - name: CONTACT_ENC_KEY_B64
        source: "Generate 32-byte AES-256 key dalam format base64 (node -e \"console.log(require('crypto').randomBytes(32).toString('base64'))\")"
      - name: CONTACT_HMAC_KEY_B64
        source: "Generate 32-byte HMAC-SHA256 key dalam format base64 untuk contact_blind_index"
    dashboard_config:
      - task: "Buat database D1 bernama lpklibra-db dan isi database_id di wrangler.toml"
        location: "Cloudflare Dashboard -> Workers & Pages -> D1 SQL Database"

must_haves:
  truths:
    - "Database Cloudflare D1 memiliki TEPAT 7 tabel inti: users, programs, classes, enrollments_reports, certificates, public_contents, global_summary"
    - "Database Cloudflare D1 memiliki TEPAT 7 indeks esensial (tanpa indeks tambahan/autoindex duplikat non-PK)"
    - "Tabel global_summary dibatasi maksimal 1 baris (key = 'singleton') untuk beranda Admin 1-Read"
    - "Seed awal menyediakan 1 Admin awal, daftar program prioritas (perkantoran, bisnis_erp, robotika), dan 1 baris global_summary"
    - "Migrasi dan seed dapat dijalankan lokal secara penuh menggunakan Wrangler D1 local"
  artifacts:
    - "wrangler.toml"
    - ".dev.vars.example"
    - "migrations/0001_init_schema.sql"
    - "migrations/0002_seed.sql"
    - "scripts/hash-password.mjs"
    - "scripts/seed-dev-fixtures.sql"
---

# Plan 2.1: Fondasi Database Cloudflare D1 (7 Tabel, 7 Indeks), Wrangler & Seed

<objective>
Menyiapkan konfigurasi Cloudflare Pages Functions + D1 (`wrangler.toml`), skema migrasi SQL yang terkunci pada **tepat 7 tabel inti dan 7 indeks esensial**, serta skrip seed minimal (1 Admin awal, program prioritas, 1 baris `global_summary`) dan fixture dev terpisah untuk pengujian lokal.

Purpose: Mengunci kontrak struktur data yang hemat kuota Write/Read Cloudflare D1 sejak baris pertama.
Output: `wrangler.toml`, `.dev.vars.example`, `migrations/0001_init_schema.sql`, `migrations/0002_seed.sql`, `scripts/hash-password.mjs`, `scripts/seed-dev-fixtures.sql`.
</objective>

<context>
Load for context:
- `.gsd/SPEC.md` (Bagian 5 & 6)
- `.gsd/STACK.md`
- `package.json`
</context>

<tasks>

<task type="auto">
  <name>Task 1: Konfigurasi Wrangler, Binding D1, .dev.vars.example, & Skrip Dev Lokal</name>
  <files>
    wrangler.toml
    .dev.vars.example
    package.json
  </files>
  <action>
    Siapkan tooling lokal Cloudflare Pages Functions + D1.
    1. Install `wrangler` sebagai devDependency (`npm install -D wrangler`).
    2. Buat `wrangler.toml` di root proyek:
       - `name = "lpklibra"`
       - `compatibility_date = "2026-01-01"`
       - `pages_build_output_dir = "dist"`
       - Binding D1:
         ```toml
         [[d1_databases]]
         binding = "DB"
         database_name = "lpklibra-db"
         database_id = "00000000-0000-0000-0000-000000000000"
         migrations_dir = "migrations"
         ```
    3. Buat `.dev.vars.example` berisi placeholder `JWT_SECRET`, `CONTACT_ENC_KEY_B64`, `CONTACT_HMAC_KEY_B64`, dan `ADMIN_BOOTSTRAP_NOTE`. Pastikan `.dev.vars` masuk di `.gitignore` agar secret lokal tidak pernah ter-commit.
    4. Tambahkan skrip npm di `package.json`:
       - `"d1:migrate:local": "wrangler d1 migrations apply lpklibra-db --local"`
       - `"d1:seed:dev": "wrangler d1 execute lpklibra-db --local --file=scripts/seed-dev-fixtures.sql"`
       - `"pages:dev": "wrangler pages dev dist --d1=DB=lpklibra-db --port 8788"`

    AVOID: Menyimpan secret sungguhan di `wrangler.toml` atau meng-commit `.dev.vars` karena akan membocorkan kunci enkripsi AES-GCM dan JWT ke repositori git.
  </action>
  <verify>
    npx wrangler --version; Test-Path wrangler.toml; Test-Path .dev.vars.example
  </verify>
  <done>
    `wrangler` terpasang, `wrangler.toml` memiliki binding `DB` dengan `migrations_dir = "migrations"`, dan `.dev.vars` tercantum di `.gitignore`.
  </done>
</task>

<task type="auto">
  <name>Task 2: Buat Migrasi SQL 0001_init_schema.sql (TEPAT 7 Tabel & 7 Indeks Esensial)</name>
  <files>
    migrations/0001_init_schema.sql
  </files>
  <action>
    Buat `migrations/0001_init_schema.sql` dengan TEPAT 7 tabel inti dan TEPAT 7 indeks esensial (SQLite/Cloudflare D1 dialect):

    **7 Tabel Inti:**
    1. `users`:
       `id TEXT PRIMARY KEY`, `login_id TEXT NOT NULL`, `role TEXT NOT NULL CHECK (role IN ('admin','instruktur','siswa'))`, `display_name TEXT NOT NULL`, `password_hash TEXT NOT NULL`, `contact_encrypted TEXT`, `contact_blind_index TEXT`, `is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1))`, `row_version INTEGER NOT NULL DEFAULT 1`, `updated_at TEXT NOT NULL`
    2. `programs`:
       `id TEXT PRIMARY KEY`, `track_code TEXT NOT NULL CHECK (track_code IN ('perkantoran','bisnis_erp','robotika'))`, `name TEXT NOT NULL`, `sort_order INTEGER NOT NULL DEFAULT 0`, `modules_json TEXT NOT NULL DEFAULT '[]'`, `is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1))`, `row_version INTEGER NOT NULL DEFAULT 1`, `updated_at TEXT NOT NULL`
    3. `classes`:
       `id TEXT PRIMARY KEY`, `program_id TEXT NOT NULL REFERENCES programs(id)`, `instructor_id TEXT NOT NULL REFERENCES users(id)`, `batch_code TEXT NOT NULL`, `schedule_text TEXT NOT NULL DEFAULT ''`, `classroom_url TEXT NOT NULL DEFAULT ''`, `status TEXT NOT NULL DEFAULT 'aktif' CHECK (status IN ('aktif','selesai','arsip'))`, `row_version INTEGER NOT NULL DEFAULT 1`, `updated_at TEXT NOT NULL`
    4. `enrollments_reports`:
       `id TEXT PRIMARY KEY`, `class_id TEXT NOT NULL REFERENCES classes(id)`, `student_id TEXT NOT NULL REFERENCES users(id)`, `completion_status TEXT NOT NULL DEFAULT 'berjalan' CHECK (completion_status IN ('berjalan','lulus','belum_lulus'))`, `report_json TEXT NOT NULL DEFAULT '{}'`, `row_version INTEGER NOT NULL DEFAULT 1`, `updated_at TEXT NOT NULL`
    5. `certificates`:
       `id TEXT PRIMARY KEY`, `cert_number TEXT NOT NULL`, `student_id TEXT NOT NULL REFERENCES users(id)`, `graduate_name TEXT NOT NULL`, `program_snapshot_json TEXT NOT NULL`, `issued_at TEXT NOT NULL`, `status TEXT NOT NULL DEFAULT 'valid' CHECK (status IN ('valid','dicabut'))`, `row_version INTEGER NOT NULL DEFAULT 1`, `updated_at TEXT NOT NULL`
    6. `public_contents`:
       `id TEXT PRIMARY KEY`, `content_type TEXT NOT NULL CHECK (content_type IN ('blog','kreasi_alumni','custom_project','kit_robotika','promo'))`, `slug TEXT NOT NULL`, `track_code TEXT CHECK (track_code IN ('perkantoran','bisnis_erp','robotika') OR track_code IS NULL)`, `title TEXT NOT NULL`, `summary TEXT NOT NULL DEFAULT ''`, `body TEXT NOT NULL DEFAULT ''`, `image_url TEXT NOT NULL DEFAULT ''`, `status TEXT NOT NULL DEFAULT 'draf' CHECK (status IN ('draf','terbit'))`, `row_version INTEGER NOT NULL DEFAULT 1`, `updated_at TEXT NOT NULL`
    7. `global_summary`:
       `key TEXT PRIMARY KEY CHECK (key = 'singleton')`, `active_students_count INTEGER NOT NULL DEFAULT 0`, `active_classes_count INTEGER NOT NULL DEFAULT 0`, `issued_certs_count INTEGER NOT NULL DEFAULT 0`, `public_publish_version INTEGER NOT NULL DEFAULT 1`, `updated_at TEXT NOT NULL`

    **TEPAT 7 Indeks Esensial (eksplisit):**
    1. `CREATE UNIQUE INDEX idx_users_login_id ON users(login_id);`
    2. `CREATE INDEX idx_users_role_active ON users(role, is_active);`
    3. `CREATE INDEX idx_classes_instructor_status_ver ON classes(instructor_id, status, row_version);`
    4. `CREATE INDEX idx_enrollments_student_ver ON enrollments_reports(student_id, row_version);`
    5. `CREATE INDEX idx_enrollments_class_ver ON enrollments_reports(class_id, row_version);`
    6. `CREATE UNIQUE INDEX idx_certificates_cert_number ON certificates(cert_number);`
    7. `CREATE INDEX idx_certificates_student_ver ON certificates(student_id, row_version);`

    AVOID: Menambahkan constraint `UNIQUE` inline di dalam `CREATE TABLE` pada kolom non-PK (seperti `login_id` atau `cert_number`) karena SQLite akan membuat `sqlite_autoindex_*` tambahan yang menduplikasi indeks eksplisit dan memboroskan biaya Write D1. Juga DILARANG membuat tabel ke-8 atau indeks ke-8, atau kolom `BLOB` untuk PDF/gambar.
  </action>
  <verify>
    npx wrangler d1 migrations apply lpklibra-db --local; npx wrangler d1 execute lpklibra-db --local --command "SELECT type, name FROM sqlite_master WHERE type IN ('table','index') AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name != 'd1_migrations' ORDER BY type, name;"
  </verify>
  <done>
    Query `sqlite_master` menampilkan TEPAT 7 tabel inti (`certificates`, `classes`, `enrollments_reports`, `global_summary`, `programs`, `public_contents`, `users`) dan TEPAT 7 indeks esensial (`idx_*`).
  </done>
</task>

<task type="auto">
  <name>Task 3: Buat Generator Hash PBKDF2, Seed Minimal 0002_seed.sql, & Dev Fixtures</name>
  <files>
    scripts/hash-password.mjs
    migrations/0002_seed.sql
    scripts/seed-dev-fixtures.sql
  </files>
  <action>
    1. Buat `scripts/hash-password.mjs` (menggunakan Node Web Crypto `crypto.subtle` yang identik 100% dengan Cloudflare Workers):
       - Menerima password dari argumen CLI, menghasilkan format `pbkdf2_sha256$100000$<salt_b64>$<hash_b64>`.
       - Sertakan flag `--encrypt-contact` untuk membantu generate `contact_encrypted` & `contact_blind_index` pada fixture dev menggunakan key dari `.dev.vars`.
    2. Buat `migrations/0002_seed.sql` (idempotent menggunakan `INSERT OR IGNORE`):
       - **1 Admin awal:** `id = 'usr_admin_01'`, `login_id = 'admin@lpklibra.com'`, `role = 'admin'`, `display_name = 'Admin LPK Libra'`, `password_hash` hasil PBKDF2-SHA256 100.000 iterasi dari `scripts/hash-password.mjs` (password awal dev terdokumentasi di komentar SQL + catatan wajib ganti di produksi).
       - **Daftar program prioritas (3 jalur sesuai `.gsd/SPEC.md`):**
         - `prg_perkantoran_01` (`track_code = 'perkantoran'`, `sort_order = 1`, `name = 'Perkantoran Modern: MS Office & Google Workspace'`, `modules_json` berisi 4 modul: MS Word, MS Excel, MS PowerPoint, Google Workspace).
         - `prg_bisnis_erp_01` (`track_code = 'bisnis_erp'`, `sort_order = 2`, `name = 'Aplikasi Bisnis: ERP, Pengelolaan Toserba & Koperasi'`, `modules_json` berisi 4 modul: Kasir POS, Kontrol Inventori, ERP Dasar, Pembukuan & SHU Koperasi).
         - `prg_robotika_01` (`track_code = 'robotika'`, `sort_order = 3`, `name = 'Kelompok Robotika: Kelas & Ekskul Pelajar'`, `modules_json` berisi 3 modul: Elektronika Dasar, Pemrograman Mikrokontroler, Proyek Robotika Terapan).
       - **1 baris `global_summary`:** `key = 'singleton'`, `active_students_count = 0`, `active_classes_count = 0`, `issued_certs_count = 0`, `public_publish_version = 1`.
    3. Buat `scripts/seed-dev-fixtures.sql` (khusus pengujian lokal/automated test, TIDAK masuk folder `migrations/` agar tidak ikut ke produksi):
       - 2 Instruktur (`ins_01`, `ins_02`), 2 Siswa (`sis_01`, `sis_02`) dengan password hash PBKDF2-SHA256 valid dan kontak terenkripsi AES-GCM-256 + `contact_blind_index` valid.
       - 2 Kelas (`cls_aktif_01` milik `ins_01` status `aktif` + link Google Classroom, `cls_arsip_01` milik `ins_01` status `arsip`, dan `cls_aktif_02` milik `ins_02` status `aktif`).
       - 2 baris `enrollments_reports` (`enr_01` untuk `sis_01` di `cls_aktif_01`, `enr_02` untuk `sis_02` di `cls_aktif_01`) dengan `report_json` terstruktur dan `row_version = 1`.
       - 1 sertifikat (`crt_01`, `cert_number = 'LBR-2026-0001'`) milik `sis_01`.
       - Update `global_summary` (`active_students_count = 2`, `active_classes_count = 2`, `issued_certs_count = 1`).

    AVOID: Memasukkan akun dummy siswa/instruktur ke `migrations/0002_seed.sql` produksi, atau memakai plaintext password/SHA256 polos tanpa salt.
  </action>
  <verify>
    npx wrangler d1 migrations apply lpklibra-db --local; npx wrangler d1 execute lpklibra-db --local --command "SELECT id, login_id, role, substr(password_hash,1,19) as hash_prefix FROM users; SELECT id, track_code, sort_order FROM programs ORDER BY sort_order; SELECT * FROM global_summary;"
  </verify>
  <done>
    `0002_seed.sql` berhasil diaplikasikan: terdapat 1 Admin dengan prefix `pbkdf2_sha256$10000`, 3 program terurut sesuai prioritas, dan tepat 1 baris `global_summary` (`key = 'singleton'`).
  </done>
</task>

</tasks>

<verification>
After all tasks, verify:
- [ ] `sqlite_master` mengonfirmasi TEPAT 7 tabel inti dan TEPAT 7 indeks esensial
- [ ] `global_summary` menolak insert baris kedua (`CHECK (key = 'singleton')`)
- [ ] `migrations/0002_seed.sql` & `scripts/seed-dev-fixtures.sql` berjalan bersih di local D1
</verification>

<success_criteria>
- [ ] Semua 3 task terverifikasi secara empiris lewat CLI Wrangler D1 lokal
- [ ] Must-haves skema 7 tabel + 7 indeks terpenuhi 100% tanpa kelebihan indeks
</success_criteria>
