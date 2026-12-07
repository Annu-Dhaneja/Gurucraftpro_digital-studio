import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import type {
  AiPlatform,
  AiPrompt,
  PromptAnalyticsSummary,
  PromptCategory,
  PromptCollection,
  PromptCombo,
  PromptCoupon,
  PromptDifficulty,
  PromptDnaSettings,
  PromptOrder,
} from '../shared/promptTypes.ts';
import {
  getClientIp,
  hashPassword,
  requireAdmin,
  requireCustomer,
  resolveAdminSession,
  resolveCustomerSession,
  verifyPassword,
} from './auth.ts';
import { db } from './db.ts';
import { notifyPromptOrderEvent } from './orderNotifications.ts';
import {
  createRazorpayGatewayOrder,
  getRazorpayConfigStatus,
  unlockPromptOrderById,
  verifyRazorpayPaymentSignature,
} from './razorpay.ts';
import { publicMultiImageUpload, verifyMagicBytes } from './uploads.ts';

function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 76);
}

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function roundMoney(v: number): number {
  return Math.round((v + Number.EPSILON) * 100) / 100;
}

function createSlidingRateLimiter(maxRequests: number, windowMs: number) {
  const hits = new Map<string, number[]>();
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${getClientIp(req)}:${req.path}`;
    const now = Date.now();
    const recent = (hits.get(key) || []).filter((ts) => now - ts < windowMs);
    if (recent.length >= maxRequests) {
      res.status(429).json({ error: 'Too many requests. Please slow down and try again shortly.' });
      return;
    }
    recent.push(now);
    hits.set(key, recent);
    next();
  };
}

function writeAuditLog(params: {
  actorRole: 'admin' | 'customer' | 'system';
  actorId?: number | null;
  actorEmail?: string;
  action: string;
  targetType?: string;
  targetId?: number | null;
  details?: Record<string, unknown>;
}) {
  try {
    db.prepare(
      `INSERT INTO prompt_audit_logs (actor_role, actor_id, actor_email, action, target_type, target_id, details_json)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      params.actorRole,
      params.actorId ?? null,
      params.actorEmail ?? '',
      params.action,
      params.targetType ?? '',
      params.targetId ?? null,
      JSON.stringify(params.details ?? {})
    );
  } catch {
    // non-fatal
  }
}

function getUnlockedPromptIdSet(customerId: number | null): Set<number> {
  if (!customerId) return new Set();
  const rows = db
    .prepare('SELECT prompt_id FROM prompt_library WHERE customer_id = ?')
    .all(customerId) as Array<{ prompt_id: number }>;
  return new Set(rows.map((r) => Number(r.prompt_id)));
}

function mapPromptRow(
  row: Record<string, unknown>,
  unlockedIds: Set<number>,
  isAdmin = false
): AiPrompt {
  const id = Number(row.id);
  const isFree = Number(row.is_free) === 1;
  const isUnlocked = isFree || isAdmin || unlockedIds.has(id);

  return {
    id,
    title: String(row.title),
    slug: String(row.slug),
    short_description: String(row.short_description || ''),
    full_prompt: isUnlocked ? String(row.full_prompt || '') : null,
    is_locked: !isUnlocked,
    is_unlocked: isUnlocked,
    platform_id: Number(row.platform_id),
    platform_name: String(row.platform_name || ''),
    platform_slug: String(row.platform_slug || ''),
    category_id: Number(row.category_id),
    category_name: String(row.category_name || ''),
    category_slug: String(row.category_slug || ''),
    tags: safeJsonParse<string[]>(String(row.tags_json || '[]'), []),
    preview_image: row.preview_image ? String(row.preview_image) : null,
    result_images: safeJsonParse<string[]>(String(row.result_images_json || '[]'), []),
    is_free: isFree ? 1 : 0,
    price: Number(row.price || 0),
    currency: String(row.currency || 'INR'),
    difficulty: (String(row.difficulty || 'Intermediate') as PromptDifficulty),
    purpose: String(row.purpose || ''),
    expected_output: String(row.expected_output || ''),
    dna_settings: safeJsonParse<PromptDnaSettings>(String(row.dna_settings_json || '{}'), {}),
    version: String(row.version || 'v1.0'),
    update_notes: String(row.update_notes || ''),
    rating_avg: Number(row.rating_avg || 0),
    rating_count: Number(row.rating_count || 0),
    sales_count: Number(row.sales_count || 0),
    copy_count: Number(row.copy_count || 0),
    is_featured: Number(row.is_featured || 0),
    is_prompt_of_day: Number(row.is_prompt_of_day || 0),
    is_published: Number(row.is_published || 0),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

function hydrateComboRow(
  row: Record<string, unknown>,
  unlockedIds: Set<number>,
  isAdmin = false
): PromptCombo {
  const comboId = Number(row.id);
  const memberRows = db
    .prepare(
      `SELECT p.*, pl.name AS platform_name, pl.slug AS platform_slug,
              pc.name AS category_name, pc.slug AS category_slug
       FROM prompt_combo_items pci
       JOIN ai_prompts p ON p.id = pci.prompt_id
       JOIN ai_platforms pl ON pl.id = p.platform_id
       JOIN prompt_categories pc ON pc.id = p.category_id
       WHERE pci.combo_id = ?
       ORDER BY pci.sort_order ASC, p.id ASC`
    )
    .all(comboId) as Array<Record<string, unknown>>;

  const prompts = memberRows.map((m) => mapPromptRow(m, unlockedIds, isAdmin));
  const promptIds = prompts.map((p) => p.id);
  const allUnlocked =
    prompts.length > 0 && prompts.every((p) => p.is_unlocked || unlockedIds.has(p.id));

  return {
    id: comboId,
    title: String(row.title),
    slug: String(row.slug),
    description: String(row.description || ''),
    price: Number(row.price || 99),
    original_price: Number(row.original_price || 299),
    currency: String(row.currency || 'INR'),
    preview_image: row.preview_image ? String(row.preview_image) : null,
    badge_label: String(row.badge_label || '₹99 Combo Deal'),
    is_published: Number(row.is_published || 0),
    is_featured: Number(row.is_featured || 0),
    prompt_ids: promptIds,
    prompts,
    is_unlocked: isAdmin || allUnlocked,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

function hydrateCollectionRow(
  row: Record<string, unknown>,
  unlockedIds: Set<number>,
  isAdmin = false
): PromptCollection {
  const collId = Number(row.id);
  const memberRows = db
    .prepare(
      `SELECT p.*, pl.name AS platform_name, pl.slug AS platform_slug,
              pc.name AS category_name, pc.slug AS category_slug
       FROM prompt_collection_items pci
       JOIN ai_prompts p ON p.id = pci.prompt_id
       JOIN ai_platforms pl ON pl.id = p.platform_id
       JOIN prompt_categories pc ON pc.id = p.category_id
       WHERE pci.collection_id = ? AND p.is_published = 1
       ORDER BY pci.sort_order ASC, p.id ASC`
    )
    .all(collId) as Array<Record<string, unknown>>;

  const prompts = memberRows.map((m) => mapPromptRow(m, unlockedIds, isAdmin));
  return {
    id: collId,
    title: String(row.title),
    slug: String(row.slug),
    description: String(row.description || ''),
    cover_image: row.cover_image ? String(row.cover_image) : null,
    is_published: Number(row.is_published || 0),
    prompt_ids: prompts.map((p) => p.id),
    prompts,
    created_at: String(row.created_at),
  };
}

function hydratePromptOrder(orderRow: Record<string, unknown>): PromptOrder {
  const orderId = Number(orderRow.id);
  const items = db
    .prepare('SELECT * FROM prompt_order_items WHERE order_id = ? ORDER BY id ASC')
    .all(orderId) as Array<Record<string, unknown>>;

  return {
    id: orderId,
    order_number: String(orderRow.order_number),
    receipt_number: String(orderRow.receipt_number),
    customer_id: Number(orderRow.customer_id),
    customer_name: String(orderRow.customer_name),
    customer_email: String(orderRow.customer_email),
    subtotal: Number(orderRow.subtotal),
    discount_amount: Number(orderRow.discount_amount || 0),
    total_amount: Number(orderRow.total_amount),
    currency: String(orderRow.currency || 'INR'),
    coupon_code: orderRow.coupon_code ? String(orderRow.coupon_code) : null,
    payment_status: String(orderRow.payment_status),
    razorpay_order_id: orderRow.razorpay_order_id ? String(orderRow.razorpay_order_id) : null,
    razorpay_payment_id: orderRow.razorpay_payment_id ? String(orderRow.razorpay_payment_id) : null,
    items: items.map((it) => ({
      id: Number(it.id),
      order_id: Number(it.order_id),
      item_type: String(it.item_type) as 'prompt' | 'combo',
      ref_id: Number(it.ref_id),
      item_title: String(it.item_title),
      unit_price: Number(it.unit_price),
    })),
    created_at: String(orderRow.created_at),
    updated_at: String(orderRow.updated_at),
  };
}

function computeServerCouponDiscount(
  subtotal: number,
  rawCouponCode?: string | null
): { couponCode: string | null; discountAmount: number; error?: string } {
  const code = String(rawCouponCode || '').trim().toUpperCase();
  if (!code) return { couponCode: null, discountAmount: 0 };

  const coupon = db
    .prepare('SELECT * FROM prompt_coupons WHERE UPPER(code) = ?')
    .get(code) as PromptCoupon | undefined;

  if (!coupon || coupon.is_active !== 1) {
    return { couponCode: null, discountAmount: 0, error: 'Promo code is invalid or inactive.' };
  }
  if (coupon.expires_at && Date.parse(coupon.expires_at) < Date.now()) {
    return { couponCode: null, discountAmount: 0, error: 'This promo code has expired.' };
  }
  if (coupon.usage_limit !== null && coupon.used_count >= coupon.usage_limit) {
    return { couponCode: null, discountAmount: 0, error: 'Promo code usage limit reached.' };
  }
  if (subtotal < coupon.min_order_amount) {
    return {
      couponCode: null,
      discountAmount: 0,
      error: `Minimum order of ₹${coupon.min_order_amount} required for code ${code}.`,
    };
  }

  let discount = 0;
  if (coupon.discount_type === 'percent') {
    discount = roundMoney((subtotal * coupon.discount_value) / 100);
  } else {
    discount = roundMoney(coupon.discount_value);
  }
  // Keep paid orders at minimum ₹1 for Razorpay checkout safety
  const maxDiscount = Math.max(0, roundMoney(subtotal - 1));
  return {
    couponCode: code,
    discountAmount: Math.min(discount, maxDiscount),
  };
}

function recomputePromptRating(promptId: number) {
  const stats = db
    .prepare(
      `SELECT COUNT(*) AS cnt, COALESCE(AVG(rating), 5.0) AS avg_rating
       FROM prompt_reviews
       WHERE prompt_id = ? AND is_approved = 1`
    )
    .get(promptId) as { cnt: number; avg_rating: number };

  db.prepare('UPDATE ai_prompts SET rating_count = ?, rating_avg = ? WHERE id = ?').run(
    stats.cnt,
    Math.round(stats.avg_rating * 10) / 10,
    promptId
  );
}

export function registerPromptRoutes(router: express.Router): void {
  const checkoutLimiter = createSlidingRateLimiter(25, 10 * 60 * 1000);
  const actionLimiter = createSlidingRateLimiter(45, 5 * 60 * 1000);

  // =========================================================================
  // 1. PUBLIC MARKETPLACE CATALOG ROUTES (STRICT PREMIUM PROMPT MASKING)
  // =========================================================================
  router.get('/prompts/config', (req, res) => {
    const customer = resolveCustomerSession(req);
    const platforms = db
      .prepare('SELECT * FROM ai_platforms WHERE is_active = 1 ORDER BY sort_order ASC, id ASC')
      .all() as AiPlatform[];
    const categories = db
      .prepare('SELECT * FROM prompt_categories WHERE is_active = 1 ORDER BY sort_order ASC, id ASC')
      .all() as PromptCategory[];

    const counts = db
      .prepare(
        `SELECT
          COUNT(*) AS totalPrompts,
          SUM(CASE WHEN is_free = 1 THEN 1 ELSE 0 END) AS freePrompts,
          SUM(CASE WHEN is_free = 0 THEN 1 ELSE 0 END) AS premiumPrompts
         FROM ai_prompts WHERE is_published = 1`
      )
      .get() as { totalPrompts: number; freePrompts: number; premiumPrompts: number };

    const comboCount = (
      db.prepare('SELECT COUNT(*) AS c FROM prompt_combos WHERE is_published = 1').get() as { c: number }
    ).c;

    const wishlistIds = customer
      ? (
          db
            .prepare('SELECT prompt_id FROM prompt_wishlists WHERE customer_id = ?')
            .all(customer.id) as Array<{ prompt_id: number }>
        ).map((r) => r.prompt_id)
      : [];

    res.json({
      platforms,
      categories,
      razorpay: getRazorpayConfigStatus(),
      stats: {
        totalPrompts: counts.totalPrompts || 0,
        freePrompts: counts.freePrompts || 0,
        premiumPrompts: counts.premiumPrompts || 0,
        totalCombos: comboCount,
      },
      wishlistIds,
    });
  });

  router.get('/prompts', (req, res) => {
    const customer = resolveCustomerSession(req);
    const admin = resolveAdminSession(req);
    const unlockedIds = getUnlockedPromptIdSet(customer?.id ?? null);
    const isAdmin = Boolean(admin);

    const search = String(req.query.search || '').trim().toLowerCase();
    const platformSlug = String(req.query.platform || '').trim();
    const categorySlug = String(req.query.category || '').trim();
    const tier = String(req.query.type || '').trim(); // 'free' | 'premium'
    const difficulty = String(req.query.difficulty || '').trim();
    const purpose = String(req.query.purpose || '').trim().toLowerCase();
    const maxPrice = req.query.maxPrice !== undefined && req.query.maxPrice !== '' ? Number(req.query.maxPrice) : null;

    let sql = `
      SELECT p.*, pl.name AS platform_name, pl.slug AS platform_slug,
             pc.name AS category_name, pc.slug AS category_slug
      FROM ai_prompts p
      JOIN ai_platforms pl ON pl.id = p.platform_id
      JOIN prompt_categories pc ON pc.id = p.category_id
      WHERE p.is_published = 1 AND pl.is_active = 1 AND pc.is_active = 1
    `;
    const params: unknown[] = [];

    if (platformSlug && platformSlug !== 'all') {
      sql += ` AND pl.slug = ?`;
      params.push(platformSlug);
    }
    if (categorySlug && categorySlug !== 'all') {
      sql += ` AND pc.slug = ?`;
      params.push(categorySlug);
    }
    if (tier === 'free') {
      sql += ` AND p.is_free = 1`;
    } else if (tier === 'premium') {
      sql += ` AND p.is_free = 0`;
    }
    if (difficulty && difficulty !== 'all') {
      sql += ` AND p.difficulty = ?`;
      params.push(difficulty);
    }
    if (maxPrice !== null && Number.isFinite(maxPrice)) {
      sql += ` AND p.price <= ?`;
      params.push(maxPrice);
    }
    if (purpose) {
      sql += ` AND LOWER(p.purpose) LIKE ?`;
      params.push(`%${purpose}%`);
    }
    if (search) {
      sql += ` AND (LOWER(p.title) LIKE ? OR LOWER(p.short_description) LIKE ? OR LOWER(p.tags_json) LIKE ? OR LOWER(p.purpose) LIKE ? OR LOWER(pl.name) LIKE ?)`;
      const pat = `%${search}%`;
      params.push(pat, pat, pat, pat, pat);
    }

    sql += ` ORDER BY p.is_prompt_of_day DESC, p.is_featured DESC, p.id DESC`;
    const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
    const prompts = rows.map((r) => mapPromptRow(r, unlockedIds, isAdmin));

    const dayRow = db
      .prepare(
        `SELECT p.*, pl.name AS platform_name, pl.slug AS platform_slug,
                pc.name AS category_name, pc.slug AS category_slug
         FROM ai_prompts p
         JOIN ai_platforms pl ON pl.id = p.platform_id
         JOIN prompt_categories pc ON pc.id = p.category_id
         WHERE p.is_published = 1 AND p.is_prompt_of_day = 1
         ORDER BY p.id DESC LIMIT 1`
      )
      .get() as Record<string, unknown> | undefined;

    res.json({
      prompts,
      promptOfTheDay: dayRow ? mapPromptRow(dayRow, unlockedIds, isAdmin) : prompts[0] || null,
    });
  });

  router.get('/prompts/combos', (req, res) => {
    const customer = resolveCustomerSession(req);
    const admin = resolveAdminSession(req);
    const unlockedIds = getUnlockedPromptIdSet(customer?.id ?? null);
    const rows = db
      .prepare('SELECT * FROM prompt_combos WHERE is_published = 1 ORDER BY is_featured DESC, price ASC, id ASC')
      .all() as Array<Record<string, unknown>>;

    res.json({
      combos: rows.map((r) => hydrateComboRow(r, unlockedIds, Boolean(admin))),
    });
  });

  router.get('/prompts/collections', (req, res) => {
    const customer = resolveCustomerSession(req);
    const admin = resolveAdminSession(req);
    const unlockedIds = getUnlockedPromptIdSet(customer?.id ?? null);
    const rows = db
      .prepare('SELECT * FROM prompt_collections WHERE is_published = 1 ORDER BY id ASC')
      .all() as Array<Record<string, unknown>>;
    res.json({
      collections: rows.map((r) => hydrateCollectionRow(r, unlockedIds, Boolean(admin))),
    });
  });

  router.get('/prompts/faqs', (_req, res) => {
    const faqs = db
      .prepare(
        `SELECT * FROM faqs WHERE is_published = 1
         ORDER BY CASE WHEN category = 'AI Prompt Marketplace' THEN 0 ELSE 1 END, sort_order ASC, id ASC`
      )
      .all();
    res.json({ faqs });
  });

  // =========================================================================
  // 2. CUSTOMER PROMPT ACCOUNT, LIBRARY, WISHLIST, RECEIPTS & CHECKOUT
  // =========================================================================
  router.get('/prompts/me/profile', requireCustomer, (req, res) => {
    const row = db
      .prepare('SELECT id, email, full_name, phone, company_or_pen_name, created_at FROM customers WHERE id = ?')
      .get(req.customerUser!.id);
    res.json({ profile: row });
  });

  router.put('/prompts/me/profile', requireCustomer, (req, res) => {
    const fullName = String(req.body?.full_name || '').trim();
    const phone = String(req.body?.phone || '').trim();
    const companyOrPenName = String(req.body?.company_or_pen_name || '').trim();
    const currentPassword = String(req.body?.current_password || '');
    const newPassword = String(req.body?.new_password || '');

    if (!fullName) {
      res.status(400).json({ error: 'Full name cannot be empty.' });
      return;
    }

    if (newPassword) {
      if (newPassword.length < 8) {
        res.status(400).json({ error: 'New password must be at least 8 characters.' });
        return;
      }
      const row = db
        .prepare('SELECT password_hash FROM customers WHERE id = ?')
        .get(req.customerUser!.id) as { password_hash: string };
      if (!currentPassword || !verifyPassword(currentPassword, row.password_hash)) {
        res.status(401).json({ error: 'Current password is incorrect.' });
        return;
      }
      const nextHash = hashPassword(newPassword);
      db.prepare(
        `UPDATE customers SET full_name = ?, phone = ?, company_or_pen_name = ?, password_hash = ?, updated_at = datetime('now') WHERE id = ?`
      ).run(fullName, phone, companyOrPenName, nextHash, req.customerUser!.id);
    } else {
      db.prepare(
        `UPDATE customers SET full_name = ?, phone = ?, company_or_pen_name = ?, updated_at = datetime('now') WHERE id = ?`
      ).run(fullName, phone, companyOrPenName, req.customerUser!.id);
    }

    const updated = db
      .prepare('SELECT id, email, full_name, phone, company_or_pen_name FROM customers WHERE id = ?')
      .get(req.customerUser!.id);
    res.json({ customer: updated });
  });

  router.get('/prompts/me/library', requireCustomer, (req, res) => {
    const customerId = req.customerUser!.id;
    const unlockedIds = getUnlockedPromptIdSet(customerId);
    const rows = db
      .prepare(
        `SELECT l.id AS lib_id, l.prompt_id, l.source_type, l.source_order_id, l.unlocked_version, l.unlocked_at,
                p.*, pl.name AS platform_name, pl.slug AS platform_slug,
                pc.name AS category_name, pc.slug AS category_slug
         FROM prompt_library l
         JOIN ai_prompts p ON p.id = l.prompt_id
         JOIN ai_platforms pl ON pl.id = p.platform_id
         JOIN prompt_categories pc ON pc.id = p.category_id
         WHERE l.customer_id = ?
         ORDER BY l.id DESC`
      )
      .all(customerId) as Array<Record<string, unknown>>;

    const entries = rows.map((r) => {
      const prompt = mapPromptRow(r, unlockedIds, false);
      const unlockedVersion = String(r.unlocked_version || prompt.version);
      return {
        id: Number(r.lib_id),
        prompt_id: Number(r.prompt_id),
        source_type: String(r.source_type),
        source_order_id: r.source_order_id ? Number(r.source_order_id) : null,
        unlocked_version: unlockedVersion,
        unlocked_at: String(r.unlocked_at),
        has_update: unlockedVersion !== prompt.version,
        prompt,
      };
    });

    const notifications = db
      .prepare(
        `SELECT n.*, p.title AS prompt_title, p.slug AS prompt_slug
         FROM prompt_notifications n
         JOIN ai_prompts p ON p.id = n.prompt_id
         WHERE n.customer_id = ?
         ORDER BY n.id DESC LIMIT 30`
      )
      .all(customerId);

    const wishlistRows = db
      .prepare(
        `SELECT p.*, pl.name AS platform_name, pl.slug AS platform_slug,
                pc.name AS category_name, pc.slug AS category_slug
         FROM prompt_wishlists w
         JOIN ai_prompts p ON p.id = w.prompt_id
         JOIN ai_platforms pl ON pl.id = p.platform_id
         JOIN prompt_categories pc ON pc.id = p.category_id
         WHERE w.customer_id = ? AND p.is_published = 1
         ORDER BY w.id DESC`
      )
      .all(customerId) as Array<Record<string, unknown>>;

    res.json({
      entries,
      notifications,
      unreadCount: (notifications as Array<{ is_read: number }>).filter((n) => n.is_read === 0).length,
      wishlist: wishlistRows.map((w) => mapPromptRow(w, unlockedIds, false)),
    });
  });

  router.post('/prompts/me/notifications/read', requireCustomer, (req, res) => {
    const customerId = req.customerUser!.id;
    const id = req.body?.id ? Number(req.body.id) : null;
    if (id) {
      db.prepare('UPDATE prompt_notifications SET is_read = 1 WHERE id = ? AND customer_id = ?').run(
        id,
        customerId
      );
      db.prepare(
        `UPDATE prompt_library
         SET unlocked_version = COALESCE((SELECT version FROM ai_prompts WHERE id = prompt_library.prompt_id), unlocked_version)
         WHERE customer_id = ? AND prompt_id IN (SELECT prompt_id FROM prompt_notifications WHERE id = ?)`
      ).run(customerId, id);
    } else {
      db.prepare('UPDATE prompt_notifications SET is_read = 1 WHERE customer_id = ?').run(customerId);
    }
    res.json({ ok: true });
  });

  router.get('/prompts/me/wishlist', requireCustomer, (req, res) => {
    const rows = db
      .prepare('SELECT prompt_id FROM prompt_wishlists WHERE customer_id = ?')
      .all(req.customerUser!.id) as Array<{ prompt_id: number }>;
    res.json({ wishlistIds: rows.map((r) => r.prompt_id) });
  });

  router.post('/prompts/me/wishlist', requireCustomer, (req, res) => {
    const promptId = Number(req.body?.promptId);
    if (!Number.isInteger(promptId) || promptId <= 0) {
      res.status(400).json({ error: 'Valid promptId is required.' });
      return;
    }
    const existing = db
      .prepare('SELECT id FROM prompt_wishlists WHERE customer_id = ? AND prompt_id = ?')
      .get(req.customerUser!.id, promptId) as { id: number } | undefined;

    let wishlisted = false;
    if (existing) {
      db.prepare('DELETE FROM prompt_wishlists WHERE id = ?').run(existing.id);
    } else {
      db.prepare('INSERT OR IGNORE INTO prompt_wishlists (customer_id, prompt_id) VALUES (?, ?)').run(
        req.customerUser!.id,
        promptId
      );
      wishlisted = true;
    }

    const ids = (
      db
        .prepare('SELECT prompt_id FROM prompt_wishlists WHERE customer_id = ?')
        .all(req.customerUser!.id) as Array<{ prompt_id: number }>
    ).map((r) => r.prompt_id);
    res.json({ wishlisted, wishlistIds: ids });
  });

  router.get('/prompts/me/orders', requireCustomer, (req, res) => {
    const rows = db
      .prepare('SELECT * FROM prompt_orders WHERE customer_id = ? ORDER BY id DESC')
      .all(req.customerUser!.id) as Array<Record<string, unknown>>;
    res.json({ orders: rows.map(hydratePromptOrder) });
  });

  router.get('/prompts/me/orders/:orderNumber/receipt', requireCustomer, (req, res) => {
    const row = db
      .prepare('SELECT * FROM prompt_orders WHERE order_number = ? AND customer_id = ?')
      .get(req.params.orderNumber, req.customerUser!.id) as Record<string, unknown> | undefined;
    if (!row) {
      res.status(404).json({ error: 'Prompt order receipt not found.' });
      return;
    }
    res.json({ receipt: hydratePromptOrder(row) });
  });

  router.post('/prompts/checkout/preview', (req, res) => {
    const itemType = req.body?.itemType === 'combo' ? 'combo' : 'prompt';
    const refId = Number(req.body?.refId);
    const couponCode = String(req.body?.couponCode || '').trim();

    if (!Number.isInteger(refId) || refId <= 0) {
      res.status(400).json({ error: 'Valid item selection is required.' });
      return;
    }

    let itemTitle = '';
    let subtotal = 0;

    if (itemType === 'prompt') {
      const prompt = db
        .prepare('SELECT id, title, is_free, price, is_published FROM ai_prompts WHERE id = ?')
        .get(refId) as { id: number; title: string; is_free: number; price: number; is_published: number } | undefined;
      if (!prompt || prompt.is_published !== 1) {
        res.status(404).json({ error: 'Prompt not found or unpublished.' });
        return;
      }
      if (prompt.is_free === 1 || prompt.price <= 0) {
        res.status(400).json({ error: 'This prompt is free and does not require payment.' });
        return;
      }
      itemTitle = prompt.title;
      subtotal = roundMoney(prompt.price);
    } else {
      const combo = db
        .prepare('SELECT id, title, price, is_published FROM prompt_combos WHERE id = ?')
        .get(refId) as { id: number; title: string; price: number; is_published: number } | undefined;
      if (!combo || combo.is_published !== 1) {
        res.status(404).json({ error: 'Combo pack not found or unpublished.' });
        return;
      }
      itemTitle = combo.title;
      subtotal = roundMoney(combo.price);
    }

    const disc = computeServerCouponDiscount(subtotal, couponCode);
    const totalAmount = roundMoney(Math.max(1, subtotal - disc.discountAmount));

    res.json({
      itemType,
      refId,
      itemTitle,
      subtotal,
      discountAmount: disc.discountAmount,
      totalAmount,
      currency: 'INR',
      appliedCouponCode: disc.couponCode,
      couponError: disc.error || null,
    });
  });

  router.post('/prompts/checkout/create-order', checkoutLimiter, requireCustomer, async (req, res) => {
    const itemType = req.body?.itemType === 'combo' ? 'combo' : 'prompt';
    const refId = Number(req.body?.refId);
    const couponCode = String(req.body?.couponCode || '').trim();
    const customer = req.customerUser!;

    if (!Number.isInteger(refId) || refId <= 0) {
      res.status(400).json({ error: 'Invalid checkout item.' });
      return;
    }

    const rzpStatus = getRazorpayConfigStatus();
    if (!rzpStatus.configured || !rzpStatus.keyId) {
      res.status(503).json({
        error:
          'Razorpay payment gateway is not configured on the server yet. Please configure RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.',
        missingVariables: rzpStatus.missingVariables,
      });
      return;
    }

    let itemTitle = '';
    let subtotal = 0;

    if (itemType === 'prompt') {
      const prompt = db
        .prepare('SELECT id, title, is_free, price, is_published FROM ai_prompts WHERE id = ?')
        .get(refId) as
        | { id: number; title: string; is_free: number; price: number; is_published: number }
        | undefined;
      if (!prompt || prompt.is_published !== 1) {
        res.status(404).json({ error: 'Selected prompt is unavailable.' });
        return;
      }
      if (prompt.is_free === 1 || prompt.price <= 0) {
        res.status(400).json({ error: 'Free prompts can be claimed directly without checkout.' });
        return;
      }
      const alreadyOwned = db
        .prepare('SELECT id FROM prompt_library WHERE customer_id = ? AND prompt_id = ?')
        .get(customer.id, prompt.id);
      if (alreadyOwned) {
        res.status(409).json({ error: 'You already own this prompt inside My Library.' });
        return;
      }
      itemTitle = prompt.title;
      subtotal = roundMoney(prompt.price);
    } else {
      const combo = db
        .prepare('SELECT id, title, price, is_published FROM prompt_combos WHERE id = ?')
        .get(refId) as { id: number; title: string; price: number; is_published: number } | undefined;
      if (!combo || combo.is_published !== 1) {
        res.status(404).json({ error: 'Selected combo pack is unavailable.' });
        return;
      }
      itemTitle = combo.title;
      subtotal = roundMoney(combo.price);
    }

    const disc = computeServerCouponDiscount(subtotal, couponCode);
    if (couponCode && disc.error) {
      res.status(400).json({ error: disc.error });
      return;
    }

    const totalAmount = roundMoney(Math.max(1, subtotal - disc.discountAmount));
    const orderNumber = `GPO-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const receiptNumber = `RCP-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

    try {
      const rzpOrder = await createRazorpayGatewayOrder({
        amount: totalAmount,
        currency: 'INR',
        receipt: receiptNumber,
        notes: {
          orderNumber,
          itemType,
          refId: String(refId),
          customerEmail: customer.email,
        },
      });

      const orderId = db.transaction(() => {
        const resInsert = db
          .prepare(
            `INSERT INTO prompt_orders (
              order_number, receipt_number, customer_id, customer_name, customer_email,
              subtotal, discount_amount, total_amount, currency, coupon_code,
              payment_status, razorpay_order_id
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'INR', ?, 'Awaiting Payment', ?)`
          )
          .run(
            orderNumber,
            receiptNumber,
            customer.id,
            customer.full_name,
            customer.email,
            subtotal,
            disc.discountAmount,
            totalAmount,
            disc.couponCode,
            rzpOrder.id
          );
        const newOrderId = Number(resInsert.lastInsertRowid);
        db.prepare(
          `INSERT INTO prompt_order_items (order_id, item_type, ref_id, item_title, unit_price)
           VALUES (?, ?, ?, ?, ?)`
        ).run(newOrderId, itemType, refId, itemTitle, subtotal);
        return newOrderId;
      })();

      writeAuditLog({
        actorRole: 'customer',
        actorId: customer.id,
        actorEmail: customer.email,
        action: 'prompt_order_created',
        targetType: itemType,
        targetId: orderId,
        details: { orderNumber, totalAmount, razorpayOrderId: rzpOrder.id },
      });

      res.json({
        keyId: rzpStatus.keyId,
        mode: rzpStatus.mode,
        razorpayOrderId: rzpOrder.id,
        amountMinor: rzpOrder.amount,
        currency: rzpOrder.currency,
        orderNumber,
        receiptNumber,
        totalAmount,
        customerName: customer.full_name,
        customerEmail: customer.email,
        customerPhone: customer.phone || '',
      });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to initiate Razorpay payment order.',
      });
    }
  });

  router.post('/prompts/checkout/verify', checkoutLimiter, requireCustomer, async (req, res) => {
    const orderNumber = String(req.body?.orderNumber || '').trim();
    const rzpOrderId = String(req.body?.razorpay_order_id || '').trim();
    const rzpPaymentId = String(req.body?.razorpay_payment_id || '').trim();
    const rzpSignature = String(req.body?.razorpay_signature || '').trim();
    const customer = req.customerUser!;

    if (!orderNumber || !rzpOrderId || !rzpPaymentId || !rzpSignature) {
      res.status(400).json({ error: 'Incomplete Razorpay payment verification payload.' });
      return;
    }

    const orderRow = db
      .prepare('SELECT * FROM prompt_orders WHERE order_number = ? AND customer_id = ?')
      .get(orderNumber, customer.id) as Record<string, unknown> | undefined;

    if (!orderRow) {
      res.status(404).json({ error: 'Prompt order not found for your account.' });
      return;
    }

    if (String(orderRow.razorpay_order_id || '') !== rzpOrderId) {
      res.status(400).json({ error: 'Razorpay order ID mismatch.' });
      return;
    }

    const valid = verifyRazorpayPaymentSignature({
      razorpay_order_id: rzpOrderId,
      razorpay_payment_id: rzpPaymentId,
      razorpay_signature: rzpSignature,
    });

    if (!valid) {
      writeAuditLog({
        actorRole: 'customer',
        actorId: customer.id,
        actorEmail: customer.email,
        action: 'payment_signature_failed',
        targetType: 'prompt_order',
        targetId: Number(orderRow.id),
        details: { orderNumber, rzpOrderId, rzpPaymentId },
      });
      res.status(400).json({ error: 'Invalid payment signature. Prompt access remains locked.' });
      return;
    }

    const unlockRes = unlockPromptOrderById({
      orderId: Number(orderRow.id),
      razorpayPaymentId: rzpPaymentId,
      razorpaySignature: rzpSignature,
    });

    writeAuditLog({
      actorRole: 'customer',
      actorId: customer.id,
      actorEmail: customer.email,
      action: unlockRes.alreadyPaid ? 'payment_verify_idempotent' : 'payment_verified_unlocked',
      targetType: 'prompt_order',
      targetId: Number(orderRow.id),
      details: { orderNumber, rzpPaymentId },
    });

    if (!unlockRes.alreadyPaid) {
      await notifyPromptOrderEvent({
        promptOrderId: Number(orderRow.id),
        kind: 'payment_success',
        transactionId: rzpPaymentId,
      }).catch(() => {});
    }

    const updatedOrder = db
      .prepare('SELECT * FROM prompt_orders WHERE id = ?')
      .get(Number(orderRow.id)) as Record<string, unknown>;

    res.json({
      ok: true,
      alreadyPaid: unlockRes.alreadyPaid,
      order: hydratePromptOrder(updatedOrder),
    });
  });

  router.post('/prompts/checkout/failed', checkoutLimiter, requireCustomer, async (req, res) => {
    const orderNumber = String(req.body?.orderNumber || '').trim();
    const rzpOrderId = String(req.body?.razorpay_order_id || '').trim();
    const errDesc = String(req.body?.error_description || 'Payment failed in Razorpay checkout.').trim();
    const customer = req.customerUser!;

    if (!orderNumber || !rzpOrderId) {
      res.status(400).json({ error: 'Order number and Razorpay order ID are required.' });
      return;
    }

    const orderRow = db
      .prepare('SELECT id, payment_status, razorpay_order_id FROM prompt_orders WHERE order_number = ? AND customer_id = ?')
      .get(orderNumber, customer.id) as
      | { id: number; payment_status: string; razorpay_order_id: string | null }
      | undefined;

    if (!orderRow) {
      res.status(404).json({ error: 'Prompt order not found for your account.' });
      return;
    }

    if (orderRow.payment_status === 'Paid (Razorpay)') {
      res.json({ ok: true, skipped: true });
      return;
    }

    db.prepare(
      `UPDATE prompt_orders
       SET payment_status = 'Payment Failed', updated_at = datetime('now')
       WHERE id = ? AND payment_status != 'Paid (Razorpay)'`
    ).run(orderRow.id);

    writeAuditLog({
      actorRole: 'customer',
      actorId: customer.id,
      actorEmail: customer.email,
      action: 'prompt_payment_failed',
      targetType: 'prompt_order',
      targetId: orderRow.id,
      details: { orderNumber, rzpOrderId, reason: errDesc },
    });

    await notifyPromptOrderEvent({
      promptOrderId: orderRow.id,
      kind: 'payment_failed',
      reason: errDesc,
    }).catch(() => {});

    res.json({ ok: true, paymentStatus: 'Payment Failed' });
  });

  // =========================================================================
  // 3. SINGLE PROMPT DETAIL, CLAIM FREE, COPY TRACK & REVIEWS
  // =========================================================================
  router.get('/prompts/:slug', (req, res) => {
    const customer = resolveCustomerSession(req);
    const admin = resolveAdminSession(req);
    const unlockedIds = getUnlockedPromptIdSet(customer?.id ?? null);
    const isAdmin = Boolean(admin);

    const row = db
      .prepare(
        `SELECT p.*, pl.name AS platform_name, pl.slug AS platform_slug,
                pc.name AS category_name, pc.slug AS category_slug
         FROM ai_prompts p
         JOIN ai_platforms pl ON pl.id = p.platform_id
         JOIN prompt_categories pc ON pc.id = p.category_id
         WHERE p.slug = ? AND (p.is_published = 1 OR ? = 1)`
      )
      .get(req.params.slug, isAdmin ? 1 : 0) as Record<string, unknown> | undefined;

    if (!row) {
      res.status(404).json({ error: 'Prompt not found.' });
      return;
    }

    const prompt = mapPromptRow(row, unlockedIds, isAdmin);
    const reviews = db
      .prepare(
        `SELECT * FROM prompt_reviews WHERE prompt_id = ? AND is_approved = 1 ORDER BY id DESC`
      )
      .all(prompt.id);

    const relatedRows = db
      .prepare(
        `SELECT p.*, pl.name AS platform_name, pl.slug AS platform_slug,
                pc.name AS category_name, pc.slug AS category_slug
         FROM ai_prompts p
         JOIN ai_platforms pl ON pl.id = p.platform_id
         JOIN prompt_categories pc ON pc.id = p.category_id
         WHERE p.is_published = 1 AND p.id != ? AND (p.category_id = ? OR p.platform_id = ?)
         ORDER BY p.is_featured DESC, p.rating_avg DESC
         LIMIT 3`
      )
      .all(prompt.id, prompt.category_id, prompt.platform_id) as Array<Record<string, unknown>>;

    const combos = db
      .prepare(
        `SELECT c.* FROM prompt_combos c
         JOIN prompt_combo_items pci ON pci.combo_id = c.id
         WHERE pci.prompt_id = ? AND c.is_published = 1`
      )
      .all(prompt.id) as Array<Record<string, unknown>>;

    res.json({
      prompt,
      reviews,
      relatedPrompts: relatedRows.map((r) => mapPromptRow(r, unlockedIds, isAdmin)),
      combosContainingPrompt: combos.map((c) => hydrateComboRow(c, unlockedIds, isAdmin)),
    });
  });

  router.post('/prompts/:id/copy-track', actionLimiter, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid prompt ID.' });
      return;
    }
    const customer = resolveCustomerSession(req);
    const admin = resolveAdminSession(req);
    const prompt = db
      .prepare('SELECT id, is_free, full_prompt FROM ai_prompts WHERE id = ? AND is_published = 1')
      .get(id) as { id: number; is_free: number; full_prompt: string } | undefined;

    if (!prompt) {
      res.status(404).json({ error: 'Prompt not found.' });
      return;
    }

    const ownsPrompt = customer
      ? Boolean(
          db
            .prepare('SELECT id FROM prompt_library WHERE customer_id = ? AND prompt_id = ?')
            .get(customer.id, prompt.id)
        )
      : false;

    if (prompt.is_free !== 1 && !ownsPrompt && !admin) {
      res.status(403).json({ error: 'This premium prompt is locked until purchased.' });
      return;
    }

    db.prepare('UPDATE ai_prompts SET copy_count = copy_count + 1 WHERE id = ?').run(prompt.id);
    res.json({ ok: true, full_prompt: prompt.full_prompt });
  });

  router.post('/prompts/:id/claim-free', actionLimiter, requireCustomer, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid prompt ID.' });
      return;
    }
    const prompt = db
      .prepare('SELECT id, is_free, version, is_published FROM ai_prompts WHERE id = ?')
      .get(id) as { id: number; is_free: number; version: string; is_published: number } | undefined;

    if (!prompt || prompt.is_published !== 1) {
      res.status(404).json({ error: 'Prompt not found.' });
      return;
    }
    if (prompt.is_free !== 1) {
      res.status(403).json({ error: 'Paid prompts cannot be claimed for free.' });
      return;
    }

    db.prepare(
      `INSERT INTO prompt_library (customer_id, prompt_id, source_type, unlocked_version)
       VALUES (?, ?, 'free', ?)
       ON CONFLICT(customer_id, prompt_id) DO NOTHING`
    ).run(req.customerUser!.id, prompt.id, prompt.version);

    res.json({ ok: true });
  });

  router.post('/prompts/:id/reviews', actionLimiter, requireCustomer, (req, res) => {
    const promptId = Number(req.params.id);
    const rating = Math.round(Number(req.body?.rating || 0));
    const comment = String(req.body?.comment || '').trim();

    if (!Number.isInteger(promptId) || promptId <= 0 || rating < 1 || rating > 5 || !comment) {
      res.status(400).json({ error: 'Rating (1–5) and a brief review comment are required.' });
      return;
    }

    const prompt = db
      .prepare('SELECT id, is_free FROM ai_prompts WHERE id = ? AND is_published = 1')
      .get(promptId) as { id: number; is_free: number } | undefined;
    if (!prompt) {
      res.status(404).json({ error: 'Prompt not found.' });
      return;
    }

    const customer = req.customerUser!;
    const existing = db
      .prepare('SELECT id FROM prompt_reviews WHERE prompt_id = ? AND customer_id = ?')
      .get(promptId, customer.id) as { id: number } | undefined;

    if (existing) {
      db.prepare(
        `UPDATE prompt_reviews SET rating = ?, comment = ?, customer_name = ?, created_at = datetime('now') WHERE id = ?`
      ).run(rating, comment, customer.full_name, existing.id);
    } else {
      db.prepare(
        `INSERT INTO prompt_reviews (prompt_id, customer_id, customer_name, rating, comment, is_approved)
         VALUES (?, ?, ?, ?, ?, 1)`
      ).run(promptId, customer.id, customer.full_name, rating, comment);
    }

    recomputePromptRating(promptId);
    const reviews = db
      .prepare('SELECT * FROM prompt_reviews WHERE prompt_id = ? AND is_approved = 1 ORDER BY id DESC')
      .all(promptId);
    res.status(201).json({ reviews });
  });

  // =========================================================================
  // 4. PROTECTED ADMIN PROMPT MARKETPLACE APIs
  // =========================================================================
  const adminPromptRouter = express.Router();
  adminPromptRouter.use(requireAdmin);

  adminPromptRouter.get('/analytics', (_req, res) => {
    const totals = db
      .prepare(
        `SELECT
          COUNT(*) AS totalPrompts,
          SUM(CASE WHEN is_published = 1 THEN 1 ELSE 0 END) AS publishedPrompts,
          SUM(CASE WHEN is_free = 1 THEN 1 ELSE 0 END) AS freePrompts,
          SUM(CASE WHEN is_free = 0 THEN 1 ELSE 0 END) AS premiumPrompts
         FROM ai_prompts`
      )
      .get() as {
      totalPrompts: number;
      publishedPrompts: number;
      freePrompts: number;
      premiumPrompts: number;
    };

    const totalCombos = (
      db.prepare('SELECT COUNT(*) AS c FROM prompt_combos').get() as { c: number }
    ).c;

    const orderStats = db
      .prepare(
        `SELECT
          COUNT(*) AS totalOrders,
          SUM(CASE WHEN payment_status = 'Paid (Razorpay)' THEN 1 ELSE 0 END) AS paidOrders,
          COALESCE(SUM(CASE WHEN payment_status = 'Paid (Razorpay)' THEN total_amount ELSE 0 END), 0) AS totalRevenue
         FROM prompt_orders`
      )
      .get() as { totalOrders: number; paidOrders: number; totalRevenue: number };

    const totalLibraryUnlocks = (
      db.prepare('SELECT COUNT(*) AS c FROM prompt_library').get() as { c: number }
    ).c;

    const topSellingPrompts = db
      .prepare(
        `SELECT p.id, p.title, p.slug, p.sales_count, p.price, pl.name AS platform_name
         FROM ai_prompts p
         JOIN ai_platforms pl ON pl.id = p.platform_id
         ORDER BY p.sales_count DESC, p.copy_count DESC
         LIMIT 5`
      )
      .all() as PromptAnalyticsSummary['topSellingPrompts'];

    const revenueByPlatform = db
      .prepare(
        `SELECT pl.name AS platform_name, COUNT(p.id) AS prompt_count, COALESCE(SUM(p.sales_count), 0) AS total_sales
         FROM ai_platforms pl
         LEFT JOIN ai_prompts p ON p.platform_id = pl.id
         GROUP BY pl.id
         ORDER BY total_sales DESC, prompt_count DESC`
      )
      .all() as PromptAnalyticsSummary['revenueByPlatform'];

    const summary: PromptAnalyticsSummary = {
      totalPrompts: totals.totalPrompts || 0,
      publishedPrompts: totals.publishedPrompts || 0,
      freePrompts: totals.freePrompts || 0,
      premiumPrompts: totals.premiumPrompts || 0,
      totalCombos,
      totalOrders: orderStats.totalOrders || 0,
      paidOrders: orderStats.paidOrders || 0,
      totalRevenue: roundMoney(orderStats.totalRevenue || 0),
      totalLibraryUnlocks,
      topSellingPrompts,
      revenueByPlatform,
    };

    res.json({ analytics: summary });
  });

  // Upload single or multiple result images safely using magic-byte verification
  adminPromptRouter.post('/upload-images', (req, res) => {
    publicMultiImageUpload.array('images', 6)(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err.message || 'Image upload failed.' });
        return;
      }
      const files = (req.files as Express.Multer.File[]) || [];
      if (files.length === 0) {
        res.status(400).json({ error: 'No image files received.' });
        return;
      }
      for (const f of files) {
        if (!verifyMagicBytes(f.path, f.originalname)) {
          for (const d of files) {
            if (fs.existsSync(d.path)) fs.unlinkSync(d.path);
          }
          res.status(400).json({ error: `Image "${f.originalname}" failed content validation.` });
          return;
        }
      }

      const urls: string[] = [];
      for (const f of files) {
        const info = db
          .prepare(
            `INSERT INTO uploaded_files (
              order_id, uploader_role, file_purpose, original_name, stored_name, mime_type, size_bytes, is_public
            ) VALUES (NULL, 'admin', 'prompt_asset', ?, ?, ?, ?, 1)`
          )
          .run(f.originalname, path.basename(f.path), f.mimetype, f.size);
        urls.push(`/api/public-media/${info.lastInsertRowid}`);
      }
      res.status(201).json({ urls });
    });
  });

  // Admin Prompts CRUD
  adminPromptRouter.get('/', (_req, res) => {
    const unlockedIds = new Set<number>();
    const rows = db
      .prepare(
        `SELECT p.*, pl.name AS platform_name, pl.slug AS platform_slug,
                pc.name AS category_name, pc.slug AS category_slug
         FROM ai_prompts p
         JOIN ai_platforms pl ON pl.id = p.platform_id
         JOIN prompt_categories pc ON pc.id = p.category_id
         ORDER BY p.is_prompt_of_day DESC, p.id DESC`
      )
      .all() as Array<Record<string, unknown>>;

    res.json({ prompts: rows.map((r) => mapPromptRow(r, unlockedIds, true)) });
  });

  adminPromptRouter.post('/', (req, res) => {
    const b = req.body || {};
    const title = String(b.title || '').trim();
    const fullPrompt = String(b.full_prompt || '').trim();
    const platformId = Number(b.platform_id);
    const categoryId = Number(b.category_id);

    if (!title || !fullPrompt || !platformId || !categoryId) {
      res.status(400).json({
        error: 'Title, AI Platform, Category, and Full Prompt Text are required.',
      });
      return;
    }

    const isFree = b.is_free === true || b.is_free === 1 || b.is_free === '1' ? 1 : 0;
    const price = isFree ? 0 : Math.max(1, Number(b.price || 99));
    const slug = `${slugify(String(b.slug || title))}-${crypto.randomBytes(2).toString('hex')}`;
    const tags = Array.isArray(b.tags)
      ? b.tags.map((t: unknown) => String(t).trim()).filter(Boolean)
      : String(b.tags || '')
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean);
    const resultImages = Array.isArray(b.result_images)
      ? b.result_images.map((u: unknown) => String(u).trim()).filter(Boolean)
      : [];

    const isPromptOfDay = b.is_prompt_of_day ? 1 : 0;
    const info = db.transaction(() => {
      if (isPromptOfDay === 1) {
        db.prepare('UPDATE ai_prompts SET is_prompt_of_day = 0').run();
      }
      return db
        .prepare(
          `INSERT INTO ai_prompts (
            title, slug, short_description, full_prompt, platform_id, category_id,
            tags_json, preview_image, result_images_json, is_free, price, currency,
            difficulty, purpose, expected_output, dna_settings_json, version, update_notes,
            is_featured, is_prompt_of_day, is_published
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'INR', ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          title,
          slug,
          String(b.short_description || ''),
          fullPrompt,
          platformId,
          categoryId,
          JSON.stringify(tags),
          b.preview_image ? String(b.preview_image).trim() : null,
          JSON.stringify(resultImages),
          isFree,
          price,
          String(b.difficulty || 'Intermediate'),
          String(b.purpose || ''),
          String(b.expected_output || ''),
          JSON.stringify(b.dna_settings && typeof b.dna_settings === 'object' ? b.dna_settings : {}),
          String(b.version || 'v1.0'),
          String(b.update_notes || ''),
          b.is_featured ? 1 : 0,
          isPromptOfDay,
          b.is_published === false || b.is_published === 0 ? 0 : 1
        );
    })();

    const createdId = Number(info.lastInsertRowid);
    writeAuditLog({
      actorRole: 'admin',
      actorId: req.adminUser!.id,
      actorEmail: req.adminUser!.email,
      action: 'admin_prompt_created',
      targetType: 'ai_prompt',
      targetId: createdId,
      details: { title, isFree, price },
    });

    const row = db
      .prepare(
        `SELECT p.*, pl.name AS platform_name, pl.slug AS platform_slug,
                pc.name AS category_name, pc.slug AS category_slug
         FROM ai_prompts p
         JOIN ai_platforms pl ON pl.id = p.platform_id
         JOIN prompt_categories pc ON pc.id = p.category_id
         WHERE p.id = ?`
      )
      .get(createdId) as Record<string, unknown>;

    res.status(201).json({ prompt: mapPromptRow(row, new Set(), true) });
  });

  adminPromptRouter.put('/:id(\\d+)', (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM ai_prompts WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Prompt not found.' });
      return;
    }

    const b = req.body || {};
    const isFree =
      b.is_free !== undefined
        ? b.is_free === true || b.is_free === 1 || b.is_free === '1'
          ? 1
          : 0
        : Number(existing.is_free);
    const price = isFree
      ? 0
      : Math.max(1, Number(b.price ?? existing.price ?? 99));

    const prevVersion = String(existing.version || 'v1.0');
    const nextVersion = String(b.version ?? prevVersion).trim() || prevVersion;
    const updateNotes = String(b.update_notes ?? existing.update_notes ?? '').trim();
    const notifyBuyers = Boolean(b.notify_buyers) || nextVersion !== prevVersion;

    const tags =
      b.tags !== undefined
        ? Array.isArray(b.tags)
          ? b.tags.map((t: unknown) => String(t).trim()).filter(Boolean)
          : String(b.tags)
              .split(',')
              .map((t) => t.trim())
              .filter(Boolean)
        : safeJsonParse<string[]>(String(existing.tags_json || '[]'), []);

    const resultImages =
      b.result_images !== undefined
        ? Array.isArray(b.result_images)
          ? b.result_images.map((u: unknown) => String(u).trim()).filter(Boolean)
          : []
        : safeJsonParse<string[]>(String(existing.result_images_json || '[]'), []);

    const nextTitle = String(b.title ?? existing.title).trim();
    const isPromptOfDay =
      b.is_prompt_of_day !== undefined
        ? b.is_prompt_of_day
          ? 1
          : 0
        : Number(existing.is_prompt_of_day || 0);

    let notifiedCount = 0;
    db.transaction(() => {
      if (isPromptOfDay === 1) {
        db.prepare('UPDATE ai_prompts SET is_prompt_of_day = 0 WHERE id != ?').run(id);
      }

      db.prepare(
        `UPDATE ai_prompts SET
          title = ?, short_description = ?, full_prompt = ?, platform_id = ?, category_id = ?,
          tags_json = ?, preview_image = ?, result_images_json = ?, is_free = ?, price = ?,
          difficulty = ?, purpose = ?, expected_output = ?, dna_settings_json = ?,
          version = ?, update_notes = ?, is_featured = ?, is_prompt_of_day = ?, is_published = ?,
          updated_at = datetime('now')
         WHERE id = ?`
      ).run(
        nextTitle,
        String(b.short_description ?? existing.short_description),
        String(b.full_prompt ?? existing.full_prompt),
        Number(b.platform_id ?? existing.platform_id),
        Number(b.category_id ?? existing.category_id),
        JSON.stringify(tags),
        b.preview_image !== undefined
          ? b.preview_image
            ? String(b.preview_image).trim()
            : null
          : existing.preview_image,
        JSON.stringify(resultImages),
        isFree,
        price,
        String(b.difficulty ?? existing.difficulty),
        String(b.purpose ?? existing.purpose),
        String(b.expected_output ?? existing.expected_output),
        b.dna_settings !== undefined
          ? JSON.stringify(b.dna_settings && typeof b.dna_settings === 'object' ? b.dna_settings : {})
          : String(existing.dna_settings_json || '{}'),
        nextVersion,
        updateNotes,
        b.is_featured !== undefined ? (b.is_featured ? 1 : 0) : Number(existing.is_featured || 0),
        isPromptOfDay,
        b.is_published !== undefined ? (b.is_published ? 1 : 0) : Number(existing.is_published || 0),
        id
      );

      if (notifyBuyers) {
        const owners = db
          .prepare('SELECT DISTINCT customer_id FROM prompt_library WHERE prompt_id = ?')
          .all(id) as Array<{ customer_id: number }>;
        const insNotif = db.prepare(
          `INSERT INTO prompt_notifications (customer_id, prompt_id, title, message, version_tag)
           VALUES (?, ?, ?, ?, ?)`
        );
        for (const o of owners) {
          insNotif.run(
            o.customer_id,
            id,
            `Prompt Updated (${nextVersion}): ${nextTitle}`,
            updateNotes || 'New optimizations and improved model parameters are ready in My Library.',
            nextVersion
          );
          notifiedCount++;
        }
      }
    })();

    writeAuditLog({
      actorRole: 'admin',
      actorId: req.adminUser!.id,
      actorEmail: req.adminUser!.email,
      action: 'admin_prompt_updated',
      targetType: 'ai_prompt',
      targetId: id,
      details: { nextVersion, notifiedCount },
    });

    const updated = db
      .prepare(
        `SELECT p.*, pl.name AS platform_name, pl.slug AS platform_slug,
                pc.name AS category_name, pc.slug AS category_slug
         FROM ai_prompts p
         JOIN ai_platforms pl ON pl.id = p.platform_id
         JOIN prompt_categories pc ON pc.id = p.category_id
         WHERE p.id = ?`
      )
      .get(id) as Record<string, unknown>;

    res.json({ prompt: mapPromptRow(updated, new Set(), true), notifiedCount });
  });

  adminPromptRouter.delete('/:id(\\d+)', (req, res) => {
    const id = Number(req.params.id);
    db.prepare('DELETE FROM ai_prompts WHERE id = ?').run(id);
    writeAuditLog({
      actorRole: 'admin',
      actorId: req.adminUser!.id,
      actorEmail: req.adminUser!.email,
      action: 'admin_prompt_deleted',
      targetType: 'ai_prompt',
      targetId: id,
    });
    res.json({ ok: true });
  });

  adminPromptRouter.post('/:id(\\d+)/set-of-day', (req, res) => {
    const id = Number(req.params.id);
    db.transaction(() => {
      db.prepare('UPDATE ai_prompts SET is_prompt_of_day = 0').run();
      db.prepare('UPDATE ai_prompts SET is_prompt_of_day = 1, updated_at = datetime(\'now\') WHERE id = ?').run(id);
    })();
    res.json({ ok: true });
  });

  // Platforms CRUD
  adminPromptRouter.get('/platforms', (_req, res) => {
    res.json({
      platforms: db.prepare('SELECT * FROM ai_platforms ORDER BY sort_order ASC, id ASC').all(),
    });
  });

  adminPromptRouter.post('/platforms', (req, res) => {
    const name = String(req.body?.name || '').trim();
    if (!name) {
      res.status(400).json({ error: 'Platform name is required.' });
      return;
    }
    const slug = slugify(String(req.body?.slug || name));
    const info = db
      .prepare(
        `INSERT INTO ai_platforms (name, slug, tagline, accent_color, sort_order, is_active) VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(
        name,
        slug,
        String(req.body?.tagline || ''),
        String(req.body?.accent_color || '#C6A46A'),
        Number(req.body?.sort_order || 10),
        req.body?.is_active === false || req.body?.is_active === 0 ? 0 : 1
      );
    res.status(201).json({
      platform: db.prepare('SELECT * FROM ai_platforms WHERE id = ?').get(info.lastInsertRowid),
    });
  });

  adminPromptRouter.put('/platforms/:id', (req, res) => {
    const id = Number(req.params.id);
    const b = req.body || {};
    db.prepare(
      `UPDATE ai_platforms SET name = ?, tagline = ?, accent_color = ?, sort_order = ?, is_active = ? WHERE id = ?`
    ).run(
      String(b.name || '').trim(),
      String(b.tagline || ''),
      String(b.accent_color || '#C6A46A'),
      Number(b.sort_order || 0),
      b.is_active ? 1 : 0,
      id
    );
    res.json({ platform: db.prepare('SELECT * FROM ai_platforms WHERE id = ?').get(id) });
  });

  adminPromptRouter.delete('/platforms/:id', (req, res) => {
    const id = Number(req.params.id);
    const inUse = (
      db.prepare('SELECT COUNT(*) AS c FROM ai_prompts WHERE platform_id = ?').get(id) as { c: number }
    ).c;
    if (inUse > 0) {
      res.status(409).json({
        error: 'This AI platform still has prompts assigned. Reassign or delete those prompts first.',
      });
      return;
    }
    db.prepare('DELETE FROM ai_platforms WHERE id = ?').run(id);
    res.json({ ok: true });
  });

  // Categories CRUD
  adminPromptRouter.get('/categories', (_req, res) => {
    res.json({
      categories: db.prepare('SELECT * FROM prompt_categories ORDER BY sort_order ASC, id ASC').all(),
    });
  });

  adminPromptRouter.post('/categories', (req, res) => {
    const name = String(req.body?.name || '').trim();
    if (!name) {
      res.status(400).json({ error: 'Category name is required.' });
      return;
    }
    const slug = slugify(String(req.body?.slug || name));
    const info = db
      .prepare(
        `INSERT INTO prompt_categories (name, slug, description, sort_order, is_active) VALUES (?, ?, ?, ?, ?)`
      )
      .run(
        name,
        slug,
        String(req.body?.description || ''),
        Number(req.body?.sort_order || 10),
        req.body?.is_active === false || req.body?.is_active === 0 ? 0 : 1
      );
    res.status(201).json({
      category: db.prepare('SELECT * FROM prompt_categories WHERE id = ?').get(info.lastInsertRowid),
    });
  });

  adminPromptRouter.put('/categories/:id', (req, res) => {
    const id = Number(req.params.id);
    const b = req.body || {};
    db.prepare(
      `UPDATE prompt_categories SET name = ?, description = ?, sort_order = ?, is_active = ? WHERE id = ?`
    ).run(String(b.name || '').trim(), String(b.description || ''), Number(b.sort_order || 0), b.is_active ? 1 : 0, id);
    res.json({ category: db.prepare('SELECT * FROM prompt_categories WHERE id = ?').get(id) });
  });

  adminPromptRouter.delete('/categories/:id', (req, res) => {
    const id = Number(req.params.id);
    const inUse = (
      db.prepare('SELECT COUNT(*) AS c FROM ai_prompts WHERE category_id = ?').get(id) as { c: number }
    ).c;
    if (inUse > 0) {
      res.status(409).json({
        error: 'This category still has prompts assigned. Reassign or delete those prompts first.',
      });
      return;
    }
    db.prepare('DELETE FROM prompt_categories WHERE id = ?').run(id);
    res.json({ ok: true });
  });

  // Combo Packs CRUD
  adminPromptRouter.get('/combos', (_req, res) => {
    const rows = db
      .prepare('SELECT * FROM prompt_combos ORDER BY is_featured DESC, id DESC')
      .all() as Array<Record<string, unknown>>;
    res.json({ combos: rows.map((r) => hydrateComboRow(r, new Set(), true)) });
  });

  adminPromptRouter.post('/combos', (req, res) => {
    const b = req.body || {};
    const title = String(b.title || '').trim();
    if (!title) {
      res.status(400).json({ error: 'Combo title is required.' });
      return;
    }
    const slug = `${slugify(String(b.slug || title))}-${crypto.randomBytes(2).toString('hex')}`;
    const promptIds = Array.isArray(b.prompt_ids)
      ? b.prompt_ids.map((x: unknown) => Number(x)).filter((x: number) => Number.isInteger(x) && x > 0)
      : [];

    const comboId = db.transaction(() => {
      const info = db
        .prepare(
          `INSERT INTO prompt_combos (
            title, slug, description, price, original_price, currency,
            preview_image, badge_label, is_published, is_featured
          ) VALUES (?, ?, ?, ?, ?, 'INR', ?, ?, ?, ?)`
        )
        .run(
          title,
          slug,
          String(b.description || ''),
          Math.max(1, Number(b.price ?? 99)),
          Math.max(1, Number(b.original_price ?? 299)),
          b.preview_image ? String(b.preview_image).trim() : null,
          String(b.badge_label || '₹99 Combo Deal'),
          b.is_published === false || b.is_published === 0 ? 0 : 1,
          b.is_featured === false || b.is_featured === 0 ? 0 : 1
        );
      const id = Number(info.lastInsertRowid);
      const insItem = db.prepare(
        `INSERT OR IGNORE INTO prompt_combo_items (combo_id, prompt_id, sort_order) VALUES (?, ?, ?)`
      );
      promptIds.forEach((pid: number, idx: number) => insItem.run(id, pid, idx + 1));
      return id;
    })();

    const created = db.prepare('SELECT * FROM prompt_combos WHERE id = ?').get(comboId) as Record<
      string,
      unknown
    >;
    res.status(201).json({ combo: hydrateComboRow(created, new Set(), true) });
  });

  adminPromptRouter.put('/combos/:id', (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM prompt_combos WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Combo pack not found.' });
      return;
    }

    const b = req.body || {};
    const promptIds = Array.isArray(b.prompt_ids)
      ? b.prompt_ids.map((x: unknown) => Number(x)).filter((x: number) => Number.isInteger(x) && x > 0)
      : null;

    db.transaction(() => {
      db.prepare(
        `UPDATE prompt_combos SET
          title = ?, description = ?, price = ?, original_price = ?, preview_image = ?,
          badge_label = ?, is_published = ?, is_featured = ?, updated_at = datetime('now')
         WHERE id = ?`
      ).run(
        String(b.title ?? existing.title).trim(),
        String(b.description ?? existing.description),
        Math.max(1, Number(b.price ?? existing.price ?? 99)),
        Math.max(1, Number(b.original_price ?? existing.original_price ?? 299)),
        b.preview_image !== undefined
          ? b.preview_image
            ? String(b.preview_image).trim()
            : null
          : existing.preview_image,
        String(b.badge_label ?? existing.badge_label ?? '₹99 Combo Deal'),
        b.is_published !== undefined ? (b.is_published ? 1 : 0) : Number(existing.is_published),
        b.is_featured !== undefined ? (b.is_featured ? 1 : 0) : Number(existing.is_featured),
        id
      );

      if (promptIds !== null) {
        db.prepare('DELETE FROM prompt_combo_items WHERE combo_id = ?').run(id);
        const insItem = db.prepare(
          `INSERT OR IGNORE INTO prompt_combo_items (combo_id, prompt_id, sort_order) VALUES (?, ?, ?)`
        );
        promptIds.forEach((pid: number, idx: number) => insItem.run(id, pid, idx + 1));
      }
    })();

    const updated = db.prepare('SELECT * FROM prompt_combos WHERE id = ?').get(id) as Record<
      string,
      unknown
    >;
    res.json({ combo: hydrateComboRow(updated, new Set(), true) });
  });

  adminPromptRouter.delete('/combos/:id', (req, res) => {
    db.prepare('DELETE FROM prompt_combos WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  });

  // Collections CRUD
  adminPromptRouter.get('/collections', (_req, res) => {
    const rows = db.prepare('SELECT * FROM prompt_collections ORDER BY id DESC').all() as Array<
      Record<string, unknown>
    >;
    res.json({ collections: rows.map((r) => hydrateCollectionRow(r, new Set(), true)) });
  });

  adminPromptRouter.post('/collections', (req, res) => {
    const b = req.body || {};
    const title = String(b.title || '').trim();
    if (!title) {
      res.status(400).json({ error: 'Collection title is required.' });
      return;
    }
    const slug = `${slugify(String(b.slug || title))}-${crypto.randomBytes(2).toString('hex')}`;
    const promptIds = Array.isArray(b.prompt_ids)
      ? b.prompt_ids.map((x: unknown) => Number(x)).filter((x: number) => Number.isInteger(x) && x > 0)
      : [];

    const collId = db.transaction(() => {
      const info = db
        .prepare(
          `INSERT INTO prompt_collections (title, slug, description, cover_image, is_published) VALUES (?, ?, ?, ?, ?)`
        )
        .run(
          title,
          slug,
          String(b.description || ''),
          b.cover_image ? String(b.cover_image).trim() : null,
          b.is_published === false || b.is_published === 0 ? 0 : 1
        );
      const id = Number(info.lastInsertRowid);
      const ins = db.prepare(
        `INSERT OR IGNORE INTO prompt_collection_items (collection_id, prompt_id, sort_order) VALUES (?, ?, ?)`
      );
      promptIds.forEach((pid: number, idx: number) => ins.run(id, pid, idx + 1));
      return id;
    })();

    const created = db.prepare('SELECT * FROM prompt_collections WHERE id = ?').get(collId) as Record<
      string,
      unknown
    >;
    res.status(201).json({ collection: hydrateCollectionRow(created, new Set(), true) });
  });

  adminPromptRouter.delete('/collections/:id', (req, res) => {
    db.prepare('DELETE FROM prompt_collections WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  });

  // Coupons CRUD
  adminPromptRouter.get('/coupons', (_req, res) => {
    res.json({
      coupons: db.prepare('SELECT * FROM prompt_coupons ORDER BY id DESC').all(),
    });
  });

  adminPromptRouter.post('/coupons', (req, res) => {
    const b = req.body || {};
    const code = String(b.code || '').trim().toUpperCase();
    const title = String(b.title || '').trim();
    if (!code || !title) {
      res.status(400).json({ error: 'Coupon code and title are required.' });
      return;
    }
    const info = db
      .prepare(
        `INSERT INTO prompt_coupons (code, title, discount_type, discount_value, min_order_amount, usage_limit, is_active, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        code,
        title,
        b.discount_type === 'flat' ? 'flat' : 'percent',
        Math.max(1, Number(b.discount_value || 10)),
        Math.max(0, Number(b.min_order_amount || 0)),
        b.usage_limit !== undefined && b.usage_limit !== null && b.usage_limit !== ''
          ? Number(b.usage_limit)
          : null,
        b.is_active === false || b.is_active === 0 ? 0 : 1,
        b.expires_at ? String(b.expires_at) : null
      );
    res.status(201).json({
      coupon: db.prepare('SELECT * FROM prompt_coupons WHERE id = ?').get(info.lastInsertRowid),
    });
  });

  adminPromptRouter.put('/coupons/:id', (req, res) => {
    const id = Number(req.params.id);
    const b = req.body || {};
    db.prepare(
      `UPDATE prompt_coupons SET title = ?, discount_type = ?, discount_value = ?, min_order_amount = ?, is_active = ? WHERE id = ?`
    ).run(
      String(b.title || '').trim(),
      b.discount_type === 'flat' ? 'flat' : 'percent',
      Math.max(1, Number(b.discount_value || 10)),
      Math.max(0, Number(b.min_order_amount || 0)),
      b.is_active ? 1 : 0,
      id
    );
    res.json({ coupon: db.prepare('SELECT * FROM prompt_coupons WHERE id = ?').get(id) });
  });

  adminPromptRouter.delete('/coupons/:id', (req, res) => {
    db.prepare('DELETE FROM prompt_coupons WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  });

  // Orders & Customers & Reviews
  adminPromptRouter.get('/orders', (_req, res) => {
    const rows = db.prepare('SELECT * FROM prompt_orders ORDER BY id DESC').all() as Array<
      Record<string, unknown>
    >;
    res.json({ orders: rows.map(hydratePromptOrder) });
  });

  adminPromptRouter.post('/orders/:id/grant-access', (req, res) => {
    const id = Number(req.params.id);
    const result = unlockPromptOrderById({ orderId: id, razorpayPaymentId: 'admin_verified' });
    writeAuditLog({
      actorRole: 'admin',
      actorId: req.adminUser!.id,
      actorEmail: req.adminUser!.email,
      action: 'admin_manual_prompt_unlock',
      targetType: 'prompt_order',
      targetId: id,
    });
    res.json({ ok: true, ...result });
  });

  adminPromptRouter.get('/customers', (_req, res) => {
    const customers = db
      .prepare(
        `SELECT c.id, c.email, c.full_name, c.phone, c.company_or_pen_name, c.created_at,
                (SELECT COUNT(*) FROM prompt_library pl WHERE pl.customer_id = c.id) AS unlocked_prompts,
                (SELECT COUNT(*) FROM prompt_orders po WHERE po.customer_id = c.id AND po.payment_status = 'Paid (Razorpay)') AS paid_orders,
                (SELECT COALESCE(SUM(po.total_amount), 0) FROM prompt_orders po WHERE po.customer_id = c.id AND po.payment_status = 'Paid (Razorpay)') AS total_spent
         FROM customers c
         ORDER BY c.id DESC`
      )
      .all();
    res.json({ customers });
  });

  adminPromptRouter.get('/reviews', (_req, res) => {
    const reviews = db
      .prepare(
        `SELECT r.*, p.title AS prompt_title
         FROM prompt_reviews r
         JOIN ai_prompts p ON p.id = r.prompt_id
         ORDER BY r.id DESC`
      )
      .all();
    res.json({ reviews });
  });

  adminPromptRouter.patch('/reviews/:id', (req, res) => {
    const id = Number(req.params.id);
    const row = db.prepare('SELECT prompt_id FROM prompt_reviews WHERE id = ?').get(id) as
      | { prompt_id: number }
      | undefined;
    if (!row) {
      res.status(404).json({ error: 'Review not found.' });
      return;
    }
    const isApproved = req.body?.is_approved ? 1 : 0;
    db.prepare('UPDATE prompt_reviews SET is_approved = ? WHERE id = ?').run(isApproved, id);
    recomputePromptRating(row.prompt_id);
    res.json({ ok: true });
  });

  adminPromptRouter.delete('/reviews/:id', (req, res) => {
    const id = Number(req.params.id);
    const row = db.prepare('SELECT prompt_id FROM prompt_reviews WHERE id = ?').get(id) as
      | { prompt_id: number }
      | undefined;
    db.prepare('DELETE FROM prompt_reviews WHERE id = ?').run(id);
    if (row) recomputePromptRating(row.prompt_id);
    res.json({ ok: true });
  });

  adminPromptRouter.get('/backup', (req, res) => {
    const backup = {
      exportedAt: new Date().toISOString(),
      platforms: db.prepare('SELECT * FROM ai_platforms').all(),
      categories: db.prepare('SELECT * FROM prompt_categories').all(),
      prompts: db.prepare('SELECT * FROM ai_prompts').all(),
      combos: db.prepare('SELECT * FROM prompt_combos').all(),
      comboItems: db.prepare('SELECT * FROM prompt_combo_items').all(),
      collections: db.prepare('SELECT * FROM prompt_collections').all(),
      collectionItems: db.prepare('SELECT * FROM prompt_collection_items').all(),
      coupons: db.prepare('SELECT * FROM prompt_coupons').all(),
      orders: db.prepare('SELECT * FROM prompt_orders').all(),
      orderItems: db.prepare('SELECT * FROM prompt_order_items').all(),
    };
    writeAuditLog({
      actorRole: 'admin',
      actorId: req.adminUser!.id,
      actorEmail: req.adminUser!.email,
      action: 'admin_backup_exported',
      targetType: 'system',
    });
    res.json({ backup });
  });

  adminPromptRouter.get('/logs', (_req, res) => {
    const logs = db
      .prepare('SELECT * FROM prompt_audit_logs ORDER BY id DESC LIMIT 100')
      .all();
    res.json({ logs });
  });

  router.use('/admin/prompts', adminPromptRouter);
}
