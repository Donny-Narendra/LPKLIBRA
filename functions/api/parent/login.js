/**
 * POST /api/parent/login
 * Autentikasi khusus Orang Tua menggunakan Kode Siswa + PIN 4-6 digit.
 * - Rate limit 5 percobaan gagal per 15 menit per IP + student_id via Edge Cache (0 Write D1).
 * - Lookup langsung Primary Key `users(id)` & `student_progress(student_id)` (0 indeks tambahan).
 * - Verifikasi PIN menggunakan PBKDF2-SHA256, menerbitkan cookie JWT stateless `libra_parent_session`.
 */

import { DbUnavailableError, jsonResponse, requireDb } from '../../_lib/auth.js';
import { verifyPassword } from '../../_lib/crypto.js';
import { createD1Tracker } from '../../_lib/d1Metrics.js';
import {
  buildParentSessionCookie,
  checkParentPinRateLimit,
  clearParentPinFailures,
  isSecureRequest,
  recordParentPinFailure,
  signParentSessionJwt,
} from '../../_lib/progressHelper.js';
import {
  formatStudentCode,
  resolveStudentIdFromCode,
} from '../../../src/lib/progressSchema.js';

const INVALID_LOGIN_MSG = 'Kode Siswa atau PIN tidak sesuai. Silakan periksa kembali atau hubungi Admin LPK Libra.';

export async function onRequestPost({ request, env }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse(
      { error: 'Format data login orang tua tidak valid.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return jsonResponse(
      { error: 'Format data login orang tua tidak valid.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  const studentId = resolveStudentIdFromCode(body.student_code);
  const rawPin = typeof body.pin === 'string' ? body.pin.trim() : '';

  if (!studentId) {
    return jsonResponse(
      { error: 'Kode Siswa wajib diisi dengan format yang benar (contoh: LBR-sis_01).' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  if (!/^\d{4,6}$/.test(rawPin)) {
    return jsonResponse(
      { error: 'PIN harus berupa 4 hingga 6 digit angka.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  if (typeof env?.JWT_SECRET !== 'string' || env.JWT_SECRET.length === 0) {
    return jsonResponse(
      { error: 'Konfigurasi keamanan sesi server belum lengkap.' },
      { status: 500, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  // Cek rate limit di Edge Cache terlebih dahulu (0 Read D1, 0 Write D1).
  const rateLimit = await checkParentPinRateLimit(request, studentId);
  if (rateLimit.blocked) {
    const minutes = Math.max(1, Math.ceil(rateLimit.retryAfterSeconds / 60));
    return jsonResponse(
      {
        error: `Terlalu banyak percobaan PIN gagal. Silakan coba lagi dalam ${minutes} menit atau hubungi Admin LPK Libra.`,
        retry_after_seconds: rateLimit.retryAfterSeconds,
      },
      {
        status: 429,
        headers: { 'Retry-After': String(rateLimit.retryAfterSeconds) },
        d1Metrics: { reads: 0, writes: 0 },
      }
    );
  }

  let db;
  try {
    db = createD1Tracker(requireDb(env));
  } catch (err) {
    if (err instanceof DbUnavailableError) {
      return err.toResponse();
    }
    return jsonResponse(
      { error: 'Layanan basis data tidak tersedia.' },
      { status: 503, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  try {
    // Lookup langsung Primary Key `users.id` dan `student_progress.student_id` (0 indeks baru).
    const row = await db
      .prepare(
        `SELECT u.id, u.display_name, u.is_active, u.role, p.parent_pin_hash
         FROM users u
         LEFT JOIN student_progress p ON p.student_id = u.id
         WHERE u.id = ? AND u.role = 'siswa'
         LIMIT 1`
      )
      .bind(studentId)
      .first();

    if (
      !row ||
      Number(row.is_active) !== 1 ||
      typeof row.parent_pin_hash !== 'string' ||
      row.parent_pin_hash.trim().length === 0
    ) {
      await recordParentPinFailure(request, studentId);
      return jsonResponse(
        { error: INVALID_LOGIN_MSG },
        { status: 401, d1Metrics: db }
      );
    }

    const pinValid = await verifyPassword(rawPin, row.parent_pin_hash);
    if (!pinValid) {
      const failState = await recordParentPinFailure(request, studentId);
      const remaining = Math.max(0, 5 - failState.failures);
      const msg = failState.blocked
        ? 'PIN salah 5 kali. Akses sementara dibatasi 15 menit. Hubungi Admin LPK Libra jika lupa PIN.'
        : `${INVALID_LOGIN_MSG} (Sisa percobaan: ${remaining})`;
      return jsonResponse(
        { error: msg },
        { status: failState.blocked ? 429 : 401, d1Metrics: db }
      );
    }

    await clearParentPinFailures(request, studentId);

    const token = await signParentSessionJwt(
      { studentId: row.id, displayName: row.display_name },
      env.JWT_SECRET
    );
    const cookie = buildParentSessionCookie(token, {
      isSecure: isSecureRequest(request),
    });

    return jsonResponse(
      {
        parent_session: {
          role: 'orang_tua',
          student_id: row.id,
          student_code: formatStudentCode(row.id),
          display_name: row.display_name,
        },
      },
      {
        status: 200,
        headers: { 'Set-Cookie': cookie },
        d1Metrics: db,
      }
    );
  } catch {
    return jsonResponse(
      { error: 'Terjadi kesalahan saat memverifikasi akses orang tua.' },
      { status: 500, d1Metrics: db }
    );
  }
}
