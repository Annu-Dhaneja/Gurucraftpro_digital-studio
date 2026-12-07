import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  CreditCard,
  Heart,
  MessageCircle,
  ShoppingBag,
  Upload,
} from 'lucide-react';
import {
  CustomerAuthFields,
  type CustomerPublic,
} from '../components/CustomerAuthFields.tsx';
import { StudioMedia } from '../components/StudioMedia.tsx';
import { buildWhatsAppUrl, resolveWhatsAppMessage } from '../components/WhatsAppButton.tsx';
import { apiFetch } from '../lib/api.ts';
import { useCartWishlist } from '../lib/cartContext.tsx';
import { getServicePriceSummary } from '../lib/priceDisplay.ts';
import { startRazorpayOrderCheckout } from '../lib/razorpayClient.ts';
import { recordRecentlyViewed } from '../lib/recentlyViewed.ts';
import { calculateServicePrice, formatCurrency } from '../shared/pricing.ts';
import type {
  DiscountOffer,
  Order,
  PortfolioItem,
  RazorpayConfigPublic,
  Service,
  WhatsappSettings,
} from '../shared/types.ts';

interface ServiceDetailPageProps {
  slug: string;
  customer: CustomerPublic | null;
  whatsappSettings: WhatsappSettings;
  studioName: string;
  onCustomerChange: (c: CustomerPublic) => void;
  onNavigate: (path: string) => void;
  onLoadedService?: (svc: Service | null) => void;
}

export function ServiceDetailPage({
  slug,
  customer,
  whatsappSettings,
  studioName,
  onCustomerChange,
  onNavigate,
  onLoadedService,
}: ServiceDetailPageProps) {
  const [service, setService] = useState<Service | null>(null);
  const { addToCart, isWishlisted, toggleWishlist } = useCartWishlist();
  const [portfolio, setPortfolio] = useState<PortfolioItem[]>([]);
  const [razorpayConfig, setRazorpayConfig] = useState<RazorpayConfigPublic | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedPackageId, setSelectedPackageId] = useState<number | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [selectedAddons, setSelectedAddons] = useState<string[]>([]);
  const [expressDelivery, setExpressDelivery] = useState(false);

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<DiscountOffer | null>(null);
  const [couponMessage, setCouponMessage] = useState<string | null>(null);

  const [instructions, setInstructions] = useState('');
  const [bookTitle, setBookTitle] = useState('');
  const [trimSize, setTrimSize] = useState('');
  const [files, setFiles] = useState<File[]>([]);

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

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);
    Promise.all([
      apiFetch<{ service: Service; portfolio: PortfolioItem[] }>(`/api/services/${slug}`),
      apiFetch<RazorpayConfigPublic>('/api/payments/config').catch(() => null),
    ])
      .then(([res, rzpRes]) => {
        if (!active) return;
        setService(res.service);
        if (onLoadedService) onLoadedService(res.service);
        recordRecentlyViewed({
          itemType: 'service',
          refId: res.service.id,
          slug: res.service.slug,
          title: res.service.name,
          categoryName: res.service.category_name || 'Design Service',
          imageUrl: res.service.preview_image,
          priceHeadline: getServicePriceSummary(res.service).headline,
        });
        setPortfolio(res.portfolio || []);
        setRazorpayConfig(rzpRes);
        setQuantity(res.service.min_quantity || 1);
        if (res.service.packages && res.service.packages.length > 0) {
          const pop =
            res.service.packages.find((p) => p.is_popular === 1) || res.service.packages[0];
          setSelectedPackageId(pop.id);
        }
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Unable to load service.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      if (onLoadedService) onLoadedService(null);
    };
  }, [slug, onLoadedService]);

  const breakdown = useMemo(() => {
    if (!service) return null;
    return calculateServicePrice({
      service,
      packageId: selectedPackageId,
      quantity,
      selectedAddonIds: selectedAddons,
      expressDelivery,
      coupon: appliedCoupon,
    });
  }, [service, selectedPackageId, quantity, selectedAddons, expressDelivery, appliedCoupon]);

  const handleApplyCoupon = async () => {
    setCouponMessage(null);
    if (!couponInput.trim()) {
      setAppliedCoupon(null);
      return;
    }
    try {
      const res = await apiFetch<{ discount: DiscountOffer }>('/api/discounts/validate', {
        method: 'POST',
        json: { code: couponInput.trim(), target: 'services' },
      });
      setAppliedCoupon(res.discount);
      setCouponMessage(`Applied ${res.discount.code}: ${res.discount.title}`);
    } catch (err) {
      setAppliedCoupon(null);
      setCouponMessage(err instanceof Error ? err.message : 'Invalid promo code.');
    }
  };

  const handleToggleAddon = (id: string) => {
    setSelectedAddons((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSubmitOrder = async (e: FormEvent) => {
    e.preventDefault();
    if (!service || !breakdown) return;
    setSubmitError(null);
    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append(
        'payload',
        JSON.stringify({
          orderKind: 'service',
          refId: service.id,
          packageId: selectedPackageId,
          quantity,
          selectedAddonIds: selectedAddons,
          expressDelivery,
          couponCode: appliedCoupon?.code || '',
          deliveryPreference: expressDelivery ? 'Express Studio Priority' : 'Standard',
          instructions,
          customizations: {
            projectOrBookTitle: bookTitle,
            trimOrFormatSpec: trimSize,
            selectedAddonIds: selectedAddons,
          },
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
      for (const file of files) {
        formData.append('files', file);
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
      setSubmitError(err instanceof Error ? err.message : 'Could not submit order.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePayWithRazorpay = async () => {
    if (!createdOrder || !service) return;
    setPayingNow(true);
    setPaymentMessage(null);
    await startRazorpayOrderCheckout({
      orderNumber: createdOrder.order_number,
      studioName,
      description: service.name,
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

  if (loading) {
    return (
      <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-16 text-sm text-[#4B463D] dark:text-[#B5AFA4]">
        Loading service specifications and pricing...
      </div>
    );
  }

  if (loadError || !service || !breakdown) {
    return (
      <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-16">
        <p className="text-base font-medium">{loadError || 'Service not found.'}</p>
        <button
          type="button"
          onClick={() => onNavigate('/services')}
          className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-[#8E6822] dark:text-[#D4AF37] cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" /> Back to All Services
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
      <div className="mx-auto max-w-2xl px-6 py-16">
        <div className="rounded-lg border border-[#E5DEC9] dark:border-[#D4AF37]/30 bg-white dark:bg-[#121719] p-8 space-y-6">
          <div className="flex items-center gap-3 text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="h-6 w-6 shrink-0" />
            <h1 className="font-display text-3xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
              Order Saved & Registered
            </h1>
          </div>
          <p className="text-sm text-[#4B463D] dark:text-[#B5AFA4]">
            Your request for <strong>{service.name}</strong> has been stored in our production queue.
          </p>
          <div className="rounded-md border border-[#E5DEC9] dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] p-4 space-y-2 text-sm">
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
            <div className="flex justify-between border-t border-[#E5DEC9] dark:border-[#D4AF37]/15 pt-2">
              <span className="text-[#4B463D] dark:text-[#B5AFA4]">Pricing</span>
              <span className="font-mono font-semibold tabular-nums">
                {createdOrder.pricing_status === 'Calculated'
                  ? formatCurrency(createdOrder.total_amount, createdOrder.currency)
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
                    : `Pay Now via Razorpay (${formatCurrency(createdOrder.total_amount, createdOrder.currency)})`}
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
              onClick={() => onNavigate('/services')}
              className="rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 px-5 py-2.5 text-sm font-medium cursor-pointer"
            >
              Browse More Services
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
          'service',
          service.name,
          `/services/${service.slug}`
        ),
      })
    : null;

  return (
    <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-10">
      <button
        type="button"
        onClick={() => onNavigate('/services')}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4B463D] dark:text-[#B5AFA4] hover:text-[#14181A] dark:hover:text-[#F5F0E6] cursor-pointer"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>All Services & Pricing</span>
      </button>

      <div className="mt-6 grid grid-cols-1 gap-10 lg:grid-cols-12">
        {/* Left: Editorial Overview, Deliverables & Genuine Studio Specimens */}
        <div className="lg:col-span-7 space-y-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#8E6822] dark:text-[#D4AF37]">
              {service.category_name}
              {service.delivery_days_min
                ? ` · ${service.delivery_days_min}${service.delivery_days_max ? `–${service.delivery_days_max}` : ''} business days`
                : ''}
            </p>
            <h1 className="mt-2 font-display text-4xl font-semibold text-[#14181A] dark:text-[#F5F0E6] text-balance">
              {service.name}
            </h1>
            <p className="mt-4 text-base leading-relaxed text-[#4B463D] dark:text-[#B5AFA4]">
              {service.full_description || service.short_description}
            </p>
          </div>

          <div className="overflow-hidden rounded-xl shadow-[0_12px_32px_rgba(0,0,0,0.3)]">
            <StudioMedia
              src={service.preview_image}
              alt={service.name}
              title={service.name}
              aspectClass="aspect-[4/3]"
            />
          </div>

          {service.deliverables.length > 0 && (
            <div className="pt-4">
              <h2 className="font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                Included Deliverables
              </h2>
              <ul className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {service.deliverables.map((item, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 text-sm text-[#14181A] dark:text-[#DFD9CE]"
                  >
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#8E6822] dark:text-[#D4AF37]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {service.revision_policy && (
            <div className="pt-4">
              <h2 className="font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                Revision Policy
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#4B463D] dark:text-[#B5AFA4]">
                {service.revision_policy}
              </p>
            </div>
          )}

          {service.pricing_mode === 'quantity' && service.quantity_tiers.length > 0 && (
            <div className="pt-4">
              <h2 className="font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                Volume Tier Schedule
              </h2>
              <div className="mt-3 overflow-hidden rounded-xl bg-white dark:bg-[#121719] shadow-[0_6px_20px_rgba(0,0,0,0.22)]">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#EFE9DA] dark:bg-[#171D20] text-xs text-[#4B463D] dark:text-[#B5AFA4]">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Quantity Range</th>
                      <th className="px-4 py-2.5 font-medium text-right">
                        Rate per {service.unit_label}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFE9DA] dark:divide-[#F5F0E6]/[0.05]">
                    {service.quantity_tiers.map((tier, idx) => (
                      <tr key={idx}>
                        <td className="px-4 py-2.5 tabular-nums">
                          {tier.minQty} – {tier.maxQty ?? '∞'} {service.unit_label}(s)
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                          {formatCurrency(tier.unitPrice, service.currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {portfolio.length > 0 && (
            <div className="pt-4">
              <h2 className="font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                Studio Portfolio Examples
              </h2>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                {portfolio.map((p) => (
                  <div
                    key={p.id}
                    className="overflow-hidden rounded-md border border-[#E5DEC9] dark:border-[#D4AF37]/25 bg-white dark:bg-[#121719]"
                  >
                    <StudioMedia
                      src={p.image_url}
                      alt={p.title}
                      title={p.title}
                      isPlaceholder={p.is_placeholder === 1}
                      aspectClass="aspect-[4/3]"
                    />
                    <div className="p-3">
                      <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">
                        {p.client_label || p.category}
                      </p>
                      <p className="mt-0.5 text-sm font-medium text-[#14181A] dark:text-[#F5F0E6]">
                        {p.title}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right: Dynamic Price Calculator & Order Submission Workbench */}
        <div className="lg:col-span-5">
          <form
            onSubmit={handleSubmitOrder}
            className="sticky top-24 rounded-xl bg-white/95 dark:bg-[#121719] shadow-[0_12px_32px_rgba(0,0,0,0.28)] p-6 space-y-6"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 pb-2">
              <div>
                <p className="text-xs font-medium text-[#8E6822] dark:text-[#D4AF37]">
                  Order & Price Calculator
                </p>
                <h2 className="mt-1 font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                  {breakdown.pricingStatus === 'Calculated'
                    ? formatCurrency(breakdown.totalAmount, breakdown.currency)
                    : breakdown.pricingStatus}
                </h2>
                {breakdown.pricingStatus !== 'Calculated' && (
                  <p className="mt-1 text-xs text-[#4B463D] dark:text-[#B5AFA4]">
                    Submit your project brief below to receive a formal studio quotation.
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleWishlist('service', service.id)}
                  className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                    isWishlisted('service', service.id)
                      ? 'border-[#D4AF37] text-[#8E6822] dark:text-[#D4AF37]'
                      : 'border-[#D8CEB8] dark:border-[#D4AF37]/30'
                  }`}
                >
                  <Heart
                    className={`h-3.5 w-3.5 ${
                      isWishlisted('service', service.id) ? 'fill-current' : ''
                    }`}
                  />
                  <span>Save</span>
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

            {service.packages && service.packages.length > 0 && (
              <div className="space-y-2.5">
                <label className="block text-xs font-semibold">Select Package Tier</label>
                {service.packages.map((pkg) => {
                  const selected = selectedPackageId === pkg.id;
                  return (
                    <button
                      key={pkg.id}
                      type="button"
                      onClick={() => setSelectedPackageId(pkg.id)}
                      className={`w-full rounded-md border p-3.5 text-left transition-colors cursor-pointer ${
                        selected
                          ? 'border-[#8E6822] bg-[#FAF7F0] dark:border-[#D4AF37] dark:bg-[#D4AF37]/12'
                          : 'border-[#E5DEC9] dark:border-[#242A2D] hover:border-[#D4AF37]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold">{pkg.name}</span>
                        <span className="font-mono text-sm font-semibold tabular-nums">
                          {formatCurrency(pkg.price, service.currency)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#4B463D] dark:text-[#B5AFA4]">
                        {pkg.description}
                      </p>
                      <p className="mt-1.5 text-xs text-[#6E685D] dark:text-[#B5AFA4]/90 tabular-nums">
                        {pkg.delivery_days} days · {pkg.revisions_count} revisions
                      </p>
                    </button>
                  );
                })}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold">
                Quantity ({service.unit_label}s · min {service.min_quantity})
              </label>
              <input
                type="number"
                min={service.min_quantity}
                max={500}
                value={quantity}
                onChange={(e) =>
                  setQuantity(
                    Math.max(service.min_quantity, Number(e.target.value) || service.min_quantity)
                  )
                }
                className="mt-1.5 w-32 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#0A0D0E] px-3 py-2 font-mono text-sm tabular-nums focus:border-[#D4AF37] focus:outline-none"
              />
            </div>

            {service.addons.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold">Optional Add-ons</p>
                {service.addons.map((addon) => (
                  <label
                    key={addon.id}
                    className="flex items-center justify-between rounded-md border border-[#E5DEC9] dark:border-[#D4AF37]/20 px-3 py-2.5 text-xs cursor-pointer hover:bg-[#FAF7F0] dark:hover:bg-[#171D20]"
                  >
                    <span className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={selectedAddons.includes(addon.id)}
                        onChange={() => handleToggleAddon(addon.id)}
                        className="h-4 w-4 accent-[#D4AF37]"
                      />
                      <span>{addon.name}</span>
                    </span>
                    <span className="font-mono text-[#4B463D] dark:text-[#B5AFA4] tabular-nums">
                      +{formatCurrency(addon.price, service.currency)}
                    </span>
                  </label>
                ))}
              </div>
            )}

            {service.express_delivery_available === 1 && (
              <label className="flex items-center justify-between rounded-md border border-[#E5DEC9] dark:border-[#D4AF37]/20 px-3 py-2.5 text-xs cursor-pointer hover:bg-[#FAF7F0] dark:hover:bg-[#171D20]">
                <span className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={expressDelivery}
                    onChange={(e) => setExpressDelivery(e.target.checked)}
                    className="h-4 w-4 accent-[#D4AF37]"
                  />
                  <span>Express Studio Priority Delivery</span>
                </span>
                <span className="font-mono text-[#8E6822] dark:text-[#D4AF37] tabular-nums">
                  +{formatCurrency(service.express_delivery_fee, service.currency)}
                </span>
              </label>
            )}

            {breakdown.pricingStatus === 'Calculated' && (
              <div>
                <label className="block text-xs font-semibold">Promotional Code</label>
                <div className="mt-1.5 flex gap-2">
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value)}
                    placeholder="Enter code (e.g. CRAFT10)"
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
                {couponMessage && (
                  <p className="mt-1 text-xs text-[#4B463D] dark:text-[#B5AFA4]">{couponMessage}</p>
                )}
              </div>
            )}

            {breakdown.pricingStatus === 'Calculated' && (
              <div className="rounded-md border border-[#E5DEC9] dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] p-4 space-y-1.5 text-xs">
                <div className="flex justify-between text-[#4B463D] dark:text-[#B5AFA4]">
                  <span>Base Rate {breakdown.packageName ? `(${breakdown.packageName})` : ''}</span>
                  <span className="font-mono tabular-nums">
                    {formatCurrency(breakdown.basePrice, breakdown.currency)}
                  </span>
                </div>
                {breakdown.quantityCharge > 0 && (
                  <div className="flex justify-between text-[#4B463D] dark:text-[#B5AFA4]">
                    <span>Additional Quantity ({breakdown.quantity - service.min_quantity})</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(breakdown.quantityCharge, breakdown.currency)}
                    </span>
                  </div>
                )}
                {breakdown.addonsTotal > 0 && (
                  <div className="flex justify-between text-[#4B463D] dark:text-[#B5AFA4]">
                    <span>Selected Add-ons</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(breakdown.addonsTotal, breakdown.currency)}
                    </span>
                  </div>
                )}
                {breakdown.expressFee > 0 && (
                  <div className="flex justify-between text-[#4B463D] dark:text-[#B5AFA4]">
                    <span>Express Delivery</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(breakdown.expressFee, breakdown.currency)}
                    </span>
                  </div>
                )}
                {breakdown.discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                    <span>
                      Discount
                      {breakdown.appliedPromoLabel ? ` (${breakdown.appliedPromoLabel})` : ''}
                      {breakdown.appliedCouponCode ? ` (${breakdown.appliedCouponCode})` : ''}
                    </span>
                    <span className="font-mono tabular-nums">
                      -{formatCurrency(breakdown.discountAmount, breakdown.currency)}
                    </span>
                  </div>
                )}
                {breakdown.taxAmount > 0 && (
                  <div className="flex justify-between text-[#4B463D] dark:text-[#B5AFA4]">
                    <span>Tax ({breakdown.taxRate}%)</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(breakdown.taxAmount, breakdown.currency)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between border-t border-[#E5DEC9] dark:border-[#D4AF37]/15 pt-2 text-sm font-semibold">
                  <span>Total Payable</span>
                  <span className="font-mono tabular-nums">
                    {formatCurrency(breakdown.totalAmount, breakdown.currency)}
                  </span>
                </div>
              </div>
            )}

            <div className="space-y-3 border-t border-[#E5DEC9] dark:border-[#D4AF37]/20 pt-4">
              <div>
                <label className="block text-xs font-medium">Book / Project Title *</label>
                <input
                  type="text"
                  required
                  value={bookTitle}
                  onChange={(e) => setBookTitle(e.target.value)}
                  placeholder="Title, subtitle, and author name"
                  className="mt-1 w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#0A0D0E] px-3 py-2 text-sm focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium">
                  Trim Size / Page Count / Dimensions
                </label>
                <input
                  type="text"
                  value={trimSize}
                  onChange={(e) => setTrimSize(e.target.value)}
                  placeholder="e.g. 6x9 in, 320 pages, cream paper"
                  className="mt-1 w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#0A0D0E] px-3 py-2 text-sm focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium">Creative Brief & Instructions *</label>
                <textarea
                  required
                  rows={3}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="Share genre, mood, typography notes, or back-cover blurb..."
                  className="mt-1 w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#0A0D0E] px-3 py-2 text-sm focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium">
                  Upload Reference Images / Manuscript (Private Storage, max 15MB/file)
                </label>
                <label className="mt-1.5 flex cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-[#D4AF37]/60 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-3 text-xs">
                  <Upload className="h-4 w-4 text-[#D4AF37]" />
                  <span>
                    {files.length > 0
                      ? `${files.length} file(s) selected`
                      : 'Attach PNG, JPG, PDF, DOCX, or ZIP'}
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

            <div className="space-y-2.5">
              <button
                type="submit"
                disabled={submitting || service.is_available === 0}
                className="w-full rounded-md bg-[#121719] dark:bg-[#D4AF37] px-5 py-3 text-sm font-medium text-[#F5F0E6] dark:text-[#0A0D0E] hover:bg-[#1E2528] dark:hover:bg-[#E2C05B] disabled:opacity-50 cursor-pointer"
              >
                {submitting
                  ? 'Saving Order...'
                  : service.is_available === 0
                    ? 'Currently Unavailable'
                    : breakdown.pricingStatus === 'Calculated'
                      ? `Submit Order · ${formatCurrency(breakdown.totalAmount, breakdown.currency)}`
                      : 'Submit Quotation Request'}
              </button>
              {breakdown.pricingStatus === 'Calculated' && service.is_available === 1 && (
                <button
                  type="button"
                  onClick={() =>
                    addToCart({
                      itemType: 'service',
                      refId: service.id,
                      packageId: selectedPackageId,
                      quantity,
                      selectedAddonIds: selectedAddons,
                      expressDelivery,
                      customizations: {
                        projectOrBookTitle: bookTitle,
                        trimOrFormatSpec: trimSize,
                        selectedAddonIds: selectedAddons,
                      },
                    })
                  }
                  className="flex w-full items-center justify-center gap-2 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/40 bg-[#FAF7F0] dark:bg-[#171D20] px-5 py-2.5 text-xs font-medium text-[#14181A] dark:text-[#F5F0E6] hover:border-[#D4AF37] cursor-pointer"
                >
                  <ShoppingBag className="h-3.5 w-3.5" />
                  <span>Add Configured Service to Cart</span>
                </button>
              )}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
