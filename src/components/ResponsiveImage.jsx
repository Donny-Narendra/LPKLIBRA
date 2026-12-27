import {
  RESPONSIVE_SIZES,
  buildCloudinarySrcSet,
  buildCloudinaryUrl,
  resolveImagePreset,
} from '../lib/cloudinaryImage';

/**
 * Komponen gambar responsif berasio tetap (Desktop, Tablet, HP).
 * - Untuk URL Cloudinary: menyisipkan smart crop & srcSet responsif secara otomatis.
 * - Untuk URL non-Cloudinary (mis. `/images/...`): memakai URL asli dalam kontainer `aspect-*`
 *   agar tinggi kartu di grid selalu seragam rapi.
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
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        fetchPriority={priority ? 'high' : undefined}
        onError={onError}
        onLoad={onLoad}
        className={imageClasses}
      />
    </div>
  );
}
