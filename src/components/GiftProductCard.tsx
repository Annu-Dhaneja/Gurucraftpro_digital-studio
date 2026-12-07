import { useState } from 'react';
import { Heart, ShoppingBag, Star, Zap } from 'lucide-react';
import { useCartWishlist } from '../lib/cartContext.tsx';
import { getProductPriceSummary } from '../lib/priceDisplay.ts';
import type { CustomProduct } from '../shared/types.ts';
import { StudioMedia } from './StudioMedia.tsx';

interface GiftProductCardProps {
  product: CustomProduct;
  onNavigate: (path: string) => void;
}

export function GiftProductCard({ product, onNavigate }: GiftProductCardProps) {
  const { addToCart, isWishlisted, toggleWishlist } = useCartWishlist();
  const [hovered, setHovered] = useState(false);
  const [adding, setAdding] = useState(false);
  const [buying, setBuying] = useState(false);

  const summary = getProductPriceSummary(product);
  const wished = isWishlisted('custom_product', product.id);

  const stockQty = product.stock_quantity ?? 25;
  const inStock = product.is_available === 1 && stockQty > 0;
  const lowStock = inStock && stockQty <= 5;

  const secondaryImage =
    Array.isArray(product.gallery_images) && product.gallery_images.length > 1
      ? product.gallery_images.find((url) => url && url !== product.image_url) || null
      : null;

  const activeImage = hovered && secondaryImage ? secondaryImage : product.image_url;

  const defaultCustomizations = () => {
    const out: Record<string, string> = {};
    if (Array.isArray(product.sizes) && product.sizes.length > 0) {
      out.size = product.sizes[0];
    }
    if (Array.isArray(product.colors) && product.colors.length > 0) {
      out.color = product.colors[0];
    }
    return out;
  };

  const handleAddToCart = async () => {
    if (!inStock || adding || summary.isQuotable) return;
    setAdding(true);
    try {
      await addToCart(
        {
          itemType: 'custom_product',
          refId: product.id,
          quantity: product.min_quantity || 1,
          customizations: defaultCustomizations(),
        },
        true
      );
    } finally {
      setAdding(false);
    }
  };

  const handleBuyNow = async () => {
    if (!inStock || buying || summary.isQuotable) return;
    setBuying(true);
    try {
      await addToCart(
        {
          itemType: 'custom_product',
          refId: product.id,
          quantity: product.min_quantity || 1,
          customizations: defaultCustomizations(),
        },
        false
      );
      onNavigate('/checkout');
    } finally {
      setBuying(false);
    }
  };

  return (
    <article
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="group flex flex-col overflow-hidden rounded-xl border border-[#E5DEC9]/80 dark:border-[#D4AF37]/20 bg-white/95 dark:bg-[#121719] shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_14px_34px_rgba(0,0,0,0.38)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#C89D54] dark:hover:border-[#D4AF37]/60"
    >
      <div className="relative overflow-hidden bg-[#FAF7F0] dark:bg-[#0A0D0E]">
        <button
          type="button"
          onClick={() => onNavigate(`/products/${product.slug}`)}
          className="block w-full text-left cursor-pointer"
          aria-label={`View ${product.name}`}
        >
          <StudioMedia
            src={activeImage}
            alt={product.name}
            title={product.name}
            aspectClass="aspect-[4/3]"
            className="transition-transform duration-300 group-hover:scale-[1.03]"
          />
        </button>

        <button
          type="button"
          onClick={() => toggleWishlist('custom_product', product.id)}
          aria-label={wished ? `Remove ${product.name} from wishlist` : `Add ${product.name} to wishlist`}
          className="absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/92 dark:bg-[#0A0D0E]/88 border border-[#E5DEC9] dark:border-[#D4AF37]/35 text-[#14181A] dark:text-[#F5F0E6] shadow-sm transition-colors hover:border-[#D4AF37] cursor-pointer"
        >
          <Heart className={`h-4 w-4 ${wished ? 'fill-current text-[#D4AF37]' : ''}`} />
        </button>
      </div>

      <div className="flex flex-1 flex-col justify-between p-4 sm:p-5 gap-3">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="font-medium text-[#8E6822] dark:text-[#D4AF37] truncate">
              {product.category_name || 'Gift & Accessory'}
            </span>
            <span
              className={`shrink-0 font-medium ${
                !inStock
                  ? 'text-red-600 dark:text-red-400'
                  : lowStock
                    ? 'text-amber-700 dark:text-amber-300'
                    : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {!inStock ? 'Out of Stock' : lowStock ? `Only ${stockQty} left` : 'In Stock'}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onNavigate(`/products/${product.slug}`)}
            className="block w-full text-left cursor-pointer"
          >
            <h3 className="font-display text-lg font-semibold leading-snug text-[#14181A] dark:text-[#F5F0E6] group-hover:text-[#8E6822] dark:group-hover:text-[#D4AF37] transition-colors line-clamp-1">
              {product.name}
            </h3>
          </button>

          <p className="text-xs leading-relaxed text-[#4B463D] dark:text-[#B5AFA4] line-clamp-2">
            {product.description}
          </p>

          <div className="flex items-center gap-2 pt-0.5 text-xs">
            {(product.review_count || 0) > 0 && product.rating_avg ? (
              <div className="inline-flex items-center gap-1 font-medium text-[#14181A] dark:text-[#F5F0E6]">
                <Star className="h-3.5 w-3.5 fill-[#D4AF37] text-[#D4AF37]" />
                <span className="tabular-nums">{Number(product.rating_avg).toFixed(1)}</span>
                <span className="text-[#6E685D] dark:text-[#B5AFA4] tabular-nums">
                  ({product.review_count})
                </span>
              </div>
            ) : (
              <span className="text-[11px] text-[#6E685D] dark:text-[#B5AFA4]">
                {product.allow_photo_upload === 1
                  ? 'Photo & text customizable'
                  : product.allow_custom_text === 1
                    ? 'Name customizable'
                    : 'Ready to customize'}
              </span>
            )}
          </div>
        </div>

        <div className="space-y-3 pt-2 border-t border-[#EFE9DA]/80 dark:border-[#D4AF37]/10">
          <div className="flex flex-wrap items-baseline gap-2">
            <span className="font-mono text-base font-semibold text-[#14181A] dark:text-[#F5F0E6] tabular-nums">
              {summary.headline}
            </span>
            {summary.originalHeadline && (
              <span className="font-mono text-xs text-[#6E685D] dark:text-[#B5AFA4] line-through tabular-nums">
                {summary.originalHeadline}
              </span>
            )}
            {summary.discountBadgeText && (
              <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                {summary.discountBadgeText}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={!inStock || adding || summary.isQuotable}
              onClick={handleAddToCart}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D8CEB8] dark:border-[#D4AF37]/35 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs font-medium text-[#14181A] dark:text-[#F5F0E6] hover:border-[#D4AF37] disabled:opacity-45 cursor-pointer"
            >
              <ShoppingBag className="h-3.5 w-3.5 shrink-0" />
              <span>{adding ? 'Adding...' : 'Add to Cart'}</span>
            </button>
            <button
              type="button"
              disabled={!inStock || buying || summary.isQuotable}
              onClick={handleBuyNow}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#121719] dark:bg-[#D4AF37] px-3 py-2 text-xs font-semibold text-[#F5F0E6] dark:text-[#0A0D0E] hover:bg-[#1E2528] dark:hover:bg-[#E2C05B] disabled:opacity-45 cursor-pointer"
            >
              <Zap className="h-3.5 w-3.5 shrink-0" />
              <span>{buying ? '...' : 'Buy Now'}</span>
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
