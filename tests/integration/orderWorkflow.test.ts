// @vitest-environment node
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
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
import { processRazorpayWebhookEventAsync } from '../../src/server/razorpay.ts';
import { createApiRouter } from '../../src/server/routes.ts';
import { PRIVATE_STORAGE_DIR } from '../../src/server/uploads.ts';
import path from 'path';

interface SentResendCapture {
  to: string[];
  subject: string;
  html: string;
  text: string;
}

describe('Automated Order Management, Razorpay & Transactional Email Workflow', () => {
  let server: http.Server;
  let baseUrl = '';
  let customerCookie = '';
  let otherCustomerCookie = '';
  let adminCookie = '';
  let testCustomerId = 0;
  let otherCustomerId = 0;
  let testAdminId = 0;
  let activeServiceId = 0;

  const createdOrderIds: number[] = [];
  const createdFilePaths: string[] = [];

  const envSnapshot: Record<string, string | undefined> = {
    RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID,
    RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET,
    RAZORPAY_WEBHOOK_SECRET: process.env.RAZORPAY_WEBHOOK_SECRET,
    ADMIN_EMAIL: process.env.ADMIN_EMAIL,
    EMAIL_FROM: process.env.EMAIL_FROM,
    EMAIL_PROVIDER: process.env.EMAIL_PROVIDER,
    EMAIL_PROVIDER_API_KEY: process.env.EMAIL_PROVIDER_API_KEY,
  };

  let sentEmails: SentResendCapture[] = [];
  let forceEmailFailure = false;
  let fetchSpy: ReturnType<typeof vi.spyOn> | null = null;
  let nextMockRzpOrderSeq = 1;

  beforeAll(async () => {
    initDatabase();

    const suffix = crypto.randomBytes(4).toString('hex');
    process.env.RAZORPAY_KEY_ID = 'rzp_test_orderflow_123';
    process.env.RAZORPAY_KEY_SECRET = 'rzp_test_orderflow_secret_987';
    process.env.RAZORPAY_WEBHOOK_SECRET = 'rzp_test_orderflow_wh_654';
    process.env.ADMIN_EMAIL = `studio-admin-${suffix}@example.com`;
    process.env.EMAIL_FROM = 'BookCraft Studio <noreply@bookcraft.test>';
    process.env.EMAIL_PROVIDER = 'resend';
    process.env.EMAIL_PROVIDER_API_KEY = 're_test_mock_key_123';

    const realFetch = globalThis.fetch;
    fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();

      if (url === 'https://api.resend.com/emails') {
        if (forceEmailFailure) {
          return new Response(JSON.stringify({ message: 'Simulated provider outage' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        const payload = JSON.parse(String(init?.body || '{}')) as SentResendCapture;
        sentEmails.push(payload);
        return new Response(
          JSON.stringify({ id: `re_msg_${crypto.randomBytes(5).toString('hex')}` }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url === 'https://api.razorpay.com/v1/orders') {
        const bodyObj = JSON.parse(String(init?.body || '{}'));
        const id = `order_wf_${nextMockRzpOrderSeq++}_${crypto.randomBytes(3).toString('hex')}`;
        return new Response(
          JSON.stringify({
            id,
            amount: bodyObj.amount,
            currency: bodyObj.currency,
            status: 'created',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (/^https:\/\/api\.razorpay\.com\/v1\/payments\/[^/]+\/refund$/.test(url)) {
        const bodyObj = JSON.parse(String(init?.body || '{}'));
        return new Response(
          JSON.stringify({
            id: `rfnd_${crypto.randomBytes(5).toString('hex')}`,
            amount: bodyObj.amount,
            status: 'initiated',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      return realFetch(input, init);
    });

    const app = express();
    app.post(
      '/api/webhooks/razorpay',
      express.raw({ type: 'application/json', limit: '1mb' }),
      async (req, res) => {
        const sig = String(req.headers['x-razorpay-signature'] || '');
        const evtId = req.headers['x-razorpay-event-id']
          ? String(req.headers['x-razorpay-event-id'])
          : undefined;
        const result = await processRazorpayWebhookEventAsync({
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
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address() as { port: number };
    baseUrl = `http://127.0.0.1:${addr.port}`;

    // Create primary customer, secondary customer (ownership isolation), and admin
    const c1 = db
      .prepare(
        `INSERT INTO customers (email, full_name, phone, company_or_pen_name, password_hash)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(
        `buyer1-${suffix}@example.com`,
        'Aarav Mehta',
        '+919800011223',
        'Royal Quill Press',
        hashPassword('StrongPass123!')
      );
    testCustomerId = Number(c1.lastInsertRowid);
    customerCookie = `${CUSTOMER_COOKIE_NAME}=${createCustomerSession(testCustomerId)}`;

    const c2 = db
      .prepare(
        `INSERT INTO customers (email, full_name, phone, company_or_pen_name, password_hash)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(
        `buyer2-${suffix}@example.com`,
        'Stranger User',
        '+919800099999',
        'Other Press',
        hashPassword('StrongPass123!')
      );
    otherCustomerId = Number(c2.lastInsertRowid);
    otherCustomerCookie = `${CUSTOMER_COOKIE_NAME}=${createCustomerSession(otherCustomerId)}`;

    const aRes = db
      .prepare(
        `INSERT INTO admin_accounts (email, full_name, role, is_active) VALUES (?, ?, 'super_admin', 1)`
      )
      .run(process.env.ADMIN_EMAIL, 'Workflow Test Admin');
    testAdminId = Number(aRes.lastInsertRowid);
    const aToken = createAdminSession(testAdminId, {
      ip: '127.0.0.1',
      headers: { 'user-agent': 'vitest' },
      socket: { remoteAddress: '127.0.0.1' },
    } as unknown as express.Request);
    adminCookie = `${ADMIN_COOKIE_NAME}=${aToken}`;

    const svc = db
      .prepare(
        `SELECT id FROM services WHERE is_published = 1 AND is_available = 1 AND pricing_mode != 'quote_only' AND base_price > 0 LIMIT 1`
      )
      .get() as { id: number } | undefined;
    expect(svc).toBeDefined();
    activeServiceId = svc!.id;
  });

  afterAll(async () => {
    fetchSpy?.mockRestore();
    for (const [k, v] of Object.entries(envSnapshot)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }

    for (const filePath of createdFilePaths) {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }

    for (const oid of createdOrderIds) {
      db.prepare('DELETE FROM email_delivery_logs WHERE order_id = ?').run(oid);
      db.prepare('DELETE FROM order_audit_logs WHERE order_id = ?').run(oid);
      db.prepare('DELETE FROM payments WHERE order_id = ?').run(oid);
      db.prepare('DELETE FROM uploaded_files WHERE order_id = ?').run(oid);
      db.prepare('DELETE FROM orders WHERE id = ?').run(oid);
    }
    if (testCustomerId) db.prepare('DELETE FROM customers WHERE id = ?').run(testCustomerId);
    if (otherCustomerId) db.prepare('DELETE FROM customers WHERE id = ?').run(otherCustomerId);
    if (testAdminId) db.prepare('DELETE FROM admin_accounts WHERE id = ?').run(testAdminId);

    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('creates cart checkout order with billing details, prevents idempotent duplicates, and dispatches Admin + Customer emails', async () => {
    sentEmails = [];

    // Add service to customer cart
    const addCartRes = await fetch(`${baseUrl}/api/customer/cart`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: customerCookie,
        'X-Requested-With': 'BookCraftStudio',
      },
      body: JSON.stringify({
        itemType: 'service',
        refId: activeServiceId,
        quantity: 1,
        customizations: { trimSize: '6x9', title: '=FormulaCheck' },
      }),
    });
    expect(addCartRes.status).toBe(201);

    const idemKey = `idem_${crypto.randomBytes(6).toString('hex')}`;
    const checkoutPayload = {
      billingName: 'Aarav Mehta Billing',
      billingEmail: 'billing-aarav@example.com',
      billingPhone: '+919811122334',
      billingAddress: '221B Royal Heritage Tower, Mumbai',
      shippingAddress: 'Same as billing',
      deliveryPreference: 'Express Digital Delivery',
      instructions: 'Gold foil spine preference.',
      acceptedTerms: true,
      idempotencyKey: idemKey,
    };

    const checkoutRes1 = await fetch(`${baseUrl}/api/customer/cart/checkout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: customerCookie,
        'X-Requested-With': 'BookCraftStudio',
      },
      body: JSON.stringify(checkoutPayload),
    });
    expect(checkoutRes1.status).toBe(201);
    const data1 = (await checkoutRes1.json()) as {
      order: {
        id: number;
        order_number: string;
        status: string;
        payment_status: string;
        billing_name: string;
        billing_email: string;
        billing_address: string;
        total_amount: number;
      };
    };
    createdOrderIds.push(data1.order.id);

    expect(data1.order.order_number).toMatch(/^BCS-\d{4}-[A-F0-9]{6}$/);
    expect(data1.order.status).toBe('Pending Payment');
    expect(data1.order.payment_status).toBe('Awaiting Payment');
    expect(data1.order.billing_name).toBe('Aarav Mehta Billing');
    expect(data1.order.billing_email).toBe('billing-aarav@example.com');
    expect(data1.order.billing_address).toBe('221B Royal Heritage Tower, Mumbai');

    // Verify Admin + Customer order creation emails were sent and logged cleanly
    expect(sentEmails.some((e) => e.to.includes(process.env.ADMIN_EMAIL!))).toBe(true);
    expect(sentEmails.some((e) => e.to.includes('billing-aarav@example.com'))).toBe(true);

    const emailLogs = db
      .prepare('SELECT purpose, status, provider_message_id FROM email_delivery_logs WHERE order_id = ?')
      .all(data1.order.id) as Array<{ purpose: string; status: string; provider_message_id: string | null }>;
    expect(emailLogs.length).toBe(2);
    expect(emailLogs.every((l) => l.status === 'sent' && Boolean(l.provider_message_id))).toBe(true);

    // Duplicate submission with same idempotencyKey must return existing order without creating a second one
    const emailCountBeforeDup = sentEmails.length;
    const checkoutRes2 = await fetch(`${baseUrl}/api/customer/cart/checkout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: customerCookie,
        'X-Requested-With': 'BookCraftStudio',
      },
      body: JSON.stringify(checkoutPayload),
    });
    expect(checkoutRes2.status).toBe(200);
    const data2 = (await checkoutRes2.json()) as { duplicate: boolean; order: { id: number } };
    expect(data2.duplicate).toBe(true);
    expect(data2.order.id).toBe(data1.order.id);
    expect(sentEmails.length).toBe(emailCountBeforeDup);
  });

  it('verifies Razorpay payment HMAC, rejects tampering, logs failures, handles idempotent webhooks & sends emails', async () => {
    sentEmails = [];

    // Place a direct order via /api/orders
    const createOrdRes = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: customerCookie,
        'X-Requested-With': 'BookCraftStudio',
      },
      body: JSON.stringify({
        orderKind: 'service',
        refId: activeServiceId,
        quantity: 1,
        deliveryPreference: 'Standard Digital Delivery',
        billingName: '=EvilCsvName',
        billingEmail: 'billing-rzp@example.com',
        billingAddress: '42 Marble Avenue',
        idempotencyKey: `direct_${crypto.randomBytes(5).toString('hex')}`,
      }),
    });
    expect(createOrdRes.status).toBe(201);
    const { order } = (await createOrdRes.json()) as { order: { id: number; order_number: string } };
    createdOrderIds.push(order.id);

    // Initiate Razorpay order
    const initPayRes = await fetch(`${baseUrl}/api/payments/razorpay/create-order`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: customerCookie,
        'X-Requested-With': 'BookCraftStudio',
      },
      body: JSON.stringify({ orderNumber: order.order_number }),
    });
    expect(initPayRes.status).toBe(201);
    const paySession = (await initPayRes.json()) as { razorpayOrderId: string };

    // 1. Report payment failure first
    sentEmails = [];
    const failRes = await fetch(`${baseUrl}/api/payments/razorpay/failed`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: customerCookie,
        'X-Requested-With': 'BookCraftStudio',
      },
      body: JSON.stringify({
        orderNumber: order.order_number,
        razorpay_order_id: paySession.razorpayOrderId,
        error_description: 'Card declined by bank',
      }),
    });
    expect(failRes.status).toBe(200);
    const afterFailRow = db.prepare('SELECT status, payment_status FROM orders WHERE id = ?').get(order.id) as {
      status: string;
      payment_status: string;
    };
    expect(afterFailRow.status).toBe('Payment Failed');
    expect(afterFailRow.payment_status).toBe('Payment Failed');
    expect(sentEmails.length).toBeGreaterThanOrEqual(2); // Admin + Customer failure emails

    // 2. Tampered HMAC signature must fail 400 and leave order unpaid
    const badVerify = await fetch(`${baseUrl}/api/payments/razorpay/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: customerCookie,
        'X-Requested-With': 'BookCraftStudio',
      },
      body: JSON.stringify({
        orderNumber: order.order_number,
        razorpay_order_id: paySession.razorpayOrderId,
        razorpay_payment_id: 'pay_bad_sig',
        razorpay_signature: 'f'.repeat(64),
      }),
    });
    expect(badVerify.status).toBe(400);

    // 3. Valid HMAC signature confirms order, sets Paid (Razorpay), saves transaction_id, sends receipts
    sentEmails = [];
    const payId = `pay_ok_${crypto.randomBytes(4).toString('hex')}`;
    const validSig = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET!)
      .update(`${paySession.razorpayOrderId}|${payId}`)
      .digest('hex');

    const okVerify = await fetch(`${baseUrl}/api/payments/razorpay/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: customerCookie,
        'X-Requested-With': 'BookCraftStudio',
      },
      body: JSON.stringify({
        orderNumber: order.order_number,
        razorpay_order_id: paySession.razorpayOrderId,
        razorpay_payment_id: payId,
        razorpay_signature: validSig,
      }),
    });
    expect(okVerify.status).toBe(200);

    const paidRow = db
      .prepare('SELECT status, payment_status, transaction_id, paid_at FROM orders WHERE id = ?')
      .get(order.id) as {
      status: string;
      payment_status: string;
      transaction_id: string;
      paid_at: string | null;
    };
    expect(paidRow.status).toBe('Payment Confirmed');
    expect(paidRow.payment_status).toBe('Paid (Razorpay)');
    expect(paidRow.transaction_id).toBe(payId);
    expect(paidRow.paid_at).not.toBeNull();
    expect(sentEmails.some((e) => e.to.includes(process.env.ADMIN_EMAIL!))).toBe(true);
    expect(sentEmails.some((e) => e.to.some((r) => r.includes('buyer1')))).toBe(true);

    // 4. Signed webhook payment.captured replay + idempotency check
    const whBody = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: payId,
            order_id: paySession.razorpayOrderId,
            method: 'upi',
          },
        },
      },
    });
    const whSig = crypto
      .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET!)
      .update(Buffer.from(whBody, 'utf8'))
      .digest('hex');
    const eventId = `evt_id_${crypto.randomBytes(4).toString('hex')}`;

    const whRes1 = await fetch(`${baseUrl}/api/webhooks/razorpay`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-signature': whSig,
        'x-razorpay-event-id': eventId,
      },
      body: whBody,
    });
    expect(whRes1.status).toBe(200);
    const emailCountAfterWh1 = sentEmails.length;

    const whRes2 = await fetch(`${baseUrl}/api/webhooks/razorpay`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-signature': whSig,
        'x-razorpay-event-id': eventId,
      },
      body: whBody,
    });
    expect(whRes2.status).toBe(200);
    const whJson2 = (await whRes2.json()) as { duplicate: boolean };
    expect(whJson2.duplicate).toBe(true);
    expect(sentEmails.length).toBe(emailCountAfterWh1);
  });

  it('enforces strict customer ownership and completes missing-info, revision, final-delivery, CSV export, email-retry & refund flows', async () => {
    const targetOrderId = createdOrderIds[createdOrderIds.length - 1];
    const targetOrder = db
      .prepare('SELECT order_number FROM orders WHERE id = ?')
      .get(targetOrderId) as { order_number: string };

    // 1. Ownership isolation: secondary customer cannot access primary customer's order
    const unauthView = await fetch(`${baseUrl}/api/customer/orders/${targetOrder.order_number}`, {
      headers: { Cookie: otherCustomerCookie },
    });
    expect(unauthView.status).toBe(404);

    const unauthSubmit = await fetch(
      `${baseUrl}/api/customer/orders/${targetOrder.order_number}/submit-info`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: otherCustomerCookie,
          'X-Requested-With': 'BookCraftStudio',
        },
        body: JSON.stringify({ details: 'Hijack attempt' }),
      }
    );
    expect(unauthSubmit.status).toBe(404);

    // 2. Admin requests missing info -> Customer notified -> Customer submits info -> transitions to Processing & Admin notified
    sentEmails = [];
    const reqInfoRes = await fetch(`${baseUrl}/api/admin/orders/${targetOrderId}/request-info`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: adminCookie,
        'X-Requested-With': 'BookCraftStudio',
      },
      body: JSON.stringify({ message: 'Please confirm final spine width in mm.' }),
    });
    expect(reqInfoRes.status).toBe(200);
    expect((await reqInfoRes.json()).order.status).toBe('Awaiting Customer Information');
    expect(sentEmails.some((e) => e.to.some((r) => r.includes('buyer1')))).toBe(true);

    sentEmails = [];
    const submitInfoRes = await fetch(
      `${baseUrl}/api/customer/orders/${targetOrder.order_number}/submit-info`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: customerCookie,
          'X-Requested-With': 'BookCraftStudio',
        },
        body: JSON.stringify({ details: 'Spine width is 18.5mm cream paper.' }),
      }
    );
    expect(submitInfoRes.status).toBe(200);
    expect((await submitInfoRes.json()).order.status).toBe('Processing');
    expect(sentEmails.some((e) => e.to.includes(process.env.ADMIN_EMAIL!))).toBe(true);

    // 3. Customer requests revision -> status becomes Revision Requested + Admin & Customer emailed
    sentEmails = [];
    const revRes = await fetch(
      `${baseUrl}/api/customer/orders/${targetOrder.order_number}/request-revision`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: customerCookie,
          'X-Requested-With': 'BookCraftStudio',
        },
        body: JSON.stringify({ notes: 'Please enlarge subtitle kerning slightly.' }),
      }
    );
    expect(revRes.status).toBe(200);
    expect((await revRes.json()).order.status).toBe('Revision Requested');
    expect(sentEmails.length).toBeGreaterThanOrEqual(2);

    // 4. Upload final artwork PDF (valid PDF header) + Send Final Delivery Email + Download Authorization
    const validPdfBytes = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF');
    const fd = new FormData();
    fd.append('files', new Blob([validPdfBytes], { type: 'application/pdf' }), 'final-cover.pdf');

    const uploadFinalRes = await fetch(`${baseUrl}/api/admin/orders/${targetOrderId}/final-files`, {
      method: 'POST',
      headers: {
        Cookie: adminCookie,
        'X-Requested-With': 'BookCraftStudio',
      },
      body: fd,
    });
    expect(uploadFinalRes.status).toBe(200);

    const fileRow = db
      .prepare(
        `SELECT id, stored_name FROM uploaded_files WHERE order_id = ? AND file_purpose = 'final_artwork' ORDER BY id DESC LIMIT 1`
      )
      .get(targetOrderId) as { id: number; stored_name: string };
    createdFilePaths.push(path.join(PRIVATE_STORAGE_DIR, fileRow.stored_name));

    // Unauthenticated download => 401; wrong customer => 403; owner => 200
    expect((await fetch(`${baseUrl}/api/files/${fileRow.id}/download`)).status).toBe(401);
    expect(
      (
        await fetch(`${baseUrl}/api/files/${fileRow.id}/download`, {
          headers: { Cookie: otherCustomerCookie },
        })
      ).status
    ).toBe(403);
    expect(
      (
        await fetch(`${baseUrl}/api/files/${fileRow.id}/download`, {
          headers: { Cookie: customerCookie },
        })
      ).status
    ).toBe(200);

    sentEmails = [];
    const sendDelRes = await fetch(`${baseUrl}/api/admin/orders/${targetOrderId}/send-delivery`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: adminCookie,
        'X-Requested-With': 'BookCraftStudio',
      },
      body: JSON.stringify({ message: 'Your print-ready PDF is ready!', markCompleted: true }),
    });
    expect(sendDelRes.status).toBe(200);
    expect((await sendDelRes.json()).order.status).toBe('Completed');
    expect(sentEmails.some((e) => e.to.some((r) => r.includes('buyer1')))).toBe(true);

    // 5. Admin KPI overview, Search/Filter & formula-safe CSV Export
    const ovRes = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: { Cookie: adminCookie },
    });
    expect(ovRes.status).toBe(200);
    const ovData = (await ovRes.json()) as {
      stats: { totalOrders: number; paidOrders: number; completedOrders: number; totalRevenue: number };
    };
    expect(ovData.stats.totalOrders).toBeGreaterThanOrEqual(2);
    expect(ovData.stats.paidOrders).toBeGreaterThanOrEqual(1);
    expect(ovData.stats.completedOrders).toBeGreaterThanOrEqual(1);
    expect(ovData.stats.totalRevenue).toBeGreaterThan(0);

    const searchRes = await fetch(
      `${baseUrl}/api/admin/orders?q=${encodeURIComponent(targetOrder.order_number)}&payment_status=paid`,
      { headers: { Cookie: adminCookie } }
    );
    expect(searchRes.status).toBe(200);
    const searchJson = (await searchRes.json()) as { orders: Array<{ id: number }> };
    expect(searchJson.orders.some((o) => o.id === targetOrderId)).toBe(true);

    const csvRes = await fetch(
      `${baseUrl}/api/admin/orders/export.csv?q=${encodeURIComponent(targetOrder.order_number)}`,
      { headers: { Cookie: adminCookie } }
    );
    expect(csvRes.status).toBe(200);
    const csvText = await csvRes.text();
    // Neutralized leading '=' on '=EvilCsvName'
    expect(csvText).toContain('"\'=EvilCsvName"');

    // 6. Failed email -> logged failed after retry -> Admin manually resends cleanly
    forceEmailFailure = true;
    const failedUpdateRes = await fetch(`${baseUrl}/api/admin/orders/${targetOrderId}/customer-update`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: adminCookie,
        'X-Requested-With': 'BookCraftStudio',
      },
      body: JSON.stringify({
        subject: 'Outage Recovery Check',
        message: 'Testing manual resend capability.',
      }),
    });
    expect(failedUpdateRes.status).toBe(200);
    const failedUpdateBody = (await failedUpdateRes.json()) as { ok: boolean };
    expect(failedUpdateBody.ok).toBe(false);

    const failedLogRow = db
      .prepare(
        `SELECT id, status FROM email_delivery_logs WHERE order_id = ? AND purpose = 'customer_studio_update' ORDER BY id DESC LIMIT 1`
      )
      .get(targetOrderId) as { id: number; status: string };
    expect(failedLogRow.status).toBe('failed');

    forceEmailFailure = false;
    sentEmails = [];
    const resendRes = await fetch(`${baseUrl}/api/admin/email-logs/${failedLogRow.id}/resend`, {
      method: 'POST',
      headers: {
        Cookie: adminCookie,
        'X-Requested-With': 'BookCraftStudio',
      },
    });
    expect(resendRes.status).toBe(200);
    const resentRow = db
      .prepare('SELECT status, retry_count FROM email_delivery_logs WHERE id = ?')
      .get(failedLogRow.id) as { status: string; retry_count: number };
    expect(resentRow.status).toBe('sent');
    expect(resentRow.retry_count).toBeGreaterThanOrEqual(1);
    expect(sentEmails.length).toBe(1);

    // 7. Admin initiates Razorpay refund + completes refund
    sentEmails = [];
    const initRefundRes = await fetch(`${baseUrl}/api/admin/orders/${targetOrderId}/cancel-refund`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: adminCookie,
        'X-Requested-With': 'BookCraftStudio',
      },
      body: JSON.stringify({
        action: 'initiate_refund',
        reason: 'Customer requested cancellation post-review',
        processGatewayRefund: true,
      }),
    });
    expect(initRefundRes.status).toBe(200);
    const initRefundBody = (await initRefundRes.json()) as {
      ok: boolean;
      refundRef: string;
      order: { payment_status: string };
    };
    expect(initRefundBody.refundRef).toMatch(/^rfnd_/);
    expect(initRefundBody.order.payment_status).toBe('Refund Initiated');

    const compRefundRes = await fetch(`${baseUrl}/api/admin/orders/${targetOrderId}/cancel-refund`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: adminCookie,
        'X-Requested-With': 'BookCraftStudio',
      },
      body: JSON.stringify({
        action: 'complete_refund',
        reason: 'Settled to source account',
      }),
    });
    expect(compRefundRes.status).toBe(200);
    const compRefundBody = (await compRefundRes.json()) as {
      order: { status: string; payment_status: string };
    };
    expect(compRefundBody.order.status).toBe('Refunded');
    expect(compRefundBody.order.payment_status).toBe('Refunded (Razorpay)');
  });
});
