import { useMemo, useState } from 'react';
import { ArrowRight, Search, Sparkles } from 'lucide-react';
import { StudioMedia } from '../components/StudioMedia.tsx';
import { getInvitationPriceSummary } from '../lib/priceDisplay.ts';
import type { InvitationCategory, InvitationDesign } from '../shared/types.ts';

interface InvitationsStudioPageProps {
  categories: InvitationCategory[];
  invitations: InvitationDesign[];
  initialCategorySlug?: string;
  onNavigate: (path: string) => void;
}

export function InvitationsStudioPage({
  categories,
  invitations,
  initialCategorySlug = 'all',
  onNavigate,
}: InvitationsStudioPageProps) {
  const [selectedCat, setSelectedCat] = useState<string>(initialCategorySlug || 'all');
  const [selectedStyle, setSelectedStyle] = useState<string>('all');
  const [query, setQuery] = useState('');

  const styles = useMemo(() => {
    const s = new Set<string>(['all']);
    for (const inv of invitations) {
      if (inv.style_tag) s.add(inv.style_tag);
    }
    return Array.from(s);
  }, [invitations]);

  const activeCategory = categories.find((c) => c.slug === selectedCat) || null;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return invitations.filter((inv) => {
      if (selectedCat !== 'all' && inv.category_slug !== selectedCat) return false;
      if (selectedStyle !== 'all' && inv.style_tag !== selectedStyle) return false;
      if (!q) return true;
      return (
        inv.title.toLowerCase().includes(q) ||
        inv.short_description.toLowerCase().includes(q) ||
        (inv.category_name || '').toLowerCase().includes(q) ||
        inv.style_tag.toLowerCase().includes(q)
      );
    });
  }, [invitations, selectedCat, selectedStyle, query]);

  return (
    <div className="w-full">
      <section className="royal-band-charcoal">
        <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-12">
          {/* Breadcrumb */}
          <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-2 text-xs text-[#6E685D] dark:text-[#B5AFA4]">
            <button type="button" onClick={() => onNavigate('/')} className="hover:text-[#8E6822] dark:hover:text-[#D4AF37] cursor-pointer">
              Home
            </button>
            <span aria-hidden="true">/</span>
            <button type="button" onClick={() => onNavigate('/invitations')} className="hover:text-[#8E6822] dark:hover:text-[#D4AF37] cursor-pointer">
              The Invitation Studio
            </button>
            {activeCategory && (
              <>
                <span aria-hidden="true">/</span>
                <span className="text-[#14181A] dark:text-[#F5F0E6] font-medium">{activeCategory.name}</span>
              </>
            )}
          </nav>

          {/* Editorial Studio Header */}
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-wider uppercase text-[#8E6822] dark:text-[#D4AF37]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>BookCraft Invitation Atelier · GurucraftPro</span>
            </div>
            <h1 className="mt-2 font-display text-4xl font-semibold text-[#14181A] dark:text-[#F5F0E6] sm:text-5xl text-balance">
              {activeCategory
                ? activeCategory.name
                : 'The Invitation Studio – Every Celebration, Beautifully Designed.'}
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#4B463D] dark:text-[#B5AFA4]">
              {activeCategory
                ? activeCategory.description
                : 'Bespoke wedding suites, milestone birthdays, spiritual blessings, executive gala invitations, and WhatsApp-ready animated invites. Preview typography live or commission a custom design.'}
            </p>

            {/* Category Tabs + Style & Search */}
            <div className="mt-7 space-y-4">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCat('all');
                    if (initialCategorySlug !== 'all') onNavigate('/invitations');
                  }}
                  className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedCat === 'all'
                      ? 'bg-[#121719] text-[#F5F0E6] dark:bg-[#D4AF37] dark:text-[#0A0D0E] shadow-sm'
                      : 'bg-white/90 dark:bg-[#171D20] text-[#4B463D] dark:text-[#B5AFA4] hover:text-[#14181A] dark:hover:text-[#F5F0E6]'
                  }`}
                >
                  All Celebrations
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCat(cat.slug)}
                    className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      selectedCat === cat.slug
                        ? 'bg-[#121719] text-[#F5F0E6] dark:bg-[#D4AF37] dark:text-[#0A0D0E] shadow-sm'
                        : 'bg-white/90 dark:bg-[#171D20] text-[#4B463D] dark:text-[#B5AFA4] hover:text-[#14181A] dark:hover:text-[#F5F0E6]'
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-[#6E685D] dark:text-[#B5AFA4]">Style:</span>
                  {styles.map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setSelectedStyle(st)}
                      className={`rounded-md px-2.5 py-1 text-xs cursor-pointer transition-colors ${
                        selectedStyle === st
                          ? 'bg-[#D4AF37]/20 text-[#14181A] dark:text-[#F5F0E6] font-medium'
                          : 'bg-white/70 dark:bg-[#121719] text-[#4B463D] dark:text-[#B5AFA4] hover:text-[#14181A] dark:hover:text-[#F5F0E6]'
                      }`}
                    >
                      {st === 'all' ? 'All Styles' : st}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-80">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E685D] dark:text-[#B5AFA4]" />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search wedding, digital, gala..."
                    className="w-full rounded-lg border border-[#D8CEB8]/70 dark:border-[#D4AF37]/25 bg-white dark:bg-[#121719] py-2 pl-9 pr-3 text-sm text-[#14181A] dark:text-[#F5F0E6] placeholder:text-[#6E685D] dark:placeholder:text-[#B5AFA4]/50 focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-12">
        {/* Gallery */}
        {filtered.length === 0 ? (
          <div className="py-16 text-center space-y-3">
            <p className="font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
              No invitation designs match your current filter.
            </p>
            <p className="text-sm text-[#4B463D] dark:text-[#B5AFA4]">
              Clear your search or select another celebration category.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-7 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {filtered.map((inv) => {
              const summary = getInvitationPriceSummary(inv);
              return (
                <article
                  key={inv.id}
                  className="group flex flex-col overflow-hidden rounded-xl bg-white/95 dark:bg-[#121719] shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)] transition-all hover:-translate-y-0.5 hover:shadow-[0_12px_28px_rgba(20,24,26,0.08)] dark:hover:shadow-[0_16px_38px_rgba(0,0,0,0.45)]"
                >
                  <StudioMedia
                    src={inv.preview_image}
                    alt={inv.image_alt || inv.title}
                    title={inv.title}
                    aspectClass={inv.orientation === 'landscape' ? 'aspect-[4/3]' : 'aspect-[3/4]'}
                  />
                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#6E685D] dark:text-[#B5AFA4]">
                        <span>{inv.category_name}</span>
                        <span aria-hidden="true">·</span>
                        <span>{inv.style_tag}</span>
                        {inv.delivery_days && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{inv.delivery_days}d turnaround</span>
                          </>
                        )}
                      </div>
                      <h2 className="mt-2 font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6] group-hover:text-[#8E6822] dark:group-hover:text-[#D4AF37] transition-colors">
                        {inv.title}
                      </h2>
                      <p className="mt-2 text-sm leading-relaxed text-[#4B463D] dark:text-[#B5AFA4] line-clamp-2">
                        {inv.short_description}
                      </p>
                      <p className="mt-2.5 text-xs text-[#6E685D] dark:text-[#B5AFA4]/90">
                        Formats: {inv.supported_formats.map((f) => f.charAt(0).toUpperCase() + f.slice(1)).join(' · ')}
                      </p>
                    </div>

                    <div className="mt-5 flex items-center justify-between pt-4">
                      <div>
                        <p className="font-mono text-sm font-semibold text-[#14181A] dark:text-[#F5F0E6] tabular-nums">
                          {summary.headline}
                        </p>
                        <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">{summary.subline}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigate(`/invitations/${inv.slug}`)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#121719] dark:bg-[#D4AF37] px-3.5 py-2 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] hover:bg-[#1E2528] dark:hover:bg-[#E2C05B] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <span>{summary.isQuotable ? 'Request Quote' : 'Personalize'}</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
