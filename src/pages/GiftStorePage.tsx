import { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Gift,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Star,
  Truck,
  X,
} from 'lucide-react';
import { GiftProductCard } from '../components/GiftProductCard.tsx';
import { StudioMedia } from '../components/StudioMedia.tsx';
import { apiFetch } from '../lib/api.ts';
import type { CustomProduct, ProductCategory, ProductReview } from '../shared/types.ts';

interface GiftStorePageProps {
  categories: ProductCategory[];
  products: CustomProduct[];
  onNavigate: (path: string) => void;
}

type GiftSortOption = 'featured' | 'popularity' | 'price-asc' | 'price-desc' | 'newest' | 'rating';
type PricePreset = 'all' | 'under-200' | '200-500' | '500-800' | 'above-800';

function GiftSectionHeader({
  eyebrow,
  title,
  subtitle,
  actionLabel,
  onAction,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-[#E5DEC9]/70 dark:border-[#D4AF37]/15">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#8E6822] dark:text-[#D4AF37]">
          {eyebrow}
        </p>
        <h2 className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
          {title}
        </h2>
        {subtitle && (
          <p className="mt-1 text-sm text-[#4B463D] dark:text-[#B5AFA4]">{subtitle}</p>
        )}
      </div>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="text-xs font-semibold text-[#8E6822] dark:text-[#D4AF37] hover:underline cursor-pointer"
        >
          {actionLabel} →
        </button>
      )}
    </div>
  );
}

export function GiftStorePage({ categories, products, onNavigate }: GiftStorePageProps) {
  const giftCategories = useMemo(
    () =>
      categories
        .filter((c) => c.store_section === 'gift_store')
        .sort((a, b) => (a.display_order || 0) - (b.display_order || 0)),
    [categories]
  );

  const giftProducts = useMemo(
    () => products.filter((p) => p.store_section === 'gift_store'),
    [products]
  );

  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [pricePreset, setPricePreset] = useState<PricePreset>('all');
  const [minPriceInput, setMinPriceInput] = useState('');
  const [maxPriceInput, setMaxPriceInput] = useState('');
  const [sortBy, setSortBy] = useState<GiftSortOption>('featured');
  const [reviews, setReviews] = useState<ProductReview[]>([]);

  useEffect(() => {
    let active = true;
    apiFetch<{ reviews: ProductReview[] }>('/api/gift-store/reviews')
      .then((res) => {
        if (active) setReviews(res.reviews || []);
      })
      .catch(() => {
        if (active) setReviews([]);
      });
    return () => {
      active = false;
    };
  }, []);

  const hasActiveFilter =
    selectedCategory !== 'all' ||
    searchQuery.trim().length > 0 ||
    pricePreset !== 'all' ||
    minPriceInput.trim() !== '' ||
    maxPriceInput.trim() !== '' ||
    sortBy !== 'featured';

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    let minBound: number | null = minPriceInput.trim() ? Number(minPriceInput) : null;
    let maxBound: number | null = maxPriceInput.trim() ? Number(maxPriceInput) : null;

    if (minBound === null && maxBound === null) {
      if (pricePreset === 'under-200') maxBound = 199;
      if (pricePreset === '200-500') {
        minBound = 200;
        maxBound = 500;
      }
      if (pricePreset === '500-800') {
        minBound = 500;
        maxBound = 800;
      }
      if (pricePreset === 'above-800') minBound = 800;
    }

    const list = giftProducts.filter((p) => {
      if (selectedCategory !== 'all' && p.category_slug !== selectedCategory) return false;
      const price = p.base_price ?? 0;
      if (minBound !== null && !Number.isNaN(minBound) && price < minBound) return false;
      if (maxBound !== null && !Number.isNaN(maxBound) && price > maxBound) return false;

      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        (p.category_name || '').toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'price-asc') {
        return (a.base_price ?? Number.MAX_SAFE_INTEGER) - (b.base_price ?? Number.MAX_SAFE_INTEGER);
      }
      if (sortBy === 'price-desc') {
        return (b.base_price ?? -1) - (a.base_price ?? -1);
      }
      if (sortBy === 'newest') {
        return (
          (b.is_new_arrival || 0) - (a.is_new_arrival || 0) ||
          Date.parse(b.created_at || '') - Date.parse(a.created_at || '')
        );
      }
      if (sortBy === 'rating') {
        return (b.rating_avg || 0) - (a.rating_avg || 0) || (b.review_count || 0) - (a.review_count || 0);
      }
      if (sortBy === 'popularity') {
        return (
          (b.is_bestseller || 0) * 3 +
          (b.is_trending || 0) * 2 +
          (b.review_count || 0) -
          ((a.is_bestseller || 0) * 3 + (a.is_trending || 0) * 2 + (a.review_count || 0))
        );
      }
      return (
        (b.is_featured || 0) * 2 +
        (b.is_bestseller || 0) -
        ((a.is_featured || 0) * 2 + (a.is_bestseller || 0))
      );
    });
  }, [giftProducts, selectedCategory, searchQuery, pricePreset, minPriceInput, maxPriceInput, sortBy]);

  const trendingGifts = useMemo(
    () => giftProducts.filter((p) => p.is_trending === 1).slice(0, 4),
    [giftProducts]
  );

  const bestSellingGifts = useMemo(
    () => giftProducts.filter((p) => p.is_bestseller === 1).slice(0, 4),
    [giftProducts]
  );

  const personalizedGifts = useMemo(
    () =>
      giftProducts
        .filter(
          (p) =>
            p.allow_photo_upload === 1 ||
            p.category_slug === 'personalized-gifts' ||
            p.category_slug === 'personalized-coffee-mugs'
        )
        .slice(0, 4),
    [giftProducts]
  );

  const birthdayAnniversaryGifts = useMemo(
    () =>
      giftProducts
        .filter((p) =>
          ['birthday-gifts', 'anniversary-gifts', 'couple-gifts', 'festival-special-occasion-gifts'].includes(
            p.category_slug || ''
          )
        )
        .slice(0, 4),
    [giftProducts]
  );

  const newArrivals = useMemo(
    () => giftProducts.filter((p) => p.is_new_arrival === 1).slice(0, 4),
    [giftProducts]
  );

  const specialOffers = useMemo(
    () =>
      giftProducts
        .filter(
          (p) =>
            p.is_special_offer === 1 ||
            (p.original_price && p.base_price && Number(p.original_price) > Number(p.base_price))
        )
        .slice(0, 4),
    [giftProducts]
  );

  const selectCategoryAndScroll = (slug: string) => {
    setSelectedCategory(slug);
    if (typeof document !== 'undefined') {
      setTimeout(() => {
        document.getElementById('gift-catalog-results')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 40);
    }
  };

  const resetFilters = () => {
    setSelectedCategory('all');
    setSearchQuery('');
    setPricePreset('all');
    setMinPriceInput('');
    setMaxPriceInput('');
    setSortBy('featured');
  };

  return (
    <div className="w-full">
      {/* Section 1: Gift Store Homepage Banner */}
      <section className="relative overflow-hidden bg-[#0A0D0E] text-[#F5F0E6]">
        <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-6 space-y-5">
              <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.22em] text-[#D4AF37]">
                <Gift className="h-3.5 w-3.5" />
                <span>GurucraftPro Gift &amp; Accessories Store</span>
              </p>
              <h1 className="font-display text-4xl sm:text-5xl font-semibold leading-[1.08] text-[#F5F0E6] text-balance">
                Thoughtful Personalized Gifts Crafted in Royal Detail.
              </h1>
              <p className="max-w-xl text-sm sm:text-base leading-relaxed text-[#B5AFA4]">
                Custom photo mugs, mouse pads, crystal LED night lamps, photo frames, keychains, and celebration gift hampers — personalized with your own photos and custom names.
              </p>

              <div className="flex flex-col sm:flex-row gap-2.5 max-w-lg pt-1">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#B5AFA4]" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search photo mugs, mouse pads, LED lamps..."
                    aria-label="Search gift store products"
                    className="w-full rounded-lg border border-[#D4AF37]/30 bg-[#121719] py-2.5 pl-10 pr-4 text-sm text-[#F5F0E6] placeholder:text-[#B5AFA4]/60 focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => selectCategoryAndScroll('all')}
                  className="rounded-lg bg-[#D4AF37] px-5 py-2.5 text-xs font-semibold text-[#0A0D0E] hover:bg-[#E2C05B] whitespace-nowrap cursor-pointer"
                >
                  Shop All Gifts
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-[#C89D54]">
                <span>Starts at ₹99</span>
                <span aria-hidden="true">·</span>
                <span>Use Code <strong className="font-mono text-[#F5F0E6]">GIFT10</strong> (10% OFF ₹299+)</span>
                <span aria-hidden="true">·</span>
                <span>Razorpay &amp; Cash on Delivery</span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="overflow-hidden rounded-2xl border border-[#D4AF37]/30 shadow-[0_24px_60px_rgba(0,0,0,0.55)]">
                <StudioMedia
                  src="/src/assets/images/gift_store_hero_banner_1796574934289.jpg"
                  alt="GurucraftPro Personalized Gifts Collection"
                  title="Personalized Gifts Collection"
                  aspectClass="aspect-[16/9]"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Shop by Category (12 Categories) */}
      <section className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-12 overflow-hidden">
        <GiftSectionHeader
          eyebrow="12 Curated Departments"
          title="Shop by Category"
          subtitle="Select any department below to filter personalized keepsakes, lighting, and desk accessories."
          actionLabel={selectedCategory !== 'all' ? 'View All 12 Categories' : undefined}
          onAction={selectedCategory !== 'all' ? () => setSelectedCategory('all') : undefined}
        />

        <div className="gc-category-marquee relative mt-6 overflow-hidden py-1">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 z-10 w-8 sm:w-12 bg-gradient-to-r from-[#FAF7F0] dark:from-[#0A0D0E] to-transparent"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 z-10 w-8 sm:w-12 bg-gradient-to-l from-[#FAF7F0] dark:from-[#0A0D0E] to-transparent"
          />

          <div className="gc-category-marquee-track">
            {[0, 1].map((dupIdx) => (
              <div
                key={dupIdx}
                aria-hidden={dupIdx === 1 ? true : undefined}
                className="flex shrink-0 gap-3.5 pr-3.5"
              >
                {giftCategories.map((cat) => {
                  const active = selectedCategory === cat.slug;
                  return (
                    <button
                      key={`${dupIdx}-${cat.id}`}
                      type="button"
                      tabIndex={dupIdx === 1 ? -1 : undefined}
                      onClick={() => selectCategoryAndScroll(active ? 'all' : cat.slug)}
                      className={`group gc-card-swipe flex w-[172px] sm:w-[200px] shrink-0 flex-col overflow-hidden rounded-xl border text-left transition-all duration-200 cursor-pointer ${
                        active
                          ? 'border-[#8E6822] dark:border-[#D4AF37] bg-[#121719] text-[#F5F0E6] ring-1 ring-[#D4AF37]/50'
                          : 'border-[#E5DEC9]/80 dark:border-[#D4AF37]/20 bg-white/95 dark:bg-[#121719] hover:border-[#D4AF37]/60'
                      }`}
                    >
                      <div className="overflow-hidden bg-[#FAF7F0] dark:bg-[#0A0D0E]">
                        <StudioMedia
                          src={cat.image_url || '/src/assets/images/gift_photo_mug_1796574934634.jpg'}
                          alt={cat.name}
                          title={cat.name}
                          aspectClass="aspect-[4/3]"
                          className="transition-transform duration-300 group-hover:scale-105"
                        />
                      </div>
                      <div className="p-3">
                        <p
                          className={`text-xs font-semibold leading-snug line-clamp-2 ${
                            active
                              ? 'text-[#D4AF37]'
                              : 'text-[#14181A] dark:text-[#F5F0E6] group-hover:text-[#8E6822] dark:group-hover:text-[#D4AF37]'
                          }`}
                        >
                          {cat.name}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Filter, Price Range, Sort Toolbar & Filtered Catalog */}
      <section
        id="gift-catalog-results"
        className="w-full max-w-full px-4 sm:px-6 lg:px-8 pb-12 space-y-6"
      >
        <div className="rounded-xl border border-[#E5DEC9]/80 dark:border-[#D4AF37]/20 bg-white/95 dark:bg-[#121719] p-4 sm:p-5 space-y-4 shadow-[0_6px_22px_rgba(20,24,26,0.04)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#14181A] dark:text-[#F5F0E6]">
              <SlidersHorizontal className="h-4 w-4 text-[#8E6822] dark:text-[#D4AF37]" />
              <span>Filter &amp; Sort Gift Store ({filteredProducts.length} items)</span>
            </div>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#8E6822] dark:text-[#D4AF37] hover:underline cursor-pointer"
              >
                <X className="h-3.5 w-3.5" /> Reset All Filters
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-12 items-end">
            <div className="md:col-span-3">
              <label className="block text-[11px] font-medium text-[#6E685D] dark:text-[#B5AFA4] mb-1">
                Category
              </label>
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                aria-label="Filter by gift category"
                className="w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs text-[#14181A] dark:text-[#F5F0E6] focus:border-[#D4AF37] focus:outline-none"
              >
                <option value="all">All 12 Gift Categories</option>
                {giftCategories.map((c) => (
                  <option key={c.id} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <label className="block text-[11px] font-medium text-[#6E685D] dark:text-[#B5AFA4] mb-1">
                Price Range (INR)
              </label>
              <select
                value={pricePreset}
                onChange={(e) => {
                  setPricePreset(e.target.value as PricePreset);
                  setMinPriceInput('');
                  setMaxPriceInput('');
                }}
                aria-label="Filter by price range"
                className="w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs text-[#14181A] dark:text-[#F5F0E6] focus:border-[#D4AF37] focus:outline-none"
              >
                <option value="all">All Prices</option>
                <option value="under-200">Under ₹200</option>
                <option value="200-500">₹200 – ₹500</option>
                <option value="500-800">₹500 – ₹800</option>
                <option value="above-800">₹800 &amp; Above</option>
              </select>
            </div>

            <div className="md:col-span-3 grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-medium text-[#6E685D] dark:text-[#B5AFA4] mb-1">
                  Min (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={minPriceInput}
                  onChange={(e) => {
                    setMinPriceInput(e.target.value);
                    setPricePreset('all');
                  }}
                  placeholder="99"
                  className="w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-2.5 py-2 font-mono text-xs tabular-nums focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#6E685D] dark:text-[#B5AFA4] mb-1">
                  Max (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={maxPriceInput}
                  onChange={(e) => {
                    setMaxPriceInput(e.target.value);
                    setPricePreset('all');
                  }}
                  placeholder="1500"
                  className="w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-2.5 py-2 font-mono text-xs tabular-nums focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
            </div>

            <div className="md:col-span-3">
              <label className="block text-[11px] font-medium text-[#6E685D] dark:text-[#B5AFA4] mb-1">
                Sort By
              </label>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as GiftSortOption)}
                aria-label="Sort gift store products"
                className="w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs text-[#14181A] dark:text-[#F5F0E6] focus:border-[#D4AF37] focus:outline-none"
              >
                <option value="featured">Featured Collection</option>
                <option value="popularity">Most Popular &amp; Best Selling</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                <option value="newest">Newest Arrivals</option>
                <option value="rating">Customer Rating</option>
              </select>
            </div>
          </div>
        </div>

        {/* All / Filtered Product Grid */}
        {filteredProducts.length === 0 ? (
          <div className="rounded-xl border border-[#E5DEC9]/70 dark:border-[#D4AF37]/20 bg-white/95 dark:bg-[#121719] p-12 text-center space-y-3">
            <p className="font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
              No matching gift items found
            </p>
            <p className="text-sm text-[#4B463D] dark:text-[#B5AFA4]">
              Try clearing a price filter or exploring all 12 personalized gift categories.
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-lg bg-[#121719] dark:bg-[#D4AF37] px-5 py-2.5 text-xs font-semibold text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
            >
              Show All Gifts
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {filteredProducts.map((product) => (
              <GiftProductCard key={product.id} product={product} onNavigate={onNavigate} />
            ))}
          </div>
        )}
      </section>

      {/* Sections 3–8 only show cleanly when browsing the full storefront (or always below filtered results if no filter active) */}
      {!hasActiveFilter && (
        <>
          {/* Section 3: Trending Gifts */}
          {trendingGifts.length > 0 && (
            <section className="royal-band-charcoal">
              <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-12 space-y-7">
                <GiftSectionHeader
                  eyebrow="Most Wanted Right Now"
                  title="Trending Gifts"
                  subtitle="Popular keepsakes with photo personalization and express dispatch."
                />
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
                  {trendingGifts.map((product) => (
                    <GiftProductCard key={`trend-${product.id}`} product={product} onNavigate={onNavigate} />
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* Section 4: Best Selling Products */}
          {bestSellingGifts.length > 0 && (
            <section className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-12 space-y-7">
              <GiftSectionHeader
                eyebrow="Customer Favorites"
                title="Best Selling Products"
                subtitle="High-demand gifts loved for everyday coffee tables, workstations, and celebrations."
              />
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
                {bestSellingGifts.map((product) => (
                  <GiftProductCard key={`best-${product.id}`} product={product} onNavigate={onNavigate} />
                ))}
              </div>
            </section>
          )}

          {/* Section 5: Personalized Gifts Collection */}
          {personalizedGifts.length > 0 && (
            <section className="royal-band-charcoal">
              <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-12 space-y-7">
                <GiftSectionHeader
                  eyebrow="Upload Your Photo & Name"
                  title="Personalized Gifts Collection"
                  subtitle="Upload a crisp portrait or memory directly on the product page and preview your gift order."
                  actionLabel="Filter Personalized"
                  onAction={() => selectCategoryAndScroll('personalized-gifts')}
                />
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
                  {personalizedGifts.map((product) => (
                    <GiftProductCard key={`pers-${product.id}`} product={product} onNavigate={onNavigate} />
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* Section 6: Birthday & Anniversary Gifts */}
          {birthdayAnniversaryGifts.length > 0 && (
            <section className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-12 space-y-7">
              <GiftSectionHeader
                eyebrow="Milestone Celebrations"
                title="Birthday &amp; Anniversary Gifts"
                subtitle="Curated couple hampers, engraved crystal lamps, and keepsake photo frames."
                actionLabel="Explore Couple Gifts"
                onAction={() => selectCategoryAndScroll('couple-gifts')}
              />
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
                {birthdayAnniversaryGifts.map((product) => (
                  <GiftProductCard key={`bday-${product.id}`} product={product} onNavigate={onNavigate} />
                ))}
              </div>
            </section>
          )}

          {/* Section 7: New Arrivals */}
          {newArrivals.length > 0 && (
            <section className="royal-band-charcoal">
              <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-12 space-y-7">
                <GiftSectionHeader
                  eyebrow="Fresh From Workshop"
                  title="New Arrivals"
                  subtitle="Recently added lamps, desk mats, and keepsake sets crafted in royal black & gold."
                />
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
                  {newArrivals.map((product) => (
                    <GiftProductCard key={`new-${product.id}`} product={product} onNavigate={onNavigate} />
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* Section 8: Special Offers */}
          {specialOffers.length > 0 && (
            <section className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-12 space-y-7">
              <GiftSectionHeader
                eyebrow="Limited Studio Pricing"
                title="Special Offers &amp; Gift Deals"
                subtitle="Apply promo code GIFT10 at checkout for an extra 10% off orders above ₹299."
              />
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
                {specialOffers.map((product) => (
                  <GiftProductCard key={`offer-${product.id}`} product={product} onNavigate={onNavigate} />
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {/* Section 9: Customer Reviews (Real database reviews only) */}
      <section className="royal-band-charcoal">
        <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-12 space-y-7">
          <GiftSectionHeader
            eyebrow="Verified Feedback"
            title="Customer Reviews"
            subtitle="Authentic product feedback submitted by verified GurucraftPro shoppers."
          />

          {reviews.length === 0 ? (
            <div className="rounded-xl border border-[#D4AF37]/20 bg-white/95 dark:bg-[#121719] p-8 text-center space-y-3">
              <Sparkles className="mx-auto h-6 w-6 text-[#8E6822] dark:text-[#D4AF37]" />
              <p className="font-display text-xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                Share the First Review
              </p>
              <p className="mx-auto max-w-lg text-xs leading-relaxed text-[#4B463D] dark:text-[#B5AFA4]">
                Customer ratings appear here directly after buyers publish reviews on any gift product page. Open any gift to leave your review.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
              {reviews.slice(0, 6).map((rev) => (
                <div
                  key={rev.id}
                  className="rounded-xl border border-[#E5DEC9]/80 dark:border-[#D4AF37]/20 bg-white/95 dark:bg-[#121719] p-5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1 text-[#D4AF37]">
                      {Array.from({ length: 5 }).map((_, idx) => (
                        <Star
                          key={idx}
                          className={`h-3.5 w-3.5 ${
                            idx < rev.rating ? 'fill-[#D4AF37]' : 'opacity-25'
                          }`}
                        />
                      ))}
                    </div>
                    {rev.is_verified_purchase === 1 && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="h-3 w-3" /> Verified Buyer
                      </span>
                    )}
                  </div>
                  {rev.title && (
                    <p className="font-display text-base font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                      {rev.title}
                    </p>
                  )}
                  <p className="text-xs leading-relaxed text-[#4B463D] dark:text-[#B5AFA4]">
                    “{rev.comment}”
                  </p>
                  <div className="pt-2 border-t border-[#EFE9DA]/60 dark:border-[#D4AF37]/10 flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                      {rev.customer_name}
                    </span>
                    {rev.product_slug && (
                      <button
                        type="button"
                        onClick={() => onNavigate(`/products/${rev.product_slug}`)}
                        className="text-[#8E6822] dark:text-[#D4AF37] hover:underline cursor-pointer truncate max-w-[160px]"
                      >
                        {rev.product_name || 'View Gift'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Section 10: Store Shopping Information Footer Band */}
      <section className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-12">
        <div className="rounded-2xl border border-[#C89D54]/30 dark:border-[#D4AF37]/25 bg-[#121719] text-[#F5F0E6] p-6 sm:p-8 grid grid-cols-1 gap-6 md:grid-cols-4">
          <div className="space-y-2">
            <Camera className="h-5 w-5 text-[#D4AF37]" />
            <h3 className="font-display text-lg font-semibold">Custom Photo &amp; Name Printing</h3>
            <p className="text-xs leading-relaxed text-[#B5AFA4]">
              Upload high-resolution PNG, JPG, or WEBP photos directly on any personalized gift page with instant preview.
            </p>
          </div>
          <div className="space-y-2">
            <ShieldCheck className="h-5 w-5 text-[#D4AF37]" />
            <h3 className="font-display text-lg font-semibold">Razorpay &amp; Cash on Delivery</h3>
            <p className="text-xs leading-relaxed text-[#B5AFA4]">
              Pay securely via UPI, cards, or net banking with server-verified Razorpay checkout, or select Cash on Delivery where eligible.
            </p>
          </div>
          <div className="space-y-2">
            <Truck className="h-5 w-5 text-[#D4AF37]" />
            <h3 className="font-display text-lg font-semibold">Tracked Nationwide Dispatch</h3>
            <p className="text-xs leading-relaxed text-[#B5AFA4]">
              Most personalized mugs, mouse pads, and LED lamps dispatch within 2–5 business days with tamper-proof packaging.
            </p>
          </div>
          <div className="flex flex-col justify-between gap-3 rounded-xl bg-[#0A0D0E] border border-[#D4AF37]/20 p-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#D4AF37]">
                Order Concierge
              </p>
              <p className="mt-1 text-xs text-[#B5AFA4]">
                Already placed a gift order? View live production milestones, uploaded artwork, and delivery updates.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/dashboard')}
              className="rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-semibold text-[#0A0D0E] hover:bg-[#E2C05B] cursor-pointer"
            >
              Track Your Order
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
