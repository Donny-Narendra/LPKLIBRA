/**
 * GET /api/auth/me
 * Verifikasi sesi stateless dari cookie HttpOnly (0 Read D1, 0 Write D1).
 */

import { AuthError, jsonResponse, requireAuth } from '../../_lib/auth.js';

export async function onRequestGet({ request, env }) {
  try {
    const auth = await requireAuth(request, env);
    return jsonResponse(
      {
        user: {
          id: auth.userId,
          login_id: auth.loginId,
          role: auth.role,
          display_name: auth.displayName,
          lab: auth.lab,
        },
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
      { error: 'Terjadi kesalahan saat memverifikasi sesi.' },
      { status: 500, d1Metrics: { reads: 0, writes: 0 } }
    );
  }
}
