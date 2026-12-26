---
phase: 2
plan: 2
wave: 1
depends_on: []
files_modified:
  - functions/_lib/crypto.js
  - functions/_lib/jwt.js
  - functions/_lib/auth.js
  - functions/_lib/d1Metrics.js
  - functions/_lib/edgeVersion.js
  - functions/api/auth/login.js
  - functions/api/auth/me.js
  - functions/api/auth/logout.js
  - functions/api/version.js
autonomous: true

must_haves:
  truths:
    - "Password hashing memakai PBKDF2-SHA256 + random salt (100.000 iterasi, kompatibel native Cloudflare Workers Web Crypto API)"
    - "Kolom contact_encrypted memakai AES-GCM-256 dengan key dari env, dan contact_blind_index memakai HMAC-SHA256 untuk pencarian eksak"
    - "Sesi bersifat STATELESS via signed JWT di cookie HttpOnly; SameSite=Lax (+ Secure di HTTPS) sehingga verifikasi login & RBAC antarhalaman = 0 Read D1"
    - "Endpoint GET /api/version membaca Penanda Versi dari Cloudflare Edge Cache (0 Read D1) berdasarkan user_id dari JWT terverifikasi"
    - "Seluruh helper & endpoint menyertakan header diagnostic X-D1-Reads dan X-D1-Writes untuk audit kuota"
  artifacts:
    - "functions/_lib/crypto.js"
    - "functions/_lib/jwt.js"
    - "functions/_lib/auth.js"
    - "functions/_lib/d1Metrics.js"
    - "functions/_lib/edgeVersion.js"
    - "functions/api/auth/login.js"
    - "functions/api/auth/me.js"
    - "functions/api/auth/logout.js"
    - "functions/api/version.js"
---

# Plan 2.2: Keamanan Auth Stateless, Enkripsi Web Crypto, & Penanda Versi Cloudflare Edge

<objective>
Membangun lapisan keamanan inti Cloudflare Pages Functions (Web Crypto API native: PBKDF2-SHA256, AES-GCM-256, HMAC-SHA256, HS256 JWT), autentikasi stateless 0-Read D1 via cookie `HttpOnly`, wrapper metrik baca/tulis D1, serta mesin **Penanda Versi Cloudflare Edge (Opsi B)** untuk mekanisme reload 0-Read D1.

Purpose: Memastikan seluruh endpoint portal yang dibangun di Wave 2 memiliki pondasi RBAC, isolasi `user_id` sisi server, enkripsi kontak, dan invalidasi versi Edge yang konsisten dan terukur.
Output: Modul `functions/_lib/*` dan endpoint `/api/auth/*` + `/api/version`.
</objective>

<context>
Load for context:
- `.gsd/SPEC.md` (Bagian 4 & 5)
- `.gsd/ARCHITECTURE.md`
</context>

<tasks>

<task type="auto">
  <name>Task 1: Modul Kriptografi Web Crypto, Stateless JWT, RBAC Guard, & D1 Metrics</name>
  <files>
    functions/_lib/crypto.js
    functions/_lib/jwt.js
    functions/_lib/auth.js
    functions/_lib/d1Metrics.js
  </files>
  <action>
    Implementasikan 4 utilitas murni berbasis Web Crypto API (zero Node-only dependency agar 100% native Cloudflare Workers):
    1. `functions/_lib/crypto.js`:
       - `hashPassword(password)`: PBKDF2-SHA256, **100.000 iterasi** (batas maksimum native Cloudflare Workers Web Crypto API), 16-byte random salt (`crypto.getRandomValues`), 32-byte derived key, return `pbkdf2_sha256$100000$<salt_b64>$<hash_b64>`.
       - `verifyPassword(password, storedHash)`: parse iterasi/salt/hash, turunkan key dengan PBKDF2-SHA256, lakukan constant-time byte comparison.
       - `encryptContact(plaintext, keyB64)`: AES-GCM-256 dengan 12-byte random IV, return `v1$<iv_b64>$<ciphertext_b64>` (return `null` jika plaintext kosong).
       - `decryptContact(encoded, keyB64)`: dekripsi AES-GCM-256 kembali ke plaintext.
       - `computeBlindIndex(value, hmacKeyB64)`: normalisasi nilai kontak (`trim().toLowerCase()`, dan untuk nomor telepon normalisasi awalan `08`/`+62` → `628` tanpa spasi/strip) lalu HMAC-SHA256 output hex lowercase.
    2. `functions/_lib/jwt.js`:
       - `signJwt(payload, secret, ttlSeconds)`: HS256 JWT (base64url header.payload.signature via `crypto.subtle` HMAC-SHA256).
       - `verifyJwt(token, secret)`: validasi format, signature constant-time, dan `exp > now`.
       - `buildSessionCookie(token, { isSecure, isLabComputer, maxAgeSeconds })`: selalu set `HttpOnly; Path=/; SameSite=Lax`, tambahkan `; Secure` bila `isSecure`, dan hilangkan `Max-Age` bila `isLabComputer === true` (session-only cookie).
       - `buildClearSessionCookie({ isSecure })`: set `lpk_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`.
    3. `functions/_lib/auth.js`:
       - `requireAuth(request, env, allowedRoles = [])`: baca cookie `lpk_session`, panggil `verifyJwt` (**0 Read D1**). Jika tidak ada/invalid → throw/return `401`. Jika `allowedRoles.length > 0 && !allowedRoles.includes(payload.role)` → `403`. Kembalikan `{ userId: payload.sub, role: payload.role, displayName: payload.name, loginId: payload.login_id, lab: Boolean(payload.lab) }`.
       - `jsonResponse(data, { status = 200, headers = {}, d1Metrics = null })`: helper response JSON standar dengan header `Cache-Control: no-store` untuk data privat dan `X-D1-Reads` / `X-D1-Writes` dari `d1Metrics`.
    4. `functions/_lib/d1Metrics.js`:
       - `createD1Tracker(db)`: membungkus panggilan D1 (`first`, `all`, `run`, `batch`) untuk menghitung `reads` (jumlah baris/query dibaca) dan `writes` (jumlah baris/query ditulis) dari `result.meta?.rows_read` / `result.meta?.rows_written` agar setiap respons API melaporkan header `X-D1-Reads` dan `X-D1-Writes` secara akurat.

    AVOID: Menggunakan `bcryptjs`, `jsonwebtoken`, atau `node:crypto` yang tidak kompatibel native di Cloudflare Workers runtime, dan DILARANG memakai PBKDF2 > 100.000 iterasi karena Web Crypto Cloudflare Workers menolak iterasi di atas 100.000.
  </action>
  <verify>
    node -e "import('./functions/_lib/crypto.js').then(async c => { const h = await c.hashPassword('Rahasia123!'); if (!(await c.verifyPassword('Rahasia123!', h))) process.exit(1); if (await c.verifyPassword('Salah!', h)) process.exit(1); const k = Buffer.alloc(32, 7).toString('base64'); const enc = await c.encryptContact('0856-34-93-0-93', k); if (enc.includes('0856')) process.exit(1); const dec = await c.decryptContact(enc, k); if (dec !== '0856-34-93-0-93') process.exit(1); const b1 = await c.computeBlindIndex('0856-34-93-0-93', k); const b2 = await c.computeBlindIndex('+628563493093', k); if (b1 !== b2) process.exit(1); console.log('CRYPTO_OK'); })"
  </verify>
  <done>
    Uji unit inline membuktikan PBKDF2 verify lulus untuk password benar & gagal untuk password salah, AES-GCM mengenkripsi tanpa membocorkan plaintext dan mendekripsi akurat, serta blind index menormalisasi `0856...` dan `+62856...` ke hash yang identik.
  </done>
</task>

<task type="auto">
  <name>Task 2: Endpoint Auth Stateless (/api/auth/login, /api/auth/me, /api/auth/logout)</name>
  <files>
    functions/api/auth/login.js
    functions/api/auth/me.js
    functions/api/auth/logout.js
  </files>
  <action>
    Implementasikan 3 endpoint autentikasi di Cloudflare Pages Functions:
    1. `functions/api/auth/login.js` (`onRequestPost`):
       - Terima JSON `{ login_id, password, shared_computer }`. Validasi input tidak kosong.
       - Query 1 baris dari `users` menggunakan indeks unik `idx_users_login_id`:
         `SELECT id, login_id, role, display_name, password_hash, is_active FROM users WHERE login_id = ? LIMIT 1` (tepat **1 Read D1**).
       - Tolak (`401`) jika user tidak ditemukan, `is_active !== 1`, atau `verifyPassword` gagal (pesan error generik agar tidak membocorkan eksistensi akun).
       - Terbitkan HS256 JWT (`sub: user.id`, `role: user.role`, `name: user.display_name`, `login_id: user.login_id`, `lab: Boolean(shared_computer)`), TTL 12 jam jika `shared_computer=true` atau 7 hari jika `false`.
       - Set cookie `HttpOnly` via `Set-Cookie`, kembalikan `200` dengan `{ user: { id, login_id, role, display_name, lab } }` + header `X-D1-Reads: 1`, `X-D1-Writes: 0`.
       - DILARANG menulis kolom `last_active` atau log login ke D1 (0 Write saat login!).
    2. `functions/api/auth/me.js` (`onRequestGet`):
       - Panggil `requireAuth(request, env)` saja (**0 Read D1**).
       - Kembalikan `200` `{ user }` + `X-D1-Reads: 0`, `X-D1-Writes: 0`.
    3. `functions/api/auth/logout.js` (`onRequestPost`):
       - Hapus cookie `lpk_session` (`Max-Age=0`), kembalikan `200` `{ ok: true }` + `X-D1-Reads: 0`, `X-D1-Writes: 0`.

    AVOID: Melakukan query D1 di `/api/auth/me` atau mencatat waktu login ke tabel `users` karena melanggar aturan 0-Read session & Zero Background Activity.
  </action>
  <verify>
    node -e "import('./functions/_lib/jwt.js').then(async j => { const t = await j.signJwt({ sub: 'u1', role: 'siswa', name: 'Budi', login_id: 'budi', lab: false }, 'test-secret-key-32-chars-minimum!', 3600); const p = await j.verifyJwt(t, 'test-secret-key-32-chars-minimum!'); if (p.sub !== 'u1' || p.role !== 'siswa') process.exit(1); const bad = await j.verifyJwt(t, 'wrong-secret'); if (bad !== null) process.exit(1); console.log('JWT_OK'); })"
  </verify>
  <done>
    JWT sign/verify lulus untuk secret benar & menolak secret salah, serta ketiga endpoint auth (`/login`, `/me`, `/logout`) siap dengan 0-Read pada `/me` & `/logout` dan 0-Write pada `/login`.
  </done>
</task>

<task type="auto">
  <name>Task 3: Mesin Penanda Versi Cloudflare Edge (Opsi B) & Endpoint GET /api/version</name>
  <files>
    functions/_lib/edgeVersion.js
    functions/api/version.js
  </files>
  <action>
    Implementasikan mekanisme Penanda Versi ringan di Cloudflare Edge Cache:
    1. `functions/_lib/edgeVersion.js`:
       - Gunakan `caches.default` dengan synthetic key URL: `https://edge-version.lpklibra.internal/v1/${scopeType}/${encodeURIComponent(scopeId)}`.
       - Sertakan fallback in-memory `globalThis.__LPK_EDGE_VERSION_FALLBACK__` (Map) agar di lingkungan local `wrangler pages dev` (di mana `caches.default` terkadang no-op di simulator) perilaku read/bump penanda versi tetap bekerja deterministik dan identik dengan produksi Cloudflare Edge.
       - `getEdgeVersion(scopeType, scopeId)`:
         - Cek `caches.default.match(key)` (atau fallback Map di local dev).
         - Kembalikan `{ version: number | null, updated_at: string | null, source: 'edge_cache' | 'miss' }` (**0 Read D1**).
       - `setEdgeVersion(scopeType, scopeId, version)`:
         - Simpan JSON `{ version, updated_at: new Date().toISOString() }` dengan `Cache-Control: public, max-age=31536000` ke `caches.default.put(key, response)` dan update fallback Map.
       - `bumpEdgeVersion(scopeType, scopeId, minVersion = 1)`:
         - Baca versi saat ini di Edge, hitung `nextVersion = Math.max((current ?? 0) + 1, minVersion)`, panggil `setEdgeVersion`, kembalikan `nextVersion`.
    2. `functions/api/version.js` (`onRequestGet`):
       - Verifikasi sesi lewat `requireAuth(request, env, ['siswa', 'instruktur', 'admin'])` (**0 Read D1**).
       - Tentukan scope secara ketat dari JWT (BUKAN dari query param client!):
         - `siswa` → `scopeType = 'student'`, `scopeId = auth.userId`
         - `instruktur` → `scopeType = 'instructor'`, `scopeId = auth.userId`
         - `admin` → `scopeType = 'admin'`, `scopeId = 'global'`
       - Baca `getEdgeVersion(scopeType, scopeId)`.
       - Kembalikan `200` `{ scope: `${scopeType}:${scopeId}`, version, updated_at, source }` dengan `Cache-Control: no-store`, `X-D1-Reads: 0`, `X-D1-Writes: 0`.

    AVOID: Membaca D1 di dalam `GET /api/version` atau menerima parameter `?student_id=` dari client, karena akan melanggar 0-Read saat reload dan membuka celah enumerasi antar-pengguna.
  </action>
  <verify>
    node -e "import('./functions/_lib/edgeVersion.js').then(async e => { const v0 = await e.getEdgeVersion('student', 'sis_01'); if (v0.version !== null) process.exit(1); const v1 = await e.bumpEdgeVersion('student', 'sis_01', 1); const r1 = await e.getEdgeVersion('student', 'sis_01'); if (v1 !== 1 || r1.version !== 1) process.exit(1); const v2 = await e.bumpEdgeVersion('student', 'sis_01', 2); if (v2 !== 2) process.exit(1); console.log('EDGE_VERSION_OK'); })"
  </verify>
  <done>
    `edgeVersion.js` lulus uji miss → bump → hit secara deterministik tanpa menyentuh D1, dan `GET /api/version` terkunci ke `auth.userId` dari JWT dengan `X-D1-Reads: 0`.
  </done>
</task>

</tasks>

<verification>
After all tasks, verify:
- [ ] Uji unit `crypto.js`, `jwt.js`, dan `edgeVersion.js` lulus 100%
- [ ] Tidak ada import library Node-only (`node:crypto`, `fs`, `bcryptjs`) di dalam folder `functions/`
- [ ] `GET /api/auth/me` dan `GET /api/version` tidak mengakses `env.DB` sama sekali
</verification>

<success_criteria>
- [ ] Semua 3 task terverifikasi
- [ ] Lapisan keamanan stateless + enkripsi AES-GCM/HMAC + Edge Version Marker siap dipakai Wave 2
</success_criteria>
