import { ArrowRight, Check } from 'lucide-react';
import { RoyalCornerFlourishes } from '../components/RoyalOrnament.tsx';
import { StudioMedia } from '../components/StudioMedia.tsx';
import type {
  AboutSettings,
  StudioGalleryItem,
  StudioTeamMember,
} from '../shared/types.ts';

interface AboutUsPageProps {
  aboutSettings: AboutSettings;
  studioGallery: StudioGalleryItem[];
  teamMembers: StudioTeamMember[];
  onNavigate: (path: string) => void;
}

const PROCESS_STEPS = [
  {
    step: '01',
    title: 'Discover',
    desc: 'We review your manuscript synopsis, occasion theme, brand tone, and practical print or digital specifications.',
  },
  {
    step: '02',
    title: 'Concept',
    desc: 'Typography systems, focal compositions, paper stock or colour palettes, and visual directions are mapped with clarity.',
  },
  {
    step: '03',
    title: 'Design',
    desc: 'High-resolution artwork, bespoke stationery proofs, or interactive invitation previews are crafted by studio designers.',
  },
  {
    step: '04',
    title: 'Refine',
    desc: 'Structured revision rounds inside your order portal ensure every detail aligns with your creative brief.',
  },
  {
    step: '05',
    title: 'Deliver',
    desc: 'Press-ready CMYK PDFs, spine wraps, social promotion kits, or finished custom products arrive tracked end-to-end.',
  },
];

export function AboutUsPage({
  aboutSettings,
  studioGallery,
  teamMembers,
  onNavigate,
}: AboutUsPageProps) {
  const principles = aboutSettings.principles || [];
  const differentiators = aboutSettings.differentiators || [];

  return (
    <div className="w-full max-w-full">
      {/* Editorial Hero */}
      <section className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-14 lg:py-20">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7 space-y-5">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#8E6822] dark:text-[#D4AF37]">
              About BookCraft Studio · GurucraftPro
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-semibold leading-[1.08] tracking-tight text-[#14181A] dark:text-[#F5F0E6] text-balance">
              {aboutSettings.heroHeadline || 'Beyond Design. We Create Meaningful Impressions.'}
            </h1>
            <p className="max-w-2xl text-base leading-relaxed text-[#4B463D] dark:text-[#B5AFA4]">
              {aboutSettings.heroSubheadline}
            </p>
            <div className="pt-2 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigate('/design-finder')}
                className="royal-cta-primary inline-flex items-center gap-2 rounded-lg bg-[#121719] dark:bg-[#D4AF37] px-5 py-3 text-sm font-medium text-[#F5F0E6] dark:text-[#0A0D0E] hover:bg-[#1E2528] dark:hover:bg-[#E2C05B] cursor-pointer"
              >
                <span>Start a Custom Brief</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/portfolio')}
                className="royal-cta-outline rounded-lg border border-[#D8CEB8]/70 dark:border-[#D4AF37]/35 bg-white dark:bg-[#121719] px-5 py-3 text-sm font-medium text-[#14181A] dark:text-[#F5F0E6] hover:border-[#D4AF37] cursor-pointer"
              >
                Explore Studio Creations
              </button>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="overflow-hidden rounded-xl shadow-[0_14px_36px_rgba(0,0,0,0.35)]">
              <img
                src="/src/assets/images/hero_bookcraft_studio_1795839505877.jpg"
                alt="BookCraft Studio atelier desk and bound hardcover proofs"
                referrerPolicy="no-referrer"
                className="aspect-[4/3] w-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Why BookCraft Studio Exists */}
      <section className="royal-band-charcoal w-full max-w-full">
        <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-16 grid grid-cols-1 gap-10 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#8E6822] dark:text-[#D4AF37]">
              Studio Foundation
            </p>
            <h2 className="mt-2 font-display text-3xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
              {aboutSettings.storyTitle || 'Why BookCraft Studio Exists'}
            </h2>
          </div>
          <div className="lg:col-span-8 space-y-4">
            <p className="text-base leading-relaxed text-[#14181A] dark:text-[#DFD9CE]">
              {aboutSettings.storyBody}
            </p>
            <p className="font-editorial italic text-xl text-[#8E6822] dark:text-[#D4AF37]">
              “Every Great Story Deserves a Beautiful Cover.”
            </p>
          </div>
        </div>
      </section>

      {/* 4 Philosophy / Principle Cards */}
      {principles.length > 0 && (
        <section className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-16">
          <div className="pb-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#8E6822] dark:text-[#D4AF37]">
              Creative Philosophy
            </p>
            <h2 className="mt-1 font-display text-3xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
              Four Pillars of Studio Craft
            </h2>
          </div>
          <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {principles.map((p, idx) => (
              <div
                key={p.title}
                className="gc-card-swipe rounded-xl bg-white/95 dark:bg-[#121719] shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)] p-6"
              >
                <p className="font-mono text-xs text-[#8E6822] dark:text-[#D4AF37] tabular-nums">
                  0{idx + 1}
                </p>
                <h3 className="mt-2 font-display text-xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                  {p.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#4B463D] dark:text-[#B5AFA4]">
                  {p.description}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Split What Makes Us Different */}
      <section className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-10">
        <div className="grid grid-cols-1 gap-10 rounded-xl bg-white/95 dark:bg-[#121719] shadow-[0_12px_36px_rgba(0,0,0,0.28)] p-8 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-6 overflow-hidden rounded-md">
            <img
              src="/src/assets/images/product_author_branding_kit_1795839506653.jpg"
              alt="BookCraft Studio branding stationery and foil finishing"
              referrerPolicy="no-referrer"
              className="aspect-[4/3] w-full object-cover"
            />
          </div>
          <div className="lg:col-span-6 space-y-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#8E6822] dark:text-[#D4AF37]">
                Studio Distinction
              </p>
              <h2 className="mt-1 font-display text-3xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                {aboutSettings.differentiatorsTitle || 'What Makes Us Different'}
              </h2>
            </div>
            <ul className="space-y-3">
              {differentiators.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-3 text-sm leading-relaxed text-[#14181A] dark:text-[#DFD9CE]"
                >
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#D4AF37]/50 text-[#8E6822] dark:text-[#D4AF37]">
                    <Check className="h-3 w-3" />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* 5-Step Process Timeline */}
      <section className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-16">
        <div className="pb-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#8E6822] dark:text-[#D4AF37]">
            Production Workflow
          </p>
          <h2 className="mt-1 font-display text-3xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
            From Brief to Press-Ready Delivery
          </h2>
        </div>
        <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-5">
          {PROCESS_STEPS.map((st) => (
            <div
              key={st.step}
              className="gc-card-swipe rounded-xl bg-white/95 dark:bg-[#121719] shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)] p-5"
            >
              <p className="font-mono text-xs font-semibold text-[#8E6822] dark:text-[#D4AF37] tabular-nums">
                {st.step}
              </p>
              <h3 className="mt-2 font-display text-xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                {st.title}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#4B463D] dark:text-[#B5AFA4]">
                {st.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Behind the Studio Gallery */}
      {studioGallery.length > 0 && (
        <section className="royal-band-teal w-full max-w-full">
          <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-16">
            <div className="pb-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#8E6822] dark:text-[#D4AF37]">
                Inside the Atelier
              </p>
              <h2 className="mt-1 font-display text-3xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                Behind the Studio
              </h2>
            </div>
            <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
              {studioGallery.map((item) => (
                <div
                  key={item.id}
                  className="gc-card-swipe overflow-hidden rounded-xl bg-white/95 dark:bg-[#121719] shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]"
                >
                  <StudioMedia
                    src={item.image_url}
                    alt={item.title}
                    title={item.title}
                    aspectClass="aspect-[4/3]"
                  />
                  <div className="p-4">
                    <h3 className="font-display text-lg font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                      {item.title}
                    </h3>
                    {item.caption && (
                      <p className="mt-1 text-xs leading-relaxed text-[#4B463D] dark:text-[#B5AFA4]">
                        {item.caption}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Team Section — Rendered ONLY if Admin added published members */}
      {teamMembers.length > 0 && (
        <section className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-16">
          <div className="pb-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#8E6822] dark:text-[#D4AF37]">
              Studio Leadership
            </p>
            <h2 className="mt-1 font-display text-3xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
              Meet the Craftspeople
            </h2>
          </div>
          <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {teamMembers.map((member) => (
              <div
                key={member.id}
                className="gc-card-swipe overflow-hidden rounded-xl bg-white/95 dark:bg-[#121719] shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]"
              >
                <StudioMedia
                  src={member.photo_url}
                  alt={member.full_name}
                  title={member.full_name}
                  aspectClass="aspect-[4/3]"
                />
                <div className="p-5">
                  <p className="text-xs font-medium text-[#8E6822] dark:text-[#D4AF37]">
                    {member.role_title}
                  </p>
                  <h3 className="mt-1 font-display text-xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                    {member.full_name}
                  </h3>
                  {member.bio && (
                    <p className="mt-2 text-xs leading-relaxed text-[#4B463D] dark:text-[#B5AFA4]">
                      {member.bio}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Promise CTA */}
      <section className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-14">
        <div className="royal-marble-surface relative overflow-hidden rounded-xl border border-[#D4AF37]/25 px-8 py-14 text-center text-[#F5F0E6] shadow-[0_18px_48px_rgba(0,0,0,0.42)]">
          <RoyalCornerFlourishes />
          <div className="relative z-10">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#D4AF37]">
              The GurucraftPro Standard
            </p>
            <h2 className="mt-3 font-display text-3xl sm:text-4xl font-semibold max-w-2xl mx-auto text-balance text-[#F5F0E6]">
              {aboutSettings.promiseHeadline ||
                'Commission designs crafted with clarity, discipline, and timeless restraint.'}
            </h2>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('/design-finder')}
                className="royal-cta-primary rounded-md bg-[#D4AF37] px-6 py-3 text-sm font-semibold text-[#0A0D0E] hover:bg-[#E2C05B] cursor-pointer"
              >
                {aboutSettings.promiseCtaLabel || 'Begin Your Custom Commission'}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/contact')}
                className="royal-cta-outline rounded-md border border-[#D4AF37]/48 px-6 py-3 text-sm font-medium text-[#F5F0E6] hover:bg-[#F5F0E6]/10 cursor-pointer"
              >
                Contact Studio Desk
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
