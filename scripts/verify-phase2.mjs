#!/usr/bin/env node
/**
 * LPK Libra v2 — Suite Pengujian Otomatis Phase 2 (Empirical D1 Quota & RBAC Audit)
 *
 * Menjalankan 9 skenario verifikasi nyata terhadap `wrangler pages dev` + local Cloudflare D1:
 *   1. Audit Skema D1 (tepat 7 tabel inti & 7 indeks eksplisit idx_*)
 *   2. Audit Enkripsi & Password Hash di D1 (PBKDF2-SHA256 100k + AES-GCM-256 v1$ + HMAC blind index)
 *   3. Auth Stateless 0-Read (HttpOnly, SameSite=Lax, GET /api/auth/me X-D1-Reads: 0, password salah 401)
 *   4. Isolasi RBAC Lintas-Siswa & Lintas-Peran (student_id spoof diabaikan, 403 lintas peran & lintas kelas)
 *   5. Reload 0-Read D1 tanpa perubahan (GET /api/version versi sama, X-D1-Reads: 0)
 *   6. 0-Write saat simpan tanpa ubahan (dirty_rows kosong, nilai sama persis, URL Classroom sama)
 *   7. 1-Read Delta Sync pasca-ubah raport (PATCH writes: 1, delta siswa 1 baris, siswa lain tetap versi lama)
 *   8. Admin 1-Read Summary & Pagination <= 20 (X-D1-Reads: 1, key === 'singleton', hard-cap limit <= 20)
 *   9. Zero Background Activity Static Audit di src/**\/*.{js,jsx}
 *
 * Penggunaan:
 *   npm run test:phase2
 *   BASE_URL=http://127.0.0.1:8788 node scripts/verify-phase2.mjs
 *   node scripts/verify-phase2.mjs --spawn
 *   node scripts/verify-phase2.mjs --print-curl
 *
 * Perintah curl ekuivalen (PowerShell / Bash gunakan curl.exe di Windows agar tidak terkena alias Invoke-WebRequest):
 *
 *   # 1. Login Siswa 1 & simpan cookie HttpOnly
 *   curl.exe -i -c sis1.cookies -X POST http://127.0.0.1:8788/api/auth/login \
 *     -H "Content-Type: application/json" \
 *     -d '{"login_id":"andi@siswa.lpklibra.com","password":"LibraSiswa!2026"}'
 *
 *   # 2. Verifikasi sesi stateless (harus X-D1-Reads: 0)
 *   curl.exe -i -b sis1.cookies http://127.0.0.1:8788/api/auth/me
 *
 *   # 3. Sync awal & uji isolasi student_id spoof (student_id=sis_02 wajib diabaikan)
 *   curl.exe -i -b sis1.cookies "http://127.0.0.1:8788/api/student/sync?since_version=0&student_id=sis_02"
 *
 *   # 4. Uji RBAC lintas peran (harus 403)
 *   curl.exe -i -b sis1.cookies http://127.0.0.1:8788/api/instructor/sync
 *   curl.exe -i -b sis1.cookies http://127.0.0.1:8788/api/admin/summary
 *
 *   # 5. Reload 0-Read tanpa perubahan (harus X-D1-Reads: 0 & versi sama)
 *   curl.exe -i -b sis1.cookies http://127.0.0.1:8788/api/version
 *
 *   # 6. Login Instruktur 2 & uji edit kelas Instruktur 1 (harus 403)
 *   curl.exe -i -c ins2.cookies -X POST http://127.0.0.1:8788/api/auth/login \
 *     -H "Content-Type: application/json" \
 *     -d '{"login_id":"siti@lpklibra.com","password":"LibraInstruktur!2026"}'
 *   curl.exe -i -b ins2.cookies -X PATCH http://127.0.0.1:8788/api/instructor/classes/cls_aktif_01/classroom \
 *     -H "Content-Type: application/json" \
 *     -d '{"classroom_url":"https://classroom.google.com/c/unauthorized"}'
 *
 *   # 7. Login Instruktur 1 & uji 0-Write (dirty_rows kosong / URL sama)
 *   curl.exe -i -c ins1.cookies -X POST http://127.0.0.1:8788/api/auth/login \
 *     -H "Content-Type: application/json" \
 *     -d '{"login_id":"budi@lpklibra.com","password":"LibraInstruktur!2026"}'
 *   curl.exe -i -b ins1.cookies -X PATCH http://127.0.0.1:8788/api/instructor/classes/cls_aktif_01/reports \
 *     -H "Content-Type: application/json" \
 *     -d '{"dirty_rows":[]}'
 *   curl.exe -i -b ins1.cookies -X PATCH http://127.0.0.1:8788/api/instructor/classes/cls_aktif_01/classroom \
 *     -H "Content-Type: application/json" \
 *     -d '{"classroom_url":"https://classroom.google.com/c/example-off-2026-a1"}'
 *
 *   # 8. Ubah raport enr_01 lalu cek versi & delta siswa 1
 *   curl.exe -i -b ins1.cookies -X PATCH http://127.0.0.1:8788/api/instructor/classes/cls_aktif_01/reports \
 *     -H "Content-Type: application/json" \
 *     -d '{"dirty_rows":[{"id":"enr_01","completion_status":"lulus","report_json":{"scores":{"word":90,"excel":95,"powerpoint":86,"gworkspace":92},"attendance_pct":100,"instructor_note":"Konsisten dan cepat memahami integrasi Google Workspace."}}]}'
 *   curl.exe -i -b sis1.cookies http://127.0.0.1:8788/api/version
 *   curl.exe -i -b sis1.cookies "http://127.0.0.1:8788/api/student/sync?since_version=1"
 *
 *   # 9. Admin 1-Read summary & pagination <= 20
 *   curl.exe -i -c adm.cookies -X POST http://127.0.0.1:8788/api/auth/login \
 *     -H "Content-Type: application/json" \
 *     -d '{"login_id":"admin@lpklibra.com","password":"LibraAdminDev!2026"}'
 *   curl.exe -i -b adm.cookies http://127.0.0.1:8788/api/admin/summary
 *   curl.exe -i -b adm.cookies "http://127.0.0.1:8788/api/admin/users?limit=100"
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

const ARGS = new Set(process.argv.slice(2));
const FORCE_SPAWN = ARGS.has('--spawn');
const PRINT_CURL = ARGS.has('--print-curl');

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

const CREDS = {
  admin: { login_id: 'admin@lpklibra.com', password: 'LibraAdminDev!2026' },
  ins1: { login_id: 'budi@lpklibra.com', password: 'LibraInstruktur!2026' },
  ins2: { login_id: 'siti@lpklibra.com', password: 'LibraInstruktur!2026' },
  sis1: { login_id: 'andi@siswa.lpklibra.com', password: 'LibraSiswa!2026' },
  sis2: { login_id: 'dewi@siswa.lpklibra.com', password: 'LibraSiswa!2026' },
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
    timeout: 60000,
    windowsHide: true,
  });

  if (res.error) {
    throw new Error(`Gagal menjalankan wrangler d1 execute: ${res.error.message}`);
  }
  if (res.status !== 0) {
    throw new Error(
      `wrangler d1 execute exit ${res.status}\nSTDOUT: ${res.stdout}\nSTDERR: ${res.stderr}`
    );
  }

  const raw = (res.stdout || '').trim();
  const jsonStart = raw.indexOf('[');
  const jsonEnd = raw.lastIndexOf(']');
  if (jsonStart === -1 || jsonEnd === -1 || jsonEnd < jsonStart) {
    throw new Error(`Output JSON wrangler tidak dikenali:\n${raw}\nSTDERR:\n${res.stderr}`);
  }

  const parsed = JSON.parse(raw.slice(jsonStart, jsonEnd + 1));
  assert.ok(Array.isArray(parsed) && parsed.length > 0, 'Hasil JSON D1 harus berupa array tidak kosong.');
  assert.equal(parsed[0].success, true, `Query D1 gagal: ${sql}`);
  return parsed[0].results || [];
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function isServerListening(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1500);
  try {
    await fetch(`${url}/api/auth/me`, {
      method: 'GET',
      signal: controller.signal,
    });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function waitForServer(url, child, getLogs, timeoutMs = 45000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (child && child.exitCode !== null) {
      throw new Error(
        `wrangler pages dev berhenti prematur (exit ${child.exitCode}).\nLogs:\n${getLogs()}`
      );
    }
    if (await isServerListening(url)) {
      return;
    }
    await sleep(400);
  }
  throw new Error(
    `Timeout (${timeoutMs}ms) menunggu server ${url} siap.\nLogs:\n${getLogs()}`
  );
}

async function killProcessTree(child) {
  if (!child || child.exitCode !== null || child.pid === undefined) {
    return;
  }
  if (process.platform === 'win32') {
    await new Promise((resolve) => {
      const killer = spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], {
        stdio: 'ignore',
        windowsHide: true,
      });
      killer.on('close', () => resolve());
      killer.on('error', () => {
        try {
          child.kill('SIGTERM');
        } catch {
          // Abaikan error shutdown.
        }
        resolve();
      });
    });
    return;
  }

  try {
    process.kill(-child.pid, 'SIGTERM');
  } catch {
    try {
      child.kill('SIGTERM');
    } catch {
      // Abaikan error shutdown.
    }
  }
  await Promise.race([
    new Promise((resolve) => child.once('exit', resolve)),
    sleep(3000),
  ]);
  if (child.exitCode === null) {
    try {
      child.kill('SIGKILL');
    } catch {
      // Abaikan error shutdown.
    }
  }
}

class CookieClient {
  constructor(label, baseUrl) {
    this.label = label;
    this.baseUrl = baseUrl;
    this.cookies = new Map();
  }

  captureSetCookies(headers) {
    let setCookies = [];
    if (typeof headers.getSetCookie === 'function') {
      setCookies = headers.getSetCookie();
    } else {
      const single = headers.get('set-cookie');
      if (single) setCookies = [single];
    }

    for (const raw of setCookies) {
      const firstPart = raw.split(';')[0];
      const eqIdx = firstPart.indexOf('=');
      if (eqIdx === -1) continue;
      const name = firstPart.slice(0, eqIdx).trim();
      const value = firstPart.slice(eqIdx + 1).trim();
      if (!value) {
        this.cookies.delete(name);
      } else {
        this.cookies.set(name, value);
      }
    }
    return setCookies;
  }

  cookieHeader() {
    if (this.cookies.size === 0) return '';
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');
  }

  async request(method, pathname, { body } = {}) {
    const headers = new Headers();
    const cookie = this.cookieHeader();
    if (cookie) {
      headers.set('Cookie', cookie);
    }
    let payload;
    if (body !== undefined) {
      headers.set('Content-Type', 'application/json');
      payload = JSON.stringify(body);
    }

    if (PRINT_CURL) {
      const parts = [`curl.exe -i -X ${method} "${this.baseUrl}${pathname}"`];
      if (cookie) parts.push(`-H "Cookie: ${cookie}"`);
      if (payload !== undefined) {
        parts.push('-H "Content-Type: application/json"');
        parts.push(`-d '${payload}'`);
      }
      console.log(`  [curl:${this.label}] ${parts.join(' ')}`);
    }

    const res = await fetch(`${this.baseUrl}${pathname}`, {
      method,
      headers,
      body: payload,
      redirect: 'manual',
    });

    const setCookies = this.captureSetCookies(res.headers);
    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }

    return {
      status: res.status,
      headers: res.headers,
      setCookies,
      reads: res.headers.get('x-d1-reads'),
      writes: res.headers.get('x-d1-writes'),
      text,
      json,
    };
  }
}

function collectSourceFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectSourceFiles(full));
    } else if (entry.isFile() && /\.(js|jsx)$/i.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

function printHeader() {
  console.log('==============================================================');
  console.log('LPK Libra v2 — Phase 2 Empirical Verification Suite');
  console.log(`Target URL : ${BASE_URL}`);
  console.log(`Mode       : ${FORCE_SPAWN ? 'forced spawn' : 'auto-detect / spawn if idle'}`);
  console.log('==============================================================\n');
}

function logPass(index, title, details = []) {
  console.log(`[PASS] ${index}/9 ${title}`);
  for (const line of details) {
    console.log(`       ${line}`);
  }
}

async function runSuite() {
  printHeader();

  let serverChild = null;
  const serverLogs = [];
  const appendLog = (chunk) => {
    const text = String(chunk);
    serverLogs.push(text);
    if (serverLogs.length > 80) serverLogs.shift();
  };

  try {
    const alreadyListening = FORCE_SPAWN ? false : await isServerListening(BASE_URL);

    if (alreadyListening) {
      console.log(`Server sudah aktif di ${BASE_URL} (tidak spawn proses baru).\n`);
    } else {
      if (FORCE_SPAWN && (await isServerListening(BASE_URL))) {
        throw new Error(
          `Port ${TARGET_PORT} sudah dipakai proses lain saat mode --spawn. Hentikan server tersebut atau ubah BASE_URL.`
        );
      }

      const distDir = path.join(REPO_ROOT, 'dist');
      assert.ok(fs.existsSync(distDir), 'Folder dist/ belum tersedia. Jalankan npm run build terlebih dahulu.');

      console.log(`Memulai wrangler pages dev di http://${TARGET_HOST}:${TARGET_PORT} ...`);
      const spec = getWranglerSpawnSpec([
        'pages',
        'dev',
        'dist',
        '--port',
        TARGET_PORT,
        '--ip',
        TARGET_HOST,
        '--show-interactive-dev-session=false',
      ]);

      serverChild = spawn(spec.command, spec.args, {
        cwd: REPO_ROOT,
        stdio: ['ignore', 'pipe', 'pipe'],
        shell: spec.shell,
        windowsHide: true,
        detached: process.platform !== 'win32',
      });
      serverChild.stdout.on('data', appendLog);
      serverChild.stderr.on('data', appendLog);

      await waitForServer(BASE_URL, serverChild, () => serverLogs.join(''));
      console.log(`Server wrangler pages dev siap di ${BASE_URL}.\n`);
    }

    // ------------------------------------------------------------------
    // Skenario 1: Audit Skema D1 (7 Tabel & 7 Indeks)
    // ------------------------------------------------------------------
    const tableRows = runD1Json(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name != 'd1_migrations' ORDER BY name;"
    );
    const indexRows = runD1Json(
      "SELECT name FROM sqlite_master WHERE type='index' AND name LIKE 'idx_%' ORDER BY name;"
    );
    const nonAutoIndexRows = runD1Json(
      "SELECT name FROM sqlite_master WHERE type='index' AND name NOT LIKE 'sqlite_autoindex_%' ORDER BY name;"
    );

    const tableNames = tableRows.map((r) => r.name);
    const indexNames = indexRows.map((r) => r.name);
    const nonAutoIndexNames = nonAutoIndexRows.map((r) => r.name);

    assert.equal(tableNames.length, 7, `Jumlah tabel inti harus 7, ditemukan ${tableNames.length}: ${tableNames.join(', ')}`);
    assert.deepEqual(tableNames, EXPECTED_TABLES, `Daftar tabel inti tidak sesuai: ${tableNames.join(', ')}`);
    assert.equal(indexNames.length, 7, `Jumlah indeks idx_* harus 7, ditemukan ${indexNames.length}: ${indexNames.join(', ')}`);
    assert.deepEqual(indexNames, EXPECTED_INDEXES, `Daftar indeks idx_* tidak sesuai: ${indexNames.join(', ')}`);
    assert.equal(nonAutoIndexNames.length, 7, `Total indeks non-autoindex harus 7, ditemukan ${nonAutoIndexNames.length}: ${nonAutoIndexNames.join(', ')}`);

    logPass(1, 'Audit Skema D1 (7 Tabel & 7 Indeks)', [
      `tables (${tableNames.length}): ${tableNames.join(', ')}`,
      `indexes (${indexNames.length}): ${indexNames.join(', ')}`,
    ]);

    // ------------------------------------------------------------------
    // Skenario 2: Audit Enkripsi & Password Hash di D1
    // ------------------------------------------------------------------
    const userRows = runD1Json(
      'SELECT id, login_id, role, password_hash, contact_encrypted, contact_blind_index FROM users ORDER BY id;'
    );
    assert.ok(userRows.length >= 5, `Minimal 5 user fixture diharapkan (1 admin + 2 instruktur + 2 siswa), ditemukan ${userRows.length}.`);

    const expectedEncryptedIds = ['ins_01', 'ins_02', 'sis_01', 'sis_02'];
    const usersById = new Map(userRows.map((u) => [u.id, u]));
    for (const id of expectedEncryptedIds) {
      assert.ok(usersById.has(id), `User fixture ${id} tidak ditemukan di D1.`);
      const row = usersById.get(id);
      assert.ok(
        typeof row.contact_encrypted === 'string' && row.contact_encrypted.startsWith('v1$'),
        `${id}: contact_encrypted harus dimulai dengan 'v1$' (ditemukan: ${row.contact_encrypted})`
      );
      assert.ok(
        !row.contact_encrypted.includes('0856') && !row.contact_encrypted.includes('628'),
        `${id}: contact_encrypted tidak boleh mengandung nomor WA plaintext!`
      );
      assert.ok(
        typeof row.contact_blind_index === 'string' && /^[0-9a-f]{64}$/i.test(row.contact_blind_index),
        `${id}: contact_blind_index harus 64 hex HMAC-SHA256.`
      );
    }

    for (const row of userRows) {
      assert.ok(
        typeof row.password_hash === 'string' && row.password_hash.startsWith('pbkdf2_sha256$100000$'),
        `${row.id}: password_hash harus dimulai dengan 'pbkdf2_sha256$100000$'.`
      );
      if (row.contact_encrypted !== null) {
        assert.ok(
          typeof row.contact_encrypted === 'string' && row.contact_encrypted.startsWith('v1$'),
          `${row.id}: contact_encrypted harus dimulai dengan 'v1$'.`
        );
        assert.ok(
          !row.contact_encrypted.includes('0856') && !row.contact_encrypted.includes('628'),
          `${row.id}: contact_encrypted tidak boleh mengandung plaintext nomor WA.`
        );
      }
    }

    logPass(2, 'Audit Enkripsi & Password Hash di D1', [
      `total users checked: ${userRows.length}`,
      `all password_hash prefix: pbkdf2_sha256$100000$`,
      `fixture encrypted contacts (${expectedEncryptedIds.length}): v1$... (no '0856'/'628' plaintext)`,
    ]);

    // ------------------------------------------------------------------
    // Skenario 3: Auth Stateless 0-Read
    // ------------------------------------------------------------------
    const sis1 = new CookieClient('sis1', BASE_URL);
    const sis1Login = await sis1.request('POST', '/api/auth/login', { body: CREDS.sis1 });
    assert.equal(sis1Login.status, 200, `Login Siswa 1 harus 200, dapat ${sis1Login.status}: ${sis1Login.text}`);
    assert.equal(sis1Login.writes, '0', `Login Siswa 1 X-D1-Writes harus '0', dapat '${sis1Login.writes}'`);
    assert.ok(
      sis1Login.setCookies.some((c) => /httponly/i.test(c) && /samesite=lax/i.test(c)),
      `Set-Cookie login Siswa 1 harus memuat HttpOnly dan SameSite=Lax. Dapat: ${sis1Login.setCookies.join(' | ')}`
    );

    const sis1Me = await sis1.request('GET', '/api/auth/me');
    assert.equal(sis1Me.status, 200, `GET /api/auth/me harus 200, dapat ${sis1Me.status}`);
    assert.equal(sis1Me.reads, '0', `GET /api/auth/me X-D1-Reads harus '0', dapat '${sis1Me.reads}'`);
    assert.equal(sis1Me.writes, '0', `GET /api/auth/me X-D1-Writes harus '0', dapat '${sis1Me.writes}'`);
    assert.equal(sis1Me.json?.user?.id, 'sis_01', 'user.id pada /api/auth/me harus sis_01');
    assert.equal(sis1Me.json?.user?.role, 'siswa', 'user.role pada /api/auth/me harus siswa');

    const badLoginClient = new CookieClient('bad', BASE_URL);
    const badLogin = await badLoginClient.request('POST', '/api/auth/login', {
      body: { login_id: CREDS.sis1.login_id, password: 'SalahPassword123!' },
    });
    assert.equal(badLogin.status, 401, `Login password salah harus 401, dapat ${badLogin.status}`);
    assert.equal(badLogin.writes, '0', `Login gagal X-D1-Writes harus '0', dapat '${badLogin.writes}'`);

    logPass(3, 'Auth Stateless 0-Read', [
      `POST /api/auth/login (sis_01): ${sis1Login.status} | X-D1-Reads: ${sis1Login.reads} | X-D1-Writes: ${sis1Login.writes} | Set-Cookie: HttpOnly; SameSite=Lax`,
      `GET /api/auth/me (sis_01): ${sis1Me.status} | X-D1-Reads: ${sis1Me.reads} | X-D1-Writes: ${sis1Me.writes}`,
      `POST /api/auth/login (wrong pwd): ${badLogin.status} | X-D1-Reads: ${badLogin.reads} | X-D1-Writes: ${badLogin.writes}`,
    ]);

    // ------------------------------------------------------------------
    // Skenario 4: Isolasi RBAC Lintas-Siswa & Lintas-Peran
    // ------------------------------------------------------------------
    const sis1SpoofSync = await sis1.request('GET', '/api/student/sync?since_version=0&student_id=sis_02');
    assert.equal(sis1SpoofSync.status, 200, `Sync Siswa 1 harus 200, dapat ${sis1SpoofSync.status}: ${sis1SpoofSync.text}`);
    assert.ok(Array.isArray(sis1SpoofSync.json?.enrollments) && sis1SpoofSync.json.enrollments.length >= 1, 'Siswa 1 harus punya >= 1 enrollment.');
    for (const enr of sis1SpoofSync.json.enrollments) {
      assert.equal(enr.student_id, 'sis_01', `Isolasi jebol! Siswa 1 menerima enrollment milik ${enr.student_id}`);
    }
    for (const crt of sis1SpoofSync.json.certificates || []) {
      assert.equal(crt.student_id, 'sis_01', `Isolasi jebol! Siswa 1 menerima sertifikat milik ${crt.student_id}`);
    }

    const sis1InitialVersion = sis1SpoofSync.json.latest_version;
    assert.ok(Number.isInteger(sis1InitialVersion) && sis1InitialVersion >= 1, `latest_version Siswa 1 tidak valid: ${sis1InitialVersion}`);

    const sis1ToInstructor = await sis1.request('GET', '/api/instructor/sync');
    assert.equal(sis1ToInstructor.status, 403, `Siswa 1 -> /api/instructor/sync harus 403, dapat ${sis1ToInstructor.status}`);

    const sis1ToAdmin = await sis1.request('GET', '/api/admin/summary');
    assert.equal(sis1ToAdmin.status, 403, `Siswa 1 -> /api/admin/summary harus 403, dapat ${sis1ToAdmin.status}`);

    const ins2 = new CookieClient('ins2', BASE_URL);
    const ins2Login = await ins2.request('POST', '/api/auth/login', { body: CREDS.ins2 });
    assert.equal(ins2Login.status, 200, `Login Instruktur 2 harus 200, dapat ${ins2Login.status}`);

    const ins2Hijack = await ins2.request('PATCH', '/api/instructor/classes/cls_aktif_01/classroom', {
      body: { classroom_url: 'https://classroom.google.com/c/unauthorized-edit' },
    });
    assert.equal(ins2Hijack.status, 403, `Instruktur 2 edit kelas ins_01 harus 403, dapat ${ins2Hijack.status}`);

    logPass(4, 'Isolasi RBAC Lintas-Siswa & Lintas-Peran', [
      `GET /api/student/sync?since_version=0&student_id=sis_02: ${sis1SpoofSync.status} | enrollments=${sis1SpoofSync.json.enrollments.length} (all sis_01) | latest_version=${sis1InitialVersion} | X-D1-Reads: ${sis1SpoofSync.reads}`,
      `GET /api/instructor/sync (as sis_01): ${sis1ToInstructor.status}`,
      `GET /api/admin/summary (as sis_01): ${sis1ToAdmin.status}`,
      `PATCH /api/instructor/classes/cls_aktif_01/classroom (as ins_02): ${ins2Hijack.status} | X-D1-Writes: ${ins2Hijack.writes}`,
    ]);

    // ------------------------------------------------------------------
    // Skenario 5: Reload 0-Read D1 (Tanpa Perubahan)
    // ------------------------------------------------------------------
    const sis1ReloadVersion = await sis1.request('GET', '/api/version');
    assert.equal(sis1ReloadVersion.status, 200, `GET /api/version (sis_01) harus 200, dapat ${sis1ReloadVersion.status}`);
    assert.equal(sis1ReloadVersion.reads, '0', `GET /api/version (sis_01) X-D1-Reads harus '0', dapat '${sis1ReloadVersion.reads}'`);
    assert.equal(sis1ReloadVersion.writes, '0', `GET /api/version (sis_01) X-D1-Writes harus '0', dapat '${sis1ReloadVersion.writes}'`);
    assert.equal(
      sis1ReloadVersion.json?.version,
      sis1InitialVersion,
      `Versi reload Siswa 1 harus sama (${sis1InitialVersion}), dapat ${sis1ReloadVersion.json?.version}`
    );

    // Prime Siswa 2 agar versi awalnya diketahui sebelum mutasi raport enr_01.
    const sis2 = new CookieClient('sis2', BASE_URL);
    const sis2Login = await sis2.request('POST', '/api/auth/login', { body: CREDS.sis2 });
    assert.equal(sis2Login.status, 200, `Login Siswa 2 harus 200, dapat ${sis2Login.status}`);
    const sis2InitialSync = await sis2.request('GET', '/api/student/sync?since_version=0');
    assert.equal(sis2InitialSync.status, 200, `Sync awal Siswa 2 harus 200, dapat ${sis2InitialSync.status}`);
    const sis2InitialVersion = sis2InitialSync.json.latest_version;
    const sis2BeforeVer = await sis2.request('GET', '/api/version');
    assert.equal(sis2BeforeVer.status, 200);
    assert.equal(sis2BeforeVer.reads, '0', `GET /api/version (sis_02) X-D1-Reads harus '0', dapat '${sis2BeforeVer.reads}'`);
    assert.equal(sis2BeforeVer.json?.version, sis2InitialVersion);

    logPass(5, 'Reload 0-Read D1 (Tanpa Perubahan)', [
      `GET /api/version (sis_01): ${sis1ReloadVersion.status} | version=${sis1ReloadVersion.json.version} (=== local ${sis1InitialVersion}) | source=${sis1ReloadVersion.json.source} | X-D1-Reads: ${sis1ReloadVersion.reads}`,
      `GET /api/version (sis_02 baseline): ${sis2BeforeVer.status} | version=${sis2BeforeVer.json.version} | X-D1-Reads: ${sis2BeforeVer.reads}`,
    ]);

    // ------------------------------------------------------------------
    // Skenario 6: 0-Write Saat Simpan Tanpa Ubahan
    // ------------------------------------------------------------------
    const ins1 = new CookieClient('ins1', BASE_URL);
    const ins1Login = await ins1.request('POST', '/api/auth/login', { body: CREDS.ins1 });
    assert.equal(ins1Login.status, 200, `Login Instruktur 1 harus 200, dapat ${ins1Login.status}`);

    const ins1Sync = await ins1.request('GET', '/api/instructor/sync?since_version=0');
    assert.equal(ins1Sync.status, 200, `Sync Instruktur 1 harus 200, dapat ${ins1Sync.status}`);

    const cls01 = (ins1Sync.json?.classes || []).find((c) => c.id === 'cls_aktif_01');
    const enr01 = (ins1Sync.json?.enrollments || []).find((e) => e.id === 'enr_01');
    assert.ok(cls01, 'cls_aktif_01 tidak ditemukan pada sync Instruktur 1.');
    assert.ok(enr01, 'enr_01 tidak ditemukan pada sync Instruktur 1.');
    const enr01Report = JSON.parse(enr01.report_json);

    const saveEmpty = await ins1.request('PATCH', '/api/instructor/classes/cls_aktif_01/reports', {
      body: { dirty_rows: [] },
    });
    assert.equal(saveEmpty.status, 200, `dirty_rows kosong harus 200, dapat ${saveEmpty.status}`);
    assert.equal(saveEmpty.json?.writes, 0, `dirty_rows kosong writes harus 0, dapat ${saveEmpty.json?.writes}`);
    assert.equal(saveEmpty.writes, '0', `dirty_rows kosong X-D1-Writes harus '0', dapat '${saveEmpty.writes}'`);

    const saveIdentical = await ins1.request('PATCH', '/api/instructor/classes/cls_aktif_01/reports', {
      body: {
        dirty_rows: [
          {
            id: 'enr_01',
            completion_status: enr01.completion_status,
            // Sengaja kirim urutan key berbeda untuk memastikan server-side diff canonicalization bekerja.
            report_json: {
              instructor_note: enr01Report.instructor_note,
              attendance_pct: enr01Report.attendance_pct,
              scores: {
                gworkspace: enr01Report.scores.gworkspace,
                powerpoint: enr01Report.scores.powerpoint,
                excel: enr01Report.scores.excel,
                word: enr01Report.scores.word,
              },
            },
          },
        ],
      },
    });
    assert.equal(saveIdentical.status, 200, `Raport identik harus 200, dapat ${saveIdentical.status}: ${saveIdentical.text}`);
    assert.equal(saveIdentical.json?.writes, 0, `Raport identik writes harus 0, dapat ${saveIdentical.json?.writes}`);
    assert.equal(saveIdentical.writes, '0', `Raport identik X-D1-Writes harus '0', dapat '${saveIdentical.writes}'`);

    const saveSameClassroom = await ins1.request('PATCH', '/api/instructor/classes/cls_aktif_01/classroom', {
      body: { classroom_url: cls01.classroom_url },
    });
    assert.equal(saveSameClassroom.status, 200, `URL Classroom sama harus 200, dapat ${saveSameClassroom.status}: ${saveSameClassroom.text}`);
    assert.equal(saveSameClassroom.json?.unchanged, true, `URL Classroom sama unchanged harus true`);
    assert.equal(saveSameClassroom.writes, '0', `URL Classroom sama X-D1-Writes harus '0', dapat '${saveSameClassroom.writes}'`);

    logPass(6, '0-Write Saat Simpan Tanpa Ubahan', [
      `PATCH reports (dirty_rows=[]): ${saveEmpty.status} | writes=${saveEmpty.json.writes} | X-D1-Reads: ${saveEmpty.reads} | X-D1-Writes: ${saveEmpty.writes}`,
      `PATCH reports (enr_01 identical values, reordered keys): ${saveIdentical.status} | writes=${saveIdentical.json.writes} | X-D1-Reads: ${saveIdentical.reads} | X-D1-Writes: ${saveIdentical.writes}`,
      `PATCH classroom (same URL): ${saveSameClassroom.status} | unchanged=${saveSameClassroom.json.unchanged} | X-D1-Reads: ${saveSameClassroom.reads} | X-D1-Writes: ${saveSameClassroom.writes}`,
    ]);

    // ------------------------------------------------------------------
    // Skenario 7: 1-Read Delta Sync Pasca-Ubah Raport
    // ------------------------------------------------------------------
    const currentExcel = Number(enr01Report.scores.excel);
    const nextExcel = currentExcel === 95 ? 88 : 95;
    const mutatedReport = {
      ...enr01Report,
      scores: {
        ...enr01Report.scores,
        excel: nextExcel,
      },
    };

    const saveChanged = await ins1.request('PATCH', '/api/instructor/classes/cls_aktif_01/reports', {
      body: {
        dirty_rows: [
          {
            id: 'enr_01',
            completion_status: enr01.completion_status,
            report_json: mutatedReport,
          },
        ],
      },
    });
    assert.equal(saveChanged.status, 200, `PATCH raport ubahan harus 200, dapat ${saveChanged.status}: ${saveChanged.text}`);
    assert.equal(saveChanged.json?.writes, 1, `PATCH raport ubahan writes harus 1, dapat ${saveChanged.json?.writes}`);
    assert.equal(saveChanged.json?.updated?.length, 1, 'PATCH raport harus mengembalikan tepat 1 baris terbaru.');
    assert.equal(saveChanged.json.updated[0].id, 'enr_01');
    const savedReport = JSON.parse(saveChanged.json.updated[0].report_json);
    assert.equal(savedReport.scores.excel, nextExcel, 'Respons PATCH tidak memuat nilai excel baru.');

    const sis1AfterVer = await sis1.request('GET', '/api/version');
    assert.equal(sis1AfterVer.status, 200);
    assert.equal(sis1AfterVer.reads, '0', `GET /api/version (sis_01 pasca-ubah) X-D1-Reads harus '0', dapat '${sis1AfterVer.reads}'`);
    assert.ok(
      sis1AfterVer.json?.version > sis1InitialVersion,
      `Versi Siswa 1 harus naik (> ${sis1InitialVersion}), dapat ${sis1AfterVer.json?.version}`
    );

    const sis1Delta = await sis1.request('GET', `/api/student/sync?since_version=${sis1InitialVersion}`);
    assert.equal(sis1Delta.status, 200, `Delta sync Siswa 1 harus 200, dapat ${sis1Delta.status}`);
    assert.equal(sis1Delta.json?.delta, true, 'Respons sync harus menandai delta=true.');
    assert.equal(sis1Delta.json?.enrollments?.length, 1, `Delta sync harus mengembalikan tepat 1 enrollment, dapat ${sis1Delta.json?.enrollments?.length}`);
    assert.equal(sis1Delta.json.enrollments[0].id, 'enr_01');
    const deltaReport = JSON.parse(sis1Delta.json.enrollments[0].report_json);
    assert.equal(deltaReport.scores.excel, nextExcel, `Delta sync excel harus ${nextExcel}, dapat ${deltaReport.scores.excel}`);
    assert.ok(
      sis1Delta.json.latest_version > sis1InitialVersion,
      `latest_version delta (${sis1Delta.json.latest_version}) harus > ${sis1InitialVersion}`
    );

    const sis2AfterVer = await sis2.request('GET', '/api/version');
    assert.equal(sis2AfterVer.status, 200);
    assert.equal(sis2AfterVer.reads, '0', `GET /api/version (sis_02 pasca-ubah sis_01) X-D1-Reads harus '0', dapat '${sis2AfterVer.reads}'`);
    assert.equal(
      sis2AfterVer.json?.version,
      sis2InitialVersion,
      `Versi Siswa 2 harus tetap ${sis2InitialVersion}, dapat ${sis2AfterVer.json?.version}`
    );

    logPass(7, '1-Read Delta Sync Pasca-Ubah Raport', [
      `PATCH reports (enr_01 excel ${currentExcel} -> ${nextExcel}): ${saveChanged.status} | writes=${saveChanged.json.writes} | row_version=${saveChanged.json.updated[0].row_version} | X-D1-Reads: ${saveChanged.reads} | X-D1-Writes: ${saveChanged.writes}`,
      `GET /api/version (sis_01 after): ${sis1AfterVer.status} | version=${sis1AfterVer.json.version} (> ${sis1InitialVersion}) | X-D1-Reads: ${sis1AfterVer.reads}`,
      `GET /api/student/sync?since_version=${sis1InitialVersion} (sis_01): ${sis1Delta.status} | enrollments=${sis1Delta.json.enrollments.length} (id=enr_01, excel=${deltaReport.scores.excel}) | latest_version=${sis1Delta.json.latest_version} | X-D1-Reads: ${sis1Delta.reads}`,
      `GET /api/version (sis_02 unchanged): ${sis2AfterVer.status} | version=${sis2AfterVer.json.version} (=== ${sis2InitialVersion}) | X-D1-Reads: ${sis2AfterVer.reads}`,
    ]);

    // ------------------------------------------------------------------
    // Skenario 8: Admin 1-Read Summary & Pagination <= 20
    // ------------------------------------------------------------------
    const admin = new CookieClient('admin', BASE_URL);
    const adminLogin = await admin.request('POST', '/api/auth/login', { body: CREDS.admin });
    assert.equal(adminLogin.status, 200, `Login Admin harus 200, dapat ${adminLogin.status}: ${adminLogin.text}`);

    const adminSummary = await admin.request('GET', '/api/admin/summary');
    assert.equal(adminSummary.status, 200, `GET /api/admin/summary harus 200, dapat ${adminSummary.status}`);
    assert.equal(adminSummary.reads, '1', `GET /api/admin/summary X-D1-Reads harus '1', dapat '${adminSummary.reads}'`);
    assert.equal(adminSummary.writes, '0', `GET /api/admin/summary X-D1-Writes harus '0', dapat '${adminSummary.writes}'`);
    assert.equal(adminSummary.json?.summary?.key, 'singleton', `summary.key harus 'singleton', dapat '${adminSummary.json?.summary?.key}'`);

    const adminUsers = await admin.request('GET', '/api/admin/users?limit=100');
    assert.equal(adminUsers.status, 200, `GET /api/admin/users?limit=100 harus 200, dapat ${adminUsers.status}`);
    assert.ok(adminUsers.json?.limit <= 20, `Pagination limit harus <= 20, dapat ${adminUsers.json?.limit}`);
    assert.ok(Array.isArray(adminUsers.json?.users) && adminUsers.json.users.length <= 20, 'Jumlah baris users harus <= 20.');
    for (const u of adminUsers.json.users) {
      assert.equal('password_hash' in u, false, 'Response /api/admin/users tidak boleh mengekspos password_hash.');
      assert.equal('contact_encrypted' in u, false, 'Response /api/admin/users tidak boleh mengekspos contact_encrypted.');
      assert.equal('contact_blind_index' in u, false, 'Response /api/admin/users tidak boleh mengekspos contact_blind_index.');
    }

    logPass(8, 'Admin 1-Read Summary & Pagination <= 20', [
      `GET /api/admin/summary: ${adminSummary.status} | key=${adminSummary.json.summary.key} | students=${adminSummary.json.summary.active_students_count}, classes=${adminSummary.json.summary.active_classes_count}, certs=${adminSummary.json.summary.issued_certs_count} | X-D1-Reads: ${adminSummary.reads} | X-D1-Writes: ${adminSummary.writes}`,
      `GET /api/admin/users?limit=100: ${adminUsers.status} | returned_limit=${adminUsers.json.limit} | rows=${adminUsers.json.users.length} | X-D1-Reads: ${adminUsers.reads}`,
    ]);

    // ------------------------------------------------------------------
    // Skenario 9: Zero Background Activity Static Audit
    // ------------------------------------------------------------------
    const srcDir = path.join(REPO_ROOT, 'src');
    const sourceFiles = collectSourceFiles(srcDir);
    assert.ok(sourceFiles.length > 0, 'Tidak ada file .js/.jsx ditemukan di src/.');

    const forbiddenPatterns = [
      { label: 'setInterval', regex: /\bsetInterval\b/g },
      { label: 'WebSocket', regex: /\bWebSocket\b/g },
      { label: 'visibilitychange', regex: /visibilitychange/g },
      { label: "addEventListener('focus')", regex: /addEventListener\(\s*['"]focus['"]/g },
    ];

    const violations = [];
    for (const file of sourceFiles) {
      const content = fs.readFileSync(file, 'utf8');
      for (const pattern of forbiddenPatterns) {
        const matches = content.match(pattern.regex);
        if (matches && matches.length > 0) {
          violations.push(
            `${path.relative(REPO_ROOT, file)}: ${pattern.label} (${matches.length}x)`
          );
        }
      }
    }

    assert.equal(
      violations.length,
      0,
      `Ditemukan aktivitas background terlarang di src/:\n  - ${violations.join('\n  - ')}`
    );

    logPass(9, 'Zero Background Activity Static Audit', [
      `scanned files: ${sourceFiles.length} (.js/.jsx under src/)`,
      `violations: 0 (setInterval=0, WebSocket=0, visibilitychange=0, addEventListener('focus')=0)`,
    ]);

    console.log('\n==============================================================');
    console.log('HASIL AKHIR: 9/9 SKENARIO PASS (EXIT CODE 0)');
    console.log('==============================================================');
  } finally {
    if (serverChild) {
      await killProcessTree(serverChild);
    }
  }
}

runSuite().catch((err) => {
  console.error('\n[FAIL] Phase 2 Verification Gagal:');
  console.error(err?.stack || err?.message || err);
  process.exit(1);
});
