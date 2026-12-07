import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  Columns,
  CreditCard,
  Heart,
  MessageCircle,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Star,
  Truck,
  Upload,
  Zap,
} from 'lucide-react';
import {
  CustomerAuthFields,
  type CustomerPublic,
} from '../components/CustomerAuthFields.tsx';
import { GiftProductCard } from '../components/GiftProductCard.tsx';
import { StudioMedia } from '../components/StudioMedia.tsx';
import { buildWhatsAppUrl, resolveWhatsAppMessage } from '../components/WhatsAppButton.tsx';
import { apiFetch } from '../lib/api.ts';
import { useCartWishlist } from '../lib/cartContext.tsx';
import { getProductPriceSummary } from '../lib/priceDisplay.ts';
import { startRazorpayOrderCheckout } from '../lib/razorpayClient.ts';
import { recordRecentlyViewed } from '../lib/recentlyViewed.ts';
import { calculateProductPrice, formatCurrency } from '../shared/pricing.ts';
import type {
  CustomProduct,
  DiscountOffer,
  Order,
  ProductReview,
  RazorpayConfigPublic,
  WhatsappSettings,
} from '../shared/types.ts';

interface ProductDetailPageProps {
  slug: string;
  customer: CustomerPublic | null;
  whatsappSettings: WhatsappSettings;
  studioName: string;
  onCustomerChange: (c: CustomerPublic) => void;
  onNavigate: (path: string) => void;
  onLoadedProduct?: (p: CustomProduct | null) => void;
}

export function ProductDetailPage({
  slug,
  customer,
  whatsappSettings,
  studioName,
  onCustomerChange,
  onNavigate,
  onLoadedProduct,
}: ProductDetailPageProps) {
  const [product, setProduct] = useState<CustomProduct | null>(null);
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [relatedProducts, setRelatedProducts] = useState<CustomProduct[]>([]);
  const { addToCart, isWishlisted, toggleWishlist, compareIds, toggleCompare } = useCartWishlist();
  const [razorpayConfig, setRazorpayConfig] = useState<RazorpayConfigPublic | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeImageUrl, setActiveImageUrl] = useState<string | null>(null);
  const [selections, setSelections] = useState<Record<string, string | boolean | number>>({});
  const [quantity, setQuantity] = useState(1);
  const [expressDelivery, setExpressDelivery] = useState(false);
  const [deliveryPreference, setDeliveryPreference] = useState('Standard Courier');
  const [instructions, setInstructions] = useState('');
  const [files, setFiles] = useState<File[]>([]);

  const [uploadingPersonalization, setUploadingPersonalization] = useState(false);
  const [personalizationError, setPersonalizationError] = useState<string | null>(null);
  const [buyingNow, setBuyingNow] = useState(false);
  const [addingToCart, setAddingToCart] = useState(false);
  const [cartNotice, setCartNotice] = useState<string | null>(null);

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<DiscountOffer | null>(null);
  const [couponMsg, setCouponMsg] = useState<string | null>(null);

  const [inlineCustomer, setInlineCustomer] = useState({
    fullName: '',
    email: '',
    phone: '',
    companyOrPenName: '',
    password: '',
  });

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<Order | null>(null);
  const [payingNow, setPayingNow] = useState(false);
  const [paymentMessage, setPaymentMessage] = useState<string | null>(null);

  // Customer review submission state
  const [reviewForm, setReviewForm] = useState({
    customer_name: customer?.full_name || '',
    customer_email: customer?.email || '',
    rating: 5,
    title: '',
    comment: '',
  });
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewMsg, setReviewMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (customer) {
      setReviewForm((prev) => ({
        ...prev,
        customer_name: prev.customer_name || customer.full_name,
        customer_email: prev.customer_email || customer.email,
      }));
    }
  }, [customer]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setCreatedOrder(null);
    setCartNotice(null);
    setPersonalizationError(null);
    Promise.all([
      apiFetch<{
        product: CustomProduct;
        reviews?: ProductReview[];
        relatedProducts?: CustomProduct[];
      }>(`/api/products/${slug}`),
      apiFetch<RazorpayConfigPublic>('/api/payments/config').catch(() => null),
    ])
      .then(([res, rzpRes]) => {
        if (!active) return;
        setProduct(res.product);
        setReviews(res.reviews || []);
        setRelatedProducts(res.relatedProducts || []);
        setActiveImageUrl(res.product.image_url || res.product.gallery_images?.[0] || null);
        if (onLoadedProduct) onLoadedProduct(res.product);
        recordRecentlyViewed({
          itemType: 'custom_product',
          refId: res.product.id,
          slug: res.product.slug,
          title: res.product.name,
          categoryName: res.product.category_name || 'Custom Product',
          imageUrl: res.product.image_url,
          priceHeadline: getProductPriceSummary(res.product).headline,
        });
        setRazorpayConfig(rzpRes);
        setQuantity(res.product.min_quantity || 1);
        const defaults: Record<string, string> = {};
        for (const opt of res.product.options || []) {
          defaults[opt.option_key] = opt.default_value || opt.choices?.[0]?.value || '';
        }
        if (Array.isArray(res.product.sizes) && res.product.sizes.length > 0) {
          defaults.size = res.product.sizes[0];
        }
        if (Array.isArray(res.product.colors) && res.product.colors.length > 0) {
          defaults.color = res.product.colors[0];
        }
        setSelections(defaults);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load product.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      if (onLoadedProduct) onLoadedProduct(null);
    };
  }, [slug, onLoadedProduct]);

  const galleryImages = useMemo(() => {
    if (!product) return [] as string[];
    const all = [product.image_url, ...(product.gallery_images || [])].filter(
      (u): u is string => Boolean(u && u.trim())
    );
    return Array.from(new Set(all));
  }, [product]);

  const breakdown = useMemo(() => {
    if (!product) return null;
    return calculateProductPrice({
      product,
      quantity,
      selections,
      expressDelivery,
      coupon: appliedCoupon,
    });
  }, [product, quantity, selections, expressDelivery, appliedCoupon]);

  const currency = product?.currency || breakdown?.currency || 'USD';
  const isGiftStore = product?.store_section === 'gift_store';
  const stockQty = product?.stock_quantity ?? 25;
  const inStock = Boolean(product && product.is_available === 1 && stockQty > 0);
  const priceSummary = product ? getProductPriceSummary(product) : null;

  const handleUploadPersonalizationPhoto = async (file: File | undefined) => {
    if (!file) return;
    setUploadingPersonalization(true);
    setPersonalizationError(null);
    try {
      const fd = new FormData();
      fd.append('photo', file);
      const res = await apiFetch<{
        fileId: number;
        originalName: string;
        previewUrl: string;
      }>('/api/uploads/personalization', {
        method: 'POST',
        body: fd,
      });
      setSelections((prev) => ({
        ...prev,
        uploadedPhotoFileId: res.fileId,
        uploadedPhotoPreviewUrl: res.previewUrl,
        uploadedPhotoName: res.originalName,
      }));
    } catch (err) {
      setPersonalizationError(err instanceof Error ? err.message : 'Photo upload failed.');
    } finally {
      setUploadingPersonalization(false);
    }
  };

  const handleApplyCoupon = async () => {
    setCouponMsg(null);
    if (!couponInput.trim()) {
      setAppliedCoupon(null);
      return;
    }
    try {
      const res = await apiFetch<{ discount: DiscountOffer }>('/api/discounts/validate', {
        method: 'POST',
        json: { code: couponInput.trim(), target: 'products' },
      });
      setAppliedCoupon(res.discount);
      setCouponMsg(`Applied ${res.discount.code}: ${res.discount.title}`);
    } catch (err) {
      setAppliedCoupon(null);
      setCouponMsg(err instanceof Error ? err.message : 'Invalid promo code.');
    }
  };

  const handleAddConfiguredToCart = async () => {
    if (!product || !inStock) return;
    setAddingToCart(true);
    setCartNotice(null);
    try {
      await addToCart(
        {
          itemType: 'custom_product',
          refId: product.id,
          quantity,
          expressDelivery,
          customizations: {
            ...selections,
            ...(instructions.trim() ? { instructions: instructions.trim() } : {}),
          },
        },
        true
      );
      setCartNotice(`${product.name} added to your shopping cart.`);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Could not add item to cart.');
    } finally {
      setAddingToCart(false);
    }
  };

  const handleBuyNow = async () => {
    if (!product || !inStock) return;
    setBuyingNow(true);
    setSubmitError(null);
    try {
      await addToCart(
        {
          itemType: 'custom_product',
          refId: product.id,
          quantity,
          expressDelivery,
          customizations: {
            ...selections,
            ...(instructions.trim() ? { instructions: instructions.trim() } : {}),
          },
        },
        false
      );
      onNavigate('/checkout');
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Could not proceed to checkout.');
    } finally {
      setBuyingNow(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!product || !breakdown) return;
    setSubmitError(null);
    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append(
        'payload',
        JSON.stringify({
          orderKind: 'product',
          refId: product.id,
          quantity,
          expressDelivery,
          couponCode: appliedCoupon?.code || '',
          deliveryPreference,
          instructions,
          customizations: selections,
          ...(customer
            ? {}
            : {
                customerName: inlineCustomer.fullName,
                customerEmail: inlineCustomer.email,
                customerPhone: inlineCustomer.phone,
                companyOrPenName: inlineCustomer.companyOrPenName,
                customerPassword: inlineCustomer.password,
              }),
        })
      );
      for (const f of files) {
        formData.append('files', f);
      }

      const res = await apiFetch<{ order: Order; customer: CustomerPublic }>('/api/orders', {
        method: 'POST',
        body: formData,
      });
      if (res.customer) {
        onCustomerChange(res.customer);
      }
      setCreatedOrder(res.order);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Order submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePayWithRazorpay = async () => {
    if (!createdOrder || !product) return;
    setPayingNow(true);
    setPaymentMessage(null);
    await startRazorpayOrderCheckout({
      orderNumber: createdOrder.order_number,
      studioName,
      description: product.name,
      onSuccess: async () => {
        const refreshed = await apiFetch<{ order: Order }>(
          `/api/customer/orders/${createdOrder.order_number}`
        );
        setCreatedOrder(refreshed.order);
        setPaymentMessage('Razorpay payment verified and saved on your order.');
        setPayingNow(false);
      },
      onError: (msg) => {
        setPaymentMessage(msg);
        setPayingNow(false);
      },
      onCancel: () => setPayingNow(false),
    });
  };

  const handleReviewSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!product) return;
    setSubmittingReview(true);
    setReviewMsg(null);
    try {
      const res = await apiFetch<{
        review: ProductReview;
        rating_avg: number;
        review_count: number;
      }>(`/api/products/${product.slug}/reviews`, {
        method: 'POST',
        json: reviewForm,
      });
      setReviews((prev) => [res.review, ...prev]);
      setProduct((prev) =>
        prev
          ? {
              ...prev,
              rating_avg: res.rating_avg,
              review_count: res.review_count,
            }
          : prev
      );
      setReviewForm((prev) => ({ ...prev, title: '', comment: '', rating: 5 }));
      setReviewMsg({ type: 'success', text: 'Thank you! Your review has been published.' });
    } catch (err) {
      setReviewMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not publish review.',
      });
    } finally {
      setSubmittingReview(false);
    }
  };

  if (loading) {
    return (
      <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-16 text-sm text-[#4B463D] dark:text-[#B5AFA4]">
        Loading product specifications...
      </div>
    );
  }

  if (error || !product || !breakdown) {
    return (
      <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-16">
        <p className="text-base font-medium">{error || 'Product not found.'}</p>
        <button
          type="button"
          onClick={() => onNavigate('/gift-store')}
          className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-[#8E6822] dark:text-[#D4AF37] cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Gift &amp; Accessories Store
        </button>
      </div>
    );
  }

  if (createdOrder) {
    const canPayOnline =
      razorpayConfig?.configured &&
      createdOrder.pricing_status === 'Calculated' &&
      createdOrder.total_amount > 0 &&
      !createdOrder.payment_status.startsWith('Paid');

    return (
      <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-16 flex justify-center">
        <div className="w-full max-w-2xl rounded-xl border border-[#D4AF37]/20 bg-white/95 dark:bg-[#121719] p-8 space-y-6 shadow-[0_12px_32px_rgba(20,24,26,0.06)] dark:shadow-[0_18px_40px_rgba(0,0,0,0.45)]">
          <div className="flex items-center gap-3 text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="h-6 w-6 shrink-0" />
            <h1 className="font-display text-3xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
              Order Confirmed in Studio Ledger
            </h1>
          </div>
          <p className="text-sm text-[#4B463D] dark:text-[#B5AFA4]">
            Your personalized specification for <strong>{product.name}</strong> has been saved.
          </p>
          <div className="rounded-lg bg-[#FAF7F0] dark:bg-[#0F1315] p-4 space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-[#4B463D] dark:text-[#B5AFA4]">Order ID</span>
              <span className="font-mono font-semibold tabular-nums">{createdOrder.order_number}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#4B463D] dark:text-[#B5AFA4]">Production Status</span>
              <span className="font-medium">{createdOrder.status}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#4B463D] dark:text-[#B5AFA4]">Payment Status</span>
              <span className="font-medium">{createdOrder.payment_status}</span>
            </div>
            <div className="flex justify-between pt-2">
              <span className="text-[#4B463D] dark:text-[#B5AFA4]">Total Amount</span>
              <span className="font-mono font-semibold tabular-nums">
                {createdOrder.pricing_status === 'Calculated'
                  ? formatCurrency(createdOrder.total_amount, createdOrder.currency || currency)
                  : createdOrder.pricing_status}
              </span>
            </div>
          </div>

          {paymentMessage && (
            <div className="rounded-md border border-[#D4AF37]/40 bg-[#FAF7F0] dark:bg-[#171D20] px-4 py-3 text-xs">
              {paymentMessage}
            </div>
          )}

          <div className="flex flex-wrap gap-3">
            {canPayOnline && (
              <button
                type="button"
                disabled={payingNow}
                onClick={handlePayWithRazorpay}
                className="inline-flex items-center gap-2 rounded-md bg-[#121719] dark:bg-[#D4AF37] px-5 py-2.5 text-sm font-medium text-[#F5F0E6] dark:text-[#0A0D0E] hover:bg-[#1E2528] dark:hover:bg-[#E2C05B] disabled:opacity-50 cursor-pointer"
              >
                <CreditCard className="h-4 w-4" />
                <span>
                  {payingNow
                    ? 'Opening Razorpay...'
                    : `Pay Now via Razorpay (${formatCurrency(createdOrder.total_amount, createdOrder.currency || currency)})`}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('/dashboard')}
              className="rounded-md bg-[#14181A] dark:bg-[#171D20] px-5 py-2.5 text-sm font-medium text-white cursor-pointer"
            >
              Track Order in Dashboard
            </button>
            <button
              type="button"
              onClick={() => onNavigate(isGiftStore ? '/gift-store' : '/products')}
              className="rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 px-5 py-2.5 text-sm font-medium cursor-pointer"
            >
              {isGiftStore ? 'Back to Gift Store' : 'Browse More Products'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const whatsappHref = whatsappSettings.enabled
    ? buildWhatsAppUrl({
        phoneNumber: whatsappSettings.phoneNumber,
        message: resolveWhatsAppMessage(
          whatsappSettings,
          'product',
          product.name,
          `/products/${product.slug}`
        ),
      })
    : null;

  const uploadedPhotoPreview =
    typeof selections.uploadedPhotoPreviewUrl === 'string' ? selections.uploadedPhotoPreviewUrl : '';
  const uploadedPhotoName =
    typeof selections.uploadedPhotoName === 'string' ? selections.uploadedPhotoName : '';

  return (
    <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-10 space-y-14">
      <div>
        <button
          type="button"
          onClick={() => onNavigate(isGiftStore ? '/gift-store' : '/products')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4B463D] dark:text-[#B5AFA4] hover:text-[#14181A] dark:hover:text-[#F5F0E6] cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{isGiftStore ? 'Back to Gift & Accessories Store' : 'All Custom-Made Products'}</span>
        </button>

        <div className="mt-6 grid grid-cols-1 gap-8 xl:gap-12 lg:grid-cols-12">
          {/* Left Column: Multi-Angle Product Image Gallery & Details */}
          <div className="lg:col-span-6">
            <div className="lg:sticky lg:top-24 space-y-4">
              <div className="overflow-hidden rounded-xl border border-[#E5DEC9]/80 dark:border-[#D4AF37]/20 shadow-[0_10px_28px_rgba(20,24,26,0.08)] dark:shadow-[0_16px_38px_rgba(0,0,0,0.45)]">
                <StudioMedia
                  src={activeImageUrl || product.image_url}
                  alt={product.name}
                  title={product.name}
                  aspectClass="aspect-[4/3]"
                />
              </div>

              {galleryImages.length > 1 && (
                <div className="flex flex-wrap gap-2.5">
                  {galleryImages.map((imgUrl, idx) => {
                    const selected = (activeImageUrl || product.image_url) === imgUrl;
                    return (
                      <button
                        key={`${imgUrl}-${idx}`}
                        type="button"
                        onClick={() => setActiveImageUrl(imgUrl)}
                        className={`h-16 w-20 overflow-hidden rounded-lg border transition-all cursor-pointer ${
                          selected
                            ? 'border-[#8E6822] dark:border-[#D4AF37] ring-2 ring-[#D4AF37]/40'
                            : 'border-[#E5DEC9] dark:border-[#D4AF37]/20 opacity-75 hover:opacity-100'
                        }`}
                      >
                        <img
                          src={imgUrl}
                          alt={`${product.name} angle ${idx + 1}`}
                          className="h-full w-full object-cover"
                        />
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="rounded-xl bg-white/95 dark:bg-[#121719] border border-[#E5DEC9]/60 dark:border-[#D4AF37]/15 p-6 space-y-4 text-sm text-[#4B463D] dark:text-[#B5AFA4] shadow-[0_6px_20px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#8E6822] dark:text-[#D4AF37]">
                    Product Specifications &amp; Craft
                  </p>
                  <p className="mt-2 leading-relaxed">{product.description}</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#EFE9DA]/80 dark:border-[#D4AF37]/10 text-xs">
                  <div className="flex items-start gap-2">
                    <Truck className="h-4 w-4 text-[#8E6822] dark:text-[#D4AF37] shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                        Delivery Information
                      </p>
                      <p>
                        Dispatches in {product.delivery_days || 4} business days · Tracked courier nationwide.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <ShieldCheck className="h-4 w-4 text-[#8E6822] dark:text-[#D4AF37] shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                        Payment &amp; Warranty
                      </p>
                      <p>
                        {isGiftStore
                          ? 'Razorpay UPI/Card & Cash on Delivery available · Safe damage replacement.'
                          : 'Verified Razorpay payment · Studio quality assurance.'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Pricing, Sizes, Colors, Photo/Text Personalization, Cart & Checkout */}
          <div className="lg:col-span-6">
            <form
              onSubmit={handleSubmit}
              className="rounded-xl bg-white/95 dark:bg-[#121719] border border-[#E5DEC9]/70 dark:border-[#D4AF37]/20 p-6 sm:p-7 space-y-5 shadow-[0_8px_28px_rgba(20,24,26,0.06)] dark:shadow-[0_16px_38px_rgba(0,0,0,0.4)]"
            >
              <div className="flex flex-wrap items-start justify-between gap-3 pb-2 border-b border-[#EFE9DA]/80 dark:border-[#D4AF37]/10">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold uppercase tracking-wider text-[#8E6822] dark:text-[#D4AF37]">
                      {product.category_name}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`font-medium ${
                        !inStock
                          ? 'text-red-600 dark:text-red-400'
                          : stockQty <= 5
                            ? 'text-amber-700 dark:text-amber-300'
                            : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {!inStock
                        ? 'Out of Stock'
                        : stockQty <= 5
                          ? `Low Stock (${stockQty} remaining)`
                          : 'In Stock'}
                    </span>
                  </div>

                  <h1 className="font-display text-3xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                    {product.name}
                  </h1>

                  {(product.review_count || 0) > 0 && product.rating_avg ? (
                    <div className="flex items-center gap-1.5 text-xs">
                      <Star className="h-4 w-4 fill-[#D4AF37] text-[#D4AF37]" />
                      <span className="font-semibold tabular-nums">
                        {Number(product.rating_avg).toFixed(1)}
                      </span>
                      <span className="text-[#6E685D] dark:text-[#B5AFA4] tabular-nums">
                        ({product.review_count} verified review{product.review_count === 1 ? '' : 's'})
                      </span>
                    </div>
                  ) : null}

                  <div className="flex flex-wrap items-baseline gap-2.5 pt-1">
                    <span className="font-mono text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6] tabular-nums">
                      {breakdown.pricingStatus === 'Calculated'
                        ? formatCurrency(breakdown.totalAmount, currency)
                        : breakdown.pricingStatus}
                    </span>
                    {priceSummary?.originalHeadline && (
                      <span className="font-mono text-sm text-[#6E685D] dark:text-[#B5AFA4] line-through tabular-nums">
                        {priceSummary.originalHeadline}
                      </span>
                    )}
                    {priceSummary?.discountBadgeText && (
                      <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                        {priceSummary.discountBadgeText}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleWishlist('custom_product', product.id)}
                    aria-label="Toggle wishlist"
                    className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                      isWishlisted('custom_product', product.id)
                        ? 'border-[#D4AF37] text-[#8E6822] dark:text-[#D4AF37]'
                        : 'border-[#D8CEB8] dark:border-[#D4AF37]/30'
                    }`}
                  >
                    <Heart
                      className={`h-3.5 w-3.5 ${
                        isWishlisted('custom_product', product.id) ? 'fill-current' : ''
                      }`}
                    />
                    <span>Save</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleCompare(product.id)}
                    className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                      compareIds.includes(product.id)
                        ? 'border-[#D4AF37] bg-[#FAF7F0] dark:bg-[#D4AF37]/15'
                        : 'border-[#D8CEB8] dark:border-[#D4AF37]/30'
                    }`}
                  >
                    <Columns className="h-3.5 w-3.5" />
                    <span>{compareIds.includes(product.id) ? 'Comparing' : 'Compare'}</span>
                  </button>
                  {whatsappHref && (
                    <a
                      href={whatsappHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#D4AF37]/50 px-3 py-1.5 text-xs font-medium text-[#14181A] dark:text-[#D4AF37] hover:bg-[#D4AF37]/10"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>WhatsApp</span>
                    </a>
                  )}
                </div>
              </div>

              {/* Sizes selector (for Gift Store & configurable products) */}
              {Array.isArray(product.sizes) && product.sizes.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold">Select Size</label>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {product.sizes.map((sz) => {
                      const active = String(selections.size || '') === sz;
                      return (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => setSelections((prev) => ({ ...prev, size: sz }))}
                          className={`rounded-md border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                            active
                              ? 'border-[#8E6822] bg-[#121719] text-[#F5F0E6] dark:border-[#D4AF37] dark:bg-[#D4AF37] dark:text-[#0A0D0E]'
                              : 'border-[#D8CEB8] dark:border-[#D4AF37]/25 bg-[#FAF7F0] dark:bg-[#0A0D0E] text-[#4B463D] dark:text-[#B5AFA4]'
                          }`}
                        >
                          {sz}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Colors selector */}
              {Array.isArray(product.colors) && product.colors.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold">Select Color / Finish</label>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {product.colors.map((clr) => {
                      const active = String(selections.color || '') === clr;
                      return (
                        <button
                          key={clr}
                          type="button"
                          onClick={() => setSelections((prev) => ({ ...prev, color: clr }))}
                          className={`rounded-md border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                            active
                              ? 'border-[#8E6822] bg-[#121719] text-[#F5F0E6] dark:border-[#D4AF37] dark:bg-[#D4AF37] dark:text-[#0A0D0E]'
                              : 'border-[#D8CEB8] dark:border-[#D4AF37]/25 bg-[#FAF7F0] dark:bg-[#0A0D0E] text-[#4B463D] dark:text-[#B5AFA4]'
                          }`}
                        >
                          {clr}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Existing Studio Product Options */}
              {(product.options || []).map((opt) => (
                <div key={opt.id}>
                  <label className="block text-xs font-semibold">
                    {opt.option_label}
                    {opt.is_required ? ' *' : ''}
                  </label>

                  {opt.option_type === 'color' && opt.choices.length > 0 ? (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {opt.choices.map((c) => {
                        const active = String(selections[opt.option_key] || '') === c.value;
                        return (
                          <button
                            key={c.value}
                            type="button"
                            onClick={() =>
                              setSelections((prev) => ({ ...prev, [opt.option_key]: c.value }))
                            }
                            className={`inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs cursor-pointer ${
                              active
                                ? 'border-[#8E6822] bg-[#FAF7F0] dark:border-[#D4AF37] dark:bg-[#D4AF37]/12 font-medium'
                                : 'border-[#E5DEC9] dark:border-[#242A2D] text-[#4B463D] dark:text-[#B5AFA4]'
                            }`}
                          >
                            {c.swatchHex && (
                              <span
                                className="h-3.5 w-3.5 rounded-full border border-black/20"
                                style={{ backgroundColor: c.swatchHex }}
                              />
                            )}
                            <span>{c.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : opt.option_type === 'select' && opt.choices.length > 0 ? (
                    <select
                      value={String(selections[opt.option_key] || '')}
                      onChange={(e) =>
                        setSelections((prev) => ({ ...prev, [opt.option_key]: e.target.value }))
                      }
                      className="mt-1.5 w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#0A0D0E] px-3 py-2 text-sm focus:border-[#D4AF37] focus:outline-none"
                    >
                      {opt.choices.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                          {c.priceDelta !== 0
                            ? ` (${c.priceDelta > 0 ? '+' : ''}${formatCurrency(c.priceDelta, currency)}/unit)`
                            : ''}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type={opt.option_type === 'number' ? 'number' : 'text'}
                      required={opt.is_required === 1}
                      value={String(selections[opt.option_key] || '')}
                      onChange={(e) =>
                        setSelections((prev) => ({ ...prev, [opt.option_key]: e.target.value }))
                      }
                      placeholder={`Enter ${opt.option_label.toLowerCase()}...`}
                      className="mt-1.5 w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#0A0D0E] px-3 py-2 text-sm focus:border-[#D4AF37] focus:outline-none"
                    />
                  )}
                </div>
              ))}

              {/* Custom Name / Text Personalization */}
              {product.allow_custom_text === 1 && (
                <div>
                  <label className="block text-xs font-semibold">
                    Custom Name / Text on Gift
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={String(selections.customText || '')}
                    onChange={(e) =>
                      setSelections((prev) => ({ ...prev, customText: e.target.value }))
                    }
                    placeholder="Enter name, date, or dedication (e.g. Aarav & Meera · 14 Feb)"
                    className="mt-1.5 w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#0A0D0E] px-3 py-2 text-sm focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>
              )}

              {/* Upload Your Own Photo (Personalization API with immediate preview) */}
              {product.allow_photo_upload === 1 && (
                <div className="rounded-xl border border-dashed border-[#D4AF37]/55 bg-[#FAF7F0] dark:bg-[#0A0D0E] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold">
                      <Camera className="h-4 w-4 text-[#8E6822] dark:text-[#D4AF37]" />
                      <span>Upload Your Own Photo for Personalization</span>
                    </div>
                    {uploadedPhotoPreview && (
                      <button
                        type="button"
                        onClick={() =>
                          setSelections((prev) => {
                            const copy = { ...prev };
                            delete copy.uploadedPhotoFileId;
                            delete copy.uploadedPhotoPreviewUrl;
                            delete copy.uploadedPhotoName;
                            return copy;
                          })
                        }
                        className="text-[11px] text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                      >
                        Remove Photo
                      </button>
                    )}
                  </div>

                  {uploadedPhotoPreview ? (
                    <div className="flex items-center gap-3 rounded-lg bg-white dark:bg-[#121719] p-2.5 border border-[#E5DEC9] dark:border-[#D4AF37]/20">
                      <img
                        src={uploadedPhotoPreview}
                        alt="Uploaded personalization preview"
                        className="h-16 w-16 rounded object-cover shrink-0 border border-[#D4AF37]/30"
                      />
                      <div className="min-w-0 flex-1 text-xs">
                        <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                          Photo Attached &amp; Ready
                        </p>
                        <p className="truncate text-[#6E685D] dark:text-[#B5AFA4]">
                          {uploadedPhotoName || 'Custom personalization image'}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <label className="flex cursor-pointer items-center justify-center gap-2 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#121719] px-3 py-3 text-xs font-medium hover:border-[#D4AF37]">
                      <Upload className="h-4 w-4 text-[#D4AF37]" />
                      <span>
                        {uploadingPersonalization
                          ? 'Uploading photo...'
                          : 'Choose Photo (PNG, JPG, WEBP up to 15 MB)'}
                      </span>
                      <input
                        type="file"
                        accept=".png,.jpg,.jpeg,.webp"
                        disabled={uploadingPersonalization}
                        onChange={(e) => handleUploadPersonalizationPhoto(e.target.files?.[0])}
                        className="sr-only"
                      />
                    </label>
                  )}

                  {personalizationError && (
                    <p className="text-xs text-red-600 dark:text-red-400">{personalizationError}</p>
                  )}
                </div>
              )}

              {/* Quantity & Delivery Preference */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold">
                    Quantity (min {product.min_quantity})
                  </label>
                  <div className="mt-1.5 inline-flex w-full items-center justify-between rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#0A0D0E] px-2 py-1.5">
                    <button
                      type="button"
                      disabled={quantity <= (product.min_quantity || 1)}
                      onClick={() =>
                        setQuantity((q) => Math.max(product.min_quantity || 1, q - 1))
                      }
                      aria-label="Decrease quantity"
                      className="p-1.5 disabled:opacity-40 cursor-pointer"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <input
                      type="number"
                      min={product.min_quantity}
                      max={stockQty > 0 ? stockQty : 500}
                      value={quantity}
                      onChange={(e) =>
                        setQuantity(
                          Math.min(
                            stockQty > 0 ? stockQty : 500,
                            Math.max(product.min_quantity, Number(e.target.value) || product.min_quantity)
                          )
                        )
                      }
                      className="w-16 bg-transparent text-center font-mono text-sm tabular-nums focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={stockQty > 0 && quantity >= stockQty}
                      onClick={() =>
                        setQuantity((q) =>
                          stockQty > 0 ? Math.min(stockQty, q + 1) : q + 1
                        )
                      }
                      aria-label="Increase quantity"
                      className="p-1.5 disabled:opacity-40 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold">Delivery Preference</label>
                  <select
                    value={deliveryPreference}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDeliveryPreference(val);
                      setExpressDelivery(val === 'Express Priority Dispatch');
                    }}
                    className="mt-1.5 w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#0A0D0E] px-3 py-2 text-sm focus:border-[#D4AF37] focus:outline-none"
                  >
                    <option value="Standard Courier">Standard Courier</option>
                    {product.express_delivery_available === 1 && (
                      <option value="Express Priority Dispatch">
                        Express Priority (+{formatCurrency(product.express_delivery_fee, currency)})
                      </option>
                    )}
                    <option value="Digital Proof First">Digital Proof First, Then Dispatch</option>
                  </select>
                </div>
              </div>

              {/* Cart & Buy Now Primary Shopping Buttons */}
              {breakdown.pricingStatus === 'Calculated' && (
                <div className="space-y-3 pt-1">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      disabled={!inStock || addingToCart}
                      onClick={handleAddConfiguredToCart}
                      className="flex items-center justify-center gap-2 rounded-lg border border-[#D8CEB8] dark:border-[#D4AF37]/45 bg-[#FAF7F0] dark:bg-[#171D20] px-5 py-3 text-sm font-semibold text-[#14181A] dark:text-[#F5F0E6] hover:border-[#D4AF37] disabled:opacity-45 cursor-pointer"
                    >
                      <ShoppingBag className="h-4 w-4" />
                      <span>{addingToCart ? 'Adding...' : 'Add to Cart'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={!inStock || buyingNow}
                      onClick={handleBuyNow}
                      className="flex items-center justify-center gap-2 rounded-lg bg-[#121719] dark:bg-[#D4AF37] px-5 py-3 text-sm font-semibold text-[#F5F0E6] dark:text-[#0A0D0E] hover:bg-[#1E2528] dark:hover:bg-[#E2C05B] disabled:opacity-45 cursor-pointer"
                    >
                      <Zap className="h-4 w-4" />
                      <span>{buyingNow ? 'Preparing Checkout...' : `Buy Now · ${formatCurrency(breakdown.totalAmount, currency)}`}</span>
                    </button>
                  </div>
                  {cartNotice && (
                    <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                      {cartNotice}
                    </p>
                  )}
                </div>
              )}

              {/* Direct Custom / Quotation Order Details (Expandable or Compact Summary) */}
              {breakdown.pricingStatus === 'Calculated' && (
                <div className="space-y-3 pt-3 border-t border-[#EFE9DA]/80 dark:border-[#D4AF37]/10">
                  <div>
                    <label className="block text-xs font-semibold">Promotional Code</label>
                    <div className="mt-1.5 flex gap-2">
                      <input
                        type="text"
                        value={couponInput}
                        onChange={(e) => setCouponInput(e.target.value)}
                        placeholder={isGiftStore ? 'Try GIFT10' : 'Optional code'}
                        className="flex-1 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#0A0D0E] px-3 py-2 text-xs uppercase focus:border-[#D4AF37] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleApplyCoupon}
                        className="rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-[#FAF7F0] dark:bg-[#171D20] px-3.5 py-2 text-xs font-medium cursor-pointer"
                      >
                        Apply
                      </button>
                    </div>
                    {couponMsg && (
                      <p className="mt-1 text-xs text-[#4B463D] dark:text-[#B5AFA4]">{couponMsg}</p>
                    )}
                  </div>

                  <div className="rounded-lg bg-[#FAF7F0] dark:bg-[#0F1315] p-4 space-y-1.5 text-xs">
                    <div className="flex justify-between text-[#4B463D] dark:text-[#B5AFA4]">
                      <span>Unit Rate (incl. selected options)</span>
                      <span className="font-mono tabular-nums">
                        {formatCurrency(breakdown.unitPrice, currency)} × {breakdown.quantity}
                      </span>
                    </div>
                    {breakdown.expressFee > 0 && (
                      <div className="flex justify-between text-[#4B463D] dark:text-[#B5AFA4]">
                        <span>Express Dispatch</span>
                        <span className="font-mono tabular-nums">
                          {formatCurrency(breakdown.expressFee, currency)}
                        </span>
                      </div>
                    )}
                    {breakdown.discountAmount > 0 && (
                      <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                        <span>Discount ({breakdown.appliedCouponCode})</span>
                        <span className="font-mono tabular-nums">
                          -{formatCurrency(breakdown.discountAmount, currency)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between pt-2 text-sm font-semibold">
                      <span>Total Calculated Amount</span>
                      <span className="font-mono tabular-nums">
                        {formatCurrency(breakdown.totalAmount, currency)}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Direct Single-Item Studio Submission & Quotation Form */}
              <details className="rounded-lg border border-[#E5DEC9]/80 dark:border-[#D4AF37]/20 p-4 space-y-4">
                <summary className="cursor-pointer text-xs font-semibold text-[#8E6822] dark:text-[#D4AF37]">
                  {breakdown.pricingStatus === 'Calculated'
                    ? 'Or Express Direct Order / Attach Multi-File Specs Here'
                    : 'Request Custom Quotation & Attach Reference Files'}
                </summary>

                <div className="space-y-4 pt-3">
                  <div>
                    <label className="block text-xs font-semibold">Additional Instructions</label>
                    <textarea
                      rows={3}
                      value={instructions}
                      onChange={(e) => setInstructions(e.target.value)}
                      placeholder="Gift message card note, custom layout notes, or delivery instructions..."
                      className="mt-1.5 w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#0A0D0E] px-3 py-2 text-sm focus:border-[#D4AF37] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold">
                      Additional Reference Files (Optional)
                    </label>
                    <label className="mt-1.5 flex cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-[#D4AF37]/60 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-3 text-xs">
                      <Upload className="h-4 w-4 text-[#D4AF37]" />
                      <span>
                        {files.length > 0
                          ? `${files.length} reference file(s) attached`
                          : 'Upload PNG, JPG, PDF, or ZIP'}
                      </span>
                      <input
                        type="file"
                        multiple
                        accept=".png,.jpg,.jpeg,.webp,.pdf,.doc,.docx,.txt,.zip"
                        onChange={(e) => setFiles(Array.from(e.target.files || []))}
                        className="sr-only"
                      />
                    </label>
                  </div>

                  <CustomerAuthFields
                    customer={customer}
                    onAuthenticated={onCustomerChange}
                    inlineRegistrationState={{
                      ...inlineCustomer,
                      onChange: (field, value) =>
                        setInlineCustomer((prev) => ({ ...prev, [field]: value })),
                    }}
                  />

                  {submitError && (
                    <div className="rounded-md border border-red-400/60 bg-red-50 dark:bg-red-950/50 px-3 py-2.5 text-xs text-red-800 dark:text-red-200">
                      {submitError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting || !inStock}
                    className="w-full rounded-md bg-[#121719] dark:bg-[#D4AF37] px-5 py-3 text-sm font-medium text-[#F5F0E6] dark:text-[#0A0D0E] hover:bg-[#1E2528] dark:hover:bg-[#E2C05B] disabled:opacity-50 cursor-pointer"
                  >
                    {submitting
                      ? 'Submitting Order...'
                      : breakdown.pricingStatus === 'Calculated'
                        ? `Place Direct Order · ${formatCurrency(breakdown.totalAmount, currency)}`
                        : 'Request Custom Quotation'}
                  </button>
                </div>
              </details>
            </form>
          </div>
        </div>
      </div>

      {/* Product Customer Reviews & Review Submission */}
      <section className="border-t border-[#E5DEC9]/70 dark:border-[#D4AF37]/15 pt-10 grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#8E6822] dark:text-[#D4AF37]">
              Customer Feedback
            </p>
            <h2 className="mt-1 font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
              Reviews for {product.name} ({reviews.length})
            </h2>
          </div>

          {reviews.length === 0 ? (
            <div className="rounded-xl border border-[#E5DEC9]/80 dark:border-[#D4AF37]/15 bg-white/95 dark:bg-[#121719] p-6 text-xs text-[#4B463D] dark:text-[#B5AFA4]">
              No reviews yet for this product. Be the first shopper to share feedback using the review form.
            </div>
          ) : (
            <div className="space-y-3">
              {reviews.map((rev) => (
                <div
                  key={rev.id}
                  className="rounded-xl border border-[#E5DEC9]/80 dark:border-[#D4AF37]/15 bg-white/95 dark:bg-[#121719] p-5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1 text-[#D4AF37]">
                      {Array.from({ length: 5 }).map((_, idx) => (
                        <Star
                          key={idx}
                          className={`h-3.5 w-3.5 ${
                            idx < rev.rating ? 'fill-[#D4AF37]' : 'opacity-25'
                          }`}
                        />
                      ))}
                    </div>
                    <span className="font-mono text-[11px] text-[#6E685D] dark:text-[#B5AFA4]">
                      {new Date(rev.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  {rev.title && (
                    <p className="font-display text-base font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                      {rev.title}
                    </p>
                  )}
                  <p className="text-xs leading-relaxed text-[#4B463D] dark:text-[#B5AFA4]">
                    {rev.comment}
                  </p>
                  <p className="text-[11px] font-medium text-[#14181A] dark:text-[#DFD9CE]">
                    {rev.customer_name}
                    {rev.is_verified_purchase === 1 ? ' · Verified Buyer' : ''}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <form
          onSubmit={handleReviewSubmit}
          className="lg:col-span-5 rounded-xl border border-[#E5DEC9]/80 dark:border-[#D4AF37]/20 bg-white/95 dark:bg-[#121719] p-6 space-y-3.5 h-fit"
        >
          <h3 className="font-display text-xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
            Write a Customer Review
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Your Name *</label>
              <input
                type="text"
                required
                value={reviewForm.customer_name}
                onChange={(e) => setReviewForm({ ...reviewForm, customer_name: e.target.value })}
                className="w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Rating</label>
              <select
                value={reviewForm.rating}
                onChange={(e) => setReviewForm({ ...reviewForm, rating: Number(e.target.value) })}
                className="w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
              >
                <option value={5}>5 Stars — Excellent</option>
                <option value={4}>4 Stars — Very Good</option>
                <option value={3}>3 Stars — Good</option>
                <option value={2}>2 Stars — Fair</option>
                <option value={1}>1 Star — Needs Work</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Review Title</label>
            <input
              type="text"
              value={reviewForm.title}
              onChange={(e) => setReviewForm({ ...reviewForm, title: e.target.value })}
              placeholder="e.g. Print clarity was sharp"
              className="w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Your Review *</label>
            <textarea
              rows={3}
              required
              value={reviewForm.comment}
              onChange={(e) => setReviewForm({ ...reviewForm, comment: e.target.value })}
              placeholder="Share print finish, packaging, or gifting experience..."
              className="w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
            />
          </div>
          {reviewMsg && (
            <p
              className={`text-xs ${
                reviewMsg.type === 'success'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-red-600 dark:text-red-400'
              }`}
            >
              {reviewMsg.text}
            </p>
          )}
          <button
            type="submit"
            disabled={submittingReview}
            className="w-full rounded-lg bg-[#121719] dark:bg-[#D4AF37] px-4 py-2.5 text-xs font-semibold text-[#F5F0E6] dark:text-[#0A0D0E] hover:bg-[#1E2528] dark:hover:bg-[#E2C05B] disabled:opacity-50 cursor-pointer"
          >
            {submittingReview ? 'Publishing...' : 'Submit Review'}
          </button>
        </form>
      </section>

      {/* Related Products */}
      {relatedProducts.length > 0 && (
        <section className="border-t border-[#E5DEC9]/70 dark:border-[#D4AF37]/15 pt-10 space-y-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#8E6822] dark:text-[#D4AF37]">
              You May Also Like
            </p>
            <h2 className="mt-1 font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
              Related Personalized Gifts
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {relatedProducts.map((rel) => (
              <GiftProductCard key={rel.id} product={rel} onNavigate={onNavigate} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
