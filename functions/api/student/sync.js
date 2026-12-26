/**
 * GET /api/student/sync
 * Versioned Delta Sync untuk Portal Siswa.
 * - RBAC ketat: hanya peran `siswa`, selalu memakai `auth.userId` dari JWT.
 * - Parameter `student_id` dari client diabaikan sepenuhnya.
 * - Query terindeks `row_version > since_version` (idx_enrollments_student_ver & idx_certificates_student_ver).
 * - Mem-prime Penanda Versi Cloudflare Edge agar reload berikutnya 0 Read D1.
 */

import { AuthError, DbUnavailableError, jsonResponse, requireAuth, requireDb } from '../../_lib/auth.js';
import { createD1Tracker } from '../../_lib/d1Metrics.js';
import { getEdgeVersion, setEdgeVersion } from '../../_lib/edgeVersion.js';

function parseSinceVersion(rawValue) {
  if (rawValue === null || rawValue === undefined || rawValue.trim() === '') {
    return 0;
  }
  const trimmed = rawValue.trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    return null;
  }
  return parsed;
}

function buildPlaceholders(count) {
  return Array.from({ length: count }, () => '?').join(', ');
}

export async function onRequestGet({ request, env }) {
  let db = null;

  try {
    const auth = await requireAuth(request, env, ['siswa']);
    const url = new URL(request.url);
    const sinceVersion = parseSinceVersion(url.searchParams.get('since_version'));

    if (sinceVersion === null) {
      return jsonResponse(
        { error: 'Parameter since_version harus berupa bilangan bulat non-negatif.' },
        { status: 400, d1Metrics: { reads: 0, writes: 0 } }
      );
    }

    // Parameter client `student_id` sengaja diabaikan; identitas selalu berasal dari JWT.
    const studentId = auth.userId;
    db = createD1Tracker(requireDb(env));

    // Query 1: Delta Sync kepesertaan & raport via idx_enrollments_student_ver.
    const enrollmentsResult = await db
      .prepare(
        `SELECT id, class_id, student_id, completion_status, report_json, row_version, updated_at
         FROM enrollments_reports
         WHERE student_id = ? AND row_version > ?
         ORDER BY row_version ASC`
      )
      .bind(studentId, sinceVersion)
      .all();

    const enrollments = Array.isArray(enrollmentsResult?.results)
      ? enrollmentsResult.results
      : [];

    // Query 3: Delta Sync sertifikat via idx_certificates_student_ver.
    const certificatesResult = await db
      .prepare(
        `SELECT id, cert_number, student_id, graduate_name, program_snapshot_json, issued_at, status, row_version, updated_at
         FROM certificates
         WHERE student_id = ? AND row_version > ?
         ORDER BY row_version ASC`
      )
      .bind(studentId, sinceVersion)
      .all();

    const certificates = Array.isArray(certificatesResult?.results)
      ? certificatesResult.results
      : [];

    const edgeEntry = await getEdgeVersion('student', studentId);
    const currentEdgeVersion = edgeEntry.version;

    // Query 2: Metadata kelas & program hanya diambil bila memang ada baris enrollment relevan,
    // atau saat Edge Version naik lebih baru dari since_version tanpa perubahan enrollment/sertifikat
    // (mis. pembaruan link Google Classroom di level kelas).
    let classes = [];
    if (enrollments.length > 0) {
      const uniqueClassIds = Array.from(
        new Set(enrollments.map((row) => row.class_id).filter(Boolean))
      );

      if (uniqueClassIds.length > 0) {
        const placeholders = buildPlaceholders(uniqueClassIds.length);
        const classesResult = await db
          .prepare(
            `SELECT c.id, c.program_id, c.batch_code, c.schedule_text, c.classroom_url, c.status, c.row_version, c.updated_at,
                    p.name AS program_name, p.track_code, p.modules_json
             FROM classes c
             INNER JOIN programs p ON p.id = c.program_id
             WHERE c.id IN (${placeholders})`
          )
          .bind(...uniqueClassIds)
          .all();

        classes = Array.isArray(classesResult?.results) ? classesResult.results : [];
      }
    } else if (
      sinceVersion > 0 &&
      certificates.length === 0 &&
      currentEdgeVersion !== null &&
      currentEdgeVersion > sinceVersion
    ) {
      const activeClassesResult = await db
        .prepare(
          `SELECT c.id, c.program_id, c.batch_code, c.schedule_text, c.classroom_url, c.status, c.row_version, c.updated_at,
                  p.name AS program_name, p.track_code, p.modules_json
           FROM enrollments_reports e
           INNER JOIN classes c ON c.id = e.class_id
           INNER JOIN programs p ON p.id = c.program_id
           WHERE e.student_id = ? AND c.status = 'aktif'`
        )
        .bind(studentId)
        .all();

      classes = Array.isArray(activeClassesResult?.results) ? activeClassesResult.results : [];
    }

    const rowVersions = [
      ...enrollments.map((row) => Number(row.row_version) || 0),
      ...classes.map((row) => Number(row.row_version) || 0),
      ...certificates.map((row) => Number(row.row_version) || 0),
    ];

    let latestVersion = Math.max(sinceVersion, ...rowVersions, currentEdgeVersion ?? 0);
    if (latestVersion === 0 && sinceVersion === 0) {
      latestVersion = 1;
    }

    await setEdgeVersion('student', studentId, latestVersion);

    return jsonResponse(
      {
        enrollments,
        classes,
        certificates,
        latest_version: latestVersion,
        delta: sinceVersion > 0,
      },
      { status: 200, d1Metrics: db }
    );
  } catch (err) {
    if (err instanceof AuthError || err instanceof DbUnavailableError) {
      return err.toResponse();
    }
    return jsonResponse(
      { error: 'Terjadi kesalahan saat menyinkronkan data siswa.' },
      { status: 500, d1Metrics: db ?? { reads: 0, writes: 0 } }
    );
  }
}
