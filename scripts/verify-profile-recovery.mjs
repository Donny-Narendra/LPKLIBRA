#!/usr/bin/env node
/**
 * LPK Libra v2 — Suite Verifikasi E2E Manajemen Akun Mandiri & Pemulihan Akun
 *
 * Menguji secara empiris terhadap `wrangler pages dev` + local Cloudflare D1:
 *   1. Audit Skema D1: jumlah tabel & indeks tetap sesuai spesifikasi (tidak ada tabel/indeks baru),
 *      hanya 3 kolom tambahan pada `users` (`avatar_url`, `secret_question`, `secret_answer_hash`).
 *   2. Profil Mandiri (`GET/PATCH /api/profile` & `POST /api/profile/avatar-signature`):
 *      - Isolasi JWT (401 tanpa cookie), 0 Read/0 Write pada avatar-signature.
 *      - Edit profil + `avatar_url` Cloudinary berhasil (1 Write), simpan ulang tanpa perubahan = 0 Write.
 *      - `avatar_url` berbahaya (`data:`, `javascript:`, host non-Cloudinary) ditolak HTTP 400 (0 Write).
 *      - Respons tidak pernah membocorkan `password_hash` atau `secret_answer_hash`.
 *   3. Ganti Password & Set Secret Question:
 *      - `POST /api/profile/secret-question` wajib password saat ini (ditolak jika salah).
 *      - `secret_answer_hash` tersimpan di D1 sebagai hash PBKDF2-SHA256 (`pbkdf2_sha256$100000$...`), bukan teks polos.
 *      - `POST /api/profile/change-password` memperbarui password (1 Read, 1 Write).
 *   4. Alur Lupa Password (`POST /api/auth/forgot-password/question` & `/reset`):
 *      - Pertanyaan rahasia tampil untuk akun aktif yang sudah mengatur, pesan kontak Admin untuk akun fiktif.
 *      - Jawaban salah 5x ditolak HTTP 400, percobaan ke-6 memicu HTTP 429 (0 Read, 0 Write D1).
 *      - Reset dengan jawaban beda kapital & spasi berlebih berhasil (1 Read, 1 Write), login dengan password baru berhasil.
 *      - Cleanup: mengembalikan data akun uji ke kondisi semula agar regresi lain 100% bersih.
 */

import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const WRANGLER_BIN = path.join(REPO_ROOT, 'node_modules', 'wrangler', 'bin', 'wrangler.js');

const BASE_URL = (process.env.BASE_URL || 'http://127.0.0.1:8788').replace(/\/+$/, '');
const parsedBaseUrl = new URL(BASE_URL);
const TARGET_HOST = parsedBaseUrl.hostname || '127.0.0.1';
const TARGET_PORT = parsedBaseUrl.port || (parsedBaseUrl.protocol === 'https:' ? '443' : '8788');

const EXPECTED_TABLES = [
  'certificates',
  'classes',
  'enrollments_reports',
  'global_summary',
  'programs',
  'public_contents',
  'student_progress',
  'users',
];

const EXPECTED_INDEXES = [
  'idx_certificates_cert_number',
  'idx_certificates_student_ver',
  'idx_classes_instructor_status_ver',
  'idx_enrollments_class_ver',
  'idx_enrollments_student_ver',
  'idx_users_login_id',
  'idx_users_role_active',
];

const TEST_USER = {
  login_id: 'andi@siswa.lpklibra.com',
  original_password: 'LibraSiswa!2026',
  temp_password_1: 'SandiBaruUji!2026',
  temp_password_2: 'SandiResetUji!2026',
  admin_reset_password: 'AdminTempPwd!2026',
};

const TEST_ADMIN = {
  login_id: 'admin@lpklibra.com',
  password: 'LibraAdminDev!2026',
};

function getWranglerSpawnSpec(args) {
  if (fs.existsSync(WRANGLER_BIN)) {
    return { command: process.execPath, args: [WRANGLER_BIN, ...args], shell: false };
  }
  const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  return { command: npxCmd, args: ['wrangler', ...args], shell: process.platform === 'win32' };
}

function runD1Json(sql) {
  const spec = getWranglerSpawnSpec([
    'd1',
    'execute',
    'lpklibra-db',
    '--local',
    '--json',
    '--command',
    sql,
  ]);
  const res = spawnSync(spec.command, spec.args, {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    shell: spec.shell,
    timeout: 30000,
  });
  if (res.status !== 0) {
    throw new Error(`Wrangler D1 execute gagal:\n${res.stderr || res.stdout}`);
  }
  const raw = res.stdout.trim();
  const jsonStart = raw.indexOf('[');
  if (jsonStart === -1) {
    throw new Error(`Output JSON D1 tidak ditemukan:\n${raw}`);
  }
  const parsed = JSON.parse(raw.slice(jsonStart));
  return parsed[0]?.results || [];
}

async function isServerAlive() {
  try {
    const res = await fetch(`${BASE_URL}/api/version`, { method: 'GET' });
    return res.status > 0;
  } catch {
    return false;
  }
}

async function startTempServer() {
  const spec = getWranglerSpawnSpec([
    'pages',
    'dev',
    'dist',
    '--ip',
    TARGET_HOST,
    '--port',
    String(TARGET_PORT),
  ]);
  const child = spawn(spec.command, spec.args, {
    cwd: REPO_ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: spec.shell,
  });

  const deadline = Date.now() + 25000;
  while (Date.now() < deadline) {
    if (await isServerAlive()) {
      return child;
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  child.kill('SIGTERM');
  throw new Error('Gagal menyalakan server wrangler pages dev dalam 25 detik.');
}

async function apiFetch(route, { method = 'GET', body, cookie, headers = {} } = {}) {
  const reqHeaders = {
    Accept: 'application/json',
    ...headers,
  };
  let payload;
  if (body !== undefined) {
    reqHeaders['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  if (cookie) {
    reqHeaders.Cookie = cookie;
  }
  const res = await fetch(`${BASE_URL}${route}`, {
    method,
    headers: reqHeaders,
    body: payload,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  const setCookie = res.headers.get('set-cookie') || '';
  const sessionPair = setCookie ? setCookie.split(';')[0] : '';
  return {
    status: res.status,
    json,
    d1Reads: Number(res.headers.get('x-d1-reads') ?? 0),
    d1Writes: Number(res.headers.get('x-d1-writes') ?? 0),
    cookie: sessionPair || cookie || '',
  };
}

function logPass(step, detail) {
  console.log(`✅ [PASS] ${step}: ${detail}`);
}

async function main() {
  console.log('=== Verifikasi E2E: Manajemen Akun Mandiri & Pemulihan Akun ===');

  // 1. Audit Skema D1
  const tableRows = runD1Json(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name != 'd1_migrations' ORDER BY name;"
  );
  const actualTables = tableRows.map((r) => r.name);
  assert.deepEqual(
    actualTables,
    EXPECTED_TABLES,
    `Daftar tabel D1 berubah! Ditemukan: ${actualTables.join(', ')}`
  );

  const indexRows = runD1Json(
    "SELECT name FROM sqlite_master WHERE type='index' AND name LIKE 'idx_%' ORDER BY name;"
  );
  const actualIndexes = indexRows.map((r) => r.name);
  assert.deepEqual(
    actualIndexes,
    EXPECTED_INDEXES,
    `Daftar indeks D1 berubah! Ditemukan: ${actualIndexes.join(', ')}`
  );

  const userCols = runD1Json('PRAGMA table_info(users);').map((c) => c.name);
  for (const col of ['avatar_url', 'secret_question', 'secret_answer_hash']) {
    assert.ok(userCols.includes(col), `Kolom ${col} tidak ditemukan di tabel users.`);
  }
  logPass(
    '1. Audit Skema D1',
    `${actualTables.length} tabel & ${actualIndexes.length} indeks tetap terkunci; 3 kolom baru terverifikasi di users.`
  );

  // Simpan snapshot awal user uji untuk cleanup akhir
  const [originalUserRow] = runD1Json(
    `SELECT id, display_name, password_hash, contact_encrypted, contact_blind_index, avatar_url, secret_question, secret_answer_hash FROM users WHERE login_id = '${TEST_USER.login_id}' LIMIT 1;`
  );
  assert.ok(originalUserRow, 'User uji andi@siswa.lpklibra.com tidak ditemukan di D1 lokal.');

  let serverProcess = null;
  if (!(await isServerAlive())) {
    serverProcess = await startTempServer();
  }

  try {
    // 2. Uji 401 tanpa cookie
    const unauthProfile = await apiFetch('/api/profile');
    assert.equal(unauthProfile.status, 401);
    assert.equal(unauthProfile.d1Reads, 0);

    const unauthSig = await apiFetch('/api/profile/avatar-signature', { method: 'POST', body: {} });
    assert.equal(unauthSig.status, 401);
    assert.equal(unauthSig.d1Reads, 0);

    // Login siswa uji
    const loginRes = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: { login_id: TEST_USER.login_id, password: TEST_USER.original_password },
    });
    assert.equal(loginRes.status, 200, `Login awal gagal: ${JSON.stringify(loginRes.json)}`);
    let cookie = loginRes.cookie;
    assert.ok(cookie.startsWith('lpk_session='), 'Cookie HttpOnly tidak diterbitkan.');

    // Uji avatar-signature (0 Read, 0 Write D1; 200 jika env ada atau 503 fail-loudly jika belum ada)
    const sigRes = await apiFetch('/api/profile/avatar-signature', {
      method: 'POST',
      body: {},
      cookie,
    });
    assert.ok(
      sigRes.status === 200 || sigRes.status === 503,
      `Status avatar-signature tidak terduga: ${sigRes.status}`
    );
    assert.equal(sigRes.d1Reads, 0, 'avatar-signature harus 0 Read D1');
    assert.equal(sigRes.d1Writes, 0, 'avatar-signature harus 0 Write D1');
    if (sigRes.status === 200) {
      assert.equal(sigRes.json.folder, 'lpklibra/avatars');
      assert.equal(sigRes.json.transformation, 'c_fill,g_auto:face,w_400,h_400,q_auto:good');
    }
    logPass(
      '2. Avatar Signature',
      `HTTP ${sigRes.status} dengan 0 Read & 0 Write D1.`
    );

    // GET /api/profile
    const getProf = await apiFetch('/api/profile', { cookie });
    assert.equal(getProf.status, 200);
    assert.equal(getProf.d1Reads, 1);
    assert.equal(getProf.d1Writes, 0);
    assert.equal('password_hash' in getProf.json.profile, false);
    assert.equal('secret_answer_hash' in getProf.json.profile, false);

    // Tolak avatar_url berbahaya (0 Write)
    for (const badUrl of [
      'data:image/png;base64,iVBORw0KGgo=',
      'javascript:alert(1)',
      'https://evil.example.com/avatar.jpg',
    ]) {
      const badRes = await apiFetch('/api/profile', {
        method: 'PATCH',
        cookie,
        body: { avatar_url: badUrl },
      });
      assert.equal(badRes.status, 400, `URL berbahaya seharusnya ditolak: ${badUrl}`);
      assert.equal(badRes.d1Writes, 0, 'Penolakan URL berbahaya harus 0 Write D1');
    }

    // PATCH profil valid (1 Write)
    const testAvatarUrl =
      'https://res.cloudinary.com/demo/image/upload/v1700000000/lpklibra/avatars/andi_test.webp';
    const patchRes = await apiFetch('/api/profile', {
      method: 'PATCH',
      cookie,
      body: {
        display_name: 'Andi Pratama Updated',
        whatsapp: '081299887766',
        address: 'Jl. Merdeka No. 99, Ngawi',
        avatar_url: testAvatarUrl,
      },
    });
    assert.equal(patchRes.status, 200, `PATCH profil gagal: ${JSON.stringify(patchRes.json)}`);
    assert.equal(patchRes.json.changed, true);
    assert.equal(patchRes.d1Writes, 1, 'PATCH profil dengan perubahan harus 1 Write D1');
    assert.equal(patchRes.json.profile.avatar_url, testAvatarUrl);
    cookie = patchRes.cookie;

    // PATCH ulang dengan data persis sama -> 0 Write D1!
    const noChangeRes = await apiFetch('/api/profile', {
      method: 'PATCH',
      cookie,
      body: {
        display_name: 'Andi Pratama Updated',
        whatsapp: '081299887766',
        address: 'Jl. Merdeka No. 99, Ngawi',
        avatar_url: testAvatarUrl,
      },
    });
    assert.equal(noChangeRes.status, 200);
    assert.equal(noChangeRes.json.changed, false);
    assert.equal(noChangeRes.d1Writes, 0, 'Simpan tanpa perubahan harus 0 Write D1');
    logPass(
      '3. Edit Profil & Validasi Avatar',
      'Edit profil + Cloudinary URL = 1 Write; simpan tanpa ubahan = 0 Write; data:/javascript:/host asing ditolak 400.'
    );

    // 4. Set Secret Question (wajib password saat ini)
    const badSecRes = await apiFetch('/api/profile/secret-question', {
      method: 'POST',
      cookie,
      body: {
        current_password: 'PasswordSalahBanget!',
        secret_question: 'Apa nama sekolah dasar pertama Anda?',
        secret_answer: 'SDN 1 Ngawi',
      },
    });
    assert.equal(badSecRes.status, 400);
    assert.equal(badSecRes.d1Writes, 0);

    const okSecRes = await apiFetch('/api/profile/secret-question', {
      method: 'POST',
      cookie,
      body: {
        current_password: TEST_USER.original_password,
        secret_question: 'Apa nama sekolah dasar pertama Anda?',
        secret_answer: 'SDN 1 Ngawi',
      },
    });
    assert.equal(okSecRes.status, 200, `Set secret question gagal: ${JSON.stringify(okSecRes.json)}`);
    assert.ok(okSecRes.d1Reads <= 2, `d1Reads terlalu tinggi: ${okSecRes.d1Reads}`);
    assert.equal(okSecRes.d1Writes, 1);

    // Verifikasi hash di D1 bukan teks polos
    const [secRow] = runD1Json(
      `SELECT secret_question, secret_answer_hash FROM users WHERE login_id = '${TEST_USER.login_id}' LIMIT 1;`
    );
    assert.equal(secRow.secret_question, 'Apa nama sekolah dasar pertama Anda?');
    assert.ok(
      typeof secRow.secret_answer_hash === 'string' &&
        secRow.secret_answer_hash.startsWith('pbkdf2_sha256$100000$'),
      'secret_answer_hash wajib berbentuk hash PBKDF2-SHA256!'
    );
    assert.equal(secRow.secret_answer_hash.toLowerCase().includes('ngawi'), false);
    logPass(
      '4. Secret Question & PBKDF2 Hash',
      'Password saat ini diverifikasi; jawaban tersimpan sebagai pbkdf2_sha256$100000$... (bukan teks polos).'
    );

    // 5. Ganti Password
    const chPassRes = await apiFetch('/api/profile/change-password', {
      method: 'POST',
      cookie,
      body: {
        current_password: TEST_USER.original_password,
        new_password: TEST_USER.temp_password_1,
      },
    });
    assert.equal(chPassRes.status, 200);
    assert.ok(chPassRes.d1Reads <= 2, `d1Reads terlalu tinggi: ${chPassRes.d1Reads}`);
    assert.equal(chPassRes.d1Writes, 1);

    const loginAfterChPass = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: { login_id: TEST_USER.login_id, password: TEST_USER.temp_password_1 },
    });
    assert.equal(loginAfterChPass.status, 200, 'Login dengan password baru hasil change-password gagal.');
    logPass('5. Ganti Password', '1 Read, 1 Write D1; login dengan password baru berhasil.');

    // 6. Alur Lupa Password (step 1 + step 2 case/whitespace insensitive + rate limit 429)
    const runTag = (Date.now() % 200) + 20;
    const fpFiktif = await apiFetch('/api/auth/forgot-password/question', {
      method: 'POST',
      headers: { 'CF-Connecting-IP': `10.10.${runTag}.1` },
      body: { login_id: 'tidak-ada@lpklibra.com' },
    });
    assert.equal(fpFiktif.status, 200);
    assert.equal(fpFiktif.json.has_question, false);
    assert.ok(fpFiktif.json.message.toLowerCase().includes('admin'));

    const fpQuestion = await apiFetch('/api/auth/forgot-password/question', {
      method: 'POST',
      headers: { 'CF-Connecting-IP': `10.10.${runTag}.2` },
      body: { login_id: TEST_USER.login_id },
    });
    assert.equal(fpQuestion.status, 200);
    assert.equal(fpQuestion.d1Reads, 1);
    assert.equal(fpQuestion.json.has_question, true);
    assert.equal(fpQuestion.json.secret_question, 'Apa nama sekolah dasar pertama Anda?');

    // Uji 5x jawaban salah -> percobaan ke-6 memicu HTTP 429 dengan 0 Read & 0 Write D1
    const rateLimitIp = `10.10.${runTag}.99`;
    for (let i = 1; i <= 5; i += 1) {
      const wrongReset = await apiFetch('/api/auth/forgot-password/reset', {
        method: 'POST',
        headers: { 'CF-Connecting-IP': rateLimitIp },
        body: {
          login_id: TEST_USER.login_id,
          secret_answer: `jawaban salah ${i}`,
          new_password: TEST_USER.temp_password_2,
        },
      });
      assert.equal(wrongReset.status, 400, `Percobaan salah #${i} harus HTTP 400`);
      assert.equal(wrongReset.d1Writes, 0, 'Jawaban salah harus 0 Write D1');
    }
    const blockedReset = await apiFetch('/api/auth/forgot-password/reset', {
      method: 'POST',
      headers: { 'CF-Connecting-IP': rateLimitIp },
      body: {
        login_id: TEST_USER.login_id,
        secret_answer: 'SDN 1 Ngawi',
        new_password: TEST_USER.temp_password_2,
      },
    });
    assert.equal(blockedReset.status, 429, 'Percobaan ke-6 harus diblokir HTTP 429');
    assert.equal(blockedReset.d1Reads, 0, 'HTTP 429 harus 0 Read D1');
    assert.equal(blockedReset.d1Writes, 0, 'HTTP 429 harus 0 Write D1');

    // Reset dengan IP lain + jawaban beda kapital & spasi berlebih -> BERHASIL
    const okReset = await apiFetch('/api/auth/forgot-password/reset', {
      method: 'POST',
      headers: { 'CF-Connecting-IP': `10.10.${runTag}.100` },
      body: {
        login_id: TEST_USER.login_id,
        secret_answer: '   sdn   1    NGAWI  ',
        new_password: TEST_USER.temp_password_2,
      },
    });
    assert.equal(okReset.status, 200, `Reset lupa password gagal: ${JSON.stringify(okReset.json)}`);
    assert.equal(okReset.json.reset, true);
    assert.ok(okReset.d1Reads <= 2, `d1Reads terlalu tinggi: ${okReset.d1Reads}`);
    assert.equal(okReset.d1Writes, 1);

    // Login dengan password hasil reset
    const loginAfterReset = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: { login_id: TEST_USER.login_id, password: TEST_USER.temp_password_2 },
    });
    assert.equal(loginAfterReset.status, 200, 'Login dengan password baru hasil reset gagal.');
    assert.equal(loginAfterReset.json.user.avatar_url, testAvatarUrl);
    logPass(
      '6. Lupa Password & Rate Limit Edge Cache',
      '5x jawaban salah ditolak 400 -> ke-6 HTTP 429 (0 Read/0 Write); jawaban beda kapital/spasi berhasil reset & login baru sukses.'
    );

    // 7. Pengujian Pencegahan Ekstra Reset Password Manual oleh Admin
    // 7a. Non-admin (siswa) ditolak HTTP 403 (0 Read, 0 Write D1)
    const studentCookie = loginAfterReset.cookie;
    const nonAdminReset = await apiFetch('/api/admin/users/reset-password', {
      method: 'POST',
      cookie: studentCookie,
      body: {
        user_id: originalUserRow.id,
        confirm_login_id: TEST_USER.login_id,
        admin_password: TEST_ADMIN.password,
        new_password: TEST_USER.admin_reset_password,
        clear_secret_question: true,
        acknowledged_risk: true,
      },
    });
    assert.equal(nonAdminReset.status, 403, 'Non-admin harus ditolak HTTP 403');
    assert.equal(nonAdminReset.d1Reads, 0, 'Penolakan RBAC 403 harus 0 Read D1');
    assert.equal(nonAdminReset.d1Writes, 0, 'Penolakan RBAC 403 harus 0 Write D1');

    // Login sebagai Admin
    const adminLogin = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: { login_id: TEST_ADMIN.login_id, password: TEST_ADMIN.password },
    });
    assert.equal(adminLogin.status, 200, 'Login Admin gagal.');
    const adminCookie = adminLogin.cookie;
    const adminId = adminLogin.json.user.id;

    // 7b. Admin mencoba mereset akun sendiri -> ditolak HTTP 400 (0 Read, 0 Write D1)
    const selfReset = await apiFetch('/api/admin/users/reset-password', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        user_id: adminId,
        confirm_login_id: TEST_ADMIN.login_id,
        admin_password: TEST_ADMIN.password,
        new_password: TEST_USER.admin_reset_password,
        clear_secret_question: true,
        acknowledged_risk: true,
      },
    });
    assert.equal(selfReset.status, 400, 'Admin mereset dirinya sendiri harus ditolak HTTP 400');
    assert.equal(selfReset.d1Reads, 0, 'Tolak self-reset harus 0 Read D1');
    assert.equal(selfReset.d1Writes, 0, 'Tolak self-reset harus 0 Write D1');

    // 7c. acknowledged_risk: false -> ditolak HTTP 400 (0 Read, 0 Write D1)
    const noAckReset = await apiFetch('/api/admin/users/reset-password', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        user_id: originalUserRow.id,
        confirm_login_id: TEST_USER.login_id,
        admin_password: TEST_ADMIN.password,
        new_password: TEST_USER.admin_reset_password,
        clear_secret_question: true,
        acknowledged_risk: false,
      },
    });
    assert.equal(noAckReset.status, 400, 'acknowledged_risk: false harus ditolak HTTP 400');
    assert.equal(noAckReset.d1Reads, 0, 'Tolak acknowledged_risk: false harus 0 Read D1');
    assert.equal(noAckReset.d1Writes, 0, 'Tolak acknowledged_risk: false harus 0 Write D1');

    // 7d. confirm_login_id salah -> ditolak HTTP 400 (0 Write D1)
    const wrongConfirmReset = await apiFetch('/api/admin/users/reset-password', {
      method: 'POST',
      cookie: adminCookie,
      headers: { 'CF-Connecting-IP': `10.20.${runTag}.1` },
      body: {
        user_id: originalUserRow.id,
        confirm_login_id: 'salah@siswa.lpklibra.com',
        admin_password: TEST_ADMIN.password,
        new_password: TEST_USER.admin_reset_password,
        clear_secret_question: true,
        acknowledged_risk: true,
      },
    });
    assert.equal(wrongConfirmReset.status, 400, 'confirm_login_id salah harus ditolak HTTP 400');
    assert.equal(wrongConfirmReset.d1Writes, 0, 'confirm_login_id salah harus 0 Write D1');

    // 7e. 5x admin_password salah -> ditolak HTTP 401 (0 Write), percobaan ke-6 memicu HTTP 429 (0 Read, 0 Write)
    const adminRlIp = `10.20.${runTag}.99`;
    for (let i = 1; i <= 5; i += 1) {
      const badAdminPwd = await apiFetch('/api/admin/users/reset-password', {
        method: 'POST',
        cookie: adminCookie,
        headers: { 'CF-Connecting-IP': adminRlIp },
        body: {
          user_id: originalUserRow.id,
          confirm_login_id: TEST_USER.login_id,
          admin_password: `AdminSalah!${i}`,
          new_password: TEST_USER.admin_reset_password,
          clear_secret_question: true,
          acknowledged_risk: true,
        },
      });
      assert.equal(badAdminPwd.status, 401, `admin_password salah #${i} harus HTTP 401`);
      assert.equal(badAdminPwd.json.code, 'INVALID_ADMIN_PASSWORD');
      assert.equal(badAdminPwd.d1Writes, 0, 'admin_password salah harus 0 Write D1');
    }
    const adminBlocked = await apiFetch('/api/admin/users/reset-password', {
      method: 'POST',
      cookie: adminCookie,
      headers: { 'CF-Connecting-IP': adminRlIp },
      body: {
        user_id: originalUserRow.id,
        confirm_login_id: TEST_USER.login_id,
        admin_password: TEST_ADMIN.password,
        new_password: TEST_USER.admin_reset_password,
        clear_secret_question: true,
        acknowledged_risk: true,
      },
    });
    assert.equal(adminBlocked.status, 429, 'Percobaan ke-6 setelah 5x salah harus HTTP 429');
    assert.equal(adminBlocked.d1Reads, 0, 'Admin rate-limit 429 harus 0 Read D1');
    assert.equal(adminBlocked.d1Writes, 0, 'Admin rate-limit 429 harus 0 Write D1');

    // 7f. Reset valid oleh Admin dengan semua 4 lapis terpenuhi (clear_secret_question: true)
    const validAdminReset = await apiFetch('/api/admin/users/reset-password', {
      method: 'POST',
      cookie: adminCookie,
      headers: { 'CF-Connecting-IP': `10.20.${runTag}.100` },
      body: {
        user_id: originalUserRow.id,
        confirm_login_id: `  ${TEST_USER.login_id.toUpperCase()}  `,
        admin_password: TEST_ADMIN.password,
        new_password: TEST_USER.admin_reset_password,
        clear_secret_question: true,
        acknowledged_risk: true,
      },
    });
    assert.equal(
      validAdminReset.status,
      200,
      `Reset valid oleh Admin gagal: ${JSON.stringify(validAdminReset.json)}`
    );
    assert.equal(validAdminReset.json.ok, true);
    assert.equal(validAdminReset.json.user_id, originalUserRow.id);
    assert.equal(validAdminReset.json.login_id, TEST_USER.login_id);
    assert.equal(validAdminReset.json.cleared_secret_question, true);
    assert.equal('password_hash' in validAdminReset.json, false);
    assert.equal('admin_password' in validAdminReset.json, false);
    assert.equal('new_password' in validAdminReset.json, false);
    assert.ok(
      validAdminReset.d1Reads <= 3,
      `d1Reads reset Admin terlalu tinggi: ${validAdminReset.d1Reads}`
    );
    assert.equal(validAdminReset.d1Writes, 1, 'Reset Admin harus tepat 1 Write D1');

    // Verifikasi secret_question & secret_answer_hash di D1 menjadi NULL
    const [afterAdminResetRow] = runD1Json(
      `SELECT secret_question, secret_answer_hash FROM users WHERE id = '${originalUserRow.id}' LIMIT 1;`
    );
    assert.equal(afterAdminResetRow.secret_question, null, 'secret_question harus NULL');
    assert.equal(afterAdminResetRow.secret_answer_hash, null, 'secret_answer_hash harus NULL');

    // Verifikasi password lama ditolak & password baru dari Admin berhasil login
    const oldPwdLogin = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: { login_id: TEST_USER.login_id, password: TEST_USER.temp_password_2 },
    });
    assert.equal(oldPwdLogin.status, 401, 'Password lama seharusnya ditolak setelah reset Admin.');

    const newAdminPwdLogin = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: { login_id: TEST_USER.login_id, password: TEST_USER.admin_reset_password },
    });
    assert.equal(
      newAdminPwdLogin.status,
      200,
      'Login dengan password sementara dari Admin seharusnya berhasil.'
    );
    logPass(
      '7. Admin Reset Password (4 Lapis Pencegahan)',
      `Non-admin 403, self-reset 400, no-ack 400, wrong-confirm 400, 5x wrong admin_pwd -> 429 (0R/0W); reset valid 200 (${validAdminReset.d1Reads}R/${validAdminReset.d1Writes}W), secret_question=NULL, login baru sukses.`
    );
  } finally {
    // Cleanup: kembalikan baris user uji ke kondisi semula
    const esc = (v) => (v === null || v === undefined ? 'NULL' : `'${String(v).replace(/'/g, "''")}'`);
    runD1Json(
      `UPDATE users SET display_name = ${esc(originalUserRow.display_name)}, password_hash = ${esc(originalUserRow.password_hash)}, contact_encrypted = ${esc(originalUserRow.contact_encrypted)}, contact_blind_index = ${esc(originalUserRow.contact_blind_index)}, avatar_url = ${esc(originalUserRow.avatar_url)}, secret_question = ${esc(originalUserRow.secret_question)}, secret_answer_hash = ${esc(originalUserRow.secret_answer_hash)} WHERE id = ${esc(originalUserRow.id)};`
    );

    if (serverProcess) {
      serverProcess.kill('SIGTERM');
    }
  }

  console.log('\n🎉 SEMUA VERIFIKASI E2E PROFIL & PEMULIHAN AKUN 100% PASS!');
}

main().catch((err) => {
  console.error('\n❌ VERIFIKASI GAGAL:', err?.message || err);
  process.exit(1);
});
