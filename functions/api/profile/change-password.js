/**
 * POST /api/profile/change-password
 * Ganti kata sandi mandiri untuk seluruh peran terautentikasi (admin, instruktur, siswa).
 * - user_id murni dari JWT cookie HttpOnly (auth.userId).
 * - Validasi current_password cocok, new_password >= 8 karakter & berbeda dari password lama.
 * - 1 Read D1, 1 Write D1 (PBKDF2-SHA256 + row_version + 1).
 */

import {
  AuthError,
  DbUnavailableError,
  jsonResponse,
  requireAuth,
  requireDb,
} from '../../_lib/auth.js';
import { hashPassword, verifyPassword } from '../../_lib/crypto.js';
import { createD1Tracker } from '../../_lib/d1Metrics.js';
import {
  ALLOWED_PROFILE_ROLES,
  MIN_PASSWORD_LENGTH,
} from '../../_lib/profileHelper.js';

export async function onRequestPost({ request, env }) {
  let auth;
  try {
    auth = await requireAuth(request, env, ALLOWED_PROFILE_ROLES);
  } catch (err) {
    if (err instanceof AuthError) return err.toResponse();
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
      { error: 'Format data ganti kata sandi tidak valid.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return jsonResponse(
      { error: 'Format data ganti kata sandi tidak valid.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  const currentPassword =
    typeof body.current_password === 'string' ? body.current_password : '';
  const newPassword =
    typeof body.new_password === 'string' ? body.new_password : '';

  if (currentPassword.length === 0) {
    return jsonResponse(
      { error: 'Kata sandi saat ini wajib diisi.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  if (newPassword.length < MIN_PASSWORD_LENGTH) {
    return jsonResponse(
      { error: `Kata sandi baru minimal ${MIN_PASSWORD_LENGTH} karakter.` },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  if (newPassword === currentPassword) {
    return jsonResponse(
      { error: 'Kata sandi baru harus berbeda dari kata sandi saat ini.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  let db;
  try {
    db = requireDb(env);
  } catch (err) {
    if (err instanceof DbUnavailableError) return err.toResponse();
    return jsonResponse(
      { error: 'Layanan basis data tidak tersedia.' },
      { status: 503, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  const d1 = createD1Tracker(db);

  try {
    const user = await d1
      .prepare('SELECT id, password_hash, row_version FROM users WHERE id = ? LIMIT 1')
      .bind(auth.userId)
      .first();

    if (!user) {
      return jsonResponse(
        { error: 'Akun pengguna tidak ditemukan.' },
        { status: 404, d1Metrics: d1 }
      );
    }

    const valid = await verifyPassword(currentPassword, user.password_hash);
    if (!valid) {
      return jsonResponse(
        { error: 'Kata sandi saat ini tidak cocok.' },
        { status: 400, d1Metrics: d1 }
      );
    }

    const nextHash = await hashPassword(newPassword);
    const nowIso = new Date().toISOString();

    await d1
      .prepare(
        `UPDATE users
         SET password_hash = ?,
             row_version = row_version + 1,
             updated_at = ?
         WHERE id = ?`
      )
      .bind(nextHash, nowIso, auth.userId)
      .run();

    return jsonResponse(
      {
        updated: true,
        row_version: Number(user.row_version) + 1,
        message: 'Kata sandi berhasil diperbarui.',
      },
      { status: 200, d1Metrics: d1 }
    );
  } catch {
    return jsonResponse(
      { error: 'Gagal memperbarui kata sandi.' },
      { status: 500, d1Metrics: d1 }
    );
  }
}
