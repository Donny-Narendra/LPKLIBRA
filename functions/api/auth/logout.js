/**
 * POST /api/auth/logout
 * Menghapus cookie sesi HttpOnly `lpk_session` (0 Read D1, 0 Write D1).
 */

import { jsonResponse } from '../../_lib/auth.js';
import { buildClearSessionCookie, isSecureRequest } from '../../_lib/jwt.js';

export async function onRequestPost({ request }) {
  const cookie = buildClearSessionCookie({
    isSecure: isSecureRequest(request),
  });

  return jsonResponse(
    { ok: true },
    {
      status: 200,
      headers: { 'Set-Cookie': cookie },
      d1Metrics: { reads: 0, writes: 0 },
    }
  );
}
