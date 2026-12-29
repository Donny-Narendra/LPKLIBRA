#!/usr/bin/env node
/**
 * LPK Libra v2 — Suite Verifikasi E2E Pengaturan Situs (Branding, Favicon, & Kop PDF E-Sertifikat)
 *
 * Menguji secara empiris terhadap `wrangler pages dev` + local Cloudflare D1:
 *   1. Audit Skema D1: TEPAT 8 tabel inti & 7 indeks esensial (0 tabel/kolom/indeks baru).
 *   2. Endpoint signature branding (`POST /api/admin/cloudinary-signature` dengan `purpose: "branding"`):
 *      - Non-admin ditolak HTTP 403, tanpa sesi ditolak HTTP 401.
 *      - Admin mendapat HTTP 200 dengan 0 Read, 0 Write D1 + parameter branding valid.
 *   3. Validasi keamanan `PUT /api/admin/branding`:
 *      - URL berbahaya (`data:`, `javascript:`, host asing, `http://`) ditolak HTTP 400 (0 Read, 0 Write D1).
 *   4. Simpan & publikasi branding valid:
 *      - Berhasil menyimpan nama lembaga, tagline, logo, favicon (`unchanged: false`).
 *      - Simpan ulang payload identik -> `unchanged: true`, 0 Write D1.
 *      - Record `site-branding` TIDAK bocor ke blog, promo, paket_harga, testimoni, mitra_sekolah, atau marketplace.
 *   5. Rute `GET /favicon.ico` & `HEAD /favicon.ico` = 0 Read D1 (`X-D1-Reads: 0`) tanpa HTTP 500;
 *      HTML halaman publik `/` memuat `<link rel="icon">` & JSON-LD `EducationalOrganization` terbaru (0 Read D1).
 *   6. Helper `buildCertificateLogoUrl` menghasilkan `c_limit,w_600,h_300,f_png,q_auto:best`,
 *      dan `buildCertificatePdf` menghasilkan PDF valid (`%PDF-`) baik dengan logo PNG maupun fallback inisial (0 Read D1).
 */

import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  buildCertificateLogoUrl,
  buildFaviconUrl,
  buildLogoUrl,
  getSiteBranding,
} from '../src/lib/branding.js';
import { buildCertificatePdf } from '../src/lib/certificatePdf.js';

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

const TEST_ADMIN = {
  login_id: 'admin@lpklibra.com',
  password: 'LibraAdminDev!2026',
};

const TEST_STUDENT = {
  login_id: 'andi@siswa.lpklibra.com',
  password: 'LibraSiswa!2026',
};

// PNG 1x1 transparan valid (67 byte) untuk pengujian integrasi PDF tanpa ketergantungan jaringan eksternal
const TINY_VALID_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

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
    shell: spec.shell,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let logs = '';
  child.stdout?.on('data', (chunk) => {
    logs += chunk.toString();
  });
  child.stderr?.on('data', (chunk) => {
    logs += chunk.toString();
  });

  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`wrangler pages dev berhenti prematur (exit ${child.exitCode}):\n${logs}`);
    }
    if (await isServerAlive()) {
      return child;
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  child.kill();
  throw new Error(`Timeout menunggu server wrangler pages dev di ${BASE_URL}:\n${logs}`);
}

function stopTempServer(child) {
  if (!child || child.exitCode !== null) return;
  try {
    if (process.platform === 'win32' && child.pid) {
      spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      child.kill('SIGTERM');
    }
  } catch {
    // Abaikan error terminasi proses
  }
}

async function apiRequest(urlPath, { method = 'GET', body, cookie = '' } = {}) {
  const headers = { Accept: 'application/json' };
  if (cookie) headers.Cookie = cookie;
  let serialized;
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    serialized = JSON.stringify(body);
  }
  const res = await fetch(`${BASE_URL}${urlPath}`, {
    method,
    headers,
    body: serialized,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  const setCookie = res.headers.get('set-cookie') || '';
  const cookiePair = setCookie ? setCookie.split(';')[0] : '';
  return {
    status: res.status,
    json,
    text,
    headers: res.headers,
    cookiePair,
    reads: Number(res.headers.get('x-d1-reads') ?? -1),
    writes: Number(res.headers.get('x-d1-writes') ?? -1),
  };
}

async function loginAs(creds) {
  const res = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: { login_id: creds.login_id, password: creds.password, shared_computer: false },
  });
  assert.equal(res.status, 200, `Login gagal untuk ${creds.login_id}: ${res.text}`);
  assert.ok(res.cookiePair, `Cookie sesi tidak diterima untuk ${creds.login_id}`);
  return res.cookiePair;
}

async function main() {
  let serverChild = null;
  let passed = 0;

  function step(label) {
    passed += 1;
    console.log(`  [PASS ${passed}] ${label}`);
  }

  try {
    console.log('=== Verifikasi E2E: Pengaturan Situs, Favicon Otomatis & Kop PDF E-Sertifikat ===');

    // -------------------------------------------------------------------------
    // 1. Audit Skema D1: TEPAT 8 tabel inti & 7 indeks esensial
    // -------------------------------------------------------------------------
    const tableRows = runD1Json(
      `SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name != 'd1_migrations' ORDER BY name`
    );
    const tableNames = tableRows.map((r) => r.name);
    assert.deepEqual(
      tableNames,
      EXPECTED_TABLES,
      `Jumlah/nama tabel D1 berubah! Ditemukan: ${JSON.stringify(tableNames)}`
    );

    const indexRows = runD1Json(
      `SELECT name FROM sqlite_master WHERE type='index' AND name LIKE 'idx_%' ORDER BY name`
    );
    const indexNames = indexRows.map((r) => r.name);
    assert.deepEqual(
      indexNames,
      EXPECTED_INDEXES,
      `Jumlah/nama indeks D1 berubah! Ditemukan: ${JSON.stringify(indexNames)}`
    );
    step('Audit skema D1 tetap TEPAT 8 tabel inti dan 7 indeks esensial (0 tabel/indeks baru)');

    // Jalankan server lokal sementara bila belum aktif
    if (!(await isServerAlive())) {
      serverChild = await startTempServer();
    }

    const adminCookie = await loginAs(TEST_ADMIN);
    const studentCookie = await loginAs(TEST_STUDENT);

    // -------------------------------------------------------------------------
    // 2. Endpoint Signature Cloudinary Branding (0 Read, 0 Write D1)
    // -------------------------------------------------------------------------
    const sigNoAuth = await apiRequest('/api/admin/cloudinary-signature', {
      method: 'POST',
      body: { purpose: 'branding' },
    });
    assert.equal(sigNoAuth.status, 401, 'Signature tanpa login wajib HTTP 401');

    const sigStudent = await apiRequest('/api/admin/cloudinary-signature', {
      method: 'POST',
      cookie: studentCookie,
      body: { purpose: 'branding' },
    });
    assert.equal(sigStudent.status, 403, 'Signature untuk non-admin wajib HTTP 403');
    assert.equal(sigStudent.reads, 0, 'Signature non-admin wajib 0 Read D1');
    assert.equal(sigStudent.writes, 0, 'Signature non-admin wajib 0 Write D1');

    const sigAdmin = await apiRequest('/api/admin/cloudinary-signature', {
      method: 'POST',
      cookie: adminCookie,
      body: { purpose: 'branding' },
    });
    assert.equal(
      sigAdmin.status,
      200,
      `Signature branding untuk Admin wajib HTTP 200 (dapat ${sigAdmin.status}: ${sigAdmin.text})`
    );
    assert.equal(sigAdmin.reads, 0, 'Signature branding wajib 0 Read D1');
    assert.equal(sigAdmin.writes, 0, 'Signature branding wajib 0 Write D1');
    assert.equal(sigAdmin.json.purpose, 'branding');
    assert.equal(sigAdmin.json.folder, 'lpklibra/branding');
    assert.equal(sigAdmin.json.allowed_formats, 'png,webp,jpg,jpeg,avif');
    assert.equal(sigAdmin.json.transformation, 'c_limit,w_512,h_512,q_auto:best');
    assert.match(sigAdmin.json.signature, /^[0-9a-f]{40}$/, 'Tanda tangan SHA-1 wajib 40 hex');
    step('Signature Cloudinary preset branding = HTTP 200 (0 Read, 0 Write D1; non-admin HTTP 403)');

    // -------------------------------------------------------------------------
    // 3. Validasi URL Berbahaya pada PUT /api/admin/branding (HTTP 400, 0 Write)
    // -------------------------------------------------------------------------
    const maliciousCases = [
      {
        label: 'data: URI pada logo_url',
        payload: {
          site_name: 'LPK Libra Ngawi',
          tagline: 'Uji Keamanan',
          logo_url: `data:image/png;base64,${TINY_VALID_PNG_BASE64}`,
          favicon_url: '',
          use_logo_as_favicon: true,
        },
      },
      {
        label: 'javascript: URI pada favicon_url',
        payload: {
          site_name: 'LPK Libra Ngawi',
          tagline: 'Uji Keamanan',
          logo_url: '',
          favicon_url: 'javascript:alert(1)',
          use_logo_as_favicon: true,
        },
      },
      {
        label: 'Host asing pada logo_url',
        payload: {
          site_name: 'LPK Libra Ngawi',
          tagline: 'Uji Keamanan',
          logo_url: 'https://evil.example.com/logo.png',
          favicon_url: '',
          use_logo_as_favicon: true,
        },
      },
      {
        label: 'Protokol http:// tidak aman pada favicon_url',
        payload: {
          site_name: 'LPK Libra Ngawi',
          tagline: 'Uji Keamanan',
          logo_url: '',
          favicon_url: 'http://res.cloudinary.com/demo/image/upload/v1/fav.png',
          use_logo_as_favicon: true,
        },
      },
    ];

    for (const tc of maliciousCases) {
      const badRes = await apiRequest('/api/admin/branding', {
        method: 'PUT',
        cookie: adminCookie,
        body: tc.payload,
      });
      assert.equal(badRes.status, 400, `Kasus "${tc.label}" wajib ditolak HTTP 400`);
      assert.equal(badRes.reads, 0, `Kasus "${tc.label}" wajib 0 Read D1`);
      assert.equal(badRes.writes, 0, `Kasus "${tc.label}" wajib 0 Write D1`);
    }
    step('URL berbahaya (data:, javascript:, host asing, http://) ditolak HTTP 400 (0 Read, 0 Write D1)');

    // -------------------------------------------------------------------------
    // 4. Simpan & Publikasikan Branding Valid + Patch-Only (0 Write) + Anti-Bocor
    // -------------------------------------------------------------------------
    const testBrandingPayload = {
      site_name: 'LPK Libra Ngawi Resmi',
      tagline: 'Perkantoran, Bisnis & Robotika • Est. 2007',
      logo_url: 'https://res.cloudinary.com/demo/image/upload/v1700000000/lpklibra/branding/logo-uji.png',
      favicon_url: 'https://res.cloudinary.com/demo/image/upload/v1700000000/lpklibra/branding/fav-uji.png',
      use_logo_as_favicon: true,
    };

    const saveRes = await apiRequest('/api/admin/branding', {
      method: 'PUT',
      cookie: adminCookie,
      body: testBrandingPayload,
    });
    assert.equal(saveRes.status, 200, `Simpan branding valid gagal: ${saveRes.text}`);
    assert.equal(saveRes.json.unchanged, false);
    assert.equal(saveRes.json.branding.siteName, testBrandingPayload.site_name);
    assert.equal(saveRes.json.branding.logoUrl, testBrandingPayload.logo_url);
    assert.equal(saveRes.json.branding.faviconUrl, testBrandingPayload.favicon_url);
    assert.ok(saveRes.json.publish_version >= 1, 'publish_version wajib meningkat');

    // Simpan ulang identik -> wajib 0 Write D1
    const repeatRes = await apiRequest('/api/admin/branding', {
      method: 'PUT',
      cookie: adminCookie,
      body: testBrandingPayload,
    });
    assert.equal(repeatRes.status, 200);
    assert.equal(repeatRes.json.unchanged, true, 'Simpan ulang identik wajib unchanged: true');
    assert.equal(repeatRes.writes, 0, 'Simpan ulang identik wajib 0 Write D1');

    // Cek GET /api/public/content -> 0 Read D1 & tidak bocor ke bucket konten mana pun
    const pubRes = await apiRequest('/api/public/content');
    assert.equal(pubRes.status, 200);
    assert.equal(pubRes.reads, 0, 'GET /api/public/content wajib 0 Read D1');
    assert.equal(pubRes.writes, 0, 'GET /api/public/content wajib 0 Write D1');
    assert.equal(pubRes.json.branding?.slug, 'site-branding');

    for (const [bucketName, rows] of Object.entries(pubRes.json.items || {})) {
      const leaked = (rows || []).some((row) => row?.slug === 'site-branding');
      assert.equal(leaked, false, `Record site-branding bocor ke bucket publik "${bucketName}"!`);
    }

    // Cek GET /api/admin/contents tidak membocorkan site-branding ke CMS konten
    const cmsRes = await apiRequest('/api/admin/contents?content_type=testimoni', {
      cookie: adminCookie,
    });
    assert.equal(cmsRes.status, 200);
    const leakedCms = (cmsRes.json?.items || []).some((row) => row?.slug === 'site-branding');
    assert.equal(leakedCms, false, 'Record site-branding tidak boleh muncul di CMS konten publik');

    step('Simpan branding valid, patch-only 0 Write saat identik, & 0 kebocoran ke semua bucket publik/CMS');

    // -------------------------------------------------------------------------
    // 5. Rute /favicon.ico (0 Read D1) & Suntikan HTML/JSON-LD Middleware (0 Read D1)
    // -------------------------------------------------------------------------
    const favGet = await fetch(`${BASE_URL}/favicon.ico`, { method: 'GET' });
    assert.notEqual(favGet.status, 500, 'GET /favicon.ico tidak boleh menghasilkan HTTP 500');
    assert.equal(favGet.headers.get('x-d1-reads'), '0', 'GET /favicon.ico wajib X-D1-Reads: 0');
    assert.equal(favGet.headers.get('x-d1-writes'), '0', 'GET /favicon.ico wajib X-D1-Writes: 0');

    const favHead = await fetch(`${BASE_URL}/favicon.ico`, { method: 'HEAD' });
    assert.notEqual(favHead.status, 500, 'HEAD /favicon.ico tidak boleh menghasilkan HTTP 500');
    assert.equal(favHead.headers.get('x-d1-reads'), '0', 'HEAD /favicon.ico wajib X-D1-Reads: 0');

    const homeHtmlRes = await fetch(`${BASE_URL}/`, {
      method: 'GET',
      headers: { Accept: 'text/html' },
    });
    assert.equal(homeHtmlRes.status, 200);
    assert.equal(homeHtmlRes.headers.get('x-d1-reads'), '0', 'GET / HTML wajib X-D1-Reads: 0');
    assert.equal(homeHtmlRes.headers.get('x-d1-writes'), '0', 'GET / HTML wajib X-D1-Writes: 0');
    const homeHtml = await homeHtmlRes.text();

    const expectedIcon48 = buildFaviconUrl(testBrandingPayload.favicon_url, 48, 'png');
    const expectedIcon192 = buildFaviconUrl(testBrandingPayload.favicon_url, 192, 'png');
    const expectedApple180 = buildFaviconUrl(testBrandingPayload.favicon_url, 180, 'png');

    assert.ok(homeHtml.includes(expectedIcon48), 'HTML / wajib memuat <link rel="icon" 48x48>');
    assert.ok(homeHtml.includes(expectedIcon192), 'HTML / wajib memuat <link rel="icon" 192x192>');
    assert.ok(homeHtml.includes(expectedApple180), 'HTML / wajib memuat <link rel="apple-touch-icon" 180x180>');
    assert.ok(
      homeHtml.includes('<link rel="shortcut icon" href="/favicon.ico" />'),
      'HTML / wajib memuat <link rel="shortcut icon" href="/favicon.ico" />'
    );

    const ldMatch = homeHtml.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    assert.ok(ldMatch, 'HTML / wajib memuat script JSON-LD');
    const jsonLd = JSON.parse(ldMatch[1]);
    const orgNode = (jsonLd['@graph'] || []).find(
      (n) => Array.isArray(n['@type']) && n['@type'].includes('EducationalOrganization')
    );
    assert.ok(orgNode, 'JSON-LD wajib memuat EducationalOrganization');
    assert.equal(orgNode.name, testBrandingPayload.site_name, 'JSON-LD name wajib sinkron');
    assert.equal(
      orgNode.logo,
      buildLogoUrl(testBrandingPayload.logo_url, 256),
      'JSON-LD logo wajib sinkron'
    );

    step('Rute /favicon.ico (0 Read D1) & HTML publik menyuntikkan <link rel="icon"> + JSON-LD terbaru');

    // -------------------------------------------------------------------------
    // 6. Helper Transformasi URL & Generator PDF E-Sertifikat (Logo + Fallback)
    // -------------------------------------------------------------------------
    const sampleRawCloud =
      'https://res.cloudinary.com/demo/image/upload/c_limit,w_512,h_512,q_auto:best/v1700000000/lpklibra/branding/logo-uji.png';
    const certLogoUrl = buildCertificateLogoUrl(sampleRawCloud);
    assert.equal(
      certLogoUrl,
      'https://res.cloudinary.com/demo/image/upload/c_limit,w_600,h_300,f_png,q_auto:best/v1700000000/lpklibra/branding/logo-uji.png',
      'buildCertificateLogoUrl wajib menghasilkan c_limit,w_600,h_300,f_png,q_auto:best tanpa menumpuk transformasi'
    );
    assert.equal(
      buildCertificateLogoUrl('/images/logo-lokal.png'),
      '/images/logo-lokal.png',
      'URL lokal /images/... wajib dikembalikan apa adanya'
    );
    assert.equal(
      buildFaviconUrl(sampleRawCloud, 48, 'ico'),
      'https://res.cloudinary.com/demo/image/upload/c_pad,b_transparent,w_48,h_48,f_ico/v1700000000/lpklibra/branding/logo-uji.png'
    );

    const sampleCert = {
      cert_number: 'LBR-2026-9999',
      graduate_name: 'Budi Santoso',
      status: 'valid',
      issued_at: '2026-06-15T00:00:00.000Z',
      program_snapshot_json: JSON.stringify({
        program_name: 'Perkantoran Modern & Aplikasi Bisnis',
        batch_code: 'BATCH-2026-01',
        track_code: 'perkantoran',
        attendance_pct: 96,
        modules: [
          { title: 'Microsoft Word & Tata Naskah', score: 92 },
          { title: 'Microsoft Excel & Formula Laporan', score: 95 },
        ],
      }),
    };

    const pngBytes = Uint8Array.from(Buffer.from(TINY_VALID_PNG_BASE64, 'base64'));
    const pdfWithLogo = await buildCertificatePdf(sampleCert, {
      branding: getSiteBranding(pubRes.json),
      fetchImpl: async () => ({
        ok: true,
        arrayBuffer: async () =>
          pngBytes.buffer.slice(pngBytes.byteOffset, pngBytes.byteOffset + pngBytes.byteLength),
      }),
    });
    assert.equal(pdfWithLogo.logoRendered, true, 'PDF dengan logo PNG valid wajib merender logo');
    assert.equal(pdfWithLogo.usedFallbackBadge, false);
    const pdfBytesWithLogo = new Uint8Array(pdfWithLogo.doc.output('arraybuffer'));
    assert.equal(
      Buffer.from(pdfBytesWithLogo.slice(0, 5)).toString('ascii'),
      '%PDF-',
      'Output PDF dengan logo wajib berheader %PDF-'
    );

    const pdfWithFallback = await buildCertificatePdf(sampleCert, {
      branding: {
        siteName: 'LPK Libra Ngawi',
        tagline: 'Perkantoran, Bisnis & Robotika • Est. 2007',
        logoUrl: sampleRawCloud,
      },
      fetchImpl: async () => {
        throw new Error('Simulated offline network failure');
      },
    });
    assert.equal(pdfWithFallback.logoRendered, false);
    assert.equal(
      pdfWithFallback.usedFallbackBadge,
      true,
      'PDF saat logo gagal muat wajib fallback ke lencana vektor inisial tanpa error'
    );
    const pdfBytesFallback = new Uint8Array(pdfWithFallback.doc.output('arraybuffer'));
    assert.equal(
      Buffer.from(pdfBytesFallback.slice(0, 5)).toString('ascii'),
      '%PDF-',
      'Output PDF fallback wajib berheader %PDF-'
    );

    step('buildCertificateLogoUrl (f_png) & generator PDF E-Sertifikat valid untuk mode Logo dan Fallback (0 Read D1)');

    // -------------------------------------------------------------------------
    // Cleanup: kembalikan branding ke default bersih agar tidak mengganggu suite lain
    // -------------------------------------------------------------------------
    const resetRes = await apiRequest('/api/admin/branding', {
      method: 'PUT',
      cookie: adminCookie,
      body: {
        site_name: 'LPK Libra Ngawi',
        tagline: 'Perkantoran, Bisnis & Robotika • Est. 2007',
        logo_url: '',
        favicon_url: '',
        use_logo_as_favicon: true,
      },
    });
    assert.equal(resetRes.status, 200, 'Cleanup reset branding ke default gagal');
    step('Cleanup branding kembali ke default bersih berhasil');

    console.log(`\nSEMUA ${passed} PEMERIKSAAN BRANDING & PDF E-SERTIFIKAT LULUS 100%!`);
  } finally {
    stopTempServer(serverChild);
  }
}

main().catch((err) => {
  console.error('\n[GAGAL] Verifikasi branding:', err);
  process.exit(1);
});
