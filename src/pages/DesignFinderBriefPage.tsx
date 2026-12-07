import { useMemo, useState, type FormEvent } from 'react';
import { ArrowRight, CheckCircle2, Copy, Download, Sparkles } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import {
  getInvitationPriceSummary,
  getProductPriceSummary,
  getServicePriceSummary,
} from '../lib/priceDisplay.ts';
import type {
  ContactInquiry,
  CustomProduct,
  InvitationDesign,
  Service,
} from '../shared/types.ts';

interface DesignFinderBriefPageProps {
  services: Service[];
  products: CustomProduct[];
  invitations: InvitationDesign[];
  onNavigate: (path: string) => void;
}

type ProjectFocus = 'all' | 'cover' | 'product' | 'invitation' | 'branding';

export function DesignFinderBriefPage({
  services,
  products,
  invitations,
  onNavigate,
}: DesignFinderBriefPageProps) {
  const [focus, setFocus] = useState<ProjectFocus>('all');
  const [pricingPreference, setPricingPreference] = useState<'all' | 'instant' | 'quote'>('all');
  const [keyword, setKeyword] = useState('');

  // Interactive Brief Builder
  const [projectTitle, setProjectTitle] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [genreOrOccasion, setGenreOrOccasion] = useState('Literary Fiction');
  const [visualTone, setVisualTone] = useState('Editorial Royal & Minimal Gold');
  const [targetTimeline, setTargetTimeline] = useState('Standard 5–7 Business Days');
  const [deliverablesNeeded, setDeliverablesNeeded] = useState(
    'Front cover, full print paperback wrap, 3D promotional mockup'
  );
  const [notes, setNotes] = useState('');
  const [copied, setCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [inquiryResult, setInquiryResult] = useState<ContactInquiry | null>(null);
  const [error, setError] = useState<string | null>(null);

  const matchedRecommendations = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    const list: Array<{
      kind: 'Service' | 'Custom Product' | 'Invitation';
      title: string;
      subtitle: string;
      price: string;
      isQuotable: boolean;
      path: string;
    }> = [];

    if (focus === 'all' || focus === 'cover' || focus === 'branding') {
      for (const s of services) {
        const hay = `${s.name} ${s.category_name || ''} ${s.short_description}`.toLowerCase();
        if (q && !hay.includes(q)) continue;
        if (focus === 'cover' && !hay.includes('cover')) continue;
        if (focus === 'branding' && !hay.includes('brand') && !hay.includes('promo') && !hay.includes('social'))
          continue;
        const p = getServicePriceSummary(s);
        if (pricingPreference === 'instant' && p.isQuotable) continue;
        if (pricingPreference === 'quote' && !p.isQuotable) continue;
        list.push({
          kind: 'Service',
          title: s.name,
          subtitle: s.category_name || 'Design Service',
          price: p.headline,
          isQuotable: p.isQuotable,
          path: `/services/${s.slug}`,
        });
      }
    }

    if (focus === 'all' || focus === 'product') {
      for (const pr of products) {
        const hay = `${pr.name} ${pr.category_name || ''} ${pr.description}`.toLowerCase();
        if (q && !hay.includes(q)) continue;
        const p = getProductPriceSummary(pr);
        if (pricingPreference === 'instant' && p.isQuotable) continue;
        if (pricingPreference === 'quote' && !p.isQuotable) continue;
        list.push({
          kind: 'Custom Product',
          title: pr.name,
          subtitle: pr.category_name || 'Custom Product',
          price: p.headline,
          isQuotable: p.isQuotable,
          path: `/products/${pr.slug}`,
        });
      }
    }

    if (focus === 'all' || focus === 'invitation') {
      for (const inv of invitations) {
        const hay = `${inv.title} ${inv.category_name || ''} ${inv.style_tag} ${inv.short_description}`.toLowerCase();
        if (q && !hay.includes(q)) continue;
        const p = getInvitationPriceSummary(inv);
        if (pricingPreference === 'instant' && p.isQuotable) continue;
        if (pricingPreference === 'quote' && !p.isQuotable) continue;
        list.push({
          kind: 'Invitation',
          title: inv.title,
          subtitle: `${inv.category_name || 'Invitation Studio'} · ${inv.style_tag}`,
          price: p.headline,
          isQuotable: p.isQuotable,
          path: `/invitations/${inv.slug}`,
        });
      }
    }

    return list.slice(0, 9);
  }, [services, products, invitations, focus, pricingPreference, keyword]);

  const compiledBrief = [
    'BOOKCRAFT STUDIO BY GURUCRAFTPRO — CREATIVE BRIEF',
    `Project Title: ${projectTitle || '(Untitled Project)'}`,
    `Client Name: ${clientName || '(Not specified)'}`,
    `Genre / Occasion: ${genreOrOccasion}`,
    `Visual Direction: ${visualTone}`,
    `Target Timeline: ${targetTimeline}`,
    `Deliverables / Specs: ${deliverablesNeeded}`,
    `Notes & Synopsis: ${notes || '(None provided)'}`,
  ].join('\n');

  const handleCopyBrief = async () => {
    try {
      await navigator.clipboard.writeText(compiledBrief);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleDownloadBrief = () => {
    const blob = new Blob([compiledBrief], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `BookCraft-Brief-${(projectTitle || 'Custom').replace(/[^a-z0-9]+/gi, '-')}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSubmitBriefInquiry = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('fullName', clientName);
      fd.append('email', clientEmail);
      fd.append('subject', `Custom Design Brief: ${projectTitle || genreOrOccasion}`);
      fd.append('message', compiledBrief);
      const res = await apiFetch<{ inquiry: ContactInquiry }>('/api/contact-inquiries', {
        method: 'POST',
        body: fd,
      });
      setInquiryResult(res.inquiry);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send brief.');
    } finally {
      setSubmitting(false);
    }
  };

  const inputCls =
    'mt-1 w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#0A0D0E] px-3 py-2 text-xs text-[#14181A] dark:text-[#F5F0E6] focus:border-[#D4AF37] focus:outline-none';

  return (
    <div className="w-full">
      <section className="royal-band-charcoal">
        <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-12">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-[#8E6822] dark:text-[#D4AF37]">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Smart Design Finder &amp; Brief Studio</span>
          </div>
          <h1 className="mt-2 font-display text-4xl sm:text-5xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
            Find Your Ideal Commission or Build a Brief
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#4B463D] dark:text-[#B5AFA4]">
            Filter our live catalog of design services, custom-made stationery products, and invitations—or compose a structured creative brief directly for our editorial studio.
          </p>
        </div>
      </section>

      {/* Part 1: Live Catalog Recommendation Finder */}
      <section className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-12 space-y-6">
        <div className="grid grid-cols-1 gap-4 rounded-xl bg-white/95 dark:bg-[#121719] p-5 md:grid-cols-12 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
          <div className="md:col-span-5">
            <label className="block text-xs font-medium">Project Category</label>
            <select
              value={focus}
              onChange={(e) => setFocus(e.target.value as ProjectFocus)}
              className={inputCls}
            >
              <option value="all">Everything in Studio</option>
              <option value="cover">Book Cover Design</option>
              <option value="branding">Author Branding &amp; Promotion</option>
              <option value="product">Custom-Made Products &amp; Merch</option>
              <option value="invitation">Invitations &amp; Event Suites</option>
            </select>
          </div>
          <div className="md:col-span-3">
            <label className="block text-xs font-medium">Pricing Mode</label>
            <select
              value={pricingPreference}
              onChange={(e) => setPricingPreference(e.target.value as 'all' | 'instant' | 'quote')}
              className={inputCls}
            >
              <option value="all">All Pricing Options</option>
              <option value="instant">Instant Calculated Pricing</option>
              <option value="quote">Bespoke Quote Commissions</option>
            </select>
          </div>
          <div className="md:col-span-4">
            <label className="block text-xs font-medium">Keyword / Style</label>
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="e.g., linen, foil, fantasy, wedding..."
              className={inputCls}
            />
          </div>
        </div>

        {matchedRecommendations.length === 0 ? (
          <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-8 text-center text-sm text-[#4B463D] dark:text-[#B5AFA4] shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
            No catalog entries match those filters. Use the Creative Brief Builder below to send a custom specification directly to our studio desk.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {matchedRecommendations.map((item) => (
              <div
                key={`${item.kind}-${item.path}`}
                className="flex flex-col justify-between rounded-xl bg-white/95 dark:bg-[#121719] p-5 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)] transition-all hover:-translate-y-0.5"
              >
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8E6822] dark:text-[#D4AF37]">
                    {item.kind} · {item.subtitle}
                  </p>
                  <h2 className="mt-1 font-display text-xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                    {item.title}
                  </h2>
                </div>
                <div className="mt-4 flex items-center justify-between pt-3">
                  <span className="font-mono text-xs font-semibold tabular-nums">{item.price}</span>
                  <button
                    type="button"
                    onClick={() => onNavigate(item.path)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#121719] dark:bg-[#D4AF37] px-3 py-1.5 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
                  >
                    <span>{item.isQuotable ? 'Request Quote' : 'Open'}</span>
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Part 2: Interactive Design Brief Builder */}
      <section className="royal-band-teal">
        <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-4 rounded-xl bg-white/95 dark:bg-[#121719] p-6 sm:p-7 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
          <h2 className="font-display text-2xl font-semibold">Custom Design Brief Builder</h2>
          <p className="text-xs text-[#4B463D] dark:text-[#B5AFA4]">
            Build a clear creative specification you can download for your records or submit directly to BookCraft Studio.
          </p>

          <form onSubmit={handleSubmitBriefInquiry} className="space-y-4">
            {error && (
              <div className="rounded border border-red-400/60 bg-red-50 dark:bg-red-950/50 px-3 py-2 text-xs text-red-800 dark:text-red-200">
                {error}
              </div>
            )}
            {inquiryResult && (
              <div className="rounded border border-emerald-400/60 bg-emerald-50 dark:bg-emerald-950/30 p-4 text-xs text-emerald-900 dark:text-emerald-200 space-y-1">
                <div className="flex items-center gap-2 font-semibold">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Brief Logged · {inquiryResult.inquiry_number}</span>
                </div>
                <p>Our editorial team has received your brief and will reply to {inquiryResult.email}.</p>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium">Project / Book Title *</label>
                <input
                  type="text"
                  required
                  value={projectTitle}
                  onChange={(e) => setProjectTitle(e.target.value)}
                  placeholder="e.g., The Midnight Archivist"
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs font-medium">Genre or Occasion</label>
                <input
                  type="text"
                  value={genreOrOccasion}
                  onChange={(e) => setGenreOrOccasion(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs font-medium">Your Name *</label>
                <input
                  type="text"
                  required
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs font-medium">Your Email *</label>
                <input
                  type="email"
                  required
                  value={clientEmail}
                  onChange={(e) => setClientEmail(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs font-medium">Visual Direction</label>
                <input
                  type="text"
                  value={visualTone}
                  onChange={(e) => setVisualTone(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs font-medium">Target Timeline</label>
                <input
                  type="text"
                  value={targetTimeline}
                  onChange={(e) => setTargetTimeline(e.target.value)}
                  className={inputCls}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium">Deliverables &amp; Print Specs</label>
              <input
                type="text"
                value={deliverablesNeeded}
                onChange={(e) => setDeliverablesNeeded(e.target.value)}
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-xs font-medium">Creative Notes &amp; References</label>
              <textarea
                rows={4}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Describe mood, trim dimensions, paper preferences, or comparable titles..."
                className={inputCls}
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-md bg-[#121719] dark:bg-[#D4AF37] px-5 py-2.5 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Sending Brief...' : 'Submit Brief to Studio Desk'}
            </button>
          </form>
        </div>

        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-6 sm:p-7 space-y-4 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-xl font-semibold">Formatted Brief Preview</h3>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleCopyBrief}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#FAF7F0] dark:bg-[#171D20] px-2.5 py-1 text-[11px] font-medium cursor-pointer hover:text-[#D4AF37]"
                >
                  <Copy className="h-3 w-3" />
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadBrief}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#FAF7F0] dark:bg-[#171D20] px-2.5 py-1 text-[11px] font-medium cursor-pointer hover:text-[#D4AF37]"
                >
                  <Download className="h-3 w-3" />
                  <span>.TXT</span>
                </button>
              </div>
            </div>
            <pre className="whitespace-pre-wrap rounded-lg bg-[#FAF7F0] dark:bg-[#0F1315] p-4 font-mono text-[11px] leading-relaxed text-[#14181A] dark:text-[#DFD9CE]">
              {compiledBrief}
            </pre>
          </div>
        </div>
        </div>
      </section>
    </div>
  );
}
