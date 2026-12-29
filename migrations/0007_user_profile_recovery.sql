-- LPK Libra v2 — Migrasi 0007: Kolom Profil Mandiri & Pemulihan Akun pada tabel users
-- Ketentuan Arsitektur: TIDAK menambah tabel baru maupun indeks baru.

ALTER TABLE users ADD COLUMN avatar_url TEXT;
ALTER TABLE users ADD COLUMN secret_question TEXT;
ALTER TABLE users ADD COLUMN secret_answer_hash TEXT;
