import {
  MAX_DAILY_SESSIONS,
  TARGET_PROFIT_PRESETS,
  formatDecimalId,
  formatRupiah,
} from '../../lib/targetCalculator';

function parseSafeRupiah(value) {
  const cleaned = String(value ?? '').replace(/[^\d]/g, '');
  if (!cleaned) return 0;
  const parsed = Number.parseInt(cleaned, 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

export default function TargetReversePanel({ sim, forward, reverse, onTargetChange }) {
  const { chosen, overCapacity, maxSingleRoomCapacity, currentDiffStudents } = reverse;
  const isSurplus = currentDiffStudents >= 0;

  return (
    <section
      aria-label="Kalkulator Target Laba Bersih Terbalik"
      className="bg-white border border-warm-border rounded-2xl p-5 sm:p-6 shadow-sm space-y-5"
    >
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-cta-terracottaSoft text-cta-terracottaDark mb-1.5">
            Bagian B • Reverse Calculator
          </span>
          <h2 className="font-display font-extrabold text-navy-primary text-lg">
            Kalkulator Target Laba Bersih Terbalik
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Masukkan target laba bersih bulanan untuk menghitung otomatis minimal sesi harian dan jumlah siswa yang dibutuhkan.
          </p>
        </div>

        <div className="w-full lg:w-80 space-y-2">
          <label
            htmlFor="target-net-profit"
            className="block text-xs font-bold text-navy-primary"
          >
            Target Laba Bersih Bulanan (Rp)
          </label>
          <input
            id="target-net-profit"
            type="number"
            min={0}
            step={500000}
            value={sim.targetNetProfit}
            onChange={(e) => onTargetChange(parseSafeRupiah(e.target.value))}
            className="w-full px-3.5 py-2 rounded-xl border border-warm-border bg-warm-canvas font-display font-extrabold text-base text-navy-primary focus:outline-none focus:ring-2 focus:ring-cta-terracotta/30"
          />
          <div className="flex flex-wrap gap-1.5">
            {TARGET_PROFIT_PRESETS.map((amount) => {
              const active = sim.targetNetProfit === amount;
              return (
                <button
                  key={amount}
                  type="button"
                  onClick={() => onTargetChange(amount)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                    active
                      ? 'bg-cta-terracotta text-white border-cta-terracotta'
                      : 'bg-warm-canvas hover:bg-warm-alt text-navy-primary border-warm-border'
                  }`}
                >
                  Rp {(amount / 1000000).toLocaleString('id-ID')} Jt
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Peringatan Batas Kapasitas 1 Ruang Kelas */}
      {overCapacity && (
        <div
          role="alert"
          className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950 space-y-1"
        >
          <div className="font-display font-bold text-sm flex items-center gap-2">
            <span>Peringatan Batas Kapasitas Ruang Kelas</span>
          </div>
          <p className="text-xs leading-relaxed">
            Target laba bersih <strong>{formatRupiah(sim.targetNetProfit)}</strong> membutuhkan{' '}
            <strong>{chosen.requiredStudents} siswa/bulan</strong> (pada tarif tertimbang{' '}
            <strong>{formatRupiah(forward.weightedAvgFee)}</strong>), yang melampaui kapasitas maksimal 1 ruang kelas untuk {MAX_DAILY_SESSIONS} sesi/hari (
            <strong>{formatDecimalId(maxSingleRoomCapacity, 0)} siswa/bulan</strong> pada {sim.workingDays} hari kerja).
            Pertimbangkan untuk menaikkan tarif rata-rata (misalnya memperbanyak slot Aplikasi Bisnis/ERP) atau menambah ruang kelas/jam operasional.
          </p>
        </div>
      )}

      {/* 4 Kartu Hasil Hitung Mundur */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl border border-warm-border bg-warm-canvas p-4">
          <div className="text-xs font-semibold text-slate-500">
            Omzet Minimal Harus Dicapai
          </div>
          <div className="font-display font-extrabold text-lg text-navy-primary mt-1">
            {formatRupiah(chosen.requiredRevenue)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Target + biaya {chosen.sessions} sesi ({formatRupiah(chosen.totalCost)})
          </div>
        </div>

        <div className="rounded-xl border border-warm-border bg-warm-canvas p-4">
          <div className="text-xs font-semibold text-slate-500">
            Total Siswa Minimal Dibutuhkan
          </div>
          <div className="font-display font-extrabold text-lg text-cta-terracotta mt-1">
            {chosen.requiredStudents} siswa / bulan
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Rata-rata {formatDecimalId(chosen.exactAvgPerSession, 1)} siswa/sesi (≈ {chosen.ceilAvgPerSession} siswa)
          </div>
        </div>

        <div className="rounded-xl border border-navy-primary/20 bg-navy-soft/60 p-4">
          <div className="text-xs font-semibold text-navy-primary">
            Rekomendasi Jumlah Sesi Harian
          </div>
          <div className="font-display font-bold text-sm text-navy-primary mt-1.5 leading-snug">
            {overCapacity
              ? `Penuh ${MAX_DAILY_SESSIONS} sesi/hari belum cukup (butuh > ${formatDecimalId(maxSingleRoomCapacity, 0)} siswa)`
              : `Minimal buka ${chosen.sessions} sesi/hari dengan rata-rata ${chosen.ceilAvgPerSession} siswa/sesi`}
          </div>
        </div>

        <div
          className={`rounded-xl border p-4 ${
            isSurplus
              ? 'border-status-green/30 bg-status-greenSoft'
              : 'border-cta-honey bg-cta-honeySoft'
          }`}
        >
          <div className="text-xs font-semibold text-slate-600">
            Selisih vs. Simulasi Saat Ini
          </div>
          <div
            className={`font-display font-extrabold text-lg mt-1 ${
              isSurplus ? 'text-status-green' : 'text-cta-terracottaDark'
            }`}
          >
            {isSurplus
              ? `Surplus +${currentDiffStudents} siswa`
              : `Kurang ${Math.abs(currentDiffStudents)} siswa`}
          </div>
          <div className="text-[11px] text-slate-600 mt-1">
            Simulasi saat ini: {formatDecimalId(forward.totalStudents, 1)} siswa/bulan
          </div>
        </div>
      </div>

      {/* Ringkasan Kelayakan 1-4 Sesi */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
        {reverse.evaluations.map((ev) => {
          const isChosen = ev.sessions === chosen.sessions && !overCapacity;
          return (
            <div
              key={ev.sessions}
              className={`rounded-xl p-3 border text-xs ${
                isChosen
                  ? 'border-navy-primary bg-navy-primary text-white'
                  : ev.feasible
                    ? 'border-status-green/30 bg-status-greenSoft/60 text-navy-primary'
                    : 'border-warm-border bg-warm-canvas text-slate-500'
              }`}
            >
              <div className="flex items-center justify-between font-bold">
                <span>{ev.sessions} Sesi/Hari</span>
                <span>{ev.feasible ? 'Cukup' : 'Kurang'}</span>
              </div>
              <div className={`text-[11px] mt-1 ${isChosen ? 'text-white/85' : ''}`}>
                Butuh {ev.requiredStudents} / maks {formatDecimalId(ev.maxCapacityStudents, 0)} siswa
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
