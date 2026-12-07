// @vitest-environment node
import crypto from 'crypto';
import express from 'express';
import http from 'http';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  ADMIN_COOKIE_NAME,
  createAdminSession,
  createCustomerSession,
  CUSTOMER_COOKIE_NAME,
  hashPassword,
} from '../../src/server/auth.ts';
import { db, initDatabase } from '../../src/server/db.ts';
import { processRazorpayWebhookEvent } from '../../src/server/razorpay.ts';
import { createApiRouter } from '../../src/server/routes.ts';

describe('GuruPrompt AI Marketplace — Integration, Security & Razorpay Verification', () => {
  let server: http.Server;
  let baseUrl = '';
  let customerCookie = '';
  let adminCookie = '';
  let testCustomerId = 0;
  let testAdminId = 0;
  let createdPromptId = 0;
  let createdPromptSlug = '';

  const createdOrderIds: number[] = [];
  const origRzpKeyId = process.env.RAZORPAY_KEY_ID;
  const origRzpKeySecret = process.env.RAZORPAY_KEY_SECRET;
  const origRzpWebhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;

  beforeAll(async () => {
    initDatabase();

    process.env.RAZORPAY_KEY_ID = 'rzp_test_unit_key_12345';
    process.env.RAZORPAY_KEY_SECRET = 'rzp_test_unit_secret_987654321';
    process.env.RAZORPAY_WEBHOOK_SECRET = 'rzp_test_webhook_secret_456789';

    const app = express();
    app.post(
      '/api/webhooks/razorpay',
      express.raw({ type: 'application/json', limit: '1mb' }),
      (req, res) => {
        const sig = String(req.headers['x-razorpay-signature'] || '');
        const evtId = req.headers['x-razorpay-event-id']
          ? String(req.headers['x-razorpay-event-id'])
          : undefined;
        const result = processRazorpayWebhookEvent({
          rawBody: Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body || {})),
          signatureHeader: sig,
          eventIdHeader: evtId,
        });
        if (!result.ok) {
          res.status(result.statusCode).json({ error: result.error });
          return;
        }
        res.status(200).json({ ok: true, duplicate: Boolean(result.duplicate), eventType: result.eventType });
      }
    );
    app.use(express.json({ limit: '2mb' }));
    app.use('/api', createApiRouter());

    server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address() as { port: number };
    baseUrl = `http://127.0.0.1:${addr.port}`;

    // Create dedicated test customer & admin
    const uniqueSuffix = crypto.randomBytes(4).toString('hex');
    const cRes = db
      .prepare(
        `INSERT INTO customers (email, full_name, phone, company_or_pen_name, password_hash)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(
        `prompt-test-${uniqueSuffix}@example.com`,
        'Prompt Tester',
        '+919900011223',
        'Test Atelier',
        hashPassword('Password123!')
      );
    testCustomerId = Number(cRes.lastInsertRowid);
    const cToken = createCustomerSession(testCustomerId);
    customerCookie = `${CUSTOMER_COOKIE_NAME}=${cToken}`;

    const aRes = db
      .prepare(
        `INSERT INTO admin_accounts (email, full_name, role, is_active)
         VALUES (?, ?, 'super_admin', 1)`
      )
      .run(`prompt-admin-${uniqueSuffix}@example.com`, 'Prompt Test Admin');
    testAdminId = Number(aRes.lastInsertRowid);
    const aToken = createAdminSession(testAdminId, {
      ip: '127.0.0.1',
      headers: { 'user-agent': 'vitest' },
      socket: { remoteAddress: '127.0.0.1' },
    } as unknown as express.Request);
    adminCookie = `${ADMIN_COOKIE_NAME}=${aToken}`;
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    if (origRzpKeyId === undefined) delete process.env.RAZORPAY_KEY_ID;
    else process.env.RAZORPAY_KEY_ID = origRzpKeyId;
    if (origRzpKeySecret === undefined) delete process.env.RAZORPAY_KEY_SECRET;
    else process.env.RAZORPAY_KEY_SECRET = origRzpKeySecret;
    if (origRzpWebhookSecret === undefined) delete process.env.RAZORPAY_WEBHOOK_SECRET;
    else process.env.RAZORPAY_WEBHOOK_SECRET = origRzpWebhookSecret;

    if (createdPromptId) {
      db.prepare('DELETE FROM ai_prompts WHERE id = ?').run(createdPromptId);
    }
    for (const oid of createdOrderIds) {
      db.prepare('DELETE FROM prompt_orders WHERE id = ?').run(oid);
    }
    if (testCustomerId) {
      db.prepare('DELETE FROM customers WHERE id = ?').run(testCustomerId);
    }
    if (testAdminId) {
      db.prepare('DELETE FROM admin_accounts WHERE id = ?').run(testAdminId);
    }
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('masks locked premium full_prompt on public endpoints while exposing free prompts', async () => {
    const res = await fetch(`${baseUrl}/api/prompts`);
    expect(res.status).toBe(200);
    const data = (await res.json()) as { prompts: Array<Record<string, unknown>> };
    expect(data.prompts.length).toBeGreaterThanOrEqual(8);

    const freePrompt = data.prompts.find((p) => p.is_free === 1);
    const paidPrompt = data.prompts.find((p) => p.is_free === 0);
    expect(freePrompt).toBeDefined();
    expect(paidPrompt).toBeDefined();

    expect(freePrompt?.is_locked).toBe(false);
    expect(typeof freePrompt?.full_prompt).toBe('string');
    expect((freePrompt?.full_prompt as string).length).toBeGreaterThan(20);

    // STRICT SECURITY: unpurchased premium prompt MUST have full_prompt === null
    expect(paidPrompt?.is_locked).toBe(true);
    expect(paidPrompt?.full_prompt).toBeNull();
  });

  it('rejects claiming a paid prompt via claim-free with 403', async () => {
    const listRes = await fetch(`${baseUrl}/api/prompts?type=premium`);
    const listData = (await listRes.json()) as { prompts: Array<{ id: number }> };
    const paidId = listData.prompts[0].id;

    const claimRes = await fetch(`${baseUrl}/api/prompts/${paidId}/claim-free`, {
      method: 'POST',
      headers: {
        Cookie: customerCookie,
        'X-Requested-With': 'BookCraftStudio',
      },
    });
    expect(claimRes.status).toBe(403);
  });

  it('rejects forged binary image uploads via magic-byte validation', async () => {
    const form = new FormData();
    const fakePng = new Blob([Buffer.from('NOT_A_REAL_PNG_HEADER')], { type: 'image/png' });
    form.append('images', fakePng, 'malicious.png');

    const res = await fetch(`${baseUrl}/api/admin/prompts/upload-images`, {
      method: 'POST',
      headers: {
        Cookie: adminCookie,
        'X-Requested-With': 'BookCraftStudio',
      },
      body: form,
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toMatch(/validation/i);
  });

  it('allows Admin to create, publish, sell via HMAC-verified Razorpay, unlock library, and notify on version bump', async () => {
    // 1. Admin creates a new premium prompt
    const platRes = await fetch(`${baseUrl}/api/prompts/config`);
    const cfg = (await platRes.json()) as {
      platforms: Array<{ id: number }>;
      categories: Array<{ id: number }>;
    };

    const secretPromptText =
      'SECRET_INTEGRATION_PROMPT_V1: Shot on Phase One XF IQ4, midnight navy & royal purple editorial lighting --ar 3:4';

    const createRes = await fetch(`${baseUrl}/api/admin/prompts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: adminCookie,
        'X-Requested-With': 'BookCraftStudio',
      },
      body: JSON.stringify({
        title: 'Integration Vault Portrait Prompt',
        short_description: 'Test premium prompt verifying payment gate and unlock lifecycle.',
        full_prompt: secretPromptText,
        platform_id: cfg.platforms[0].id,
        category_id: cfg.categories[0].id,
        is_free: false,
        price: 120,
        tags: ['integration', 'portrait'],
        difficulty: 'Pro',
        purpose: 'Security Verification',
        expected_output: 'Portrait shot',
        is_published: true,
      }),
    });
    expect(createRes.status).toBe(201);
    const createdJson = (await createRes.json()) as { prompt: { id: number; slug: string } };
    createdPromptId = createdJson.prompt.id;
    createdPromptSlug = createdJson.prompt.slug;

    // 2. Verify locked for customer before purchase
    const lockedDetailRes = await fetch(`${baseUrl}/api/prompts/${createdPromptSlug}`, {
      headers: { Cookie: customerCookie },
    });
    const lockedDetail = (await lockedDetailRes.json()) as {
      prompt: { is_locked: boolean; full_prompt: string | null };
    };
    expect(lockedDetail.prompt.is_locked).toBe(true);
    expect(lockedDetail.prompt.full_prompt).toBeNull();

    // 3. Intercept ONLY outbound Razorpay API order creation call
    const realFetch = globalThis.fetch;
    const mockRzpOrderId = `order_test_${crypto.randomBytes(5).toString('hex')}`;
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === 'https://api.razorpay.com/v1/orders') {
        const bodyObj = JSON.parse(String(init?.body || '{}'));
        return new Response(
          JSON.stringify({
            id: mockRzpOrderId,
            amount: bodyObj.amount,
            currency: bodyObj.currency,
            status: 'created',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return realFetch(input, init);
    });

    // Apply GURU20 coupon (20% off ₹120 => ₹96 => 9600 paise)
    const orderRes = await fetch(`${baseUrl}/api/prompts/checkout/create-order`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: customerCookie,
        'X-Requested-With': 'BookCraftStudio',
      },
      body: JSON.stringify({
        itemType: 'prompt',
        refId: createdPromptId,
        couponCode: 'GURU20',
      }),
    });
    fetchSpy.mockRestore();

    expect(orderRes.status).toBe(200);
    const orderData = (await orderRes.json()) as {
      razorpayOrderId: string;
      amountMinor: number;
      orderNumber: string;
    };
    expect(orderData.amountMinor).toBe(9600);

    const dbOrd = db
      .prepare('SELECT id FROM prompt_orders WHERE order_number = ?')
      .get(orderData.orderNumber) as { id: number };
    createdOrderIds.push(dbOrd.id);

    // 4. Reject tampered HMAC signature
    const badVerify = await fetch(`${baseUrl}/api/prompts/checkout/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: customerCookie,
        'X-Requested-With': 'BookCraftStudio',
      },
      body: JSON.stringify({
        orderNumber: orderData.orderNumber,
        razorpay_order_id: orderData.razorpayOrderId,
        razorpay_payment_id: 'pay_tampered_111',
        razorpay_signature: '0'.repeat(64),
      }),
    });
    expect(badVerify.status).toBe(400);

    // 5. Compute authentic HMAC-SHA256 signature using server secret & verify
    const payId = `pay_valid_${crypto.randomBytes(4).toString('hex')}`;
    const validSig = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET!)
      .update(`${orderData.razorpayOrderId}|${payId}`)
      .digest('hex');

    const okVerify = await fetch(`${baseUrl}/api/prompts/checkout/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: customerCookie,
        'X-Requested-With': 'BookCraftStudio',
      },
      body: JSON.stringify({
        orderNumber: orderData.orderNumber,
        razorpay_order_id: orderData.razorpayOrderId,
        razorpay_payment_id: payId,
        razorpay_signature: validSig,
      }),
    });
    expect(okVerify.status).toBe(200);
    const verifiedBody = (await okVerify.json()) as { ok: boolean; alreadyPaid: boolean };
    expect(verifiedBody.ok).toBe(true);
    expect(verifiedBody.alreadyPaid).toBe(false);

    // Replay verification must remain idempotent
    const replayVerify = await fetch(`${baseUrl}/api/prompts/checkout/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: customerCookie,
        'X-Requested-With': 'BookCraftStudio',
      },
      body: JSON.stringify({
        orderNumber: orderData.orderNumber,
        razorpay_order_id: orderData.razorpayOrderId,
        razorpay_payment_id: payId,
        razorpay_signature: validSig,
      }),
    });
    expect(replayVerify.status).toBe(200);
    const replayBody = (await replayVerify.json()) as { alreadyPaid: boolean };
    expect(replayBody.alreadyPaid).toBe(true);

    // 6. Unlocked customer now receives full_prompt cleanly
    const unlockedRes = await fetch(`${baseUrl}/api/prompts/${createdPromptSlug}`, {
      headers: { Cookie: customerCookie },
    });
    const unlockedDetail = (await unlockedRes.json()) as {
      prompt: { is_locked: boolean; full_prompt: string | null };
    };
    expect(unlockedDetail.prompt.is_locked).toBe(false);
    expect(unlockedDetail.prompt.full_prompt).toBe(secretPromptText);

    // 7. Admin bumps version -> customer receives Prompt Update notification in My Library
    const bumpRes = await fetch(`${baseUrl}/api/admin/prompts/${createdPromptId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: adminCookie,
        'X-Requested-With': 'BookCraftStudio',
      },
      body: JSON.stringify({
        version: 'v2.0',
        update_notes: 'Added studio volumetric rim cue',
        notify_buyers: true,
      }),
    });
    expect(bumpRes.status).toBe(200);
    const bumpData = (await bumpRes.json()) as { notifiedCount: number };
    expect(bumpData.notifiedCount).toBe(1);

    const libRes = await fetch(`${baseUrl}/api/prompts/me/library`, {
      headers: { Cookie: customerCookie },
    });
    const libData = (await libRes.json()) as {
      entries: Array<{ prompt_id: number; has_update: boolean }>;
      unreadCount: number;
    };
    expect(libData.unreadCount).toBeGreaterThanOrEqual(1);
    const entry = libData.entries.find((e) => e.prompt_id === createdPromptId);
    expect(entry?.has_update).toBe(true);
  });

  it('unlocks all prompts in a ₹99 Combo Pack via verified Razorpay webhook payment.captured', async () => {
    const combosRes = await fetch(`${baseUrl}/api/prompts/combos`);
    const combosData = (await combosRes.json()) as {
      combos: Array<{ id: number; title: string; price: number; prompts: Array<{ id: number }> }>;
    };
    const videoCombo = combosData.combos.find((c) => c.title.includes('AI Video Creator Combo'));
    expect(videoCombo).toBeDefined();
    expect(videoCombo!.price).toBe(99);
    expect(videoCombo!.prompts.length).toBeGreaterThanOrEqual(2);

    const mockComboRzpOrder = `order_combo_${crypto.randomBytes(4).toString('hex')}`;
    const realFetch = globalThis.fetch;
    const spy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === 'https://api.razorpay.com/v1/orders') {
        return new Response(
          JSON.stringify({ id: mockComboRzpOrder, amount: 9900, currency: 'INR', status: 'created' }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return realFetch(input, init);
    });

    const createOrdRes = await fetch(`${baseUrl}/api/prompts/checkout/create-order`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: customerCookie,
        'X-Requested-With': 'BookCraftStudio',
      },
      body: JSON.stringify({
        itemType: 'combo',
        refId: videoCombo!.id,
      }),
    });
    spy.mockRestore();
    expect(createOrdRes.status).toBe(200);
    const ordJson = (await createOrdRes.json()) as { orderNumber: string };
    const dbOrd = db
      .prepare('SELECT id FROM prompt_orders WHERE order_number = ?')
      .get(ordJson.orderNumber) as { id: number };
    createdOrderIds.push(dbOrd.id);

    // Dispatch signed Razorpay webhook event
    const webhookPayload = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: `pay_wh_${crypto.randomBytes(4).toString('hex')}`,
            order_id: mockComboRzpOrder,
            method: 'upi',
          },
        },
      },
    });
    const whSig = crypto
      .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET!)
      .update(Buffer.from(webhookPayload, 'utf8'))
      .digest('hex');

    const whRes = await fetch(`${baseUrl}/api/webhooks/razorpay`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-signature': whSig,
        'x-razorpay-event-id': `evt_${crypto.randomBytes(4).toString('hex')}`,
      },
      body: webhookPayload,
    });
    expect(whRes.status).toBe(200);

    // Every member prompt in the ₹99 Combo Pack must now be unlocked in My Library
    const libRes = await fetch(`${baseUrl}/api/prompts/me/library`, {
      headers: { Cookie: customerCookie },
    });
    const libData = (await libRes.json()) as { entries: Array<{ prompt_id: number }> };
    const ownedIds = new Set(libData.entries.map((e) => e.prompt_id));
    for (const member of videoCombo!.prompts) {
      expect(ownedIds.has(member.id)).toBe(true);
    }
  });
});
