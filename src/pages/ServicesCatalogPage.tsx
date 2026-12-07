import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  Columns,
  Heart,
  Package,
  ScanText,
  Search,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
import { StudioMedia } from '../components/StudioMedia.tsx';
import { useCartWishlist } from '../lib/cartContext.tsx';
import {
  getInvitationPriceSummary,
  getProductPriceSummary,
  getServicePriceSummary,
} from '../lib/priceDisplay.ts';
import { formatCurrency } from '../shared/pricing.ts';
import type {
  CustomProduct,
  InvitationCategory,
  InvitationDesign,
  PortfolioItem,
  ProductCategory,
  Service,
  ServiceCategory,
} from '../shared/types.ts';
import { BOOK_CATEGORY_SPECS } from './BookCategorySeoPage.tsx';
import { OCRStudioPage } from './OCRStudioPage.tsx';

interface ServicesCatalogPageProps {
  categories: ServiceCategory[];
  services: Service[];
  productCategories?: ProductCategory[];
  products?: CustomProduct[];
  invitationCategories?: InvitationCategory[];
  invitations?: InvitationDesign[];
  portfolio?: PortfolioItem[];
  onNavigate: (path: string) => void;
}

type ServicesViewSection =
  | 'all'
  | 'services'
  | 'book-covers'
  | 'invitations'
  | 'products'
  | 'ocr';

type ProductSortOption = 'featured' | 'price-asc' | 'price-desc' | 'newest';

export function ServicesCatalogPage({
  categories,
  services,
  productCategories = [],
  products = [],
  invitationCategories = [],
  invitations = [],
  portfolio = [],
  onNavigate,
}: ServicesCatalogPageProps) {
  const uniqueServices = useMemo(() => {
    const seen = new Set<string>();
    return services.filter((s) => {
      const key = s.slug || `svc-${s.id}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [services]);

  const uniqueInvitations = useMemo(() => {
    const seen = new Set<string>();
    return invitations.filter((inv) => {
      const key = inv.slug || `inv-${inv.id}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [invitations]);

  const uniqueProducts = useMemo(() => {
    const seen = new Set<string>();
    return products.filter((p) => {
      const key = p.slug || `prod-${p.id}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [products]);

  const [activeSection, setActiveSection] = useState<ServicesViewSection>('all');
  const [selectedCat, setSelectedCat] = useState<string>('all');
  const [query, setQuery] = useState('');

  // Book Covers Studio state
  const genreKeys = useMemo(() => Object.keys(BOOK_CATEGORY_SPECS), []);
  const [selectedGenre, setSelectedGenre] = useState<string>('fiction');
  const activeGenreSpec = BOOK_CATEGORY_SPECS[selectedGenre] || BOOK_CATEGORY_SPECS.fiction;
  const coverServices = useMemo(
    () => uniqueServices.filter((s) => s.category_slug === 'book-cover-design'),
    [uniqueServices]
  );

  // Invitation Studio state
  const [selectedInvCat, setSelectedInvCat] = useState<string>('all');
  const [selectedInvStyle, setSelectedInvStyle] = useState<string>('all');
  const [invQuery, setInvQuery] = useState('');

  // Custom Products state
  const [selectedProdCat, setSelectedProdCat] = useState<string>('all');
  const [prodQuery, setProdQuery] = useState('');
  const [prodSortBy, setProdSortBy] = useState<ProductSortOption>('featured');
  const [compareNotice, setCompareNotice] = useState<string | null>(null);

  const { addToCart, isWishlisted, toggleWishlist, compareIds, toggleCompare } = useCartWishlist();

  const invStyles = useMemo(() => {
    const s = new Set<string>(['all']);
    for (const inv of uniqueInvitations) {
      if (inv.style_tag) s.add(inv.style_tag);
    }
    return Array.from(s);
  }, [uniqueInvitations]);

  const filteredInvitations = useMemo(() => {
    const q = invQuery.trim().toLowerCase();
    return uniqueInvitations.filter((inv) => {
      if (selectedInvCat !== 'all' && inv.category_slug !== selectedInvCat) return false;
      if (selectedInvStyle !== 'all' && inv.style_tag !== selectedInvStyle) return false;
      if (!q) return true;
      return (
        inv.title.toLowerCase().includes(q) ||
        inv.short_description.toLowerCase().includes(q) ||
        (inv.category_name || '').toLowerCase().includes(q) ||
        inv.style_tag.toLowerCase().includes(q)
      );
    });
  }, [uniqueInvitations, selectedInvCat, selectedInvStyle, invQuery]);

  const filteredProducts = useMemo(() => {
    const q = prodQuery.trim().toLowerCase();
    const list = uniqueProducts.filter((p) => {
      if (selectedProdCat !== 'all' && p.category_slug !== selectedProdCat) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        (p.category_name || '').toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (prodSortBy === 'price-asc') {
        return (a.base_price ?? Number.MAX_SAFE_INTEGER) - (b.base_price ?? Number.MAX_SAFE_INTEGER);
      }
      if (prodSortBy === 'price-desc') {
        return (b.base_price ?? -1) - (a.base_price ?? -1);
      }
      if (prodSortBy === 'newest') {
        return Date.parse(b.created_at || '') - Date.parse(a.created_at || '');
      }
      return (
        (b.is_bestseller || 0) * 2 +
        (b.is_featured || 0) -
        ((a.is_bestseller || 0) * 2 + (a.is_featured || 0))
      );
    });
  }, [uniqueProducts, selectedProdCat, prodQuery, prodSortBy]);

  const handleCompare = (productId: number) => {
    const res = toggleCompare(productId);
    if (res.message) {
      setCompareNotice(res.message);
      setTimeout(() => setCompareNotice(null), 2600);
    }
  };

  const filteredServices = useMemo(() => {
    const q = query.trim().toLowerCase();
    return uniqueServices.filter((s) => {
      if (selectedCat !== 'all' && s.category_slug !== selectedCat) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.short_description.toLowerCase().includes(q) ||
        (s.category_name || '').toLowerCase().includes(q)
      );
    });
  }, [uniqueServices, selectedCat, query]);

  const grouped = useMemo(() => {
    const map = new Map<string, { category: ServiceCategory; items: Service[] }>();
    for (const cat of categories) {
      map.set(cat.slug, { category: cat, items: [] });
    }
    for (const s of filteredServices) {
      const slug = s.category_slug || 'other';
      const existing = map.get(slug);
      if (existing) {
        existing.items.push(s);
      }
    }
    return Array.from(map.values()).filter((g) => g.items.length > 0);
  }, [categories, filteredServices]);

  const showServicesSchedule = activeSection === 'all' || activeSection === 'services';
  const showBookCovers = activeSection === 'all' || activeSection === 'book-covers';
  const showInvitations = activeSection === 'all' || activeSection === 'invitations';
  const showProducts = activeSection === 'all' || activeSection === 'products';
  const showOcrStudio = activeSection === 'all' || activeSection === 'ocr';

  return (
    <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-12">
      <div className="pb-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#8E6822] dark:text-[#D4AF37]">
          BookCraft Studio · Unified Hub
        </p>
        <h1 className="mt-2 font-display text-4xl font-semibold text-[#14181A] dark:text-[#F5F0E6] sm:text-5xl text-balance">
          Services, Book Covers, Invitations, Custom Products &amp; OCR Studio
        </h1>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[#4B463D] dark:text-[#B5AFA4]">
          Access every studio capability in one place: dynamic design service rates, genre-calibrated book cover architecture, custom invitations, bespoke print products, and the Hindi + English OCR &amp; Batch Text Extractor.
        </p>

        {/* Studio Section Tabs */}
        <div
          className="mt-6 flex flex-wrap items-center gap-2"
          role="tablist"
          aria-label="Services Page Sections"
        >
          {(
            [
              { id: 'all', label: 'All Studio Offerings' },
              { id: 'services', label: `Design Services (${uniqueServices.length})` },
              { id: 'book-covers', label: 'Book Covers Studio' },
              { id: 'invitations', label: `Invitation Studio (${uniqueInvitations.length})` },
              { id: 'products', label: `Custom Products (${uniqueProducts.length})` },
              { id: 'ocr', label: 'OCR Studio (Hindi + English)' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeSection === tab.id}
              onClick={() => setActiveSection(tab.id)}
              className={`rounded-lg px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeSection === tab.id
                  ? 'bg-[#121719] text-[#F5F0E6] dark:bg-[#D4AF37] dark:text-[#0A0D0E]'
                  : 'bg-white/90 dark:bg-[#121719] text-[#4B463D] dark:text-[#B5AFA4] hover:text-[#D4AF37]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Filter & Search Bar for Services Rate Schedule */}
        {showServicesSchedule && (
          <div className="mt-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-[#EFE9DA] dark:bg-[#0F1315] p-1.5">
              <button
                type="button"
                onClick={() => setSelectedCat('all')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCat === 'all'
                    ? 'bg-white dark:bg-[#D4AF37] text-[#14181A] dark:text-[#0A0D0E] shadow-xs'
                    : 'text-[#4B463D] dark:text-[#B5AFA4] hover:text-[#14181A] dark:hover:text-[#F5F0E6]'
                }`}
              >
                All Categories
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCat(cat.slug)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedCat === cat.slug
                      ? 'bg-white dark:bg-[#D4AF37] text-[#14181A] dark:text-[#0A0D0E] shadow-xs'
                      : 'text-[#4B463D] dark:text-[#B5AFA4] hover:text-[#14181A] dark:hover:text-[#F5F0E6]'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>

            <div className="relative w-full lg:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E685D] dark:text-[#B5AFA4]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search services..."
                className="w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#121719] py-2 pl-9 pr-3 text-sm text-[#14181A] dark:text-[#F5F0E6] placeholder:text-[#6E685D] dark:placeholder:text-[#B5AFA4]/50 focus:border-[#D4AF37] focus:outline-none"
              />
            </div>
          </div>
        )}
      </div>

      {/* SECTION 1: Services Rate Schedule */}
      {showServicesSchedule && (
        <>
          {grouped.length === 0 ? (
            <div className="py-16 text-center">
              <p className="text-base font-medium text-[#14181A] dark:text-[#F5F0E6]">
                No matching services found.
              </p>
              <p className="mt-1 text-sm text-[#4B463D] dark:text-[#B5AFA4]">
                Try clearing your filter or search query.
              </p>
            </div>
          ) : (
            <div className="mt-10 space-y-14">
              {grouped.map(({ category, items }, idx) => (
                <section key={category.id} className="space-y-6">
                  <div className="flex flex-col gap-1 pb-2 sm:flex-row sm:items-baseline sm:justify-between">
                    <div>
                      <span className="font-mono text-xs text-[#8E6822] dark:text-[#D4AF37] tabular-nums">
                        {String(idx + 1).padStart(2, '0')}.
                      </span>{' '}
                      <h2 className="inline font-display text-3xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                        {category.name}
                      </h2>
                      <p className="mt-1 text-sm text-[#4B463D] dark:text-[#B5AFA4]">
                        {category.description}
                      </p>
                    </div>
                    <span className="text-xs font-mono text-[#6E685D] dark:text-[#B5AFA4] tabular-nums shrink-0">
                      {items.length} service{items.length === 1 ? '' : 's'}
                    </span>
                  </div>

                  <div className="space-y-5">
                    {items.map((service) => {
                      const summary = getServicePriceSummary(service);
                      return (
                        <article
                          key={service.id}
                          className="grid grid-cols-1 gap-6 rounded-xl bg-white/95 dark:bg-[#0F1315] p-6 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)] lg:grid-cols-12 lg:items-start"
                        >
                          <div className="lg:col-span-3">
                            <div className="overflow-hidden rounded-lg">
                              <StudioMedia
                                src={service.preview_image}
                                alt={service.name}
                                title={service.name}
                                aspectClass="aspect-[4/3]"
                              />
                            </div>
                          </div>

                          <div className="lg:col-span-6 space-y-3">
                            <div className="flex flex-wrap items-center gap-2 text-xs text-[#6E685D] dark:text-[#B5AFA4]">
                              <span>{service.category_name}</span>
                              {service.delivery_days_min && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="tabular-nums">
                                    Est. {service.delivery_days_min}
                                    {service.delivery_days_max
                                      ? `–${service.delivery_days_max}`
                                      : ''}{' '}
                                    business days
                                  </span>
                                </>
                              )}
                              {service.express_delivery_available === 1 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-[#8E6822] dark:text-[#D4AF37]">
                                    Express +{formatCurrency(service.express_delivery_fee, service.currency)}
                                  </span>
                                </>
                              )}
                            </div>

                            <h3 className="font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                              {service.name}
                            </h3>
                            <p className="text-sm leading-relaxed text-[#4B463D] dark:text-[#B5AFA4]">
                              {service.short_description}
                            </p>

                            {service.deliverables.length > 0 && (
                              <ul className="grid grid-cols-1 gap-1.5 pt-1 sm:grid-cols-2">
                                {service.deliverables.slice(0, 4).map((d, i) => (
                                  <li
                                    key={i}
                                    className="flex items-start gap-2 text-xs text-[#14181A] dark:text-[#DFD9CE]"
                                  >
                                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8E6822] dark:text-[#D4AF37]" />
                                    <span>{d}</span>
                                  </li>
                                ))}
                              </ul>
                            )}

                            {service.revision_policy && (
                              <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">
                                Revision policy: {service.revision_policy}
                              </p>
                            )}
                          </div>

                          <div className="lg:col-span-3 flex flex-col justify-between rounded-xl bg-[#FAF7F0] dark:bg-[#121719] p-5">
                            <div>
                              <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">
                                {summary.hasPromo && service.promo_label
                                  ? service.promo_label
                                  : 'Configured Pricing'}
                              </p>
                              <p className="mt-1 font-mono text-xl font-semibold text-[#14181A] dark:text-[#F5F0E6] tabular-nums">
                                {summary.headline}
                              </p>
                              <p className="mt-1 text-xs text-[#4B463D] dark:text-[#B5AFA4]">
                                {summary.subline}
                              </p>

                              {service.packages && service.packages.length > 0 && (
                                <div className="mt-3 space-y-1 border-t border-[#EFE9DA] dark:border-[#D4AF37]/15 pt-2.5 text-xs">
                                  {service.packages.map((pkg) => (
                                    <div
                                      key={pkg.id}
                                      className="flex items-center justify-between text-[#14181A] dark:text-[#DFD9CE]"
                                    >
                                      <span>{pkg.name}</span>
                                      <span className="font-mono tabular-nums">
                                        {formatCurrency(pkg.price, service.currency)}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}

                              {service.addons.length > 0 && (
                                <p className="mt-2.5 text-xs text-[#6E685D] dark:text-[#B5AFA4]">
                                  +{service.addons.length} optional add-on
                                  {service.addons.length > 1 ? 's' : ''} available
                                </p>
                              )}
                            </div>

                            <div className="mt-5 flex flex-col gap-2">
                              <button
                                type="button"
                                onClick={() => onNavigate(`/services/${service.slug}`)}
                                className="w-full rounded-md bg-[#121719] dark:bg-[#D4AF37] px-4 py-2.5 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] hover:bg-[#1E2528] dark:hover:bg-[#E2C05B] whitespace-nowrap cursor-pointer"
                              >
                                {summary.isQuotable ? 'Request a Quote' : 'Order Now'}
                              </button>
                              <div className="flex gap-2">
                                {!summary.isQuotable && service.is_available === 1 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      addToCart({
                                        itemType: 'service',
                                        refId: service.id,
                                        packageId:
                                          service.packages?.find((p) => p.is_popular === 1)?.id ??
                                          service.packages?.[0]?.id ??
                                          null,
                                        quantity: service.min_quantity || 1,
                                      })
                                    }
                                    className="flex-1 inline-flex items-center justify-center gap-1 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/35 bg-[#FAF7F0] dark:bg-[#171D20] px-3 py-2 text-xs font-medium cursor-pointer"
                                  >
                                    <ShoppingBag className="h-3.5 w-3.5" />
                                    <span>Add to Cart</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => toggleWishlist('service', service.id)}
                                  aria-label="Save service"
                                  className={`inline-flex items-center justify-center gap-1 rounded-md border px-3 py-2 text-xs font-medium cursor-pointer ${
                                    isWishlisted('service', service.id)
                                      ? 'border-[#D4AF37] text-[#8E6822] dark:text-[#D4AF37]'
                                      : 'border-[#D8CEB8] dark:border-[#D4AF37]/35'
                                  }`}
                                >
                                  <Heart
                                    className={`h-3.5 w-3.5 ${
                                      isWishlisted('service', service.id) ? 'fill-current' : ''
                                    }`}
                                  />
                                  <span>{summary.isQuotable ? 'Save' : ''}</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}
        </>
      )}

      {/* SECTION 2: Book Covers Studio */}
      {showBookCovers && (
        <section className="mt-16 pt-8 space-y-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#8E6822] dark:text-[#D4AF37]">
                <BookOpen className="h-3.5 w-3.5" />
                <span>BookCraft Studio · Book Covers Genre Architecture</span>
              </div>
              <h2 className="mt-2 font-display text-3xl font-semibold text-[#14181A] dark:text-[#F5F0E6] sm:text-4xl">
                {activeGenreSpec.name}
              </h2>
              <p className="mt-2 font-editorial italic text-lg text-[#14181A] dark:text-[#D4AF37]">
                {activeGenreSpec.headline}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate(`/book-covers/${activeGenreSpec.slug}`)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8E6822] dark:text-[#D4AF37] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Open Dedicated Genre Page</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Book Cover Genres">
            {genreKeys.map((key) => {
              const g = BOOK_CATEGORY_SPECS[key];
              const labelMap: Record<string, string> = {
                fiction: 'Fiction & Speculative',
                romance: 'Romance',
                business: 'Business & Nonfiction',
                spiritual: 'Spiritual & Philosophy',
                educational: 'Educational & Academic',
                childrens: "Children's Books",
              };
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={selectedGenre === key}
                  onClick={() => setSelectedGenre(key)}
                  className={`rounded-md border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedGenre === key
                      ? 'border-[#8E6822] bg-[#121719] text-[#F5F0E6] dark:border-[#D4AF37] dark:bg-[#D4AF37] dark:text-[#0A0D0E]'
                      : 'border-[#D8CEB8] dark:border-[#D4AF37]/25 bg-white dark:bg-[#121719] text-[#4B463D] dark:text-[#B5AFA4] hover:border-[#D4AF37]'
                  }`}
                >
                  {labelMap[key] || g.name}
                </button>
              );
            })}
          </div>

          <p className="max-w-3xl text-sm leading-relaxed text-[#4B463D] dark:text-[#B5AFA4]">
            {activeGenreSpec.summary}
          </p>

          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {activeGenreSpec.highlights.map((h, i) => (
              <li
                key={i}
                className="flex items-start gap-2.5 rounded-md border border-[#E5DEC9] dark:border-[#D4AF37]/20 bg-white dark:bg-[#121719] p-4 text-xs leading-relaxed"
              >
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#D4AF37]" />
                <span>{h}</span>
              </li>
            ))}
          </ul>

          {!showServicesSchedule && coverServices.length > 0 && (
            <div className="space-y-4">
              <h3 className="font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                Available Cover Packages &amp; Pricing
              </h3>
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                {coverServices.map((svc) => {
                  const sum = getServicePriceSummary(svc);
                  return (
                    <div
                      key={svc.id}
                      className="flex flex-col justify-between rounded-lg border border-[#E5DEC9] dark:border-[#D4AF37]/25 bg-white dark:bg-[#121719] p-5"
                    >
                      <div>
                        <h4 className="font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                          {svc.name}
                        </h4>
                        <p className="mt-2 text-xs leading-relaxed text-[#4B463D] dark:text-[#B5AFA4]">
                          {svc.short_description}
                        </p>
                      </div>
                      <div className="mt-5 flex items-center justify-between border-t border-[#EFE9DA] dark:border-[#D4AF37]/15 pt-4">
                        <div>
                          <p className="font-mono text-sm font-semibold tabular-nums">{sum.headline}</p>
                          <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">{sum.subline}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onNavigate(`/services/${svc.slug}`)}
                          className="inline-flex items-center gap-1 rounded-md bg-[#121719] dark:bg-[#D4AF37] px-3.5 py-2 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <span>Configure</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {portfolio.length > 0 && (
            <div className="space-y-4">
              <h3 className="font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                Studio Cover Specimens
              </h3>
              <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
                {portfolio.slice(0, 3).map((item) => (
                  <div
                    key={item.id}
                    className="overflow-hidden rounded-lg border border-[#E5DEC9] dark:border-[#D4AF37]/25 bg-white dark:bg-[#121719]"
                  >
                    <StudioMedia
                      src={item.image_url}
                      alt={item.title}
                      title={item.title}
                      isPlaceholder={item.is_placeholder === 1}
                      aspectClass="aspect-[4/3]"
                    />
                    <div className="p-4">
                      <p className="text-xs text-[#8E6822] dark:text-[#D4AF37]">{item.client_label}</p>
                      <p className="mt-1 text-sm font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                        {item.title}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* SECTION 3: Invitation Studio */}
      {showInvitations && (
        <section className="mt-16 pt-8 space-y-7">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-wider uppercase text-[#8E6822] dark:text-[#D4AF37]">
                <Sparkles className="h-3.5 w-3.5" />
                <span>BookCraft Invitation Atelier · GurucraftPro</span>
              </div>
              <h2 className="mt-2 font-display text-3xl font-semibold text-[#14181A] dark:text-[#F5F0E6] sm:text-4xl">
                The Invitation Studio – Every Celebration, Beautifully Designed.
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#4B463D] dark:text-[#B5AFA4]">
                Bespoke wedding suites, milestone birthdays, spiritual blessings, executive gala invitations, and WhatsApp-ready animated invites. Preview formats live or commission a custom design.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/invitations')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8E6822] dark:text-[#D4AF37] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Open Full Invitation Studio</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSelectedInvCat('all')}
                className={`rounded-md border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedInvCat === 'all'
                    ? 'border-[#8E6822] bg-[#121719] text-[#F5F0E6] dark:border-[#D4AF37] dark:bg-[#D4AF37] dark:text-[#0A0D0E]'
                    : 'border-[#D8CEB8] dark:border-[#D4AF37]/25 bg-white dark:bg-[#121719] text-[#4B463D] dark:text-[#B5AFA4] hover:border-[#D4AF37]'
                }`}
              >
                All Celebrations
              </button>
              {invitationCategories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedInvCat(cat.slug)}
                  className={`rounded-md border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedInvCat === cat.slug
                      ? 'border-[#8E6822] bg-[#121719] text-[#F5F0E6] dark:border-[#D4AF37] dark:bg-[#D4AF37] dark:text-[#0A0D0E]'
                      : 'border-[#D8CEB8] dark:border-[#D4AF37]/25 bg-white dark:bg-[#121719] text-[#4B463D] dark:text-[#B5AFA4] hover:border-[#D4AF37]'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-[#6E685D] dark:text-[#B5AFA4]">Style:</span>
                {invStyles.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setSelectedInvStyle(st)}
                    className={`rounded border px-2.5 py-1 text-xs cursor-pointer ${
                      selectedInvStyle === st
                        ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#14181A] dark:text-[#F5F0E6] font-medium'
                        : 'border-[#E5DEC9] dark:border-[#D4AF37]/20 text-[#4B463D] dark:text-[#B5AFA4]'
                    }`}
                  >
                    {st === 'all' ? 'All Styles' : st}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E685D] dark:text-[#B5AFA4]" />
                <input
                  type="search"
                  value={invQuery}
                  onChange={(e) => setInvQuery(e.target.value)}
                  placeholder="Search wedding, digital, gala..."
                  className="w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#121719] py-2 pl-9 pr-3 text-sm text-[#14181A] dark:text-[#F5F0E6] placeholder:text-[#6E685D] dark:placeholder:text-[#B5AFA4]/50 focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {filteredInvitations.length === 0 ? (
            <div className="py-10 text-center space-y-2 rounded-lg border border-[#E5DEC9] dark:border-[#D4AF37]/20 bg-white/50 dark:bg-[#121719]/50">
              <p className="font-display text-xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                No invitation designs match your current filter.
              </p>
              <p className="text-xs text-[#4B463D] dark:text-[#B5AFA4]">
                Clear your search or select another celebration category.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-7 md:grid-cols-2 lg:grid-cols-3">
              {filteredInvitations.map((inv) => {
                const summary = getInvitationPriceSummary(inv);
                return (
                  <article
                    key={inv.id}
                    className="group flex flex-col overflow-hidden rounded-lg border border-[#E5DEC9] dark:border-[#D4AF37]/25 bg-white dark:bg-[#121719] transition-shadow hover:shadow-md"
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
                        <h3 className="mt-2 font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6] group-hover:text-[#8E6822] dark:group-hover:text-[#D4AF37] transition-colors">
                          {inv.title}
                        </h3>
                        <p className="mt-2 text-sm leading-relaxed text-[#4B463D] dark:text-[#B5AFA4] line-clamp-2">
                          {inv.short_description}
                        </p>
                        <p className="mt-2.5 text-xs text-[#6E685D] dark:text-[#B5AFA4]/90">
                          Formats:{' '}
                          {inv.supported_formats
                            .map((f) => f.charAt(0).toUpperCase() + f.slice(1))
                            .join(' · ')}
                        </p>
                      </div>

                      <div className="mt-5 flex items-center justify-between border-t border-[#EFE9DA] dark:border-[#D4AF37]/15 pt-4">
                        <div>
                          <p className="font-mono text-sm font-semibold text-[#14181A] dark:text-[#F5F0E6] tabular-nums">
                            {summary.headline}
                          </p>
                          <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">{summary.subline}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onNavigate(`/invitations/${inv.slug}`)}
                          className="inline-flex items-center gap-1.5 rounded-md bg-[#121719] dark:bg-[#D4AF37] px-3.5 py-2 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] hover:bg-[#1E2528] dark:hover:bg-[#E2C05B] whitespace-nowrap shrink-0 cursor-pointer"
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
      )}

      {/* SECTION 4: Custom-Made Products Workshop */}
      {showProducts && (
        <section className="mt-16 pt-8 space-y-7">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#8E6822] dark:text-[#D4AF37]">
                <Package className="h-3.5 w-3.5" />
                <span>BookCraft Studio Workshop · Custom-Made Products</span>
              </div>
              <h2 className="mt-2 font-display text-3xl font-semibold text-[#14181A] dark:text-[#F5F0E6] sm:text-4xl">
                Custom-Made Products
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#4B463D] dark:text-[#B5AFA4]">
                Configure bespoke notebooks, diaries, bookmarks, author stationery, launch posters, and custom packaging tailored to your exact dimensions, finishes, and monogram text.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              {compareIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('/compare')}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#D4AF37] bg-[#121719] px-3.5 py-2 text-xs font-medium text-[#F5F0E6] dark:bg-[#D4AF37] dark:text-[#0A0D0E] cursor-pointer"
                >
                  <Columns className="h-3.5 w-3.5" />
                  <span>Compare ({compareIds.length})</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('/products')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8E6822] dark:text-[#D4AF37] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Open Full Products Page</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedProdCat('all')}
                className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedProdCat === 'all'
                    ? 'border-[#8E6822] bg-[#121719] text-[#F5F0E6] dark:border-[#D4AF37] dark:bg-[#D4AF37] dark:text-[#0A0D0E]'
                    : 'border-[#E5DEC9] dark:border-[#D4AF37]/25 bg-white dark:bg-[#121719] text-[#4B463D] dark:text-[#B5AFA4] hover:border-[#D4AF37]'
                }`}
              >
                All Products
              </button>
              {productCategories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedProdCat(cat.slug)}
                  className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedProdCat === cat.slug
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
                value={prodSortBy}
                onChange={(e) => setProdSortBy(e.target.value as ProductSortOption)}
                aria-label="Sort custom products"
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
                  value={prodQuery}
                  onChange={(e) => setProdQuery(e.target.value)}
                  placeholder="Search products..."
                  className="w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#121719] py-2 pl-9 pr-3 text-xs text-[#14181A] dark:text-[#F5F0E6] placeholder:text-[#6E685D] dark:placeholder:text-[#B5AFA4]/50 focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {compareNotice && (
            <p className="text-xs text-amber-700 dark:text-amber-300">{compareNotice}</p>
          )}

          {filteredProducts.length === 0 ? (
            <div className="py-10 text-center rounded-lg border border-[#E5DEC9] dark:border-[#D4AF37]/20 bg-white/50 dark:bg-[#121719]/50">
              <p className="text-base font-medium text-[#14181A] dark:text-[#F5F0E6]">
                No custom products match your filter.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-7 md:grid-cols-2 lg:grid-cols-3">
              {filteredProducts.map((product) => {
                const summary = getProductPriceSummary(product);
                const wished = isWishlisted('custom_product', product.id);
                const comparing = compareIds.includes(product.id);
                return (
                  <div
                    key={product.id}
                    className="flex flex-col overflow-hidden rounded-lg border border-[#E5DEC9] dark:border-[#D4AF37]/25 bg-white dark:bg-[#121719]"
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
                        <h3 className="mt-1.5 font-display text-xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                          {product.name}
                        </h3>
                        <p className="mt-2 text-sm leading-relaxed text-[#4B463D] dark:text-[#B5AFA4] line-clamp-2">
                          {product.description}
                        </p>
                      </div>

                      <div className="mt-5 flex items-center justify-between gap-2 border-t border-[#EFE9DA] dark:border-[#D4AF37]/15 pt-4">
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
        </section>
      )}

      {/* SECTION 5: OCR Studio (Pixel Batch Studio — Hindi + English OCR & Batch Extractor) */}
      {showOcrStudio && (
        <section className="mt-16 pt-8 space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between px-1">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#8E6822] dark:text-[#D4AF37]">
              <ScanText className="h-4 w-4" />
              <span>Integrated Studio Tool · Pixel Batch Studio OCR</span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/ocr')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8E6822] dark:text-[#D4AF37] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Open Full-Screen OCR Studio</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="rounded-xl bg-[#FAF7F0]/40 dark:bg-[#0F1315]/70">
            <OCRStudioPage />
          </div>
        </section>
      )}
    </div>
  );
}
