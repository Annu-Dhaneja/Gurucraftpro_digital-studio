import { formatCurrency, isPromoActive } from '../shared/pricing.ts';
import type { CustomProduct, InvitationDesign, Service } from '../shared/types.ts';

export function getServicePriceSummary(service: Service): {
  headline: string;
  subline: string;
  isQuotable: boolean;
  hasPromo: boolean;
} {
  const hasPromo =
    service.discount_percent > 0 &&
    isPromoActive(service.promo_start_at, service.promo_end_at);

  if (service.pricing_mode === 'unconfigured') {
    return {
      headline: 'Price Coming Soon',
      subline: 'Request a Quote for immediate scope',
      isQuotable: true,
      hasPromo: false,
    };
  }
  if (service.pricing_mode === 'quote_only') {
    return {
      headline: 'Request a Quote',
      subline: 'Custom scoped to manuscript & brief',
      isQuotable: true,
      hasPromo: false,
    };
  }
  if (service.pricing_mode === 'package' && service.packages && service.packages.length > 0) {
    const prices = service.packages.map((p) => p.price);
    const minPrice = Math.min(...prices);
    return {
      headline: `From ${formatCurrency(minPrice, service.currency)}`,
      subline: `${service.packages.length} packages available`,
      isQuotable: false,
      hasPromo,
    };
  }
  if (service.pricing_mode === 'quantity' && service.quantity_tiers.length > 0) {
    const minUnit = Math.min(...service.quantity_tiers.map((t) => t.unitPrice));
    return {
      headline: `From ${formatCurrency(minUnit, service.currency)} / ${service.unit_label}`,
      subline: `Volume tiers · min ${service.min_quantity}`,
      isQuotable: false,
      hasPromo,
    };
  }
  if (service.base_price !== null && service.base_price > 0) {
    return {
      headline:
        service.pricing_mode === 'starting_from'
          ? `From ${formatCurrency(service.base_price, service.currency)}`
          : formatCurrency(service.base_price, service.currency),
      subline:
        service.pricing_mode === 'starting_from'
          ? 'Starting base rate'
          : `Fixed rate per ${service.unit_label}`,
      isQuotable: false,
      hasPromo,
    };
  }
  return {
    headline: 'Request a Quote',
    subline: 'Pricing configured per brief',
    isQuotable: true,
    hasPromo: false,
  };
}

export function getProductPriceSummary(product: CustomProduct): {
  headline: string;
  originalHeadline: string | null;
  discountBadgeText: string | null;
  subline: string;
  isQuotable: boolean;
  currency: string;
} {
  const currency = product.currency || 'USD';
  if (product.pricing_mode === 'unconfigured') {
    return {
      headline: 'Price Coming Soon',
      originalHeadline: null,
      discountBadgeText: null,
      subline: 'Submit specifications for quote',
      isQuotable: true,
      currency,
    };
  }
  if (product.pricing_mode === 'quote_only' || !product.base_price || product.base_price <= 0) {
    return {
      headline: 'Request a Quote',
      originalHeadline: null,
      discountBadgeText: null,
      subline: `Custom run · min ${product.min_quantity} unit(s)`,
      isQuotable: true,
      currency,
    };
  }
  const hasOriginal =
    product.original_price !== null &&
    product.original_price !== undefined &&
    Number(product.original_price) > Number(product.base_price);
  const originalHeadline = hasOriginal
    ? formatCurrency(Number(product.original_price), currency)
    : null;
  const computedPct = hasOriginal
    ? Math.round(
        ((Number(product.original_price) - Number(product.base_price)) /
          Number(product.original_price)) *
          100
      )
    : Math.round(Number(product.discount_percent || 0));
  const discountBadgeText = computedPct > 0 ? `${computedPct}% OFF` : null;

  if (product.pricing_mode === 'calculated') {
    return {
      headline: `From ${formatCurrency(product.base_price, currency)}`,
      originalHeadline,
      discountBadgeText,
      subline: `Live customizer pricing · min ${product.min_quantity}`,
      isQuotable: false,
      currency,
    };
  }
  return {
    headline: formatCurrency(product.base_price, currency),
    originalHeadline,
    discountBadgeText,
    subline: `Per unit · min ${product.min_quantity}`,
    isQuotable: false,
    currency,
  };
}

export function getInvitationPriceSummary(invitation: InvitationDesign): {
  headline: string;
  subline: string;
  isQuotable: boolean;
} {
  if (invitation.pricing_mode === 'unconfigured') {
    return {
      headline: 'Price Coming Soon',
      subline: 'Custom invitation quotation',
      isQuotable: true,
    };
  }
  if (invitation.pricing_mode === 'quote_only') {
    return {
      headline: 'Request a Quote',
      subline: 'Bespoke event styling & production',
      isQuotable: true,
    };
  }
  const prices = Object.values(invitation.format_prices || {}).filter(
    (v): v is number => typeof v === 'number' && v > 0
  );
  const minPrice =
    prices.length > 0
      ? Math.min(...prices)
      : invitation.base_price && invitation.base_price > 0
        ? invitation.base_price
        : 0;
  if (minPrice <= 0) {
    return {
      headline: 'Request a Quote',
      subline: 'Custom event design',
      isQuotable: true,
    };
  }
  return {
    headline: `From ${formatCurrency(minPrice, invitation.currency)}`,
    subline: `${invitation.supported_formats.length} format${invitation.supported_formats.length === 1 ? '' : 's'} available`,
    isQuotable: false,
  };
}

