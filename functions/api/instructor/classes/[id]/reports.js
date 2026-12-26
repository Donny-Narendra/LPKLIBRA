/**
 * PATCH /api/instructor/classes/:id/reports
 * Batch Dirty Save raport siswa (maks. 8 baris per kelas).
 * - Short-circuit 0 Read & 0 Write jika dirty_rows kosong.
 * - RBAC ketat: hanya peran `instruktur` pemilik kelas.
 * - Server-side diff canonicalization: hanya tulis baris yang benar-benar berubah via DB.batch().
 * - Menaikkan Penanda Versi Edge siswa terdampak + instruktur, dan mengembalikan baris terbaru (0 Read pasca-simpan).
 */

import { AuthError, DbUnavailableError, jsonResponse, requireAuth, requireDb } from '../../../../_lib/auth.js';
import { createD1Tracker } from '../../../../_lib/d1Metrics.js';
import { bumpEdgeVersion, getEdgeVersion } from '../../../../_lib/edgeVersion.js';

const MAX_DIRTY_ROWS = 8;
const MAX_REPORT_JSON_LENGTH = 16384;
const ALLOWED_COMPLETION_STATUSES = new Set(['berjalan', 'lulus', 'belum_lulus']);

function sortJsonValue(value) {
  if (Array.isArray(value)) {
    return value.map(sortJsonValue);
  }
  if (value !== null && typeof value === 'object') {
    const sorted = {};
    for (const key of Object.keys(value).sort()) {
      sorted[key] = sortJsonValue(value[key]);
    }
    return sorted;
  }
  return value;
}

function canonicalizeIncomingReportJson(rawValue) {
  let parsed;
  if (typeof rawValue === 'string') {
    if (rawValue.length > MAX_REPORT_JSON_LENGTH) {
      return { valid: false, error: 'Ukuran report_json melebihi batas maksimal.' };
    }
    try {
      parsed = JSON.parse(rawValue);
    } catch {
      return { valid: false, error: 'Format report_json harus berupa string JSON yang valid.' };
    }
  } else if (rawValue !== null && typeof rawValue === 'object' && !Array.isArray(rawValue)) {
    parsed = rawValue;
  } else {
    return { valid: false, error: 'Field report_json harus berupa objek JSON.' };
  }

  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { valid: false, error: 'Isi report_json harus berupa objek JSON.' };
  }

  const serialized = JSON.stringify(sortJsonValue(parsed));
  if (serialized.length > MAX_REPORT_JSON_LENGTH) {
    return { valid: false, error: 'Ukuran report_json melebihi batas maksimal.' };
  }

  return { valid: true, value: serialized };
}

function canonicalizeExistingReportJson(rawValue) {
  if (typeof rawValue !== 'string' || rawValue.trim() === '') {
    return '{}';
  }
  try {
    const parsed = JSON.parse(rawValue);
    return JSON.stringify(sortJsonValue(parsed));
  } catch {
    return rawValue;
  }
}

export async function onRequestPatch({ request, env, params }) {
  let db = null;

  try {
    const auth = await requireAuth(request, env, ['instruktur']);
    const classId = typeof params?.id === 'string' ? params.id.trim() : '';

    if (!classId) {
      return jsonResponse(
        { error: 'ID kelas wajib diisi.' },
        { status: 400, d1Metrics: { reads: 0, writes: 0 } }
      );
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return jsonResponse(
        { error: 'Body permintaan harus berupa JSON yang valid.' },
        { status: 400, d1Metrics: { reads: 0, writes: 0 } }
      );
    }

    const dirtyRows = body?.dirty_rows;

    // 0-Write & 0-Read Short-Circuit jika tidak ada baris kotor yang dikirim.
    if (!Array.isArray(dirtyRows) || dirtyRows.length === 0) {
      return jsonResponse(
        { updated: [], writes: 0 },
        { status: 200, d1Metrics: { reads: 0, writes: 0 } }
      );
    }

    if (dirtyRows.length > MAX_DIRTY_ROWS) {
      return jsonResponse(
        { error: `Maksimal ${MAX_DIRTY_ROWS} baris siswa dapat diperbarui per simpan.` },
        { status: 400, d1Metrics: { reads: 0, writes: 0 } }
      );
    }

    const seenIds = new Set();
    const normalizedInputs = [];
    for (const item of dirtyRows) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        return jsonResponse(
          { error: 'Setiap item dirty_rows harus berupa objek.' },
          { status: 400, d1Metrics: { reads: 0, writes: 0 } }
        );
      }

      const id = typeof item.id === 'string' ? item.id.trim() : '';
      if (!id) {
        return jsonResponse(
          { error: 'Setiap item dirty_rows wajib memiliki id.' },
          { status: 400, d1Metrics: { reads: 0, writes: 0 } }
        );
      }

      if (seenIds.has(id)) {
        return jsonResponse(
          { error: `Duplikasi id baris terdeteksi pada payload: ${id}.` },
          { status: 400, d1Metrics: { reads: 0, writes: 0 } }
        );
      }
      seenIds.add(id);

      let completionStatus;
      if (item.completion_status !== undefined) {
        if (
          typeof item.completion_status !== 'string' ||
          !ALLOWED_COMPLETION_STATUSES.has(item.completion_status)
        ) {
          return jsonResponse(
            {
              error:
                "completion_status tidak valid. Gunakan 'berjalan', 'lulus', atau 'belum_lulus'.",
            },
            { status: 400, d1Metrics: { reads: 0, writes: 0 } }
          );
        }
        completionStatus = item.completion_status;
      }

      let reportJson;
      if (item.report_json !== undefined) {
        const parsedReport = canonicalizeIncomingReportJson(item.report_json);
        if (!parsedReport.valid) {
          return jsonResponse(
            { error: parsedReport.error },
            { status: 400, d1Metrics: { reads: 0, writes: 0 } }
          );
        }
        reportJson = parsedReport.value;
      }

      normalizedInputs.push({
        id,
        completion_status: completionStatus,
        report_json: reportJson,
      });
    }

    db = createD1Tracker(requireDb(env));

    const existingClass = await db
      .prepare(
        `SELECT id, instructor_id
         FROM classes
         WHERE id = ?
         LIMIT 1`
      )
      .bind(classId)
      .first();

    if (!existingClass) {
      return jsonResponse(
        { error: 'Kelas tidak ditemukan.' },
        { status: 404, d1Metrics: db }
      );
    }

    if (existingClass.instructor_id !== auth.userId) {
      return jsonResponse(
        { error: 'Anda tidak memiliki izin untuk menyimpan raport kelas instruktur lain.' },
        { status: 403, d1Metrics: db }
      );
    }

    // Ambil baris eksisting via idx_enrollments_class_ver untuk server-side diff safety check.
    const existingRowsResult = await db
      .prepare(
        `SELECT id, class_id, student_id, completion_status, report_json, row_version, updated_at
         FROM enrollments_reports
         WHERE class_id = ?
         ORDER BY row_version ASC`
      )
      .bind(classId)
      .all();

    const existingRows = Array.isArray(existingRowsResult?.results)
      ? existingRowsResult.results
      : [];
    const existingById = new Map(existingRows.map((row) => [row.id, row]));

    for (const input of normalizedInputs) {
      if (!existingById.has(input.id)) {
        return jsonResponse(
          { error: 'Satu atau lebih data kepesertaan siswa tidak ditemukan pada kelas ini.' },
          { status: 404, d1Metrics: db }
        );
      }
    }

    const updatedAt = new Date().toISOString();
    const instructorEdge = await getEdgeVersion('instructor', auth.userId);
    const candidateChanges = [];

    for (const input of normalizedInputs) {
      const current = existingById.get(input.id);
      const nextStatus =
        input.completion_status !== undefined ? input.completion_status : current.completion_status;
      const currentCanonicalReport = canonicalizeExistingReportJson(current.report_json);
      const nextCanonicalReport =
        input.report_json !== undefined ? input.report_json : currentCanonicalReport;

      if (nextStatus === current.completion_status && nextCanonicalReport === currentCanonicalReport) {
        continue;
      }

      candidateChanges.push({
        current,
        nextStatus,
        nextCanonicalReport,
      });
    }

    // Jika setelah server-side diff ternyata tidak ada perubahan, kembalikan 0 Write.
    if (candidateChanges.length === 0) {
      return jsonResponse(
        { updated: [], writes: 0 },
        { status: 200, d1Metrics: db }
      );
    }

    // Baca Edge Version siswa terdampak (0 Read D1) agar row_version baru selalu
    // lebih besar dari versi Edge siswa & instruktur untuk menjaga akurasi delta sync.
    const uniqueStudentIds = Array.from(
      new Set(candidateChanges.map((item) => item.current.student_id).filter(Boolean))
    );
    const studentEdgeEntries = await Promise.all(
      uniqueStudentIds.map(async (studentId) => [studentId, await getEdgeVersion('student', studentId)])
    );
    const studentEdgeMap = new Map(studentEdgeEntries);

    const statements = [];
    const updatedRows = [];

    for (const change of candidateChanges) {
      const { current, nextStatus, nextCanonicalReport } = change;
      const studentEdgeVer = studentEdgeMap.get(current.student_id)?.version ?? 0;
      const nextRowVersion = Math.max(
        (Number(current.row_version) || 0) + 1,
        (instructorEdge.version ?? 0) + 1,
        studentEdgeVer + 1
      );

      statements.push(
        db
          .prepare(
            `UPDATE enrollments_reports
             SET completion_status = ?, report_json = ?, row_version = ?, updated_at = ?
             WHERE id = ? AND class_id = ?`
          )
          .bind(nextStatus, nextCanonicalReport, nextRowVersion, updatedAt, current.id, classId)
      );

      updatedRows.push({
        id: current.id,
        class_id: current.class_id,
        student_id: current.student_id,
        completion_status: nextStatus,
        report_json: nextCanonicalReport,
        row_version: nextRowVersion,
        updated_at: updatedAt,
      });
    }

    await db.batch(statements);

    // Naikkan Edge Version untuk setiap siswa terdampak (deduplikasi per student_id).
    const studentMaxVersions = new Map();
    let maxRowVersion = 0;
    for (const row of updatedRows) {
      if (row.row_version > maxRowVersion) {
        maxRowVersion = row.row_version;
      }
      const prev = studentMaxVersions.get(row.student_id) ?? 0;
      if (row.row_version > prev) {
        studentMaxVersions.set(row.student_id, row.row_version);
      }
    }

    await Promise.all(
      Array.from(studentMaxVersions.entries()).map(([studentId, minVer]) =>
        bumpEdgeVersion('student', studentId, minVer)
      )
    );
    const instructorVersion = await bumpEdgeVersion('instructor', auth.userId, maxRowVersion);

    return jsonResponse(
      {
        updated: updatedRows,
        writes: updatedRows.length,
        instructor_version: instructorVersion,
      },
      { status: 200, d1Metrics: db }
    );
  } catch (err) {
    if (err instanceof AuthError || err instanceof DbUnavailableError) {
      return err.toResponse();
    }
    return jsonResponse(
      { error: 'Terjadi kesalahan saat menyimpan raport kelas.' },
      { status: 500, d1Metrics: db ?? { reads: 0, writes: 0 } }
    );
  }
}
