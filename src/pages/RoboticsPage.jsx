import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ROBOTICS_TIERS, waUrl } from '../data/siteContent';
import { MARKETPLACE_ITEMS } from '../data/marketplaceItems';
import {
  getRoboticsPackagesAndPromos,
  isSafeImageUrl,
  splitParagraphs,
  usePublicContent,
} from '../lib/publicContent';
import ResponsiveImage from '../components/ResponsiveImage';
import ActivePackagesSection from '../components/ActivePackagesSection';
import MarkdownRenderer from '../components/MarkdownRenderer';
import { stripMarkdown } from '../lib/markdownText';
import { useSeoHead } from '../lib/seoHead';

export default function RoboticsPage() {
  useSeoHead({
    title: 'Kelas & Ekskul Robotika Pelajar, Otomasi Custom & Kit Belajar — LPK Libra Ngawi',
    description:
      'Kelas & kemitraan ekstrakurikuler robotika SD–SMK di Ngawi lengkap dengan raport perkembangan dan sertifikat resmi, jasa rancang bangun otomasi, serta kit robotika siap rakit.',
    path: '/robotika',
  });
  const { published, items } = usePublicContent();
  const [expandedCaseMap, setExpandedCaseMap] = useState({});

  const roboticsPackages = useMemo(
    () => getRoboticsPackagesAndPromos(items),
    [items]
  );

  const partnerSchools = useMemo(
    () =>
      items.mitra_sekolah
        .filter((row) => !row.track_code || row.track_code === 'robotika')
        .slice(0, 6),
    [items.mitra_sekolah]
  );

  const customCases = useMemo(() => {
    const publishedCases = items.custom_project.map((row) => {
      const rawBody = (row.body || '').trim();
      const cleanSummary = stripMarkdown(row.summary || '');
      return {
        id: `cms-${row.id}`,
        slug: row.slug || '',
        title: row.title,
        summary: cleanSummary,
        body: rawBody,
        desc: cleanSummary || stripMarkdown(splitParagraphs(rawBody)[0] || ''),
        imageUrl: isSafeImageUrl(row.image_url) ? row.image_url : '',
      };
    });

    const seenTitles = new Set();
    const merged = [];

    for (const item of publishedCases) {
      const key = (item.title || '').trim().toLowerCase();
      if (key && !seenTitles.has(key)) {
        seenTitles.add(key);
        merged.push(item);
      }
    }

    for (const item of ROBOTICS_TIERS.tier2.cases) {
      const key = (item.title || '').trim().toLowerCase();
      if (!seenTitles.has(key)) {
        seenTitles.add(key);
        merged.push(item);
      }
    }

    return merged;
  }, [items.custom_project]);

  const roboticsKits = useMemo(() => {
    if (published) {
      return items.kit_robotika
        .map((row) => ({
          id: `cms-${row.id}`,
          slug: row.slug || '',
          categoryLabel: 'Kit Robotika',
          title: row.title,
          summary: stripMarkdown(row.summary || splitParagraphs(row.body)[0] || ''),
          imageUrl: isSafeImageUrl(row.image_url) ? row.image_url : '',
          ctaLabel: 'Pesan Kit via WhatsApp',
        }))
        .slice(0, 6);
    }

    return MARKETPLACE_ITEMS.filter((item) => item.category === 'kit-robotika')
      .map((item) => ({
        ...item,
        slug: item.id,
        imageUrl: '',
      }))
      .slice(0, 6);
  }, [published, items.kit_robotika]);

  return (
    <div>
      {/* 1. LAYAR ATAS (Sub-Prioritas #1): Kelas & Ekskul Pelajar/Sekolah */}
      <section className="bg-warm-canvas border-b border-warm-border py-12 sm:py-16 lg:py-20">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 space-y-10">
          <div className="grid lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7">
              <div className="inline-block bg-status-greenSoft text-status-green text-xs font-semibold px-3.5 py-1.5 rounded-full border border-emerald-200/70 mb-4">
                {ROBOTICS_TIERS.tier1.badge}
              </div>
              <h1 className="font-display font-extrabold text-navy-primary text-3xl sm:text-4xl leading-tight mb-4">
                {ROBOTICS_TIERS.tier1.title}
              </h1>
              <p className="text-slate-600 text-base sm:text-lg leading-relaxed mb-6">
                {ROBOTICS_TIERS.tier1.desc}
              </p>
              <a
                href={waUrl(ROBOTICS_TIERS.tier1.waIntent)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center bg-cta-terracotta hover:bg-cta-terracottaDark text-white font-semibold px-6 py-3.5 rounded-xl transition shadow-sm"
              >
                {ROBOTICS_TIERS.tier1.ctaLabel} (WhatsApp)
              </a>
            </div>

            <div className="lg:col-span-5">
              <div className="bg-white border border-warm-border rounded-2xl p-6 sm:p-7 shadow-sm">
                <h2 className="font-display font-bold text-navy-primary text-lg mb-4">
                  Yang Didapat Pelajar &amp; Sekolah Mitra
                </h2>
                <ul className="space-y-3 text-sm text-slate-700">
                  {ROBOTICS_TIERS.tier1.points.map((point) => (
                    <li key={point} className="flex items-start gap-2.5">
                      <span className="text-status-green font-bold">✓</span>
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          <ActivePackagesSection
            id="promo"
            variant="detail"
            heading="Paket Biaya Kelas & Ekskul Robotika"
            packages={roboticsPackages}
            className="pt-6 border-t border-warm-border"
          />

          {partnerSchools.length > 0 && (
            <div id="mitra-sekolah" className="pt-6 border-t border-warm-border scroll-mt-24">
              <div className="text-xs font-semibold uppercase tracking-wider text-status-green mb-1">
                Kemitraan Sekolah di Ngawi
              </div>
              <h2 className="font-display font-bold text-navy-primary text-lg sm:text-xl mb-4">
                Sekolah Mitra Ekskul Robotika
              </h2>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {partnerSchools.map((partner) => {
                  const outcome = stripMarkdown(
                    partner.summary || splitParagraphs(partner.body)[0] || ''
                  );
                  return (
                    <div
                      key={partner.id}
                      className="bg-white border border-warm-border rounded-2xl p-5"
                    >
                      {isSafeImageUrl(partner.image_url) && (
                        <ResponsiveImage
                          src={partner.image_url}
                          alt={`Logo sekolah mitra ${partner.title} — Ekskul Robotika LPK Libra Ngawi`}
                          contentType="mitra_sekolah"
                          defaultWidth={480}
                          className="rounded-xl border border-warm-border mb-3"
                        />
                      )}
                      <h3 className="font-display font-bold text-navy-primary text-base mb-1.5">
                        {partner.title}
                      </h3>
                      {outcome && (
                        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                          {outcome}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 2. LAYAR TENGAH (Sub-Prioritas #2): Jasa Rancang Bangun & Otomasi Custom */}
      <section id="studi-kasus" className="bg-white border-b border-warm-border py-14 sm:py-20 scroll-mt-24">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
          <div className="max-w-2xl mb-10">
            <div className="inline-block bg-navy-soft text-navy-primary text-xs font-semibold px-3 py-1 rounded-full mb-3">
              {ROBOTICS_TIERS.tier2.badge}
            </div>
            <h2 className="font-display font-bold text-navy-primary text-2xl sm:text-3xl mb-3">
              {ROBOTICS_TIERS.tier2.title}
            </h2>
            <p className="text-slate-600 text-sm sm:text-base leading-relaxed">
              {ROBOTICS_TIERS.tier2.desc}
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-6 mb-8">
            {customCases.map((item) => {
              const caseKey = item.id || item.title;
              const isExpanded = Boolean(expandedCaseMap[caseKey]);
              const hasMarkdownBody = Boolean(item.body);
              return (
                <div
                  key={caseKey}
                  id={item.slug || undefined}
                  className="bg-warm-canvas border border-warm-border rounded-2xl p-6 scroll-mt-24"
                >
                  {item.imageUrl && (
                    <ResponsiveImage
                      src={item.imageUrl}
                      alt={`Proyek otomasi custom ${item.title} — LPK Libra Ngawi`}
                      contentType="custom_project"
                      className="rounded-xl mb-4 border border-warm-border"
                    />
                  )}
                  <h3 className="font-display font-bold text-navy-primary text-lg mb-2">
                    {item.title}
                  </h3>
                  {item.summary ? (
                    <>
                      <p className="text-sm text-slate-600 leading-relaxed">
                        {item.summary}
                      </p>
                      {hasMarkdownBody && (
                        <div className="mt-3">
                          {isExpanded && (
                            <div className="border-t border-warm-border pt-3 mb-2.5">
                              <MarkdownRenderer
                                content={item.body}
                                compact
                                className="text-xs sm:text-sm"
                              />
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedCaseMap((prev) => ({
                                ...prev,
                                [caseKey]: !prev[caseKey],
                              }))
                            }
                            className="text-xs sm:text-sm font-semibold text-navy-primary hover:text-cta-terracotta transition"
                          >
                            {isExpanded ? 'Tutup Detail ▴' : 'Lihat Detail ▾'}
                          </button>
                        </div>
                      )}
                    </>
                  ) : hasMarkdownBody ? (
                    <MarkdownRenderer
                      content={item.body}
                      compact
                      className="text-sm"
                    />
                  ) : (
                    <p className="text-sm text-slate-600 leading-relaxed">{item.desc}</p>
                  )}
                </div>
              );
            })}
          </div>

          <a
            href={waUrl(ROBOTICS_TIERS.tier2.waIntent)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center bg-navy-primary hover:bg-navy-dark text-white font-semibold px-6 py-3.5 rounded-xl transition"
          >
            {ROBOTICS_TIERS.tier2.ctaLabel} (WhatsApp)
          </a>
        </div>
      </section>

      {/* 3. LAYAR BAWAH (Sub-Prioritas #3): Penjualan Kit Robotika -> /marketplace */}
      <section className="bg-warm-alt py-14 sm:py-20">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div className="max-w-2xl">
              <div className="inline-block bg-cta-honeySoft text-amber-800 text-xs font-semibold px-3 py-1 rounded-full mb-3">
                {ROBOTICS_TIERS.tier3.badge}
              </div>
              <h2 className="font-display font-bold text-navy-primary text-2xl sm:text-3xl mb-2">
                {ROBOTICS_TIERS.tier3.title}
              </h2>
              <p className="text-slate-600 text-sm sm:text-base">
                {ROBOTICS_TIERS.tier3.desc}
              </p>
            </div>
            <Link
              to="/marketplace?kategori=kit-robotika"
              className="inline-flex items-center justify-center border border-navy-primary text-navy-primary hover:bg-white font-semibold px-5 py-3 rounded-xl transition text-sm shrink-0"
            >
              {ROBOTICS_TIERS.tier3.ctaLabel} →
            </Link>
          </div>

          <div className="grid md:grid-cols-3 gap-5">
            {roboticsKits.map((kit) => (
              <div
                key={kit.id}
                className="bg-white border border-warm-border rounded-2xl p-6 flex flex-col justify-between"
              >
                <div>
                  {kit.imageUrl && (
                    <ResponsiveImage
                      src={kit.imageUrl}
                      alt={`Kit robotika ${kit.title} — LPK Libra Ngawi`}
                      contentType="kit_robotika"
                      className="rounded-xl mb-4 border border-warm-border"
                    />
                  )}
                  <div className="text-xs font-semibold text-cta-terracotta mb-2">
                    {kit.categoryLabel}
                  </div>
                  <h3 className="font-display font-bold text-navy-primary text-lg mb-2">
                    {kit.title}
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed mb-5">
                    {kit.summary}
                  </p>
                </div>
                <div className="flex flex-col gap-2">
                  <a
                    href={waUrl(
                      `Halo Admin LPK Libra, saya tertarik memesan / menanyakan detail Kit Robotika: ${kit.title}.`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center bg-navy-primary hover:bg-navy-dark text-white text-sm font-semibold px-4 py-2.5 rounded-xl transition"
                  >
                    {kit.ctaLabel}
                  </a>
                  {kit.slug && (
                    <Link
                      to={`/marketplace?kategori=kit-robotika#${encodeURIComponent(kit.slug)}`}
                      className="inline-flex items-center justify-center text-xs font-semibold text-cta-terracotta hover:underline py-1"
                    >
                      Lihat di Katalog Marketplace →
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
