import { COMPARISON } from '../data/siteContent';

export default function ComparisonSection() {
  return (
    <section id="keunggulan" className="max-w-[1200px] mx-auto px-4 sm:px-6 py-14 sm:py-16">
      <div className="text-center max-w-2xl mx-auto mb-10">
        <h2 className="font-display font-bold text-brand-navy text-2xl sm:text-3xl mb-3">
          Mengapa LPK Libra Lebih Cepat?
        </h2>
        <p className="text-slate-600 text-sm sm:text-base">
          Jumlah pertemuan yang sama seperti kursus 6 bulan–1 tahun, kami padatkan
          menjadi <strong>3 minggu intensif</strong> agar Anda lebih cepat lulus dan
          siap kerja.
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
          <div className="inline-block bg-slate-100 text-slate-600 text-xs font-semibold px-3 py-1 rounded-full mb-4">
            LKP Konvensional Lain
          </div>
          <h3 className="font-display font-bold text-slate-700 text-xl mb-4">
            Proses Belajar Lama
          </h3>
          <ul className="space-y-3 text-sm text-slate-600">
            {COMPARISON.others.map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <span className="text-red-500 font-bold">✕</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="bg-white border-2 border-brand-blue rounded-2xl p-6 sm:p-8 shadow-md">
          <div className="inline-block bg-brand-blue text-white text-xs font-semibold px-3 py-1 rounded-full mb-4">
            Rekomendasi Terbaik • LPK Libra Ngawi
          </div>
          <h3 className="font-display font-bold text-brand-navy text-xl mb-4">
            Padat, Cepat &amp; Intensif
          </h3>
          <ul className="space-y-3 text-sm text-slate-700">
            {COMPARISON.libra.map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <span className="text-brand-green font-bold">✓</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
