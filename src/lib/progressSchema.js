/**
 * Skema Bersama Pemantauan KPI & Progres Siswa LPK Libra (Single Source of Truth)
 * Murni ES Module (zero DOM/Node-only APIs) — aman diimpor oleh Frontend (Vite/React)
 * maupun Cloudflare Pages Functions (`functions/`).
 */

export const ABSENSI_STATUSES = ['hadir', 'izin', 'sakit', 'alfa'];
export const MATERI_STATUSES = [
  'sangat_paham',
  'cukup_paham',
  'perlu_pendampingan',
  'belum_selesai',
];
export const TUGAS_STATUSES = [
  'selesai',
  'sedang_dikerjakan',
  'remedial',
  'belum_dikerjakan',
];
export const TUGAS_SUMBER = [
  'google_classroom',
  'google_sheets',
  'google_forms',
  'praktik_lab',
];
export const PEMBAYARAN_METODE = ['transfer', 'tunai', 'qris'];
export const PEMBAYARAN_JENIS = ['dp', 'cicilan', 'pelunasan', 'lainnya'];
export const PEMBAYARAN_PAKET_STATUSES = [
  'belum_bayar',
  'cicilan_berjalan',
  'jatuh_tempo',
  'lunas',
];
export const ALUMNI_TASK_STATUSES = [
  'selesai',
  'berjalan',
  'revisi',
  'belum_mulai',
];

export const ABSENSI_META = {
  hadir: { label: 'Hadir', badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  izin: { label: 'Izin', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' },
  sakit: { label: 'Sakit', badgeClass: 'bg-sky-50 text-sky-800 border-sky-200' },
  alfa: { label: 'Alfa', badgeClass: 'bg-rose-50 text-rose-800 border-rose-200' },
};

export const MATERI_META = {
  sangat_paham: { label: 'Sangat Paham', badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  cukup_paham: { label: 'Cukup Paham', badgeClass: 'bg-teal-50 text-teal-800 border-teal-200' },
  perlu_pendampingan: { label: 'Perlu Pendampingan', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' },
  belum_selesai: { label: 'Belum Selesai', badgeClass: 'bg-slate-100 text-slate-700 border-slate-200' },
};

export const TUGAS_STATUS_META = {
  selesai: { label: 'Selesai', badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  sedang_dikerjakan: { label: 'Sedang Dikerjakan', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' },
  remedial: { label: 'Remedial', badgeClass: 'bg-orange-50 text-orange-800 border-orange-200' },
  belum_dikerjakan: { label: 'Belum Dikerjakan', badgeClass: 'bg-rose-50 text-rose-800 border-rose-200' },
};

export const TUGAS_SUMBER_META = {
  google_classroom: { label: 'Google Classroom' },
  google_sheets: { label: 'Google Sheets' },
  google_forms: { label: 'Google Forms' },
  praktik_lab: { label: 'Praktik Lab' },
};

export const PEMBAYARAN_METODE_META = {
  transfer: { label: 'Transfer Bank' },
  tunai: { label: 'Tunai' },
  qris: { label: 'QRIS' },
};

export const PEMBAYARAN_JENIS_META = {
  dp: { label: 'Uang Muka (DP)' },
  cicilan: { label: 'Cicilan' },
  pelunasan: { label: 'Pelunasan' },
  lainnya: { label: 'Lainnya' },
};

export const PEMBAYARAN_STATUS_META = {
  lunas: { label: 'Lunas', badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  cicilan_berjalan: { label: 'Cicilan Berjalan', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' },
  jatuh_tempo: { label: 'Jatuh Tempo', badgeClass: 'bg-rose-50 text-rose-800 border-rose-200' },
  belum_bayar: { label: 'Belum Bayar', badgeClass: 'bg-slate-100 text-slate-700 border-slate-200' },
};

export const ALUMNI_TASK_META = {
  selesai: { label: 'Selesai', badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  berjalan: { label: 'Berjalan', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' },
  revisi: { label: 'Revisi', badgeClass: 'bg-orange-50 text-orange-800 border-orange-200' },
  belum_mulai: { label: 'Belum Mulai', badgeClass: 'bg-slate-100 text-slate-700 border-slate-200' },
};

export const DEFAULT_PEMBAYARAN = Object.freeze({
  total_biaya: 0,
  jatuh_tempo: null,
  riwayat: [],
});

export function createEmptyPembayaran() {
  return {
    total_biaya: 0,
    jatuh_tempo: null,
    riwayat: [],
  };
}

/**
 * Pemetaan deterministik 1-ke-1 antara Primary Key `users.id` (`student_id`) dan
 * Kode Siswa yang ramah dibaca Orang Tua (`LBR-<student_id>`).
 * 0 indeks sekunder tambahan — lookup D1 selalu tepat 1 Read via Primary Key.
 */
export function formatStudentCode(studentId) {
  if (typeof studentId !== 'string') return '';
  const trimmed = studentId.trim();
  if (!trimmed) return '';
  if (/^lbr-/i.test(trimmed)) {
    return `LBR-${trimmed.slice(4)}`;
  }
  return `LBR-${trimmed}`;
}

export function resolveStudentIdFromCode(rawCode) {
  if (typeof rawCode !== 'string') return '';
  const trimmed = rawCode.trim();
  if (!trimmed || trimmed.length > 80) return '';
  const stripped = /^lbr-/i.test(trimmed) ? trimmed.slice(4).trim() : trimmed;
  if (!stripped || !/^[a-zA-Z0-9_-]{2,64}$/.test(stripped)) {
    return '';
  }
  return stripped.toLowerCase();
}

/**
 * Validasi URL aman (menolak javascript:, data:, vbscript:, dll.).
 * Mengizinkan string kosong / null atau URL http:// / https:// yang valid.
 */
export function isSafeExternalUrl(rawUrl) {
  if (rawUrl === null || rawUrl === undefined || rawUrl === '') {
    return true;
  }
  if (typeof rawUrl !== 'string') {
    return false;
  }
  const trimmed = rawUrl.trim();
  if (trimmed.length === 0) {
    return true;
  }
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isValidIsoDateString(val) {
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return false;
  const parsed = Date.parse(`${trimmed}T00:00:00Z`);
  return Number.isFinite(parsed);
}

function todayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

function cleanText(val, maxLen = 240) {
  if (val === null || val === undefined) return '';
  return String(val).trim().slice(0, maxLen);
}

function normalizeOptionalScore(raw) {
  if (raw === null || raw === undefined || raw === '') {
    return { ok: true, value: null };
  }
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0 || num > 100) {
    return { ok: false, error: 'Nilai harus berupa angka antara 0 hingga 100 atau kosong.' };
  }
  return { ok: true, value: Math.round(num * 100) / 100 };
}

function generateItemId(prefix) {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function validateAbsensiList(input) {
  if (!Array.isArray(input)) {
    return { ok: false, error: 'Data absensi harus berupa array.' };
  }
  if (input.length > 500) {
    return { ok: false, error: 'Jumlah catatan absensi maksimal 500 baris.' };
  }
  const cleaned = [];
  for (let i = 0; i < input.length; i += 1) {
    const item = input[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return { ok: false, error: `Baris absensi ke-${i + 1} tidak valid.` };
    }
    const tanggal = cleanText(item.tanggal, 20);
    if (!isValidIsoDateString(tanggal)) {
      return { ok: false, error: `Tanggal absensi ke-${i + 1} harus berformat YYYY-MM-DD.` };
    }
    const status = cleanText(item.status, 30);
    if (!ABSENSI_STATUSES.includes(status)) {
      return {
        ok: false,
        error: `Status absensi "${status}" tidak valid. Gunakan: ${ABSENSI_STATUSES.join(', ')}.`,
      };
    }
    cleaned.push({
      id: cleanText(item.id, 64) || generateItemId('abs'),
      tanggal,
      status,
      catatan: cleanText(item.catatan, 240),
    });
  }
  return { ok: true, value: cleaned };
}

export function validateMateriList(input) {
  if (!Array.isArray(input)) {
    return { ok: false, error: 'Data penguasaan materi harus berupa array.' };
  }
  if (input.length > 300) {
    return { ok: false, error: 'Jumlah catatan materi maksimal 300 baris.' };
  }
  const cleaned = [];
  for (let i = 0; i < input.length; i += 1) {
    const item = input[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return { ok: false, error: `Baris materi ke-${i + 1} tidak valid.` };
    }
    const tanggal = cleanText(item.tanggal, 20) || todayIsoDate();
    if (!isValidIsoDateString(tanggal)) {
      return { ok: false, error: `Tanggal materi ke-${i + 1} harus berformat YYYY-MM-DD.` };
    }
    const judul = cleanText(item.judul, 160);
    if (!judul) {
      return { ok: false, error: `Judul materi ke-${i + 1} wajib diisi.` };
    }
    const status = cleanText(item.status, 40);
    if (!MATERI_STATUSES.includes(status)) {
      return {
        ok: false,
        error: `Status penguasaan materi "${status}" tidak valid. Gunakan: ${MATERI_STATUSES.join(', ')}.`,
      };
    }
    cleaned.push({
      id: cleanText(item.id, 64) || generateItemId('mat'),
      tanggal,
      judul,
      status,
      catatan: cleanText(item.catatan, 240),
    });
  }
  return { ok: true, value: cleaned };
}

export function validateTugasTesList(input) {
  if (!Array.isArray(input)) {
    return { ok: false, error: 'Data tugas & tes harus berupa array.' };
  }
  if (input.length > 500) {
    return { ok: false, error: 'Jumlah catatan tugas & tes maksimal 500 baris.' };
  }
  const cleaned = [];
  for (let i = 0; i < input.length; i += 1) {
    const item = input[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return { ok: false, error: `Baris tugas/tes ke-${i + 1} tidak valid.` };
    }
    const tanggal = cleanText(item.tanggal, 20) || todayIsoDate();
    if (!isValidIsoDateString(tanggal)) {
      return { ok: false, error: `Tanggal tugas/tes ke-${i + 1} harus berformat YYYY-MM-DD.` };
    }
    const judul = cleanText(item.judul, 180);
    if (!judul) {
      return { ok: false, error: `Judul tugas/tes ke-${i + 1} wajib diisi.` };
    }
    const status = cleanText(item.status, 40);
    if (!TUGAS_STATUSES.includes(status)) {
      return {
        ok: false,
        error: `Status tugas/tes "${status}" tidak valid. Gunakan: ${TUGAS_STATUSES.join(', ')}.`,
      };
    }
    const sumber = cleanText(item.sumber, 40) || 'google_classroom';
    if (!TUGAS_SUMBER.includes(sumber)) {
      return {
        ok: false,
        error: `Sumber tugas/tes "${sumber}" tidak valid. Gunakan: ${TUGAS_SUMBER.join(', ')}.`,
      };
    }
    const scoreCheck = normalizeOptionalScore(item.nilai);
    if (!scoreCheck.ok) {
      return { ok: false, error: `Baris tugas "${judul}": ${scoreCheck.error}` };
    }
    cleaned.push({
      id: cleanText(item.id, 64) || generateItemId('tgs'),
      tanggal,
      judul,
      status,
      sumber,
      nilai: scoreCheck.value,
      catatan: cleanText(item.catatan, 240),
    });
  }
  return { ok: true, value: cleaned };
}

export function validateAlumniTasksList(input) {
  if (!Array.isArray(input)) {
    return { ok: false, error: 'Data tugas alumni harus berupa array.' };
  }
  if (input.length > 200) {
    return { ok: false, error: 'Jumlah catatan tugas alumni maksimal 200 baris.' };
  }
  const cleaned = [];
  for (let i = 0; i < input.length; i += 1) {
    const item = input[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return { ok: false, error: `Baris tugas alumni ke-${i + 1} tidak valid.` };
    }
    const tanggal = cleanText(item.tanggal, 20) || todayIsoDate();
    if (!isValidIsoDateString(tanggal)) {
      return { ok: false, error: `Tanggal tugas alumni ke-${i + 1} harus berformat YYYY-MM-DD.` };
    }
    const judul = cleanText(item.judul, 180);
    if (!judul) {
      return { ok: false, error: `Judul tugas alumni ke-${i + 1} wajib diisi.` };
    }
    const status = cleanText(item.status, 40);
    if (!ALUMNI_TASK_STATUSES.includes(status)) {
      return {
        ok: false,
        error: `Status tugas alumni "${status}" tidak valid. Gunakan: ${ALUMNI_TASK_STATUSES.join(', ')}.`,
      };
    }
    const scoreCheck = normalizeOptionalScore(item.nilai);
    if (!scoreCheck.ok) {
      return { ok: false, error: `Tugas alumni "${judul}": ${scoreCheck.error}` };
    }
    const rawTautan = item.tautan === null || item.tautan === undefined ? '' : String(item.tautan).trim();
    if (rawTautan.length > 500 || !isSafeExternalUrl(rawTautan)) {
      return {
        ok: false,
        error: `Tautan pada tugas alumni "${judul}" tidak valid atau berbahaya. Gunakan URL http:// atau https://.`,
      };
    }
    cleaned.push({
      id: cleanText(item.id, 64) || generateItemId('alm'),
      tanggal,
      judul,
      status,
      nilai: scoreCheck.value,
      tautan: rawTautan || null,
      catatan: cleanText(item.catatan, 240),
    });
  }
  return { ok: true, value: cleaned };
}

export function validatePembayaran(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, error: 'Data pembayaran harus berupa objek.' };
  }
  const totalBiaya = Number(input.total_biaya ?? 0);
  if (!Number.isFinite(totalBiaya) || totalBiaya < 0 || totalBiaya > 1_000_000_000) {
    return { ok: false, error: 'Total biaya paket harus berupa angka >= 0.' };
  }
  let jatuhTempo = null;
  if (input.jatuh_tempo !== null && input.jatuh_tempo !== undefined && String(input.jatuh_tempo).trim() !== '') {
    const cleanDue = String(input.jatuh_tempo).trim();
    if (!isValidIsoDateString(cleanDue)) {
      return { ok: false, error: 'Tanggal jatuh tempo harus berformat YYYY-MM-DD.' };
    }
    jatuhTempo = cleanDue;
  }

  const rawRiwayat = Array.isArray(input.riwayat) ? input.riwayat : [];
  if (rawRiwayat.length > 200) {
    return { ok: false, error: 'Jumlah riwayat pembayaran maksimal 200 transaksi.' };
  }
  const riwayat = [];
  for (let i = 0; i < rawRiwayat.length; i += 1) {
    const tx = rawRiwayat[i];
    if (!tx || typeof tx !== 'object' || Array.isArray(tx)) {
      return { ok: false, error: `Riwayat pembayaran ke-${i + 1} tidak valid.` };
    }
    const tanggal = cleanText(tx.tanggal, 20);
    if (!isValidIsoDateString(tanggal)) {
      return { ok: false, error: `Tanggal transaksi pembayaran ke-${i + 1} harus berformat YYYY-MM-DD.` };
    }
    const nominal = Number(tx.nominal);
    if (!Number.isFinite(nominal) || nominal < 0 || nominal > 1_000_000_000) {
      return { ok: false, error: `Nominal pembayaran ke-${i + 1} harus berupa angka >= 0.` };
    }
    const metode = cleanText(tx.metode, 30);
    if (!PEMBAYARAN_METODE.includes(metode)) {
      return {
        ok: false,
        error: `Metode pembayaran "${metode}" tidak valid. Gunakan: ${PEMBAYARAN_METODE.join(', ')}.`,
      };
    }
    const jenis = cleanText(tx.jenis, 30);
    if (!PEMBAYARAN_JENIS.includes(jenis)) {
      return {
        ok: false,
        error: `Jenis pembayaran "${jenis}" tidak valid. Gunakan: ${PEMBAYARAN_JENIS.join(', ')}.`,
      };
    }
    riwayat.push({
      id: cleanText(tx.id, 64) || generateItemId('pay'),
      tanggal,
      nominal: Math.round(nominal),
      metode,
      jenis,
      catatan: cleanText(tx.catatan, 240),
    });
  }

  return {
    ok: true,
    value: {
      total_biaya: Math.round(totalBiaya),
      jatuh_tempo: jatuhTempo,
      riwayat,
    },
  };
}

/**
 * Hitung ringkasan status pembayaran paket secara otomatis (client-side & server-side).
 */
export function computePembayaranSummary(pembayaran, referenceDate = todayIsoDate()) {
  const safe = pembayaran && typeof pembayaran === 'object' ? pembayaran : DEFAULT_PEMBAYARAN;
  const totalBiaya = Math.max(0, Number(safe.total_biaya || 0));
  const riwayat = Array.isArray(safe.riwayat) ? safe.riwayat : [];
  const totalTerbayar = riwayat.reduce((acc, item) => acc + Math.max(0, Number(item?.nominal || 0)), 0);
  const sisaTagihan = Math.max(0, totalBiaya - totalTerbayar);
  const jatuhTempo = typeof safe.jatuh_tempo === 'string' && safe.jatuh_tempo ? safe.jatuh_tempo : null;

  let status = 'belum_bayar';
  if (totalBiaya > 0 && sisaTagihan === 0) {
    status = 'lunas';
  } else if (totalBiaya === 0 && totalTerbayar > 0) {
    status = 'lunas';
  } else if (jatuhTempo && sisaTagihan > 0 && referenceDate > jatuhTempo) {
    status = 'jatuh_tempo';
  } else if (totalTerbayar > 0) {
    status = 'cicilan_berjalan';
  } else {
    status = 'belum_bayar';
  }

  return {
    total_biaya: totalBiaya,
    total_terbayar: totalTerbayar,
    sisa_tagihan: sisaTagihan,
    jatuh_tempo: jatuhTempo,
    status,
    jumlah_transaksi: riwayat.length,
  };
}

/**
 * Hitung ringkasan KPI akademik & pembayaran 100% di sisi browser (0 beban D1).
 */
export function computeProgressKpis(progress, referenceDate = todayIsoDate()) {
  const absensi = Array.isArray(progress?.absensi) ? progress.absensi : [];
  const materi = Array.isArray(progress?.materi) ? progress.materi : [];
  const tugasTes = Array.isArray(progress?.tugas_tes) ? progress.tugas_tes : [];
  const alumniTasks = Array.isArray(progress?.alumni_tasks) ? progress.alumni_tasks : [];

  const hadirCount = absensi.filter((a) => a?.status === 'hadir').length;
  const izinCount = absensi.filter((a) => a?.status === 'izin').length;
  const sakitCount = absensi.filter((a) => a?.status === 'sakit').length;
  const alfaCount = absensi.filter((a) => a?.status === 'alfa').length;
  const attendancePct = absensi.length > 0 ? Math.round((hadirCount / absensi.length) * 100) : null;

  const materiTuntasCount = materi.filter(
    (m) => m?.status === 'sangat_paham' || m?.status === 'cukup_paham'
  ).length;
  const materiPct = materi.length > 0 ? Math.round((materiTuntasCount / materi.length) * 100) : null;

  const tugasSelesaiCount = tugasTes.filter((t) => t?.status === 'selesai').length;
  const scoredTugas = tugasTes
    .map((t) => (t?.nilai === null || t?.nilai === undefined || t?.nilai === '' ? null : Number(t.nilai)))
    .filter((n) => n !== null && Number.isFinite(n));
  const avgTugasScore =
    scoredTugas.length > 0
      ? Math.round((scoredTugas.reduce((a, b) => a + b, 0) / scoredTugas.length) * 10) / 10
      : null;

  const alumniSelesaiCount = alumniTasks.filter((t) => t?.status === 'selesai').length;

  const pembayaranSummary = progress?.pembayaran
    ? computePembayaranSummary(progress.pembayaran, referenceDate)
    : null;

  return {
    absensi: {
      total: absensi.length,
      hadir: hadirCount,
      izin: izinCount,
      sakit: sakitCount,
      alfa: alfaCount,
      pct: attendancePct,
    },
    materi: {
      total: materi.length,
      tuntas: materiTuntasCount,
      pct: materiPct,
    },
    tugas_tes: {
      total: tugasTes.length,
      selesai: tugasSelesaiCount,
      avg_nilai: avgTugasScore,
    },
    alumni_tasks: {
      total: alumniTasks.length,
      selesai: alumniSelesaiCount,
    },
    pembayaran: pembayaranSummary,
  };
}

/**
 * Urutkan daftar kronologis terbaru di atas berdasarkan `tanggal` (YYYY-MM-DD).
 */
export function sortNewestFirst(items) {
  if (!Array.isArray(items)) return [];
  return [...items].sort((a, b) => {
    const da = String(a?.tanggal || '');
    const db = String(b?.tanggal || '');
    if (da === db) return 0;
    return da < db ? 1 : -1;
  });
}

export function formatRupiah(amount) {
  const num = Number(amount || 0);
  if (!Number.isFinite(num)) return 'Rp 0';
  return `Rp ${Math.round(num).toLocaleString('id-ID')}`;
}

/**
 * Parser 100% Client-Side "Tempel dari Google Sheets" (TSV: Tab + Newline).
 * Mendukung:
 * - Format 4 kolom: Tanggal | Judul Tugas/Tes | Status | Nilai
 * - Format 2 kolom cepat: Judul Tugas/Tes | Nilai
 * - Skip baris header otomatis (Tanggal, Judul, Tugas, Nilai, Status, Nama)
 * - Toleran label Bahasa Indonesia & kode baku
 * - Deteksi judul duplikat terhadap daftar eksisting (case-insensitive trimmed)
 */
function normalizeSheetDate(rawCell, fallbackDate) {
  const trimmed = String(rawCell || '').trim();
  if (!trimmed) return fallbackDate;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  // Format DD/MM/YYYY atau DD-MM-YYYY
  const dmy = trimmed.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmy) {
    const day = dmy[1].padStart(2, '0');
    const month = dmy[2].padStart(2, '0');
    const year = dmy[3];
    const iso = `${year}-${month}-${day}`;
    if (isValidIsoDateString(iso)) return iso;
  }
  return fallbackDate;
}

function normalizeSheetScore(rawCell) {
  const trimmed = String(rawCell ?? '').trim();
  if (!trimmed || trimmed === '-' || trimmed.toLowerCase() === 'null' || trimmed.toLowerCase() === 'kosong') {
    return { valid: true, value: null };
  }
  const normalized = trimmed.replace(',', '.');
  const num = Number(normalized);
  if (!Number.isFinite(num) || num < 0 || num > 100) {
    return { valid: false, value: null };
  }
  return { valid: true, value: Math.round(num * 100) / 100 };
}

function mapTugasStatusLabel(rawLabel, parsedScore) {
  const key = String(rawLabel || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_');

  if (TUGAS_STATUSES.includes(key)) return key;
  if (key.includes('selesai') || key.includes('lulus') || key.includes('done') || key.includes('sudah')) {
    return 'selesai';
  }
  if (key.includes('remedial') || key.includes('ulang') || key.includes('revisi')) {
    return 'remedial';
  }
  if (key.includes('sedang') || key.includes('proses') || key.includes('jalan') || key.includes('progress')) {
    return 'sedang_dikerjakan';
  }
  if (key.includes('belum') || key.includes('kosong') || key === '-') {
    return 'belum_dikerjakan';
  }
  return parsedScore !== null ? 'selesai' : 'belum_dikerjakan';
}

function mapAlumniStatusLabel(rawLabel, parsedScore) {
  const key = String(rawLabel || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_');

  if (ALUMNI_TASK_STATUSES.includes(key)) return key;
  if (key.includes('selesai') || key.includes('done') || key.includes('lulus') || key.includes('sudah')) {
    return 'selesai';
  }
  if (key.includes('revisi') || key.includes('remedial') || key.includes('perbaiki')) {
    return 'revisi';
  }
  if (key.includes('jalan') || key.includes('proses') || key.includes('sedang') || key.includes('progress')) {
    return 'berjalan';
  }
  if (key.includes('belum') || key === '-') {
    return 'belum_mulai';
  }
  return parsedScore !== null ? 'selesai' : 'belum_mulai';
}

function isHeaderRow(cells) {
  const joined = cells
    .map((c) => String(c || '').trim().toLowerCase())
    .filter(Boolean);
  if (joined.length === 0) return true;

  const headerKeywords = new Set([
    'tanggal',
    'tgl',
    'date',
    'judul',
    'judul tugas',
    'judul tugas/tes',
    'tugas',
    'tes',
    'materi',
    'nama tugas',
    'status',
    'nilai',
    'skor',
    'score',
    'sumber',
    'tautan',
    'link',
    'catatan',
  ]);

  let matches = 0;
  for (const cell of joined) {
    if (headerKeywords.has(cell)) {
      matches += 1;
    }
  }
  return matches >= Math.min(2, joined.length);
}

/**
 * Urai teks tempelan (TSV) dari Google Sheets menjadi baris pratinjau terstruktur.
 * @param {string} rawText - Teks clipboard dari Google Sheets
 * @param {object} options
 * @param {'tugas_tes'|'alumni_tasks'} [options.target='tugas_tes']
 * @param {Array<{judul:string}>} [options.existingItems=[]]
 * @param {string} [options.defaultDate] - YYYY-MM-DD
 * @param {string} [options.defaultSumber='google_sheets']
 */
export function parseGoogleSheetsPaste(
  rawText,
  {
    target = 'tugas_tes',
    existingItems = [],
    defaultDate = todayIsoDate(),
    defaultSumber = 'google_sheets',
  } = {}
) {
  if (typeof rawText !== 'string' || rawText.trim().length === 0) {
    return { rows: [], skippedHeader: false, warnings: [] };
  }

  const existingTitleSet = new Set(
    (Array.isArray(existingItems) ? existingItems : [])
      .map((item) => String(item?.judul || '').trim().toLowerCase())
      .filter(Boolean)
  );

  const lines = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((line) => line.trimEnd())
    .filter((line) => line.trim().length > 0);

  const rows = [];
  const warnings = [];
  let skippedHeader = false;

  for (let idx = 0; idx < lines.length; idx += 1) {
    const rawCells = lines[idx].split('\t').map((c) => c.trim());

    if (idx === 0 && isHeaderRow(rawCells)) {
      skippedHeader = true;
      continue;
    }

    let tanggal = defaultDate;
    let judul = '';
    let statusRaw = '';
    let nilaiRaw = '';
    let tautanRaw = '';

    if (rawCells.length >= 4) {
      // Format 4+ kolom: Tanggal | Judul Tugas/Tes | Status | Nilai [| Tautan]
      tanggal = normalizeSheetDate(rawCells[0], defaultDate);
      judul = rawCells[1];
      statusRaw = rawCells[2];
      nilaiRaw = rawCells[3];
      if (target === 'alumni_tasks' && rawCells[4]) {
        tautanRaw = rawCells[4];
      }
    } else if (rawCells.length === 3) {
      // 3 kolom: bisa (Tanggal | Judul | Nilai) atau (Judul | Status | Nilai)
      if (/^\d{4}-\d{2}-\d{2}$/.test(rawCells[0]) || /^\d{1,2}[\/\-]\d{1,2}[\/\-]\d{4}$/.test(rawCells[0])) {
        tanggal = normalizeSheetDate(rawCells[0], defaultDate);
        judul = rawCells[1];
        nilaiRaw = rawCells[2];
      } else {
        judul = rawCells[0];
        statusRaw = rawCells[1];
        nilaiRaw = rawCells[2];
      }
    } else if (rawCells.length === 2) {
      // Format 2 kolom cepat: Judul Tugas/Tes | Nilai
      judul = rawCells[0];
      nilaiRaw = rawCells[1];
    } else {
      // 1 kolom saja -> judul saja, belum dikerjakan
      judul = rawCells[0];
    }

    const cleanTitle = cleanText(judul, 180);
    if (!cleanTitle) {
      warnings.push(`Baris ${idx + 1} dilewati karena judul kosong.`);
      continue;
    }

    const scoreResult = normalizeSheetScore(nilaiRaw);
    if (!scoreResult.valid) {
      warnings.push(`Baris ${idx + 1} ("${cleanTitle}"): nilai "${nilaiRaw}" tidak valid (harus 0–100), dikosongkan.`);
    }

    const status =
      target === 'alumni_tasks'
        ? mapAlumniStatusLabel(statusRaw, scoreResult.value)
        : mapTugasStatusLabel(statusRaw, scoreResult.value);

    const normalizedKey = cleanTitle.toLowerCase();
    const isDuplicate = existingTitleSet.has(normalizedKey);

    const parsedRow = {
      rowIndex: idx + 1,
      tanggal,
      judul: cleanTitle,
      status,
      nilai: scoreResult.value,
      isDuplicate,
      duplicateAction: isDuplicate ? 'update' : 'insert',
    };

    if (target === 'tugas_tes') {
      parsedRow.sumber = TUGAS_SUMBER.includes(defaultSumber) ? defaultSumber : 'google_sheets';
    } else {
      parsedRow.tautan = tautanRaw && isSafeExternalUrl(tautanRaw) ? tautanRaw : null;
    }

    rows.push(parsedRow);
  }

  return { rows, skippedHeader, warnings };
}

/**
 * Terapkan hasil pratinjau Smart Paste ke daftar draf eksisting dengan menghormati
 * pilihan per baris (`update` vs `skip` untuk duplikat).
 */
export function applyParsedSheetRows(existingItems, parsedRows, { target = 'tugas_tes' } = {}) {
  const base = Array.isArray(existingItems) ? existingItems.map((item) => ({ ...item })) : [];
  const titleIndexMap = new Map();
  base.forEach((item, idx) => {
    const key = String(item?.judul || '').trim().toLowerCase();
    if (key && !titleIndexMap.has(key)) {
      titleIndexMap.set(key, idx);
    }
  });

  let added = 0;
  let updated = 0;
  let skipped = 0;

  for (const row of Array.isArray(parsedRows) ? parsedRows : []) {
    const key = String(row?.judul || '').trim().toLowerCase();
    if (!key) continue;

    if (titleIndexMap.has(key)) {
      if (row.duplicateAction === 'skip') {
        skipped += 1;
        continue;
      }
      const existingIdx = titleIndexMap.get(key);
      const prev = base[existingIdx];
      base[existingIdx] = {
        ...prev,
        tanggal: row.tanggal || prev.tanggal,
        status: row.status || prev.status,
        nilai: row.nilai !== undefined ? row.nilai : prev.nilai,
        ...(target === 'tugas_tes'
          ? { sumber: row.sumber || prev.sumber || 'google_sheets' }
          : { tautan: row.tautan !== undefined ? row.tautan : prev.tautan ?? null }),
      };
      updated += 1;
    } else {
      const newItem =
        target === 'tugas_tes'
          ? {
              id: generateItemId('tgs'),
              tanggal: row.tanggal,
              judul: row.judul,
              status: row.status,
              sumber: row.sumber || 'google_sheets',
              nilai: row.nilai ?? null,
              catatan: '',
            }
          : {
              id: generateItemId('alm'),
              tanggal: row.tanggal,
              judul: row.judul,
              status: row.status,
              nilai: row.nilai ?? null,
              tautan: row.tautan ?? null,
              catatan: '',
            };
      base.push(newItem);
      titleIndexMap.set(key, base.length - 1);
      added += 1;
    }
  }

  return { items: base, added, updated, skipped };
}
