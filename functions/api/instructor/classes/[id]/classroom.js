/**
 * PATCH /api/instructor/classes/:id/classroom
 * Memperbarui 1 kolom tautan Google Classroom di level kelas.
 * - RBAC ketat: hanya peran `instruktur` dan wajib pemilik `classes.instructor_id === auth.userId`.
 * - Patch-Only Write: 0 Write jika URL sama dengan nilai eksisting.
 * - Saat berubah: 1 Write ke D1, naikkan Penanda Versi Edge instruktur + seluruh siswa kelas tsb,
 *   lalu kembalikan objek kelas terbaru langsung (0 Read pasca-simpan).
 */

import { AuthError, DbUnavailableError, jsonResponse, requireAuth, requireDb } from '../../../../_lib/auth.js';
import { createD1Tracker } from '../../../../_lib/d1Metrics.js';
import { bumpEdgeVersion, getEdgeVersion } from '../../../../_lib/edgeVersion.js';

const MAX_CLASSROOM_URL_LENGTH = 512;

function validateClassroomUrl(rawValue) {
  if (typeof rawValue !== 'string') {
    return { valid: false, error: 'Field classroom_url wajib berupa teks.' };
  }

  const trimmed = rawValue.trim();
  if (trimmed === '') {
    return { valid: true, value: '' };
  }

  if (trimmed.length > MAX_CLASSROOM_URL_LENGTH) {
    return { valid: false, error: 'Tautan Google Classroom terlalu panjang.' };
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Format tautan Google Classroom tidak valid.' };
  }

  if (parsed.protocol !== 'https:' || parsed.hostname.toLowerCase() !== 'classroom.google.com') {
    return {
      valid: false,
      error: 'Tautan harus menggunakan https://classroom.google.com/ atau dikosongkan untuk menghapus.',
    };
  }

  return { valid: true, value: parsed.toString() };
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

    const validation = validateClassroomUrl(body?.classroom_url);
    if (!validation.valid) {
      return jsonResponse(
        { error: validation.error },
        { status: 400, d1Metrics: { reads: 0, writes: 0 } }
      );
    }

    const normalizedUrl = validation.value;
    db = createD1Tracker(requireDb(env));

    const existing = await db
      .prepare(
        `SELECT id, program_id, instructor_id, batch_code, schedule_text, classroom_url, status, row_version, updated_at
         FROM classes
         WHERE id = ?
         LIMIT 1`
      )
      .bind(classId)
      .first();

    if (!existing) {
      return jsonResponse(
        { error: 'Kelas tidak ditemukan.' },
        { status: 404, d1Metrics: db }
      );
    }

    if (existing.instructor_id !== auth.userId) {
      return jsonResponse(
        { error: 'Anda tidak memiliki izin untuk mengubah kelas instruktur lain.' },
        { status: 403, d1Metrics: db }
      );
    }

    // Patch-Only Write: 0 Write bila tidak ada perubahan.
    if (normalizedUrl === (existing.classroom_url ?? '')) {
      return jsonResponse(
        {
          unchanged: true,
          class: existing,
          writes: 0,
        },
        { status: 200, d1Metrics: db }
      );
    }

    // Pastikan row_version kelas selalu lebih besar dari Edge Version instruktur saat ini
    // agar delta sync `row_version > since_version` tidak pernah melewatkan pembaruan kelas.
    const instructorEdge = await getEdgeVersion('instructor', auth.userId);
    const nextRowVersion = Math.max(
      (Number(existing.row_version) || 0) + 1,
      (instructorEdge.version ?? 0) + 1
    );
    const updatedAt = new Date().toISOString();

    const updateResult = await db
      .prepare(
        `UPDATE classes
         SET classroom_url = ?, row_version = ?, updated_at = ?
         WHERE id = ? AND instructor_id = ?`
      )
      .bind(normalizedUrl, nextRowVersion, updatedAt, classId, auth.userId)
      .run();

    if (Number(updateResult?.meta?.changes ?? 0) === 0) {
      return jsonResponse(
        { error: 'Kelas tidak dapat diperbarui. Muat ulang data dan coba kembali.' },
        { status: 409, d1Metrics: db }
      );
    }

    // Ambil seluruh student_id di kelas ini via idx_enrollments_class_ver untuk bump Edge Version.
    const studentRowsResult = await db
      .prepare(
        `SELECT student_id, row_version
         FROM enrollments_reports
         WHERE class_id = ?`
      )
      .bind(classId)
      .all();

    const studentRows = Array.isArray(studentRowsResult?.results)
      ? studentRowsResult.results
      : [];

    const studentMinVersions = new Map();
    for (const row of studentRows) {
      if (!row?.student_id) continue;
      const candidateMin = (Number(row.row_version) || 0) + 1;
      const prevMin = studentMinVersions.get(row.student_id) ?? 0;
      if (candidateMin > prevMin) {
        studentMinVersions.set(row.student_id, candidateMin);
      }
    }

    const instructorVersion = await bumpEdgeVersion('instructor', auth.userId, nextRowVersion);
    await Promise.all(
      Array.from(studentMinVersions.entries()).map(([studentId, minVer]) =>
        bumpEdgeVersion('student', studentId, minVer)
      )
    );

    const updatedClass = {
      ...existing,
      classroom_url: normalizedUrl,
      row_version: nextRowVersion,
      updated_at: updatedAt,
    };

    return jsonResponse(
      {
        unchanged: false,
        class: updatedClass,
        writes: 1,
        instructor_version: instructorVersion,
        notified_students: studentMinVersions.size,
      },
      { status: 200, d1Metrics: db }
    );
  } catch (err) {
    if (err instanceof AuthError || err instanceof DbUnavailableError) {
      return err.toResponse();
    }
    return jsonResponse(
      { error: 'Terjadi kesalahan saat memperbarui tautan Google Classroom.' },
      { status: 500, d1Metrics: db ?? { reads: 0, writes: 0 } }
    );
  }
}
