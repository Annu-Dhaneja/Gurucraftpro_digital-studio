import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Eye } from 'lucide-react';
import { RoyalCornerFlourishes } from '../components/RoyalOrnament.tsx';
import { apiFetch } from '../lib/api.ts';
import type { CmsPage } from '../shared/types.ts';

interface CustomCmsPageProps {
  slug: string;
  preview?: boolean;
  onNavigate: (path: string) => void;
  onLoadedPage?: (page: CmsPage | null) => void;
}

export function CustomCmsPage({ slug, preview, onNavigate, onLoadedPage }: CustomCmsPageProps) {
  const [page, setPage] = useState<CmsPage | null>(null);
  const [isDraftPreview, setIsDraftPreview] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    const qs = preview ? '?preview=1' : '';
    apiFetch<{ page: CmsPage; isDraftPreview?: boolean }>(`/api/pages/${encodeURIComponent(slug)}${qs}`)
      .then((res) => {
        setPage(res.page);
        setIsDraftPreview(Boolean(res.isDraftPreview));
        onLoadedPage?.(res.page);
      })
      .catch((err) => {
        setPage(null);
        onLoadedPage?.(null);
        setError(err instanceof Error ? err.message : 'Custom page not found.');
      })
      .finally(() => setLoading(false));
  }, [slug, preview, onLoadedPage]);

  if (loading) {
    return (
      <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-20 text-sm text-[#4B463D] dark:text-[#B5AFA4]">
        Loading page...
      </div>
    );
  }

  if (error || !page) {
    return (
      <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-20 space-y-4">
        <p className="text-xs font-semibold text-[#8E6822] dark:text-[#D4AF37]">Studio Page</p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
          Page Not Found
        </h1>
        <p className="text-sm text-[#4B463D] dark:text-[#B5AFA4]">
          {error || 'The requested custom page is unavailable or still in draft mode.'}
        </p>
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="royal-cta-primary inline-flex items-center gap-2 rounded-lg bg-[#121719] dark:bg-[#D4AF37] px-5 py-2.5 text-xs font-semibold text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Return Home</span>
        </button>
      </div>
    );
  }

  const sections =
    Array.isArray(page.sections) && page.sections.length > 0
      ? page.sections
      : Array.isArray(page.content_sections)
        ? page.content_sections
        : [];

  return (
    <div className="w-full max-w-full">
      {isDraftPreview && (
        <div className="w-full bg-amber-950/90 text-amber-100 px-4 sm:px-6 lg:px-8 py-2.5 text-xs flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2">
            <Eye className="h-3.5 w-3.5 shrink-0" />
            <strong>Admin Draft Preview</strong> — Viewing unpublished page /p/{page.slug}.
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

      <section className="relative w-full royal-marble-surface px-4 sm:px-6 lg:px-8 py-14 sm:py-16">
        <RoyalCornerFlourishes />
        <div className="relative mx-auto max-w-5xl space-y-4">
          <p className="text-xs font-semibold text-[#D4AF37]">Gurucraftpro · Studio Edition</p>
          <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#F5F0E6] text-balance">
            {page.title}
          </h1>
          {page.summary && (
            <p className="max-w-3xl text-sm sm:text-base leading-relaxed text-[#B5AFA4]">
              {page.summary}
            </p>
          )}
        </div>
      </section>

      <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-12">
        <div className="mx-auto max-w-5xl space-y-10">
          {page.hero_image && (
            <div className="overflow-hidden rounded-xl border border-[#C89D54]/25 dark:border-[#D4AF37]/20 bg-[#121719]">
              <img
                src={page.hero_image}
                alt={page.title}
                referrerPolicy="no-referrer"
                className="w-full max-h-[460px] object-cover"
              />
            </div>
          )}

          {sections.length > 0 && (
            <div className={page.template === 'landing' ? 'grid grid-cols-1 gap-6 md:grid-cols-2' : 'space-y-8'}>
              {sections.map((sec, idx) => (
                <section
                  key={idx}
                  className="rounded-xl bg-white/95 dark:bg-[#121719] p-6 sm:p-8 space-y-3 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]"
                >
                  {sec.heading && (
                    <h2 className="font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                      {sec.heading}
                    </h2>
                  )}
                  {sec.body && (
                    <div className="space-y-3 text-sm sm:text-[15px] leading-relaxed text-[#4B463D] dark:text-[#DFD9CE]">
                      {sec.body
                        .split(/\n{2,}/)
                        .map((p) => p.trim())
                        .filter(Boolean)
                        .map((para, pIdx) => (
                          <p key={pIdx}>{para}</p>
                        ))}
                    </div>
                  )}
                </section>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#D8CEB8]/70 dark:border-[#D4AF37]/15 pt-8">
            <button
              type="button"
              onClick={() => onNavigate('/services')}
              className="inline-flex items-center gap-2 rounded-lg border border-[#D8CEB8] dark:border-[#D4AF37]/30 px-4 py-2.5 text-xs font-medium cursor-pointer"
            >
              <span>Explore Services &amp; Pricing</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/design-finder')}
              className="royal-cta-primary inline-flex items-center gap-2 rounded-lg bg-[#121719] dark:bg-[#D4AF37] px-5 py-2.5 text-xs font-semibold text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
            >
              <span>Start Custom Design</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
