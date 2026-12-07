// @vitest-environment node
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  ADMIN_COOKIE_NAME,
  createAdminSession,
  createCustomerSession,
  CUSTOMER_COOKIE_NAME,
  hashPassword,
} from '../../src/server/auth.ts';
import { db, initDatabase } from '../../src/server/db.ts';
import { createApiRouter } from '../../src/server/routes.ts';
import { resolveSafeStoragePath } from '../../src/server/uploads.ts';
import { calculateProductPrice, formatCurrency } from '../../src/shared/pricing.ts';
import type { CustomProduct, DiscountOffer } from '../../src/shared/types.ts';

// Minimal valid 1x1 PNG (68 bytes)
const TINY_PNG_BYTES = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
);

describe('Gift & Accessories Store Integration', () => {
  let server: http.Server;
  let baseUrl = '';

  let adminId = 0;
  let adminCookie = '';
  let customerId = 0;
  let customerCookie = '';
  let customerEmail = '';

  let prevCodSettingsRow: { value_json: string } | undefined;

  const createdOrderIds: number[] = [];
  const createdProductIds: number[] = [];
  const createdReviewIds: number[] = [];
  const createdFileIds: number[] = [];
  const createdFileNames: string[] = [];

  beforeAll(async () => {
    initDatabase();

    prevCodSettingsRow = db
      .prepare(`SELECT value_json FROM site_settings WHERE key = 'store_payment_settings'`)
      .get() as { value_json: string } | undefined;

    const app = express();
    app.use(express.json({ limit: '2mb' }));
    app.use('/api', createApiRouter());
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address() as { port: number };
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const suffix = crypto.randomBytes(4).toString('hex');
    const admRes = db
      .prepare(
        `INSERT INTO admin_accounts (email, full_name, role, is_active, password_hash)
         VALUES (?, ?, 'super_admin', 1, ?)`
      )
      .run(`gift-admin-${suffix}@example.com`, 'Gift Store Admin', hashPassword('AdminGift#123'));
    adminId = Number(admRes.lastInsertRowid);
    const admToken = createAdminSession(adminId, {
      ip: '127.0.0.1',
      headers: { 'user-agent': 'vitest-gift-store' },
      socket: { remoteAddress: '127.0.0.1' },
    } as unknown as express.Request);
    adminCookie = `${ADMIN_COOKIE_NAME}=${admToken}`;

    customerEmail = `gift-buyer-${suffix}@example.com`;
    const custRes = db
      .prepare(
        `INSERT INTO customers (email, full_name, phone, company_or_pen_name, password_hash)
         VALUES (?, ?, ?, '', ?)`
      )
      .run(customerEmail, 'Rohan Verma', '+91 9876543210', hashPassword('BuyerGift#123'));
    customerId = Number(custRes.lastInsertRowid);
    const custToken = createCustomerSession(customerId);
    customerCookie = `${CUSTOMER_COOKIE_NAME}=${custToken}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));

    if (prevCodSettingsRow) {
      db.prepare(
        `INSERT OR REPLACE INTO site_settings (key, value_json, updated_at) VALUES ('store_payment_settings', ?, datetime('now'))`
      ).run(prevCodSettingsRow.value_json);
    } else {
      db.prepare(`DELETE FROM site_settings WHERE key = 'store_payment_settings'`).run();
    }

    for (const revId of createdReviewIds) {
      const rev = db.prepare(`SELECT product_id FROM product_reviews WHERE id = ?`).get(revId) as
        | { product_id: number }
        | undefined;
      db.prepare(`DELETE FROM product_reviews WHERE id = ?`).run(revId);
      if (rev) {
        const stats = db
          .prepare(
            `SELECT COUNT(*) AS cnt, COALESCE(AVG(rating), 0) AS avg_rating
             FROM product_reviews WHERE product_id = ? AND is_published = 1`
          )
          .get(rev.product_id) as { cnt: number; avg_rating: number };
        db.prepare(`UPDATE products SET review_count = ?, rating_avg = ? WHERE id = ?`).run(
          Number(stats.cnt || 0),
          Math.round(Number(stats.avg_rating || 0) * 10) / 10,
          rev.product_id
        );
      }
    }

    for (const orderId of createdOrderIds) {
      const items = db
        .prepare(`SELECT item_type, ref_id, quantity FROM order_items WHERE order_id = ?`)
        .all(orderId) as Array<{ item_type: string; ref_id: number; quantity: number }>;
      for (const it of items) {
        if (it.item_type === 'custom_product') {
          db.prepare(`UPDATE products SET stock_quantity = COALESCE(stock_quantity, 0) + ? WHERE id = ?`).run(
            it.quantity,
            it.ref_id
          );
        }
      }
      db.prepare(`DELETE FROM order_status_history WHERE order_id = ?`).run(orderId);
      db.prepare(`DELETE FROM order_items WHERE order_id = ?`).run(orderId);
      db.prepare(`DELETE FROM orders WHERE id = ?`).run(orderId);
    }

    for (const fId of createdFileIds) {
      db.prepare(`DELETE FROM uploaded_files WHERE id = ?`).run(fId);
    }
    for (const name of createdFileNames) {
      const p = resolveSafeStoragePath(false, name);
      if (p && fs.existsSync(p)) fs.unlinkSync(p);
    }
    for (const pId of createdProductIds) {
      db.prepare(`DELETE FROM products WHERE id = ?`).run(pId);
    }

    db.prepare(`DELETE FROM admin_sessions WHERE admin_id = ?`).run(adminId);
    db.prepare(`DELETE FROM admin_accounts WHERE id = ?`).run(adminId);
    db.prepare(`DELETE FROM customer_sessions WHERE customer_id = ?`).run(customerId);
    db.prepare(`DELETE FROM customers WHERE id = ?`).run(customerId);
  });

  it('formats INR prices cleanly and computes product pricing without double discount subtraction', () => {
    expect(formatCurrency(199, 'INR')).toBe('₹199');
    expect(formatCurrency(799, 'INR')).toBe('₹799');

    const mockGiftProduct: CustomProduct = {
      id: 1,
      category_id: 1,
      store_section: 'gift_store',
      currency: 'INR',
      name: 'Personalized Photo Mug',
      slug: 'personalized-photo-mug',
      description: 'Mug',
      image_url: null,
      pricing_mode: 'fixed',
      base_price: 199,
      original_price: 399,
      min_quantity: 1,
      delivery_days: 4,
      tax_rate: 0,
      discount_percent: 50,
      express_delivery_available: 1,
      express_delivery_fee: 49,
      is_published: 1,
      is_available: 1,
      created_at: '',
      updated_at: '',
    };

    const noCoupon = calculateProductPrice({
      product: mockGiftProduct,
      quantity: 2,
      selections: {},
      expressDelivery: false,
      coupon: null,
    });
    expect(noCoupon.unitPrice).toBe(199);
    expect(noCoupon.promoDiscountAmount).toBe(0);
    expect(noCoupon.totalAmount).toBe(398);
    expect(noCoupon.currency).toBe('INR');

    const gift10: DiscountOffer = {
      id: 1,
      code: 'GIFT10',
      title: 'Gift 10%',
      description: '',
      discount_type: 'percent',
      discount_value: 10,
      min_order_amount: 199,
      start_at: null,
      end_at: null,
      is_active: 1,
      applies_to: 'products',
      created_at: '',
    };
    const withCoupon = calculateProductPrice({
      product: mockGiftProduct,
      quantity: 2,
      selections: {},
      expressDelivery: false,
      coupon: gift10,
    });
    expect(withCoupon.couponDiscountAmount).toBe(39.8);
    expect(withCoupon.totalAmount).toBe(358.2);
  });

  it('seeds all 12 Gift & Accessories Store categories and required INR gift products', async () => {
    const catRes = await fetch(`${baseUrl}/api/product-categories?store=gift_store`);
    expect(catRes.status).toBe(200);
    const catData = (await catRes.json()) as { categories: Array<{ slug: string; name: string }> };
    expect(catData.categories.length).toBeGreaterThanOrEqual(12);

    const expectedCategories = [
      'customized-mouse-pads',
      'personalized-coffee-mugs',
      'photo-frames',
      'customized-keychains',
      'led-photo-lamps',
      'night-lamps',
      'personalized-gifts',
      'birthday-gifts',
      'anniversary-gifts',
      'couple-gifts',
      'home-desk-accessories',
      'festival-special-occasion-gifts',
    ];
    for (const slug of expectedCategories) {
      expect(catData.categories.some((c) => c.slug === slug)).toBe(true);
    }

    const prodRes = await fetch(`${baseUrl}/api/products?store=gift_store`);
    expect(prodRes.status).toBe(200);
    const prodData = (await prodRes.json()) as { products: CustomProduct[] };
    const bySlug = new Map(prodData.products.map((p) => [p.slug, p]));

    expect(bySlug.get('personalized-photo-mug')?.base_price).toBe(199);
    expect(bySlug.get('customized-mouse-pad')?.base_price).toBe(149);
    expect(bySlug.get('personalized-keychain')?.base_price).toBe(99);
    expect(bySlug.get('led-photo-frame-lamp')?.base_price).toBe(499);
    expect(bySlug.get('customized-photo-frame')?.base_price).toBe(299);
    expect(bySlug.get('3d-crystal-night-lamp')?.base_price).toBe(599);
    expect(bySlug.get('couple-gift-combo')?.base_price).toBe(799);
    expect(bySlug.get('personalized-photo-mug')?.currency).toBe('INR');
  });

  it('validates personalization photo uploads with magic-byte checks and signed media URLs', async () => {
    const badForm = new FormData();
    badForm.append('photo', new Blob([Buffer.from('not-an-image')], { type: 'image/png' }), 'fake.png');
    const badRes = await fetch(`${baseUrl}/api/uploads/personalization`, {
      method: 'POST',
      headers: { 'X-Requested-With': 'BookCraftStudio' },
      body: badForm,
    });
    expect(badRes.status).toBe(400);

    const goodForm = new FormData();
    goodForm.append('photo', new Blob([TINY_PNG_BYTES], { type: 'image/png' }), 'family-photo.png');
    const goodRes = await fetch(`${baseUrl}/api/uploads/personalization`, {
      method: 'POST',
      headers: { 'X-Requested-With': 'BookCraftStudio' },
      body: goodForm,
    });
    expect(goodRes.status).toBe(201);
    const uploaded = (await goodRes.json()) as { fileId: number; previewUrl: string };
    expect(uploaded.fileId).toBeGreaterThan(0);
    createdFileIds.push(uploaded.fileId);

    const fileRow = db
      .prepare(`SELECT stored_name FROM uploaded_files WHERE id = ?`)
      .get(uploaded.fileId) as { stored_name: string };
    createdFileNames.push(fileRow.stored_name);

    const mediaOk = await fetch(`${baseUrl}${uploaded.previewUrl}`);
    expect(mediaOk.status).toBe(200);
    expect(mediaOk.headers.get('content-type')).toContain('image/png');

    const mediaForbidden = await fetch(`${baseUrl}/api/personalization-media/${uploaded.fileId}?sig=tampered`);
    expect(mediaForbidden.status).toBe(403);
  });

  it('submits customer product reviews, updates product rating stats, and supports admin moderation', async () => {
    const submitRes = await fetch(`${baseUrl}/api/products/personalized-photo-mug/reviews`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'BookCraftStudio',
        Cookie: customerCookie,
      },
      body: JSON.stringify({
        customerName: 'Rohan Verma',
        rating: 5,
        title: 'Crisp ceramic photo print',
        comment: 'The gold accent rim and photo clarity turned out super clean.',
      }),
    });
    expect(submitRes.status).toBe(201);
    const submitData = (await submitRes.json()) as {
      review: { id: number; rating: number };
      rating_avg: number;
      review_count: number;
    };
    createdReviewIds.push(submitData.review.id);
    expect(submitData.review_count).toBeGreaterThanOrEqual(1);
    expect(submitData.rating_avg).toBeGreaterThan(0);

    const storeRevRes = await fetch(`${baseUrl}/api/gift-store/reviews`);
    expect(storeRevRes.status).toBe(200);
    const storeRevData = (await storeRevRes.json()) as {
      reviews: Array<{ id: number; comment: string }>;
    };
    expect(storeRevData.reviews.some((r) => r.id === submitData.review.id)).toBe(true);

    // Hide review as admin
    const hideRes = await fetch(`${baseUrl}/api/admin/product-reviews/${submitData.review.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'BookCraftStudio',
        Cookie: adminCookie,
      },
      body: JSON.stringify({ is_published: 0 }),
    });
    expect(hideRes.status).toBe(200);
  });

  it('creates COD orders with GIFT10 coupon, decrements stock, and rejects COD when disabled in admin settings', async () => {
    const prodRes = await fetch(`${baseUrl}/api/products/personalized-photo-mug`);
    expect(prodRes.status).toBe(200);
    const { product } = (await prodRes.json()) as { product: CustomProduct };
    const initialStock = Number(product.stock_quantity ?? 0);

    // Ensure COD is enabled cleanly
    const enableRes = await fetch(`${baseUrl}/api/admin/marketplace-settings`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'BookCraftStudio',
        Cookie: adminCookie,
      },
      body: JSON.stringify({
        storePaymentSettings: {
          codEnabled: true,
          codMaxAmount: 25000,
          freeShippingThreshold: 999,
          shippingFeeInr: 79,
        },
      }),
    });
    expect(enableRes.status).toBe(200);

    const orderRes = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'BookCraftStudio',
        Cookie: customerCookie,
      },
      body: JSON.stringify({
        orderKind: 'product',
        refId: product.id,
        quantity: 2,
        couponCode: 'GIFT10',
        paymentMethod: 'cod',
        shippingAddress: '42 MG Road, Indiranagar, Bengaluru, Karnataka - 560038',
        billingAddress: '42 MG Road, Indiranagar, Bengaluru, Karnataka - 560038',
        customerPhone: '+91 9876543210',
        customizations: {
          size: '11oz Standard',
          color: 'Black',
          customText: 'Happy Anniversary',
        },
        idempotencyKey: `cod-test-${crypto.randomBytes(6).toString('hex')}`,
      }),
    });
    expect(orderRes.status).toBe(201);
    const orderData = (await orderRes.json()) as {
      order: {
        id: number;
        order_number: string;
        payment_status: string;
        status: string;
        currency: string;
        total_amount: number;
        discount_amount: number;
      };
    };
    createdOrderIds.push(orderData.order.id);
    expect(orderData.order.payment_status).toBe('Cash on Delivery');
    expect(orderData.order.status).toBe('Processing');
    expect(orderData.order.currency).toBe('INR');
    expect(orderData.order.discount_amount).toBeGreaterThan(0);
    expect(orderData.order.total_amount).toBe(358.2);

    const afterProd = db.prepare(`SELECT stock_quantity FROM products WHERE id = ?`).get(product.id) as {
      stock_quantity: number;
    };
    expect(afterProd.stock_quantity).toBe(Math.max(0, initialStock - 2));

    // Disable COD and verify order rejection
    const disableRes = await fetch(`${baseUrl}/api/admin/marketplace-settings`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'BookCraftStudio',
        Cookie: adminCookie,
      },
      body: JSON.stringify({
        storePaymentSettings: {
          codEnabled: false,
          codMaxAmount: 25000,
          freeShippingThreshold: 999,
          shippingFeeInr: 79,
        },
      }),
    });
    expect(disableRes.status).toBe(200);

    const rejectedRes = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'BookCraftStudio',
        Cookie: customerCookie,
      },
      body: JSON.stringify({
        orderKind: 'product',
        refId: product.id,
        quantity: 1,
        paymentMethod: 'cod',
        shippingAddress: '42 MG Road, Bengaluru',
      }),
    });
    expect(rejectedRes.status).toBe(400);
  });

  it('allows admin to create and update Gift Store products with INR pricing and stock', async () => {
    const catRow = db
      .prepare(`SELECT id FROM product_categories WHERE store_section = 'gift_store' LIMIT 1`)
      .get() as { id: number };

    const createRes = await fetch(`${baseUrl}/api/admin/products`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'BookCraftStudio',
        Cookie: adminCookie,
      },
      body: JSON.stringify({
        category_id: catRow.id,
        store_section: 'gift_store',
        currency: 'INR',
        name: 'Royal Brass Desk Plaque Test',
        description: 'Custom engraved desk plaque',
        pricing_mode: 'fixed',
        base_price: 649,
        original_price: 999,
        stock_quantity: 18,
        sizes: ['Standard', 'Large'],
        colors: ['Royal Gold', 'Matte Black'],
        allow_photo_upload: true,
        allow_custom_text: true,
        is_trending: true,
        is_published: true,
        is_available: true,
      }),
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { product: CustomProduct };
    createdProductIds.push(created.product.id);
    expect(created.product.base_price).toBe(649);
    expect(created.product.original_price).toBe(999);
    expect(created.product.stock_quantity).toBe(18);
    expect(created.product.currency).toBe('INR');

    const updateRes = await fetch(`${baseUrl}/api/admin/products/${created.product.id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'BookCraftStudio',
        Cookie: adminCookie,
      },
      body: JSON.stringify({ base_price: 599, stock_quantity: 12 }),
    });
    expect(updateRes.status).toBe(200);
    const updated = (await updateRes.json()) as { product: CustomProduct };
    expect(updated.product.base_price).toBe(599);
    expect(updated.product.stock_quantity).toBe(12);

    const publicListRes = await fetch(`${baseUrl}/api/products?store=gift_store`);
    const publicList = (await publicListRes.json()) as { products: CustomProduct[] };
    const found = publicList.products.find((p) => p.id === created.product.id);
    expect(found?.base_price).toBe(599);
  });
});
