import { REVIEWS, SITE } from '../data/siteContent';

export default function ReviewsSection() {
  return (
    <section id="ulasan" className="bg-white border-y border-slate-200 py-14 sm:py-16">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <div className="text-amber-500 text-2xl mb-1">★★★★★</div>
          <h2 className="font-display font-bold text-brand-navy text-2xl sm:text-3xl mb-2">
            Rating 5,0 / 5,0 dari 90 Google Reviews
          </h2>
          <p className="text-slate-600 text-sm sm:text-base">
            Dipercaya lebih dari <strong>2.000 alumni</strong> di Ngawi dan
            sekitarnya sejak tahun 2007.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-5 mb-8">
          {REVIEWS.map((review) => (
            <div
              key={review.name}
              className="bg-brand-canvas border border-slate-200 rounded-2xl p-6"
            >
              <div className="text-amber-500 text-sm mb-3">★★★★★</div>
              <p className="text-sm text-slate-700 mb-4">&ldquo;{review.quote}&rdquo;</p>
              <div className="font-semibold text-sm text-brand-navy">{review.name}</div>
              <div className="text-xs text-slate-500">{review.role}</div>
            </div>
          ))}
        </div>

        <div className="text-center">
          <a
            href={SITE.links.maps}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 border border-brand-blue text-brand-blue hover:bg-brand-blueLight font-semibold px-6 py-3 rounded-lg transition text-sm"
          >
            Lihat Semua Ulasan di Google Maps →
          </a>
        </div>
      </div>
    </section>
  );
}
