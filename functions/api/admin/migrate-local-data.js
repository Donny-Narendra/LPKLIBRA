/**
 * POST /api/admin/migrate-local-data
 * Endpoint migrasi satu kali untuk memindahkan data user lama (dari export localStorage/mock
 * atau seed Admin awal) ke tabel `users` di Cloudflare D1.
 *
 * Perlindungan akses (salah satu wajib terpenuhi):
 * 1. Sesi Admin terautentikasi (cookie HttpOnly JWT dengan role = 'admin'), ATAU
 * 2. Header `X-Migration-Secret` cocok dengan `env.MIGRATION_SECRET` (constant-time), ATAU
 * 3. Mode bootstrap: tabel `users` di D1 masih 0 baris.
 *
 * Setiap user yang dimigrasi WAJIB diproses dengan fungsi kriptografi asli server:
 * - password_hash       : PBKDF2-SHA256 (100.000 iterasi + 16-byte random salt)
 * - contact_encrypted   : AES-GCM-256 (12-byte random IV)
 * - contact_blind_index : HMAC-SHA256 (hex lowercase)
 * Dan memperbarui counter `global_summary.active_students_count` dalam satu `DB.batch`.
 */

import { AuthError, jsonResponse, requireAuth } from '../../_lib/auth.js';
import {
  computeBlindIndex,
  constantTimeEqual,
  encryptContact,
  hashPassword,
} from '../../_lib/crypto.js';
import { createD1Tracker } from '../../_lib/d1Metrics.js';

const ALLOWED_ROLES = new Set(['admin', 'instruktur', 'siswa']);
const MAX_BATCH_USERS = 25;
const MIN_PASSWORD_LENGTH = 8;
const textEncoder = new TextEncoder();

function verifyMigrationSecret(request, env) {
  const configured = typeof env?.MIGRATION_SECRET === 'string' ? env.MIGRATION_SECRET.trim() : '';
  if (!configured) return false;
  const provided = (request.headers.get('X-Migration-Secret') || '').trim();
  if (!provided) return false;
  return constantTimeEqual(textEncoder.encode(provided), textEncoder.encode(configured));
}

function normalizeUserInput(raw, index) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, error: `Entri user ke-${index + 1} harus berupa objek JSON.` };
  }

  const rawLoginId =
    typeof raw.login_id === 'string'
      ? raw.login_id
      : typeof raw.email === 'string'
        ? raw.email
        : typeof raw.username === 'string'
          ? raw.username
          : '';
  const loginId = rawLoginId.trim();
  if (loginId.length === 0 || loginId.length > 100) {
    return {
      valid: false,
      error: `Entri ke-${index + 1}: login_id/email wajib diisi (maksimal 100 karakter).`,
    };
  }

  const rawName =
    typeof raw.display_name === 'string'
      ? raw.display_name
      : typeof raw.name === 'string'
        ? raw.name
        : typeof raw.nama === 'string'
          ? raw.nama
          : '';
  const displayName = rawName.trim();
  if (displayName.length === 0 || displayName.length > 120) {
    return {
      valid: false,
      error: `Entri ke-${index + 1} (${loginId}): display_name wajib diisi (maksimal 120 karakter).`,
    };
  }

  const rawRole = typeof raw.role === 'string' && raw.role.trim() ? raw.role.trim().toLowerCase() : 'siswa';
  if (!ALLOWED_ROLES.has(rawRole)) {
    return {
      valid: false,
      error: `Entri ke-${index + 1} (${loginId}): role harus salah satu dari admin, instruktur, atau siswa.`,
    };
  }

  const password = typeof raw.password === 'string' ? raw.password : '';
  if (password.length < MIN_PASSWORD_LENGTH) {
    return {
      valid: false,
      error: `Entri ke-${index + 1} (${loginId}): password wajib diisi minimal ${MIN_PASSWORD_LENGTH} karakter.`,
    };
  }

  const rawContact =
    raw.contact !== undefined && raw.contact !== null
      ? raw.contact
      : raw.whatsapp !== undefined && raw.whatsapp !== null
        ? raw.whatsapp
        : raw.phone !== undefined && raw.phone !== null
          ? raw.phone
          : raw.wa !== undefined && raw.wa !== null
            ? raw.wa
            : '';
  const contact = String(rawContact).trim();

  const isActive = raw.is_active === 0 || raw.is_active === false ? 0 : 1;

  return {
    valid: true,
    user: {
      login_id: loginId,
      display_name: displayName,
      role: rawRole,
      password,
      contact,
      is_active: isActive,
    },
  };
}

export async function onRequestPost({ request, env }) {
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

  // Verifikasi otorisasi: Admin terautentikasi, ATAU X-Migration-Secret valid, ATAU tabel users kosong (bootstrap).
  let authMode = null;
  let adminAuthErr = null;

  try {
    await requireAuth(request, env, ['admin']);
    authMode = 'admin_session';
  } catch (err) {
    adminAuthErr = err;
  }

  if (!authMode && verifyMigrationSecret(request, env)) {
    authMode = 'migration_secret';
  }

  if (!authMode) {
    try {
      const countRow = await d1.prepare('SELECT COUNT(*) AS cnt FROM users').first();
      if (Number(countRow?.cnt ?? -1) === 0) {
        authMode = 'empty_db_bootstrap';
      }
    } catch {
      return jsonResponse(
        { error: 'Gagal memeriksa status tabel users di Cloudflare D1.' },
        { status: 500, d1Metrics: d1 }
      );
    }
  }

  if (!authMode) {
    if (adminAuthErr instanceof AuthError) {
      return jsonResponse(
        {
          error:
            'Akses migrasi ditolak. Wajib login sebagai Admin, menyertakan X-Migration-Secret yang valid, atau tabel users masih kosong.',
        },
        { status: adminAuthErr.status, d1Metrics: d1 }
      );
    }
    return jsonResponse(
      { error: 'Akses migrasi tidak diizinkan.' },
      { status: 403, d1Metrics: d1 }
    );
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse(
      { error: 'Format payload migrasi harus berupa JSON yang valid.' },
      { status: 400, d1Metrics: d1 }
    );
  }

  const rawList = Array.isArray(body) ? body : body?.users;
  if (!Array.isArray(rawList) || rawList.length === 0) {
    return jsonResponse(
      { error: 'Field users wajib berupa array berisi minimal 1 akun untuk dimigrasi.' },
      { status: 400, d1Metrics: d1 }
    );
  }

  if (rawList.length > MAX_BATCH_USERS) {
    return jsonResponse(
      {
        error: `Maksimal ${MAX_BATCH_USERS} akun dapat dimigrasi per permintaan. Pecah menjadi beberapa batch.`,
      },
      { status: 400, d1Metrics: d1 }
    );
  }

  const normalizedUsers = [];
  const seenLoginIds = new Set();
  const duplicateInPayload = [];

  for (let i = 0; i < rawList.length; i += 1) {
    const check = normalizeUserInput(rawList[i], i);
    if (!check.valid) {
      return jsonResponse({ error: check.error }, { status: 400, d1Metrics: d1 });
    }
    const key = check.user.login_id.toLowerCase();
    if (seenLoginIds.has(key)) {
      duplicateInPayload.push(check.user.login_id);
      continue;
    }
    seenLoginIds.add(key);
    normalizedUsers.push(check.user);
  }

  const needsContactCrypto = normalizedUsers.some((u) => u.contact.length > 0);
  if (needsContactCrypto) {
    if (
      typeof env?.CONTACT_ENC_KEY_B64 !== 'string' ||
      env.CONTACT_ENC_KEY_B64.trim().length === 0 ||
      typeof env?.CONTACT_HMAC_KEY_B64 !== 'string' ||
      env.CONTACT_HMAC_KEY_B64.trim().length === 0
    ) {
      return jsonResponse(
        { error: 'Konfigurasi kunci enkripsi kontak (CONTACT_ENC_KEY_B64 / CONTACT_HMAC_KEY_B64) belum lengkap.' },
        { status: 500, d1Metrics: d1 }
      );
    }
  }

  try {
    // Cek login_id yang sudah ada di D1 agar migrasi bersifat idempotent.
    const loginIds = normalizedUsers.map((u) => u.login_id);
    const placeholders = loginIds.map(() => '?').join(', ');
    const existingResult = await d1
      .prepare(`SELECT login_id FROM users WHERE login_id IN (${placeholders})`)
      .bind(...loginIds)
      .all();

    const existingSet = new Set(
      (Array.isArray(existingResult?.results) ? existingResult.results : []).map((row) =>
        String(row.login_id).trim().toLowerCase()
      )
    );

    const toInsert = [];
    const skipped = [...duplicateInPayload];

    for (const user of normalizedUsers) {
      if (existingSet.has(user.login_id.toLowerCase())) {
        skipped.push(user.login_id);
      } else {
        toInsert.push(user);
      }
    }

    if (toInsert.length === 0) {
      return jsonResponse(
        {
          auth_mode: authMode,
          migrated: [],
          skipped,
          migrated_count: 0,
          skipped_count: skipped.length,
          active_students_increment: 0,
        },
        { status: 200, d1Metrics: d1 }
      );
    }

    const now = new Date().toISOString();
    const statements = [];
    const migratedRows = [];
    let activeStudentsIncrement = 0;

    for (const user of toInsert) {
      const passwordHash = await hashPassword(user.password);
      const contactEncrypted =
        user.contact.length > 0
          ? await encryptContact(user.contact, env.CONTACT_ENC_KEY_B64)
          : null;
      const contactBlindIndex =
        user.contact.length > 0
          ? await computeBlindIndex(user.contact, env.CONTACT_HMAC_KEY_B64)
          : null;

      const id = crypto.randomUUID();

      statements.push(
        d1
          .prepare(
            `INSERT INTO users (
              id, login_id, role, display_name, password_hash,
              contact_encrypted, contact_blind_index, is_active, row_version, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
          )
          .bind(
            id,
            user.login_id,
            user.role,
            user.display_name,
            passwordHash,
            contactEncrypted,
            contactBlindIndex,
            user.is_active,
            now
          )
      );

      if (user.role === 'siswa' && user.is_active === 1) {
        activeStudentsIncrement += 1;
      }

      migratedRows.push({
        id,
        login_id: user.login_id,
        role: user.role,
        display_name: user.display_name,
        contact: user.contact.length > 0 ? user.contact : null,
        is_active: user.is_active,
        row_version: 1,
        updated_at: now,
      });
    }

    if (activeStudentsIncrement > 0) {
      statements.push(
        d1
          .prepare(
            `UPDATE global_summary
             SET active_students_count = active_students_count + ?, updated_at = ?
             WHERE key = 'singleton'`
          )
          .bind(activeStudentsIncrement, now)
      );
    }

    await d1.batch(statements);

    return jsonResponse(
      {
        auth_mode: authMode,
        migrated: migratedRows,
        skipped,
        migrated_count: migratedRows.length,
        skipped_count: skipped.length,
        active_students_increment: activeStudentsIncrement,
      },
      { status: 201, d1Metrics: d1 }
    );
  } catch (err) {
    const message = String(err?.message || '').toLowerCase();
    if (message.includes('unique constraint failed') || message.includes('idx_users_login_id')) {
      return jsonResponse(
        { error: 'Terjadi bentrok login_id saat migrasi batch. Silakan ulangi permintaan.' },
        { status: 409, d1Metrics: d1 }
      );
    }
    return jsonResponse(
      { error: 'Gagal memigrasikan data user lokal ke Cloudflare D1.' },
      { status: 500, d1Metrics: d1 }
    );
  }
}
