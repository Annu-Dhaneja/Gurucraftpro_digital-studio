import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  BookmarkCheck,
  Check,
  Copy,
  Heart,
  Layers,
  Lock,
  ShoppingBag,
  Sparkles,
  Star,
} from 'lucide-react';
import type { CustomerPublic } from '../../components/CustomerAuthFields.tsx';
import { PromptCheckoutModal } from '../../components/prompts/PromptCheckoutModal.tsx';
import { PromptSubNav } from '../../components/prompts/PromptSubNav.tsx';
import { RoyalCornerFlourishes } from '../../components/RoyalOrnament.tsx';
import { apiFetch } from '../../lib/api.ts';
import {
  getGuestPromptWishlist,
  toggleGuestPromptWishlist,
} from '../../lib/promptRazorpay.ts';
import type {
  AiPrompt,
  PromptCombo,
  PromptReview,
} from '../../shared/promptTypes.ts';

interface PromptDetailPageProps {
  slug: string;
  currentPath: string;
  customer: CustomerPublic | null;
  studioName: string;
  onCustomerChange: (cust: CustomerPublic | null) => void;
  onNavigate: (path: string) => void;
}

export function PromptDetailPage({
  slug,
  currentPath,
  customer,
  studioName,
  onCustomerChange,
  onNavigate,
}: PromptDetailPageProps) {
  const [prompt, setPrompt] = useState<AiPrompt | null>(null);
  const [reviews, setReviews] = useState<PromptReview[]>([]);
  const [relatedPrompts, setRelatedPrompts] = useState<AiPrompt[]>([]);
  const [combos, setCombos] = useState<PromptCombo[]>([]);
  const [activeImage, setActiveImage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [claimed, setClaimed] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [wishlistIds, setWishlistIds] = useState<number[]>(() => getGuestPromptWishlist());

  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewBusy, setReviewBusy] = useState(false);

  const [checkoutItem, setCheckoutItem] = useState<{
    itemType: 'prompt' | 'combo';
    refId: number;
    title: string;
    price: number;
    subtitle?: string;
  } | null>(null);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        prompt: AiPrompt;
        reviews: PromptReview[];
        relatedPrompts: AiPrompt[];
        combosContainingPrompt: PromptCombo[];
      }>(`/api/prompts/${encodeURIComponent(slug)}`);

      setPrompt(res.prompt);
      setReviews(res.reviews || []);
      setRelatedPrompts(res.relatedPrompts || []);
      setCombos(res.combosContainingPrompt || []);
      setActiveImage(
        res.prompt.preview_image || res.prompt.result_images?.[0] || null
      );

      if (customer) {
        apiFetch<{ wishlistIds: number[] }>('/api/prompts/me/wishlist')
          .then((w) => setWishlistIds(w.wishlistIds || []))
          .catch(() => {});
      }
    } catch {
      setPrompt(null);
    } finally {
      setLoading(false);
    }
  }, [slug, customer]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleCopyPrompt = async () => {
    if (!prompt || prompt.is_locked || !prompt.full_prompt) return;
    try {
      await navigator.clipboard.writeText(prompt.full_prompt);
      setCopied(true);
      setStatusMsg('Full prompt copied to clipboard.');
      apiFetch(`/api/prompts/${prompt.id}/copy-track`, { method: 'POST' }).catch(() => {});
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setStatusMsg('Copy permission unavailable in this browser.');
    }
  };

  const handleClaimFree = async () => {
    if (!prompt || prompt.is_free !== 1) return;
    if (!customer) {
      onNavigate('/prompts/login');
      return;
    }
    try {
      await apiFetch(`/api/prompts/${prompt.id}/claim-free`, { method: 'POST' });
      setClaimed(true);
      setStatusMsg('Saved inside My Library for instant access.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Could not save prompt.');
    }
  };

  const handleToggleWishlist = async () => {
    if (!prompt) return;
    if (customer) {
      const res = await apiFetch<{ wishlistIds: number[] }>('/api/prompts/me/wishlist', {
        method: 'POST',
        json: { promptId: prompt.id },
      });
      setWishlistIds(res.wishlistIds);
    } else {
      setWishlistIds(toggleGuestPromptWishlist(prompt.id));
    }
  };

  const handleSubmitReview = async (e: FormEvent) => {
    e.preventDefault();
    if (!prompt || !customer) return;
    setReviewBusy(true);
    try {
      const res = await apiFetch<{ reviews: PromptReview[] }>(`/api/prompts/${prompt.id}/reviews`, {
        method: 'POST',
        json: { rating: reviewRating, comment: reviewComment },
      });
      setReviews(res.reviews);
      setReviewComment('');
      setStatusMsg('Thank you — your review is now live.');
      await loadDetail();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Unable to submit review.');
    } finally {
      setReviewBusy(false);
    }
  };

  const gallery = prompt
    ? Array.from(
        new Set(
          [prompt.preview_image, ...(prompt.result_images || [])].filter(Boolean) as string[]
        )
      )
    : [];

  return (
    <div>
      <PromptSubNav
        currentPath={currentPath}
        onNavigate={onNavigate}
        isSignedIn={Boolean(customer)}
      />

      <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-10">
        <button
          type="button"
          onClick={() => onNavigate('/prompts')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4B463D] dark:text-[#B5AFA4] hover:text-[#8E6822] dark:hover:text-[#F5F0E6] cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to AI Prompt Store</span>
        </button>

        {loading ? (
          <div className="py-16 text-sm text-[#4B463D] dark:text-[#B5AFA4]">Loading prompt specifications...</div>
        ) : !prompt ? (
          <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-10 text-center space-y-3 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
            <p className="font-display text-2xl font-semibold">Prompt not found</p>
            <button
              type="button"
              onClick={() => onNavigate('/prompts')}
              className="rounded-md bg-[#121719] dark:bg-[#D4AF37] px-4 py-2 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E]"
            >
              Browse Prompt Store
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
            {/* Visual Result Gallery */}
            <div className="lg:col-span-6 space-y-4">
              <div className="overflow-hidden rounded-xl bg-[#0F1315] shadow-[0_14px_34px_rgba(0,0,0,0.38)]">
                {activeImage ? (
                  <img
                    src={activeImage}
                    alt={prompt.title}
                    referrerPolicy="no-referrer"
                    className="aspect-[4/3] w-full object-cover"
                  />
                ) : (
                  <div className="aspect-[4/3] flex flex-col items-center justify-center text-[#F5F0E6]">
                    <Sparkles className="h-10 w-10 mb-2 text-[#D4AF37]" />
                    <p className="text-xs uppercase tracking-widest">{prompt.platform_name}</p>
                  </div>
                )}
              </div>

              {gallery.length > 1 && (
                <div className="grid grid-cols-4 gap-2.5">
                  {gallery.map((url) => (
                    <button
                      key={url}
                      type="button"
                      onClick={() => setActiveImage(url)}
                      className={`overflow-hidden rounded-lg cursor-pointer transition-all ${
                        activeImage === url
                          ? 'ring-2 ring-[#D4AF37]'
                          : 'opacity-80 hover:opacity-100'
                      }`}
                    >
                      <img src={url} alt="" className="aspect-[4/3] w-full object-cover" />
                    </button>
                  ))}
                </div>
              )}

              {/* Prompt DNA Table */}
              <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-5 sm:p-6 space-y-3 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
                <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-[#8E6822] dark:text-[#D4AF37]">
                  Prompt DNA &amp; Technical Parameters
                </h2>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
                  <div>
                    <dt className="text-[#6E685D] dark:text-[#B5AFA4]">AI Platform</dt>
                    <dd className="font-medium text-[#14181A] dark:text-[#F5F0E6]">{prompt.platform_name}</dd>
                  </div>
                  <div>
                    <dt className="text-[#6E685D] dark:text-[#B5AFA4]">Difficulty</dt>
                    <dd className="font-medium text-[#14181A] dark:text-[#F5F0E6]">{prompt.difficulty}</dd>
                  </div>
                  <div>
                    <dt className="text-[#6E685D] dark:text-[#B5AFA4]">Purpose</dt>
                    <dd className="font-medium text-[#14181A] dark:text-[#F5F0E6]">{prompt.purpose || prompt.category_name}</dd>
                  </div>
                  <div>
                    <dt className="text-[#6E685D] dark:text-[#B5AFA4]">Aspect / Format</dt>
                    <dd className="font-medium text-[#14181A] dark:text-[#F5F0E6]">{prompt.dna_settings?.aspectRatio || 'Flexible'}</dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-[#6E685D] dark:text-[#B5AFA4]">Recommended Settings</dt>
                    <dd className="font-mono text-[11px] mt-0.5 text-[#8E6822] dark:text-[#DFC089]">
                      {prompt.dna_settings?.recommendedSettings || prompt.expected_output}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-[#6E685D] dark:text-[#B5AFA4]">Expected Output</dt>
                    <dd className="font-medium text-[#14181A] dark:text-[#F5F0E6]">{prompt.expected_output}</dd>
                  </div>
                </dl>
              </div>
            </div>

            {/* Right Column: Title, Lock / Unlock Box, Combos */}
            <div className="lg:col-span-6 space-y-6">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6E685D] dark:text-[#B5AFA4]">
                  <span>
                    {prompt.platform_name} · {prompt.category_name} · {prompt.version}
                  </span>
                  <span className="inline-flex items-center gap-1 tabular-nums text-[#14181A] dark:text-[#F5F0E6]">
                    <Star className="h-3.5 w-3.5 fill-[#D4AF37] text-[#D4AF37]" />
                    {prompt.rating_avg.toFixed(1)} ({prompt.rating_count} reviews)
                  </span>
                </div>

                <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#14181A] dark:text-[#F5F0E6] leading-tight">
                  {prompt.title}
                </h1>
                <p className="text-sm leading-relaxed text-[#4B463D] dark:text-[#B5AFA4]">
                  {prompt.short_description}
                </p>

                {prompt.tags.length > 0 && (
                  <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">
                    Tags: {prompt.tags.map((t) => `#${t}`).join('  ')}
                  </p>
                )}
              </div>

              {statusMsg && (
                <div className="rounded-lg bg-[#EFE9DA] dark:bg-[#121719] px-4 py-2.5 text-xs font-medium text-[#8E6822] dark:text-[#DFC089] shadow-sm">
                  {statusMsg}
                </div>
              )}

              {/* Full Prompt Access Area */}
              {prompt.is_unlocked && prompt.full_prompt ? (
                <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-5 sm:p-6 space-y-4 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8E6822] dark:text-[#DFC089]">
                      {prompt.is_free === 1 ? 'Free Prompt · Ready to Copy' : 'Purchased & Unlocked'}
                    </span>
                    <span className="text-xs text-[#6E685D] dark:text-[#B5AFA4] tabular-nums">
                      {prompt.copy_count} copies
                    </span>
                  </div>

                  <pre className="whitespace-pre-wrap rounded-lg bg-[#FAF7F0] dark:bg-[#0A0D0E] p-4 font-mono text-xs leading-relaxed text-[#14181A] dark:text-[#F5F0E6]">
                    {prompt.full_prompt}
                  </pre>

                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      onClick={handleCopyPrompt}
                      className="royal-cta-primary gc-swipe-glow inline-flex items-center gap-2 rounded-md bg-[#121719] dark:bg-[#D4AF37] px-4 py-2.5 text-xs font-semibold text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
                    >
                      {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                      <span>{copied ? 'Copied Prompt' : 'Copy Full Prompt'}</span>
                    </button>

                    {prompt.is_free === 1 && (
                      <button
                        type="button"
                        onClick={handleClaimFree}
                        className="inline-flex items-center gap-2 rounded-md border border-[#D8CEB8]/80 dark:border-[#D4AF37]/25 px-4 py-2.5 text-xs font-medium hover:border-[#8E6822] dark:hover:border-[#D4AF37] cursor-pointer"
                      >
                        <BookmarkCheck className="h-4 w-4" />
                        <span>{claimed ? 'Saved in My Library' : 'Save to My Library'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleToggleWishlist}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#D8CEB8]/80 dark:border-[#D4AF37]/25 px-3.5 py-2.5 text-xs font-medium cursor-pointer"
                    >
                      <Heart
                        className={`h-4 w-4 ${
                          wishlistIds.includes(prompt.id)
                            ? 'fill-[#D4AF37] text-[#D4AF37]'
                            : ''
                        }`}
                      />
                      <span>{wishlistIds.includes(prompt.id) ? 'Saved' : 'Wishlist'}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="royal-marble-surface relative overflow-hidden rounded-xl p-6 text-[#F5F0E6] space-y-4 shadow-[0_18px_45px_rgba(0,0,0,0.45)]">
                  <RoyalCornerFlourishes subtle />
                  <div className="relative z-10 space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#DFC089]">
                        <Lock className="h-4 w-4" />
                        <span>Premium Prompt Locked</span>
                      </span>
                      <span className="font-display text-2xl font-semibold tabular-nums text-[#D4AF37]">
                        ₹{prompt.price}
                      </span>
                    </div>

                    <p className="text-xs leading-relaxed text-[#DFD9CE]">
                      The complete engineered prompt text and negative/parameter variables stay locked on the server until verified Razorpay payment. Once unlocked, you also receive lifetime version updates inside My Library.
                    </p>

                    <div className="flex flex-wrap gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          setCheckoutItem({
                            itemType: 'prompt',
                            refId: prompt.id,
                            title: prompt.title,
                            price: prompt.price,
                            subtitle: `${prompt.platform_name} · Instant Library Unlock`,
                          })
                        }
                        className="royal-cta-primary gc-swipe-glow inline-flex items-center gap-2 rounded-md bg-[#D4AF37] px-5 py-2.5 text-xs font-semibold text-[#0A0D0E] hover:bg-[#E2C05B] cursor-pointer tabular-nums"
                      >
                        <ShoppingBag className="h-4 w-4" />
                        <span>Buy Now · Unlock for ₹{prompt.price}</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleToggleWishlist}
                        className="royal-cta-outline inline-flex items-center gap-1.5 rounded-md border border-[#F5F0E6]/25 px-4 py-2.5 text-xs font-medium text-[#F5F0E6] hover:border-[#D4AF37] cursor-pointer"
                      >
                        <Heart
                          className={`h-4 w-4 ${
                            wishlistIds.includes(prompt.id)
                              ? 'fill-[#D4AF37] text-[#D4AF37]'
                              : ''
                          }`}
                        />
                        <span>{wishlistIds.includes(prompt.id) ? 'Wishlisted' : 'Save to Wishlist'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {prompt.update_notes && (
                <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-4 sm:p-5 text-xs shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
                  <p className="font-semibold text-[#14181A] dark:text-[#D4AF37]">
                    Release Notes ({prompt.version})
                  </p>
                  <p className="mt-1 text-[#4B463D] dark:text-[#B5AFA4]">{prompt.update_notes}</p>
                </div>
              )}

              {combos.length > 0 && (
                <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-5 sm:p-6 space-y-3 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#8E6822] dark:text-[#D4AF37]">
                    <Layers className="h-4 w-4" />
                    <span>Included Inside Combo Bundles</span>
                  </div>
                  <div className="space-y-2.5">
                    {combos.map((c) => (
                      <div
                        key={c.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[#FAF7F0] dark:bg-[#0A0D0E] p-3 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-[#14181A] dark:text-[#F5F0E6]">{c.title}</p>
                          <p className="text-[#6E685D] dark:text-[#B5AFA4] tabular-nums">
                            {c.prompts.length} prompts · Value ₹{c.original_price}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setCheckoutItem({
                              itemType: 'combo',
                              refId: c.id,
                              title: c.title,
                              price: c.price,
                              subtitle: `Unlocks ${c.prompts.length} prompts`,
                            })
                          }
                          className="rounded-md bg-[#121719] dark:bg-[#D4AF37] px-3 py-1.5 text-xs font-semibold text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer tabular-nums"
                        >
                          Get Combo ₹{c.price}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Customer Reviews Band */}
      {prompt && (
        <section className="royal-band-teal">
          <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-7 space-y-4">
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                Creator Reviews ({reviews.length})
              </h2>
              {reviews.length === 0 ? (
                <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">
                  No written reviews yet. Be the first creator to leave feedback on this prompt.
                </p>
              ) : (
                <div className="space-y-3">
                  {reviews.map((rev) => (
                    <div
                      key={rev.id}
                      className="rounded-xl bg-white/95 dark:bg-[#121719] p-4 sm:p-5 space-y-1.5 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                          {rev.customer_name}
                        </span>
                        <span className="inline-flex items-center gap-1 tabular-nums text-[#8E6822] dark:text-[#D4AF37]">
                          <Star className="h-3.5 w-3.5 fill-[#D4AF37] text-[#D4AF37]" />
                          {rev.rating}.0
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-[#4B463D] dark:text-[#B5AFA4]">
                        {rev.comment}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-5 sm:p-6 space-y-4 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
                <h3 className="font-display text-xl font-semibold">Write a Review</h3>
                {!customer ? (
                  <div className="space-y-3 text-xs text-[#4B463D] dark:text-[#B5AFA4]">
                    <p>Sign in with your Gurucraftpro account to rate and review prompts.</p>
                    <button
                      type="button"
                      onClick={() => onNavigate('/prompts/login')}
                      className="rounded-md bg-[#121719] dark:bg-[#D4AF37] px-4 py-2 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
                    >
                      Sign In / Register
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleSubmitReview} className="space-y-3">
                    <select
                      value={reviewRating}
                      onChange={(e) => setReviewRating(Number(e.target.value))}
                      className="w-full rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
                    >
                      <option value={5}>5 Stars — Outstanding Results</option>
                      <option value={4}>4 Stars — Very Reliable</option>
                      <option value={3}>3 Stars — Good Baseline</option>
                      <option value={2}>2 Stars — Needs Tweaking</option>
                      <option value={1}>1 Star — Did Not Fit</option>
                    </select>
                    <textarea
                      rows={3}
                      required
                      value={reviewComment}
                      onChange={(e) => setReviewComment(e.target.value)}
                      placeholder="Share what model settings or outputs worked best..."
                      className="w-full rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={reviewBusy}
                      className="rounded-md bg-[#121719] dark:bg-[#D4AF37] px-4 py-2 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer disabled:opacity-50"
                    >
                      {reviewBusy ? 'Submitting...' : 'Post Review'}
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Related Prompts */}
      {prompt && relatedPrompts.length > 0 && (
        <section className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-12 space-y-5">
          <h2 className="font-display text-2xl sm:text-3xl font-semibold">Related Studio Prompts</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-5">
            {relatedPrompts.map((rp) => (
              <button
                key={rp.id}
                type="button"
                onClick={() => onNavigate(`/prompts/${rp.slug}`)}
                className="rounded-xl bg-white/95 dark:bg-[#121719] p-5 text-left shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)] hover:-translate-y-0.5 transition-all cursor-pointer"
              >
                <p className="text-[11px] text-[#6E685D] dark:text-[#B5AFA4]">
                  {rp.platform_name} · {rp.is_free === 1 ? 'Free' : `₹${rp.price}`}
                </p>
                <p className="mt-1 font-display text-lg font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                  {rp.title}
                </p>
              </button>
            ))}
          </div>
        </section>
      )}

      <PromptCheckoutModal
        item={checkoutItem}
        customer={customer}
        studioName={studioName}
        onCustomerChange={onCustomerChange}
        onClose={() => setCheckoutItem(null)}
        onUnlocked={async (order) => {
          setStatusMsg(`Order ${order.order_number} verified! Full prompt is now unlocked.`);
          await loadDetail();
        }}
      />
    </div>
  );
}
