import { Component, Suspense, lazy, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { CustomerPublic } from './components/CustomerAuthFields.tsx';
import { GlobalSearchModal } from './components/GlobalSearchModal.tsx';
import { Layout } from './components/Layout.tsx';
import { MiniCartDrawer } from './components/MiniCartDrawer.tsx';
import { RoyalCornerFlourishes } from './components/RoyalOrnament.tsx';
import { SeoManager } from './components/SeoManager.tsx';
import { apiFetch, setAdminBearerToken } from './lib/api.ts';
import { CartWishlistProvider } from './lib/cartContext.tsx';
import { ThemeProvider } from './lib/theme.tsx';
import { AboutUsPage } from './pages/AboutUsPage.tsx';
import { BOOK_CATEGORY_SPECS, BookCategorySeoPage } from './pages/BookCategorySeoPage.tsx';
import { CartPage } from './pages/CartPage.tsx';
import { CheckoutPage } from './pages/CheckoutPage.tsx';
import { CompareProductsPage } from './pages/CompareProductsPage.tsx';
import { ContactUsPage } from './pages/ContactUsPage.tsx';
import { CustomerDashboardPage } from './pages/CustomerDashboardPage.tsx';
import { DesignFinderBriefPage } from './pages/DesignFinderBriefPage.tsx';
import { GiftStorePage } from './pages/GiftStorePage.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { InvitationDetailPage } from './pages/InvitationDetailPage.tsx';
import { InvitationsStudioPage } from './pages/InvitationsStudioPage.tsx';
import { PolicyPage } from './pages/PolicyPage.tsx';
import { PortfolioPage } from './pages/PortfolioPage.tsx';
import { ProductDetailPage } from './pages/ProductDetailPage.tsx';
import { ProductsCatalogPage } from './pages/ProductsCatalogPage.tsx';
import { ServiceDetailPage } from './pages/ServiceDetailPage.tsx';
import { ServicesCatalogPage } from './pages/ServicesCatalogPage.tsx';
import { WishlistPage } from './pages/WishlistPage.tsx';
import type {
  AboutSettings,
  AnnouncementSettings,
  BlogPost,
  CmsPage,
  ContactSettings,
  CustomProduct,
  FaqItem,
  HomepageSettings,
  InvitationCategory,
  InvitationDesign,
  NavigationSettings,
  PoliciesSettings,
  PortfolioItem,
  ProductCategory,
  SeoRedirect,
  SeoSettings,
  Service,
  ServiceCategory,
  SiteContentSettings,
  SocialGalleryItem,
  SocialLink,
  StudioGalleryItem,
  StudioTeamMember,
  TestimonialItem,
  ThemeSettings,
  WhatsappSettings,
} from './shared/types.ts';

const AdminDashboardPage = lazy(() =>
  import('./pages/AdminDashboardPage.tsx').then((m) => ({ default: m.AdminDashboardPage }))
);
const AdminLoginPage = lazy(() =>
  import('./pages/AdminLoginPage.tsx').then((m) => ({ default: m.AdminLoginPage }))
);
const BlogPage = lazy(() =>
  import('./pages/BlogPage.tsx').then((m) => ({ default: m.BlogPage }))
);
const CustomCmsPage = lazy(() =>
  import('./pages/CustomCmsPage.tsx').then((m) => ({ default: m.CustomCmsPage }))
);
const OCRStudioPage = lazy(() =>
  import('./pages/OCRStudioPage.tsx').then((m) => ({ default: m.OCRStudioPage }))
);
const PromptStorePage = lazy(() =>
  import('./pages/prompts/PromptStorePage.tsx').then((m) => ({ default: m.PromptStorePage }))
);
const PromptDetailPage = lazy(() =>
  import('./pages/prompts/PromptDetailPage.tsx').then((m) => ({ default: m.PromptDetailPage }))
);
const PromptCombosPage = lazy(() =>
  import('./pages/prompts/PromptCombosPage.tsx').then((m) => ({ default: m.PromptCombosPage }))
);
const PromptBuilderPage = lazy(() =>
  import('./pages/prompts/PromptBuilderPage.tsx').then((m) => ({ default: m.PromptBuilderPage }))
);
const PromptLibraryPage = lazy(() =>
  import('./pages/prompts/PromptLibraryPage.tsx').then((m) => ({ default: m.PromptLibraryPage }))
);
const PromptLoginPage = lazy(() =>
  import('./pages/prompts/PromptAccountPages.tsx').then((m) => ({ default: m.PromptLoginPage }))
);
const PromptOrdersPage = lazy(() =>
  import('./pages/prompts/PromptAccountPages.tsx').then((m) => ({ default: m.PromptOrdersPage }))
);
const PromptProfilePage = lazy(() =>
  import('./pages/prompts/PromptAccountPages.tsx').then((m) => ({ default: m.PromptProfilePage }))
);
const PromptFaqPage = lazy(() =>
  import('./pages/prompts/PromptAccountPages.tsx').then((m) => ({ default: m.PromptFaqPage }))
);

class AppErrorBoundary extends Component<
  { children: ReactNode; onNavigateHome: () => void },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: ReactNode; onNavigateHome: () => void }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Unexpected rendering error.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-20">
          <div className="mx-auto max-w-xl rounded-xl border border-[#D4AF37]/30 bg-white/95 dark:bg-[#121719] p-8 space-y-4">
            <p className="text-xs font-semibold text-[#8E6822] dark:text-[#D4AF37]">Studio Recovery</p>
            <h1 className="font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
              Unable to Display This View
            </h1>
            <p className="text-xs text-[#4B463D] dark:text-[#B5AFA4]">{this.state.message}</p>
            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false, message: '' });
                  this.props.onNavigateHome();
                }}
                className="rounded-md bg-[#121719] dark:bg-[#D4AF37] px-4 py-2 text-xs font-semibold text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
              >
                Return Home
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/25 px-4 py-2 text-xs font-medium cursor-pointer"
              >
                Reload Studio
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const DEFAULT_CONTENT: SiteContentSettings = {
  studioName: 'Gurucraftpro',
  parentBrand: 'BookCraft Studio',
  tagline: 'Every Great Story Deserves a Beautiful Cover.',
  logoUrl: '/assets/aistudio/Selected_photo_260393ef.jfif',
  faviconUrl: '/assets/aistudio/Selected_photo_260393ef.jfif',
  heroEyebrow: 'Gurucraftpro · Creative Design Studio',
  heroHeadline: 'Bespoke book covers, custom editions, and royal stationery crafted to endure.',
  heroSubheadline:
    'From flagship publishing covers and author branding kits to personalized notebooks and bespoke invitations—architected with live pricing and tracked production.',
  studioAbout:
    'Gurucraftpro (with BookCraft Studio) operates as an international creative design house serving authors, publishing imprints, private celebrations, and luxury brands.',
  contactEmail: 'studio@gurucraftpro.com',
  contactPhone: '+1 (555) 014-8820',
  studioLocation: 'Editorial & Print Production Desk',
  footerNote: 'Gurucraftpro · Creative Publishing & Design Enterprise',
  announcementBanner: '',
  announcementEnabled: false,
};

const DEFAULT_SEO: SeoSettings = {
  siteTitle: 'Gurucraftpro — Creative Design & Custom Studio',
  metaDescription:
    'Luxury book cover design, author branding, custom-made stationery products, and bespoke invitation suites by Gurucraftpro & BookCraft Studio.',
  keywords:
    'Gurucraftpro, book cover design, author branding, custom notebooks, wedding invitations, digital invitations, BookCraft Studio',
  ogTitle: 'Gurucraftpro',
  ogDescription:
    'Every Great Story Deserves a Beautiful Cover. Editorial book covers, custom products, and invitation suites by Gurucraftpro.',
  robotsIndex: true,
};

const DEFAULT_WHATSAPP: WhatsappSettings = {
  enabled: true,
  phoneNumber: '+15550148820',
  availabilityText: 'Mon–Sat · 9:30 AM – 7:00 PM',
  position: 'bottom-right',
  defaultMessage:
    'Hello Gurucraftpro, I would like to discuss a custom design commission.',
  serviceMessageTemplate:
    'Hello Gurucraftpro, I am interested in the {{title}} service. Could you share timelines and guidance?',
  productMessageTemplate:
    'Hello Gurucraftpro, I would like to customize and order {{title}}.',
  invitationMessageTemplate:
    'Hello Gurucraftpro, I would like to commission the {{title}} invitation suite.',
  trackInquiries: true,
};

const DEFAULT_THEME: ThemeSettings = {
  defaultTheme: 'dark',
  allowUserToggle: true,
};

const DEFAULT_ANNOUNCEMENT: AnnouncementSettings = {
  enabled: false,
  text: '',
  linkPath: '/services',
  linkLabel: 'Explore',
  startAt: '',
  endAt: '',
};

const DEFAULT_HOMEPAGE: HomepageSettings = {
  showCreativeWorld: true,
  showSignatureServices: true,
  showFeaturedCreations: true,
  showFeaturedProducts: true,
  showWorkflowSection: true,
  showTestimonials: true,
  showNewsletterCta: true,
  heroHeadlineOverride: 'Where Creative Ideas Become Beautiful Designs.',
  heroSubheadlineOverride:
    'Discover thoughtfully crafted book covers, personalized invitations and premium creative designs — made to bring your ideas to life.',
};

const DEFAULT_ABOUT: AboutSettings = {
  heroHeadline: 'Where Stories, Craft & Luxury Identity Converge.',
  heroSubheadline:
    'BookCraft Studio by GurucraftPro brings editorial typography, print engineering, and custom invitation artistry together for authors, imprints, and milestone celebrations.',
  storyTitle: 'Built for Authors, Publishers & Milestone Creators',
  storyBody:
    'BookCraft Studio was founded under GurucraftPro to replace generic templates with thoughtful, publishing-grade creative direction.\n\nEvery book jacket, personalized notebook, foil-stamped stationery box, and bespoke invitation suite begins with an understanding of paper grain, typography proportions, and emotional storytelling.',
  principles: [
    { title: 'Editorial Precision', description: 'Balanced typographic hierarchy crafted for both digital shelves and tactile print runs.' },
    { title: 'Transparent Pricing', description: 'Live itemised calculators paired with genuine studio quotations whenever custom work is required.' },
    { title: 'Tracked Craftsmanship', description: 'Every commission carries a unique Order ID, file review desk, and status timeline.' },
    { title: 'Built to Endure', description: 'From KDP-compliant spine mathematics to archival paper finishes, details are never improvised.' },
  ],
  differentiatorsTitle: 'Why BookCraft Studio',
  differentiators: [
    'Direct publishing-house art direction rather than automated template swaps',
    'Integrated e-commerce configurator, quotation engine, and customer portal',
    'Unified digital + print workflows covering book covers, invitations, and custom merchandise',
    'Dedicated revision milestones and print-ready master asset archiving',
  ],
  promiseHeadline: 'Every Great Story Deserves a Beautiful Cover.',
  promiseCtaLabel: 'Start Your Custom Design',
};

const DEFAULT_CONTACT: ContactSettings = {
  businessName: 'Gurucraftpro · BookCraft Studio',
  address: '',
  cityCountry: '',
  phone: '+1 (555) 014-8820',
  whatsapp: '+15550148820',
  email: 'studio@gurucraftpro.com',
  businessHours: 'Mon–Sat · 9:30 AM – 7:00 PM',
  lat: null,
  lng: null,
  zoom: 14,
  mapEnabled: true,
  directionsLabel: 'Open in Google Maps',
};

const DEFAULT_POLICIES: PoliciesSettings = {
  privacyPolicy: 'Client manuscripts, reference uploads, and account records are handled strictly for studio project fulfillment.',
  termsConditions: 'Custom commissions commence upon brief review and applicable deposit or order confirmation.',
  refundCancellation: 'Eligible cancellation requests before production begins are handled per milestone terms.',
  shippingDelivery: 'Digital suites are delivered via the Customer Order Portal; custom printed editions follow tracked dispatch.',
};

interface AdminIdentity {
  id: number;
  email: string;
  full_name: string;
  role: string;
}

export default function App() {
  const [currentPath, setCurrentPath] = useState<string>(
    () => `${window.location.pathname || '/'}${window.location.search || ''}`
  );
  const routePath = useMemo(() => currentPath.split('?')[0] || '/', [currentPath]);
  const isPreviewMode = useMemo(() => {
    const qs = currentPath.split('?')[1] || '';
    return new URLSearchParams(qs).get('preview') === '1';
  }, [currentPath]);

  const [loading, setLoading] = useState(true);

  const [siteContent, setSiteContent] = useState<SiteContentSettings>(DEFAULT_CONTENT);
  const [seo, setSeo] = useState<SeoSettings>(DEFAULT_SEO);
  const [whatsappSettings, setWhatsappSettings] = useState<WhatsappSettings>(DEFAULT_WHATSAPP);
  const [themeSettings, setThemeSettings] = useState<ThemeSettings>(DEFAULT_THEME);
  const [navigationSettings, setNavigationSettings] = useState<NavigationSettings | undefined>(
    undefined
  );

  const [serviceCategories, setServiceCategories] = useState<ServiceCategory[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [productCategories, setProductCategories] = useState<ProductCategory[]>([]);
  const [products, setProducts] = useState<CustomProduct[]>([]);
  const [invitationCategories, setInvitationCategories] = useState<InvitationCategory[]>([]);
  const [invitations, setInvitations] = useState<InvitationDesign[]>([]);
  const [portfolio, setPortfolio] = useState<PortfolioItem[]>([]);
  const [socialLinks, setSocialLinks] = useState<SocialLink[]>([]);
  const [socialGallery, setSocialGallery] = useState<SocialGalleryItem[]>([]);
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [seoRedirects, setSeoRedirects] = useState<SeoRedirect[]>([]);

  const [announcementSettings, setAnnouncementSettings] =
    useState<AnnouncementSettings>(DEFAULT_ANNOUNCEMENT);
  const [homepageSettings, setHomepageSettings] = useState<HomepageSettings>(DEFAULT_HOMEPAGE);
  const [aboutSettings, setAboutSettings] = useState<AboutSettings>(DEFAULT_ABOUT);
  const [contactSettings, setContactSettings] = useState<ContactSettings>(DEFAULT_CONTACT);
  const [policiesSettings, setPoliciesSettings] = useState<PoliciesSettings>(DEFAULT_POLICIES);
  const [testimonials, setTestimonials] = useState<TestimonialItem[]>([]);
  const [studioGallery, setStudioGallery] = useState<StudioGalleryItem[]>([]);
  const [teamMembers, setTeamMembers] = useState<StudioTeamMember[]>([]);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);
  const [dismissedQuotaBanner, setDismissedQuotaBanner] = useState(false);

  const [customer, setCustomer] = useState<CustomerPublic | null>(null);
  const [adminUser, setAdminUser] = useState<AdminIdentity | null>(null);

  const [activeService, setActiveService] = useState<Service | null>(null);
  const [activeProduct, setActiveProduct] = useState<CustomProduct | null>(null);
  const [activeInvitation, setActiveInvitation] = useState<InvitationDesign | null>(null);
  const [activeBlogPost, setActiveBlogPost] = useState<BlogPost | null>(null);
  const [activeCmsPage, setActiveCmsPage] = useState<CmsPage | null>(null);

  useEffect(() => {
    const onQuota = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  const navigate = useCallback((path: string) => {
    const clean = path.startsWith('/') ? path : `/${path}`;
    const currentFull = `${window.location.pathname}${window.location.search}`;
    if (clean !== currentFull) {
      window.history.pushState({}, '', clean);
    }
    setCurrentPath(clean);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setCurrentPath(`${window.location.pathname || '/'}${window.location.search || ''}`);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Clear detail-specific context when leaving detail pages
  useEffect(() => {
    if (!routePath.startsWith('/services/')) setActiveService(null);
    if (!routePath.startsWith('/products/')) setActiveProduct(null);
    if (
      !routePath.startsWith('/invitations/') ||
      routePath.startsWith('/invitations/category/')
    ) {
      setActiveInvitation(null);
    }
    if (!routePath.startsWith('/blog/')) setActiveBlogPost(null);
    if (!routePath.startsWith('/p/')) setActiveCmsPage(null);
  }, [routePath]);

  // Client-side SEO redirect matching
  useEffect(() => {
    if (seoRedirects.length === 0) return;
    const match = seoRedirects.find((r) => r.from_path === routePath);
    if (match && match.to_path && match.to_path !== routePath) {
      if (match.to_path.startsWith('http')) {
        window.location.replace(match.to_path);
      } else {
        window.history.replaceState({}, '', match.to_path);
        setCurrentPath(match.to_path);
      }
    }
  }, [routePath, seoRedirects]);

  const loadPublicCatalogAndSession = useCallback(async () => {
    try {
      const unwrap = <T,>(res: PromiseSettledResult<T>): T | null =>
        res.status === 'fulfilled' ? res.value : null;

      const settled = await Promise.allSettled([
        apiFetch<{
          siteContent: SiteContentSettings;
          seo: SeoSettings;
          whatsappSettings?: WhatsappSettings;
          themeSettings?: ThemeSettings;
        }>('/api/site-settings'),
        apiFetch<{ categories: ServiceCategory[] }>('/api/service-categories'),
        apiFetch<{ services: Service[] }>('/api/services'),
        apiFetch<{ categories: ProductCategory[] }>('/api/product-categories'),
        apiFetch<{ products: CustomProduct[] }>('/api/products'),
        apiFetch<{ categories: InvitationCategory[] }>('/api/invitation-categories'),
        apiFetch<{ invitations: InvitationDesign[] }>('/api/invitations'),
        apiFetch<{ items: PortfolioItem[] }>('/api/portfolio'),
        apiFetch<{ links: SocialLink[] }>('/api/social-links'),
        apiFetch<{ items: SocialGalleryItem[] }>('/api/social-gallery'),
        apiFetch<{ faqs: FaqItem[] }>('/api/faqs'),
        apiFetch<{ redirects: SeoRedirect[] }>('/api/seo-redirects'),
        apiFetch<{ customer: CustomerPublic | null }>('/api/customer/me'),
        apiFetch<{ authenticated: boolean; admin: AdminIdentity | null }>('/api/admin/auth/status'),
        apiFetch<{
          announcementSettings?: AnnouncementSettings;
          homepageSettings?: HomepageSettings;
          aboutSettings?: AboutSettings;
          contactSettings?: ContactSettings;
          policiesSettings?: PoliciesSettings;
        }>('/api/marketplace-config'),
        apiFetch<{ testimonials: TestimonialItem[] }>('/api/testimonials'),
        apiFetch<{ items: StudioGalleryItem[] }>('/api/studio-gallery'),
        apiFetch<{ members: StudioTeamMember[] }>('/api/team-members'),
        apiFetch<{ navigation?: NavigationSettings }>('/api/navigation'),
      ]);

      const settingsRes = unwrap(settled[0]);
      const scRes = unwrap(settled[1]);
      const svcRes = unwrap(settled[2]);
      const pcRes = unwrap(settled[3]);
      const prodRes = unwrap(settled[4]);
      const icRes = unwrap(settled[5]);
      const invRes = unwrap(settled[6]);
      const portRes = unwrap(settled[7]);
      const socialLinksRes = unwrap(settled[8]);
      const socialGalleryRes = unwrap(settled[9]);
      const faqsRes = unwrap(settled[10]);
      const redirectsRes = unwrap(settled[11]);
      const custRes = unwrap(settled[12]);
      const admRes = unwrap(settled[13]);
      const mktCfgRes = unwrap(settled[14]);
      const testiRes = unwrap(settled[15]);
      const sgRes = unwrap(settled[16]);
      const tmRes = unwrap(settled[17]);
      const navRes = unwrap(settled[18]);

      if (settingsRes?.siteContent?.studioName) {
        setSiteContent({ ...DEFAULT_CONTENT, ...settingsRes.siteContent });
      }
      if (settingsRes?.seo?.siteTitle) {
        setSeo({ ...DEFAULT_SEO, ...settingsRes.seo });
      }
      if (settingsRes?.whatsappSettings) {
        setWhatsappSettings({ ...DEFAULT_WHATSAPP, ...settingsRes.whatsappSettings });
      }
      if (settingsRes?.themeSettings) {
        setThemeSettings({ ...DEFAULT_THEME, ...settingsRes.themeSettings });
      }

      if (scRes) setServiceCategories(scRes.categories || []);
      if (svcRes) setServices(svcRes.services || []);
      if (pcRes) setProductCategories(pcRes.categories || []);
      if (prodRes) setProducts(prodRes.products || []);
      if (icRes) setInvitationCategories(icRes.categories || []);
      if (invRes) setInvitations(invRes.invitations || []);
      if (portRes) setPortfolio(portRes.items || []);
      if (socialLinksRes) setSocialLinks(socialLinksRes.links || []);
      if (socialGalleryRes) setSocialGallery(socialGalleryRes.items || []);
      if (faqsRes) setFaqs(faqsRes.faqs || []);
      if (redirectsRes) setSeoRedirects(redirectsRes.redirects || []);
      if (custRes) setCustomer(custRes.customer || null);
      if (admRes) setAdminUser(admRes.authenticated && admRes.admin ? admRes.admin : null);

      if (mktCfgRes?.announcementSettings) {
        setAnnouncementSettings({ ...DEFAULT_ANNOUNCEMENT, ...mktCfgRes.announcementSettings });
      }
      if (mktCfgRes?.homepageSettings) {
        setHomepageSettings({ ...DEFAULT_HOMEPAGE, ...mktCfgRes.homepageSettings });
      }
      if (mktCfgRes?.aboutSettings) {
        setAboutSettings({ ...DEFAULT_ABOUT, ...mktCfgRes.aboutSettings });
      }
      if (mktCfgRes?.contactSettings) {
        setContactSettings({ ...DEFAULT_CONTACT, ...mktCfgRes.contactSettings });
      }
      if (mktCfgRes?.policiesSettings) {
        setPoliciesSettings({ ...DEFAULT_POLICIES, ...mktCfgRes.policiesSettings });
      }
      if (testiRes) setTestimonials(testiRes.testimonials || []);
      if (sgRes) setStudioGallery(sgRes.items || []);
      if (tmRes) setTeamMembers(tmRes.members || []);
      if (navRes?.navigation) {
        setNavigationSettings(navRes.navigation);
      }
    } catch {
      // preserve fallback state on transient errors
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPublicCatalogAndSession();
  }, [loadPublicCatalogAndSession]);

  const handleAdminAuthenticated = useCallback(async () => {
    const res = await apiFetch<{ authenticated: boolean; admin: AdminIdentity | null }>(
      '/api/admin/auth/status'
    );
    if (res.authenticated && res.admin) {
      setAdminUser(res.admin);
      navigate('/admin');
    }
  }, [navigate]);

  const handleAdminLogout = useCallback(async () => {
    try {
      await apiFetch('/api/admin/auth/logout', { method: 'POST' });
    } finally {
      setAdminBearerToken(null);
      setAdminUser(null);
      navigate('/admin/login');
    }
  }, [navigate]);

  // Compute route-aware SEO & WhatsApp context
  const routeMeta = useMemo(() => {
    const studioSuffix = `${siteContent.studioName || 'Gurucraftpro'} — ${siteContent.parentBrand || 'BookCraft Studio'}`;
    if (routePath === '/' || routePath === '') {
      return {
        pageTitle: seo.siteTitle || studioSuffix,
        pageDescription: seo.metaDescription,
        noindex: false,
        whatsappContext: { type: 'general' as const },
        structuredData: [] as Array<Record<string, unknown>>,
      };
    }

    if (routePath === '/services' || routePath === '/pricing') {
      return {
        pageTitle:
          routePath === '/pricing'
            ? `Transparent Studio Pricing | ${studioSuffix}`
            : `All Services & Pricing | ${studioSuffix}`,
        pageDescription:
          'Editorial pricing catalog for book cover design, author branding kits, book marketing visuals, and custom formatting.',
        noindex: false,
        whatsappContext: { type: 'service' as const, title: 'Gurucraftpro Design Services' },
        structuredData: [
          {
            '@type': 'CollectionPage',
            name: 'Gurucraftpro Services & Pricing',
          },
        ],
      };
    }

    if (routePath.startsWith('/services/')) {
      const structured: Array<Record<string, unknown>> = activeService
        ? [
            {
              '@type': 'Service',
              name: activeService.name,
              description: activeService.short_description,
              provider: {
                '@type': 'Organization',
                name: siteContent.studioName || 'Gurucraftpro',
              },
              ...(activeService.base_price !== null
                ? {
                    offers: {
                      '@type': 'Offer',
                      priceCurrency: activeService.currency || 'USD',
                      price: activeService.base_price,
                    },
                  }
                : {}),
            },
          ]
        : [];
      return {
        pageTitle: activeService ? `${activeService.name} | ${studioSuffix}` : `Service | ${studioSuffix}`,
        pageDescription: activeService?.short_description || seo.metaDescription,
        ogImage: activeService?.preview_image || undefined,
        noindex: false,
        whatsappContext: {
          type: 'service' as const,
          title: activeService?.name || 'Gurucraftpro Service',
        },
        structuredData: structured,
      };
    }

    if (routePath === '/gift-store') {
      return {
        pageTitle: `Gift & Accessories Store | ${studioSuffix}`,
        pageDescription:
          'Shop personalized photo mugs, customized mouse pads, keychains, LED photo frames, 3D crystal night lamps, and custom birthday & anniversary gift combos.',
        noindex: false,
        whatsappContext: { type: 'product' as const, title: 'Gift & Accessories Store' },
        structuredData: [
          {
            '@type': 'CollectionPage',
            name: 'Gurucraftpro Gift & Accessories Store',
          },
        ],
      };
    }

    if (routePath === '/products') {
      return {
        pageTitle: `Custom-Made Products | ${studioSuffix}`,
        pageDescription:
          'Configure custom notebooks, foil diaries, collector bookmarks, author stationery, and branded book merchandise.',
        noindex: false,
        whatsappContext: { type: 'product' as const, title: 'Custom-Made Products' },
        structuredData: [
          {
            '@type': 'CollectionPage',
            name: 'Custom-Made Products Catalog',
          },
        ],
      };
    }

    if (routePath.startsWith('/products/')) {
      const structured: Array<Record<string, unknown>> = activeProduct
        ? [
            {
              '@type': 'Product',
              name: activeProduct.name,
              description: activeProduct.description,
              brand: {
                '@type': 'Brand',
                name: siteContent.studioName || 'Gurucraftpro',
              },
              ...(activeProduct.base_price !== null
                ? {
                    offers: {
                      '@type': 'Offer',
                      priceCurrency: activeProduct.currency || 'USD',
                      price: activeProduct.base_price,
                    },
                  }
                : {}),
            },
          ]
        : [];
      return {
        pageTitle: activeProduct ? `${activeProduct.name} | ${studioSuffix}` : `Custom Product | ${studioSuffix}`,
        pageDescription: activeProduct?.description || seo.metaDescription,
        ogImage: activeProduct?.image_url || undefined,
        noindex: false,
        whatsappContext: {
          type: 'product' as const,
          title: activeProduct?.name || 'Custom Product',
        },
        structuredData: structured,
      };
    }

    if (routePath === '/invitations') {
      return {
        pageTitle: `The Invitation Studio | ${studioSuffix}`,
        pageDescription:
          'Commission luxury wedding suites, digital WhatsApp invitations, milestone announcements, and corporate gala stationery.',
        noindex: false,
        whatsappContext: { type: 'invitation' as const, title: 'Invitation Suite' },
        structuredData: [
          {
            '@type': 'CollectionPage',
            name: 'BookCraft Invitation Studio',
          },
        ],
      };
    }

    if (routePath.startsWith('/invitations/category/')) {
      const catSlug = routePath.slice('/invitations/category/'.length).split('/')[0];
      const cat = invitationCategories.find((c) => c.slug === catSlug);
      return {
        pageTitle: cat?.seo_title || (cat ? `${cat.name} Invitations | ${studioSuffix}` : `Invitations | ${studioSuffix}`),
        pageDescription: cat?.seo_description || cat?.description || seo.metaDescription,
        noindex: false,
        whatsappContext: {
          type: 'invitation' as const,
          title: cat ? `${cat.name} Invitation` : 'Invitation Suite',
        },
        structuredData: [],
      };
    }

    if (routePath.startsWith('/invitations/')) {
      const structured: Array<Record<string, unknown>> = activeInvitation
        ? [
            {
              '@type': 'Product',
              name: activeInvitation.title,
              description: activeInvitation.short_description,
              category: activeInvitation.category_name || 'Invitation Design',
              ...(activeInvitation.base_price !== null
                ? {
                    offers: {
                      '@type': 'Offer',
                      priceCurrency: activeInvitation.currency || 'USD',
                      price: activeInvitation.base_price,
                    },
                  }
                : {}),
            },
          ]
        : [];
      return {
        pageTitle: activeInvitation
          ? activeInvitation.seo_title || `${activeInvitation.title} | ${studioSuffix}`
          : `Invitation Design | ${studioSuffix}`,
        pageDescription:
          activeInvitation?.seo_description || activeInvitation?.short_description || seo.metaDescription,
        pageKeywords: activeInvitation?.focus_keyword || seo.keywords,
        ogImage: activeInvitation?.preview_image || undefined,
        noindex: activeInvitation?.noindex === 1,
        whatsappContext: {
          type: 'invitation' as const,
          title: activeInvitation?.title || 'Invitation Design',
        },
        structuredData: structured,
      };
    }

    if (routePath.startsWith('/book-covers/')) {
      const slug = routePath.slice('/book-covers/'.length).split('/')[0];
      const spec = BOOK_CATEGORY_SPECS[slug];
      return {
        pageTitle: spec?.seoTitle || `Book Cover Design | ${studioSuffix}`,
        pageDescription: spec?.seoDescription || seo.metaDescription,
        noindex: !spec,
        whatsappContext: {
          type: 'service' as const,
          title: spec?.name || 'Book Cover Design',
        },
        structuredData: spec
          ? [
              {
                '@type': 'Service',
                name: spec.name,
                description: spec.seoDescription,
              },
            ]
          : [],
      };
    }

    if (routePath === '/portfolio') {
      return {
        pageTitle: `Craft Archive & Portfolio | ${studioSuffix}`,
        pageDescription:
          'Curated book cover architecture, author branding suites, custom print stationery, and invitation showcases.',
        noindex: false,
        whatsappContext: { type: 'general' as const },
        structuredData: [],
      };
    }

    if (routePath === '/about') {
      return {
        pageTitle: `About Us & Our Craft | ${studioSuffix}`,
        pageDescription: aboutSettings.heroSubheadline || seo.metaDescription,
        noindex: false,
        whatsappContext: { type: 'general' as const },
        structuredData: [{ '@type': 'AboutPage', name: `About ${siteContent.studioName}` }],
      };
    }

    if (routePath === '/contact') {
      return {
        pageTitle: `Contact & Studio Desk | ${studioSuffix}`,
        pageDescription:
          'Reach BookCraft Studio by GurucraftPro for book cover commissions, custom product orders, invitation suites, and order support.',
        noindex: false,
        whatsappContext: { type: 'general' as const },
        structuredData: [{ '@type': 'ContactPage', name: `Contact ${siteContent.studioName}` }],
      };
    }

    if (routePath === '/design-finder') {
      return {
        pageTitle: `Get Custom Design Brief Builder | ${studioSuffix}`,
        pageDescription:
          'Find the ideal BookCraft Studio service, custom product, or invitation suite and compose a guided creative brief.',
        noindex: false,
        whatsappContext: { type: 'general' as const },
        structuredData: [],
      };
    }

    if (
      routePath === '/ocr' ||
      routePath === '/batch-ocr' ||
      routePath === '/pixel-batch-studio'
    ) {
      return {
        pageTitle: `Pixel Batch Studio · Hindi + English OCR | ${studioSuffix}`,
        pageDescription:
          'Client-side Hindi + English dual-language OCR, editable Unicode text converter, and batch ZIP/DOCX export for up to 50 images.',
        noindex: false,
        whatsappContext: { type: 'general' as const },
        structuredData: [],
      };
    }

    if (routePath.startsWith('/prompts') || routePath === '/faq') {
      const promptTitles: Record<string, string> = {
        '/prompts': 'GuruPrompt AI · AI Prompt Store',
        '/prompts/free': 'Free AI Prompts Vault',
        '/prompts/premium': 'Premium AI Prompts',
        '/prompts/combos': '₹99 AI Prompt Combo Packs',
        '/prompts/builder': 'AI Prompt Builder Workbench',
        '/prompts/library': 'My Prompt Library & Updates',
        '/prompts/orders': 'My Prompt Orders & Receipts',
        '/prompts/login': 'Creator Login & Register',
        '/prompts/profile': 'Creator Profile',
        '/prompts/faq': 'GuruPrompt AI Marketplace FAQ',
        '/faq': 'Frequently Asked Questions',
      };
      return {
        pageTitle: `${promptTitles[routePath] || 'GuruPrompt AI Prompt Details'} | ${studioSuffix}`,
        pageDescription:
          'Production AI prompts for ChatGPT, Google Gemini, Claude, Midjourney, Sora, Veo, and Adobe Firefly, plus ₹99 combo packs.',
        noindex: ['/prompts/library', '/prompts/orders', '/prompts/profile', '/prompts/login'].includes(routePath),
        whatsappContext: { type: 'general' as const },
        structuredData: [],
      };
    }

    if (routePath.startsWith('/policies/')) {
      return {
        pageTitle: `Studio Policies | ${studioSuffix}`,
        pageDescription: 'Privacy, terms, refund, and delivery policies for BookCraft Studio by GurucraftPro.',
        noindex: false,
        whatsappContext: { type: 'general' as const },
        structuredData: [],
      };
    }

    if (routePath === '/blog') {
      return {
        pageTitle: `Studio Journal & Publishing Notes | ${studioSuffix}`,
        pageDescription:
          'Editorial essays on book cover typography, print finishing, and publishing architecture by Gurucraftpro.',
        noindex: false,
        whatsappContext: { type: 'general' as const },
        structuredData: [],
      };
    }

    if (routePath.startsWith('/blog/')) {
      return {
        pageTitle: activeBlogPost
          ? activeBlogPost.seo_title || `${activeBlogPost.title} | ${studioSuffix}`
          : `Studio Journal Article | ${studioSuffix}`,
        pageDescription:
          activeBlogPost?.seo_description || activeBlogPost?.excerpt || seo.metaDescription,
        pageKeywords: activeBlogPost?.focus_keyword || seo.keywords,
        ogImage: activeBlogPost?.cover_image || undefined,
        noindex: activeBlogPost?.noindex === 1 || isPreviewMode,
        whatsappContext: { type: 'general' as const },
        structuredData: [],
      };
    }

    if (routePath.startsWith('/p/')) {
      return {
        pageTitle: activeCmsPage
          ? activeCmsPage.seo_title || `${activeCmsPage.title} | ${studioSuffix}`
          : `Studio Page | ${studioSuffix}`,
        pageDescription:
          activeCmsPage?.seo_description || activeCmsPage?.summary || seo.metaDescription,
        ogImage: activeCmsPage?.hero_image || undefined,
        noindex: activeCmsPage?.noindex === 1 || isPreviewMode,
        whatsappContext: { type: 'general' as const },
        structuredData: [],
      };
    }

    if (
      routePath === '/cart' ||
      routePath === '/checkout' ||
      routePath === '/wishlist' ||
      routePath === '/compare' ||
      routePath === '/dashboard'
    ) {
      const titles: Record<string, string> = {
        '/cart': 'Shopping Cart',
        '/checkout': 'Secure Checkout',
        '/wishlist': 'Saved Wishlist',
        '/compare': 'Compare Custom Products',
        '/dashboard': 'Customer Order Portal',
      };
      return {
        pageTitle: `${titles[routePath] || 'Customer Portal'} | ${studioSuffix}`,
        pageDescription:
          'Manage your BookCraft Studio cart, saved favourites, custom orders, quotations, and final artwork deliverables.',
        noindex: true,
        whatsappContext: { type: 'general' as const },
        structuredData: [],
      };
    }

    if (routePath === '/admin' || routePath === '/admin/login') {
      return {
        pageTitle: `Studio Admin Control Center | ${studioSuffix}`,
        pageDescription: 'Internal studio management console.',
        noindex: true,
        whatsappContext: { type: 'general' as const },
        structuredData: [],
      };
    }

    return {
      pageTitle: `Page Not Found | ${studioSuffix}`,
      pageDescription: seo.metaDescription,
      noindex: true,
      whatsappContext: { type: 'general' as const },
      structuredData: [],
    };
  }, [
    routePath,
    isPreviewMode,
    siteContent,
    seo,
    activeService,
    activeProduct,
    activeInvitation,
    activeBlogPost,
    activeCmsPage,
    invitationCategories,
    aboutSettings.heroSubheadline,
  ]);

  const renderPage = () => {
    if (loading && services.length === 0) {
      return (
        <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-24 text-sm text-[#4B463D] dark:text-[#B5AFA4]">
          Preparing Gurucraftpro Studio...
        </div>
      );
    }

    if (routePath === '/' || routePath === '') {
      return (
        <HomePage
          siteContent={siteContent}
          homepageSettings={homepageSettings}
          services={services}
          products={products}
          invitations={invitations}
          portfolio={portfolio}
          socialGallery={socialGallery}
          testimonials={testimonials}
          faqs={faqs}
          onNavigate={navigate}
        />
      );
    }

    if (routePath === '/services' || routePath === '/pricing') {
      return (
        <ServicesCatalogPage
          categories={serviceCategories}
          services={services}
          productCategories={productCategories}
          products={products}
          invitationCategories={invitationCategories}
          invitations={invitations}
          portfolio={portfolio}
          onNavigate={navigate}
        />
      );
    }

    if (routePath.startsWith('/services/')) {
      const slug = routePath.slice('/services/'.length).split('/')[0];
      return (
        <ServiceDetailPage
          slug={slug}
          customer={customer}
          whatsappSettings={whatsappSettings}
          studioName={siteContent.studioName}
          onCustomerChange={setCustomer}
          onNavigate={navigate}
          onLoadedService={setActiveService}
        />
      );
    }

    if (routePath === '/gift-store') {
      return (
        <GiftStorePage
          categories={productCategories}
          products={products}
          onNavigate={navigate}
        />
      );
    }

    if (routePath === '/products') {
      return (
        <ProductsCatalogPage
          categories={productCategories}
          products={products}
          onNavigate={navigate}
        />
      );
    }

    if (routePath.startsWith('/products/')) {
      const slug = routePath.slice('/products/'.length).split('/')[0];
      return (
        <ProductDetailPage
          slug={slug}
          customer={customer}
          whatsappSettings={whatsappSettings}
          studioName={siteContent.studioName}
          onCustomerChange={setCustomer}
          onNavigate={navigate}
          onLoadedProduct={setActiveProduct}
        />
      );
    }

    if (routePath === '/invitations') {
      return (
        <InvitationsStudioPage
          key="all"
          categories={invitationCategories}
          invitations={invitations}
          initialCategorySlug="all"
          onNavigate={navigate}
        />
      );
    }

    if (routePath.startsWith('/invitations/category/')) {
      const catSlug = routePath.slice('/invitations/category/'.length).split('/')[0] || 'all';
      return (
        <InvitationsStudioPage
          key={catSlug}
          categories={invitationCategories}
          invitations={invitations}
          initialCategorySlug={catSlug}
          onNavigate={navigate}
        />
      );
    }

    if (routePath.startsWith('/invitations/')) {
      const slug = routePath.slice('/invitations/'.length).split('/')[0];
      return (
        <InvitationDetailPage
          slug={slug}
          customer={customer}
          onCustomerChange={setCustomer}
          whatsappSettings={whatsappSettings}
          studioName={siteContent.studioName}
          onNavigate={navigate}
          onLoadedTitle={setActiveInvitation}
        />
      );
    }

    if (routePath.startsWith('/book-covers/')) {
      const slug = routePath.slice('/book-covers/'.length).split('/')[0];
      return (
        <BookCategorySeoPage
          slug={slug}
          services={services}
          portfolio={portfolio}
          onNavigate={navigate}
        />
      );
    }

    if (routePath === '/portfolio') {
      return <PortfolioPage items={portfolio} onNavigate={navigate} />;
    }

    if (routePath === '/about') {
      return (
        <AboutUsPage
          aboutSettings={aboutSettings}
          studioGallery={studioGallery}
          teamMembers={teamMembers}
          onNavigate={navigate}
        />
      );
    }

    if (routePath === '/contact') {
      return (
        <ContactUsPage
          contactSettings={contactSettings}
          whatsappSettings={whatsappSettings}
          studioLocation={siteContent.studioLocation}
          isAdmin={Boolean(adminUser)}
          onNavigate={navigate}
        />
      );
    }

    if (routePath === '/cart') {
      return <CartPage onNavigate={navigate} />;
    }

    if (routePath === '/checkout') {
      return (
        <CheckoutPage
          customer={customer}
          studioName={siteContent.studioName}
          onCustomerChange={setCustomer}
          onNavigate={navigate}
        />
      );
    }

    if (routePath === '/wishlist') {
      return (
        <WishlistPage
          services={services}
          products={products}
          invitations={invitations}
          isAuthenticated={Boolean(customer)}
          onNavigate={navigate}
        />
      );
    }

    if (routePath === '/compare') {
      return <CompareProductsPage products={products} onNavigate={navigate} />;
    }

    if (routePath === '/design-finder') {
      return (
        <DesignFinderBriefPage
          services={services}
          products={products}
          invitations={invitations}
          onNavigate={navigate}
        />
      );
    }

    if (
      routePath === '/ocr' ||
      routePath === '/batch-ocr' ||
      routePath === '/pixel-batch-studio'
    ) {
      return <OCRStudioPage />;
    }

    if (routePath === '/prompts') {
      return (
        <PromptStorePage
          mode="all"
          currentPath={routePath}
          customer={customer}
          studioName={siteContent.studioName}
          onCustomerChange={setCustomer}
          onNavigate={navigate}
        />
      );
    }

    if (routePath === '/prompts/free') {
      return (
        <PromptStorePage
          mode="free"
          currentPath={routePath}
          customer={customer}
          studioName={siteContent.studioName}
          onCustomerChange={setCustomer}
          onNavigate={navigate}
        />
      );
    }

    if (routePath === '/prompts/premium') {
      return (
        <PromptStorePage
          mode="premium"
          currentPath={routePath}
          customer={customer}
          studioName={siteContent.studioName}
          onCustomerChange={setCustomer}
          onNavigate={navigate}
        />
      );
    }

    if (routePath === '/prompts/combos') {
      return (
        <PromptCombosPage
          currentPath={routePath}
          customer={customer}
          studioName={siteContent.studioName}
          onCustomerChange={setCustomer}
          onNavigate={navigate}
        />
      );
    }

    if (routePath === '/prompts/builder') {
      return (
        <PromptBuilderPage
          currentPath={routePath}
          customer={customer}
          onNavigate={navigate}
        />
      );
    }

    if (routePath === '/prompts/library') {
      return (
        <PromptLibraryPage
          currentPath={routePath}
          customer={customer}
          onNavigate={navigate}
        />
      );
    }

    if (routePath === '/prompts/orders') {
      return (
        <PromptOrdersPage
          currentPath={routePath}
          customer={customer}
          onNavigate={navigate}
        />
      );
    }

    if (routePath === '/prompts/login') {
      return (
        <PromptLoginPage
          currentPath={routePath}
          customer={customer}
          onCustomerChange={setCustomer}
          onNavigate={navigate}
        />
      );
    }

    if (routePath === '/prompts/profile') {
      return (
        <PromptProfilePage
          currentPath={routePath}
          customer={customer}
          onCustomerChange={setCustomer}
          onNavigate={navigate}
        />
      );
    }

    if (routePath === '/prompts/faq' || routePath === '/faq') {
      return (
        <PromptFaqPage
          currentPath={routePath}
          customer={customer}
          onNavigate={navigate}
        />
      );
    }

    if (routePath.startsWith('/prompts/')) {
      const promptSlug = routePath.slice('/prompts/'.length).split('/')[0];
      return (
        <PromptDetailPage
          slug={promptSlug}
          currentPath={routePath}
          customer={customer}
          studioName={siteContent.studioName}
          onCustomerChange={setCustomer}
          onNavigate={navigate}
        />
      );
    }

    if (routePath.startsWith('/policies/')) {
      const policyType = routePath.slice('/policies/'.length).split('/')[0] || 'terms';
      return (
        <PolicyPage
          policyType={policyType}
          policiesSettings={policiesSettings}
          onNavigate={navigate}
        />
      );
    }

    if (routePath === '/dashboard') {
      return (
        <CustomerDashboardPage
          customer={customer}
          studioName={siteContent.studioName}
          onCustomerChange={setCustomer}
          onNavigate={navigate}
        />
      );
    }

    if (routePath === '/blog') {
      return (
        <BlogPage
          onNavigate={navigate}
          onLoadedPost={setActiveBlogPost}
        />
      );
    }

    if (routePath.startsWith('/blog/')) {
      const blogSlug = routePath.slice('/blog/'.length).split('/')[0];
      return (
        <BlogPage
          slug={blogSlug}
          preview={isPreviewMode}
          onNavigate={navigate}
          onLoadedPost={setActiveBlogPost}
        />
      );
    }

    if (routePath.startsWith('/p/')) {
      const pageSlug = routePath.slice('/p/'.length).split('/')[0];
      return (
        <CustomCmsPage
          slug={pageSlug}
          preview={isPreviewMode}
          onNavigate={navigate}
          onLoadedPage={setActiveCmsPage}
        />
      );
    }

    if (routePath === '/admin/login') {
      return (
        <AdminLoginPage
          onAuthenticated={handleAdminAuthenticated}
          onNavigate={navigate}
        />
      );
    }

    if (routePath === '/admin') {
      if (!adminUser) {
        return (
          <AdminLoginPage
            onAuthenticated={handleAdminAuthenticated}
            onNavigate={navigate}
          />
        );
      }
      return (
        <AdminDashboardPage
          adminUser={adminUser}
          siteContent={siteContent}
          seo={seo}
          whatsappSettings={whatsappSettings}
          themeSettings={themeSettings}
          onLogout={handleAdminLogout}
          onGlobalRefresh={loadPublicCatalogAndSession}
          onNavigate={navigate}
        />
      );
    }

    return (
      <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-20">
        <div className="relative mx-auto max-w-3xl rounded-xl border border-[#C89D54]/30 dark:border-[#D4AF37]/25 royal-marble-surface p-8 sm:p-12 space-y-5">
          <RoyalCornerFlourishes subtle />
          <p className="relative text-xs font-semibold text-[#D4AF37]">
            404 · Studio Directory
          </p>
          <h1 className="relative font-display text-4xl font-semibold text-[#F5F0E6]">
            Page Not Found
          </h1>
          <p className="relative text-sm text-[#B5AFA4] leading-relaxed">
            The requested studio page does not exist or has moved to another edition.
          </p>
          <div className="relative flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="royal-cta-primary rounded-lg bg-[#D4AF37] px-5 py-2.5 text-xs font-semibold text-[#0A0D0E] hover:bg-[#E2C05B] cursor-pointer"
            >
              Return Home
            </button>
            <button
              type="button"
              onClick={() => navigate('/services')}
              className="rounded-lg border border-[#D4AF37]/30 px-5 py-2.5 text-xs font-medium text-[#F5F0E6] hover:bg-[#171D20] cursor-pointer"
            >
              Explore Services
            </button>
            <button
              type="button"
              onClick={() => navigate('/blog')}
              className="rounded-lg border border-[#D4AF37]/30 px-5 py-2.5 text-xs font-medium text-[#F5F0E6] hover:bg-[#171D20] cursor-pointer"
            >
              Studio Journal
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <ThemeProvider adminSettings={themeSettings}>
      <CartWishlistProvider customer={customer}>
        <SeoManager
          pageTitle={routeMeta.pageTitle}
          pageDescription={routeMeta.pageDescription}
          pageKeywords={routeMeta.pageKeywords}
          ogImage={routeMeta.ogImage}
          canonicalPath={routePath}
          noindex={routeMeta.noindex}
          seoSettings={seo}
          siteContent={siteContent}
          structuredData={routeMeta.structuredData}
          faqs={faqs}
        />
        {gmpQuotaExceeded && !dismissedQuotaBanner && (
          <div className="sticky top-0 z-[70] flex flex-wrap items-center justify-between gap-3 border-b border-[#D4AF37]/35 bg-[#171D20] px-6 py-2.5 text-xs text-[#F5F0E6]">
            <p>
              The Google Maps Platform free tier usage limit has been reached for this project.{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-[#D4AF37]"
              >
                Learn how to resolve quota limits
              </a>
              .
            </p>
            <button
              type="button"
              onClick={() => setDismissedQuotaBanner(true)}
              className="rounded border border-[#D4AF37]/40 px-2.5 py-1 text-[11px] hover:bg-[#121719] cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}
        <Layout
          currentPath={currentPath}
          onNavigate={navigate}
          siteContent={siteContent}
          announcementSettings={announcementSettings}
          contactSettings={contactSettings}
          navigationSettings={navigationSettings}
          socialLinks={socialLinks}
          whatsappSettings={whatsappSettings}
          whatsappContext={routeMeta.whatsappContext}
          customerEmail={customer?.email || null}
          isAdmin={Boolean(adminUser)}
        >
          <AppErrorBoundary onNavigateHome={() => navigate('/')}>
            <Suspense
              fallback={
                <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-20 text-sm text-[#4B463D] dark:text-[#B5AFA4]">
                  Loading studio view...
                </div>
              }
            >
              {renderPage()}
            </Suspense>
          </AppErrorBoundary>
        </Layout>
        <MiniCartDrawer onNavigate={navigate} />
        <GlobalSearchModal onNavigate={navigate} />
      </CartWishlistProvider>
    </ThemeProvider>
  );
}
