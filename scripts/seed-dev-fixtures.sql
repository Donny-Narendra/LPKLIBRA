-- LPK Libra v2 — Fixture Pengujian Lokal (DEV ONLY — TIDAK MASUK migrations/!)
-- Jalankan dengan: npm run d1:seed:dev
-- CATATAN:
--   contact_encrypted & contact_blind_index di bawah dienkripsi memakai .dev.vars lokal saat pembuatan fixture.
--   Jika Anda membuat ulang kunci .dev.vars, generate ulang dengan:
--     node scripts/hash-password.mjs --encrypt-contact "<nomor_wa>"
--   Kredensial dev fixture:
--     Instruktur 1: budi@lpklibra.com       / LibraInstruktur!2026 (kontak: 085610000001)
--     Instruktur 2: siti@lpklibra.com       / LibraInstruktur!2026 (kontak: 085610000002)
--     Siswa 1:      andi@siswa.lpklibra.com / LibraSiswa!2026      (kontak: 085620000001)
--     Siswa 2:      dewi@siswa.lpklibra.com / LibraSiswa!2026      (kontak: 085620000002)

-- 1. Dua Instruktur & Dua Siswa (PBKDF2-SHA256 100k iterasi + AES-GCM-256 + HMAC-SHA256 blind index)
INSERT OR IGNORE INTO users (
  id, login_id, role, display_name, password_hash, contact_encrypted, contact_blind_index, is_active, row_version, updated_at
) VALUES
  (
    'ins_01',
    'budi@lpklibra.com',
    'instruktur',
    'Budi Santoso',
    'pbkdf2_sha256$100000$VrLHO7L/psty5M1PgJtGPQ==$LJXAJlqTGW16UOX1/EJd/UmmdXVxt91iwGHy7NqiQjw=',
    'v1$yQ6oa08g15ozsE6Z$BX1Sh/HuChleKxYd+w3fmF5iCZgVZaeF0gPORQ==',
    '0aa75e707aee0998f642a6097049651459ed869f9de0e123f96dd16ec94c2e36',
    1,
    1,
    '2026-12-26T00:00:00.000Z'
  ),
  (
    'ins_02',
    'siti@lpklibra.com',
    'instruktur',
    'Siti Rahmawati',
    'pbkdf2_sha256$100000$xOc8Ttjl4beL7W4TJqfWxA==$Gte7PHu1g8iF5KAFzxY7XRmDuIncJJ4X2DVlj6uHqTU=',
    'v1$UY6uTFstPxPBXAZ1$pxxLQ4dmyfjxRBO+kyBI2YqcqqGCQAYR0Wgr4g==',
    '622976a612192a3752e3bae562b63bff30fb8e7d201fec2ab1dc57441aab0ac2',
    1,
    1,
    '2026-12-26T00:00:00.000Z'
  ),
  (
    'sis_01',
    'andi@siswa.lpklibra.com',
    'siswa',
    'Andi Pratama',
    'pbkdf2_sha256$100000$iALZXrKWWwiLU1OqGu8JPw==$BdkTea6zXY4Tj3iglhHfgFaLvgslYis7WRQ+zECUqPI=',
    'v1$i7zxgE6cgtS+xyaO$E6b+8isroDF5Ra+Bwz8rwjMSyZ5BlabuqRPsog==',
    '42e43b136f8fedde5df1c7d059c61a7aed30e1c07bfade43c44a6bf6ae96b444',
    1,
    1,
    '2026-12-26T00:00:00.000Z'
  ),
  (
    'sis_02',
    'dewi@siswa.lpklibra.com',
    'siswa',
    'Dewi Lestari',
    'pbkdf2_sha256$100000$nbwB2BTAca10luWEc2wDuA==$0yf+u4LZONHrBOBzt7zKNC/WLw0kIihEl7U/Iwsiej4=',
    'v1$Q0jLvVPiiF055ZO+$ZJmYUy9EQo3r4f4fKksDCSQmoVp+JIuYsAo/tw==',
    'b8227a63cc1fa65967ccce0f5789792e9f64f36a54a44cc564c800e05592c8ed',
    1,
    1,
    '2026-12-26T00:00:00.000Z'
  );

-- 2. Kelas dev: 2 aktif (cls_aktif_01 milik ins_01, cls_aktif_02 milik ins_02) + 1 arsip (cls_arsip_01 milik ins_01)
INSERT OR IGNORE INTO classes (
  id, program_id, instructor_id, batch_code, schedule_text, classroom_url, status, row_version, updated_at
) VALUES
  (
    'cls_aktif_01',
    'prg_perkantoran_01',
    'ins_01',
    'OFF-2026-A1',
    'Senin–Jumat, 09.00–11.00 WIB',
    'https://classroom.google.com/c/example-off-2026-a1',
    'aktif',
    1,
    '2026-12-26T00:00:00.000Z'
  ),
  (
    'cls_arsip_01',
    'prg_perkantoran_01',
    'ins_01',
    'OFF-2025-Z9',
    'Senin–Jumat, 13.00–15.00 WIB',
    'https://classroom.google.com/c/example-off-2025-z9',
    'arsip',
    1,
    '2025-12-20T00:00:00.000Z'
  ),
  (
    'cls_aktif_02',
    'prg_bisnis_erp_01',
    'ins_02',
    'ERP-2026-B1',
    'Selasa & Kamis, 14.00–16.00 WIB',
    'https://classroom.google.com/c/example-erp-2026-b1',
    'aktif',
    1,
    '2026-12-26T00:00:00.000Z'
  );

-- 3. Dua baris enrollments_reports (enr_01 untuk sis_01, enr_02 untuk sis_02 di cls_aktif_01)
INSERT OR IGNORE INTO enrollments_reports (
  id, class_id, student_id, completion_status, report_json, row_version, updated_at
) VALUES
  (
    'enr_01',
    'cls_aktif_01',
    'sis_01',
    'lulus',
    '{"scores":{"word":90,"excel":88,"powerpoint":86,"gworkspace":92},"attendance_pct":100,"instructor_note":"Konsisten dan cepat memahami integrasi Google Workspace."}',
    1,
    '2026-12-26T00:00:00.000Z'
  ),
  (
    'enr_02',
    'cls_aktif_01',
    'sis_02',
    'berjalan',
    '{"scores":{"word":84,"excel":78,"powerpoint":82,"gworkspace":85},"attendance_pct":90,"instructor_note":"Perlu latihan tambahan pada rumus lookup Excel."}',
    1,
    '2026-12-26T00:00:00.000Z'
  );

-- 4. Satu sertifikat valid milik sis_01 (snapshot paten tanpa perlu join saat cek sertifikat)
INSERT OR IGNORE INTO certificates (
  id, cert_number, student_id, graduate_name, program_snapshot_json, issued_at, status, row_version, updated_at
) VALUES (
  'crt_01',
  'LBR-2026-0001',
  'sis_01',
  'Andi Pratama',
  '{"program_id":"prg_perkantoran_01","track_code":"perkantoran","program_name":"Perkantoran Modern: MS Office & Google Workspace","batch_code":"OFF-2026-A1","modules":[{"code":"word","title":"MS Word","score":90},{"code":"excel","title":"MS Excel","score":88},{"code":"powerpoint","title":"MS PowerPoint","score":86},{"code":"gworkspace","title":"Google Workspace","score":92}]}',
  '2026-12-26T00:00:00.000Z',
  'valid',
  1,
  '2026-12-26T00:00:00.000Z'
);

-- 5. Perbarui ringkasan global sesuai data fixture dev
UPDATE global_summary
SET
  active_students_count = 2,
  active_classes_count = 2,
  issued_certs_count = 1,
  updated_at = '2026-12-26T00:00:00.000Z'
WHERE key = 'singleton';
