import { useMemo } from 'react';
import { Heart, ShoppingBag, Trash2 } from 'lucide-react';
import { StudioMedia } from '../components/StudioMedia.tsx';
import { useCartWishlist } from '../lib/cartContext.tsx';
import {
  getInvitationPriceSummary,
  getProductPriceSummary,
  getServicePriceSummary,
} from '../lib/priceDisplay.ts';
import type {
  CustomProduct,
  InvitationDesign,
  Service,
  WishlistItemRecord,
} from '../shared/types.ts';

interface WishlistPageProps {
  services: Service[];
  products: CustomProduct[];
  invitations: InvitationDesign[];
  isAuthenticated: boolean;
  onNavigate: (path: string) => void;
}

export function WishlistPage({
  services,
  products,
  invitations,
  isAuthenticated,
  onNavigate,
}: WishlistPageProps) {
  const { wishlistIds, wishlistItems, toggleWishlist, addToCart } = useCartWishlist();

  const resolvedItems: WishlistItemRecord[] = useMemo(() => {
    if (isAuthenticated && wishlistItems.length > 0) return wishlistItems;
    const list: WishlistItemRecord[] = [];
    for (const entry of wishlistIds) {
      if (entry.itemType === 'service') {
        const s = services.find((x) => x.id === entry.refId);
        if (!s) continue;
        const p = getServicePriceSummary(s);
        list.push({
          id: s.id,
          item_type: 'service',
          ref_id: s.id,
          slug: s.slug,
          title: s.name,
          category_name: s.category_name || 'Design Service',
          image_url: s.preview_image,
          headline_price: p.headline,
          can_add_to_cart: !p.isQuotable && s.is_available === 1,
          created_at: s.created_at,
        });
      } else if (entry.itemType === 'custom_product') {
        const pr = products.find((x) => x.id === entry.refId);
        if (!pr) continue;
        const p = getProductPriceSummary(pr);
        list.push({
          id: pr.id,
          item_type: 'custom_product',
          ref_id: pr.id,
          slug: pr.slug,
          title: pr.name,
          category_name: pr.category_name || 'Custom Product',
          image_url: pr.image_url,
          headline_price: p.headline,
          can_add_to_cart: !p.isQuotable && pr.is_available === 1,
          created_at: pr.created_at,
        });
      } else if (entry.itemType === 'invitation') {
        const inv = invitations.find((x) => x.id === entry.refId);
        if (!inv) continue;
        const p = getInvitationPriceSummary(inv);
        list.push({
          id: inv.id,
          item_type: 'invitation',
          ref_id: inv.id,
          slug: inv.slug,
          title: inv.title,
          category_name: inv.category_name || 'Invitation Studio',
          image_url: inv.preview_image,
          headline_price: p.headline,
          can_add_to_cart: !p.isQuotable && inv.is_available === 1,
          created_at: inv.created_at,
        });
      }
    }
    return list;
  }, [isAuthenticated, wishlistItems, wishlistIds, services, products, invitations]);

  const handleMoveToCart = async (item: WishlistItemRecord) => {
    await addToCart({
      itemType: item.item_type,
      refId: item.ref_id,
      quantity: 1,
    });
  };

  const detailPath = (item: WishlistItemRecord) =>
    item.item_type === 'service'
      ? `/services/${item.slug}`
      : item.item_type === 'custom_product'
        ? `/products/${item.slug}`
        : `/invitations/${item.slug}`;

  return (
    <div className="w-full">
      <section className="royal-band-charcoal">
        <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-12">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#8E6822] dark:text-[#D4AF37]">
            Saved Studio Curation
          </p>
          <h1 className="mt-1 font-display text-4xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
            Your Wishlist ({resolvedItems.length})
          </h1>
        </div>
      </section>

      <section className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-12">
        {resolvedItems.length === 0 ? (
          <div className="py-16 text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-white dark:bg-[#121719] text-[#8E6822] dark:text-[#D4AF37] shadow-sm">
              <Heart className="h-5 w-5" />
            </div>
            <p className="font-display text-2xl font-semibold">No Saved Items Yet</p>
            <p className="mx-auto max-w-md text-sm text-[#4B463D] dark:text-[#B5AFA4]">
              Tap the heart icon on any book cover service, custom product, or invitation design to save it here.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/products')}
              className="rounded-lg bg-[#121719] dark:bg-[#D4AF37] px-5 py-2.5 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
            >
              Explore Custom Products
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {resolvedItems.map((item) => (
              <div
                key={`${item.item_type}-${item.ref_id}`}
                className="flex flex-col overflow-hidden rounded-xl bg-white/95 dark:bg-[#121719] shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)] transition-all hover:-translate-y-0.5"
              >
                <StudioMedia
                  src={item.image_url}
                  alt={item.title}
                  title={item.title}
                  aspectClass="aspect-[4/3]"
                />
                <div className="flex flex-1 flex-col justify-between p-5 space-y-4">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs text-[#8E6822] dark:text-[#D4AF37]">
                        {item.category_name}
                      </p>
                      <button
                        type="button"
                        onClick={() => toggleWishlist(item.item_type, item.ref_id)}
                        aria-label={`Remove ${item.title} from wishlist`}
                        className="text-[#6E685D] hover:text-red-600 dark:text-[#B5AFA4] cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <h2 className="mt-1 font-display text-xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                      {item.title}
                    </h2>
                    <p className="mt-1 font-mono text-sm font-medium text-[#14181A] dark:text-[#F5F0E6] tabular-nums">
                      {item.headline_price}
                    </p>
                  </div>

                  <div className="flex gap-2 pt-3">
                    <button
                      type="button"
                      onClick={() => onNavigate(detailPath(item))}
                      className="flex-1 rounded-lg bg-[#FAF7F0] dark:bg-[#171D20] px-3 py-2 text-xs font-medium cursor-pointer hover:text-[#D4AF37]"
                    >
                      View &amp; Customize
                    </button>
                    {item.can_add_to_cart && (
                      <button
                        type="button"
                        onClick={() => handleMoveToCart(item)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#121719] dark:bg-[#D4AF37] px-3 py-2 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
                      >
                        <ShoppingBag className="h-3.5 w-3.5" />
                        <span>Add</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
