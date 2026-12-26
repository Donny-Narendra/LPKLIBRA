---
phase: 2
plan: 3
wave: 2
depends_on:
  - "2.1"
  - "2.2"
files_modified:
  - functions/api/student/sync.js
  - functions/api/instructor/sync.js
  - functions/api/instructor/classes/[id]/classroom.js
  - functions/api/instructor/classes/[id]/reports.js
autonomous: true

must_haves:
  truths:
    - "Endpoint Siswa GET /api/student/sync memakai auth.userId dari JWT (mengabaikan parameter client) dan hanya membaca baris dengan row_version > since_version via indeks"
    - "Endpoint Instruktur GET /api/instructor/sync secara default hanya memuat kelas status 'aktif' miliknya (memakai idx_classes_instructor_status_ver); arsip hanya dimuat saat include_archive=1"
    - "Update link Google Classroom dilakukan di level kelas (1 Write, 0 Write jika tidak berubah) dan menaikkan Penanda Versi Edge instruktur + seluruh siswa di kelas tsb"
    - "Simpan raport Instruktur memakai batch dirty rows only (0 Write jika array dirty kosong), mengupdate enrollments_reports secara atomik, menaikkan Edge Version siswa terdampak, dan mengembalikan baris terbaru (0 Read pasca-simpan)"
  artifacts:
    - "functions/api/student/sync.js"
    - "functions/api/instructor/sync.js"
    - "functions/api/instructor/classes/[id]/classroom.js"
    - "functions/api/instructor/classes/[id]/reports.js"
---

# Plan 2.3: API Backend Portal Siswa & Instruktur (Delta Sync, Patch-Only Batch, Isolasi RBAC)

<objective>
Membangun seluruh endpoint backend untuk Portal Siswa dan Portal Instruktur dengan isolasi kepemilikan ketat berbasis JWT, *Versioned Delta Sync* berbasis indeks `row_version > since_version`, *Patch-Only Write* (0 Write jika tidak ada perubahan), dan pembaruan Penanda Versi Cloudflare Edge setiap kali ada penulisan ke D1.

Purpose: Menjamin reload siswa pasca-ubah raport hanya membaca 1 baris yang berubah, dan penyimpanan raport 8 siswa oleh instruktur tidak memboroskan kuota Write maupun Read pasca-simpan.
Output: 4 Cloudflare Pages Functions di `functions/api/student/` dan `functions/api/instructor/`.
</objective>

<context>
Load for context:
- `.gsd/SPEC.md` (Bagian 4, 5, 6)
- `migrations/0001_init_schema.sql`
- `functions/_lib/auth.js`, `functions/_lib/d1Metrics.js`, `functions/_lib/edgeVersion.js`
</context>

<tasks>

<task type="auto">
  <name>Task 1: Endpoint Versioned Delta Sync Siswa (/api/student/sync)</name>
  <files>
    functions/api/student/sync.js
  </files>
  <action>
    Buat `functions/api/student/sync.js` (`onRequestGet`):
    1. Guard RBAC: `requireAuth(request, env, ['siswa'])`. Tolak jika ada upaya manipulasi `student_id` di query string (abaikan sepenuhnya; selalu pakai `auth.userId`).
    2. Baca `since_version` dari query param (default `0`, validasi integer >= 0).
    3. Jalankan Delta Sync terindeks menggunakan `idx_enrollments_student_ver`:
       - Query 1:
         ```sql
         SELECT id, class_id, student_id, completion_status, report_json, row_version, updated_at
         FROM enrollments_reports
         WHERE student_id = ? AND row_version > ?
         ORDER BY row_version ASC
         ```
       - Query 2 (hanya jika `enrollments` tidak kosong ATAU `since_version === 0`, ambil metadata kelas & program untuk `class_id` yang relevan, termasuk `classroom_url`, `batch_code`, `schedule_text`, `status`, dan `programs.name`, `programs.track_code`, `programs.modules_json`). Jika `since_version > 0` dan `enrollments.length === 0`, JANGAN jalankan query kelas (hemat Read!).
       - Query 3 (memakai `idx_certificates_student_ver`):
         ```sql
         SELECT id, cert_number, student_id, graduate_name, program_snapshot_json, issued_at, status, row_version, updated_at
         FROM certificates
         WHERE student_id = ? AND row_version > ?
         ORDER BY row_version ASC
         ```
    4. Hitung `latest_version = Math.max(since_version, ...row_versions, currentEdgeVersion || 0)`. Jika `latest_version === 0` dan ini sync pertama, set `latest_version = 1` agar Edge Cache ter-prime (`setEdgeVersion('student', auth.userId, latest_version)`) sehingga reload berikutnya **0 Read D1**!
    5. Kembalikan `{ enrollments, classes, certificates, latest_version, delta: since_version > 0 }` beserta header `X-D1-Reads` & `X-D1-Writes: 0`.

    AVOID: Melakukan `JOIN` penuh ke seluruh tabel tanpa filter `row_version > ?` atau membaca tabel `users` untuk profil siswa (nama & ID sudah ada di payload JWT).
  </action>
  <verify>
    Test-Path functions/api/student/sync.js; Select-String -Path functions/api/student/sync.js -Pattern "auth\.userId|row_version >|setEdgeVersion"
  </verify>
  <done>
    `functions/api/student/sync.js` memfilter ketat dengan `auth.userId` dan `row_version > ?`, mem-prime Edge Version, dan mengembalikan header `X-D1-Reads`.
  </done>
</task>

<task type="auto">
  <name>Task 2: Endpoint Sync Instruktur (Aktif vs Lazy Arsip) & Update Link Google Classroom</name>
  <files>
    functions/api/instructor/sync.js
    functions/api/instructor/classes/[id]/classroom.js
  </files>
  <action>
    1. Buat `functions/api/instructor/sync.js` (`onRequestGet`):
       - Guard RBAC: `requireAuth(request, env, ['instruktur'])`.
       - Baca query param `since_version` (default `0`) dan `scope` (`'active'` default, atau `'archive'` saat tab Arsip diklik secara lazy).
       - Untuk `scope === 'active'`:
         - Query kelas memakai `idx_classes_instructor_status_ver`:
           `WHERE instructor_id = ? AND status = 'aktif' AND row_version > ?` (atau jika `since_version === 0` muat semua kelas aktif miliknya).
         - Untuk kelas aktif tersebut, muat daftar siswa & raport via `idx_enrollments_class_ver` (`WHERE class_id IN (...) AND row_version > ?`), maksimal 8 siswa per kelas, beserta `display_name` & `login_id` siswa (JANGAN kirim `password_hash` atau `contact_encrypted`).
         - Prime Edge Cache `setEdgeVersion('instructor', auth.userId, latest_version)`.
       - Untuk `scope === 'archive'`:
         - Lazy load kelas milik `instructor_id = auth.userId` dengan `status IN ('selesai', 'arsip')` (pagination maks 20 baris). Tidak dipanggil otomatis saat buka dasbor.
    2. Buat `functions/api/instructor/classes/[id]/classroom.js` (`onRequestPatch`):
       - Guard RBAC: `requireAuth(request, env, ['instruktur'])`.
       - Terima `{ classroom_url }`. Validasi URL valid (`https://classroom.google.com/...` atau kosong untuk menghapus).
       - Verifikasi kepemilikan kelas: `SELECT id, instructor_id, classroom_url, row_version FROM classes WHERE id = ? LIMIT 1`. Jika tidak ada → `404`; jika `instructor_id !== auth.userId` → `403`.
       - **Patch-Only Check:** jika `classroom_url === existing.classroom_url`, langsung kembalikan `200` `{ unchanged: true, class: existing, writes: 0 }` dengan `X-D1-Writes: 0`!
       - Jika berubah:
         - Update 1 baris `classes` (`SET classroom_url = ?, row_version = row_version + 1, updated_at = ? WHERE id = ? AND instructor_id = ?`).
         - Naikkan `row_version` pada `enrollments_reports` kelas tsb ATAU bump Edge Version untuk `instructor:${auth.userId}` dan setiap `student_id` di kelas tsb (query `SELECT student_id FROM enrollments_reports WHERE class_id = ?` via `idx_enrollments_class_ver`, lalu panggil `bumpEdgeVersion('student', sid)` + `bumpEdgeVersion('instructor', auth.userId)`).
         - Kembalikan baris `class` terbaru agar client langsung update UI & cache lokal (**0 Read pasca-simpan**).

    AVOID: Memuat kelas berstatus `arsip`/`selesai` pada panggilan awal `scope=active`, atau membiarkan instruktur A mengedit `classroom_url` milik instruktur B.
  </action>
  <verify>
    Test-Path functions/api/instructor/sync.js; Test-Path "functions/api/instructor/classes/[id]/classroom.js"; Select-String -Path "functions/api/instructor/classes/[id]/classroom.js" -Pattern "instructor_id !== auth\.userId|unchanged: true|bumpEdgeVersion"
  </verify>
  <done>
    Endpoint sync instruktur memisahkan `active` vs lazy `archive`, dan endpoint classroom menolak akses lintas-instruktur (403), menghasilkan 0-Write jika URL sama, dan menaikkan Edge Version saat berubah.
  </done>
</task>

<task type="auto">
  <name>Task 3: Endpoint Batch Dirty Save Raport (/api/instructor/classes/[id]/reports)</name>
  <files>
    functions/api/instructor/classes/[id]/reports.js
  </files>
  <action>
    Buat `functions/api/instructor/classes/[id]/reports.js` (`onRequestPatch`):
    1. Guard RBAC: `requireAuth(request, env, ['instruktur'])`.
    2. Terima JSON `{ dirty_rows: [{ id, completion_status, report_json }] }`.
    3. **0-Write Short-Circuit:** Jika `!Array.isArray(dirty_rows) || dirty_rows.length === 0`, langsung kembalikan `200` `{ updated: [], writes: 0 }` dengan `X-D1-Reads: 0`, `X-D1-Writes: 0` (TIDAK menyentuh D1 sama sekali!).
    4. Batasi `dirty_rows.length <= 8` (sesuai kapasitas maks 8 siswa/kelas).
    5. Verifikasi kepemilikan kelas: `SELECT id, instructor_id FROM classes WHERE id = ? LIMIT 1` → jika `instructor_id !== auth.userId`, kembalikan `403`.
    6. Ambil baris eksisting untuk ID yang diminta (`WHERE class_id = ?` via `idx_enrollments_class_ver`) guna melakukan **server-side diff safety check** (hanya tulis baris yang benar-benar berbeda `completion_status` atau canonical `report_json`-nya).
       - Jika setelah diff ternyata 0 baris berubah → kembalikan `200` `{ updated: [], writes: 0 }` dengan `X-D1-Writes: 0`!
    7. Untuk baris yang benar-benar berubah, susun array statement `UPDATE enrollments_reports SET completion_status = ?, report_json = ?, row_version = ?, updated_at = ? WHERE id = ? AND class_id = ?` dengan `nextRowVersion = current.row_version + 1`, lalu eksekusi dalam satu `env.DB.batch(statements)`.
    8. Panggil `bumpEdgeVersion('student', row.student_id, nextRowVersion)` untuk setiap siswa yang barisnya berubah, dan `bumpEdgeVersion('instructor', auth.userId, maxRowVersion)`.
    9. Kembalikan `200` `{ updated: updatedRows, writes: updatedRows.length, instructor_version }` sehingga UI Instruktur langsung mem-patch state & cache lokal tanpa Read ulang ke D1 (**0 Read pasca-simpan**).

    AVOID: Melakukan loop `await db.run()` satu per satu tanpa `DB.batch()`, mengupdate seluruh 8 siswa saat hanya 1 siswa yang berubah, atau memaksa client melakukan refetch pasca-simpan.
  </action>
  <verify>
    Test-Path "functions/api/instructor/classes/[id]/reports.js"; Select-String -Path "functions/api/instructor/classes/[id]/reports.js" -Pattern "dirty_rows\.length === 0|batch\(|bumpEdgeVersion"
  </verify>
  <done>
    Endpoint batch dirty save raport menjamin 0-Write untuk payload kosong/tanpa ubahan, menulis atomik hanya baris berubah via `DB.batch`, menaikkan Edge Version siswa terdampak, dan mengembalikan data terbaru langsung.
  </done>
</task>

</tasks>

<verification>
After all tasks, verify:
- [ ] Semua 4 file endpoint Siswa & Instruktur ada dan tidak mengandung sintaks error (ES module check)
- [ ] Setiap endpoint memeriksa `requireAuth` dengan role eksplisit dan mengunci query ke `auth.userId`
- [ ] Mutasi selalu memanggil `bumpEdgeVersion` dan mengembalikan payload terbaru
</verification>

<success_criteria>
- [ ] Semua 3 task terverifikasi
- [ ] Kontrak API Siswa & Instruktur siap diintegrasikan oleh Frontend di Wave 3 dan diaudit di Wave 4
</success_criteria>
