import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  Eye,
  Heart,
  Pause,
  Play,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react';
import { BrandLogo, DEFAULT_BRAND_LOGO } from '../components/BrandLogo.tsx';
import { RoyalCornerFlourishes } from '../components/RoyalOrnament.tsx';
import { ServicesSpotlightCarousel } from '../components/ServicesSpotlightCarousel.tsx';
import { StudioMedia } from '../components/StudioMedia.tsx';
import { useCartWishlist } from '../lib/cartContext.tsx';
import {
  getInvitationPriceSummary,
  getProductPriceSummary,
  getServicePriceSummary,
} from '../lib/priceDisplay.ts';
import { getRecentlyViewed, type RecentlyViewedEntry } from '../lib/recentlyViewed.ts';
import type {
  CustomProduct,
  FaqItem,
  HomepageSettings,
  InvitationDesign,
  PortfolioItem,
  Service,
  SiteContentSettings,
  SocialGalleryItem,
  TestimonialItem,
} from '../shared/types.ts';

interface HomePageProps {
  siteContent: SiteContentSettings;
  homepageSettings: HomepageSettings;
  services: Service[];
  products: CustomProduct[];
  invitations: InvitationDesign[];
  portfolio: PortfolioItem[];
  socialGallery: SocialGalleryItem[];
  testimonials: TestimonialItem[];
  faqs: FaqItem[];
  onNavigate: (path: string) => void;
}

const CREATIVE_WORLD_TILES = [
  {
    title: 'Editorial Book Covers',
    subtitle: 'Fiction, Romance, Nonfiction & Series Jackets',
    path: '/book-covers/fiction',
    image: '/src/assets/images/cover_literary_fiction_1795839505363.jpg',
  },
  {
    title: 'The Invitation Studio',
    subtitle: 'Royal Wedding Suites, WhatsApp & Motion Invites',
    path: '/invitations',
    image: '/src/assets/images/invitation_royal_wedding_1795840784129.jpg',
  },
  {
    title: 'Custom-Made Stationery',
    subtitle: 'Linen Notebooks, Monogram Diaries & Bookmarks',
    path: '/products',
    image: '/src/assets/images/product_custom_notebook_1795839506661.jpg',
  },
  {
    title: 'Author Branding Kits',
    subtitle: 'Signature Logos, Launch Posters & Packaging',
    path: '/products',
    image: '/src/assets/images/product_author_branding_kit_1795839506653.jpg',
  },
  {
    title: 'Series & Sci-Fi Design',
    subtitle: 'Cohesive Multi-Volume Cover Architecture',
    path: '/services',
    image: '/src/assets/images/cover_scifi_series_1795839506368.jpg',
  },
  {
    title: 'Smart Design Finder',
    subtitle: 'Build a Custom Creative Brief in Minutes',
    path: '/design-finder',
    image: '/src/assets/images/service_book_mockup_1795839508679.jpg',
  },
];

export function HomePage({
  siteContent,
  homepageSettings,
  services,
  products,
  invitations,
  portfolio,
  socialGallery,
  testimonials,
  faqs,
  onNavigate,
}: HomePageProps) {
  const [openFaqId, setOpenFaqId] = useState<number | null>(faqs[0]?.id || null);
  const [portfolioFilter, setPortfolioFilter] = useState<string>('All');
  const [featuredPaused, setFeaturedPaused] = useState(false);
  const [lightboxItem, setLightboxItem] = useState<PortfolioItem | null>(null);
  const [quickViewProduct, setQuickViewProduct] = useState<CustomProduct | null>(null);
  const [recentViewed, setRecentViewed] = useState<RecentlyViewedEntry[]>(() =>
    getRecentlyViewed()
  );

  const { addToCart, isWishlisted, toggleWishlist } = useCartWishlist();

  useEffect(() => {
    const sync = () => setRecentViewed(getRecentlyViewed());
    window.addEventListener('bookcraft-recently-viewed', sync);
    return () => window.removeEventListener('bookcraft-recently-viewed', sync);
  }, []);

  const signatureServices = useMemo(() => {
    const sorted = [...services].sort((a, b) => (b.is_featured || 0) - (a.is_featured || 0));
    return sorted.slice(0, 4);
  }, [services]);

  const curatedProducts = useMemo(() => {
    const sorted = [...products].sort(
      (a, b) =>
        (b.is_bestseller || 0) * 2 +
        (b.is_featured || 0) -
        ((a.is_bestseller || 0) * 2 + (a.is_featured || 0))
    );
    return sorted.slice(0, 6);
  }, [products]);

  const portfolioCategories = useMemo(() => {
    const cats = Array.from(new Set(portfolio.map((p) => p.category).filter(Boolean)));
    return ['All', ...cats.slice(0, 5)];
  }, [portfolio]);

  const filteredPortfolio = useMemo(() => {
    const pool =
      portfolioFilter === 'All'
        ? portfolio
        : portfolio.filter((p) => p.category === portfolioFilter);
    return pool;
  }, [portfolio, portfolioFilter]);

  const recentlyAdded = useMemo(() => {
    const items: Array<{
      key: string;
      kind: string;
      title: string;
      subtitle: string;
      price: string;
      image: string | null;
      path: string;
      createdAt: string;
    }> = [
      ...services.map((s) => ({
        key: `svc-${s.id}`,
        kind: 'Service',
        title: s.name,
        subtitle: s.category_name || 'Design Service',
        price: getServicePriceSummary(s).headline,
        image: s.preview_image,
        path: `/services/${s.slug}`,
        createdAt: s.created_at,
      })),
      ...products.map((p) => ({
        key: `prod-${p.id}`,
        kind: 'Product',
        title: p.name,
        subtitle: p.category_name || 'Custom Product',
        price: getProductPriceSummary(p).headline,
        image: p.image_url,
        path: `/products/${p.slug}`,
        createdAt: p.created_at,
      })),
      ...invitations.map((inv) => ({
        key: `inv-${inv.id}`,
        kind: 'Invitation',
        title: inv.title,
        subtitle: inv.category_name || 'Invitation Studio',
        price: getInvitationPriceSummary(inv).headline,
        image: inv.preview_image,
        path: `/invitations/${inv.slug}`,
        createdAt: inv.created_at,
      })),
    ];
    return items
      .sort((a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || ''))
      .slice(0, 4);
  }, [services, products, invitations]);

  const heroHeadline =
    homepageSettings.heroHeadlineOverride ||
    'Where Creative Ideas Become Beautiful Designs.';
  const heroSubheadline =
    homepageSettings.heroSubheadlineOverride ||
    'Discover thoughtfully crafted book covers, personalized invitations and premium creative designs — made to bring your ideas to life.';

  return (
    <div className="w-full max-w-full">
      {/* 1. Editorial Luxury Hero */}
      <section className="relative overflow-hidden w-full max-w-full px-4 sm:px-6 lg:px-8 pt-10 pb-14 sm:pt-14 sm:pb-18 lg:py-20 bg-[radial-gradient(ellipse_75%_55%_at_80%_30%,rgba(200,157,84,0.09),transparent_65%)] dark:bg-[radial-gradient(ellipse_72%_58%_at_82%_32%,rgba(1,56,57,0.38),transparent_68%),radial-gradient(ellipse_55%_45%_at_16%_18%,rgba(212,175,55,0.075),transparent_62%)]">
        <div className="relative z-10 grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-center lg:gap-12">
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-3">
              <BrandLogo
                src={siteContent.logoUrl || DEFAULT_BRAND_LOGO}
                alt={siteContent.studioName || 'Gurucraftpro'}
                sizeClass="h-9 w-9"
              />
              <span className="h-px w-6 bg-[#C89D54]/70 dark:bg-[#D4AF37]/60" aria-hidden="true" />
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#8E6822] dark:text-[#D4AF37]">
                {siteContent.heroEyebrow || 'Gurucraftpro · Creative Design Studio'}
              </p>
            </div>
            <h1 className="font-display text-4xl font-semibold leading-[1.04] tracking-[-0.02em] text-[#14181A] dark:text-[#F5F0E6] sm:text-5xl lg:text-[56px] xl:text-[60px] text-balance">
              {heroHeadline}
            </h1>
            <p className="font-editorial italic text-xl sm:text-[22px] leading-snug text-[#8E6822] dark:text-[#D4AF37]/90">
              “{siteContent.tagline || 'Every Great Story Deserves a Beautiful Cover.'}”
            </p>
            <p className="max-w-xl text-base sm:text-[17px] leading-relaxed text-[#4B463D] dark:text-[#C5BEB2]">
              {heroSubheadline}
            </p>
            <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#6E685D] dark:text-[#A39C90]">
              Book Covers · Royal Invitations · Author Branding · Custom Stationery
            </p>
            <div className="pt-1 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onNavigate('/portfolio')}
                className="group gc-swipe-glow royal-cta-primary inline-flex items-center gap-2.5 rounded-lg bg-[#121719] dark:bg-[#D4AF37] px-6 py-3.5 text-sm font-semibold text-[#F5F0E6] dark:text-[#0A0D0E] transition-colors hover:bg-[#1E2528] dark:hover:bg-[#E2C05B] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Explore Our Creations</span>
                <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/design-finder')}
                className="gc-swipe-glow royal-cta-outline inline-flex items-center gap-2 rounded-lg border border-[#D8CEB8]/80 dark:border-[#D4AF37]/35 bg-white/90 dark:bg-[#121719] px-6 py-3.5 text-sm font-medium text-[#14181A] dark:text-[#F5F0E6] transition-colors hover:border-[#8E6822] dark:hover:border-[#D4AF37] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Create Something Custom</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/ocr')}
                className="group inline-flex items-center gap-1.5 px-1.5 py-2 text-sm font-medium text-[#8E6822] dark:text-[#D4AF37] hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Hindi + English OCR</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="royal-marble-surface relative overflow-hidden rounded-2xl border border-[#C89D54]/35 dark:border-[#D4AF37]/28 p-3.5 sm:p-5 shadow-[0_22px_54px_rgba(20,24,26,0.16)] dark:shadow-[0_26px_64px_rgba(0,0,0,0.58)] ring-1 ring-inset ring-white/10 dark:ring-[#D4AF37]/15">
              <RoyalCornerFlourishes />
              <div className="relative z-10 grid grid-cols-12 gap-3.5 items-stretch">
                <div className="group relative col-span-12 sm:col-span-8 overflow-hidden rounded-xl bg-[#0A0D0E] ring-1 ring-white/15 dark:ring-[#D4AF37]/20">
                  <img
                    src="/src/assets/images/hero_bookcraft_studio_1795839505877.jpg"
                    alt="BookCraft Studio bespoke hardcover editions and linen bindings"
                    referrerPolicy="no-referrer"
                    className="h-72 sm:h-[420px] w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                  />
                  <div
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#07090A]/90 via-[#07090A]/25 to-transparent"
                    aria-hidden="true"
                  />
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 p-4 sm:p-5">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#E6C56E]">
                      Gurucraftpro Atelier
                    </p>
                    <p className="mt-1 font-display text-lg sm:text-xl font-medium text-[#F5F0E6]">
                      Bespoke Hardcovers &amp; Foil Suites
                    </p>
                  </div>
                </div>
                <div className="col-span-12 sm:col-span-4 grid grid-cols-2 sm:flex sm:flex-col gap-3.5">
                  <div className="group relative flex-1 overflow-hidden rounded-xl bg-[#0A0D0E] ring-1 ring-white/15 dark:ring-[#D4AF37]/18 min-h-[140px]">
                    <img
                      src="/src/assets/images/invitation_royal_wedding_1795840784129.jpg"
                      alt="Royal foil-stamped invitation suite"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
                    />
                    <div
                      className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#07090A]/85 via-[#07090A]/20 to-transparent"
                      aria-hidden="true"
                    />
                    <p className="pointer-events-none absolute inset-x-0 bottom-0 p-3 text-[11px] font-medium tracking-wide text-[#F5F0E6]">
                      Royal Invitations
                    </p>
                  </div>
                  <div className="group relative flex-1 overflow-hidden rounded-xl bg-[#0A0D0E] ring-1 ring-white/15 dark:ring-[#D4AF37]/18 min-h-[140px]">
                    <img
                      src="/src/assets/images/product_custom_notebook_1795839506661.jpg"
                      alt="Monogrammed custom notebook studio edition"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
                    />
                    <div
                      className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#07090A]/85 via-[#07090A]/20 to-transparent"
                      aria-hidden="true"
                    />
                    <p className="pointer-events-none absolute inset-x-0 bottom-0 p-3 text-[11px] font-medium tracking-wide text-[#F5F0E6]">
                      Linen Editions
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Explore Our Creative World */}
      {homepageSettings.showCreativeWorld !== false && (
        <section className="royal-band-charcoal w-full max-w-full">
          <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between pb-2">
              <div className="max-w-2xl space-y-2">
                <div className="inline-flex items-center gap-2.5">
                  <span className="h-px w-6 bg-[#C89D54]/75 dark:bg-[#D4AF37]/65" aria-hidden="true" />
                  <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#8E6822] dark:text-[#D4AF37]">
                    Curated Disciplines
                  </p>
                </div>
                <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#14181A] dark:text-[#F5F0E6]">
                  Explore Our Creative World
                </h2>
                <p className="text-sm sm:text-base text-[#4B463D] dark:text-[#B5AFA4]">
                  Six specialized craft studios tailored for authors, hosts, and enduring brands.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/pricing')}
                className="group inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#8E6822] dark:text-[#D4AF37] hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>View Complete Rate Schedule</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1" />
              </button>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {CREATIVE_WORLD_TILES.map((tile, idx) => (
                <button
                  key={tile.title}
                  type="button"
                  onClick={() => onNavigate(tile.path)}
                  className="gc-card-swipe group relative flex flex-col overflow-hidden rounded-xl bg-white/95 dark:bg-[#121719] ring-1 ring-[#D8CEB8]/70 dark:ring-[#F5F0E6]/8 hover:ring-[#8E6822]/60 dark:hover:ring-[#D4AF37]/45 shadow-[0_8px_28px_rgba(20,24,26,0.06)] dark:shadow-[0_14px_34px_rgba(0,0,0,0.42)] text-left cursor-pointer"
                >
                  <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#0E1214]">
                    <img
                      src={tile.image}
                      alt={tile.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.045]"
                    />
                    <div
                      className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#121719]/55 via-transparent to-[#0A0D0E]/35 dark:from-[#121719]/85 dark:via-transparent dark:to-[#0A0D0E]/40"
                      aria-hidden="true"
                    />
                    <span className="pointer-events-none absolute left-4 top-3.5 font-mono text-[11px] font-semibold tracking-[0.22em] text-[#F5F0E6]/90 drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)] tabular-nums">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                  </div>
                  <div className="flex flex-1 items-center justify-between gap-4 p-5 sm:p-6">
                    <div className="min-w-0">
                      <h3 className="font-display text-xl font-semibold tracking-tight text-[#14181A] dark:text-[#F5F0E6] transition-colors group-hover:text-[#8E6822] dark:group-hover:text-[#D4AF37]">
                        {tile.title}
                      </h3>
                      <p className="mt-1.5 text-xs sm:text-[13px] leading-relaxed text-[#4B463D] dark:text-[#B5AFA4]">
                        {tile.subtitle}
                      </p>
                    </div>
                    <span
                      aria-hidden="true"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#D8CEB8]/80 dark:border-[#D4AF37]/25 bg-[#FAF7F0]/70 dark:bg-[#0A0D0E]/60 text-[#8E6822] dark:text-[#D4AF37] transition-colors group-hover:border-[#8E6822] dark:group-hover:border-[#D4AF37] group-hover:bg-[#8E6822] dark:group-hover:bg-[#D4AF37] group-hover:text-[#F5F0E6] dark:group-hover:text-[#0A0D0E]"
                    >
                      <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 3. Signature Services */}
      {homepageSettings.showSignatureServices !== false && signatureServices.length > 0 && (
        <section className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-16">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between pb-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#8E6822] dark:text-[#D4AF37]">
                All Services &amp; Pricing
              </p>
              <h2 className="mt-1 font-display text-3xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                Signature Design Services
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/services')}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#14181A] dark:text-[#F5F0E6] hover:text-[#8E6822] dark:hover:text-[#D4AF37] cursor-pointer"
            >
              <span>View All Services</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
            {signatureServices.map((service) => {
              const price = getServicePriceSummary(service);
              const wished = isWishlisted('service', service.id);
              return (
                <div
                  key={service.id}
                  className="gc-card-swipe flex flex-col sm:flex-row gap-5 rounded-xl bg-white/95 dark:bg-[#121719] shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)] p-5"
                >
                  <div className="sm:w-44 shrink-0 overflow-hidden rounded-md">
                    <StudioMedia
                      src={service.preview_image}
                      alt={service.name}
                      title={service.name}
                      aspectClass="aspect-[4/3]"
                    />
                  </div>
                  <div className="flex flex-1 flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">
                          {service.category_name}
                          {service.delivery_days_min ? ` · ${service.delivery_days_min}d+` : ''}
                        </p>
                        <button
                          type="button"
                          onClick={() => toggleWishlist('service', service.id)}
                          aria-label="Save service to wishlist"
                          className={`p-1 rounded cursor-pointer ${
                            wished ? 'text-[#D4AF37]' : 'text-[#6E685D] dark:text-[#B5AFA4] hover:text-[#D4AF37]'
                          }`}
                        >
                          <Heart className={`h-4 w-4 ${wished ? 'fill-current' : ''}`} />
                        </button>
                      </div>
                      <h3 className="mt-1 font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                        {service.name}
                      </h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-[#4B463D] dark:text-[#B5AFA4] line-clamp-2">
                        {service.short_description}
                      </p>
                    </div>
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 pt-2">
                      <div>
                        <p className="font-mono text-sm font-semibold text-[#14181A] dark:text-[#F5F0E6] tabular-nums">
                          {price.headline}
                        </p>
                        <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">{price.subline}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onNavigate(`/services/${service.slug}`)}
                          className="rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/25 px-3 py-2 text-xs font-medium text-[#14181A] dark:text-[#F5F0E6] hover:border-[#D4AF37] cursor-pointer"
                        >
                          View Details
                        </button>
                        <button
                          type="button"
                          onClick={() => onNavigate(`/services/${service.slug}`)}
                          className="royal-cta-primary rounded-md bg-[#121719] dark:bg-[#D4AF37] px-3.5 py-2 text-xs font-semibold text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
                        >
                          {price.isQuotable ? 'Request Quote' : 'Order Now'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 4. Featured Creations (Continuous Scrolling Showcase + Medium Image Cards + Category Filter + Lightbox) */}
      {homepageSettings.showFeaturedCreations !== false && portfolio.length > 0 && (
        <section className="royal-band-teal w-full max-w-full overflow-hidden">
          <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-14 sm:py-16">
            <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between pb-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#8E6822] dark:text-[#D4AF37]">
                  Craft Archive · Scrolling Showcase
                </p>
                <h2 className="mt-1 font-display text-3xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                  Featured Creations
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {portfolioCategories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setPortfolioFilter(cat)}
                      className={`rounded-lg px-3.5 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                        portfolioFilter === cat
                          ? 'bg-[#121719] text-[#F5F0E6] dark:bg-[#D4AF37] dark:text-[#0A0D0E]'
                          : 'bg-white/90 dark:bg-[#121719] text-[#4B463D] dark:text-[#B5AFA4] hover:text-[#D4AF37]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setFeaturedPaused((p) => !p)}
                  aria-label={featuredPaused ? 'Resume scrolling showcase' : 'Pause scrolling showcase'}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8CEB8] dark:border-[#D4AF37]/25 bg-white/90 dark:bg-[#121719] px-3 py-1.5 text-xs font-medium text-[#14181A] dark:text-[#F5F0E6] hover:border-[#D4AF37] cursor-pointer"
                >
                  {featuredPaused ? (
                    <>
                      <Play className="h-3.5 w-3.5 text-[#8E6822] dark:text-[#D4AF37]" />
                      <span>Resume</span>
                    </>
                  ) : (
                    <>
                      <Pause className="h-3.5 w-3.5 text-[#8E6822] dark:text-[#D4AF37]" />
                      <span>Pause</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {(() => {
              const marqueeBase: PortfolioItem[] = [];
              if (filteredPortfolio.length > 0) {
                while (marqueeBase.length < 7) {
                  marqueeBase.push(...filteredPortfolio);
                }
              }
              return (
                <div
                  key={portfolioFilter}
                  data-paused={featuredPaused ? 'true' : 'false'}
                  className="gc-featured-marquee mt-8 overflow-hidden py-2 [mask-image:linear-gradient(to_right,transparent,black_2.5%,black_97.5%,transparent)]"
                >
                  <div
                    className="gc-featured-marquee-track gap-4"
                    style={{
                      animationDuration: `${Math.max(28, marqueeBase.length * 4.5)}s`,
                    }}
                  >
                    {[...marqueeBase, ...marqueeBase].map((item, idx) => (
                      <button
                        key={`${item.id}-${idx}`}
                        type="button"
                        onClick={() => setLightboxItem(item)}
                        aria-label={item.title}
                        aria-hidden={idx >= marqueeBase.length}
                        tabIndex={idx >= marqueeBase.length ? -1 : 0}
                        className="gc-card-swipe group w-[212px] sm:w-[228px] md:w-[244px] shrink-0 overflow-hidden rounded-xl border border-[#C89D54]/35 dark:border-[#D4AF37]/30 hover:border-[#8E6822] dark:hover:border-[#D4AF37]/75 bg-[#121719] shadow-[0_6px_20px_rgba(20,24,26,0.08)] dark:shadow-[0_12px_28px_rgba(0,0,0,0.42)] cursor-pointer"
                      >
                        <StudioMedia
                          src={item.image_url}
                          alt={item.title}
                          title={item.title}
                          isPlaceholder={item.is_placeholder === 1}
                          loading="eager"
                          aspectClass="h-[154px] sm:h-[168px] w-full [&>img]:transition-transform [&>img]:duration-500 group-hover:[&>img]:scale-105"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()}
          </div>
        </section>
      )}

      {/* 5. Bestselling & Featured Products (Marketplace Cards) */}
      {homepageSettings.showFeaturedProducts !== false && curatedProducts.length > 0 && (
        <section className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-16">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between pb-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#8E6822] dark:text-[#D4AF37]">
                Custom-Made Marketplace
              </p>
              <h2 className="mt-1 font-display text-3xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                Curated &amp; Featured Products
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/products')}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#14181A] dark:text-[#F5F0E6] hover:text-[#8E6822] dark:hover:text-[#D4AF37] cursor-pointer"
            >
              <span>Shop All Custom Products</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-7 md:grid-cols-2 lg:grid-cols-3">
            {curatedProducts.map((product) => {
              const price = getProductPriceSummary(product);
              const wished = isWishlisted('custom_product', product.id);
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
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-white/95 dark:bg-[#0A0D0E]/90 text-[#14181A] dark:text-[#F5F0E6] border border-[#E5DEC9] dark:border-[#D4AF37]/25 cursor-pointer"
                      >
                        <Heart className={`h-3.5 w-3.5 ${wished ? 'fill-current text-[#D4AF37]' : ''}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setQuickViewProduct(product)}
                        aria-label="Quick view"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-white/95 dark:bg-[#0A0D0E]/90 text-[#14181A] dark:text-[#F5F0E6] border border-[#E5DEC9] dark:border-[#D4AF37]/25 cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      <p className="text-xs text-[#8E6822] dark:text-[#D4AF37]">
                        {product.category_name}
                        {product.is_bestseller === 1 ? ' · Studio Favorite' : ''}
                        {(product.discount_percent || 0) > 0 ? ` · ${product.discount_percent}% Off` : ''}
                      </p>
                      <h3 className="mt-1 font-display text-xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                        {product.name}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-[#4B463D] dark:text-[#B5AFA4] line-clamp-2">
                        {product.description}
                      </p>
                    </div>
                    <div className="mt-5 flex items-center justify-between gap-2 pt-2">
                      <div>
                        <p className="font-mono text-sm font-semibold text-[#14181A] dark:text-[#F5F0E6] tabular-nums">
                          {price.headline}
                        </p>
                        <p className="text-[11px] text-[#6E685D] dark:text-[#B5AFA4]">
                          {price.subline}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {!price.isQuotable && product.is_available === 1 && (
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
                            className="inline-flex items-center gap-1 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/25 px-2.5 py-2 text-xs font-medium text-[#14181A] dark:text-[#F5F0E6] hover:border-[#D4AF37] cursor-pointer"
                          >
                            <ShoppingBag className="h-3.5 w-3.5" />
                            <span>Cart</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onNavigate(`/products/${product.slug}`)}
                          className="royal-cta-primary rounded-md bg-[#121719] dark:bg-[#D4AF37] px-3.5 py-2 text-xs font-semibold text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
                        >
                          {price.isQuotable ? 'Quote' : 'Customize'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 6. Recently Added Collection & Recently Viewed */}
      {(recentlyAdded.length > 0 || recentViewed.length > 0) && (
        <section className="royal-band-charcoal w-full max-w-full">
          <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-16 space-y-12">
            {recentlyAdded.length > 0 && (
              <div>
                <div className="pb-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#8E6822] dark:text-[#D4AF37]">
                    Fresh in the Studio
                  </p>
                  <h2 className="mt-1 font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                    Recently Added Collection
                  </h2>
                </div>
                <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
                  {recentlyAdded.map((entry) => (
                    <button
                      key={entry.key}
                      type="button"
                      onClick={() => onNavigate(entry.path)}
                      className="gc-card-swipe text-left overflow-hidden rounded-xl bg-white/95 dark:bg-[#121719] shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)] cursor-pointer"
                    >
                      <StudioMedia
                        src={entry.image}
                        alt={entry.title}
                        title={entry.title}
                        aspectClass="aspect-[4/3]"
                      />
                      <div className="p-4">
                        <p className="text-[11px] uppercase tracking-wider text-[#8E6822] dark:text-[#D4AF37]">
                          {entry.kind} · {entry.subtitle}
                        </p>
                        <p className="mt-1 text-sm font-semibold text-[#14181A] dark:text-[#F5F0E6] truncate">
                          {entry.title}
                        </p>
                        <p className="mt-1 font-mono text-xs text-[#4B463D] dark:text-[#B5AFA4] tabular-nums">
                          {entry.price}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {recentViewed.length > 0 && (
              <div>
                <div className="pb-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#8E6822] dark:text-[#D4AF37]">
                    Continue Exploring
                  </p>
                  <h2 className="mt-1 font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                    Recently Viewed
                  </h2>
                </div>
                <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
                  {recentViewed.slice(0, 4).map((rv) => {
                    const path =
                      rv.itemType === 'service'
                        ? `/services/${rv.slug}`
                        : rv.itemType === 'custom_product'
                          ? `/products/${rv.slug}`
                          : `/invitations/${rv.slug}`;
                    return (
                      <button
                        key={`${rv.itemType}-${rv.refId}`}
                        type="button"
                        onClick={() => onNavigate(path)}
                        className="gc-card-swipe text-left overflow-hidden rounded-xl bg-white/95 dark:bg-[#121719] shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)] cursor-pointer"
                      >
                        <StudioMedia
                          src={rv.imageUrl}
                          alt={rv.title}
                          title={rv.title}
                          aspectClass="aspect-[4/3]"
                        />
                        <div className="p-3">
                          <p className="text-xs font-semibold truncate text-[#14181A] dark:text-[#F5F0E6]">{rv.title}</p>
                          <p className="mt-0.5 font-mono text-[11px] text-[#8E6822] dark:text-[#D4AF37] tabular-nums">
                            {rv.priceHeadline}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 7. Personalized 4-Step Craft Experience */}
      {homepageSettings.showWorkflowSection !== false && (
        <section className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-16">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between pb-2">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#8E6822] dark:text-[#D4AF37]">
                <Sparkles className="h-3.5 w-3.5 text-[#D4AF37]" />
                <span>Personal Studio Architecture</span>
              </div>
              <h2 className="mt-1 font-display text-3xl sm:text-4xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                Not Just Designs. Experiences Made Personal.
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/design-finder')}
              className="gc-swipe-glow royal-cta-primary rounded-lg bg-[#121719] dark:bg-[#D4AF37] px-5 py-2.5 text-xs font-semibold text-[#F5F0E6] dark:text-[#0A0D0E] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Start Your Project
            </button>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                num: '01',
                title: 'Configure & Brief',
                text: 'Choose package tiers, paper dimensions, invitation formats, or upload custom reference files.',
              },
              {
                num: '02',
                title: 'Transparent Pricing',
                text: 'Instant live breakdown for priced packages & runs, or formal Admin quotations for bespoke commissions.',
              },
              {
                num: '03',
                title: 'Studio Craft & Review',
                text: 'Track every production stage inside your customer portal with direct proof uploads and revision logs.',
              },
              {
                num: '04',
                title: 'Print & Press Delivery',
                text: 'Receive press-calibrated CMYK files, digital invitation suites, or custom-manufactured physical products.',
              },
            ].map((step) => (
              <div
                key={step.num}
                className="gc-card-swipe rounded-xl bg-white/95 dark:bg-[#121719] shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)] p-6"
              >
                <p className="font-mono text-xs font-semibold text-[#8E6822] dark:text-[#D4AF37] tabular-nums">
                  {step.num}
                </p>
                <h3 className="mt-2 font-display text-xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                  {step.title}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-[#4B463D] dark:text-[#B5AFA4]">
                  {step.text}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 8. Verified Client Testimonials (Rendered ONLY when DB rows exist) */}
      {homepageSettings.showTestimonials !== false && testimonials.length > 0 && (
        <section className="royal-band-charcoal w-full max-w-full">
          <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-16">
            <div className="pb-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#8E6822] dark:text-[#D4AF37]">
                Client Reflections
              </p>
              <h2 className="mt-1 font-display text-3xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                Published Authors &amp; Event Hosts
              </h2>
            </div>
            <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
              {testimonials.slice(0, 6).map((t) => (
                <blockquote
                  key={t.id}
                  className="flex flex-col justify-between rounded-xl bg-white/95 dark:bg-[#121719] shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)] p-6"
                >
                  <p className="font-editorial italic text-lg leading-relaxed text-[#14181A] dark:text-[#F5F0E6]">
                    “{t.quote}”
                  </p>
                  <footer className="mt-5 pt-2">
                    <p className="text-sm font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                      {t.client_name}
                    </p>
                    <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">
                      {[t.client_role, t.project_type].filter(Boolean).join(' · ')}
                    </p>
                  </footer>
                </blockquote>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Optional Social Highlights */}
      {socialGallery.length > 0 && (
        <section className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-14">
          <div className="pb-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#8E6822] dark:text-[#D4AF37]">
              Studio Social Highlights
            </p>
            <h2 className="mt-1 font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
              From Our Editorial Channels
            </h2>
          </div>
          <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {socialGallery.slice(0, 4).map((post) => (
              <a
                key={post.id}
                href={post.post_url || '#'}
                target={post.post_url ? '_blank' : undefined}
                rel={post.post_url ? 'noopener noreferrer' : undefined}
                className="gc-card-swipe group overflow-hidden rounded-xl bg-white/95 dark:bg-[#121719] shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]"
              >
                <StudioMedia src={post.image_url} alt={post.title} title={post.title} aspectClass="aspect-[4/3]" />
                <div className="p-4">
                  <p className="text-[11px] uppercase tracking-wider text-[#8E6822] dark:text-[#D4AF37]">
                    {post.platform}
                  </p>
                  <p className="mt-0.5 text-sm font-medium text-[#14181A] dark:text-[#F5F0E6] group-hover:text-[#8E6822] dark:group-hover:text-[#D4AF37]">
                    {post.title}
                  </p>
                </div>
              </a>
            ))}
          </div>
        </section>
      )}

      {/* 8b. GuruPrompt AI Store Showcase */}
      <section className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-12">
        <div className="royal-marble-surface relative overflow-hidden rounded-xl border border-[#D4AF37]/25 p-7 md:p-12 text-[#F5F0E6] grid grid-cols-1 lg:grid-cols-12 gap-8 items-center shadow-[0_18px_48px_rgba(0,0,0,0.42)]">
          <RoyalCornerFlourishes />
          <div className="relative z-10 lg:col-span-7 space-y-4">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#D4AF37]">
              New Marketplace · GuruPrompt AI
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold leading-tight text-[#F5F0E6]">
              AI Prompt Store, Free Vault &amp; ₹99 Combo Packs
            </h2>
            <p className="text-sm leading-relaxed text-[#B5AFA4] max-w-xl">
              Production-tested prompts for Midjourney, Google Gemini, ChatGPT, Claude, Sora, Veo, and Adobe Firefly—complete with Prompt DNA specs, interactive Prompt Builder, and instant Razorpay library unlocks.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('/prompts')}
                className="gc-swipe-glow royal-cta-primary inline-flex items-center gap-2 rounded-md bg-[#D4AF37] px-5 py-2.5 text-xs font-semibold text-[#0A0D0E] hover:bg-[#E2C05B] cursor-pointer"
              >
                <Sparkles className="h-4 w-4" />
                <span>Explore AI Prompt Store</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/prompts/combos')}
                className="royal-cta-outline inline-flex items-center gap-2 rounded-md border border-[#D4AF37]/45 px-4 py-2.5 text-xs font-medium text-[#F5F0E6] hover:border-[#D4AF37] cursor-pointer"
              >
                <span>Browse ₹99 Combos</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/prompts/builder')}
                className="inline-flex items-center gap-2 rounded-md border border-[#F5F0E6]/20 px-4 py-2.5 text-xs font-medium text-[#F5F0E6] hover:border-[#D4AF37] cursor-pointer"
              >
                <span>AI Prompt Builder</span>
              </button>
            </div>
          </div>

          <div className="relative z-10 lg:col-span-5 grid grid-cols-2 gap-3">
            <img
              src="/src/assets/images/prompt_cyberpunk_portrait_1796210292220.jpg"
              alt="Neon Cyberpunk Portrait Prompt Preview"
              className="aspect-[3/4] w-full rounded-lg border border-[#D4AF37]/20 object-cover"
            />
            <img
              src="/src/assets/images/prompt_royal_bridal_editorial_1796210291528.jpg"
              alt="Royal Heritage Editorial Prompt Preview"
              className="aspect-[3/4] w-full rounded-lg border border-[#D4AF37]/20 object-cover"
            />
          </div>
        </div>
      </section>

      {/* 9. Final CTA Banner */}
      <section className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-10">
        <div className="gc-card-swipe royal-marble-surface relative overflow-hidden rounded-xl border border-[#D4AF37]/25 px-8 py-14 text-center text-[#F5F0E6] shadow-[0_18px_48px_rgba(0,0,0,0.42)]">
          <RoyalCornerFlourishes />
          <div className="relative z-10">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#D4AF37]">
              {siteContent.studioName || 'Gurucraftpro'} · {siteContent.parentBrand || 'BookCraft Studio'}
            </p>
            <h2 className="mt-3 font-display text-3xl sm:text-4xl font-semibold max-w-2xl mx-auto text-balance text-[#F5F0E6]">
              Have an Idea? Let&apos;s Create Something Extraordinary.
            </h2>
            <p className="mt-3 max-w-xl mx-auto text-sm text-[#B5AFA4]">
              Start with an instant design service package, customize bespoke stationery, or send your creative brief directly to our studio desk.
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('/design-finder')}
                className="gc-swipe-glow royal-cta-primary rounded-lg bg-[#D4AF37] px-6 py-3 text-sm font-semibold text-[#0A0D0E] hover:bg-[#E2C05B] cursor-pointer"
              >
                Launch Design Finder
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/contact')}
                className="gc-swipe-glow royal-cta-outline rounded-lg border border-[#D4AF37]/48 px-6 py-3 text-sm font-medium text-[#F5F0E6] hover:bg-[#F5F0E6]/10 cursor-pointer"
              >
                Contact Us
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 10. Signature Services Interactive Editorial Carousel */}
      {services.length > 0 && (
        <ServicesSpotlightCarousel services={services} onNavigate={onNavigate} />
      )}

      {/* 11. Studio FAQs */}
      {faqs.length > 0 && (
        <section className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-16">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#8E6822] dark:text-[#D4AF37]">
                Client Guidance
              </p>
              <h2 className="mt-1 font-display text-3xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                Frequently Asked Questions
              </h2>
            </div>
            <div className="lg:col-span-8 space-y-3">
              {faqs.map((faq) => {
                const open = openFaqId === faq.id;
                return (
                  <div key={faq.id} className="rounded-xl bg-[#F1ECE1]/70 dark:bg-[#121719] px-5 py-4 shadow-[0_4px_16px_rgba(0,0,0,0.06)] dark:shadow-[0_8px_22px_rgba(0,0,0,0.28)]">
                    <button
                      type="button"
                      onClick={() => setOpenFaqId(open ? null : faq.id)}
                      className="flex w-full items-center justify-between gap-4 text-left cursor-pointer"
                    >
                      <span className="text-sm font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                        {faq.question}
                      </span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-[#8E6822] dark:text-[#D4AF37] transition-transform ${
                          open ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {open && (
                      <p className="mt-2.5 text-sm leading-relaxed text-[#4B463D] dark:text-[#B5AFA4]">
                        {faq.answer}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Portfolio Lightbox Modal */}
      {lightboxItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A0D0E]/82 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="relative w-full max-w-2xl overflow-hidden rounded-lg border border-[#D4AF37]/40 bg-white dark:bg-[#121719]">
            <button
              type="button"
              onClick={() => setLightboxItem(null)}
              aria-label="Close lightbox"
              className="absolute right-3 top-3 z-10 inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#D4AF37]/40 bg-[#121719] text-[#F5F0E6] hover:border-[#D4AF37] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
            <StudioMedia
              src={lightboxItem.image_url}
              alt={lightboxItem.title}
              title={lightboxItem.title}
              isPlaceholder={lightboxItem.is_placeholder === 1}
              aspectClass="aspect-[4/3]"
            />
            <div className="p-6 space-y-2">
              <p className="text-xs text-[#8E6822] dark:text-[#D4AF37]">
                {lightboxItem.category}
                {lightboxItem.client_label ? ` · ${lightboxItem.client_label}` : ''}
              </p>
              <h3 className="font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">{lightboxItem.title}</h3>
              {lightboxItem.description && (
                <p className="text-sm text-[#4B463D] dark:text-[#B5AFA4]">
                  {lightboxItem.description}
                </p>
              )}
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setLightboxItem(null);
                    onNavigate('/portfolio');
                  }}
                  className="royal-cta-primary rounded-md bg-[#121719] dark:bg-[#D4AF37] px-4 py-2 text-xs font-semibold text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
                >
                  Open Craft Archive
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Product Quick View Modal */}
      {quickViewProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A0D0E]/82 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="relative w-full max-w-2xl overflow-hidden rounded-lg border border-[#D4AF37]/40 bg-white dark:bg-[#121719]">
            <button
              type="button"
              onClick={() => setQuickViewProduct(null)}
              aria-label="Close quick view"
              className="absolute right-3 top-3 z-10 inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#D4AF37]/40 bg-[#121719] text-[#F5F0E6] hover:border-[#D4AF37] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="grid grid-cols-1 sm:grid-cols-2">
              <StudioMedia
                src={quickViewProduct.image_url}
                alt={quickViewProduct.name}
                title={quickViewProduct.name}
                aspectClass="aspect-square"
              />
              <div className="p-6 flex flex-col justify-between space-y-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#8E6822] dark:text-[#D4AF37]">
                    {quickViewProduct.category_name}
                  </p>
                  <h3 className="mt-1 font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                    {quickViewProduct.name}
                  </h3>
                  <p className="mt-2 font-mono text-sm font-semibold tabular-nums text-[#14181A] dark:text-[#F5F0E6]">
                    {getProductPriceSummary(quickViewProduct).headline}
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-[#4B463D] dark:text-[#B5AFA4]">
                    {quickViewProduct.description}
                  </p>
                </div>
                <div className="flex flex-col gap-2">
                  {!getProductPriceSummary(quickViewProduct).isQuotable && (
                    <button
                      type="button"
                      onClick={async () => {
                        await addToCart({
                          itemType: 'custom_product',
                          refId: quickViewProduct.id,
                          quantity: quickViewProduct.min_quantity || 1,
                        });
                        setQuickViewProduct(null);
                      }}
                      className="royal-cta-primary rounded-md bg-[#121719] dark:bg-[#D4AF37] px-4 py-2.5 text-xs font-semibold text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
                    >
                      Add to Studio Cart
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const target = `/products/${quickViewProduct.slug}`;
                      setQuickViewProduct(null);
                      onNavigate(target);
                    }}
                    className="rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/25 px-4 py-2.5 text-xs font-medium text-[#14181A] dark:text-[#F5F0E6] hover:border-[#D4AF37] cursor-pointer"
                  >
                    Open Full Customizer
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
