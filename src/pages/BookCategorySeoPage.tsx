import { ArrowRight, Check } from 'lucide-react';
import { StudioMedia } from '../components/StudioMedia.tsx';
import { getServicePriceSummary } from '../lib/priceDisplay.ts';
import type { PortfolioItem, Service } from '../shared/types.ts';

export interface BookGenreSpec {
  slug: string;
  name: string;
  seoTitle: string;
  seoDescription: string;
  headline: string;
  summary: string;
  highlights: string[];
}

export const BOOK_CATEGORY_SPECS: Record<string, BookGenreSpec> = {
  fiction: {
    slug: 'fiction',
    name: 'Literary & Speculative Fiction Book Covers',
    seoTitle: 'Fiction Book Cover Design Services | Ebook & Print — BookCraft Studio',
    seoDescription:
      'Custom literary fiction, sci-fi, fantasy, and thriller book cover design engineered for retail thumbnails and print wraps.',
    headline: 'Genre-defining typography and atmospheric art for fiction authors.',
    summary:
      'From literary fiction cloth wraps to sweeping speculative series systems, BookCraft Studio calibrates focal hierarchy so your cover commands attention both at 120px Kindle thumbnail size and on bookstore shelves.',
    highlights: [
      'Genre-calibrated display typography & custom title lockups',
      'KDP, IngramSpark & offset print-ready CMYK spine calculation',
      'Series-ready visual grids across sequels and box sets',
    ],
  },
  romance: {
    slug: 'romance',
    name: 'Romance & Contemporary Fiction Book Covers',
    seoTitle: 'Romance Book Cover Design | Illustrated & Editorial — BookCraft Studio',
    seoDescription:
      'Bespoke romance book covers, illustrated special editions, and series typography by BookCraft Studio.',
    headline: 'Expressive typography and collector-worthy romance cover architecture.',
    summary:
      'Contemporary, historical, and romantasy editions crafted with refined serif script pairings, floral filigree, and discreet foil-ready collector jackets.',
    highlights: [
      'Subgenre-accurate mood & palette balancing',
      'Custom metallic foil & sprayed-edge coordination guidance',
      'Matching social launch teasers & reader swag bookmarks',
    ],
  },
  business: {
    slug: 'business',
    name: 'Business, Leadership & Nonfiction Book Covers',
    seoTitle: 'Business & Nonfiction Book Cover Design — BookCraft Studio',
    seoDescription:
      'Executive nonfiction, memoir, and business book cover design with authoritative Swiss-editorial typography.',
    headline: 'Authoritative cover design built for thought leaders and keynote authors.',
    summary:
      'High-trust editorial covers combining architectural typography, crisp negative space, and cohesive author branding kits for speaking engagements and press kits.',
    highlights: [
      'High-legibility subtitle hierarchy for Amazon & LinkedIn previews',
      'Matching author business cards, media one-sheets & keynote banners',
      'Hardcover dust-jacket flaps & endorsement layout',
    ],
  },
  spiritual: {
    slug: 'spiritual',
    name: 'Spiritual, Mindfulness & Philosophy Book Covers',
    seoTitle: 'Spiritual & Mindfulness Book Cover Design — BookCraft Studio',
    seoDescription:
      'Serene editorial cover design for spiritual, wellness, and philosophical publications.',
    headline: 'Timeless visual poise for spiritual texts and contemplative works.',
    summary:
      'Balanced sacred geometry, fine botanical linework, and warm ivory/midnight palettes engineered for devotional volumes, meditation guides, and keepsake hardcover editions.',
    highlights: [
      'Tactile linen & gold-foil jacket preparation',
      'Multilingual / bilingual title integration on custom brief',
      'Accompanying archival journals and devotional bookmarks',
    ],
  },
  educational: {
    slug: 'educational',
    name: 'Educational, Academic & Workbook Covers',
    seoTitle: 'Educational & Academic Book Cover Design — BookCraft Studio',
    seoDescription:
      'Clean institutional cover systems for textbooks, study guides, academic monographs, and workbooks.',
    headline: 'Structured series clarity for textbooks, curricula, and workbooks.',
    summary:
      'Consistent color-coded edition systems designed for academic presses, training institutes, and multi-grade curriculum series.',
    highlights: [
      'Clear subject-level numbering and series spine markers',
      'Durable matte/gloss cover wrap calibration',
      'Matching institutional certificates and study stationery',
    ],
  },
  childrens: {
    slug: 'childrens',
    name: "Children's & Illustrated Book Covers",
    seoTitle: "Children's Book Cover & Illustrated Edition Design — BookCraft Studio",
    seoDescription:
      "Bespoke children's picture book and middle-grade cover design commissioned with custom art direction.",
    headline: 'Storybook warmth, expressive lettering, and collector picture-book wraps.',
    summary:
      'Tailored trim sizes (8.5x8.5 square, landscape, or hardcover board) pairing original commissioned illustration with inviting hand-balanced display titles.',
    highlights: [
      'Square & landscape hardcover casewrap preparation',
      'Sketch and color-study milestone approvals',
      'Classroom reading posters & bookmark companion sets',
    ],
  },
};

interface BookCategorySeoPageProps {
  slug: string;
  services: Service[];
  portfolio: PortfolioItem[];
  onNavigate: (path: string) => void;
}

export function BookCategorySeoPage({
  slug,
  services,
  portfolio,
  onNavigate,
}: BookCategorySeoPageProps) {
  const spec = BOOK_CATEGORY_SPECS[slug];
  if (!spec) {
    return (
      <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-16">
        <h1 className="font-display text-3xl font-semibold">Specialty Category Not Found</h1>
        <button
          type="button"
          onClick={() => onNavigate('/services')}
          className="mt-4 rounded-lg bg-[#121719] dark:bg-[#D4AF37] px-4 py-2 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
        >
          View All Book Cover Services
        </button>
      </div>
    );
  }

  const coverServices = services.filter((s) => s.category_slug === 'book-cover-design');

  return (
    <div className="w-full">
      <section className="royal-band-charcoal">
        <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-12 space-y-6">
          <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-[#6E685D] dark:text-[#B5AFA4]">
            <button type="button" onClick={() => onNavigate('/')} className="hover:text-[#8E6822] dark:hover:text-[#D4AF37] cursor-pointer">
              Home
            </button>
            <span aria-hidden="true">/</span>
            <button type="button" onClick={() => onNavigate('/services')} className="hover:text-[#8E6822] dark:hover:text-[#D4AF37] cursor-pointer">
              Book Cover Design
            </button>
            <span aria-hidden="true">/</span>
            <span className="text-[#14181A] dark:text-[#F5F0E6] font-medium">{spec.name}</span>
          </nav>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#8E6822] dark:text-[#D4AF37]">
              BookCraft Studio · Genre Architecture
            </p>
            <h1 className="mt-2 font-display text-4xl font-semibold text-[#14181A] dark:text-[#F5F0E6] sm:text-5xl text-balance">
              {spec.name}
            </h1>
            <p className="mt-3 max-w-2xl font-editorial italic text-xl text-[#14181A] dark:text-[#D4AF37]">
              {spec.headline}
            </p>
            <p className="mt-4 max-w-3xl text-sm leading-relaxed text-[#4B463D] dark:text-[#B5AFA4]">
              {spec.summary}
            </p>
            <ul className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
              {spec.highlights.map((h, i) => (
                <li
                  key={i}
                  className="flex items-start gap-2.5 rounded-xl bg-white/95 dark:bg-[#121719] p-4 text-xs leading-relaxed shadow-[0_6px_20px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_28px_rgba(0,0,0,0.34)]"
                >
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#D4AF37]" />
                  <span>{h}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-12 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="font-display text-3xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
            Available Cover Packages &amp; Pricing
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('/services')}
            className="text-xs font-medium text-[#8E6822] dark:text-[#D4AF37] hover:underline cursor-pointer"
          >
            Open Full Rate Schedule →
          </button>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {coverServices.map((svc) => {
            const sum = getServicePriceSummary(svc);
            return (
              <div
                key={svc.id}
                className="flex flex-col justify-between rounded-xl bg-white/95 dark:bg-[#121719] p-6 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)] transition-all hover:-translate-y-0.5"
              >
                <div>
                  <h3 className="font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                    {svc.name}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#4B463D] dark:text-[#B5AFA4]">
                    {svc.short_description}
                  </p>
                </div>
                <div className="mt-5 flex items-center justify-between pt-4">
                  <div>
                    <p className="font-mono text-sm font-semibold tabular-nums">{sum.headline}</p>
                    <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">{sum.subline}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate(`/services/${svc.slug}`)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#121719] dark:bg-[#D4AF37] px-3.5 py-2 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
                  >
                    <span>Configure</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {portfolio.length > 0 && (
        <section className="royal-band-teal">
          <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-12 space-y-6">
            <h2 className="font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
              Studio Cover Specimens
            </h2>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              {portfolio.slice(0, 3).map((item) => (
                <div
                  key={item.id}
                  className="overflow-hidden rounded-xl bg-white/95 dark:bg-[#121719] shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]"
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
                    <p className="mt-1 text-sm font-semibold text-[#14181A] dark:text-[#F5F0E6]">{item.title}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
