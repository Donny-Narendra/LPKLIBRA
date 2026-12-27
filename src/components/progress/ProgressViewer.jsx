import { useMemo, useState } from 'react';
import {
  ABSENSI_META,
  ALUMNI_TASK_META,
  MATERI_META,
  PEMBAYARAN_JENIS_META,
  PEMBAYARAN_METODE_META,
  PEMBAYARAN_STATUS_META,
  TUGAS_STATUS_META,
  TUGAS_SUMBER_META,
  computeProgressKpis,
  formatRupiah,
  sortNewestFirst,
} from '../../lib/progressSchema';

function formatDateId(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(dateStr.length === 10 ? `${dateStr}T00:00:00` : dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function StatusBadge({ meta, fallback }) {
  const label = meta?.label || fallback || '-';
  const cls = meta?.badgeClass || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${cls}`}>
      {label}
    </span>
  );
}

/**
 * Komponen Tampilan KPI & Progres Siswa (Warm Tech-Education).
 * - Jika `showPayment === false` (Portal Siswa): tab Pembayaran & kartu Pembayaran
 *   tidak pernah dirender (isolasi ketat UI + server).
 * - Jika `showPayment === true` (Portal Orang Tua / Preview Admin): menampilkan 5 pilar lengkap.
 */
export default function ProgressViewer({ progress, showPayment = false }) {
  const [activeTab, setActiveTab] = useState('absensi');

  const safeProgress = progress || {
    absensi: [],
    materi: [],
    tugas_tes: [],
    alumni_tasks: [],
    mentor_note: '',
    pembayaran: null,
  };

  const kpis = useMemo(
    () =>
      computeProgressKpis({
        ...safeProgress,
        pembayaran: showPayment ? safeProgress.pembayaran : null,
      }),
    [safeProgress, showPayment]
  );

  const sortedAbsensi = useMemo(() => sortNewestFirst(safeProgress.absensi), [safeProgress.absensi]);
  const sortedMateri = useMemo(() => sortNewestFirst(safeProgress.materi), [safeProgress.materi]);
  const sortedTugas = useMemo(() => sortNewestFirst(safeProgress.tugas_tes), [safeProgress.tugas_tes]);
  const sortedAlumni = useMemo(() => sortNewestFirst(safeProgress.alumni_tasks), [safeProgress.alumni_tasks]);
  const sortedPembayaran = useMemo(
    () => sortNewestFirst(safeProgress.pembayaran?.riwayat || []),
    [safeProgress.pembayaran]
  );

  const tabs = useMemo(() => {
    const list = [
      { id: 'absensi', label: 'Absensi', count: sortedAbsensi.length },
      { id: 'materi', label: 'Materi', count: sortedMateri.length },
      { id: 'tugas', label: 'Tugas & Tes', count: sortedTugas.length },
    ];
    if (showPayment) {
      list.push({ id: 'pembayaran', label: 'Pembayaran', count: sortedPembayaran.length });
    }
    list.push({ id: 'alumni', label: 'Tugas Alumni', count: sortedAlumni.length });
    return list;
  }, [showPayment, sortedAbsensi.length, sortedMateri.length, sortedTugas.length, sortedPembayaran.length, sortedAlumni.length]);

  const currentTab = tabs.some((t) => t.id === activeTab) ? activeTab : 'absensi';

  return (
    <div className="space-y-5">
      {/* Kartu Ringkasan KPI (dihitung 100% di browser) */}
      <div className={`grid gap-3.5 ${showPayment ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-3'}`}>
        {showPayment && kpis.pembayaran && (
          <div className="bg-white border border-warm-border rounded-2xl p-4 shadow-sm">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-semibold text-slate-500">Status Pembayaran</span>
              <StatusBadge
                meta={PEMBAYARAN_STATUS_META[kpis.pembayaran.status]}
                fallback={kpis.pembayaran.status}
              />
            </div>
            <div className="font-display font-extrabold text-navy-primary text-lg">
              {kpis.pembayaran.sisa_tagihan > 0
                ? `Sisa ${formatRupiah(kpis.pembayaran.sisa_tagihan)}`
                : kpis.pembayaran.total_biaya > 0
                  ? 'Lunas 100%'
                  : 'Belum Diatur'}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              Terbayar {formatRupiah(kpis.pembayaran.total_terbayar)} dari{' '}
              {formatRupiah(kpis.pembayaran.total_biaya)}
            </div>
            {kpis.pembayaran.jatuh_tempo && kpis.pembayaran.sisa_tagihan > 0 && (
              <div className="text-xs text-cta-terracottaDark font-medium mt-1">
                Jatuh tempo: {formatDateId(kpis.pembayaran.jatuh_tempo)}
              </div>
            )}
          </div>
        )}

        <div className="bg-white border border-warm-border rounded-2xl p-4 shadow-sm">
          <div className="text-xs font-semibold text-slate-500 mb-2">Kehadiran (Absensi)</div>
          <div className="font-display font-extrabold text-navy-primary text-2xl">
            {kpis.absensi.pct !== null ? `${kpis.absensi.pct}%` : '-'}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {kpis.absensi.total > 0
              ? `Hadir ${kpis.absensi.hadir} • Izin ${kpis.absensi.izin} • Sakit ${kpis.absensi.sakit} • Alfa ${kpis.absensi.alfa}`
              : 'Belum ada catatan pertemuan'}
          </div>
        </div>

        <div className="bg-white border border-warm-border rounded-2xl p-4 shadow-sm">
          <div className="text-xs font-semibold text-slate-500 mb-2">Materi &amp; Nilai Tugas</div>
          <div className="font-display font-extrabold text-navy-primary text-2xl">
            {kpis.tugas_tes.avg_nilai !== null ? `${kpis.tugas_tes.avg_nilai}` : '-'}
            <span className="text-xs font-normal text-slate-500 ml-1">rata-rata</span>
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Materi tuntas {kpis.materi.tuntas}/{kpis.materi.total} • Tugas selesai{' '}
            {kpis.tugas_tes.selesai}/{kpis.tugas_tes.total}
          </div>
        </div>

        <div className="bg-white border border-warm-border rounded-2xl p-4 shadow-sm">
          <div className="text-xs font-semibold text-slate-500 mb-2">Tugas Tambahan Alumni</div>
          <div className="font-display font-extrabold text-navy-primary text-2xl">
            {kpis.alumni_tasks.total > 0
              ? `${kpis.alumni_tasks.selesai}/${kpis.alumni_tasks.total}`
              : '0'}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {kpis.alumni_tasks.total > 0
              ? 'Proyek & pendampingan pasca-kelas selesai'
              : 'Belum ada penugasan alumni'}
          </div>
        </div>
      </div>

      {/* Kotak Sorotan Catatan Mentor Terbaru */}
      <div className="bg-amber-50/70 border border-amber-200/80 rounded-2xl p-4 sm:p-5">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-amber-900 mb-1.5">
          <span>Catatan Mentor Terbaru</span>
        </div>
        <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
          {safeProgress.mentor_note && safeProgress.mentor_note.trim()
            ? safeProgress.mentor_note
            : 'Belum ada catatan khusus dari mentor/instruktur saat ini.'}
        </p>
      </div>

      {/* Navigasi Tab 4 / 5 Pilar */}
      <div className="bg-white border border-warm-border rounded-2xl shadow-sm overflow-hidden">
        <div className="flex overflow-x-auto border-b border-warm-border bg-warm-alt/60 px-2 pt-2 gap-1">
          {tabs.map((tab) => {
            const active = currentTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2.5 rounded-t-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition flex items-center gap-1.5 ${
                  active
                    ? 'bg-white text-navy-primary border-t border-x border-warm-border -mb-px'
                    : 'text-slate-600 hover:text-navy-primary'
                }`}
              >
                <span>{tab.label}</span>
                <span className="text-[11px] px-1.5 py-0.5 rounded-full bg-warm-canvas text-slate-600">
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="p-4 sm:p-5">
          {currentTab === 'absensi' && (
            <div className="space-y-2.5">
              {sortedAbsensi.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-6">
                  Belum ada data absensi yang dicatat.
                </p>
              ) : (
                sortedAbsensi.map((row) => (
                  <div
                    key={row.id || `${row.tanggal}-${row.status}`}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3.5 rounded-xl bg-warm-canvas/70 border border-warm-border"
                  >
                    <div>
                      <div className="text-sm font-semibold text-navy-primary">
                        {formatDateId(row.tanggal)}
                      </div>
                      {row.catatan && (
                        <p className="text-xs text-slate-600 mt-0.5">{row.catatan}</p>
                      )}
                    </div>
                    <StatusBadge meta={ABSENSI_META[row.status]} fallback={row.status} />
                  </div>
                ))
              )}
            </div>
          )}

          {currentTab === 'materi' && (
            <div className="space-y-2.5">
              {sortedMateri.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-6">
                  Belum ada catatan penguasaan materi.
                </p>
              ) : (
                sortedMateri.map((row) => (
                  <div
                    key={row.id || `${row.tanggal}-${row.judul}`}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3.5 rounded-xl bg-warm-canvas/70 border border-warm-border"
                  >
                    <div>
                      <div className="text-sm font-semibold text-navy-primary">{row.judul}</div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {formatDateId(row.tanggal)}
                        {row.catatan ? ` • ${row.catatan}` : ''}
                      </div>
                    </div>
                    <StatusBadge meta={MATERI_META[row.status]} fallback={row.status} />
                  </div>
                ))
              )}
            </div>
          )}

          {currentTab === 'tugas' && (
            <div className="space-y-2.5">
              {sortedTugas.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-6">
                  Belum ada catatan tugas atau tes.
                </p>
              ) : (
                sortedTugas.map((row) => (
                  <div
                    key={row.id || `${row.tanggal}-${row.judul}`}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3.5 rounded-xl bg-warm-canvas/70 border border-warm-border"
                  >
                    <div>
                      <div className="text-sm font-semibold text-navy-primary">{row.judul}</div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {formatDateId(row.tanggal)} •{' '}
                        {TUGAS_SUMBER_META[row.sumber]?.label || row.sumber || 'Google Classroom'}
                        {row.catatan ? ` • ${row.catatan}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 self-start sm:self-center">
                      {row.nilai !== null && row.nilai !== undefined && (
                        <span className="px-2.5 py-0.5 rounded-lg bg-navy-soft text-navy-primary text-xs font-bold">
                          Nilai: {row.nilai}
                        </span>
                      )}
                      <StatusBadge meta={TUGAS_STATUS_META[row.status]} fallback={row.status} />
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {showPayment && currentTab === 'pembayaran' && (
            <div className="space-y-3">
              {kpis.pembayaran && (
                <div className="grid sm:grid-cols-3 gap-2.5 p-3.5 rounded-xl bg-navy-soft/40 border border-warm-border text-xs">
                  <div>
                    <div className="text-slate-500">Total Biaya Paket</div>
                    <div className="font-bold text-navy-primary text-sm mt-0.5">
                      {formatRupiah(kpis.pembayaran.total_biaya)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Total Terbayar</div>
                    <div className="font-bold text-emerald-700 text-sm mt-0.5">
                      {formatRupiah(kpis.pembayaran.total_terbayar)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Sisa Tagihan</div>
                    <div className="font-bold text-cta-terracottaDark text-sm mt-0.5">
                      {formatRupiah(kpis.pembayaran.sisa_tagihan)}
                    </div>
                  </div>
                </div>
              )}

              {sortedPembayaran.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-6">
                  Belum ada riwayat pembayaran yang dicatat.
                </p>
              ) : (
                sortedPembayaran.map((tx) => (
                  <div
                    key={tx.id || `${tx.tanggal}-${tx.nominal}`}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3.5 rounded-xl bg-warm-canvas/70 border border-warm-border"
                  >
                    <div>
                      <div className="text-sm font-semibold text-navy-primary">
                        {PEMBAYARAN_JENIS_META[tx.jenis]?.label || tx.jenis} —{' '}
                        {formatRupiah(tx.nominal)}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {formatDateId(tx.tanggal)} •{' '}
                        {PEMBAYARAN_METODE_META[tx.metode]?.label || tx.metode}
                        {tx.catatan ? ` • ${tx.catatan}` : ''}
                      </div>
                    </div>
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 self-start sm:self-center">
                      Tercatat
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          {currentTab === 'alumni' && (
            <div className="space-y-2.5">
              {sortedAlumni.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-6">
                  Belum ada tugas tambahan alumni.
                </p>
              ) : (
                sortedAlumni.map((row) => (
                  <div
                    key={row.id || `${row.tanggal}-${row.judul}`}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3.5 rounded-xl bg-warm-canvas/70 border border-warm-border"
                  >
                    <div>
                      <div className="text-sm font-semibold text-navy-primary">{row.judul}</div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {formatDateId(row.tanggal)}
                        {row.catatan ? ` • ${row.catatan}` : ''}
                      </div>
                      {row.tautan && (
                        <a
                          href={row.tautan}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-block text-xs font-semibold text-navy-primary hover:underline mt-1"
                        >
                          Buka Tautan Karya / Tugas ↗
                        </a>
                      )}
                    </div>
                    <div className="flex items-center gap-2 self-start sm:self-center">
                      {row.nilai !== null && row.nilai !== undefined && (
                        <span className="px-2.5 py-0.5 rounded-lg bg-navy-soft text-navy-primary text-xs font-bold">
                          Nilai: {row.nilai}
                        </span>
                      )}
                      <StatusBadge meta={ALUMNI_TASK_META[row.status]} fallback={row.status} />
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
