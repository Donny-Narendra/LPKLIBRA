import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { BLOG_CLUSTERS, BLOG_POSTS } from '../data/blogPosts';
import { waUrl } from '../data/siteContent';
import {
  isSafeImageUrl,
  splitParagraphs,
  trackToWaIntent,
  usePublicContent,
} from '../lib/publicContent';
import ResponsiveImage from '../components/ResponsiveImage';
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

function mapPublishedBlogPost(row) {
  const paragraphs = splitParagraphs(row.body);
  const wordSource = (row.body || '').trim() || (row.summary || '').trim();
  const words = wordSource ? wordSource.split(/\s+/).filter(Boolean).length : 0;
  const readTime = `${Math.max(1, Math.ceil(words / 180))} menit baca`;

  return {
    id: `cms-${row.id}`,
    slug: row.slug || '',
    cluster: row.track_code === 'robotika' ? 'STEM & Robotika' : 'Karier & Bisnis',
    date: formatBlogDate(row.updated_at),
    readTime,
    title: row.title,
    excerpt: row.summary || paragraphs[0] || '',
    content: paragraphs.length > 0 ? paragraphs : row.summary ? [row.summary] : [],
    imageUrl: isSafeImageUrl(row.image_url) ? row.image_url : '',
    waIntent: trackToWaIntent(row.track_code),
    ctaLabel: ctaLabelForTrack(row.track_code),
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

            <div className="space-y-4 text-sm sm:text-base text-slate-700 leading-relaxed">
              {activePost.content.map((para, idx) => (
                <p key={idx}>{para}</p>
              ))}
            </div>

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
            posts.map((post) => {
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
                    <div className="border-t border-warm-border pt-4 mt-4 space-y-3 text-sm sm:text-base text-slate-700 leading-relaxed">
                      {post.content.map((para, idx) => (
                        <p key={idx}>{para}</p>
                      ))}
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
