-- LPK Libra v2 — Skema Awal Cloudflare D1
-- Terkunci: TEPAT 7 tabel inti dan TEPAT 7 indeks esensial.
-- Tanpa kolom BLOB (PDF sertifikat dirakit di browser; aset visual memakai penyimpanan statis).
-- Tanpa constraint UNIQUE inline non-PK untuk menghindari pembuatan sqlite_autoindex_* duplikat.

-- 1. Tabel Pengguna (Admin, Instruktur, Siswa)
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  login_id TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'instruktur', 'siswa')),
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  contact_encrypted TEXT,
  contact_blind_index TEXT,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  row_version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

-- 2. Tabel Program & Jalur (perkantoran, bisnis_erp, robotika)
CREATE TABLE programs (
  id TEXT PRIMARY KEY,
  track_code TEXT NOT NULL CHECK (track_code IN ('perkantoran', 'bisnis_erp', 'robotika')),
  name TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  modules_json TEXT NOT NULL DEFAULT '[]',
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  row_version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

-- 3. Tabel Kelas / Angkatan (1 kolom tautan Google Classroom tingkat kelas)
CREATE TABLE classes (
  id TEXT PRIMARY KEY,
  program_id TEXT NOT NULL REFERENCES programs(id),
  instructor_id TEXT NOT NULL REFERENCES users(id),
  batch_code TEXT NOT NULL,
  schedule_text TEXT NOT NULL DEFAULT '',
  classroom_url TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'aktif' CHECK (status IN ('aktif', 'selesai', 'arsip')),
  row_version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

-- 4. Tabel Kepesertaan & Raport (1 baris tunggal per siswa per kelas, nilai dalam report_json)
CREATE TABLE enrollments_reports (
  id TEXT PRIMARY KEY,
  class_id TEXT NOT NULL REFERENCES classes(id),
  student_id TEXT NOT NULL REFERENCES users(id),
  completion_status TEXT NOT NULL DEFAULT 'berjalan' CHECK (completion_status IN ('berjalan', 'lulus', 'belum_lulus')),
  report_json TEXT NOT NULL DEFAULT '{}',
  row_version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

-- 5. Tabel Sertifikat (snapshot paten program & kompetensi, cek sertifikat 1 baris tanpa join)
CREATE TABLE certificates (
  id TEXT PRIMARY KEY,
  cert_number TEXT NOT NULL,
  student_id TEXT NOT NULL REFERENCES users(id),
  graduate_name TEXT NOT NULL,
  program_snapshot_json TEXT NOT NULL,
  issued_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'valid' CHECK (status IN ('valid', 'dicabut')),
  row_version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

-- 6. Tabel Konten Publik & Etalase (/blog, kreasi alumni, custom project, kit robotika, promo)
CREATE TABLE public_contents (
  id TEXT PRIMARY KEY,
  content_type TEXT NOT NULL CHECK (content_type IN ('blog', 'kreasi_alumni', 'custom_project', 'kit_robotika', 'promo')),
  slug TEXT NOT NULL,
  track_code TEXT CHECK (track_code IN ('perkantoran', 'bisnis_erp', 'robotika') OR track_code IS NULL),
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draf' CHECK (status IN ('draf', 'terbit')),
  row_version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

-- 7. Tabel Ringkasan & Versi Global (maksimal 1 baris singleton untuk beranda Admin 1-Read)
CREATE TABLE global_summary (
  key TEXT PRIMARY KEY CHECK (key = 'singleton'),
  active_students_count INTEGER NOT NULL DEFAULT 0,
  active_classes_count INTEGER NOT NULL DEFAULT 0,
  issued_certs_count INTEGER NOT NULL DEFAULT 0,
  public_publish_version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

-- TEPAT 7 Indeks Esensial
-- 1. Indeks unik identitas login (1 Read per login)
CREATE UNIQUE INDEX idx_users_login_id ON users(login_id);
-- 2. Indeks pencarian Admin (pagination maks. 20 baris)
CREATE INDEX idx_users_role_active ON users(role, is_active);
-- 3. Indeks ruang lingkup Instruktur (kelas aktif + versi baris)
CREATE INDEX idx_classes_instructor_status_ver ON classes(instructor_id, status, row_version);
-- 4. Indeks Delta Sync Siswa pada Kepesertaan & Raport
CREATE INDEX idx_enrollments_student_ver ON enrollments_reports(student_id, row_version);
-- 5. Indeks daftar siswa per kelas Instruktur (maks. 8 baris)
CREATE INDEX idx_enrollments_class_ver ON enrollments_reports(class_id, row_version);
-- 6. Indeks unik nomor sertifikat (1 Read pertama lalu Edge Cache)
CREATE UNIQUE INDEX idx_certificates_cert_number ON certificates(cert_number);
-- 7. Indeks sertifikat milik siswa (Delta Sync)
CREATE INDEX idx_certificates_student_ver ON certificates(student_id, row_version);
