import { useCallback, useEffect, useState } from 'react';
import { LogOut, RefreshCw } from 'lucide-react';
import { AdminCatalogPanels } from '../components/admin/AdminCatalogPanels.tsx';
import { AdminCmsEnterprisePanels } from '../components/admin/AdminCmsEnterprisePanels.tsx';
import { AdminMarketplacePanels } from '../components/admin/AdminMarketplacePanels.tsx';
import { AdminOrdersPanels } from '../components/admin/AdminOrdersPanels.tsx';
import { AdminPromptPanels } from '../components/admin/AdminPromptPanels.tsx';
import { AdminSystemPanels } from '../components/admin/AdminSystemPanels.tsx';
import { AdminUpgradePanels } from '../components/admin/AdminUpgradePanels.tsx';
import { apiFetch } from '../lib/api.ts';
import type {
  AboutSettings,
  AnnouncementSettings,
  BlogPost,
  CmsPage,
  CmsRevision,
  ContactInquiry,
  ContactSettings,
  CustomProduct,
  DatabaseBackup,
  DiscountOffer,
  EmailConfigStatus,
  FaqItem,
  HomepageSettings,
  InvitationCategory,
  InvitationDesign,
  NavigationSettings,
  NewsletterSubscriber,
  Order,
  OverviewTrendPoint,
  PaymentRecord,
  PoliciesSettings,
  PortfolioItem,
  ProductCategory,
  ProductReview,
  RazorpayConfigPublic,
  SecurityAuditLog,
  SeoRedirect,
  SeoSettings,
  Service,
  ServiceCategory,
  SiteContentSettings,
  SocialGalleryItem,
  SocialLink,
  StorePaymentSettings,
  StudioGalleryItem,
  StudioTeamMember,
  TestimonialItem,
  ThemeSettings,
  TrustedDevice,
  WhatsappSettings,
} from '../shared/types.ts';

interface AdminDashboardPageProps {
  adminUser: { id: number; email: string; full_name: string; role: string };
  siteContent: SiteContentSettings;
  seo: SeoSettings;
  whatsappSettings: WhatsappSettings;
  themeSettings: ThemeSettings;
  onLogout: () => Promise<void>;
  onGlobalRefresh: () => Promise<void>;
  onNavigate?: (path: string) => void;
}

const ADMIN_GROUPS = [
  {
    group: 'Commerce & Orders',
    items: [
      { id: 'overview', label: 'Overview & Trends' },
      { id: 'all-orders', label: 'Order Management' },
      { id: 'custom-orders', label: 'Custom Orders' },
      { id: 'cover-orders', label: 'Book Cover & Invitation Orders' },
      { id: 'quotations', label: 'Quotation Management' },
      { id: 'payments', label: 'Razorpay & Payment Records' },
      { id: 'customers', label: 'Customer Management' },
      { id: 'discounts', label: 'Discounts & Offers' },
    ],
  },
  {
    group: 'GuruPrompt AI',
    items: [
      { id: 'prompt-catalog', label: 'Prompts Manager' },
      { id: 'prompt-combos', label: '₹99 Combos & Collections' },
      { id: 'prompt-taxonomy', label: 'Platforms & Categories' },
      { id: 'prompt-commerce', label: 'Prompt Orders, Coupons & Reviews' },
      { id: 'prompt-analytics', label: 'Analytics & Prompt Backups' },
    ],
  },
  {
    group: 'CMS, Blog & Navigation',
    items: [
      { id: 'blog', label: 'Blog & Studio Journal' },
      { id: 'pages-nav', label: 'Pages, Menus & Revisions' },
      { id: 'marketplace-cms', label: 'Announcement & Homepage CMS' },
      { id: 'about-team', label: 'About Us, Gallery & Team' },
      { id: 'testimonials', label: 'Client Testimonials' },
      { id: 'contact-map', label: 'Contact, Location & Inquiries' },
      { id: 'policies-newsletter', label: 'Policies & Newsletter' },
      { id: 'content', label: 'Website Content & Branding' },
    ],
  },
  {
    group: 'Catalog & Studio',
    items: [
      { id: 'services', label: 'Services Management' },
      { id: 'pricing', label: 'Pricing Management' },
      { id: 'products', label: 'Product Management' },
      { id: 'product-options', label: 'Product Customization Options' },
      { id: 'invitations', label: 'Invitation Studio & Categories' },
      { id: 'categories', label: 'Categories Management' },
      { id: 'portfolio', label: 'Portfolio Management' },
      { id: 'social', label: 'Social Media & Gallery' },
    ],
  },
  {
    group: 'Media, Security & Backups',
    items: [
      { id: 'files', label: 'Media Library & Cropper' },
      { id: 'backups', label: 'Database Backups (.db)' },
      { id: 'security', label: 'Security, Passwords & Audit Logs' },
      { id: 'email', label: 'Email Configuration & Logs' },
      { id: 'whatsapp-theme', label: 'WhatsApp & Theme Settings' },
      { id: 'faqs-seo', label: 'FAQs, Redirects & Sitemap' },
      { id: 'seo', label: 'SEO & Analytics' },
    ],
  },
] as const;

const ALL_SECTION_ITEMS = ADMIN_GROUPS.flatMap((g) => [...g.items]);

const DEFAULT_NAV: NavigationSettings = {
  headerLinks: [
    { label: 'Home', path: '/', visible: true },
    { label: 'Service & Price', path: '/services', visible: true },
    { label: 'Gift', path: '/gift-store', visible: true },
    { label: 'AI Prompt', path: '/prompts', visible: true },
    { label: 'Portfolio', path: '/portfolio', visible: true },
    { label: 'Journal & Guides', path: '/blog', visible: true },
    { label: 'Accounts & Order', path: '/dashboard', visible: true },
    { label: 'Save List', path: '/wishlist', visible: true },
    { label: 'About Us', path: '/about', visible: true },
    { label: 'Contact', path: '/contact', visible: true },
  ],
  headerCtaLabel: 'Get Custom Design',
  headerCtaPath: '/design-finder',
  footerLinks: [
    { label: 'About Us', path: '/about', visible: true },
    { label: 'Services & Pricing', path: '/services', visible: true },
    { label: 'Gift Store', path: '/gift-store', visible: true },
    { label: 'Custom Products', path: '/products', visible: true },
    { label: 'Invitation Studio', path: '/invitations', visible: true },
    { label: 'Portfolio Archive', path: '/portfolio', visible: true },
    { label: 'Journal & Blog', path: '/blog', visible: true },
    { label: 'OCR Studio', path: '/ocr', visible: true },
    { label: 'AI Prompt Store', path: '/prompts', visible: true },
    { label: 'FAQ & Help', path: '/faq', visible: true },
  ],
  footerNote: '',
};

export function AdminDashboardPage({
  adminUser,
  siteContent,
  seo,
  whatsappSettings,
  themeSettings,
  onLogout,
  onGlobalRefresh,
  onNavigate,
}: AdminDashboardPageProps) {
  const [section, setSection] = useState<string>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [stats, setStats] = useState<any>(null);
  const [revenueTrend, setRevenueTrend] = useState<OverviewTrendPoint[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [serviceCategories, setServiceCategories] = useState<ServiceCategory[]>([]);
  const [productCategories, setProductCategories] = useState<ProductCategory[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [products, setProducts] = useState<CustomProduct[]>([]);
  const [portfolio, setPortfolio] = useState<PortfolioItem[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [files, setFiles] = useState<any[]>([]);
  const [discounts, setDiscounts] = useState<DiscountOffer[]>([]);
  const [emailStatus, setEmailStatus] = useState<EmailConfigStatus | null>(null);
  const [emailLogs, setEmailLogs] = useState<any[]>([]);
  const [adminAccounts, setAdminAccounts] = useState<any[]>([]);
  const [adminSessions, setAdminSessions] = useState<any[]>([]);

  // Upgrade state
  const [invitationCategories, setInvitationCategories] = useState<InvitationCategory[]>([]);
  const [invitations, setInvitations] = useState<InvitationDesign[]>([]);
  const [socialLinks, setSocialLinks] = useState<SocialLink[]>([]);
  const [socialGallery, setSocialGallery] = useState<SocialGalleryItem[]>([]);
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [seoRedirects, setSeoRedirects] = useState<SeoRedirect[]>([]);
  const [whatsappInquiries, setWhatsappInquiries] = useState<any[]>([]);
  const [gatewayStatus, setGatewayStatus] = useState<RazorpayConfigPublic | null>(null);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [webhookEvents, setWebhookEvents] = useState<any[]>([]);

  // Enterprise CMS, Blog, Security & Backup state
  const [blogPosts, setBlogPosts] = useState<BlogPost[]>([]);
  const [cmsPages, setCmsPages] = useState<CmsPage[]>([]);
  const [navigationSettings, setNavigationSettings] = useState<NavigationSettings>(DEFAULT_NAV);
  const [cmsRevisions, setCmsRevisions] = useState<CmsRevision[]>([]);
  const [securityLogs, setSecurityLogs] = useState<SecurityAuditLog[]>([]);
  const [trustedDevices, setTrustedDevices] = useState<TrustedDevice[]>([]);
  const [backups, setBackups] = useState<DatabaseBackup[]>([]);
  const [backupRetentionCount, setBackupRetentionCount] = useState(10);

  // Marketplace CMS & Inquiries state
  const [announcementSettings, setAnnouncementSettings] = useState<AnnouncementSettings>({
    enabled: false,
    text: '',
    linkPath: '/services',
    linkLabel: 'Explore',
    startAt: '',
    endAt: '',
  });
  const [homepageSettings, setHomepageSettings] = useState<HomepageSettings>({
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
  });
  const [aboutSettings, setAboutSettings] = useState<AboutSettings>({
    heroHeadline: '',
    heroSubheadline: '',
    storyTitle: '',
    storyBody: '',
    principles: [],
    differentiatorsTitle: '',
    differentiators: [],
    promiseHeadline: '',
    promiseCtaLabel: '',
  });
  const [contactSettings, setContactSettings] = useState<ContactSettings>({
    businessName: 'BookCraft Studio by GurucraftPro',
    address: '',
    cityCountry: '',
    phone: '',
    whatsapp: '',
    email: '',
    businessHours: '',
    lat: null,
    lng: null,
    zoom: 14,
    mapEnabled: true,
    directionsLabel: 'Open in Google Maps',
  });
  const [policiesSettings, setPoliciesSettings] = useState<PoliciesSettings>({
    privacyPolicy: '',
    termsConditions: '',
    refundCancellation: '',
    shippingDelivery: '',
  });
  const [testimonials, setTestimonials] = useState<TestimonialItem[]>([]);
  const [studioGallery, setStudioGallery] = useState<StudioGalleryItem[]>([]);
  const [teamMembers, setTeamMembers] = useState<StudioTeamMember[]>([]);
  const [contactInquiries, setContactInquiries] = useState<ContactInquiry[]>([]);
  const [newsletterSubscribers, setNewsletterSubscribers] = useState<NewsletterSubscriber[]>([]);
  const [productReviews, setProductReviews] = useState<ProductReview[]>([]);
  const [storePaymentSettings, setStorePaymentSettings] = useState<StorePaymentSettings>({
    codEnabled: true,
    codMaxAmount: 5000,
    freeShippingThreshold: 499,
    shippingFeeInr: 49,
  });

  const loadAllAdminData = useCallback(async () => {
    setLoading(true);
    try {
      const [
        ovRes,
        ordRes,
        scRes,
        pcRes,
        svcRes,
        prodRes,
        portRes,
        custRes,
        fileRes,
        discRes,
        emailRes,
        accRes,
        invCatRes,
        invRes,
        socRes,
        galRes,
        faqRes,
        redirRes,
        waInqRes,
        payRes,
        mktCfgRes,
        testiRes,
        sgRes,
        tmRes,
        ciRes,
        nlRes,
        blogRes,
        pagesRes,
        navRes,
        revRes,
        secLogRes,
        devRes,
        bakRes,
        prodRevRes,
      ] = await Promise.all([
        apiFetch<{ stats: any; revenueTrend?: OverviewTrendPoint[] }>('/api/admin/overview'),
        apiFetch<{ orders: Order[] }>('/api/admin/orders'),
        apiFetch<{ categories: ServiceCategory[] }>('/api/admin/service-categories'),
        apiFetch<{ categories: ProductCategory[] }>('/api/admin/product-categories'),
        apiFetch<{ services: Service[] }>('/api/admin/services'),
        apiFetch<{ products: CustomProduct[] }>('/api/admin/products'),
        apiFetch<{ items: PortfolioItem[] }>('/api/admin/portfolio'),
        apiFetch<{ customers: any[] }>('/api/admin/customers'),
        apiFetch<{ files: any[] }>('/api/admin/files'),
        apiFetch<{ discounts: DiscountOffer[] }>('/api/admin/discounts'),
        apiFetch<{ status: EmailConfigStatus; logs: any[] }>('/api/admin/email-status'),
        apiFetch<{ accounts: any[]; sessions: any[] }>('/api/admin/accounts'),
        apiFetch<{ categories: InvitationCategory[] }>('/api/admin/invitation-categories'),
        apiFetch<{ invitations: InvitationDesign[] }>('/api/admin/invitations'),
        apiFetch<{ links: SocialLink[] }>('/api/admin/social-links'),
        apiFetch<{ items: SocialGalleryItem[] }>('/api/admin/social-gallery'),
        apiFetch<{ faqs: FaqItem[] }>('/api/admin/faqs'),
        apiFetch<{ redirects: SeoRedirect[] }>('/api/admin/seo-redirects'),
        apiFetch<{ inquiries: any[] }>('/api/admin/whatsapp-inquiries'),
        apiFetch<{
          gatewayStatus: RazorpayConfigPublic;
          payments: PaymentRecord[];
          webhookEvents: any[];
        }>('/api/admin/payments'),
        apiFetch<{
          announcementSettings: AnnouncementSettings;
          homepageSettings: HomepageSettings;
          aboutSettings: AboutSettings;
          contactSettings: ContactSettings;
          policiesSettings: PoliciesSettings;
          storePaymentSettings?: StorePaymentSettings;
        }>('/api/marketplace-config'),
        apiFetch<{ testimonials: TestimonialItem[] }>('/api/admin/testimonials'),
        apiFetch<{ items: StudioGalleryItem[] }>('/api/admin/studio-gallery'),
        apiFetch<{ members: StudioTeamMember[] }>('/api/admin/team-members'),
        apiFetch<{ inquiries: ContactInquiry[] }>('/api/admin/contact-inquiries'),
        apiFetch<{ subscribers: NewsletterSubscriber[] }>('/api/admin/newsletter-subscribers'),
        apiFetch<{ posts: BlogPost[] }>('/api/admin/blog'),
        apiFetch<{ pages: CmsPage[] }>('/api/admin/pages'),
        apiFetch<{ navigation: NavigationSettings }>('/api/admin/navigation'),
        apiFetch<{ revisions: CmsRevision[] }>('/api/admin/cms-revisions'),
        apiFetch<{ logs: SecurityAuditLog[] }>('/api/admin/security-logs'),
        apiFetch<{ devices: TrustedDevice[] }>('/api/admin/trusted-devices'),
        apiFetch<{ backups: DatabaseBackup[]; retentionCount?: number }>('/api/admin/backups'),
        apiFetch<{ reviews: ProductReview[] }>('/api/admin/product-reviews').catch(() => ({
          reviews: [],
        })),
      ]);

      setStats(ovRes.stats);
      setRevenueTrend(ovRes.revenueTrend || []);
      setOrders(ordRes.orders);
      setServiceCategories(scRes.categories);
      setProductCategories(pcRes.categories);
      setServices(svcRes.services);
      setProducts(prodRes.products);
      setPortfolio(portRes.items);
      setCustomers(custRes.customers);
      setFiles(fileRes.files);
      setDiscounts(discRes.discounts);
      setEmailStatus(emailRes.status);
      setEmailLogs(emailRes.logs);
      setAdminAccounts(accRes.accounts);
      setAdminSessions(accRes.sessions);

      setInvitationCategories(invCatRes.categories || []);
      setInvitations(invRes.invitations || []);
      setSocialLinks(socRes.links || []);
      setSocialGallery(galRes.items || []);
      setFaqs(faqRes.faqs || []);
      setSeoRedirects(redirRes.redirects || []);
      setWhatsappInquiries(waInqRes.inquiries || []);
      setGatewayStatus(payRes.gatewayStatus || null);
      setPayments(payRes.payments || []);
      setWebhookEvents(payRes.webhookEvents || []);

      if (mktCfgRes.announcementSettings) setAnnouncementSettings(mktCfgRes.announcementSettings);
      if (mktCfgRes.homepageSettings) setHomepageSettings(mktCfgRes.homepageSettings);
      if (mktCfgRes.aboutSettings) setAboutSettings((prev) => ({ ...prev, ...mktCfgRes.aboutSettings }));
      if (mktCfgRes.contactSettings) setContactSettings((prev) => ({ ...prev, ...mktCfgRes.contactSettings }));
      if (mktCfgRes.policiesSettings) setPoliciesSettings((prev) => ({ ...prev, ...mktCfgRes.policiesSettings }));
      if (mktCfgRes.storePaymentSettings) setStorePaymentSettings(mktCfgRes.storePaymentSettings);
      setTestimonials(testiRes.testimonials || []);
      setStudioGallery(sgRes.items || []);
      setTeamMembers(tmRes.members || []);
      setContactInquiries(ciRes.inquiries || []);
      setNewsletterSubscribers(nlRes.subscribers || []);
      setProductReviews(prodRevRes.reviews || []);

      setBlogPosts(blogRes.posts || []);
      setCmsPages(pagesRes.pages || []);
      if (navRes.navigation) setNavigationSettings({ ...DEFAULT_NAV, ...navRes.navigation });
      setCmsRevisions(revRes.revisions || []);
      setSecurityLogs(secLogRes.logs || []);
      setTrustedDevices(devRes.devices || []);
      setBackups(bakRes.backups || []);
      if (bakRes.retentionCount) setBackupRetentionCount(bakRes.retentionCount);

      await onGlobalRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admin workspace.');
    } finally {
      setLoading(false);
    }
  }, [onGlobalRefresh]);

  useEffect(() => {
    loadAllAdminData();
  }, [loadAllAdminData]);

  const currentLabel = ALL_SECTION_ITEMS.find((s) => s.id === section)?.label || 'Overview';

  const isCatalogSection = [
    'services',
    'pricing',
    'products',
    'product-options',
    'categories',
    'portfolio',
  ].includes(section);
  const isOrdersSection = [
    'overview',
    'all-orders',
    'custom-orders',
    'cover-orders',
    'customers',
    'quotations',
    'payments',
  ].includes(section);
  const isEnterpriseCmsSection = ['blog', 'pages-nav', 'files', 'backups', 'security'].includes(section);
  const isUpgradeSection = ['invitations', 'social', 'whatsapp-theme', 'faqs-seo'].includes(section);
  const isMarketplaceSection = [
    'marketplace-cms',
    'about-team',
    'testimonials',
    'contact-map',
    'policies-newsletter',
  ].includes(section);
  const isPromptAdminSection = section.startsWith('prompt-');

  return (
    <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-col gap-8 lg:flex-row">
        <aside className="lg:w-64 shrink-0 space-y-3">
          <div className="rounded-xl border border-[#C89D54]/25 dark:border-[#D4AF37]/20 bg-white/95 dark:bg-[#121719] p-4 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
            <p className="text-xs font-semibold text-[#8E6822] dark:text-[#D4AF37]">
              Enterprise Admin Console
            </p>
            <p className="mt-1 text-sm font-semibold truncate">{adminUser.full_name}</p>
            <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4] truncate">{adminUser.email}</p>
          </div>

          <nav className="flex lg:flex-col gap-3 overflow-x-auto pb-2 lg:pb-0">
            {ADMIN_GROUPS.map((group) => (
              <div key={group.group} className="flex lg:flex-col gap-1 shrink-0">
                <p className="hidden lg:block px-3 pt-2 pb-1 text-[11px] font-semibold text-[#8E6822] dark:text-[#D4AF37]">
                  {group.group}
                </p>
                {group.items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSection(item.id);
                      setError(null);
                      setSuccess(null);
                    }}
                    className={`rounded-md px-3 py-2 text-left text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      section === item.id
                        ? 'bg-[#121719] text-[#F5F0E6] dark:bg-[#D4AF37] dark:text-[#0A0D0E]'
                        : 'text-[#4B463D] dark:text-[#B5AFA4] hover:bg-[#EFE9DA] dark:hover:bg-[#171D20] hover:text-[#14181A] dark:hover:text-[#F5F0E6]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            ))}
          </nav>
        </aside>

        <div className="flex-1 min-w-0 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl royal-band-charcoal p-5 sm:p-6 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
            <div>
              <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">
                Gurucraftpro Admin / {currentLabel}
              </p>
              <h1 className="font-display text-3xl font-semibold">{currentLabel}</h1>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={loadAllAdminData}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/25 bg-white/95 dark:bg-[#171D20] px-3 py-2 text-xs font-medium cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Sync</span>
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/25 bg-white/95 dark:bg-[#171D20] px-3 py-2 text-xs font-medium cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-md border border-red-400/60 bg-red-50 dark:bg-red-950/50 px-4 py-3 text-xs text-red-800 dark:text-red-200">
              {error}
            </div>
          )}
          {success && (
            <div className="rounded-md border border-emerald-400/60 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-xs text-emerald-900 dark:text-emerald-200">
              {success}
            </div>
          )}

          {loading && !stats ? (
            <div className="py-12 text-sm text-[#4B463D] dark:text-[#B5AFA4]">
              Loading studio database...
            </div>
          ) : isCatalogSection ? (
            <AdminCatalogPanels
              section={section}
              serviceCategories={serviceCategories}
              productCategories={productCategories}
              services={services}
              products={products}
              productReviews={productReviews}
              portfolio={portfolio}
              onRefresh={loadAllAdminData}
              onError={(m) => {
                setSuccess(null);
                setError(m);
              }}
              onSuccess={(m) => {
                setError(null);
                setSuccess(m);
              }}
            />
          ) : isOrdersSection ? (
            <AdminOrdersPanels
              section={section}
              stats={stats}
              revenueTrend={revenueTrend}
              orders={orders}
              customers={customers}
              files={files}
              gatewayStatus={gatewayStatus}
              payments={payments}
              webhookEvents={webhookEvents}
              onNavigateSection={setSection}
              onRefresh={loadAllAdminData}
              onError={(m) => {
                setSuccess(null);
                setError(m);
              }}
              onSuccess={(m) => {
                setError(null);
                setSuccess(m);
              }}
            />
          ) : isEnterpriseCmsSection ? (
            <AdminCmsEnterprisePanels
              section={section}
              blogPosts={blogPosts}
              cmsPages={cmsPages}
              navigationSettings={navigationSettings}
              cmsRevisions={cmsRevisions}
              files={files}
              backups={backups}
              backupRetentionCount={backupRetentionCount}
              securityLogs={securityLogs}
              trustedDevices={trustedDevices}
              adminAccounts={adminAccounts}
              adminSessions={adminSessions}
              currentAdminRole={adminUser.role}
              onRefresh={loadAllAdminData}
              onError={(m) => {
                setSuccess(null);
                setError(m);
              }}
              onSuccess={(m) => {
                setError(null);
                setSuccess(m);
              }}
              onNavigate={onNavigate}
            />
          ) : isUpgradeSection ? (
            <AdminUpgradePanels
              section={section}
              invitationCategories={invitationCategories}
              invitations={invitations}
              socialLinks={socialLinks}
              socialGallery={socialGallery}
              faqs={faqs}
              seoRedirects={seoRedirects}
              whatsappInquiries={whatsappInquiries}
              whatsappSettings={whatsappSettings}
              themeSettings={themeSettings}
              onRefresh={loadAllAdminData}
              onError={(m) => {
                setSuccess(null);
                setError(m);
              }}
              onSuccess={(m) => {
                setError(null);
                setSuccess(m);
              }}
            />
          ) : isPromptAdminSection ? (
            <AdminPromptPanels
              section={section}
              onRefresh={loadAllAdminData}
              onError={(m) => {
                setSuccess(null);
                setError(m);
              }}
              onSuccess={(m) => {
                setError(null);
                setSuccess(m);
              }}
            />
          ) : isMarketplaceSection ? (
            <AdminMarketplacePanels
              section={section}
              announcementSettings={announcementSettings}
              homepageSettings={homepageSettings}
              aboutSettings={aboutSettings}
              contactSettings={contactSettings}
              policiesSettings={policiesSettings}
              storePaymentSettings={storePaymentSettings}
              testimonials={testimonials}
              studioGallery={studioGallery}
              teamMembers={teamMembers}
              contactInquiries={contactInquiries}
              newsletterSubscribers={newsletterSubscribers}
              onRefresh={loadAllAdminData}
              onError={(m) => {
                setSuccess(null);
                setError(m);
              }}
              onSuccess={(m) => {
                setError(null);
                setSuccess(m);
              }}
            />
          ) : (
            <AdminSystemPanels
              section={section}
              discounts={discounts}
              siteContent={siteContent}
              seo={seo}
              emailStatus={emailStatus}
              emailLogs={emailLogs}
              adminAccounts={adminAccounts}
              adminSessions={adminSessions}
              currentAdminRole={adminUser.role}
              onRefresh={loadAllAdminData}
              onError={(m) => {
                setSuccess(null);
                setError(m);
              }}
              onSuccess={(m) => {
                setError(null);
                setSuccess(m);
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
}
