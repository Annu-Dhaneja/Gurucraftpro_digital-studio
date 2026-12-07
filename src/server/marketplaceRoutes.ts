import crypto from 'crypto';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import {
  calculateInvitationPrice,
  calculateProductPrice,
  calculateServicePrice,
  formatCurrency,
  isPromoActive,
} from '../shared/pricing.ts';
import type {
  CartItemInput,
  CartItemType,
  DiscountOffer,
  HydratedCartItem,
  InvitationFormatKey,
  PriceBreakdown,
  WishlistItemRecord,
} from '../shared/types.ts';
import { saveCmsRevision } from './cmsBackupRoutes.ts';
import { requireAdmin, requireCustomer } from './auth.ts';
import { db } from './db.ts';
import { getEmailConfigStatus, sendTransactionalEmail } from './email.ts';
import { mapInvitationRow } from './extraRoutes.ts';
import { notifyNewOrderPlaced, writeOrderAuditLog } from './orderNotifications.ts';
import { getRazorpayConfigStatus } from './razorpay.ts';
import {
  generateUniqueOrderNumber,
  hydrateOrder,
  mapProductRow,
  mapServiceRow,
} from './routes.ts';
import { privateUpload, verifyMagicBytes } from './uploads.ts';

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

const BOOK_GENRE_INDEX = [
  { slug: 'fiction', title: 'Fiction Book Cover Design', description: 'Literary fiction, thriller, sci-fi, and fantasy cover architecture.' },
  { slug: 'romance', title: 'Romance Book Cover Design', description: 'Contemporary, historical, and Regency romance book cover suites.' },
  { slug: 'business', title: 'Business & Nonfiction Covers', description: 'Executive leadership, memoir, and nonfiction publishing design.' },
  { slug: 'spiritual', title: 'Spiritual & Mindfulness Covers', description: 'Reflective editorial, sacred art, and contemplative book design.' },
  { slug: 'educational', title: 'Educational & Academic Covers', description: 'Textbooks, study guides, and institutional academic imprints.' },
  { slug: 'childrens', title: "Children's Book Cover Design", description: 'Storybook covers and illustrated young-reader edition layouts.' },
];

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

function hydrateSingleCartInput(input: CartItemInput): HydratedCartItem | null {
  const qty = Math.max(1, Math.floor(Number(input.quantity || 1)));
  const express = Boolean(input.expressDelivery);
  const customizations =
    input.customizations && typeof input.customizations === 'object' ? input.customizations : {};

  if (input.itemType === 'service') {
    const row = db
      .prepare(
        `SELECT s.*, sc.name AS category_name, sc.slug AS category_slug
         FROM services s
         JOIN service_categories sc ON sc.id = s.category_id
         WHERE s.id = ? AND s.is_published = 1 AND s.is_available = 1 AND sc.is_active = 1`
      )
      .get(input.refId) as Record<string, unknown> | undefined;
    if (!row) return null;

    const service = mapServiceRow(row, true);
    const breakdown = calculateServicePrice({
      service,
      packageId: input.packageId ? Number(input.packageId) : null,
      quantity: Math.max(service.min_quantity || 1, qty),
      selectedAddonIds: Array.isArray(input.selectedAddonIds)
        ? input.selectedAddonIds.map((x) => String(x))
        : [],
      expressDelivery: express,
      coupon: null,
    });
    if (breakdown.pricingStatus !== 'Calculated') return null;

    return {
      ...input,
      id: input.id ?? `service-${service.id}`,
      itemType: 'service',
      refId: service.id,
      quantity: breakdown.quantity,
      slug: service.slug,
      title: service.name,
      categoryName: service.category_name || 'Design Service',
      imageUrl: service.preview_image,
      minQuantity: service.min_quantity || 1,
      customizations,
      breakdown,
    };
  }

  if (input.itemType === 'custom_product') {
    const row = db
      .prepare(
        `SELECT p.*, pc.name AS category_name, pc.slug AS category_slug
         FROM products p
         JOIN product_categories pc ON pc.id = p.category_id
         WHERE p.id = ? AND p.is_published = 1 AND p.is_available = 1 AND pc.is_active = 1`
      )
      .get(input.refId) as Record<string, unknown> | undefined;
    if (!row) return null;

    const product = mapProductRow(row, true);
    const stockQty = Number(product.stock_quantity ?? 25);
    if (stockQty <= 0) return null;
    const boundedQty = Math.min(stockQty, Math.max(product.min_quantity || 1, qty));
    const breakdown = calculateProductPrice({
      product,
      quantity: boundedQty,
      selections: customizations as Record<string, string | boolean | number>,
      expressDelivery: express,
      coupon: null,
    });
    if (breakdown.pricingStatus !== 'Calculated') return null;

    return {
      ...input,
      id: input.id ?? `product-${product.id}`,
      itemType: 'custom_product',
      refId: product.id,
      quantity: breakdown.quantity,
      slug: product.slug,
      title: product.name,
      categoryName: product.category_name || 'Custom Product',
      imageUrl: product.image_url,
      minQuantity: product.min_quantity || 1,
      customizations,
      breakdown,
    };
  }

  if (input.itemType === 'invitation') {
    const row = db
      .prepare(
        `SELECT i.*, ic.name AS category_name, ic.slug AS category_slug
         FROM invitations i
         JOIN invitation_categories ic ON ic.id = i.category_id
         WHERE i.id = ? AND i.is_published = 1 AND i.is_available = 1 AND ic.is_active = 1`
      )
      .get(input.refId) as Record<string, unknown> | undefined;
    if (!row) return null;

    const invitation = mapInvitationRow(row);
    const format = (input.format || invitation.supported_formats[0] || 'digital') as InvitationFormatKey;
    const extraRevisions = Math.max(0, Math.floor(Number(input.extraRevisions || 0)));
    const breakdown = calculateInvitationPrice({
      invitation,
      format,
      quantity: qty,
      extraRevisions,
      urgentDelivery: express,
      coupon: null,
    });
    if (breakdown.pricingStatus !== 'Calculated') return null;

    return {
      ...input,
      id: input.id ?? `invitation-${invitation.id}`,
      itemType: 'invitation',
      refId: invitation.id,
      format,
      extraRevisions,
      quantity: breakdown.quantity,
      slug: invitation.slug,
      title: invitation.title,
      categoryName: invitation.category_name || 'Invitation Studio',
      imageUrl: invitation.preview_image,
      minQuantity: 1,
      customizations,
      breakdown,
    };
  }

  return null;
}

function validateActiveCoupon(couponCode?: string): {
  coupon: DiscountOffer | null;
  error?: string;
} {
  const clean = String(couponCode || '').trim().toUpperCase();
  if (!clean) return { coupon: null };

  const row = db
    .prepare('SELECT * FROM discounts_offers WHERE UPPER(code) = ? AND is_active = 1')
    .get(clean) as DiscountOffer | undefined;
  if (!row) {
    return { coupon: null, error: 'Promo code is invalid or inactive.' };
  }
  const now = new Date();
  if (!isPromoActive(row.start_at, row.end_at, now)) {
    return { coupon: null, error: 'This promo code is outside its active validity dates.' };
  }
  if (
    row.usage_limit !== null &&
    row.usage_limit !== undefined &&
    Number(row.used_count || 0) >= Number(row.usage_limit)
  ) {
    return { coupon: null, error: 'This promo code has reached its redemption limit.' };
  }
  return { coupon: row };
}

function applyCartCouponAndSummarize(
  rawItems: HydratedCartItem[],
  couponCode?: string
): { items: HydratedCartItem[]; summary: CartSummaryTotals } {
  const { coupon, error: initialCouponError } = validateActiveCoupon(couponCode);
  let couponError = initialCouponError;

  const subtotal = roundMoney(rawItems.reduce((acc, it) => acc + it.breakdown.subtotal, 0));
  const promoDiscountAmount = roundMoney(
    rawItems.reduce((acc, it) => acc + it.breakdown.promoDiscountAmount, 0)
  );

  const isEligible = (item: HydratedCartItem, c: DiscountOffer): boolean => {
    if (c.applies_to === 'all') return true;
    if (c.applies_to === 'products') return item.itemType === 'custom_product';
    if (c.applies_to === 'services') {
      return item.itemType === 'service' || item.itemType === 'invitation';
    }
    return false;
  };

  let couponDiscountAmount = 0;
  let appliedCouponCode: string | undefined;

  if (coupon && rawItems.length > 0) {
    const eligibleItems = rawItems.filter((it) => isEligible(it, coupon));
    const eligibleSubtotal = roundMoney(
      eligibleItems.reduce((acc, it) => acc + it.breakdown.subtotal, 0)
    );
    const eligibleAfterPromo = roundMoney(
      eligibleItems.reduce(
        (acc, it) => acc + Math.max(0, it.breakdown.subtotal - it.breakdown.promoDiscountAmount),
        0
      )
    );

    const cartCurrency = rawItems[0]?.breakdown.currency || 'USD';
    if (eligibleItems.length === 0) {
      couponError = `Code ${coupon.code} applies only to ${coupon.applies_to}.`;
    } else if (eligibleSubtotal < (coupon.min_order_amount || 0)) {
      couponError = `Code ${coupon.code} requires a minimum order of ${formatCurrency(coupon.min_order_amount, cartCurrency)}.`;
    } else if (eligibleAfterPromo > 0) {
      couponDiscountAmount =
        coupon.discount_type === 'percent'
          ? roundMoney((eligibleAfterPromo * coupon.discount_value) / 100)
          : roundMoney(Math.min(eligibleAfterPromo, coupon.discount_value));
      appliedCouponCode = coupon.code;
    }
  }

  let remainingCoupon = couponDiscountAmount;
  const eligibleTotalAfterPromo = roundMoney(
    rawItems.reduce((acc, it) => {
      if (!coupon || !appliedCouponCode || !isEligible(it, coupon)) return acc;
      return acc + Math.max(0, it.breakdown.subtotal - it.breakdown.promoDiscountAmount);
    }, 0)
  );

  const items: HydratedCartItem[] = rawItems.map((it, idx) => {
    let itemCouponShare = 0;
    if (coupon && appliedCouponCode && isEligible(it, coupon) && eligibleTotalAfterPromo > 0) {
      const afterPromo = Math.max(0, it.breakdown.subtotal - it.breakdown.promoDiscountAmount);
      const isLastEligible =
        rawItems.slice(idx + 1).findIndex((n) => isEligible(n, coupon)) === -1;
      itemCouponShare = isLastEligible
        ? roundMoney(remainingCoupon)
        : roundMoney((couponDiscountAmount * afterPromo) / eligibleTotalAfterPromo);
      itemCouponShare = Math.min(itemCouponShare, afterPromo);
      remainingCoupon = roundMoney(Math.max(0, remainingCoupon - itemCouponShare));
    }

    const discountAmount = roundMoney(
      Math.min(it.breakdown.subtotal, it.breakdown.promoDiscountAmount + itemCouponShare)
    );
    const taxableBase = Math.max(0, it.breakdown.subtotal - discountAmount);
    const taxAmount = roundMoney((taxableBase * (it.breakdown.taxRate || 0)) / 100);
    const totalAmount = roundMoney(taxableBase + taxAmount);

    const updatedBreakdown: PriceBreakdown = {
      ...it.breakdown,
      couponDiscountAmount: itemCouponShare,
      discountAmount,
      taxAmount,
      totalAmount,
      appliedCouponCode: itemCouponShare > 0 ? appliedCouponCode : undefined,
    };

    return {
      ...it,
      breakdown: updatedBreakdown,
    };
  });

  const taxAmount = roundMoney(items.reduce((acc, it) => acc + it.breakdown.taxAmount, 0));
  const totalAmount = roundMoney(items.reduce((acc, it) => acc + it.breakdown.totalAmount, 0));
  const discountAmount = roundMoney(promoDiscountAmount + couponDiscountAmount);

  return {
    items,
    summary: {
      itemCount: items.reduce((acc, it) => acc + it.quantity, 0),
      subtotal,
      promoDiscountAmount,
      couponDiscountAmount,
      discountAmount,
      taxAmount,
      totalAmount,
      currency: items[0]?.breakdown.currency || 'USD',
      appliedCouponCode,
      couponError,
    },
  };
}

function loadCustomerHydratedCart(customerId: number, couponCode?: string) {
  const rows = db
    .prepare('SELECT * FROM cart_items WHERE customer_id = ? ORDER BY id ASC')
    .all(customerId) as Array<Record<string, unknown>>;

  const hydrated: HydratedCartItem[] = [];
  for (const r of rows) {
    const input: CartItemInput = {
      id: Number(r.id),
      itemType: String(r.item_type) as CartItemType,
      refId: Number(r.ref_id),
      packageId: r.package_id !== null ? Number(r.package_id) : null,
      format: r.format ? (String(r.format) as InvitationFormatKey) : null,
      quantity: Number(r.quantity || 1),
      selectedAddonIds: safeJsonParse<string[]>(String(r.selected_addons_json || '[]'), []),
      extraRevisions: Number(r.extra_revisions || 0),
      expressDelivery: Number(r.express_delivery || 0) === 1,
      customizations: safeJsonParse<Record<string, unknown>>(String(r.customizations_json || '{}'), {}),
    };
    const item = hydrateSingleCartInput(input);
    if (item) {
      hydrated.push(item);
    } else {
      db.prepare('DELETE FROM cart_items WHERE id = ?').run(Number(r.id));
    }
  }

  return applyCartCouponAndSummarize(hydrated, couponCode);
}

function hydrateCustomerWishlist(customerId: number): WishlistItemRecord[] {
  const rows = db
    .prepare('SELECT * FROM wishlist_items WHERE customer_id = ? ORDER BY id DESC')
    .all(customerId) as Array<Record<string, unknown>>;

  const result: WishlistItemRecord[] = [];
  for (const row of rows) {
    const itemType = String(row.item_type) as CartItemType;
    const refId = Number(row.ref_id);
    if (itemType === 'service') {
      const sRow = db
        .prepare(
          `SELECT s.*, sc.name AS category_name, sc.slug AS category_slug
           FROM services s JOIN service_categories sc ON sc.id = s.category_id
           WHERE s.id = ? AND s.is_published = 1`
        )
        .get(refId) as Record<string, unknown> | undefined;
      if (!sRow) continue;
      const s = mapServiceRow(sRow, true);
      const calc = calculateServicePrice({ service: s, quantity: s.min_quantity || 1 });
      result.push({
        id: Number(row.id),
        item_type: 'service',
        ref_id: s.id,
        slug: s.slug,
        title: s.name,
        category_name: s.category_name || 'Service',
        image_url: s.preview_image,
        headline_price:
          calc.pricingStatus === 'Calculated'
            ? formatCurrency(calc.totalAmount, calc.currency)
            : calc.pricingStatus,
        can_add_to_cart: calc.pricingStatus === 'Calculated' && s.is_available === 1,
        created_at: String(row.created_at),
      });
    } else if (itemType === 'custom_product') {
      const pRow = db
        .prepare(
          `SELECT p.*, pc.name AS category_name, pc.slug AS category_slug
           FROM products p JOIN product_categories pc ON pc.id = p.category_id
           WHERE p.id = ? AND p.is_published = 1`
        )
        .get(refId) as Record<string, unknown> | undefined;
      if (!pRow) continue;
      const p = mapProductRow(pRow, true);
      const calc = calculateProductPrice({ product: p, quantity: p.min_quantity || 1 });
      result.push({
        id: Number(row.id),
        item_type: 'custom_product',
        ref_id: p.id,
        slug: p.slug,
        title: p.name,
        category_name: p.category_name || 'Custom Product',
        image_url: p.image_url,
        headline_price:
          p.base_price && calc.pricingStatus === 'Calculated'
            ? formatCurrency(p.base_price, p.currency || 'USD')
            : calc.pricingStatus,
        can_add_to_cart:
          calc.pricingStatus === 'Calculated' &&
          p.is_available === 1 &&
          Number(p.stock_quantity ?? 25) > 0,
        created_at: String(row.created_at),
      });
    } else if (itemType === 'invitation') {
      const iRow = db
        .prepare(
          `SELECT i.*, ic.name AS category_name, ic.slug AS category_slug
           FROM invitations i JOIN invitation_categories ic ON ic.id = i.category_id
           WHERE i.id = ? AND i.is_published = 1`
        )
        .get(refId) as Record<string, unknown> | undefined;
      if (!iRow) continue;
      const inv = mapInvitationRow(iRow);
      const calc = calculateInvitationPrice({
        invitation: inv,
        format: inv.supported_formats[0] || 'digital',
      });
      result.push({
        id: Number(row.id),
        item_type: 'invitation',
        ref_id: inv.id,
        slug: inv.slug,
        title: inv.title,
        category_name: inv.category_name || 'Invitation Studio',
        image_url: inv.preview_image,
        headline_price:
          calc.pricingStatus === 'Calculated'
            ? formatCurrency(calc.totalAmount, calc.currency)
            : calc.pricingStatus,
        can_add_to_cart: calc.pricingStatus === 'Calculated' && inv.is_available === 1,
        created_at: String(row.created_at),
      });
    }
  }
  return result;
}

function generateInquiryNumber(): string {
  const year = new Date().getFullYear();
  for (let i = 0; i < 6; i++) {
    const code = `BCS-INQ-${year}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const exists = db
      .prepare('SELECT id FROM contact_inquiries WHERE inquiry_number = ?')
      .get(code);
    if (!exists) return code;
  }
  return `BCS-INQ-${year}-${Date.now().toString(36).toUpperCase()}`;
}

export function registerMarketplaceRoutes(router: express.Router): void {
  // =========================================================================
  // 1. PUBLIC CMS CONFIGS, SEARCH, GALLERY, TEAM, TESTIMONIALS & CONTACT
  // =========================================================================
  router.get('/marketplace-config', (_req, res) => {
    const getKey = (key: string, fallback: unknown) => {
      const row = db.prepare('SELECT value_json FROM site_settings WHERE key = ?').get(key) as
        | { value_json: string }
        | undefined;
      return safeJsonParse(row?.value_json, fallback);
    };

    res.json({
      announcementSettings: getKey('announcement_settings', {
        enabled: false,
        text: '',
        linkPath: '/services',
        linkLabel: 'Explore',
        startAt: '',
        endAt: '',
      }),
      homepageSettings: getKey('homepage_settings', {
        showCreativeWorld: true,
        showSignatureServices: true,
        showFeaturedCreations: true,
        showFeaturedProducts: true,
        showWorkflowSection: true,
        showTestimonials: true,
        showNewsletterCta: true,
        heroHeadlineOverride: 'Where Creative Ideas Become Beautiful Designs.',
        heroSubheadlineOverride:
          'Discover thoughtfully crafted book covers, personalized invitations and premium creative designs — made to bring your ideas to life.',
      }),
      aboutSettings: getKey('about_settings', {}),
      contactSettings: getKey('contact_settings', {
        businessName: 'BookCraft Studio by GurucraftPro',
        address: '',
        cityCountry: '',
        phone: '',
        whatsapp: '',
        email: '',
        businessHours: '',
        lat: null,
        lng: null,
        zoom: 14,
        mapEnabled: true,
        directionsLabel: 'Open in Google Maps',
      }),
      policiesSettings: getKey('policies_settings', {}),
      storePaymentSettings: getKey('store_payment_settings', {
        codEnabled: true,
        codMaxAmount: 25000,
        freeShippingThreshold: 499,
        shippingFeeInr: 49,
      }),
    });
  });

  router.get('/search', (req, res) => {
    const rawQ = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const like = `%${rawQ}%`;
    if (!rawQ) {
      res.json({ services: [], products: [], invitations: [], portfolio: [], guides: [] });
      return;
    }

    const svcRows = db
      .prepare(
        `SELECT s.*, sc.name AS category_name, sc.slug AS category_slug
         FROM services s JOIN service_categories sc ON sc.id = s.category_id
         WHERE s.is_published = 1 AND sc.is_active = 1
           AND (s.name LIKE ? OR s.short_description LIKE ? OR sc.name LIKE ?)
         ORDER BY s.is_featured DESC, s.id ASC LIMIT 8`
      )
      .all(like, like, like) as Array<Record<string, unknown>>;

    const prodRows = db
      .prepare(
        `SELECT p.*, pc.name AS category_name, pc.slug AS category_slug
         FROM products p JOIN product_categories pc ON pc.id = p.category_id
         WHERE p.is_published = 1 AND pc.is_active = 1
           AND (p.name LIKE ? OR p.description LIKE ? OR pc.name LIKE ?)
         ORDER BY p.is_featured DESC, p.id ASC LIMIT 8`
      )
      .all(like, like, like) as Array<Record<string, unknown>>;

    const invRows = db
      .prepare(
        `SELECT i.*, ic.name AS category_name, ic.slug AS category_slug
         FROM invitations i JOIN invitation_categories ic ON ic.id = i.category_id
         WHERE i.is_published = 1 AND ic.is_active = 1
           AND (i.title LIKE ? OR i.short_description LIKE ? OR ic.name LIKE ? OR i.style_tag LIKE ?)
         ORDER BY i.is_featured DESC, i.id ASC LIMIT 8`
      )
      .all(like, like, like, like) as Array<Record<string, unknown>>;

    const portfolio = db
      .prepare(
        `SELECT id, title, category, client_label, description, image_url, is_placeholder
         FROM portfolio_items
         WHERE is_published = 1 AND (title LIKE ? OR category LIKE ? OR description LIKE ?)
         ORDER BY id DESC LIMIT 6`
      )
      .all(like, like, like);

    const qLower = rawQ.toLowerCase();
    const guides = BOOK_GENRE_INDEX.filter(
      (g) =>
        g.title.toLowerCase().includes(qLower) ||
        g.description.toLowerCase().includes(qLower) ||
        g.slug.includes(qLower)
    );

    res.json({
      services: svcRows.map((r) => mapServiceRow(r, true)),
      products: prodRows.map((r) => mapProductRow(r, true)),
      invitations: invRows.map(mapInvitationRow),
      portfolio,
      guides,
    });
  });

  router.get('/testimonials', (_req, res) => {
    const items = db
      .prepare(
        `SELECT * FROM testimonials
         WHERE is_approved = 1 AND is_published = 1
         ORDER BY sort_order ASC, id DESC`
      )
      .all();
    res.json({ testimonials: items });
  });

  router.get('/studio-gallery', (_req, res) => {
    const items = db
      .prepare(
        `SELECT * FROM studio_gallery_items
         WHERE is_published = 1
         ORDER BY sort_order ASC, id DESC`
      )
      .all();
    res.json({ items });
  });

  router.get('/team-members', (_req, res) => {
    const members = db
      .prepare(
        `SELECT * FROM studio_team_members
         WHERE is_published = 1
         ORDER BY sort_order ASC, id ASC`
      )
      .all();
    res.json({ members });
  });

  router.post('/contact-inquiries', (req, res) => {
    privateUpload.single('file')(req, res, async (uploadErr) => {
      if (uploadErr) {
        res.status(400).json({ error: uploadErr.message || 'Attachment upload failed.' });
        return;
      }

      const uploadedFile = req.file;
      const cleanupFile = () => {
        if (uploadedFile && fs.existsSync(uploadedFile.path)) {
          try {
            fs.unlinkSync(uploadedFile.path);
          } catch {
            // ignore
          }
        }
      };

      try {
        if (uploadedFile && !verifyMagicBytes(uploadedFile.path, uploadedFile.originalname)) {
          cleanupFile();
          res.status(400).json({
            error: `Attachment "${uploadedFile.originalname}" failed security validation.`,
          });
          return;
        }

        const b = (req.body || {}) as Record<string, unknown>;
        const fullName = String(b.fullName || b.full_name || '').trim();
        const email = String(b.email || '').trim().toLowerCase();
        const phone = String(b.phone || '').trim();
        const subject = String(b.subject || 'General Studio Inquiry').trim();
        const message = String(b.message || '').trim();
        const orderNumber = String(b.orderNumber || b.order_number || '').trim();

        if (!fullName || !email || !email.includes('@') || !message) {
          cleanupFile();
          res.status(400).json({
            error: 'Full name, valid email address, and your message are required.',
          });
          return;
        }

        const inquiryNumber = generateInquiryNumber();
        let fileId: number | null = null;

        const tx = db.transaction(() => {
          if (uploadedFile) {
            const fRes = db
              .prepare(
                `INSERT INTO uploaded_files (
                  order_id, uploader_role, file_purpose, original_name, stored_name, mime_type, size_bytes, is_public
                ) VALUES (NULL, 'customer', 'reference', ?, ?, ?, ?, 0)`
              )
              .run(
                uploadedFile.originalname,
                path.basename(uploadedFile.path),
                uploadedFile.mimetype,
                uploadedFile.size
              );
            fileId = Number(fRes.lastInsertRowid);
          }

          const inqRes = db
            .prepare(
              `INSERT INTO contact_inquiries (
                inquiry_number, full_name, email, phone, subject, message, order_number, file_id, status
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'New')`
            )
            .run(inquiryNumber, fullName, email, phone, subject, message, orderNumber, fileId);
          return Number(inqRes.lastInsertRowid);
        });

        const inquiryId = tx();
        const saved = db
          .prepare('SELECT * FROM contact_inquiries WHERE id = ?')
          .get(inquiryId) as Record<string, unknown>;

        // Optional email alert to Admin if transactional mail is configured
        const emailCfg = getEmailConfigStatus();
        const adminDest = (process.env.ADMIN_EMAIL || '').trim();
        if (emailCfg.configured && adminDest) {
          sendTransactionalEmail({
            to: adminDest,
            subject: `[BookCraft Inquiry ${inquiryNumber}] ${subject}`,
            text: `From: ${fullName} <${email}>\nPhone: ${phone || 'N/A'}\nOrder Ref: ${orderNumber || 'N/A'}\n\n${message}`,
            html: `<p><strong>Inquiry:</strong> ${inquiryNumber}</p><p><strong>From:</strong> ${fullName} (${email})</p><p><strong>Phone:</strong> ${phone || 'N/A'}</p><p><strong>Order Ref:</strong> ${orderNumber || 'N/A'}</p><p>${message.replace(/\n/g, '<br/>')}</p>`,
            purpose: 'contact_inquiry_notification',
          }).catch(() => {
            // do not fail DB-persisted inquiry if SMTP/provider relay rejects
          });
        }

        res.status(201).json({ inquiry: saved });
      } catch (err) {
        cleanupFile();
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Unable to submit contact inquiry.',
        });
      }
    });
  });

  router.post('/newsletter/subscribe', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const consent = req.body?.consent !== false;
    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (!consent) {
      res.status(400).json({ error: 'Please confirm subscription consent.' });
      return;
    }

    db.prepare(
      `INSERT INTO newsletter_subscribers (email, consent_given, status)
       VALUES (?, 1, 'Active')
       ON CONFLICT(email) DO UPDATE SET consent_given = 1, status = 'Active'`
    ).run(email);

    res.status(201).json({ ok: true, email });
  });

  // Public Guest Cart Hydrator (calculates real DB prices without persisting to DB)
  router.post('/cart/preview', (req, res) => {
    const rawList = Array.isArray(req.body?.items) ? (req.body.items as CartItemInput[]) : [];
    const couponCode = typeof req.body?.couponCode === 'string' ? req.body.couponCode : undefined;
    const hydrated: HydratedCartItem[] = [];
    for (const entry of rawList.slice(0, 40)) {
      const h = hydrateSingleCartInput(entry);
      if (h) hydrated.push(h);
    }
    res.json(applyCartCouponAndSummarize(hydrated, couponCode));
  });

  // =========================================================================
  // 2. CUSTOMER SHOPPING CART, CHECKOUT, WISHLIST & REORDER
  // =========================================================================
  router.get('/customer/cart', requireCustomer, (req, res) => {
    const couponCode = typeof req.query.coupon === 'string' ? req.query.coupon : undefined;
    res.json(loadCustomerHydratedCart(req.customerUser!.id, couponCode));
  });

  router.post('/customer/cart', requireCustomer, (req, res) => {
    const b = (req.body || {}) as CartItemInput;
    const hydrated = hydrateSingleCartInput(b);
    if (!hydrated) {
      res.status(400).json({
        error:
          'Only items with active calculated pricing can be added to the shopping cart. Quote-only commissions can be submitted directly as a quotation request.',
      });
      return;
    }

    const info = db
      .prepare(
        `INSERT INTO cart_items (
          customer_id, item_type, ref_id, package_id, format, quantity,
          selected_addons_json, extra_revisions, express_delivery, customizations_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        req.customerUser!.id,
        hydrated.itemType,
        hydrated.refId,
        hydrated.packageId ?? null,
        hydrated.format ?? null,
        hydrated.quantity,
        JSON.stringify(hydrated.selectedAddonIds || []),
        hydrated.extraRevisions || 0,
        hydrated.expressDelivery ? 1 : 0,
        JSON.stringify(hydrated.customizations || {})
      );

    const cartState = loadCustomerHydratedCart(req.customerUser!.id);
    res.status(201).json({ itemId: Number(info.lastInsertRowid), ...cartState });
  });

  router.post('/customer/cart/merge', requireCustomer, (req, res) => {
    const guestItems = Array.isArray(req.body?.items) ? (req.body.items as CartItemInput[]) : [];
    const tx = db.transaction(() => {
      for (const raw of guestItems.slice(0, 30)) {
        const hydrated = hydrateSingleCartInput(raw);
        if (!hydrated) continue;
        db.prepare(
          `INSERT INTO cart_items (
            customer_id, item_type, ref_id, package_id, format, quantity,
            selected_addons_json, extra_revisions, express_delivery, customizations_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          req.customerUser!.id,
          hydrated.itemType,
          hydrated.refId,
          hydrated.packageId ?? null,
          hydrated.format ?? null,
          hydrated.quantity,
          JSON.stringify(hydrated.selectedAddonIds || []),
          hydrated.extraRevisions || 0,
          hydrated.expressDelivery ? 1 : 0,
          JSON.stringify(hydrated.customizations || {})
        );
      }
    });
    tx();
    res.json(loadCustomerHydratedCart(req.customerUser!.id));
  });

  router.patch('/customer/cart/:id', requireCustomer, (req, res) => {
    const id = Number(req.params.id);
    const existing = db
      .prepare('SELECT * FROM cart_items WHERE id = ? AND customer_id = ?')
      .get(id, req.customerUser!.id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Cart item not found.' });
      return;
    }

    const candidate: CartItemInput = {
      id,
      itemType: String(existing.item_type) as CartItemType,
      refId: Number(existing.ref_id),
      packageId:
        req.body?.packageId !== undefined
          ? req.body.packageId
            ? Number(req.body.packageId)
            : null
          : existing.package_id !== null
            ? Number(existing.package_id)
            : null,
      format:
        req.body?.format !== undefined
          ? (req.body.format as InvitationFormatKey)
          : (existing.format as InvitationFormatKey | null),
      quantity:
        req.body?.quantity !== undefined
          ? Math.max(1, Math.floor(Number(req.body.quantity || 1)))
          : Number(existing.quantity || 1),
      selectedAddonIds: Array.isArray(req.body?.selectedAddonIds)
        ? req.body.selectedAddonIds.map((x: unknown) => String(x))
        : safeJsonParse<string[]>(String(existing.selected_addons_json || '[]'), []),
      extraRevisions:
        req.body?.extraRevisions !== undefined
          ? Math.max(0, Math.floor(Number(req.body.extraRevisions || 0)))
          : Number(existing.extra_revisions || 0),
      expressDelivery:
        req.body?.expressDelivery !== undefined
          ? Boolean(req.body.expressDelivery)
          : Number(existing.express_delivery || 0) === 1,
      customizations:
        req.body?.customizations && typeof req.body.customizations === 'object'
          ? (req.body.customizations as Record<string, unknown>)
          : safeJsonParse<Record<string, unknown>>(String(existing.customizations_json || '{}'), {}),
    };

    const hydrated = hydrateSingleCartInput(candidate);
    if (!hydrated) {
      res.status(400).json({ error: 'Selected item configuration is no longer valid.' });
      return;
    }

    db.prepare(
      `UPDATE cart_items SET
        package_id = ?, format = ?, quantity = ?, selected_addons_json = ?,
        extra_revisions = ?, express_delivery = ?, customizations_json = ?,
        updated_at = datetime('now')
       WHERE id = ? AND customer_id = ?`
    ).run(
      hydrated.packageId ?? null,
      hydrated.format ?? null,
      hydrated.quantity,
      JSON.stringify(hydrated.selectedAddonIds || []),
      hydrated.extraRevisions || 0,
      hydrated.expressDelivery ? 1 : 0,
      JSON.stringify(hydrated.customizations || {}),
      id,
      req.customerUser!.id
    );

    const couponCode = typeof req.body?.couponCode === 'string' ? req.body.couponCode : undefined;
    res.json(loadCustomerHydratedCart(req.customerUser!.id, couponCode));
  });

  router.delete('/customer/cart/:id', requireCustomer, (req, res) => {
    const id = Number(req.params.id);
    db.prepare('DELETE FROM cart_items WHERE id = ? AND customer_id = ?').run(
      id,
      req.customerUser!.id
    );
    const couponCode = typeof req.query.coupon === 'string' ? req.query.coupon : undefined;
    res.json(loadCustomerHydratedCart(req.customerUser!.id, couponCode));
  });

  router.delete('/customer/cart', requireCustomer, (req, res) => {
    db.prepare('DELETE FROM cart_items WHERE customer_id = ?').run(req.customerUser!.id);
    res.json(loadCustomerHydratedCart(req.customerUser!.id));
  });

  router.post('/customer/cart/checkout', requireCustomer, async (req, res) => {
    const b = (req.body || {}) as Record<string, unknown>;
    const billingName = String(b.billingName || req.customerUser!.full_name || '').trim();
    const billingEmail = String(b.billingEmail || req.customerUser!.email || '').trim();
    const billingPhone = String(b.billingPhone || req.customerUser!.phone || '').trim();
    const billingAddress = String(b.billingAddress || '').trim();
    const shippingAddress = String(b.shippingAddress || '').trim();
    const deliveryPreference = String(b.deliveryPreference || 'Standard').trim() || 'Standard';
    const orderNotes = String(b.instructions || b.notes || '').trim();
    const couponCode = String(b.couponCode || '').trim().toUpperCase();
    const acceptedTerms = Boolean(b.acceptedTerms);
    const idempotencyKey = String(b.idempotencyKey || '').trim().slice(0, 120);

    const razorpayConfigured = getRazorpayConfigStatus().configured;
    if (idempotencyKey) {
      const existingOrder = db
        .prepare('SELECT * FROM orders WHERE idempotency_key = ?')
        .get(idempotencyKey) as Record<string, unknown> | undefined;
      if (existingOrder) {
        if (Number(existingOrder.customer_id) !== req.customerUser!.id) {
          res.status(409).json({ error: 'Duplicate checkout request reference.' });
          return;
        }
        res.status(200).json({
          order: hydrateOrder(existingOrder),
          razorpayConfigured,
          duplicate: true,
        });
        return;
      }
    }

    if (!acceptedTerms) {
      res.status(400).json({ error: 'Please review and accept Studio Terms before checking out.' });
      return;
    }
    if (!billingName || !billingEmail || !billingEmail.includes('@')) {
      res.status(400).json({ error: 'Billing name and valid email address are required.' });
      return;
    }

    const { items, summary } = loadCustomerHydratedCart(req.customerUser!.id, couponCode || undefined);
    if (items.length === 0) {
      res.status(400).json({ error: 'Your shopping cart is empty.' });
      return;
    }
    if (couponCode && summary.couponError) {
      res.status(400).json({ error: summary.couponError });
      return;
    }
    const hasPhysicalProduct = items.some((it) => it.itemType === 'custom_product');
    if (hasPhysicalProduct && !shippingAddress) {
      res.status(400).json({
        error: 'Shipping address is required for custom-made physical products.',
      });
      return;
    }

    const addonsTotal = roundMoney(items.reduce((acc, it) => acc + it.breakdown.addonsTotal, 0));
    const quantityCharge = roundMoney(
      items.reduce((acc, it) => acc + it.breakdown.quantityCharge, 0)
    );
    const expressFee = roundMoney(items.reduce((acc, it) => acc + it.breakdown.expressFee, 0));

    const orderType: 'service' | 'custom_product' | 'invitation' =
      items.every((it) => it.itemType === 'custom_product')
        ? 'custom_product'
        : items.every((it) => it.itemType === 'invitation')
          ? 'invitation'
          : items[0].itemType;

    const storePayRow = db
      .prepare(`SELECT value_json FROM site_settings WHERE key = 'store_payment_settings'`)
      .get() as { value_json: string } | undefined;
    const storePay = safeJsonParse<{ codEnabled?: boolean; codMaxAmount?: number }>(
      storePayRow?.value_json,
      { codEnabled: true, codMaxAmount: 25000 }
    );
    const requestedMethod = String(b.paymentMethod || (razorpayConfigured ? 'razorpay' : '')).trim().toLowerCase();
    const isCod = requestedMethod === 'cod';
    if (isCod && !storePay.codEnabled) {
      res.status(400).json({ error: 'Cash on Delivery is currently disabled.' });
      return;
    }
    if (isCod && summary.totalAmount > Number(storePay.codMaxAmount || 25000)) {
      res.status(400).json({
        error: `Cash on Delivery is available up to ${formatCurrency(Number(storePay.codMaxAmount || 25000), summary.currency)}.`,
      });
      return;
    }

    const paymentStatus = isCod
      ? 'Cash on Delivery'
      : razorpayConfigured
        ? 'Awaiting Payment'
        : 'Payment Not Configured';
    const initialStatus = isCod ? 'Processing' : 'Pending Payment';
    const paymentMethod = isCod ? 'cod' : requestedMethod;
    const orderNumber = generateUniqueOrderNumber();

    const fullInstructionsParts = [
      orderNotes ? `Project Notes: ${orderNotes}` : '',
      billingAddress ? `Billing Address: ${billingAddress}` : '',
      shippingAddress ? `Shipping Address: ${shippingAddress}` : '',
      `Billing Contact: ${billingName} · ${billingEmail}${billingPhone ? ` · ${billingPhone}` : ''}`,
      summary.appliedCouponCode ? `Coupon Applied: ${summary.appliedCouponCode}` : '',
    ].filter(Boolean);

    const tx = db.transaction(() => {
      for (const it of items) {
        if (it.itemType === 'custom_product') {
          const pRow = db
            .prepare('SELECT stock_quantity, name FROM products WHERE id = ?')
            .get(it.refId) as { stock_quantity?: number; name: string } | undefined;
          const availableStock = Number(pRow?.stock_quantity ?? 25);
          if (!pRow || availableStock < it.quantity) {
            throw new Error(
              `${pRow?.name || it.title} only has ${Math.max(0, availableStock)} unit(s) available in stock.`
            );
          }
        }
      }

      const ordRes = db
        .prepare(
          `INSERT INTO orders (
            order_number, order_type, customer_id, customer_name, customer_email, customer_phone,
            billing_name, billing_email, billing_phone, billing_address, shipping_address,
            payment_method, idempotency_key,
            status, payment_status, pricing_status,
            subtotal, addons_total, quantity_charge, express_fee, discount_amount, tax_amount, total_amount,
            currency, delivery_preference, instructions
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Calculated', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          orderNumber,
          orderType,
          req.customerUser!.id,
          billingName,
          billingEmail,
          billingPhone,
          billingName,
          billingEmail,
          billingPhone,
          billingAddress,
          shippingAddress,
          paymentMethod,
          idempotencyKey || null,
          initialStatus,
          paymentStatus,
          summary.subtotal,
          addonsTotal,
          quantityCharge,
          expressFee,
          summary.discountAmount,
          summary.taxAmount,
          summary.totalAmount,
          summary.currency,
          deliveryPreference,
          fullInstructionsParts.join('\n')
        );
      const orderId = Number(ordRes.lastInsertRowid);

      const insItem = db.prepare(
        `INSERT INTO order_items (
          order_id, item_type, ref_id, item_name, package_name, quantity, unit_price, customizations_json, price_breakdown_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const it of items) {
        insItem.run(
          orderId,
          it.itemType,
          it.refId,
          it.title,
          it.breakdown.packageName || (it.format ? it.format : null),
          it.quantity,
          it.breakdown.unitPrice,
          JSON.stringify(it.customizations || {}),
          JSON.stringify(it.breakdown)
        );
        if (it.itemType === 'custom_product') {
          db.prepare(
            `UPDATE products SET stock_quantity = MAX(0, COALESCE(stock_quantity, 25) - ?) WHERE id = ?`
          ).run(it.quantity, it.refId);
        }
        const customFileId = Number(it.customizations?.uploadedPhotoFileId || 0);
        if (Number.isInteger(customFileId) && customFileId > 0) {
          db.prepare(
            `UPDATE uploaded_files SET order_id = ?
             WHERE id = ? AND order_id IS NULL AND file_purpose = 'gift_personalization'`
          ).run(orderId, customFileId);
        }
      }

      db.prepare(
        `INSERT INTO order_status_history (order_id, previous_status, new_status, note, changed_by)
         VALUES (?, NULL, ?, ?, ?)`
      ).run(
        orderId,
        initialStatus,
        isCod
          ? `Multi-item checkout submitted (${items.length} item${items.length === 1 ? '' : 's'}) via Cash on Delivery.`
          : `Multi-item studio cart checkout submitted (${items.length} item${items.length === 1 ? '' : 's'}) and awaiting payment.`,
        billingName
      );

      writeOrderAuditLog({
        orderId,
        orderNumber,
        actorRole: 'customer',
        actorEmail: billingEmail,
        action: 'order_created',
        details: {
          orderType,
          itemCount: items.length,
          totalAmount: summary.totalAmount,
        },
      });

      if (summary.appliedCouponCode && summary.couponDiscountAmount > 0) {
        db.prepare(
          `UPDATE discounts_offers SET used_count = COALESCE(used_count, 0) + 1 WHERE UPPER(code) = ?`
        ).run(summary.appliedCouponCode);
      }

      db.prepare('DELETE FROM cart_items WHERE customer_id = ?').run(req.customerUser!.id);
      return orderId;
    });

    const orderId = tx();
    await notifyNewOrderPlaced(orderId).catch(() => {});

    const saved = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Record<
      string,
      unknown
    >;

    res.status(201).json({
      order: hydrateOrder(saved),
      razorpayConfigured,
    });
  });

  // Wishlist endpoints
  router.get('/customer/wishlist', requireCustomer, (req, res) => {
    res.json({ items: hydrateCustomerWishlist(req.customerUser!.id) });
  });

  router.post('/customer/wishlist', requireCustomer, (req, res) => {
    const itemType = String(req.body?.itemType || '');
    const refId = Number(req.body?.refId);
    if (!['service', 'custom_product', 'invitation'].includes(itemType) || !refId) {
      res.status(400).json({ error: 'Valid itemType and refId are required.' });
      return;
    }

    db.prepare(
      `INSERT OR IGNORE INTO wishlist_items (customer_id, item_type, ref_id) VALUES (?, ?, ?)`
    ).run(req.customerUser!.id, itemType, refId);

    res.status(201).json({ items: hydrateCustomerWishlist(req.customerUser!.id) });
  });

  router.delete('/customer/wishlist/:itemType/:refId', requireCustomer, (req, res) => {
    const itemType = String(req.params.itemType || '');
    const refId = Number(req.params.refId);
    db.prepare(
      `DELETE FROM wishlist_items WHERE customer_id = ? AND item_type = ? AND ref_id = ?`
    ).run(req.customerUser!.id, itemType, refId);
    res.json({ items: hydrateCustomerWishlist(req.customerUser!.id) });
  });

  // Reorder past order items into Cart
  router.post('/customer/orders/:orderNumber/reorder', requireCustomer, (req, res) => {
    const orderRow = db
      .prepare('SELECT * FROM orders WHERE order_number = ? AND customer_id = ?')
      .get(req.params.orderNumber, req.customerUser!.id) as Record<string, unknown> | undefined;
    if (!orderRow) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    const orderItems = db
      .prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC')
      .all(Number(orderRow.id)) as Array<Record<string, unknown>>;

    let addedCount = 0;
    let skippedCount = 0;

    for (const row of orderItems) {
      const itemType = String(row.item_type) as CartItemType;
      const refId = row.ref_id ? Number(row.ref_id) : 0;
      const customizations = safeJsonParse<Record<string, unknown>>(
        String(row.customizations_json || '{}'),
        {}
      );
      const breakdown = safeJsonParse<PriceBreakdown | null>(
        String(row.price_breakdown_json || 'null'),
        null
      );

      if (!refId || !['service', 'custom_product', 'invitation'].includes(itemType)) {
        skippedCount++;
        continue;
      }

      const candidate: CartItemInput = {
        itemType,
        refId,
        quantity: Number(row.quantity || 1),
        expressDelivery: Number(breakdown?.expressFee || 0) > 0,
        selectedAddonIds: Array.isArray(customizations.selectedAddonIds)
          ? (customizations.selectedAddonIds as string[])
          : [],
        customizations,
      };

      const hydrated = hydrateSingleCartInput(candidate);
      if (!hydrated) {
        skippedCount++;
        continue;
      }

      db.prepare(
        `INSERT INTO cart_items (
          customer_id, item_type, ref_id, package_id, format, quantity,
          selected_addons_json, extra_revisions, express_delivery, customizations_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        req.customerUser!.id,
        hydrated.itemType,
        hydrated.refId,
        hydrated.packageId ?? null,
        hydrated.format ?? null,
        hydrated.quantity,
        JSON.stringify(hydrated.selectedAddonIds || []),
        hydrated.extraRevisions || 0,
        hydrated.expressDelivery ? 1 : 0,
        JSON.stringify(hydrated.customizations || {})
      );
      addedCount++;
    }

    const cartState = loadCustomerHydratedCart(req.customerUser!.id);
    res.json({ addedCount, skippedCount, ...cartState });
  });

  // =========================================================================
  // 3. ADMIN MARKETPLACE CMS, TESTIMONIALS, INQUIRIES, SUBSCRIBERS
  // =========================================================================
  const adminRouter = express.Router();
  adminRouter.use(requireAdmin);

  adminRouter.put('/marketplace-settings', (req, res) => {
    const {
      announcementSettings,
      homepageSettings,
      aboutSettings,
      contactSettings,
      policiesSettings,
      storePaymentSettings,
    } = req.body || {};

    const saveKey = (key: string, val: unknown) => {
      db.prepare(
        `INSERT INTO site_settings (key, value_json, updated_at) VALUES (?, ?, datetime('now'))
         ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')`
      ).run(key, JSON.stringify(val));
    };

    const actor = req.adminUser!.email;
    if (announcementSettings && typeof announcementSettings === 'object') {
      saveKey('announcement_settings', announcementSettings);
      saveCmsRevision({
        entityType: 'site_setting',
        entityKey: 'announcement_settings',
        snapshot: announcementSettings,
        changeSummary: 'Updated site announcement banner settings',
        changedBy: actor,
      });
    }
    if (homepageSettings && typeof homepageSettings === 'object') {
      saveKey('homepage_settings', homepageSettings);
      saveCmsRevision({
        entityType: 'site_setting',
        entityKey: 'homepage_settings',
        snapshot: homepageSettings,
        changeSummary: 'Updated homepage sections & headline layout',
        changedBy: actor,
      });
    }
    if (aboutSettings && typeof aboutSettings === 'object') {
      saveKey('about_settings', aboutSettings);
      saveCmsRevision({
        entityType: 'site_setting',
        entityKey: 'about_settings',
        snapshot: aboutSettings,
        changeSummary: 'Updated studio About & Philosophy content',
        changedBy: actor,
      });
    }
    if (contactSettings && typeof contactSettings === 'object') {
      const cs = contactSettings as Record<string, unknown>;
      const latRaw = cs.lat;
      const lngRaw = cs.lng;
      const parsedLat =
        latRaw === null || latRaw === undefined || latRaw === '' ? null : Number(latRaw);
      const parsedLng =
        lngRaw === null || lngRaw === undefined || lngRaw === '' ? null : Number(lngRaw);
      const safeLat = parsedLat !== null && Number.isFinite(parsedLat) ? parsedLat : null;
      const safeLng = parsedLng !== null && Number.isFinite(parsedLng) ? parsedLng : null;
      const safeZoom = Math.min(20, Math.max(1, Number(cs.zoom || 14)));
      const normalizedContact = {
        ...cs,
        lat: safeLat,
        lng: safeLng,
        zoom: Number.isFinite(safeZoom) ? safeZoom : 14,
      };
      saveKey('contact_settings', normalizedContact);
      saveCmsRevision({
        entityType: 'site_setting',
        entityKey: 'contact_settings',
        snapshot: normalizedContact,
        changeSummary: 'Updated Contact & Store Location settings',
        changedBy: actor,
      });
    }
    if (policiesSettings && typeof policiesSettings === 'object') {
      saveKey('policies_settings', policiesSettings);
      saveCmsRevision({
        entityType: 'site_setting',
        entityKey: 'policies_settings',
        snapshot: policiesSettings,
        changeSummary: 'Updated Studio Legal Policies',
        changedBy: actor,
      });
    }
    if (storePaymentSettings && typeof storePaymentSettings === 'object') {
      const sp = storePaymentSettings as Record<string, unknown>;
      const normalizedPay = {
        codEnabled: Boolean(sp.codEnabled),
        codMaxAmount: Math.max(0, Number(sp.codMaxAmount ?? 25000)),
        freeShippingThreshold: Math.max(0, Number(sp.freeShippingThreshold ?? 499)),
        shippingFeeInr: Math.max(0, Number(sp.shippingFeeInr ?? 49)),
      };
      saveKey('store_payment_settings', normalizedPay);
      saveCmsRevision({
        entityType: 'site_setting',
        entityKey: 'store_payment_settings',
        snapshot: normalizedPay,
        changeSummary: 'Updated Gift Store Payment & COD settings',
        changedBy: actor,
      });
    }

    res.json({ ok: true });
  });

  // Testimonials CRUD
  adminRouter.get('/testimonials', (_req, res) => {
    res.json({
      testimonials: db
        .prepare('SELECT * FROM testimonials ORDER BY sort_order ASC, id DESC')
        .all(),
    });
  });

  adminRouter.post('/testimonials', (req, res) => {
    const b = req.body || {};
    const clientName = String(b.client_name || '').trim();
    const quote = String(b.quote || '').trim();
    if (!clientName || !quote) {
      res.status(400).json({ error: 'Client name and testimonial quote are required.' });
      return;
    }
    const info = db
      .prepare(
        `INSERT INTO testimonials (client_name, client_role, quote, project_type, is_approved, is_published, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        clientName,
        String(b.client_role || ''),
        quote,
        String(b.project_type || ''),
        b.is_approved === false || b.is_approved === 0 ? 0 : 1,
        b.is_published === false || b.is_published === 0 ? 0 : 1,
        Number(b.sort_order || 0)
      );
    res.status(201).json({
      testimonial: db.prepare('SELECT * FROM testimonials WHERE id = ?').get(info.lastInsertRowid),
    });
  });

  adminRouter.put('/testimonials/:id', (req, res) => {
    const id = Number(req.params.id);
    const b = req.body || {};
    const existing = db.prepare('SELECT * FROM testimonials WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Testimonial not found.' });
      return;
    }
    db.prepare(
      `UPDATE testimonials SET client_name = ?, client_role = ?, quote = ?, project_type = ?, is_approved = ?, is_published = ?, sort_order = ?
       WHERE id = ?`
    ).run(
      String(b.client_name ?? existing.client_name).trim(),
      String(b.client_role ?? existing.client_role),
      String(b.quote ?? existing.quote).trim(),
      String(b.project_type ?? existing.project_type),
      b.is_approved !== undefined ? (b.is_approved ? 1 : 0) : Number(existing.is_approved),
      b.is_published !== undefined ? (b.is_published ? 1 : 0) : Number(existing.is_published),
      Number(b.sort_order ?? existing.sort_order),
      id
    );
    res.json({ testimonial: db.prepare('SELECT * FROM testimonials WHERE id = ?').get(id) });
  });

  adminRouter.delete('/testimonials/:id', (req, res) => {
    db.prepare('DELETE FROM testimonials WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  });

  // Studio Gallery CRUD
  adminRouter.get('/studio-gallery', (_req, res) => {
    res.json({
      items: db.prepare('SELECT * FROM studio_gallery_items ORDER BY sort_order ASC, id DESC').all(),
    });
  });

  adminRouter.post('/studio-gallery', (req, res) => {
    const b = req.body || {};
    const title = String(b.title || '').trim();
    const imageUrl = String(b.image_url || '').trim();
    if (!title || !imageUrl) {
      res.status(400).json({ error: 'Title and image URL are required.' });
      return;
    }
    const info = db
      .prepare(
        `INSERT INTO studio_gallery_items (title, caption, image_url, is_published, sort_order)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(
        title,
        String(b.caption || ''),
        imageUrl,
        b.is_published === false || b.is_published === 0 ? 0 : 1,
        Number(b.sort_order || 0)
      );
    res.status(201).json({
      item: db.prepare('SELECT * FROM studio_gallery_items WHERE id = ?').get(info.lastInsertRowid),
    });
  });

  adminRouter.delete('/studio-gallery/:id', (req, res) => {
    db.prepare('DELETE FROM studio_gallery_items WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  });

  // Team Members CRUD
  adminRouter.get('/team-members', (_req, res) => {
    res.json({
      members: db.prepare('SELECT * FROM studio_team_members ORDER BY sort_order ASC, id ASC').all(),
    });
  });

  adminRouter.post('/team-members', (req, res) => {
    const b = req.body || {};
    const fullName = String(b.full_name || '').trim();
    const roleTitle = String(b.role_title || '').trim();
    if (!fullName || !roleTitle) {
      res.status(400).json({ error: 'Team member name and role title are required.' });
      return;
    }
    const info = db
      .prepare(
        `INSERT INTO studio_team_members (full_name, role_title, bio, photo_url, is_published, sort_order)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(
        fullName,
        roleTitle,
        String(b.bio || ''),
        b.photo_url ? String(b.photo_url) : null,
        b.is_published === false || b.is_published === 0 ? 0 : 1,
        Number(b.sort_order || 0)
      );
    res.status(201).json({
      member: db.prepare('SELECT * FROM studio_team_members WHERE id = ?').get(info.lastInsertRowid),
    });
  });

  adminRouter.delete('/team-members/:id', (req, res) => {
    db.prepare('DELETE FROM studio_team_members WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  });

  // Contact Inquiries Inbox
  adminRouter.get('/contact-inquiries', (_req, res) => {
    const inquiries = db
      .prepare(
        `SELECT ci.*, uf.original_name AS file_name
         FROM contact_inquiries ci
         LEFT JOIN uploaded_files uf ON uf.id = ci.file_id
         ORDER BY ci.id DESC`
      )
      .all();
    res.json({ inquiries });
  });

  adminRouter.patch('/contact-inquiries/:id', (req, res) => {
    const id = Number(req.params.id);
    const b = req.body || {};
    const existing = db.prepare('SELECT * FROM contact_inquiries WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Inquiry not found.' });
      return;
    }
    db.prepare(`UPDATE contact_inquiries SET status = ?, admin_notes = ? WHERE id = ?`).run(
      String(b.status ?? existing.status),
      String(b.admin_notes ?? existing.admin_notes),
      id
    );
    res.json({ inquiry: db.prepare('SELECT * FROM contact_inquiries WHERE id = ?').get(id) });
  });

  adminRouter.delete('/contact-inquiries/:id', (req, res) => {
    db.prepare('DELETE FROM contact_inquiries WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  });

  // Newsletter Subscribers
  adminRouter.get('/newsletter-subscribers', (_req, res) => {
    res.json({
      subscribers: db.prepare('SELECT * FROM newsletter_subscribers ORDER BY id DESC').all(),
    });
  });

  adminRouter.delete('/newsletter-subscribers/:id', (req, res) => {
    db.prepare('DELETE FROM newsletter_subscribers WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  });

  router.use('/admin', adminRouter);
}
