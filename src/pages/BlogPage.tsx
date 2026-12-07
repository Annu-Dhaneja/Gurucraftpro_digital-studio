import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Eye, Search } from 'lucide-react';
import { RoyalCornerFlourishes } from '../components/RoyalOrnament.tsx';
import { apiFetch } from '../lib/api.ts';
import type { BlogPost } from '../shared/types.ts';

interface BlogPageProps {
  slug?: string | null;
  preview?: boolean;
  onNavigate: (path: string) => void;
  onLoadedPost?: (post: BlogPost | null) => void;
}

export function BlogPage({ slug, preview, onNavigate, onLoadedPost }: BlogPageProps) {
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  const [activePost, setActivePost] = useState<BlogPost | null>(null);
  const [relatedPosts, setRelatedPosts] = useState<BlogPost[]>([]);
  const [isDraftPreview, setIsDraftPreview] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (slug) {
      setLoading(true);
      setError(null);
      const qs = preview ? '?preview=1' : '';
      apiFetch<{
        post: BlogPost;
        isDraftPreview?: boolean;
        relatedPosts?: BlogPost[];
      }>(`/api/blog/${encodeURIComponent(slug)}${qs}`)
        .then((res) => {
          setActivePost(res.post);
          setIsDraftPreview(Boolean(res.isDraftPreview));
          setRelatedPosts(res.relatedPosts || []);
          onLoadedPost?.(res.post);
        })
        .catch((err) => {
          setActivePost(null);
          onLoadedPost?.(null);
          setError(err instanceof Error ? err.message : 'Article not found.');
        })
        .finally(() => setLoading(false));
      return;
    }

    onLoadedPost?.(null);
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (selectedCategory !== 'All') params.set('category', selectedCategory);
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    const qs = params.toString();
    apiFetch<{ posts: BlogPost[]; categories: string[] }>(`/api/blog${qs ? `?${qs}` : ''}`)
      .then((res) => {
        setPosts(res.posts || []);
        setCategories(res.categories || []);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Unable to load studio journal.');
      })
      .finally(() => setLoading(false));
  }, [slug, preview, selectedCategory, searchQuery, onLoadedPost]);

  // Article Reader View
  if (slug) {
    if (loading) {
      return (
        <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-20 text-sm text-[#4B463D] dark:text-[#B5AFA4]">
          Loading studio journal article...
        </div>
      );
    }

    if (error || !activePost) {
      return (
        <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-20 space-y-4">
          <p className="text-xs font-semibold text-[#8E6822] dark:text-[#D4AF37]">
            Studio Journal
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
            Article Unavailable
          </h1>
          <p className="text-sm text-[#4B463D] dark:text-[#B5AFA4]">
            {error || 'This article may still be in draft mode or has moved.'}
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/blog')}
            className="royal-cta-primary inline-flex items-center gap-2 rounded-lg bg-[#121719] dark:bg-[#D4AF37] px-5 py-2.5 text-xs font-semibold text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to All Articles</span>
          </button>
        </div>
      );
    }

    const paragraphs = activePost.content
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);

    return (
      <article className="w-full max-w-full">
        {isDraftPreview && (
          <div className="w-full bg-amber-950/90 text-amber-100 px-4 sm:px-6 lg:px-8 py-2.5 text-xs flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2">
              <Eye className="h-3.5 w-3.5 shrink-0" />
              <strong>Admin Draft Preview</strong> — This article is not yet visible to public visitors.
            </span>
            <button
              type="button"
              onClick={() => onNavigate('/admin')}
              className="underline font-medium cursor-pointer"
            >
              Return to Admin
            </button>
          </div>
        )}

        <header className="relative w-full royal-band-teal py-14 sm:py-16 px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-4xl space-y-4">
            <button
              type="button"
              onClick={() => onNavigate('/blog')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8E6822] dark:text-[#D4AF37] hover:underline cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Studio Journal</span>
            </button>

            <div className="flex flex-wrap items-center gap-2 text-xs text-[#6E685D] dark:text-[#B5AFA4]">
              <span>{activePost.category}</span>
              <span aria-hidden="true">·</span>
              <span>{activePost.author_name}</span>
              {activePost.published_at && (
                <>
                  <span aria-hidden="true">·</span>
                  <time dateTime={activePost.published_at}>
                    {new Date(activePost.published_at).toLocaleDateString()}
                  </time>
                </>
              )}
            </div>

            <h1 className="font-display text-3xl sm:text-5xl font-semibold leading-tight text-[#14181A] dark:text-[#F5F0E6] text-balance">
              {activePost.title}
            </h1>

            {activePost.excerpt && (
              <p className="text-base sm:text-lg leading-relaxed text-[#4B463D] dark:text-[#DFD9CE]">
                {activePost.excerpt}
              </p>
            )}
          </div>
        </header>

        <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
          <div className="mx-auto max-w-4xl space-y-8">
            {activePost.cover_image && (
              <div className="overflow-hidden rounded-xl border border-[#C89D54]/25 dark:border-[#D4AF37]/20 bg-[#121719]">
                <img
                  src={activePost.cover_image}
                  alt={activePost.cover_alt || activePost.title}
                  referrerPolicy="no-referrer"
                  className="w-full max-h-[460px] object-cover"
                />
              </div>
            )}

            <div className="space-y-5 text-[15px] sm:text-base leading-[1.75] text-[#2A2620] dark:text-[#DFD9CE]">
              {paragraphs.map((para, idx) => (
                <p key={idx}>{para}</p>
              ))}
            </div>

            {activePost.tags.length > 0 && (
              <div className="border-t border-[#D8CEB8]/70 dark:border-[#D4AF37]/15 pt-5 text-xs text-[#6E685D] dark:text-[#B5AFA4]">
                Topics: {activePost.tags.join(' · ')}
              </div>
            )}

            <div className="relative rounded-xl border border-[#C89D54]/25 dark:border-[#D4AF37]/25 royal-marble-surface p-6 sm:p-8 flex flex-wrap items-center justify-between gap-4">
              <RoyalCornerFlourishes subtle />
              <div className="relative space-y-1 max-w-xl">
                <h2 className="font-display text-2xl font-semibold text-[#F5F0E6]">
                  Commission Custom Design With Gurucraftpro
                </h2>
                <p className="text-xs sm:text-sm text-[#B5AFA4]">
                  Explore publishing-grade book covers, bespoke invitation suites, and custom stationery tailored to your imprint.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/design-finder')}
                className="relative royal-cta-primary inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-5 py-2.5 text-xs font-semibold text-[#0A0D0E] cursor-pointer"
              >
                <span>Start Design Brief</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {relatedPosts.length > 0 && (
          <section className="w-full royal-band-charcoal px-4 sm:px-6 lg:px-8 py-12">
            <div className="mx-auto max-w-6xl space-y-6">
              <h2 className="font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                More From The Studio Journal
              </h2>
              <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
                {relatedPosts.map((rel) => (
                  <button
                    key={rel.id}
                    type="button"
                    onClick={() => onNavigate(`/blog/${rel.slug}`)}
                    className="gc-card-swipe text-left rounded-xl bg-white/95 dark:bg-[#121719] p-5 space-y-2.5 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)] cursor-pointer"
                  >
                    <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">{rel.category}</p>
                    <h3 className="font-display text-lg font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                      {rel.title}
                    </h3>
                    <p className="text-xs leading-relaxed text-[#4B463D] dark:text-[#B5AFA4] line-clamp-2">
                      {rel.excerpt}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}
      </article>
    );
  }

  // Journal Listing View
  const allCats = ['All', ...categories.filter(Boolean)];

  return (
    <div className="w-full max-w-full">
      <section className="relative w-full royal-marble-surface px-4 sm:px-6 lg:px-8 py-14 sm:py-16">
        <RoyalCornerFlourishes />
        <div className="relative mx-auto max-w-7xl space-y-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#D4AF37]">
            <BookOpen className="h-4 w-4 shrink-0" />
            <span>Gurucraftpro · Editorial &amp; Craft Journal</span>
          </div>
          <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#F5F0E6] text-balance max-w-3xl">
            Notes on Typography, Print Craft &amp; Publishing Architecture
          </h1>
          <p className="max-w-2xl text-sm sm:text-base text-[#B5AFA4] leading-relaxed">
            Practical production guides, cover anatomy dissections, and design notes authored by our editorial desk.
          </p>

          <div className="pt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              {allCats.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                    selectedCategory === cat
                      ? 'bg-[#D4AF37] text-[#0A0D0E]'
                      : 'bg-[#171D20] text-[#DFD9CE] hover:bg-[#1E2528]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#B5AFA4]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search journal articles..."
                className="w-full rounded-md border border-[#D4AF37]/25 bg-[#0A0D0E]/90 py-2 pl-9 pr-3 text-xs text-[#F5F0E6] focus:border-[#D4AF37] focus:outline-none"
              />
            </div>
          </div>
        </div>
      </section>

      <section className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-12">
        <div className="mx-auto max-w-7xl">
          {loading ? (
            <p className="text-sm text-[#4B463D] dark:text-[#B5AFA4]">Loading studio articles...</p>
          ) : error ? (
            <p className="text-sm text-red-700 dark:text-red-300">{error}</p>
          ) : posts.length === 0 ? (
            <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-10 text-center space-y-3">
              <p className="font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                No Journal Articles Match Your Filter
              </p>
              <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">
                Clear your search filter or check back soon for new studio dispatches.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('All');
                  setSearchQuery('');
                }}
                className="rounded-md bg-[#121719] dark:bg-[#D4AF37] px-4 py-2 text-xs font-semibold text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
              >
                Show All Articles
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {posts.map((post) => (
                <article
                  key={post.id}
                  onClick={() => onNavigate(`/blog/${post.slug}`)}
                  className="gc-card-swipe flex flex-col overflow-hidden rounded-xl bg-white/95 dark:bg-[#121719] shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)] cursor-pointer"
                >
                  {post.cover_image ? (
                    <img
                      src={post.cover_image}
                      alt={post.cover_alt || post.title}
                      referrerPolicy="no-referrer"
                      className="h-48 w-full object-cover bg-[#0A0D0E]"
                    />
                  ) : (
                    <div className="h-48 w-full royal-marble-surface flex flex-col justify-end p-5">
                      <BookOpen className="h-5 w-5 text-[#D4AF37] mb-2" />
                      <p className="font-editorial italic text-sm text-[#DFD9CE]">
                        {post.category}
                      </p>
                    </div>
                  )}
                  <div className="flex flex-1 flex-col justify-between p-6 space-y-4">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#6E685D] dark:text-[#B5AFA4]">
                        <span>{post.category}</span>
                        {post.published_at && (
                          <>
                            <span aria-hidden="true">·</span>
                            <time dateTime={post.published_at}>
                              {new Date(post.published_at).toLocaleDateString()}
                            </time>
                          </>
                        )}
                      </div>
                      <h2 className="font-display text-xl font-semibold text-[#14181A] dark:text-[#F5F0E6] leading-snug">
                        {post.title}
                      </h2>
                      {post.excerpt && (
                        <p className="text-xs leading-relaxed text-[#4B463D] dark:text-[#B5AFA4] line-clamp-3">
                          {post.excerpt}
                        </p>
                      )}
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8E6822] dark:text-[#D4AF37]">
                      <span>Read Article</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
