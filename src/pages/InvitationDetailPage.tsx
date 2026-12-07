import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  Expand,
  Heart,
  MessageCircle,
  ShoppingBag,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  CustomerAuthFields,
  type CustomerPublic,
} from '../components/CustomerAuthFields.tsx';
import { StudioMedia } from '../components/StudioMedia.tsx';
import {
  buildWhatsAppUrl,
  resolveWhatsAppMessage,
} from '../components/WhatsAppButton.tsx';
import { apiFetch } from '../lib/api.ts';
import { useCartWishlist } from '../lib/cartContext.tsx';
import { getInvitationPriceSummary } from '../lib/priceDisplay.ts';
import { startRazorpayOrderCheckout } from '../lib/razorpayClient.ts';
import { recordRecentlyViewed } from '../lib/recentlyViewed.ts';
import {
  INVITATION_FORMAT_LABELS,
  calculateInvitationPrice,
  formatCurrency,
} from '../shared/pricing.ts';
import type {
  DiscountOffer,
  InvitationDesign,
  InvitationFormatKey,
  Order,
  RazorpayConfigPublic,
  WhatsappSettings,
} from '../shared/types.ts';

interface InvitationDetailPageProps {
  slug: string;
  customer: CustomerPublic | null;
  onCustomerChange: (c: CustomerPublic) => void;
  whatsappSettings: WhatsappSettings;
  studioName: string;
  onNavigate: (path: string) => void;
  onLoadedTitle?: (inv: InvitationDesign | null) => void;
}

const PALETTE_PRESETS = [
  { label: 'Midnight Navy & Gold', bg: '#0C1817', accent: '#C6A66B', text: '#FAF8F2' },
  { label: 'Royal Plum & Gold', bg: '#123C3A', accent: '#C6A66B', text: '#FAF8F2' },
  { label: 'Warm Ivory & Gold', bg: '#FAF8F2', accent: '#7D6333', text: '#252A29' },
  { label: 'Obsidian Slate & Ivory', bg: '#252A29', accent: '#C6A66B', text: '#FFFFFF' },
];

export function InvitationDetailPage({
  slug,
  customer,
  onCustomerChange,
  whatsappSettings,
  studioName,
  onNavigate,
  onLoadedTitle,
}: InvitationDetailPageProps) {
  const [invitation, setInvitation] = useState<InvitationDesign | null>(null);
  const { addToCart, isWishlisted, toggleWishlist } = useCartWishlist();
  const [razorpayConfig, setRazorpayConfig] = useState<RazorpayConfigPublic | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [format, setFormat] = useState<InvitationFormatKey>('digital');
  const [quantity, setQuantity] = useState(1);
  const [extraRevisions, setExtraRevisions] = useState(0);
  const [urgentDelivery, setUrgentDelivery] = useState(false);

  // Live Interactive Browser Preview State
  const [previewHeadline, setPreviewHeadline] = useState('');
  const [previewNames, setPreviewNames] = useState('');
  const [previewDateLine, setPreviewDateLine] = useState('');
  const [previewVenueLine, setPreviewVenueLine] = useState('');
  const [previewSubnote, setPreviewSubnote] = useState('RSVP & Dress Code Details Enclosed');
  const [previewFont, setPreviewFont] = useState<'display' | 'editorial' | 'sans'>('display');
  const [previewPalette, setPreviewPalette] = useState(PALETTE_PRESETS[0]);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<DiscountOffer | null>(null);
  const [couponMsg, setCouponMsg] = useState<string | null>(null);

  const [instructions, setInstructions] = useState('');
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
      apiFetch<{ invitation: InvitationDesign }>(`/api/invitations/${slug}`),
      apiFetch<RazorpayConfigPublic>('/api/payments/config').catch(() => null),
    ])
      .then(([invRes, rzpRes]) => {
        if (!active) return;
        const inv = invRes.invitation;
        setInvitation(inv);
        if (onLoadedTitle) onLoadedTitle(inv);
        recordRecentlyViewed({
          itemType: 'invitation',
          refId: inv.id,
          slug: inv.slug,
          title: inv.title,
          categoryName: inv.category_name || 'Invitation Studio',
          imageUrl: inv.preview_image,
          priceHeadline: getInvitationPriceSummary(inv).headline,
        });
        setRazorpayConfig(rzpRes);
        const firstFmt = inv.supported_formats?.[0] || 'digital';
        setFormat(firstFmt);
        setPreviewHeadline(inv.default_headline || 'Together With Their Families');
        setPreviewNames(inv.default_names || 'Aarav & Ananya');
        setPreviewDateLine(inv.default_date_line || 'Saturday · 6:30 PM');
        setPreviewVenueLine(inv.default_venue_line || 'The Grand Conservatory');
        const matched =
          PALETTE_PRESETS.find((p) => p.bg.toLowerCase() === inv.default_palette_hex.toLowerCase()) ||
          PALETTE_PRESETS[0];
        setPreviewPalette(matched);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Unable to load invitation design.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      if (onLoadedTitle) onLoadedTitle(null);
    };
  }, [slug, onLoadedTitle]);

  const breakdown = useMemo(() => {
    if (!invitation) return null;
    return calculateInvitationPrice({
      invitation,
      format,
      quantity,
      extraRevisions,
      urgentDelivery,
      coupon: appliedCoupon,
    });
  }, [invitation, format, quantity, extraRevisions, urgentDelivery, appliedCoupon]);

  const handleApplyCoupon = async () => {
    setCouponMsg(null);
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
      setCouponMsg(`Applied ${res.discount.code}: ${res.discount.title}`);
    } catch (err) {
      setAppliedCoupon(null);
      setCouponMsg(err instanceof Error ? err.message : 'Invalid promo code.');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!invitation || !breakdown) return;
    setSubmitError(null);
    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append(
        'payload',
        JSON.stringify({
          orderKind: 'invitation',
          refId: invitation.id,
          format,
          quantity,
          extraRevisions,
          expressDelivery: urgentDelivery,
          couponCode: appliedCoupon?.code || '',
          deliveryPreference: urgentDelivery ? 'Urgent 24–48h Priority' : 'Standard Studio Schedule',
          instructions,
          customizations: {
            selectedFormat: INVITATION_FORMAT_LABELS[format],
            headlineText: previewHeadline,
            namesOrTitleText: previewNames,
            eventDateLine: previewDateLine,
            eventVenueLine: previewVenueLine,
            rsvpOrSubnote: previewSubnote,
            paletteChoice: previewPalette.label,
            typographyPreference: previewFont,
            extraRevisionRounds: extraRevisions,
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
      for (const f of files) {
        formData.append('files', f);
      }

      const res = await apiFetch<{ order: Order; customer: CustomerPublic }>('/api/orders', {
        method: 'POST',
        body: formData,
      });
      if (res.customer) onCustomerChange(res.customer);
      setCreatedOrder(res.order);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to save invitation order.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePayWithRazorpay = async () => {
    if (!createdOrder || !invitation) return;
    setPayingNow(true);
    setPaymentMessage(null);
    await startRazorpayOrderCheckout({
      orderNumber: createdOrder.order_number,
      studioName,
      description: `${invitation.title} (${INVITATION_FORMAT_LABELS[format]})`,
      onSuccess: async () => {
        const refreshed = await apiFetch<{ order: Order }>(
          `/api/customer/orders/${createdOrder.order_number}`
        );
        setCreatedOrder(refreshed.order);
        setPaymentMessage('Razorpay payment verified and recorded against your order.');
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
        Loading Invitation Studio specifications...
      </div>
    );
  }

  if (loadError || !invitation || !breakdown) {
    return (
      <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-16">
        <p className="text-base font-medium">{loadError || 'Invitation not found.'}</p>
        <button
          type="button"
          onClick={() => onNavigate('/invitations')}
          className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-[#8E6822] dark:text-[#D4AF37] cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Invitation Studio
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
              Invitation Order Registered
            </h1>
          </div>

          <p className="text-sm text-[#4B463D] dark:text-[#B5AFA4]">
            Your invitation request for <strong>{invitation.title}</strong> ({INVITATION_FORMAT_LABELS[format]}) is saved in our studio production queue.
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
              onClick={() => onNavigate('/invitations')}
              className="rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 px-5 py-2.5 text-sm font-medium cursor-pointer"
            >
              Browse More Invitations
            </button>
          </div>
        </div>
      </div>
    );
  }

  const fontClass =
    previewFont === 'editorial'
      ? 'font-editorial italic'
      : previewFont === 'sans'
        ? 'font-sans tracking-wide'
        : 'font-display';

  const whatsappHref = whatsappSettings.enabled
    ? buildWhatsAppUrl({
        phoneNumber: whatsappSettings.phoneNumber,
        message: resolveWhatsAppMessage(
          whatsappSettings,
          'invitation',
          invitation.title,
          `/invitations/${invitation.slug}`
        ),
      })
    : null;

  return (
    <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-10">
      <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-2 text-xs text-[#6E685D] dark:text-[#B5AFA4]">
        <button type="button" onClick={() => onNavigate('/')} className="hover:text-[#8E6822] dark:hover:text-[#D4AF37] cursor-pointer">
          Home
        </button>
        <span aria-hidden="true">/</span>
        <button type="button" onClick={() => onNavigate('/invitations')} className="hover:text-[#8E6822] dark:hover:text-[#D4AF37] cursor-pointer">
          The Invitation Studio
        </button>
        <span aria-hidden="true">/</span>
        <span className="text-[#14181A] dark:text-[#F5F0E6] font-medium">{invitation.title}</span>
      </nav>

      <div className="grid grid-cols-1 gap-8 xl:gap-12 lg:grid-cols-12">
        {/* Left: Studio Specimen + Live Interactive Browser Preview */}
        <div className="lg:col-span-6 space-y-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#8E6822] dark:text-[#D4AF37]">
              {invitation.category_name} · {invitation.style_tag}
            </p>
            <h1 className="mt-2 font-display text-4xl font-semibold text-[#14181A] dark:text-[#F5F0E6] text-balance">
              {invitation.title}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#4B463D] dark:text-[#B5AFA4]">
              {invitation.full_description || invitation.short_description}
            </p>
          </div>

          {/* Specimen Photography */}
          <div className="relative overflow-hidden rounded-xl shadow-[0_10px_28px_rgba(20,24,26,0.08)] dark:shadow-[0_16px_38px_rgba(0,0,0,0.45)]">
            <StudioMedia
              src={invitation.preview_image}
              alt={invitation.image_alt || invitation.title}
              title={invitation.title}
              aspectClass={invitation.orientation === 'landscape' ? 'aspect-[4/3]' : 'aspect-[4/5]'}
            />
            <button
              type="button"
              onClick={() => setFullscreenOpen(true)}
              className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-lg bg-[#0A0D0E]/85 px-3 py-1.5 text-xs font-medium text-[#F5F0E6] border border-[#D4AF37]/40 hover:bg-[#0A0D0E] cursor-pointer"
            >
              <Expand className="h-3.5 w-3.5 text-[#D4AF37]" />
              <span>Fullscreen Specimen</span>
            </button>
          </div>

          {/* Interactive Browser Typography & Palette Preview */}
          <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-6 space-y-4 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#D4AF37]" />
                <h2 className="font-display text-xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                  Interactive Text & Color Preview
                </h2>
              </div>
              <span className="text-[11px] font-mono text-[#6E685D] dark:text-[#B5AFA4]">
                Basic Browser Preview
              </span>
            </div>

            <p className="text-xs leading-relaxed text-[#4B463D] dark:text-[#B5AFA4]">
              Test your wording, ink palette, and font tone below. <strong>Note:</strong> This is a live browser layout preview — your ordered deliverables are professionally finished, typeset, and exported (or animated/video-produced) by BookCraft Studio designers.
            </p>

            {/* Live Card Canvas */}
            <div
              className="mx-auto max-w-md rounded-md border-2 p-8 text-center shadow-sm transition-colors"
              style={{
                backgroundColor: previewPalette.bg,
                borderColor: previewPalette.accent,
                color: previewPalette.text,
              }}
            >
              <div
                className="border p-6 space-y-3"
                style={{ borderColor: `${previewPalette.accent}66` }}
              >
                <p
                  className="text-[11px] uppercase tracking-[0.22em]"
                  style={{ color: previewPalette.accent }}
                >
                  {previewHeadline}
                </p>
                <p className={`${fontClass} text-3xl font-semibold leading-tight`}>
                  {previewNames}
                </p>
                <div
                  className="mx-auto h-px w-16"
                  style={{ backgroundColor: previewPalette.accent }}
                />
                <p className="text-xs tracking-wide opacity-90">{previewDateLine}</p>
                <p className="text-xs opacity-80">{previewVenueLine}</p>
                {previewSubnote && (
                  <p
                    className="pt-2 text-[11px] uppercase tracking-widest opacity-85"
                    style={{ color: previewPalette.accent }}
                  >
                    {previewSubnote}
                  </p>
                )}
              </div>
            </div>

            {/* Live Controls */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 pt-2">
              <div>
                <label className="block text-[11px] font-medium text-[#4B463D] dark:text-[#B5AFA4]">
                  Top Greeting / Header Line
                </label>
                <input
                  type="text"
                  value={previewHeadline}
                  onChange={(e) => setPreviewHeadline(e.target.value)}
                  className="mt-1 w-full rounded border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#0A0D0E] px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#4B463D] dark:text-[#B5AFA4]">
                  Main Names / Event Title
                </label>
                <input
                  type="text"
                  value={previewNames}
                  onChange={(e) => setPreviewNames(e.target.value)}
                  className="mt-1 w-full rounded border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#0A0D0E] px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#4B463D] dark:text-[#B5AFA4]">
                  Date & Time Line
                </label>
                <input
                  type="text"
                  value={previewDateLine}
                  onChange={(e) => setPreviewDateLine(e.target.value)}
                  className="mt-1 w-full rounded border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#0A0D0E] px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#4B463D] dark:text-[#B5AFA4]">
                  Venue / Location Line
                </label>
                <input
                  type="text"
                  value={previewVenueLine}
                  onChange={(e) => setPreviewVenueLine(e.target.value)}
                  className="mt-1 w-full rounded border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#0A0D0E] px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#4B463D] dark:text-[#B5AFA4]">
                  Palette Theme
                </label>
                <select
                  value={previewPalette.label}
                  onChange={(e) => {
                    const p = PALETTE_PRESETS.find((x) => x.label === e.target.value);
                    if (p) setPreviewPalette(p);
                  }}
                  className="mt-1 w-full rounded border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#0A0D0E] px-2.5 py-1.5 text-xs"
                >
                  {PALETTE_PRESETS.map((p) => (
                    <option key={p.label} value={p.label}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#4B463D] dark:text-[#B5AFA4]">
                  Typography Tone
                </label>
                <select
                  value={previewFont}
                  onChange={(e) =>
                    setPreviewFont(e.target.value as 'display' | 'editorial' | 'sans')
                  }
                  className="mt-1 w-full rounded border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#0A0D0E] px-2.5 py-1.5 text-xs"
                >
                  <option value="display">Playfair Royal Serif</option>
                  <option value="editorial">Cormorant Italic Calligraphy</option>
                  <option value="sans">Outfit Modern Architectural</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Format & Dynamic Pricing Configurator */}
        <div className="lg:col-span-6">
          <form
            onSubmit={handleSubmit}
            className="rounded-xl bg-white/95 dark:bg-[#121719] p-6 sm:p-7 space-y-5 shadow-[0_8px_28px_rgba(20,24,26,0.06)] dark:shadow-[0_16px_38px_rgba(0,0,0,0.4)]"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 pb-2">
              <div>
                <p className="text-xs font-medium text-[#8E6822] dark:text-[#D4AF37]">
                  Invitation Configuration & Checkout
                </p>
                <p className="mt-1 font-mono text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6] tabular-nums">
                  {breakdown.pricingStatus === 'Calculated'
                    ? formatCurrency(breakdown.totalAmount, breakdown.currency)
                    : breakdown.pricingStatus}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleWishlist('invitation', invitation.id)}
                  className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                    isWishlisted('invitation', invitation.id)
                      ? 'border-[#D4AF37] text-[#8E6822] dark:text-[#D4AF37]'
                      : 'border-[#D8CEB8] dark:border-[#D4AF37]/30'
                  }`}
                >
                  <Heart
                    className={`h-3.5 w-3.5 ${
                      isWishlisted('invitation', invitation.id) ? 'fill-current' : ''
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

            {/* Format Selector */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold">Select Deliverable Format</label>
              <div className="space-y-2">
                {invitation.supported_formats.map((fmt) => {
                  const fmtPrice = invitation.format_prices?.[fmt];
                  const active = format === fmt;
                  return (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setFormat(fmt)}
                      className={`w-full rounded-md border p-3 text-left transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                        active
                          ? 'border-[#8E6822] bg-[#FAF7F0] dark:border-[#D4AF37] dark:bg-[#D4AF37]/12'
                          : 'border-[#E5DEC9] dark:border-[#242A2D] hover:border-[#D4AF37]'
                      }`}
                    >
                      <div>
                        <p className="text-xs font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                          {INVITATION_FORMAT_LABELS[fmt]}
                        </p>
                        <p className="text-[11px] text-[#6E685D] dark:text-[#B5AFA4]">
                          {fmt === 'animated' || fmt === 'video'
                            ? 'Produced by studio motion designers after brief confirmation'
                            : fmt === 'custom'
                              ? 'Scoped individually by our art director'
                              : 'Professionally typeset & color-calibrated by studio'}
                        </p>
                      </div>
                      <span className="font-mono text-xs font-semibold tabular-nums shrink-0">
                        {fmt === 'custom' || invitation.pricing_mode === 'quote_only'
                          ? 'Quote'
                          : fmtPrice
                            ? formatCurrency(fmtPrice, invitation.currency)
                            : invitation.base_price
                              ? formatCurrency(invitation.base_price, invitation.currency)
                              : 'Quote'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold">
                  {format === 'printable' ? 'Card Variants / Languages' : 'Card Sets'}
                </label>
                <input
                  type="number"
                  min={1}
                  max={25}
                  value={quantity}
                  onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                  className="mt-1.5 w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#0A0D0E] px-3 py-2 font-mono text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold">
                  Extra Revision Rounds (+{formatCurrency(invitation.extra_revision_fee)}/ea)
                </label>
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={extraRevisions}
                  onChange={(e) => setExtraRevisions(Math.max(0, Number(e.target.value) || 0))}
                  className="mt-1.5 w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#0A0D0E] px-3 py-2 font-mono text-sm tabular-nums"
                />
              </div>
            </div>

            {invitation.urgent_delivery_available === 1 && (
              <label className="flex items-center justify-between rounded-md border border-[#E5DEC9] dark:border-[#D4AF37]/20 px-3 py-2.5 text-xs cursor-pointer">
                <span className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={urgentDelivery}
                    onChange={(e) => setUrgentDelivery(e.target.checked)}
                    className="h-4 w-4 accent-[#D4AF37]"
                  />
                  <span>Urgent 24–48h Priority Turnaround</span>
                </span>
                <span className="font-mono text-[#8E6822] dark:text-[#D4AF37] tabular-nums">
                  +{formatCurrency(invitation.urgent_delivery_fee, invitation.currency)}
                </span>
              </label>
            )}

            {breakdown.pricingStatus === 'Calculated' && (
              <>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value)}
                    placeholder="Promo code (e.g. CRAFT10)"
                    className="flex-1 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#0A0D0E] px-3 py-2 text-xs uppercase"
                  />
                  <button
                    type="button"
                    onClick={handleApplyCoupon}
                    className="rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 px-3.5 py-2 text-xs font-medium cursor-pointer"
                  >
                    Apply
                  </button>
                </div>
                {couponMsg && <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">{couponMsg}</p>}

                <div className="rounded-lg bg-[#FAF7F0] dark:bg-[#0F1315] p-4 space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span>Format Base Rate</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(breakdown.basePrice, breakdown.currency)}
                    </span>
                  </div>
                  {breakdown.quantityCharge > 0 && (
                    <div className="flex justify-between">
                      <span>Additional Cards / Variants</span>
                      <span className="font-mono tabular-nums">
                        {formatCurrency(breakdown.quantityCharge, breakdown.currency)}
                      </span>
                    </div>
                  )}
                  {breakdown.addonsTotal > 0 && (
                    <div className="flex justify-between">
                      <span>Extra Revision Rounds</span>
                      <span className="font-mono tabular-nums">
                        {formatCurrency(breakdown.addonsTotal, breakdown.currency)}
                      </span>
                    </div>
                  )}
                  {breakdown.expressFee > 0 && (
                    <div className="flex justify-between">
                      <span>Urgent Delivery</span>
                      <span className="font-mono tabular-nums">
                        {formatCurrency(breakdown.expressFee, breakdown.currency)}
                      </span>
                    </div>
                  )}
                  {breakdown.discountAmount > 0 && (
                    <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                      <span>Promo Discount ({breakdown.appliedCouponCode})</span>
                      <span className="font-mono tabular-nums">
                        -{formatCurrency(breakdown.discountAmount, breakdown.currency)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between pt-2 text-sm font-semibold">
                    <span>Total Calculated</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(breakdown.totalAmount, breakdown.currency)}
                    </span>
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-semibold">
                Event Notes, Bilingual Text, or Special Instructions
              </label>
              <textarea
                rows={3}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Share dress code, RSVP phone numbers, venue map link, music preferences for video invites..."
                className="mt-1.5 w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#0A0D0E] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold">
                Upload Couple Photos / Monogram / Reference Inspiration (Private Storage)
              </label>
              <label className="mt-1.5 flex cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-[#D4AF37]/60 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-3 text-xs">
                <Upload className="h-4 w-4 text-[#D4AF37]" />
                <span>
                  {files.length > 0 ? `${files.length} file(s) attached` : 'Attach PNG, JPG, PDF, or ZIP'}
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

            <div className="space-y-2.5">
              <button
                type="submit"
                disabled={submitting || invitation.is_available === 0}
                className="w-full rounded-md bg-[#121719] dark:bg-[#D4AF37] px-5 py-3 text-sm font-medium text-[#F5F0E6] dark:text-[#0A0D0E] hover:bg-[#1E2528] dark:hover:bg-[#E2C05B] disabled:opacity-50 cursor-pointer"
              >
                {submitting
                  ? 'Submitting Invitation Order...'
                  : breakdown.pricingStatus === 'Calculated'
                    ? `Confirm & Submit Invitation Order · ${formatCurrency(breakdown.totalAmount, breakdown.currency)}`
                    : 'Request Custom Invitation Quote'}
              </button>
              {breakdown.pricingStatus === 'Calculated' && invitation.is_available === 1 && (
                <button
                  type="button"
                  onClick={() =>
                    addToCart({
                      itemType: 'invitation',
                      refId: invitation.id,
                      format,
                      quantity,
                      extraRevisions,
                      expressDelivery: urgentDelivery,
                      customizations: {
                        selectedFormat: INVITATION_FORMAT_LABELS[format],
                        headlineText: previewHeadline,
                        namesOrTitleText: previewNames,
                        eventDateLine: previewDateLine,
                        eventVenueLine: previewVenueLine,
                        paletteChoice: previewPalette.label,
                        typographyPreference: previewFont,
                      },
                    })
                  }
                  className="flex w-full items-center justify-center gap-2 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/40 bg-[#FAF7F0] dark:bg-[#171D20] px-5 py-2.5 text-xs font-medium text-[#14181A] dark:text-[#F5F0E6] hover:border-[#D4AF37] cursor-pointer"
                >
                  <ShoppingBag className="h-3.5 w-3.5" />
                  <span>Add Invitation Suite to Cart</span>
                </button>
              )}
            </div>
          </form>
        </div>
      </div>

      {/* Fullscreen Specimen Modal */}
      {fullscreenOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A0D0E]/85 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="relative w-full max-w-2xl overflow-hidden rounded-lg border border-[#D4AF37]/40 bg-white dark:bg-[#121719]">
            <button
              type="button"
              onClick={() => setFullscreenOpen(false)}
              aria-label="Close fullscreen preview"
              className="absolute right-3 top-3 z-10 inline-flex h-9 w-9 items-center justify-center rounded-md bg-[#0A0D0E]/85 text-[#F5F0E6] border border-[#D4AF37]/50 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
            <StudioMedia
              src={invitation.preview_image}
              alt={invitation.image_alt || invitation.title}
              title={invitation.title}
              aspectClass="aspect-[4/3]"
            />
            <div className="p-5 flex items-center justify-between">
              <div>
                <p className="text-xs text-[#8E6822] dark:text-[#D4AF37]">{invitation.category_name}</p>
                <p className="font-display text-xl font-semibold">{invitation.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setFullscreenOpen(false)}
                className="rounded-md border border-[#D4AF37]/40 px-4 py-2 text-xs font-medium cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
