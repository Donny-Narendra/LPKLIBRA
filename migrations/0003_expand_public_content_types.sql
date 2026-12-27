-- LPK Libra v2 — Migrasi 0003: Perluasan kategori public_contents untuk Pesan Pemasaran dinamis
-- Mempertahankan TEPAT 7 tabel inti dan TEPAT 7 indeks esensial (0 tabel/indeks baru).
-- Menjaga seluruh baris eksisting di tabel public_contents tetap utuh.

PRAGMA foreign_keys = OFF;

CREATE TABLE public_contents_new (
  id TEXT PRIMARY KEY,
  content_type TEXT NOT NULL CHECK (
    content_type IN (
      'blog',
      'kreasi_alumni',
      'custom_project',
      'kit_robotika',
      'promo',
      'paket_harga',
      'testimoni',
      'mitra_sekolah'
    )
  ),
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

INSERT INTO public_contents_new (
  id,
  content_type,
  slug,
  track_code,
  title,
  summary,
  body,
  image_url,
  status,
  row_version,
  updated_at
)
SELECT
  id,
  content_type,
  slug,
  track_code,
  title,
  summary,
  body,
  image_url,
  status,
  row_version,
  updated_at
FROM public_contents;

DROP TABLE public_contents;

ALTER TABLE public_contents_new RENAME TO public_contents;

PRAGMA foreign_keys = ON;
