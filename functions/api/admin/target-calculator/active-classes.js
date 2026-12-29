/**
 * GET /api/admin/target-calculator/active-classes
 * Endpoint opsional on-demand khusus Admin (`role === 'admin'`) untuk menarik
 * ringkasan realisasi kelas berstatus 'aktif' dari Cloudflare D1 secara hemat kuota:
 * - Verifikasi JWT Admin stateless (0 Read D1 bila 401/403).
 * - Tepat 1 kueri SQL ringkas khusus `classes.status = 'aktif'` dengan batas ketat `LIMIT 20`.
 * - Subquery jumlah siswa aktif memanfaatkan indeks `idx_enrollments_class_ver`
 *   tanpa memindai seluruh tabel `users` atau `student_progress`.
 * - Selalu 0 Write D1 (`X-D1-Writes: 0`) dan fail loudly (HTTP 500/503) jika D1 bermasalah.
 */

import { AuthError, jsonResponse, requireAuth } from '../../../_lib/auth.js';
import { createD1Tracker } from '../../../_lib/d1Metrics.js';

const MAX_ACTIVE_CLASSES = 20;
const DEFAULT_MAX_CAPACITY = 8;

export async function onRequestGet({ request, env }) {
  try {
    await requireAuth(request, env, ['admin']);
  } catch (err) {
    if (err instanceof AuthError) {
      return err.toResponse();
    }
    return jsonResponse(
      { error: 'Terjadi kesalahan saat memverifikasi sesi admin.' },
      { status: 500, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  if (!env?.DB || typeof env.DB.prepare !== 'function') {
    return jsonResponse(
      {
        error: 'Layanan basis data Cloudflare D1 (env.DB) tidak tersedia.',
        code: 'D1_UNAVAILABLE',
      },
      { status: 503, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  const d1 = createD1Tracker(env.DB);

  try {
    const result = await d1
      .prepare(
        `SELECT
           c.id,
           c.batch_code,
           c.program_id,
           p.name AS program_name,
           p.track_code,
           c.schedule_text,
           c.updated_at,
           (
             SELECT COUNT(er.id)
             FROM enrollments_reports er
             WHERE er.class_id = c.id
           ) AS active_students_count
         FROM classes c
         LEFT JOIN programs p ON p.id = c.program_id
         WHERE c.status = 'aktif'
         ORDER BY c.updated_at DESC
         LIMIT ?`
      )
      .bind(MAX_ACTIVE_CLASSES)
      .all();

    const rows = Array.isArray(result?.results) ? result.results : [];

    const activeClasses = rows.map((row) => {
      const studentsCount = Number.isFinite(Number(row.active_students_count))
        ? Math.max(0, Number(row.active_students_count))
        : 0;
      return {
        id: String(row.id),
        batch_code: String(row.batch_code || ''),
        program_id: String(row.program_id || ''),
        program_name: String(row.program_name || 'Program LPK Libra'),
        track_code: row.track_code ? String(row.track_code) : null,
        schedule_text: String(row.schedule_text || ''),
        active_students_count: studentsCount,
        max_capacity: DEFAULT_MAX_CAPACITY,
        fee: null,
        updated_at: row.updated_at ? String(row.updated_at) : null,
      };
    });

    const activeClassCount = activeClasses.length;
    const totalActiveStudents = activeClasses.reduce(
      (acc, item) => acc + item.active_students_count,
      0
    );
    const avgStudentsPerClass =
      activeClassCount > 0
        ? Number((totalActiveStudents / activeClassCount).toFixed(2))
        : 0;

    const rowsRead = Number.isFinite(Number(result?.meta?.rows_read))
      ? Number(result.meta.rows_read)
      : d1.reads;

    return jsonResponse(
      {
        active_classes: activeClasses,
        summary: {
          active_class_count: activeClassCount,
          total_active_students: totalActiveStudents,
          avg_students_per_class: avgStudentsPerClass,
          fetched_at: new Date().toISOString(),
        },
        meta: {
          rows_read: rowsRead,
          rows_written: 0,
        },
      },
      { status: 200, d1Metrics: { reads: rowsRead, writes: 0 } }
    );
  } catch {
    return jsonResponse(
      {
        error: 'Gagal membaca data kelas aktif dari Cloudflare D1.',
        code: 'D1_QUERY_FAILED',
      },
      { status: 500, d1Metrics: { reads: d1.reads, writes: 0 } }
    );
  }
}
