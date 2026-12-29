/**
 * POST /api/auth/forgot-password/reset
 * Endpoint publik langkah 2 Lupa Password:
 * - Rate limit ketat maksimal 5 kali gagal / 15 menit per IP+login_id via Edge Cache
 *   (0 transaksi D1 saat limit tercapai, kembalikan HTTP 429).
 * - Baca 1 baris via idx_users_login_id, normalisasi jawaban, verifikasi PBKDF2 constant-time.
 * - Jika cocok: update password_hash baru + row_version + 1 (1 Write D1) dan hapus counter gagal.
 * - Jika salah: naikkan counter gagal di Edge Cache dan kembalikan HTTP 400.
 */

import { DbUnavailableError, jsonResponse, requireDb } from '../../../_lib/auth.js';
import {
  hashPassword,
  normalizeSecretAnswer,
  verifySecretAnswer,
} from '../../../_lib/crypto.js';
import { createD1Tracker } from '../../../_lib/d1Metrics.js';
import {
  MIN_PASSWORD_LENGTH,
  RECOVERY_RATE_LIMIT_MAX,
  buildRecoveryRateKey,
  clearRecoveryRateState,
  getRecoveryRateState,
  incrementRecoveryRateState,
} from '../../../_lib/profileHelper.js';

const RATE_LIMIT_NAMESPACE = 'fp_reset_rl';

export async function onRequestPost({ request, env }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse(
      { error: 'Format data reset kata sandi tidak valid.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return jsonResponse(
      { error: 'Format data reset kata sandi tidak valid.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  const loginId = typeof body.login_id === 'string' ? body.login_id.trim() : '';
  const secretAnswer =
    typeof body.secret_answer === 'string' ? body.secret_answer : '';
  const newPassword =
    typeof body.new_password === 'string' ? body.new_password : '';

  if (loginId.length === 0 || loginId.length > 100) {
    return jsonResponse(
      { error: 'Email atau ID login wajib diisi.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  if (normalizeSecretAnswer(secretAnswer).length < 2) {
    return jsonResponse(
      { error: 'Jawaban pertanyaan rahasia wajib diisi.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  if (newPassword.length < MIN_PASSWORD_LENGTH) {
    return jsonResponse(
      { error: `Kata sandi baru minimal ${MIN_PASSWORD_LENGTH} karakter.` },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  const rateKey = buildRecoveryRateKey(request, loginId);
  const rateState = await getRecoveryRateState(RATE_LIMIT_NAMESPACE, rateKey);
  if (rateState.count >= RECOVERY_RATE_LIMIT_MAX) {
    const retryAfter = Math.max(1, Math.ceil((rateState.resetAt - Date.now()) / 1000));
    return jsonResponse(
      {
        error:
          'Terlalu banyak percobaan gagal reset kata sandi. Silakan tunggu 15 menit atau hubungi Admin LPK Libra.',
        code: 'RATE_LIMITED',
      },
      {
        status: 429,
        headers: { 'Retry-After': String(retryAfter) },
        d1Metrics: { reads: 0, writes: 0 },
      }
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
      .prepare(
        'SELECT id, secret_question, secret_answer_hash, is_active FROM users WHERE login_id = ? LIMIT 1'
      )
      .bind(loginId)
      .first();

    const canRecover = Boolean(
      user &&
        Number(user.is_active) === 1 &&
        typeof user.secret_question === 'string' &&
        user.secret_question.trim().length > 0 &&
        typeof user.secret_answer_hash === 'string' &&
        user.secret_answer_hash.trim().length > 0
    );

    if (!canRecover) {
      await incrementRecoveryRateState(RATE_LIMIT_NAMESPACE, rateKey, rateState);
      return jsonResponse(
        {
          error:
            'Akun tidak valid atau belum mengatur pertanyaan rahasia. Hubungi Admin LPK Libra untuk bantuan reset manual.',
        },
        { status: 400, d1Metrics: d1 }
      );
    }

    const answerMatches = await verifySecretAnswer(
      secretAnswer,
      user.secret_answer_hash
    );
    if (!answerMatches) {
      const updatedRate = await incrementRecoveryRateState(
        RATE_LIMIT_NAMESPACE,
        rateKey,
        rateState
      );
      const remaining = Math.max(0, RECOVERY_RATE_LIMIT_MAX - updatedRate.count);
      return jsonResponse(
        {
          error:
            remaining > 0
              ? `Jawaban pertanyaan rahasia tidak cocok. Sisa percobaan: ${remaining} kali.`
              : 'Jawaban pertanyaan rahasia tidak cocok. Batas percobaan tercapai; silakan tunggu 15 menit atau hubungi Admin LPK Libra.',
        },
        { status: 400, d1Metrics: d1 }
      );
    }

    const nextPasswordHash = await hashPassword(newPassword);
    const nowIso = new Date().toISOString();

    await d1
      .prepare(
        `UPDATE users
         SET password_hash = ?,
             row_version = row_version + 1,
             updated_at = ?
         WHERE id = ?`
      )
      .bind(nextPasswordHash, nowIso, user.id)
      .run();

    await clearRecoveryRateState(RATE_LIMIT_NAMESPACE, rateKey);

    return jsonResponse(
      {
        reset: true,
        message:
          'Kata sandi berhasil direset. Silakan masuk kembali menggunakan kata sandi baru Anda.',
      },
      { status: 200, d1Metrics: d1 }
    );
  } catch {
    return jsonResponse(
      { error: 'Terjadi kesalahan saat mereset kata sandi.' },
      { status: 500, d1Metrics: d1 }
    );
  }
}
