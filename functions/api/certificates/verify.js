/**
 * GET /api/certificates/verify?cert_number=...
 * Endpoint publik (tanpa login) Cek Keaslian Sertifikat.
 * Memakai indeks unik idx_certificates_cert_number untuk 1 Read D1 pertama (X-Edge-Cache: MISS),
 * lalu menyimpan payload publik ke Cloudflare Edge Cache sehingga pengecekan ulang
 * menghasilkan 0 Read D1 (X-Edge-Cache: HIT).
 */

import { jsonResponse } from '../../_lib/auth.js';
import { createD1Tracker } from '../../_lib/d1Metrics.js';
import { getEdgeJsonCache, putEdgeJsonCache } from '../../_lib/edgeCache.js';

const MAX_CERT_NUMBER_LENGTH = 64;
const VALID_TTL_SECONDS = 86400;
const REVOKED_TTL_SECONDS = 300;

function safeParseJson(raw, fallback) {
  if (typeof raw !== 'string' || raw.length === 0) {
    return fallback;
  }
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function buildCacheControl(status) {
  if (status === 'valid') {
    return 'public, max-age=3600, s-maxage=86400';
  }
  return 'public, max-age=300, s-maxage=300';
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const certNumber = (url.searchParams.get('cert_number') || '').trim().toUpperCase();

  if (!certNumber || certNumber.length > MAX_CERT_NUMBER_LENGTH) {
    return jsonResponse(
      {
        found: false,
        error: 'Nomor sertifikat wajib diisi (maks. 64 karakter).',
      },
      {
        status: 400,
        headers: {
          'Cache-Control': 'no-store',
          'X-Edge-Cache': 'BYPASS',
        },
        d1Metrics: { reads: 0, writes: 0 },
      }
    );
  }

  // Langkah 1: Cek Cloudflare Edge Cache terlebih dahulu (0 Read D1).
  const cached = await getEdgeJsonCache('cert', certNumber);
  if (cached && cached.data) {
    const cachedStatus = cached.data?.certificate?.status || (cached.data?.valid ? 'valid' : 'dicabut');
    return jsonResponse(cached.data, {
      status: 200,
      headers: {
        'Cache-Control': buildCacheControl(cachedStatus),
        'X-Edge-Cache': 'HIT',
      },
      d1Metrics: { reads: 0, writes: 0 },
    });
  }

  if (!env?.DB) {
    return jsonResponse(
      {
        found: false,
        error: 'Layanan basis data Cloudflare D1 (env.DB) tidak tersedia.',
        code: 'D1_UNAVAILABLE',
      },
      {
        status: 503,
        headers: {
          'Cache-Control': 'no-store',
          'X-Edge-Cache': 'MISS',
        },
        d1Metrics: { reads: 0, writes: 0 },
      }
    );
  }

  const d1 = createD1Tracker(env.DB);

  try {
    // Langkah 2: TEPAT 1 Read D1 melalui indeks unik idx_certificates_cert_number.
    const row = await d1
      .prepare(
        `SELECT id, cert_number, graduate_name, program_snapshot_json, issued_at, status
         FROM certificates
         WHERE cert_number = ?
         LIMIT 1`
      )
      .bind(certNumber)
      .first();

    if (!row) {
      return jsonResponse(
        {
          found: false,
          cert_number: certNumber,
          error: 'Nomor sertifikat tidak ditemukan dalam arsip resmi LPK Libra.',
        },
        {
          status: 404,
          headers: {
            'Cache-Control': 'no-store',
            'X-Edge-Cache': 'MISS',
          },
          d1Metrics: d1,
        }
      );
    }

    const snapshot = safeParseJson(row.program_snapshot_json, {});
    const payload = {
      found: true,
      valid: row.status === 'valid',
      certificate: {
        cert_number: row.cert_number,
        graduate_name: row.graduate_name,
        issued_at: row.issued_at,
        status: row.status,
        program: snapshot,
      },
    };

    const ttlSeconds = row.status === 'valid' ? VALID_TTL_SECONDS : REVOKED_TTL_SECONDS;
    await putEdgeJsonCache('cert', certNumber, payload, { ttlSeconds });

    return jsonResponse(payload, {
      status: 200,
      headers: {
        'Cache-Control': buildCacheControl(row.status),
        'X-Edge-Cache': 'MISS',
      },
      d1Metrics: d1,
    });
  } catch {
    return jsonResponse(
      {
        found: false,
        error: 'Gagal memeriksa keaslian sertifikat.',
      },
      {
        status: 500,
        headers: {
          'Cache-Control': 'no-store',
          'X-Edge-Cache': 'MISS',
        },
        d1Metrics: d1,
      }
    );
  }
}
