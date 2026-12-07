// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from '../../src/App.tsx';
import { HomePage } from '../../src/pages/HomePage.tsx';
import { CartWishlistProvider } from '../../src/lib/cartContext.tsx';
import type { FaqItem, HomepageSettings, Service, SiteContentSettings } from '../../src/shared/types.ts';

const MOCK_SERVICES: Service[] = [
  {
    id: 1,
    category_id: 1,
    category_name: 'Book Covers',
    name: 'Editorial Hardcover Jacket',
    slug: 'editorial-hardcover-jacket',
    short_description: 'Custom dust-jacket architecture with spine foil and print prepress.',
    full_description: 'Complete hardcover wrap and spine calibration.',
    pricing_mode: 'fixed',
    base_price: 499,
    min_quantity: 1,
    unit_label: 'project',
    currency: 'USD',
    delivery_days_min: 7,
    delivery_days_max: 10,
    revision_policy: '3 studio revision rounds included',
    deliverables: ['Front/Spine/Back Print PDF', 'Kindle Ebook Cover'],
    addons: [],
    quantity_tiers: [],
    express_delivery_available: 1,
    express_delivery_fee: 100,
    tax_rate: 0,
    discount_percent: 15,
    promo_label: 'Launch Edition',
    promo_start_at: null,
    promo_end_at: null,
    preview_image: '/src/assets/images/cover_literary_fiction_1795839505363.jpg',
    is_featured: 1,
    sort_order: 1,
    is_published: 1,
    is_available: 1,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 2,
    category_id: 2,
    category_name: 'Invitations',
    name: 'Royal Wedding Invitation Suite',
    slug: 'royal-wedding-suite',
    short_description: 'Foil-stamped wedding cards and digital WhatsApp saves.',
    full_description: 'Bespoke ceremony card suite.',
    pricing_mode: 'fixed',
    base_price: 349,
    min_quantity: 1,
    unit_label: 'suite',
    currency: 'USD',
    delivery_days_min: 5,
    delivery_days_max: 8,
    revision_policy: '2 revision rounds included',
    deliverables: ['Print Foil Master', 'WhatsApp Invite Card'],
    addons: [],
    quantity_tiers: [],
    express_delivery_available: 1,
    express_delivery_fee: 75,
    tax_rate: 0,
    discount_percent: 0,
    promo_label: null,
    promo_start_at: null,
    promo_end_at: null,
    preview_image: '/src/assets/images/invitation_royal_wedding_1795840784129.jpg',
    is_featured: 1,
    sort_order: 2,
    is_published: 1,
    is_available: 1,
    created_at: '2026-01-02T00:00:00Z',
    updated_at: '2026-01-02T00:00:00Z',
  },
];

const MOCK_FAQS: FaqItem[] = [
  {
    id: 1,
    category: 'General',
    question: 'How long does custom book cover design take?',
    answer: 'Initial concepts arrive within 5–7 business days.',
    sort_order: 1,
    is_published: 1,
  },
];

const MOCK_SITE: SiteContentSettings = {
  studioName: 'Gurucraftpro',
  parentBrand: 'BookCraft Studio',
  tagline: 'Every Great Story Deserves a Beautiful Cover.',
  logoUrl: '/assets/aistudio/Selected_photo_260393ef.jfif',
  faviconUrl: '/assets/aistudio/Selected_photo_260393ef.jfif',
  heroEyebrow: 'Gurucraftpro · Creative Design Studio',
  heroHeadline: 'Bespoke book covers',
  heroSubheadline: 'Custom editions',
  studioAbout: 'Studio description',
  contactEmail: 'studio@gurucraftpro.com',
  contactPhone: '+15550148820',
  studioLocation: 'Editorial Desk',
  footerNote: 'Gurucraftpro',
  announcementBanner: '',
  announcementEnabled: false,
};

const MOCK_HOME_SETTINGS: HomepageSettings = {
  showCreativeWorld: true,
  showSignatureServices: true,
  showFeaturedCreations: true,
  showFeaturedProducts: true,
  showWorkflowSection: true,
  showTestimonials: false,
  showNewsletterCta: true,
  heroHeadlineOverride: '',
  heroSubheadlineOverride: '',
};

describe('Homepage & Preview Mounting Smoke Tests', () => {
  beforeEach(() => {
    window.scrollTo = vi.fn();
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    window.history.replaceState({}, '', '/');
  });

  it('mounts <App /> cleanly on query-string preview URLs (e.g. /?preview_check=1) without 404 or error boundary', async () => {
    window.history.replaceState({}, '', '/?preview_check=1');

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        const json = (payload: unknown) =>
          new Response(JSON.stringify(payload), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });

        if (url.startsWith('/api/services')) return json({ services: MOCK_SERVICES });
        if (url.startsWith('/api/faqs')) return json({ faqs: MOCK_FAQS });
        if (url.startsWith('/api/admin/auth/status')) return json({ authenticated: false, admin: null });
        if (url.startsWith('/api/customer/me')) return json({ customer: null });
        return json({});
      })
    );

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Where Creative Ideas Become Beautiful Designs.')).toBeTruthy();
    });

    expect(screen.queryByText('Page Not Found')).toBeNull();
    expect(screen.queryByText('Unable to Display This View')).toBeNull();
    expect(screen.getByLabelText('Signature Studio Services Spotlight')).toBeTruthy();
  });

  it('renders ServicesSpotlightCarousel directly above Studio FAQs and switches slides interactively', () => {
    const onNavigate = vi.fn();
    const { container } = render(
      <CartWishlistProvider customer={null}>
        <HomePage
          siteContent={MOCK_SITE}
          homepageSettings={MOCK_HOME_SETTINGS}
          services={MOCK_SERVICES}
          products={[]}
          invitations={[]}
          portfolio={[]}
          socialGallery={[]}
          testimonials={[]}
          faqs={MOCK_FAQS}
          onNavigate={onNavigate}
        />
      </CartWishlistProvider>
    );

    const carouselSection = screen.getByLabelText('Signature Studio Services Spotlight');
    const faqHeading = screen.getByText('Frequently Asked Questions');
    expect(carouselSection).toBeTruthy();
    expect(faqHeading).toBeTruthy();

    // Ensure carousel appears BEFORE FAQs in DOM order
    const sections = Array.from(container.querySelectorAll('section'));
    const carouselIdx = sections.indexOf(carouselSection);
    const faqSection = faqHeading.closest('section')!;
    const faqIdx = sections.indexOf(faqSection);
    expect(carouselIdx).toBeGreaterThan(-1);
    expect(faqIdx).toBeGreaterThan(carouselIdx);

    // Click next slide button and verify spotlight headline changes inside the carousel
    fireEvent.click(within(carouselSection).getByLabelText('Next service slide'));
    expect(
      within(carouselSection).getByRole('heading', { name: 'Royal Wedding Invitation Suite' })
    ).toBeTruthy();
  });

  it('mounts <App /> safely even when localStorage throws SecurityError in restricted iframe previews', async () => {
    const origGetItem = Storage.prototype.getItem;
    const origSetItem = Storage.prototype.setItem;
    Storage.prototype.getItem = () => {
      throw new DOMException('Access denied', 'SecurityError');
    };
    Storage.prototype.setItem = () => {
      throw new DOMException('Access denied', 'SecurityError');
    };

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        const json = (payload: unknown) =>
          new Response(JSON.stringify(payload), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        if (url.startsWith('/api/services')) return json({ services: MOCK_SERVICES });
        if (url.startsWith('/api/admin/auth/status')) return json({ authenticated: false, admin: null });
        if (url.startsWith('/api/customer/me')) return json({ customer: null });
        return json({});
      })
    );

    try {
      render(<App />);
      await waitFor(() => {
        expect(screen.getByText('Where Creative Ideas Become Beautiful Designs.')).toBeTruthy();
      });
    } finally {
      Storage.prototype.getItem = origGetItem;
      Storage.prototype.setItem = origSetItem;
    }
  });
});
