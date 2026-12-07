import crypto from 'crypto';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import {
  calculateInvitationPrice,
  calculateProductPrice,
  calculateServicePrice,
} from '../shared/pricing.ts';
import {
  ORDER_STATUSES,
  type CustomProduct,
  type DiscountOffer,
  type InvitationFormatKey,
  type OrderStatus,
  type PricingPackage,
  type ProductOption,
  type Service,
} from '../shared/types.ts';
import { registerCmsAndBackupRoutes, saveCmsRevision } from './cmsBackupRoutes.ts';
import { mapInvitationRow, registerUpgradeRoutes } from './extraRoutes.ts';
import { registerMarketplaceRoutes } from './marketplaceRoutes.ts';
import { registerPromptRoutes } from './promptRoutes.ts';
import { getRazorpayConfigStatus, initiateRazorpayRefund } from './razorpay.ts';
import {
  ADMIN_COOKIE_NAME,
  ADMIN_TRUSTED_DEVICE_COOKIE,
  CUSTOMER_COOKIE_NAME,
  clearSessionCookie,
  createAdminSession,
  createCustomerSession,
  createTrustedDevice,
  extractAdminToken,
  generateSixDigitOtp,
  getClientIp,
  hasRecognizedAdminDevice,
  hashOtp,
  hashPassword,
  parseCookies,
  recordSecurityAuditEvent,
  requireAdmin,
  requireCustomer,
  resolveAdminSession,
  resolveCustomerSession,
  revokeSessionByToken,
  setSessionCookie,
  timingSafeStringEqual,
  verifyCsrfOnMutation,
  verifyOtpHash,
  verifyPassword,
  verifyTrustedDevice,
} from './auth.ts';
import { db, getConfiguredEnvAdminEmails, syncAdminFromEnv } from './db.ts';
import {
  buildAdminLoginAlertEmailTemplate,
  buildAdminOtpEmailTemplate,
  buildAdminPasswordChangedEmailTemplate,
  cleanEnvValue,
  getEmailConfigStatus,
  isValidEmailAddress,
  resendEmailLogEntry,
  sendTransactionalEmail,
} from './email.ts';
import {
  notifyCustomerCustomUpdate,
  notifyCustomerInfoSubmitted,
  notifyCustomerRegistered,
  notifyFinalDelivery,
  notifyNewOrderPlaced,
  notifyOrderStatusLifecycle,
  notifyRefundCompleted,
  notifyRefundInitiated,
  notifyRevisionRequested,
  writeOrderAuditLog,
} from './orderNotifications.ts';
import {
  privateUpload,
  publicImageUpload,
  resolveSafeStoragePath,
  sanitizeDownloadFilename,
  verifyMagicBytes,
} from './uploads.ts';

function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function mapServiceRow(row: Record<string, unknown>, includePackages = true): Service {
  const id = Number(row.id);
  let packages: PricingPackage[] = [];
  if (includePackages) {
    const pkgRows = db
      .prepare('SELECT * FROM pricing_packages WHERE service_id = ? ORDER BY sort_order ASC, id ASC')
      .all(id) as Array<Record<string, unknown>>;
    packages = pkgRows.map((p) => ({
      id: Number(p.id),
      service_id: Number(p.service_id),
      name: String(p.name),
      description: String(p.description || ''),
      price: Number(p.price),
      delivery_days: Number(p.delivery_days),
      revisions_count: Number(p.revisions_count),
      features: safeJsonParse<string[]>(String(p.features_json || '[]'), []),
      is_popular: Number(p.is_popular),
      sort_order: Number(p.sort_order),
    }));
  }

  return {
    id,
    category_id: Number(row.category_id),
    category_name: row.category_name ? String(row.category_name) : undefined,
    category_slug: row.category_slug ? String(row.category_slug) : undefined,
    name: String(row.name),
    slug: String(row.slug),
    short_description: String(row.short_description || ''),
    full_description: String(row.full_description || ''),
    pricing_mode: String(row.pricing_mode) as Service['pricing_mode'],
    base_price: row.base_price !== null && row.base_price !== undefined ? Number(row.base_price) : null,
    min_quantity: Number(row.min_quantity || 1),
    unit_label: String(row.unit_label || 'project'),
    currency: String(row.currency || 'USD'),
    delivery_days_min:
      row.delivery_days_min !== null && row.delivery_days_min !== undefined
        ? Number(row.delivery_days_min)
        : null,
    delivery_days_max:
      row.delivery_days_max !== null && row.delivery_days_max !== undefined
        ? Number(row.delivery_days_max)
        : null,
    revision_policy: String(row.revision_policy || ''),
    deliverables: safeJsonParse<string[]>(String(row.deliverables_json || '[]'), []),
    addons: safeJsonParse(String(row.addons_json || '[]'), []),
    quantity_tiers: safeJsonParse(String(row.quantity_tiers_json || '[]'), []),
    express_delivery_available: Number(row.express_delivery_available || 0),
    express_delivery_fee: Number(row.express_delivery_fee || 0),
    tax_rate: Number(row.tax_rate || 0),
    discount_percent: Number(row.discount_percent || 0),
    promo_label: row.promo_label ? String(row.promo_label) : null,
    promo_start_at: row.promo_start_at ? String(row.promo_start_at) : null,
    promo_end_at: row.promo_end_at ? String(row.promo_end_at) : null,
    preview_image: row.preview_image ? String(row.preview_image) : null,
    is_featured: Number(row.is_featured || 0),
    sort_order: Number(row.sort_order || 0),
    is_published: Number(row.is_published),
    is_available: Number(row.is_available),
    packages,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

export function mapProductRow(row: Record<string, unknown>, includeOptions = true): CustomProduct {
  const id = Number(row.id);
  let options: ProductOption[] = [];
  if (includeOptions) {
    const optRows = db
      .prepare('SELECT * FROM product_options WHERE product_id = ? ORDER BY sort_order ASC, id ASC')
      .all(id) as Array<Record<string, unknown>>;
    options = optRows.map((o) => ({
      id: Number(o.id),
      product_id: Number(o.product_id),
      option_key: String(o.option_key),
      option_label: String(o.option_label),
      option_type: String(o.option_type) as ProductOption['option_type'],
      is_required: Number(o.is_required),
      choices: safeJsonParse(String(o.choices_json || '[]'), []),
      default_value: String(o.default_value || ''),
      sort_order: Number(o.sort_order),
    }));
  }

  return {
    id,
    category_id: Number(row.category_id),
    category_name: row.category_name ? String(row.category_name) : undefined,
    category_slug: row.category_slug ? String(row.category_slug) : undefined,
    store_section: String(row.store_section || 'studio') as 'studio' | 'gift_store',
    currency: String(row.currency || 'USD'),
    name: String(row.name),
    slug: String(row.slug),
    description: String(row.description || ''),
    image_url: row.image_url ? String(row.image_url) : null,
    gallery_images: safeJsonParse<string[]>(String(row.gallery_images_json || '[]'), []),
    pricing_mode: String(row.pricing_mode) as CustomProduct['pricing_mode'],
    base_price: row.base_price !== null && row.base_price !== undefined ? Number(row.base_price) : null,
    original_price:
      row.original_price !== null && row.original_price !== undefined
        ? Number(row.original_price)
        : null,
    min_quantity: Number(row.min_quantity || 1),
    stock_quantity:
      row.stock_quantity !== null && row.stock_quantity !== undefined
        ? Number(row.stock_quantity)
        : 25,
    delivery_days:
      row.delivery_days !== null && row.delivery_days !== undefined ? Number(row.delivery_days) : null,
    tax_rate: Number(row.tax_rate || 0),
    discount_percent: Number(row.discount_percent || 0),
    express_delivery_available: Number(row.express_delivery_available || 0),
    express_delivery_fee: Number(row.express_delivery_fee || 0),
    rating_avg: Number(row.rating_avg || 0),
    review_count: Number(row.review_count || 0),
    is_featured: Number(row.is_featured || 0),
    is_bestseller: Number(row.is_bestseller || 0),
    is_trending: Number(row.is_trending || 0),
    is_new_arrival: Number(row.is_new_arrival || 0),
    is_special_offer: Number(row.is_special_offer || 0),
    allow_photo_upload: Number(row.allow_photo_upload || 0),
    allow_custom_text: Number(row.allow_custom_text || 0),
    sizes: safeJsonParse<string[]>(String(row.sizes_json || '[]'), []),
    colors: safeJsonParse<string[]>(String(row.colors_json || '[]'), []),
    is_published: Number(row.is_published),
    is_available: Number(row.is_available),
    options,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

function signPersonalizationMediaToken(fileId: number): string {
  const secret = process.env.SESSION_SECRET || 'bookcraft-personalization-media-key';
  return crypto.createHmac('sha256', secret).update(`gift_personalization:${fileId}`).digest('hex').slice(0, 32);
}

function recomputeProductRatingStats(productId: number): { rating_avg: number; review_count: number } {
  const agg = db
    .prepare(
      `SELECT COUNT(*) AS cnt, COALESCE(AVG(rating), 0) AS avg_rating
       FROM product_reviews WHERE product_id = ? AND is_published = 1`
    )
    .get(productId) as { cnt: number; avg_rating: number };
  const reviewCount = Number(agg?.cnt || 0);
  const ratingAvg = reviewCount > 0 ? Math.round(Number(agg.avg_rating || 0) * 10) / 10 : 0;
  db.prepare(`UPDATE products SET rating_avg = ?, review_count = ? WHERE id = ?`).run(
    ratingAvg,
    reviewCount,
    productId
  );
  return { rating_avg: ratingAvg, review_count: reviewCount };
}

export function hydrateOrder(orderRow: Record<string, unknown>, includeAdminDetails = false) {
  const id = Number(orderRow.id);
  const items = (
    db.prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC').all(id) as Array<
      Record<string, unknown>
    >
  ).map((it) => ({
    id: Number(it.id),
    order_id: Number(it.order_id),
    item_type: String(it.item_type),
    ref_id: it.ref_id !== null ? Number(it.ref_id) : null,
    item_name: String(it.item_name),
    package_name: it.package_name ? String(it.package_name) : null,
    quantity: Number(it.quantity),
    unit_price: Number(it.unit_price),
    customizations: safeJsonParse(String(it.customizations_json || '{}'), {}),
    price_breakdown: safeJsonParse(String(it.price_breakdown_json || 'null'), null),
  }));

  const history = db
    .prepare('SELECT * FROM order_status_history WHERE order_id = ? ORDER BY id ASC')
    .all(id);

  const files = db
    .prepare(
      `SELECT id, order_id, uploader_role, file_purpose, original_name, mime_type, size_bytes, is_public, created_at
       FROM uploaded_files WHERE order_id = ? ORDER BY id ASC`
    )
    .all(id);

  const payments = db
    .prepare(
      `SELECT id, order_id, gateway, mode, razorpay_order_id, razorpay_payment_id, amount, currency,
              status, method, refund_status, error_reason, created_at, updated_at
       FROM payments WHERE order_id = ? ORDER BY id DESC`
    )
    .all(id);

  const quoteRow = db.prepare('SELECT * FROM quotations WHERE order_id = ?').get(id) as
    | Record<string, unknown>
    | undefined;
  const quotation = quoteRow
    ? {
        id: Number(quoteRow.id),
        order_id: Number(quoteRow.order_id),
        quoted_amount: Number(quoteRow.quoted_amount),
        currency: String(quoteRow.currency || 'USD'),
        breakdown: safeJsonParse(String(quoteRow.breakdown_json || '{}'), {}),
        valid_until: quoteRow.valid_until ? String(quoteRow.valid_until) : null,
        notes: String(quoteRow.notes || ''),
        status: String(quoteRow.status),
        created_at: String(quoteRow.created_at),
        updated_at: String(quoteRow.updated_at),
      }
    : null;

  let auditLogs: Array<Record<string, unknown>> | undefined;
  let emailLogs: Array<Record<string, unknown>> | undefined;
  if (includeAdminDetails) {
    auditLogs = (
      db
        .prepare('SELECT * FROM order_audit_logs WHERE order_id = ? ORDER BY id DESC')
        .all(id) as Array<Record<string, unknown>>
    ).map((a) => ({
      id: Number(a.id),
      order_id: a.order_id !== null ? Number(a.order_id) : null,
      order_number: a.order_number ? String(a.order_number) : null,
      actor_role: String(a.actor_role),
      actor_email: String(a.actor_email || ''),
      action: String(a.action),
      details: safeJsonParse(String(a.details_json || '{}'), {}),
      created_at: String(a.created_at),
    }));

    emailLogs = db
      .prepare(
        `SELECT id, order_id, order_number, recipient_email, recipient_role, subject, purpose, event_key,
                provider, status, provider_message_id, error_message, retry_count, last_retry_at, created_at
         FROM email_delivery_logs WHERE order_id = ? ORDER BY id DESC`
      )
      .all(id) as Array<Record<string, unknown>>;
  }

  return {
    ...orderRow,
    items,
    history,
    files,
    payments,
    quotation,
    ...(auditLogs !== undefined ? { auditLogs } : {}),
    ...(emailLogs !== undefined ? { emailLogs } : {}),
  };
}

export function generateUniqueOrderNumber(): string {
  const year = new Date().getFullYear();
  for (let i = 0; i < 8; i++) {
    const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
    const candidate = `BCS-${year}-${suffix}`;
    const exists = db.prepare('SELECT id FROM orders WHERE order_number = ?').get(candidate);
    if (!exists) return candidate;
  }
  return `BCS-${year}-${Date.now().toString(36).toUpperCase()}`;
}

export function createApiRouter(): express.Router {
  const router = express.Router();
  router.use(verifyCsrfOnMutation);

  // =========================================================================
  // 1. PUBLIC SITE SETTINGS & CATALOG
  // =========================================================================
  router.get('/site-settings', (_req, res) => {
    const contentRow = db.prepare(`SELECT value_json FROM site_settings WHERE key = 'site_content'`).get() as
      | { value_json: string }
      | undefined;
    const seoRow = db.prepare(`SELECT value_json FROM site_settings WHERE key = 'seo'`).get() as
      | { value_json: string }
      | undefined;
    const wsRow = db
      .prepare(`SELECT value_json FROM site_settings WHERE key = 'whatsapp_settings'`)
      .get() as { value_json: string } | undefined;
    const themeRow = db
      .prepare(`SELECT value_json FROM site_settings WHERE key = 'theme_settings'`)
      .get() as { value_json: string } | undefined;

    res.json({
      siteContent: safeJsonParse(contentRow?.value_json, {}),
      seo: safeJsonParse(seoRow?.value_json, {}),
      whatsappSettings: safeJsonParse(wsRow?.value_json, {}),
      themeSettings: safeJsonParse(themeRow?.value_json, {
        defaultTheme: 'dark',
        allowUserToggle: true,
      }),
    });
  });

  router.get('/service-categories', (_req, res) => {
    const rows = db
      .prepare('SELECT * FROM service_categories WHERE is_active = 1 ORDER BY display_order ASC, id ASC')
      .all();
    res.json({ categories: rows });
  });

  router.get('/services', (req, res) => {
    const categorySlug = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    let sql = `
      SELECT s.*, sc.name AS category_name, sc.slug AS category_slug
      FROM services s
      JOIN service_categories sc ON sc.id = s.category_id
      WHERE s.is_published = 1 AND sc.is_active = 1
    `;
    const params: unknown[] = [];
    if (categorySlug && categorySlug !== 'all') {
      sql += ` AND sc.slug = ?`;
      params.push(categorySlug);
    }
    sql += ` ORDER BY sc.display_order ASC, s.id ASC`;
    const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
    res.json({ services: rows.map((r) => mapServiceRow(r, true)) });
  });

  router.get('/services/:slug', (req, res) => {
    const row = db
      .prepare(
        `SELECT s.*, sc.name AS category_name, sc.slug AS category_slug
         FROM services s
         JOIN service_categories sc ON sc.id = s.category_id
         WHERE s.slug = ? AND s.is_published = 1 AND sc.is_active = 1`
      )
      .get(req.params.slug) as Record<string, unknown> | undefined;

    if (!row) {
      res.status(404).json({ error: 'Service not found.' });
      return;
    }
    const service = mapServiceRow(row, true);
    const portfolio = db
      .prepare(
        `SELECT * FROM portfolio_items
         WHERE is_published = 1 AND (service_id = ? OR category = ?)
         ORDER BY id DESC LIMIT 4`
      )
      .all(service.id, service.category_name || '');

    res.json({ service, portfolio });
  });

  router.get('/product-categories', (req, res) => {
    const storeSection = typeof req.query.store === 'string' ? req.query.store.trim() : '';
    let sql = 'SELECT * FROM product_categories WHERE is_active = 1';
    const params: unknown[] = [];
    if (storeSection === 'gift_store' || storeSection === 'studio') {
      sql += ' AND store_section = ?';
      params.push(storeSection);
    }
    sql += ' ORDER BY display_order ASC, id ASC';
    const rows = db.prepare(sql).all(...params);
    res.json({ categories: rows });
  });

  router.get('/products', (req, res) => {
    const categorySlug = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const storeSection = typeof req.query.store === 'string' ? req.query.store.trim() : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    let sql = `
      SELECT p.*, pc.name AS category_name, pc.slug AS category_slug
      FROM products p
      JOIN product_categories pc ON pc.id = p.category_id
      WHERE p.is_published = 1 AND pc.is_active = 1
    `;
    const params: unknown[] = [];
    if (storeSection === 'gift_store' || storeSection === 'studio') {
      sql += ` AND p.store_section = ?`;
      params.push(storeSection);
    }
    if (categorySlug && categorySlug !== 'all') {
      sql += ` AND pc.slug = ?`;
      params.push(categorySlug);
    }
    if (q) {
      const like = `%${q}%`;
      sql += ` AND (p.name LIKE ? OR p.description LIKE ? OR pc.name LIKE ?)`;
      params.push(like, like, like);
    }
    sql += ` ORDER BY pc.display_order ASC, p.id ASC`;
    const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
    res.json({ products: rows.map((r) => mapProductRow(r, true)) });
  });

  router.get('/products/:slug', (req, res) => {
    const row = db
      .prepare(
        `SELECT p.*, pc.name AS category_name, pc.slug AS category_slug
         FROM products p
         JOIN product_categories pc ON pc.id = p.category_id
         WHERE p.slug = ? AND p.is_published = 1 AND pc.is_active = 1`
      )
      .get(req.params.slug) as Record<string, unknown> | undefined;

    if (!row) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const product = mapProductRow(row, true);
    const reviews = db
      .prepare(
        `SELECT id, product_id, customer_name, rating, title, comment, is_verified_purchase, is_published, created_at
         FROM product_reviews WHERE product_id = ? AND is_published = 1 ORDER BY id DESC LIMIT 50`
      )
      .all(product.id);
    const relatedRows = db
      .prepare(
        `SELECT p.*, pc.name AS category_name, pc.slug AS category_slug
         FROM products p
         JOIN product_categories pc ON pc.id = p.category_id
         WHERE p.is_published = 1 AND pc.is_active = 1 AND p.id != ? AND p.store_section = ?
         ORDER BY CASE WHEN p.category_id = ? THEN 0 ELSE 1 END, p.is_bestseller DESC, p.id ASC
         LIMIT 4`
      )
      .all(product.id, product.store_section || 'studio', product.category_id) as Array<
      Record<string, unknown>
    >;
    res.json({
      product,
      reviews,
      relatedProducts: relatedRows.map((r) => mapProductRow(r, false)),
    });
  });

  router.get('/products/:slug/reviews', (req, res) => {
    const prod = db.prepare('SELECT id FROM products WHERE slug = ? AND is_published = 1').get(req.params.slug) as
      | { id: number }
      | undefined;
    if (!prod) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const reviews = db
      .prepare(
        `SELECT id, product_id, customer_name, rating, title, comment, is_verified_purchase, is_published, created_at
         FROM product_reviews WHERE product_id = ? AND is_published = 1 ORDER BY id DESC LIMIT 50`
      )
      .all(prod.id);
    res.json({ reviews });
  });

  router.post('/products/:slug/reviews', (req, res) => {
    const prod = db.prepare('SELECT id, name FROM products WHERE slug = ? AND is_published = 1').get(req.params.slug) as
      | { id: number; name: string }
      | undefined;
    if (!prod) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const customer = resolveCustomerSession(req);
    const customerName = String(req.body?.customerName || customer?.full_name || '').trim().slice(0, 80);
    const customerEmail = String(req.body?.customerEmail || customer?.email || '')
      .trim()
      .toLowerCase()
      .slice(0, 120);
    const rating = Math.round(Number(req.body?.rating || 0));
    const title = String(req.body?.title || '').trim().slice(0, 120);
    const comment = String(req.body?.comment || '').trim().slice(0, 1000);

    if (!customerName || rating < 1 || rating > 5 || comment.length < 3) {
      res.status(400).json({
        error: 'Your name, a rating from 1 to 5 stars, and a review comment are required.',
      });
      return;
    }

    let isVerified = 0;
    if (customer || customerEmail) {
      const match = db
        .prepare(
          `SELECT o.id FROM orders o
           JOIN order_items oi ON oi.order_id = o.id
           WHERE (o.customer_id = ? OR LOWER(o.customer_email) = ?)
             AND oi.item_type = 'custom_product' AND oi.ref_id = ?
             AND o.status NOT IN ('Cancelled', 'Payment Failed')
           LIMIT 1`
        )
        .get(customer?.id ?? -1, customerEmail || '', prod.id);
      if (match) isVerified = 1;
    }

    const info = db
      .prepare(
        `INSERT INTO product_reviews (product_id, customer_id, customer_name, customer_email, rating, title, comment, is_verified_purchase, is_published)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`
      )
      .run(prod.id, customer?.id ?? null, customerName, customerEmail, rating, title, comment, isVerified);

    const stats = recomputeProductRatingStats(prod.id);
    const review = db
      .prepare(
        `SELECT id, product_id, customer_name, rating, title, comment, is_verified_purchase, is_published, created_at
         FROM product_reviews WHERE id = ?`
      )
      .get(info.lastInsertRowid);
    res.status(201).json({ review, ...stats });
  });

  router.get('/gift-store/reviews', (_req, res) => {
    const reviews = db
      .prepare(
        `SELECT pr.id, pr.product_id, p.name AS product_name, p.slug AS product_slug,
                pr.customer_name, pr.rating, pr.title, pr.comment, pr.is_verified_purchase, pr.is_published, pr.created_at
         FROM product_reviews pr
         JOIN products p ON p.id = pr.product_id
         WHERE pr.is_published = 1 AND p.is_published = 1 AND p.store_section = 'gift_store'
         ORDER BY pr.id DESC LIMIT 12`
      )
      .all();
    res.json({ reviews });
  });

  router.post('/uploads/personalization', (req, res) => {
    privateUpload.single('photo')(req, res, (uploadErr) => {
      if (uploadErr) {
        res.status(400).json({ error: uploadErr.message || 'Photo upload failed.' });
        return;
      }
      const f = req.file;
      if (!f) {
        res.status(400).json({ error: 'Please select a PNG, JPG, or WEBP photo to upload.' });
        return;
      }
      const cleanup = () => {
        try {
          if (fs.existsSync(f.path)) fs.unlinkSync(f.path);
        } catch {
          // ignore
        }
      };
      const ext = path.extname(f.originalname || '').toLowerCase();
      if (!['.png', '.jpg', '.jpeg', '.webp'].includes(ext) || !verifyMagicBytes(f.path, f.originalname)) {
        cleanup();
        res.status(400).json({ error: 'Only valid PNG, JPG, or WEBP image files are accepted.' });
        return;
      }
      const info = db
        .prepare(
          `INSERT INTO uploaded_files (order_id, uploader_role, file_purpose, original_name, stored_name, mime_type, size_bytes, is_public)
           VALUES (NULL, 'customer', 'gift_personalization', ?, ?, ?, ?, 0)`
        )
        .run(f.originalname, path.basename(f.path), f.mimetype, f.size);
      const fileId = Number(info.lastInsertRowid);
      const sig = signPersonalizationMediaToken(fileId);
      res.status(201).json({
        fileId,
        originalName: f.originalname,
        previewUrl: `/api/personalization-media/${fileId}?sig=${sig}`,
      });
    });
  });

  router.get('/personalization-media/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).end();
      return;
    }
    const sig = typeof req.query.sig === 'string' ? req.query.sig.trim() : '';
    const expectedSig = signPersonalizationMediaToken(id);
    const admin = resolveAdminSession(req);
    if (!admin && (!sig || !timingSafeStringEqual(sig, expectedSig))) {
      res.status(403).end();
      return;
    }
    const fileRow = db
      .prepare(`SELECT stored_name, mime_type FROM uploaded_files WHERE id = ? AND file_purpose = 'gift_personalization'`)
      .get(id) as { stored_name: string; mime_type: string } | undefined;
    if (!fileRow) {
      res.status(404).end();
      return;
    }
    const safePath = resolveSafeStoragePath(false, fileRow.stored_name);
    if (!safePath || !fs.existsSync(safePath)) {
      res.status(404).end();
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Type', fileRow.mime_type);
    res.sendFile(safePath);
  });

  router.get('/portfolio', (req, res) => {
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    let sql = `
      SELECT pi.*, s.name AS service_name
      FROM portfolio_items pi
      LEFT JOIN services s ON s.id = pi.service_id
      WHERE pi.is_published = 1
    `;
    const params: unknown[] = [];
    if (category && category !== 'All') {
      sql += ` AND pi.category = ?`;
      params.push(category);
    }
    sql += ` ORDER BY pi.id DESC`;
    const items = db.prepare(sql).all(...params);
    res.json({ items });
  });

  router.post('/discounts/validate', (req, res) => {
    const code = String(req.body?.code || '').trim().toUpperCase();
    const target = String(req.body?.target || 'all');
    if (!code) {
      res.status(400).json({ error: 'Please enter a promo code.' });
      return;
    }
    const row = db
      .prepare('SELECT * FROM discounts_offers WHERE UPPER(code) = ? AND is_active = 1')
      .get(code) as DiscountOffer | undefined;
    if (!row) {
      res.status(404).json({ error: 'Promo code is invalid or inactive.' });
      return;
    }
    if (row.applies_to !== 'all' && row.applies_to !== target) {
      res.status(400).json({ error: `Code ${row.code} applies only to ${row.applies_to}.` });
      return;
    }
    const now = new Date();
    if (row.start_at && new Date(row.start_at) > now) {
      res.status(400).json({ error: 'This promotion has not started yet.' });
      return;
    }
    if (row.end_at && new Date(row.end_at) < now) {
      res.status(400).json({ error: 'This promotion has expired.' });
      return;
    }
    if (row.usage_limit !== null && row.usage_limit !== undefined && Number(row.used_count || 0) >= Number(row.usage_limit)) {
      res.status(400).json({ error: 'This promo code has reached its maximum usage limit.' });
      return;
    }
    res.json({ discount: row });
  });

  router.get('/public-media/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).end();
      return;
    }
    const fileRow = db
      .prepare('SELECT * FROM uploaded_files WHERE id = ? AND is_public = 1')
      .get(id) as { stored_name: string; mime_type: string } | undefined;
    if (!fileRow) {
      res.status(404).end();
      return;
    }
    const safePath = resolveSafeStoragePath(true, fileRow.stored_name);
    if (!safePath || !fs.existsSync(safePath)) {
      res.status(404).end();
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Type', fileRow.mime_type);
    res.sendFile(safePath);
  });

  // =========================================================================
  // 2. CUSTOMER AUTH & SELF-SERVICE ORDER WORKFLOWS
  // =========================================================================
  router.get('/customer/me', (req, res) => {
    const customer = resolveCustomerSession(req);
    res.json({ customer });
  });

  router.post('/customer/register', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const fullName = String(req.body?.fullName || '').trim();
    const phone = String(req.body?.phone || '').trim();
    const companyOrPenName = String(req.body?.companyOrPenName || '').trim();
    const password = String(req.body?.password || '');

    if (!email || !email.includes('@') || !fullName || password.length < 8) {
      res.status(400).json({
        error: 'Valid email, full name, and a password of at least 8 characters are required.',
      });
      return;
    }

    const existing = db.prepare('SELECT id FROM customers WHERE LOWER(email) = ?').get(email);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
      return;
    }

    const passwordHash = hashPassword(password);
    const result = db
      .prepare(
        `INSERT INTO customers (email, full_name, phone, company_or_pen_name, password_hash)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(email, fullName, phone, companyOrPenName, passwordHash);

    const customerId = Number(result.lastInsertRowid);
    const token = createCustomerSession(customerId);
    setSessionCookie(req, res, CUSTOMER_COOKIE_NAME, token, 7 * 24 * 60 * 60);

    void notifyCustomerRegistered({ customerId, fullName, email, phone }).catch(() => {});

    res.status(201).json({
      customer: {
        id: customerId,
        email,
        full_name: fullName,
        phone,
        company_or_pen_name: companyOrPenName,
      },
    });
  });

  router.post('/customer/login', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const row = db
      .prepare('SELECT * FROM customers WHERE LOWER(email) = ?')
      .get(email) as
      | {
          id: number;
          email: string;
          full_name: string;
          phone: string;
          company_or_pen_name: string;
          password_hash: string;
        }
      | undefined;

    if (!row || !verifyPassword(password, row.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const token = createCustomerSession(row.id);
    setSessionCookie(req, res, CUSTOMER_COOKIE_NAME, token, 7 * 24 * 60 * 60);

    res.json({
      customer: {
        id: row.id,
        email: row.email,
        full_name: row.full_name,
        phone: row.phone,
        company_or_pen_name: row.company_or_pen_name,
      },
    });
  });

  router.post('/customer/logout', (req, res) => {
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[CUSTOMER_COOKIE_NAME];
    if (token) revokeSessionByToken(token, 'customer');
    clearSessionCookie(req, res, CUSTOMER_COOKIE_NAME);
    res.json({ ok: true });
  });

  // Order Submission (multipart with reference files OR JSON)
  router.post('/orders', (req, res) => {
    privateUpload.array('files', 6)(req, res, async (uploadErr) => {
      if (uploadErr) {
        res.status(400).json({ error: uploadErr.message || 'File upload failed.' });
        return;
      }

      const uploadedFiles = (req.files as Express.Multer.File[]) || [];
      const cleanupUploaded = () => {
        for (const f of uploadedFiles) {
          try {
            if (fs.existsSync(f.path)) fs.unlinkSync(f.path);
          } catch {
            // ignore cleanup error
          }
        }
      };

      try {
        // Validate magic bytes on every uploaded file before touching DB
        for (const f of uploadedFiles) {
          if (!verifyMagicBytes(f.path, f.originalname)) {
            cleanupUploaded();
            res.status(400).json({
              error: `Uploaded file "${f.originalname}" failed content validation.`,
            });
            return;
          }
        }

        const body =
          typeof req.body?.payload === 'string'
            ? safeJsonParse<Record<string, unknown>>(req.body.payload, {})
            : (req.body as Record<string, unknown>);

        const idempotencyKey = String(body.idempotencyKey || '').trim().slice(0, 120);

        // Authenticate customer or create new customer account inline if not already registered
        let customer = resolveCustomerSession(req);
        if (idempotencyKey) {
          const existingOrder = db
            .prepare('SELECT * FROM orders WHERE idempotency_key = ?')
            .get(idempotencyKey) as Record<string, unknown> | undefined;
          if (existingOrder) {
            cleanupUploaded();
            if (customer && Number(existingOrder.customer_id) !== customer.id) {
              res.status(409).json({ error: 'Duplicate order reference.' });
              return;
            }
            res.status(200).json({
              order: hydrateOrder(existingOrder),
              customer,
              duplicate: true,
            });
            return;
          }
        }

        let createdNewCustomer = false;
        if (!customer) {
          const email = String(body.customerEmail || '').trim().toLowerCase();
          const fullName = String(body.customerName || '').trim();
          const phone = String(body.customerPhone || '').trim();
          const password = String(body.customerPassword || '');
          const penName = String(body.companyOrPenName || '').trim();

          if (!email || !email.includes('@') || !fullName || password.length < 8) {
            cleanupUploaded();
            res.status(401).json({
              error:
                'Please sign in, or provide your name, email, and an account password (8+ chars) to track your order securely.',
            });
            return;
          }

          const existingCust = db
            .prepare('SELECT id FROM customers WHERE LOWER(email) = ?')
            .get(email);
          if (existingCust) {
            cleanupUploaded();
            res.status(409).json({
              error:
                'An account with this email already exists. Please sign in before submitting your order.',
            });
            return;
          }

          const pwdHash = hashPassword(password);
          const custInsert = db
            .prepare(
              `INSERT INTO customers (email, full_name, phone, company_or_pen_name, password_hash)
               VALUES (?, ?, ?, ?, ?)`
            )
            .run(email, fullName, phone, penName, pwdHash);
          const newCustId = Number(custInsert.lastInsertRowid);
          const token = createCustomerSession(newCustId);
          setSessionCookie(req, res, CUSTOMER_COOKIE_NAME, token, 7 * 24 * 60 * 60);
          customer = {
            id: newCustId,
            email,
            full_name: fullName,
            phone,
            company_or_pen_name: penName,
          };
          createdNewCustomer = true;
        }
        if (createdNewCustomer && customer) {
          void notifyCustomerRegistered({
            customerId: customer.id,
            fullName: customer.full_name,
            email: customer.email,
            phone: customer.phone,
          }).catch(() => {});
        }

        const orderKind = String(body.orderKind || '');
        const refId = Number(body.refId);
        const quantity = Math.max(1, Math.floor(Number(body.quantity || 1)));
        const expressDelivery = Boolean(body.expressDelivery);
        const couponCode = String(body.couponCode || '').trim().toUpperCase();
        const deliveryPreference = String(body.deliveryPreference || 'Standard').trim() || 'Standard';
        const instructions = String(body.instructions || '').trim();
        const customizations =
          body.customizations && typeof body.customizations === 'object'
            ? (body.customizations as Record<string, unknown>)
            : {};

        let coupon: DiscountOffer | null = null;
        if (couponCode) {
          coupon =
            (db
              .prepare('SELECT * FROM discounts_offers WHERE UPPER(code) = ? AND is_active = 1')
              .get(couponCode) as DiscountOffer | undefined) || null;
        }

        let orderType: 'service' | 'custom_product' | 'invitation' | 'quotation' = 'service';
        let itemType: 'service' | 'custom_product' | 'invitation' | 'quotation' = 'service';
        let itemName = '';
        let packageName: string | null = null;
        let breakdown;

        if (orderKind === 'service') {
          const row = db
            .prepare(
              `SELECT s.*, sc.name AS category_name, sc.slug AS category_slug
               FROM services s
               JOIN service_categories sc ON sc.id = s.category_id
               WHERE s.id = ? AND s.is_published = 1 AND s.is_available = 1`
            )
            .get(refId) as Record<string, unknown> | undefined;

          if (!row) {
            cleanupUploaded();
            res.status(404).json({ error: 'Selected service is unavailable.' });
            return;
          }
          const service = mapServiceRow(row, true);
          if (quantity < service.min_quantity) {
            cleanupUploaded();
            res.status(400).json({
              error: `Minimum quantity for ${service.name} is ${service.min_quantity}.`,
            });
            return;
          }

          const packageId = body.packageId ? Number(body.packageId) : null;
          const selectedAddonIds = Array.isArray(body.selectedAddonIds)
            ? body.selectedAddonIds.map((x) => String(x))
            : [];

          breakdown = calculateServicePrice({
            service,
            packageId,
            quantity,
            selectedAddonIds,
            expressDelivery,
            coupon,
          });
          itemName = service.name;
          packageName = breakdown.packageName || null;
          orderType = breakdown.pricingStatus === 'Calculated' ? 'service' : 'quotation';
          itemType = 'service';
        } else if (orderKind === 'product') {
          const row = db
            .prepare(
              `SELECT p.*, pc.name AS category_name, pc.slug AS category_slug
               FROM products p
               JOIN product_categories pc ON pc.id = p.category_id
               WHERE p.id = ? AND p.is_published = 1 AND p.is_available = 1`
            )
            .get(refId) as Record<string, unknown> | undefined;

          if (!row) {
            cleanupUploaded();
            res.status(404).json({ error: 'Selected custom product is unavailable.' });
            return;
          }
          const product = mapProductRow(row, true);
          const stockQty = Number(product.stock_quantity ?? 25);
          if (stockQty <= 0) {
            cleanupUploaded();
            res.status(400).json({ error: `${product.name} is currently out of stock.` });
            return;
          }
          if (quantity > stockQty) {
            cleanupUploaded();
            res.status(400).json({ error: `Only ${stockQty} units of ${product.name} are available in stock.` });
            return;
          }
          if (quantity < product.min_quantity) {
            cleanupUploaded();
            res.status(400).json({
              error: `Minimum quantity for ${product.name} is ${product.min_quantity}.`,
            });
            return;
          }

          breakdown = calculateProductPrice({
            product,
            quantity,
            selections: customizations as Record<string, string | boolean | number>,
            expressDelivery,
            coupon,
          });
          itemName = product.name;
          orderType = 'custom_product';
          itemType = 'custom_product';
        } else if (orderKind === 'invitation') {
          const row = db
            .prepare(
              `SELECT i.*, ic.name AS category_name, ic.slug AS category_slug
               FROM invitations i
               JOIN invitation_categories ic ON ic.id = i.category_id
               WHERE i.id = ? AND i.is_published = 1 AND i.is_available = 1`
            )
            .get(refId) as Record<string, unknown> | undefined;

          if (!row) {
            cleanupUploaded();
            res.status(404).json({ error: 'Selected invitation design is unavailable.' });
            return;
          }
          const invitation = mapInvitationRow(row);
          const format = (String(body.format || invitation.supported_formats[0] || 'digital') as InvitationFormatKey);
          const extraRevisions = Math.max(0, Math.floor(Number(body.extraRevisions || 0)));

          breakdown = calculateInvitationPrice({
            invitation,
            format,
            quantity,
            extraRevisions,
            urgentDelivery: expressDelivery,
            coupon,
          });
          itemName = invitation.title;
          packageName = breakdown.packageName || format;
          orderType = breakdown.pricingStatus === 'Calculated' ? 'invitation' : 'quotation';
          itemType = 'invitation';
        } else {
          cleanupUploaded();
          res.status(400).json({ error: 'Invalid order type.' });
          return;
        }

        const isQuote = breakdown.pricingStatus !== 'Calculated';
        const pricingStatus = isQuote ? 'Quote Requested' : 'Calculated';
        const razorpayReady = getRazorpayConfigStatus().configured;
        const requestedMethod = String(body.paymentMethod || (razorpayReady && !isQuote ? 'razorpay' : '')).trim().toLowerCase();
        const storePayRow = db
          .prepare(`SELECT value_json FROM site_settings WHERE key = 'store_payment_settings'`)
          .get() as { value_json: string } | undefined;
        const storePay = safeJsonParse<{ codEnabled?: boolean; codMaxAmount?: number }>(
          storePayRow?.value_json,
          { codEnabled: true, codMaxAmount: 25000 }
        );
        const isCod = requestedMethod === 'cod' && !isQuote;
        if (isCod && !storePay.codEnabled) {
          cleanupUploaded();
          res.status(400).json({ error: 'Cash on Delivery is currently disabled.' });
          return;
        }
        if (isCod && breakdown.totalAmount > Number(storePay.codMaxAmount || 25000)) {
          cleanupUploaded();
          res.status(400).json({ error: 'Order total exceeds the maximum Cash on Delivery limit.' });
          return;
        }

        const paymentStatus = isQuote
          ? 'Quotation Pending'
          : isCod
            ? 'Cash on Delivery'
            : razorpayReady
              ? 'Awaiting Payment'
              : 'Payment Not Configured';
        const initialStatus: OrderStatus = isQuote
          ? 'New'
          : isCod
            ? 'Processing'
            : 'Pending Payment';
        const orderNumber = generateUniqueOrderNumber();

        const billingName = String(body.billingName || customer!.full_name || '').trim();
        const billingEmail = String(body.billingEmail || customer!.email || '').trim();
        const billingPhone = String(body.billingPhone || customer!.phone || String(body.customerPhone || '')).trim();
        const billingAddress = String(body.billingAddress || '').trim();
        const shippingAddress = String(body.shippingAddress || '').trim();
        const paymentMethod = isCod ? 'cod' : requestedMethod;

        const tx = db.transaction(() => {
          const orderRes = db
            .prepare(
              `INSERT INTO orders (
                order_number, order_type, customer_id, customer_name, customer_email, customer_phone,
                billing_name, billing_email, billing_phone, billing_address, shipping_address,
                payment_method, idempotency_key,
                status, payment_status, pricing_status,
                subtotal, addons_total, quantity_charge, express_fee, discount_amount, tax_amount, total_amount,
                currency, delivery_preference, instructions
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            )
            .run(
              orderNumber,
              orderType,
              customer!.id,
              customer!.full_name,
              customer!.email,
              customer!.phone || String(body.customerPhone || '').trim(),
              billingName,
              billingEmail,
              billingPhone,
              billingAddress,
              shippingAddress,
              paymentMethod,
              idempotencyKey || null,
              initialStatus,
              paymentStatus,
              pricingStatus,
              breakdown!.subtotal,
              breakdown!.addonsTotal,
              breakdown!.quantityCharge,
              breakdown!.expressFee,
              breakdown!.discountAmount,
              breakdown!.taxAmount,
              breakdown!.totalAmount,
              breakdown!.currency,
              deliveryPreference,
              instructions
            );

          const orderId = Number(orderRes.lastInsertRowid);

          db.prepare(
            `INSERT INTO order_items (
              order_id, item_type, ref_id, item_name, package_name, quantity, unit_price, customizations_json, price_breakdown_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(
            orderId,
            itemType,
            refId,
            itemName,
            packageName,
            breakdown!.quantity,
            breakdown!.unitPrice,
            JSON.stringify(customizations),
            JSON.stringify(breakdown)
          );

          if (itemType === 'custom_product') {
            db.prepare(
              `UPDATE products SET stock_quantity = MAX(0, COALESCE(stock_quantity, 25) - ?) WHERE id = ?`
            ).run(breakdown!.quantity, refId);
          }

          const customFileId = Number(customizations?.uploadedPhotoFileId || 0);
          if (Number.isInteger(customFileId) && customFileId > 0) {
            db.prepare(
              `UPDATE uploaded_files SET order_id = ?
               WHERE id = ? AND order_id IS NULL AND file_purpose = 'gift_personalization'`
            ).run(orderId, customFileId);
          }

          db.prepare(
            `INSERT INTO order_status_history (order_id, previous_status, new_status, note, changed_by)
             VALUES (?, NULL, ?, ?, ?)`
          ).run(
            orderId,
            initialStatus,
            isQuote
              ? 'Custom quotation request submitted by customer.'
              : isCod
                ? 'Order placed with Cash on Delivery and queued for processing.'
                : 'Order created and awaiting payment confirmation.',
            customer!.full_name
          );

          writeOrderAuditLog({
            orderId,
            orderNumber,
            actorRole: 'customer',
            actorEmail: customer!.email,
            action: 'order_created',
            details: {
              orderType,
              itemName,
              quantity: breakdown!.quantity,
              totalAmount: breakdown!.totalAmount,
              pricingStatus,
              paymentMethod,
            },
          });

          for (const f of uploadedFiles) {
            const purpose =
              f.mimetype.startsWith('image/') ? 'reference' : 'manuscript';
            db.prepare(
              `INSERT INTO uploaded_files (
                order_id, uploader_role, file_purpose, original_name, stored_name, mime_type, size_bytes, is_public
              ) VALUES (?, 'customer', ?, ?, ?, ?, ?, 0)`
            ).run(orderId, purpose, f.originalname, path.basename(f.path), f.mimetype, f.size);
          }

          return orderId;
        });

        const orderId = tx();
        await notifyNewOrderPlaced(orderId).catch(() => {});

        const savedOrder = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Record<
          string,
          unknown
        >;
        res.status(201).json({ order: hydrateOrder(savedOrder), customer });
      } catch (err) {
        cleanupUploaded();
        const msg = err instanceof Error ? err.message : 'Unable to save order.';
        res.status(500).json({ error: msg });
      }
    });
  });

  router.get('/customer/orders', requireCustomer, (req, res) => {
    const rows = db
      .prepare('SELECT * FROM orders WHERE customer_id = ? ORDER BY id DESC')
      .all(req.customerUser!.id) as Array<Record<string, unknown>>;
    res.json({ orders: rows.map((r) => hydrateOrder(r)) });
  });

  router.get('/customer/orders/:orderNumber', requireCustomer, (req, res) => {
    const row = db
      .prepare('SELECT * FROM orders WHERE order_number = ? AND customer_id = ?')
      .get(req.params.orderNumber, req.customerUser!.id) as Record<string, unknown> | undefined;
    if (!row) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    res.json({ order: hydrateOrder(row) });
  });

  router.post('/customer/orders/:orderNumber/quotation-response', requireCustomer, (req, res) => {
    const decision = String(req.body?.decision || '');
    if (decision !== 'Accepted' && decision !== 'Declined') {
      res.status(400).json({ error: 'Decision must be Accepted or Declined.' });
      return;
    }
    const order = db
      .prepare('SELECT * FROM orders WHERE order_number = ? AND customer_id = ?')
      .get(req.params.orderNumber, req.customerUser!.id) as Record<string, unknown> | undefined;
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const quote = db.prepare('SELECT * FROM quotations WHERE order_id = ?').get(order.id) as
      | { id: number; quoted_amount: number }
      | undefined;
    if (!quote) {
      res.status(400).json({ error: 'No quotation has been issued for this order yet.' });
      return;
    }

    db.transaction(() => {
      db.prepare(`UPDATE quotations SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(
        decision,
        quote.id
      );
      if (decision === 'Accepted') {
        db.prepare(
          `UPDATE orders SET status = 'Accepted', total_amount = ?, pricing_status = 'Quoted', updated_at = datetime('now') WHERE id = ?`
        ).run(quote.quoted_amount, order.id);
        db.prepare(
          `INSERT INTO order_status_history (order_id, previous_status, new_status, note, changed_by)
           VALUES (?, ?, 'Accepted', 'Customer accepted the studio quotation.', ?)`
        ).run(order.id, String(order.status), req.customerUser!.full_name);
      } else {
        db.prepare(
          `INSERT INTO order_status_history (order_id, previous_status, new_status, note, changed_by)
           VALUES (?, ?, ?, 'Customer declined the quotation.', ?)`
        ).run(order.id, String(order.status), String(order.status), req.customerUser!.full_name);
      }
    })();

    const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id) as Record<
      string,
      unknown
    >;
    res.json({ order: hydrateOrder(updated) });
  });

  router.post('/customer/orders/:orderNumber/files', requireCustomer, (req, res) => {
    const order = db
      .prepare('SELECT * FROM orders WHERE order_number = ? AND customer_id = ?')
      .get(req.params.orderNumber, req.customerUser!.id) as Record<string, unknown> | undefined;
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    privateUpload.array('files', 4)(req, res, async (err) => {
      if (err) {
        res.status(400).json({ error: err.message || 'Upload failed.' });
        return;
      }
      const files = (req.files as Express.Multer.File[]) || [];
      for (const f of files) {
        if (!verifyMagicBytes(f.path, f.originalname)) {
          for (const d of files) {
            if (fs.existsSync(d.path)) fs.unlinkSync(d.path);
          }
          res.status(400).json({ error: `File "${f.originalname}" failed validation.` });
          return;
        }
      }
      for (const f of files) {
        db.prepare(
          `INSERT INTO uploaded_files (
            order_id, uploader_role, file_purpose, original_name, stored_name, mime_type, size_bytes, is_public
          ) VALUES (?, 'customer', 'reference', ?, ?, ?, ?, 0)`
        ).run(order.id, f.originalname, path.basename(f.path), f.mimetype, f.size);
      }
      if (files.length > 0) {
        writeOrderAuditLog({
          orderId: Number(order.id),
          orderNumber: String(order.order_number),
          actorRole: 'customer',
          actorEmail: req.customerUser!.email,
          action: 'customer_files_uploaded',
          details: { fileCount: files.length, fileNames: files.map((f) => f.originalname) },
        });
        void notifyCustomerInfoSubmitted({
          orderId: Number(order.id),
          submittedDetails: `Customer uploaded ${files.length} file(s): ${files.map((f) => f.originalname).join(', ')}`,
        }).catch(() => {});
      }
      const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id) as Record<
        string,
        unknown
      >;
      res.json({ order: hydrateOrder(updated) });
    });
  });

  router.post('/customer/orders/:orderNumber/submit-info', requireCustomer, async (req, res) => {
    const details = String(req.body?.details || req.body?.information || req.body?.note || '').trim();
    if (!details) {
      res.status(400).json({ error: 'Please provide the requested project details.' });
      return;
    }

    const order = db
      .prepare('SELECT * FROM orders WHERE order_number = ? AND customer_id = ?')
      .get(req.params.orderNumber, req.customerUser!.id) as Record<string, unknown> | undefined;
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (['Cancelled', 'Refunded'].includes(String(order.status))) {
      res.status(400).json({ error: 'Cannot update a cancelled or refunded order.' });
      return;
    }

    const prevStatus = String(order.status);
    const nextStatus = prevStatus === 'Awaiting Customer Information' ? 'Processing' : prevStatus;

    db.transaction(() => {
      db.prepare(
        `UPDATE orders
         SET customer_submitted_info = ?, status = ?, updated_at = datetime('now')
         WHERE id = ?`
      ).run(details, nextStatus, order.id);

      db.prepare(
        `INSERT INTO order_status_history (order_id, previous_status, new_status, note, changed_by)
         VALUES (?, ?, ?, ?, ?)`
      ).run(
        order.id,
        prevStatus,
        nextStatus,
        `Customer submitted information: ${details}`,
        req.customerUser!.full_name
      );

      writeOrderAuditLog({
        orderId: Number(order.id),
        orderNumber: String(order.order_number),
        actorRole: 'customer',
        actorEmail: req.customerUser!.email,
        action: 'customer_info_submitted',
        details: { details, transitionedTo: nextStatus },
      });
    })();

    await notifyCustomerInfoSubmitted({
      orderId: Number(order.id),
      submittedDetails: details,
    }).catch(() => {});

    const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id) as Record<string, unknown>;
    res.json({ ok: true, order: hydrateOrder(updated) });
  });

  router.post('/customer/orders/:orderNumber/request-revision', requireCustomer, async (req, res) => {
    const note = String(
      req.body?.note || req.body?.notes || req.body?.revisionNote || req.body?.reason || ''
    ).trim();
    if (!note) {
      res.status(400).json({ error: 'Please describe the revisions you would like requested.' });
      return;
    }

    const order = db
      .prepare('SELECT * FROM orders WHERE order_number = ? AND customer_id = ?')
      .get(req.params.orderNumber, req.customerUser!.id) as Record<string, unknown> | undefined;
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (['Cancelled', 'Refunded'].includes(String(order.status))) {
      res.status(400).json({ error: 'Revisions cannot be requested for cancelled or refunded orders.' });
      return;
    }

    const prevStatus = String(order.status);

    db.transaction(() => {
      db.prepare(
        `UPDATE orders
         SET status = 'Revision Requested',
             revision_request_note = ?,
             revision_count = COALESCE(revision_count, 0) + 1,
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(note, order.id);

      db.prepare(
        `INSERT INTO order_status_history (order_id, previous_status, new_status, note, changed_by)
         VALUES (?, ?, 'Revision Requested', ?, ?)`
      ).run(order.id, prevStatus, `Revision requested: ${note}`, req.customerUser!.full_name);

      writeOrderAuditLog({
        orderId: Number(order.id),
        orderNumber: String(order.order_number),
        actorRole: 'customer',
        actorEmail: req.customerUser!.email,
        action: 'revision_requested',
        details: { note },
      });
    })();

    await notifyRevisionRequested({
      orderId: Number(order.id),
      revisionNote: note,
    }).catch(() => {});

    const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id) as Record<string, unknown>;
    res.json({ ok: true, order: hydrateOrder(updated) });
  });

  // Authorized Private File Download (Customer owner OR Admin only)
  router.get('/files/:id/download', (req, res) => {
    const fileId = Number(req.params.id);
    if (!Number.isInteger(fileId) || fileId <= 0) {
      res.status(400).json({ error: 'Invalid file ID.' });
      return;
    }
    const fileRow = db.prepare('SELECT * FROM uploaded_files WHERE id = ?').get(fileId) as
      | {
          id: number;
          order_id: number | null;
          original_name: string;
          stored_name: string;
          mime_type: string;
          is_public: number;
        }
      | undefined;

    if (!fileRow) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }

    const admin = resolveAdminSession(req);
    const customer = resolveCustomerSession(req);

    if (!fileRow.is_public) {
      if (!admin) {
        if (!customer || !fileRow.order_id) {
          res.status(401).json({ error: 'Authentication required to download this file.' });
          return;
        }
        const order = db
          .prepare('SELECT customer_id FROM orders WHERE id = ?')
          .get(fileRow.order_id) as { customer_id: number | null } | undefined;
        if (!order || order.customer_id !== customer.id) {
          res.status(403).json({ error: 'You do not have permission to access this file.' });
          return;
        }
      }
    }

    const safePath = resolveSafeStoragePath(Boolean(fileRow.is_public), fileRow.stored_name);
    if (!safePath || !fs.existsSync(safePath)) {
      res.status(404).json({ error: 'Stored file not found on disk.' });
      return;
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${sanitizeDownloadFilename(fileRow.original_name)}"`
    );
    res.setHeader('Content-Type', fileRow.mime_type);
    res.sendFile(safePath);
  });

  // =========================================================================
  // 3. ADMIN AUTHENTICATION (PASSWORD + REAL EMAIL OTP + TRUSTED DEVICES)
  // =========================================================================
  router.get('/admin/auth/status', (req, res) => {
    syncAdminFromEnv();
    const admin = resolveAdminSession(req);
    const fullEmailStatus = getEmailConfigStatus();
    const sanitizedEmailStatus = admin
      ? fullEmailStatus
      : {
          ...fullEmailStatus,
          missingVariables: [],
        };

    const adminCounts = db
      .prepare(
        `SELECT
          COUNT(*) AS cnt,
          SUM(CASE WHEN COALESCE(password_hash, '') = '' THEN 1 ELSE 0 END) AS unsetCnt
         FROM admin_accounts WHERE is_active = 1`
      )
      .get() as { cnt: number; unsetCnt: number | null };

    const hasEnvPassword = Boolean(cleanEnvValue(process.env.ADMIN_PASSWORD));
    const configuredOwnerEmails = getConfiguredEnvAdminEmails();
    const hasConfiguredOwnerEmail = configuredOwnerEmails.length > 0;
    const requiresPasswordSetup =
      adminCounts.cnt > 0 && Number(adminCounts.unsetCnt || 0) > 0 && !hasEnvPassword;
    const trustedDeviceActive = admin ? Boolean(verifyTrustedDevice(admin.id, req)) : false;

    res.json({
      authenticated: Boolean(admin),
      admin,
      emailStatus: sanitizedEmailStatus,
      hasAdminAccounts: adminCounts.cnt > 0,
      hasConfiguredOwnerEmail,
      requiresPasswordSetup,
      trustedDeviceActive,
    });
  });

  router.post('/admin/auth/request-otp', async (req, res) => {
    syncAdminFromEnv();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const rawMode = String(req.body?.mode || 'login').trim();
    const ip = getClientIp(req);

    if (rawMode === 'bootstrap_claim') {
      res.status(403).json({
        error: 'Only the configured Studio owner email is eligible for primary Admin access.',
      });
      return;
    }

    const mode: 'login' | 'setup_password' | 'reset_password' =
      rawMode === 'setup_password' || rawMode === 'reset_password' ? rawMode : 'login';

    if (!email || !isValidEmailAddress(email)) {
      res.status(400).json({ error: 'Please enter a valid Admin email address.' });
      return;
    }

    const emailStatus = getEmailConfigStatus();
    const transportReady =
      emailStatus.hasEmailFrom && emailStatus.hasProviderCredentials && emailStatus.provider !== 'none';

    const activeAdminCount = (
      db.prepare(`SELECT COUNT(*) AS cnt FROM admin_accounts WHERE is_active = 1`).get() as {
        cnt: number;
      }
    ).cnt;
    const envAdminEmails = getConfiguredEnvAdminEmails();

    if (activeAdminCount === 0 && envAdminEmails.length === 0) {
      res.status(503).json({
        error: 'Primary Admin access is not configured on the server yet.',
      });
      return;
    }

    if (mode === 'setup_password' && (envAdminEmails.length === 0 || !envAdminEmails.includes(email))) {
      recordSecurityAuditEvent({
        actorRole: 'anonymous',
        actorEmail: email,
        eventType: 'admin_unauthorized_email_attempt',
        severity: 'warning',
        req,
        details: { mode },
      });
      res.status(403).json({
        error: 'Only the configured Studio owner email is eligible for primary Admin setup.',
      });
      return;
    }

    const adminAccount = db
      .prepare(
        `SELECT id, email, full_name, role, is_active, password_hash,
                failed_login_attempts, locked_until,
                (locked_until IS NOT NULL AND datetime(locked_until) > datetime('now')) AS is_locked
         FROM admin_accounts WHERE LOWER(email) = ?`
      )
      .get(email) as
      | {
          id: number;
          email: string;
          full_name: string;
          role: string;
          is_active: number;
          password_hash: string;
          failed_login_attempts: number;
          locked_until: string | null;
          is_locked: number;
        }
      | undefined;

    if (!adminAccount || adminAccount.is_active !== 1) {
      recordSecurityAuditEvent({
        actorRole: 'anonymous',
        actorEmail: email,
        eventType: 'admin_unauthorized_email_attempt',
        severity: 'warning',
        req,
      });
      res.status(403).json({
        error: 'This email address is not authorized for GurucraftPro Admin access.',
      });
      return;
    }

    if (adminAccount.is_locked === 1) {
      recordSecurityAuditEvent({
        actorRole: 'admin',
        actorId: adminAccount.id,
        actorEmail: adminAccount.email,
        eventType: 'admin_login_blocked_lockout',
        severity: 'warning',
        req,
      });
      res.status(429).json({
        error:
          'This Admin account is temporarily locked for 15 minutes after repeated failed attempts.',
      });
      return;
    }

    if (mode === 'setup_password' && Boolean(adminAccount.password_hash)) {
      res.status(409).json({
        error: 'Your Admin password is already set. Please use Sign In or Forgot Password.',
      });
      return;
    }

    if (!transportReady) {
      console.error('[Admin OTP] Email service unconfigured:', {
        provider: emailStatus.provider,
        missingVariables: emailStatus.missingVariables,
      });
      res.status(503).json({
        error: 'Email delivery failed. Email service is not configured on the server.',
      });
      return;
    }

    if (mode === 'login') {
      const envAdminPassword = cleanEnvValue(process.env.ADMIN_PASSWORD);
      const isEnvAdmin = envAdminEmails.includes(email);
      const hasStoredHash = Boolean(adminAccount.password_hash);

      if (!hasStoredHash && !(isEnvAdmin && envAdminPassword)) {
        res.status(400).json({
          error:
            'No password is set on this Admin account yet. Switch to First-Time Setup to create your password with Email OTP.',
          requiresPasswordSetup: true,
        });
        return;
      }

      if (!password) {
        res.status(400).json({
          error: 'Enter your Admin password before requesting the one-time verification code.',
        });
        return;
      }

      let passwordValid = false;
      if (isEnvAdmin && envAdminPassword) {
        passwordValid = timingSafeStringEqual(password, envAdminPassword);
      } else if (hasStoredHash) {
        passwordValid = verifyPassword(password, adminAccount.password_hash);
      }

      if (!passwordValid) {
        const nextFailed = Number(adminAccount.failed_login_attempts || 0) + 1;
        if (nextFailed >= 5) {
          db.prepare(
            `UPDATE admin_accounts
             SET failed_login_attempts = ?, locked_until = datetime('now', '+15 minutes')
             WHERE id = ?`
          ).run(nextFailed, adminAccount.id);
          recordSecurityAuditEvent({
            actorRole: 'admin',
            actorId: adminAccount.id,
            actorEmail: adminAccount.email,
            eventType: 'admin_account_locked',
            severity: 'critical',
            req,
            details: { failedAttempts: nextFailed },
          });
          res.status(429).json({
            error: 'Too many invalid password attempts. Account locked for 15 minutes.',
          });
          return;
        }

        db.prepare(`UPDATE admin_accounts SET failed_login_attempts = ? WHERE id = ?`).run(
          nextFailed,
          adminAccount.id
        );
        recordSecurityAuditEvent({
          actorRole: 'admin',
          actorId: adminAccount.id,
          actorEmail: adminAccount.email,
          eventType: 'admin_login_password_failed',
          severity: 'warning',
          req,
          details: { failedAttempts: nextFailed },
        });
        res.status(401).json({
          error: `Invalid Admin email or password. ${5 - nextFailed} attempt(s) remaining before temporary lockout.`,
        });
        return;
      }

      if (adminAccount.failed_login_attempts > 0 || adminAccount.locked_until) {
        db.prepare(
          `UPDATE admin_accounts SET failed_login_attempts = 0, locked_until = NULL WHERE id = ?`
        ).run(adminAccount.id);
      }
    }

    // Resend cooldown: 60 seconds
    const recentOtp = db
      .prepare(
        `SELECT created_at FROM otp_verifications
         WHERE LOWER(email) = ? AND datetime(created_at) > datetime('now', '-60 seconds')
         ORDER BY id DESC LIMIT 1`
      )
      .get(email) as { created_at: string } | undefined;

    if (recentOtp) {
      res.status(429).json({
        error: 'Please wait 60 seconds before requesting another verification code.',
      });
      return;
    }

    // Rate limit: max 5 per 15 minutes per email, max 10 per 15 minutes per IP
    const emailWindow = db
      .prepare(
        `SELECT COUNT(*) as cnt FROM otp_verifications
         WHERE LOWER(email) = ? AND datetime(created_at) > datetime('now', '-15 minutes')`
      )
      .get(email) as { cnt: number };
    const ipWindow = db
      .prepare(
        `SELECT COUNT(*) as cnt FROM otp_verifications
         WHERE ip_address = ? AND datetime(created_at) > datetime('now', '-15 minutes')`
      )
      .get(ip) as { cnt: number };

    if (emailWindow.cnt >= 5 || ipWindow.cnt >= 10) {
      recordSecurityAuditEvent({
        actorRole: 'admin',
        actorId: adminAccount.id,
        actorEmail: adminAccount.email,
        eventType: 'admin_otp_rate_limited',
        severity: 'warning',
        req,
      });
      res.status(429).json({
        error: 'Too many OTP requests. Please wait 15 minutes before trying again.',
      });
      return;
    }

    const otp = generateSixDigitOtp();
    const salt = crypto.randomBytes(16).toString('hex');
    const otpHash = hashOtp(otp, salt);

    // Invalidate previous unused OTPs for this email
    db.prepare(
      `UPDATE otp_verifications SET invalidated_at = datetime('now')
       WHERE LOWER(email) = ? AND used_at IS NULL AND invalidated_at IS NULL`
    ).run(email);

    const insertRes = db
      .prepare(
        `INSERT INTO otp_verifications (email, otp_hash, salt, purpose, expires_at, attempts, max_attempts, ip_address)
         VALUES (?, ?, ?, ?, datetime('now', '+5 minutes'), 0, 5, ?)`
      )
      .run(email, otpHash, salt, mode, ip);

    const otpRecordId = Number(insertRes.lastInsertRowid);
    const targetEmail = adminAccount.email;
    const template = buildAdminOtpEmailTemplate(otp, 5);
    const delivery = await sendTransactionalEmail({
      to: targetEmail,
      subject: template.subject,
      html: template.html,
      text: template.text,
      purpose: mode === 'login' ? 'admin_otp_login' : 'admin_otp_recovery',
      recipientRole: 'admin',
      storeBody: false,
    });

    if (!delivery.ok) {
      db.prepare(`UPDATE otp_verifications SET invalidated_at = datetime('now') WHERE id = ?`).run(
        otpRecordId
      );
      res.status(502).json({
        error: 'Email delivery failed. Unable to deliver your verification code at this time.',
      });
      return;
    }

    recordSecurityAuditEvent({
      actorRole: 'admin',
      actorId: adminAccount.id,
      actorEmail: targetEmail,
      eventType: mode === 'login' ? 'admin_otp_requested' : 'admin_recovery_otp_requested',
      severity: 'info',
      req,
      details: { mode },
    });

    res.json({
      ok: true,
      mode,
      message: 'OTP sent successfully. Check your admin inbox (valid for 5 minutes).',
      expiresInMinutes: 5,
      resendCooldownSeconds: 60,
    });
  });

  router.post('/admin/auth/verify-otp', async (req, res) => {
    syncAdminFromEnv();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const otp = String(req.body?.otp || '').trim();
    const rawMode = String(req.body?.mode || 'login').trim();
    const newPassword = String(req.body?.newPassword || '');
    const trustDevice = Boolean(req.body?.trustDevice);
    const deviceLabel = String(req.body?.deviceLabel || '').trim();

    if (rawMode === 'bootstrap_claim') {
      res.status(403).json({
        error: 'Only the configured Studio owner email is eligible for primary Admin access.',
      });
      return;
    }

    const mode: 'login' | 'setup_password' | 'reset_password' =
      rawMode === 'setup_password' || rawMode === 'reset_password' ? rawMode : 'login';

    if (!email || !isValidEmailAddress(email) || !/^\d{6}$/.test(otp)) {
      res.status(400).json({ error: 'Valid email and 6-digit OTP code are required.' });
      return;
    }

    if (mode === 'setup_password' || mode === 'reset_password') {
      if (!/^(?=.*[A-Za-z])(?=.*[\d\W_]).{10,}$/.test(newPassword)) {
        res.status(400).json({
          error:
            'New Admin password must be at least 10 characters and include at least one letter and one number or symbol.',
        });
        return;
      }
    }

    const envAdminEmails = getConfiguredEnvAdminEmails();
    if (mode === 'setup_password' && (envAdminEmails.length === 0 || !envAdminEmails.includes(email))) {
      res.status(403).json({
        error: 'Only the configured Studio owner email is eligible for primary Admin setup.',
      });
      return;
    }

    const adminAccount = db
      .prepare(
        `SELECT id, email, full_name, role, is_active, password_hash,
                (locked_until IS NOT NULL AND datetime(locked_until) > datetime('now')) AS is_locked
         FROM admin_accounts WHERE LOWER(email) = ?`
      )
      .get(email) as
      | {
          id: number;
          email: string;
          full_name: string;
          role: string;
          is_active: number;
          password_hash: string;
          is_locked: number;
        }
      | undefined;

    if (!adminAccount || adminAccount.is_active !== 1) {
      res.status(403).json({ error: 'Unauthorized Admin account.' });
      return;
    }

    if (adminAccount.is_locked === 1) {
      res.status(429).json({
        error: 'This Admin account is temporarily locked. Try again later.',
      });
      return;
    }

    if (mode === 'setup_password' && Boolean(adminAccount.password_hash)) {
      res.status(409).json({
        error: 'Your Admin password is already set. Please use Sign In or Forgot Password.',
      });
      return;
    }

    const record = db
      .prepare(
        `SELECT *, (datetime(expires_at) <= datetime('now')) AS is_expired
         FROM otp_verifications
         WHERE LOWER(email) = ? AND purpose = ? AND used_at IS NULL AND invalidated_at IS NULL
         ORDER BY id DESC LIMIT 1`
      )
      .get(email, mode) as
      | {
          id: number;
          otp_hash: string;
          salt: string;
          attempts: number;
          max_attempts: number;
          is_expired: number;
        }
      | undefined;

    if (!record) {
      res.status(401).json({ error: 'Invalid OTP. Please request a new verification code.' });
      return;
    }

    if (record.is_expired === 1) {
      db.prepare(`UPDATE otp_verifications SET invalidated_at = datetime('now') WHERE id = ?`).run(
        record.id
      );
      res.status(401).json({ error: 'OTP expired. Please request a new verification code.' });
      return;
    }

    if (record.attempts >= record.max_attempts) {
      db.prepare(`UPDATE otp_verifications SET invalidated_at = datetime('now') WHERE id = ?`).run(
        record.id
      );
      res.status(429).json({
        error: 'Maximum verification attempts exceeded. Please request a new OTP.',
      });
      return;
    }

    const isMatch = verifyOtpHash(otp, record.salt, record.otp_hash);
    if (!isMatch) {
      const nextAttempts = record.attempts + 1;
      if (nextAttempts >= record.max_attempts) {
        db.prepare(
          `UPDATE otp_verifications SET attempts = ?, invalidated_at = datetime('now') WHERE id = ?`
        ).run(nextAttempts, record.id);
        recordSecurityAuditEvent({
          actorRole: 'admin',
          actorId: adminAccount.id,
          actorEmail: adminAccount.email,
          eventType: 'admin_otp_max_attempts',
          severity: 'warning',
          req,
        });
        res.status(429).json({
          error: 'Invalid OTP. Maximum attempts reached; please request a new verification code.',
        });
        return;
      }
      db.prepare(`UPDATE otp_verifications SET attempts = ? WHERE id = ?`).run(
        nextAttempts,
        record.id
      );
      recordSecurityAuditEvent({
        actorRole: 'admin',
        actorId: adminAccount.id,
        actorEmail: adminAccount.email,
        eventType: 'admin_otp_failed',
        severity: 'warning',
        req,
        details: { attempts: nextAttempts },
      });
      res.status(401).json({
        error: `Invalid OTP. ${record.max_attempts - nextAttempts} attempt(s) remaining.`,
      });
      return;
    }

    const ip = getClientIp(req);
    const ua = String(req.headers['user-agent'] || '').slice(0, 200);
    const verifiedAdmin = adminAccount;
    const newHash =
      mode === 'setup_password' || mode === 'reset_password' ? hashPassword(newPassword) : '';

    let txErrorStatus = 0;
    let txErrorMessage = '';

    db.transaction(() => {
      const otpConsume = db
        .prepare(
          `UPDATE otp_verifications
           SET used_at = datetime('now')
           WHERE id = ? AND used_at IS NULL AND invalidated_at IS NULL`
        )
        .run(record.id);

      if (otpConsume.changes !== 1) {
        txErrorStatus = 401;
        txErrorMessage = 'Invalid OTP. This verification code has already been used.';
        return;
      }

      db.prepare(
        `UPDATE admin_accounts SET failed_login_attempts = 0, locked_until = NULL WHERE id = ?`
      ).run(verifiedAdmin.id);

      if (mode === 'setup_password') {
        const setupUpd = db
          .prepare(
            `UPDATE admin_accounts
             SET password_hash = ?, password_updated_at = datetime('now'),
                 failed_login_attempts = 0, locked_until = NULL
             WHERE id = ? AND COALESCE(password_hash, '') = ''`
          )
          .run(newHash, verifiedAdmin.id);
        if (setupUpd.changes !== 1) {
          txErrorStatus = 409;
          txErrorMessage = 'Your Admin password is already set. Please use Sign In or Forgot Password.';
          return;
        }
        db.prepare('DELETE FROM admin_sessions WHERE admin_id = ?').run(verifiedAdmin.id);
      } else if (mode === 'reset_password') {
        db.prepare(
          `UPDATE admin_accounts
           SET password_hash = ?, password_updated_at = datetime('now'),
               failed_login_attempts = 0, locked_until = NULL
           WHERE id = ?`
        ).run(newHash, verifiedAdmin.id);
        db.prepare('DELETE FROM admin_sessions WHERE admin_id = ?').run(verifiedAdmin.id);
      }
    })();

    if (txErrorStatus > 0) {
      res.status(txErrorStatus).json({ error: txErrorMessage });
      return;
    }

    if (mode === 'setup_password' || mode === 'reset_password') {
      recordSecurityAuditEvent({
        actorRole: 'admin',
        actorId: verifiedAdmin.id,
        actorEmail: verifiedAdmin.email,
        eventType: mode === 'setup_password' ? 'admin_password_initialized' : 'admin_password_reset',
        severity: 'info',
        req,
      });

      const pwdTmpl = buildAdminPasswordChangedEmailTemplate({
        adminName: verifiedAdmin.full_name,
        ipAddress: ip,
        timestampIso: new Date().toISOString(),
      });
      void sendTransactionalEmail({
        to: verifiedAdmin.email,
        subject: pwdTmpl.subject,
        html: pwdTmpl.html,
        text: pwdTmpl.text,
        purpose: 'admin_password_changed',
        recipientRole: 'admin',
      }).catch(() => {});
    }

    const recognizedDevice = hasRecognizedAdminDevice(verifiedAdmin.id, req);
    const token = createAdminSession(verifiedAdmin.id, req);
    setSessionCookie(req, res, ADMIN_COOKIE_NAME, token, 8 * 60 * 60);

    if (trustDevice) {
      const deviceToken = createTrustedDevice(verifiedAdmin.id, req, deviceLabel);
      setSessionCookie(req, res, ADMIN_TRUSTED_DEVICE_COOKIE, deviceToken, 14 * 24 * 60 * 60);
    }

    recordSecurityAuditEvent({
      actorRole: 'admin',
      actorId: verifiedAdmin.id,
      actorEmail: verifiedAdmin.email,
      eventType: 'admin_login_success',
      severity: 'info',
      req,
      details: { mode, trustDevice, recognizedDevice },
    });

    if (!recognizedDevice) {
      recordSecurityAuditEvent({
        actorRole: 'admin',
        actorId: verifiedAdmin.id,
        actorEmail: verifiedAdmin.email,
        eventType: 'admin_new_device_login',
        severity: 'warning',
        req,
        details: { ip, ua },
      });
      const alertTmpl = buildAdminLoginAlertEmailTemplate({
        adminName: verifiedAdmin.full_name,
        ipAddress: ip,
        userAgent: ua || 'Unknown browser',
        timestampIso: new Date().toISOString(),
      });
      void sendTransactionalEmail({
        to: verifiedAdmin.email,
        subject: alertTmpl.subject,
        html: alertTmpl.html,
        text: alertTmpl.text,
        purpose: 'admin_login_alert',
        recipientRole: 'admin',
      }).catch(() => {});
    }

    res.json({
      ok: true,
      token,
      passwordUpdated: mode === 'setup_password' || mode === 'reset_password',
      admin: {
        id: verifiedAdmin.id,
        email: verifiedAdmin.email,
        full_name: verifiedAdmin.full_name,
        role: verifiedAdmin.role,
      },
    });
  });

  router.post('/admin/auth/logout', (req, res) => {
    const admin = resolveAdminSession(req);
    const token = extractAdminToken(req);
    const cookies = parseCookies(req.headers.cookie);
    const cookieToken = cookies[ADMIN_COOKIE_NAME];
    if (token) revokeSessionByToken(token, 'admin');
    if (cookieToken && cookieToken !== token) revokeSessionByToken(cookieToken, 'admin');
    if (admin) {
      recordSecurityAuditEvent({
        actorRole: 'admin',
        actorId: admin.id,
        actorEmail: admin.email,
        eventType: 'admin_logout',
        severity: 'info',
        req,
      });
    }
    clearSessionCookie(req, res, ADMIN_COOKIE_NAME);
    res.json({ ok: true });
  });

  // =========================================================================
  // 4. PROTECTED ADMIN CONTROL CENTER APIs
  // =========================================================================
  const adminRouter = express.Router();
  adminRouter.use(requireAdmin);

  adminRouter.get('/overview', (_req, res) => {
    const totalOrders = (db.prepare('SELECT COUNT(*) as c FROM orders').get() as { c: number }).c;
    const todaysOrders = (
      db
        .prepare(`SELECT COUNT(*) as c FROM orders WHERE date(created_at) = date('now')`)
        .get() as { c: number }
    ).c;
    const pendingOrders = (
      db
        .prepare(
          `SELECT COUNT(*) as c FROM orders WHERE status IN ('Pending Payment', 'Payment Failed', 'New', 'Under Review', 'Quotation Sent', 'Awaiting Customer Information')`
        )
        .get() as { c: number }
    ).c;
    const paidOrders = (
      db
        .prepare(`SELECT COUNT(*) as c FROM orders WHERE payment_status LIKE 'Paid%'`)
        .get() as { c: number }
    ).c;
    const processingOrders = (
      db
        .prepare(
          `SELECT COUNT(*) as c FROM orders WHERE status IN ('Payment Confirmed', 'Accepted', 'Processing', 'In Progress', 'Design Review', 'Revision', 'Revision Requested')`
        )
        .get() as { c: number }
    ).c;
    const completedOrders = (
      db
        .prepare(`SELECT COUNT(*) as c FROM orders WHERE status IN ('Completed', 'Delivered')`)
        .get() as { c: number }
    ).c;
    const cancelledOrders = (
      db.prepare(`SELECT COUNT(*) as c FROM orders WHERE status = 'Cancelled'`).get() as { c: number }
    ).c;
    const openOrders = (
      db
        .prepare(`SELECT COUNT(*) as c FROM orders WHERE status NOT IN ('Completed', 'Delivered', 'Cancelled', 'Refunded')`)
        .get() as { c: number }
    ).c;
    const quotesPending = (
      db
        .prepare(`SELECT COUNT(*) as c FROM orders WHERE pricing_status = 'Quote Requested'`)
        .get() as { c: number }
    ).c;
    const totalRevenue = (
      db
        .prepare(
          `SELECT COALESCE(SUM(total_amount), 0) as total FROM orders WHERE payment_status LIKE 'Paid%' AND status NOT IN ('Cancelled', 'Refunded')`
        )
        .get() as { total: number }
    ).total;
    const pendingPaymentsAmount = (
      db
        .prepare(
          `SELECT COALESCE(SUM(total_amount), 0) as total FROM orders WHERE pricing_status IN ('Calculated', 'Quoted') AND payment_status NOT LIKE 'Paid%' AND status NOT IN ('Cancelled', 'Refunded')`
        )
        .get() as { total: number }
    ).total;
    const refundStats = db
      .prepare(
        `SELECT COUNT(*) as c, COALESCE(SUM(CASE WHEN refund_amount > 0 THEN refund_amount ELSE total_amount END), 0) as total
         FROM orders WHERE status = 'Refunded' OR refund_amount > 0 OR payment_status LIKE 'Refund%'`
      )
      .get() as { c: number; total: number };
    const failedEmailsCount = (
      db
        .prepare(`SELECT COUNT(*) as c FROM email_delivery_logs WHERE status IN ('failed', 'unconfigured')`)
        .get() as { c: number }
    ).c;
    const activeServices = (
      db.prepare('SELECT COUNT(*) as c FROM services WHERE is_published = 1').get() as { c: number }
    ).c;
    const activeProducts = (
      db.prepare('SELECT COUNT(*) as c FROM products WHERE is_published = 1').get() as { c: number }
    ).c;
    const customerCount = (
      db.prepare('SELECT COUNT(*) as c FROM customers').get() as { c: number }
    ).c;
    const newInquiriesCount = (
      db
        .prepare(`SELECT COUNT(*) as c FROM contact_inquiries WHERE status = 'New'`)
        .get() as { c: number }
    ).c;
    const statusBreakdown = db
      .prepare('SELECT status, COUNT(*) as count FROM orders GROUP BY status')
      .all();

    const rawTrend = db
      .prepare(
        `SELECT date(created_at) AS day,
                COUNT(*) AS orders,
                COALESCE(SUM(CASE WHEN payment_status LIKE 'Paid%' AND status NOT IN ('Cancelled', 'Refunded') THEN total_amount ELSE 0 END), 0) AS revenue
         FROM orders
         WHERE date(created_at) >= date('now', '-13 days')
         GROUP BY date(created_at)
         ORDER BY day ASC`
      )
      .all() as Array<{ day: string; orders: number; revenue: number }>;

    const trendMap = new Map(rawTrend.map((r) => [r.day, r]));
    const revenueTrend: Array<{ date: string; orders: number; revenue: number }> = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
      const hit = trendMap.get(d);
      revenueTrend.push({
        date: d,
        orders: Number(hit?.orders || 0),
        revenue: Number(hit?.revenue || 0),
      });
    }

    const recentOrders = (
      db.prepare('SELECT * FROM orders ORDER BY id DESC LIMIT 8').all() as Array<
        Record<string, unknown>
      >
    ).map((r) => hydrateOrder(r, true));

    res.json({
      stats: {
        totalOrders,
        todaysOrders,
        pendingOrders,
        paidOrders,
        processingOrders,
        completedOrders,
        cancelledOrders,
        openOrders,
        quotesPending,
        totalRevenue,
        pendingPaymentsAmount,
        refundsCount: refundStats.c,
        refundsAmount: refundStats.total,
        failedEmailsCount,
        activeServices,
        activeProducts,
        customerCount,
        newInquiriesCount,
      },
      revenueTrend,
      statusBreakdown,
      recentOrders,
    });
  });

  // Service Categories CRUD
  adminRouter.get('/service-categories', (_req, res) => {
    res.json({
      categories: db
        .prepare('SELECT * FROM service_categories ORDER BY display_order ASC, id ASC')
        .all(),
    });
  });

  adminRouter.post('/service-categories', (req, res) => {
    const name = String(req.body?.name || '').trim();
    if (!name) {
      res.status(400).json({ error: 'Category name is required.' });
      return;
    }
    const slug = slugify(String(req.body?.slug || name));
    const description = String(req.body?.description || '').trim();
    const displayOrder = Number(req.body?.display_order || 0);
    const isActive = req.body?.is_active === false || req.body?.is_active === 0 ? 0 : 1;

    const info = db
      .prepare(
        `INSERT INTO service_categories (name, slug, description, display_order, is_active) VALUES (?, ?, ?, ?, ?)`
      )
      .run(name, slug, description, displayOrder, isActive);
    res.status(201).json({
      category: db.prepare('SELECT * FROM service_categories WHERE id = ?').get(info.lastInsertRowid),
    });
  });

  adminRouter.put('/service-categories/:id', (req, res) => {
    const id = Number(req.params.id);
    const name = String(req.body?.name || '').trim();
    if (!name) {
      res.status(400).json({ error: 'Category name is required.' });
      return;
    }
    const description = String(req.body?.description || '').trim();
    const displayOrder = Number(req.body?.display_order || 0);
    const isActive = req.body?.is_active ? 1 : 0;

    db.prepare(
      `UPDATE service_categories SET name = ?, description = ?, display_order = ?, is_active = ? WHERE id = ?`
    ).run(name, description, displayOrder, isActive, id);
    res.json({ category: db.prepare('SELECT * FROM service_categories WHERE id = ?').get(id) });
  });

  adminRouter.delete('/service-categories/:id', (req, res) => {
    db.prepare('DELETE FROM service_categories WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  });

  // Product Categories CRUD
  adminRouter.get('/product-categories', (_req, res) => {
    res.json({
      categories: db
        .prepare('SELECT * FROM product_categories ORDER BY display_order ASC, id ASC')
        .all(),
    });
  });

  adminRouter.post('/product-categories', (req, res) => {
    const name = String(req.body?.name || '').trim();
    if (!name) {
      res.status(400).json({ error: 'Category name is required.' });
      return;
    }
    const slug = slugify(String(req.body?.slug || name));
    const description = String(req.body?.description || '').trim();
    const storeSection = req.body?.store_section === 'gift_store' ? 'gift_store' : 'studio';
    const imageUrl = req.body?.image_url ? String(req.body.image_url).trim() : null;
    const displayOrder = Number(req.body?.display_order || 0);
    const isActive = req.body?.is_active === false || req.body?.is_active === 0 ? 0 : 1;

    const info = db
      .prepare(
        `INSERT INTO product_categories (name, slug, description, store_section, image_url, display_order, is_active) VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(name, slug, description, storeSection, imageUrl, displayOrder, isActive);
    res.status(201).json({
      category: db.prepare('SELECT * FROM product_categories WHERE id = ?').get(info.lastInsertRowid),
    });
  });

  adminRouter.put('/product-categories/:id', (req, res) => {
    const id = Number(req.params.id);
    const name = String(req.body?.name || '').trim();
    if (!name) {
      res.status(400).json({ error: 'Category name is required.' });
      return;
    }
    const existing = db.prepare('SELECT * FROM product_categories WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Category not found.' });
      return;
    }
    const description = String(req.body?.description ?? existing.description ?? '').trim();
    const storeSection =
      req.body?.store_section !== undefined
        ? req.body.store_section === 'gift_store'
          ? 'gift_store'
          : 'studio'
        : String(existing.store_section || 'studio');
    const imageUrl =
      req.body?.image_url !== undefined
        ? req.body.image_url
          ? String(req.body.image_url)
          : null
        : existing.image_url;
    const displayOrder = Number(req.body?.display_order ?? existing.display_order ?? 0);
    const isActive =
      req.body?.is_active !== undefined ? (req.body.is_active ? 1 : 0) : Number(existing.is_active);

    db.prepare(
      `UPDATE product_categories SET name = ?, description = ?, store_section = ?, image_url = ?, display_order = ?, is_active = ? WHERE id = ?`
    ).run(name, description, storeSection, imageUrl, displayOrder, isActive, id);
    res.json({ category: db.prepare('SELECT * FROM product_categories WHERE id = ?').get(id) });
  });

  adminRouter.delete('/product-categories/:id', (req, res) => {
    db.prepare('DELETE FROM product_categories WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  });

  // Services & Pricing CRUD
  adminRouter.get('/services', (_req, res) => {
    const rows = db
      .prepare(
        `SELECT s.*, sc.name AS category_name, sc.slug AS category_slug
         FROM services s
         JOIN service_categories sc ON sc.id = s.category_id
         ORDER BY sc.display_order ASC, s.id ASC`
      )
      .all() as Array<Record<string, unknown>>;
    res.json({ services: rows.map((r) => mapServiceRow(r, true)) });
  });

  adminRouter.post('/services', (req, res) => {
    const b = req.body || {};
    const name = String(b.name || '').trim();
    const categoryId = Number(b.category_id);
    if (!name || !categoryId) {
      res.status(400).json({ error: 'Service name and category are required.' });
      return;
    }
    const slug = `${slugify(String(b.slug || name))}-${crypto.randomBytes(2).toString('hex')}`;
    const info = db
      .prepare(
        `INSERT INTO services (
          category_id, name, slug, short_description, full_description, pricing_mode,
          base_price, min_quantity, unit_label, currency, delivery_days_min, delivery_days_max,
          revision_policy, deliverables_json, addons_json, quantity_tiers_json,
          express_delivery_available, express_delivery_fee, tax_rate,
          discount_percent, promo_label, promo_start_at, promo_end_at,
          preview_image, is_featured, sort_order, is_published, is_available
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        categoryId,
        name,
        slug,
        String(b.short_description || ''),
        String(b.full_description || ''),
        String(b.pricing_mode || 'unconfigured'),
        b.base_price !== null && b.base_price !== undefined && b.base_price !== ''
          ? Number(b.base_price)
          : null,
        Math.max(1, Number(b.min_quantity || 1)),
        String(b.unit_label || 'project'),
        String(b.currency || 'USD'),
        b.delivery_days_min ? Number(b.delivery_days_min) : null,
        b.delivery_days_max ? Number(b.delivery_days_max) : null,
        String(b.revision_policy || ''),
        JSON.stringify(Array.isArray(b.deliverables) ? b.deliverables : []),
        JSON.stringify(Array.isArray(b.addons) ? b.addons : []),
        JSON.stringify(Array.isArray(b.quantity_tiers) ? b.quantity_tiers : []),
        b.express_delivery_available ? 1 : 0,
        Number(b.express_delivery_fee || 0),
        Number(b.tax_rate || 0),
        Number(b.discount_percent || 0),
        b.promo_label ? String(b.promo_label) : null,
        b.promo_start_at ? String(b.promo_start_at) : null,
        b.promo_end_at ? String(b.promo_end_at) : null,
        b.preview_image ? String(b.preview_image) : null,
        b.is_featured ? 1 : 0,
        Number(b.sort_order || 0),
        b.is_published ? 1 : 0,
        b.is_available !== false && b.is_available !== 0 ? 1 : 0
      );

    const created = db
      .prepare(
        `SELECT s.*, sc.name AS category_name, sc.slug AS category_slug
         FROM services s JOIN service_categories sc ON sc.id = s.category_id WHERE s.id = ?`
      )
      .get(info.lastInsertRowid) as Record<string, unknown>;
    res.status(201).json({ service: mapServiceRow(created, true) });
  });

  adminRouter.put('/services/:id', (req, res) => {
    const id = Number(req.params.id);
    const b = req.body || {};
    const existing = db.prepare('SELECT * FROM services WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Service not found.' });
      return;
    }

    db.prepare(
      `UPDATE services SET
        category_id = ?, name = ?, short_description = ?, full_description = ?,
        pricing_mode = ?, base_price = ?, min_quantity = ?, unit_label = ?,
        delivery_days_min = ?, delivery_days_max = ?, revision_policy = ?,
        deliverables_json = ?, addons_json = ?, quantity_tiers_json = ?,
        express_delivery_available = ?, express_delivery_fee = ?, tax_rate = ?,
        discount_percent = ?, promo_label = ?, promo_start_at = ?, promo_end_at = ?,
        preview_image = ?, is_featured = ?, sort_order = ?, is_published = ?, is_available = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      Number(b.category_id ?? existing.category_id),
      String(b.name ?? existing.name).trim(),
      String(b.short_description ?? existing.short_description),
      String(b.full_description ?? existing.full_description),
      String(b.pricing_mode ?? existing.pricing_mode),
      b.base_price !== undefined
        ? b.base_price === null || b.base_price === ''
          ? null
          : Number(b.base_price)
        : existing.base_price,
      Math.max(1, Number(b.min_quantity ?? existing.min_quantity)),
      String(b.unit_label ?? existing.unit_label),
      b.delivery_days_min !== undefined
        ? b.delivery_days_min
          ? Number(b.delivery_days_min)
          : null
        : existing.delivery_days_min,
      b.delivery_days_max !== undefined
        ? b.delivery_days_max
          ? Number(b.delivery_days_max)
          : null
        : existing.delivery_days_max,
      String(b.revision_policy ?? existing.revision_policy),
      b.deliverables ? JSON.stringify(b.deliverables) : String(existing.deliverables_json),
      b.addons ? JSON.stringify(b.addons) : String(existing.addons_json),
      b.quantity_tiers ? JSON.stringify(b.quantity_tiers) : String(existing.quantity_tiers_json),
      b.express_delivery_available !== undefined
        ? b.express_delivery_available
          ? 1
          : 0
        : Number(existing.express_delivery_available),
      Number(b.express_delivery_fee ?? existing.express_delivery_fee),
      Number(b.tax_rate ?? existing.tax_rate),
      Number(b.discount_percent ?? existing.discount_percent),
      b.promo_label !== undefined ? (b.promo_label ? String(b.promo_label) : null) : existing.promo_label,
      b.promo_start_at !== undefined
        ? b.promo_start_at
          ? String(b.promo_start_at)
          : null
        : existing.promo_start_at,
      b.promo_end_at !== undefined
        ? b.promo_end_at
          ? String(b.promo_end_at)
          : null
        : existing.promo_end_at,
      b.preview_image !== undefined
        ? b.preview_image
          ? String(b.preview_image)
          : null
        : existing.preview_image,
      b.is_featured !== undefined ? (b.is_featured ? 1 : 0) : Number(existing.is_featured || 0),
      b.sort_order !== undefined ? Number(b.sort_order || 0) : Number(existing.sort_order || 0),
      b.is_published !== undefined ? (b.is_published ? 1 : 0) : Number(existing.is_published),
      b.is_available !== undefined ? (b.is_available ? 1 : 0) : Number(existing.is_available),
      id
    );

    const updated = db
      .prepare(
        `SELECT s.*, sc.name AS category_name, sc.slug AS category_slug
         FROM services s JOIN service_categories sc ON sc.id = s.category_id WHERE s.id = ?`
      )
      .get(id) as Record<string, unknown>;
    res.json({ service: mapServiceRow(updated, true) });
  });

  adminRouter.delete('/services/:id', (req, res) => {
    db.prepare('DELETE FROM services WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  });

  adminRouter.post('/services/:id/packages', (req, res) => {
    const serviceId = Number(req.params.id);
    const b = req.body || {};
    const info = db
      .prepare(
        `INSERT INTO pricing_packages (service_id, name, description, price, delivery_days, revisions_count, features_json, is_popular, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        serviceId,
        String(b.name || 'Package').trim(),
        String(b.description || ''),
        Number(b.price || 0),
        Number(b.delivery_days || 5),
        Number(b.revisions_count || 2),
        JSON.stringify(Array.isArray(b.features) ? b.features : []),
        b.is_popular ? 1 : 0,
        Number(b.sort_order || 0)
      );
    res.status(201).json({
      package: db.prepare('SELECT * FROM pricing_packages WHERE id = ?').get(info.lastInsertRowid),
    });
  });

  adminRouter.put('/packages/:id', (req, res) => {
    const id = Number(req.params.id);
    const b = req.body || {};
    db.prepare(
      `UPDATE pricing_packages SET name = ?, description = ?, price = ?, delivery_days = ?, revisions_count = ?, features_json = ?, is_popular = ?, sort_order = ?
       WHERE id = ?`
    ).run(
      String(b.name || 'Package').trim(),
      String(b.description || ''),
      Number(b.price || 0),
      Number(b.delivery_days || 5),
      Number(b.revisions_count || 2),
      JSON.stringify(Array.isArray(b.features) ? b.features : []),
      b.is_popular ? 1 : 0,
      Number(b.sort_order || 0),
      id
    );
    res.json({ package: db.prepare('SELECT * FROM pricing_packages WHERE id = ?').get(id) });
  });

  adminRouter.delete('/packages/:id', (req, res) => {
    db.prepare('DELETE FROM pricing_packages WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  });

  // Products & Options CRUD
  adminRouter.get('/products', (_req, res) => {
    const rows = db
      .prepare(
        `SELECT p.*, pc.name AS category_name, pc.slug AS category_slug
         FROM products p
         JOIN product_categories pc ON pc.id = p.category_id
         ORDER BY pc.display_order ASC, p.id ASC`
      )
      .all() as Array<Record<string, unknown>>;
    res.json({ products: rows.map((r) => mapProductRow(r, true)) });
  });

  adminRouter.post('/products', (req, res) => {
    const b = req.body || {};
    const name = String(b.name || '').trim();
    const categoryId = Number(b.category_id);
    if (!name || !categoryId) {
      res.status(400).json({ error: 'Product name and category are required.' });
      return;
    }
    const catRow = db.prepare('SELECT store_section FROM product_categories WHERE id = ?').get(categoryId) as
      | { store_section?: string }
      | undefined;
    const storeSection =
      b.store_section === 'gift_store' || b.store_section === 'studio'
        ? String(b.store_section)
        : String(catRow?.store_section || 'studio');
    const currency = b.currency
      ? String(b.currency).toUpperCase()
      : storeSection === 'gift_store'
        ? 'INR'
        : 'USD';

    const slug = `${slugify(String(b.slug || name))}-${crypto.randomBytes(2).toString('hex')}`;
    const info = db
      .prepare(
        `INSERT INTO products (
          category_id, store_section, currency, name, slug, description, image_url, gallery_images_json,
          pricing_mode, base_price, original_price, min_quantity, stock_quantity, delivery_days,
          tax_rate, discount_percent, express_delivery_available, express_delivery_fee,
          is_featured, is_bestseller, is_trending, is_new_arrival, is_special_offer,
          allow_photo_upload, allow_custom_text, sizes_json, colors_json,
          is_published, is_available
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        categoryId,
        storeSection,
        currency,
        name,
        slug,
        String(b.description || ''),
        b.image_url ? String(b.image_url) : null,
        JSON.stringify(Array.isArray(b.gallery_images) ? b.gallery_images : []),
        String(b.pricing_mode || 'unconfigured'),
        b.base_price !== null && b.base_price !== undefined && b.base_price !== ''
          ? Number(b.base_price)
          : null,
        b.original_price !== null && b.original_price !== undefined && b.original_price !== ''
          ? Number(b.original_price)
          : null,
        Math.max(1, Number(b.min_quantity || 1)),
        Math.max(0, Number(b.stock_quantity ?? 25)),
        b.delivery_days ? Number(b.delivery_days) : null,
        Number(b.tax_rate || 0),
        Number(b.discount_percent || 0),
        b.express_delivery_available ? 1 : 0,
        Number(b.express_delivery_fee || 0),
        b.is_featured ? 1 : 0,
        b.is_bestseller ? 1 : 0,
        b.is_trending ? 1 : 0,
        b.is_new_arrival ? 1 : 0,
        b.is_special_offer ? 1 : 0,
        b.allow_photo_upload ? 1 : 0,
        b.allow_custom_text ? 1 : 0,
        JSON.stringify(Array.isArray(b.sizes) ? b.sizes : []),
        JSON.stringify(Array.isArray(b.colors) ? b.colors : []),
        b.is_published !== false && b.is_published !== 0 ? 1 : 0,
        b.is_available !== false && b.is_available !== 0 ? 1 : 0
      );

    const created = db
      .prepare(
        `SELECT p.*, pc.name AS category_name, pc.slug AS category_slug
         FROM products p JOIN product_categories pc ON pc.id = p.category_id WHERE p.id = ?`
      )
      .get(info.lastInsertRowid) as Record<string, unknown>;
    res.status(201).json({ product: mapProductRow(created, true) });
  });

  adminRouter.put('/products/:id', (req, res) => {
    const id = Number(req.params.id);
    const b = req.body || {};
    const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    db.prepare(
      `UPDATE products SET
        category_id = ?, store_section = ?, currency = ?, name = ?, description = ?,
        image_url = ?, gallery_images_json = ?, pricing_mode = ?, base_price = ?, original_price = ?,
        min_quantity = ?, stock_quantity = ?, delivery_days = ?, tax_rate = ?, discount_percent = ?,
        express_delivery_available = ?, express_delivery_fee = ?,
        is_featured = ?, is_bestseller = ?, is_trending = ?, is_new_arrival = ?, is_special_offer = ?,
        allow_photo_upload = ?, allow_custom_text = ?, sizes_json = ?, colors_json = ?,
        is_published = ?, is_available = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      Number(b.category_id ?? existing.category_id),
      b.store_section === 'gift_store' || b.store_section === 'studio'
        ? String(b.store_section)
        : String(existing.store_section || 'studio'),
      b.currency ? String(b.currency).toUpperCase() : String(existing.currency || 'USD'),
      String(b.name ?? existing.name).trim(),
      String(b.description ?? existing.description),
      b.image_url !== undefined ? (b.image_url ? String(b.image_url) : null) : existing.image_url,
      b.gallery_images !== undefined
        ? JSON.stringify(Array.isArray(b.gallery_images) ? b.gallery_images : [])
        : String(existing.gallery_images_json || '[]'),
      String(b.pricing_mode ?? existing.pricing_mode),
      b.base_price !== undefined
        ? b.base_price === null || b.base_price === ''
          ? null
          : Number(b.base_price)
        : existing.base_price,
      b.original_price !== undefined
        ? b.original_price === null || b.original_price === ''
          ? null
          : Number(b.original_price)
        : existing.original_price,
      Math.max(1, Number(b.min_quantity ?? existing.min_quantity)),
      b.stock_quantity !== undefined ? Math.max(0, Number(b.stock_quantity)) : Number(existing.stock_quantity ?? 25),
      b.delivery_days !== undefined ? (b.delivery_days ? Number(b.delivery_days) : null) : existing.delivery_days,
      Number(b.tax_rate ?? existing.tax_rate),
      Number(b.discount_percent ?? existing.discount_percent ?? 0),
      b.express_delivery_available !== undefined
        ? b.express_delivery_available
          ? 1
          : 0
        : Number(existing.express_delivery_available),
      Number(b.express_delivery_fee ?? existing.express_delivery_fee),
      b.is_featured !== undefined ? (b.is_featured ? 1 : 0) : Number(existing.is_featured || 0),
      b.is_bestseller !== undefined ? (b.is_bestseller ? 1 : 0) : Number(existing.is_bestseller || 0),
      b.is_trending !== undefined ? (b.is_trending ? 1 : 0) : Number(existing.is_trending || 0),
      b.is_new_arrival !== undefined ? (b.is_new_arrival ? 1 : 0) : Number(existing.is_new_arrival || 0),
      b.is_special_offer !== undefined ? (b.is_special_offer ? 1 : 0) : Number(existing.is_special_offer || 0),
      b.allow_photo_upload !== undefined ? (b.allow_photo_upload ? 1 : 0) : Number(existing.allow_photo_upload || 0),
      b.allow_custom_text !== undefined ? (b.allow_custom_text ? 1 : 0) : Number(existing.allow_custom_text || 0),
      b.sizes !== undefined ? JSON.stringify(Array.isArray(b.sizes) ? b.sizes : []) : String(existing.sizes_json || '[]'),
      b.colors !== undefined ? JSON.stringify(Array.isArray(b.colors) ? b.colors : []) : String(existing.colors_json || '[]'),
      b.is_published !== undefined ? (b.is_published ? 1 : 0) : Number(existing.is_published),
      b.is_available !== undefined ? (b.is_available ? 1 : 0) : Number(existing.is_available),
      id
    );

    const updated = db
      .prepare(
        `SELECT p.*, pc.name AS category_name, pc.slug AS category_slug
         FROM products p JOIN product_categories pc ON pc.id = p.category_id WHERE p.id = ?`
      )
      .get(id) as Record<string, unknown>;
    res.json({ product: mapProductRow(updated, true) });
  });

  adminRouter.delete('/products/:id', (req, res) => {
    db.prepare('DELETE FROM products WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  });

  // Product Reviews Moderation CRUD
  adminRouter.get('/product-reviews', (_req, res) => {
    const reviews = db
      .prepare(
        `SELECT pr.*, p.name AS product_name, p.slug AS product_slug
         FROM product_reviews pr
         JOIN products p ON p.id = pr.product_id
         ORDER BY pr.id DESC LIMIT 100`
      )
      .all();
    res.json({ reviews });
  });

  adminRouter.patch('/product-reviews/:id', (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM product_reviews WHERE id = ?').get(id) as
      | { product_id: number; is_published: number }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Review not found.' });
      return;
    }
    const isPublished = req.body?.is_published ? 1 : 0;
    db.prepare('UPDATE product_reviews SET is_published = ? WHERE id = ?').run(isPublished, id);
    recomputeProductRatingStats(existing.product_id);
    res.json({ review: db.prepare('SELECT * FROM product_reviews WHERE id = ?').get(id) });
  });

  adminRouter.delete('/product-reviews/:id', (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT product_id FROM product_reviews WHERE id = ?').get(id) as
      | { product_id: number }
      | undefined;
    db.prepare('DELETE FROM product_reviews WHERE id = ?').run(id);
    if (existing) recomputeProductRatingStats(existing.product_id);
    res.json({ ok: true });
  });

  adminRouter.post('/products/:id/options', (req, res) => {
    const productId = Number(req.params.id);
    const b = req.body || {};
    const optionLabel = String(b.option_label || '').trim();
    const optionKey = slugify(String(b.option_key || optionLabel)).replace(/-/g, '_');
    if (!optionLabel || !optionKey) {
      res.status(400).json({ error: 'Option label is required.' });
      return;
    }
    const info = db
      .prepare(
        `INSERT INTO product_options (product_id, option_key, option_label, option_type, is_required, choices_json, default_value, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        productId,
        optionKey,
        optionLabel,
        String(b.option_type || 'select'),
        b.is_required ? 1 : 0,
        JSON.stringify(Array.isArray(b.choices) ? b.choices : []),
        String(b.default_value || ''),
        Number(b.sort_order || 0)
      );
    res.status(201).json({
      option: db.prepare('SELECT * FROM product_options WHERE id = ?').get(info.lastInsertRowid),
    });
  });

  adminRouter.delete('/product-options/:id', (req, res) => {
    db.prepare('DELETE FROM product_options WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  });

  // Portfolio & Public Media Upload
  adminRouter.get('/portfolio', (_req, res) => {
    res.json({ items: db.prepare('SELECT * FROM portfolio_items ORDER BY id DESC').all() });
  });

  adminRouter.post('/portfolio', (req, res) => {
    const b = req.body || {};
    const title = String(b.title || '').trim();
    const category = String(b.category || '').trim();
    if (!title || !category) {
      res.status(400).json({ error: 'Title and category are required.' });
      return;
    }
    const info = db
      .prepare(
        `INSERT INTO portfolio_items (title, category, client_label, service_id, description, image_url, is_placeholder, is_published)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        title,
        category,
        String(b.client_label || ''),
        b.service_id ? Number(b.service_id) : null,
        String(b.description || ''),
        b.image_url ? String(b.image_url) : null,
        b.is_placeholder ? 1 : 0,
        b.is_published !== false && b.is_published !== 0 ? 1 : 0
      );
    res.status(201).json({
      item: db.prepare('SELECT * FROM portfolio_items WHERE id = ?').get(info.lastInsertRowid),
    });
  });

  adminRouter.put('/portfolio/:id', (req, res) => {
    const id = Number(req.params.id);
    const b = req.body || {};
    db.prepare(
      `UPDATE portfolio_items SET title = ?, category = ?, client_label = ?, description = ?, image_url = ?, is_placeholder = ?, is_published = ? WHERE id = ?`
    ).run(
      String(b.title || '').trim(),
      String(b.category || '').trim(),
      String(b.client_label || ''),
      String(b.description || ''),
      b.image_url ? String(b.image_url) : null,
      b.is_placeholder ? 1 : 0,
      b.is_published ? 1 : 0,
      id
    );
    res.json({ item: db.prepare('SELECT * FROM portfolio_items WHERE id = ?').get(id) });
  });

  adminRouter.delete('/portfolio/:id', (req, res) => {
    db.prepare('DELETE FROM portfolio_items WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  });

  adminRouter.post('/upload-public-image', (req, res) => {
    publicImageUpload.single('image')(req, res, (err) => {
      if (err || !req.file) {
        res.status(400).json({ error: err?.message || 'Image file is required.' });
        return;
      }
      if (!verifyMagicBytes(req.file.path, req.file.originalname)) {
        if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
        res.status(400).json({ error: 'Uploaded image failed magic-byte validation.' });
        return;
      }
      const allowedPurposes = new Set([
        'portfolio',
        'product_image',
        'blog_media',
        'page_media',
        'brand_asset',
        'invitation_media',
      ]);
      const rawPurpose = String(req.body?.purpose || 'portfolio').trim();
      const purpose = allowedPurposes.has(rawPurpose) ? rawPurpose : 'portfolio';
      const title = String(req.body?.title || '').trim().slice(0, 140);
      const altText = String(req.body?.alt_text || '').trim().slice(0, 240);
      const info = db
        .prepare(
          `INSERT INTO uploaded_files (order_id, uploader_role, file_purpose, original_name, stored_name, mime_type, size_bytes, is_public, alt_text, title)
           VALUES (NULL, 'admin', ?, ?, ?, ?, ?, 1, ?, ?)`
        )
        .run(
          purpose,
          req.file.originalname,
          path.basename(req.file.path),
          req.file.mimetype,
          req.file.size,
          altText,
          title
        );
      res.status(201).json({
        fileId: info.lastInsertRowid,
        url: `/api/public-media/${info.lastInsertRowid}`,
      });
    });
  });

  // Orders, Search, CSV Export, Status Updates, Info Request, Delivery, Refunds & Final Artwork Upload
  const buildAdminOrderWhere = (query: Record<string, unknown>) => {
    const orderType = typeof query.order_type === 'string' ? query.order_type.trim() : '';
    const status = typeof query.status === 'string' ? query.status.trim() : '';
    const paymentStatus = typeof query.payment_status === 'string' ? query.payment_status.trim() : '';
    const q = typeof query.q === 'string' ? query.q.trim() : '';
    const dateFrom = typeof query.date_from === 'string' ? query.date_from.trim() : '';
    const dateTo = typeof query.date_to === 'string' ? query.date_to.trim() : '';

    let where = ' WHERE 1=1';
    const params: unknown[] = [];
    if (orderType && orderType !== 'all') {
      where += ' AND order_type = ?';
      params.push(orderType);
    }
    if (status && status !== 'all') {
      where += ' AND status = ?';
      params.push(status);
    }
    if (paymentStatus && paymentStatus !== 'all') {
      if (paymentStatus === 'paid') {
        where += ` AND payment_status LIKE 'Paid%'`;
      } else if (paymentStatus === 'unpaid') {
        where += ` AND payment_status NOT LIKE 'Paid%' AND payment_status NOT LIKE 'Refund%'`;
      } else if (paymentStatus === 'refunded') {
        where += ` AND (payment_status LIKE 'Refund%' OR status = 'Refunded')`;
      } else {
        where += ' AND payment_status = ?';
        params.push(paymentStatus);
      }
    }
    if (q) {
      where +=
        ' AND (LOWER(order_number) LIKE ? OR LOWER(customer_email) LIKE ? OR LOWER(customer_name) LIKE ? OR LOWER(billing_email) LIKE ? OR LOWER(transaction_id) LIKE ?)';
      const pat = `%${q.toLowerCase()}%`;
      params.push(pat, pat, pat, pat, pat);
    }
    if (dateFrom) {
      where += ' AND date(created_at) >= date(?)';
      params.push(dateFrom);
    }
    if (dateTo) {
      where += ' AND date(created_at) <= date(?)';
      params.push(dateTo);
    }
    return { where, params };
  };

  adminRouter.get('/orders', (req, res) => {
    const { where, params } = buildAdminOrderWhere(req.query as Record<string, unknown>);
    const rows = db
      .prepare(`SELECT * FROM orders${where} ORDER BY id DESC`)
      .all(...params) as Array<Record<string, unknown>>;
    res.json({ orders: rows.map((r) => hydrateOrder(r, true)) });
  });

  adminRouter.get('/orders/export.csv', (req, res) => {
    const { where, params } = buildAdminOrderWhere(req.query as Record<string, unknown>);
    const rows = db
      .prepare(`SELECT * FROM orders${where} ORDER BY id DESC`)
      .all(...params) as Array<Record<string, unknown>>;

    const csvCell = (val: unknown) => {
      let str = String(val ?? '').replace(/\r?\n/g, ' ');
      if (/^[=+\-@\t\r]/.test(str)) {
        str = `'${str}`;
      }
      return `"${str.replace(/"/g, '""')}"`;
    };

    const headers = [
      'Order ID',
      'Order Type',
      'Customer Name',
      'Customer Email',
      'Phone',
      'Billing Name',
      'Billing Email',
      'Status',
      'Payment Status',
      'Payment Method',
      'Transaction ID',
      'Subtotal',
      'Discount',
      'Tax',
      'Total',
      'Currency',
      'Refund Amount',
      'Created At',
    ];

    const lines = [
      headers.map(csvCell).join(','),
      ...rows.map((r) =>
        [
          r.order_number,
          r.order_type,
          r.customer_name,
          r.customer_email,
          r.customer_phone,
          r.billing_name || r.customer_name,
          r.billing_email || r.customer_email,
          r.status,
          r.payment_status,
          r.payment_method || '',
          r.transaction_id || '',
          r.subtotal,
          r.discount_amount,
          r.tax_amount,
          r.total_amount,
          r.currency,
          r.refund_amount || 0,
          r.created_at,
        ]
          .map(csvCell)
          .join(',')
      ),
    ];

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="gurucraftpro-orders.csv"');
    res.send(lines.join('\r\n'));
  });

  adminRouter.get('/orders/:id', (req, res) => {
    const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(Number(req.params.id)) as
      | Record<string, unknown>
      | undefined;
    if (!row) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    res.json({ order: hydrateOrder(row, true) });
  });

  adminRouter.patch('/orders/:id', async (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    const nextStatus = req.body?.status ? (String(req.body.status) as OrderStatus) : null;
    if (nextStatus && !ORDER_STATUSES.includes(nextStatus)) {
      res.status(400).json({ error: 'Invalid order status.' });
      return;
    }
    const note = String(req.body?.statusNote || '').trim();
    const adminNotes =
      req.body?.admin_notes !== undefined
        ? String(req.body.admin_notes)
        : String(existing.admin_notes || '');
    const paymentStatus =
      req.body?.payment_status !== undefined
        ? String(req.body.payment_status)
        : String(existing.payment_status);
    const suppressEmail = req.body?.suppressEmail === true;

    const effectiveStatus = nextStatus || String(existing.status);
    const statusChanged = Boolean(nextStatus && nextStatus !== String(existing.status));

    db.transaction(() => {
      db.prepare(
        `UPDATE orders
         SET status = ?,
             admin_notes = ?,
             payment_status = ?,
             completed_at = CASE WHEN ? IN ('Completed', 'Delivered') THEN COALESCE(completed_at, datetime('now')) ELSE completed_at END,
             cancelled_at = CASE WHEN ? = 'Cancelled' THEN COALESCE(cancelled_at, datetime('now')) ELSE cancelled_at END,
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(effectiveStatus, adminNotes, paymentStatus, effectiveStatus, effectiveStatus, id);

      if (statusChanged) {
        db.prepare(
          `INSERT INTO order_status_history (order_id, previous_status, new_status, note, changed_by)
           VALUES (?, ?, ?, ?, ?)`
        ).run(
          id,
          String(existing.status),
          effectiveStatus,
          note || `Status updated to ${effectiveStatus}.`,
          req.adminUser!.email
        );
      }

      writeOrderAuditLog({
        orderId: id,
        orderNumber: String(existing.order_number),
        actorRole: 'admin',
        actorEmail: req.adminUser!.email,
        action: statusChanged ? 'order_status_updated' : 'order_notes_updated',
        details: {
          previousStatus: String(existing.status),
          newStatus: effectiveStatus,
          paymentStatus,
          note,
        },
      });
    })();

    if (statusChanged && !suppressEmail) {
      await notifyOrderStatusLifecycle({
        orderId: id,
        newStatus: effectiveStatus,
        note,
      }).catch(() => {});
    }

    const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as Record<
      string,
      unknown
    >;
    res.json({ order: hydrateOrder(updated, true) });
  });

  adminRouter.post('/orders/:id/request-info', async (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    const message = String(req.body?.message || '').trim();
    if (!message) {
      res.status(400).json({ error: 'Please specify what additional information is needed from the customer.' });
      return;
    }

    const prevStatus = String(existing.status);
    db.transaction(() => {
      db.prepare(
        `UPDATE orders
         SET status = 'Awaiting Customer Information',
             missing_info_request = ?,
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(message, id);

      db.prepare(
        `INSERT INTO order_status_history (order_id, previous_status, new_status, note, changed_by)
         VALUES (?, ?, 'Awaiting Customer Information', ?, ?)`
      ).run(id, prevStatus, `Information requested: ${message}`, req.adminUser!.email);

      writeOrderAuditLog({
        orderId: id,
        orderNumber: String(existing.order_number),
        actorRole: 'admin',
        actorEmail: req.adminUser!.email,
        action: 'missing_info_requested',
        details: { message },
      });
    })();

    await notifyOrderStatusLifecycle({
      orderId: id,
      newStatus: 'Awaiting Customer Information',
      note: message,
    }).catch(() => {});

    const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as Record<string, unknown>;
    res.json({ ok: true, order: hydrateOrder(updated, true) });
  });

  adminRouter.post('/orders/:id/customer-update', async (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    const message = String(req.body?.message || '').trim();
    const subject = String(req.body?.subject || `Update Regarding Order ${String(existing.order_number)}`).trim();
    if (!message) {
      res.status(400).json({ error: 'Message content is required.' });
      return;
    }

    db.prepare(
      `INSERT INTO order_status_history (order_id, previous_status, new_status, note, changed_by)
       VALUES (?, ?, ?, ?, ?)`
    ).run(id, String(existing.status), String(existing.status), `Customer email update: ${message}`, req.adminUser!.email);

    writeOrderAuditLog({
      orderId: id,
      orderNumber: String(existing.order_number),
      actorRole: 'admin',
      actorEmail: req.adminUser!.email,
      action: 'customer_update_sent',
      details: { subject, message },
    });

    const delivery = await notifyCustomerCustomUpdate({ orderId: id, subject, message });
    const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as Record<string, unknown>;
    res.json({ ok: delivery.ok, error: delivery.error, order: hydrateOrder(updated, true) });
  });

  adminRouter.post('/orders/:id/final-files', (req, res) => {
    const orderId = Number(req.params.id);
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as
      | Record<string, unknown>
      | undefined;
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    privateUpload.array('files', 6)(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err.message || 'Upload failed.' });
        return;
      }
      const files = (req.files as Express.Multer.File[]) || [];
      if (files.length === 0) {
        res.status(400).json({ error: 'Select at least one delivery file.' });
        return;
      }
      for (const f of files) {
        if (!verifyMagicBytes(f.path, f.originalname)) {
          for (const d of files) {
            if (fs.existsSync(d.path)) fs.unlinkSync(d.path);
          }
          res.status(400).json({ error: `File "${f.originalname}" failed content validation.` });
          return;
        }
      }
      for (const f of files) {
        db.prepare(
          `INSERT INTO uploaded_files (
            order_id, uploader_role, file_purpose, original_name, stored_name, mime_type, size_bytes, is_public
          ) VALUES (?, 'admin', 'final_artwork', ?, ?, ?, ?, 0)`
        ).run(orderId, f.originalname, path.basename(f.path), f.mimetype, f.size);
      }
      db.prepare(`UPDATE orders SET updated_at = datetime('now') WHERE id = ?`).run(orderId);
      writeOrderAuditLog({
        orderId,
        orderNumber: String(order.order_number),
        actorRole: 'admin',
        actorEmail: req.adminUser!.email,
        action: 'final_files_uploaded',
        details: { fileCount: files.length, fileNames: files.map((f) => f.originalname) },
      });
      const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Record<
        string,
        unknown
      >;
      res.json({ order: hydrateOrder(updated, true) });
    });
  });

  adminRouter.post('/orders/:id/send-delivery', async (req, res) => {
    const orderId = Number(req.params.id);
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as
      | Record<string, unknown>
      | undefined;
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    const finalFiles = db
      .prepare(
        `SELECT original_name FROM uploaded_files WHERE order_id = ? AND file_purpose = 'final_artwork' ORDER BY id ASC`
      )
      .all(orderId) as Array<{ original_name: string }>;

    if (finalFiles.length === 0) {
      res.status(400).json({
        error: 'Upload at least one final delivery file before sending the delivery notification.',
      });
      return;
    }

    const message = String(req.body?.message || '').trim();
    const markCompleted = req.body?.markCompleted !== false;
    const prevStatus = String(order.status);
    const nextStatus = markCompleted ? 'Completed' : prevStatus;

    db.transaction(() => {
      if (markCompleted) {
        db.prepare(
          `UPDATE orders
           SET status = 'Completed',
               completed_at = COALESCE(completed_at, datetime('now')),
               updated_at = datetime('now')
           WHERE id = ?`
        ).run(orderId);
      }

      db.prepare(
        `INSERT INTO order_status_history (order_id, previous_status, new_status, note, changed_by)
         VALUES (?, ?, ?, ?, ?)`
      ).run(
        orderId,
        prevStatus,
        nextStatus,
        `Final delivery notification sent (${finalFiles.length} file${finalFiles.length === 1 ? '' : 's'}).`,
        req.adminUser!.email
      );

      writeOrderAuditLog({
        orderId,
        orderNumber: String(order.order_number),
        actorRole: 'admin',
        actorEmail: req.adminUser!.email,
        action: 'final_delivery_email_sent',
        details: { fileNames: finalFiles.map((f) => f.original_name), message, markCompleted },
      });
    })();

    await notifyFinalDelivery({
      orderId,
      fileNames: finalFiles.map((f) => f.original_name),
      message,
    }).catch(() => {});

    const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Record<string, unknown>;
    res.json({ ok: true, order: hydrateOrder(updated, true) });
  });

  adminRouter.post('/orders/:id/cancel-refund', async (req, res) => {
    const orderId = Number(req.params.id);
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as
      | Record<string, unknown>
      | undefined;
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    const action = String(req.body?.action || '').trim();
    const reason = String(req.body?.reason || '').trim();
    const processGatewayRefund = Boolean(req.body?.processGatewayRefund);
    const requestedAmount = req.body?.refundAmount !== undefined ? Number(req.body.refundAmount) : 0;
    const effectiveRefundAmount =
      requestedAmount > 0 ? requestedAmount : Number(order.total_amount || 0);

    if (!['cancel', 'initiate_refund', 'complete_refund'].includes(action)) {
      res.status(400).json({ error: 'Valid action (cancel, initiate_refund, complete_refund) is required.' });
      return;
    }

    const prevStatus = String(order.status);

    if (action === 'cancel') {
      db.transaction(() => {
        db.prepare(
          `UPDATE orders
           SET status = 'Cancelled',
               refund_reason = CASE WHEN ? != '' THEN ? ELSE refund_reason END,
               cancelled_at = COALESCE(cancelled_at, datetime('now')),
               updated_at = datetime('now')
           WHERE id = ?`
        ).run(reason, reason, orderId);

        db.prepare(
          `INSERT INTO order_status_history (order_id, previous_status, new_status, note, changed_by)
           VALUES (?, ?, 'Cancelled', ?, ?)`
        ).run(orderId, prevStatus, reason || 'Order cancelled by studio admin.', req.adminUser!.email);

        writeOrderAuditLog({
          orderId,
          orderNumber: String(order.order_number),
          actorRole: 'admin',
          actorEmail: req.adminUser!.email,
          action: 'order_cancelled',
          details: { reason },
        });
      })();

      await notifyOrderStatusLifecycle({
        orderId,
        newStatus: 'Cancelled',
        note: reason,
      }).catch(() => {});

      const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Record<string, unknown>;
      res.json({ ok: true, order: hydrateOrder(updated, true) });
      return;
    }

    let gatewayRefundRef = `manual_${Date.now()}`;
    let gatewayCompletedImmediately = false;
    const latestPaidRow = db
      .prepare(
        `SELECT * FROM payments
         WHERE order_id = ? AND razorpay_payment_id IS NOT NULL AND status IN ('verified', 'captured', 'refunded')
         ORDER BY id DESC LIMIT 1`
      )
      .get(orderId) as { id: number; razorpay_payment_id: string } | undefined;

    if (action === 'initiate_refund') {
      if (processGatewayRefund && latestPaidRow?.razorpay_payment_id) {
        const rzpRef = await initiateRazorpayRefund({
          paymentId: latestPaidRow.razorpay_payment_id,
          amountMinor: Math.round(effectiveRefundAmount * 100),
          notes: {
            order_number: String(order.order_number),
            reason: reason || 'Admin initiated refund',
          },
        });
        if (!rzpRef.ok) {
          res.status(502).json({ error: rzpRef.error || 'Razorpay refund API failed.' });
          return;
        }
        gatewayRefundRef = rzpRef.refundId || gatewayRefundRef;
        gatewayCompletedImmediately = rzpRef.status === 'processed';
      }

      db.transaction(() => {
        if (latestPaidRow) {
          db.prepare(
            `UPDATE payments
             SET refund_status = ?, status = CASE WHEN ? = 1 THEN 'refunded' ELSE status END, updated_at = datetime('now')
             WHERE id = ?`
          ).run(
            gatewayCompletedImmediately ? 'processed' : 'initiated',
            gatewayCompletedImmediately ? 1 : 0,
            latestPaidRow.id
          );
        }

        const nextStatus = gatewayCompletedImmediately ? 'Refunded' : prevStatus;
        const nextPayStatus = gatewayCompletedImmediately
          ? latestPaidRow
            ? 'Refunded (Razorpay)'
            : 'Refunded'
          : 'Refund Initiated';

        db.prepare(
          `UPDATE orders
           SET status = ?,
               payment_status = ?,
               refund_amount = ?,
               refund_reason = ?,
               updated_at = datetime('now')
           WHERE id = ?`
        ).run(nextStatus, nextPayStatus, effectiveRefundAmount, reason, orderId);

        db.prepare(
          `INSERT INTO order_status_history (order_id, previous_status, new_status, note, changed_by)
           VALUES (?, ?, ?, ?, ?)`
        ).run(
          orderId,
          prevStatus,
          nextStatus,
          `Refund ${gatewayCompletedImmediately ? 'processed' : 'initiated'} (${gatewayRefundRef})${reason ? `: ${reason}` : ''}`,
          req.adminUser!.email
        );

        writeOrderAuditLog({
          orderId,
          orderNumber: String(order.order_number),
          actorRole: 'admin',
          actorEmail: req.adminUser!.email,
          action: gatewayCompletedImmediately ? 'refund_completed' : 'refund_initiated',
          details: {
            refundAmount: effectiveRefundAmount,
            reason,
            gatewayRefundRef,
            processGatewayRefund,
          },
        });
      })();

      await notifyRefundInitiated({
        orderId,
        refundAmount: effectiveRefundAmount,
        reason,
        refundRef: gatewayRefundRef,
      }).catch(() => {});

      if (gatewayCompletedImmediately) {
        await notifyRefundCompleted({
          orderId,
          refundAmount: effectiveRefundAmount,
          reason,
          refundRef: gatewayRefundRef,
        }).catch(() => {});
      }

      const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Record<string, unknown>;
      res.json({ ok: true, refundRef: gatewayRefundRef, order: hydrateOrder(updated, true) });
      return;
    }

    // complete_refund
    db.transaction(() => {
      if (latestPaidRow) {
        db.prepare(
          `UPDATE payments SET refund_status = 'processed', status = 'refunded', updated_at = datetime('now') WHERE id = ?`
        ).run(latestPaidRow.id);
      }

      db.prepare(
        `UPDATE orders
         SET status = 'Refunded',
             payment_status = ?,
             refund_amount = ?,
             refund_reason = CASE WHEN ? != '' THEN ? ELSE refund_reason END,
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(
        latestPaidRow ? 'Refunded (Razorpay)' : 'Refunded',
        effectiveRefundAmount,
        reason,
        reason,
        orderId
      );

      db.prepare(
        `INSERT INTO order_status_history (order_id, previous_status, new_status, note, changed_by)
         VALUES (?, ?, 'Refunded', ?, ?)`
      ).run(
        orderId,
        prevStatus,
        `Refund completed ($${effectiveRefundAmount.toFixed(2)})${reason ? `: ${reason}` : ''}`,
        req.adminUser!.email
      );

      writeOrderAuditLog({
        orderId,
        orderNumber: String(order.order_number),
        actorRole: 'admin',
        actorEmail: req.adminUser!.email,
        action: 'refund_completed',
        details: { refundAmount: effectiveRefundAmount, reason },
      });
    })();

    await notifyRefundCompleted({
      orderId,
      refundAmount: effectiveRefundAmount,
      reason,
      refundRef: `admin_complete_${orderId}`,
    }).catch(() => {});

    const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Record<string, unknown>;
    res.json({ ok: true, order: hydrateOrder(updated, true) });
  });

  adminRouter.post('/orders/:id/quotation', (req, res) => {
    const orderId = Number(req.params.id);
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as
      | Record<string, unknown>
      | undefined;
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const quotedAmount = Number(req.body?.quoted_amount);
    if (Number.isNaN(quotedAmount) || quotedAmount <= 0) {
      res.status(400).json({ error: 'Valid positive quotation amount is required.' });
      return;
    }
    const notes = String(req.body?.notes || '').trim();
    const validUntil = req.body?.valid_until ? String(req.body.valid_until) : null;
    const sendNow = req.body?.send !== false;
    const quoteStatus = sendNow ? 'Sent' : 'Draft';

    db.transaction(() => {
      const existingQ = db.prepare('SELECT id FROM quotations WHERE order_id = ?').get(orderId) as
        | { id: number }
        | undefined;
      if (existingQ) {
        db.prepare(
          `UPDATE quotations SET quoted_amount = ?, valid_until = ?, notes = ?, status = ?, updated_at = datetime('now') WHERE id = ?`
        ).run(quotedAmount, validUntil, notes, quoteStatus, existingQ.id);
      } else {
        db.prepare(
          `INSERT INTO quotations (order_id, quoted_amount, currency, valid_until, notes, status)
           VALUES (?, ?, 'USD', ?, ?, ?)`
        ).run(orderId, quotedAmount, validUntil, notes, quoteStatus);
      }

      if (sendNow) {
        db.prepare(
          `UPDATE orders SET status = 'Quotation Sent', pricing_status = 'Quoted', total_amount = ?, updated_at = datetime('now') WHERE id = ?`
        ).run(quotedAmount, orderId);
        db.prepare(
          `INSERT INTO order_status_history (order_id, previous_status, new_status, note, changed_by)
           VALUES (?, ?, 'Quotation Sent', ?, ?)`
        ).run(
          orderId,
          String(order.status),
          `Studio quotation issued for $${quotedAmount.toFixed(2)}.`,
          req.adminUser!.email
        );
      }
    })();

    const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Record<
      string,
      unknown
    >;
    res.json({ order: hydrateOrder(updated) });
  });

  // Customers, Files, Discounts, Content, SEO, Email & Security
  adminRouter.get('/customers', (_req, res) => {
    const customers = db
      .prepare(
        `SELECT c.id, c.email, c.full_name, c.phone, c.company_or_pen_name, c.created_at,
          COUNT(o.id) AS order_count, COALESCE(SUM(o.total_amount), 0) AS total_value
         FROM customers c
         LEFT JOIN orders o ON o.customer_id = c.id
         GROUP BY c.id
         ORDER BY c.id DESC`
      )
      .all();
    res.json({ customers });
  });

  adminRouter.get('/files', (_req, res) => {
    const files = db
      .prepare(
        `SELECT f.id, f.order_id, o.order_number, f.uploader_role, f.file_purpose, f.original_name,
                f.mime_type, f.size_bytes, f.is_public, f.alt_text, f.title, f.created_at, f.updated_at
         FROM uploaded_files f
         LEFT JOIN orders o ON o.id = f.order_id
         ORDER BY f.id DESC`
      )
      .all();
    res.json({ files });
  });

  adminRouter.delete('/files/:id', (req, res) => {
    const id = Number(req.params.id);
    const file = db.prepare('SELECT * FROM uploaded_files WHERE id = ?').get(id) as
      | { stored_name: string; is_public: number }
      | undefined;
    if (file) {
      const safePath = resolveSafeStoragePath(Boolean(file.is_public), file.stored_name);
      if (safePath && fs.existsSync(safePath)) {
        fs.unlinkSync(safePath);
      }
      db.prepare('DELETE FROM uploaded_files WHERE id = ?').run(id);
    }
    res.json({ ok: true });
  });

  adminRouter.get('/discounts', (_req, res) => {
    res.json({ discounts: db.prepare('SELECT * FROM discounts_offers ORDER BY id DESC').all() });
  });

  adminRouter.post('/discounts', (req, res) => {
    const b = req.body || {};
    const code = String(b.code || '').trim().toUpperCase();
    const title = String(b.title || '').trim();
    if (!code || !title) {
      res.status(400).json({ error: 'Promo code and title are required.' });
      return;
    }
    const info = db
      .prepare(
        `INSERT INTO discounts_offers (code, title, description, discount_type, discount_value, min_order_amount, usage_limit, start_at, end_at, is_active, applies_to)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        code,
        title,
        String(b.description || ''),
        String(b.discount_type || 'percent'),
        Number(b.discount_value || 0),
        Number(b.min_order_amount || 0),
        b.usage_limit !== undefined && b.usage_limit !== null && b.usage_limit !== '' ? Number(b.usage_limit) : null,
        b.start_at ? String(b.start_at) : null,
        b.end_at ? String(b.end_at) : null,
        b.is_active !== false && b.is_active !== 0 ? 1 : 0,
        String(b.applies_to || 'all')
      );
    res.status(201).json({
      discount: db.prepare('SELECT * FROM discounts_offers WHERE id = ?').get(info.lastInsertRowid),
    });
  });

  adminRouter.put('/discounts/:id', (req, res) => {
    const id = Number(req.params.id);
    const b = req.body || {};
    db.prepare(
      `UPDATE discounts_offers SET title = ?, description = ?, discount_type = ?, discount_value = ?, min_order_amount = ?, usage_limit = ?, start_at = ?, end_at = ?, is_active = ?, applies_to = ?
       WHERE id = ?`
    ).run(
      String(b.title || '').trim(),
      String(b.description || ''),
      String(b.discount_type || 'percent'),
      Number(b.discount_value || 0),
      Number(b.min_order_amount || 0),
      b.usage_limit !== undefined && b.usage_limit !== null && b.usage_limit !== '' ? Number(b.usage_limit) : null,
      b.start_at ? String(b.start_at) : null,
      b.end_at ? String(b.end_at) : null,
      b.is_active ? 1 : 0,
      String(b.applies_to || 'all'),
      id
    );
    res.json({ discount: db.prepare('SELECT * FROM discounts_offers WHERE id = ?').get(id) });
  });

  adminRouter.delete('/discounts/:id', (req, res) => {
    db.prepare('DELETE FROM discounts_offers WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  });

  adminRouter.put('/site-settings', (req, res) => {
    const { siteContent, seo, whatsappSettings, themeSettings } = req.body || {};
    const actor = req.adminUser!.email;
    if (siteContent && typeof siteContent === 'object') {
      db.prepare(
        `INSERT INTO site_settings (key, value_json, updated_at) VALUES ('site_content', ?, datetime('now'))
         ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')`
      ).run(JSON.stringify(siteContent));
      saveCmsRevision({
        entityType: 'site_setting',
        entityKey: 'site_content',
        snapshot: siteContent,
        changeSummary: 'Updated studio identity, branding, or hero copy',
        changedBy: actor,
      });
    }
    if (seo && typeof seo === 'object') {
      db.prepare(
        `INSERT INTO site_settings (key, value_json, updated_at) VALUES ('seo', ?, datetime('now'))
         ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')`
      ).run(JSON.stringify(seo));
      saveCmsRevision({
        entityType: 'site_setting',
        entityKey: 'seo',
        snapshot: seo,
        changeSummary: 'Updated global SEO metadata configuration',
        changedBy: actor,
      });
    }
    if (whatsappSettings && typeof whatsappSettings === 'object') {
      db.prepare(
        `INSERT INTO site_settings (key, value_json, updated_at) VALUES ('whatsapp_settings', ?, datetime('now'))
         ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')`
      ).run(JSON.stringify(whatsappSettings));
      saveCmsRevision({
        entityType: 'site_setting',
        entityKey: 'whatsapp_settings',
        snapshot: whatsappSettings,
        changeSummary: 'Updated WhatsApp concierge configuration',
        changedBy: actor,
      });
    }
    if (themeSettings && typeof themeSettings === 'object') {
      db.prepare(
        `INSERT INTO site_settings (key, value_json, updated_at) VALUES ('theme_settings', ?, datetime('now'))
         ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')`
      ).run(JSON.stringify(themeSettings));
    }
    res.json({ ok: true });
  });

  adminRouter.get('/email-status', (_req, res) => {
    const status = getEmailConfigStatus();
    const logs = db
      .prepare(
        `SELECT id, order_id, order_number, recipient_email, recipient_role, subject, purpose, event_key,
                provider, status, provider_message_id, error_message, retry_count, last_retry_at, created_at
         FROM email_delivery_logs ORDER BY id DESC LIMIT 100`
      )
      .all();
    res.json({ status, logs });
  });

  adminRouter.get('/email-logs', (req, res) => {
    const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const limit = Math.min(200, Math.max(10, Number(req.query.limit || 100)));

    let sql = `
      SELECT id, order_id, order_number, recipient_email, recipient_role, subject, purpose, event_key,
             provider, status, provider_message_id, error_message, retry_count, last_retry_at, created_at
      FROM email_delivery_logs WHERE 1=1`;
    const params: unknown[] = [];

    if (statusFilter === 'failed_group') {
      sql += ` AND status IN ('failed', 'unconfigured')`;
    } else if (statusFilter && statusFilter !== 'all') {
      sql += ` AND status = ?`;
      params.push(statusFilter);
    }

    if (q) {
      sql += ` AND (LOWER(recipient_email) LIKE ? OR LOWER(subject) LIKE ? OR LOWER(COALESCE(order_number, '')) LIKE ? OR LOWER(purpose) LIKE ?)`;
      const pat = `%${q}%`;
      params.push(pat, pat, pat, pat);
    }

    sql += ` ORDER BY id DESC LIMIT ?`;
    params.push(limit);

    const logs = db.prepare(sql).all(...params);
    res.json({ logs });
  });

  adminRouter.post('/email-logs/:id/resend', async (req, res) => {
    const logId = Number(req.params.id);
    if (!Number.isInteger(logId) || logId <= 0) {
      res.status(400).json({ error: 'Invalid email log ID.' });
      return;
    }

    const result = await resendEmailLogEntry(logId);
    const logRow = result.log as { order_id?: number | null; order_number?: string | null } | undefined;

    if (logRow?.order_id) {
      writeOrderAuditLog({
        orderId: Number(logRow.order_id),
        orderNumber: logRow.order_number ? String(logRow.order_number) : null,
        actorRole: 'admin',
        actorEmail: req.adminUser!.email,
        action: 'email_resent',
        details: { logId, ok: result.ok, error: result.error || null },
      });
    }

    if (!result.ok) {
      res.status(502).json({
        error: result.error || 'Failed to resend email notification.',
        ...result,
      });
      return;
    }

    res.json(result);
  });

  adminRouter.post('/email-test', async (req, res) => {
    const recipient = req.adminUser!.email;
    const result = await sendTransactionalEmail({
      to: recipient,
      subject: 'BookCraft Studio — Email Configuration Test',
      text: 'Your BookCraft Studio transactional email integration is verified and active.',
      html: '<p>Your <strong>BookCraft Studio</strong> transactional email integration is verified and active.</p>',
      purpose: 'admin_config_test',
      recipientRole: 'admin',
    });
    if (!result.ok) {
      res.status(502).json({ error: result.error || 'Failed to send test email.' });
      return;
    }
    res.json({ ok: true, provider: result.provider, messageId: result.messageId });
  });

  adminRouter.get('/accounts', (_req, res) => {
    const accounts = db
      .prepare('SELECT id, email, full_name, role, is_active, created_at, last_login_at FROM admin_accounts ORDER BY id ASC')
      .all();
    const sessions = db
      .prepare(
        `SELECT s.id, s.admin_id, a.email, s.expires_at, s.ip_address, s.created_at
         FROM admin_sessions s
         JOIN admin_accounts a ON a.id = s.admin_id
         WHERE datetime(s.expires_at) > datetime('now')
         ORDER BY s.id DESC`
      )
      .all();
    res.json({ accounts, sessions });
  });

  adminRouter.post('/accounts', (req, res) => {
    if (req.adminUser!.role !== 'super_admin') {
      res.status(403).json({ error: 'Only Super Admin can authorize new Admin accounts.' });
      return;
    }
    const email = String(req.body?.email || '').trim().toLowerCase();
    const fullName = String(req.body?.full_name || 'Studio Administrator').trim();
    const role = req.body?.role === 'super_admin' ? 'super_admin' : 'admin';
    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Valid email is required.' });
      return;
    }
    const existing = db.prepare('SELECT id FROM admin_accounts WHERE LOWER(email) = ?').get(email);
    if (existing) {
      res.status(409).json({ error: 'Admin email is already registered.' });
      return;
    }
    const info = db
      .prepare(`INSERT INTO admin_accounts (email, full_name, role, is_active) VALUES (?, ?, ?, 1)`)
      .run(email, fullName, role);
    res.status(201).json({
      account: db
        .prepare('SELECT id, email, full_name, role, is_active, created_at FROM admin_accounts WHERE id = ?')
        .get(info.lastInsertRowid),
    });
  });

  adminRouter.patch('/accounts/:id', (req, res) => {
    if (req.adminUser!.role !== 'super_admin') {
      res.status(403).json({ error: 'Only Super Admin can modify Admin accounts.' });
      return;
    }
    const id = Number(req.params.id);
    if (id === req.adminUser!.id && req.body?.is_active === 0) {
      res.status(400).json({ error: 'You cannot deactivate your own active Admin account.' });
      return;
    }
    const isActive = req.body?.is_active ? 1 : 0;
    db.prepare('UPDATE admin_accounts SET is_active = ? WHERE id = ?').run(isActive, id);
    if (!isActive) {
      db.prepare('DELETE FROM admin_sessions WHERE admin_id = ?').run(id);
    }
    res.json({ ok: true });
  });

  adminRouter.post('/auth/change-password', (req, res) => {
    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || '');
    const account = db
      .prepare('SELECT id, email, full_name, password_hash FROM admin_accounts WHERE id = ?')
      .get(req.adminUser!.id) as
      | { id: number; email: string; full_name: string; password_hash: string }
      | undefined;

    if (!account) {
      res.status(404).json({ error: 'Admin account not found.' });
      return;
    }

    const envAdminPassword = (process.env.ADMIN_PASSWORD || '').trim();
    const hasHash = Boolean(account.password_hash);
    if (hasHash || envAdminPassword) {
      const validCurrent = hasHash
        ? verifyPassword(currentPassword, account.password_hash)
        : timingSafeStringEqual(currentPassword, envAdminPassword);
      if (!validCurrent) {
        recordSecurityAuditEvent({
          actorRole: 'admin',
          actorId: account.id,
          actorEmail: account.email,
          eventType: 'admin_change_password_failed',
          severity: 'warning',
          req,
        });
        res.status(401).json({ error: 'Current password is incorrect.' });
        return;
      }
    }

    if (!/^(?=.*[A-Za-z])(?=.*[\d\W_]).{10,}$/.test(newPassword)) {
      res.status(400).json({
        error:
          'New password must be at least 10 characters and include at least one letter and one number or symbol.',
      });
      return;
    }

    const newHash = hashPassword(newPassword);
    db.transaction(() => {
      db.prepare(
        `UPDATE admin_accounts SET password_hash = ?, password_updated_at = datetime('now') WHERE id = ?`
      ).run(newHash, account.id);
      db.prepare('DELETE FROM admin_sessions WHERE admin_id = ?').run(account.id);
    })();

    const freshToken = createAdminSession(account.id, req);
    setSessionCookie(req, res, ADMIN_COOKIE_NAME, freshToken, 8 * 60 * 60);

    recordSecurityAuditEvent({
      actorRole: 'admin',
      actorId: account.id,
      actorEmail: account.email,
      eventType: 'admin_password_changed',
      severity: 'info',
      req,
    });

    const pwdTmpl = buildAdminPasswordChangedEmailTemplate({
      adminName: account.full_name,
      ipAddress: getClientIp(req),
      timestampIso: new Date().toISOString(),
    });
    void sendTransactionalEmail({
      to: account.email,
      subject: pwdTmpl.subject,
      html: pwdTmpl.html,
      text: pwdTmpl.text,
      purpose: 'admin_password_changed',
      recipientRole: 'admin',
    }).catch(() => {});

    res.json({
      ok: true,
      token: freshToken,
      message: 'Admin password updated and prior sessions revoked.',
    });
  });

  adminRouter.get('/security-logs', (req, res) => {
    const severity = typeof req.query.severity === 'string' ? req.query.severity.trim() : '';
    const limit = Math.min(200, Math.max(10, Number(req.query.limit || 100)));
    let sql = 'SELECT * FROM security_audit_logs WHERE 1=1';
    const params: unknown[] = [];
    if (severity && ['info', 'warning', 'critical'].includes(severity)) {
      sql += ' AND severity = ?';
      params.push(severity);
    }
    sql += ' ORDER BY id DESC LIMIT ?';
    params.push(limit);
    res.json({ logs: db.prepare(sql).all(...params) });
  });

  adminRouter.get('/trusted-devices', (_req, res) => {
    const devices = db
      .prepare(
        `SELECT d.id, d.admin_id, a.email, d.device_label, d.ip_address, d.user_agent,
                d.expires_at, d.last_used_at, d.created_at
         FROM admin_trusted_devices d
         JOIN admin_accounts a ON a.id = d.admin_id
         WHERE datetime(d.expires_at) > datetime('now')
         ORDER BY d.id DESC`
      )
      .all();
    res.json({ devices });
  });

  adminRouter.delete('/trusted-devices/:id', (req, res) => {
    const id = Number(req.params.id);
    db.prepare('DELETE FROM admin_trusted_devices WHERE id = ?').run(id);
    recordSecurityAuditEvent({
      actorRole: 'admin',
      actorId: req.adminUser!.id,
      actorEmail: req.adminUser!.email,
      eventType: 'admin_trusted_device_revoked',
      severity: 'info',
      req,
      details: { deviceId: id },
    });
    res.json({ ok: true });
  });

  adminRouter.delete('/sessions/:id', (req, res) => {
    db.prepare('DELETE FROM admin_sessions WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  });

  registerCmsAndBackupRoutes(router, adminRouter);
  router.use('/admin', adminRouter);
  registerUpgradeRoutes(router);
  registerMarketplaceRoutes(router);
  registerPromptRoutes(router);

  return router;
}
