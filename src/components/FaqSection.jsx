import { useState } from 'react';
import { FAQS } from '../data/siteContent';

export default function FaqSection() {
  const [openIndex, setOpenIndex] = useState(0);

  return (
    <section id="faq" className="max-w-[840px] mx-auto px-4 sm:px-6 py-14 sm:py-20">
      <div className="text-center mb-10">
        <div className="text-xs font-semibold uppercase tracking-wider text-cta-terracotta mb-2">
          Pertanyaan Umum
        </div>
        <h2 className="font-display font-bold text-navy-primary text-2xl sm:text-3xl mb-2">
          Hal yang Paling Sering Ditanyakan Sebelum Daftar
        </h2>
        <p className="text-slate-600 text-sm sm:text-base">
          Jawaban singkat dan jujur agar Anda yakin memilih jalur yang tepat.
        </p>
      </div>

      <div className="space-y-3">
        {FAQS.map((item, idx) => {
          const isOpen = openIndex === idx;
          return (
            <div
              key={item.q}
              className="bg-white border border-warm-border rounded-xl overflow-hidden"
            >
              <button
                type="button"
                onClick={() => setOpenIndex(isOpen ? -1 : idx)}
                aria-expanded={isOpen}
                className="w-full text-left p-5 font-display font-semibold text-navy-primary flex justify-between items-center gap-4 hover:bg-warm-alt/60 transition min-h-[56px]"
              >
                <span>{item.q}</span>
                <span
                  className={`text-cta-terracotta transition-transform shrink-0 ${
                    isOpen ? 'rotate-180' : ''
                  }`}
                >
                  ▾
                </span>
              </button>
              {isOpen && (
                <div className="px-5 pb-5 text-sm text-slate-600 leading-relaxed">
                  {item.a}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
