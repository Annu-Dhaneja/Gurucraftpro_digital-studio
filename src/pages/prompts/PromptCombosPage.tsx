import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Layers, ShoppingBag, Sparkles } from 'lucide-react';
import type { CustomerPublic } from '../../components/CustomerAuthFields.tsx';
import { PromptCheckoutModal } from '../../components/prompts/PromptCheckoutModal.tsx';
import { PromptSubNav } from '../../components/prompts/PromptSubNav.tsx';
import { RoyalCornerFlourishes } from '../../components/RoyalOrnament.tsx';
import { apiFetch } from '../../lib/api.ts';
import type { PromptCombo, PromptOrder } from '../../shared/promptTypes.ts';

interface PromptCombosPageProps {
  currentPath: string;
  customer: CustomerPublic | null;
  studioName: string;
  onCustomerChange: (cust: CustomerPublic | null) => void;
  onNavigate: (path: string) => void;
}

export function PromptCombosPage({
  currentPath,
  customer,
  studioName,
  onCustomerChange,
  onNavigate,
}: PromptCombosPageProps) {
  const [combos, setCombos] = useState<PromptCombo[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [checkoutItem, setCheckoutItem] = useState<{
    itemType: 'prompt' | 'combo';
    refId: number;
    title: string;
    price: number;
    subtitle?: string;
  } | null>(null);

  const loadCombos = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ combos: PromptCombo[] }>('/api/prompts/combos');
      setCombos(res.combos || []);
    } catch {
      setCombos([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCombos();
  }, [loadCombos]);

  const handleUnlocked = async (order: PromptOrder) => {
    setToast(
      `Combo Order ${order.order_number} verified! All included prompts are now unlocked in My Library.`
    );
    await loadCombos();
  };

  return (
    <div>
      <PromptSubNav
        currentPath={currentPath}
        onNavigate={onNavigate}
        isSignedIn={Boolean(customer)}
      />

      <section className="royal-band-charcoal">
        <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
          <div className="royal-marble-surface relative overflow-hidden rounded-xl p-6 sm:p-8 lg:p-10 text-[#F5F0E6] grid grid-cols-1 lg:grid-cols-12 gap-8 items-center shadow-[0_18px_45px_rgba(0,0,0,0.45)]">
            <RoyalCornerFlourishes subtle />
            <div className="relative z-10 lg:col-span-7 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#D4AF37]">
                Promotional Bundle Vault
              </p>
              <h1 className="font-display text-3xl sm:text-5xl font-semibold">
                ₹99 Combo Packs &amp; Creator Bundles
              </h1>
              <p className="max-w-xl text-sm leading-relaxed text-[#DFD9CE]">
                Unlock curated multi-prompt kits across photo editing, Midjourney product photography, Sora &amp; Veo cinematography, social reels, and business funnels at up to 75% savings.
              </p>
            </div>
            <div className="relative z-10 lg:col-span-5">
              <img
                src="/src/assets/images/prompt_combo_bundle_showcase_1796210291477.jpg"
                alt="GuruPrompt AI ₹99 Combo Bundle Showcase"
                className="aspect-[4/3] w-full rounded-xl object-cover shadow-[0_12px_30px_rgba(0,0,0,0.4)]"
              />
            </div>
          </div>
        </div>
      </section>

      <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-10 space-y-8">
        {toast && (
          <div className="rounded-lg bg-[#EFE9DA] dark:bg-[#121719] px-4 py-3 text-xs font-medium text-[#8E6822] dark:text-[#DFC089] shadow-sm">
            {toast}
          </div>
        )}

        {loading ? (
          <div className="py-16 text-center text-sm text-[#4B463D] dark:text-[#B5AFA4]">
            Loading Combo Bundles...
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-6">
            {combos.map((combo) => {
              const savingsPct =
                combo.original_price > combo.price
                  ? Math.round(((combo.original_price - combo.price) / combo.original_price) * 100)
                  : 0;

              return (
                <article
                  key={combo.id}
                  className="gc-card-swipe flex flex-col justify-between rounded-xl bg-white/95 dark:bg-[#121719] overflow-hidden shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]"
                >
                  <div>
                    <div className="relative aspect-[16/10] bg-[#0F1315] overflow-hidden">
                      {combo.preview_image ? (
                        <img
                          src={combo.preview_image}
                          alt={combo.title}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[#D4AF37]">
                          <Layers className="h-9 w-9" />
                        </div>
                      )}
                      <div className="absolute inset-x-0 bottom-0 bg-[#0A0D0E]/90 px-4 py-2 flex items-center justify-between text-xs font-medium text-[#F5F0E6]">
                        <span>{combo.badge_label || 'Combo Pack'}</span>
                        {savingsPct > 0 && (
                          <span className="tabular-nums text-[#D4AF37]">Save {savingsPct}%</span>
                        )}
                      </div>
                    </div>

                    <div className="p-5 space-y-3">
                      <div className="flex items-baseline justify-between gap-2">
                        <h2 className="font-display text-xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                          {combo.title}
                        </h2>
                        <div className="text-right shrink-0">
                          <span className="font-display text-2xl font-semibold tabular-nums text-[#8E6822] dark:text-[#D4AF37]">
                            ₹{combo.price}
                          </span>
                          {combo.original_price > combo.price && (
                            <span className="ml-1.5 text-xs line-through text-[#6E685D] dark:text-[#B5AFA4] tabular-nums">
                              ₹{combo.original_price}
                            </span>
                          )}
                        </div>
                      </div>

                      <p className="text-xs leading-relaxed text-[#4B463D] dark:text-[#B5AFA4]">
                        {combo.description}
                      </p>

                      <div className="rounded-lg bg-[#FAF7F0] dark:bg-[#0A0D0E]/75 p-3.5 space-y-1.5">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8E6822] dark:text-[#D4AF37] tabular-nums">
                          Includes {combo.prompts.length} Verified Prompts:
                        </p>
                        <ul className="space-y-1 text-xs text-[#14181A] dark:text-[#DFD9CE]">
                          {combo.prompts.map((p) => (
                            <li key={p.id}>
                              <button
                                type="button"
                                onClick={() => onNavigate(`/prompts/${p.slug}`)}
                                className="flex w-full items-center justify-between text-left hover:text-[#8E6822] dark:hover:text-[#D4AF37] cursor-pointer"
                              >
                                <span className="truncate pr-2">
                                  <Sparkles className="inline h-3 w-3 mr-1 text-[#D4AF37]" />
                                  {p.title}
                                </span>
                                <span className="text-[11px] text-[#6E685D] dark:text-[#B5AFA4] shrink-0">
                                  {p.platform_name}
                                </span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>

                  <div className="p-4 bg-[#FAF7F0] dark:bg-[#0F1315]">
                    {combo.is_unlocked && customer ? (
                      <button
                        type="button"
                        onClick={() => onNavigate('/prompts/library')}
                        className="royal-cta-primary w-full inline-flex items-center justify-center gap-2 rounded-md bg-[#121719] dark:bg-[#D4AF37] px-4 py-2.5 text-xs font-semibold text-[#F5F0E6] dark:text-[#0A0D0E] hover:bg-[#1E2528] dark:hover:bg-[#E2C05B] cursor-pointer"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Unlocked · Open My Library</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          setCheckoutItem({
                            itemType: 'combo',
                            refId: combo.id,
                            title: combo.title,
                            price: combo.price,
                            subtitle: `Includes ${combo.prompts.length} prompts · Instant Library Access`,
                          })
                        }
                        className="royal-cta-primary gc-swipe-glow w-full inline-flex items-center justify-center gap-2 rounded-md bg-[#121719] dark:bg-[#D4AF37] px-4 py-2.5 text-xs font-semibold text-[#F5F0E6] dark:text-[#0A0D0E] hover:bg-[#1E2528] dark:hover:bg-[#E2C05B] cursor-pointer tabular-nums"
                      >
                        <ShoppingBag className="h-4 w-4" />
                        <span>Unlock Combo Pack · ₹{combo.price}</span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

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
