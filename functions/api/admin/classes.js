/**
 * GET /api/admin/classes
 * Lazy load daftar kelas terpaginasi (hard-cap limit <= 20).
 * Opsi ?include_programs=1 memuat katalog programs aktif & daftar instruktur aktif
 * (memakai idx_users_role_active, maks 20 baris) saat form pembuatan kelas dibuka.
 *
 * POST /api/admin/classes
 * Membuat kelas/angkatan baru berstatus 'aktif', menambah global_summary.active_classes_count
 * secara atomik dalam DB.batch, dan menaikkan Edge Version instruktur terkait.
 */

import { AuthError, jsonResponse, requireAuth } from '../../_lib/auth.js';
import { createD1Tracker } from '../../_lib/d1Metrics.js';
import { bumpEdgeVersion } from '../../_lib/edgeVersion.js';

const ALLOWED_CLASS_STATUS = new Set(['aktif', 'selesai', 'arsip']);
const MAX_LIMIT = 20;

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

function isSafeHttpUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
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
  const rawStatus = url.searchParams.get('status');
  const statusFilter = rawStatus ? rawStatus.trim() : '';
  if (statusFilter.length > 0 && !ALLOWED_CLASS_STATUS.has(statusFilter)) {
    return jsonResponse(
      { error: 'Status kelas harus salah satu dari: aktif, selesai, arsip.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  const includePrograms = url.searchParams.get('include_programs') === '1';
  const page = parsePage(url.searchParams.get('page'));
  const limit = clampLimit(url.searchParams.get('limit'));
  const offset = (page - 1) * limit;

  const d1 = createD1Tracker(env.DB);

  try {
    let classesResult;
    if (statusFilter.length > 0) {
      classesResult = await d1
        .prepare(
          `SELECT id, program_id, instructor_id, batch_code, schedule_text, classroom_url, status, row_version, updated_at
           FROM classes
           WHERE status = ?
           ORDER BY updated_at DESC
           LIMIT ? OFFSET ?`
        )
        .bind(statusFilter, limit, offset)
        .all();
    } else {
      classesResult = await d1
        .prepare(
          `SELECT id, program_id, instructor_id, batch_code, schedule_text, classroom_url, status, row_version, updated_at
           FROM classes
           ORDER BY updated_at DESC
           LIMIT ? OFFSET ?`
        )
        .bind(limit, offset)
        .all();
    }

    const classes = Array.isArray(classesResult?.results) ? classesResult.results : [];
    const payload = { classes, page, limit };

    if (includePrograms) {
      const [programsResult, instructorsResult] = await Promise.all([
        d1
          .prepare(
            `SELECT id, track_code, name, sort_order, modules_json, is_active, row_version, updated_at
             FROM programs
             WHERE is_active = 1
             ORDER BY sort_order ASC
             LIMIT 20`
          )
          .all(),
        d1
          .prepare(
            `SELECT id, login_id, display_name, is_active, updated_at
             FROM users
             WHERE role = 'instruktur' AND is_active = 1
             ORDER BY display_name ASC
             LIMIT 20`
          )
          .all(),
      ]);

      payload.programs = Array.isArray(programsResult?.results) ? programsResult.results : [];
      payload.instructors = Array.isArray(instructorsResult?.results) ? instructorsResult.results : [];
    }

    return jsonResponse(payload, { status: 200, d1Metrics: d1 });
  } catch {
    return jsonResponse(
      { error: 'Gagal memuat daftar kelas.' },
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
      { error: 'Format data kelas tidak valid.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return jsonResponse(
      { error: 'Format data kelas tidak valid.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  const programId = typeof body.program_id === 'string' ? body.program_id.trim() : '';
  const instructorId = typeof body.instructor_id === 'string' ? body.instructor_id.trim() : '';
  const batchCode = typeof body.batch_code === 'string' ? body.batch_code.trim() : '';
  const scheduleText = typeof body.schedule_text === 'string' ? body.schedule_text.trim() : '';
  const classroomUrl = typeof body.classroom_url === 'string' ? body.classroom_url.trim() : '';

  if (!programId || !instructorId || !batchCode) {
    return jsonResponse(
      { error: 'program_id, instructor_id, dan batch_code wajib diisi.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  if (classroomUrl.length > 0 && !isSafeHttpUrl(classroomUrl)) {
    return jsonResponse(
      { error: 'Tautan Google Classroom harus menggunakan protokol http:// atau https://.' },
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
    const [program, instructor] = await Promise.all([
      d1
        .prepare('SELECT id FROM programs WHERE id = ? AND is_active = 1 LIMIT 1')
        .bind(programId)
        .first(),
      d1
        .prepare('SELECT id, role, is_active FROM users WHERE id = ? LIMIT 1')
        .bind(instructorId)
        .first(),
    ]);

    if (!program) {
      return jsonResponse(
        { error: 'Program tidak ditemukan atau tidak aktif.' },
        { status: 404, d1Metrics: d1 }
      );
    }

    if (!instructor || instructor.role !== 'instruktur' || Number(instructor.is_active) !== 1) {
      return jsonResponse(
        { error: 'Instruktur tidak ditemukan atau tidak aktif.' },
        { status: 400, d1Metrics: d1 }
      );
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    await d1.batch([
      d1
        .prepare(
          `INSERT INTO classes (
            id, program_id, instructor_id, batch_code, schedule_text,
            classroom_url, status, row_version, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, 'aktif', 1, ?)`
        )
        .bind(id, programId, instructorId, batchCode, scheduleText, classroomUrl, now),
      d1
        .prepare(
          `UPDATE global_summary
           SET active_classes_count = active_classes_count + 1, updated_at = ?
           WHERE key = 'singleton'`
        )
        .bind(now),
    ]);

    await bumpEdgeVersion('instructor', instructorId);

    const createdClass = {
      id,
      program_id: programId,
      instructor_id: instructorId,
      batch_code: batchCode,
      schedule_text: scheduleText,
      classroom_url: classroomUrl,
      status: 'aktif',
      row_version: 1,
      updated_at: now,
    };

    return jsonResponse({ class: createdClass }, { status: 201, d1Metrics: d1 });
  } catch {
    return jsonResponse(
      { error: 'Gagal membuat kelas baru.' },
      { status: 500, d1Metrics: d1 }
    );
  }
}
