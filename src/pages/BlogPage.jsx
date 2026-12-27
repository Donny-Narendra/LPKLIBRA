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

function formatBlogDate(value) {
  if (!value) {
    return 'Terbaru';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return 'Terbaru';
  }
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

function mapPublishedBlogPost(row) {
  const paragraphs = splitParagraphs(row.body);
  const rawText = `${row.body || ''} ${row.summary || ''}`.trim();
  const words = rawText ? rawText.split(/\s+/).filter(Boolean).length : 0;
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
    ctaLabel: 'Konsultasi via WhatsApp',
  };
}

export default function BlogPage() {
  const { slug: routeSlug } = useParams();
  const { items } = usePublicContent();
  const [cluster, setCluster] = useState('Semua');
  const [expandedId, setExpandedId] = useState(BLOG_POSTS[0].id);

  const allPosts = useMemo(() => {
    const publishedPosts = items.blog.map(mapPublishedBlogPost);
    const seen = new Set();
    const merged = [];

    for (const post of publishedPosts) {
      const key = post.slug || post.id;
      if (key && !seen.has(key)) {
        seen.add(key);
        merged.push(post);
      }
    }

    for (const post of BLOG_POSTS) {
      if (!seen.has(post.id)) {
        seen.add(post.id);
        merged.push({ ...post, slug: post.slug || post.id });
      }
    }

    return merged;
  }, [items.blog]);

  // Mode Detail Artikel: /blog/:slug
  if (routeSlug) {
    const activePost = allPosts.find(
      (post) => post.slug === routeSlug || post.id === routeSlug
    );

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
                alt={activePost.title}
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
          {posts.map((post) => {
            const isExpanded = expandedId === post.id;
            return (
              <article
                key={post.id}
                className="bg-white border border-warm-border rounded-2xl p-6 sm:p-7 shadow-sm"
              >
                {post.imageUrl && (
                  <ResponsiveImage
                    src={post.imageUrl}
                    alt={post.title}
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
          })}
        </div>
      </div>
    </div>
  );
}
