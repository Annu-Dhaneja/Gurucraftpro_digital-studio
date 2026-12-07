import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, Layers, Search, Sparkles, Star, Wand2 } from 'lucide-react';
import type { CustomerPublic } from '../../components/CustomerAuthFields.tsx';
import { PromptCard } from '../../components/prompts/PromptCard.tsx';
import { PromptCheckoutModal } from '../../components/prompts/PromptCheckoutModal.tsx';
import { PromptSubNav } from '../../components/prompts/PromptSubNav.tsx';
import { RoyalCornerFlourishes } from '../../components/RoyalOrnament.tsx';
import { apiFetch } from '../../lib/api.ts';
import {
  getGuestPromptWishlist,
  toggleGuestPromptWishlist,
} from '../../lib/promptRazorpay.ts';
import type {
  AiPlatform,
  AiPrompt,
  PromptCategory,
  PromptCollection,
  PromptOrder,
} from '../../shared/promptTypes.ts';

interface PromptStorePageProps {
  mode: 'all' | 'free' | 'premium';
  currentPath: string;
  customer: CustomerPublic | null;
  studioName: string;
  onCustomerChange: (cust: CustomerPublic | null) => void;
  onNavigate: (path: string) => void;
}

export function PromptStorePage({
  mode,
  currentPath,
  customer,
  studioName,
  onCustomerChange,
  onNavigate,
}: PromptStorePageProps) {
  const [platforms, setPlatforms] = useState<AiPlatform[]>([]);
  const [categories, setCategories] = useState<PromptCategory[]>([]);
  const [prompts, setPrompts] = useState<AiPrompt[]>([]);
  const [promptOfTheDay, setPromptOfTheDay] = useState<AiPrompt | null>(null);
  const [collections, setCollections] = useState<PromptCollection[]>([]);
  const [wishlistIds, setWishlistIds] = useState<number[]>(() => getGuestPromptWishlist());
  const [unreadUpdates, setUnreadUpdates] = useState(0);

  const [search, setSearch] = useState('');
  const [platformSlug, setPlatformSlug] = useState('all');
  const [categorySlug, setCategorySlug] = useState('all');
  const [difficulty, setDifficulty] = useState('all');
  const [maxPrice, setMaxPrice] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  const [checkoutItem, setCheckoutItem] = useState<{
    itemType: 'prompt' | 'combo';
    refId: number;
    title: string;
    price: number;
    subtitle?: string;
  } | null>(null);

  const [stats, setStats] = useState({
    totalPrompts: 0,
    freePrompts: 0,
    premiumPrompts: 0,
    totalCombos: 0,
  });

  const loadMarketplace = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (mode === 'free') qs.set('type', 'free');
      if (mode === 'premium') qs.set('type', 'premium');
      if (search.trim()) qs.set('search', search.trim());
      if (platformSlug !== 'all') qs.set('platform', platformSlug);
      if (categorySlug !== 'all') qs.set('category', categorySlug);
      if (difficulty !== 'all') qs.set('difficulty', difficulty);
      if (maxPrice !== 'all') qs.set('maxPrice', maxPrice);

      const [cfgRes, promptRes, collRes] = await Promise.all([
        apiFetch<{
          platforms: AiPlatform[];
          categories: PromptCategory[];
          stats: typeof stats;
          wishlistIds: number[];
        }>('/api/prompts/config'),
        apiFetch<{ prompts: AiPrompt[]; promptOfTheDay: AiPrompt | null }>(
          `/api/prompts?${qs.toString()}`
        ),
        apiFetch<{ collections: PromptCollection[] }>('/api/prompts/collections'),
      ]);

      setPlatforms(cfgRes.platforms || []);
      setCategories(cfgRes.categories || []);
      setStats(cfgRes.stats || stats);
      setPrompts(promptRes.prompts || []);
      setPromptOfTheDay(promptRes.promptOfTheDay || null);
      setCollections(collRes.collections || []);

      if (customer) {
        setWishlistIds(cfgRes.wishlistIds || []);
        apiFetch<{ unreadCount: number }>('/api/prompts/me/library')
          .then((lib) => setUnreadUpdates(lib.unreadCount || 0))
          .catch(() => setUnreadUpdates(0));
      } else {
        setWishlistIds(getGuestPromptWishlist());
      }
    } catch {
      // keep fallback state
    } finally {
      setLoading(false);
    }
  }, [mode, search, platformSlug, categorySlug, difficulty, maxPrice, customer]);

  useEffect(() => {
    loadMarketplace();
  }, [loadMarketplace]);

  const handleToggleWishlist = async (promptId: number) => {
    if (customer) {
      try {
        const res = await apiFetch<{ wishlisted: boolean; wishlistIds: number[] }>(
          '/api/prompts/me/wishlist',
          { method: 'POST', json: { promptId } }
        );
        setWishlistIds(res.wishlistIds);
        setToast(res.wishlisted ? 'Saved to Favourite Prompts.' : 'Removed from Favourites.');
      } catch {
        // ignore
      }
    } else {
      const next = toggleGuestPromptWishlist(promptId);
      setWishlistIds(next);
      setToast(
        next.includes(promptId)
          ? 'Saved locally to Favourites (sign in to sync across devices).'
          : 'Removed from Favourites.'
      );
    }
    setTimeout(() => setToast(null), 2600);
  };

  const handleCopyTrack = async (prompt: AiPrompt) => {
    setToast(`Copied "${prompt.title}" prompt to clipboard.`);
    setTimeout(() => setToast(null), 2600);
    apiFetch(`/api/prompts/${prompt.id}/copy-track`, { method: 'POST' }).catch(() => {});
  };

  const handleUnlocked = async (order: PromptOrder) => {
    setToast(`Order ${order.order_number} verified! Prompts unlocked inside My Library.`);
    await loadMarketplace();
  };

  const pageHeading = useMemo(() => {
    if (mode === 'free') return 'Free AI Prompts';
    if (mode === 'premium') return 'Premium Studio Prompts';
    return 'GuruPrompt AI Marketplace';
  }, [mode]);

  const pageSubheading = useMemo(() => {
    if (mode === 'free') {
      return 'Copy production-tested prompts instantly across ChatGPT, Gemini, Midjourney, Adobe Firefly, and Leonardo AI at ₹0.';
    }
    if (mode === 'premium') {
      return 'Curated high-precision prompts and lighting/cinematography parameters locked securely until Razorpay verification.';
    }
    return 'Production-calibrated AI prompts for ChatGPT, Google Gemini, Claude, Midjourney, Sora, Veo, and Adobe Firefly.';
  }, [mode]);

  return (
    <div>
      <PromptSubNav
        currentPath={currentPath}
        onNavigate={onNavigate}
        isSignedIn={Boolean(customer)}
        unreadUpdatesCount={unreadUpdates}
      />

      {/* Hero Band */}
      <section className="royal-band-charcoal">
        <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
          <div className="royal-marble-surface relative overflow-hidden grid grid-cols-1 lg:grid-cols-12 gap-8 items-center rounded-xl p-6 sm:p-8 lg:p-10 text-[#F5F0E6] shadow-[0_18px_45px_rgba(0,0,0,0.45)]">
            <RoyalCornerFlourishes />
            <div className="relative z-10 lg:col-span-7 space-y-5">
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#D4AF37]">
                Gurucraftpro · GuruPrompt AI
              </p>
              <h1 className="font-display text-3xl sm:text-5xl font-semibold leading-[1.08] tracking-tight">
                {pageHeading}
              </h1>
              <p className="max-w-xl text-sm sm:text-base leading-relaxed text-[#DFD9CE]">
                {pageSubheading}
              </p>

              <div className="flex flex-wrap gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate('/prompts/combos')}
                  className="royal-cta-primary gc-swipe-glow inline-flex items-center gap-2 rounded-md bg-[#D4AF37] px-5 py-2.5 text-xs font-semibold text-[#0A0D0E] hover:bg-[#E2C05B] cursor-pointer"
                >
                  <span>Explore ₹99 Combo Packs</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/prompts/builder')}
                  className="royal-cta-outline inline-flex items-center gap-2 rounded-md border border-[#D4AF37]/45 bg-[#0A0D0E]/50 px-4 py-2.5 text-xs font-medium text-[#F5F0E6] hover:border-[#D4AF37] cursor-pointer"
                >
                  <Wand2 className="h-4 w-4 text-[#D4AF37]" />
                  <span>Open AI Prompt Builder</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 rounded-lg bg-[#0A0D0E]/45 p-4 text-xs">
                <div>
                  <p className="text-lg font-semibold tabular-nums text-[#DFC089]">{stats.totalPrompts}</p>
                  <p className="text-[#B5AFA4]">Live Prompts</p>
                </div>
                <div>
                  <p className="text-lg font-semibold tabular-nums text-[#D4AF37]">{stats.freePrompts}</p>
                  <p className="text-[#B5AFA4]">Free Prompts</p>
                </div>
                <div>
                  <p className="text-lg font-semibold tabular-nums text-[#DFC089]">{stats.premiumPrompts}</p>
                  <p className="text-[#B5AFA4]">Premium Vault</p>
                </div>
                <div>
                  <p className="text-lg font-semibold tabular-nums text-[#D4AF37]">{stats.totalCombos}</p>
                  <p className="text-[#B5AFA4]">Combo Bundles</p>
                </div>
              </div>
            </div>

            <div className="relative z-10 lg:col-span-5">
              <div className="overflow-hidden rounded-xl bg-[#0A0D0E] shadow-[0_14px_34px_rgba(0,0,0,0.45)]">
                <img
                  src="/src/assets/images/prompt_ai_hero_studio_1796210291791.jpg"
                  alt="GuruPrompt AI Editorial Prompt Showcase"
                  className="aspect-[16/10] w-full object-cover"
                />
                {promptOfTheDay && (
                  <div className="p-4 flex items-center justify-between gap-3 bg-[#121719]">
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#D4AF37]">
                        Prompt of the Day · {promptOfTheDay.platform_name}
                      </p>
                      <p className="mt-0.5 text-sm font-medium truncate">{promptOfTheDay.title}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate(`/prompts/${promptOfTheDay.slug}`)}
                      className="shrink-0 rounded-md border border-[#D4AF37]/45 px-3 py-1.5 text-xs font-medium text-[#F5F0E6] hover:bg-white/10 cursor-pointer"
                    >
                      Inspect
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-10 space-y-10">
        {toast && (
          <div className="rounded-lg bg-[#EFE9DA] dark:bg-[#121719] px-4 py-2.5 text-xs font-medium text-[#8E6822] dark:text-[#DFC089] shadow-sm">
            {toast}
          </div>
        )}

        {/* Smart Prompt Search & Filters */}
        <section className="space-y-4 rounded-xl bg-white/95 dark:bg-[#121719] p-5 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-5 relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#6E685D] dark:text-[#B5AFA4]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search prompts by keyword, purpose, tag, or model..."
                aria-label="Search AI prompts"
                className="w-full rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] pl-9 pr-3 py-2 text-xs text-[#14181A] dark:text-[#F5F0E6] focus:border-[#8E6822] dark:focus:border-[#D4AF37] focus:outline-none"
              />
            </div>

            <div className="md:col-span-3">
              <select
                value={categorySlug}
                onChange={(e) => setCategorySlug(e.target.value)}
                aria-label="Filter by category"
                className="w-full rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
              >
                <option value="all">All Categories</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.slug}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
                aria-label="Filter by difficulty"
                className="w-full rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
              >
                <option value="all">All Difficulty</option>
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Pro">Pro</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <select
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                aria-label="Filter by price range"
                className="w-full rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
              >
                <option value="all">Any Price</option>
                <option value="0">Free (₹0)</option>
                <option value="99">Up to ₹99</option>
                <option value="150">Up to ₹150</option>
              </select>
            </div>
          </div>

          {/* Interactive AI Platform Filter Strip */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setPlatformSlug('all')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                platformSlug === 'all'
                  ? 'bg-[#121719] text-[#F5F0E6] dark:bg-[#D4AF37] dark:text-[#0A0D0E]'
                  : 'bg-[#FAF7F0] dark:bg-[#0A0D0E] text-[#4B463D] dark:text-[#B5AFA4] hover:text-[#14181A] dark:hover:text-[#F5F0E6]'
              }`}
            >
              All AI Platforms
            </button>
            {platforms.map((plat) => (
              <button
                key={plat.id}
                type="button"
                onClick={() => setPlatformSlug(plat.slug)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  platformSlug === plat.slug
                    ? 'bg-[#121719] text-[#F5F0E6] dark:bg-[#D4AF37] dark:text-[#0A0D0E]'
                    : 'bg-[#FAF7F0] dark:bg-[#0A0D0E] text-[#4B463D] dark:text-[#B5AFA4] hover:text-[#14181A] dark:hover:text-[#F5F0E6]'
                }`}
              >
                {plat.name}
              </button>
            ))}
          </div>
        </section>

        {/* Prompt Grid */}
        <section className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                {mode === 'free'
                  ? 'Free Prompt Vault'
                  : mode === 'premium'
                    ? 'Locked Premium Prompts'
                    : 'Featured & Catalog Prompts'}
              </h2>
              <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4] tabular-nums">
                Showing {prompts.length} prompt{prompts.length === 1 ? '' : 's'}
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => onNavigate('/prompts/free')}
                className="underline text-[#8E6822] dark:text-[#DFC089] cursor-pointer"
              >
                Free Only
              </button>
              <span className="text-[#D8CEB8]">·</span>
              <button
                type="button"
                onClick={() => onNavigate('/prompts/premium')}
                className="underline text-[#8E6822] dark:text-[#D4AF37] cursor-pointer"
              >
                Premium Only
              </button>
            </div>
          </div>

          {loading ? (
            <div className="py-16 text-center text-sm text-[#4B463D] dark:text-[#B5AFA4]">
              Loading GuruPrompt AI catalog...
            </div>
          ) : prompts.length === 0 ? (
            <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-10 text-center space-y-3 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
              <Sparkles className="mx-auto h-7 w-7 text-[#D4AF37]" />
              <p className="text-sm font-medium">No prompts matched those filters.</p>
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setPlatformSlug('all');
                  setCategorySlug('all');
                  setDifficulty('all');
                  setMaxPrice('all');
                }}
                className="rounded-md bg-[#121719] dark:bg-[#D4AF37] px-4 py-2 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
              >
                Reset Search Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-6">
              {prompts.map((prompt) => (
                <PromptCard
                  key={prompt.id}
                  prompt={prompt}
                  isWishlisted={wishlistIds.includes(prompt.id)}
                  onToggleWishlist={handleToggleWishlist}
                  onPreview={(p) => onNavigate(`/prompts/${p.slug}`)}
                  onBuy={(p) =>
                    setCheckoutItem({
                      itemType: 'prompt',
                      refId: p.id,
                      title: p.title,
                      price: p.price,
                      subtitle: `${p.platform_name} · ${p.category_name}`,
                    })
                  }
                  onCopySuccess={handleCopyTrack}
                />
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Curated Prompt Collections */}
      {collections.length > 0 && (
        <section className="royal-band-teal">
          <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-12 space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#8E6822] dark:text-[#D4AF37]">
                  Curated Collections
                </p>
                <h2 className="mt-1 font-display text-3xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                  Themed Workflow Stacks
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/prompts/combos')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8E6822] dark:text-[#D4AF37] hover:underline cursor-pointer"
              >
                <Layers className="h-4 w-4" />
                <span>View ₹99 Combo Packs</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-6">
              {collections.map((col) => (
                <div
                  key={col.id}
                  className="rounded-xl bg-white/95 dark:bg-[#121719] overflow-hidden flex flex-col justify-between shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]"
                >
                  <div>
                    {col.cover_image && (
                      <img
                        src={col.cover_image}
                        alt={col.title}
                        className="aspect-[16/9] w-full object-cover"
                      />
                    )}
                    <div className="p-5 space-y-2">
                      <p className="text-[11px] font-medium text-[#8E6822] dark:text-[#DFC089] tabular-nums">
                        {col.prompts.length} Curated Prompts
                      </p>
                      <h3 className="font-display text-xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                        {col.title}
                      </h3>
                      <p className="text-xs leading-relaxed text-[#4B463D] dark:text-[#B5AFA4]">
                        {col.description}
                      </p>
                      <ul className="pt-2 space-y-1.5 text-xs">
                        {col.prompts.slice(0, 3).map((p) => (
                          <li key={p.id}>
                            <button
                              type="button"
                              onClick={() => onNavigate(`/prompts/${p.slug}`)}
                              className="flex w-full items-center justify-between text-left hover:text-[#8E6822] dark:hover:text-[#D4AF37] cursor-pointer"
                            >
                              <span className="truncate pr-2">· {p.title}</span>
                              <span className="shrink-0 tabular-nums text-[11px] text-[#6E685D] dark:text-[#B5AFA4]">
                                {p.is_free === 1 ? 'Free' : `₹${p.price}`}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      <PromptCheckoutModal
        item={checkoutItem}
        customer={customer}
        studioName={studioName}
        onCustomerChange={onCustomerChange}
        onClose={() => setCheckoutItem(null)}
        onUnlocked={handleUnlocked}
      />
    </div>
  );
}
