import {
  RESPONSIVE_SIZES,
  buildCloudinarySrcSet,
  buildCloudinaryUrl,
  resolveImagePreset,
} from '../lib/cloudinaryImage';

function computeIntrinsicHeight(width, ratio) {
  if (!Number.isFinite(width) || width <= 0) return undefined;
  const parts = String(ratio || '').split(':');
  if (parts.length !== 2) return undefined;
  const rw = Number(parts[0]);
  const rh = Number(parts[1]);
  if (!Number.isFinite(rw) || !Number.isFinite(rh) || rw <= 0 || rh <= 0) {
    return undefined;
  }
  return Math.round((width * rh) / rw);
}

/**
 * Komponen gambar responsif berasio tetap (Desktop, Tablet, HP) dengan optimasi Core Web Vitals (LCP & CLS).
 * - Untuk URL Cloudinary: menyisipkan smart crop & srcSet responsif secara otomatis.
 * - Untuk URL non-Cloudinary (mis. `/images/...`): memakai URL asli dalam kontainer `aspect-*`
 *   agar tinggi kartu di grid selalu seragam rapi.
 * - Prop `priority`: otomatis menyetel `loading="eager"`, `fetchPriority="high"`, dan `decoding="sync"`
 *   untuk gambar pertama di atas lipatan (above the fold), sementara gambar di bawahnya `loading="lazy"`.
 */
export default function ResponsiveImage({
  src,
  alt = '',
  ratio,
  contentType,
  defaultWidth,
  sizes,
  variant = 'card',
  priority = false,
  className = '',
  imgClassName = '',
  onError,
  onLoad,
}) {
  if (!src) return null;

  const preset = resolveImagePreset({ ratio, contentType });
  const resolvedDefaultWidth = defaultWidth || preset.defaultWidth;
  const intrinsicHeight = computeIntrinsicHeight(resolvedDefaultWidth, preset.ratio);
  const resolvedSrc = buildCloudinaryUrl(src, {
    width: resolvedDefaultWidth,
    ratio: preset.ratio,
  });
  const resolvedSrcSet = buildCloudinarySrcSet(src, {
    ratio: preset.ratio,
  });
  const resolvedSizes =
    sizes || (variant === 'banner' ? RESPONSIVE_SIZES.banner : RESPONSIVE_SIZES.card);

  const containerClasses = [
    'relative w-full overflow-hidden bg-warm-alt',
    preset.containerClass,
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const imageClasses = [preset.imgClass, imgClassName].filter(Boolean).join(' ');

  return (
    <div className={containerClasses}>
      <img
        src={resolvedSrc}
        srcSet={resolvedSrcSet}
        sizes={resolvedSrcSet ? resolvedSizes : undefined}
        width={resolvedDefaultWidth || undefined}
        height={intrinsicHeight}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        decoding={priority ? 'sync' : 'async'}
        fetchPriority={priority ? 'high' : undefined}
        onError={onError}
        onLoad={onLoad}
        className={imageClasses}
      />
    </div>
  );
}
