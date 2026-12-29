import {
  HOURS_PER_MEETING,
  MAX_DAILY_SESSIONS,
  MAX_STUDENTS_PER_SESSION,
  MEETINGS_PER_BATCH,
  PROGRAM_META,
  SCENARIO_PRESETS,
  formatDecimalId,
  formatRupiah,
} from '../../lib/targetCalculator';

function parseSafeNumber(value, fallback = 0) {
  const cleaned = String(value ?? '').replace(/[^\d]/g, '');
  if (!cleaned) return fallback;
  const parsed = Number.parseInt(cleaned, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export default function TargetForwardPanel({
  sim,
  forward,
  onUpdateSim,
  onApplyPreset,
  onStepSession,
}) {
  const chartItems = [
    ...forward.programBreakdown.map((prog) => ({
      id: `rev-${prog.key}`,
      label: `Omzet ${prog.shortLabel}`,
      value: prog.revenue,
      barClass: prog.colorClass,
      sublabel: `${prog.sessions} sesi • ${formatDecimalId(prog.students, 1)} siswa`,
    })),
    {
      id: 'total-cost',
      label: 'Total Biaya Operasional',
      value: forward.totalCost,
      barClass: 'bg-slate-500',
      sublabel: `Tetap ${formatRupiah(forward.fixedCostTotal)} + Honor ${formatRupiah(forward.instructorCostTotal)}`,
    },
    {
      id: 'net-profit',
      label: 'Laba Bersih Bulanan',
      value: forward.netProfit,
      barClass: forward.netProfit >= 0 ? 'bg-status-green' : 'bg-rose-600',
      sublabel: `Margin bersih ${formatDecimalId(forward.netMarginPct, 1)}%`,
    },
  ];

  const maxChartValue = Math.max(
    1,
    ...chartItems.map((item) => Math.abs(item.value))
  );

  return (
    <section aria-label="Simulasi Maju Omzet dan Biaya" className="space-y-6">
      {/* Header Bagian A + Preset Skenario Cepat */}
      <div className="bg-white border border-warm-border rounded-2xl p-5 sm:p-6 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-navy-soft text-navy-primary mb-1.5">
              Bagian A • Simulasi Maju (100% Client-Side)
            </span>
            <h2 className="font-display font-extrabold text-navy-primary text-lg">
              Parameter Operasional &amp; Campuran Program
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              Ubah hari kerja, tarif, biaya tetap, dan alokasi sesi harian secara instan (0 Read D1).
            </p>
          </div>
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-warm-canvas border border-warm-border text-xs font-semibold text-navy-primary shrink-0">
            <span>Total Sesi Aktif:</span>
            <span
              className={`px-2 py-0.5 rounded-lg font-bold ${
                forward.totalSessions >= MAX_DAILY_SESSIONS
                  ? 'bg-cta-terracotta text-white'
                  : 'bg-navy-primary text-white'
              }`}
            >
              {forward.totalSessions} / {MAX_DAILY_SESSIONS} sesi/hari
            </span>
          </div>
        </div>

        {/* Preset Skenario Cepat */}
        <div>
          <div className="text-xs font-semibold text-slate-600 mb-2">
            Preset Skenario Cepat:
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
            {SCENARIO_PRESETS.map((preset) => {
              const isSelected =
                sim.sessions.perkantoran === preset.sessions.perkantoran &&
                sim.sessions.robotika === preset.sessions.robotika &&
                sim.sessions.bisnis_erp === preset.sessions.bisnis_erp;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onApplyPreset(preset.sessions)}
                  className={`text-left rounded-xl p-3 border transition ${
                    isSelected
                      ? 'bg-navy-primary text-white border-navy-primary shadow-sm'
                      : 'bg-warm-canvas hover:bg-warm-alt text-navy-primary border-warm-border'
                  }`}
                >
                  <div className="font-display font-bold text-xs leading-snug">
                    {preset.label}
                  </div>
                  <div
                    className={`text-[11px] mt-0.5 ${
                      isSelected ? 'text-white/80' : 'text-slate-500'
                    }`}
                  >
                    {preset.description}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Grid Parameter Dasar & Alokasi Slot */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-2 border-t border-warm-border">
          {/* Kolom Kiri: Alokasi Slot Harian & Rata-rata Siswa */}
          <div className="lg:col-span-7 space-y-4">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Alokasi Slot Harian &amp; Tarif Program (Maks. {MAX_DAILY_SESSIONS} Sesi/Hari)
            </div>

            <div className="space-y-3">
              {PROGRAM_META.map((prog) => {
                const count = sim.sessions[prog.key];
                const fee = sim.fees[prog.key];
                const canIncrement = forward.totalSessions < MAX_DAILY_SESSIONS;
                const canDecrement = count > 0;
                return (
                  <div
                    key={prog.key}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-warm-canvas border border-warm-border"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={`w-2.5 h-2.5 rounded-full ${prog.colorClass}`} />
                        <span className="font-display font-bold text-sm text-navy-primary">
                          {prog.label}
                        </span>
                      </div>
                      <div className="mt-2 flex items-center gap-2">
                        <label
                          htmlFor={`fee-${prog.key}`}
                          className="text-[11px] text-slate-500 shrink-0"
                        >
                          Tarif/siswa (Rp):
                        </label>
                        <input
                          id={`fee-${prog.key}`}
                          type="number"
                          min={0}
                          step={25000}
                          value={fee}
                          onChange={(e) =>
                            onUpdateSim((prev) => ({
                              ...prev,
                              fees: {
                                ...prev.fees,
                                [prog.key]: parseSafeNumber(e.target.value, 0),
                              },
                            }))
                          }
                          className="w-32 px-2.5 py-1 rounded-lg border border-warm-border bg-white text-xs font-semibold text-navy-primary focus:outline-none focus:ring-2 focus:ring-navy-primary/25"
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                      <button
                        type="button"
                        aria-label={`Kurangi sesi ${prog.label}`}
                        disabled={!canDecrement}
                        onClick={() => onStepSession(prog.key, -1)}
                        className="w-8 h-8 rounded-lg border border-warm-border bg-white hover:bg-warm-alt text-navy-primary font-bold disabled:opacity-40 transition"
                      >
                        −
                      </button>
                      <span className="w-16 text-center font-display font-extrabold text-sm text-navy-primary">
                        {count} sesi
                      </span>
                      <button
                        type="button"
                        aria-label={`Tambah sesi ${prog.label}`}
                        disabled={!canIncrement}
                        onClick={() => onStepSession(prog.key, 1)}
                        className="w-8 h-8 rounded-lg border border-warm-border bg-white hover:bg-warm-alt text-navy-primary font-bold disabled:opacity-40 transition"
                      >
                        +
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Slider Rata-rata Siswa per Sesi */}
            <div className="p-4 rounded-xl bg-navy-soft/60 border border-navy-primary/15 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="avg-students-slider"
                  className="text-xs sm:text-sm font-bold text-navy-primary"
                >
                  Rata-rata Siswa per Sesi
                </label>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-navy-primary text-white text-xs font-bold">
                    {sim.avgStudentsPerSession} / {MAX_STUDENTS_PER_SESSION} siswa
                  </span>
                  <span className="text-[11px] font-semibold text-slate-600">
                    ({Math.round((sim.avgStudentsPerSession / MAX_STUDENTS_PER_SESSION) * 100)}% okupansi)
                  </span>
                </div>
              </div>
              <input
                id="avg-students-slider"
                type="range"
                min={1}
                max={MAX_STUDENTS_PER_SESSION}
                step={1}
                value={sim.avgStudentsPerSession}
                onChange={(e) =>
                  onUpdateSim((prev) => ({
                    ...prev,
                    avgStudentsPerSession: Number(e.target.value),
                  }))
                }
                className="w-full accent-navy-primary cursor-pointer"
              />
              <div className="flex justify-between text-[11px] text-slate-500 font-medium">
                <span>1 siswa</span>
                <span>4 (50%)</span>
                <span>6 (75% Sehat)</span>
                <span>8 (Penuh)</span>
              </div>
            </div>
          </div>

          {/* Kolom Kanan: Hari Kerja, Honor & Biaya Tetap */}
          <div className="lg:col-span-5 space-y-4">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Parameter Waktu &amp; Biaya Operasional
            </div>

            {/* Hari Kerja & Rasio Angkatan */}
            <div className="p-3.5 rounded-xl bg-warm-canvas border border-warm-border space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="working-days" className="text-xs font-semibold text-navy-primary">
                  Hari Kerja Aktif / Bulan (Senin–Jumat)
                </label>
                <span className="text-xs font-extrabold text-navy-primary">
                  {sim.workingDays} hari
                </span>
              </div>
              <input
                id="working-days"
                type="range"
                min={20}
                max={23}
                step={1}
                value={sim.workingDays}
                onChange={(e) =>
                  onUpdateSim((prev) => ({
                    ...prev,
                    workingDays: Number(e.target.value),
                  }))
                }
                className="w-full accent-cta-terracotta cursor-pointer"
              />
              <div className="grid grid-cols-3 gap-2 text-center text-[11px] bg-white rounded-lg p-2 border border-warm-border">
                <div>
                  <div className="text-slate-500">Durasi</div>
                  <div className="font-bold text-navy-primary">{HOURS_PER_MEETING} jam/sesi</div>
                </div>
                <div>
                  <div className="text-slate-500">1 Angkatan</div>
                  <div className="font-bold text-navy-primary">{MEETINGS_PER_BATCH} pertemuan</div>
                </div>
                <div>
                  <div className="text-slate-500">Angkatan/Slot</div>
                  <div className="font-bold text-cta-terracotta">
                    {formatDecimalId(forward.batchesPerSlot, 2)}x
                  </div>
                </div>
              </div>
            </div>

            {/* Honor Instruktur */}
            <div className="p-3.5 rounded-xl bg-warm-canvas border border-warm-border space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="instructor-fee" className="text-xs font-semibold text-navy-primary">
                  Honor Instruktur / Jam (Rp)
                </label>
                <span className="text-[11px] font-semibold text-slate-600">
                  {formatRupiah(forward.instructorCostPerMeeting)}/pertemuan
                </span>
              </div>
              <input
                id="instructor-fee"
                type="number"
                min={0}
                step={1000}
                value={sim.instructorFeePerHour}
                onChange={(e) =>
                  onUpdateSim((prev) => ({
                    ...prev,
                    instructorFeePerHour: parseSafeNumber(e.target.value, 0),
                  }))
                }
                className="w-full px-3 py-1.5 rounded-lg border border-warm-border bg-white text-xs font-semibold text-navy-primary focus:outline-none focus:ring-2 focus:ring-navy-primary/25"
              />
              <div className="text-[11px] text-slate-500">
                Total honor ({forward.totalSessions} sesi × {sim.workingDays} hari):{' '}
                <strong className="text-navy-primary">
                  {formatRupiah(forward.instructorCostTotal)}
                </strong>
              </div>
            </div>

            {/* Rincian Biaya Tetap */}
            <div className="p-3.5 rounded-xl bg-warm-canvas border border-warm-border space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-navy-primary">
                  Biaya Operasional Tetap / Bulan
                </span>
                <span className="text-xs font-extrabold text-navy-primary">
                  {formatRupiah(forward.fixedCostTotal)}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label htmlFor="cost-electricity" className="block text-[11px] text-slate-500 mb-1">
                    Listrik (Rp)
                  </label>
                  <input
                    id="cost-electricity"
                    type="number"
                    min={0}
                    step={10000}
                    value={sim.fixedCosts.electricity}
                    onChange={(e) =>
                      onUpdateSim((prev) => ({
                        ...prev,
                        fixedCosts: {
                          ...prev.fixedCosts,
                          electricity: parseSafeNumber(e.target.value, 0),
                        },
                      }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-warm-border bg-white text-xs font-semibold text-navy-primary"
                  />
                </div>
                <div>
                  <label htmlFor="cost-internet" className="block text-[11px] text-slate-500 mb-1">
                    Internet (Rp)
                  </label>
                  <input
                    id="cost-internet"
                    type="number"
                    min={0}
                    step={10000}
                    value={sim.fixedCosts.internet}
                    onChange={(e) =>
                      onUpdateSim((prev) => ({
                        ...prev,
                        fixedCosts: {
                          ...prev.fixedCosts,
                          internet: parseSafeNumber(e.target.value, 0),
                        },
                      }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-warm-border bg-white text-xs font-semibold text-navy-primary"
                  />
                </div>
                <div>
                  <label htmlFor="cost-ai" className="block text-[11px] text-slate-500 mb-1">
                    Langganan AI (Rp)
                  </label>
                  <input
                    id="cost-ai"
                    type="number"
                    min={0}
                    step={10000}
                    value={sim.fixedCosts.aiSubscription}
                    onChange={(e) =>
                      onUpdateSim((prev) => ({
                        ...prev,
                        fixedCosts: {
                          ...prev.fixedCosts,
                          aiSubscription: parseSafeNumber(e.target.value, 0),
                        },
                      }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-warm-border bg-white text-xs font-semibold text-navy-primary"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 4 Kartu KPI Utama */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-warm-border rounded-2xl p-4 shadow-sm">
          <div className="text-xs font-semibold text-slate-500">Omzet Bulanan</div>
          <div className="font-display font-extrabold text-xl text-navy-primary mt-1">
            {formatRupiah(forward.totalRevenue)}
          </div>
          <div className="text-[11px] text-slate-600 mt-1.5">
            Tarif tertimbang:{' '}
            <strong className="text-navy-primary">
              {formatRupiah(forward.weightedAvgFee)}/siswa
            </strong>
          </div>
        </div>

        <div className="bg-white border border-warm-border rounded-2xl p-4 shadow-sm">
          <div className="text-xs font-semibold text-slate-500">Total Biaya Operasional</div>
          <div className="font-display font-extrabold text-xl text-slate-800 mt-1">
            {formatRupiah(forward.totalCost)}
          </div>
          <div className="text-[11px] text-slate-600 mt-1.5">
            Tetap {formatRupiah(forward.fixedCostTotal)} + Honor{' '}
            {formatRupiah(forward.instructorCostTotal)}
          </div>
        </div>

        <div
          className={`border rounded-2xl p-4 shadow-sm ${
            forward.netProfit >= 0
              ? 'bg-status-greenSoft border-status-green/30'
              : 'bg-rose-50 border-rose-200'
          }`}
        >
          <div className="text-xs font-semibold text-slate-600">Laba Bersih Bulanan</div>
          <div
            className={`font-display font-extrabold text-xl mt-1 ${
              forward.netProfit >= 0 ? 'text-status-green' : 'text-rose-700'
            }`}
          >
            {formatRupiah(forward.netProfit)}
          </div>
          <div className="text-[11px] text-slate-700 mt-1.5">
            Margin bersih:{' '}
            <strong>{formatDecimalId(forward.netMarginPct, 1)}%</strong>
          </div>
        </div>

        <div className="bg-white border border-warm-border rounded-2xl p-4 shadow-sm">
          <div className="text-xs font-semibold text-slate-500">Total Siswa / Bulan</div>
          <div className="font-display font-extrabold text-xl text-navy-primary mt-1">
            {formatDecimalId(forward.totalStudents, 1)} siswa
          </div>
          <div className="text-[11px] text-slate-600 mt-1.5">
            Titik Impas (BEP):{' '}
            <strong className="text-cta-terracotta">{forward.bepStudents} siswa</strong>
          </div>
        </div>
      </div>

      {/* Grafik Batang Perbandingan + Tabel Ringkasan Okupansi */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Grafik Batang Perbandingan */}
        <div className="lg:col-span-6 bg-white border border-warm-border rounded-2xl p-5 shadow-sm space-y-4">
          <div>
            <h3 className="font-display font-bold text-navy-primary text-base">
              Perbandingan Omzet, Biaya &amp; Laba Bersih
            </h3>
            <p className="text-xs text-slate-500">
              Rincian kontribusi tiap program dibandingkan total biaya operasional.
            </p>
          </div>
          <div className="space-y-3.5">
            {chartItems.map((item) => {
              const widthPct = Math.min(
                100,
                Math.max(item.value === 0 ? 0 : 4, Math.round((Math.abs(item.value) / maxChartValue) * 100))
              );
              return (
                <div key={item.id} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-navy-primary">{item.label}</span>
                    <span
                      className={`font-bold ${
                        item.value < 0 ? 'text-rose-700' : 'text-navy-primary'
                      }`}
                    >
                      {formatRupiah(item.value)}
                    </span>
                  </div>
                  <div className="h-3 w-full rounded-full bg-warm-alt overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${item.barClass}`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                  <div className="text-[11px] text-slate-500">{item.sublabel}</div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Tabel Ringkasan Okupansi */}
        <div className="lg:col-span-6 bg-white border border-warm-border rounded-2xl p-5 shadow-sm space-y-4">
          <div>
            <h3 className="font-display font-bold text-navy-primary text-base">
              Ringkasan Skenario Okupansi ({forward.totalSessions} Sesi/Hari)
            </h3>
            <p className="text-xs text-slate-500">
              Perbandingan proyeksi bulanan pada tingkat keterisian kelas 50%, 75%, dan 100%.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-warm-border text-slate-500">
                  <th className="py-2 pr-2 font-semibold">Skenario</th>
                  <th className="py-2 px-2 font-semibold text-right">Siswa/Bln</th>
                  <th className="py-2 px-2 font-semibold text-right">Omzet</th>
                  <th className="py-2 pl-2 font-semibold text-right">Laba Bersih</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-warm-border/70">
                {forward.occupancyTable.map((row) => {
                  const isCurrentTier = sim.avgStudentsPerSession === row.studentsPerSession;
                  return (
                    <tr
                      key={row.key}
                      className={isCurrentTier ? 'bg-navy-soft/50 font-semibold' : ''}
                    >
                      <td className="py-2.5 pr-2 text-navy-primary">
                        <div>{row.label}</div>
                        <div className="text-[11px] text-slate-500 font-normal">
                          {row.studentsPerSession} siswa/sesi
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-right text-slate-700">
                        {formatDecimalId(row.students, 1)}
                      </td>
                      <td className="py-2.5 px-2 text-right text-navy-primary">
                        {formatRupiah(row.revenue)}
                      </td>
                      <td
                        className={`py-2.5 pl-2 text-right font-bold ${
                          row.netProfit >= 0 ? 'text-status-green' : 'text-rose-700'
                        }`}
                      >
                        {formatRupiah(row.netProfit)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}
