/**
 * Wrapper fetch standar untuk Portal Akademik LPK Libra.
 * - Mengirim cookie HttpOnly secara otomatis (`credentials: 'include'`).
 * - Mem-parse JSON secara aman.
 * - Mengekstrak header diagnostic `x-d1-reads` dan `x-d1-writes` untuk badge kuota.
 */

function parseMetricHeader(headers, name) {
  if (!headers || typeof headers.get !== 'function') {
    return null;
  }
  const raw = headers.get(name);
  if (raw === null || raw === '') {
    return null;
  }
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

export async function portalRequest(url, options = {}) {
  const { body, headers: customHeaders, method = 'GET', ...rest } = options;
  const headers = new Headers(customHeaders || {});
  headers.set('Accept', 'application/json');

  let serializedBody = body;
  if (body !== undefined && body !== null && typeof body !== 'string' && !(body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
    serializedBody = JSON.stringify(body);
  }

  try {
    const response = await fetch(url, {
      method,
      credentials: 'include',
      headers,
      body: serializedBody,
      ...rest,
    });

    const d1Reads = parseMetricHeader(response.headers, 'x-d1-reads') ?? 0;
    const d1Writes = parseMetricHeader(response.headers, 'x-d1-writes') ?? 0;

    let data = null;
    const text = await response.text();
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = null;
      }
    }

    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        data,
        error:
          (data && typeof data.error === 'string' && data.error) ||
          'Permintaan gagal diproses oleh server.',
        d1Reads,
        d1Writes,
      };
    }

    return {
      ok: true,
      status: response.status,
      data,
      error: null,
      d1Reads,
      d1Writes,
    };
  } catch {
    return {
      ok: false,
      status: 0,
      data: null,
      error: 'Tidak dapat terhubung ke server. Periksa koneksi internet Anda.',
      d1Reads: 0,
      d1Writes: 0,
    };
  }
}

export function portalGet(url, options = {}) {
  return portalRequest(url, { ...options, method: 'GET' });
}

export function portalPost(url, body, options = {}) {
  return portalRequest(url, { ...options, method: 'POST', body });
}

export function portalPatch(url, body, options = {}) {
  return portalRequest(url, { ...options, method: 'PATCH', body });
}
