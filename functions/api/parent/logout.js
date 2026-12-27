/**
 * POST /api/parent/logout
 * Menghapus cookie sesi khusus Orang Tua (`libra_parent_session`) — 0 Read D1, 0 Write D1.
 */

import { jsonResponse } from '../../_lib/auth.js';
import {
  buildClearParentSessionCookie,
  isSecureRequest,
} from '../../_lib/progressHelper.js';

export async function onRequestPost({ request }) {
  const clearCookie = buildClearParentSessionCookie({
    isSecure: isSecureRequest(request),
  });

  return jsonResponse(
    { ok: true },
    {
      status: 200,
      headers: { 'Set-Cookie': clearCookie },
      d1Metrics: { reads: 0, writes: 0 },
    }
  );
}
