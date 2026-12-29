/**
 * Helper bersama untuk membangun dan mempublikasikan snapshot `public:contents_v1`
 * ke Cloudflare Edge Cache + memperbarui `global_summary.public_publish_version`.
 *
 * Digunakan oleh:
 * - `POST /api/admin/publish`
 * - `PUT /api/admin/branding`
 *
 * Menjamin record khusus `slug === 'site-branding'` selalu dipisahkan ke properti
 * `snapshot.branding` dan TIDAK PERNAH bocor ke bucket konten (blog, promo, testimoni, dll.).
 */

import { putEdgeJsonCache } from './edgeCache.js';
import { setEdgeVersion } from './edgeVersion.js';
import { SITE_BRANDING_SLUG } from '../../src/lib/branding.js';

export const PUBLISH_CACHE_NAMESPACE = 'public';
export const PUBLISH_CACHE_KEY = 'contents_v1';
export const PUBLISH_CACHE_TTL_SECONDS = 86400;
const PUBLISH_ROW_LIMIT = 100;

export function createEmptyItemsBucket() {
  return {
    blog: [],
    kreasi_alumni: [],
    custom_project: [],
    kit_robotika: [],
    promo: [],
    paket_harga: [],
    testimoni: [],
    mitra_sekolah: [],
  };
}

export function toPublicContentItem(row) {
  return {
    id: row.id,
    content_type: row.content_type,
    slug: row.slug,
    track_code: row.track_code ?? null,
    title: row.title,
    summary: row.summary ?? '',
    body: row.body ?? '',
    image_url: row.image_url ?? '',
    updated_at: row.updated_at,
  };
}

/**
 * Membaca seluruh baris `public_contents` berstatus `'terbit'`, menaikkan
 * `global_summary.public_publish_version`, dan menyegarkan Edge Cache `public:contents_v1`.
 */
export async function publishPublicContentsSnapshot(d1) {
  const contentResult = await d1
    .prepare(
      `SELECT id, content_type, slug, track_code, title, summary, body, image_url, status, row_version, updated_at
       FROM public_contents
       WHERE status = 'terbit'
       ORDER BY CASE WHEN slug = '${SITE_BRANDING_SLUG}' THEN 0 ELSE 1 END, updated_at DESC
       LIMIT ${PUBLISH_ROW_LIMIT}`
    )
    .all();

  const rows = Array.isArray(contentResult?.results) ? contentResult.results : [];
  const items = createEmptyItemsBucket();
  let brandingRow = null;

  for (const row of rows) {
    if (!row) continue;
    if (row.slug === SITE_BRANDING_SLUG) {
      brandingRow = toPublicContentItem(row);
      continue;
    }
    if (Object.prototype.hasOwnProperty.call(items, row.content_type)) {
      items[row.content_type].push(toPublicContentItem(row));
    }
  }

  const current = await d1
    .prepare(
      `SELECT public_publish_version FROM global_summary WHERE key = 'singleton' LIMIT 1`
    )
    .first();

  const nextVersion = (Number(current?.public_publish_version) || 1) + 1;
  const now = new Date().toISOString();

  const updateResult = await d1
    .prepare(
      `UPDATE global_summary
       SET public_publish_version = ?, updated_at = ?
       WHERE key = 'singleton'`
    )
    .bind(nextVersion, now)
    .run();

  if (Number(updateResult?.meta?.changes ?? 0) === 0) {
    const error = new Error('Baris ringkasan global belum tersedia untuk publikasi.');
    error.code = 'GLOBAL_SUMMARY_MISSING';
    throw error;
  }

  const snapshot = {
    published: true,
    publish_version: nextVersion,
    published_at: now,
    branding: brandingRow,
    items,
  };

  await putEdgeJsonCache(PUBLISH_CACHE_NAMESPACE, PUBLISH_CACHE_KEY, snapshot, {
    ttlSeconds: PUBLISH_CACHE_TTL_SECONDS,
  });
  await setEdgeVersion('public', 'content', nextVersion);

  const counts = {
    blog: items.blog.length,
    kreasi_alumni: items.kreasi_alumni.length,
    custom_project: items.custom_project.length,
    kit_robotika: items.kit_robotika.length,
    promo: items.promo.length,
    paket_harga: items.paket_harga.length,
    testimoni: items.testimoni.length,
    mitra_sekolah: items.mitra_sekolah.length,
  };
  counts.total =
    counts.blog +
    counts.kreasi_alumni +
    counts.custom_project +
    counts.kit_robotika +
    counts.promo +
    counts.paket_harga +
    counts.testimoni +
    counts.mitra_sekolah;

  return {
    snapshot,
    publish_version: nextVersion,
    published_at: now,
    counts,
    cache_key: `${PUBLISH_CACHE_NAMESPACE}:${PUBLISH_CACHE_KEY}`,
  };
}
