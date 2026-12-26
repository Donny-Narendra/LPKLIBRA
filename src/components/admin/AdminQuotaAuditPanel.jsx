import { useState } from 'react';
import {
  clearD1AuditLog,
  getD1AuditEntries,
  getD1AuditSummary,
} from '../../lib/d1AuditLog';

const SPEC_TARGETS = [
  {
    scenario: 'Halaman publik (Beranda, Program, Robotika, Blog, Marketplace)',
    target: '0 Read',
    mechanism: 'Static build & snapshot Edge Cache',
  },
  {
    scenario: 'Reload portal tanpa perubahan data',
    target: '0 Read',
    mechanism: 'Penanda Versi Cloudflare Edge (Opsi B)',
  },
  {
    scenario: 'Cek sertifikat ulang (nomor sama)',
    target: '0 Read',
    mechanism: 'Cloudflare Edge Cache (X-Edge-Cache: HIT)',
  },
  {
    scenario: 'Beranda Admin (Ringkasan)',
    target: '1 Read',
    mechanism: 'Counter atomik global_summary (1 baris)',
  },
  {
    scenario: 'Simpan tanpa ubahan',
    target: '0 Write',
    mechanism: 'Client-side diff (Patch-Only Write)',
  },
];

function formatTimeId(iso) {
  if (!iso) return '-';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso);
  return date.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function getStatusClass(status) {
  if (status >= 200 && status < 300) {
    return 'bg-status-greenSoft text-status-green';
  }
  if (status >= 400 || status === 0) {
    return 'bg-cta-terracottaSoft text-cta-terracottaDark';
  }
  return 'bg-cta-honeySoft text-navy-dark';
}

function getEdgeCacheClass(edgeCache) {
  if (edgeCache === 'HIT') {
    return 'bg-status-greenSoft text-status-green';
  }
  if (edgeCache === 'MISS') {
    return 'bg-cta-honeySoft text-cta-terracottaDark border border-cta-honey/40';
  }
  if (edgeCache === 'BYPASS') {
    return 'bg-warm-alt text-slate-600';
  }
  return 'text-slate-400';
}

export default function AdminQuotaAuditPanel() {
  const [snapshot, setSnapshot] = useState(() => ({
    entries: getD1AuditEntries(),
    summary: getD1AuditSummary(),
  }));
  const [notice, setNotice] = useState(null);

  const isDevMode = Boolean(import.meta.env.DEV);
  const { entries, summary } = snapshot;

  function handleRefresh() {
    setSnapshot({
      entries: getD1AuditEntries(),
      summary: getD1AuditSummary(),
    });
    setNotice({
      type: 'success',
      text: 'Tampilan diperbarui langsung dari memori browser (0 Read D1).',
    });
  }

  function handleClear() {
    clearD1AuditLog();
    setSnapshot({
      entries: getD1AuditEntries(),
      summary: getD1AuditSummary(),
    });
    setNotice({
      type: 'success',
      text: 'Ring buffer audit sesi berhasil dibersihkan.',
    });
  }

  function buildPayloadJson() {
    return JSON.stringify(
      {
        exported_at: new Date().toISOString(),
        mode: isDevMode ? 'development' : 'admin_inspection',
        summary,
        entries,
      },
      null,
      2
    );
  }

  function handleExportJson() {
    try {
      const json = buildPayloadJson();
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const blobUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      const dateStamp = new Date().toISOString().slice(0, 10);
      anchor.href = blobUrl;
      anchor.download = `audit-kuota-d1-${dateStamp}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(blobUrl);
      setNotice({
        type: 'success',
        text: `Log audit (${entries.length} entri) diekspor sebagai JSON.`,
      });
    } catch {
      setNotice({
        type: 'error',
        text: 'Gagal mengekspor file JSON audit.',
      });
    }
  }

  async function handleCopyJson() {
    if (!navigator?.clipboard?.writeText) {
      setNotice({
        type: 'error',
        text: 'Peramban tidak mendukung salin otomatis. Gunakan tombol Ekspor JSON.',
      });
      return;
    }
    try {
      await navigator.clipboard.writeText(buildPayloadJson());
      setNotice({
        type: 'success',
        text: `Salinan JSON (${entries.length} entri) berhasil ditempel ke clipboard.`,
      });
    } catch {
      setNotice({
        type: 'error',
        text: 'Gagal menyalin JSON ke clipboard. Gunakan tombol Ekspor JSON.',
      });
    }
  }

  return (
    <div className="space-y-6">
      {/* Header & Aksi */}
      <section className="bg-white border border-warm-border rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <h2 className="font-display font-bold text-navy-primary text-lg">
                Audit Kuota Cloudflare D1 (Sesi Aktif)
              </h2>
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                  isDevMode
                    ? 'bg-cta-honeySoft text-cta-terracottaDark border border-cta-honey/40'
                    : 'bg-navy-soft text-navy-primary'
                }`}
              >
                {isDevMode ? 'Mode Pengembangan' : 'Inspeksi Admin'}
              </span>
            </div>
            <p className="text-xs text-slate-600">
              Ring buffer murni in-memory (maks. {summary.maxEntries} entri terbaru) dari header{' '}
              <span className="font-mono">x-d1-reads</span>,{' '}
              <span className="font-mono">x-d1-writes</span>, dan{' '}
              <span className="font-mono">x-edge-cache</span>. Tanpa query D1 tambahan dan otomatis
              dihapus saat Logout.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRefresh}
              className="px-3.5 py-2 rounded-xl bg-navy-primary hover:bg-navy-dark text-white text-xs sm:text-sm font-semibold transition"
            >
              Segarkan Tampilan
            </button>
            <button
              type="button"
              onClick={handleCopyJson}
              className="px-3.5 py-2 rounded-xl border border-warm-border bg-warm-canvas hover:bg-warm-alt text-navy-primary text-xs sm:text-sm font-semibold transition"
            >
              Salin JSON
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="px-3.5 py-2 rounded-xl border border-warm-border bg-warm-canvas hover:bg-warm-alt text-navy-primary text-xs sm:text-sm font-semibold transition"
            >
              Ekspor JSON
            </button>
            <button
              type="button"
              onClick={handleClear}
              className="px-3.5 py-2 rounded-xl border border-cta-terracotta/30 bg-cta-terracottaSoft hover:bg-cta-terracotta hover:text-white text-cta-terracottaDark text-xs sm:text-sm font-semibold transition"
            >
              Bersihkan Log
            </button>
          </div>
        </div>

        {notice && (
          <div
            role="status"
            className={`mt-4 rounded-xl px-4 py-2.5 text-xs sm:text-sm border ${
              notice.type === 'success'
                ? 'bg-status-greenSoft text-status-green border-status-green/30'
                : 'bg-cta-terracottaSoft text-cta-terracottaDark border-cta-terracotta/30'
            }`}
          >
            {notice.text}
          </div>
        )}
      </section>

      {/* 4 Kartu Ringkasan Sesi */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-warm-border rounded-2xl p-5 shadow-sm">
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
            Total Permintaan
          </div>
          <div className="font-display font-extrabold text-3xl text-navy-primary mt-2">
            {summary.totalRequests}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Maks. {summary.maxEntries} entri terbaru
          </div>
        </div>

        <div className="bg-white border border-warm-border rounded-2xl p-5 shadow-sm">
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
            Total rows_read
          </div>
          <div className="font-display font-extrabold text-3xl text-navy-primary mt-2">
            {summary.totalReads}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Dari header <span className="font-mono">x-d1-reads</span>
          </div>
        </div>

        <div className="bg-white border border-warm-border rounded-2xl p-5 shadow-sm">
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
            Total rows_written
          </div>
          <div className="font-display font-extrabold text-3xl text-cta-terracotta mt-2">
            {summary.totalWrites}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Dari header <span className="font-mono">x-d1-writes</span>
          </div>
        </div>

        <div className="bg-white border border-warm-border rounded-2xl p-5 shadow-sm">
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
            0 Read / Edge HIT
          </div>
          <div className="font-display font-extrabold text-3xl text-status-green mt-2">
            {summary.zeroReadCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {summary.edgeHitCount} permintaan Edge Cache HIT
          </div>
        </div>
      </section>

      {/* Tabel Acuan Target SPEC.md */}
      <section className="bg-white border border-warm-border rounded-2xl p-5 sm:p-6">
        <h3 className="font-display font-bold text-navy-primary text-base mb-1">
          Acuan Target Efisiensi Kuota (<span className="font-mono">SPEC.md</span>)
        </h3>
        <p className="text-xs text-slate-600 mb-4">
          Bandingkan angka baca/tulis pada sesi ini dengan batas efisiensi arsitektur LPK Libra v2.
        </p>

        <div className="overflow-x-auto border border-warm-border rounded-xl">
          <table className="min-w-full divide-y divide-warm-border text-sm">
            <thead className="bg-warm-alt text-navy-primary">
              <tr>
                <th className="px-4 py-2.5 text-left font-semibold">Skenario Operasional</th>
                <th className="px-4 py-2.5 text-left font-semibold">Target Kuota</th>
                <th className="px-4 py-2.5 text-left font-semibold">Mekanisme Utama</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-warm-border bg-white">
              {SPEC_TARGETS.map((row) => (
                <tr key={row.scenario} className="hover:bg-warm-canvas/60">
                  <td className="px-4 py-2.5 text-slate-800">{row.scenario}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    <span className="px-2.5 py-0.5 rounded-full bg-status-greenSoft text-status-green text-xs font-bold">
                      {row.target}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-xs text-slate-600">{row.mechanism}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Tabel Kronologis Panggilan API */}
      <section className="bg-white border border-warm-border rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="font-display font-bold text-navy-primary text-base">
              Riwayat Panggilan API Sesi
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Urutan terbaru di atas. Klik <strong>Segarkan Tampilan</strong> secara manual untuk melihat panggilan terbaru (tanpa polling otomatis).
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-navy-soft text-navy-primary text-xs font-semibold">
            {entries.length} entri
          </span>
        </div>

        <div className="overflow-x-auto border border-warm-border rounded-xl">
          <table className="min-w-full divide-y divide-warm-border text-sm">
            <thead className="bg-warm-alt text-navy-primary">
              <tr>
                <th className="px-4 py-3 text-left font-semibold">Waktu</th>
                <th className="px-4 py-3 text-left font-semibold">Method</th>
                <th className="px-4 py-3 text-left font-semibold">Path</th>
                <th className="px-4 py-3 text-left font-semibold">Status</th>
                <th className="px-4 py-3 text-right font-semibold">rows_read</th>
                <th className="px-4 py-3 text-right font-semibold">rows_written</th>
                <th className="px-4 py-3 text-left font-semibold">X-Edge-Cache</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-warm-border bg-white">
              {entries.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    Belum ada panggilan API yang tercatat pada sesi ini.
                  </td>
                </tr>
              ) : (
                entries.map((entry) => (
                  <tr key={entry.id} className="hover:bg-warm-canvas/70">
                    <td className="px-4 py-2.5 text-xs font-mono text-slate-600 whitespace-nowrap">
                      {formatTimeId(entry.timestamp)}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded-md bg-navy-soft text-navy-primary font-mono text-[11px] font-bold">
                        {entry.method}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-800 max-w-xs truncate" title={entry.path}>
                      {entry.path}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-semibold ${getStatusClass(
                          entry.status
                        )}`}
                      >
                        {entry.status === 0 ? 'ERR' : entry.status}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs font-semibold whitespace-nowrap">
                      <span
                        className={
                          entry.d1Reads === 0 ? 'text-status-green' : 'text-navy-primary'
                        }
                      >
                        {entry.d1Reads}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs font-semibold whitespace-nowrap">
                      <span
                        className={
                          entry.d1Writes > 0 ? 'text-cta-terracottaDark' : 'text-slate-500'
                        }
                      >
                        {entry.d1Writes}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      {entry.edgeCache ? (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${getEdgeCacheClass(
                            entry.edgeCache
                          )}`}
                        >
                          {entry.edgeCache}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">-</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
