import { PILLARS } from '../data/siteContent';

export default function CurriculumSection() {
  return (
    <section id="program" className="bg-white border-y border-slate-200 py-14 sm:py-16">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <div className="text-xs font-semibold uppercase tracking-wider text-brand-blue mb-2">
            Kurikulum Program Cendekiawan Digital
          </div>
          <h2 className="font-display font-bold text-brand-navy text-2xl sm:text-3xl mb-3">
            4 Pilar Materi Praktis
          </h2>
          <p className="text-slate-600 text-sm sm:text-base">
            Materi inti yang paling dibutuhkan perusahaan, instansi pemerintah, dan
            pelaku bisnis.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {PILLARS.map((pillar) => (
            <div
              key={pillar.num}
              className="bg-brand-canvas border border-slate-200 rounded-2xl p-6"
            >
              <div className="w-10 h-10 rounded-lg bg-brand-blueLight text-brand-blue font-display font-bold flex items-center justify-center mb-4">
                {pillar.num}
              </div>
              <h3 className="font-display font-bold text-brand-navy text-lg mb-2">
                {pillar.title}
              </h3>
              <p className="text-sm text-slate-600">{pillar.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
