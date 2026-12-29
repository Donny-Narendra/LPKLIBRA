/**
 * POST /api/auth/login
 * Autentikasi 1 Read D1 (via unique index idx_users_login_id), 0 Write D1.
 * Menerbitkan stateless HS256 JWT di cookie HttpOnly; SameSite=Lax (+ Secure di HTTPS).
 */

import { jsonResponse } from '../../_lib/auth.js';
import { verifyPassword } from '../../_lib/crypto.js';
import { createD1Tracker } from '../../_lib/d1Metrics.js';
import {
  DEFAULT_SESSION_TTL_SECONDS,
  LAB_SESSION_TTL_SECONDS,
  buildSessionCookie,
  isSecureRequest,
  signJwt,
} from '../../_lib/jwt.js';

const INVALID_CREDENTIALS_MESSAGE = 'ID login atau kata sandi tidak valid.';

export async function onRequestPost({ request, env }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse(
      { error: 'Format data login tidak valid.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return jsonResponse(
      { error: 'Format data login tidak valid.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  const rawLoginId = body.login_id;
  const rawPassword = body.password;
  const isLab = Boolean(body.shared_computer);

  if (typeof rawLoginId !== 'string' || rawLoginId.trim().length === 0) {
    return jsonResponse(
      { error: 'ID login dan kata sandi wajib diisi.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }
  if (typeof rawPassword !== 'string' || rawPassword.length === 0) {
    return jsonResponse(
      { error: 'ID login dan kata sandi wajib diisi.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  if (typeof env?.JWT_SECRET !== 'string' || env.JWT_SECRET.length === 0) {
    return jsonResponse(
      { error: 'Konfigurasi keamanan sesi server belum lengkap.' },
      { status: 500, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  if (!env?.DB) {
    return jsonResponse(
      { error: 'Layanan basis data Cloudflare D1 (env.DB) tidak tersedia.', code: 'D1_UNAVAILABLE' },
      { status: 503, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  const cleanLoginId = rawLoginId.trim();
  const d1 = createD1Tracker(env.DB);

  try {
    // Tepat 1 Read D1 melalui indeks unik idx_users_login_id; 0 Write (tanpa last_active/log).
    const user = await d1
      .prepare(
        'SELECT id, login_id, role, display_name, avatar_url, password_hash, is_active FROM users WHERE login_id = ? LIMIT 1'
      )
      .bind(cleanLoginId)
      .first();

    if (!user || Number(user.is_active) !== 1) {
      return jsonResponse(
        { error: INVALID_CREDENTIALS_MESSAGE },
        { status: 401, d1Metrics: d1 }
      );
    }

    const passwordValid = await verifyPassword(rawPassword, user.password_hash);
    if (!passwordValid) {
      return jsonResponse(
        { error: INVALID_CREDENTIALS_MESSAGE },
        { status: 401, d1Metrics: d1 }
      );
    }

    const ttlSeconds = isLab ? LAB_SESSION_TTL_SECONDS : DEFAULT_SESSION_TTL_SECONDS;
    const token = await signJwt(
      {
        sub: user.id,
        role: user.role,
        name: user.display_name,
        login_id: user.login_id,
        lab: isLab,
      },
      env.JWT_SECRET,
      ttlSeconds
    );

    const cookie = buildSessionCookie(token, {
      isSecure: isSecureRequest(request),
      isLabComputer: isLab,
      maxAgeSeconds: ttlSeconds,
    });

    return jsonResponse(
      {
        user: {
          id: user.id,
          login_id: user.login_id,
          role: user.role,
          display_name: user.display_name,
          avatar_url: user.avatar_url || '',
          lab: isLab,
        },
      },
      {
        status: 200,
        headers: { 'Set-Cookie': cookie },
        d1Metrics: d1,
      }
    );
  } catch {
    return jsonResponse(
      { error: 'Terjadi kesalahan saat memproses login.' },
      { status: 500, d1Metrics: d1 }
    );
  }
}
