/**
 * PATCH /api/admin/contents/:id
 * Pembaruan patch-only draf konten publik (0 Write D1 jika tidak ada perubahan).
 * Tetap terisolasi dari Edge Cache publik sampai POST /api/admin/publish dijalankan.
 *
 * DELETE /api/admin/contents/:id
 * Hapus draf konten publik dari D1 tanpa menyegarkan Edge Cache publik.
 */

import { AuthError, jsonResponse, requireAuth } from '../../../_lib/auth.js';
import { createD1Tracker } from '../../../_lib/d1Metrics.js';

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

function hasOwn(obj, key) {
  return Object.prototype.hasOwnProperty.call(obj, key);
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

export async function onRequestPatch({ request, env, params }) {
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

  const id = typeof params?.id === 'string' ? params.id.trim() : '';
  if (id.length === 0) {
    return jsonResponse(
      { error: 'ID konten wajib diisi.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  let payload;
  try {
    payload = await request.json();
  } catch {
    return jsonResponse(
      { error: 'Format data pembaruan konten tidak valid.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return jsonResponse(
      { error: 'Format data pembaruan konten tidak valid.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  if (!env?.DB) {
    return jsonResponse(
      { error: 'Layanan basis data Cloudflare D1 (env.DB) tidak tersedia.', code: 'D1_UNAVAILABLE' },
      { status: 503, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  const d1 = createD1Tracker(env.DB);

  try {
    const existing = await d1
      .prepare(
        `SELECT id, content_type, slug, track_code, title, summary, body, image_url, status, row_version, updated_at
         FROM public_contents
         WHERE id = ?
         LIMIT 1`
      )
      .bind(id)
      .first();

    if (!existing) {
      return jsonResponse(
        { error: 'Konten tidak ditemukan.' },
        { status: 404, d1Metrics: d1 }
      );
    }

    const current = formatContentRow(existing);
    const next = {
      content_type: current.content_type,
      slug: current.slug,
      track_code: current.track_code,
      title: current.title,
      summary: current.summary,
      body: current.body,
      image_url: current.image_url,
      status: current.status,
    };

    if (hasOwn(payload, 'content_type')) {
      const candidateType =
        typeof payload.content_type === 'string' ? payload.content_type.trim() : '';
      if (!ALLOWED_TYPES.has(candidateType)) {
        return jsonResponse(
          {
            error:
              'content_type harus salah satu dari: blog, kreasi_alumni, custom_project, kit_robotika, promo, paket_harga, testimoni, mitra_sekolah.',
          },
          { status: 400, d1Metrics: d1 }
        );
      }
      next.content_type = candidateType;
    }

    if (hasOwn(payload, 'title')) {
      const candidateTitle = typeof payload.title === 'string' ? payload.title.trim() : '';
      if (candidateTitle.length === 0 || candidateTitle.length > MAX_TITLE_LENGTH) {
        return jsonResponse(
          { error: `Judul konten wajib diisi (maksimal ${MAX_TITLE_LENGTH} karakter).` },
          { status: 400, d1Metrics: d1 }
        );
      }
      next.title = candidateTitle;
    }

    if (hasOwn(payload, 'slug')) {
      if (payload.slug !== null && typeof payload.slug !== 'string') {
        return jsonResponse(
          { error: 'Slug harus berupa teks.' },
          { status: 400, d1Metrics: d1 }
        );
      }
      const normalized = normalizeSlug(payload.slug, next.title);
      if (normalized.length === 0) {
        return jsonResponse(
          { error: 'Slug tidak valid. Gunakan huruf atau angka untuk membentuk slug.' },
          { status: 400, d1Metrics: d1 }
        );
      }
      next.slug = normalized;
    }

    if (hasOwn(payload, 'track_code')) {
      if (payload.track_code === null) {
        next.track_code = null;
      } else if (typeof payload.track_code === 'string') {
        const trimmedTrack = payload.track_code.trim();
        if (trimmedTrack.length === 0) {
          next.track_code = null;
        } else if (!ALLOWED_TRACKS.has(trimmedTrack)) {
          return jsonResponse(
            { error: 'track_code harus salah satu dari: perkantoran, bisnis_erp, robotika.' },
            { status: 400, d1Metrics: d1 }
          );
        } else {
          next.track_code = trimmedTrack;
        }
      } else {
        return jsonResponse(
          { error: 'track_code harus berupa teks atau kosong.' },
          { status: 400, d1Metrics: d1 }
        );
      }
    }

    if (hasOwn(payload, 'summary')) {
      if (payload.summary !== null && typeof payload.summary !== 'string') {
        return jsonResponse(
          { error: 'Ringkasan (summary) harus berupa teks.' },
          { status: 400, d1Metrics: d1 }
        );
      }
      const candidateSummary = typeof payload.summary === 'string' ? payload.summary.trim() : '';
      if (candidateSummary.length > MAX_SUMMARY_LENGTH) {
        return jsonResponse(
          { error: `Ringkasan maksimal ${MAX_SUMMARY_LENGTH} karakter.` },
          { status: 400, d1Metrics: d1 }
        );
      }
      next.summary = candidateSummary;
    }

    if (hasOwn(payload, 'body')) {
      if (payload.body !== null && typeof payload.body !== 'string') {
        return jsonResponse(
          { error: 'Isi konten (body) harus berupa teks.' },
          { status: 400, d1Metrics: d1 }
        );
      }
      const candidateBody = typeof payload.body === 'string' ? payload.body : '';
      if (candidateBody.length > MAX_BODY_LENGTH) {
        return jsonResponse(
          { error: `Isi konten maksimal ${MAX_BODY_LENGTH} karakter.` },
          { status: 400, d1Metrics: d1 }
        );
      }
      next.body = candidateBody;
    }

    if (hasOwn(payload, 'image_url')) {
      const imageCheck = validateImageUrl(payload.image_url);
      if (!imageCheck.valid) {
        return jsonResponse(
          { error: imageCheck.error },
          { status: 400, d1Metrics: d1 }
        );
      }
      next.image_url = imageCheck.value;
    }

    if (hasOwn(payload, 'status')) {
      const candidateStatus = typeof payload.status === 'string' ? payload.status.trim() : '';
      if (!ALLOWED_STATUS.has(candidateStatus)) {
        return jsonResponse(
          { error: 'Status konten harus draf atau terbit.' },
          { status: 400, d1Metrics: d1 }
        );
      }
      next.status = candidateStatus;
    }

    if (next.content_type === 'testimoni' && next.slug === GOOGLE_REVIEWS_SLUG) {
      const urlCheck = validateHttpsUrl(next.summary);
      if (!urlCheck.valid) {
        return jsonResponse(
          { error: urlCheck.error },
          { status: 400, d1Metrics: d1 }
        );
      }
    }

    const unchanged =
      next.content_type === current.content_type &&
      next.slug === current.slug &&
      next.track_code === current.track_code &&
      next.title === current.title &&
      next.summary === current.summary &&
      next.body === current.body &&
      next.image_url === current.image_url &&
      next.status === current.status;

    if (unchanged) {
      return jsonResponse(
        { content: current, unchanged: true, writes: 0 },
        { status: 200, d1Metrics: d1 }
      );
    }

    if (next.content_type !== current.content_type || next.slug !== current.slug) {
      const duplicate = await d1
        .prepare(
          `SELECT id FROM public_contents WHERE content_type = ? AND slug = ? AND id != ? LIMIT 1`
        )
        .bind(next.content_type, next.slug, id)
        .first();

      if (duplicate) {
        return jsonResponse(
          { error: 'Slug sudah digunakan pada kategori konten yang sama.' },
          { status: 409, d1Metrics: d1 }
        );
      }
    }

    const now = new Date().toISOString();
    const updateResult = await d1
      .prepare(
        `UPDATE public_contents
         SET content_type = ?, slug = ?, track_code = ?, title = ?, summary = ?, body = ?, image_url = ?, status = ?,
             row_version = row_version + 1, updated_at = ?
         WHERE id = ?`
      )
      .bind(
        next.content_type,
        next.slug,
        next.track_code,
        next.title,
        next.summary,
        next.body,
        next.image_url,
        next.status,
        now,
        id
      )
      .run();

    if (Number(updateResult?.meta?.changes ?? 0) === 0) {
      return jsonResponse(
        { error: 'Konten tidak ditemukan.' },
        { status: 404, d1Metrics: d1 }
      );
    }

    const updatedRow = {
      id: current.id,
      content_type: next.content_type,
      slug: next.slug,
      track_code: next.track_code,
      title: next.title,
      summary: next.summary,
      body: next.body,
      image_url: next.image_url,
      status: next.status,
      row_version: current.row_version + 1,
      updated_at: now,
    };

    return jsonResponse(
      { content: updatedRow, unchanged: false, writes: 1 },
      { status: 200, d1Metrics: d1 }
    );
  } catch {
    return jsonResponse(
      { error: 'Gagal memperbarui draf konten.' },
      { status: 500, d1Metrics: d1 }
    );
  }
}

export async function onRequestDelete({ request, env, params }) {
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

  const id = typeof params?.id === 'string' ? params.id.trim() : '';
  if (id.length === 0) {
    return jsonResponse(
      { error: 'ID konten wajib diisi.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  if (!env?.DB) {
    return jsonResponse(
      { error: 'Layanan basis data Cloudflare D1 (env.DB) tidak tersedia.', code: 'D1_UNAVAILABLE' },
      { status: 503, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  const d1 = createD1Tracker(env.DB);

  try {
    const deleteResult = await d1
      .prepare(`DELETE FROM public_contents WHERE id = ?`)
      .bind(id)
      .run();

    if (Number(deleteResult?.meta?.changes ?? 0) === 0) {
      return jsonResponse(
        { error: 'Konten tidak ditemukan.' },
        { status: 404, d1Metrics: d1 }
      );
    }

    return jsonResponse(
      { deleted: true, id },
      { status: 200, d1Metrics: d1 }
    );
  } catch {
    return jsonResponse(
      { error: 'Gagal menghapus draf konten.' },
      { status: 500, d1Metrics: d1 }
    );
  }
}
