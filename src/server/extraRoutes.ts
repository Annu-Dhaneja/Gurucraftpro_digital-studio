import crypto from 'crypto';
import express, { type Request, type Response } from 'express';
import type { InvitationDesign } from '../shared/types.ts';
import { requireAdmin, requireCustomer } from './auth.ts';
import { db } from './db.ts';
import {
  notifyPaymentFailed,
  notifyPaymentSuccess,
  writeOrderAuditLog,
} from './orderNotifications.ts';
import {
  createRazorpayGatewayOrder,
  getRazorpayConfigStatus,
  verifyRazorpayPaymentSignature,
} from './razorpay.ts';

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

export function mapInvitationRow(row: Record<string, unknown>): InvitationDesign {
  return {
    id: Number(row.id),
    category_id: Number(row.category_id),
    category_name: row.category_name ? String(row.category_name) : undefined,
    category_slug: row.category_slug ? String(row.category_slug) : undefined,
    title: String(row.title),
    slug: String(row.slug),
    short_description: String(row.short_description || ''),
    full_description: String(row.full_description || ''),
    style_tag: String(row.style_tag || 'Royal Editorial'),
    orientation: row.orientation === 'landscape' ? 'landscape' : 'portrait',
    supported_formats: safeJsonParse(String(row.supported_formats_json || '["digital"]'), ['digital']),
    format_prices: safeJsonParse(String(row.format_prices_json || '{}'), {}),
    pricing_mode: String(row.pricing_mode || 'fixed') as InvitationDesign['pricing_mode'],
    base_price: row.base_price !== null && row.base_price !== undefined ? Number(row.base_price) : null,
    currency: String(row.currency || 'USD'),
    delivery_days:
      row.delivery_days !== null && row.delivery_days !== undefined ? Number(row.delivery_days) : null,
    revision_policy: String(row.revision_policy || ''),
    extra_revision_fee: Number(row.extra_revision_fee || 0),
    urgent_delivery_available: Number(row.urgent_delivery_available || 0),
    urgent_delivery_fee: Number(row.urgent_delivery_fee || 0),
    preview_image: row.preview_image ? String(row.preview_image) : null,
    image_alt: String(row.image_alt || ''),
    default_headline: String(row.default_headline || ''),
    default_names: String(row.default_names || ''),
    default_date_line: String(row.default_date_line || ''),
    default_venue_line: String(row.default_venue_line || ''),
    default_palette_hex: String(row.default_palette_hex || '#080B18'),
    default_accent_hex: String(row.default_accent_hex || '#C6A46A'),
    seo_title: String(row.seo_title || ''),
    seo_description: String(row.seo_description || ''),
    focus_keyword: String(row.focus_keyword || ''),
    noindex: Number(row.noindex || 0),
    is_featured: Number(row.is_featured || 0),
    is_published: Number(row.is_published || 0),
    is_available: Number(row.is_available || 0),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

export function registerUpgradeRoutes(router: express.Router): void {
  // =========================================================================
  // PUBLIC INVITATION STUDIO, SOCIAL, WHATSAPP, THEME, FAQs & REDIRECTS
  // =========================================================================
  router.get('/invitation-categories', (_req, res) => {
    const categories = db
      .prepare('SELECT * FROM invitation_categories WHERE is_active = 1 ORDER BY display_order ASC, id ASC')
      .all();
    res.json({ categories });
  });

  router.get('/invitations', (req, res) => {
    const categorySlug = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    let sql = `
      SELECT i.*, ic.name AS category_name, ic.slug AS category_slug
      FROM invitations i
      JOIN invitation_categories ic ON ic.id = i.category_id
      WHERE i.is_published = 1 AND ic.is_active = 1
    `;
    const params: unknown[] = [];
    if (categorySlug && categorySlug !== 'all') {
      sql += ` AND ic.slug = ?`;
      params.push(categorySlug);
    }
    sql += ` ORDER BY i.is_featured DESC, i.id ASC`;
    const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
    res.json({ invitations: rows.map(mapInvitationRow) });
  });

  router.get('/invitations/:slug', (req, res) => {
    const row = db
      .prepare(
        `SELECT i.*, ic.name AS category_name, ic.slug AS category_slug
         FROM invitations i
         JOIN invitation_categories ic ON ic.id = i.category_id
         WHERE i.slug = ? AND i.is_published = 1 AND ic.is_active = 1`
      )
      .get(req.params.slug) as Record<string, unknown> | undefined;

    if (!row) {
      res.status(404).json({ error: 'Invitation design not found.' });
      return;
    }
    res.json({ invitation: mapInvitationRow(row) });
  });

  router.get('/social-links', (_req, res) => {
    const links = db
      .prepare('SELECT * FROM social_links WHERE is_active = 1 ORDER BY sort_order ASC, id ASC')
      .all();
    res.json({ links });
  });

  router.get('/social-gallery', (_req, res) => {
    const items = db
      .prepare('SELECT * FROM social_gallery WHERE is_published = 1 ORDER BY sort_order ASC, id DESC')
      .all();
    res.json({ items });
  });

  router.get('/faqs', (_req, res) => {
    const faqs = db
      .prepare('SELECT * FROM faqs WHERE is_published = 1 ORDER BY sort_order ASC, id ASC')
      .all();
    res.json({ faqs });
  });

  router.get('/seo-redirects', (_req, res) => {
    const redirects = db
      .prepare('SELECT id, from_path, to_path, status_code FROM seo_redirects WHERE is_active = 1')
      .all();
    res.json({ redirects });
  });

  router.post('/whatsapp/track', (req, res) => {
    const wsRow = db
      .prepare(`SELECT value_json FROM site_settings WHERE key = 'whatsapp_settings'`)
      .get() as { value_json: string } | undefined;
    const ws = safeJsonParse<{ trackInquiries?: boolean }>(wsRow?.value_json, {});
    if (ws.trackInquiries === false) {
      res.json({ ok: true, tracked: false });
      return;
    }

    const contextType = String(req.body?.contextType || 'general').slice(0, 60);
    const contextLabel = String(req.body?.contextLabel || '').slice(0, 140);
    const pagePath = String(req.body?.pagePath || '/').slice(0, 200);
    const messagePreview = String(req.body?.messagePreview || '').slice(0, 300);

    db.prepare(
      `INSERT INTO whatsapp_inquiries (context_type, context_label, page_path, message_preview)
       VALUES (?, ?, ?, ?)`
    ).run(contextType, contextLabel, pagePath, messagePreview);

    res.status(201).json({ ok: true, tracked: true });
  });

  // =========================================================================
  // RAZORPAY CLIENT & ORDER CHECKOUT PAYMENTS (NEVER EXPOSES SECRET)
  // =========================================================================
  router.get('/payments/config', (_req, res) => {
    const spRow = db
      .prepare(`SELECT value_json FROM site_settings WHERE key = 'store_payment_settings'`)
      .get() as { value_json: string } | undefined;
    const sp = safeJsonParse<{ codEnabled?: boolean; codMaxAmount?: number }>(spRow?.value_json, {
      codEnabled: true,
      codMaxAmount: 25000,
    });
    res.json({
      ...getRazorpayConfigStatus(),
      codEnabled: Boolean(sp.codEnabled),
      codMaxAmount: Number(sp.codMaxAmount ?? 25000),
    });
  });

  router.post('/payments/razorpay/create-order', requireCustomer, async (req, res) => {
    const config = getRazorpayConfigStatus();
    if (!config.configured || !config.keyId) {
      res.status(503).json({
        error: 'Razorpay payment gateway is not configured yet. Please contact studio admin.',
        missingVariables: config.missingVariables,
      });
      return;
    }

    const orderNumber = String(req.body?.orderNumber || '').trim();
    if (!orderNumber) {
      res.status(400).json({ error: 'Order number is required.' });
      return;
    }

    const order = db
      .prepare('SELECT * FROM orders WHERE order_number = ? AND customer_id = ?')
      .get(orderNumber, req.customerUser!.id) as Record<string, unknown> | undefined;

    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    if (String(order.payment_status).startsWith('Paid')) {
      res.status(400).json({ error: 'This order has already been paid.' });
      return;
    }

    const amount = Number(order.total_amount || 0);
    const pricingStatus = String(order.pricing_status);
    if (pricingStatus === 'Quote Requested' || amount <= 0) {
      res.status(400).json({
        error: 'Order amount must be calculated or quoted before online payment.',
      });
      return;
    }

    try {
      const currency = String(order.currency || 'USD').toUpperCase();
      const gatewayOrder = await createRazorpayGatewayOrder({
        amount,
        currency,
        receipt: orderNumber,
        notes: {
          order_number: orderNumber,
          customer_email: String(order.customer_email || ''),
        },
      });

      db.prepare(
        `INSERT INTO payments (
          order_id, gateway, mode, razorpay_order_id, amount, currency, status
        ) VALUES (?, 'razorpay', ?, ?, ?, ?, 'created')`
      ).run(Number(order.id), config.mode, gatewayOrder.id, amount, currency);

      db.prepare(
        `UPDATE orders SET payment_status = 'Awaiting Payment', updated_at = datetime('now') WHERE id = ?`
      ).run(Number(order.id));

      res.status(201).json({
        keyId: config.keyId,
        mode: config.mode,
        razorpayOrderId: gatewayOrder.id,
        amountMinor: gatewayOrder.amount,
        currency: gatewayOrder.currency,
        orderNumber,
        customerName: String(order.customer_name),
        customerEmail: String(order.customer_email),
        customerPhone: String(order.customer_phone || ''),
      });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to initiate Razorpay payment.',
      });
    }
  });

  router.post('/payments/razorpay/verify', requireCustomer, async (req, res) => {
    const orderNumber = String(req.body?.orderNumber || '').trim();
    const razorpay_order_id = String(req.body?.razorpay_order_id || '').trim();
    const razorpay_payment_id = String(req.body?.razorpay_payment_id || '').trim();
    const razorpay_signature = String(req.body?.razorpay_signature || '').trim();

    if (!orderNumber || !razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      res.status(400).json({ error: 'Missing Razorpay payment verification parameters.' });
      return;
    }

    const order = db
      .prepare('SELECT * FROM orders WHERE order_number = ? AND customer_id = ?')
      .get(orderNumber, req.customerUser!.id) as Record<string, unknown> | undefined;

    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    const paymentRow = db
      .prepare('SELECT * FROM payments WHERE razorpay_order_id = ? AND order_id = ?')
      .get(razorpay_order_id, Number(order.id)) as { id: number; status: string } | undefined;

    if (!paymentRow) {
      res.status(404).json({ error: 'Payment session not found for this order.' });
      return;
    }

    const valid = verifyRazorpayPaymentSignature({
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    });

    if (!valid) {
      db.prepare(
        `UPDATE payments SET status = 'signature_failed', error_reason = 'Invalid HMAC signature', updated_at = datetime('now') WHERE id = ?`
      ).run(paymentRow.id);
      writeOrderAuditLog({
        orderId: Number(order.id),
        orderNumber,
        actorRole: 'customer',
        actorEmail: req.customerUser!.email,
        action: 'payment_signature_failed',
        details: { razorpay_order_id, razorpay_payment_id },
      });
      res.status(400).json({ error: 'Payment signature verification failed.' });
      return;
    }

    const alreadyPaid =
      String(order.payment_status).startsWith('Paid') &&
      (paymentRow.status === 'verified' || paymentRow.status === 'captured');

    if (alreadyPaid) {
      res.json({
        ok: true,
        alreadyPaid: true,
        paymentStatus: 'Paid (Razorpay)',
        razorpay_payment_id,
      });
      return;
    }

    db.transaction(() => {
      db.prepare(
        `UPDATE payments
         SET razorpay_payment_id = ?, razorpay_signature = ?, status = 'verified',
             method = COALESCE(method, 'razorpay'), updated_at = datetime('now')
         WHERE id = ?`
      ).run(razorpay_payment_id, razorpay_signature, paymentRow.id);

      const prevStatus = String(order.status || 'Pending Payment');
      const nextStatus = ['Pending Payment', 'Payment Failed', 'New'].includes(prevStatus)
        ? 'Payment Confirmed'
        : prevStatus;

      db.prepare(
        `UPDATE orders
         SET payment_status = 'Paid (Razorpay)',
             status = ?,
             transaction_id = ?,
             payment_method = COALESCE(NULLIF(payment_method, ''), 'razorpay'),
             paid_at = COALESCE(paid_at, datetime('now')),
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(nextStatus, razorpay_payment_id, Number(order.id));

      db.prepare(
        `INSERT INTO order_status_history (order_id, previous_status, new_status, note, changed_by)
         VALUES (?, ?, ?, ?, ?)`
      ).run(
        Number(order.id),
        prevStatus,
        nextStatus,
        `Razorpay payment verified (${razorpay_payment_id}).`,
        req.customerUser!.full_name
      );

      writeOrderAuditLog({
        orderId: Number(order.id),
        orderNumber,
        actorRole: 'customer',
        actorEmail: req.customerUser!.email,
        action: 'payment_verified',
        details: { razorpay_order_id, razorpay_payment_id },
      });
    })();

    await notifyPaymentSuccess({
      orderId: Number(order.id),
      transactionId: razorpay_payment_id,
      paymentMethod: 'Razorpay',
    }).catch(() => {});

    res.json({
      ok: true,
      alreadyPaid: false,
      paymentStatus: 'Paid (Razorpay)',
      razorpay_payment_id,
    });
  });

  router.post('/payments/razorpay/failed', requireCustomer, async (req, res) => {
    const orderNumber = String(req.body?.orderNumber || '').trim();
    const razorpay_order_id = String(req.body?.razorpay_order_id || '').trim();
    const razorpay_payment_id = String(req.body?.razorpay_payment_id || '').trim();
    const error_description = String(req.body?.error_description || 'Payment failed in Razorpay checkout.').trim();

    if (!orderNumber || !razorpay_order_id) {
      res.status(400).json({ error: 'Order number and Razorpay order ID are required.' });
      return;
    }

    const order = db
      .prepare('SELECT * FROM orders WHERE order_number = ? AND customer_id = ?')
      .get(orderNumber, req.customerUser!.id) as Record<string, unknown> | undefined;

    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    if (String(order.payment_status).startsWith('Paid')) {
      res.json({ ok: true, skipped: true });
      return;
    }

    const paymentRow = db
      .prepare('SELECT * FROM payments WHERE razorpay_order_id = ? AND order_id = ?')
      .get(razorpay_order_id, Number(order.id)) as { id: number } | undefined;

    if (!paymentRow) {
      res.status(404).json({ error: 'Payment session not found.' });
      return;
    }

    const prevStatus = String(order.status || 'Pending Payment');
    const nextStatus = ['Pending Payment', 'New'].includes(prevStatus) ? 'Payment Failed' : prevStatus;

    db.transaction(() => {
      db.prepare(
        `UPDATE payments
         SET razorpay_payment_id = COALESCE(NULLIF(?, ''), razorpay_payment_id),
             status = 'failed',
             error_reason = ?,
             updated_at = datetime('now')
         WHERE id = ? AND status NOT IN ('verified', 'captured', 'refunded')`
      ).run(razorpay_payment_id, error_description, paymentRow.id);

      db.prepare(
        `UPDATE orders
         SET payment_status = 'Payment Failed', status = ?, updated_at = datetime('now')
         WHERE id = ? AND payment_status NOT LIKE 'Paid%'`
      ).run(nextStatus, Number(order.id));

      db.prepare(
        `INSERT INTO order_status_history (order_id, previous_status, new_status, note, changed_by)
         VALUES (?, ?, ?, ?, ?)`
      ).run(
        Number(order.id),
        prevStatus,
        nextStatus,
        `Payment failed: ${error_description}`,
        req.customerUser!.full_name
      );

      writeOrderAuditLog({
        orderId: Number(order.id),
        orderNumber,
        actorRole: 'customer',
        actorEmail: req.customerUser!.email,
        action: 'payment_failed',
        details: { razorpay_order_id, razorpay_payment_id, error_description },
      });
    })();

    await notifyPaymentFailed({
      orderId: Number(order.id),
      reason: error_description,
      attemptRef: razorpay_payment_id || razorpay_order_id,
    }).catch(() => {});

    res.json({ ok: true, paymentStatus: 'Payment Failed', status: nextStatus });
  });

  // =========================================================================
  // PROTECTED ADMIN ROUTES FOR UPGRADE MODULES
  // =========================================================================
  const adminRouter = express.Router();
  adminRouter.use(requireAdmin);

  // Invitation Categories CRUD
  adminRouter.get('/invitation-categories', (_req, res) => {
    res.json({
      categories: db
        .prepare('SELECT * FROM invitation_categories ORDER BY display_order ASC, id ASC')
        .all(),
    });
  });

  adminRouter.post('/invitation-categories', (req, res) => {
    const b = req.body || {};
    const name = String(b.name || '').trim();
    if (!name) {
      res.status(400).json({ error: 'Category name is required.' });
      return;
    }
    const slug = slugify(String(b.slug || name));
    const info = db
      .prepare(
        `INSERT INTO invitation_categories (name, slug, description, seo_title, seo_description, display_order, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        name,
        slug,
        String(b.description || ''),
        String(b.seo_title || ''),
        String(b.seo_description || ''),
        Number(b.display_order || 0),
        b.is_active === false || b.is_active === 0 ? 0 : 1
      );
    res.status(201).json({
      category: db.prepare('SELECT * FROM invitation_categories WHERE id = ?').get(info.lastInsertRowid),
    });
  });

  adminRouter.put('/invitation-categories/:id', (req, res) => {
    const id = Number(req.params.id);
    const b = req.body || {};
    const name = String(b.name || '').trim();
    if (!name) {
      res.status(400).json({ error: 'Category name is required.' });
      return;
    }
    db.prepare(
      `UPDATE invitation_categories SET name = ?, description = ?, seo_title = ?, seo_description = ?, display_order = ?, is_active = ? WHERE id = ?`
    ).run(
      name,
      String(b.description || ''),
      String(b.seo_title || ''),
      String(b.seo_description || ''),
      Number(b.display_order || 0),
      b.is_active ? 1 : 0,
      id
    );
    res.json({ category: db.prepare('SELECT * FROM invitation_categories WHERE id = ?').get(id) });
  });

  adminRouter.delete('/invitation-categories/:id', (req, res) => {
    db.prepare('DELETE FROM invitation_categories WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  });

  // Invitations CRUD
  adminRouter.get('/invitations', (_req, res) => {
    const rows = db
      .prepare(
        `SELECT i.*, ic.name AS category_name, ic.slug AS category_slug
         FROM invitations i
         JOIN invitation_categories ic ON ic.id = i.category_id
         ORDER BY i.is_featured DESC, i.id ASC`
      )
      .all() as Array<Record<string, unknown>>;
    res.json({ invitations: rows.map(mapInvitationRow) });
  });

  adminRouter.post('/invitations', (req, res) => {
    const b = req.body || {};
    const title = String(b.title || '').trim();
    const categoryId = Number(b.category_id);
    if (!title || !categoryId) {
      res.status(400).json({ error: 'Invitation title and category are required.' });
      return;
    }
    const slug = `${slugify(String(b.slug || title))}-${crypto.randomBytes(2).toString('hex')}`;
    const info = db
      .prepare(
        `INSERT INTO invitations (
          category_id, title, slug, short_description, full_description,
          style_tag, orientation, supported_formats_json, format_prices_json,
          pricing_mode, base_price, currency, delivery_days, revision_policy,
          extra_revision_fee, urgent_delivery_available, urgent_delivery_fee,
          preview_image, image_alt, default_headline, default_names,
          default_date_line, default_venue_line, default_palette_hex, default_accent_hex,
          seo_title, seo_description, focus_keyword, noindex, is_featured, is_published, is_available
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        categoryId,
        title,
        slug,
        String(b.short_description || ''),
        String(b.full_description || ''),
        String(b.style_tag || 'Royal Editorial'),
        b.orientation === 'landscape' ? 'landscape' : 'portrait',
        JSON.stringify(Array.isArray(b.supported_formats) ? b.supported_formats : ['digital', 'printable']),
        JSON.stringify(b.format_prices && typeof b.format_prices === 'object' ? b.format_prices : {}),
        String(b.pricing_mode || 'fixed'),
        b.base_price !== null && b.base_price !== undefined && b.base_price !== ''
          ? Number(b.base_price)
          : null,
        String(b.currency || 'USD'),
        b.delivery_days ? Number(b.delivery_days) : 3,
        String(b.revision_policy || '2 revision rounds included.'),
        Number(b.extra_revision_fee || 20),
        b.urgent_delivery_available ? 1 : 0,
        Number(b.urgent_delivery_fee || 35),
        b.preview_image ? String(b.preview_image) : null,
        String(b.image_alt || ''),
        String(b.default_headline || 'Together With Their Families'),
        String(b.default_names || 'Aarav & Ananya'),
        String(b.default_date_line || 'Saturday · 6:30 PM'),
        String(b.default_venue_line || 'The Grand Conservatory'),
        String(b.default_palette_hex || '#080B18'),
        String(b.default_accent_hex || '#C6A46A'),
        String(b.seo_title || ''),
        String(b.seo_description || ''),
        String(b.focus_keyword || ''),
        b.noindex ? 1 : 0,
        b.is_featured ? 1 : 0,
        b.is_published !== false && b.is_published !== 0 ? 1 : 0,
        b.is_available !== false && b.is_available !== 0 ? 1 : 0
      );

    const created = db
      .prepare(
        `SELECT i.*, ic.name AS category_name, ic.slug AS category_slug
         FROM invitations i JOIN invitation_categories ic ON ic.id = i.category_id WHERE i.id = ?`
      )
      .get(info.lastInsertRowid) as Record<string, unknown>;
    res.status(201).json({ invitation: mapInvitationRow(created) });
  });

  adminRouter.put('/invitations/:id', (req, res) => {
    const id = Number(req.params.id);
    const b = req.body || {};
    const existing = db.prepare('SELECT * FROM invitations WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Invitation not found.' });
      return;
    }

    db.prepare(
      `UPDATE invitations SET
        category_id = ?, title = ?, short_description = ?, full_description = ?,
        style_tag = ?, orientation = ?, supported_formats_json = ?, format_prices_json = ?,
        pricing_mode = ?, base_price = ?, delivery_days = ?, revision_policy = ?,
        extra_revision_fee = ?, urgent_delivery_available = ?, urgent_delivery_fee = ?,
        preview_image = ?, image_alt = ?, seo_title = ?, seo_description = ?,
        focus_keyword = ?, noindex = ?, is_featured = ?, is_published = ?, is_available = ?,
        updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      Number(b.category_id ?? existing.category_id),
      String(b.title ?? existing.title).trim(),
      String(b.short_description ?? existing.short_description),
      String(b.full_description ?? existing.full_description),
      String(b.style_tag ?? existing.style_tag),
      b.orientation !== undefined
        ? b.orientation === 'landscape'
          ? 'landscape'
          : 'portrait'
        : String(existing.orientation),
      b.supported_formats
        ? JSON.stringify(b.supported_formats)
        : String(existing.supported_formats_json),
      b.format_prices ? JSON.stringify(b.format_prices) : String(existing.format_prices_json),
      String(b.pricing_mode ?? existing.pricing_mode),
      b.base_price !== undefined
        ? b.base_price === null || b.base_price === ''
          ? null
          : Number(b.base_price)
        : existing.base_price,
      b.delivery_days !== undefined ? (b.delivery_days ? Number(b.delivery_days) : null) : existing.delivery_days,
      String(b.revision_policy ?? existing.revision_policy),
      Number(b.extra_revision_fee ?? existing.extra_revision_fee),
      b.urgent_delivery_available !== undefined
        ? b.urgent_delivery_available
          ? 1
          : 0
        : Number(existing.urgent_delivery_available),
      Number(b.urgent_delivery_fee ?? existing.urgent_delivery_fee),
      b.preview_image !== undefined
        ? b.preview_image
          ? String(b.preview_image)
          : null
        : existing.preview_image,
      String(b.image_alt ?? existing.image_alt),
      String(b.seo_title ?? existing.seo_title),
      String(b.seo_description ?? existing.seo_description),
      String(b.focus_keyword ?? existing.focus_keyword),
      b.noindex !== undefined ? (b.noindex ? 1 : 0) : Number(existing.noindex),
      b.is_featured !== undefined ? (b.is_featured ? 1 : 0) : Number(existing.is_featured),
      b.is_published !== undefined ? (b.is_published ? 1 : 0) : Number(existing.is_published),
      b.is_available !== undefined ? (b.is_available ? 1 : 0) : Number(existing.is_available),
      id
    );

    const updated = db
      .prepare(
        `SELECT i.*, ic.name AS category_name, ic.slug AS category_slug
         FROM invitations i JOIN invitation_categories ic ON ic.id = i.category_id WHERE i.id = ?`
      )
      .get(id) as Record<string, unknown>;
    res.json({ invitation: mapInvitationRow(updated) });
  });

  adminRouter.delete('/invitations/:id', (req, res) => {
    db.prepare('DELETE FROM invitations WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  });

  // Payment Records & Gateway Status
  adminRouter.get('/payments', (_req, res) => {
    const gatewayStatus = getRazorpayConfigStatus();
    const payments = db
      .prepare(
        `SELECT p.*, o.order_number, o.customer_name, o.customer_email
         FROM payments p
         JOIN orders o ON o.id = p.order_id
         ORDER BY p.id DESC LIMIT 100`
      )
      .all();
    const webhookEvents = db
      .prepare('SELECT id, event_id, event_type, razorpay_order_id, razorpay_payment_id, processed_at FROM payment_events ORDER BY id DESC LIMIT 30')
      .all();
    res.json({ gatewayStatus, payments, webhookEvents });
  });

  // Social Links CRUD
  adminRouter.get('/social-links', (_req, res) => {
    res.json({
      links: db.prepare('SELECT * FROM social_links ORDER BY sort_order ASC, id ASC').all(),
    });
  });

  adminRouter.post('/social-links', (req, res) => {
    const b = req.body || {};
    const platform = String(b.platform || '').trim().toLowerCase();
    const label = String(b.label || platform).trim();
    const url = String(b.url || '').trim();
    if (!platform || !url) {
      res.status(400).json({ error: 'Platform and URL are required.' });
      return;
    }
    const info = db
      .prepare(
        `INSERT INTO social_links (platform, label, url, handle, is_active, sort_order)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(
        platform,
        label,
        url,
        String(b.handle || ''),
        b.is_active === false || b.is_active === 0 ? 0 : 1,
        Number(b.sort_order || 0)
      );
    res.status(201).json({
      link: db.prepare('SELECT * FROM social_links WHERE id = ?').get(info.lastInsertRowid),
    });
  });

  adminRouter.put('/social-links/:id', (req, res) => {
    const id = Number(req.params.id);
    const b = req.body || {};
    db.prepare(
      `UPDATE social_links SET platform = ?, label = ?, url = ?, handle = ?, is_active = ?, sort_order = ? WHERE id = ?`
    ).run(
      String(b.platform || '').trim().toLowerCase(),
      String(b.label || '').trim(),
      String(b.url || '').trim(),
      String(b.handle || ''),
      b.is_active ? 1 : 0,
      Number(b.sort_order || 0),
      id
    );
    res.json({ link: db.prepare('SELECT * FROM social_links WHERE id = ?').get(id) });
  });

  adminRouter.delete('/social-links/:id', (req, res) => {
    db.prepare('DELETE FROM social_links WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  });

  // Social Gallery CRUD
  adminRouter.get('/social-gallery', (_req, res) => {
    res.json({
      items: db.prepare('SELECT * FROM social_gallery ORDER BY sort_order ASC, id DESC').all(),
    });
  });

  adminRouter.post('/social-gallery', (req, res) => {
    const b = req.body || {};
    const title = String(b.title || '').trim();
    const imageUrl = String(b.image_url || '').trim();
    if (!title || !imageUrl) {
      res.status(400).json({ error: 'Title and image URL are required.' });
      return;
    }
    const info = db
      .prepare(
        `INSERT INTO social_gallery (platform, title, caption, image_url, post_url, is_published, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        String(b.platform || 'instagram'),
        title,
        String(b.caption || ''),
        imageUrl,
        String(b.post_url || ''),
        b.is_published !== false && b.is_published !== 0 ? 1 : 0,
        Number(b.sort_order || 0)
      );
    res.status(201).json({
      item: db.prepare('SELECT * FROM social_gallery WHERE id = ?').get(info.lastInsertRowid),
    });
  });

  adminRouter.delete('/social-gallery/:id', (req, res) => {
    db.prepare('DELETE FROM social_gallery WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  });

  // WhatsApp Inquiries Log
  adminRouter.get('/whatsapp-inquiries', (_req, res) => {
    res.json({
      inquiries: db.prepare('SELECT * FROM whatsapp_inquiries ORDER BY id DESC LIMIT 50').all(),
    });
  });

  // FAQs CRUD
  adminRouter.get('/faqs', (_req, res) => {
    res.json({ faqs: db.prepare('SELECT * FROM faqs ORDER BY sort_order ASC, id ASC').all() });
  });

  adminRouter.post('/faqs', (req, res) => {
    const b = req.body || {};
    const question = String(b.question || '').trim();
    const answer = String(b.answer || '').trim();
    if (!question || !answer) {
      res.status(400).json({ error: 'Question and answer are required.' });
      return;
    }
    const info = db
      .prepare(
        `INSERT INTO faqs (category, question, answer, sort_order, is_published) VALUES (?, ?, ?, ?, ?)`
      )
      .run(
        String(b.category || 'General'),
        question,
        answer,
        Number(b.sort_order || 0),
        b.is_published !== false && b.is_published !== 0 ? 1 : 0
      );
    res.status(201).json({
      faq: db.prepare('SELECT * FROM faqs WHERE id = ?').get(info.lastInsertRowid),
    });
  });

  adminRouter.delete('/faqs/:id', (req, res) => {
    db.prepare('DELETE FROM faqs WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  });

  // SEO Redirects CRUD
  adminRouter.get('/seo-redirects', (_req, res) => {
    res.json({ redirects: db.prepare('SELECT * FROM seo_redirects ORDER BY id DESC').all() });
  });

  adminRouter.post('/seo-redirects', (req, res) => {
    const b = req.body || {};
    const fromPath = String(b.from_path || '').trim();
    const toPath = String(b.to_path || '').trim();
    if (!fromPath.startsWith('/') || !toPath) {
      res.status(400).json({ error: 'From path must start with / and destination is required.' });
      return;
    }
    const info = db
      .prepare(
        `INSERT INTO seo_redirects (from_path, to_path, status_code, is_active) VALUES (?, ?, ?, 1)`
      )
      .run(fromPath, toPath, Number(b.status_code) === 302 ? 302 : 301);
    res.status(201).json({
      redirect: db.prepare('SELECT * FROM seo_redirects WHERE id = ?').get(info.lastInsertRowid),
    });
  });

  adminRouter.delete('/seo-redirects/:id', (req, res) => {
    db.prepare('DELETE FROM seo_redirects WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  });

  router.use('/admin', adminRouter);
}

// =========================================================================
// TECHNICAL SEO: SITEMAP.XML & ROBOTS.TXT HANDLERS
// =========================================================================
export function buildBaseOrigin(req: Request): string {
  const seoRow = db.prepare(`SELECT value_json FROM site_settings WHERE key = 'seo'`).get() as
    | { value_json: string }
    | undefined;
  const seo = safeJsonParse<{ canonicalBaseUrl?: string }>(seoRow?.value_json, {});
  if (seo.canonicalBaseUrl && seo.canonicalBaseUrl.startsWith('http')) {
    return seo.canonicalBaseUrl.replace(/\/+$/, '');
  }
  if (process.env.APP_URL && process.env.APP_URL.startsWith('http')) {
    return process.env.APP_URL.replace(/\/+$/, '');
  }
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
  const host = req.headers.host || 'localhost:3000';
  return `${proto}://${host}`;
}

export function handleSitemapXml(req: Request, res: Response): void {
  const origin = buildBaseOrigin(req);
  const urls: Array<{ loc: string; priority: string; changefreq: string }> = [
    { loc: `${origin}/`, priority: '1.0', changefreq: 'weekly' },
    { loc: `${origin}/about`, priority: '0.85', changefreq: 'monthly' },
    { loc: `${origin}/contact`, priority: '0.85', changefreq: 'monthly' },
    { loc: `${origin}/services`, priority: '0.9', changefreq: 'weekly' },
    { loc: `${origin}/gift-store`, priority: '0.95', changefreq: 'weekly' },
    { loc: `${origin}/products`, priority: '0.9', changefreq: 'weekly' },
    { loc: `${origin}/invitations`, priority: '0.9', changefreq: 'weekly' },
    { loc: `${origin}/portfolio`, priority: '0.8', changefreq: 'weekly' },
    { loc: `${origin}/design-finder`, priority: '0.8', changefreq: 'monthly' },
    { loc: `${origin}/ocr`, priority: '0.9', changefreq: 'weekly' },
  ];

  const bookCats = ['fiction', 'romance', 'business', 'spiritual', 'educational', 'childrens'];
  for (const slug of bookCats) {
    urls.push({ loc: `${origin}/book-covers/${slug}`, priority: '0.8', changefreq: 'monthly' });
  }

  const invCats = db
    .prepare('SELECT slug FROM invitation_categories WHERE is_active = 1')
    .all() as Array<{ slug: string }>;
  for (const ic of invCats) {
    urls.push({ loc: `${origin}/invitations/category/${ic.slug}`, priority: '0.85', changefreq: 'weekly' });
  }

  const svcs = db
    .prepare('SELECT slug FROM services WHERE is_published = 1 AND noindex = 0')
    .all() as Array<{ slug: string }>;
  for (const s of svcs) {
    urls.push({ loc: `${origin}/services/${s.slug}`, priority: '0.8', changefreq: 'weekly' });
  }

  const prods = db
    .prepare('SELECT slug FROM products WHERE is_published = 1 AND noindex = 0')
    .all() as Array<{ slug: string }>;
  for (const p of prods) {
    urls.push({ loc: `${origin}/products/${p.slug}`, priority: '0.8', changefreq: 'weekly' });
  }

  const invs = db
    .prepare('SELECT slug FROM invitations WHERE is_published = 1 AND noindex = 0')
    .all() as Array<{ slug: string }>;
  for (const i of invs) {
    urls.push({ loc: `${origin}/invitations/${i.slug}`, priority: '0.8', changefreq: 'weekly' });
  }

  urls.push({ loc: `${origin}/blog`, priority: '0.8', changefreq: 'weekly' });
  const posts = db
    .prepare(`SELECT slug FROM blog_posts WHERE status = 'published' AND noindex = 0`)
    .all() as Array<{ slug: string }>;
  for (const bp of posts) {
    urls.push({ loc: `${origin}/blog/${bp.slug}`, priority: '0.75', changefreq: 'monthly' });
  }

  const cmsPages = db
    .prepare(`SELECT slug FROM cms_pages WHERE status = 'published' AND noindex = 0`)
    .all() as Array<{ slug: string }>;
  for (const cp of cmsPages) {
    urls.push({ loc: `${origin}/p/${cp.slug}`, priority: '0.75', changefreq: 'monthly' });
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (u) => `  <url>
    <loc>${u.loc.replace(/&/g, '&amp;')}</loc>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`
  )
  .join('\n')}
</urlset>`;

  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.send(xml);
}

export function handleRobotsTxt(req: Request, res: Response): void {
  const origin = buildBaseOrigin(req);
  const txt = `User-agent: *
Allow: /
Disallow: /admin
Disallow: /admin/
Disallow: /dashboard
Disallow: /api/

Sitemap: ${origin}/sitemap.xml
`;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.send(txt);
}
