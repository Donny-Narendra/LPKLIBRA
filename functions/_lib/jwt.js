/**
 * Stateless HS256 JWT & HttpOnly Session Cookie helper berbasis Web Crypto API.
 * Zero Node-only imports (100% native Cloudflare Workers).
 */

import { base64ToBytes, bytesToBase64, constantTimeEqual } from './crypto.js';

export const SESSION_COOKIE_NAME = 'lpk_session';
export const DEFAULT_SESSION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 hari
export const LAB_SESSION_TTL_SECONDS = 12 * 60 * 60; // 12 jam

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function bytesToBase64Url(bytes) {
  return bytesToBase64(bytes)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlToBytes(input) {
  if (typeof input !== 'string' || input.length === 0) {
    throw new Error('Input base64url tidak valid.');
  }
  if (!/^[A-Za-z0-9\-_]+$/.test(input)) {
    throw new Error('Karakter base64url tidak valid.');
  }
  const padded = input
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .padEnd(Math.ceil(input.length / 4) * 4, '=');
  return base64ToBytes(padded);
}

function textToBase64Url(text) {
  return bytesToBase64Url(textEncoder.encode(text));
}

function base64UrlToText(input) {
  return textDecoder.decode(base64UrlToBytes(input));
}

async function importJwtHmacKey(secret, usages) {
  if (typeof secret !== 'string' || secret.length === 0) {
    throw new Error('JWT secret wajib diisi.');
  }
  return crypto.subtle.importKey(
    'raw',
    textEncoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    usages
  );
}

/**
 * Menandatangani payload menjadi HS256 JWT (base64url header.payload.signature).
 */
export async function signJwt(payload, secret, ttlSeconds = DEFAULT_SESSION_TTL_SECONDS) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('Payload JWT harus berupa objek.');
  }
  if (!Number.isFinite(ttlSeconds) || ttlSeconds <= 0) {
    throw new Error('ttlSeconds JWT harus bernilai positif.');
  }

  const now = Math.floor(Date.now() / 1000);
  const fullPayload = {
    ...payload,
    iat: typeof payload.iat === 'number' ? payload.iat : now,
    exp: now + Math.floor(ttlSeconds),
  };

  const headerSegment = textToBase64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payloadSegment = textToBase64Url(JSON.stringify(fullPayload));
  const signingInput = `${headerSegment}.${payloadSegment}`;

  const key = await importJwtHmacKey(secret, ['sign']);
  const signature = await crypto.subtle.sign(
    'HMAC',
    key,
    textEncoder.encode(signingInput)
  );

  return `${signingInput}.${bytesToBase64Url(new Uint8Array(signature))}`;
}

/**
 * Memverifikasi format, algoritma HS256, tanda tangan constant-time, dan kedaluwarsa JWT.
 * Mengembalikan objek payload jika valid, atau null jika tidak valid / kedaluwarsa.
 */
export async function verifyJwt(token, secret) {
  if (typeof token !== 'string' || token.length === 0) {
    return null;
  }
  if (typeof secret !== 'string' || secret.length === 0) {
    return null;
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    return null;
  }

  const [headerSegment, payloadSegment, signatureSegment] = parts;
  if (!headerSegment || !payloadSegment || !signatureSegment) {
    return null;
  }

  let header;
  let providedSig;
  try {
    header = JSON.parse(base64UrlToText(headerSegment));
    providedSig = base64UrlToBytes(signatureSegment);
  } catch {
    return null;
  }

  if (!header || header.alg !== 'HS256' || header.typ !== 'JWT') {
    return null;
  }

  let expectedSig;
  try {
    const key = await importJwtHmacKey(secret, ['sign']);
    const signingInput = `${headerSegment}.${payloadSegment}`;
    expectedSig = new Uint8Array(
      await crypto.subtle.sign('HMAC', key, textEncoder.encode(signingInput))
    );
  } catch {
    return null;
  }

  if (!constantTimeEqual(expectedSig, providedSig)) {
    return null;
  }

  let payload;
  try {
    payload = JSON.parse(base64UrlToText(payloadSegment));
  } catch {
    return null;
  }

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return null;
  }

  const now = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp) || payload.exp <= now) {
    return null;
  }
  if (typeof payload.nbf === 'number' && payload.nbf > now) {
    return null;
  }

  return payload;
}

/**
 * Parse header Cookie HTTP menjadi objek key-value.
 */
export function parseCookies(cookieHeader) {
  const cookies = {};
  if (typeof cookieHeader !== 'string' || cookieHeader.length === 0) {
    return cookies;
  }

  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const eqIndex = pair.indexOf('=');
    if (eqIndex <= 0) continue;
    const name = pair.slice(0, eqIndex).trim();
    const rawValue = pair.slice(eqIndex + 1).trim();
    if (!name) continue;
    try {
      cookies[name] = decodeURIComponent(rawValue);
    } catch {
      cookies[name] = rawValue;
    }
  }
  return cookies;
}

/**
 * Ambil token sesi dari cookie `lpk_session` pada Request.
 */
export function getSessionTokenFromRequest(request) {
  const cookieHeader = request?.headers?.get('Cookie') ?? '';
  const cookies = parseCookies(cookieHeader);
  return cookies[SESSION_COOKIE_NAME] || null;
}

/**
 * Deteksi apakah request berasal dari koneksi HTTPS (untuk flag Secure cookie).
 */
export function isSecureRequest(request) {
  try {
    return new URL(request.url).protocol === 'https:';
  } catch {
    return true;
  }
}

/**
 * Bangun string header Set-Cookie untuk sesi login.
 * Bila isLabComputer === true, Max-Age dihilangkan agar menjadi session-only cookie.
 */
export function buildSessionCookie(
  token,
  {
    isSecure = true,
    isLabComputer = false,
    maxAgeSeconds = DEFAULT_SESSION_TTL_SECONDS,
  } = {}
) {
  const parts = [
    `${SESSION_COOKIE_NAME}=${token}`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
  ];

  if (isSecure) {
    parts.push('Secure');
  }

  if (!isLabComputer) {
    parts.push(`Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`);
  }

  return parts.join('; ');
}

/**
 * Bangun string header Set-Cookie untuk menghapus cookie sesi (logout).
 */
export function buildClearSessionCookie({ isSecure = true } = {}) {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
    'Max-Age=0',
  ];

  if (isSecure) {
    parts.push('Secure');
  }

  return parts.join('; ');
}
