/**
 * Utilitas Kriptografi native Web Crypto API untuk Cloudflare Workers.
 * Zero Node-only imports (tanpa node:crypto, Buffer, atau bcryptjs).
 *
 * - Password hashing: PBKDF2-SHA256, 100.000 iterasi (batas maksimum native Workers)
 * - Enkripsi kontak: AES-GCM-256 (12-byte random IV)
 * - Blind index pencarian eksak: HMAC-SHA256 (hex lowercase)
 */

export const PBKDF2_ITERATIONS = 100_000;
const PBKDF2_SALT_BYTES = 16;
const PBKDF2_KEY_BITS = 256;
const AES_GCM_IV_BYTES = 12;
const AES_256_KEY_BYTES = 32;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

/**
 * Encode Uint8Array ke string base64 standar tanpa bergantung pada Buffer.
 */
export function bytesToBase64(bytes) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

/**
 * Decode string base64 standar ke Uint8Array.
 */
export function base64ToBytes(base64) {
  if (typeof base64 !== 'string' || base64.length === 0) {
    throw new Error('Input base64 tidak valid.');
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Konversi Uint8Array ke string hex huruf kecil.
 */
export function bytesToHex(bytes) {
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

/**
 * Perbandingan byte constant-time untuk mencegah serangan timing side-channel.
 */
export function constantTimeEqual(a, b) {
  if (!(a instanceof Uint8Array) || !(b instanceof Uint8Array)) {
    return false;
  }
  let diff = a.length ^ b.length;
  const maxLen = Math.max(a.length, b.length);
  for (let i = 0; i < maxLen; i++) {
    const byteA = i < a.length ? a[i] : 0;
    const byteB = i < b.length ? b[i] : 0;
    diff |= byteA ^ byteB;
  }
  return diff === 0;
}

/**
 * Hash kata sandi menggunakan PBKDF2-SHA256 (100.000 iterasi) + random salt 16 byte.
 * Format output: pbkdf2_sha256$100000$<salt_b64>$<hash_b64>
 */
export async function hashPassword(password) {
  if (typeof password !== 'string' || password.length === 0) {
    throw new Error('Kata sandi tidak boleh kosong.');
  }

  const salt = crypto.getRandomValues(new Uint8Array(PBKDF2_SALT_BYTES));
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );

  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt,
      iterations: PBKDF2_ITERATIONS,
    },
    keyMaterial,
    PBKDF2_KEY_BITS
  );

  const saltB64 = bytesToBase64(salt);
  const hashB64 = bytesToBase64(new Uint8Array(derivedBits));
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${saltB64}$${hashB64}`;
}

/**
 * Verifikasi kata sandi terhadap hash tersimpan dengan perbandingan constant-time.
 */
export async function verifyPassword(password, storedHash) {
  if (typeof password !== 'string' || password.length === 0) {
    return false;
  }
  if (typeof storedHash !== 'string' || storedHash.length === 0) {
    return false;
  }

  const parts = storedHash.split('$');
  if (parts.length !== 4) {
    return false;
  }

  const [algorithm, iterStr, saltB64, hashB64] = parts;
  if (algorithm !== 'pbkdf2_sha256') {
    return false;
  }

  const iterations = Number(iterStr);
  if (!Number.isInteger(iterations) || iterations < 1 || iterations > PBKDF2_ITERATIONS) {
    return false;
  }

  let salt;
  let expectedHash;
  try {
    salt = base64ToBytes(saltB64);
    expectedHash = base64ToBytes(hashB64);
  } catch {
    return false;
  }

  if (salt.length === 0 || expectedHash.length === 0) {
    return false;
  }

  try {
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      textEncoder.encode(password),
      { name: 'PBKDF2' },
      false,
      ['deriveBits']
    );

    const derivedBits = await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        hash: 'SHA-256',
        salt,
        iterations,
      },
      keyMaterial,
      expectedHash.byteLength * 8
    );

    return constantTimeEqual(new Uint8Array(derivedBits), expectedHash);
  } catch {
    return false;
  }
}

async function importAesGcmKey(keyB64, usages) {
  if (typeof keyB64 !== 'string' || keyB64.trim().length === 0) {
    throw new Error('Kunci enkripsi AES-GCM tidak tersedia.');
  }
  const keyBytes = base64ToBytes(keyB64.trim());
  if (keyBytes.length !== AES_256_KEY_BYTES) {
    throw new Error('Kunci enkripsi AES-GCM-256 harus tepat 32 byte (base64).');
  }
  return crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'AES-GCM' },
    false,
    usages
  );
}

/**
 * Enkripsi data kontak sensitif menggunakan AES-GCM-256 dengan 12-byte random IV.
 * Return null jika plaintext kosong/null/undefined.
 * Format output: v1$<iv_b64>$<ciphertext_b64>
 */
export async function encryptContact(plaintext, keyB64) {
  if (plaintext === null || plaintext === undefined) {
    return null;
  }
  const value = String(plaintext);
  if (value.trim().length === 0) {
    return null;
  }

  const key = await importAesGcmKey(keyB64, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(AES_GCM_IV_BYTES));
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    textEncoder.encode(value)
  );

  return `v1$${bytesToBase64(iv)}$${bytesToBase64(new Uint8Array(ciphertext))}`;
}

/**
 * Dekripsi data kontak terenkripsi AES-GCM-256 kembali ke plaintext.
 */
export async function decryptContact(encoded, keyB64) {
  if (encoded === null || encoded === undefined || encoded === '') {
    return null;
  }
  if (typeof encoded !== 'string') {
    throw new Error('Format ciphertext kontak tidak valid.');
  }

  const parts = encoded.split('$');
  if (parts.length !== 3 || parts[0] !== 'v1') {
    throw new Error('Versi atau format ciphertext kontak tidak dikenali.');
  }

  const iv = base64ToBytes(parts[1]);
  const ciphertext = base64ToBytes(parts[2]);
  if (iv.length !== AES_GCM_IV_BYTES) {
    throw new Error('Panjang IV AES-GCM tidak valid.');
  }

  const key = await importAesGcmKey(keyB64, ['decrypt']);
  const plaintextBuffer = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    key,
    ciphertext
  );

  return textDecoder.decode(plaintextBuffer);
}

/**
 * Normalisasi nilai kontak sebelum di-hash menjadi blind index.
 * - Trim + lowercase
 * - Jika berupa nomor telepon, hapus spasi/strip/tanda kurung/titik dan seragamkan awalan 08/+62 -> 628
 */
export function normalizeContactForBlindIndex(value) {
  if (value === null || value === undefined) {
    return '';
  }
  const trimmed = String(value).trim().toLowerCase();
  if (trimmed.length === 0) {
    return '';
  }

  const isPhoneLike = /^[+\d\s\-().]+$/.test(trimmed);
  if (isPhoneLike) {
    const digits = trimmed.replace(/\D/g, '');
    if (digits.length === 0) {
      return '';
    }
    if (digits.startsWith('08')) {
      return `628${digits.slice(2)}`;
    }
    if (digits.startsWith('6208')) {
      return `628${digits.slice(4)}`;
    }
    if (digits.startsWith('62')) {
      return digits;
    }
    return digits;
  }

  return trimmed;
}

/**
 * Hitung HMAC-SHA256 blind index (hex lowercase) untuk pencarian eksak di D1.
 */
export async function computeBlindIndex(value, hmacKeyB64) {
  if (value === null || value === undefined) {
    return null;
  }
  const normalized = normalizeContactForBlindIndex(value);
  if (normalized.length === 0) {
    return null;
  }

  if (typeof hmacKeyB64 !== 'string' || hmacKeyB64.trim().length === 0) {
    throw new Error('Kunci HMAC blind index tidak tersedia.');
  }

  const keyBytes = base64ToBytes(hmacKeyB64.trim());
  if (keyBytes.length === 0) {
    throw new Error('Kunci HMAC blind index tidak boleh kosong.');
  }

  const hmacKey = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const signature = await crypto.subtle.sign(
    'HMAC',
    hmacKey,
    textEncoder.encode(normalized)
  );

  return bytesToHex(new Uint8Array(signature));
}

/**
 * Normalisasi jawaban pertanyaan rahasia sebelum hashing/verifikasi:
 * trim, ubah ke huruf kecil, dan seragamkan spasi beruntun menjadi satu spasi.
 */
export function normalizeSecretAnswer(answer) {
  if (typeof answer !== 'string') {
    return '';
  }
  return answer.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Hash satu arah jawaban pertanyaan rahasia dengan PBKDF2-SHA256 + salt acak
 * setelah dinormalisasi.
 */
export async function hashSecretAnswer(answer) {
  const normalized = normalizeSecretAnswer(answer);
  if (normalized.length === 0) {
    throw new Error('Jawaban pertanyaan rahasia tidak boleh kosong.');
  }
  return hashPassword(normalized);
}

/**
 * Verifikasi jawaban pertanyaan rahasia secara constant-time menggunakan PBKDF2-SHA256.
 */
export async function verifySecretAnswer(answer, storedHash) {
  const normalized = normalizeSecretAnswer(answer);
  if (normalized.length === 0) {
    return false;
  }
  return verifyPassword(normalized, storedHash);
}
