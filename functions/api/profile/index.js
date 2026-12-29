/**
 * GET /api/profile & PATCH /api/profile
 * Manajemen profil mandiri untuk seluruh peran terautentikasi (admin, instruktur, siswa).
 *
 * Isolasi ketat:
 * - user_id diambil MURNI dari payload JWT cookie HttpOnly (auth.userId / jwt.sub).
 * - GET: 1 Read D1, 0 Write D1; DILARANG mengembalikan password_hash / secret_answer_hash.
 * - PATCH: Validasi ketat avatar_url (kosong atau https://res.cloudinary.com/...),
 *   enkripsi ulang kontak (AES-GCM-256) & blind index (HMAC-SHA256) bila berubah,
 *   client/server diff (0 Write jika tidak ada perubahan), 1 Write D1 bila berubah + refresh cookie JWT bila display_name berubah.
 */

import {
  AuthError,
  DbUnavailableError,
  jsonResponse,
  requireAuth,
  requireDb,
} from '../../_lib/auth.js';
import {
  computeBlindIndex,
  encryptContact,
  normalizeContactForBlindIndex,
} from '../../_lib/crypto.js';
import { createD1Tracker } from '../../_lib/d1Metrics.js';
import {
  DEFAULT_SESSION_TTL_SECONDS,
  LAB_SESSION_TTL_SECONDS,
  buildSessionCookie,
  isSecureRequest,
  signJwt,
} from '../../_lib/jwt.js';
import {
  ALLOWED_PROFILE_ROLES,
  decryptUserContactFields,
  serializeContactFields,
  validateAvatarUrl,
} from '../../_lib/profileHelper.js';

export async function onRequestGet({ request, env }) {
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
    const row = await d1
      .prepare(
        `SELECT id, login_id, role, display_name, avatar_url, contact_encrypted,
                secret_question, secret_answer_hash, row_version, updated_at
         FROM users
         WHERE id = ?
         LIMIT 1`
      )
      .bind(auth.userId)
      .first();

    if (!row) {
      return jsonResponse(
        { error: 'Akun pengguna tidak ditemukan.' },
        { status: 404, d1Metrics: d1 }
      );
    }

    const { whatsapp, address } = await decryptUserContactFields(
      row.contact_encrypted,
      env?.CONTACT_ENC_KEY_B64
    );

    const hasSecretQuestion = Boolean(
      typeof row.secret_question === 'string' &&
        row.secret_question.trim().length > 0 &&
        typeof row.secret_answer_hash === 'string' &&
        row.secret_answer_hash.trim().length > 0
    );

    return jsonResponse(
      {
        profile: {
          id: row.id,
          login_id: row.login_id,
          role: row.role,
          display_name: row.display_name,
          avatar_url: row.avatar_url || '',
          whatsapp,
          address,
          secret_question: hasSecretQuestion ? row.secret_question : '',
          has_secret_question: hasSecretQuestion,
          row_version: Number(row.row_version),
          updated_at: row.updated_at,
        },
      },
      { status: 200, d1Metrics: d1 }
    );
  } catch {
    return jsonResponse(
      { error: 'Gagal memuat data profil pengguna.' },
      { status: 500, d1Metrics: d1 }
    );
  }
}

export async function onRequestPatch({ request, env }) {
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
      { error: 'Format data pembaruan profil tidak valid.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return jsonResponse(
      { error: 'Format data pembaruan profil tidak valid.' },
      { status: 400, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  const hasDisplayName = Object.prototype.hasOwnProperty.call(body, 'display_name');
  const hasAvatarUrl = Object.prototype.hasOwnProperty.call(body, 'avatar_url');
  const hasWhatsapp =
    Object.prototype.hasOwnProperty.call(body, 'whatsapp') ||
    Object.prototype.hasOwnProperty.call(body, 'contact');
  const hasAddress = Object.prototype.hasOwnProperty.call(body, 'address');

  let validatedDisplayName;
  if (hasDisplayName) {
    validatedDisplayName =
      typeof body.display_name === 'string' ? body.display_name.trim() : '';
    if (validatedDisplayName.length < 2 || validatedDisplayName.length > 120) {
      return jsonResponse(
        { error: 'Nama tampilan wajib diisi (2–120 karakter).' },
        { status: 400, d1Metrics: { reads: 0, writes: 0 } }
      );
    }
  }

  let validatedAvatarUrl;
  if (hasAvatarUrl) {
    const avatarCheck = validateAvatarUrl(body.avatar_url);
    if (!avatarCheck.valid) {
      return jsonResponse(
        { error: avatarCheck.error },
        { status: 400, d1Metrics: { reads: 0, writes: 0 } }
      );
    }
    validatedAvatarUrl = avatarCheck.value;
  }

  let validatedWhatsapp;
  if (hasWhatsapp) {
    const rawWa = Object.prototype.hasOwnProperty.call(body, 'whatsapp')
      ? body.whatsapp
      : body.contact;
    validatedWhatsapp = rawWa === null || rawWa === undefined ? '' : String(rawWa).trim();
    if (validatedWhatsapp.length > 60) {
      return jsonResponse(
        { error: 'Nomor WhatsApp maksimal 60 karakter.' },
        { status: 400, d1Metrics: { reads: 0, writes: 0 } }
      );
    }
  }

  let validatedAddress;
  if (hasAddress) {
    validatedAddress =
      body.address === null || body.address === undefined
        ? ''
        : String(body.address).trim();
    if (validatedAddress.length > 250) {
      return jsonResponse(
        { error: 'Alamat maksimal 250 karakter.' },
        { status: 400, d1Metrics: { reads: 0, writes: 0 } }
      );
    }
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
    const existing = await d1
      .prepare(
        `SELECT id, login_id, role, display_name, avatar_url, contact_encrypted,
                contact_blind_index, secret_question, secret_answer_hash, row_version, updated_at
         FROM users
         WHERE id = ?
         LIMIT 1`
      )
      .bind(auth.userId)
      .first();

    if (!existing) {
      return jsonResponse(
        { error: 'Akun pengguna tidak ditemukan.' },
        { status: 404, d1Metrics: d1 }
      );
    }

    const currentContact = await decryptUserContactFields(
      existing.contact_encrypted,
      env?.CONTACT_ENC_KEY_B64
    );

    const nextDisplayName = hasDisplayName
      ? validatedDisplayName
      : existing.display_name;
    const nextAvatarUrl = hasAvatarUrl
      ? validatedAvatarUrl
      : existing.avatar_url || '';
    const nextWhatsapp = hasWhatsapp ? validatedWhatsapp : currentContact.whatsapp;
    const nextAddress = hasAddress ? validatedAddress : currentContact.address;

    const displayNameChanged = nextDisplayName !== existing.display_name;
    const avatarChanged = nextAvatarUrl !== (existing.avatar_url || '');
    const whatsappChanged = nextWhatsapp !== currentContact.whatsapp;
    const addressChanged = nextAddress !== currentContact.address;
    const contactChanged = whatsappChanged || addressChanged;

    const hasSecretQuestion = Boolean(
      typeof existing.secret_question === 'string' &&
        existing.secret_question.trim().length > 0 &&
        typeof existing.secret_answer_hash === 'string' &&
        existing.secret_answer_hash.trim().length > 0
    );

    // Diff-check di server: 0 Write D1 jika tidak ada perubahan sama sekali.
    if (!displayNameChanged && !avatarChanged && !contactChanged) {
      return jsonResponse(
        {
          changed: false,
          profile: {
            id: existing.id,
            login_id: existing.login_id,
            role: existing.role,
            display_name: existing.display_name,
            avatar_url: existing.avatar_url || '',
            whatsapp: currentContact.whatsapp,
            address: currentContact.address,
            secret_question: hasSecretQuestion ? existing.secret_question : '',
            has_secret_question: hasSecretQuestion,
            row_version: Number(existing.row_version),
            updated_at: existing.updated_at,
          },
        },
        { status: 200, d1Metrics: d1 }
      );
    }

    let nextContactEncrypted = existing.contact_encrypted;
    let nextContactBlindIndex = existing.contact_blind_index;

    if (contactChanged) {
      const serialized = serializeContactFields({
        whatsapp: nextWhatsapp,
        address: nextAddress,
      });

      if (serialized === null) {
        nextContactEncrypted = null;
        nextContactBlindIndex = null;
      } else {
        if (
          typeof env?.CONTACT_ENC_KEY_B64 !== 'string' ||
          env.CONTACT_ENC_KEY_B64.trim().length === 0
        ) {
          return jsonResponse(
            { error: 'Konfigurasi kunci enkripsi kontak server belum lengkap.' },
            { status: 500, d1Metrics: d1 }
          );
        }
        nextContactEncrypted = await encryptContact(
          serialized,
          env.CONTACT_ENC_KEY_B64
        );

        const prevNormWa = normalizeContactForBlindIndex(currentContact.whatsapp);
        const nextNormWa = normalizeContactForBlindIndex(nextWhatsapp);
        if (whatsappChanged && prevNormWa !== nextNormWa) {
          if (nextNormWa.length === 0) {
            nextContactBlindIndex = null;
          } else {
            if (
              typeof env?.CONTACT_HMAC_KEY_B64 !== 'string' ||
              env.CONTACT_HMAC_KEY_B64.trim().length === 0
            ) {
              return jsonResponse(
                { error: 'Konfigurasi kunci blind index kontak server belum lengkap.' },
                { status: 500, d1Metrics: d1 }
              );
            }
            nextContactBlindIndex = await computeBlindIndex(
              nextWhatsapp,
              env.CONTACT_HMAC_KEY_B64
            );
          }
        }
      }
    }

    const nowIso = new Date().toISOString();
    const nextRowVersion = Number(existing.row_version) + 1;

    await d1
      .prepare(
        `UPDATE users
         SET display_name = ?,
             avatar_url = ?,
             contact_encrypted = ?,
             contact_blind_index = ?,
             row_version = row_version + 1,
             updated_at = ?
         WHERE id = ?`
      )
      .bind(
        nextDisplayName,
        nextAvatarUrl || null,
        nextContactEncrypted,
        nextContactBlindIndex,
        nowIso,
        auth.userId
      )
      .run();

    const responseHeaders = {};
    if (displayNameChanged && typeof env?.JWT_SECRET === 'string' && env.JWT_SECRET.length > 0) {
      const ttlSeconds = auth.lab
        ? LAB_SESSION_TTL_SECONDS
        : DEFAULT_SESSION_TTL_SECONDS;
      const newToken = await signJwt(
        {
          sub: existing.id,
          role: existing.role,
          name: nextDisplayName,
          login_id: existing.login_id,
          lab: auth.lab,
        },
        env.JWT_SECRET,
        ttlSeconds
      );
      responseHeaders['Set-Cookie'] = buildSessionCookie(newToken, {
        isSecure: isSecureRequest(request),
        isLabComputer: auth.lab,
        maxAgeSeconds: ttlSeconds,
      });
    }

    return jsonResponse(
      {
        changed: true,
        profile: {
          id: existing.id,
          login_id: existing.login_id,
          role: existing.role,
          display_name: nextDisplayName,
          avatar_url: nextAvatarUrl,
          whatsapp: nextWhatsapp,
          address: nextAddress,
          secret_question: hasSecretQuestion ? existing.secret_question : '',
          has_secret_question: hasSecretQuestion,
          row_version: nextRowVersion,
          updated_at: nowIso,
        },
      },
      { status: 200, headers: responseHeaders, d1Metrics: d1 }
    );
  } catch {
    return jsonResponse(
      { error: 'Gagal menyimpan pembaruan profil.' },
      { status: 500, d1Metrics: d1 }
    );
  }
}
