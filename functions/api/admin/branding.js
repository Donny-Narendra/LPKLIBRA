/**
 * GET /api/admin/branding
 * Mengambil konfigurasi branding situs saat ini dari baris `slug = 'site-branding'` di `public_contents`.
 *
 * PUT /api/admin/branding
 * Menyimpan & mempublikasikan Pengaturan Situs (Identitas Lembaga, Logo & Favicon):
 * - Validasi ketat sebelum menyentuh D1 (0 Read, 0 Write pada HTTP 400).
 * - Patch-only check: jika tidak ada perubahan dibanding baris saat ini -> 0 Write D1.
 * - Jika berubah: 1 atomic upsert pada baris `slug = 'site-branding'` di `public_contents`,
 *   menaikkan `global_summary.public_publish_version`, dan langsung menyegarkan Edge Cache `public:contents_v1`.
 * - Menggunakan `content_type = 'testimoni'` agar mematuhi CHECK constraint skema D1 eksisting
 *   (0 tabel, 0 kolom, 0 indeks baru).
 */

import { AuthError, jsonResponse, requireAuth } from '../../_lib/auth.js';
import { createD1Tracker } from '../../_lib/d1Metrics.js';
import { publishPublicContentsSnapshot } from '../../_lib/publicSnapshot.js';
import {
  getSiteBranding,
  isValidBrandingAssetUrl,
  SITE_BRANDING_SLUG,
} from '../../../src/lib/branding.js';

const BRANDING_RECORD_ID = 'site-branding';
const BRANDING_STORAGE_CONTENT_TYPE = 'testimoni';

function validateBrandingPayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { valid: false, error: 'Body permintaan harus berupa objek JSON yang valid.' };
  }

  if (typeof payload.site_name !== 'string') {
    return { valid: false, error: 'Nama lembaga (site_name) wajib diisi berupa teks.' };
  }
  const siteName = payload.site_name.trim();
  if (siteName.length < 2 || siteName.length > 60) {
    return {
      valid: false,
      error: 'Nama lembaga harus terdiri dari 2 hingga 60 karakter.',
    };
  }

  const rawTagline = payload.tagline === undefined || payload.tagline === null ? '' : payload.tagline;
  if (typeof rawTagline !== 'string') {
    return { valid: false, error: 'Tagline lembaga harus berupa teks.' };
  }
  const tagline = rawTagline.trim();
  if (tagline.length > 120) {
    return { valid: false, error: 'Tagline lembaga maksimal 120 karakter.' };
  }

  const rawLogo = payload.logo_url === undefined || payload.logo_url === null ? '' : payload.logo_url;
  if (typeof rawLogo !== 'string' || !isValidBrandingAssetUrl(rawLogo, { allowEmpty: true })) {
    return {
      valid: false,
      error:
        'URL Logo tidak valid. Hanya izinkan kosong, path /images/..., atau URL https://res.cloudinary.com/...',
    };
  }
  const logoUrl = rawLogo.trim();

  const rawFavicon =
    payload.favicon_url === undefined || payload.favicon_url === null ? '' : payload.favicon_url;
  if (typeof rawFavicon !== 'string' || !isValidBrandingAssetUrl(rawFavicon, { allowEmpty: true })) {
    return {
      valid: false,
      error:
        'URL Favicon tidak valid. Hanya izinkan kosong, path /images/..., atau URL https://res.cloudinary.com/...',
    };
  }
  const faviconUrl = rawFavicon.trim();

  let useLogoAsFavicon = true;
  if (payload.use_logo_as_favicon !== undefined) {
    if (typeof payload.use_logo_as_favicon !== 'boolean') {
      return {
        valid: false,
        error: 'Opsi use_logo_as_favicon harus berupa nilai boolean (true/false).',
      };
    }
    useLogoAsFavicon = payload.use_logo_as_favicon;
  }

  return {
    valid: true,
    value: {
      siteName,
      tagline,
      logoUrl,
      faviconUrl,
      useLogoAsFavicon,
      bodyJson: JSON.stringify({
        tagline,
        use_logo_as_favicon: useLogoAsFavicon,
      }),
    },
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

  const d1 = createD1Tracker(env.DB);

  try {
    const row = await d1
      .prepare(
        `SELECT id, content_type, slug, title, summary, body, image_url, status, row_version, updated_at
         FROM public_contents
         WHERE slug = ?
         LIMIT 1`
      )
      .bind(SITE_BRANDING_SLUG)
      .first();

    const branding = getSiteBranding(row ? [row] : []);

    return jsonResponse(
      {
        branding,
        exists: Boolean(row),
        updated_at: row?.updated_at ?? null,
      },
      { status: 200, d1Metrics: d1 }
    );
  } catch {
    return jsonResponse(
      { error: 'Gagal memuat pengaturan branding situs.' },
      { status: 500, d1Metrics: d1 }
    );
  }
}

export async function onRequestPut({ request, env }) {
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
      { error: 'Payload JSON tidak valid.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  const validation = validateBrandingPayload(payload);
  if (!validation.valid) {
    return jsonResponse(
      { error: validation.error },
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
  const next = validation.value;

  try {
    const existing = await d1
      .prepare(
        `SELECT id, content_type, slug, title, summary, body, image_url, status, row_version, updated_at
         FROM public_contents
         WHERE slug = ?
         LIMIT 1`
      )
      .bind(SITE_BRANDING_SLUG)
      .first();

    if (existing) {
      const currentBranding = getSiteBranding([existing]);
      const isUnchanged =
        existing.status === 'terbit' &&
        currentBranding.siteName === next.siteName &&
        currentBranding.tagline === next.tagline &&
        currentBranding.logoUrl === next.logoUrl &&
        currentBranding.faviconUrl === next.faviconUrl &&
        currentBranding.useLogoAsFavicon === next.useLogoAsFavicon;

      if (isUnchanged) {
        return jsonResponse(
          {
            unchanged: true,
            branding: currentBranding,
            publish_version: null,
            updated_at: existing.updated_at,
          },
          { status: 200, d1Metrics: d1 }
        );
      }
    }

    const now = new Date().toISOString();

    if (existing) {
      await d1
        .prepare(
          `UPDATE public_contents
           SET title = ?,
               summary = ?,
               body = ?,
               image_url = ?,
               status = 'terbit',
               row_version = row_version + 1,
               updated_at = ?
           WHERE id = ?`
        )
        .bind(next.siteName, next.faviconUrl, next.bodyJson, next.logoUrl, now, existing.id)
        .run();
    } else {
      await d1
        .prepare(
          `INSERT INTO public_contents (
             id, content_type, slug, track_code, title, summary, body, image_url, status, row_version, updated_at
           )
           VALUES (?, ?, ?, NULL, ?, ?, ?, ?, 'terbit', 1, ?)
           ON CONFLICT(id) DO UPDATE SET
             title = excluded.title,
             summary = excluded.summary,
             body = excluded.body,
             image_url = excluded.image_url,
             status = 'terbit',
             row_version = public_contents.row_version + 1,
             updated_at = excluded.updated_at`
        )
        .bind(
          BRANDING_RECORD_ID,
          BRANDING_STORAGE_CONTENT_TYPE,
          SITE_BRANDING_SLUG,
          next.siteName,
          next.faviconUrl,
          next.bodyJson,
          next.logoUrl,
          now
        )
        .run();
    }

    const publishResult = await publishPublicContentsSnapshot(d1);
    const savedBranding = getSiteBranding(publishResult.snapshot);

    return jsonResponse(
      {
        unchanged: false,
        branding: savedBranding,
        publish_version: publishResult.publish_version,
        published_at: publishResult.published_at,
        updated_at: now,
        cache_key: publishResult.cache_key,
      },
      { status: 200, d1Metrics: d1 }
    );
  } catch {
    return jsonResponse(
      { error: 'Gagal menyimpan dan mempublikasikan pengaturan situs.' },
      { status: 500, d1Metrics: d1 }
    );
  }
}
