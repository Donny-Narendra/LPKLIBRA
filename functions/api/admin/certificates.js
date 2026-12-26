/**
 * GET /api/admin/certificates
 * Pencarian eksak nomor sertifikat via indeks unik idx_certificates_cert_number (1 Read)
 * atau daftar terpaginasi keras maksimal 20 baris per halaman.
 */

import { AuthError, jsonResponse, requireAuth } from '../../_lib/auth.js';
import { createD1Tracker } from '../../_lib/d1Metrics.js';

const MAX_LIMIT = 20;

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
      { error: 'Layanan basis data belum tersedia.' },
      { status: 500, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  const url = new URL(request.url);
  const certNumber = (url.searchParams.get('cert_number') || '').trim();
  const page = parsePage(url.searchParams.get('page'));
  const limit = clampLimit(url.searchParams.get('limit'));
  const offset = (page - 1) * limit;

  const d1 = createD1Tracker(env.DB);

  try {
    if (certNumber.length > 0) {
      const row = await d1
        .prepare(
          `SELECT id, cert_number, student_id, graduate_name, program_snapshot_json, issued_at, status, row_version, updated_at
           FROM certificates
           WHERE cert_number = ?
           LIMIT 1`
        )
        .bind(certNumber)
        .first();

      return jsonResponse(
        {
          certificates: row ? [row] : [],
          page: 1,
          limit,
        },
        { status: 200, d1Metrics: d1 }
      );
    }

    const result = await d1
      .prepare(
        `SELECT id, cert_number, student_id, graduate_name, program_snapshot_json, issued_at, status, row_version, updated_at
         FROM certificates
         ORDER BY issued_at DESC
         LIMIT ? OFFSET ?`
      )
      .bind(limit, offset)
      .all();

    const certificates = Array.isArray(result?.results) ? result.results : [];

    return jsonResponse(
      {
        certificates,
        page,
        limit,
      },
      { status: 200, d1Metrics: d1 }
    );
  } catch {
    return jsonResponse(
      { error: 'Gagal memuat data sertifikat.' },
      { status: 500, d1Metrics: d1 }
    );
  }
}
