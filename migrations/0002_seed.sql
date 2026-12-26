-- LPK Libra v2 — Seed Minimal Produksi (Idempotent)
-- Berisi: 1 Admin awal, 3 Program prioritas sesuai .gsd/SPEC.md, dan 1 baris global_summary.
-- CATATAN KEAMANAN:
--   Password awal dev untuk admin@lpklibra.com adalah: LibraAdminDev!2026
--   WAJIB segera ganti password Admin di produksi setelah deploy pertama!
--   Generate hash baru dengan: node scripts/hash-password.mjs "<password_baru>"

-- 1. Admin awal (tanpa akun dummy siswa/instruktur di migrasi produksi)
INSERT OR IGNORE INTO users (
  id,
  login_id,
  role,
  display_name,
  password_hash,
  contact_encrypted,
  contact_blind_index,
  is_active,
  row_version,
  updated_at
) VALUES (
  'usr_admin_01',
  'admin@lpklibra.com',
  'admin',
  'Admin LPK Libra',
  'pbkdf2_sha256$100000$NJFQbmCE5Wyz4gfnkozIjQ==$kHJzse5Ab23KHDp8mKVexsL4sqskp2+uoaIzkBP2C7Y=',
  NULL,
  NULL,
  1,
  1,
  '2026-12-26T00:00:00.000Z'
);

-- 2. Daftar program prioritas (urutan: perkantoran -> bisnis_erp -> robotika)
INSERT OR IGNORE INTO programs (
  id,
  track_code,
  name,
  sort_order,
  modules_json,
  is_active,
  row_version,
  updated_at
) VALUES
  (
    'prg_perkantoran_01',
    'perkantoran',
    'Perkantoran Modern: MS Office & Google Workspace',
    1,
    '[{"code":"word","title":"MS Word"},{"code":"excel","title":"MS Excel"},{"code":"powerpoint","title":"MS PowerPoint"},{"code":"gworkspace","title":"Google Workspace"}]',
    1,
    1,
    '2026-12-26T00:00:00.000Z'
  ),
  (
    'prg_bisnis_erp_01',
    'bisnis_erp',
    'Aplikasi Bisnis: ERP, Pengelolaan Toserba & Koperasi',
    2,
    '[{"code":"pos","title":"Kasir POS"},{"code":"inventori","title":"Kontrol Inventori"},{"code":"erp_dasar","title":"ERP Dasar"},{"code":"shu_koperasi","title":"Pembukuan & SHU Koperasi"}]',
    1,
    1,
    '2026-12-26T00:00:00.000Z'
  ),
  (
    'prg_robotika_01',
    'robotika',
    'Kelompok Robotika: Kelas & Ekskul Pelajar',
    3,
    '[{"code":"elektronika","title":"Elektronika Dasar"},{"code":"mikrokontroler","title":"Pemrograman Mikrokontroler"},{"code":"proyek_robotika","title":"Proyek Robotika Terapan"}]',
    1,
    1,
    '2026-12-26T00:00:00.000Z'
  );

-- 3. Baris tunggal Ringkasan & Versi Global (Admin 1-Read Dashboard)
INSERT OR IGNORE INTO global_summary (
  key,
  active_students_count,
  active_classes_count,
  issued_certs_count,
  public_publish_version,
  updated_at
) VALUES (
  'singleton',
  0,
  0,
  0,
  1,
  '2026-12-26T00:00:00.000Z'
);
