import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { CustomerPublic } from '../components/CustomerAuthFields.tsx';
import { apiFetch } from './api.ts';
import type {
  CartItemInput,
  CartItemType,
  HydratedCartItem,
  WishlistItemRecord,
} from '../shared/types.ts';

export interface CartSummaryTotals {
  itemCount: number;
  subtotal: number;
  promoDiscountAmount: number;
  couponDiscountAmount: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  currency: string;
  appliedCouponCode?: string;
  couponError?: string;
}

interface CartWishlistContextValue {
  items: HydratedCartItem[];
  summary: CartSummaryTotals;
  loadingCart: boolean;
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  couponCode: string;
  setCouponCode: (code: string) => void;
  applyCoupon: (code: string) => Promise<void>;
  addToCart: (input: CartItemInput, openDrawer?: boolean) => Promise<void>;
  updateCartItem: (
    id: number | string,
    patch: Partial<CartItemInput>
  ) => Promise<void>;
  removeFromCart: (id: number | string) => Promise<void>;
  clearCart: () => Promise<void>;
  refreshCartAndWishlist: () => Promise<void>;
  wishlistIds: Array<{ itemType: CartItemType; refId: number }>;
  wishlistItems: WishlistItemRecord[];
  isWishlisted: (itemType: CartItemType, refId: number) => boolean;
  toggleWishlist: (itemType: CartItemType, refId: number) => Promise<boolean>;
  compareIds: number[];
  toggleCompare: (productId: number) => { added: boolean; message?: string };
  clearCompare: () => void;
}

const GUEST_CART_KEY = 'bookcraft_guest_cart_v1';
const GUEST_WISHLIST_KEY = 'bookcraft_guest_wishlist_v1';
const COMPARE_KEY = 'bookcraft_compare_products_v1';

const EMPTY_SUMMARY: CartSummaryTotals = {
  itemCount: 0,
  subtotal: 0,
  promoDiscountAmount: 0,
  couponDiscountAmount: 0,
  discountAmount: 0,
  taxAmount: 0,
  totalAmount: 0,
  currency: 'USD',
};

const CartWishlistContext = createContext<CartWishlistContextValue | null>(null);

function readGuestCart(): CartItemInput[] {
  try {
    const raw = localStorage.getItem(GUEST_CART_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CartItemInput[]) : [];
  } catch {
    return [];
  }
}

function writeGuestCart(items: CartItemInput[]): void {
  try {
    localStorage.setItem(GUEST_CART_KEY, JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
}

function readGuestWishlist(): Array<{ itemType: CartItemType; refId: number }> {
  try {
    const raw = localStorage.getItem(GUEST_WISHLIST_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeGuestWishlist(list: Array<{ itemType: CartItemType; refId: number }>): void {
  try {
    localStorage.setItem(GUEST_WISHLIST_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

function readCompareIds(): number[] {
  try {
    const raw = localStorage.getItem(COMPARE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((n) => typeof n === 'number') : [];
  } catch {
    return [];
  }
}

export function CartWishlistProvider({
  customer,
  children,
}: {
  customer: CustomerPublic | null;
  children: ReactNode;
}) {
  const [items, setItems] = useState<HydratedCartItem[]>([]);
  const [summary, setSummary] = useState<CartSummaryTotals>(EMPTY_SUMMARY);
  const [loadingCart, setLoadingCart] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [couponCode, setCouponCode] = useState('');
  const [wishlistItems, setWishlistItems] = useState<WishlistItemRecord[]>([]);
  const [guestWishlist, setGuestWishlist] = useState<
    Array<{ itemType: CartItemType; refId: number }>
  >(() => readGuestWishlist());
  const [compareIds, setCompareIds] = useState<number[]>(() => readCompareIds());

  const mergedForCustomerRef = useRef<number | null>(null);

  const hydrateGuestCart = useCallback(
    async (rawItems: CartItemInput[], promo = couponCode) => {
      if (rawItems.length === 0) {
        setItems([]);
        setSummary(EMPTY_SUMMARY);
        return;
      }
      setLoadingCart(true);
      try {
        const res = await apiFetch<{
          items: HydratedCartItem[];
          summary: CartSummaryTotals;
        }>('/api/cart/preview', {
          method: 'POST',
          json: { items: rawItems, couponCode: promo || undefined },
        });
        const nextItems = (res.items || []).map((it, idx) => ({
          ...it,
          id: rawItems[idx]?.id || it.id || `guest-${idx}-${it.itemType}-${it.refId}`,
        }));
        setItems(nextItems);
        setSummary(res.summary || EMPTY_SUMMARY);
      } finally {
        setLoadingCart(false);
      }
    },
    [couponCode]
  );

  const refreshCartAndWishlist = useCallback(
    async (promoOverride?: string) => {
      const promo = promoOverride !== undefined ? promoOverride : couponCode;
      if (customer) {
        setLoadingCart(true);
        try {
          const guestPending = readGuestCart();
          if (guestPending.length > 0 && mergedForCustomerRef.current !== customer.id) {
            mergedForCustomerRef.current = customer.id;
            await apiFetch('/api/customer/cart/merge', {
              method: 'POST',
              json: { items: guestPending },
            });
            writeGuestCart([]);
          }

          const guestWish = readGuestWishlist();
          if (guestWish.length > 0) {
            for (const entry of guestWish) {
              await apiFetch('/api/customer/wishlist', {
                method: 'POST',
                json: { itemType: entry.itemType, refId: entry.refId },
              }).catch(() => {});
            }
            writeGuestWishlist([]);
            setGuestWishlist([]);
          }

          const [cartRes, wishRes] = await Promise.all([
            apiFetch<{ items: HydratedCartItem[]; summary: CartSummaryTotals }>(
              `/api/customer/cart${promo ? `?coupon=${encodeURIComponent(promo)}` : ''}`
            ),
            apiFetch<{ items: WishlistItemRecord[] }>('/api/customer/wishlist'),
          ]);
          setItems(cartRes.items || []);
          setSummary(cartRes.summary || EMPTY_SUMMARY);
          setWishlistItems(wishRes.items || []);
        } finally {
          setLoadingCart(false);
        }
      } else {
        mergedForCustomerRef.current = null;
        setWishlistItems([]);
        await hydrateGuestCart(readGuestCart(), promo);
      }
    },
    [customer, couponCode, hydrateGuestCart]
  );

  useEffect(() => {
    refreshCartAndWishlist();
  }, [customer?.id]);

  // Global keyboard shortcut Cmd/Ctrl + K for studio search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const applyCoupon = useCallback(
    async (code: string) => {
      const clean = code.trim().toUpperCase();
      setCouponCode(clean);
      await refreshCartAndWishlist(clean);
    },
    [refreshCartAndWishlist]
  );

  const addToCart = useCallback(
    async (input: CartItemInput, openDrawer = true) => {
      if (customer) {
        const res = await apiFetch<{
          items: HydratedCartItem[];
          summary: CartSummaryTotals;
        }>('/api/customer/cart', {
          method: 'POST',
          json: input,
        });
        setItems(res.items || []);
        setSummary(res.summary || EMPTY_SUMMARY);
      } else {
        const current = readGuestCart();
        const entry: CartItemInput = {
          ...input,
          id: input.id || `guest-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        };
        const updated = [...current, entry];
        writeGuestCart(updated);
        await hydrateGuestCart(updated, couponCode);
      }
      if (openDrawer) {
        setCartOpen(true);
      }
    },
    [customer, couponCode, hydrateGuestCart]
  );

  const updateCartItem = useCallback(
    async (id: number | string, patch: Partial<CartItemInput>) => {
      if (customer) {
        const res = await apiFetch<{
          items: HydratedCartItem[];
          summary: CartSummaryTotals;
        }>(`/api/customer/cart/${id}`, {
          method: 'PATCH',
          json: { ...patch, couponCode: couponCode || undefined },
        });
        setItems(res.items || []);
        setSummary(res.summary || EMPTY_SUMMARY);
      } else {
        const current = readGuestCart();
        const updated = current.map((entry, idx) => {
          const entryKey = entry.id || `guest-${idx}-${entry.itemType}-${entry.refId}`;
          if (entryKey === id || entry.id === id) {
            return { ...entry, ...patch };
          }
          return entry;
        });
        writeGuestCart(updated);
        await hydrateGuestCart(updated, couponCode);
      }
    },
    [customer, couponCode, hydrateGuestCart]
  );

  const removeFromCart = useCallback(
    async (id: number | string) => {
      if (customer) {
        const res = await apiFetch<{
          items: HydratedCartItem[];
          summary: CartSummaryTotals;
        }>(
          `/api/customer/cart/${id}${couponCode ? `?coupon=${encodeURIComponent(couponCode)}` : ''}`,
          { method: 'DELETE' }
        );
        setItems(res.items || []);
        setSummary(res.summary || EMPTY_SUMMARY);
      } else {
        const current = readGuestCart();
        const updated = current.filter((entry, idx) => {
          const entryKey = entry.id || `guest-${idx}-${entry.itemType}-${entry.refId}`;
          return entryKey !== id && entry.id !== id;
        });
        writeGuestCart(updated);
        await hydrateGuestCart(updated, couponCode);
      }
    },
    [customer, couponCode, hydrateGuestCart]
  );

  const clearCart = useCallback(async () => {
    if (customer) {
      const res = await apiFetch<{
        items: HydratedCartItem[];
        summary: CartSummaryTotals;
      }>('/api/customer/cart', { method: 'DELETE' });
      setItems(res.items || []);
      setSummary(res.summary || EMPTY_SUMMARY);
    } else {
      writeGuestCart([]);
      setItems([]);
      setSummary(EMPTY_SUMMARY);
    }
  }, [customer]);

  const wishlistIds = useMemo(() => {
    if (customer) {
      return wishlistItems.map((w) => ({ itemType: w.item_type, refId: w.ref_id }));
    }
    return guestWishlist;
  }, [customer, wishlistItems, guestWishlist]);

  const isWishlisted = useCallback(
    (itemType: CartItemType, refId: number) =>
      wishlistIds.some((w) => w.itemType === itemType && w.refId === refId),
    [wishlistIds]
  );

  const toggleWishlist = useCallback(
    async (itemType: CartItemType, refId: number): Promise<boolean> => {
      const exists = isWishlisted(itemType, refId);
      if (customer) {
        if (exists) {
          const res = await apiFetch<{ items: WishlistItemRecord[] }>(
            `/api/customer/wishlist/${itemType}/${refId}`,
            { method: 'DELETE' }
          );
          setWishlistItems(res.items || []);
          return false;
        }
        const res = await apiFetch<{ items: WishlistItemRecord[] }>('/api/customer/wishlist', {
          method: 'POST',
          json: { itemType, refId },
        });
        setWishlistItems(res.items || []);
        return true;
      }

      const next = exists
        ? guestWishlist.filter((w) => !(w.itemType === itemType && w.refId === refId))
        : [...guestWishlist, { itemType, refId }];
      writeGuestWishlist(next);
      setGuestWishlist(next);
      return !exists;
    },
    [customer, guestWishlist, isWishlisted]
  );

  const toggleCompare = useCallback((productId: number) => {
    let outcome: { added: boolean; message?: string } = { added: false };
    setCompareIds((prev) => {
      if (prev.includes(productId)) {
        const next = prev.filter((id) => id !== productId);
        try {
          localStorage.setItem(COMPARE_KEY, JSON.stringify(next));
        } catch {
          // ignore storage quota/sandbox errors
        }
        outcome = { added: false };
        return next;
      }
      if (prev.length >= 4) {
        outcome = { added: false, message: 'Compare up to 4 custom products at a time.' };
        return prev;
      }
      const next = [...prev, productId];
      try {
        localStorage.setItem(COMPARE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota/sandbox errors
      }
      outcome = { added: true };
      return next;
    });
    return outcome;
  }, []);

  const clearCompare = useCallback(() => {
    setCompareIds([]);
    try {
      localStorage.removeItem(COMPARE_KEY);
    } catch {
      // ignore storage quota/sandbox errors
    }
  }, []);

  return (
    <CartWishlistContext.Provider
      value={{
        items,
        summary,
        loadingCart,
        cartOpen,
        setCartOpen,
        searchOpen,
        setSearchOpen,
        couponCode,
        setCouponCode,
        applyCoupon,
        addToCart,
        updateCartItem,
        removeFromCart,
        clearCart,
        refreshCartAndWishlist,
        wishlistIds,
        wishlistItems,
        isWishlisted,
        toggleWishlist,
        compareIds,
        toggleCompare,
        clearCompare,
      }}
    >
      {children}
    </CartWishlistContext.Provider>
  );
}

export function useCartWishlist(): CartWishlistContextValue {
  const ctx = useContext(CartWishlistContext);
  if (!ctx) {
    throw new Error('useCartWishlist must be used within CartWishlistProvider');
  }
  return ctx;
}
