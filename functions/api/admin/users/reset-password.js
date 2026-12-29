/**
 * POST /api/admin/users/reset-password
 * Reset password manual darurat KHUSUS Admin dengan pencegahan ekstra berlapis:
 * - Lapis awal (0 Read D1):
 *   1. Hanya role === 'admin' dari JWT HttpOnly (selain itu HTTP 403).
 *   2. Dilarang mereset akun sendiri (user_id === jwt.sub -> HTTP 400).
 *   3. Wajib acknowledged_risk === true, admin_password, confirm_login_id,
 *      new_password min 8 karakter tanpa spasi awal/akhir.
 *   4. Rate limit percobaan admin_password salah maks 5x / 15 menit per jwt.sub + IP
 *      memakai Cloudflare Edge Cache (HTTP 429, 0 transaksi D1 saat terblokir).
 * - Lapis 2 (1 Read D1 via PK): verifikasi password_hash Admin (PBKDF2-SHA256).
 * - Lapis 3 (1 Read D1 via PK): baca target & cocokkan confirm_login_id (case-insensitive trim).
 * - Lapis 4 (1 Write D1): atomic UPDATE password_hash (+ optional clear secret_question/hash)
 *   + row_version = row_version + 1 + bersihkan rate-limit lupa password target di Edge Cache.
 */

import {
  AuthError,
  DbUnavailableError,
  jsonResponse,
  requireAuth,
  requireDb,
} from '../../../_lib/auth.js';
import { hashPassword, verifyPassword } from '../../../_lib/crypto.js';
import { createD1Tracker } from '../../../_lib/d1Metrics.js';
import {
  MIN_PASSWORD_LENGTH,
  RECOVERY_RATE_LIMIT_MAX,
  buildRecoveryRateKey,
  clearRecoveryRateState,
  getClientIp,
  getRecoveryRateState,
  incrementRecoveryRateState,
} from '../../../_lib/profileHelper.js';

const ADMIN_PWD_RATE_NAMESPACE = 'admin_reset_pwd_rl';
const FP_RESET_RATE_NAMESPACE = 'fp_reset_rl';
const FP_QUESTION_RATE_NAMESPACE = 'fp_question_rl';

export async function onRequestPost({ request, env }) {
  // 1. Verifikasi JWT stateless KHUSUS Admin (0 Read D1)
  let auth;
  try {
    auth = await requireAuth(request, env, ['admin']);
  } catch (err) {
    if (err instanceof AuthError) {
      return err.toResponse();
    }
    return jsonResponse(
      { error: 'Terjadi kesalahan saat memverifikasi sesi.' },
      { status: 500, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  // 2. Parse & validasi payload awal (0 Read D1)
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse(
      { error: 'Format data reset password tidak valid.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return jsonResponse(
      { error: 'Format data reset password tidak valid.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  const targetUserId = typeof body.user_id === 'string' ? body.user_id.trim() : '';
  const confirmLoginId =
    typeof body.confirm_login_id === 'string' ? body.confirm_login_id.trim() : '';
  const adminPassword =
    typeof body.admin_password === 'string' ? body.admin_password : '';
  const newPassword =
    typeof body.new_password === 'string' ? body.new_password : '';
  const clearSecretQuestion = body.clear_secret_question === true;
  const acknowledgedRisk = body.acknowledged_risk === true;

  if (!targetUserId) {
    return jsonResponse(
      { error: 'ID pengguna target wajib diisi.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  if (targetUserId === auth.userId) {
    return jsonResponse(
      {
        error:
          'Anda tidak dapat mereset kata sandi akun sendiri melalui fitur ini. Gunakan menu Profil & Keamanan.',
      },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  if (!acknowledgedRisk) {
    return jsonResponse(
      {
        error:
          'Anda wajib menyetujui pernyataan risiko sebelum mereset kata sandi pengguna.',
      },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  if (confirmLoginId.length === 0) {
    return jsonResponse(
      { error: 'Konfirmasi login_id target wajib diisi.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  if (adminPassword.length === 0) {
    return jsonResponse(
      { error: 'Password Admin saat ini wajib diisi untuk verifikasi otoritas.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  if (newPassword.length < MIN_PASSWORD_LENGTH) {
    return jsonResponse(
      { error: `Password baru minimal ${MIN_PASSWORD_LENGTH} karakter.` },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  if (newPassword !== newPassword.trim()) {
    return jsonResponse(
      { error: 'Password baru tidak boleh diawali atau diakhiri spasi.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  // 3. Rate limit percobaan admin_password salah maks 5x / 15 menit per jwt.sub + IP (0 Read D1 saat terblokir)
  const adminRateKey = `${getClientIp(request)}::${auth.userId}`;
  const rateState = await getRecoveryRateState(ADMIN_PWD_RATE_NAMESPACE, adminRateKey);
  if (rateState.count >= RECOVERY_RATE_LIMIT_MAX) {
    const retryAfter = Math.max(1, Math.ceil((rateState.resetAt - Date.now()) / 1000));
    return jsonResponse(
      {
        error:
          'Terlalu banyak percobaan Password Admin salah. Fitur reset terkunci selama 15 menit demi keamanan.',
        code: 'RATE_LIMITED',
      },
      {
        status: 429,
        headers: { 'Retry-After': String(retryAfter) },
        d1Metrics: { reads: 0, writes: 0 },
      }
    );
  }

  // 4. Pastikan binding D1 tersedia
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
    // 5. Verifikasi Password Admin (1 Read D1 via Primary Key)
    const adminRow = await d1
      .prepare('SELECT id, password_hash, is_active FROM users WHERE id = ? LIMIT 1')
      .bind(auth.userId)
      .first();

    if (!adminRow || Number(adminRow.is_active) !== 1) {
      return jsonResponse(
        { error: 'Akun Admin tidak aktif atau tidak ditemukan.' },
        { status: 403, d1Metrics: d1 }
      );
    }

    const adminPasswordValid = await verifyPassword(
      adminPassword,
      adminRow.password_hash
    );

    if (!adminPasswordValid) {
      const updatedRate = await incrementRecoveryRateState(
        ADMIN_PWD_RATE_NAMESPACE,
        adminRateKey,
        rateState
      );
      const remaining = Math.max(0, RECOVERY_RATE_LIMIT_MAX - updatedRate.count);
      return jsonResponse(
        {
          error:
            remaining > 0
              ? `Password Admin tidak sesuai. Sisa percobaan: ${remaining} kali.`
              : 'Password Admin tidak sesuai. Batas percobaan tercapai; coba lagi dalam 15 menit.',
          code: 'INVALID_ADMIN_PASSWORD',
        },
        { status: 401, d1Metrics: d1 }
      );
    }

    // Password Admin valid -> bersihkan counter gagal Admin
    if (rateState.count > 0) {
      await clearRecoveryRateState(ADMIN_PWD_RATE_NAMESPACE, adminRateKey);
    }

    // 6. Verifikasi Target & Kecocokan confirm_login_id (1 Read D1 via Primary Key)
    const targetRow = await d1
      .prepare(
        'SELECT id, login_id, display_name, role, row_version FROM users WHERE id = ? LIMIT 1'
      )
      .bind(targetUserId)
      .first();

    if (!targetRow) {
      return jsonResponse(
        { error: 'Akun pengguna target tidak ditemukan.' },
        { status: 404, d1Metrics: d1 }
      );
    }

    const expectedLoginId = String(targetRow.login_id || '').trim().toLowerCase();
    if (confirmLoginId.toLowerCase() !== expectedLoginId) {
      return jsonResponse(
        { error: 'Konfirmasi login_id target tidak sesuai.' },
        { status: 400, d1Metrics: d1 }
      );
    }

    // 7. Eksekusi Reset (1 Write D1 atomik)
    const nextPasswordHash = await hashPassword(newPassword);

    if (clearSecretQuestion) {
      await d1
        .prepare(
          `UPDATE users
           SET password_hash = ?,
               secret_question = NULL,
               secret_answer_hash = NULL,
               row_version = row_version + 1,
               updated_at = datetime('now')
           WHERE id = ?`
        )
        .bind(nextPasswordHash, targetRow.id)
        .run();
    } else {
      await d1
        .prepare(
          `UPDATE users
           SET password_hash = ?,
               row_version = row_version + 1,
               updated_at = datetime('now')
           WHERE id = ?`
        )
        .bind(nextPasswordHash, targetRow.id)
        .run();
    }

    // Bersihkan kunci rate-limit lupa password milik target.login_id di Edge Cache (bila ada)
    const targetRateKey = buildRecoveryRateKey(request, targetRow.login_id);
    await Promise.all([
      clearRecoveryRateState(FP_RESET_RATE_NAMESPACE, targetRateKey),
      clearRecoveryRateState(FP_QUESTION_RATE_NAMESPACE, targetRateKey),
    ]);

    const nextRowVersion = Number(targetRow.row_version || 1) + 1;

    return jsonResponse(
      {
        ok: true,
        user_id: targetRow.id,
        login_id: targetRow.login_id,
        display_name: targetRow.display_name,
        role: targetRow.role,
        cleared_secret_question: clearSecretQuestion,
        row_version: nextRowVersion,
      },
      { status: 200, d1Metrics: d1 }
    );
  } catch {
    return jsonResponse(
      { error: 'Terjadi kesalahan saat mereset kata sandi pengguna.' },
      { status: 500, d1Metrics: d1 }
    );
  }
}
