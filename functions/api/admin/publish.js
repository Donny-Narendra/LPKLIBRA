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
import { publishPublicContentsSnapshot } from '../../_lib/publicSnapshot.js';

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
    const result = await publishPublicContentsSnapshot(d1);

    return jsonResponse(
      {
        publish_version: result.publish_version,
        published_at: result.published_at,
        counts: result.counts,
        cache_key: result.cache_key,
      },
      { status: 200, d1Metrics: d1 }
    );
  } catch (err) {
    if (err?.code === 'GLOBAL_SUMMARY_MISSING') {
      return jsonResponse(
        { error: 'Baris ringkasan global belum tersedia untuk publikasi.' },
        { status: 500, d1Metrics: d1 }
      );
    }
    return jsonResponse(
      { error: 'Gagal mempublikasikan konten ke website.' },
      { status: 500, d1Metrics: d1 }
    );
  }
}
