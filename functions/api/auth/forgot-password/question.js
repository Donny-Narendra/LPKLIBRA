/**
 * POST /api/auth/forgot-password/question
 * Endpoint publik langkah 1 Lupa Password:
 * - Rate limit ketat maksimal 5 percobaan / 15 menit per IP+login_id via Cloudflare Edge Cache
 *   (0 transaksi D1 saat limit tercapai, kembalikan HTTP 429).
 * - Baca tepat 1 baris memakai indeks unik idx_users_login_id.
 */

import { DbUnavailableError, jsonResponse, requireDb } from '../../../_lib/auth.js';
import { createD1Tracker } from '../../../_lib/d1Metrics.js';
import {
  RECOVERY_RATE_LIMIT_MAX,
  buildRecoveryRateKey,
  getRecoveryRateState,
  incrementRecoveryRateState,
} from '../../../_lib/profileHelper.js';

const RATE_LIMIT_NAMESPACE = 'fp_question_rl';
const FALLBACK_CONTACT_ADMIN_MESSAGE =
  'Akun tidak ditemukan atau belum mengatur pertanyaan rahasia. Silakan hubungi Admin LPK Libra untuk bantuan reset kata sandi manual.';

export async function onRequestPost({ request, env }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse(
      { error: 'Format permintaan tidak valid.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  const loginId =
    body && typeof body === 'object' && typeof body.login_id === 'string'
      ? body.login_id.trim()
      : '';

  if (loginId.length === 0 || loginId.length > 100) {
    return jsonResponse(
      { error: 'Email atau ID login wajib diisi.' },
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
          'Terlalu banyak percobaan pencarian akun. Mohon tunggu beberapa menit sebelum mencoba lagi.',
        code: 'RATE_LIMITED',
      },
      {
        status: 429,
        headers: { 'Retry-After': String(retryAfter) },
        d1Metrics: { reads: 0, writes: 0 },
      }
    );
  }

  await incrementRecoveryRateState(RATE_LIMIT_NAMESPACE, rateKey, rateState);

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

    const hasQuestion = Boolean(
      user &&
        Number(user.is_active) === 1 &&
        typeof user.secret_question === 'string' &&
        user.secret_question.trim().length > 0 &&
        typeof user.secret_answer_hash === 'string' &&
        user.secret_answer_hash.trim().length > 0
    );

    if (!hasQuestion) {
      return jsonResponse(
        {
          has_question: false,
          message: FALLBACK_CONTACT_ADMIN_MESSAGE,
        },
        { status: 200, d1Metrics: d1 }
      );
    }

    return jsonResponse(
      {
        has_question: true,
        secret_question: user.secret_question,
      },
      { status: 200, d1Metrics: d1 }
    );
  } catch {
    return jsonResponse(
      { error: 'Terjadi kesalahan saat memeriksa pertanyaan rahasia akun.' },
      { status: 500, d1Metrics: d1 }
    );
  }
}
