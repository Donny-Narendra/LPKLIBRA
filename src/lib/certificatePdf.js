import { SITE } from '../data/siteContent.js';
import {
  buildCertificateLogoUrl,
  DEFAULT_SITE_BRANDING,
  getSiteBranding,
  normalizeSiteBranding,
  readCachedSiteBranding,
  writeCachedSiteBranding,
} from './branding.js';

const TRACK_LABELS = {
  perkantoran: 'Perkantoran Modern',
  bisnis_erp: 'Aplikasi Bisnis & ERP',
  robotika: 'Robotika & Otomasi',
};

const LOGO_FETCH_TIMEOUT_MS = 4500;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function parseSnapshotSafe(raw) {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return raw;
  }
  if (typeof raw !== 'string' || raw.trim() === '') {
    return {};
  }
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function formatIssuedDateId(iso) {
  if (!iso) return '-';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso);
  return date.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function normalizeModules(rawModules) {
  if (!Array.isArray(rawModules)) return [];
  return rawModules
    .filter((item) => item && typeof item === 'object')
    .slice(0, 8)
    .map((item) => {
      const title = String(item.title || item.name || item.code || 'Modul Kompetensi').trim();
      const hasScore =
        item.score !== null && item.score !== undefined && String(item.score).trim() !== '';
      return {
        title: title || 'Modul Kompetensi',
        score: hasScore ? String(item.score).trim() : null,
      };
    });
}

function clampTextToWidth(doc, text, maxWidthMm) {
  const safe = String(text || '');
  if (doc.getTextWidth(safe) <= maxWidthMm) return safe;
  let clipped = safe;
  while (clipped.length > 3 && doc.getTextWidth(`${clipped}...`) > maxWidthMm) {
    clipped = clipped.slice(0, -1);
  }
  return `${clipped.trimEnd()}...`;
}

function parsePngDimensions(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 24) {
    return null;
  }
  for (let i = 0; i < PNG_SIGNATURE.length; i += 1) {
    if (bytes[i] !== PNG_SIGNATURE[i]) {
      return null;
    }
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = view.getUint32(16, false);
  const height = view.getUint32(20, false);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return null;
  }
  return { width, height };
}

function loadImageViaBrowserCanvas(url, timeoutMs = LOGO_FETCH_TIMEOUT_MS) {
  if (typeof Image === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    let settled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, timeoutMs);

    img.onload = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      const naturalWidth = img.naturalWidth || img.width || 0;
      const naturalHeight = img.naturalHeight || img.height || 0;
      if (naturalWidth <= 0 || naturalHeight <= 0) {
        resolve(null);
        return;
      }
      try {
        const canvas = document.createElement('canvas');
        canvas.width = naturalWidth;
        canvas.height = naturalHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0);
        const dataUrl = canvas.toDataURL('image/png');
        resolve({
          imageData: dataUrl,
          naturalWidth,
          naturalHeight,
        });
      } catch {
        resolve(null);
      }
    };

    img.onerror = () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(null);
      }
    };

    img.src = url;
  });
}

async function fetchCertificateLogoAsset(rawLogoUrl, fetchImpl) {
  const targetUrl = buildCertificateLogoUrl(rawLogoUrl);
  if (!targetUrl) {
    return null;
  }

  const doFetch = typeof fetchImpl === 'function' ? fetchImpl : typeof fetch === 'function' ? fetch : null;
  if (doFetch) {
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), LOGO_FETCH_TIMEOUT_MS) : null;
    try {
      const response = await doFetch(targetUrl, {
        mode: 'cors',
        signal: controller?.signal,
      });
      if (response && response.ok) {
        const buffer = await response.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        const dims = parsePngDimensions(bytes);
        if (dims) {
          return {
            imageData: bytes,
            naturalWidth: dims.width,
            naturalHeight: dims.height,
          };
        }
      }
    } catch {
      // Lanjut fallback Image+Canvas bila di browser, atau kembalikan null (pakai lencana inisial).
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  return loadImageViaBrowserCanvas(targetUrl, LOGO_FETCH_TIMEOUT_MS);
}

/**
 * Mengambil konfigurasi branding aktif dengan 0 Read D1:
 * 1) Baca cache lokal non-sensitif.
 * 2) Jika cache lokal belum terisi (mis. siswa langsung login ke /login -> /portal/siswa),
 *    lakukan 1x fetch ringan ke endpoint Edge-cached publik `GET /api/public/content` (0 Read D1)
 *    lalu simpan metadata branding ke cache lokal.
 */
export async function resolveCertificateBranding({ branding, fetchImpl } = {}) {
  if (branding && typeof branding === 'object') {
    return normalizeSiteBranding(branding);
  }

  const cached = readCachedSiteBranding();
  if (cached) {
    return cached;
  }

  const doFetch = typeof fetchImpl === 'function' ? fetchImpl : typeof fetch === 'function' ? fetch : null;
  if (doFetch) {
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 3500) : null;
    try {
      const res = await doFetch('/api/public/content', {
        headers: { Accept: 'application/json' },
        signal: controller?.signal,
      });
      if (res && res.ok) {
        const payload = await res.json();
        const resolved = getSiteBranding(payload);
        writeCachedSiteBranding(resolved);
        return resolved;
      }
    } catch {
      // Fallback aman ke default statis tanpa memblokir pembuatan PDF.
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  return { ...DEFAULT_SITE_BRANDING };
}

export function buildCertificateVerifyUrl(certNumber) {
  const baseDomain = String(SITE.domain || 'https://lpklibra.com').replace(/\/+$/, '');
  const normalized = String(certNumber || '').trim().toUpperCase();
  return `${baseDomain}/cek-sertifikat?nomor=${encodeURIComponent(normalized)}`;
}

/**
 * Merakit dokumen jsPDF E-Sertifikat lengkap dengan kop logo branding proporsional
 * (atau lencana vektor inisial otomatis saat logo kosong/gagal muat), nomor unik,
 * modul kompetensi, serta QR Code & tautan verifikasi online.
 */
export async function buildCertificatePdf(cert, options = {}) {
  if (!cert || !cert.cert_number) {
    throw new Error('Data sertifikat tidak lengkap untuk dirakit menjadi PDF.');
  }
  if (cert.status !== 'valid') {
    throw new Error('Sertifikat berstatus dicabut dan tidak dapat diunduh sebagai PDF resmi.');
  }

  const certNumber = String(cert.cert_number).trim().toUpperCase();
  const graduateName = String(cert.graduate_name || 'Lulusan LPK Libra').trim();
  const snapshot = parseSnapshotSafe(cert.program_snapshot_json);
  const programName = String(
    snapshot.program_name || snapshot.name || 'Program Sertifikasi LPK Libra'
  ).trim();
  const batchCode = String(snapshot.batch_code || '').trim();
  const trackLabel = TRACK_LABELS[snapshot.track_code] || '';
  const attendancePct =
    snapshot.attendance_pct !== null &&
    snapshot.attendance_pct !== undefined &&
    Number.isFinite(Number(snapshot.attendance_pct))
      ? Number(snapshot.attendance_pct)
      : null;
  const modules = normalizeModules(snapshot.modules);
  const issuedDateText = formatIssuedDateId(cert.issued_at || snapshot.issued_at);
  const verifyUrl = buildCertificateVerifyUrl(certNumber);

  // Resolusi branding (0 Read D1) & muat pustaka PDF + QR + logo secara paralel.
  const branding = await resolveCertificateBranding(options);

  const [{ jsPDF }, QRCodeModule, logoAsset] = await Promise.all([
    import('jspdf'),
    import('qrcode'),
    branding.logoUrl
      ? fetchCertificateLogoAsset(branding.logoUrl, options.fetchImpl)
      : Promise.resolve(null),
  ]);
  const QRCode = QRCodeModule.default || QRCodeModule;

  const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
    width: 256,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#1B365D',
      light: '#FFFFFF',
    },
  });

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageW = 297;
  const pageH = 210;
  const centerX = pageW / 2;

  // Latar belakang putih hangat (#FAF8F5)
  doc.setFillColor(250, 248, 245);
  doc.rect(0, 0, pageW, pageH, 'F');

  // Bingkai ganda deep navy (#1B365D)
  doc.setDrawColor(27, 54, 93);
  doc.setLineWidth(1.2);
  doc.rect(8, 8, pageW - 16, pageH - 16);

  doc.setLineWidth(0.35);
  doc.rect(11.5, 11.5, pageW - 23, pageH - 23);

  // Garis aksen terakota (#D96B27) atas & bawah
  doc.setFillColor(217, 107, 39);
  doc.rect(11.5, 11.5, pageW - 23, 3.2, 'F');
  doc.rect(11.5, pageH - 14.7, pageW - 23, 2.2, 'F');

  // Ornamen sudut tipis terakota
  doc.setDrawColor(217, 107, 39);
  doc.setLineWidth(0.6);
  doc.line(15, 18, 28, 18);
  doc.line(pageW - 28, 18, pageW - 15, 18);

  // =========================================================================
  // KOP LEMBAGA (Logo Proporsional Anti-Gepeng / Lencana Vektor Inisial + Teks)
  // =========================================================================
  const headerName = (branding.siteName || DEFAULT_SITE_BRANDING.siteName).trim();
  const headerNameUpper = headerName.toUpperCase();
  const headerTagline = branding.tagline || `${SITE.legalName || 'LKP Libra Computer Ngawi'}  |  Est. 2007`;
  const headerAddress = `${SITE.address}  |  ${SITE.landmark}`;

  const maxLogoW = 26;
  const maxLogoH = 15.5;
  let logoDrawW = 13.5;
  let logoDrawH = 13.5;
  let logoRendered = false;

  if (logoAsset && logoAsset.naturalWidth > 0 && logoAsset.naturalHeight > 0) {
    const scale = Math.min(maxLogoW / logoAsset.naturalWidth, maxLogoH / logoAsset.naturalHeight);
    logoDrawW = Math.max(6, logoAsset.naturalWidth * scale);
    logoDrawH = Math.max(6, logoAsset.naturalHeight * scale);
  }

  const maxTextBlockW = 188;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15.5);
  const clampedName = clampTextToWidth(doc, headerNameUpper, maxTextBlockW);
  const nameTextW = doc.getTextWidth(clampedName);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.6);
  const clampedTagline = clampTextToWidth(doc, headerTagline, maxTextBlockW);
  const taglineTextW = doc.getTextWidth(clampedTagline);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  const clampedAddress = clampTextToWidth(doc, headerAddress, maxTextBlockW);
  const addressTextW = doc.getTextWidth(clampedAddress);

  const textBlockW = Math.max(nameTextW, taglineTextW, addressTextW);
  const kopGap = 5;
  const kopTotalW = logoDrawW + kopGap + textBlockW;
  const kopStartX = Math.max(20, centerX - kopTotalW / 2);
  const kopBoxCenterY = 26.5;

  if (logoAsset) {
    try {
      const imgY = kopBoxCenterY - logoDrawH / 2;
      doc.addImage(logoAsset.imageData, 'PNG', kopStartX, imgY, logoDrawW, logoDrawH);
      logoRendered = true;
    } catch {
      logoRendered = false;
    }
  }

  if (!logoRendered) {
    // Fallback anti-gagal: lencana vektor inisial huruf pertama nama lembaga
    const badgeSize = 13.5;
    const badgeX = kopStartX + (logoDrawW - badgeSize) / 2;
    const badgeY = kopBoxCenterY - badgeSize / 2;
    const initialLetter = headerName.charAt(0).toUpperCase() || 'L';

    doc.setFillColor(27, 54, 93);
    doc.setDrawColor(217, 107, 39);
    doc.setLineWidth(0.55);
    doc.roundedRect(badgeX, badgeY, badgeSize, badgeSize, 2.4, 2.4, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(255, 255, 255);
    doc.text(initialLetter, badgeX + badgeSize / 2, badgeY + badgeSize / 2 + 1.8, {
      align: 'center',
    });
  }

  const textStartX = kopStartX + logoDrawW + kopGap;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15.5);
  doc.setTextColor(27, 54, 93);
  doc.text(clampedName, textStartX, 23.8);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.6);
  doc.setTextColor(217, 107, 39);
  doc.text(clampedTagline, textStartX, 29.1);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(71, 85, 105);
  doc.text(clampedAddress, textStartX, 33.6);

  // Garis pemisah header
  doc.setDrawColor(231, 225, 214);
  doc.setLineWidth(0.5);
  doc.line(34, 38, pageW - 34, 38);

  // Judul Utama
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(26);
  doc.setTextColor(27, 54, 93);
  doc.text('SERTIFIKAT KOMPETENSI', centerX, 50.5, { align: 'center' });

  // Badge Nomor Sertifikat
  const certLabel = `Nomor: ${certNumber}`;
  doc.setFont('courier', 'bold');
  doc.setFontSize(10);
  const badgeWidth = Math.max(76, doc.getTextWidth(certLabel) + 14);
  doc.setFillColor(238, 242, 247);
  doc.setDrawColor(210, 218, 230);
  doc.setLineWidth(0.3);
  doc.roundedRect(centerX - badgeWidth / 2, 54, badgeWidth, 7.6, 2, 2, 'FD');
  doc.setTextColor(27, 54, 93);
  doc.text(certLabel, centerX, 59.1, { align: 'center' });

  // Penerima Sertifikat
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Diberikan kepada:', centerX, 70, { align: 'center' });

  let nameFontSize = 24;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(nameFontSize);
  while (nameFontSize > 14 && doc.getTextWidth(graduateName) > 228) {
    nameFontSize -= 1;
    doc.setFontSize(nameFontSize);
  }
  doc.setTextColor(27, 54, 93);
  doc.text(graduateName, centerX, 81.5, { align: 'center' });

  doc.setDrawColor(217, 107, 39);
  doc.setLineWidth(0.65);
  const nameLineHalf = Math.min(82, Math.max(46, doc.getTextWidth(graduateName) / 2 + 10));
  doc.line(centerX - nameLineHalf, 84.8, centerX + nameLineHalf, 84.8);

  // Program & Angkatan
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text('Telah menyelesaikan program pelatihan dan uji kompetensi pada:', centerX, 91.5, {
    align: 'center',
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(27, 54, 93);
  const wrappedProgram = doc.splitTextToSize(programName, 224).slice(0, 2);
  doc.text(wrappedProgram, centerX, 98.2, { align: 'center', lineHeightFactor: 1.2 });

  const metaParts = [];
  if (trackLabel) metaParts.push(`Jalur: ${trackLabel}`);
  if (batchCode) metaParts.push(`Angkatan: ${batchCode}`);
  if (attendancePct !== null) metaParts.push(`Kehadiran: ${attendancePct}%`);

  const metaY = wrappedProgram.length > 1 ? 109.5 : 104.5;
  if (metaParts.length > 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(metaParts.join('   |   '), centerX, metaY, { align: 'center' });
  }

  // Tabel Ringkas Modul Kompetensi (maks. 8 modul, 2 kolom)
  const boxX = 26;
  const boxW = pageW - 52;
  const boxY = metaParts.length > 0 ? metaY + 5 : metaY + 2;
  const boxH = 35;

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(231, 225, 214);
  doc.setLineWidth(0.4);
  doc.roundedRect(boxX, boxY, boxW, boxH, 2.5, 2.5, 'FD');

  doc.setFillColor(238, 242, 247);
  doc.roundedRect(boxX, boxY, boxW, 7.2, 2.5, 2.5, 'F');
  doc.rect(boxX, boxY + 4, boxW, 3.2, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(27, 54, 93);
  doc.text('RINCIAN MODUL KOMPETENSI', boxX + 5, boxY + 4.9);

  if (modules.length > 0) {
    const colGap = 12;
    const colW = (boxW - 14 - colGap) / 2;
    const leftX = boxX + 7;
    const rightX = leftX + colW + colGap;

    if (modules.length > 4) {
      doc.setDrawColor(231, 225, 214);
      doc.setLineWidth(0.3);
      doc.line(centerX, boxY + 10, centerX, boxY + boxH - 3.5);
    }

    modules.forEach((mod, idx) => {
      const isRight = idx >= 4;
      const rowIdx = idx % 4;
      const colX = isRight ? rightX : leftX;
      const rowY = boxY + 12.6 + rowIdx * 5.7;

      const scoreText = mod.score !== null ? `Nilai: ${mod.score}` : 'Tuntas';
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.8);
      const scoreW = doc.getTextWidth(scoreText);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(30, 41, 59);
      const titleLabel = clampTextToWidth(doc, `${idx + 1}. ${mod.title}`, colW - scoreW - 6);
      doc.text(titleLabel, colX, rowY);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(46, 125, 91);
      doc.text(scoreText, colX + colW, rowY, { align: 'right' });

      if (
        rowIdx < 3 &&
        idx + 1 < modules.length &&
        Math.floor((idx + 1) / 4) === Math.floor(idx / 4)
      ) {
        doc.setDrawColor(243, 239, 232);
        doc.setLineWidth(0.25);
        doc.line(colX, rowY + 1.8, colX + colW, rowY + 1.8);
      }
    });
  } else {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `Seluruh standar kompetensi resmi program pelatihan ${headerName} telah dipenuhi.`,
      centerX,
      boxY + 21.5,
      { align: 'center' }
    );
  }

  // Footer Kiri: Tanggal, Status Tervalidasi Online, & Tautan Verifikasi Klik-able
  const footerBaseY = 156;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(`Ngawi, ${issuedDateText}`, 26, footerBaseY + 4);

  // Badge hijau status
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(46, 125, 91);
  doc.setLineWidth(0.35);
  doc.roundedRect(26, footerBaseY + 7.5, 42, 6.6, 1.8, 1.8, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(46, 125, 91);
  doc.text('TERVALIDASI ONLINE', 47, footerBaseY + 12, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(71, 85, 105);
  doc.text('Verifikasi keaslian sertifikat secara online di:', 26, footerBaseY + 20.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(27, 54, 93);
  doc.textWithLink(verifyUrl, 26, footerBaseY + 25.5, { url: verifyUrl });

  const linkW = doc.getTextWidth(verifyUrl);
  doc.setDrawColor(27, 54, 93);
  doc.setLineWidth(0.25);
  doc.line(26, footerBaseY + 26.3, 26 + linkW, footerBaseY + 26.3);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Dokumen ini diterbitkan secara elektronik oleh ${headerName} dan dirakit di perangkat Anda.`,
    26,
    footerBaseY + 32
  );

  // Footer Kanan: QR Code verifikasi
  const qrFrameSize = 31;
  const qrFrameX = pageW - 26 - qrFrameSize;
  const qrFrameY = 154;

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(231, 225, 214);
  doc.setLineWidth(0.45);
  doc.roundedRect(qrFrameX, qrFrameY, qrFrameSize, qrFrameSize, 2, 2, 'FD');

  doc.addImage(qrDataUrl, 'PNG', qrFrameX + 1.5, qrFrameY + 1.5, 28, 28);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(71, 85, 105);
  doc.text('Pindai untuk cek keaslian', qrFrameX + qrFrameSize / 2, qrFrameY + qrFrameSize + 4.2, {
    align: 'center',
  });

  const safeFileCode =
    certNumber.replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'RESMI';
  const fileName = `Sertifikat-LPK-Libra-${safeFileCode}.pdf`;

  return {
    doc,
    fileName,
    verifyUrl,
    branding,
    logoRendered,
    usedFallbackBadge: !logoRendered,
  };
}

export async function downloadCertificatePdf(cert, options = {}) {
  const result = await buildCertificatePdf(cert, options);
  result.doc.save(result.fileName);
  return {
    fileName: result.fileName,
    verifyUrl: result.verifyUrl,
    logoRendered: result.logoRendered,
    usedFallbackBadge: result.usedFallbackBadge,
  };
}
