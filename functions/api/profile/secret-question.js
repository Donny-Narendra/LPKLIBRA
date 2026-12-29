/**
 * POST /api/profile/secret-question
 * Mengatur atau memperbarui Pertanyaan Rahasia pemulihan akun (admin, instruktur, siswa).
 * - user_id murni dari JWT cookie HttpOnly (auth.userId).
 * - Wajib verifikasi current_password terlebih dahulu demi keamanan komputer lab bersama.
 * - Jawaban WAJIB dinormalisasi & di-hash satu arah dengan PBKDF2-SHA256 + salt acak.
 * - 1 Read D1, 1 Write D1.
 */

import {
  AuthError,
  DbUnavailableError,
  jsonResponse,
  requireAuth,
  requireDb,
} from '../../_lib/auth.js';
import {
  hashSecretAnswer,
  normalizeSecretAnswer,
  verifyPassword,
} from '../../_lib/crypto.js';
import { createD1Tracker } from '../../_lib/d1Metrics.js';
import { ALLOWED_PROFILE_ROLES } from '../../_lib/profileHelper.js';

const MIN_QUESTION_LEN = 10;
const MAX_QUESTION_LEN = 160;
const MIN_ANSWER_LEN = 2;
const MAX_ANSWER_LEN = 200;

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
      { error: 'Format data pertanyaan rahasia tidak valid.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return jsonResponse(
      { error: 'Format data pertanyaan rahasia tidak valid.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  const currentPassword =
    typeof body.current_password === 'string' ? body.current_password : '';
  const secretQuestion =
    typeof body.secret_question === 'string'
      ? body.secret_question.trim().replace(/\s+/g, ' ')
      : '';
  const rawSecretAnswer =
    typeof body.secret_answer === 'string' ? body.secret_answer : '';
  const normalizedAnswer = normalizeSecretAnswer(rawSecretAnswer);

  if (currentPassword.length === 0) {
    return jsonResponse(
      { error: 'Kata sandi saat ini wajib diisi untuk mengatur pertanyaan rahasia.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  if (secretQuestion.length < MIN_QUESTION_LEN || secretQuestion.length > MAX_QUESTION_LEN) {
    return jsonResponse(
      {
        error: `Pertanyaan rahasia wajib diisi antara ${MIN_QUESTION_LEN} hingga ${MAX_QUESTION_LEN} karakter.`,
      },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  if (normalizedAnswer.length < MIN_ANSWER_LEN || normalizedAnswer.length > MAX_ANSWER_LEN) {
    return jsonResponse(
      {
        error: `Jawaban pertanyaan rahasia wajib diisi antara ${MIN_ANSWER_LEN} hingga ${MAX_ANSWER_LEN} karakter.`,
      },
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

    const passwordValid = await verifyPassword(currentPassword, user.password_hash);
    if (!passwordValid) {
      return jsonResponse(
        { error: 'Kata sandi saat ini tidak cocok.' },
        { status: 400, d1Metrics: d1 }
      );
    }

    const answerHash = await hashSecretAnswer(normalizedAnswer);
    const nowIso = new Date().toISOString();

    await d1
      .prepare(
        `UPDATE users
         SET secret_question = ?,
             secret_answer_hash = ?,
             row_version = row_version + 1,
             updated_at = ?
         WHERE id = ?`
      )
      .bind(secretQuestion, answerHash, nowIso, auth.userId)
      .run();

    return jsonResponse(
      {
        saved: true,
        secret_question: secretQuestion,
        has_secret_question: true,
        row_version: Number(user.row_version) + 1,
        message: 'Pertanyaan rahasia pemulihan akun berhasil disimpan.',
      },
      { status: 200, d1Metrics: d1 }
    );
  } catch {
    return jsonResponse(
      { error: 'Gagal menyimpan pertanyaan rahasia.' },
      { status: 500, d1Metrics: d1 }
    );
  }
}
