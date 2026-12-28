import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { BLOG_CLUSTERS, BLOG_POSTS } from '../data/blogPosts';
import { waUrl } from '../data/siteContent';
import {
  isSafeImageUrl,
  trackToWaIntent,
  usePublicContent,
} from '../lib/publicContent';
import ResponsiveImage from '../components/ResponsiveImage';
import MarkdownRenderer from '../components/MarkdownRenderer';
import { stripMarkdown } from '../lib/markdownText';
import { useSeoHead } from '../lib/seoHead';

function formatBlogDate(value) {
  if (!value) {
    return 'Terbaru';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return 'Terbaru';
  }
  return new Intl.DateTimeFormat('id-ID', {
    month: 'long',
    year: 'numeric',
  }).format(date);
}

function ctaLabelForTrack(trackCode) {
  switch (trackCode) {
    case 'perkantoran':
      return 'Tanya Jadwal Kelas Office & Workspace';
    case 'bisnis_erp':
      return 'Konsultasi Pelatihan Bisnis & ERP';
    case 'robotika':
      return 'Konsultasi Kelas & Ekskul Robotika';
    default:
      return 'Konsultasi via WhatsApp';
  }
}

function buildExcerpt(summary, body, maxLen = 220) {
  const cleanSummary = stripMarkdown(summary || '');
  if (cleanSummary) return cleanSummary;
  const cleanBody = stripMarkdown(body || '');
  if (cleanBody.length <= maxLen) return cleanBody;
  return `${cleanBody.slice(0, maxLen - 1).trimEnd()}…`;
}

function mapPublishedBlogPost(row) {
  const rawBody = (row.body || '').trim();
  const wordSource = stripMarkdown(rawBody) || stripMarkdown(row.summary || '');
  const words = wordSource ? wordSource.split(/\s+/).filter(Boolean).length : 0;
  const readTime = `${Math.max(1, Math.ceil(words / 180))} menit baca`;

  return {
    id: `cms-${row.id}`,
    slug: row.slug || '',
    trackCode: row.track_code || 'perkantoran',
    cluster: row.track_code === 'robotika' ? 'STEM & Robotika' : 'Karier & Bisnis',
    date: formatBlogDate(row.updated_at),
    readTime,
    title: row.title,
    excerpt: buildExcerpt(row.summary, rawBody),
    body: rawBody || (row.summary || '').trim(),
    imageUrl: isSafeImageUrl(row.image_url) ? row.image_url : '',
    waIntent: trackToWaIntent(row.track_code),
    ctaLabel: ctaLabelForTrack(row.track_code),
  };
}

function getRelevantProgram(post) {
  const isRobotics = post.trackCode === 'robotika' || post.cluster === 'STEM & Robotika';
  if (isRobotics) {
    return {
      badge: 'Program Relevan • STEM & Robotika',
      title: 'Kelas & Ekstrakurikuler Robotika Pelajar, Otomasi & Kit Belajar',
      desc: 'Praktik merakit langsung untuk siswa SD–SMK, kemitraan ekskul sekolah mitra di Ngawi, jasa otomasi custom, dan kit siap rakit.',
      to: '/robotika',
      cta: 'Buka Halaman Program Robotika',
      secondaryTo: '/perkantoran-bisnis',
      secondaryLabel: 'Lihat Program Perkantoran & Bisnis',
    };
  }
  const isBusiness = post.trackCode === 'bisnis_erp' || post.waIntent === 'bisnis';
  if (isBusiness) {
    return {
      badge: 'Program Relevan • Aplikasi Bisnis',
      title: 'Pelatihan Aplikasi Bisnis: ERP, Pengelolaan Toserba & Koperasi',
      desc: 'Praktik langsung POS kasir, kontrol stok gudang, pembukuan simpan pinjam, hingga laporan SHU untuk individu maupun staf lembaga.',
      to: '/perkantoran-bisnis#bisnis',
      cta: 'Lihat Rincian Program Aplikasi Bisnis',
      secondaryTo: '/robotika',
      secondaryLabel: 'Lihat Program Robotika',
    };
  }
  return {
    badge: 'Program Relevan • Perkantoran Modern',
    title: 'Pelatihan Kilat 2 Minggu Microsoft Office & Google Workspace',
    desc: 'Kuasai Word, Excel, PowerPoint, Google Docs, Sheets, dan kolaborasi cloud dalam kelas kecil maks. 8 peserta dengan laptop disediakan.',
    to: '/perkantoran-bisnis',
    cta: 'Lihat Rincian Program Perkantoran & Bisnis',
    secondaryTo: '/robotika',
    secondaryLabel: 'Lihat Program Robotika',
  };
}

export default function BlogPage() {
  const { slug: routeSlug } = useParams();
  const { published, items } = usePublicContent();
  const [cluster, setCluster] = useState('Semua');
  const [expandedId, setExpandedId] = useState(null);

  const allPosts = useMemo(() => {
    if (published) {
      return items.blog.map(mapPublishedBlogPost);
    }

    return BLOG_POSTS.map((post) => ({
      ...post,
      slug: post.slug || post.id,
      excerpt: stripMarkdown(post.excerpt || ''),
      body: Array.isArray(post.content)
        ? post.content.join('\n\n')
        : post.body || '',
      trackCode:
        post.cluster === 'STEM & Robotika'
          ? 'robotika'
          : post.waIntent === 'bisnis'
          ? 'bisnis_erp'
          : 'perkantoran',
    }));
  }, [published, items.blog]);

  const activePost = routeSlug
    ? allPosts.find((post) => post.slug === routeSlug || post.id === routeSlug)
    : null;

  useSeoHead(
    routeSlug
      ? activePost
        ? {
            title: `${activePost.title} — Blog LPK Libra Ngawi`,
            description:
              activePost.excerpt ||
              'Artikel panduan karier, bisnis, dan robotika dari LPK Libra Ngawi.',
            path: `/blog/${encodeURIComponent(activePost.slug || routeSlug)}`,
          }
        : {
            title: 'Artikel Blog — LPK Libra Ngawi',
            description:
              'Artikel panduan Microsoft Office, Google Workspace, ERP/Koperasi, dan Robotika dari LPK Libra Ngawi.',
            path: `/blog/${encodeURIComponent(routeSlug)}`,
          }
      : {
          title: 'Blog & Panduan Karier, Bisnis, dan Robotika — LPK Libra Ngawi',
          description:
            'Artikel praktis seputar Microsoft Excel & Google Workspace, pembukuan toserba dan koperasi, sertifikasi kerja, serta edukasi robotika di Ngawi.',
          path: '/blog',
        }
  );

  // Mode Detail Artikel: /blog/:slug
  if (routeSlug) {

    if (!activePost) {
      return (
        <div className="py-12 sm:py-16">
          <div className="max-w-[820px] mx-auto px-4 sm:px-6">
            <div className="bg-white border border-warm-border rounded-2xl p-8 text-center shadow-sm space-y-4">
              <div className="inline-block bg-warm-alt text-navy-primary text-xs font-semibold px-3 py-1 rounded-full">
                Artikel Tidak Ditemukan
              </div>
              <h1 className="font-display font-bold text-navy-primary text-2xl">
                Artikel belum tersedia atau belum dipublikasikan
              </h1>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                Pastikan artikel berstatus <strong>Terbit</strong> dan Admin sudah menekan tombol{' '}
                <strong>Publikasikan ke Website</strong>.
              </p>
              <Link
                to="/blog"
                className="inline-flex items-center justify-center bg-navy-primary hover:bg-navy-dark text-white text-sm font-semibold px-5 py-2.5 rounded-xl transition"
              >
                ← Kembali ke Semua Artikel
              </Link>
            </div>
          </div>
        </div>
      );
    }

    const relevantProgram = getRelevantProgram(activePost);
    const otherPosts = allPosts.filter(
      (post) => post.id !== activePost.id && post.slug !== activePost.slug
    );
    const sameClusterPosts = otherPosts.filter(
      (post) => post.cluster === activePost.cluster
    );
    const diffClusterPosts = otherPosts.filter(
      (post) => post.cluster !== activePost.cluster
    );
    const relatedPosts = [...sameClusterPosts, ...diffClusterPosts].slice(0, 3);

    return (
      <div className="py-12 sm:py-16">
        <div className="max-w-[820px] mx-auto px-4 sm:px-6 space-y-6">
          <Link
            to="/blog"
            className="inline-flex items-center text-sm font-semibold text-navy-primary hover:text-cta-terracotta transition"
          >
            ← Kembali ke Semua Artikel Blog
          </Link>

          <article className="bg-white border border-warm-border rounded-2xl p-6 sm:p-9 shadow-sm">
            {activePost.imageUrl && (
              <ResponsiveImage
                src={activePost.imageUrl}
                alt={`Ilustrasi artikel ${activePost.title} — LPK Libra Ngawi`}
                contentType="blog"
                variant="banner"
                priority
                className="rounded-xl mb-6 border border-warm-border"
              />
            )}

            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-3">
              <span className="bg-warm-alt text-navy-primary font-semibold px-2.5 py-1 rounded-md">
                {activePost.cluster}
              </span>
              <span>{activePost.date}</span>
              <span>•</span>
              <span>{activePost.readTime}</span>
            </div>

            <h1 className="font-display font-extrabold text-navy-primary text-2xl sm:text-3xl leading-snug mb-3">
              {activePost.title}
            </h1>

            {activePost.excerpt && (
              <p className="text-base text-slate-600 leading-relaxed mb-6 pb-6 border-b border-warm-border">
                {activePost.excerpt}
              </p>
            )}

            <MarkdownRenderer
              content={activePost.body}
              className="text-sm sm:text-base"
            />

            <div className="mt-8 pt-6 border-t border-warm-border flex flex-wrap items-center gap-3">
              <a
                href={waUrl(activePost.waIntent)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center bg-cta-terracotta hover:bg-cta-terracottaDark text-white text-sm font-semibold px-5 py-2.5 rounded-xl transition"
              >
                {activePost.ctaLabel.includes('WhatsApp')
                  ? activePost.ctaLabel
                  : `${activePost.ctaLabel} (WhatsApp)`}
              </a>
              <Link
                to="/blog"
                className="inline-flex items-center justify-center border border-warm-border bg-warm-canvas hover:bg-warm-alt text-navy-primary text-sm font-semibold px-4 py-2.5 rounded-xl transition"
              >
                Lihat Artikel Lainnya
              </Link>
            </div>
          </article>

          {/* Blok Artikel Terkait & Program Relevan (Internal Linking SEO/AEO) */}
          <section
            aria-label="Artikel terkait dan program relevan"
            className="bg-warm-canvas border border-warm-border rounded-2xl p-6 sm:p-8 space-y-6"
          >
            <div>
              <h2 className="font-display font-bold text-navy-primary text-xl mb-1">
                Artikel Terkait &amp; Program Relevan
              </h2>
              <p className="text-xs sm:text-sm text-slate-600">
                Lanjutkan eksplorasi ke program pelatihan resmi LPK Libra Ngawi dan panduan terkait lainnya.
              </p>
            </div>

            <div className="bg-white border border-warm-border rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="inline-block text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-navy-soft text-navy-primary">
                  {relevantProgram.badge}
                </div>
                <h3 className="font-display font-bold text-navy-primary text-base sm:text-lg leading-snug">
                  {relevantProgram.title}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {relevantProgram.desc}
                </p>
              </div>
              <div className="flex flex-col gap-2 shrink-0">
                <Link
                  to={relevantProgram.to}
                  className="inline-flex items-center justify-center bg-navy-primary hover:bg-navy-dark text-white text-xs sm:text-sm font-semibold px-4 py-2.5 rounded-xl transition text-center"
                >
                  {relevantProgram.cta}
                </Link>
                <Link
                  to="/cek-sertifikat"
                  className="inline-flex items-center justify-center border border-warm-border bg-warm-canvas hover:bg-warm-alt text-navy-primary text-xs font-semibold px-4 py-2 rounded-xl transition text-center"
                >
                  Cek Keaslian Sertifikat Online
                </Link>
              </div>
            </div>

            {relatedPosts.length > 0 && (
              <div className="space-y-3">
                <h3 className="font-display font-semibold text-navy-primary text-sm uppercase tracking-wider">
                  Artikel Terkait Lainnya
                </h3>
                <div className="grid sm:grid-cols-3 gap-3.5">
                  {relatedPosts.map((relPost) => (
                    <Link
                      key={relPost.id}
                      to={`/blog/${encodeURIComponent(relPost.slug || relPost.id)}`}
                      className="bg-white border border-warm-border hover:border-navy-primary/40 rounded-xl p-4 flex flex-col justify-between gap-2 transition shadow-sm"
                    >
                      <div>
                        <span className="inline-block text-[11px] font-semibold px-2 py-0.5 rounded bg-warm-alt text-navy-primary mb-2">
                          {relPost.cluster}
                        </span>
                        <div className="font-display font-bold text-navy-primary text-sm leading-snug line-clamp-3">
                          {relPost.title}
                        </div>
                      </div>
                      <span className="text-xs font-semibold text-cta-terracotta">
                        Baca artikel →
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-2 border-t border-warm-border flex flex-wrap items-center gap-4 text-xs font-semibold text-navy-primary">
              <Link to={relevantProgram.secondaryTo} className="hover:text-cta-terracotta transition">
                {relevantProgram.secondaryLabel} →
              </Link>
              <Link to="/marketplace" className="hover:text-cta-terracotta transition">
                Lihat Kreasi Alumni &amp; Kit Robotika →
              </Link>
            </div>
          </section>
        </div>
      </div>
    );
  }

  const posts =
    cluster === 'Semua'
      ? allPosts
      : allPosts.filter((post) => post.cluster === cluster);

  const activeExpandedId =
    expandedId === null ? (posts[0]?.id || '') : expandedId;

  return (
    <div className="py-12 sm:py-16">
      <div className="max-w-[960px] mx-auto px-4 sm:px-6">
        <div className="mb-8">
          <div className="inline-block bg-navy-soft text-navy-primary text-xs font-semibold px-3 py-1 rounded-full mb-3">
            Wawasan Karier, Bisnis &amp; STEM Ngawi
          </div>
          <h1 className="font-display font-extrabold text-navy-primary text-3xl sm:text-4xl mb-3">
            Blog &amp; Panduan Praktis LPK Libra
          </h1>
          <p className="text-slate-600 text-base leading-relaxed">
            Artikel ringkas seputar keterampilan Excel &amp; Google Workspace,
            pembukuan toserba/koperasi, sertifikasi kerja, serta edukasi robotika.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 mb-8">
          {BLOG_CLUSTERS.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setCluster(item)}
              className={`px-4 py-2 rounded-xl text-sm font-semibold transition min-h-[42px] ${
                cluster === item
                  ? 'bg-navy-primary text-white'
                  : 'bg-white border border-warm-border text-slate-700 hover:bg-warm-alt'
              }`}
            >
              {item}
            </button>
          ))}
        </div>

        <div className="space-y-5">
          {posts.length === 0 ? (
            <div className="bg-white border border-warm-border rounded-2xl p-8 text-center shadow-sm space-y-3">
              <h2 className="font-display font-bold text-navy-primary text-lg">
                Belum ada artikel pada kategori ini
              </h2>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                Artikel blog terbaru LPK Libra akan segera tayang setelah dipublikasikan oleh Admin.
              </p>
              <a
                href={waUrl('office')}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center bg-cta-terracotta hover:bg-cta-terracottaDark text-white text-sm font-semibold px-5 py-2.5 rounded-xl transition"
              >
                Konsultasi Program via WhatsApp
              </a>
            </div>
          ) : (
            posts.map((post, postIdx) => {
              const isExpanded = activeExpandedId === post.id;
              return (
                <article
                  key={post.id}
                  className="bg-white border border-warm-border rounded-2xl p-6 sm:p-7 shadow-sm"
                >
                  {post.imageUrl && (
                    <ResponsiveImage
                      src={post.imageUrl}
                      alt={`Ilustrasi artikel ${post.title} — LPK Libra Ngawi`}
                      contentType="blog"
                      variant="banner"
                      priority={postIdx === 0}
                      className="rounded-xl mb-4 border border-warm-border"
                    />
                  )}

                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-2">
                    <span className="bg-warm-alt text-navy-primary font-semibold px-2.5 py-1 rounded-md">
                      {post.cluster}
                    </span>
                    <span>{post.date}</span>
                    <span>•</span>
                    <span>{post.readTime}</span>
                  </div>

                  <h2 className="font-display font-bold text-navy-primary text-xl sm:text-2xl mb-2">
                    <Link
                      to={`/blog/${encodeURIComponent(post.slug || post.id)}`}
                      className="hover:text-cta-terracotta transition"
                    >
                      {post.title}
                    </Link>
                  </h2>
                  <p className="text-sm sm:text-base text-slate-600 leading-relaxed mb-4">
                    {post.excerpt}
                  </p>

                  {isExpanded && (
                    <div className="border-t border-warm-border pt-4 mt-4 space-y-3">
                      <MarkdownRenderer
                        content={post.body}
                        className="text-sm sm:text-base"
                      />
                      <div className="pt-2">
                        <a
                          href={waUrl(post.waIntent)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center bg-cta-terracotta hover:bg-cta-terracottaDark text-white text-sm font-semibold px-5 py-2.5 rounded-xl transition"
                        >
                          {post.ctaLabel.includes('WhatsApp')
                            ? post.ctaLabel
                            : `${post.ctaLabel} (WhatsApp)`}
                        </a>
                      </div>
                    </div>
                  )}

                  <div className="mt-3 flex flex-wrap items-center gap-4">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? '' : post.id)}
                      className="text-sm font-semibold text-navy-primary hover:text-cta-terracotta transition"
                    >
                      {isExpanded ? 'Tutup Ringkasan ▴' : 'Baca di Sini ▾'}
                    </button>
                    <Link
                      to={`/blog/${encodeURIComponent(post.slug || post.id)}`}
                      className="text-sm font-semibold text-cta-terracotta hover:underline"
                    >
                      Buka Halaman Artikel →
                    </Link>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
