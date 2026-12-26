/**
 * GET /api/admin/users
 * Daftar & pencarian eksak akun terpaginasi (hard-cap limit <= 20).
 * Menggunakan idx_users_role_active untuk listing dan idx_users_login_id / contact_blind_index
 * untuk pencarian eksak (tanpa LIKE '%...%'). Tidak pernah mengembalikan password_hash.
 *
 * POST /api/admin/users
 * Buat akun baru dengan PBKDF2-SHA256, enkripsi kontak AES-GCM-256 + blind index HMAC-SHA256,
 * dan pembaruan counter global_summary secara atomik dalam DB.batch.
 */

import { AuthError, jsonResponse, requireAuth } from '../../_lib/auth.js';
import {
  computeBlindIndex,
  decryptContact,
  encryptContact,
  hashPassword,
} from '../../_lib/crypto.js';
import { createD1Tracker } from '../../_lib/d1Metrics.js';

const ALLOWED_ROLES = new Set(['admin', 'instruktur', 'siswa']);
const MAX_LIMIT = 20;
const MIN_PASSWORD_LENGTH = 8;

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

function isDuplicateLoginError(err) {
  const message = String(err?.message || '').toLowerCase();
  return (
    message.includes('unique constraint failed') ||
    message.includes('idx_users_login_id') ||
    (message.includes('unique') && message.includes('login_id'))
  );
}

async function formatAdminUserRow(row, encKeyB64) {
  let contact = null;
  if (row.contact_encrypted && typeof encKeyB64 === 'string' && encKeyB64.trim().length > 0) {
    try {
      contact = await decryptContact(row.contact_encrypted, encKeyB64);
    } catch {
      contact = null;
    }
  }

  return {
    id: row.id,
    login_id: row.login_id,
    role: row.role,
    display_name: row.display_name,
    contact,
    is_active: Number(row.is_active),
    row_version: Number(row.row_version),
    updated_at: row.updated_at,
  };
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
  const rawRole = url.searchParams.get('role');
  const role = rawRole === null || rawRole.trim() === '' ? 'siswa' : rawRole.trim();
  if (!ALLOWED_ROLES.has(role)) {
    return jsonResponse(
      { error: 'Parameter peran (role) tidak valid.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  const rawActive = url.searchParams.get('is_active');
  let isActive = 1;
  if (rawActive !== null && rawActive.trim() !== '') {
    if (rawActive.trim() === '0') {
      isActive = 0;
    } else if (rawActive.trim() === '1') {
      isActive = 1;
    } else {
      return jsonResponse(
        { error: 'Parameter status aktif (is_active) harus 0 atau 1.' },
        { status: 400, d1Metrics: { reads: 0, writes: 0 } }
      );
    }
  }

  const q = (url.searchParams.get('q') || '').trim();
  const page = parsePage(url.searchParams.get('page'));
  const limit = clampLimit(url.searchParams.get('limit'));
  const offset = (page - 1) * limit;

  const d1 = createD1Tracker(env.DB);

  try {
    let rows = [];

    if (q.length > 0) {
      if (typeof env?.CONTACT_HMAC_KEY_B64 !== 'string' || env.CONTACT_HMAC_KEY_B64.trim().length === 0) {
        return jsonResponse(
          { error: 'Konfigurasi kunci blind index kontak belum lengkap.' },
          { status: 500, d1Metrics: d1 }
        );
      }

      const blindIdx = await computeBlindIndex(q, env.CONTACT_HMAC_KEY_B64);

      if (blindIdx) {
        const result = await d1
          .prepare(
            `SELECT id, login_id, role, display_name, contact_encrypted, is_active, row_version, updated_at
             FROM users
             WHERE login_id = ? OR contact_blind_index = ?
             LIMIT ?`
          )
          .bind(q, blindIdx, limit)
          .all();
        rows = Array.isArray(result?.results) ? result.results : [];
      } else {
        const result = await d1
          .prepare(
            `SELECT id, login_id, role, display_name, contact_encrypted, is_active, row_version, updated_at
             FROM users
             WHERE login_id = ?
             LIMIT ?`
          )
          .bind(q, limit)
          .all();
        rows = Array.isArray(result?.results) ? result.results : [];
      }
    } else {
      const result = await d1
        .prepare(
          `SELECT id, login_id, role, display_name, contact_encrypted, is_active, row_version, updated_at
           FROM users
           WHERE role = ? AND is_active = ?
           ORDER BY updated_at DESC
           LIMIT ? OFFSET ?`
        )
        .bind(role, isActive, limit, offset)
        .all();
      rows = Array.isArray(result?.results) ? result.results : [];
    }

    const users = await Promise.all(
      rows.map((row) => formatAdminUserRow(row, env?.CONTACT_ENC_KEY_B64))
    );

    return jsonResponse(
      {
        users,
        page: q.length > 0 ? 1 : page,
        limit,
        query: q.length > 0 ? q : null,
      },
      { status: 200, d1Metrics: d1 }
    );
  } catch {
    return jsonResponse(
      { error: 'Gagal memuat daftar akun pengguna.' },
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
      { error: 'Format data akun tidak valid.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return jsonResponse(
      { error: 'Format data akun tidak valid.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  const loginId = typeof body.login_id === 'string' ? body.login_id.trim() : '';
  const role = typeof body.role === 'string' ? body.role.trim() : '';
  const displayName = typeof body.display_name === 'string' ? body.display_name.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const hasRawContact = body.contact !== undefined && body.contact !== null;
  const cleanContact = hasRawContact ? String(body.contact).trim() : '';

  if (loginId.length === 0 || loginId.length > 100) {
    return jsonResponse(
      { error: 'ID login wajib diisi (maksimal 100 karakter).' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }
  if (!ALLOWED_ROLES.has(role)) {
    return jsonResponse(
      { error: 'Peran harus salah satu dari: admin, instruktur, siswa.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }
  if (displayName.length === 0 || displayName.length > 120) {
    return jsonResponse(
      { error: 'Nama tampilan wajib diisi (maksimal 120 karakter).' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return jsonResponse(
      { error: 'Kata sandi minimal 8 karakter.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  if (!env?.DB) {
    return jsonResponse(
      { error: 'Layanan basis data Cloudflare D1 (env.DB) tidak tersedia.', code: 'D1_UNAVAILABLE' },
      { status: 503, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  if (cleanContact.length > 0) {
    if (
      typeof env?.CONTACT_ENC_KEY_B64 !== 'string' ||
      env.CONTACT_ENC_KEY_B64.trim().length === 0 ||
      typeof env?.CONTACT_HMAC_KEY_B64 !== 'string' ||
      env.CONTACT_HMAC_KEY_B64.trim().length === 0
    ) {
      return jsonResponse(
        { error: 'Konfigurasi kunci enkripsi kontak belum lengkap.' },
        { status: 500, d1Metrics: { reads: 0, writes: 0 } }
      );
    }
  }

  const d1 = createD1Tracker(env.DB);

  try {
    const passwordHash = await hashPassword(password);
    const contactEncrypted =
      cleanContact.length > 0
        ? await encryptContact(cleanContact, env.CONTACT_ENC_KEY_B64)
        : null;
    const contactBlindIndex =
      cleanContact.length > 0
        ? await computeBlindIndex(cleanContact, env.CONTACT_HMAC_KEY_B64)
        : null;

    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    const statements = [
      d1
        .prepare(
          `INSERT INTO users (
            id, login_id, role, display_name, password_hash,
            contact_encrypted, contact_blind_index, is_active, row_version, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1, ?)`
        )
        .bind(
          id,
          loginId,
          role,
          displayName,
          passwordHash,
          contactEncrypted,
          contactBlindIndex,
          now
        ),
    ];

    if (role === 'siswa') {
      statements.push(
        d1
          .prepare(
            `UPDATE global_summary
             SET active_students_count = active_students_count + 1, updated_at = ?
             WHERE key = 'singleton'`
          )
          .bind(now)
      );
    }

    await d1.batch(statements);

    return jsonResponse(
      {
        user: {
          id,
          login_id: loginId,
          role,
          display_name: displayName,
          contact: cleanContact.length > 0 ? cleanContact : null,
          is_active: 1,
          row_version: 1,
          updated_at: now,
        },
      },
      { status: 201, d1Metrics: d1 }
    );
  } catch (err) {
    if (isDuplicateLoginError(err)) {
      return jsonResponse(
        { error: 'ID login sudah terdaftar. Gunakan ID login lain.' },
        { status: 409, d1Metrics: d1 }
      );
    }
    return jsonResponse(
      { error: 'Gagal membuat akun pengguna baru.' },
      { status: 500, d1Metrics: d1 }
    );
  }
}
