/**
 * POST /api/admin/publish
 * Tombol "Publikasikan ke Website" khusus Admin:
 * - Membaca hanya baris public_contents berstatus 'terbit' (LIMIT 100)
 * - Menaikkan global_summary.public_publish_version
 * - Menyegarkan snapshot JSON di Cloudflare Edge Cache (public:contents_v1)
 * - Menyinkronkan Penanda Versi Edge publik (public:content)
 */

import { AuthError, jsonResponse, requireAuth } from '../../_lib/auth.js';
import { createD1Tracker } from '../../_lib/d1Metrics.js';
import { putEdgeJsonCache } from '../../_lib/edgeCache.js';
import { setEdgeVersion } from '../../_lib/edgeVersion.js';

const PUBLISH_CACHE_NAMESPACE = 'public';
const PUBLISH_CACHE_KEY = 'contents_v1';
const PUBLISH_CACHE_TTL_SECONDS = 86400;
const PUBLISH_ROW_LIMIT = 100;

function createEmptyItemsBucket() {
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

function toPublicContentItem(row) {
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

  if (!env?.DB) {
    return jsonResponse(
      { error: 'Layanan basis data Cloudflare D1 (env.DB) tidak tersedia.', code: 'D1_UNAVAILABLE' },
      { status: 503, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  const d1 = createD1Tracker(env.DB);

  try {
    const contentResult = await d1
      .prepare(
        `SELECT id, content_type, slug, track_code, title, summary, body, image_url, status, row_version, updated_at
         FROM public_contents
         WHERE status = 'terbit'
         ORDER BY updated_at DESC
         LIMIT ${PUBLISH_ROW_LIMIT}`
      )
      .all();

    const rows = Array.isArray(contentResult?.results) ? contentResult.results : [];
    const items = createEmptyItemsBucket();

    for (const row of rows) {
      if (row && Object.prototype.hasOwnProperty.call(items, row.content_type)) {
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
      return jsonResponse(
        { error: 'Baris ringkasan global belum tersedia untuk publikasi.' },
        { status: 500, d1Metrics: d1 }
      );
    }

    const snapshot = {
      published: true,
      publish_version: nextVersion,
      published_at: now,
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

    return jsonResponse(
      {
        publish_version: nextVersion,
        published_at: now,
        counts,
        cache_key: `${PUBLISH_CACHE_NAMESPACE}:${PUBLISH_CACHE_KEY}`,
      },
      { status: 200, d1Metrics: d1 }
    );
  } catch {
    return jsonResponse(
      { error: 'Gagal mempublikasikan konten ke website.' },
      { status: 500, d1Metrics: d1 }
    );
  }
}
