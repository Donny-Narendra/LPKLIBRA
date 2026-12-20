import { PACKAGE_INCLUDES, waUrl } from '../data/siteContent';

export default function PricingSection() {
  return (
    <section id="biaya" className="max-w-[1200px] mx-auto px-4 sm:px-6 py-14 sm:py-16">
      <div className="max-w-2xl mx-auto bg-white border-2 border-brand-blue rounded-2xl overflow-hidden shadow-lg">
        <div className="bg-brand-blue text-white px-6 sm:px-8 py-6 text-center">
          <div className="text-xs font-semibold uppercase tracking-wider text-blue-200 mb-1">
            Biaya Transparan • Tanpa Biaya Tambahan
          </div>
          <h2 className="font-display font-bold text-2xl sm:text-3xl mb-2">
            Paket Kursus 3 Minggu
          </h2>
          <div className="font-display font-extrabold text-4xl sm:text-5xl">
            Rp500.000
          </div>
          <div className="text-sm text-blue-100 mt-1">Sekali Bayar / All-in</div>
        </div>

        <div className="p-6 sm:p-8">
          <div className="bg-brand-blueLight border border-blue-100 rounded-xl p-4 mb-6 text-sm text-slate-700">
            <div className="font-semibold text-brand-blue mb-1">
              Jadwal Fleksibel (Batch Dibuka Tiap Awal Minggu)
            </div>
            <div>
              Senin–Jumat • <strong>2 jam per pertemuan</strong> • Pilihan sesi{' '}
              <strong>Pagi, Sore, atau Malam</strong>
            </div>
          </div>

          <ul className="space-y-3 text-sm text-slate-700 mb-7">
            {PACKAGE_INCLUDES.map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <span className="text-brand-green font-bold">✓</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <a
            href={waUrl(
              'Halo Admin LPK Libra Ngawi, saya mau amankan kursi batch minggu ini (Rp500.000).',
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="block w-full text-center bg-brand-green hover:bg-brand-greenDark text-white font-semibold py-3.5 rounded-lg transition shadow-sm"
          >
            Amankan Kursi Batch Minggu Ini
          </a>
        </div>
      </div>
    </section>
  );
}
