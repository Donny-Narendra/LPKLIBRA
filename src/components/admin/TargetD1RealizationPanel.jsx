import { formatDecimalId } from '../../lib/targetCalculator';

function formatTimeId(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString('id-ID', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const TRACK_LABELS = {
  perkantoran: 'Perkantoran',
  robotika: 'Robotika',
  bisnis_erp: 'Bisnis / ERP',
};

export default function TargetD1RealizationPanel({
  d1Data,
  loading,
  error,
  requiredStudents,
  onFetch,
  onApplyToSimulator,
  appliedNotice,
}) {
  const summary = d1Data?.summary || null;
  const activeClasses = Array.isArray(d1Data?.active_classes) ? d1Data.active_classes : [];
  const rowsRead = Number(d1Data?.meta?.rows_read ?? 0);
  const totalActiveStudents = Number(summary?.total_active_students ?? 0);
  const gapToTarget = requiredStudents - totalActiveStudents;

  return (
    <section
      aria-label="Perbandingan Realisasi Kelas Aktif Cloudflare D1"
      className="bg-white border border-warm-border rounded-2xl p-5 sm:p-6 shadow-sm space-y-4"
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-status-greenSoft text-status-green mb-1.5">
            Bagian C • Koneksi On-Demand Cloudflare D1
          </span>
          <h2 className="font-display font-extrabold text-navy-primary text-lg">
            Bandingkan dengan Realisasi Kelas Aktif D1
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Data tidak pernah ditarik otomatis. Klik tombol di samping untuk menarik maksimal 20 kelas aktif (1 kueri ringkas, 0 Write D1).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!d1Data ? (
            <>
              <span className="inline-flex items-center px-3 py-1.5 rounded-full bg-warm-canvas border border-warm-border text-slate-600 text-xs font-semibold">
                Belum ditarik (0 Read D1)
              </span>
              <button
                type="button"
                onClick={onFetch}
                disabled={loading}
                className="inline-flex items-center justify-center px-4 py-2 rounded-xl bg-navy-primary hover:bg-navy-dark text-white text-xs font-bold transition disabled:opacity-60"
              >
                {loading ? 'Menarik Data D1...' : 'Tarik Realisasi Kelas Aktif'}
              </button>
            </>
          ) : (
            <>
              <span className="inline-flex items-center px-3 py-1.5 rounded-full bg-status-greenSoft border border-status-green/30 text-status-green text-xs font-bold">
                Terbaca {rowsRead} baris D1 • 0 Write
              </span>
              <button
                type="button"
                onClick={onApplyToSimulator}
                className="inline-flex items-center justify-center px-3.5 py-2 rounded-xl bg-cta-terracotta hover:bg-cta-terracottaDark text-white text-xs font-bold transition"
              >
                Terapkan ke Simulator
              </button>
              <button
                type="button"
                onClick={onFetch}
                disabled={loading}
                className="inline-flex items-center justify-center px-3.5 py-2 rounded-xl border border-warm-border bg-warm-canvas hover:bg-warm-alt text-navy-primary text-xs font-bold transition disabled:opacity-60"
              >
                {loading ? 'Menyegarkan...' : 'Segarkan Data D1'}
              </button>
            </>
          )}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 font-medium"
        >
          {error}
        </div>
      )}

      {appliedNotice && (
        <div className="rounded-xl border border-status-green/30 bg-status-greenSoft px-4 py-2.5 text-xs text-status-green font-semibold">
          {appliedNotice}
        </div>
      )}

      {summary && (
        <div className="space-y-4 pt-2 border-t border-warm-border">
          {/* 4 Metrik Realisasi vs Target */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
            <div className="rounded-xl bg-warm-canvas border border-warm-border p-3.5">
              <div className="text-[11px] font-semibold text-slate-500">
                Kelas Aktif Saat Ini
              </div>
              <div className="font-display font-extrabold text-xl text-navy-primary mt-0.5">
                {summary.active_class_count} kelas
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Diperbarui: {formatTimeId(summary.fetched_at)}
              </div>
            </div>

            <div className="rounded-xl bg-warm-canvas border border-warm-border p-3.5">
              <div className="text-[11px] font-semibold text-slate-500">
                Total Siswa Aktif Terdaftar
              </div>
              <div className="font-display font-extrabold text-xl text-navy-primary mt-0.5">
                {totalActiveStudents} siswa
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Dari {summary.active_class_count} kelas berstatus aktif
              </div>
            </div>

            <div className="rounded-xl bg-warm-canvas border border-warm-border p-3.5">
              <div className="text-[11px] font-semibold text-slate-500">
                Rata-rata Siswa / Kelas
              </div>
              <div className="font-display font-extrabold text-xl text-navy-primary mt-0.5">
                {formatDecimalId(summary.avg_students_per_class, 1)} siswa
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Kapasitas standar: 8 siswa/sesi
              </div>
            </div>

            <div
              className={`rounded-xl border p-3.5 ${
                gapToTarget <= 0
                  ? 'bg-status-greenSoft border-status-green/30'
                  : 'bg-cta-honeySoft border-cta-honey'
              }`}
            >
              <div className="text-[11px] font-semibold text-slate-600">
                Realisasi vs. Target ({requiredStudents} siswa)
              </div>
              <div
                className={`font-display font-extrabold text-lg mt-0.5 ${
                  gapToTarget <= 0 ? 'text-status-green' : 'text-cta-terracottaDark'
                }`}
              >
                {gapToTarget <= 0
                  ? `Tercapai (+${Math.abs(gapToTarget)} siswa)`
                  : `Perlu rekrut +${gapToTarget} siswa`}
              </div>
              <div className="text-[11px] text-slate-600 mt-1">
                {gapToTarget <= 0
                  ? 'Jumlah siswa aktif sudah memenuhi target laba bersih.'
                  : 'Selisih siswa untuk mencapai target laba bersih.'}
              </div>
            </div>
          </div>

          {/* Daftar Ringkas Kelas Aktif */}
          {activeClasses.length === 0 ? (
            <div className="rounded-xl border border-warm-border bg-warm-canvas p-4 text-xs text-slate-600 text-center">
              Belum ada kelas berstatus <strong>aktif</strong> di database Cloudflare D1.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-warm-border text-slate-500">
                    <th className="py-2 pr-3 font-semibold">Kode Kelas</th>
                    <th className="py-2 px-3 font-semibold">Program</th>
                    <th className="py-2 px-3 font-semibold">Jadwal / Sesi</th>
                    <th className="py-2 pl-3 font-semibold text-right">Siswa Aktif</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-warm-border/70">
                  {activeClasses.map((cls) => (
                    <tr key={cls.id}>
                      <td className="py-2 pr-3 font-bold text-navy-primary whitespace-nowrap">
                        {cls.batch_code || cls.id}
                      </td>
                      <td className="py-2 px-3 text-slate-700">
                        <div>{cls.program_name}</div>
                        {cls.track_code && (
                          <span className="text-[10px] font-semibold text-slate-500">
                            {TRACK_LABELS[cls.track_code] || cls.track_code}
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-3 text-slate-600">
                        {cls.schedule_text || '-'}
                      </td>
                      <td className="py-2 pl-3 text-right font-bold text-navy-primary whitespace-nowrap">
                        {cls.active_students_count} / {cls.max_capacity}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
