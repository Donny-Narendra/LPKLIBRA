#!/usr/bin/env node
/**
 * LPK Libra v2 — Suite Pengujian Otomatis Fitur Pemantauan KPI & Progres Siswa
 *
 * Membuktikan secara empiris terhadap local Cloudflare D1 + wrangler pages dev:
 *   1. Skema D1 tepat 8 tabel inti (termasuk student_progress) dan tepat 7 indeks sekunder.
 *   2. Uji unit parser Smart Paste Google Sheets (4 kolom, 2 kolom, skip header, deteksi duplikat)
 *      + validasi server (tolak status ilegal, nilai > 100, nominal < 0, URL javascript:/data:).
 *   3. Simpan draf tanpa perubahan = 0 Write; simpan progres lengkap Instruktur (absensi+materi+tugas+catatan) = 1 Write D1.
 *   4. Column-scoped safety: update pembayaran oleh Admin tidak menghapus kolom akademik Instruktur, dan sebaliknya.
 *   5. Isolasi privasi ketat: Siswa & Instruktur TIDAK pernah menerima pembayaran/parent_pin_hash;
 *      Orang Tua menerima pembayaran TANPA parent_pin_hash; Instruktur non-pengampu ditolak 403.
 *   6. Efisiensi kuota Orang Tua: login PIN valid -> buka progres (1 Read) -> reload tanpa ubahan (0 Read)
 *      -> ubah progres -> buka ulang (1 Read) -> perangkat kedua (0 Read via Edge Cache kamar parent) + rate limit PIN 5x.
 */

import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  applyParsedSheetRows,
  formatStudentCode,
  isSafeExternalUrl,
  parseGoogleSheetsPaste,
  resolveStudentIdFromCode,
} from '../src/lib/progressSchema.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const WRANGLER_BIN = path.join(REPO_ROOT, 'node_modules', 'wrangler', 'bin', 'wrangler.js');

const BASE_URL = (process.env.BASE_URL || 'http://127.0.0.1:8788').replace(/\/+$/, '');
const parsedBaseUrl = new URL(BASE_URL);
const TARGET_HOST = parsedBaseUrl.hostname || '127.0.0.1';
const TARGET_PORT = parsedBaseUrl.port || '8788';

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
  ins2: { login_id: 'siti@lpklibra.com', password: 'LibraInstruktur!2026' },
  sis1: { login_id: 'andi@siswa.lpklibra.com', password: 'LibraSiswa!2026' },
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
  if (res.error || res.status !== 0) {
    throw new Error(`D1 execute gagal: ${res.error?.message || res.stderr || res.stdout}`);
  }
  const raw = (res.stdout || '').trim();
  const start = raw.indexOf('[');
  const end = raw.lastIndexOf(']');
  const parsed = JSON.parse(raw.slice(start, end + 1));
  assert.equal(parsed[0].success, true);
  return parsed[0].results || [];
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function isServerListening(url) {
  try {
    await fetch(`${url}/api/auth/me`, { method: 'GET' });
    return true;
  } catch {
    return false;
  }
}

async function waitForServer(url, child, getLogs, timeoutMs = 45000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (child && child.exitCode !== null) {
      throw new Error(`wrangler pages dev berhenti prematur.\n${getLogs()}`);
    }
    if (await isServerListening(url)) return;
    await sleep(400);
  }
  throw new Error(`Timeout menunggu server ${url}.\n${getLogs()}`);
}

async function killProcessTree(child) {
  if (!child || child.exitCode !== null || !child.pid) return;
  if (process.platform === 'win32') {
    await new Promise((resolve) => {
      const k = spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], {
        stdio: 'ignore',
        windowsHide: true,
      });
      k.on('close', () => resolve());
      k.on('error', () => resolve());
    });
    return;
  }
  try {
    child.kill('SIGTERM');
  } catch {
    // ignore
  }
}

class CookieClient {
  constructor(label, baseUrl) {
    this.label = label;
    this.baseUrl = baseUrl;
    this.cookies = new Map();
  }

  captureSetCookies(headers) {
    const setCookies =
      typeof headers.getSetCookie === 'function'
        ? headers.getSetCookie()
        : headers.get('set-cookie')
          ? [headers.get('set-cookie')]
          : [];
    for (const raw of setCookies) {
      const first = raw.split(';')[0];
      const idx = first.indexOf('=');
      if (idx === -1) continue;
      const name = first.slice(0, idx).trim();
      const val = first.slice(idx + 1).trim();
      if (!val || /max-age=0/i.test(raw)) {
        this.cookies.delete(name);
      } else {
        this.cookies.set(name, val);
      }
    }
  }

  cookieHeader() {
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');
  }

  async request(method, reqPath, { body = undefined, headers = {} } = {}) {
    const reqHeaders = new Headers(headers);
    reqHeaders.set('Accept', 'application/json');
    const cookie = this.cookieHeader();
    if (cookie) reqHeaders.set('Cookie', cookie);
    let serialized = undefined;
    if (body !== undefined) {
      reqHeaders.set('Content-Type', 'application/json');
      serialized = JSON.stringify(body);
    }
    const res = await fetch(`${this.baseUrl}${reqPath}`, {
      method,
      headers: reqHeaders,
      body: serialized,
    });
    this.captureSetCookies(res.headers);
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }
    return {
      status: res.status,
      data,
      text,
      reads: Number.parseInt(res.headers.get('x-d1-reads') || '0', 10),
      writes: Number.parseInt(res.headers.get('x-d1-writes') || '0', 10),
    };
  }
}

function logPass(step, title, lines = []) {
  console.log(`[PASS] ${step}/6 ${title}`);
  for (const line of lines) {
    console.log(`       ${line}`);
  }
}

async function runSuite() {
  console.log('==============================================================');
  console.log('LPK Libra v2 — Verification Suite: Pemantauan KPI & Progres');
  console.log(`Target URL : ${BASE_URL}`);
  console.log('==============================================================\n');

  // ------------------------------------------------------------------
  // 1. Audit Skema D1: TEPAT 8 tabel inti & TEPAT 7 indeks sekunder
  // ------------------------------------------------------------------
  const tableRows = runD1Json(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name != 'd1_migrations' ORDER BY name;"
  );
  const indexRows = runD1Json(
    "SELECT name FROM sqlite_master WHERE type='index' AND name NOT LIKE 'sqlite_autoindex_%' ORDER BY name;"
  );
  const tableNames = tableRows.map((r) => r.name);
  const indexNames = indexRows.map((r) => r.name);

  assert.equal(tableNames.length, 8, `Harus 8 tabel, ditemukan ${tableNames.length}`);
  assert.deepEqual(tableNames, EXPECTED_TABLES);
  assert.equal(indexNames.length, 7, `Harus 7 indeks sekunder, ditemukan ${indexNames.length}`);
  assert.deepEqual(indexNames, EXPECTED_INDEXES);

  logPass(1, 'Audit Skema D1 (8 Tabel Inti, Tetap 7 Indeks Sekunder)', [
    `Tables (${tableNames.length}): ${tableNames.join(', ')}`,
    `Indexes (${indexNames.length}): ${indexNames.join(', ')}`,
  ]);

  // ------------------------------------------------------------------
  // 2. Uji Unit Smart Paste Google Sheets + Kode Siswa + Sanitasi URL
  // ------------------------------------------------------------------
  assert.equal(formatStudentCode('sis_01'), 'LBR-sis_01');
  assert.equal(resolveStudentIdFromCode('LBR-sis_01'), 'sis_01');
  assert.equal(resolveStudentIdFromCode('lbr-sis_01'), 'sis_01');
  assert.equal(resolveStudentIdFromCode('sis_01'), 'sis_01');
  assert.equal(isSafeExternalUrl('https://docs.google.com/spreadsheets/d/123'), true);
  assert.equal(isSafeExternalUrl('javascript:alert(1)'), false);
  assert.equal(isSafeExternalUrl('data:text/html,<h1>x</h1>'), false);

  // Format 4 kolom + header skip + deteksi duplikat
  const existingTugas = [
    { id: 't1', tanggal: '2026-12-10', judul: 'Latihan VLOOKUP Excel', status: 'remedial', sumber: 'google_sheets', nilai: 60 },
  ];
  const paste4Col = [
    'Tanggal\tJudul Tugas/Tes\tStatus\tNilai',
    '2026-12-20\tLatihan VLOOKUP Excel\tSelesai\t92',
    '2026-12-21\tKuis Google Forms\tRemedial\t68',
  ].join('\n');
  const res4 = parseGoogleSheetsPaste(paste4Col, { target: 'tugas_tes', existingItems: existingTugas });
  assert.equal(res4.skippedHeader, true);
  assert.equal(res4.rows.length, 2);
  assert.equal(res4.rows[0].isDuplicate, true);
  assert.equal(res4.rows[0].status, 'selesai');
  assert.equal(res4.rows[0].nilai, 92);
  assert.equal(res4.rows[1].isDuplicate, false);
  assert.equal(res4.rows[1].status, 'remedial');

  // Terapkan dengan aksi duplikat 'update' lalu uji 'skip'
  const mergedUpdate = applyParsedSheetRows(existingTugas, res4.rows, { target: 'tugas_tes' });
  assert.equal(mergedUpdate.updated, 1);
  assert.equal(mergedUpdate.added, 1);
  assert.equal(mergedUpdate.items.find((x) => x.judul === 'Latihan VLOOKUP Excel').nilai, 92);

  const skipRows = res4.rows.map((r) => (r.isDuplicate ? { ...r, duplicateAction: 'skip' } : r));
  const mergedSkip = applyParsedSheetRows(existingTugas, skipRows, { target: 'tugas_tes' });
  assert.equal(mergedSkip.skipped, 1);
  assert.equal(mergedSkip.items.find((x) => x.judul === 'Latihan VLOOKUP Excel').nilai, 60);

  // Format 2 kolom cepat
  const paste2Col = ['Judul\tNilai', 'Praktik Mail Merge\t88', 'Tugas Pivot Table\t-'].join('\n');
  const res2 = parseGoogleSheetsPaste(paste2Col, { target: 'tugas_tes', defaultDate: '2026-12-27' });
  assert.equal(res2.skippedHeader, true);
  assert.equal(res2.rows.length, 2);
  assert.equal(res2.rows[0].status, 'selesai');
  assert.equal(res2.rows[0].nilai, 88);
  assert.equal(res2.rows[0].tanggal, '2026-12-27');
  assert.equal(res2.rows[1].status, 'belum_dikerjakan');
  assert.equal(res2.rows[1].nilai, null);

  logPass(2, 'Uji Unit Smart Paste Google Sheets & Validasi Helper', [
    '4-kolom + skip header + deteksi duplikat (update/skip): PASS',
    '2-kolom cepat (nilai valid -> selesai, kosong/"-" -> belum_dikerjakan): PASS',
    'Kode Siswa 1-ke-1 & penolakan URL javascript:/data:: PASS',
  ]);

  // Pastikan server berjalan (spawn jika belum aktif)
  let serverChild = null;
  const serverLogs = [];
  const appendLog = (chunk) => {
    serverLogs.push(String(chunk));
    if (serverLogs.length > 60) serverLogs.shift();
  };

  try {
    const alreadyUp = await isServerListening(BASE_URL);
    if (!alreadyUp) {
      const distDir = path.join(REPO_ROOT, 'dist');
      assert.ok(fs.existsSync(distDir), 'Folder dist/ belum ada. Jalankan npm run build terlebih dahulu.');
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
      });
      serverChild.stdout.on('data', appendLog);
      serverChild.stderr.on('data', appendLog);
      await waitForServer(BASE_URL, serverChild, () => serverLogs.join(''));
    }

    // Bersihkan baris sis_01 & sis_02 di student_progress sebelum uji agar deterministik
    runD1Json("DELETE FROM student_progress WHERE student_id IN ('sis_01', 'sis_02');");

    const admin = new CookieClient('admin', BASE_URL);
    const ins1 = new CookieClient('ins1', BASE_URL);
    const ins2 = new CookieClient('ins2', BASE_URL);
    const sis1 = new CookieClient('sis1', BASE_URL);

    assert.equal((await admin.request('POST', '/api/auth/login', { body: CREDS.admin })).status, 200);
    assert.equal((await ins1.request('POST', '/api/auth/login', { body: CREDS.ins1 })).status, 200);
    assert.equal((await ins2.request('POST', '/api/auth/login', { body: CREDS.ins2 })).status, 200);
    assert.equal((await sis1.request('POST', '/api/auth/login', { body: CREDS.sis1 })).status, 200);

    // ------------------------------------------------------------------
    // 3. Validasi Server + 0 Write (No-op) + 1 Write Simpan Lengkap Instruktur
    // ------------------------------------------------------------------
    // Tolak payload kosong (0 Write)
    const emptyPut = await ins1.request('PUT', '/api/instructor/students/sis_01/progress', { body: {} });
    assert.equal(emptyPut.status, 400);
    assert.equal(emptyPut.writes, 0);

    // Tolak status di luar allowlist & nilai > 100 & URL javascript:
    const badStatus = await ins1.request('PUT', '/api/instructor/students/sis_01/progress', {
      body: { absensi: [{ tanggal: '2026-12-27', status: 'bolos_ilegal' }] },
    });
    assert.equal(badStatus.status, 400);
    assert.equal(badStatus.writes, 0);

    const badScore = await ins1.request('PUT', '/api/instructor/students/sis_01/progress', {
      body: { tugas_tes: [{ tanggal: '2026-12-27', judul: 'Tes 1', status: 'selesai', nilai: 150 }] },
    });
    assert.equal(badScore.status, 400);
    assert.equal(badScore.writes, 0);

    const badUrl = await ins1.request('PUT', '/api/instructor/students/sis_01/progress', {
      body: {
        alumni_tasks: [
          { tanggal: '2026-12-27', judul: 'Portofolio', status: 'berjalan', tautan: 'javascript:alert(1)' },
        ],
      },
    });
    assert.equal(badUrl.status, 400);
    assert.equal(badUrl.writes, 0);

    // Simpan progres lengkap sekaligus (absensi + materi + tugas + catatan mentor) -> tepat 1 Write D1
    const insSave1 = await ins1.request('PUT', '/api/instructor/students/sis_01/progress', {
      body: {
        absensi: [
          { tanggal: '2026-12-26', status: 'hadir', catatan: 'Tepat waktu' },
          { tanggal: '2026-12-27', status: 'hadir', catatan: 'Aktif praktik' },
        ],
        materi: [
          { tanggal: '2026-12-26', judul: 'Formula VLOOKUP & XLOOKUP', status: 'sangat_paham', catatan: '' },
        ],
        tugas_tes: [
          { tanggal: '2026-12-27', judul: 'Latihan Kasir Excel', status: 'selesai', sumber: 'google_sheets', nilai: 94 },
        ],
        mentor_note: 'Perkembangan sangat baik di minggu ini.',
      },
    });
    assert.equal(insSave1.status, 200, `Instruktur PUT gagal: ${insSave1.text}`);
    assert.equal(insSave1.writes, 1, `Simpan progres lengkap harus tepat 1 Write, dapat ${insSave1.writes}`);
    assert.equal(insSave1.data.progress.absensi.length, 2);
    assert.equal(insSave1.data.progress.tugas_tes[0].nilai, 94);
    assert.equal('pembayaran' in insSave1.data.progress, false, 'Respons Instruktur tidak boleh mengandung pembayaran');

    logPass(3, 'Validasi Server & 1-Write Simpan Progres Lengkap Instruktur', [
      `Payload kosong / status ilegal / nilai 150 / URL javascript: ditolak 400 (0 Write)`,
      `Simpan absensi + materi + tugas + catatan mentor sekaligus = ${insSave1.writes} Write D1`,
    ]);

    // ------------------------------------------------------------------
    // 4. Column-Scoped Safety: Admin <-> Instruktur Tidak Saling Menimpa
    // ------------------------------------------------------------------
    const adminPayPut = await admin.request('PUT', '/api/admin/students/sis_01/progress', {
      body: {
        pembayaran: {
          total_biaya: 1500000,
          jatuh_tempo: '2027-01-15',
          riwayat: [
            { tanggal: '2026-12-20', nominal: 500000, metode: 'transfer', jenis: 'dp', catatan: 'DP awal' },
          ],
        },
      },
    });
    assert.equal(adminPayPut.status, 200, `Admin PUT pembayaran gagal: ${adminPayPut.text}`);
    assert.equal(adminPayPut.writes, 1, `Admin PUT pembayaran harus 1 Write, dapat ${adminPayPut.writes}`);
    // Pastikan kolom akademik Instruktur TIDAK hilang!
    assert.equal(adminPayPut.data.progress.absensi.length, 2);
    assert.equal(adminPayPut.data.progress.tugas_tes.length, 1);
    assert.equal(adminPayPut.data.progress.pembayaran.total_biaya, 1500000);

    // Instruktur memperbarui catatan mentor (dengan expected_row_version lama = 1 -> tetap sukses karena versi naik oleh Admin!)
    const insSave2 = await ins1.request('PUT', '/api/instructor/students/sis_01/progress', {
      body: {
        mentor_note: 'Siap menghadapi ujian praktik akhir.',
        expected_row_version: 1,
      },
    });
    assert.equal(insSave2.status, 200, `Instruktur PUT pasca-Admin gagal: ${insSave2.text}`);
    assert.equal(insSave2.writes, 1);

    // Verifikasi lewat Admin GET bahwa pembayaran milik Admin masih utuh 100%
    const adminCheck = await admin.request('GET', '/api/admin/students/sis_01/progress');
    assert.equal(adminCheck.status, 200);
    assert.equal(adminCheck.data.progress.pembayaran.total_biaya, 1500000);
    assert.equal(adminCheck.data.progress.pembayaran.riwayat.length, 1);
    assert.equal(adminCheck.data.progress.mentor_note, 'Siap menghadapi ujian praktik akhir.');
    assert.equal('parent_pin_hash' in adminCheck.data.progress, false);

    logPass(4, 'Column-Scoped Safety (Admin <-> Instruktur)', [
      'Admin update pembayaran_json tidak menghapus absensi/materi/tugas Instruktur',
      'Instruktur update mentor_note tidak menghapus pembayaran_json Admin',
    ]);

    // ------------------------------------------------------------------
    // 5. Isolasi Privasi Ketat Per Peran (Siswa, Instruktur, Non-Pengampu)
    // ------------------------------------------------------------------
    // Instruktur 2 tidak mengampu sis_01 -> 403
    const ins2Forbidden = await ins2.request('GET', '/api/instructor/students/sis_01/progress');
    assert.equal(ins2Forbidden.status, 403);

    // Instruktur 1 GET -> tidak ada pembayaran & tidak ada parent_pin_hash
    const ins1Get = await ins1.request('GET', '/api/instructor/students/sis_01/progress');
    assert.equal(ins1Get.status, 200);
    assert.equal('pembayaran' in ins1Get.data.progress, false);
    assert.equal('pembayaran_json' in ins1Get.data.progress, false);
    assert.equal('parent_pin_hash' in ins1Get.data.progress, false);

    // Siswa 1 GET /api/progress/me -> 1 Read pertama, tidak ada pembayaran & tidak ada parent_pin_hash
    const sis1Get1 = await sis1.request('GET', '/api/progress/me');
    assert.equal(sis1Get1.status, 200);
    assert.equal(sis1Get1.reads, 1, `Siswa GET pertama harus 1 Read D1, dapat ${sis1Get1.reads}`);
    assert.equal('pembayaran' in sis1Get1.data.progress, false);
    assert.equal('pembayaran_json' in sis1Get1.data.progress, false);
    assert.equal('parent_pin_hash' in sis1Get1.data.progress, false);

    // Siswa 1 reload tanpa perubahan -> 0 Read D1
    const sis1Ver = sis1Get1.data.progress.row_version;
    const sis1Reload = await sis1.request('GET', `/api/progress/me?since_version=${sis1Ver}`);
    assert.equal(sis1Reload.status, 200);
    assert.equal(sis1Reload.data.unchanged, true);
    assert.equal(sis1Reload.reads, 0, `Siswa reload tanpa perubahan harus 0 Read, dapat ${sis1Reload.reads}`);

    logPass(5, 'Isolasi Privasi Ketat Per Peran', [
      'Instruktur non-pengampu ditolak HTTP 403',
      'Siswa & Instruktur tidak menerima pembayaran / parent_pin_hash',
      `Siswa GET pertama = ${sis1Get1.reads} Read -> Reload = ${sis1Reload.reads} Read D1`,
    ]);

    // ------------------------------------------------------------------
    // 6. Efisiensi Kuota Orang Tua (1 Read -> 0 Read Reload -> Update -> 1 Read -> 0 Read Perangkat 2) + Rate Limit
    // ------------------------------------------------------------------
    const setPinRes = await admin.request('POST', '/api/admin/students/sis_01/parent-pin', {
      body: { pin: '246810' },
    });
    assert.equal(setPinRes.status, 200);
    assert.equal(setPinRes.writes, 1);
    assert.equal(setPinRes.data.student_code, 'LBR-sis_01');

    const parentDevice1 = new CookieClient('parent1', BASE_URL);
    const parentDevice2 = new CookieClient('parent2', BASE_URL);

    // Login Orang Tua Perangkat 1
    const pLogin1 = await parentDevice1.request('POST', '/api/parent/login', {
      body: { student_code: 'LBR-sis_01', pin: '246810' },
    });
    assert.equal(pLogin1.status, 200, `Login Orang Tua gagal: ${pLogin1.text}`);

    // Buka progres pertama kali -> 1 Read D1 + memuat pembayaran TANPA parent_pin_hash
    const pGet1 = await parentDevice1.request('GET', '/api/parent/progress');
    assert.equal(pGet1.status, 200);
    assert.equal(pGet1.reads, 1, `Orang Tua buka pertama harus 1 Read D1, dapat ${pGet1.reads}`);
    assert.equal(pGet1.data.source, 'd1');
    assert.equal(pGet1.data.progress.pembayaran.total_biaya, 1500000);
    assert.equal('parent_pin_hash' in pGet1.data.progress, false);

    // Reload tanpa perubahan -> 0 Read D1
    const vBefore = pGet1.data.progress.row_version;
    const pReload = await parentDevice1.request('GET', `/api/parent/progress?since_version=${vBefore}`);
    assert.equal(pReload.status, 200);
    assert.equal(pReload.data.unchanged, true);
    assert.equal(pReload.reads, 0, `Reload Orang Tua tanpa perubahan harus 0 Read, dapat ${pReload.reads}`);

    // Cek endpoint ringan /api/progress/version -> 0 Read D1
    const verCheck = await parentDevice1.request(
      'GET',
      `/api/progress/version?scope=parent&client_version=${vBefore}`
    );
    assert.equal(verCheck.status, 200);
    assert.equal(verCheck.data.unchanged, true);
    assert.equal(verCheck.reads, 0);

    // Admin ubah pembayaran (tambah cicilan) -> naikkan row_version & Edge Version Marker
    const adminPayPut2 = await admin.request('PUT', '/api/admin/students/sis_01/progress', {
      body: {
        pembayaran: {
          total_biaya: 1500000,
          jatuh_tempo: '2027-01-15',
          riwayat: [
            { tanggal: '2026-12-20', nominal: 500000, metode: 'transfer', jenis: 'dp', catatan: 'DP awal' },
            { tanggal: '2026-12-27', nominal: 1000000, metode: 'qris', jenis: 'pelunasan', catatan: 'Lunas' },
          ],
        },
      },
    });
    assert.equal(adminPayPut2.status, 200);
    assert.equal(adminPayPut2.writes, 1);

    // Orang Tua Perangkat 1 buka ulang -> 1 Read D1 (ambil versi baru & hangatkan Edge Cache kamar parent)
    const pGetAfterUpdate = await parentDevice1.request(
      'GET',
      `/api/parent/progress?since_version=${vBefore}`
    );
    assert.equal(pGetAfterUpdate.status, 200);
    assert.equal(pGetAfterUpdate.data.unchanged, false);
    assert.equal(pGetAfterUpdate.data.source, 'd1');
    assert.equal(pGetAfterUpdate.reads, 1, `Buka ulang pasca-ubah harus 1 Read D1, dapat ${pGetAfterUpdate.reads}`);
    assert.equal(pGetAfterUpdate.data.progress.pembayaran.riwayat.length, 2);

    // Orang Tua Perangkat 2 (login baru, tanpa cache lokal) -> 0 Read D1 via Edge Cache kamar parent!
    const pLogin2 = await parentDevice2.request('POST', '/api/parent/login', {
      body: { student_code: 'LBR-sis_01', pin: '246810' },
    });
    assert.equal(pLogin2.status, 200);

    const pDevice2Get = await parentDevice2.request('GET', '/api/parent/progress');
    assert.equal(pDevice2Get.status, 200);
    assert.equal(pDevice2Get.data.source, 'edge_cache');
    assert.equal(pDevice2Get.reads, 0, `Perangkat kedua harus 0 Read via Edge Cache, dapat ${pDevice2Get.reads}`);
    assert.equal(pDevice2Get.data.progress.pembayaran.riwayat.length, 2);

    // Uji rate limit 5x gagal PIN pada sis_02 -> percobaan ke-6 diblokir 429 dengan 0 Read D1
    const rateClient = new CookieClient('ratelimit', BASE_URL);
    for (let i = 1; i <= 5; i += 1) {
      const failRes = await rateClient.request('POST', '/api/parent/login', {
        body: { student_code: 'LBR-sis_02', pin: '999999' },
      });
      assert.ok(failRes.status === 401 || failRes.status === 429);
    }
    const blockedRes = await rateClient.request('POST', '/api/parent/login', {
      body: { student_code: 'LBR-sis_02', pin: '999999' },
    });
    assert.equal(blockedRes.status, 429, `Percobaan ke-6 harus 429, dapat ${blockedRes.status}`);
    assert.equal(blockedRes.reads, 0, 'Saat diblokir rate limit harus 0 Read D1');
    assert.equal(blockedRes.writes, 0, 'Rate limit Edge Cache harus 0 Write D1');

    // Logout Orang Tua
    const pLogout = await parentDevice1.request('POST', '/api/parent/logout', { body: {} });
    assert.equal(pLogout.status, 200);
    const pAfterLogout = await parentDevice1.request('GET', '/api/parent/progress');
    assert.equal(pAfterLogout.status, 401);

    logPass(6, 'Efisiensi Kuota Orang Tua, Edge Cache Perangkat ke-2 & Rate Limit PIN', [
      `Buka pertama: ${pGet1.reads} Read -> Reload: ${pReload.reads} Read -> Pasca-ubah: ${pGetAfterUpdate.reads} Read`,
      `Perangkat keluarga ke-2: ${pDevice2Get.reads} Read (source=${pDevice2Get.data.source})`,
      `Rate limit 5x PIN gagal: HTTP ${blockedRes.status} (${blockedRes.reads} Read, ${blockedRes.writes} Write D1)`,
    ]);

    console.log('\n==============================================================');
    console.log('SEMUA 6/6 SKENARIO VERIFIKASI KPI & PROGRES SISWA: 100% PASS!');
    console.log('==============================================================');
  } finally {
    await killProcessTree(serverChild);
  }
}

runSuite().catch((err) => {
  console.error('\n[FAIL] Verifikasi KPI & Progres Siswa gagal:');
  console.error(err);
  process.exit(1);
});
