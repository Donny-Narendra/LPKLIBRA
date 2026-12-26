/**
 * GET & POST /api/admin/classes/:id/enrollments
 * GET: Memuat metadata kelas + maks. 8 siswa terdaftar beserta status kelulusan & sertifikat.
 * POST: Menambahkan 1 hingga 8 siswa per angkatan ke dalam satu kelas aktif secara batch.
 * Menjaga kapasitas kelas maksimal 8 peserta (idempotent untuk siswa yang sudah terdaftar)
 * dan menaikkan Edge Version untuk instruktur pengampu serta setiap siswa baru.
 */

import { AuthError, jsonResponse, requireAuth } from '../../../../_lib/auth.js';
import { createD1Tracker } from '../../../../_lib/d1Metrics.js';
import { bumpEdgeVersion } from '../../../../_lib/edgeVersion.js';

const MAX_STUDENTS_PER_CLASS = 8;

function safeParseJson(raw, fallback) {
  if (typeof raw !== 'string' || raw.length === 0) {
    return fallback;
  }
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function matchesClassCertificate(snapshot, cls) {
  if (!snapshot || typeof snapshot !== 'object') {
    return false;
  }
  if (snapshot.class_id && snapshot.class_id === cls.id) {
    return true;
  }
  return (
    snapshot.batch_code === cls.batch_code &&
    snapshot.program_id === cls.program_id
  );
}

export async function onRequestGet({ request, env, params }) {
  try {
    await requireAuth(request, env, ['admin']);
  } catch (err) {
    if (err instanceof AuthError) {
      return err.toResponse();
    }
    return jsonResponse(
      { error: 'Terjadi kesalahan saat memverifikasi sesi.' },
      { status: 500, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  const classId = typeof params?.id === 'string' ? params.id.trim() : '';
  if (!classId) {
    return jsonResponse(
      { error: 'ID kelas wajib disertakan pada URL.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  if (!env?.DB) {
    return jsonResponse(
      { error: 'Layanan basis data Cloudflare D1 (env.DB) tidak tersedia.', code: 'D1_UNAVAILABLE' },
      { status: 503, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  const d1 = createD1Tracker(env.DB);

  try {
    const cls = await d1
      .prepare(
        `SELECT c.id, c.program_id, c.batch_code, c.status, p.name AS program_name, p.track_code, p.modules_json
         FROM classes c
         INNER JOIN programs p ON p.id = c.program_id
         WHERE c.id = ?
         LIMIT 1`
      )
      .bind(classId)
      .first();

    if (!cls) {
      return jsonResponse(
        { error: 'Kelas tidak ditemukan.' },
        { status: 404, d1Metrics: d1 }
      );
    }

    // Menggunakan indeks idx_enrollments_class_ver (maks. 8 baris per kelas).
    const enrollmentsResult = await d1
      .prepare(
        `SELECT e.id, e.class_id, e.student_id, e.completion_status, e.report_json, e.row_version, u.display_name, u.login_id
         FROM enrollments_reports e
         INNER JOIN users u ON u.id = e.student_id
         WHERE e.class_id = ?
         ORDER BY u.display_name ASC
         LIMIT 8`
      )
      .bind(classId)
      .all();

    const enrollments = Array.isArray(enrollmentsResult?.results)
      ? enrollmentsResult.results
      : [];

    const certByStudent = new Map();
    if (enrollments.length > 0) {
      const studentIds = enrollments.map((row) => row.student_id);
      const placeholders = studentIds.map(() => '?').join(', ');

      // Menggunakan indeks idx_certificates_student_ver.
      const certsResult = await d1
        .prepare(
          `SELECT id, cert_number, student_id, program_snapshot_json, status
           FROM certificates
           WHERE student_id IN (${placeholders}) AND status = 'valid'`
        )
        .bind(...studentIds)
        .all();

      const certRows = Array.isArray(certsResult?.results) ? certsResult.results : [];
      for (const cert of certRows) {
        if (certByStudent.has(cert.student_id)) continue;
        const snapshot = safeParseJson(cert.program_snapshot_json, {});
        if (matchesClassCertificate(snapshot, cls)) {
          certByStudent.set(cert.student_id, {
            id: cert.id,
            cert_number: cert.cert_number,
            status: cert.status,
          });
        }
      }
    }

    const enrichedRows = enrollments.map((row) => {
      const cert = certByStudent.get(row.student_id) || null;
      return {
        id: row.id,
        class_id: row.class_id,
        student_id: row.student_id,
        completion_status: row.completion_status,
        report_json: row.report_json,
        row_version: row.row_version,
        display_name: row.display_name,
        login_id: row.login_id,
        has_certificate: Boolean(cert),
        cert_number: cert ? cert.cert_number : null,
        certificate: cert,
      };
    });

    return jsonResponse(
      {
        class: cls,
        enrollments: enrichedRows,
      },
      { status: 200, d1Metrics: d1 }
    );
  } catch {
    return jsonResponse(
      { error: 'Gagal memuat daftar siswa kelas.' },
      { status: 500, d1Metrics: d1 }
    );
  }
}

export async function onRequestPost({ request, env, params }) {
  try {
    await requireAuth(request, env, ['admin']);
  } catch (err) {
    if (err instanceof AuthError) {
      return err.toResponse();
    }
    return jsonResponse(
      { error: 'Terjadi kesalahan saat memverifikasi sesi.' },
      { status: 500, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  const classId = typeof params?.id === 'string' ? params.id.trim() : '';
  if (!classId) {
    return jsonResponse(
      { error: 'ID kelas wajib disertakan pada URL.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse(
      { error: 'Format data pendaftaran siswa tidak valid.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  if (!body || typeof body !== 'object' || !Array.isArray(body.student_ids)) {
    return jsonResponse(
      { error: 'Field student_ids harus berupa array berisi 1 hingga 8 ID siswa.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  const uniqueStudentIds = [];
  const seen = new Set();
  for (const rawId of body.student_ids) {
    if (typeof rawId !== 'string' || rawId.trim().length === 0) {
      return jsonResponse(
        { error: 'Setiap elemen student_ids harus berupa string ID siswa yang valid.' },
        { status: 400, d1Metrics: { reads: 0, writes: 0 } }
      );
    }
    const cleanId = rawId.trim();
    if (!seen.has(cleanId)) {
      seen.add(cleanId);
      uniqueStudentIds.push(cleanId);
    }
  }

  if (uniqueStudentIds.length < 1 || uniqueStudentIds.length > MAX_STUDENTS_PER_CLASS) {
    return jsonResponse(
      { error: 'Jumlah siswa dalam satu permintaan harus antara 1 hingga 8 orang.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  if (!env?.DB) {
    return jsonResponse(
      { error: 'Layanan basis data Cloudflare D1 (env.DB) tidak tersedia.', code: 'D1_UNAVAILABLE' },
      { status: 503, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  const d1 = createD1Tracker(env.DB);

  try {
    const cls = await d1
      .prepare('SELECT id, instructor_id, status FROM classes WHERE id = ? LIMIT 1')
      .bind(classId)
      .first();

    if (!cls) {
      return jsonResponse(
        { error: 'Kelas tidak ditemukan.' },
        { status: 404, d1Metrics: d1 }
      );
    }

    if (cls.status !== 'aktif') {
      return jsonResponse(
        { error: 'Siswa hanya dapat ditambahkan ke kelas berstatus aktif.' },
        { status: 400, d1Metrics: d1 }
      );
    }

    // Menggunakan indeks idx_enrollments_class_ver (kapasitas normal maks 8 baris).
    const existingResult = await d1
      .prepare(
        'SELECT id, student_id FROM enrollments_reports WHERE class_id = ? LIMIT 20'
      )
      .bind(classId)
      .all();

    const existingRows = Array.isArray(existingResult?.results) ? existingResult.results : [];
    const existingStudentIds = new Set(existingRows.map((row) => row.student_id));

    const toInsert = [];
    const skipped = [];
    for (const sid of uniqueStudentIds) {
      if (existingStudentIds.has(sid)) {
        skipped.push(sid);
      } else {
        toInsert.push(sid);
      }
    }

    if (existingRows.length + toInsert.length > MAX_STUDENTS_PER_CLASS) {
      return jsonResponse(
        {
          error: `Kapasitas kelas maksimal ${MAX_STUDENTS_PER_CLASS} siswa. Saat ini sudah terdaftar ${existingRows.length} siswa.`,
        },
        { status: 409, d1Metrics: d1 }
      );
    }

    if (toInsert.length === 0) {
      return jsonResponse(
        { enrolled: [], skipped, count: 0 },
        { status: 200, d1Metrics: d1 }
      );
    }

    const placeholders = toInsert.map(() => '?').join(', ');
    const studentsResult = await d1
      .prepare(
        `SELECT id, role, is_active FROM users WHERE id IN (${placeholders}) LIMIT ?`
      )
      .bind(...toInsert, MAX_STUDENTS_PER_CLASS)
      .all();

    const foundStudents = new Map();
    for (const row of Array.isArray(studentsResult?.results) ? studentsResult.results : []) {
      foundStudents.set(row.id, row);
    }

    const invalidIds = toInsert.filter((sid) => {
      const stu = foundStudents.get(sid);
      return !stu || stu.role !== 'siswa' || Number(stu.is_active) !== 1;
    });

    if (invalidIds.length > 0) {
      return jsonResponse(
        {
          error: 'Sebagian ID siswa tidak ditemukan, bukan peran siswa, atau tidak aktif.',
          invalid_student_ids: invalidIds,
        },
        { status: 400, d1Metrics: d1 }
      );
    }

    const now = new Date().toISOString();
    const insertedRows = [];
    const statements = [];

    for (const sid of toInsert) {
      const id = crypto.randomUUID();
      statements.push(
        d1
          .prepare(
            `INSERT INTO enrollments_reports (
              id, class_id, student_id, completion_status, report_json, row_version, updated_at
            ) VALUES (?, ?, ?, 'berjalan', '{}', 1, ?)`
          )
          .bind(id, classId, sid, now)
      );
      insertedRows.push({
        id,
        class_id: classId,
        student_id: sid,
        completion_status: 'berjalan',
        report_json: '{}',
        row_version: 1,
        updated_at: now,
      });
    }

    await d1.batch(statements);

    await Promise.all([
      bumpEdgeVersion('instructor', cls.instructor_id),
      ...toInsert.map((sid) => bumpEdgeVersion('student', sid)),
    ]);

    return jsonResponse(
      {
        enrolled: insertedRows,
        skipped,
        count: insertedRows.length,
      },
      { status: 201, d1Metrics: d1 }
    );
  } catch {
    return jsonResponse(
      { error: 'Gagal menambahkan siswa ke kelas.' },
      { status: 500, d1Metrics: d1 }
    );
  }
}
