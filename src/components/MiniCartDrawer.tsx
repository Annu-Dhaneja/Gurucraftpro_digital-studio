import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useCartWishlist } from '../lib/cartContext.tsx';
import { formatCurrency } from '../shared/pricing.ts';
import { StudioMedia } from './StudioMedia.tsx';

interface MiniCartDrawerProps {
  onNavigate: (path: string) => void;
}

export function MiniCartDrawer({ onNavigate }: MiniCartDrawerProps) {
  const {
    items,
    summary,
    cartOpen,
    setCartOpen,
    updateCartItem,
    removeFromCart,
    loadingCart,
  } = useCartWishlist();

  if (!cartOpen) return null;

  const go = (path: string) => {
    setCartOpen(false);
    onNavigate(path);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50"
      role="dialog"
      aria-modal="true"
      aria-label="Studio Shopping Cart"
    >
      <div className="flex h-full w-full max-w-md flex-col bg-[#FAF7F0] dark:bg-[#0A0D0E] shadow-2xl">
        <div className="flex items-center justify-between bg-[#F3EFE4] dark:bg-[#0F1315] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="h-4 w-4 text-[#8E6822] dark:text-[#D4AF37]" />
            <h2 className="font-display text-xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
              Studio Cart
            </h2>
            <span className="font-mono text-xs text-[#6E685D] dark:text-[#B5AFA4] tabular-nums">
              ({summary.itemCount})
            </span>
          </div>
          <button
            type="button"
            onClick={() => setCartOpen(false)}
            aria-label="Close shopping cart"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/90 dark:bg-[#121719] text-[#4B463D] dark:text-[#B5AFA4] hover:text-[#14181A] dark:hover:text-[#F5F0E6] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {loadingCart && items.length === 0 ? (
            <p className="text-sm text-[#4B463D] dark:text-[#B5AFA4]">Syncing studio cart...</p>
          ) : items.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <p className="font-display text-xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                Your Cart Is Empty
              </p>
              <p className="text-xs leading-relaxed text-[#4B463D] dark:text-[#B5AFA4]">
                Add calculated design services, custom-made notebooks &amp; stationery, or
                invitation suites to check out together.
              </p>
              <div className="pt-2 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => go('/gift-store')}
                  className="rounded-md bg-[#121719] dark:bg-[#D4AF37] px-4 py-2 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
                >
                  Gift Store
                </button>
                <button
                  type="button"
                  onClick={() => go('/products')}
                  className="rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 px-4 py-2 text-xs font-medium text-[#14181A] dark:text-[#F5F0E6] cursor-pointer"
                >
                  Custom Products
                </button>
              </div>
            </div>
          ) : (
            items.map((item) => {
              const detailPath =
                item.itemType === 'service'
                  ? `/services/${item.slug}`
                  : item.itemType === 'custom_product'
                    ? `/products/${item.slug}`
                    : `/invitations/${item.slug}`;
              return (
                <div
                  key={String(item.id)}
                  className="flex gap-3.5 rounded-xl bg-white dark:bg-[#121719] p-3.5 shadow-[0_6px_20px_rgba(0,0,0,0.22)]"
                >
                  <div className="w-20 shrink-0 overflow-hidden rounded">
                    <StudioMedia
                      src={item.imageUrl}
                      alt={item.title}
                      title={item.title}
                      aspectClass="aspect-square"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => go(detailPath)}
                        className="text-left text-sm font-semibold text-[#14181A] dark:text-[#F5F0E6] hover:text-[#8E6822] dark:hover:text-[#D4AF37] truncate cursor-pointer"
                      >
                        {item.title}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.id)}
                        aria-label={`Remove ${item.title}`}
                        className="text-[#6E685D] hover:text-red-600 dark:text-[#B5AFA4] dark:hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <p className="text-[11px] text-[#6E685D] dark:text-[#B5AFA4]">
                      {item.categoryName}
                      {item.breakdown.packageName ? ` · ${item.breakdown.packageName}` : ''}
                      {item.format ? ` · ${item.format}` : ''}
                    </p>
                    {item.customizations && (
                      <div className="mt-1 space-y-0.5 text-[11px] text-[#4B463D] dark:text-[#B5AFA4]">
                        {Boolean(item.customizations.size || item.customizations.color) && (
                          <p>
                            {item.customizations.size ? `Size: ${String(item.customizations.size)}` : ''}
                            {item.customizations.size && item.customizations.color ? ' · ' : ''}
                            {item.customizations.color ? `Color: ${String(item.customizations.color)}` : ''}
                          </p>
                        )}
                        {Boolean(item.customizations.customText) && (
                          <p className="truncate">
                            Name/Text: <strong className="text-[#14181A] dark:text-[#F5F0E6]">{String(item.customizations.customText)}</strong>
                          </p>
                        )}
                        {typeof item.customizations.uploadedPhotoPreviewUrl === 'string' &&
                          item.customizations.uploadedPhotoPreviewUrl && (
                            <div className="flex items-center gap-1.5 pt-0.5">
                              <img
                                src={item.customizations.uploadedPhotoPreviewUrl}
                                alt="Personalization photo"
                                className="h-6 w-6 rounded object-cover border border-[#D4AF37]/40"
                              />
                              <span className="truncate text-[10px] text-[#8E6822] dark:text-[#D4AF37]">
                                Custom photo attached
                              </span>
                            </div>
                          )}
                      </div>
                    )}
                    <div className="mt-2.5 flex items-center justify-between gap-2">
                      <div className="inline-flex items-center rounded border border-[#D8CEB8] dark:border-[#D4AF37]/30">
                        <button
                          type="button"
                          onClick={() =>
                            updateCartItem(item.id, {
                              quantity: Math.max(item.minQuantity, item.quantity - 1),
                            })
                          }
                          disabled={item.quantity <= item.minQuantity}
                          aria-label="Decrease quantity"
                          className="p-1 text-[#4B463D] dark:text-[#B5AFA4] disabled:opacity-40 cursor-pointer"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="px-2.5 font-mono text-xs tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateCartItem(item.id, { quantity: item.quantity + 1 })
                          }
                          aria-label="Increase quantity"
                          className="p-1 text-[#4B463D] dark:text-[#B5AFA4] cursor-pointer"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                      <span className="font-mono text-xs font-semibold text-[#14181A] dark:text-[#F5F0E6] tabular-nums">
                        {formatCurrency(item.breakdown.totalAmount, item.breakdown.currency)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {items.length > 0 && (
          <div className="bg-white dark:bg-[#0F1315] px-6 py-5 space-y-3 shadow-[0_-10px_28px_rgba(0,0,0,0.28)]">
            <div className="flex items-center justify-between text-xs text-[#4B463D] dark:text-[#B5AFA4]">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums">
                {formatCurrency(summary.subtotal, summary.currency)}
              </span>
            </div>
            {summary.discountAmount > 0 && (
              <div className="flex items-center justify-between text-xs text-emerald-700 dark:text-emerald-400">
                <span>Discounts</span>
                <span className="font-mono tabular-nums">
                  -{formatCurrency(summary.discountAmount, summary.currency)}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between text-sm font-semibold text-[#14181A] dark:text-[#F5F0E6]">
              <span>Estimated Total (incl. tax)</span>
              <span className="font-mono tabular-nums">
                {formatCurrency(summary.totalAmount, summary.currency)}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => go('/cart')}
                className="rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/35 px-4 py-2.5 text-xs font-medium text-[#14181A] dark:text-[#F5F0E6] cursor-pointer"
              >
                View Full Cart
              </button>
              <button
                type="button"
                onClick={() => go('/checkout')}
                className="rounded-md bg-[#121719] dark:bg-[#D4AF37] px-4 py-2.5 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] hover:bg-[#1E2528] dark:hover:bg-[#E2C05B] cursor-pointer"
              >
                Checkout
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
