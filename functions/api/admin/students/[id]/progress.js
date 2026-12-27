/**
 * GET /api/admin/students/[id]/progress
 *   Membaca seluruh 5 pilar progres siswa termasuk `pembayaran` dan flag `has_parent_pin`
 *   (tidak pernah mengembalikan `parent_pin_hash`).
 *
 * PUT /api/admin/students/[id]/progress
 *   Column-scoped update milik Admin (HANYA `pembayaran_json` dan/atau `alumni_tasks_json`).
 *   TIDAK PERNAH menimpa `absensi_json`, `materi_json`, `tugas_tes_json`, `mentor_note`,
 *   atau `parent_pin_hash`. Menggunakan UPSERT + RETURNING (1 Write, 0 Read pasca-simpan)
 *   dan memperbarui Penanda Versi Edge (`progress:ver:<student_id>`).
 */

import { AuthError, DbUnavailableError, jsonResponse, requireAuth, requireDb } from '../../../../_lib/auth.js';
import { createD1Tracker } from '../../../../_lib/d1Metrics.js';
import {
  buildProgressPayloadForRole,
  setProgressEdgeVersion,
} from '../../../../_lib/progressHelper.js';
import {
  DEFAULT_PEMBAYARAN,
  validateAlumniTasksList,
  validatePembayaran,
} from '../../../../../src/lib/progressSchema.js';

export async function onRequestGet({ request, env, params }) {
  let db = null;
  try {
    await requireAuth(request, env, ['admin']);
    const studentId = typeof params?.id === 'string' ? params.id.trim() : '';
    if (!studentId) {
      return jsonResponse(
        { error: 'ID siswa wajib diisi.' },
        { status: 400, d1Metrics: { reads: 0, writes: 0 } }
      );
    }

    db = createD1Tracker(requireDb(env));
    const row = await db
      .prepare(
        `SELECT u.id, u.display_name, u.is_active,
                p.pembayaran_json, p.absensi_json, p.materi_json,
                p.tugas_tes_json, p.alumni_tasks_json, p.mentor_note,
                CASE WHEN p.parent_pin_hash IS NOT NULL AND length(trim(p.parent_pin_hash)) > 0 THEN 1 ELSE 0 END AS has_pin_flag,
                p.row_version, p.updated_at, p.updated_by
         FROM users u
         LEFT JOIN student_progress p ON p.student_id = u.id
         WHERE u.id = ? AND u.role = 'siswa'
         LIMIT 1`
      )
      .bind(studentId)
      .first();

    if (!row) {
      return jsonResponse(
        { error: 'Data siswa tidak ditemukan.' },
        { status: 404, d1Metrics: db }
      );
    }

    const payload = buildProgressPayloadForRole(
      { id: row.id, display_name: row.display_name, is_active: row.is_active },
      { ...row, parent_pin_hash: Number(row.has_pin_flag) === 1 ? 'set' : null },
      'admin'
    );

    return jsonResponse(
      { progress: payload },
      { status: 200, d1Metrics: db }
    );
  } catch (err) {
    if (err instanceof AuthError) return err.toResponse();
    if (err instanceof DbUnavailableError) return err.toResponse();
    return jsonResponse(
      { error: 'Gagal memuat data progres siswa.' },
      { status: 500, d1Metrics: db ?? { reads: 0, writes: 0 } }
    );
  }
}

export async function onRequestPut({ request, env, params }) {
  let db = null;
  try {
    const auth = await requireAuth(request, env, ['admin']);
    const studentId = typeof params?.id === 'string' ? params.id.trim() : '';
    if (!studentId) {
      return jsonResponse(
        { error: 'ID siswa wajib diisi.' },
        { status: 400, d1Metrics: { reads: 0, writes: 0 } }
      );
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return jsonResponse(
        { error: 'Format payload JSON tidak valid.' },
        { status: 400, d1Metrics: { reads: 0, writes: 0 } }
      );
    }

    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return jsonResponse(
        { error: 'Payload pembaruan progres harus berupa objek.' },
        { status: 400, d1Metrics: { reads: 0, writes: 0 } }
      );
    }

    const hasPembayaran = Object.prototype.hasOwnProperty.call(body, 'pembayaran');
    const hasAlumniTasks = Object.prototype.hasOwnProperty.call(body, 'alumni_tasks');

    if (!hasPembayaran && !hasAlumniTasks) {
      return jsonResponse(
        { error: 'Tidak ada perubahan kolom Admin (pembayaran / alumni_tasks) untuk disimpan.' },
        { status: 400, d1Metrics: { reads: 0, writes: 0 } }
      );
    }

    let validPembayaran = null;
    if (hasPembayaran) {
      const check = validatePembayaran(body.pembayaran);
      if (!check.ok) {
        return jsonResponse(
          { error: check.error },
          { status: 400, d1Metrics: { reads: 0, writes: 0 } }
        );
      }
      validPembayaran = check.value;
    }

    let validAlumniTasks = null;
    if (hasAlumniTasks) {
      const check = validateAlumniTasksList(body.alumni_tasks);
      if (!check.ok) {
        return jsonResponse(
          { error: check.error },
          { status: 400, d1Metrics: { reads: 0, writes: 0 } }
        );
      }
      validAlumniTasks = check.value;
    }

    db = createD1Tracker(requireDb(env));

    // Verifikasi siswa eksis (1 Read by Primary Key)
    const student = await db
      .prepare("SELECT id, display_name, is_active FROM users WHERE id = ? AND role = 'siswa' LIMIT 1")
      .bind(studentId)
      .first();

    if (!student) {
      return jsonResponse(
        { error: 'Data siswa tidak ditemukan.' },
        { status: 404, d1Metrics: db }
      );
    }

    const now = new Date().toISOString();
    const updatedBy = `admin:${auth.userId}`;
    const insertPembayaranJson = JSON.stringify(validPembayaran ?? DEFAULT_PEMBAYARAN);
    const insertAlumniJson = JSON.stringify(validAlumniTasks ?? []);

    // Column-scoped UPSERT: HANYA update pembayaran_json dan/atau alumni_tasks_json.
    // Kolom akademik milik Instruktur & parent_pin_hash TIDAK PERNAH ditimpa.
    const updateClauses = [];
    const bindValues = [studentId, insertPembayaranJson, insertAlumniJson, now, updatedBy];

    if (hasPembayaran) {
      updateClauses.push('pembayaran_json = excluded.pembayaran_json');
    }
    if (hasAlumniTasks) {
      updateClauses.push('alumni_tasks_json = excluded.alumni_tasks_json');
    }
    updateClauses.push('row_version = student_progress.row_version + 1');
    updateClauses.push('updated_at = excluded.updated_at');
    updateClauses.push('updated_by = excluded.updated_by');

    const sql = `
      INSERT INTO student_progress (
        student_id, pembayaran_json, alumni_tasks_json, row_version, updated_at, updated_by
      ) VALUES (?, ?, ?, 1, ?, ?)
      ON CONFLICT(student_id) DO UPDATE SET
        ${updateClauses.join(', ')}
      RETURNING student_id, pembayaran_json, absensi_json, materi_json,
                tugas_tes_json, alumni_tasks_json, mentor_note,
                CASE WHEN parent_pin_hash IS NOT NULL AND length(trim(parent_pin_hash)) > 0 THEN 1 ELSE 0 END AS has_pin_flag,
                row_version, updated_at, updated_by
    `;

    const savedRow = await db.prepare(sql).bind(...bindValues).first();
    const payload = buildProgressPayloadForRole(
      student,
      { ...savedRow, parent_pin_hash: Number(savedRow?.has_pin_flag) === 1 ? 'set' : null },
      'admin'
    );

    // Perbarui Penanda Versi Edge (0 Read pasca-simpan; data terbaru langsung dikembalikan)
    await setProgressEdgeVersion(studentId, payload.row_version);

    return jsonResponse(
      { progress: payload },
      { status: 200, d1Metrics: db }
    );
  } catch (err) {
    if (err instanceof AuthError) return err.toResponse();
    if (err instanceof DbUnavailableError) return err.toResponse();
    return jsonResponse(
      { error: 'Gagal menyimpan progres pembayaran/alumni siswa.' },
      { status: 500, d1Metrics: db ?? { reads: 0, writes: 0 } }
    );
  }
}
