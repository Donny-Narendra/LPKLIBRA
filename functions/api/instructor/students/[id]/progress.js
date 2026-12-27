/**
 * GET /api/instructor/students/[id]/progress
 *   Membaca 4 pilar akademik + catatan mentor siswa yang berada di kelas AKTIF milik Instruktur.
 *   Isolasi ketat: query SQL TIDAK mengambil `pembayaran_json` maupun `parent_pin_hash`.
 *
 * PUT /api/instructor/students/[id]/progress
 *   Column-scoped update milik Instruktur (HANYA `absensi_json`, `materi_json`, `tugas_tes_json`,
 *   `alumni_tasks_json`, dan `mentor_note`). TIDAK PERNAH menyentuh `pembayaran_json` atau `parent_pin_hash`.
 *   Mendukung optimistic concurrency (`expected_row_version`) -> HTTP 409 jika baru diubah instruktur lain.
 *   1 Write D1 + 0 Read pasca-simpan + pembaruan Penanda Versi Edge (`progress:ver:<student_id>`).
 */

import { AuthError, DbUnavailableError, jsonResponse, requireAuth, requireDb } from '../../../../_lib/auth.js';
import { createD1Tracker } from '../../../../_lib/d1Metrics.js';
import {
  buildProgressPayloadForRole,
  setProgressEdgeVersion,
} from '../../../../_lib/progressHelper.js';
import {
  validateAbsensiList,
  validateAlumniTasksList,
  validateMateriList,
  validateTugasTesList,
} from '../../../../../src/lib/progressSchema.js';

async function verifyInstructorOwnsActiveStudent(db, instructorId, studentId) {
  return db
    .prepare(
      `SELECT u.id, u.display_name, u.is_active
       FROM enrollments_reports er
       INNER JOIN classes c ON c.id = er.class_id
       INNER JOIN users u ON u.id = er.student_id
       WHERE er.student_id = ? AND c.instructor_id = ? AND c.status = 'aktif'
       LIMIT 1`
    )
    .bind(studentId, instructorId)
    .first();
}

export async function onRequestGet({ request, env, params }) {
  let db = null;
  try {
    const auth = await requireAuth(request, env, ['instruktur']);
    const studentId = typeof params?.id === 'string' ? params.id.trim() : '';
    if (!studentId) {
      return jsonResponse(
        { error: 'ID siswa wajib diisi.' },
        { status: 400, d1Metrics: { reads: 0, writes: 0 } }
      );
    }

    db = createD1Tracker(requireDb(env));
    const student = await verifyInstructorOwnsActiveStudent(db, auth.userId, studentId);
    if (!student) {
      return jsonResponse(
        { error: 'Anda hanya dapat mengakses progres siswa pada kelas aktif yang Anda ampu.' },
        { status: 403, d1Metrics: db }
      );
    }

    // Isolasi ketat: query SQL TIDAK mengambil pembayaran_json maupun parent_pin_hash.
    const row = await db
      .prepare(
        `SELECT student_id, absensi_json, materi_json, tugas_tes_json,
                alumni_tasks_json, mentor_note, row_version, updated_at, updated_by
         FROM student_progress
         WHERE student_id = ?
         LIMIT 1`
      )
      .bind(studentId)
      .first();

    const payload = buildProgressPayloadForRole(student, row, 'instruktur');

    return jsonResponse(
      { progress: payload },
      { status: 200, d1Metrics: db }
    );
  } catch (err) {
    if (err instanceof AuthError) return err.toResponse();
    if (err instanceof DbUnavailableError) return err.toResponse();
    return jsonResponse(
      { error: 'Gagal memuat progres akademik siswa.' },
      { status: 500, d1Metrics: db ?? { reads: 0, writes: 0 } }
    );
  }
}

export async function onRequestPut({ request, env, params }) {
  let db = null;
  try {
    const auth = await requireAuth(request, env, ['instruktur']);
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

    const hasAbsensi = Object.prototype.hasOwnProperty.call(body, 'absensi');
    const hasMateri = Object.prototype.hasOwnProperty.call(body, 'materi');
    const hasTugasTes = Object.prototype.hasOwnProperty.call(body, 'tugas_tes');
    const hasAlumniTasks = Object.prototype.hasOwnProperty.call(body, 'alumni_tasks');
    const hasMentorNote = Object.prototype.hasOwnProperty.call(body, 'mentor_note');

    if (!hasAbsensi && !hasMateri && !hasTugasTes && !hasAlumniTasks && !hasMentorNote) {
      return jsonResponse(
        { error: 'Tidak ada perubahan kolom akademik untuk disimpan.' },
        { status: 400, d1Metrics: { reads: 0, writes: 0 } }
      );
    }

    let validAbsensi = null;
    if (hasAbsensi) {
      const check = validateAbsensiList(body.absensi);
      if (!check.ok) {
        return jsonResponse({ error: check.error }, { status: 400, d1Metrics: { reads: 0, writes: 0 } });
      }
      validAbsensi = check.value;
    }

    let validMateri = null;
    if (hasMateri) {
      const check = validateMateriList(body.materi);
      if (!check.ok) {
        return jsonResponse({ error: check.error }, { status: 400, d1Metrics: { reads: 0, writes: 0 } });
      }
      validMateri = check.value;
    }

    let validTugasTes = null;
    if (hasTugasTes) {
      const check = validateTugasTesList(body.tugas_tes);
      if (!check.ok) {
        return jsonResponse({ error: check.error }, { status: 400, d1Metrics: { reads: 0, writes: 0 } });
      }
      validTugasTes = check.value;
    }

    let validAlumniTasks = null;
    if (hasAlumniTasks) {
      const check = validateAlumniTasksList(body.alumni_tasks);
      if (!check.ok) {
        return jsonResponse({ error: check.error }, { status: 400, d1Metrics: { reads: 0, writes: 0 } });
      }
      validAlumniTasks = check.value;
    }

    let validMentorNote = '';
    if (hasMentorNote) {
      if (typeof body.mentor_note !== 'string') {
        return jsonResponse(
          { error: 'Catatan mentor harus berupa teks.' },
          { status: 400, d1Metrics: { reads: 0, writes: 0 } }
        );
      }
      validMentorNote = body.mentor_note.trim().slice(0, 1000);
    }

    const expectedRowVersion =
      Number.isInteger(body.expected_row_version) && body.expected_row_version > 0
        ? body.expected_row_version
        : null;

    db = createD1Tracker(requireDb(env));
    const student = await verifyInstructorOwnsActiveStudent(db, auth.userId, studentId);
    if (!student) {
      return jsonResponse(
        { error: 'Anda hanya dapat memperbarui progres siswa pada kelas aktif yang Anda ampu.' },
        { status: 403, d1Metrics: db }
      );
    }

    const now = new Date().toISOString();
    const updatedBy = `instruktur:${auth.userId}`;

    const insertAbsensiJson = JSON.stringify(validAbsensi ?? []);
    const insertMateriJson = JSON.stringify(validMateri ?? []);
    const insertTugasJson = JSON.stringify(validTugasTes ?? []);
    const insertAlumniJson = JSON.stringify(validAlumniTasks ?? []);

    // Column-scoped UPSERT: HANYA update kolom akademik yang dikirim + mentor_note.
    // pembayaran_json dan parent_pin_hash TIDAK PERNAH disentuh.
    const updateClauses = [];
    if (hasAbsensi) updateClauses.push('absensi_json = excluded.absensi_json');
    if (hasMateri) updateClauses.push('materi_json = excluded.materi_json');
    if (hasTugasTes) updateClauses.push('tugas_tes_json = excluded.tugas_tes_json');
    if (hasAlumniTasks) updateClauses.push('alumni_tasks_json = excluded.alumni_tasks_json');
    if (hasMentorNote) updateClauses.push('mentor_note = excluded.mentor_note');
    updateClauses.push('row_version = student_progress.row_version + 1');
    updateClauses.push('updated_at = excluded.updated_at');
    updateClauses.push('updated_by = excluded.updated_by');

    const bindValues = [
      studentId,
      insertAbsensiJson,
      insertMateriJson,
      insertTugasJson,
      insertAlumniJson,
      validMentorNote,
      now,
      updatedBy,
    ];

    let whereClause = '';
    if (expectedRowVersion !== null) {
      // Optimistic concurrency domain akademik: tolak (409) jika baru diubah instruktur lain,
      // tetapi tetap izinkan jika versi naik karena Admin memperbarui pembayaran_json.
      whereClause = "WHERE student_progress.row_version = ? OR student_progress.updated_by LIKE 'admin:%'";
      bindValues.push(expectedRowVersion);
    }

    const sql = `
      INSERT INTO student_progress (
        student_id, absensi_json, materi_json, tugas_tes_json,
        alumni_tasks_json, mentor_note, row_version, updated_at, updated_by
      ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
      ON CONFLICT(student_id) DO UPDATE SET
        ${updateClauses.join(', ')}
      ${whereClause}
      RETURNING student_id, absensi_json, materi_json, tugas_tes_json,
                alumni_tasks_json, mentor_note, row_version, updated_at, updated_by
    `;

    const savedRow = await db.prepare(sql).bind(...bindValues).first();
    if (!savedRow) {
      return jsonResponse(
        {
          error: 'Progres akademik siswa baru saja diubah oleh instruktur lain. Muat ulang data terbaru sebelum menyimpan.',
          code: 'VERSION_CONFLICT',
        },
        { status: 409, d1Metrics: db }
      );
    }

    const payload = buildProgressPayloadForRole(student, savedRow, 'instruktur');
    await setProgressEdgeVersion(studentId, payload.row_version);

    return jsonResponse(
      { progress: payload },
      { status: 200, d1Metrics: db }
    );
  } catch (err) {
    if (err instanceof AuthError) return err.toResponse();
    if (err instanceof DbUnavailableError) return err.toResponse();
    return jsonResponse(
      { error: 'Gagal menyimpan progres akademik siswa.' },
      { status: 500, d1Metrics: db ?? { reads: 0, writes: 0 } }
    );
  }
}
