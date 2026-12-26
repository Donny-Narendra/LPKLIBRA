#!/usr/bin/env node
/**
 * Generator hash PBKDF2-SHA256 (100.000 iterasi) & enkripsi kontak AES-GCM-256 + HMAC-SHA256 blind index.
 * Menggunakan Web Crypto API (`globalThis.crypto.subtle`) agar 100% identik dengan Cloudflare Workers.
 *
 * Penggunaan:
 *   node scripts/hash-password.mjs "<password>"
 *   node scripts/hash-password.mjs --verify "<password>" "<pbkdf2_hash>"
 *   node scripts/hash-password.mjs --encrypt-contact "<kontak_plaintext>"
 */

import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const PBKDF2_ITERATIONS = 100000;
const SALT_BYTES = 16;
const DERIVED_BITS = 256;
const AES_IV_BYTES = 12;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function bytesToBase64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function bytesToHex(bytes) {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function loadDevVars() {
  const envVars = {};
  const devVarsPath = resolve(process.cwd(), '.dev.vars');
  if (existsSync(devVarsPath)) {
    const content = readFileSync(devVarsPath, 'utf8');
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIdx = line.indexOf('=');
      if (eqIdx === -1) continue;
      const key = line.slice(0, eqIdx).trim();
      let val = line.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      envVars[key] = val;
    }
  }
  return envVars;
}

function getSecret(name, devVars) {
  const value = process.env[name] || devVars[name];
  if (!value) {
    throw new Error(
      `Variabel ${name} tidak ditemukan di environment maupun .dev.vars. Salin .dev.vars.example ke .dev.vars dan isi key 32-byte base64.`
    );
  }
  return value;
}

function normalizeContact(value) {
  return String(value ?? '').trim().toLowerCase();
}

export async function hashPassword(password) {
  if (!password || typeof password !== 'string') {
    throw new Error('Password wajib diisi dan berupa string non-kosong.');
  }
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    DERIVED_BITS
  );
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${bytesToBase64(salt)}$${bytesToBase64(new Uint8Array(derived))}`;
}

export async function verifyPassword(password, storedHash) {
  const parts = String(storedHash ?? '').split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2_sha256') {
    return false;
  }
  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations <= 0) {
    return false;
  }
  const salt = base64ToBytes(parts[2]);
  const expected = base64ToBytes(parts[3]);
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derived = new Uint8Array(
    await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt,
        iterations,
        hash: 'SHA-256',
      },
      keyMaterial,
      expected.length * 8
    )
  );
  return timingSafeEqual(derived, expected);
}

export async function encryptContact(plaintext, encKeyB64, hmacKeyB64) {
  const encKeyBytes = base64ToBytes(encKeyB64);
  const hmacKeyBytes = base64ToBytes(hmacKeyB64);
  if (encKeyBytes.length !== 32) {
    throw new Error('CONTACT_ENC_KEY_B64 harus berisi tepat 32 byte (AES-256).');
  }
  if (hmacKeyBytes.length !== 32) {
    throw new Error('CONTACT_HMAC_KEY_B64 harus berisi tepat 32 byte (HMAC-SHA256).');
  }

  const aesKey = await crypto.subtle.importKey(
    'raw',
    encKeyBytes,
    { name: 'AES-GCM' },
    false,
    ['encrypt', 'decrypt']
  );
  const iv = crypto.getRandomValues(new Uint8Array(AES_IV_BYTES));
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      aesKey,
      encoder.encode(String(plaintext))
    )
  );

  const hmacKey = await crypto.subtle.importKey(
    'raw',
    hmacKeyBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const normalized = normalizeContact(plaintext);
  const mac = new Uint8Array(
    await crypto.subtle.sign('HMAC', hmacKey, encoder.encode(normalized))
  );

  return {
    contact_encrypted: `v1$${bytesToBase64(iv)}$${bytesToBase64(ciphertext)}`,
    contact_blind_index: bytesToHex(mac),
  };
}

export async function decryptContact(encryptedPayload, encKeyB64) {
  const parts = String(encryptedPayload ?? '').split('$');
  if (parts.length !== 3 || parts[0] !== 'v1') {
    throw new Error('Format contact_encrypted tidak valid.');
  }
  const aesKey = await crypto.subtle.importKey(
    'raw',
    base64ToBytes(encKeyB64),
    { name: 'AES-GCM' },
    false,
    ['decrypt']
  );
  const iv = base64ToBytes(parts[1]);
  const ciphertext = base64ToBytes(parts[2]);
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    aesKey,
    ciphertext
  );
  return decoder.decode(plaintext);
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    console.error(
      'Penggunaan:\n' +
        '  node scripts/hash-password.mjs "<password>"\n' +
        '  node scripts/hash-password.mjs --verify "<password>" "<stored_hash>"\n' +
        '  node scripts/hash-password.mjs --encrypt-contact "<plaintext_contact>"'
    );
    process.exit(1);
  }

  if (args[0] === '--encrypt-contact') {
    const contact = args[1];
    if (!contact) {
      throw new Error('Sertakan nilai kontak setelah --encrypt-contact.');
    }
    const devVars = loadDevVars();
    const encKeyB64 = getSecret('CONTACT_ENC_KEY_B64', devVars);
    const hmacKeyB64 = getSecret('CONTACT_HMAC_KEY_B64', devVars);
    const result = await encryptContact(contact, encKeyB64, hmacKeyB64);
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  if (args[0] === '--verify') {
    const [, password, storedHash] = args;
    if (!password || !storedHash) {
      throw new Error('Sertakan "<password>" dan "<stored_hash>" setelah --verify.');
    }
    const ok = await verifyPassword(password, storedHash);
    console.log(ok ? 'VALID' : 'INVALID');
    process.exit(ok ? 0 : 1);
  }

  const hash = await hashPassword(args[0]);
  console.log(hash);
}

if (
  process.argv[1] &&
  (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` ||
    process.argv[1].endsWith('hash-password.mjs'))
) {
  main().catch((err) => {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  });
}
