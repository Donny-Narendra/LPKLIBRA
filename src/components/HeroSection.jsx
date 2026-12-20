import { TRUST_ITEMS, waUrl } from '../data/siteContent';

export default function HeroSection() {
  return (
    <section className="bg-white border-b border-slate-200">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-12 sm:py-16 lg:py-20 grid lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-7">
          <div className="inline-flex items-center gap-2 bg-brand-blueLight text-brand-blue text-xs font-semibold px-3 py-1.5 rounded-full mb-5">
            <span className="w-2 h-2 rounded-full bg-brand-green" />
            Terdaftar Resmi • Mendukung Pendidikan STEM di Ngawi sejak 2007
          </div>
          <h1 className="font-display font-extrabold text-brand-navy text-3xl sm:text-4xl lg:text-[46px] leading-tight tracking-tight mb-5">
            Kuasai Skill Komputer Siap Kerja dalam{' '}
            <span className="text-brand-blue">3 Minggu</span> — Setara Kursus 6 Bulan.
          </h1>
          <p className="text-slate-600 text-base sm:text-lg leading-relaxed mb-7 max-w-2xl">
            Pelatihan kilat praktis dengan kelas kecil maksimal{' '}
            <strong>8 peserta</strong>. Laptop dan internet cepat sudah disediakan.
            Biaya <strong>Rp500.000 all-in</strong> termasuk sertifikat resmi NPSN &amp; VIN.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 mb-8">
            <a
              href={waUrl(
                'Halo Admin LPK Libra Ngawi, saya ingin cek kuota batch minggu ini.',
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center bg-brand-green hover:bg-brand-greenDark text-white font-semibold px-6 py-3.5 rounded-lg transition shadow-sm text-center"
            >
              Cek Kuota &amp; Daftar (WhatsApp)
            </a>
            <a
              href="#biaya"
              className="inline-flex items-center justify-center border border-brand-blue text-brand-blue hover:bg-brand-blueLight font-semibold px-6 py-3.5 rounded-lg transition text-center"
            >
              Lihat Kurikulum &amp; Jadwal
            </a>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-slate-100">
            {TRUST_ITEMS.map((item) => (
              <div
                key={item.label}
                className="bg-brand-canvas border border-slate-200 rounded-lg px-3 py-2.5"
              >
                <div
                  className={`font-display font-bold text-base ${
                    item.highlight ? 'text-amber-600' : 'text-brand-navy'
                  }`}
                >
                  {item.value}
                </div>
                <div className="text-xs text-slate-500">{item.label}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="bg-brand-blue text-white rounded-2xl p-6 sm:p-8 shadow-xl">
            <div className="text-xs font-semibold uppercase tracking-wider text-blue-200 mb-2">
              Program Unggulan
            </div>
            <h2 className="font-display font-bold text-2xl sm:text-3xl mb-2">
              Cendekiawan Digital
            </h2>
            <p className="text-blue-100 text-sm mb-6">
              Kurikulum padat 3 minggu yang dirancang khusus agar peserta langsung
              mahir praktik kerja dan bisnis.
            </p>
            <div className="space-y-3 text-sm mb-6">
              <div className="flex items-start gap-3 bg-white/10 rounded-xl p-3">
                <span className="text-emerald-300 font-bold">✓</span>
                <div>
                  <span className="font-semibold">Kelas Kecil Maks. 8 Peserta</span> —
                  Bimbingan intensif satu per satu
                </div>
              </div>
              <div className="flex items-start gap-3 bg-white/10 rounded-xl p-3">
                <span className="text-emerald-300 font-bold">✓</span>
                <div>
                  <span className="font-semibold">Laptop &amp; WiFi Cepat Disediakan</span>{' '}
                  — Tidak wajib bawa perangkat sendiri
                </div>
              </div>
              <div className="flex items-start gap-3 bg-white/10 rounded-xl p-3">
                <span className="text-emerald-300 font-bold">✓</span>
                <div>
                  <span className="font-semibold">Jadwal Fleksibel</span> — Sesi Pagi,
                  Sore, atau Malam (Senin–Jumat)
                </div>
              </div>
            </div>
            <div className="flex items-center justify-between pt-4 border-t border-white/20">
              <div>
                <div className="text-xs text-blue-200">Investasi All-in</div>
                <div className="font-display font-extrabold text-2xl">Rp500.000</div>
              </div>
              <a
                href={waUrl(
                  'Halo Admin LPK Libra, saya tertarik program Cendekiawan Digital 3 minggu.',
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="bg-brand-green hover:bg-brand-greenDark text-white text-sm font-semibold px-4 py-2.5 rounded-lg transition"
              >
                Daftar Sekarang
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
