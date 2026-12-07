import { useCallback, useEffect, useState } from 'react';
import { Bell, BookMarked, Check, Copy, Heart, Sparkles } from 'lucide-react';
import type { CustomerPublic } from '../../components/CustomerAuthFields.tsx';
import { PromptSubNav } from '../../components/prompts/PromptSubNav.tsx';
import { apiFetch } from '../../lib/api.ts';
import type {
  AiPrompt,
  PromptLibraryEntry,
  PromptNotification,
} from '../../shared/promptTypes.ts';

interface PromptLibraryPageProps {
  currentPath: string;
  customer: CustomerPublic | null;
  onNavigate: (path: string) => void;
}

export function PromptLibraryPage({
  currentPath,
  customer,
  onNavigate,
}: PromptLibraryPageProps) {
  const [entries, setEntries] = useState<PromptLibraryEntry[]>([]);
  const [notifications, setNotifications] = useState<PromptNotification[]>([]);
  const [wishlist, setWishlist] = useState<AiPrompt[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [tab, setTab] = useState<'library' | 'wishlist'>('library');
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  const loadLibrary = useCallback(async () => {
    if (!customer) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch<{
        entries: PromptLibraryEntry[];
        notifications: PromptNotification[];
        unreadCount: number;
        wishlist: AiPrompt[];
      }>('/api/prompts/me/library');
      setEntries(res.entries || []);
      setNotifications(res.notifications || []);
      setUnreadCount(res.unreadCount || 0);
      setWishlist(res.wishlist || []);
    } catch {
      setEntries([]);
    } finally {
      setLoading(false);
    }
  }, [customer]);

  useEffect(() => {
    loadLibrary();
  }, [loadLibrary]);

  const handleMarkNotificationRead = async (id?: number) => {
    await apiFetch('/api/prompts/me/notifications/read', {
      method: 'POST',
      json: id ? { id } : {},
    });
    await loadLibrary();
  };

  const handleCopy = async (prompt: AiPrompt) => {
    if (!prompt.full_prompt) return;
    await navigator.clipboard.writeText(prompt.full_prompt);
    setCopiedId(prompt.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div>
      <PromptSubNav
        currentPath={currentPath}
        onNavigate={onNavigate}
        isSignedIn={Boolean(customer)}
        unreadUpdatesCount={unreadCount}
      />

      <section className="royal-band-charcoal">
        <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-10 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#8E6822] dark:text-[#D4AF37]">
              Personal Prompt Vault
            </p>
            <h1 className="mt-1 font-display text-3xl sm:text-4xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
              My Library &amp; Updates
            </h1>
          </div>

          {customer && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setTab('library')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium cursor-pointer transition-colors ${
                  tab === 'library'
                    ? 'bg-[#121719] text-[#F5F0E6] dark:bg-[#D4AF37] dark:text-[#0A0D0E]'
                    : 'bg-white/90 dark:bg-[#121719] text-[#4B463D] dark:text-[#B5AFA4]'
                }`}
              >
                <BookMarked className="h-3.5 w-3.5" />
                <span>Unlocked Prompts ({entries.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('wishlist')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium cursor-pointer transition-colors ${
                  tab === 'wishlist'
                    ? 'bg-[#121719] text-[#F5F0E6] dark:bg-[#D4AF37] dark:text-[#0A0D0E]'
                    : 'bg-white/90 dark:bg-[#121719] text-[#4B463D] dark:text-[#B5AFA4]'
                }`}
              >
                <Heart className="h-3.5 w-3.5" />
                <span>Saved Favourites ({wishlist.length})</span>
              </button>
            </div>
          )}
        </div>
      </section>

      <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-10 space-y-8">
        {!customer ? (
          <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-10 text-center space-y-4 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
            <BookMarked className="mx-auto h-9 w-9 text-[#8E6822] dark:text-[#D4AF37]" />
            <h2 className="font-display text-2xl font-semibold">Sign in to open My Library</h2>
            <p className="max-w-md mx-auto text-xs text-[#4B463D] dark:text-[#B5AFA4]">
              Access all your claimed free prompts, Razorpay-purchased prompts, ₹99 combo bundles, and live prompt version updates.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/prompts/login')}
              className="gc-swipe-glow rounded-md bg-[#121719] dark:bg-[#D4AF37] px-5 py-2.5 text-xs font-semibold text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
            >
              Login or Register
            </button>
          </div>
        ) : loading ? (
          <div className="py-12 text-sm text-[#4B463D] dark:text-[#B5AFA4]">Loading your unlocked vault...</div>
        ) : (
          <>
            {/* Prompt Version Update Alerts */}
            {notifications.length > 0 && (
              <section className="rounded-xl bg-[#EFE9DA] dark:bg-[#121719] p-5 sm:p-6 space-y-3 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#8E6822] dark:text-[#DFC089]">
                    <Bell className="h-4 w-4" />
                    <span>Prompt Version Updates ({unreadCount} unread)</span>
                  </div>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={() => handleMarkNotificationRead()}
                      className="text-xs font-medium underline cursor-pointer"
                    >
                      Mark all read
                    </button>
                  )}
                </div>
                <div className="space-y-2">
                  {notifications.slice(0, 5).map((n) => (
                    <div
                      key={n.id}
                      className={`flex flex-wrap items-center justify-between gap-3 rounded-lg px-4 py-3 text-xs ${
                        n.is_read === 0
                          ? 'bg-white dark:bg-[#171D20] ring-1 ring-[#D4AF37]/40'
                          : 'bg-[#FAF7F0] dark:bg-[#0A0D0E] opacity-80'
                      }`}
                    >
                      <div>
                        <p className="font-semibold text-[#14181A] dark:text-[#F5F0E6]">{n.title}</p>
                        <p className="text-[#4B463D] dark:text-[#B5AFA4]">{n.message}</p>
                      </div>
                      {n.is_read === 0 && (
                        <button
                          type="button"
                          onClick={() => handleMarkNotificationRead(n.id)}
                          className="rounded-md bg-[#121719] dark:bg-[#D4AF37] px-3 py-1 text-[11px] font-medium text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
                        >
                          Acknowledge Update
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {tab === 'library' ? (
              entries.length === 0 ? (
                <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-10 text-center space-y-3 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
                  <Sparkles className="mx-auto h-8 w-8 text-[#D4AF37]" />
                  <p className="text-sm font-medium">Your prompt library is currently empty.</p>
                  <div className="flex justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => onNavigate('/prompts/free')}
                      className="rounded-md border border-[#D8CEB8]/80 dark:border-[#D4AF37]/25 px-4 py-2 text-xs font-medium cursor-pointer"
                    >
                      Claim Free Prompts
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('/prompts/combos')}
                      className="rounded-md bg-[#121719] dark:bg-[#D4AF37] px-4 py-2 text-xs font-semibold text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
                    >
                      Explore ₹99 Combos
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  {entries.map((entry) => (
                    <div
                      key={entry.id}
                      className="rounded-xl bg-white/95 dark:bg-[#121719] p-5 sm:p-6 space-y-3 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="text-[11px] text-[#6E685D] dark:text-[#B5AFA4]">
                            {entry.prompt.platform_name} · {entry.prompt.category_name} ·{' '}
                            {entry.prompt.version} · Unlocked via {entry.source_type}
                            {entry.has_update ? ' · Update Available' : ''}
                          </p>
                          <h3
                            onClick={() => onNavigate(`/prompts/${entry.prompt.slug}`)}
                            className="mt-1 font-display text-xl font-semibold text-[#14181A] dark:text-[#F5F0E6] cursor-pointer hover:underline"
                          >
                            {entry.prompt.title}
                          </h3>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleCopy(entry.prompt)}
                          className="gc-swipe-glow inline-flex items-center gap-1.5 rounded-md bg-[#121719] dark:bg-[#D4AF37] px-3.5 py-2 text-xs font-semibold text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
                        >
                          {copiedId === entry.prompt.id ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          <span>{copiedId === entry.prompt.id ? 'Copied' : 'Copy Prompt'}</span>
                        </button>
                      </div>

                      <pre className="whitespace-pre-wrap rounded-lg bg-[#FAF7F0] dark:bg-[#0A0D0E] p-4 font-mono text-xs leading-relaxed">
                        {entry.prompt.full_prompt}
                      </pre>
                    </div>
                  ))}
                </div>
              )
            ) : wishlist.length === 0 ? (
              <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-10 text-center text-xs text-[#4B463D] dark:text-[#B5AFA4] shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
                No saved favourite prompts yet. Click the heart icon on any prompt card to bookmark it.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-5">
                {wishlist.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onNavigate(`/prompts/${p.slug}`)}
                    className="rounded-xl bg-white/95 dark:bg-[#121719] p-5 text-left shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)] hover:-translate-y-0.5 transition-all cursor-pointer"
                  >
                    <p className="text-[11px] text-[#6E685D] dark:text-[#B5AFA4]">
                      {p.platform_name} · {p.is_free === 1 ? 'Free' : `₹${p.price}`}
                    </p>
                    <p className="mt-1 font-display text-lg font-semibold">{p.title}</p>
                    <p className="mt-1 text-xs text-[#4B463D] dark:text-[#B5AFA4] line-clamp-2">
                      {p.short_description}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
