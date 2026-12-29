/**
 * GET /api/admin/contents
 * Daftar draf & konten publik di tabel public_contents (filter opsional content_type & status,
 * pagination hard-cap limit <= 20).
 *
 * POST /api/admin/contents
 * Tambah draf konten publik baru (terisolasi dari website publik & Edge Cache).
 * Tidak pernah menyimpan gambar biner/base64 di D1 dan tidak menyegarkan Edge Cache.
 */

import { AuthError, jsonResponse, requireAuth } from '../../_lib/auth.js';
import { createD1Tracker } from '../../_lib/d1Metrics.js';

const ALLOWED_TYPES = new Set([
  'blog',
  'kreasi_alumni',
  'custom_project',
  'kit_robotika',
  'promo',
  'paket_harga',
  'testimoni',
  'mitra_sekolah',
]);
const ALLOWED_TRACKS = new Set(['perkantoran', 'bisnis_erp', 'robotika']);
const ALLOWED_STATUS = new Set(['draf', 'terbit']);

const MAX_LIMIT = 20;
const MAX_TITLE_LENGTH = 200;
const MAX_SLUG_LENGTH = 120;
const MAX_SUMMARY_LENGTH = 1000;
const MAX_BODY_LENGTH = 50000;
const MAX_IMAGE_URL_LENGTH = 500;
const GOOGLE_REVIEWS_SLUG = 'google-reviews-url';

function validateHttpsUrl(rawUrl) {
  if (typeof rawUrl !== 'string') {
    return { valid: false, error: 'Tautan Google Bisnis harus berupa URL https:// yang valid.' };
  }
  const value = rawUrl.trim();
  if (value.length === 0 || value.length > MAX_SUMMARY_LENGTH) {
    return {
      valid: false,
      error: `Tautan Google Bisnis wajib diisi (maksimal ${MAX_SUMMARY_LENGTH} karakter).`,
    };
  }
  const lower = value.toLowerCase();
  if (lower.startsWith('data:') || lower.startsWith('javascript:')) {
    return {
      valid: false,
      error: 'Tautan Google Bisnis tidak boleh menggunakan skema data: atau javascript:.',
    };
  }
  try {
    const parsed = new URL(value);
    if (parsed.protocol === 'https:') {
      return { valid: true, value };
    }
  } catch {
    // Kembalikan error standar di bawah.
  }
  return {
    valid: false,
    error: 'Tautan Google Bisnis wajib diawali https:// dan berupa URL yang valid.',
  };
}

function clampLimit(rawLimit) {
  const parsed = Number.parseInt(rawLimit, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return MAX_LIMIT;
  }
  return Math.min(Math.max(parsed, 1), MAX_LIMIT);
}

function parsePage(rawPage) {
  const parsed = Number.parseInt(rawPage, 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return 1;
  }
  return parsed;
}

function normalizeSlug(rawSlug, fallbackTitle = '') {
  const source =
    typeof rawSlug === 'string' && rawSlug.trim().length > 0 ? rawSlug : fallbackTitle;
  return String(source || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-+$/g, '');
}

function validateImageUrl(rawUrl) {
  if (rawUrl === undefined || rawUrl === null) {
    return { valid: true, value: '' };
  }
  if (typeof rawUrl !== 'string') {
    return { valid: false, error: 'Tautan gambar (image_url) harus berupa teks.' };
  }
  const value = rawUrl.trim();
  if (value.length === 0) {
    return { valid: true, value: '' };
  }
  if (value.length > MAX_IMAGE_URL_LENGTH) {
    return {
      valid: false,
      error: `Tautan gambar maksimal ${MAX_IMAGE_URL_LENGTH} karakter.`,
    };
  }
  const lower = value.toLowerCase();
  if (lower.startsWith('data:') || lower.startsWith('javascript:')) {
    return {
      valid: false,
      error: 'Tautan gambar tidak boleh menggunakan skema data: atau javascript:.',
    };
  }
  if (value.startsWith('/')) {
    if (value.startsWith('//') || value.startsWith('/\\')) {
      return {
        valid: false,
        error: 'Path relatif gambar harus diawali satu garis miring (/).',
      };
    }
    return { valid: true, value };
  }
  try {
    const parsed = new URL(value);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return { valid: true, value };
    }
  } catch {
    // Abaikan dan kembalikan pesan validasi standar di bawah.
  }
  return {
    valid: false,
    error: 'Tautan gambar harus berupa path relatif (/...), http://, atau https://.',
  };
}

function formatContentRow(row) {
  return {
    id: row.id,
    content_type: row.content_type,
    slug: row.slug,
    track_code: row.track_code ?? null,
    title: row.title,
    summary: row.summary ?? '',
    body: row.body ?? '',
    image_url: row.image_url ?? '',
    status: row.status,
    row_version: Number(row.row_version),
    updated_at: row.updated_at,
  };
}

export async function onRequestGet({ request, env }) {
  try {
    await requireAuth(request, env, ['admin']);
  } catch (err) {
    if (err instanceof AuthError) {
      return err.toResponse();
    }
    return jsonResponse(
      { error: 'Terjadi kesalahan saat memverifikasi sesi.' },
      { status: 500, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  if (!env?.DB) {
    return jsonResponse(
      { error: 'Layanan basis data Cloudflare D1 (env.DB) tidak tersedia.', code: 'D1_UNAVAILABLE' },
      { status: 503, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  const url = new URL(request.url);
  const rawType = (url.searchParams.get('content_type') || '').trim();
  const rawStatus = (url.searchParams.get('status') || '').trim();
  const page = parsePage(url.searchParams.get('page'));
  const limit = clampLimit(url.searchParams.get('limit'));
  const offset = (page - 1) * limit;

  const whereClauses = ["slug != 'site-branding'"];
  const binds = [];

  if (rawType.length > 0) {
    if (!ALLOWED_TYPES.has(rawType)) {
      return jsonResponse(
        { error: 'Parameter content_type tidak valid.' },
        { status: 400, d1Metrics: { reads: 0, writes: 0 } }
      );
    }
    whereClauses.push('content_type = ?');
    binds.push(rawType);
  }

  if (rawStatus.length > 0) {
    if (!ALLOWED_STATUS.has(rawStatus)) {
      return jsonResponse(
        { error: 'Parameter status harus draf atau terbit.' },
        { status: 400, d1Metrics: { reads: 0, writes: 0 } }
      );
    }
    whereClauses.push('status = ?');
    binds.push(rawStatus);
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
  const d1 = createD1Tracker(env.DB);

  try {
    const result = await d1
      .prepare(
        `SELECT id, content_type, slug, track_code, title, summary, body, image_url, status, row_version, updated_at
         FROM public_contents
         ${whereSql}
         ORDER BY updated_at DESC
         LIMIT ? OFFSET ?`
      )
      .bind(...binds, limit, offset)
      .all();

    const rows = Array.isArray(result?.results) ? result.results : [];
    const contents = rows.map(formatContentRow);

    return jsonResponse(
      { contents, page, limit },
      { status: 200, d1Metrics: d1 }
    );
  } catch {
    return jsonResponse(
      { error: 'Gagal memuat daftar konten publik.' },
      { status: 500, d1Metrics: d1 }
    );
  }
}

export async function onRequestPost({ request, env }) {
  try {
    await requireAuth(request, env, ['admin']);
  } catch (err) {
    if (err instanceof AuthError) {
      return err.toResponse();
    }
    return jsonResponse(
      { error: 'Terjadi kesalahan saat memverifikasi sesi.' },
      { status: 500, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  let payload;
  try {
    payload = await request.json();
  } catch {
    return jsonResponse(
      { error: 'Format data konten tidak valid.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return jsonResponse(
      { error: 'Format data konten tidak valid.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  const contentType =
    typeof payload.content_type === 'string' ? payload.content_type.trim() : '';
  if (!ALLOWED_TYPES.has(contentType)) {
    return jsonResponse(
      {
        error:
          'content_type harus salah satu dari: blog, kreasi_alumni, custom_project, kit_robotika, promo, paket_harga, testimoni, mitra_sekolah.',
      },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  const title = typeof payload.title === 'string' ? payload.title.trim() : '';
  if (title.length === 0 || title.length > MAX_TITLE_LENGTH) {
    return jsonResponse(
      { error: `Judul konten wajib diisi (maksimal ${MAX_TITLE_LENGTH} karakter).` },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  if (
    payload.slug !== undefined &&
    payload.slug !== null &&
    typeof payload.slug !== 'string'
  ) {
    return jsonResponse(
      { error: 'Slug harus berupa teks.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }
  const slug = normalizeSlug(payload.slug, title);
  if (slug.length === 0) {
    return jsonResponse(
      { error: 'Slug tidak valid. Gunakan huruf atau angka untuk membentuk slug.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  let trackCode = null;
  if (payload.track_code !== undefined && payload.track_code !== null) {
    if (typeof payload.track_code !== 'string') {
      return jsonResponse(
        { error: 'track_code harus berupa teks atau kosong.' },
        { status: 400, d1Metrics: { reads: 0, writes: 0 } }
      );
    }
    const trimmedTrack = payload.track_code.trim();
    if (trimmedTrack.length > 0) {
      if (!ALLOWED_TRACKS.has(trimmedTrack)) {
        return jsonResponse(
          { error: 'track_code harus salah satu dari: perkantoran, bisnis_erp, robotika.' },
          { status: 400, d1Metrics: { reads: 0, writes: 0 } }
        );
      }
      trackCode = trimmedTrack;
    }
  }

  if (
    payload.summary !== undefined &&
    payload.summary !== null &&
    typeof payload.summary !== 'string'
  ) {
    return jsonResponse(
      { error: 'Ringkasan (summary) harus berupa teks.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }
  const summary = typeof payload.summary === 'string' ? payload.summary.trim() : '';
  if (summary.length > MAX_SUMMARY_LENGTH) {
    return jsonResponse(
      { error: `Ringkasan maksimal ${MAX_SUMMARY_LENGTH} karakter.` },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  if (contentType === 'testimoni' && slug === GOOGLE_REVIEWS_SLUG) {
    const urlCheck = validateHttpsUrl(summary);
    if (!urlCheck.valid) {
      return jsonResponse(
        { error: urlCheck.error },
        { status: 400, d1Metrics: { reads: 0, writes: 0 } }
      );
    }
  }

  if (
    payload.body !== undefined &&
    payload.body !== null &&
    typeof payload.body !== 'string'
  ) {
    return jsonResponse(
      { error: 'Isi konten (body) harus berupa teks.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }
  const body = typeof payload.body === 'string' ? payload.body : '';
  if (body.length > MAX_BODY_LENGTH) {
    return jsonResponse(
      { error: `Isi konten maksimal ${MAX_BODY_LENGTH} karakter.` },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  const imageCheck = validateImageUrl(payload.image_url);
  if (!imageCheck.valid) {
    return jsonResponse(
      { error: imageCheck.error },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }
  const imageUrl = imageCheck.value;

  let status = 'draf';
  if (payload.status !== undefined && payload.status !== null && String(payload.status).trim() !== '') {
    const candidateStatus = typeof payload.status === 'string' ? payload.status.trim() : '';
    if (!ALLOWED_STATUS.has(candidateStatus)) {
      return jsonResponse(
        { error: 'Status konten harus draf atau terbit.' },
        { status: 400, d1Metrics: { reads: 0, writes: 0 } }
      );
    }
    status = candidateStatus;
  }

  if (!env?.DB) {
    return jsonResponse(
      { error: 'Layanan basis data Cloudflare D1 (env.DB) tidak tersedia.', code: 'D1_UNAVAILABLE' },
      { status: 503, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  const d1 = createD1Tracker(env.DB);

  try {
    const duplicate = await d1
      .prepare(
        `SELECT id FROM public_contents WHERE content_type = ? AND slug = ? LIMIT 1`
      )
      .bind(contentType, slug)
      .first();

    if (duplicate) {
      return jsonResponse(
        { error: 'Slug sudah digunakan pada kategori konten yang sama.' },
        { status: 409, d1Metrics: d1 }
      );
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    await d1
      .prepare(
        `INSERT INTO public_contents (
          id, content_type, slug, track_code, title, summary, body, image_url, status, row_version, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
      )
      .bind(id, contentType, slug, trackCode, title, summary, body, imageUrl, status, now)
      .run();

    const createdRow = {
      id,
      content_type: contentType,
      slug,
      track_code: trackCode,
      title,
      summary,
      body,
      image_url: imageUrl,
      status,
      row_version: 1,
      updated_at: now,
    };

    return jsonResponse(
      { content: createdRow },
      { status: 201, d1Metrics: d1 }
    );
  } catch {
    return jsonResponse(
      { error: 'Gagal menyimpan draf konten baru.' },
      { status: 500, d1Metrics: d1 }
    );
  }
}
