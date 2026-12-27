/**
 * Utilitas preset rasio & transformasi gambar responsif Cloudinary untuk LPK Libra.
 *
 * Prinsip arsitektur:
 * - Di Cloudflare D1 (`public_contents.image_url`) hanya disimpan URL master bersih
 *   (atau path relatif lokal `/images/...`).
 * - Transformasi crop rasio (smart crop), format otomatis (`f_auto`), kualitas (`q_auto:good`),
 *   dan lebar responsif (`w_<W>`) disisipkan secara dinamis saat penayangan.
 */

export const CONTENT_TYPE_TO_RATIO = {
  promo: '16:9',
  paket_harga: '16:9',
  blog: '16:9',
  custom_project: '16:9',
  kit_robotika: '4:3',
  kreasi_alumni: '4:3',
  testimoni: '1:1',
  mitra_sekolah: 'logo',
};

export const RESPONSIVE_SIZES = {
  card: '(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw',
  banner: '(max-width: 768px) 100vw, 1200px',
};

export const IMAGE_RATIO_PRESETS = {
  '16:9': {
    ratio: '16:9',
    label: '16:9',
    previewBadge: 'Pratinjau crop otomatis 16:9',
    containerClass: 'aspect-video',
    imgClass: 'w-full h-full object-cover',
    widths: [480, 800, 1200, 1600],
    defaultWidth: 800,
    buildTransform: (width) => `c_fill,g_auto,ar_16:9,w_${width},f_auto,q_auto:good`,
  },
  '4:3': {
    ratio: '4:3',
    label: '4:3',
    previewBadge: 'Pratinjau katalog 4:3',
    containerClass: 'aspect-[4/3]',
    imgClass: 'w-full h-full object-cover',
    widths: [480, 800, 1200, 1600],
    defaultWidth: 800,
    buildTransform: (width) => `c_fill,g_auto,ar_4:3,w_${width},f_auto,q_auto:good`,
  },
  '1:1': {
    ratio: '1:1',
    label: '1:1',
    previewBadge: 'Pratinjau potret 1:1 (deteksi wajah)',
    containerClass: 'aspect-square',
    imgClass: 'w-full h-full object-cover',
    widths: [240, 480],
    defaultWidth: 480,
    buildTransform: (width) => `c_fill,g_auto:face,ar_1:1,w_${width},f_auto,q_auto:good`,
  },
  logo: {
    ratio: 'logo',
    label: 'Logo 4:3',
    previewBadge: 'Pratinjau logo utuh 4:3 (tanpa crop)',
    containerClass: 'aspect-[4/3] bg-white',
    imgClass: 'w-full h-full object-contain p-3',
    widths: [240, 480],
    defaultWidth: 480,
    buildTransform: (width) => `c_limit,w_${width},f_auto,q_auto:good`,
  },
};

const UPLOAD_MARKER = '/image/upload/';
const VERSION_SEGMENT_RE = /^v\d+$/;
const TRANSFORM_TOKEN_RE = /^(?:[a-z]{1,3}|fl|if|fn|t)_[^,/]+$/;

function isTransformationSegment(segment) {
  if (!segment || VERSION_SEGMENT_RE.test(segment)) {
    return false;
  }
  const tokens = segment.split(',');
  return tokens.length > 0 && tokens.every((token) => TRANSFORM_TOKEN_RE.test(token));
}

export function getRatioForContentType(contentType) {
  return CONTENT_TYPE_TO_RATIO[contentType] || '16:9';
}

export function resolveImagePreset({ ratio, contentType } = {}) {
  const key =
    ratio && IMAGE_RATIO_PRESETS[ratio]
      ? ratio
      : getRatioForContentType(contentType);
  return IMAGE_RATIO_PRESETS[key] || IMAGE_RATIO_PRESETS['16:9'];
}

export function isCloudinaryUploadUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    return (
      parsed.hostname.toLowerCase() === 'res.cloudinary.com' &&
      parsed.pathname.includes(UPLOAD_MARKER)
    );
  } catch {
    return false;
  }
}

/**
 * Menyisipkan transformasi Cloudinary secara aman tanpa menumpuk transformasi ganda.
 * Jika URL bukan `res.cloudinary.com/.../image/upload/...`, mengembalikan URL asli apa adanya.
 */
export function buildCloudinaryUrl(rawUrl, { width, ratio, contentType } = {}) {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (!isCloudinaryUploadUrl(trimmed)) {
    return trimmed;
  }

  const preset = resolveImagePreset({ ratio, contentType });
  const numericWidth = Number(width);
  const resolvedWidth =
    Number.isFinite(numericWidth) && numericWidth > 0
      ? Math.round(numericWidth)
      : preset.defaultWidth;
  const transformation = preset.buildTransform(resolvedWidth);

  try {
    const parsed = new URL(trimmed);
    const markerIndex = parsed.pathname.indexOf(UPLOAD_MARKER);
    if (markerIndex === -1) {
      return trimmed;
    }

    const prefix = parsed.pathname.slice(0, markerIndex + UPLOAD_MARKER.length);
    const remainder = parsed.pathname.slice(markerIndex + UPLOAD_MARKER.length);
    const segments = remainder.split('/').filter(Boolean);
    if (segments.length === 0) {
      return trimmed;
    }

    const versionIdx = segments.findIndex((seg) => VERSION_SEGMENT_RE.test(seg));
    let assetSegments;
    if (versionIdx !== -1) {
      // Buang seluruh segmen transformasi lama sebelum versi (v123456).
      assetSegments = segments.slice(versionIdx);
    } else {
      // Tanpa segmen versi: buang segmen transformasi Cloudinary di awal hingga bertemu folder/public_id.
      let firstAssetIdx = 0;
      while (
        firstAssetIdx < segments.length - 1 &&
        isTransformationSegment(segments[firstAssetIdx])
      ) {
        firstAssetIdx += 1;
      }
      assetSegments = segments.slice(firstAssetIdx);
    }

    parsed.pathname = `${prefix}${transformation}/${assetSegments.join('/')}`;
    return parsed.toString();
  } catch {
    return trimmed;
  }
}

/**
 * Menghasilkan atribut `srcSet` responsif untuk URL Cloudinary.
 * Untuk URL non-Cloudinary (mis. `/images/...`), mengembalikan `undefined`.
 */
export function buildCloudinarySrcSet(rawUrl, { ratio, contentType, widths } = {}) {
  if (!isCloudinaryUploadUrl(rawUrl)) {
    return undefined;
  }
  const preset = resolveImagePreset({ ratio, contentType });
  const targetWidths = Array.isArray(widths) && widths.length > 0 ? widths : preset.widths;
  return targetWidths
    .map(
      (w) =>
        `${buildCloudinaryUrl(rawUrl, { width: w, ratio: preset.ratio })} ${w}w`
    )
    .join(', ');
}
