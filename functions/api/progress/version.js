/**
 * GET /api/progress/version
 * Cek ringan Penanda Versi Edge (`progress:ver:<student_id>`) — 0 Read D1, 0 Write D1.
 * Mendukung sesi Orang Tua (`libra_parent_session`) maupun Siswa (`lpk_session`).
 * Gunakan query `?scope=parent` atau `?scope=student` bila keduanya aktif di browser yang sama.
 */

import { AuthError, jsonResponse, requireAuth } from '../../_lib/auth.js';
import {
  getProgressEdgeVersion,
  requireParentAuth,
} from '../../_lib/progressHelper.js';

function parseOptionalVersion(raw) {
  if (raw === null || raw === undefined || String(raw).trim() === '') {
    return null;
  }
  const num = Number.parseInt(String(raw).trim(), 10);
  return Number.isSafeInteger(num) && num >= 0 ? num : null;
}

export async function onRequestGet({ request, env }) {
  try {
    const url = new URL(request.url);
    const scope = (url.searchParams.get('scope') || '').trim().toLowerCase();
    const clientVersion = parseOptionalVersion(url.searchParams.get('client_version'));

    let studentId = null;
    let resolvedScope = null;

    if (scope === 'parent') {
      const parentAuth = await requireParentAuth(request, env);
      studentId = parentAuth.studentId;
      resolvedScope = 'parent';
    } else if (scope === 'student') {
      const studentAuth = await requireAuth(request, env, ['siswa']);
      studentId = studentAuth.userId;
      resolvedScope = 'student';
    } else {
      // Coba orang tua dulu jika tidak ada scope eksplisit, lalu siswa
      try {
        const parentAuth = await requireParentAuth(request, env);
        studentId = parentAuth.studentId;
        resolvedScope = 'parent';
      } catch {
        const studentAuth = await requireAuth(request, env, ['siswa']);
        studentId = studentAuth.userId;
        resolvedScope = 'student';
      }
    }

    const edgeVer = await getProgressEdgeVersion(studentId);
    const unchanged =
      clientVersion !== null &&
      edgeVer.version !== null &&
      clientVersion === edgeVer.version;

    return jsonResponse(
      {
        scope: resolvedScope,
        student_id: studentId,
        row_version: edgeVer.version,
        updated_at: edgeVer.updated_at,
        source: edgeVer.source,
        unchanged,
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
      { error: 'Gagal memeriksa versi progres siswa.' },
      { status: 500, d1Metrics: { reads: 0, writes: 0 } }
    );
  }
}
