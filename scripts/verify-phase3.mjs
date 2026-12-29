#!/usr/bin/env node
/**
 * LPK Libra v2 — Suite Pengujian Otomatis Phase 3 (Empirical D1 Quota, Edge Cache & Publish Audit)
 *
 * Menjalankan 9 skenario verifikasi nyata terhadap `wrangler pages dev` + local Cloudflare D1:
 *   1. Audit Skema D1 & Zero R2/BLOB (7 tabel inti, 7 indeks idx_*, 0 kolom BLOB, 0 [[r2_buckets]])
 *   2. RBAC Endpoints Fase 3 (403 untuk siswa/instruktur, 200 publik tanpa login)
 *   3. Verifikasi Sertifikat Publik (1 Read MISS -> 0 Read HIT Edge Cache, tanpa student_id, 404 fiktif)
 *   4. Penerbitan Sertifikat Massal + Snapshot Paten + Idempotensi + Verifikasi Sertifikat Baru
 *   5. Delta Sync Sertifikat Baru di Portal Siswa (GET /api/version 0 Read, delta menangkap sertifikat baru)
 *   6. Isolasi Draf Konten Publik + Patch-Only 0-Write + Tolak image_url base64
 *   7. Tombol "Publikasikan ke Website" (POST /api/admin/publish) + Edge Cache HIT 0 Read + Cleanup Bersih
 *   8. Audit Statis Zero Background Activity, Zero env.R2/BLOB, Dynamic PDF Imports, & Zero dangerouslySetInnerHTML
 *   9. Laporan Audit Kuota Operasional Harian (rows_read, rows_written, Edge Cache vs Target SPEC.md)
 *
 * Penggunaan:
 *   npm run test:phase3
 *   BASE_URL=http://127.0.0.1:8788 node scripts/verify-phase3.mjs
 *   node scripts/verify-phase3.mjs --spawn
 *   node scripts/verify-phase3.mjs --print-curl
 *
 * Perintah curl ekuivalen (gunakan curl.exe di Windows PowerShell agar tidak terkena alias Invoke-WebRequest):
 *
 *   # 1. Cek keaslian sertifikat publik (pertama MISS / 1 Read, ulang HIT / 0 Read)
 *   curl.exe -i "http://127.0.0.1:8788/api/certificates/verify?cert_number=LBR-2026-0001"
 *   curl.exe -i "http://127.0.0.1:8788/api/certificates/verify?cert_number=lbr-2026-0001"
 *   curl.exe -i "http://127.0.0.1:8788/api/certificates/verify?cert_number=LBR-9999-TIDAKADA"
 *
 *   # 2. Ambil konten publik dari Edge Cache (0 Read D1)
 *   curl.exe -i "http://127.0.0.1:8788/api/public/content"
 *
 *   # 3. Login Admin & terbitkan sertifikat massal (idempotent)
 *   curl.exe -i -c adm.cookies -X POST http://127.0.0.1:8788/api/auth/login \
 *     -H "Content-Type: application/json" \
 *     -d '{"login_id":"admin@lpklibra.com","password":"LibraAdminDev!2026"}'
 *   curl.exe -i -b adm.cookies http://127.0.0.1:8788/api/admin/classes/cls_aktif_01/enrollments
 *   curl.exe -i -b adm.cookies -X POST http://127.0.0.1:8788/api/admin/certificates \
 *     -H "Content-Type: application/json" \
 *     -d '{"class_id":"cls_aktif_01","student_ids":["sis_01","sis_02"]}'
 *
 *   # 4. Buat draf konten, ubah status ke terbit, lalu klik Publikasikan ke Website
 *   curl.exe -i -b adm.cookies -X POST http://127.0.0.1:8788/api/admin/contents \
 *     -H "Content-Type: application/json" \
 *     -d '{"content_type":"blog","slug":"uji-p3","title":"Artikel Uji","status":"draf"}'
 *   curl.exe -i -b adm.cookies -X PATCH http://127.0.0.1:8788/api/admin/contents/<ID> \
 *     -H "Content-Type: application/json" \
 *     -d '{"status":"terbit"}'
 *   curl.exe -i -b adm.cookies -X POST http://127.0.0.1:8788/api/admin/publish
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

const CREDS = {
  admin: { login_id: 'admin@lpklibra.com', password: 'LibraAdminDev!2026' },
  ins1: { login_id: 'budi@lpklibra.com', password: 'LibraInstruktur!2026' },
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
      edgeCache: res.headers.get('x-edge-cache'),
      text,
      json,
    };
  }
}

function collectFiles(dir, regex) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(full, regex));
    } else if (entry.isFile() && regex.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

function printHeader() {
  console.log('==============================================================');
  console.log('LPK Libra v2 — Phase 3 Empirical Verification Suite');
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

function padCell(val, width) {
  const s = String(val ?? '-');
  return s.length >= width ? s : s + ' '.repeat(width - s.length);
}

function printQuotaReport(rows) {
  const cols = [
    { key: 'scenario', label: 'Skenario Operasional', width: 38 },
    { key: 'reads', label: 'Read', width: 6 },
    { key: 'writes', label: 'Write', width: 6 },
    { key: 'cache', label: 'Edge Cache', width: 10 },
    { key: 'target', label: 'Target SPEC.md', width: 16 },
    { key: 'status', label: 'Status', width: 6 },
  ];

  const sep = '+' + cols.map((c) => '-'.repeat(c.width + 2)).join('+') + '+';
  const header =
    '| ' + cols.map((c) => padCell(c.label, c.width)).join(' | ') + ' |';

  console.log('\n' + sep);
  console.log(header);
  console.log(sep);
  for (const row of rows) {
    const line =
      '| ' + cols.map((c) => padCell(row[c.key], c.width)).join(' | ') + ' |';
    console.log(line);
  }
  console.log(sep + '\n');
}

async function runSuite() {
  printHeader();

  let serverChild = null;
  const serverLogs = [];
  const quotaRows = [];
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
    // Skenario 1: Audit Skema D1 & Zero R2/BLOB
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

    assert.equal(tableNames.length, 8, `Jumlah tabel inti harus 8, ditemukan ${tableNames.length}: ${tableNames.join(', ')}`);
    assert.deepEqual(tableNames, EXPECTED_TABLES, `Daftar tabel inti tidak sesuai: ${tableNames.join(', ')}`);
    assert.equal(indexNames.length, 7, `Jumlah indeks idx_* harus 7, ditemukan ${indexNames.length}: ${indexNames.join(', ')}`);
    assert.deepEqual(indexNames, EXPECTED_INDEXES, `Daftar indeks idx_* tidak sesuai: ${indexNames.join(', ')}`);
    assert.equal(nonAutoIndexNames.length, 7, `Total indeks non-autoindex harus 7, ditemukan ${nonAutoIndexNames.length}: ${nonAutoIndexNames.join(', ')}`);

    const blobColumns = [];
    for (const tbl of tableNames) {
      const cols = runD1Json(`PRAGMA table_info("${tbl}");`);
      for (const col of cols) {
        if (String(col.type || '').toUpperCase().includes('BLOB')) {
          blobColumns.push(`${tbl}.${col.name} (${col.type})`);
        }
      }
    }
    assert.equal(blobColumns.length, 0, `Ditemukan kolom BLOB terlarang di D1: ${blobColumns.join(', ')}`);

    const wranglerToml = fs.readFileSync(path.join(REPO_ROOT, 'wrangler.toml'), 'utf8');
    assert.equal(
      /\[\[\s*r2_buckets\s*\]\]/i.test(wranglerToml),
      false,
      'wrangler.toml tidak boleh memuat binding [[r2_buckets]].'
    );

    logPass(1, 'Audit Skema D1 & Zero R2/BLOB', [
      `tables (${tableNames.length}): ${tableNames.join(', ')}`,
      `indexes (${indexNames.length}): ${indexNames.join(', ')}`,
      `BLOB columns: 0 | wrangler.toml [[r2_buckets]]: none`,
    ]);

    // ------------------------------------------------------------------
    // Skenario 2: RBAC Endpoints Fase 3
    // ------------------------------------------------------------------
    const anon = new CookieClient('anon', BASE_URL);
    const sis1 = new CookieClient('sis1', BASE_URL);
    const ins1 = new CookieClient('ins1', BASE_URL);
    const sis2 = new CookieClient('sis2', BASE_URL);
    const admin = new CookieClient('admin', BASE_URL);

    const sis1Login = await sis1.request('POST', '/api/auth/login', { body: CREDS.sis1 });
    assert.equal(sis1Login.status, 200, `Login Siswa 1 gagal: ${sis1Login.status} ${sis1Login.text}`);

    const ins1Login = await ins1.request('POST', '/api/auth/login', { body: CREDS.ins1 });
    assert.equal(ins1Login.status, 200, `Login Instruktur 1 gagal: ${ins1Login.status} ${ins1Login.text}`);

    const rbacTargets = [
      { method: 'GET', path: '/api/admin/classes/cls_aktif_01/enrollments' },
      { method: 'POST', path: '/api/admin/certificates', body: { class_id: 'cls_aktif_01', student_ids: ['sis_01'] } },
      { method: 'POST', path: '/api/admin/contents', body: { content_type: 'blog', title: 'RBAC Guard Test' } },
      { method: 'POST', path: '/api/admin/cloudinary-signature', body: {} },
      { method: 'POST', path: '/api/admin/publish' },
    ];

    for (const actor of [
      { name: 'sis_01', client: sis1 },
      { name: 'ins_01', client: ins1 },
    ]) {
      for (const target of rbacTargets) {
        const res = await actor.client.request(target.method, target.path, { body: target.body });
        assert.equal(
          res.status,
          403,
          `RBAC jebol! ${actor.name} ${target.method} ${target.path} harus 403, dapat ${res.status}`
        );
      }
    }

    // Panggilan publik tanpa cookie (simpan respons cert pertama untuk diuji cold MISS di Skenario 3).
    const anonPublicContentInit = await anon.request('GET', '/api/public/content');
    assert.equal(anonPublicContentInit.status, 200, `GET /api/public/content tanpa login harus 200, dapat ${anonPublicContentInit.status}`);
    assert.equal(anonPublicContentInit.reads, '0', `GET /api/public/content awal X-D1-Reads harus '0', dapat '${anonPublicContentInit.reads}'`);
    assert.equal(anonPublicContentInit.writes, '0', `GET /api/public/content awal X-D1-Writes harus '0', dapat '${anonPublicContentInit.writes}'`);

    const seedCertFirstCall = await anon.request('GET', '/api/certificates/verify?cert_number=LBR-2026-0001');
    assert.equal(seedCertFirstCall.status, 200, `GET /api/certificates/verify tanpa login harus 200, dapat ${seedCertFirstCall.status}`);

    quotaRows.push({
      scenario: 'Konten Publik Awal (tanpa login)',
      reads: anonPublicContentInit.reads ?? '-',
      writes: anonPublicContentInit.writes ?? '-',
      cache: anonPublicContentInit.edgeCache ?? '-',
      target: '0 R / 0 W',
      status: anonPublicContentInit.reads === '0' && anonPublicContentInit.writes === '0' ? 'PASS' : 'FAIL',
    });

    logPass(2, 'RBAC Endpoints Fase 3', [
      `sis_01 & ins_01 -> 4 endpoint admin Fase 3: 8/8 respons 403`,
      `anon GET /api/public/content: ${anonPublicContentInit.status} | X-D1-Reads: ${anonPublicContentInit.reads} | X-Edge-Cache: ${anonPublicContentInit.edgeCache}`,
      `anon GET /api/certificates/verify?cert_number=LBR-2026-0001: ${seedCertFirstCall.status} (detail cache diperiksa di Skenario 3)`,
    ]);

    // ------------------------------------------------------------------
    // Skenario 3: Verifikasi Sertifikat Publik (MISS 1 Read -> HIT 0 Read)
    // ------------------------------------------------------------------
    assert.equal(seedCertFirstCall.json?.found, true, 'LBR-2026-0001 harus found === true.');
    assert.equal(seedCertFirstCall.json?.valid, true, 'LBR-2026-0001 harus valid === true.');
    assert.equal(seedCertFirstCall.json?.certificate?.graduate_name, 'Andi Pratama', 'graduate_name tidak sesuai.');
    assert.equal('student_id' in (seedCertFirstCall.json?.certificate || {}), false, 'Payload publik tidak boleh memuat student_id.');
    assert.equal(seedCertFirstCall.text.includes('sis_01'), false, 'Payload publik tidak boleh membocorkan sis_01.');
    assert.equal(seedCertFirstCall.writes, '0', `Verify sertifikat X-D1-Writes harus '0', dapat '${seedCertFirstCall.writes}'`);

    const seedWasWarmCache = seedCertFirstCall.edgeCache === 'HIT';
    if (seedWasWarmCache) {
      assert.equal(seedCertFirstCall.reads, '0', `Pada Edge Cache HIT, X-D1-Reads harus '0', dapat '${seedCertFirstCall.reads}'`);
    } else {
      assert.equal(seedCertFirstCall.edgeCache, 'MISS', `Panggilan dingin harus X-Edge-Cache: MISS, dapat '${seedCertFirstCall.edgeCache}'`);
      assert.equal(seedCertFirstCall.reads, '1', `Panggilan dingin pertama harus X-D1-Reads: '1', dapat '${seedCertFirstCall.reads}'`);
    }

    const seedCertRepeatCall = await anon.request('GET', '/api/certificates/verify?cert_number=lbr-2026-0001');
    assert.equal(seedCertRepeatCall.status, 200, `Cek ulang huruf kecil harus 200, dapat ${seedCertRepeatCall.status}`);
    assert.equal(seedCertRepeatCall.json?.certificate?.cert_number, 'LBR-2026-0001', 'Normalisasi nomor sertifikat gagal.');
    assert.equal(seedCertRepeatCall.edgeCache, 'HIT', `Cek ulang harus X-Edge-Cache: HIT, dapat '${seedCertRepeatCall.edgeCache}'`);
    assert.equal(seedCertRepeatCall.reads, '0', `Cek ulang HIT harus X-D1-Reads: '0', dapat '${seedCertRepeatCall.reads}'`);
    assert.equal(seedCertRepeatCall.writes, '0', `Cek ulang HIT harus X-D1-Writes: '0', dapat '${seedCertRepeatCall.writes}'`);

    const missingCertCall = await anon.request('GET', '/api/certificates/verify?cert_number=LBR-9999-TIDAKADA');
    assert.equal(missingCertCall.status, 404, `Nomor sertifikat fiktif harus 404, dapat ${missingCertCall.status}`);
    assert.equal(missingCertCall.json?.found, false, 'Nomor fiktif harus found === false.');
    assert.ok(Number(missingCertCall.reads) <= 1, `Nomor fiktif X-D1-Reads harus <= 1, dapat '${missingCertCall.reads}'`);
    assert.equal(missingCertCall.writes, '0', `Nomor fiktif X-D1-Writes harus '0', dapat '${missingCertCall.writes}'`);

    quotaRows.push({
      scenario: seedWasWarmCache
        ? 'Cek LBR-2026-0001 #1 (warm disk)'
        : 'Cek LBR-2026-0001 #1 (cold)',
      reads: seedCertFirstCall.reads ?? '-',
      writes: seedCertFirstCall.writes ?? '-',
      cache: seedCertFirstCall.edgeCache ?? '-',
      target: seedWasWarmCache ? '0 R / 0 W (HIT)' : '1 R / 0 W (MISS)',
      status: 'PASS',
    });
    quotaRows.push({
      scenario: 'Cek lbr-2026-0001 #2 (lowercase)',
      reads: seedCertRepeatCall.reads ?? '-',
      writes: seedCertRepeatCall.writes ?? '-',
      cache: seedCertRepeatCall.edgeCache ?? '-',
      target: '0 R / 0 W (HIT)',
      status: 'PASS',
    });
    quotaRows.push({
      scenario: 'Cek LBR-9999-TIDAKADA (fiktif)',
      reads: missingCertCall.reads ?? '-',
      writes: missingCertCall.writes ?? '-',
      cache: missingCertCall.edgeCache ?? '-',
      target: '<=1 R / 0 W',
      status: 'PASS',
    });

    logPass(3, 'Verifikasi Sertifikat Publik (MISS 1 Read -> HIT 0 Read)', [
      `call #1 LBR-2026-0001: ${seedCertFirstCall.status} | cache=${seedCertFirstCall.edgeCache} | X-D1-Reads: ${seedCertFirstCall.reads} | X-D1-Writes: ${seedCertFirstCall.writes} | no student_id`,
      `call #2 lbr-2026-0001: ${seedCertRepeatCall.status} | cache=${seedCertRepeatCall.edgeCache} | X-D1-Reads: ${seedCertRepeatCall.reads} | X-D1-Writes: ${seedCertRepeatCall.writes}`,
      `call #3 LBR-9999-TIDAKADA: ${missingCertCall.status} | found=${missingCertCall.json.found} | X-D1-Reads: ${missingCertCall.reads}`,
    ]);

    // ------------------------------------------------------------------
    // Skenario 4: Penerbitan Sertifikat Massal + Snapshot Paten + Idempotensi
    // ------------------------------------------------------------------
    const adminLogin = await admin.request('POST', '/api/auth/login', { body: CREDS.admin });
    assert.equal(adminLogin.status, 200, `Login Admin gagal: ${adminLogin.status} ${adminLogin.text}`);

    const summaryBefore = await admin.request('GET', '/api/admin/summary');
    assert.equal(summaryBefore.status, 200, `GET /api/admin/summary gagal: ${summaryBefore.status}`);
    assert.equal(summaryBefore.reads, '1', `GET /api/admin/summary X-D1-Reads harus '1', dapat '${summaryBefore.reads}'`);
    assert.equal(summaryBefore.writes, '0', `GET /api/admin/summary X-D1-Writes harus '0', dapat '${summaryBefore.writes}'`);
    const issuedBefore = Number(summaryBefore.json?.summary?.issued_certs_count ?? 0);

    quotaRows.push({
      scenario: 'Admin Beranda (global_summary)',
      reads: summaryBefore.reads ?? '-',
      writes: summaryBefore.writes ?? '-',
      cache: 'N/A',
      target: '1 R / 0 W',
      status: 'PASS',
    });

    // Pastikan enr_02 (sis_02) berstatus 'lulus' melalui Instruktur 1 bila belum lulus.
    const ins1Sync = await ins1.request('GET', '/api/instructor/sync?since_version=0');
    assert.equal(ins1Sync.status, 200, `Sync Instruktur 1 gagal: ${ins1Sync.status}`);
    const enr02 = (ins1Sync.json?.enrollments || []).find((e) => e.id === 'enr_02');
    assert.ok(enr02, 'enr_02 tidak ditemukan di kelas cls_aktif_01.');
    let enr02GraduatedNow = false;
    if (enr02.completion_status !== 'lulus') {
      const gradRes = await ins1.request('PATCH', '/api/instructor/classes/cls_aktif_01/reports', {
        body: {
          dirty_rows: [
            {
              id: 'enr_02',
              completion_status: 'lulus',
              report_json: JSON.parse(enr02.report_json),
            },
          ],
        },
      });
      assert.equal(gradRes.status, 200, `Gagal meluluskan enr_02: ${gradRes.status} ${gradRes.text}`);
      assert.equal(gradRes.json?.writes, 1, `Meluluskan enr_02 writes harus 1, dapat ${gradRes.json?.writes}`);
      enr02GraduatedNow = true;
    }

    const classEnrollments = await admin.request('GET', '/api/admin/classes/cls_aktif_01/enrollments');
    assert.equal(classEnrollments.status, 200, `GET enrollments cls_aktif_01 gagal: ${classEnrollments.status}`);
    assert.ok(Array.isArray(classEnrollments.json?.enrollments), 'enrollments harus array.');
    assert.ok(classEnrollments.json.enrollments.length <= 8, `enrollments.length harus <= 8, dapat ${classEnrollments.json.enrollments.length}`);
    const sis02Enrollment = classEnrollments.json.enrollments.find((e) => e.student_id === 'sis_02');
    assert.ok(sis02Enrollment, 'sis_02 tidak ditemukan dalam enrollments cls_aktif_01.');
    const sis02AlreadyCertified = Boolean(sis02Enrollment.has_certificate);

    const sis2Login = await sis2.request('POST', '/api/auth/login', { body: CREDS.sis2 });
    assert.equal(sis2Login.status, 200, `Login Siswa 2 gagal: ${sis2Login.status}`);
    const sis2InitialSync = await sis2.request('GET', '/api/student/sync?since_version=0');
    assert.equal(sis2InitialSync.status, 200, `Sync awal Siswa 2 gagal: ${sis2InitialSync.status}`);
    const sis2BeforeVer = Number(sis2InitialSync.json?.latest_version ?? 0);

    const issueRes = await admin.request('POST', '/api/admin/certificates', {
      body: { class_id: 'cls_aktif_01', student_ids: ['sis_01', 'sis_02'] },
    });

    let newlyIssuedCert = null;
    if (!sis02AlreadyCertified) {
      assert.equal(issueRes.status, 201, `Penerbitan perdana harus 201, dapat ${issueRes.status}: ${issueRes.text}`);
      assert.ok(Array.isArray(issueRes.json?.skipped) && issueRes.json.skipped.includes('sis_01'), 'skipped wajib memuat sis_01.');
      assert.equal(issueRes.json?.issued?.length, 1, `issued.length harus 1, dapat ${issueRes.json?.issued?.length}`);
      assert.equal(issueRes.json.issued[0].student_id, 'sis_02', 'Sertifikat baru harus milik sis_02.');
      const snapshot = JSON.parse(issueRes.json.issued[0].program_snapshot_json);
      assert.ok(snapshot.program_name, 'Snapshot wajib memuat program_name.');
      assert.ok(snapshot.batch_code, 'Snapshot wajib memuat batch_code.');
      assert.ok(Array.isArray(snapshot.modules) && snapshot.modules.length > 0, 'Snapshot wajib memuat modules.');
      newlyIssuedCert = issueRes.json.issued[0];
    } else {
      assert.equal(issueRes.status, 200, `Run ulang idempoten harus 200, dapat ${issueRes.status}: ${issueRes.text}`);
      assert.equal(issueRes.json?.count, 0, `Run ulang idempoten count harus 0, dapat ${issueRes.json?.count}`);
      assert.equal(issueRes.writes, '0', `Run ulang idempoten X-D1-Writes harus '0', dapat '${issueRes.writes}'`);
      assert.ok(issueRes.json.skipped.includes('sis_01') && issueRes.json.skipped.includes('sis_02'));
    }

    const summaryAfterIssue = await admin.request('GET', '/api/admin/summary');
    assert.equal(summaryAfterIssue.status, 200);
    assert.equal(
      Number(summaryAfterIssue.json?.summary?.issued_certs_count),
      issuedBefore + Number(issueRes.json?.count ?? 0),
      `issued_certs_count tidak sinkron! Before=${issuedBefore}, count=${issueRes.json?.count}, after=${summaryAfterIssue.json?.summary?.issued_certs_count}`
    );

    // Panggilan ulang payload identik -> wajib idempotent (200, count=0, X-D1-Writes=0).
    const issueRepeat = await admin.request('POST', '/api/admin/certificates', {
      body: { class_id: 'cls_aktif_01', student_ids: ['sis_01', 'sis_02'] },
    });
    assert.equal(issueRepeat.status, 200, `Panggilan ulang sertifikat harus 200, dapat ${issueRepeat.status}`);
    assert.equal(issueRepeat.json?.count, 0, `Panggilan ulang count harus 0, dapat ${issueRepeat.json?.count}`);
    assert.equal(issueRepeat.writes, '0', `Panggilan ulang X-D1-Writes harus '0', dapat '${issueRepeat.writes}'`);

    quotaRows.push({
      scenario: 'Terbit Sertifikat Ulang (idempoten)',
      reads: issueRepeat.reads ?? '-',
      writes: issueRepeat.writes ?? '-',
      cache: 'N/A',
      target: '0 W',
      status: issueRepeat.writes === '0' ? 'PASS' : 'FAIL',
    });

    const newCertDetails = [];
    if (newlyIssuedCert) {
      const newVerify1 = await anon.request(
        'GET',
        `/api/certificates/verify?cert_number=${encodeURIComponent(newlyIssuedCert.cert_number)}`
      );
      assert.equal(newVerify1.status, 200, `Verify sertifikat baru #1 gagal: ${newVerify1.status}`);
      assert.equal(newVerify1.json?.found, true);
      assert.equal(newVerify1.json?.valid, true);
      assert.equal(newVerify1.edgeCache, 'MISS', `Verify sertifikat baru #1 harus MISS, dapat '${newVerify1.edgeCache}'`);
      assert.equal(newVerify1.reads, '1', `Verify sertifikat baru #1 harus 1 Read, dapat '${newVerify1.reads}'`);
      assert.equal(newVerify1.writes, '0');
      assert.equal('student_id' in (newVerify1.json?.certificate || {}), false, 'Verify sertifikat baru tidak boleh memuat student_id.');
      assert.equal(newVerify1.text.includes('sis_02'), false, 'Verify sertifikat baru tidak boleh membocorkan sis_02.');

      const newVerify2 = await anon.request(
        'GET',
        `/api/certificates/verify?cert_number=${encodeURIComponent(newlyIssuedCert.cert_number.toLowerCase())}`
      );
      assert.equal(newVerify2.status, 200);
      assert.equal(newVerify2.edgeCache, 'HIT', `Verify sertifikat baru #2 harus HIT, dapat '${newVerify2.edgeCache}'`);
      assert.equal(newVerify2.reads, '0', `Verify sertifikat baru #2 harus 0 Read, dapat '${newVerify2.reads}'`);
      assert.equal(newVerify2.writes, '0');

      quotaRows.push({
        scenario: `Cek Cert Baru #1 (cold MISS)`,
        reads: newVerify1.reads ?? '-',
        writes: newVerify1.writes ?? '-',
        cache: newVerify1.edgeCache ?? '-',
        target: '1 R / 0 W (MISS)',
        status: 'PASS',
      });
      quotaRows.push({
        scenario: `Cek Cert Baru #2 (Edge HIT)`,
        reads: newVerify2.reads ?? '-',
        writes: newVerify2.writes ?? '-',
        cache: newVerify2.edgeCache ?? '-',
        target: '0 R / 0 W (HIT)',
        status: 'PASS',
      });

      newCertDetails.push(
        `verify ${newlyIssuedCert.cert_number}: #1 MISS (R=${newVerify1.reads}) -> #2 HIT (R=${newVerify2.reads})`
      );
    } else if (seedWasWarmCache) {
      newCertDetails.push(
        `idempotent rerun: LBR-2026-0001 HIT (R=0) & sis_02 sudah bersertifikat (${sis02Enrollment.cert_number}); reset DB/cache dev bila ingin ulangi cold MISS -> 1 Read`
      );
    }

    logPass(4, 'Penerbitan Sertifikat Massal + Snapshot Paten + Idempotensi', [
      `enr_02 graduated this run: ${enr02GraduatedNow} | enrollments cls_aktif_01: ${classEnrollments.json.enrollments.length} (<= 8)`,
      `issue #1: ${issueRes.status} | count=${issueRes.json.count} | skipped=[${issueRes.json.skipped.join(', ')}] | issued_certs_count: ${issuedBefore} -> ${summaryAfterIssue.json.summary.issued_certs_count}`,
      `issue #2 (idempotent): ${issueRepeat.status} | count=${issueRepeat.json.count} | X-D1-Writes: ${issueRepeat.writes}`,
      ...newCertDetails,
    ]);

    // ------------------------------------------------------------------
    // Skenario 5: Delta Sync Sertifikat Baru di Portal Siswa
    // ------------------------------------------------------------------
    const sis2VerAfter = await sis2.request('GET', '/api/version');
    assert.equal(sis2VerAfter.status, 200);
    assert.equal(sis2VerAfter.reads, '0', `GET /api/version (sis_02) X-D1-Reads harus '0', dapat '${sis2VerAfter.reads}'`);
    assert.equal(sis2VerAfter.writes, '0', `GET /api/version (sis_02) X-D1-Writes harus '0', dapat '${sis2VerAfter.writes}'`);

    quotaRows.push({
      scenario: 'Cek Versi Reload Siswa (Edge)',
      reads: sis2VerAfter.reads ?? '-',
      writes: sis2VerAfter.writes ?? '-',
      cache: 'EDGE_VER',
      target: '0 R / 0 W',
      status: 'PASS',
    });

    if (newlyIssuedCert) {
      assert.ok(
        Number(sis2VerAfter.json?.version) > sis2BeforeVer,
        `Versi Siswa 2 harus naik (> ${sis2BeforeVer}), dapat ${sis2VerAfter.json?.version}`
      );
      const sis2Delta = await sis2.request('GET', `/api/student/sync?since_version=${sis2BeforeVer}`);
      assert.equal(sis2Delta.status, 200, `Delta sync Siswa 2 gagal: ${sis2Delta.status}`);
      const deltaCerts = Array.isArray(sis2Delta.json?.certificates) ? sis2Delta.json.certificates : [];
      assert.ok(deltaCerts.length >= 1, `Delta sync Siswa 2 harus memuat >= 1 sertifikat, dapat ${deltaCerts.length}`);
      assert.ok(
        deltaCerts.some((c) => c.cert_number === newlyIssuedCert.cert_number),
        `Delta sync Siswa 2 tidak memuat sertifikat baru ${newlyIssuedCert.cert_number}.`
      );
      for (const c of deltaCerts) {
        assert.equal(c.student_id, 'sis_02', `Isolasi sertifikat bocor ke sis_02: ${c.student_id}`);
      }

      logPass(5, 'Delta Sync Sertifikat Baru di Portal Siswa', [
        `GET /api/version (sis_02): ${sis2VerAfter.json.version} (> ${sis2BeforeVer}) | X-D1-Reads: ${sis2VerAfter.reads}`,
        `GET /api/student/sync?since_version=${sis2BeforeVer}: certs=${deltaCerts.length} (memuat ${newlyIssuedCert.cert_number}) | X-D1-Reads: ${sis2Delta.reads}`,
      ]);
    } else {
      assert.equal(Number(sis2VerAfter.json?.version), sis2BeforeVer, 'Versi idempoten Siswa 2 harus tetap sama.');
      const existingSis2Cert = (sis2InitialSync.json?.certificates || []).find(
        (c) => c.cert_number === sis02Enrollment.cert_number
      );
      assert.ok(existingSis2Cert, 'Sertifikat eksisting Siswa 2 dari run sebelumnya harus ada di sync awal.');
      logPass(5, 'Delta Sync Sertifikat Baru di Portal Siswa (Idempotent Rerun)', [
        `GET /api/version (sis_02): ${sis2VerAfter.json.version} (=== ${sis2BeforeVer}) | X-D1-Reads: ${sis2VerAfter.reads}`,
        `existing cert verified in student sync: ${existingSis2Cert.cert_number}`,
      ]);
    }

    // ------------------------------------------------------------------
    // Skenario 6 & 7: Isolasi Draf, Patch-Only 0-Write, Publish & Cleanup
    // ------------------------------------------------------------------
    const testSlug = `uji-p3-draf-${Date.now()}`;
    const draftPayload = {
      content_type: 'blog',
      slug: testSlug,
      track_code: 'perkantoran',
      title: 'Artikel Uji Otomatis Phase 3',
      summary: 'Ringkasan uji isolasi draf sebelum tombol Publikasikan ditekan.',
      body: 'Isi artikel pengujian otomatis fase 3 untuk membuktikan Edge Cache terisolasi.',
      image_url: '/images/test-cover.webp',
      status: 'draf',
    };

    let createdContentId = null;
    const createdMarketingIds = [];
    const marketingFixtures = [
      {
        content_type: 'paket_harga',
        slug: `uji-p3-paket-${Date.now()}`,
        track_code: 'perkantoran',
        title: 'Paket Uji Kilat 2 Minggu',
        summary: 'Rp 450.000 (cicilan 2x)',
        body: 'Termasuk laptop siap pakai dan akses uji kompetensi gratis.',
        status: 'terbit',
      },
      {
        content_type: 'testimoni',
        slug: `uji-p3-testi-${Date.now()}`,
        track_code: 'bisnis_erp',
        title: 'Budi Uji Alumni',
        summary: 'Alumni ERP & Toserba • Admin Gudang',
        body: 'Kelas kecil 8 peserta membuat praktik kasir dan stok cepat dipahami.',
        status: 'terbit',
      },
      {
        content_type: 'mitra_sekolah',
        slug: `uji-p3-mitra-${Date.now()}`,
        track_code: 'robotika',
        title: 'SMPN Uji Mitra Ngawi',
        summary: '25 siswa aktif merakit proyek sensor di ekskul robotika.',
        body: 'Kemitraan ekskul robotika semester berjalan.',
        status: 'terbit',
      },
    ];

    try {
      const createRes = await admin.request('POST', '/api/admin/contents', { body: draftPayload });
      assert.equal(createRes.status, 201, `POST /api/admin/contents draf gagal: ${createRes.status} ${createRes.text}`);
      const createdContent = createRes.json?.content;
      assert.ok(createdContent?.id, 'Respons create content harus memuat id.');
      assert.equal(createdContent.status, 'draf');
      assert.equal(createdContent.slug, testSlug);
      createdContentId = createdContent.id;

      for (const fixture of marketingFixtures) {
        const mRes = await admin.request('POST', '/api/admin/contents', { body: fixture });
        assert.equal(
          mRes.status,
          201,
          `POST /api/admin/contents (${fixture.content_type}) gagal: ${mRes.status} ${mRes.text}`
        );
        assert.ok(mRes.json?.content?.id, `Respons ${fixture.content_type} harus memuat id.`);
        createdMarketingIds.push(mRes.json.content.id);
      }

      const pubAfterDraft = await anon.request('GET', '/api/public/content');
      assert.equal(pubAfterDraft.status, 200);
      assert.equal(pubAfterDraft.reads, '0', `GET /api/public/content pasca-draf X-D1-Reads harus '0', dapat '${pubAfterDraft.reads}'`);
      assert.equal(pubAfterDraft.writes, '0');
      assert.equal(
        (pubAfterDraft.json?.items?.blog || []).some((item) => item.slug === testSlug),
        false,
        'Draf konten tidak boleh bocor ke /api/public/content!'
      );

      const patchToTerbit = await admin.request('PATCH', `/api/admin/contents/${createdContentId}`, {
        body: { status: 'terbit' },
      });
      assert.equal(patchToTerbit.status, 200, `PATCH status terbit gagal: ${patchToTerbit.status} ${patchToTerbit.text}`);
      assert.equal(patchToTerbit.json?.content?.status, 'terbit');
      assert.equal(patchToTerbit.json?.unchanged, false);
      assert.equal(patchToTerbit.json?.writes, 1);
      assert.equal(patchToTerbit.writes, '1');

      const pubBeforeButton = await anon.request('GET', '/api/public/content');
      assert.equal(pubBeforeButton.status, 200);
      assert.equal(pubBeforeButton.reads, '0');
      assert.equal(
        (pubBeforeButton.json?.items?.blog || []).some((item) => item.slug === testSlug),
        false,
        'Konten berstatus terbit belum boleh muncul sebelum tombol Publikasikan ditekan!'
      );

      const patchIdentical = await admin.request('PATCH', `/api/admin/contents/${createdContentId}`, {
        body: { ...draftPayload, status: 'terbit' },
      });
      assert.equal(patchIdentical.status, 200, `PATCH identik gagal: ${patchIdentical.status} ${patchIdentical.text}`);
      assert.equal(patchIdentical.json?.unchanged, true, 'PATCH identik harus unchanged === true.');
      assert.equal(patchIdentical.json?.writes, 0, 'PATCH identik json.writes harus 0.');
      assert.equal(patchIdentical.writes, '0', `PATCH identik X-D1-Writes harus '0', dapat '${patchIdentical.writes}'`);

      quotaRows.push({
        scenario: 'Patch Konten Identik (No-Op)',
        reads: patchIdentical.reads ?? '-',
        writes: patchIdentical.writes ?? '-',
        cache: 'N/A',
        target: '0 W',
        status: patchIdentical.writes === '0' ? 'PASS' : 'FAIL',
      });

      const badImgRes = await admin.request('POST', '/api/admin/contents', {
        body: {
          content_type: 'blog',
          slug: `uji-base64-${Date.now()}`,
          title: 'Uji Penolakan Base64',
          image_url: 'data:image/png;base64,iVBORw0KGgo=',
        },
      });
      assert.equal(badImgRes.status, 400, `image_url base64 harus ditolak 400, dapat ${badImgRes.status}`);
      assert.equal(badImgRes.writes, '0', `image_url base64 X-D1-Writes harus '0', dapat '${badImgRes.writes}'`);

      const badJsImgRes = await admin.request('POST', '/api/admin/contents', {
        body: {
          content_type: 'blog',
          slug: `uji-jsurl-${Date.now()}`,
          title: 'Uji Penolakan JS URL',
          image_url: 'javascript:alert(1)',
        },
      });
      assert.equal(badJsImgRes.status, 400, `image_url javascript: harus ditolak 400, dapat ${badJsImgRes.status}`);
      assert.equal(badJsImgRes.writes, '0', `image_url javascript: X-D1-Writes harus '0', dapat '${badJsImgRes.writes}'`);

      const badGoogleReviewRes = await admin.request('POST', '/api/admin/contents', {
        body: {
          content_type: 'testimoni',
          slug: 'google-reviews-url',
          title: 'Tautan Google Bisnis (Uji)',
          summary: 'javascript:alert(1)',
          status: 'terbit',
        },
      });
      assert.equal(
        badGoogleReviewRes.status,
        400,
        `google-reviews-url javascript: harus ditolak 400, dapat ${badGoogleReviewRes.status}`
      );
      assert.equal(badGoogleReviewRes.writes, '0', `google-reviews-url invalid X-D1-Writes harus '0'`);

      const cloudSigRes = await admin.request('POST', '/api/admin/cloudinary-signature', {
        body: {},
      });
      assert.ok(
        cloudSigRes.status === 200 || cloudSigRes.status === 503,
        `POST /api/admin/cloudinary-signature harus 200 atau 503, dapat ${cloudSigRes.status}`
      );
      if (cloudSigRes.status === 503) {
        assert.equal(
          cloudSigRes.json?.code,
          'CLOUDINARY_NOT_CONFIGURED',
          '503 cloudinary-signature wajib mengembalikan code CLOUDINARY_NOT_CONFIGURED.'
        );
      } else {
        assert.ok(cloudSigRes.json?.signature, '200 cloudinary-signature wajib mengembalikan signature.');
      }
      assert.equal(cloudSigRes.reads, '0', `cloudinary-signature X-D1-Reads harus '0', dapat '${cloudSigRes.reads}'`);
      assert.equal(cloudSigRes.writes, '0', `cloudinary-signature X-D1-Writes harus '0', dapat '${cloudSigRes.writes}'`);

      quotaRows.push({
        scenario: 'Tanda Tangan Cloudinary Admin',
        reads: cloudSigRes.reads ?? '-',
        writes: cloudSigRes.writes ?? '-',
        cache: 'N/A',
        target: '0 R / 0 W',
        status: cloudSigRes.reads === '0' && cloudSigRes.writes === '0' ? 'PASS' : 'FAIL',
      });

      logPass(6, 'Isolasi Draf Konten Publik + Patch-Only 0-Write', [
        `POST draf '${testSlug}': ${createRes.status} -> publik X-D1-Reads=${pubAfterDraft.reads} (draf tidak tampil)`,
        `PATCH status='terbit' (tanpa Publish): ${patchToTerbit.status} (W=${patchToTerbit.writes}) -> publik masih tidak memuat slug`,
        `PATCH identik: ${patchIdentical.status} | unchanged=${patchIdentical.json.unchanged} | X-D1-Writes: ${patchIdentical.writes}`,
        `POST image_url base64: ${badImgRes.status} (ditolak, X-D1-Writes: ${badImgRes.writes})`,
      ]);

      // ------------------------------------------------------------------
      // Skenario 7: Tombol "Publikasikan ke Website" + Cleanup
      // ------------------------------------------------------------------
      const sumBeforePub = await admin.request('GET', '/api/admin/summary');
      assert.equal(sumBeforePub.status, 200);
      const pubVerBefore = Number(sumBeforePub.json?.summary?.public_publish_version ?? 0);

      const pubRes = await admin.request('POST', '/api/admin/publish');
      assert.equal(pubRes.status, 200, `POST /api/admin/publish gagal: ${pubRes.status} ${pubRes.text}`);
      assert.equal(
        Number(pubRes.json?.publish_version),
        pubVerBefore + 1,
        `publish_version harus naik dari ${pubVerBefore} ke ${pubVerBefore + 1}, dapat ${pubRes.json?.publish_version}`
      );
      assert.ok(Number(pubRes.json?.counts?.blog) >= 1, `counts.blog harus >= 1, dapat ${pubRes.json?.counts?.blog}`);
      assert.ok(Number(pubRes.json?.counts?.paket_harga) >= 1, `counts.paket_harga harus >= 1, dapat ${pubRes.json?.counts?.paket_harga}`);
      assert.ok(Number(pubRes.json?.counts?.testimoni) >= 1, `counts.testimoni harus >= 1, dapat ${pubRes.json?.counts?.testimoni}`);
      assert.ok(Number(pubRes.json?.counts?.mitra_sekolah) >= 1, `counts.mitra_sekolah harus >= 1, dapat ${pubRes.json?.counts?.mitra_sekolah}`);

      const pubAfterButton = await anon.request('GET', '/api/public/content');
      assert.equal(pubAfterButton.status, 200);
      assert.equal(pubAfterButton.reads, '0', `GET /api/public/content pasca-publish X-D1-Reads harus '0', dapat '${pubAfterButton.reads}'`);
      assert.equal(pubAfterButton.writes, '0');
      assert.equal(pubAfterButton.edgeCache, 'HIT', `GET /api/public/content pasca-publish harus HIT, dapat '${pubAfterButton.edgeCache}'`);
      assert.equal(Number(pubAfterButton.json?.publish_version), pubVerBefore + 1);
      assert.equal(
        (pubAfterButton.json?.items?.blog || []).some((item) => item.slug === testSlug),
        true,
        `Artikel '${testSlug}' wajib muncul di /api/public/content setelah Publish!`
      );
      for (const fixture of marketingFixtures) {
        assert.equal(
          (pubAfterButton.json?.items?.[fixture.content_type] || []).some(
            (item) => item.slug === fixture.slug
          ),
          true,
          `Konten '${fixture.content_type}' (${fixture.slug}) wajib muncul di /api/public/content setelah Publish!`
        );
      }

      quotaRows.push({
        scenario: 'Konten Publik Pasca-Publish',
        reads: pubAfterButton.reads ?? '-',
        writes: pubAfterButton.writes ?? '-',
        cache: pubAfterButton.edgeCache ?? '-',
        target: '0 R / 0 W (HIT)',
        status: pubAfterButton.reads === '0' && pubAfterButton.edgeCache === 'HIT' ? 'PASS' : 'FAIL',
      });

      // Cleanup agar DB & Edge Cache kembali bersih tanpa data uji.
      const delRes = await admin.request('DELETE', `/api/admin/contents/${createdContentId}`);
      assert.equal(delRes.status, 200, `DELETE cleanup konten uji gagal: ${delRes.status}`);
      createdContentId = null;

      while (createdMarketingIds.length > 0) {
        const mId = createdMarketingIds.pop();
        const delM = await admin.request('DELETE', `/api/admin/contents/${mId}`);
        assert.equal(delM.status, 200, `DELETE cleanup konten pemasaran gagal: ${delM.status}`);
      }

      const repubRes = await admin.request('POST', '/api/admin/publish');
      assert.equal(repubRes.status, 200, `POST publish cleanup gagal: ${repubRes.status}`);

      const pubAfterCleanup = await anon.request('GET', '/api/public/content');
      assert.equal(pubAfterCleanup.status, 200);
      assert.equal(pubAfterCleanup.reads, '0');
      assert.equal(
        (pubAfterCleanup.json?.items?.blog || []).some((item) => item.slug === testSlug),
        false,
        'Artikel uji harus hilang dari Edge Cache setelah cleanup + republish.'
      );
      const expectedInitialBlogSlugs = [
        'standar-kerja-ganda-office-google-workspace',
        'rapikan-stok-toserba-dan-laporan-shu-koperasi',
        'cek-sertifikat-komputer-online-untuk-hrd',
        'ekskul-robotika-melatih-logika-anak-ngawi',
      ];
      for (const initialSlug of expectedInitialBlogSlugs) {
        assert.equal(
          (pubAfterCleanup.json?.items?.blog || []).some((item) => item.slug === initialSlug),
          true,
          `Artikel blog awal '${initialSlug}' wajib tersedia di Edge Cache setelah migrasi 0004 + publish.`
        );
      }
      const expectedKreasiSlugs = [
        'template-rekap-toserba-alumni',
        'pembukuan-koperasi-simpan-pinjam',
        'dashboard-laporan-google-sheets',
      ];
      for (const kSlug of expectedKreasiSlugs) {
        assert.equal(
          (pubAfterCleanup.json?.items?.kreasi_alumni || []).some((item) => item.slug === kSlug),
          true,
          `Kreasi alumni awal '${kSlug}' wajib tersedia di Edge Cache setelah migrasi 0005 + publish.`
        );
      }
      const expectedKitSlugs = [
        'kit-robot-line-follower-pemula',
        'kit-smart-home-mikrokontroler',
        'kit-ekskul-paket-sekolah',
      ];
      for (const kitSlug of expectedKitSlugs) {
        assert.equal(
          (pubAfterCleanup.json?.items?.kit_robotika || []).some((item) => item.slug === kitSlug),
          true,
          `Kit robotika awal '${kitSlug}' wajib tersedia di Edge Cache setelah migrasi 0005 + publish.`
        );
      }
      for (const fixture of marketingFixtures) {
        assert.equal(
          (pubAfterCleanup.json?.items?.[fixture.content_type] || []).some(
            (item) => item.slug === fixture.slug
          ),
          false,
          `Konten '${fixture.content_type}' uji harus hilang setelah cleanup + republish.`
        );
      }

      logPass(7, 'Tombol "Publikasikan ke Website" & Cleanup Edge Cache', [
        `POST /api/admin/publish: ${pubRes.status} | publish_version: ${pubVerBefore} -> ${pubRes.json.publish_version} | counts: blog=${pubRes.json.counts.blog}, paket_harga=${pubRes.json.counts.paket_harga}, testimoni=${pubRes.json.counts.testimoni}, mitra_sekolah=${pubRes.json.counts.mitra_sekolah}`,
        `GET /api/public/content: ${pubAfterButton.status} | cache=${pubAfterButton.edgeCache} | X-D1-Reads: ${pubAfterButton.reads} | 4/4 slug muncul=true`,
        `cleanup DELETE + republish: seluruh data uji dihapus dari D1 & Edge Cache (v${repubRes.json.publish_version})`,
      ]);
    } finally {
      let needsRepublish = false;
      if (createdContentId) {
        try {
          await admin.request('DELETE', `/api/admin/contents/${createdContentId}`);
          needsRepublish = true;
        } catch {
          // Upaya cleanup terbaik bila skenario gagal di tengah.
        }
      }
      while (createdMarketingIds.length > 0) {
        const mId = createdMarketingIds.pop();
        try {
          await admin.request('DELETE', `/api/admin/contents/${mId}`);
          needsRepublish = true;
        } catch {
          // Upaya cleanup terbaik bila skenario gagal di tengah.
        }
      }
      if (needsRepublish) {
        try {
          await admin.request('POST', '/api/admin/publish');
        } catch {
          // Upaya cleanup terbaik.
        }
      }
    }

    // ------------------------------------------------------------------
    // Skenario 8: Audit Statis Zero Background Activity & Dynamic PDF Imports
    // ------------------------------------------------------------------
    const srcFiles = collectFiles(path.join(REPO_ROOT, 'src'), /\.(js|jsx)$/i);
    assert.ok(srcFiles.length > 0, 'Tidak ada file .js/.jsx ditemukan di src/.');

    const forbiddenSrcPatterns = [
      { label: 'setInterval', regex: /\bsetInterval\b/g },
      { label: 'WebSocket', regex: /\bWebSocket\b/g },
      { label: 'visibilitychange', regex: /visibilitychange/g },
      { label: "addEventListener('focus')", regex: /addEventListener\(\s*['"]focus['"]/g },
    ];
    const srcViolations = [];
    for (const file of srcFiles) {
      const content = fs.readFileSync(file, 'utf8');
      for (const pat of forbiddenSrcPatterns) {
        const matches = content.match(pat.regex);
        if (matches?.length) {
          srcViolations.push(`${path.relative(REPO_ROOT, file)}: ${pat.label} (${matches.length}x)`);
        }
      }
    }
    assert.equal(srcViolations.length, 0, `Pelanggaran background activity di src/:\n  - ${srcViolations.join('\n  - ')}`);

    const fnFiles = collectFiles(path.join(REPO_ROOT, 'functions'), /\.js$/i);
    assert.ok(fnFiles.length > 0, 'Tidak ada file .js ditemukan di functions/.');
    const fnViolations = [];
    for (const file of fnFiles) {
      const content = fs.readFileSync(file, 'utf8');
      const matches = content.match(/\benv\.R2\b|\bBLOB\b/g);
      if (matches?.length) {
        fnViolations.push(`${path.relative(REPO_ROOT, file)}: ${matches.join(', ')}`);
      }
    }
    assert.equal(fnViolations.length, 0, `Pelanggaran R2/BLOB di functions/:\n  - ${fnViolations.join('\n  - ')}`);

    const pdfHelperPath = path.join(REPO_ROOT, 'src', 'lib', 'certificatePdf.js');
    assert.ok(fs.existsSync(pdfHelperPath), 'src/lib/certificatePdf.js tidak ditemukan.');
    const pdfHelperSource = fs.readFileSync(pdfHelperPath, 'utf8');
    assert.equal(/import\(\s*['"]jspdf['"]\s*\)/.test(pdfHelperSource), true, 'certificatePdf.js wajib memakai dynamic import("jspdf").');
    assert.equal(/import\(\s*['"]qrcode['"]\s*\)/.test(pdfHelperSource), true, 'certificatePdf.js wajib memakai dynamic import("qrcode").');
    assert.equal(/^\s*import\s+[\s\S]*?from\s+['"](jspdf|qrcode)['"]/m.test(pdfHelperSource), false, 'certificatePdf.js dilarang mengimpor jspdf/qrcode secara statis.');

    const xssViolations = [];
    for (const file of srcFiles) {
      const content = fs.readFileSync(file, 'utf8');
      if (/\bdangerouslySetInnerHTML\s*[=:]/.test(content)) {
        xssViolations.push(path.relative(REPO_ROOT, file));
      }
    }
    assert.equal(xssViolations.length, 0, `Ditemukan dangerouslySetInnerHTML di src/: ${xssViolations.join(', ')}`);

    logPass(8, 'Audit Statis Zero Background Activity & Dynamic PDF Imports', [
      `src/ scanned: ${srcFiles.length} file (0 setInterval, WebSocket, visibilitychange, focus listener)`,
      `functions/ scanned: ${fnFiles.length} file (0 env.R2, 0 BLOB)`,
      `certificatePdf.js: dynamic import('jspdf') & import('qrcode'), 0 static import`,
      `src/ scanned: ${srcFiles.length} file (0 dangerouslySetInnerHTML)`,
    ]);

    // ------------------------------------------------------------------
    // Skenario 10: Audit Technical SEO, JSON-LD, AEO (/llms.txt), /sitemap.xml,
    //              /robots.txt, og:image Cloudinary, & X-Robots-Tag (0 Read D1)
    // ------------------------------------------------------------------
    let seoPromoId = null;
    try {
      const seoPromoSlug = `promo-seo-audit-${Date.now()}`;
      const seoCloudinaryUrl =
        'https://res.cloudinary.com/demo/image/upload/v1730000000/lpklibra/poster-seo-test.jpg';

      const createSeoPromo = await admin.request('POST', '/api/admin/contents', {
        body: {
          content_type: 'promo',
          slug: seoPromoSlug,
          track_code: 'perkantoran',
          title: 'Promo Kilat Office & Workspace 2026',
          summary: '450000',
          body: 'Diskon spesial gelombang baru!\n✅ Gratis modul & akses Google Classroom\n✅ Laptop disediakan',
          image_url: seoCloudinaryUrl,
          status: 'terbit',
        },
      });
      assert.equal(createSeoPromo.status, 201, `Gagal buat promo uji SEO: ${createSeoPromo.status}`);
      seoPromoId = createSeoPromo.json?.content?.id || null;

      const seoPubRes = await admin.request('POST', '/api/admin/publish');
      assert.equal(seoPubRes.status, 200, `Gagal publish promo uji SEO: ${seoPubRes.status}`);

      // 1) /robots.txt
      const robotsRes = await anon.request('GET', '/robots.txt');
      assert.equal(robotsRes.status, 200, `GET /robots.txt harus 200, dapat ${robotsRes.status}`);
      for (const token of [
        'User-agent: *',
        'User-agent: Googlebot',
        'User-agent: OAI-SearchBot',
        'User-agent: ChatGPT-User',
        'User-agent: PerplexityBot',
        'User-agent: ClaudeBot',
        'User-agent: Google-Extended',
        'Disallow: /portal/',
        'Disallow: /login',
        'Disallow: /pantau-progres',
        'Disallow: /api/',
        'Sitemap: https://lpklibra.com/sitemap.xml',
      ]) {
        assert.equal(
          robotsRes.text.includes(token),
          true,
          `/robots.txt wajib memuat '${token}'.`
        );
      }

      // 2) /sitemap.xml (0 Read D1)
      const sitemapRes = await anon.request('GET', '/sitemap.xml');
      assert.equal(sitemapRes.status, 200, `GET /sitemap.xml harus 200, dapat ${sitemapRes.status}`);
      assert.equal(sitemapRes.reads, '0', `GET /sitemap.xml X-D1-Reads harus '0', dapat '${sitemapRes.reads}'`);
      assert.equal(sitemapRes.writes, '0', `GET /sitemap.xml X-D1-Writes harus '0', dapat '${sitemapRes.writes}'`);
      assert.ok(
        (sitemapRes.headers.get('content-type') || '').toLowerCase().includes('application/xml'),
        `Content-Type /sitemap.xml harus application/xml, dapat '${sitemapRes.headers.get('content-type')}'`
      );
      for (const expectedLoc of [
        '<loc>https://lpklibra.com/</loc>',
        '<loc>https://lpklibra.com/perkantoran-bisnis</loc>',
        '<loc>https://lpklibra.com/robotika</loc>',
        '<loc>https://lpklibra.com/blog</loc>',
        '<loc>https://lpklibra.com/marketplace</loc>',
        '<loc>https://lpklibra.com/cek-sertifikat</loc>',
        '<loc>https://lpklibra.com/blog/standar-kerja-ganda-office-google-workspace</loc>',
      ]) {
        assert.equal(
          sitemapRes.text.includes(expectedLoc),
          true,
          `/sitemap.xml wajib memuat ${expectedLoc}.`
        );
      }

      // 3) /llms.txt (0 Read D1)
      const llmsRes = await anon.request('GET', '/llms.txt');
      assert.equal(llmsRes.status, 200, `GET /llms.txt harus 200, dapat ${llmsRes.status}`);
      assert.equal(llmsRes.reads, '0', `GET /llms.txt X-D1-Reads harus '0', dapat '${llmsRes.reads}'`);
      assert.equal(llmsRes.writes, '0', `GET /llms.txt X-D1-Writes harus '0', dapat '${llmsRes.writes}'`);
      assert.ok(
        (llmsRes.headers.get('content-type') || '').toLowerCase().includes('text/markdown'),
        `Content-Type /llms.txt harus text/markdown, dapat '${llmsRes.headers.get('content-type')}'`
      );
      for (const expectedText of [
        'LPK Libra Computer Ngawi',
        'Promo Kilat Office & Workspace 2026',
        'Rp 450.000',
        'https://lpklibra.com/perkantoran-bisnis',
        'https://lpklibra.com/blog/standar-kerja-ganda-office-google-workspace',
      ]) {
        assert.equal(
          llmsRes.text.includes(expectedText),
          true,
          `/llms.txt wajib memuat '${expectedText}'.`
        );
      }

      // 4) HTML rute publik (/, /perkantoran-bisnis, /robotika, /blog/:slug, /marketplace) -> JSON-LD, og:image, <noscript>, 0 Read D1
      const homeHtmlRes = await anon.request('GET', '/');
      assert.equal(homeHtmlRes.status, 200);
      assert.equal(homeHtmlRes.reads, '0', `GET / X-D1-Reads harus '0', dapat '${homeHtmlRes.reads}'`);
      assert.equal(homeHtmlRes.writes, '0');
      assert.ok(
        homeHtmlRes.text.includes('<link rel="canonical" href="https://lpklibra.com/" />'),
        'GET / wajib memuat canonical URL.'
      );
      assert.ok(
        homeHtmlRes.text.includes(
          'https://res.cloudinary.com/demo/image/upload/w_1200,h_630,c_fill,g_auto,f_auto,q_auto:good/v1730000000/lpklibra/poster-seo-test.jpg'
        ),
        'GET / wajib menyuntikkan og:image Cloudinary 1200x630 dari promo aktif.'
      );
      assert.ok(
        homeHtmlRes.text.includes('<noscript><main>'),
        'GET / wajib memuat <noscript><main> semantic fallback untuk AI crawlers.'
      );

      const extractJsonLdGraph = (html, routeLabel) => {
        const match = html.match(
          /<script type="application\/ld\+json">([\s\S]*?)<\/script>/
        );
        assert.ok(match && match[1], `GET ${routeLabel} wajib memuat <script type="application/ld+json">.`);
        const parsed = JSON.parse(match[1]);
        assert.ok(Array.isArray(parsed['@graph']), `JSON-LD ${routeLabel} wajib memiliki @graph.`);
        return parsed['@graph'];
      };

      const homeGraph = extractJsonLdGraph(homeHtmlRes.text, '/');
      const orgNode = homeGraph.find(
        (n) =>
          Array.isArray(n['@type']) &&
          n['@type'].includes('EducationalOrganization') &&
          n['@type'].includes('LocalBusiness')
      );
      assert.ok(orgNode, 'JSON-LD / wajib memuat EducationalOrganization & LocalBusiness.');
      assert.equal(orgNode.foundingDate, '2007', 'EducationalOrganization wajib memuat foundingDate "2007".');
      assert.equal(orgNode.geo?.['@type'], 'GeoCoordinates', 'EducationalOrganization wajib memuat geo GeoCoordinates.');
      assert.ok(
        Number.isFinite(Number(orgNode.geo?.latitude)) && Number.isFinite(Number(orgNode.geo?.longitude)),
        'geo GeoCoordinates wajib memiliki latitude & longitude numerik.'
      );
      const areaNames = (Array.isArray(orgNode.areaServed) ? orgNode.areaServed : []).map((a) =>
        typeof a === 'string' ? a : a?.name
      );
      for (const expectedArea of ['Kabupaten Ngawi', 'Magetan', 'Madiun', 'Sragen']) {
        assert.equal(
          areaNames.includes(expectedArea),
          true,
          `areaServed wajib memuat '${expectedArea}', ditemukan: ${areaNames.join(', ')}`
        );
      }
      const knowsAbout = Array.isArray(orgNode.knowsAbout) ? orgNode.knowsAbout : [];
      for (const expectedTopic of [
        'Microsoft Office',
        'Google Workspace',
        'Sistem ERP & Koperasi',
        'Robotika Edukasi',
        'Otomasi & Rancang Bangun',
      ]) {
        assert.equal(
          knowsAbout.includes(expectedTopic),
          true,
          `knowsAbout wajib memuat '${expectedTopic}'.`
        );
      }
      assert.ok(
        Array.isArray(orgNode.sameAs) && orgNode.sameAs.length >= 3,
        'EducationalOrganization wajib memuat sameAs tautan resmi Google Maps/sosmed.'
      );
      assert.ok(
        homeGraph.some((n) => n['@type'] === 'Course'),
        'JSON-LD / wajib memuat Course.'
      );
      assert.ok(
        homeGraph.some((n) => n['@type'] === 'FAQPage'),
        'JSON-LD / wajib memuat FAQPage.'
      );

      const officeHtmlRes = await anon.request('GET', '/perkantoran-bisnis');
      assert.equal(officeHtmlRes.status, 200);
      assert.equal(officeHtmlRes.reads, '0');
      assert.equal(officeHtmlRes.writes, '0');
      const officeGraph = extractJsonLdGraph(officeHtmlRes.text, '/perkantoran-bisnis');
      assert.ok(
        officeGraph.some((n) => n['@type'] === 'BreadcrumbList' && n.itemListElement?.length >= 2),
        'JSON-LD /perkantoran-bisnis wajib memuat BreadcrumbList.'
      );
      const officeCourse = officeGraph.find((n) => n['@type'] === 'Course');
      assert.ok(officeCourse, 'JSON-LD /perkantoran-bisnis wajib memuat Course.');
      const officeOffers = Array.isArray(officeCourse.offers)
        ? officeCourse.offers
        : [officeCourse.offers];
      assert.ok(
        officeOffers.some((o) => o?.priceCurrency === 'IDR' && Number(o?.price) === 450000),
        'JSON-LD Course /perkantoran-bisnis wajib memuat Offer IDR dengan nominal price 450000 dari promo aktif.'
      );

      const roboticsHtmlRes = await anon.request('GET', '/robotika');
      assert.equal(roboticsHtmlRes.status, 200);
      assert.equal(roboticsHtmlRes.reads, '0');
      assert.equal(roboticsHtmlRes.writes, '0');
      const roboticsGraph = extractJsonLdGraph(roboticsHtmlRes.text, '/robotika');
      assert.ok(
        roboticsGraph.some((n) => n['@type'] === 'BreadcrumbList' && n.itemListElement?.length >= 2),
        'JSON-LD /robotika wajib memuat BreadcrumbList.'
      );

      const blogListRes = await anon.request('GET', '/blog');
      assert.equal(blogListRes.status, 200);
      assert.equal(blogListRes.reads, '0');
      assert.equal(blogListRes.writes, '0');
      const blogListGraph = extractJsonLdGraph(blogListRes.text, '/blog');
      assert.ok(
        blogListGraph.some((n) => n['@type'] === 'BreadcrumbList' && n.itemListElement?.length >= 2),
        'JSON-LD /blog wajib memuat BreadcrumbList.'
      );

      const blogDetailRes = await anon.request(
        'GET',
        '/blog/standar-kerja-ganda-office-google-workspace'
      );
      assert.equal(blogDetailRes.status, 200);
      assert.equal(blogDetailRes.reads, '0');
      assert.equal(blogDetailRes.writes, '0');
      const blogDetailGraph = extractJsonLdGraph(
        blogDetailRes.text,
        '/blog/standar-kerja-ganda-office-google-workspace'
      );
      assert.ok(
        blogDetailGraph.some((n) => n['@type'] === 'BlogPosting'),
        'JSON-LD /blog/:slug wajib memuat BlogPosting.'
      );
      assert.ok(
        blogDetailGraph.some((n) => n['@type'] === 'BreadcrumbList' && n.itemListElement?.length === 3),
        'JSON-LD /blog/:slug wajib memuat BreadcrumbList 3 tingkat (Beranda > Blog > Judul).'
      );

      const marketHtmlRes = await anon.request('GET', '/marketplace');
      assert.equal(marketHtmlRes.status, 200);
      assert.equal(marketHtmlRes.reads, '0');
      assert.equal(marketHtmlRes.writes, '0');
      const marketGraph = extractJsonLdGraph(marketHtmlRes.text, '/marketplace');
      assert.ok(
        marketGraph.some((n) => n['@type'] === 'ItemList') &&
          marketHtmlRes.text.includes('"@type":"Product"'),
        'JSON-LD /marketplace wajib memuat ItemList dan Product.'
      );
      assert.ok(
        marketGraph.some((n) => n['@type'] === 'BreadcrumbList' && n.itemListElement?.length >= 2),
        'JSON-LD /marketplace wajib memuat BreadcrumbList.'
      );

      const certCheckHtmlRes = await anon.request('GET', '/cek-sertifikat');
      assert.equal(certCheckHtmlRes.status, 200);
      assert.equal(certCheckHtmlRes.reads, '0');
      assert.equal(certCheckHtmlRes.writes, '0');
      const certCheckGraph = extractJsonLdGraph(certCheckHtmlRes.text, '/cek-sertifikat');
      assert.ok(
        certCheckGraph.some((n) => n['@type'] === 'BreadcrumbList' && n.itemListElement?.length >= 2),
        'JSON-LD /cek-sertifikat wajib memuat BreadcrumbList.'
      );
      const howToNode = certCheckGraph.find((n) => n['@type'] === 'HowTo');
      assert.ok(howToNode, 'JSON-LD /cek-sertifikat wajib memuat skema HowTo.');
      assert.equal(
        Array.isArray(howToNode.step) ? howToNode.step.length : 0,
        3,
        'Skema HowTo di /cek-sertifikat wajib memiliki 3 langkah verifikasi.'
      );

      // 5) Rute privat wajib X-Robots-Tag: noindex, nofollow, noarchive (0 Read D1)
      const portalAdminRes = await anon.request('GET', '/portal/admin');
      assert.equal(portalAdminRes.status, 200);
      assert.equal(portalAdminRes.reads, '0');
      assert.equal(
        portalAdminRes.headers.get('x-robots-tag'),
        'noindex, nofollow, noarchive',
        `GET /portal/admin wajib memiliki X-Robots-Tag: noindex, nofollow, noarchive, dapat '${portalAdminRes.headers.get('x-robots-tag')}'`
      );

      const loginHtmlRes = await anon.request('GET', '/login');
      assert.equal(loginHtmlRes.status, 200);
      assert.equal(
        loginHtmlRes.headers.get('x-robots-tag'),
        'noindex, nofollow, noarchive',
        'GET /login wajib memiliki X-Robots-Tag: noindex, nofollow, noarchive.'
      );

      quotaRows.push({
        scenario: 'SEO/AEO Edge (HTML, sitemap, llms)',
        reads: '0',
        writes: '0',
        cache: sitemapRes.edgeCache ?? 'HIT',
        target: '0 R / 0 W',
        status:
          sitemapRes.reads === '0' && llmsRes.reads === '0' && homeHtmlRes.reads === '0'
            ? 'PASS'
            : 'FAIL',
      });

      logPass(10, 'Audit Technical SEO, JSON-LD Rich Results, AEO & X-Robots-Tag (0 Read D1)', [
        `/robots.txt: 200 OK (Googlebot, OAI-SearchBot, PerplexityBot, ClaudeBot, Disallow /portal/)`,
        `/sitemap.xml: 200 OK | application/xml | X-D1-Reads: ${sitemapRes.reads}`,
        `/llms.txt: 200 OK | text/markdown | promo & harga dinamis tampil | X-D1-Reads: ${llmsRes.reads}`,
        `HTML Edge Middleware: JSON-LD (Org+foundingDate/geo/areaServed/knowsAbout, BreadcrumbList 6/6 sub-rute, HowTo 3 langkah /cek-sertifikat, Course+Offer 450000, FAQPage, BlogPosting, ItemList/Product), og:image 1200x630, <noscript> AEO`,
        `Rute Privat (/portal/admin, /login): X-Robots-Tag: ${portalAdminRes.headers.get('x-robots-tag')}`,
      ]);
    } finally {
      if (seoPromoId) {
        try {
          await admin.request('DELETE', `/api/admin/contents/${seoPromoId}`);
          await admin.request('POST', '/api/admin/publish');
        } catch {
          // Cleanup terbaik promo uji SEO.
        }
      }
    }

    // ------------------------------------------------------------------
    // Skenario 11: Kalkulator Target Admin (RBAC, 0 Read Awal, On-Demand D1)
    // ------------------------------------------------------------------
    const targetPageHtmlRes = await anon.request('GET', '/admin/simulasi-target');
    assert.equal(targetPageHtmlRes.status, 200);
    assert.equal(targetPageHtmlRes.reads, '0', 'GET /admin/simulasi-target HTML wajib 0 Read D1.');
    assert.equal(targetPageHtmlRes.writes, '0', 'GET /admin/simulasi-target HTML wajib 0 Write D1.');
    assert.equal(
      targetPageHtmlRes.headers.get('x-robots-tag'),
      'noindex, nofollow, noarchive',
      'GET /admin/simulasi-target wajib memiliki X-Robots-Tag: noindex, nofollow, noarchive.'
    );

    const calcAnon = await anon.request('GET', '/api/admin/target-calculator/active-classes');
    assert.equal(calcAnon.status, 401, 'Publik tanpa sesi wajib ditolak HTTP 401.');
    assert.equal(calcAnon.reads, '0');
    assert.equal(calcAnon.writes, '0');

    const calcSis = await sis1.request('GET', '/api/admin/target-calculator/active-classes');
    assert.equal(calcSis.status, 403, 'Siswa wajib ditolak HTTP 403.');
    assert.equal(calcSis.reads, '0');
    assert.equal(calcSis.writes, '0');

    const calcIns = await ins1.request('GET', '/api/admin/target-calculator/active-classes');
    assert.equal(calcIns.status, 403, 'Instruktur wajib ditolak HTTP 403.');
    assert.equal(calcIns.reads, '0');
    assert.equal(calcIns.writes, '0');

    const calcAdmin = await admin.request('GET', '/api/admin/target-calculator/active-classes');
    assert.equal(calcAdmin.status, 200, 'Admin valid wajib menerima HTTP 200.');
    assert.equal(calcAdmin.writes, '0', 'Endpoint kalkulator target wajib 0 Write D1.');
    assert.ok(Array.isArray(calcAdmin.json?.active_classes), 'active_classes wajib array.');
    assert.ok(
      calcAdmin.json.active_classes.length <= 20,
      'active_classes wajib dibatasi maksimal 20 baris.'
    );
    assert.ok(
      calcAdmin.json?.summary &&
        typeof calcAdmin.json.summary.active_class_count === 'number' &&
        typeof calcAdmin.json.summary.total_active_students === 'number' &&
        typeof calcAdmin.json.summary.avg_students_per_class === 'number' &&
        typeof calcAdmin.json.summary.fetched_at === 'string',
      'summary wajib memuat active_class_count, total_active_students, avg_students_per_class, fetched_at.'
    );
    assert.equal(calcAdmin.json?.meta?.rows_written, 0, 'meta.rows_written wajib 0.');
    assert.equal(
      String(calcAdmin.json?.meta?.rows_read ?? ''),
      String(calcAdmin.reads ?? ''),
      'Header X-D1-Reads wajib konsisten dengan meta.rows_read.'
    );

    const calcPageSource = fs.readFileSync(
      path.join(REPO_ROOT, 'src', 'pages', 'admin', 'AdminTargetCalculatorPage.jsx'),
      'utf8'
    );
    const useEffectBlocks = calcPageSource.match(/useEffect\s*\([\s\S]*?\},\s*\[[^\]]*\]\s*\)/g) || [];
    for (const block of useEffectBlocks) {
      assert.ok(
        !/\b(fetch|portalGet|portalPost|portalPatch|portalDelete)\b|\/api\//.test(block),
        'AdminTargetCalculatorPage dilarang melakukan auto-fetch /api/ di dalam useEffect.'
      );
    }

    quotaRows.push({
      scenario: 'Admin Target Calc Active Classes',
      reads: calcAdmin.reads ?? '0',
      writes: calcAdmin.writes ?? '0',
      cache: 'ON-DEMAND',
      target: '1 Query / 0 W',
      status: calcAdmin.writes === '0' ? 'PASS' : 'FAIL',
    });

    logPass(11, 'Kalkulator Target Admin (RBAC 401/403, On-Demand D1, 0 Write)', [
      `GET /admin/simulasi-target: 200 OK | X-D1-Reads: ${targetPageHtmlRes.reads} | X-Robots-Tag: ${targetPageHtmlRes.headers.get('x-robots-tag')}`,
      `RBAC /api/admin/target-calculator/active-classes: anon=${calcAnon.status} (0R), siswa=${calcSis.status} (0R), instruktur=${calcIns.status} (0R)`,
      `Admin GET /api/admin/target-calculator/active-classes: 200 OK | classes=${calcAdmin.json.summary.active_class_count} | students=${calcAdmin.json.summary.total_active_students} | rows_read=${calcAdmin.reads} | rows_written=${calcAdmin.writes}`,
    ]);

    // ------------------------------------------------------------------
    // Skenario 9: Laporan Audit Kuota Operasional Harian
    // ------------------------------------------------------------------
    const allQuotaPassed = quotaRows.every((r) => r.status === 'PASS');
    assert.equal(allQuotaPassed, true, 'Sebagian target kuota SPEC.md gagal.');

    printQuotaReport(quotaRows);

    logPass(9, 'Laporan Audit Kuota Operasional Harian (SPEC.md)', [
      `${quotaRows.length}/${quotaRows.length} metrik kuota D1 & Edge Cache memenuhi target SPEC.md`,
    ]);

    console.log('\n==============================================================');
    console.log('HASIL AKHIR: 11/11 SKENARIO PASS (EXIT CODE 0)');
    console.log('==============================================================');
  } finally {
    if (serverChild) {
      await killProcessTree(serverChild);
    }
  }
}

runSuite().catch((err) => {
  console.error('\n[FAIL] Phase 3 Verification Gagal:');
  console.error(err?.stack || err?.message || err);
  process.exit(1);
});
