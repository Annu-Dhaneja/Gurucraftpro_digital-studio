import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import { RoyalCornerFlourishes } from './RoyalOrnament.tsx';
import { getServicePriceSummary } from '../lib/priceDisplay.ts';
import type { Service } from '../shared/types.ts';

interface ServicesSpotlightCarouselProps {
  services: Service[];
  onNavigate: (path: string) => void;
}

const STUDIO_FALLBACK_IMAGES = [
  '/src/assets/images/service_book_mockup_1795839508679.jpg',
  '/src/assets/images/cover_literary_fiction_1795839505363.jpg',
  '/src/assets/images/product_author_branding_kit_1795839506653.jpg',
  '/src/assets/images/invitation_royal_wedding_1795840784129.jpg',
  '/src/assets/images/cover_scifi_series_1795839506368.jpg',
  '/src/assets/images/hero_bookcraft_studio_1795839505877.jpg',
];

function getDistinctFallbackImage(service: Service, usedImages: Set<string>, index: number): string {
  const candidate = service.preview_image?.trim();
  if (candidate && !usedImages.has(candidate)) {
    usedImages.add(candidate);
    return candidate;
  }

  const catLower = `${service.category_name || ''} ${service.name || ''}`.toLowerCase();
  const preferredPool: string[] = [];
  if (catLower.includes('invit')) {
    preferredPool.push(
      '/src/assets/images/invitation_royal_wedding_1795840784129.jpg',
      '/src/assets/images/invitation_corporate_gala_1795840797980.jpg'
    );
  } else if (catLower.includes('brand') || catLower.includes('logo')) {
    preferredPool.push(
      '/src/assets/images/product_author_branding_kit_1795839506653.jpg',
      '/src/assets/images/product_custom_notebook_1795839506661.jpg'
    );
  } else if (catLower.includes('market') || catLower.includes('promo') || catLower.includes('poster')) {
    preferredPool.push(
      '/src/assets/images/service_book_mockup_1795839508679.jpg',
      '/src/assets/images/hero_bookcraft_studio_1795839505877.jpg'
    );
  } else {
    preferredPool.push(
      '/src/assets/images/cover_literary_fiction_1795839505363.jpg',
      '/src/assets/images/cover_scifi_series_1795839506368.jpg'
    );
  }

  for (const img of [...preferredPool, ...STUDIO_FALLBACK_IMAGES]) {
    if (!usedImages.has(img)) {
      usedImages.add(img);
      return img;
    }
  }

  return candidate || STUDIO_FALLBACK_IMAGES[index % STUDIO_FALLBACK_IMAGES.length];
}

function formatOriginalBasePrice(service: Service): string | null {
  if (!service.base_price || service.base_price <= 0 || !service.discount_percent || service.discount_percent <= 0) {
    return null;
  }
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: service.currency || 'USD',
      maximumFractionDigits: 0,
    }).format(service.base_price);
  } catch {
    return `${service.currency || 'USD'} ${service.base_price}`;
  }
}

export function ServicesSpotlightCarousel({
  services,
  onNavigate,
}: ServicesSpotlightCarouselProps) {
  const slides = useMemo(() => {
    const published = services.filter((s) => s.is_published === 1 && s.is_available === 1);
    const pool = published.length > 0 ? published : services;
    if (pool.length === 0) return [];

    // Pick up to 4 services prioritizing distinct categories & featured/discounted services
    const sorted = [...pool].sort((a, b) => {
      const aScore = (a.is_featured || 0) * 3 + ((a.discount_percent || 0) > 0 ? 2 : 0) + (a.base_price ? 1 : 0);
      const bScore = (b.is_featured || 0) * 3 + ((b.discount_percent || 0) > 0 ? 2 : 0) + (b.base_price ? 1 : 0);
      return bScore - aScore || (a.sort_order || 0) - (b.sort_order || 0) || a.id - b.id;
    });

    const selected: Service[] = [];
    const seenCategories = new Set<string>();

    for (const svc of sorted) {
      const catKey = (svc.category_name || 'design').toLowerCase();
      if (!seenCategories.has(catKey)) {
        seenCategories.add(catKey);
        selected.push(svc);
      }
      if (selected.length >= 4) break;
    }

    if (selected.length < 4) {
      const selectedIds = new Set(selected.map((s) => s.id));
      for (const svc of sorted) {
        if (!selectedIds.has(svc.id)) {
          selected.push(svc);
          selectedIds.add(svc.id);
        }
        if (selected.length >= 4) break;
      }
    }

    const usedImages = new Set<string>();
    return selected.map((svc, idx) => ({
      service: svc,
      image: getDistinctFallbackImage(svc, usedImages, idx),
      price: getServicePriceSummary(svc),
      originalPrice: formatOriginalBasePrice(svc),
    }));
  }, [services]);

  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<number, boolean>>({});
  const swipeStartXRef = useRef<number | null>(null);

  const safeIndex = slides.length > 0 ? activeIndex % slides.length : 0;

  useEffect(() => {
    if (slides.length <= 1 || isPaused) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % slides.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [slides.length, isPaused]);

  if (slides.length === 0) {
    return null;
  }

  const activeSlide = slides[safeIndex];
  const activeSvc = activeSlide.service;

  const handlePrev = () => {
    setActiveIndex((prev) => (prev - 1 + slides.length) % slides.length);
  };

  const handleNext = () => {
    setActiveIndex((prev) => (prev + 1) % slides.length);
  };

  return (
    <section
      aria-label="Signature Studio Services Spotlight"
      className="w-full max-w-full px-4 sm:px-6 lg:px-8 pt-6 pb-16"
    >
      <div
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        onFocusCapture={() => setIsPaused(true)}
        onBlurCapture={() => setIsPaused(false)}
        onPointerDown={(e) => {
          swipeStartXRef.current = e.clientX;
        }}
        onPointerUp={(e) => {
          if (swipeStartXRef.current === null) return;
          const dx = e.clientX - swipeStartXRef.current;
          swipeStartXRef.current = null;
          if (Math.abs(dx) > 52 && slides.length > 1) {
            if (dx < 0) handleNext();
            else handlePrev();
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') {
            e.preventDefault();
            handlePrev();
          } else if (e.key === 'ArrowRight') {
            e.preventDefault();
            handleNext();
          }
        }}
        tabIndex={0}
        className="royal-marble-surface relative overflow-hidden rounded-2xl sm:rounded-3xl border border-[#C89D54]/45 dark:border-[#D4AF37]/30 bg-[#0A0D0E] text-[#F5F0E6] shadow-[0_24px_64px_rgba(10,13,14,0.34)] dark:shadow-[0_28px_72px_rgba(0,0,0,0.68)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] select-none"
      >
        {/* Full-bleed active service backdrop */}
        {!failedImages[activeSvc.id] && (
          <img
            key={`backdrop-${activeSvc.id}`}
            src={activeSlide.image}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            onError={() => setFailedImages((prev) => ({ ...prev, [activeSvc.id]: true }))}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-55 transition-opacity duration-500"
          />
        )}

        {/* Measured multi-directional contrast scrims */}
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#07090B]/96 via-[#0A0D0E]/84 to-[#0A0D0E]/38"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#07090B]/92 via-transparent to-[#07090B]/35"
          aria-hidden="true"
        />

        <RoyalCornerFlourishes />

        <div className="relative z-10 flex flex-col justify-between min-h-[540px] lg:min-h-[600px] px-6 py-10 sm:px-10 sm:py-12 lg:px-14 lg:py-14">
          {/* Main Split: Left Editorial Copy + Right Staggered Portrait Service Cards */}
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-center lg:gap-8 my-auto">
            {/* Left Editorial Spotlight */}
            <div key={`copy-${activeSvc.id}`} className="gc-swipe-up lg:col-span-5 space-y-5">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#E6C56E]">
                <span>{activeSvc.category_name || 'Studio Craft Service'}</span>
                {activeSvc.delivery_days_min && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {activeSvc.delivery_days_min}
                      {activeSvc.delivery_days_max && activeSvc.delivery_days_max !== activeSvc.delivery_days_min
                        ? `–${activeSvc.delivery_days_max}`
                        : ''}{' '}
                      Days Delivery
                    </span>
                  </>
                )}
              </div>

              <h2 className="font-display text-3xl sm:text-5xl lg:text-[50px] xl:text-[56px] font-semibold uppercase leading-[1.03] tracking-[-0.015em] text-[#F5F0E6] text-balance">
                {activeSvc.name}
              </h2>

              <p className="max-w-md text-sm sm:text-[15px] leading-relaxed text-[#DFD9CE]/90 line-clamp-3">
                {activeSvc.short_description}
              </p>

              {/* Pricing baseline with optional strikethrough comparison */}
              <div className="flex flex-wrap items-baseline gap-3 pt-0.5">
                {activeSlide.originalPrice && (
                  <span className="font-mono text-sm text-[#B5AFA4]/80 line-through tabular-nums">
                    {activeSlide.originalPrice}
                  </span>
                )}
                <span className="font-mono text-base sm:text-lg font-semibold text-[#F5F0E6] tabular-nums">
                  {activeSlide.price.headline}
                </span>
                {activeSvc.promo_label && (
                  <span className="text-xs text-[#E6C56E]">
                    · {activeSvc.promo_label}
                  </span>
                )}
              </div>

              <div className="pt-2 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => onNavigate(`/services/${activeSvc.slug}`)}
                  className="group gc-swipe-glow royal-cta-primary inline-flex items-center gap-2.5 rounded-lg bg-[#D4AF37] px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.16em] text-[#0A0D0E] transition-all hover:bg-[#E2C05B] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>{activeSlide.price.isQuotable ? 'Request Custom Quote' : 'Explore Service'}</span>
                  <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/services')}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#DFD9CE] hover:text-[#D4AF37] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>View All Services</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Right Interactive Portrait Service Cards */}
            <div className="lg:col-span-7 flex items-center justify-start lg:justify-end">
              <div className="flex w-full lg:w-auto items-center justify-start lg:justify-end gap-3.5 sm:gap-4 overflow-x-auto lg:overflow-visible py-4 px-1">
                {slides.map((slide, idx) => {
                  const isActive = idx === safeIndex;
                  const svc = slide.service;
                  const hasFailed = Boolean(failedImages[svc.id]);

                  return (
                    <button
                      key={svc.id}
                      type="button"
                      onClick={() => {
                        if (isActive) {
                          onNavigate(`/services/${svc.slug}`);
                        } else {
                          setActiveIndex(idx);
                        }
                      }}
                      aria-label={
                        isActive
                          ? `Open ${svc.name} service details`
                          : `Preview ${svc.name} service`
                      }
                      aria-pressed={isActive}
                      className={`group relative shrink-0 overflow-hidden rounded-xl text-left transition-all duration-300 ease-out cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] ${
                        isActive
                          ? 'w-44 sm:w-48 lg:w-48 xl:w-52 aspect-[3/4] scale-[1.05] lg:scale-[1.08] z-20 ring-2 ring-[#D4AF37] shadow-[0_24px_48px_rgba(0,0,0,0.72)]'
                          : 'w-36 sm:w-40 lg:w-40 xl:w-44 aspect-[3/4] scale-95 opacity-80 hover:opacity-100 hover:scale-100 z-10 ring-1 ring-[#F5F0E6]/25 hover:ring-[#D4AF37]/60 shadow-[0_12px_28px_rgba(0,0,0,0.52)]'
                      }`}
                    >
                      {hasFailed ? (
                        <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#161C1E] via-[#0E1315] to-[#013839] p-4 text-center">
                          <Sparkles className="h-6 w-6 text-[#D4AF37]" />
                          <span className="mt-2 font-display text-sm text-[#F5F0E6]">{svc.name}</span>
                        </div>
                      ) : (
                        <img
                          src={slide.image}
                          alt={svc.name}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedImages((prev) => ({ ...prev, [svc.id]: true }))
                          }
                          className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                        />
                      )}

                      <div
                        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#07090B]/95 via-[#07090B]/35 to-transparent"
                        aria-hidden="true"
                      />

                      <div className="pointer-events-none absolute inset-x-0 bottom-0 p-3.5 sm:p-4">
                        <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.12em] text-[#F5F0E6] line-clamp-1">
                          {svc.name}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-[#E6C56E] tabular-nums line-clamp-1">
                          {slide.price.headline}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Bottom Centered Navigation Controls & Progress Indicator */}
          {slides.length > 1 && (
            <div className="mt-8 flex flex-col items-center gap-3">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handlePrev}
                  aria-label="Previous service slide"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#F5F0E6]/25 bg-[#0A0D0E]/75 text-[#F5F0E6] backdrop-blur-xs transition-colors hover:border-[#D4AF37] hover:text-[#D4AF37] cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={handleNext}
                  aria-label="Next service slide"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#F5F0E6]/25 bg-[#0A0D0E]/75 text-[#F5F0E6] backdrop-blur-xs transition-colors hover:border-[#D4AF37] hover:text-[#D4AF37] cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
              <div className="flex items-center gap-1.5" role="tablist" aria-label="Service slides">
                {slides.map((slide, idx) => {
                  const isActive = idx === safeIndex;
                  return (
                    <button
                      key={`dot-${slide.service.id}`}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      aria-label={`Show ${slide.service.name}`}
                      onClick={() => setActiveIndex(idx)}
                      className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                        isActive
                          ? 'w-7 bg-[#D4AF37]'
                          : 'w-2 bg-[#F5F0E6]/35 hover:bg-[#F5F0E6]/65'
                      }`}
                    />
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
