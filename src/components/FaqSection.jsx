import { useState } from 'react';
import { FAQS } from '../data/siteContent';

export default function FaqSection() {
  const [openIndex, setOpenIndex] = useState(0);

  return (
    <section id="faq" className="max-w-[820px] mx-auto px-4 sm:px-6 py-14 sm:py-16">
      <div className="text-center mb-10">
        <h2 className="font-display font-bold text-brand-navy text-2xl sm:text-3xl mb-2">
          Pertanyaan yang Sering Diajukan
        </h2>
        <p className="text-slate-600 text-sm sm:text-base">
          Informasi penting sebelum Anda mendaftar.
        </p>
      </div>

      <div className="space-y-3">
        {FAQS.map((item, idx) => {
          const isOpen = openIndex === idx;
          return (
            <div
              key={item.q}
              className="bg-white border border-slate-200 rounded-xl overflow-hidden"
            >
              <button
                type="button"
                onClick={() => setOpenIndex(isOpen ? -1 : idx)}
                aria-expanded={isOpen}
                className="w-full text-left p-5 font-display font-semibold text-brand-navy flex justify-between items-center gap-4 hover:bg-slate-50 transition"
              >
                <span>{item.q}</span>
                <span
                  className={`text-brand-blue transition-transform ${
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
