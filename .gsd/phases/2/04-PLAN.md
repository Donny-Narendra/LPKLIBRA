---
phase: 2
plan: 4
wave: 2
depends_on:
  - "2.1"
  - "2.2"
files_modified:
  - functions/api/admin/summary.js
  - functions/api/admin/users.js
  - functions/api/admin/classes.js
  - functions/api/admin/classes/[id]/enrollments.js
  - functions/api/admin/certificates.js
autonomous: true

must_haves:
  truths:
    - "GET /api/admin/summary membaca TEPAT 1 baris dari global_summary (1 Read D1), dilarang COUNT(*) massal"
    - "GET /api/admin/users dan GET /api/admin/certificates membatasi pagination keras maksimal 20 baris dan memakai indeks esensial (termasuk pencarian exact login_id / contact_blind_index / cert_number)"
    - "POST /api/admin/users meng-hash password dengan PBKDF2-SHA256, mengenkripsi kontak dengan AES-GCM-256 + contact_blind_index HMAC-SHA256, dan mengupdate counter global_summary secara atomik"
    - "POST /api/admin/classes dan POST /api/admin/classes/[id]/enrollments mendukung pembuatan kelas & tambah siswa angkatan (batch, maks 8 siswa/kelas) serta memperbarui Edge Version terkait"
  artifacts:
    - "functions/api/admin/summary.js"
    - "functions/api/admin/users.js"
    - "functions/api/admin/classes.js"
    - "functions/api/admin/classes/[id]/enrollments.js"
    - "functions/api/admin/certificates.js"
---

# Plan 2.4: API Backend Portal Admin (1-Read Summary, Lazy Paginated Search, Batch Kelas & Angkatan)

<objective>
Membangun seluruh endpoint backend khusus Admin dengan disiplin ketat 1-Read pada beranda (`global_summary`), pagination keras maks. 20 baris berbasis indeks untuk pencarian eksplisit, enkripsi otomatis kontak saat buat/ubah akun, serta pembuatan kelas & penambahan siswa angkatan secara batch.

Purpose: Menjaga biaya operasional Admin tetap sangat rendah walau arsip alumni melebihi 2.500+ baris.
Output: 5 Cloudflare Pages Functions di `functions/api/admin/`.
</objective>

<context>
Load for context:
- `.gsd/SPEC.md` (Bagian 4, 5, 6)
- `migrations/0001_init_schema.sql`
- `functions/_lib/crypto.js`, `functions/_lib/auth.js`, `functions/_lib/d1Metrics.js`, `functions/_lib/edgeVersion.js`
</context>

<tasks>

<task type="auto">
  <name>Task 1: Endpoint Beranda Admin 1-Read (/api/admin/summary)</name>
  <files>
    functions/api/admin/summary.js
  </files>
  <action>
    Buat `functions/api/admin/summary.js` (`onRequestGet`):
    1. Guard RBAC: `requireAuth(request, env, ['admin'])`.
    2. Jalankan TEPAT 1 query:
       ```sql
       SELECT key, active_students_count, active_classes_count, issued_certs_count, public_publish_version, updated_at
       FROM global_summary
       WHERE key = 'singleton'
       LIMIT 1
       ```
    3. Kembalikan `200` `{ summary }` dengan header `X-D1-Reads: 1`, `X-D1-Writes: 0`.

    AVOID: Menjalankan `SELECT COUNT(*) FROM users` atau `COUNT(*) FROM certificates` di beranda Admin karena akan memindai ribuan baris arsip setiap kali Admin login.
  </action>
  <verify>
    Test-Path functions/api/admin/summary.js; Select-String -Path functions/api/admin/summary.js -Pattern "FROM global_summary|WHERE key = 'singleton'"
  </verify>
  <done>
    `functions/api/admin/summary.js` hanya membaca 1 baris `global_summary` dan dilindungi RBAC `admin`.
  </done>
</task>

<task type="auto">
  <name>Task 2: Endpoint Kelola Akun & Pencarian Eksplisit (/api/admin/users)</name>
  <files>
    functions/api/admin/users.js
  </files>
  <action>
    Buat `functions/api/admin/users.js` (`onRequestGet`, `onRequestPost`):
    1. **`onRequestGet` (Pencarian & Daftar Akun Terpaginasi):**
       - Guard RBAC: `requireAuth(request, env, ['admin'])`.
       - Parameter: `role` (`'siswa'|'instruktur'|'admin'`, default `'siswa'`), `is_active` (`1|0`, default `1`), `q` (opsional, pencarian eksak `login_id` atau nomor WA/kontak via `contact_blind_index`), `page` (default `1`), `limit` (`Math.min(Math.max(parseInt(limit)||20, 1), 20)` — keras maks 20 baris!).
       - Jika `q` diisi:
         - Hitung `blindIdx = await computeBlindIndex(q, env.CONTACT_HMAC_KEY_B64)`.
         - Cari via `WHERE login_id = ? OR contact_blind_index = ? LIMIT 20` (memakai `idx_users_login_id` untuk login_id; cepat & eksak tanpa `LIKE '%...%'` full-table scan!).
       - Jika `q` kosong:
         - Query terindeks memakai `idx_users_role_active`:
           `SELECT id, login_id, role, display_name, contact_encrypted, is_active, row_version, updated_at FROM users WHERE role = ? AND is_active = ? ORDER BY updated_at DESC LIMIT ? OFFSET ?`
       - Dekripsi `contact_encrypted` menjadi `contact` (hanya untuk tampilan Admin yang terautentikasi; JANGAN pernah kirim `password_hash`).
    2. **`onRequestPost` (Buat Akun Baru):**
       - Guard RBAC: `requireAuth(request, env, ['admin'])`.
       - Terima `{ login_id, role, display_name, password, contact }`. Validasi `role IN ('admin','instruktur','siswa')` dan `password.length >= 8`.
       - Hash password dengan `hashPassword(password)` (PBKDF2-SHA256).
       - Jika `contact` diisi, enkripsi dengan `encryptContact(contact, env.CONTACT_ENC_KEY_B64)` dan hitung `computeBlindIndex(contact, env.CONTACT_HMAC_KEY_B64)`.
       - Jalankan `DB.batch`:
         - `INSERT INTO users (...) VALUES (...)`
         - Jika `role === 'siswa'`, tambahkan `UPDATE global_summary SET active_students_count = active_students_count + 1, updated_at = ? WHERE key = 'singleton'`.
       - Tangani error duplicate `login_id` dengan status `409 Conflict`.
       - Kembalikan `201` `{ user: { id, login_id, role, display_name, contact, is_active: 1 } }`.

    AVOID: Memakai `LIKE '%keyword%'` pada kolom terenkripsi atau seluruh tabel `users`, mengembalikan `password_hash` di respons API, atau mengizinkan `limit > 20`.
  </action>
  <verify>
    Test-Path functions/api/admin/users.js; Select-String -Path functions/api/admin/users.js -Pattern "Math\.min|encryptContact|computeBlindIndex|hashPassword|global_summary"
  </verify>
  <done>
    `functions/api/admin/users.js` membatasi pagination ≤ 20, mengenkripsi kontak + blind index saat pembuatan akun, dan memperbarui `global_summary` secara atomik.
  </done>
</task>

<task type="auto">
  <name>Task 3: Endpoint Kelas, Batch Tambah Siswa Angkatan, & Pencarian Sertifikat</name>
  <files>
    functions/api/admin/classes.js
    functions/api/admin/classes/[id]/enrollments.js
    functions/api/admin/certificates.js
  </files>
  <action>
    1. `functions/api/admin/classes.js` (`onRequestGet`, `onRequestPost`):
       - Guard RBAC: `requireAuth(request, env, ['admin'])`.
       - `GET`: lazy load daftar kelas (maks 20 baris per halaman) + opsi `include_programs=1` untuk memuat katalog `programs` (3 baris) & daftar instruktur aktif (`idx_users_role_active`) saat form buat kelas dibuka.
       - `POST`: terima `{ program_id, instructor_id, batch_code, schedule_text, classroom_url }`. Insert kelas baru dengan `status = 'aktif'` + update `global_summary.active_classes_count = active_classes_count + 1` dalam 1 `DB.batch`. Panggil `bumpEdgeVersion('instructor', instructor_id)`. Kembalikan `201` `{ class: createdClass }`.
    2. `functions/api/admin/classes/[id]/enrollments.js` (`onRequestPost`):
       - Guard RBAC: `requireAuth(request, env, ['admin'])`.
       - Terima `{ student_ids: string[] }` (1 hingga 8 siswa per angkatan).
       - Cek kapasitas kelas saat ini via `idx_enrollments_class_ver`: pastikan total siswa di kelas tidak melebihi 8 orang (sesuai janji kelas kecil maks. 8 peserta di SPEC.md), dan skip `student_id` yang sudah terdaftar agar idempotent.
       - Insert semua siswa baru ke `enrollments_reports` dalam 1 `DB.batch` (`completion_status = 'berjalan'`, `report_json = '{}'`, `row_version = 1`).
       - Panggil `bumpEdgeVersion('instructor', cls.instructor_id)` dan `bumpEdgeVersion('student', sid)` untuk setiap siswa baru.
       - Kembalikan `201` `{ enrolled: insertedRows, count: insertedRows.length }`.
    3. `functions/api/admin/certificates.js` (`onRequestGet`):
       - Guard RBAC: `requireAuth(request, env, ['admin'])`.
       - Parameter: `cert_number` (exact lookup via `idx_certificates_cert_number` = 1 Read) atau `page` (`LIMIT 20 OFFSET ?`).
       - Kembalikan `{ certificates, page, limit: 20 }`.

    AVOID: Mengizinkan lebih dari 8 siswa dalam satu kelas aktif, atau membiarkan query tanpa `LIMIT 20`.
  </action>
  <verify>
    Test-Path functions/api/admin/classes.js; Test-Path "functions/api/admin/classes/[id]/enrollments.js"; Test-Path functions/api/admin/certificates.js; Select-String -Path "functions/api/admin/classes/[id]/enrollments.js" -Pattern "batch\(|bumpEdgeVersion"
  </verify>
  <done>
    Ketiga endpoint Admin siap dengan batas kelas maks. 8 siswa, batch insert angkatan, pagination maks. 20, dan bump Edge Version otomatis.
  </done>
</task>

</tasks>

<verification>
After all tasks, verify:
- [ ] Semua 5 file endpoint Admin memakai `requireAuth(request, env, ['admin'])`
- [ ] Tidak ada query `COUNT(*)` pada tabel besar di `/api/admin/summary`
- [ ] Semua pencarian & daftar Admin memiliki batas keras `LIMIT <= 20`
</verification>

<success_criteria>
- [ ] Semua 3 task terverifikasi
- [ ] API Admin siap diintegrasikan di Wave 3 dan diuji otomatis di Wave 4
</success_criteria>
