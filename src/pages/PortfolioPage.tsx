import { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { StudioMedia } from '../components/StudioMedia.tsx';
import type { PortfolioItem } from '../shared/types.ts';

interface PortfolioPageProps {
  items: PortfolioItem[];
  onNavigate: (path: string) => void;
}

export function PortfolioPage({ items, onNavigate }: PortfolioPageProps) {
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [lightboxItem, setLightboxItem] = useState<PortfolioItem | null>(null);

  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    for (const it of items) {
      if (it.category) set.add(it.category);
    }
    return Array.from(set);
  }, [items]);

  const filtered = useMemo(() => {
    if (selectedCategory === 'All') return items;
    return items.filter((it) => it.category === selectedCategory);
  }, [items, selectedCategory]);

  return (
    <div className="w-full">
      <section className="royal-band-charcoal">
        <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-12">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#8E6822] dark:text-[#D4AF37]">
            BookCraft Studio Craft Archive
          </p>
          <h1 className="mt-2 font-display text-4xl font-semibold text-[#14181A] dark:text-[#F5F0E6] sm:text-5xl text-balance">
            Portfolio &amp; Studio Specimens
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#4B463D] dark:text-[#B5AFA4]">
            Curated book covers, foil bindings, author identity suites, and bespoke print specimens produced by BookCraft Studio. Studio placeholders are transparently labeled when artwork is pending upload.
          </p>

          <div className="mt-6 flex flex-wrap gap-2">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-[#121719] text-[#F5F0E6] dark:bg-[#D4AF37] dark:text-[#0A0D0E] shadow-sm'
                    : 'bg-white/90 dark:bg-[#171D20] text-[#4B463D] dark:text-[#B5AFA4] hover:text-[#14181A] dark:hover:text-[#F5F0E6]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-12">
        {filtered.length === 0 ? (
          <div className="py-16 text-center text-sm text-[#4B463D] dark:text-[#B5AFA4]">
            No portfolio projects published in this category yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-7 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {filtered.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setLightboxItem(item)}
                className="text-left group overflow-hidden rounded-xl bg-white/95 dark:bg-[#121719] shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)] transition-all hover:-translate-y-0.5 hover:shadow-[0_12px_28px_rgba(20,24,26,0.08)] dark:hover:shadow-[0_16px_38px_rgba(0,0,0,0.45)] cursor-pointer"
              >
                <StudioMedia
                  src={item.image_url}
                  alt={item.title}
                  title={item.title}
                  isPlaceholder={item.is_placeholder === 1}
                  aspectClass="aspect-[4/3]"
                />
                <div className="p-5">
                  <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">
                    {item.category}
                    {item.client_label ? ` · ${item.client_label}` : ''}
                  </p>
                  <h2 className="mt-1.5 font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6] group-hover:text-[#8E6822] dark:group-hover:text-[#D4AF37] transition-colors">
                    {item.title}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-[#4B463D] dark:text-[#B5AFA4] line-clamp-2">
                    {item.description}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Lightbox Modal */}
      {lightboxItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A0D0E]/80 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="relative w-full max-w-3xl overflow-hidden rounded-xl bg-white dark:bg-[#121719] border border-[#D4AF37]/25 shadow-2xl">
            <button
              type="button"
              onClick={() => setLightboxItem(null)}
              aria-label="Close preview"
              className="absolute right-3 top-3 z-10 inline-flex h-9 w-9 items-center justify-center rounded-md bg-white/90 dark:bg-[#0A0D0E]/85 text-[#14181A] dark:text-[#F5F0E6] border border-[#E5DEC9] dark:border-[#D4AF37]/40 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
            <StudioMedia
              src={lightboxItem.image_url}
              alt={lightboxItem.title}
              title={lightboxItem.title}
              isPlaceholder={lightboxItem.is_placeholder === 1}
              aspectClass="aspect-[16/10]"
            />
            <div className="p-6 space-y-3">
              <p className="text-xs text-[#8E6822] dark:text-[#D4AF37]">
                {lightboxItem.category}
                {lightboxItem.client_label ? ` · ${lightboxItem.client_label}` : ''}
              </p>
              <h3 className="font-display text-3xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                {lightboxItem.title}
              </h3>
              <p className="text-sm leading-relaxed text-[#4B463D] dark:text-[#B5AFA4]">
                {lightboxItem.description}
              </p>
              <div className="pt-2 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setLightboxItem(null);
                    onNavigate('/services');
                  }}
                  className="rounded-md bg-[#121719] dark:bg-[#D4AF37] px-4 py-2 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
                >
                  Commission a Similar Project
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxItem(null)}
                  className="rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 px-4 py-2 text-xs font-medium cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
