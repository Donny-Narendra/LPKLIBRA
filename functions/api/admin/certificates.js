/**
 * GET & POST /api/admin/certificates
 * GET: Pencarian eksak nomor sertifikat via indeks unik idx_certificates_cert_number (1 Read)
 *      atau daftar terpaginasi keras maksimal 20 baris per halaman.
 * POST: Penerbitan sertifikat massal per angkatan dalam 1 DB.batch dengan snapshot paten,
 *       guard idempotensi duplikat siswa+kelas, kenaikan counter global_summary,
 *       dan bump Edge Version siswa agar delta sync menangkap sertifikat baru.
 */

import { AuthError, jsonResponse, requireAuth } from '../../_lib/auth.js';
import { createD1Tracker } from '../../_lib/d1Metrics.js';
import { bumpEdgeVersion, getEdgeVersion } from '../../_lib/edgeVersion.js';

const MAX_LIMIT = 20;
const MAX_BATCH_SIZE = 8;
const MAX_CERT_NUMBER_LENGTH = 28;

function clampLimit(rawLimit) {
  const parsed = Number.parseInt(rawLimit, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return MAX_LIMIT;
  }
  return Math.min(Math.max(parsed, 1), MAX_LIMIT);
}

function parsePage(rawPage) {
  const parsed = Number.parseInt(rawPage, 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return 1;
  }
  return parsed;
}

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

function formatCertNumber({ year, batchCode, seq, suffix = '' }) {
  const cleanYear = String(year).replace(/[^0-9]/g, '').slice(0, 4) || '2026';
  const rawSlug = String(batchCode || '').toUpperCase().replace(/[^A-Z0-9]/g, '') || 'CLS';
  const seqPad = String(seq).padStart(2, '0');
  const cleanSuffix = suffix
    ? `-${String(suffix).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4)}`
    : '';
  const fixedLen = `LBR-${cleanYear}--${seqPad}${cleanSuffix}`.length;
  const maxSlugLen = Math.max(1, MAX_CERT_NUMBER_LENGTH - fixedLen);
  const slug = rawSlug.slice(0, maxSlugLen);
  return `LBR-${cleanYear}-${slug}-${seqPad}${cleanSuffix}`;
}

function buildSnapshotModules(modulesJson, report) {
  const scores =
    report && typeof report.scores === 'object' && report.scores !== null
      ? report.scores
      : {};
  const rawModules = safeParseJson(modulesJson, []);

  if (Array.isArray(rawModules) && rawModules.length > 0) {
    const modules = [];
    for (const item of rawModules) {
      let code = '';
      let title = '';
      if (typeof item === 'string') {
        code = item.trim();
        title = code;
      } else if (item && typeof item === 'object') {
        code =
          typeof item.code === 'string'
            ? item.code.trim()
            : typeof item.id === 'string'
              ? item.id.trim()
              : '';
        title =
          typeof item.title === 'string'
            ? item.title.trim()
            : typeof item.name === 'string'
              ? item.name.trim()
              : code;
      }
      if (!code) continue;
      const hasScore = Object.prototype.hasOwnProperty.call(scores, code);
      const numericScore = hasScore ? Number(scores[code]) : null;
      modules.push({
        code,
        title: title || code,
        score: numericScore !== null && Number.isFinite(numericScore) ? numericScore : null,
      });
    }
    return modules;
  }

  return Object.entries(scores).map(([code, val]) => {
    const numericScore = Number(val);
    return {
      code,
      title: code,
      score: Number.isFinite(numericScore) ? numericScore : null,
    };
  });
}

export async function onRequestGet({ request, env }) {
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

  if (!env?.DB) {
    return jsonResponse(
      { error: 'Layanan basis data Cloudflare D1 (env.DB) tidak tersedia.', code: 'D1_UNAVAILABLE' },
      { status: 503, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  const url = new URL(request.url);
  const certNumber = (url.searchParams.get('cert_number') || '').trim();
  const page = parsePage(url.searchParams.get('page'));
  const limit = clampLimit(url.searchParams.get('limit'));
  const offset = (page - 1) * limit;

  const d1 = createD1Tracker(env.DB);

  try {
    if (certNumber.length > 0) {
      const row = await d1
        .prepare(
          `SELECT id, cert_number, student_id, graduate_name, program_snapshot_json, issued_at, status, row_version, updated_at
           FROM certificates
           WHERE cert_number = ?
           LIMIT 1`
        )
        .bind(certNumber)
        .first();

      return jsonResponse(
        {
          certificates: row ? [row] : [],
          page: 1,
          limit,
        },
        { status: 200, d1Metrics: d1 }
      );
    }

    const result = await d1
      .prepare(
        `SELECT id, cert_number, student_id, graduate_name, program_snapshot_json, issued_at, status, row_version, updated_at
         FROM certificates
         ORDER BY issued_at DESC
         LIMIT ? OFFSET ?`
      )
      .bind(limit, offset)
      .all();

    const certificates = Array.isArray(result?.results) ? result.results : [];

    return jsonResponse(
      {
        certificates,
        page,
        limit,
      },
      { status: 200, d1Metrics: d1 }
    );
  } catch {
    return jsonResponse(
      { error: 'Gagal memuat data sertifikat.' },
      { status: 500, d1Metrics: d1 }
    );
  }
}

export async function onRequestPost({ request, env }) {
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

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse(
      { error: 'Format data penerbitan sertifikat tidak valid.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  const classId = typeof body?.class_id === 'string' ? body.class_id.trim() : '';
  if (!classId) {
    return jsonResponse(
      { error: 'Field class_id wajib diisi.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  if (!Array.isArray(body?.student_ids)) {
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

  if (uniqueStudentIds.length < 1 || uniqueStudentIds.length > MAX_BATCH_SIZE) {
    return jsonResponse(
      { error: 'Jumlah siswa per penerbitan harus antara 1 hingga 8 orang.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  let issuedAt = new Date().toISOString();
  if (body?.issued_at !== undefined && body?.issued_at !== null && String(body.issued_at).trim() !== '') {
    const parsedTime = Date.parse(String(body.issued_at).trim());
    if (Number.isNaN(parsedTime)) {
      return jsonResponse(
        { error: 'Format tanggal issued_at tidak valid.' },
        { status: 400, d1Metrics: { reads: 0, writes: 0 } }
      );
    }
    issuedAt = new Date(parsedTime).toISOString();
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
        `SELECT e.id, e.class_id, e.student_id, e.completion_status, e.report_json, e.row_version, u.display_name
         FROM enrollments_reports e
         INNER JOIN users u ON u.id = e.student_id
         WHERE e.class_id = ?
         LIMIT 8`
      )
      .bind(classId)
      .all();

    const enrollmentByStudent = new Map();
    for (const row of Array.isArray(enrollmentsResult?.results) ? enrollmentsResult.results : []) {
      enrollmentByStudent.set(row.student_id, row);
    }

    const ineligibleStudentIds = uniqueStudentIds.filter((sid) => {
      const enrollment = enrollmentByStudent.get(sid);
      return !enrollment || enrollment.completion_status !== 'lulus';
    });

    if (ineligibleStudentIds.length > 0) {
      return jsonResponse(
        {
          error: 'Semua siswa yang dipilih harus terdaftar di kelas ini dan berstatus lulus.',
          ineligible_student_ids: ineligibleStudentIds,
        },
        { status: 400, d1Metrics: d1 }
      );
    }

    // Guard idempotensi via idx_certificates_student_ver.
    const stuPlaceholders = uniqueStudentIds.map(() => '?').join(', ');
    const existingCertsResult = await d1
      .prepare(
        `SELECT id, cert_number, student_id, program_snapshot_json, status
         FROM certificates
         WHERE student_id IN (${stuPlaceholders}) AND status = 'valid'`
      )
      .bind(...uniqueStudentIds)
      .all();

    const alreadyCertified = new Set();
    for (const cert of Array.isArray(existingCertsResult?.results) ? existingCertsResult.results : []) {
      const snapshot = safeParseJson(cert.program_snapshot_json, {});
      if (matchesClassCertificate(snapshot, cls)) {
        alreadyCertified.add(cert.student_id);
      }
    }

    const toIssue = [];
    const skipped = [];
    for (const sid of uniqueStudentIds) {
      if (alreadyCertified.has(sid)) {
        skipped.push(sid);
      } else {
        toIssue.push(sid);
      }
    }

    if (toIssue.length === 0) {
      return jsonResponse(
        { issued: [], skipped, count: 0 },
        { status: 200, d1Metrics: d1 }
      );
    }

    const summaryRow = await d1
      .prepare("SELECT issued_certs_count FROM global_summary WHERE key = 'singleton' LIMIT 1")
      .first();

    const baseCount = Number.isFinite(Number(summaryRow?.issued_certs_count))
      ? Number(summaryRow.issued_certs_count)
      : 0;
    const year = new Date(issuedAt).getUTCFullYear();

    const candidateNumbers = toIssue.map((_, idx) =>
      formatCertNumber({ year, batchCode: cls.batch_code, seq: baseCount + idx + 1 })
    );

    const candPlaceholders = candidateNumbers.map(() => '?').join(', ');
    const collidingResult = await d1
      .prepare(
        `SELECT cert_number FROM certificates WHERE cert_number IN (${candPlaceholders})`
      )
      .bind(...candidateNumbers)
      .all();

    const collidingNumbers = new Set(
      (Array.isArray(collidingResult?.results) ? collidingResult.results : []).map((r) => r.cert_number)
    );

    const now = new Date().toISOString();
    const usedNumbers = new Set();
    const issuedRows = [];
    const statements = [];

    for (let idx = 0; idx < toIssue.length; idx++) {
      const sid = toIssue[idx];
      const enrollment = enrollmentByStudent.get(sid);
      const seq = baseCount + idx + 1;

      let certNumber = candidateNumbers[idx];
      if (collidingNumbers.has(certNumber) || usedNumbers.has(certNumber)) {
        const hexSuffix = crypto.randomUUID().replace(/-/g, '').slice(0, 4).toUpperCase();
        certNumber = formatCertNumber({
          year,
          batchCode: cls.batch_code,
          seq,
          suffix: hexSuffix,
        });
      }
      usedNumbers.add(certNumber);

      // Baca Edge Version siswa (0 Read D1) agar cert row_version selalu lebih besar dari versi lokal siswa.
      const edgeEntry = await getEdgeVersion('student', sid);
      const certRowVersion = Math.max(
        (edgeEntry.version ?? 0) + 1,
        (Number(enrollment.row_version) || 0) + 1,
        2
      );

      const report = safeParseJson(enrollment.report_json, {});
      const attendancePct = Number.isFinite(Number(report?.attendance_pct))
        ? Number(report.attendance_pct)
        : null;
      const modules = buildSnapshotModules(cls.modules_json, report);

      const snapshot = {
        class_id: cls.id,
        program_id: cls.program_id,
        track_code: cls.track_code,
        program_name: cls.program_name,
        batch_code: cls.batch_code,
        issued_at: issuedAt,
        attendance_pct: attendancePct,
        modules,
      };
      const snapshotJson = JSON.stringify(snapshot);
      const certId = crypto.randomUUID();

      statements.push(
        d1
          .prepare(
            `INSERT INTO certificates (
              id, cert_number, student_id, graduate_name, program_snapshot_json, issued_at, status, row_version, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, 'valid', ?, ?)`
          )
          .bind(
            certId,
            certNumber,
            sid,
            enrollment.display_name,
            snapshotJson,
            issuedAt,
            certRowVersion,
            now
          )
      );

      issuedRows.push({
        id: certId,
        cert_number: certNumber,
        student_id: sid,
        graduate_name: enrollment.display_name,
        program_snapshot_json: snapshotJson,
        issued_at: issuedAt,
        status: 'valid',
        row_version: certRowVersion,
        updated_at: now,
      });
    }

    statements.push(
      d1
        .prepare(
          `UPDATE global_summary
           SET issued_certs_count = issued_certs_count + ?, updated_at = ?
           WHERE key = 'singleton'`
        )
        .bind(issuedRows.length, now)
    );

    await d1.batch(statements);

    await Promise.all([
      ...issuedRows.map((row) => bumpEdgeVersion('student', row.student_id, row.row_version)),
      bumpEdgeVersion('admin', 'global'),
    ]);

    return jsonResponse(
      {
        issued: issuedRows,
        skipped,
        count: issuedRows.length,
      },
      { status: 201, d1Metrics: d1 }
    );
  } catch (err) {
    const message = String(err?.message || '');
    if (
      message.includes('UNIQUE') ||
      message.includes('idx_certificates_cert_number') ||
      message.includes('cert_number')
    ) {
      return jsonResponse(
        { error: 'Nomor sertifikat bertabrakan dengan arsip yang ada. Silakan coba kembali.' },
        { status: 409, d1Metrics: d1 }
      );
    }
    return jsonResponse(
      { error: 'Gagal menerbitkan sertifikat.' },
      { status: 500, d1Metrics: d1 }
    );
  }
}
