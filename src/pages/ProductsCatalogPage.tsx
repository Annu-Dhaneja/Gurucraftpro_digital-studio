import { useMemo, useState } from 'react';
import { Columns, Heart, Search, ShoppingBag } from 'lucide-react';
import { StudioMedia } from '../components/StudioMedia.tsx';
import { useCartWishlist } from '../lib/cartContext.tsx';
import { getProductPriceSummary } from '../lib/priceDisplay.ts';
import type { CustomProduct, ProductCategory } from '../shared/types.ts';

interface ProductsCatalogPageProps {
  categories: ProductCategory[];
  products: CustomProduct[];
  onNavigate: (path: string) => void;
}

type SortOption = 'featured' | 'price-asc' | 'price-desc' | 'newest';

export function ProductsCatalogPage({
  categories,
  products,
  onNavigate,
}: ProductsCatalogPageProps) {
  const [selectedCat, setSelectedCat] = useState('all');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('featured');
  const [compareNotice, setCompareNotice] = useState<string | null>(null);

  const { addToCart, isWishlisted, toggleWishlist, compareIds, toggleCompare } = useCartWishlist();

  const studioCategories = useMemo(
    () => categories.filter((c) => c.store_section !== 'gift_store'),
    [categories]
  );
  const studioProducts = useMemo(
    () => products.filter((p) => p.store_section !== 'gift_store'),
    [products]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = studioProducts.filter((p) => {
      if (selectedCat !== 'all' && p.category_slug !== selectedCat) return false;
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
        return Date.parse(b.created_at || '') - Date.parse(a.created_at || '');
      }
      return (
        (b.is_bestseller || 0) * 2 +
        (b.is_featured || 0) -
        ((a.is_bestseller || 0) * 2 + (a.is_featured || 0))
      );
    });
  }, [studioProducts, selectedCat, query, sortBy]);

  const handleCompare = (productId: number) => {
    const res = toggleCompare(productId);
    if (res.message) {
      setCompareNotice(res.message);
      setTimeout(() => setCompareNotice(null), 2600);
    }
  };

  return (
    <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-12">
      <div className="pb-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#8E6822] dark:text-[#D4AF37]">
              BookCraft Studio Workshop
            </p>
            <h1 className="mt-2 font-display text-4xl font-semibold text-[#14181A] dark:text-[#F5F0E6] sm:text-5xl text-balance">
              Custom-Made Products
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('/gift-store')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/40 bg-white/90 dark:bg-[#121719] px-4 py-2 text-xs font-medium text-[#8E6822] dark:text-[#D4AF37] hover:border-[#D4AF37] cursor-pointer"
            >
              <span>Visit Gift &amp; Accessories Store →</span>
            </button>
            {compareIds.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('/compare')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#121719] px-4 py-2 text-xs font-medium text-[#F5F0E6] dark:bg-[#D4AF37] dark:text-[#0A0D0E] cursor-pointer"
              >
                <Columns className="h-3.5 w-3.5" />
                <span>Compare Selected ({compareIds.length})</span>
              </button>
            )}
          </div>
        </div>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[#4B463D] dark:text-[#B5AFA4]">
          Configure bespoke notebooks, diaries, bookmarks, author stationery, launch posters, and custom packaging tailored to your exact dimensions, finishes, and monogram text.
        </p>

        <div className="mt-7 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedCat('all')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCat === 'all'
                  ? 'bg-[#121719] text-[#F5F0E6] dark:bg-[#D4AF37] dark:text-[#0A0D0E]'
                  : 'bg-white/90 dark:bg-[#121719] text-[#4B463D] dark:text-[#B5AFA4] hover:text-[#D4AF37]'
              }`}
            >
              All Products
            </button>
            {studioCategories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCat(cat.slug)}
                className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCat === cat.slug
                    ? 'border-[#8E6822] bg-[#121719] text-[#F5F0E6] dark:border-[#D4AF37] dark:bg-[#D4AF37] dark:text-[#0A0D0E]'
                    : 'border-[#E5DEC9] dark:border-[#D4AF37]/25 bg-white dark:bg-[#121719] text-[#4B463D] dark:text-[#B5AFA4] hover:border-[#D4AF37]'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label="Sort products"
              className="rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#121719] px-3 py-2 text-xs text-[#14181A] dark:text-[#F5F0E6] focus:border-[#D4AF37] focus:outline-none"
            >
              <option value="featured">Curated &amp; Featured</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
              <option value="newest">Newest Additions</option>
            </select>
            <div className="relative w-full sm:w-56">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E685D] dark:text-[#B5AFA4]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search products..."
                className="w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#121719] py-2 pl-9 pr-3 text-xs text-[#14181A] dark:text-[#F5F0E6] placeholder:text-[#6E685D] dark:placeholder:text-[#B5AFA4]/50 focus:border-[#D4AF37] focus:outline-none"
              />
            </div>
          </div>
        </div>
        {compareNotice && (
          <p className="mt-3 text-xs text-amber-700 dark:text-amber-300">{compareNotice}</p>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="py-16 text-center">
          <p className="text-base font-medium text-[#14181A] dark:text-[#F5F0E6]">
            No custom products match your filter.
          </p>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-7 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {filtered.map((product) => {
            const summary = getProductPriceSummary(product);
            const wished = isWishlisted('custom_product', product.id);
            const comparing = compareIds.includes(product.id);
            return (
              <div
                key={product.id}
                className="gc-card-swipe flex flex-col overflow-hidden rounded-xl bg-white/95 dark:bg-[#121719] shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]"
              >
                <div className="relative">
                  <StudioMedia
                    src={product.image_url}
                    alt={product.name}
                    title={product.name}
                    aspectClass="aspect-[4/3]"
                  />
                  <div className="absolute right-3 top-3 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => toggleWishlist('custom_product', product.id)}
                      aria-label="Toggle wishlist"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-white/90 dark:bg-[#0A0D0E]/85 border border-[#E5DEC9] dark:border-[#D4AF37]/30 cursor-pointer"
                    >
                      <Heart className={`h-3.5 w-3.5 ${wished ? 'fill-current text-[#D4AF37]' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCompare(product.id)}
                      aria-label="Compare product"
                      title="Compare"
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-md border cursor-pointer ${
                        comparing
                          ? 'bg-[#121719] text-[#F5F0E6] border-[#D4AF37] dark:bg-[#D4AF37] dark:text-[#0A0D0E]'
                          : 'bg-white/90 dark:bg-[#0A0D0E]/85 border-[#E5DEC9] dark:border-[#D4AF37]/30'
                      }`}
                    >
                      <Columns className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#6E685D] dark:text-[#B5AFA4]">
                      <span>{product.category_name}</span>
                      {product.delivery_days && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{product.delivery_days} days</span>
                        </>
                      )}
                      {product.is_bestseller === 1 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#8E6822] dark:text-[#D4AF37] font-medium">
                            Studio Favorite
                          </span>
                        </>
                      )}
                      {(product.discount_percent || 0) > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                            {product.discount_percent}% Off
                          </span>
                        </>
                      )}
                    </div>
                    <h2 className="mt-1.5 font-display text-xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                      {product.name}
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed text-[#4B463D] dark:text-[#B5AFA4] line-clamp-2">
                      {product.description}
                    </p>
                  </div>

                  <div className="mt-5 flex items-center justify-between gap-2 pt-3">
                    <div>
                      <p className="font-mono text-sm font-semibold text-[#14181A] dark:text-[#F5F0E6] tabular-nums">
                        {summary.headline}
                      </p>
                      <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">{summary.subline}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {!summary.isQuotable && product.is_available === 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            addToCart({
                              itemType: 'custom_product',
                              refId: product.id,
                              quantity: product.min_quantity || 1,
                            })
                          }
                          aria-label={`Add ${product.name} to cart`}
                          className="inline-flex items-center gap-1 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/35 px-2.5 py-2 text-xs font-medium cursor-pointer"
                        >
                          <ShoppingBag className="h-3.5 w-3.5" />
                          <span>Cart</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onNavigate(`/products/${product.slug}`)}
                        className="rounded-md bg-[#121719] dark:bg-[#D4AF37] px-3.5 py-2 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] hover:bg-[#1E2528] dark:hover:bg-[#E2C05B] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {summary.isQuotable ? 'Request Quote' : 'Customize'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
