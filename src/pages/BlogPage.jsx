import { useMemo, useState } from 'react';
import { BLOG_CLUSTERS, BLOG_POSTS } from '../data/blogPosts';
import { waUrl } from '../data/siteContent';
import {
  isSafeImageUrl,
  splitParagraphs,
  trackToWaIntent,
  usePublicContent,
} from '../lib/publicContent';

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
        merged.push(post);
      }
    }

    return merged;
  }, [items.blog]);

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
                  <img
                    src={post.imageUrl}
                    alt={post.title}
                    loading="lazy"
                    className="w-full h-52 sm:h-64 object-cover rounded-xl mb-4 border border-warm-border"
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
                  {post.title}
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

                <button
                  type="button"
                  onClick={() => setExpandedId(isExpanded ? '' : post.id)}
                  className="mt-3 text-sm font-semibold text-navy-primary hover:text-cta-terracotta transition"
                >
                  {isExpanded ? 'Tutup Artikel ▴' : 'Baca Selengkapnya ▾'}
                </button>
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
}
