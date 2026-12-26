/**
 * GET /api/version
 * Membaca Penanda Versi Cloudflare Edge (0 Read D1, 0 Write D1).
 * Scope dikunci ketat berdasarkan role & user_id dari JWT terverifikasi — bukan query param.
 */

import { AuthError, jsonResponse, requireAuth } from '../_lib/auth.js';
import { getEdgeVersion } from '../_lib/edgeVersion.js';

function resolveVersionScope(auth) {
  switch (auth.role) {
    case 'siswa':
      return { scopeType: 'student', scopeId: auth.userId };
    case 'instruktur':
      return { scopeType: 'instructor', scopeId: auth.userId };
    case 'admin':
      return { scopeType: 'admin', scopeId: 'global' };
    default:
      throw new AuthError(403, 'Peran pengguna tidak dikenali.');
  }
}

export async function onRequestGet({ request, env }) {
  try {
    const auth = await requireAuth(request, env, ['siswa', 'instruktur', 'admin']);
    const { scopeType, scopeId } = resolveVersionScope(auth);
    const { version, updated_at, source } = await getEdgeVersion(scopeType, scopeId);

    return jsonResponse(
      {
        scope: `${scopeType}:${scopeId}`,
        version,
        updated_at,
        source,
      },
      {
        status: 200,
        d1Metrics: { reads: 0, writes: 0 },
      }
    );
  } catch (err) {
    if (err instanceof AuthError) {
      return err.toResponse();
    }
    return jsonResponse(
      { error: 'Terjadi kesalahan saat membaca penanda versi.' },
      { status: 500, d1Metrics: { reads: 0, writes: 0 } }
    );
  }
}
