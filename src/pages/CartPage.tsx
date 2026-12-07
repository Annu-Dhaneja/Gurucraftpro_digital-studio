import { useState } from 'react';
import { ArrowRight, Minus, Plus, ShoppingBag, Tag, Trash2 } from 'lucide-react';
import { StudioMedia } from '../components/StudioMedia.tsx';
import { useCartWishlist } from '../lib/cartContext.tsx';
import { formatCurrency } from '../shared/pricing.ts';

interface CartPageProps {
  onNavigate: (path: string) => void;
}

export function CartPage({ onNavigate }: CartPageProps) {
  const {
    items,
    summary,
    couponCode,
    applyCoupon,
    updateCartItem,
    removeFromCart,
    clearCart,
  } = useCartWishlist();
  const [promoInput, setPromoInput] = useState(couponCode);
  const [applying, setApplying] = useState(false);

  const handleApplyPromo = async () => {
    setApplying(true);
    try {
      await applyCoupon(promoInput);
    } finally {
      setApplying(false);
    }
  };

  if (items.length === 0) {
    return (
      <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-20 text-center space-y-4">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-white dark:bg-[#121719] text-[#8E6822] dark:text-[#D4AF37] shadow-sm">
          <ShoppingBag className="h-6 w-6" />
        </div>
        <h1 className="font-display text-4xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
          Your Studio Cart Is Empty
        </h1>
        <p className="mx-auto max-w-md text-sm text-[#4B463D] dark:text-[#B5AFA4]">
          Add calculated design packages, custom-made stationery products, or digital &amp; print invitations to proceed through unified checkout.
        </p>
        <div className="pt-3 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('/gift-store')}
            className="rounded-lg bg-[#121719] dark:bg-[#D4AF37] px-5 py-2.5 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
          >
            Explore Gift &amp; Accessories Store
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/products')}
            className="rounded-lg bg-white/95 dark:bg-[#121719] px-5 py-2.5 text-xs font-medium shadow-sm cursor-pointer hover:text-[#D4AF37]"
          >
            Browse Custom Products
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/services')}
            className="rounded-lg bg-white/95 dark:bg-[#121719] px-5 py-2.5 text-xs font-medium shadow-sm cursor-pointer hover:text-[#D4AF37]"
          >
            View Services &amp; Pricing
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full">
      <section className="royal-band-charcoal">
        <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-12 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#8E6822] dark:text-[#D4AF37]">
              BookCraft Studio Checkout
            </p>
            <h1 className="mt-1 font-display text-4xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
              Shopping Cart ({summary.itemCount} unit{summary.itemCount === 1 ? '' : 's'})
            </h1>
          </div>
          <button
            type="button"
            onClick={clearCart}
            className="text-xs text-[#6E685D] hover:text-red-600 dark:text-[#B5AFA4] cursor-pointer"
          >
            Clear Cart
          </button>
        </div>
      </section>

      <section className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-10">
        <div className="grid grid-cols-1 gap-8 xl:gap-10 lg:grid-cols-12">
          <div className="lg:col-span-8 space-y-4">
            {items.map((item) => {
              const detailPath =
                item.itemType === 'service'
                  ? `/services/${item.slug}`
                  : item.itemType === 'custom_product'
                    ? `/products/${item.slug}`
                    : `/invitations/${item.slug}`;

              return (
                <div
                  key={String(item.id)}
                  className="flex flex-col sm:flex-row gap-5 rounded-xl bg-white/95 dark:bg-[#121719] p-5 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]"
                >
                <div className="sm:w-32 shrink-0 overflow-hidden rounded-md">
                  <StudioMedia
                    src={item.imageUrl}
                    alt={item.title}
                    title={item.title}
                    aspectClass="aspect-[4/3]"
                  />
                </div>
                <div className="flex-1 flex flex-col justify-between gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-[#8E6822] dark:text-[#D4AF37]">
                        {item.categoryName}
                      </p>
                      <button
                        type="button"
                        onClick={() => onNavigate(detailPath)}
                        className="mt-0.5 text-left font-display text-xl font-semibold text-[#14181A] dark:text-[#F5F0E6] hover:text-[#8E6822] dark:hover:text-[#D4AF37] cursor-pointer"
                      >
                        {item.title}
                      </button>
                      <p className="mt-1 text-xs text-[#4B463D] dark:text-[#B5AFA4]">
                        {item.breakdown.packageName ? `Package: ${item.breakdown.packageName} · ` : ''}
                        {item.format ? `Format: ${item.format} · ` : ''}
                        Unit price: {formatCurrency(item.breakdown.unitPrice, item.breakdown.currency)}
                      </p>
                      {item.customizations && (
                        <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-[#4B463D] dark:text-[#B5AFA4]">
                          {Boolean(item.customizations.size) && (
                            <span>Size: <strong className="text-[#14181A] dark:text-[#F5F0E6]">{String(item.customizations.size)}</strong></span>
                          )}
                          {Boolean(item.customizations.color) && (
                            <span>Color: <strong className="text-[#14181A] dark:text-[#F5F0E6]">{String(item.customizations.color)}</strong></span>
                          )}
                          {Boolean(item.customizations.customText) && (
                            <span>Text: <strong className="text-[#14181A] dark:text-[#F5F0E6]">{String(item.customizations.customText)}</strong></span>
                          )}
                          {typeof item.customizations.uploadedPhotoPreviewUrl === 'string' &&
                            item.customizations.uploadedPhotoPreviewUrl && (
                              <span className="inline-flex items-center gap-1.5">
                                <img
                                  src={item.customizations.uploadedPhotoPreviewUrl}
                                  alt="Custom photo"
                                  className="h-8 w-8 rounded object-cover border border-[#D4AF37]/40"
                                />
                                <span className="text-[#8E6822] dark:text-[#D4AF37]">Photo attached</span>
                              </span>
                            )}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => removeFromCart(item.id)}
                      aria-label={`Remove ${item.title}`}
                      className="text-[#6E685D] hover:text-red-600 dark:text-[#B5AFA4] cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 pt-3">
                    <div className="flex items-center gap-4">
                      <div className="inline-flex items-center rounded border border-[#D8CEB8] dark:border-[#D4AF37]/30">
                        <button
                          type="button"
                          onClick={() =>
                            updateCartItem(item.id, {
                              quantity: Math.max(item.minQuantity, item.quantity - 1),
                            })
                          }
                          disabled={item.quantity <= item.minQuantity}
                          className="p-1.5 disabled:opacity-40 cursor-pointer"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="px-3 font-mono text-xs tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateCartItem(item.id, { quantity: item.quantity + 1 })
                          }
                          className="p-1.5 cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <label className="flex items-center gap-2 text-xs text-[#4B463D] dark:text-[#B5AFA4] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(item.expressDelivery)}
                          onChange={(e) =>
                            updateCartItem(item.id, { expressDelivery: e.target.checked })
                          }
                          className="accent-[#C89D54] dark:accent-[#D4AF37]"
                        />
                        <span>Priority / Express Delivery</span>
                      </label>
                    </div>
                    <p className="font-mono text-sm font-semibold text-[#14181A] dark:text-[#F5F0E6] tabular-nums">
                      {formatCurrency(item.breakdown.totalAmount, item.breakdown.currency)}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="lg:col-span-4">
          <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-6 space-y-5 sticky top-24 shadow-[0_8px_28px_rgba(20,24,26,0.06)] dark:shadow-[0_16px_38px_rgba(0,0,0,0.4)]">
            <h2 className="font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
              Order Summary
            </h2>

            <div className="space-y-2">
              <label className="block text-xs font-medium text-[#14181A] dark:text-[#DFD9CE]">
                Promo / Studio Offer Code
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                  placeholder="Enter code"
                  className="w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs uppercase focus:border-[#D4AF37] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={applying}
                  onClick={handleApplyPromo}
                  className="inline-flex items-center gap-1 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/35 px-3 py-2 text-xs font-medium cursor-pointer"
                >
                  <Tag className="h-3.5 w-3.5" />
                  <span>{applying ? '...' : 'Apply'}</span>
                </button>
              </div>
              {summary.couponError && (
                <p className="text-xs text-red-600 dark:text-red-400">{summary.couponError}</p>
              )}
              {summary.appliedCouponCode && !summary.couponError && (
                <p className="text-xs text-emerald-700 dark:text-emerald-400">
                  Promo {summary.appliedCouponCode} applied.
                </p>
              )}
            </div>

            <div className="space-y-2 rounded-lg bg-[#FAF7F0] dark:bg-[#0F1315] p-4 text-xs">
              <div className="flex justify-between">
                <span className="text-[#4B463D] dark:text-[#B5AFA4]">Subtotal</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(summary.subtotal, summary.currency)}
                </span>
              </div>
              {summary.discountAmount > 0 && (
                <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                  <span>Promotional &amp; Coupon Savings</span>
                  <span className="font-mono tabular-nums">
                    -{formatCurrency(summary.discountAmount, summary.currency)}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-[#4B463D] dark:text-[#B5AFA4]">Estimated Tax</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(summary.taxAmount, summary.currency)}
                </span>
              </div>
              <div className="flex justify-between pt-3 text-sm font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                <span>Total</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(summary.totalAmount, summary.currency)}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('/checkout')}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#121719] dark:bg-[#D4AF37] px-5 py-3 text-sm font-medium text-[#F5F0E6] dark:text-[#0A0D0E] hover:bg-[#1E2528] dark:hover:bg-[#E2C05B] cursor-pointer"
            >
              <span>Proceed to Checkout</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
        </div>
      </section>
    </div>
  );
}
