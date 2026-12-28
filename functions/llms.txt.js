/**
 * GET /llms.txt
 * Dokumen Markdown ringkas & terstruktur mengikuti standar llms.txt untuk Answer Engine
 * Optimization (ChatGPT, Perplexity, Claude, Gemini, dll.).
 * Dijamin 0 Read D1 & 0 Write D1 (murni membaca Edge Cache `public:contents_v1`).
 */

import {
  SITE_ORIGIN,
  getPublicContentSnapshot,
  resolveEffectivePublicData,
} from './_lib/seoHelper.js';
import {
  FAQS,
  PRIORITY_1A,
  PRIORITY_1B,
  ROBOTICS_TIERS,
  SITE,
  waUrl,
} from '../src/data/siteContent.js';
import {
  formatPackagePriceLabel,
  parsePackageBodyBlocks,
} from '../src/lib/packageFormat.js';

function cleanMarkdownInline(text) {
  return String(text || '')
    .replace(/\r\n?/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatPackageMarkdown(pkg) {
  const isPromo = pkg.content_type === 'promo';
  const badge = isPromo ? 'Promo Aktif' : 'Paket Program';
  const priceLabel = formatPackagePriceLabel(pkg.summary);
  const lines = [];
  lines.push(
    `- **${cleanMarkdownInline(pkg.title)}** (${badge})${priceLabel ? ` — **${cleanMarkdownInline(priceLabel)}**` : ''}`
  );

  const blocks = parsePackageBodyBlocks(pkg.body);
  for (const block of blocks) {
    if (block.type === 'text' || block.type === 'subheading' || block.type === 'location') {
      const text = cleanMarkdownInline(block.text);
      if (text) {
        lines.push(`  - ${text}`);
      }
    } else if (block.type === 'list' && Array.isArray(block.items)) {
      for (const item of block.items) {
        const detail = item.title
          ? `${cleanMarkdownInline(item.title)} — ${cleanMarkdownInline(item.detail)}`
          : cleanMarkdownInline(item.detail);
        if (detail) {
          lines.push(`  - ${detail}`);
        }
      }
    }
  }

  return lines.join('\n');
}

export async function onRequestGet() {
  const { snapshot, cacheStatus } = await getPublicContentSnapshot();
  const data = resolveEffectivePublicData(snapshot);
  const activeOffers = [...data.promos, ...data.packages];

  const sections = [];

  sections.push(
    `# LPK Libra Computer Ngawi (${SITE.brandName})\n\n` +
      `> Lembaga Pelatihan Kerja (LPK) di Ngawi, Jawa Timur sejak 2007 dengan 2.500+ alumni. ` +
      `Menyelenggarakan pelatihan kilat 2 minggu Microsoft Office & Google Workspace, ` +
      `Aplikasi Bisnis (ERP, Pengelolaan Toserba & Koperasi), serta Kelas & Ekstrakurikuler Robotika SD–SMK. ` +
      `Kelas kecil maksimal 8 peserta, laptop & WiFi disediakan, gratis akses uji kompetensi, dan sertifikat resmi bervalidasi online.`
  );

  sections.push(
    `## Profil, Lokasi & Kontak\n` +
      `- **Nama Resmi:** LPK Libra Computer Ngawi (${SITE.legalName})\n` +
      `- **Website:** ${SITE_ORIGIN}\n` +
      `- **Alamat Fisik:** ${SITE.address} (${SITE.landmark})\n` +
      `- **Telepon / WhatsApp Pendaftaran:** +62-856-3493-093 (${SITE.whatsappDisplay}) — ${waUrl('office')}\n` +
      `- **Google Maps:** ${SITE.links.maps}\n` +
      `- **Ulasan Google Bisnis:** ${data.googleReviewsUrl}\n` +
      `- **Instagram:** ${SITE.links.instagram}\n` +
      `- **Facebook:** ${SITE.links.facebook}`
  );

  if (activeOffers.length > 0) {
    sections.push(
      `## Program & Promo Aktif Terbaru\n` +
        activeOffers.map(formatPackageMarkdown).join('\n')
    );
  } else {
    sections.push(
      `## Program & Promo Aktif Terbaru\n` +
        `- **${PRIORITY_1A.title}**: ${PRIORITY_1A.tagline} ${PRIORITY_1A.audience}\n` +
        `- **${PRIORITY_1B.title}**: ${PRIORITY_1B.tagline} ${PRIORITY_1B.audience}\n` +
        `- **${ROBOTICS_TIERS.tier1.title}**: ${ROBOTICS_TIERS.tier1.desc}`
    );
  }

  sections.push(
    `## Ringkasan Program Pelatihan\n` +
      `### 1. ${PRIORITY_1A.title}\n` +
      `${PRIORITY_1A.tagline}\n` +
      PRIORITY_1A.highlights.map((h) => `- ${h}`).join('\n') +
      `\n\n### 2. ${PRIORITY_1B.title}\n` +
      `${PRIORITY_1B.tagline}\n` +
      PRIORITY_1B.highlights.map((h) => `- ${h}`).join('\n') +
      `\n\n### 3. ${ROBOTICS_TIERS.tier1.title}\n` +
      `${ROBOTICS_TIERS.tier1.desc}\n` +
      ROBOTICS_TIERS.tier1.points.map((p) => `- ${p}`).join('\n')
  );

  sections.push(
    `## Pertanyaan Umum (FAQ)\n` +
      FAQS.map((item) => `- **${item.q}**\n  ${item.a}`).join('\n')
  );

  sections.push(
    `## Halaman Utama\n` +
      `- [Beranda LPK Libra Ngawi](${SITE_ORIGIN}/): Ringkasan program, promo aktif, keunggulan kelas maks. 8 peserta, dan FAQ.\n` +
      `- [Perkantoran Modern & Aplikasi Bisnis](${SITE_ORIGIN}/perkantoran-bisnis): Kurikulum Microsoft Office, Google Workspace, POS Toserba, Koperasi & SHU, serta ERP.\n` +
      `- [Kelas & Ekskul Robotika](${SITE_ORIGIN}/robotika): Program robotika pelajar SD–SMK, kemitraan ekstrakurikuler sekolah, jasa otomasi custom, dan kit belajar.\n` +
      `- [Kreasi Alumni & Kit Robotika](${SITE_ORIGIN}/marketplace): Etalase karya aplikasi alumni dan katalog kit robotika siap rakit.\n` +
      `- [Blog & Panduan Praktis](${SITE_ORIGIN}/blog): Artikel karier, bisnis, dan STEM.\n` +
      `- [Cek Keaslian Sertifikat Online](${SITE_ORIGIN}/cek-sertifikat): Validasi nomor sertifikat resmi LPK Libra untuk HRD dan instansi.`
  );

  if (data.blogs.length > 0) {
    sections.push(
      `## Artikel Blog Terbit\n` +
        data.blogs
          .slice(0, 30)
          .map(
            (post) =>
              `- [${cleanMarkdownInline(post.title)}](${SITE_ORIGIN}/blog/${encodeURIComponent(post.slug)}): ${cleanMarkdownInline(post.summary)}`
          )
          .join('\n')
    );
  }

  const markdown = `${sections.join('\n\n')}\n`;

  return new Response(markdown, {
    status: 200,
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
      'X-Content-Type-Options': 'nosniff',
      'X-Edge-Cache': cacheStatus,
      'X-D1-Reads': '0',
      'X-D1-Writes': '0',
    },
  });
}
