import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import {
  ArrowRight,
  Heart,
  Menu,
  MessageCircle,
  Moon,
  Search,
  ShoppingBag,
  Sun,
  User,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { useCartWishlist } from '../lib/cartContext.tsx';
import { useTheme } from '../lib/theme.tsx';
import type {
  AnnouncementSettings,
  ContactSettings,
  NavigationSettings,
  SiteContentSettings,
  SocialLink,
  WhatsappSettings,
} from '../shared/types.ts';
import { BrandLogo, DEFAULT_BRAND_LOGO } from './BrandLogo.tsx';
import { SocialLinksRow } from './SocialLinksRow.tsx';
import { buildWhatsAppUrl, WhatsAppButton } from './WhatsAppButton.tsx';

interface LayoutProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  siteContent: SiteContentSettings;
  announcementSettings: AnnouncementSettings;
  contactSettings: ContactSettings;
  navigationSettings?: NavigationSettings;
  socialLinks: SocialLink[];
  whatsappSettings: WhatsappSettings;
  whatsappContext?: {
    type: 'general' | 'service' | 'product' | 'invitation';
    title?: string;
  };
  customerEmail?: string | null;
  isAdmin?: boolean;
  children: ReactNode;
}

const DEFAULT_NAV_LINKS = [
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
];

const DEFAULT_FOOTER_LINKS = [
  { label: 'About Us', path: '/about', visible: true },
  { label: 'Services & Pricing', path: '/services', visible: true },
  { label: 'Gift Store', path: '/gift-store', visible: true },
  { label: 'Custom Products', path: '/products', visible: true },
  { label: 'Invitation Studio', path: '/invitations', visible: true },
  { label: 'Portfolio Archive', path: '/portfolio', visible: true },
  { label: 'Journal & Blog', path: '/blog', visible: true },
  { label: 'OCR Studio (Hindi + English)', path: '/ocr', visible: true },
  { label: 'AI Prompt Store (GuruPrompt AI)', path: '/prompts', visible: true },
  { label: '₹99 AI Prompt Combos', path: '/prompts/combos', visible: true },
  { label: 'FAQ & Help', path: '/faq', visible: true },
  { label: 'Smart Design Finder', path: '/design-finder', visible: true },
];

function isAnnouncementVisible(ann: AnnouncementSettings): boolean {
  if (!ann?.enabled || !ann.text?.trim()) return false;
  const now = Date.now();
  if (ann.startAt) {
    const startMs = Date.parse(ann.startAt);
    if (!Number.isNaN(startMs) && now < startMs) return false;
  }
  if (ann.endAt) {
    const endMs = Date.parse(ann.endAt);
    if (!Number.isNaN(endMs) && now > endMs) return false;
  }
  return true;
}

export function Layout({
  currentPath,
  onNavigate,
  siteContent,
  announcementSettings,
  contactSettings,
  navigationSettings,
  socialLinks,
  whatsappSettings,
  whatsappContext,
  customerEmail,
  isAdmin,
  children,
}: LayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [waOpen, setWaOpen] = useState(false);
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterConsent, setNewsletterConsent] = useState(true);
  const [newsletterBusy, setNewsletterBusy] = useState(false);
  const [newsletterStatus, setNewsletterStatus] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const { theme, allowToggle, toggleTheme } = useTheme();
  const { summary, setCartOpen, setSearchOpen, wishlistIds } = useCartWishlist();

  const headerNavLinks = useMemo(() => {
    const raw = navigationSettings?.headerLinks;
    if (Array.isArray(raw) && raw.length > 0) {
      return raw.filter((item) => item.visible !== false && item.label && item.path);
    }
    return DEFAULT_NAV_LINKS;
  }, [navigationSettings]);

  const footerNavLinks = useMemo(() => {
    const raw = navigationSettings?.footerLinks;
    if (Array.isArray(raw) && raw.length > 0) {
      return raw.filter((item) => item.visible !== false && item.label && item.path);
    }
    return DEFAULT_FOOTER_LINKS;
  }, [navigationSettings]);

  const headerCtaLabel = navigationSettings?.headerCtaLabel || 'Get Custom Design';
  const headerCtaPath = navigationSettings?.headerCtaPath || '/design-finder';

  const cleanCurrentPath = currentPath.split('?')[0] || '/';

  const isActive = (path: string) => {
    if (path === '/') return cleanCurrentPath === '/';
    if (path === '/services') {
      return (
        cleanCurrentPath === '/services' ||
        cleanCurrentPath.startsWith('/services/') ||
        cleanCurrentPath === '/pricing'
      );
    }
    if (path === '/book-covers/fiction') return cleanCurrentPath.startsWith('/book-covers/');
    if (path === '/ocr') {
      return (
        cleanCurrentPath === '/ocr' ||
        cleanCurrentPath === '/batch-ocr' ||
        cleanCurrentPath === '/pixel-batch-studio'
      );
    }
    return cleanCurrentPath === path || cleanCurrentPath.startsWith(`${path}/`);
  };

  const handleLink = (path: string) => {
    setMobileOpen(false);
    onNavigate(path);
  };

  const showAnnouncement = useMemo(() => {
    if (isAnnouncementVisible(announcementSettings)) return true;
    return Boolean(siteContent.announcementEnabled && siteContent.announcementBanner);
  }, [announcementSettings, siteContent]);

  const announcementText = announcementSettings.enabled
    ? announcementSettings.text
    : siteContent.announcementBanner || '';

  const hasWaToggle = useMemo(() => {
    if (!whatsappSettings?.enabled) return false;
    const phone = whatsappSettings.phoneNumber || contactSettings.whatsapp || contactSettings.phone;
    if (!phone) return false;
    return Boolean(
      buildWhatsAppUrl({
        phoneNumber: phone,
        message: whatsappSettings.defaultMessage,
      })
    );
  }, [whatsappSettings, contactSettings]);

  const logoSrc = siteContent.logoUrl || DEFAULT_BRAND_LOGO;
  const brandTitle = siteContent.studioName || 'Gurucraftpro';
  const brandSubtitle = siteContent.parentBrand || 'BookCraft Studio';

  const handleNewsletterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setNewsletterStatus(null);
    setNewsletterBusy(true);
    try {
      await apiFetch('/api/newsletter/subscribe', {
        method: 'POST',
        json: { email: newsletterEmail, consent: newsletterConsent },
      });
      setNewsletterEmail('');
      setNewsletterStatus({
        type: 'success',
        message: `Subscribed. Thank you for joining the ${brandTitle} dispatch.`,
      });
    } catch (err) {
      setNewsletterStatus({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to subscribe right now.',
      });
    } finally {
      setNewsletterBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF7F0] text-[#14181A] dark:bg-[#0A0D0E] dark:text-[#F5F0E6] dark:royal-marble-canvas">

      <header className="sticky top-0 z-40 bg-[#FAF7F0]/92 dark:bg-[#0A0D0E]/90 backdrop-blur-md shadow-[0_6px_24px_rgba(0,0,0,0.06)] dark:shadow-[0_10px_30px_rgba(0,0,0,0.38)]">
        <div className="flex w-full max-w-full items-center justify-between gap-2 sm:gap-4 px-4 sm:px-6 lg:px-8 py-3.5">
          {/* Zone 1: Logo & Brand */}
          <button
            type="button"
            onClick={() => handleLink('/')}
            className="group flex min-w-0 items-center gap-2 sm:gap-2.5 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[#D4AF37]"
          >
            <BrandLogo src={logoSrc} alt={brandTitle} sizeClass="h-9 w-9" interactive />
            <span className="flex min-w-0 flex-col leading-none">
              <span className="font-display text-lg sm:text-2xl font-semibold tracking-tight text-[#14181A] dark:text-[#F5F0E6] truncate">
                {brandTitle}
              </span>
              <span className="text-[9px] sm:text-[10px] font-semibold uppercase tracking-[0.18em] sm:tracking-[0.2em] text-[#8E6822] dark:text-[#D4AF37] mt-0.5 truncate">
                {brandSubtitle}
              </span>
            </span>
          </button>

          {/* Zone 2: Single-line navigation */}
          <nav className="hidden xl:flex items-center gap-2.5 2xl:gap-4" aria-label="Primary Navigation">
            {headerNavLinks.map((item) => (
              <button
                key={`${item.path}-${item.label}`}
                type="button"
                onClick={() => handleLink(item.path)}
                className={`text-[12px] 2xl:text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer pb-1 border-b-2 ${
                  isActive(item.path)
                    ? 'text-[#8E6822] dark:text-[#D4AF37] border-[#C89D54] dark:border-[#D4AF37]'
                    : 'text-[#4B463D] dark:text-[#B5AFA4] border-transparent hover:text-[#14181A] dark:hover:text-[#F5F0E6]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Marketplace Utilities + CTA */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search studio catalog"
              title="Search (Ctrl+K)"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-white/90 dark:bg-[#121719] text-[#14181A] dark:text-[#F5F0E6] hover:text-[#8E6822] dark:hover:text-[#D4AF37] transition-colors cursor-pointer"
            >
              <Search className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => handleLink('/dashboard')}
              aria-label={customerEmail ? `Signed in as ${customerEmail}` : 'Account & Orders'}
              title={customerEmail ? `Signed in: ${customerEmail}` : 'Customer Portal & Orders'}
              className={`relative hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-lg bg-white/90 dark:bg-[#121719] transition-colors cursor-pointer ${
                customerEmail
                  ? 'text-[#8E6822] dark:text-[#D4AF37] ring-1 ring-[#C89D54]/50 dark:ring-[#D4AF37]/45'
                  : 'text-[#14181A] dark:text-[#F5F0E6] hover:text-[#8E6822] dark:hover:text-[#D4AF37]'
              }`}
            >
              <User className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => handleLink('/wishlist')}
              aria-label="Saved Wishlist"
              title="Wishlist"
              className="relative hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-lg bg-white/90 dark:bg-[#121719] text-[#14181A] dark:text-[#F5F0E6] hover:text-[#8E6822] dark:hover:text-[#D4AF37] transition-colors cursor-pointer"
            >
              <Heart className="h-4 w-4" />
              {wishlistIds.length > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#121719] dark:bg-[#D4AF37] px-1 text-[10px] font-semibold text-[#F5F0E6] dark:text-[#0A0D0E] tabular-nums">
                  {wishlistIds.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setCartOpen(true)}
              aria-label="Open shopping cart"
              title="Shopping Cart"
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg bg-white/90 dark:bg-[#121719] text-[#14181A] dark:text-[#F5F0E6] hover:text-[#8E6822] dark:hover:text-[#D4AF37] transition-colors cursor-pointer"
            >
              <ShoppingBag className="h-4 w-4" />
              {summary.itemCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#121719] dark:bg-[#D4AF37] px-1 text-[10px] font-semibold text-[#F5F0E6] dark:text-[#0A0D0E] tabular-nums">
                  {summary.itemCount}
                </span>
              )}
            </button>

            {allowToggle && (
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-white/90 dark:bg-[#121719] text-[#14181A] dark:text-[#D4AF37] hover:text-[#8E6822] dark:hover:text-[#E2C05B] transition-colors cursor-pointer"
              >
                {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            )}

            {hasWaToggle && (
              <button
                type="button"
                onClick={() => setWaOpen((v) => !v)}
                aria-pressed={waOpen}
                aria-label="Toggle WhatsApp studio chat"
                title="Toggle WhatsApp Studio Concierge"
                className={`gc-swipe-glow hidden sm:inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                  waOpen
                    ? 'bg-[#121719] text-[#F5F0E6] dark:bg-[#D4AF37] dark:text-[#0A0D0E]'
                    : 'bg-white/90 dark:bg-[#121719] text-[#8E6822] dark:text-[#DFC089] hover:text-[#D4AF37]'
                }`}
              >
                <MessageCircle className="h-4 w-4 shrink-0" />
                <span className="hidden 2xl:inline whitespace-nowrap">WhatsApp</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => handleLink(headerCtaPath)}
              className="gc-swipe-glow royal-cta-primary hidden md:inline-flex items-center justify-center rounded-lg bg-[#121719] dark:bg-[#D4AF37] px-3 2xl:px-4 py-2 text-xs font-semibold text-[#F5F0E6] dark:text-[#0A0D0E] transition-colors hover:bg-[#1E2528] dark:hover:bg-[#E2C05B] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {headerCtaLabel}
            </button>

            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="xl:hidden inline-flex h-9 w-9 items-center justify-center rounded-lg bg-white/90 dark:bg-[#121719] text-[#14181A] dark:text-[#F5F0E6] hover:bg-[#EFE9DA] dark:hover:bg-[#171D20] cursor-pointer"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div className="xl:hidden bg-[#FAF7F0] dark:bg-[#0F1315] px-4 sm:px-6 py-4 space-y-1 shadow-[0_12px_28px_rgba(0,0,0,0.35)]">
            <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
              {headerNavLinks.map((item) => (
                <button
                  key={`mob-${item.path}-${item.label}`}
                  type="button"
                  onClick={() => handleLink(item.path)}
                  className={`block w-full text-left py-2 text-sm font-medium ${
                    isActive(item.path)
                      ? 'text-[#8E6822] dark:text-[#D4AF37]'
                      : 'text-[#14181A] dark:text-[#DFD9CE]'
                  }`}
                >
                  {item.label}
                  {item.path === '/wishlist' && wishlistIds.length > 0 ? ` (${wishlistIds.length})` : ''}
                </button>
              ))}
              {!headerNavLinks.some((item) => item.path === '/dashboard') && (
                <button
                  type="button"
                  onClick={() => handleLink('/dashboard')}
                  className="block w-full text-left py-2 text-sm font-medium text-[#14181A] dark:text-[#DFD9CE]"
                >
                  Accounts &amp; Order
                </button>
              )}
              {!headerNavLinks.some((item) => item.path === '/wishlist') && (
                <button
                  type="button"
                  onClick={() => handleLink('/wishlist')}
                  className="block w-full text-left py-2 text-sm font-medium text-[#14181A] dark:text-[#DFD9CE]"
                >
                  Save List{wishlistIds.length > 0 ? ` (${wishlistIds.length})` : ''}
                </button>
              )}
              <button
                type="button"
                onClick={() => handleLink('/compare')}
                className="block w-full text-left py-2 text-sm font-medium text-[#14181A] dark:text-[#DFD9CE]"
              >
                Compare Products
              </button>
            </div>
            <div className="pt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleLink(headerCtaPath)}
                className="gc-swipe-glow royal-cta-primary flex-1 rounded-md bg-[#121719] dark:bg-[#D4AF37] px-4 py-2.5 text-sm font-semibold text-[#F5F0E6] dark:text-[#0A0D0E]"
              >
                {headerCtaLabel}
              </button>
              {hasWaToggle && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    setWaOpen((v) => !v);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#C89D54]/45 bg-[#EFE9DA] dark:bg-[#121719] px-3.5 py-2.5 text-sm font-medium text-[#8E6822] dark:text-[#DFC089]"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>WhatsApp</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => handleLink('/cart')}
                className="rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/25 px-4 py-2.5 text-sm font-medium"
              >
                Cart ({summary.itemCount})
              </button>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1 w-full max-w-full">{children}</main>

      <footer className="bg-[#EFEAE0] dark:bg-[#0F1315] text-[#4B463D] dark:text-[#B5AFA4]">
        <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 gap-10 md:grid-cols-12">
          <div className="md:col-span-4 space-y-3">
            <div className="flex items-center gap-3">
              <BrandLogo src={logoSrc} alt={brandTitle} sizeClass="h-10 w-10" />
              <div>
                <p className="font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6] leading-none">
                  {brandTitle}
                </p>
                <p className="mt-1 text-xs font-semibold tracking-wider uppercase text-[#8E6822] dark:text-[#D4AF37]">
                  {brandSubtitle}
                </p>
              </div>
            </div>
            <p className="font-editorial italic text-base text-[#14181A] dark:text-[#F5F0E6]">
              “{siteContent.tagline || 'Every Great Story Deserves a Beautiful Cover.'}”
            </p>
            <p className="text-sm leading-relaxed text-[#4B463D] dark:text-[#B5AFA4]">
              {siteContent.studioAbout}
            </p>
            <div className="pt-2">
              <SocialLinksRow links={socialLinks} compact />
            </div>
          </div>

          <div className="md:col-span-2">
            <p className="text-xs font-semibold tracking-wider uppercase text-[#14181A] dark:text-[#F5F0E6]">
              Studio
            </p>
            <ul className="mt-3 space-y-2 text-sm">
              {footerNavLinks.map((link) => (
                <li key={`foot-${link.path}-${link.label}`}>
                  <button
                    type="button"
                    onClick={() => handleLink(link.path)}
                    className="hover:text-[#8E6822] dark:hover:text-[#D4AF37] cursor-pointer text-left"
                  >
                    {link.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-3">
            <p className="text-xs font-semibold tracking-wider uppercase text-[#14181A] dark:text-[#F5F0E6]">
              Contact &amp; Operations
            </p>
            <div className="mt-3 space-y-1.5 text-sm">
              <p className="text-[#14181A] dark:text-[#F5F0E6] font-medium">
                {contactSettings.businessName || `${brandTitle} · ${brandSubtitle}`}
              </p>
              {contactSettings.address && <p>{contactSettings.address}</p>}
              {contactSettings.cityCountry && <p>{contactSettings.cityCountry}</p>}
              <p>{contactSettings.email || siteContent.contactEmail}</p>
              <p className="tabular-nums">{contactSettings.phone || siteContent.contactPhone}</p>
              {contactSettings.businessHours && (
                <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">
                  {contactSettings.businessHours}
                </p>
              )}
              <div className="pt-2 space-y-1">
                <button
                  type="button"
                  onClick={() => handleLink('/contact')}
                  className="block text-xs font-medium text-[#8E6822] dark:text-[#D4AF37] hover:underline cursor-pointer"
                >
                  Contact &amp; Studio Inquiry Form
                </button>
                <button
                  type="button"
                  onClick={() => handleLink('/dashboard')}
                  className="block text-xs font-medium text-[#8E6822] dark:text-[#D4AF37] hover:underline cursor-pointer"
                >
                  Customer Order Tracking ({customerEmail ? 'Signed In' : 'Sign In'})
                </button>
                <button
                  type="button"
                  onClick={() => handleLink(isAdmin ? '/admin' : '/admin/login')}
                  className="block text-xs font-medium text-[#6E685D] dark:text-[#B5AFA4] hover:underline cursor-pointer"
                >
                  {isAdmin ? 'Admin Control Center' : 'Studio Admin Sign In'}
                </button>
              </div>
            </div>
          </div>

          <div className="md:col-span-3 space-y-3">
            <p className="text-xs font-semibold tracking-wider uppercase text-[#14181A] dark:text-[#F5F0E6]">
              Studio Dispatch &amp; Newsletter
            </p>
            <p className="text-xs leading-relaxed text-[#4B463D] dark:text-[#B5AFA4]">
              Receive seasonal collection announcements, print production windows, and curated design notes.
            </p>
            <form onSubmit={handleNewsletterSubmit} className="space-y-2.5">
              <div className="flex gap-2">
                <input
                  type="email"
                  required
                  value={newsletterEmail}
                  onChange={(e) => setNewsletterEmail(e.target.value)}
                  placeholder="your@email.com"
                  aria-label="Newsletter email address"
                  className="w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/20 bg-white dark:bg-[#0A0D0E] px-3 py-2 text-xs text-[#14181A] dark:text-[#F5F0E6] focus:border-[#8E6822] dark:focus:border-[#D4AF37] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={newsletterBusy}
                  className="royal-cta-primary rounded-md bg-[#121719] dark:bg-[#D4AF37] px-3.5 py-2 text-xs font-semibold text-[#F5F0E6] dark:text-[#0A0D0E] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  {newsletterBusy ? '...' : 'Subscribe'}
                </button>
              </div>
              <label className="flex items-start gap-2 text-[11px] text-[#4B463D] dark:text-[#B5AFA4] cursor-pointer">
                <input
                  type="checkbox"
                  checked={newsletterConsent}
                  onChange={(e) => setNewsletterConsent(e.target.checked)}
                  className="mt-0.5 accent-[#C89D54] dark:accent-[#D4AF37]"
                />
                <span>I agree to receive occasional {brandTitle} announcements.</span>
              </label>
              {newsletterStatus && (
                <p
                  className={`text-xs ${
                    newsletterStatus.type === 'success'
                      ? 'text-[#8E6822] dark:text-[#DFC089]'
                      : 'text-red-700 dark:text-red-300'
                  }`}
                >
                  {newsletterStatus.message}
                </p>
              )}
            </form>
          </div>
        </div>

        <div className="bg-[#E8E2D6]/70 dark:bg-[#0A0D0E]/65 px-4 sm:px-6 lg:px-8 py-5">
          <div className="flex w-full max-w-full flex-col gap-3 text-xs text-[#6E685D] dark:text-[#B5AFA4] sm:flex-row sm:items-center sm:justify-between">
            <span>{siteContent.footerNote || 'Gurucraftpro · Creative Publishing & Design Enterprise'}</span>
            <div className="flex flex-wrap items-center gap-4">
              <button type="button" onClick={() => handleLink('/policies/privacy')} className="hover:text-[#8E6822] dark:hover:text-[#D4AF37] cursor-pointer">
                Privacy Policy
              </button>
              <button type="button" onClick={() => handleLink('/policies/terms')} className="hover:text-[#8E6822] dark:hover:text-[#D4AF37] cursor-pointer">
                Terms
              </button>
              <button type="button" onClick={() => handleLink('/policies/refunds')} className="hover:text-[#8E6822] dark:hover:text-[#D4AF37] cursor-pointer">
                Refunds
              </button>
              <button type="button" onClick={() => handleLink('/policies/shipping')} className="hover:text-[#8E6822] dark:hover:text-[#D4AF37] cursor-pointer">
                Shipping
              </button>
              <span>© {new Date().getFullYear()} Gurucraftpro.</span>
            </div>
          </div>
        </div>
      </footer>

      <WhatsAppButton
        settings={whatsappSettings}
        contextType={whatsappContext?.type || 'general'}
        contextTitle={whatsappContext?.title}
        currentPath={currentPath}
        studioName={brandTitle}
        fallbackPhone={contactSettings.whatsapp || contactSettings.phone}
        open={waOpen}
        onToggleOpen={() => setWaOpen((v) => !v)}
        onClose={() => setWaOpen(false)}
      />
    </div>
  );
}
