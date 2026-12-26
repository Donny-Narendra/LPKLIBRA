/**
 * GET /api/instructor/sync
 * Sinkronisasi Portal Instruktur dengan pemisahan ketat:
 * - Default `scope=active`: hanya kelas status `aktif` milik `auth.userId` (via idx_classes_instructor_status_ver)
 *   dan perubahan baris siswa/raport (via idx_enrollments_class_ver, maks. 8 siswa/kelas).
 * - Lazy `scope=archive` (atau `include_archive=1`): memuat kelas `selesai`/`arsip` dengan pagination maks. 20 baris.
 * - Tidak pernah mengirim password_hash, contact_encrypted, atau contact_blind_index.
 */

import { AuthError, DbUnavailableError, jsonResponse, requireAuth, requireDb } from '../../_lib/auth.js';
import { createD1Tracker } from '../../_lib/d1Metrics.js';
import { getEdgeVersion, setEdgeVersion } from '../../_lib/edgeVersion.js';

const MAX_STUDENTS_PER_CLASS = 8;
const MAX_ARCHIVE_PAGE_SIZE = 20;

function parseNonNegativeInt(rawValue, fallback) {
  if (rawValue === null || rawValue === undefined || rawValue.trim() === '') {
    return fallback;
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

function capStudentsPerClass(rows, limitPerClass) {
  const counts = new Map();
  const capped = [];
  for (const row of rows) {
    const classId = row.class_id;
    const currentCount = counts.get(classId) ?? 0;
    if (currentCount >= limitPerClass) {
      continue;
    }
    counts.set(classId, currentCount + 1);
    capped.push(row);
  }
  return capped;
}

export async function onRequestGet({ request, env }) {
  let db = null;

  try {
    const auth = await requireAuth(request, env, ['instruktur']);
    const url = new URL(request.url);

    const rawScope = url.searchParams.get('scope');
    const includeArchive = url.searchParams.get('include_archive') === '1';

    let scope = 'active';
    if (rawScope !== null && rawScope.trim() !== '') {
      const normalizedScope = rawScope.trim().toLowerCase();
      if (normalizedScope !== 'active' && normalizedScope !== 'archive') {
        return jsonResponse(
          { error: "Parameter scope tidak valid. Gunakan 'active' atau 'archive'." },
          { status: 400, d1Metrics: { reads: 0, writes: 0 } }
        );
      }
      scope = normalizedScope;
    } else if (includeArchive) {
      scope = 'archive';
    }

    // Identitas instruktur selalu dikunci ke JWT auth.userId.
    const instructorId = auth.userId;

    if (scope === 'archive') {
      const rawLimit = parseNonNegativeInt(url.searchParams.get('limit'), MAX_ARCHIVE_PAGE_SIZE);
      const offset = parseNonNegativeInt(url.searchParams.get('offset'), 0);

      if (rawLimit === null || rawLimit < 1 || rawLimit > MAX_ARCHIVE_PAGE_SIZE || offset === null) {
        return jsonResponse(
          {
            error: `Parameter pagination tidak valid (limit 1-${MAX_ARCHIVE_PAGE_SIZE}, offset >= 0).`,
          },
          { status: 400, d1Metrics: { reads: 0, writes: 0 } }
        );
      }

      db = createD1Tracker(requireDb(env));
      const archiveResult = await db
        .prepare(
          `SELECT c.id, c.program_id, c.instructor_id, c.batch_code, c.schedule_text, c.classroom_url, c.status, c.row_version, c.updated_at,
                  p.name AS program_name, p.track_code, p.modules_json
           FROM classes c
           INNER JOIN programs p ON p.id = c.program_id
           WHERE c.instructor_id = ? AND c.status IN ('selesai', 'arsip')
           ORDER BY c.updated_at DESC
           LIMIT ? OFFSET ?`
        )
        .bind(instructorId, rawLimit + 1, offset)
        .all();

      const rawRows = Array.isArray(archiveResult?.results) ? archiveResult.results : [];
      const hasMore = rawRows.length > rawLimit;
      const archivedClasses = hasMore ? rawRows.slice(0, rawLimit) : rawRows;

      return jsonResponse(
        {
          scope: 'archive',
          classes: archivedClasses,
          enrollments: [],
          pagination: {
            limit: rawLimit,
            offset,
            has_more: hasMore,
          },
        },
        { status: 200, d1Metrics: db }
      );
    }

    const sinceVersion = parseNonNegativeInt(url.searchParams.get('since_version'), 0);
    if (sinceVersion === null) {
      return jsonResponse(
        { error: 'Parameter since_version harus berupa bilangan bulat non-negatif.' },
        { status: 400, d1Metrics: { reads: 0, writes: 0 } }
      );
    }

    db = createD1Tracker(requireDb(env));

    // Ambil ruang lingkup kelas aktif instruktur via prefix (instructor_id, status) pada idx_classes_instructor_status_ver.
    // Selalu membaca daftar kelas aktif terlebih dahulu agar delta sync enrollment tidak terlewat
    // ketika row_version pada enrollments_reports naik tanpa menaikkan row_version pada classes.
    const activeClassesResult = await db
      .prepare(
        `SELECT c.id, c.program_id, c.instructor_id, c.batch_code, c.schedule_text, c.classroom_url, c.status, c.row_version, c.updated_at,
                p.name AS program_name, p.track_code, p.modules_json
         FROM classes c
         INNER JOIN programs p ON p.id = c.program_id
         WHERE c.instructor_id = ? AND c.status = 'aktif'
         ORDER BY c.row_version ASC`
      )
      .bind(instructorId)
      .all();

    const activeClasses = Array.isArray(activeClassesResult?.results)
      ? activeClassesResult.results
      : [];

    const activeClassIds = activeClasses.map((row) => row.id);
    const returnedClasses =
      sinceVersion === 0
        ? activeClasses
        : activeClasses.filter((row) => (Number(row.row_version) || 0) > sinceVersion);

    let enrollments = [];
    if (activeClassIds.length > 0) {
      const placeholders = buildPlaceholders(activeClassIds.length);
      const maxRows = Math.min(activeClassIds.length * MAX_STUDENTS_PER_CLASS, 200);
      const enrollmentsResult = await db
        .prepare(
          `SELECT e.id, e.class_id, e.student_id, e.completion_status, e.report_json, e.row_version, e.updated_at,
                  u.display_name, u.login_id
           FROM enrollments_reports e
           INNER JOIN users u ON u.id = e.student_id
           WHERE e.class_id IN (${placeholders}) AND e.row_version > ?
           ORDER BY e.row_version ASC
           LIMIT ?`
        )
        .bind(...activeClassIds, sinceVersion, maxRows)
        .all();

      const rawEnrollments = Array.isArray(enrollmentsResult?.results)
        ? enrollmentsResult.results
        : [];
      enrollments = capStudentsPerClass(rawEnrollments, MAX_STUDENTS_PER_CLASS);
    }

    const edgeEntry = await getEdgeVersion('instructor', instructorId);
    const currentEdgeVersion = edgeEntry.version;

    const rowVersions = [
      ...activeClasses.map((row) => Number(row.row_version) || 0),
      ...enrollments.map((row) => Number(row.row_version) || 0),
    ];

    let latestVersion = Math.max(sinceVersion, ...rowVersions, currentEdgeVersion ?? 0);
    if (latestVersion === 0 && sinceVersion === 0) {
      latestVersion = 1;
    }

    await setEdgeVersion('instructor', instructorId, latestVersion);

    return jsonResponse(
      {
        scope: 'active',
        classes: returnedClasses,
        enrollments,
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
      { error: 'Terjadi kesalahan saat menyinkronkan data instruktur.' },
      { status: 500, d1Metrics: db ?? { reads: 0, writes: 0 } }
    );
  }
}
