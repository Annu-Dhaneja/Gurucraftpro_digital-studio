import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Search, X } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { useCartWishlist } from '../lib/cartContext.tsx';
import {
  getInvitationPriceSummary,
  getProductPriceSummary,
  getServicePriceSummary,
} from '../lib/priceDisplay.ts';
import type { CustomProduct, InvitationDesign, PortfolioItem, Service } from '../shared/types.ts';

interface SearchResultsPayload {
  services: Service[];
  products: CustomProduct[];
  invitations: InvitationDesign[];
  portfolio: PortfolioItem[];
  guides: Array<{ slug: string; title: string; description: string }>;
}

interface GlobalSearchModalProps {
  onNavigate: (path: string) => void;
}

export function GlobalSearchModal({ onNavigate }: GlobalSearchModalProps) {
  const { searchOpen, setSearchOpen } = useCartWishlist();
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<SearchResultsPayload | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (searchOpen) {
      setTimeout(() => inputRef.current?.focus(), 40);
      const onKey = (e: KeyboardEvent) => {
        if (e.key === 'Escape') setSearchOpen(false);
      };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
    } else {
      setQuery('');
      setResults(null);
    }
  }, [searchOpen, setSearchOpen]);

  useEffect(() => {
    if (!searchOpen) return;
    const clean = query.trim();
    if (!clean) {
      setResults(null);
      return;
    }
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await apiFetch<SearchResultsPayload>(
          `/api/search?q=${encodeURIComponent(clean)}`
        );
        setResults(res);
      } catch {
        setResults(null);
      } finally {
        setLoading(false);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [query, searchOpen]);

  if (!searchOpen) return null;

  const go = (path: string) => {
    setSearchOpen(false);
    onNavigate(path);
  };

  const totalCount = results
    ? results.services.length +
      results.products.length +
      results.invitations.length +
      results.portfolio.length +
      results.guides.length
    : 0;

  return (
    <div
      onClick={() => setSearchOpen(false)}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 px-4 pt-20"
      role="dialog"
      aria-modal="true"
      aria-label="Search BookCraft Studio"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl overflow-hidden rounded-xl border border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0F1315] shadow-2xl"
      >
        <div className="flex items-center gap-3 bg-[#F3EFE4] dark:bg-[#121719] px-5 py-3.5">
          <Search className="h-4 w-4 text-[#8E6822] dark:text-[#D4AF37]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search book covers, custom products, invitations, pricing..."
            className="w-full bg-transparent text-sm text-[#14181A] dark:text-[#F5F0E6] placeholder-[#6E685D] dark:placeholder-[#B5AFA4]/70 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setSearchOpen(false)}
            aria-label="Close search"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-white/90 dark:bg-[#171D20] text-[#4B463D] dark:text-[#B5AFA4] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[65vh] overflow-y-auto p-5 space-y-5">
          {!query.trim() ? (
            <div className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#8E6822] dark:text-[#D4AF37]">
                Quick Studio Destinations
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {[
                  { label: 'Gift & Accessories Store', path: '/gift-store' },
                  { label: 'Design Finder & Brief Builder', path: '/design-finder' },
                  { label: 'All Services & Pricing', path: '/services' },
                  { label: 'Custom-Made Products', path: '/products' },
                  { label: 'The Invitation Studio', path: '/invitations' },
                  { label: 'About BookCraft Studio', path: '/about' },
                ].map((link) => (
                  <button
                    key={link.path}
                    type="button"
                    onClick={() => go(link.path)}
                    className="flex items-center justify-between rounded-md border border-[#E5DEC9] dark:border-[#D4AF37]/20 bg-white dark:bg-[#121719] px-3.5 py-2.5 text-left text-xs font-medium text-[#14181A] dark:text-[#F5F0E6] hover:border-[#D4AF37] cursor-pointer"
                  >
                    <span>{link.label}</span>
                    <ArrowRight className="h-3.5 w-3.5 text-[#8E6822] dark:text-[#D4AF37]" />
                  </button>
                ))}
              </div>
            </div>
          ) : loading ? (
            <p className="text-xs text-[#4B463D] dark:text-[#B5AFA4]">Searching studio catalog...</p>
          ) : results && totalCount === 0 ? (
            <div className="py-8 text-center space-y-2">
              <p className="text-sm font-medium text-[#14181A] dark:text-[#F5F0E6]">
                No catalog matches found for “{query}”.
              </p>
              <button
                type="button"
                onClick={() => go('/design-finder')}
                className="text-xs font-medium text-[#8E6822] dark:text-[#D4AF37] hover:underline cursor-pointer"
              >
                Use the Smart Design Finder or submit a Custom Brief
              </button>
            </div>
          ) : results ? (
            <div className="space-y-5">
              {results.services.length > 0 && (
                <div>
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#8E6822] dark:text-[#D4AF37]">
                    Services ({results.services.length})
                  </p>
                  <div className="space-y-1.5">
                    {results.services.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => go(`/services/${s.slug}`)}
                        className="flex w-full items-center justify-between rounded-md border border-[#E5DEC9] dark:border-[#D4AF37]/20 bg-white dark:bg-[#121719] px-3.5 py-2.5 text-left hover:border-[#D4AF37] cursor-pointer"
                      >
                        <div>
                          <p className="text-sm font-medium text-[#14181A] dark:text-[#F5F0E6]">
                            {s.name}
                          </p>
                          <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">
                            {s.category_name}
                          </p>
                        </div>
                        <span className="font-mono text-xs text-[#8E6822] dark:text-[#D4AF37] tabular-nums">
                          {getServicePriceSummary(s).headline}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {results.products.length > 0 && (
                <div>
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#8E6822] dark:text-[#D4AF37]">
                    Custom-Made Products ({results.products.length})
                  </p>
                  <div className="space-y-1.5">
                    {results.products.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => go(`/products/${p.slug}`)}
                        className="flex w-full items-center justify-between rounded-md border border-[#E5DEC9] dark:border-[#D4AF37]/20 bg-white dark:bg-[#121719] px-3.5 py-2.5 text-left hover:border-[#D4AF37] cursor-pointer"
                      >
                        <div>
                          <p className="text-sm font-medium text-[#14181A] dark:text-[#F5F0E6]">
                            {p.name}
                          </p>
                          <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">
                            {p.category_name}
                          </p>
                        </div>
                        <span className="font-mono text-xs text-[#8E6822] dark:text-[#D4AF37] tabular-nums">
                          {getProductPriceSummary(p).headline}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {results.invitations.length > 0 && (
                <div>
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#8E6822] dark:text-[#D4AF37]">
                    Invitation Studio ({results.invitations.length})
                  </p>
                  <div className="space-y-1.5">
                    {results.invitations.map((inv) => (
                      <button
                        key={inv.id}
                        type="button"
                        onClick={() => go(`/invitations/${inv.slug}`)}
                        className="flex w-full items-center justify-between rounded-md border border-[#E5DEC9] dark:border-[#D4AF37]/20 bg-white dark:bg-[#121719] px-3.5 py-2.5 text-left hover:border-[#D4AF37] cursor-pointer"
                      >
                        <div>
                          <p className="text-sm font-medium text-[#14181A] dark:text-[#F5F0E6]">
                            {inv.title}
                          </p>
                          <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">
                            {inv.category_name} · {inv.style_tag}
                          </p>
                        </div>
                        <span className="font-mono text-xs text-[#8E6822] dark:text-[#D4AF37] tabular-nums">
                          {getInvitationPriceSummary(inv).headline}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {results.guides.length > 0 && (
                <div>
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#8E6822] dark:text-[#D4AF37]">
                    Book Cover Guides
                  </p>
                  <div className="space-y-1.5">
                    {results.guides.map((g) => (
                      <button
                        key={g.slug}
                        type="button"
                        onClick={() => go(`/book-covers/${g.slug}`)}
                        className="flex w-full items-center justify-between rounded-md border border-[#E5DEC9] dark:border-[#D4AF37]/20 bg-white dark:bg-[#121719] px-3.5 py-2 text-left hover:border-[#D4AF37] cursor-pointer"
                      >
                        <span className="text-sm font-medium text-[#14181A] dark:text-[#F5F0E6]">
                          {g.title}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 text-[#8E6822] dark:text-[#D4AF37]" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
