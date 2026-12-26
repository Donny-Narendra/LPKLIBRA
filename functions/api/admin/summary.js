/**
 * GET /api/admin/summary
 * Beranda Admin 1-Read D1: membaca TEPAT 1 baris singleton dari global_summary.
 * Dilarang menjalankan COUNT(*) massal pada users, classes, atau certificates.
 */

import { AuthError, jsonResponse, requireAuth } from '../../_lib/auth.js';
import { createD1Tracker } from '../../_lib/d1Metrics.js';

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
        `SELECT key, active_students_count, active_classes_count, issued_certs_count, public_publish_version, updated_at
         FROM global_summary
         WHERE key = 'singleton'
         LIMIT 1`
      )
      .first();

    const summary = row || {
      key: 'singleton',
      active_students_count: 0,
      active_classes_count: 0,
      issued_certs_count: 0,
      public_publish_version: 1,
      updated_at: null,
    };

    return jsonResponse({ summary }, { status: 200, d1Metrics: d1 });
  } catch {
    return jsonResponse(
      { error: 'Gagal memuat ringkasan dasbor admin.' },
      { status: 500, d1Metrics: d1 }
    );
  }
}
