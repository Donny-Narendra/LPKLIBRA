# Plan 3.1 Summary — Shared Edge Cache, Penerbitan Sertifikat Massal, & API Verifikasi Sertifikat

- **Phase:** 3
- **Plan:** `01-PLAN.md` (Wave 1)
- **Status:** Complete
- **Commits:** `fc6701f`, `8638a1a`, `772514f`
- **Deviations:** 0

## Ringkasan Pekerjaan

1. **Task 1 — Helper Shared Public Edge Cache (`functions/_lib/edgeCache.js`)** — Commit `fc6701f`
   - Menambahkan `buildEdgeCacheKey`, `getEdgeJsonCache`, `putEdgeJsonCache`, dan `deleteEdgeJsonCache` berbasis Cloudflare `caches.default` dengan URL sintetis `https://lpklibra.com/__edge_cache/v1/...` serta fallback in-memory `globalThis.__LPK_PUBLIC_EDGE_CACHE__` (`Map`) yang menghormati `expiresAt` TTL.
   - Tidak menyentuh D1, tidak menyimpan data biner, dan melakukan clone JSON saat menyimpan ke fallback `Map` agar bebas mutasi aliasing.

2. **Task 2 — Roster Kelas `GET` & Penerbitan Sertifikat Massal `POST`** — Commit `8638a1a`
   - `functions/api/admin/classes/[id]/enrollments.js`: menambahkan `onRequestGet` (RBAC `admin`) yang membaca metadata kelas + program, daftar maks. 8 siswa via `idx_enrollments_class_ver`, dan memeriksa sertifikat valid via `idx_certificates_student_ver` dengan pencocokan kompatibel mundur `(snapshot.class_id === cls.id) || (snapshot.batch_code === cls.batch_code && snapshot.program_id === cls.program_id)`. Tidak mengirim `password_hash`, `contact_encrypted`, atau `contact_blind_index`. `onRequestPost` dipertahankan utuh.
   - `functions/api/admin/certificates.js`: menambahkan `onRequestPost` (RBAC `admin`) untuk penerbitan massal 1–8 siswa lulus per kelas:
     - Guard idempotensi siswa+kelas (return `200` dengan `0 Write` bila seluruh siswa terpilih sudah bersertifikat valid).
     - Membaca `global_summary.issued_certs_count` untuk format nomor `LBR-${year}-${batchSlug}-${seqPad}` (uppercase, maks. 28 karakter), cek tabrakan `certificates.cert_number` dengan fallback suffix 4 karakter hex dan penangkapan konflik duplikat `409`.
     - Menyusun `program_snapshot_json` paten di server (`class_id`, `program_id`, `track_code`, `program_name`, `batch_code`, `issued_at`, `attendance_pct`, `modules: [{ code, title, score }]`).
     - Menghitung `certRowVersion = Math.max((studentEdgeVer ?? 0) + 1, (enrollment.row_version || 0) + 1, 2)` dari `getEdgeVersion('student', sid)` sebelum `INSERT`.
     - Menjalankan tepat 1 `d1.batch([...])` (semua `INSERT INTO certificates` + `UPDATE global_summary SET issued_certs_count = issued_certs_count + ?`), lalu menaikkan `bumpEdgeVersion('student', sid, certRowVersion)` dan `bumpEdgeVersion('admin', 'global')`. Mengembalikan `201` tanpa Read pasca-simpan. `onRequestGet` dipertahankan utuh.

3. **Task 3 — Endpoint Publik Cek Keaslian Sertifikat (`functions/api/certificates/verify.js`)** — Commit `772514f`
   - Endpoint publik tanpa login yang menormalisasi `cert_number` (uppercase, validasi panjang 1–64 → `400`, `X-Edge-Cache: BYPASS`, `0 Read/0 Write`).
   - Memeriksa `getEdgeJsonCache('cert', certNumber)` lebih dulu (`200`, `X-Edge-Cache: HIT`, `X-D1-Reads: 0`, `X-D1-Writes: 0`).
   - Pada `MISS`, menjalankan tepat 1 query `SELECT id, cert_number, graduate_name, program_snapshot_json, issued_at, status FROM certificates WHERE cert_number = ? LIMIT 1` tanpa `JOIN` dan tanpa mengembalikan `student_id`.
   - Tidak meng-cache respons `404` (`Cache-Control: no-store`, `X-Edge-Cache: MISS`).
   - Menyimpan hasil `valid` (TTL `86400`s) dan `dicabut` (TTL `300`s) ke Edge Cache dan mengembalikan header `Cache-Control` publik sesuai status.

## Bukti Verifikasi

- Unit check `edgeCache.js` (`put` → `get` HIT → `delete` → `get` MISS): `EDGE_CACHE_HELPER_OK` (exit code 0).
- `node --check` seluruh file `.js` di bawah `functions/`: `ALL_FUNCTIONS_JS_OK` (exit code 0).
- `Select-String` pada `enrollments.js`, `certificates.js`, dan `verify.js`: seluruh ekspor dan pola wajib ada; 0 kemunculan `JOIN` atau `student_id` di `verify.js`.
- Smoke test mock D1 Task 2: `TASK2_SMOKE_OK LBR-2026-OFF2026A1-02 batch_len=2 edge_ver=2 reads=5 writes=2` (idempotensi `sis_1` ter-skip, `sis_2` terbit dengan `row_version >= 2`, `program_snapshot_json` paten).
- Smoke test mock D1 Task 3: `TASK3_SMOKE_OK dbCalls=4` (`400 BYPASS`, `404` tidak di-cache, valid `MISS` 1 Read → `HIT` 0 Read, dicabut `MISS` → `HIT` 0 Read dengan `max-age=300`).
- `git status --short migrations wrangler.toml functions`: bersih (0 perubahan skema/indeks/R2).

## Files Modified / Created

- `functions/_lib/edgeCache.js` (created)
- `functions/api/admin/classes/[id]/enrollments.js` (modified — added `onRequestGet`)
- `functions/api/admin/certificates.js` (modified — added `onRequestPost`)
- `functions/api/certificates/verify.js` (created)
- `.gsd/phases/3/01-SUMMARY.md` (created)

## Deferred

- Pengujian end-to-end terhadap local `wrangler pages dev` + local D1 akan dijalankan di Plan 3.6 (sesuai peta Wave 4).
