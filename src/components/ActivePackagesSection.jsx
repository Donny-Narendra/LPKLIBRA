import PackagePromoCard from './PackagePromoCard';

/**
 * Blok bersama "Paket Biaya & Gelombang Aktif" untuk halaman Beranda (`variant="teaser"`),
 * Perkantoran & Bisnis (`variant="detail"`), dan Robotika (`variant="detail"`).
 */
export default function ActivePackagesSection({
  id = 'paket-harga',
  eyebrow = 'Paket Biaya & Gelombang Aktif',
  packages = [],
  heading = 'Pilihan Paket Program Perkantoran & Bisnis',
  variant = 'detail',
  headingLevel = 'h2',
  prioritizeFirstImage = false,
  className = '',
}) {
  if (!Array.isArray(packages) || packages.length === 0) {
    return null;
  }

  const SectionHeadingTag = headingLevel === 'h3' ? 'h3' : 'h2';
  const cardHeadingLevel = headingLevel === 'h3' ? 'h4' : 'h3';

  return (
    <section
      id={id}
      aria-label="Paket biaya dan gelombang aktif"
      className={`scroll-mt-24 ${className}`.trim()}
    >
      <div className="max-w-2xl mb-6">
        <div className="text-xs font-semibold uppercase tracking-wider text-cta-terracotta mb-1.5">
          {eyebrow}
        </div>
        <SectionHeadingTag className="font-display font-bold text-navy-primary text-xl sm:text-2xl">
          {heading}
        </SectionHeadingTag>
      </div>

      <div className="grid md:grid-cols-2 gap-5">
        {packages.map((pkg, idx) => (
          <PackagePromoCard
            key={`${pkg.content_type || 'paket_harga'}-${pkg.id}`}
            pkg={pkg}
            variant={variant}
            headingLevel={cardHeadingLevel}
            priority={prioritizeFirstImage && idx === 0}
          />
        ))}
      </div>
    </section>
  );
}
