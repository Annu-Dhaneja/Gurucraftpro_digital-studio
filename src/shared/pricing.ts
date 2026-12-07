import type {
  CustomProduct,
  DiscountOffer,
  InvitationDesign,
  InvitationFormatKey,
  PriceBreakdown,
  PricingPackage,
  ProductOption,
  Service,
} from './types.ts';

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function isPromoActive(
  startAt: string | null | undefined,
  endAt: string | null | undefined,
  now: Date = new Date()
): boolean {
  if (startAt) {
    const start = new Date(startAt);
    if (!Number.isNaN(start.getTime()) && now < start) return false;
  }
  if (endAt) {
    const end = new Date(endAt);
    if (!Number.isNaN(end.getTime()) && now > end) return false;
  }
  return true;
}

export function formatCurrency(amount: number | null | undefined, currency = 'USD'): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) {
    return 'Request a Quote';
  }
  const normalized = String(currency || 'USD').toUpperCase();
  const locale = normalized === 'INR' ? 'en-IN' : 'en-US';
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: normalized,
      minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${normalized === 'INR' ? '₹' : '$'}${amount.toFixed(2)}`;
  }
}

export function calculateServicePrice(params: {
  service: Service;
  packageId?: number | null;
  quantity?: number;
  selectedAddonIds?: string[];
  expressDelivery?: boolean;
  coupon?: DiscountOffer | null;
  now?: Date;
}): PriceBreakdown {
  const {
    service,
    packageId,
    selectedAddonIds = [],
    expressDelivery = false,
    coupon = null,
    now = new Date(),
  } = params;

  const minQty = Math.max(1, service.min_quantity || 1);
  const quantity = Math.max(minQty, Math.floor(params.quantity || minQty));
  const currency = service.currency || 'USD';

  if (service.pricing_mode === 'unconfigured') {
    return {
      pricingStatus: 'Price Coming Soon',
      basePrice: 0,
      quantity,
      unitPrice: 0,
      quantityCharge: 0,
      addonsTotal: 0,
      customizationDelta: 0,
      expressFee: 0,
      subtotal: 0,
      promoDiscountAmount: 0,
      couponDiscountAmount: 0,
      discountAmount: 0,
      taxRate: service.tax_rate || 0,
      taxAmount: 0,
      totalAmount: 0,
      currency,
    };
  }

  if (service.pricing_mode === 'quote_only') {
    return {
      pricingStatus: 'Quote Requested',
      basePrice: 0,
      quantity,
      unitPrice: 0,
      quantityCharge: 0,
      addonsTotal: 0,
      customizationDelta: 0,
      expressFee: 0,
      subtotal: 0,
      promoDiscountAmount: 0,
      couponDiscountAmount: 0,
      discountAmount: 0,
      taxRate: service.tax_rate || 0,
      taxAmount: 0,
      totalAmount: 0,
      currency,
    };
  }

  const packages: PricingPackage[] = service.packages || [];
  let selectedPkg: PricingPackage | undefined;
  if (service.pricing_mode === 'package' && packages.length > 0) {
    selectedPkg =
      packages.find((p) => p.id === packageId) ||
      packages.find((p) => p.is_popular === 1) ||
      packages[0];
  } else if (packageId && packages.length > 0) {
    selectedPkg = packages.find((p) => p.id === packageId);
  }

  let basePrice = 0;
  let unitPrice = 0;
  let quantityCharge = 0;

  if (selectedPkg) {
    basePrice = selectedPkg.price;
    unitPrice = selectedPkg.price;
    if (quantity > 1) {
      quantityCharge = roundMoney(unitPrice * (quantity - 1));
    }
  } else if (service.pricing_mode === 'quantity') {
    const tiers = service.quantity_tiers || [];
    const matchedTier = tiers.find(
      (t) => quantity >= t.minQty && (t.maxQty === null || quantity <= t.maxQty)
    );
    unitPrice = matchedTier ? matchedTier.unitPrice : service.base_price || 0;
    if (unitPrice <= 0) {
      return {
        pricingStatus: 'Quote Requested',
        basePrice: 0,
        quantity,
        unitPrice: 0,
        quantityCharge: 0,
        addonsTotal: 0,
        customizationDelta: 0,
        expressFee: 0,
        subtotal: 0,
        promoDiscountAmount: 0,
        couponDiscountAmount: 0,
        discountAmount: 0,
        taxRate: service.tax_rate || 0,
        taxAmount: 0,
        totalAmount: 0,
        currency,
      };
    }
    basePrice = roundMoney(unitPrice * minQty);
    quantityCharge = roundMoney(unitPrice * Math.max(0, quantity - minQty));
  } else {
    if (service.base_price === null || service.base_price <= 0) {
      return {
        pricingStatus: 'Quote Requested',
        basePrice: 0,
        quantity,
        unitPrice: 0,
        quantityCharge: 0,
        addonsTotal: 0,
        customizationDelta: 0,
        expressFee: 0,
        subtotal: 0,
        promoDiscountAmount: 0,
        couponDiscountAmount: 0,
        discountAmount: 0,
        taxRate: service.tax_rate || 0,
        taxAmount: 0,
        totalAmount: 0,
        currency,
      };
    }
    basePrice = service.base_price;
    unitPrice = service.base_price;
    if (quantity > minQty) {
      quantityCharge = roundMoney(unitPrice * (quantity - minQty));
    }
  }

  const addonsTotal = roundMoney(
    (service.addons || [])
      .filter((a) => selectedAddonIds.includes(a.id))
      .reduce((sum, a) => sum + Number(a.price || 0), 0)
  );

  const expressFee =
    expressDelivery && service.express_delivery_available
      ? roundMoney(service.express_delivery_fee || 0)
      : 0;

  const subtotal = roundMoney(basePrice + quantityCharge + addonsTotal + expressFee);

  let promoDiscountAmount = 0;
  let appliedPromoLabel: string | undefined;
  if (
    service.discount_percent > 0 &&
    isPromoActive(service.promo_start_at, service.promo_end_at, now)
  ) {
    promoDiscountAmount = roundMoney((subtotal * service.discount_percent) / 100);
    appliedPromoLabel = service.promo_label || `${service.discount_percent}% Seasonal Offer`;
  }

  let couponDiscountAmount = 0;
  let appliedCouponCode: string | undefined;
  const usageValid =
    coupon?.usage_limit === null ||
    coupon?.usage_limit === undefined ||
    Number(coupon.used_count || 0) < Number(coupon.usage_limit);
  if (
    coupon &&
    coupon.is_active === 1 &&
    usageValid &&
    (coupon.applies_to === 'all' || coupon.applies_to === 'services') &&
    isPromoActive(coupon.start_at, coupon.end_at, now) &&
    subtotal >= (coupon.min_order_amount || 0)
  ) {
    const afterPromo = Math.max(0, subtotal - promoDiscountAmount);
    couponDiscountAmount =
      coupon.discount_type === 'percent'
        ? roundMoney((afterPromo * coupon.discount_value) / 100)
        : roundMoney(Math.min(afterPromo, coupon.discount_value));
    appliedCouponCode = coupon.code;
  }

  const discountAmount = roundMoney(Math.min(subtotal, promoDiscountAmount + couponDiscountAmount));
  const taxableBase = Math.max(0, subtotal - discountAmount);
  const taxRate = service.tax_rate || 0;
  const taxAmount = roundMoney((taxableBase * taxRate) / 100);
  const totalAmount = roundMoney(taxableBase + taxAmount);

  return {
    pricingStatus: 'Calculated',
    basePrice,
    packageName: selectedPkg?.name,
    quantity,
    unitPrice,
    quantityCharge,
    addonsTotal,
    customizationDelta: 0,
    expressFee,
    subtotal,
    promoDiscountAmount,
    couponDiscountAmount,
    discountAmount,
    taxRate,
    taxAmount,
    totalAmount,
    currency,
    appliedPromoLabel,
    appliedCouponCode,
  };
}

export function calculateProductPrice(params: {
  product: CustomProduct;
  quantity?: number;
  selections?: Record<string, string | boolean | number>;
  expressDelivery?: boolean;
  coupon?: DiscountOffer | null;
  now?: Date;
}): PriceBreakdown {
  const {
    product,
    selections = {},
    expressDelivery = false,
    coupon = null,
    now = new Date(),
  } = params;

  const minQty = Math.max(1, product.min_quantity || 1);
  const quantity = Math.max(minQty, Math.floor(params.quantity || minQty));
  const currency = product.currency || 'USD';

  if (product.pricing_mode === 'unconfigured') {
    return {
      pricingStatus: 'Price Coming Soon',
      basePrice: 0,
      quantity,
      unitPrice: 0,
      quantityCharge: 0,
      addonsTotal: 0,
      customizationDelta: 0,
      expressFee: 0,
      subtotal: 0,
      promoDiscountAmount: 0,
      couponDiscountAmount: 0,
      discountAmount: 0,
      taxRate: product.tax_rate || 0,
      taxAmount: 0,
      totalAmount: 0,
      currency,
    };
  }

  if (product.pricing_mode === 'quote_only' || product.base_price === null || product.base_price <= 0) {
    return {
      pricingStatus: 'Quote Requested',
      basePrice: 0,
      quantity,
      unitPrice: 0,
      quantityCharge: 0,
      addonsTotal: 0,
      customizationDelta: 0,
      expressFee: 0,
      subtotal: 0,
      promoDiscountAmount: 0,
      couponDiscountAmount: 0,
      discountAmount: 0,
      taxRate: product.tax_rate || 0,
      taxAmount: 0,
      totalAmount: 0,
      currency,
    };
  }

  const options: ProductOption[] = product.options || [];
  let perUnitDelta = 0;
  let multiplier = 1;

  for (const opt of options) {
    const val = selections[opt.option_key] ?? opt.default_value;
    if (opt.option_type === 'boolean') {
      const truthy = val === true || val === 'true' || val === 'yes';
      if (truthy && opt.choices.length > 0) {
        perUnitDelta += Number(opt.choices[0].priceDelta || 0);
      }
    } else if (opt.choices && opt.choices.length > 0) {
      const matched = opt.choices.find((c) => c.value === String(val));
      if (matched) {
        perUnitDelta += Number(matched.priceDelta || 0);
        if (matched.priceMultiplier && matched.priceMultiplier > 0) {
          multiplier *= matched.priceMultiplier;
        }
      }
    }
  }

  const basePrice = roundMoney(product.base_price);
  const effectiveUnit = roundMoney((basePrice + perUnitDelta) * multiplier);
  const customizationDelta = roundMoney((effectiveUnit - basePrice) * quantity);
  const quantityCharge = roundMoney(basePrice * Math.max(0, quantity - 1));
  const expressFee =
    expressDelivery && product.express_delivery_available
      ? roundMoney(product.express_delivery_fee || 0)
      : 0;

  const subtotal = roundMoney(effectiveUnit * quantity + expressFee);

  // When original_price MRP > base_price, base_price is already the selling price (do not subtract discount_percent a second time)
  const hasStrikeMrp =
    product.original_price !== null &&
    product.original_price !== undefined &&
    Number(product.original_price) > Number(product.base_price);
  const productDiscountPct = Number(product.discount_percent || 0);
  const promoDiscountAmount =
    !hasStrikeMrp && productDiscountPct > 0
      ? roundMoney((subtotal * productDiscountPct) / 100)
      : 0;
  const appliedPromoLabel =
    promoDiscountAmount > 0 ? `${productDiscountPct}% Studio Offer` : undefined;

  let couponDiscountAmount = 0;
  let appliedCouponCode: string | undefined;
  const usageValid =
    coupon?.usage_limit === null ||
    coupon?.usage_limit === undefined ||
    Number(coupon.used_count || 0) < Number(coupon.usage_limit);
  if (
    coupon &&
    coupon.is_active === 1 &&
    usageValid &&
    (coupon.applies_to === 'all' || coupon.applies_to === 'products') &&
    isPromoActive(coupon.start_at, coupon.end_at, now) &&
    subtotal >= (coupon.min_order_amount || 0)
  ) {
    const afterPromo = Math.max(0, subtotal - promoDiscountAmount);
    couponDiscountAmount =
      coupon.discount_type === 'percent'
        ? roundMoney((afterPromo * coupon.discount_value) / 100)
        : roundMoney(Math.min(afterPromo, coupon.discount_value));
    appliedCouponCode = coupon.code;
  }

  const discountAmount = roundMoney(Math.min(subtotal, promoDiscountAmount + couponDiscountAmount));
  const taxableBase = Math.max(0, subtotal - discountAmount);
  const taxRate = product.tax_rate || 0;
  const taxAmount = roundMoney((taxableBase * taxRate) / 100);
  const totalAmount = roundMoney(taxableBase + taxAmount);

  return {
    pricingStatus: 'Calculated',
    basePrice,
    quantity,
    unitPrice: effectiveUnit,
    quantityCharge,
    addonsTotal: 0,
    customizationDelta,
    expressFee,
    subtotal,
    promoDiscountAmount,
    couponDiscountAmount,
    discountAmount,
    taxRate,
    taxAmount,
    totalAmount,
    currency,
    appliedPromoLabel,
    appliedCouponCode,
  };
}

export const INVITATION_FORMAT_LABELS: Record<InvitationFormatKey, string> = {
  digital: 'Digital Invitation (WhatsApp / Email Ready)',
  printable: 'Printable High-Res PDF & Print Specs',
  animated: 'Animated Motion Invitation (MP4 / Reel)',
  video: 'Full Custom Video Invitation Production',
  custom: 'Bespoke Custom Invitation Commission',
};

export function calculateInvitationPrice(params: {
  invitation: InvitationDesign;
  format: InvitationFormatKey;
  quantity?: number;
  extraRevisions?: number;
  urgentDelivery?: boolean;
  coupon?: DiscountOffer | null;
  now?: Date;
}): PriceBreakdown {
  const {
    invitation,
    format,
    extraRevisions = 0,
    urgentDelivery = false,
    coupon = null,
    now = new Date(),
  } = params;

  const quantity = Math.max(1, Math.floor(params.quantity || 1));
  const currency = invitation.currency || 'USD';

  if (invitation.pricing_mode === 'unconfigured') {
    return {
      pricingStatus: 'Price Coming Soon',
      basePrice: 0,
      quantity,
      unitPrice: 0,
      quantityCharge: 0,
      addonsTotal: 0,
      customizationDelta: 0,
      expressFee: 0,
      subtotal: 0,
      promoDiscountAmount: 0,
      couponDiscountAmount: 0,
      discountAmount: 0,
      taxRate: 0,
      taxAmount: 0,
      totalAmount: 0,
      currency,
    };
  }

  if (invitation.pricing_mode === 'quote_only' || format === 'custom') {
    return {
      pricingStatus: 'Quote Requested',
      basePrice: 0,
      packageName: INVITATION_FORMAT_LABELS[format],
      quantity,
      unitPrice: 0,
      quantityCharge: 0,
      addonsTotal: 0,
      customizationDelta: 0,
      expressFee: 0,
      subtotal: 0,
      promoDiscountAmount: 0,
      couponDiscountAmount: 0,
      discountAmount: 0,
      taxRate: 0,
      taxAmount: 0,
      totalAmount: 0,
      currency,
    };
  }

  const formatRate = invitation.format_prices?.[format];
  const baseUnit =
    formatRate !== undefined && formatRate !== null && formatRate > 0
      ? Number(formatRate)
      : invitation.base_price || 0;

  if (baseUnit <= 0) {
    return {
      pricingStatus: 'Quote Requested',
      basePrice: 0,
      packageName: INVITATION_FORMAT_LABELS[format],
      quantity,
      unitPrice: 0,
      quantityCharge: 0,
      addonsTotal: 0,
      customizationDelta: 0,
      expressFee: 0,
      subtotal: 0,
      promoDiscountAmount: 0,
      couponDiscountAmount: 0,
      discountAmount: 0,
      taxRate: 0,
      taxAmount: 0,
      totalAmount: 0,
      currency,
    };
  }

  // Printable bulk quantity discounts when ordering > 1 printed batch/set, digital/video is 1 master item (or multiple sets)
  const unitPrice = roundMoney(baseUnit);
  const basePrice = unitPrice;
  const quantityCharge =
    format === 'printable' && quantity > 1
      ? roundMoney(unitPrice * 0.25 * (quantity - 1))
      : quantity > 1
        ? roundMoney(unitPrice * (quantity - 1))
        : 0;

  const extraRevCount = Math.max(0, Math.floor(extraRevisions || 0));
  const addonsTotal = roundMoney(extraRevCount * Number(invitation.extra_revision_fee || 0));

  const expressFee =
    urgentDelivery && invitation.urgent_delivery_available === 1
      ? roundMoney(invitation.urgent_delivery_fee || 0)
      : 0;

  const subtotal = roundMoney(basePrice + quantityCharge + addonsTotal + expressFee);

  let couponDiscountAmount = 0;
  let appliedCouponCode: string | undefined;
  const usageValid =
    coupon?.usage_limit === null ||
    coupon?.usage_limit === undefined ||
    Number(coupon.used_count || 0) < Number(coupon.usage_limit);
  if (
    coupon &&
    coupon.is_active === 1 &&
    usageValid &&
    (coupon.applies_to === 'all' || coupon.applies_to === 'services') &&
    isPromoActive(coupon.start_at, coupon.end_at, now) &&
    subtotal >= (coupon.min_order_amount || 0)
  ) {
    couponDiscountAmount =
      coupon.discount_type === 'percent'
        ? roundMoney((subtotal * coupon.discount_value) / 100)
        : roundMoney(Math.min(subtotal, coupon.discount_value));
    appliedCouponCode = coupon.code;
  }

  const discountAmount = roundMoney(Math.min(subtotal, couponDiscountAmount));
  const totalAmount = roundMoney(Math.max(0, subtotal - discountAmount));

  return {
    pricingStatus: 'Calculated',
    basePrice,
    packageName: INVITATION_FORMAT_LABELS[format],
    quantity,
    unitPrice,
    quantityCharge,
    addonsTotal,
    customizationDelta: 0,
    expressFee,
    subtotal,
    promoDiscountAmount: 0,
    couponDiscountAmount,
    discountAmount,
    taxRate: 0,
    taxAmount: 0,
    totalAmount,
    currency,
    appliedCouponCode,
  };
}

