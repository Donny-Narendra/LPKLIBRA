-- LPK Libra v2 — Penambahan Resmi Tabel ke-8: student_progress (1 Siswa = 1 Baris JSON)
-- Ultra-Hemat Kuota Cloudflare D1:
-- - Seluruh akses langsung melalui Primary Key `student_id` (1 Read / 1 Write per siswa).
-- - DILARANG menambah indeks sekunder (CREATE INDEX / UNIQUE inline) pada tabel ini.
-- - Total skema resmi D1: TEPAT 8 tabel inti dan TEPAT 7 indeks sekunder esensial.

CREATE TABLE IF NOT EXISTS student_progress (
  student_id TEXT PRIMARY KEY REFERENCES users(id),
  pembayaran_json TEXT NOT NULL DEFAULT '{"total_biaya":0,"jatuh_tempo":null,"riwayat":[]}',
  absensi_json TEXT NOT NULL DEFAULT '[]',
  materi_json TEXT NOT NULL DEFAULT '[]',
  tugas_tes_json TEXT NOT NULL DEFAULT '[]',
  alumni_tasks_json TEXT NOT NULL DEFAULT '[]',
  mentor_note TEXT NOT NULL DEFAULT '',
  parent_pin_hash TEXT,
  row_version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_by TEXT
) WITHOUT ROWID;
