/**
 * POST /api/profile/avatar-signature
 * Menghasilkan tanda tangan (SHA-1) untuk Cloudinary Signed Direct Upload foto profil
 * langsung dari browser pengguna (admin, instruktur, siswa) ke api.cloudinary.com.
 *
 * Ketentuan kuota & arsitektur:
 * - Dilindungi JWT stateless (admin/instruktur/siswa).
 * - WAJIB 0 Read D1 dan 0 Write D1 (tidak menyentuh env.DB).
 * - Fail loudly HTTP 503 bila environment Cloudinary belum terkonfigurasi.
 */

import { AuthError, jsonResponse, requireAuth } from '../../_lib/auth.js';
import { ALLOWED_PROFILE_ROLES } from '../../_lib/profileHelper.js';

const AVATAR_ALLOWED_FORMATS = 'jpg,jpeg,png,webp,avif';
const AVATAR_FOLDER = 'lpklibra/avatars';
const AVATAR_TRANSFORMATION = 'c_fill,g_auto:face,w_400,h_400,q_auto:good';

async function sha1Hex(input) {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-1', bytes);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

export async function onRequestPost({ request, env }) {
  try {
    await requireAuth(request, env, ALLOWED_PROFILE_ROLES);
  } catch (err) {
    if (err instanceof AuthError) {
      return err.toResponse();
    }
    return jsonResponse(
      { error: 'Terjadi kesalahan saat memverifikasi sesi.' },
      { status: 500, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  const cloudName =
    typeof env?.CLOUDINARY_CLOUD_NAME === 'string'
      ? env.CLOUDINARY_CLOUD_NAME.trim()
      : '';
  const apiKey =
    typeof env?.CLOUDINARY_API_KEY === 'string'
      ? env.CLOUDINARY_API_KEY.trim()
      : '';
  const apiSecret =
    typeof env?.CLOUDINARY_API_SECRET === 'string'
      ? env.CLOUDINARY_API_SECRET.trim()
      : '';

  if (!cloudName || !apiKey || !apiSecret) {
    return jsonResponse(
      {
        error:
          'Konfigurasi Cloudinary belum lengkap. Pastikan CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, dan CLOUDINARY_API_SECRET sudah disetel di environment server.',
        code: 'CLOUDINARY_NOT_CONFIGURED',
      },
      { status: 503, d1Metrics: { reads: 0, writes: 0 } }
    );
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const signedParams = {
    allowed_formats: AVATAR_ALLOWED_FORMATS,
    folder: AVATAR_FOLDER,
    timestamp,
    transformation: AVATAR_TRANSFORMATION,
  };

  const paramString = Object.keys(signedParams)
    .sort()
    .map((key) => `${key}=${signedParams[key]}`)
    .join('&');
  const stringToSign = `${paramString}${apiSecret}`;

  try {
    const signature = await sha1Hex(stringToSign);
    return jsonResponse(
      {
        cloudName,
        apiKey,
        timestamp,
        folder: AVATAR_FOLDER,
        allowed_formats: AVATAR_ALLOWED_FORMATS,
        transformation: AVATAR_TRANSFORMATION,
        signature,
      },
      { status: 200, d1Metrics: { reads: 0, writes: 0 } }
    );
  } catch {
    return jsonResponse(
      { error: 'Gagal membuat tanda tangan unggah foto profil Cloudinary.' },
      { status: 500, d1Metrics: { reads: 0, writes: 0 } }
    );
  }
}
