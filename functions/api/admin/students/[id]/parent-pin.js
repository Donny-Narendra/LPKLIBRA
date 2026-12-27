/**
 * POST /api/admin/students/[id]/parent-pin
 * Admin mengatur atau mereset PIN 4-6 digit akses Orang Tua.
 * - Hash menggunakan PBKDF2-SHA256 (standar crypto existing).
 * - Column-scoped UPSERT: HANYA menyentuh `parent_pin_hash` (1 Write, tanpa mengubah kolom progres lain).
 * - Mengembalikan PIN baru 1x pada respons agar Admin dapat menyalin pesan WA siap kirim.
 */

import { AuthError, DbUnavailableError, jsonResponse, requireAuth, requireDb } from '../../../../_lib/auth.js';
import { hashPassword } from '../../../../_lib/crypto.js';
import { createD1Tracker } from '../../../../_lib/d1Metrics.js';
import { formatStudentCode } from '../../../../../src/lib/progressSchema.js';

function generateRandom6DigitPin() {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  const num = buf[0] % 1_000_000;
  return String(num).padStart(6, '0');
}

export async function onRequestPost({ request, env, params }) {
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

    let body = {};
    try {
      body = await request.json();
    } catch {
      body = {};
    }

    let plainPin = '';
    if (body && typeof body.pin === 'string' && body.pin.trim().length > 0) {
      plainPin = body.pin.trim();
      if (!/^\d{4,6}$/.test(plainPin)) {
        return jsonResponse(
          { error: 'PIN Orang Tua harus berupa 4 hingga 6 digit angka.' },
          { status: 400, d1Metrics: { reads: 0, writes: 0 } }
        );
      }
    } else {
      plainPin = generateRandom6DigitPin();
    }

    db = createD1Tracker(requireDb(env));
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

    const pinHash = await hashPassword(plainPin);
    const now = new Date().toISOString();
    const updatedBy = `admin:${auth.userId}`;

    // 1 Write column-scoped: hanya menyentuh parent_pin_hash tanpa mengubah kolom progres lain.
    await db
      .prepare(
        `INSERT INTO student_progress (student_id, parent_pin_hash, row_version, updated_at, updated_by)
         VALUES (?, ?, 1, ?, ?)
         ON CONFLICT(student_id) DO UPDATE SET
           parent_pin_hash = excluded.parent_pin_hash,
           updated_at = excluded.updated_at,
           updated_by = excluded.updated_by`
      )
      .bind(studentId, pinHash, now, updatedBy)
      .run();

    return jsonResponse(
      {
        ok: true,
        student_id: student.id,
        student_code: formatStudentCode(student.id),
        display_name: student.display_name,
        pin: plainPin,
        has_parent_pin: true,
      },
      { status: 200, d1Metrics: db }
    );
  } catch (err) {
    if (err instanceof AuthError) return err.toResponse();
    if (err instanceof DbUnavailableError) return err.toResponse();
    return jsonResponse(
      { error: 'Gagal menyimpan PIN akses Orang Tua.' },
      { status: 500, d1Metrics: db ?? { reads: 0, writes: 0 } }
    );
  }
}
