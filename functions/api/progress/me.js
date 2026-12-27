/**
 * GET /api/progress/me
 * Endpoint baca progres 4 pilar akademik khusus Siswa (TANPA pembayaran_json & TANPA parent_pin_hash).
 * - Verifikasi JWT stateless `lpk_session` role `siswa` (0 Read D1).
 * - Cek Penanda Versi Edge (`progress:ver:<student_id>`): jika versi klien sama -> unchanged (0 Read D1).
 * - Cek Edge Cache kamar `student` (`progress:data:student:<student_id>:v<row_version>`): jika HIT -> 0 Read D1.
 * - Jika MISS -> baca TEPAT 1 baris dari `student_progress` by Primary Key (kolom pembayaran_json dibuang di level SQL).
 */

import { AuthError, DbUnavailableError, jsonResponse, requireAuth, requireDb } from '../../_lib/auth.js';
import { createD1Tracker } from '../../_lib/d1Metrics.js';
import {
  buildProgressPayloadForRole,
  getProgressEdgeVersion,
  getProgressRoleEdgeCache,
  putProgressRoleEdgeCache,
  setProgressEdgeVersion,
} from '../../_lib/progressHelper.js';

function parseSinceVersion(request) {
  const url = new URL(request.url);
  const raw = url.searchParams.get('since_version');
  if (raw !== null && raw.trim() !== '') {
    const parsed = Number.parseInt(raw.trim(), 10);
    if (Number.isSafeInteger(parsed) && parsed >= 0) {
      return parsed;
    }
  }
  const inm = request.headers.get('If-None-Match');
  if (inm) {
    const match = inm.match(/v(\d+)/i);
    if (match) {
      const parsed = Number.parseInt(match[1], 10);
      if (Number.isSafeInteger(parsed) && parsed >= 0) {
        return parsed;
      }
    }
  }
  return null;
}

export async function onRequestGet({ request, env }) {
  let db = null;

  try {
    const auth = await requireAuth(request, env, ['siswa']);
    const studentId = auth.userId;
    const sinceVersion = parseSinceVersion(request);

    const edgeVer = await getProgressEdgeVersion(studentId);
    if (
      sinceVersion !== null &&
      edgeVer.version !== null &&
      sinceVersion === edgeVer.version
    ) {
      return jsonResponse(
        {
          unchanged: true,
          row_version: edgeVer.version,
          source: 'edge_version',
        },
        {
          status: 200,
          headers: { ETag: `"v${edgeVer.version}"` },
          d1Metrics: { reads: 0, writes: 0 },
        }
      );
    }

    if (edgeVer.version !== null) {
      const cached = await getProgressRoleEdgeCache('student', studentId, edgeVer.version);
      if (cached && cached.data) {
        return jsonResponse(
          {
            unchanged: false,
            source: 'edge_cache',
            progress: cached.data,
          },
          {
            status: 200,
            headers: { ETag: `"v${edgeVer.version}"` },
            d1Metrics: { reads: 0, writes: 0 },
          }
        );
      }
    }

    db = createD1Tracker(requireDb(env));
    // Isolasi ketat: query SQL TIDAK mengambil pembayaran_json maupun parent_pin_hash.
    const row = await db
      .prepare(
        `SELECT student_id, absensi_json, materi_json,
                tugas_tes_json, alumni_tasks_json, mentor_note,
                row_version, updated_at, updated_by
         FROM student_progress
         WHERE student_id = ?
         LIMIT 1`
      )
      .bind(studentId)
      .first();

    const payload = buildProgressPayloadForRole(
      {
        id: studentId,
        display_name: auth.displayName,
        is_active: 1,
      },
      row,
      'siswa'
    );

    const rowVersion = Number(payload.row_version || 0);
    await setProgressEdgeVersion(studentId, rowVersion);
    await putProgressRoleEdgeCache('student', studentId, rowVersion, payload);

    return jsonResponse(
      {
        unchanged: false,
        source: 'd1',
        progress: payload,
      },
      {
        status: 200,
        headers: { ETag: `"v${rowVersion}"` },
        d1Metrics: db,
      }
    );
  } catch (err) {
    if (err instanceof AuthError) {
      return err.toResponse();
    }
    if (err instanceof DbUnavailableError) {
      return err.toResponse();
    }
    return jsonResponse(
      { error: 'Terjadi kesalahan saat mengambil progres belajar.' },
      { status: 500, d1Metrics: db ?? { reads: 0, writes: 0 } }
    );
  }
}
