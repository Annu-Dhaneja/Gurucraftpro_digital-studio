// @vitest-environment node
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  ADMIN_COOKIE_NAME,
  createAdminSession,
  createCustomerSession,
  CUSTOMER_COOKIE_NAME,
  hashPassword,
} from '../../src/server/auth.ts';
import { BACKUP_STORAGE_DIR } from '../../src/server/cmsBackupRoutes.ts';
import { db, initDatabase } from '../../src/server/db.ts';
import { processRazorpayWebhookEventAsync } from '../../src/server/razorpay.ts';
import { handleRobotsTxt, handleSitemapXml } from '../../src/server/extraRoutes.ts';
import { createApiRouter } from '../../src/server/routes.ts';
import { PUBLIC_STORAGE_DIR } from '../../src/server/uploads.ts';

interface CapturedEmail {
  to: string[];
  subject: string;
  html: string;
  text: string;
}

// Valid minimal 1x1 PNG (68 bytes)
const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

describe('Master Project Upgrade: Auth Hardening, Razorpay, CMS, Media & SQLite Backups', () => {
  let server: http.Server;
  let baseUrl = '';

  let primaryAdminId = 0;
  let primaryAdminEmail = '';
  let superAdminCookie = '';

  let testCustomerId = 0;
  let customerCookie = '';
  let activeServiceId = 0;
  let paidPromptId = 0;

  let prevNavigationRow: { value_json: string } | undefined;

  const createdOrderIds: number[] = [];
  const createdPromptOrderIds: number[] = [];
  const createdBlogIds: number[] = [];
  const createdPageIds: number[] = [];
  const createdFileIds: number[] = [];
  const createdFilePaths: string[] = [];
  const createdBackupIds: number[] = [];
  const createdRevisionKeys: Array<{ type: string; key: string }> = [];

  const envSnapshot: Record<string, string | undefined> = {
    ADMIN_EMAIL: process.env.ADMIN_EMAIL,
    ADMIN_PASSWORD: process.env.ADMIN_PASSWORD,
    RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID,
    RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET,
    RAZORPAY_WEBHOOK_SECRET: process.env.RAZORPAY_WEBHOOK_SECRET,
    EMAIL_FROM: process.env.EMAIL_FROM,
    EMAIL_PROVIDER: process.env.EMAIL_PROVIDER,
    EMAIL_PROVIDER_API_KEY: process.env.EMAIL_PROVIDER_API_KEY,
  };

  let sentEmails: CapturedEmail[] = [];
  let fetchSpy: ReturnType<typeof vi.spyOn> | null = null;
  let mockOrderSeq = 1;

  beforeAll(async () => {
    initDatabase();

    const suffix = crypto.randomBytes(4).toString('hex');
    primaryAdminEmail = `master-admin-${suffix}@example.com`;

    process.env.ADMIN_EMAIL = primaryAdminEmail;
    delete process.env.ADMIN_PASSWORD;
    process.env.RAZORPAY_KEY_ID = 'rzp_test_master_123';
    process.env.RAZORPAY_KEY_SECRET = 'rzp_test_master_secret_456';
    process.env.RAZORPAY_WEBHOOK_SECRET = 'rzp_test_master_wh_789';
    process.env.EMAIL_FROM = 'BookCraft Studio <noreply@bookcraft.test>';
    process.env.EMAIL_PROVIDER = 'resend';
    process.env.EMAIL_PROVIDER_API_KEY = 're_test_master_mock';

    prevNavigationRow = db
      .prepare(`SELECT value_json FROM site_settings WHERE key = 'navigation_settings'`)
      .get() as { value_json: string } | undefined;

    const realFetch = globalThis.fetch;
    fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === 'https://api.resend.com/emails') {
        const payload = JSON.parse(String(init?.body || '{}')) as CapturedEmail;
        sentEmails.push(payload);
        return new Response(JSON.stringify({ id: `re_msg_${crypto.randomBytes(4).toString('hex')}` }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === 'https://api.razorpay.com/v1/orders') {
        const bodyObj = JSON.parse(String(init?.body || '{}'));
        const id = `order_mu_${mockOrderSeq++}_${crypto.randomBytes(3).toString('hex')}`;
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
    app.get('/sitemap.xml', handleSitemapXml);
    app.get('/robots.txt', handleRobotsTxt);
    app.use('/api', createApiRouter());

    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address() as { port: number };
    baseUrl = `http://127.0.0.1:${addr.port}`;

    // Create Admin account with empty password_hash to verify requiresPasswordSetup flow
    const admRes = db
      .prepare(`INSERT INTO admin_accounts (email, full_name, role, is_active, password_hash) VALUES (?, ?, 'super_admin', 1, '')`)
      .run(primaryAdminEmail, 'Master Upgrade Admin');
    primaryAdminId = Number(admRes.lastInsertRowid);

    const token = createAdminSession(primaryAdminId, {
      ip: '127.0.0.1',
      headers: { 'user-agent': 'vitest-master' },
      socket: { remoteAddress: '127.0.0.1' },
    } as unknown as express.Request);
    superAdminCookie = `${ADMIN_COOKIE_NAME}=${token}`;

    // Create test customer
    const custRes = db
      .prepare(`INSERT INTO customers (email, full_name, phone, company_or_pen_name, password_hash) VALUES (?, ?, ?, ?, ?)`)
      .run(`mu-cust-${suffix}@example.com`, 'Kavya Rao', '+919900112233', 'Obsidian Ink', hashPassword('StrongPass123!'));
    testCustomerId = Number(custRes.lastInsertRowid);
    customerCookie = `${CUSTOMER_COOKIE_NAME}=${createCustomerSession(testCustomerId)}`;

    const svc = db
      .prepare(`SELECT id FROM services WHERE is_published = 1 AND is_available = 1 AND pricing_mode != 'quote_only' AND base_price > 0 LIMIT 1`)
      .get() as { id: number } | undefined;
    expect(svc).toBeDefined();
    activeServiceId = svc!.id;

    const paidPrompt = db
      .prepare(`SELECT id FROM ai_prompts WHERE is_published = 1 AND is_free = 0 AND price > 0 LIMIT 1`)
      .get() as { id: number } | undefined;
    expect(paidPrompt).toBeDefined();
    paidPromptId = paidPrompt!.id;
  });

  afterAll(async () => {
    fetchSpy?.mockRestore();
    for (const [k, v] of Object.entries(envSnapshot)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }

    if (prevNavigationRow) {
      db.prepare(
        `INSERT INTO site_settings (key, value_json, updated_at)
         VALUES ('navigation_settings', ?, datetime('now'))
         ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')`
      ).run(prevNavigationRow.value_json);
    }

    for (const fPath of createdFilePaths) {
      if (fs.existsSync(fPath)) fs.unlinkSync(fPath);
    }
    for (const fId of createdFileIds) {
      const row = db.prepare('SELECT stored_name FROM uploaded_files WHERE id = ?').get(fId) as
        | { stored_name: string }
        | undefined;
      if (row) {
        const p = path.join(PUBLIC_STORAGE_DIR, row.stored_name);
        if (fs.existsSync(p)) fs.unlinkSync(p);
      }
      db.prepare('DELETE FROM uploaded_files WHERE id = ?').run(fId);
    }
    for (const bId of createdBackupIds) {
      const row = db.prepare('SELECT file_name FROM database_backups WHERE id = ?').get(bId) as
        | { file_name: string }
        | undefined;
      if (row) {
        const p = path.join(BACKUP_STORAGE_DIR, row.file_name);
        if (fs.existsSync(p)) fs.unlinkSync(p);
      }
      db.prepare('DELETE FROM database_backups WHERE id = ?').run(bId);
    }

    for (const bid of createdBlogIds) db.prepare('DELETE FROM blog_posts WHERE id = ?').run(bid);
    for (const pid of createdPageIds) db.prepare('DELETE FROM cms_pages WHERE id = ?').run(pid);
    for (const rev of createdRevisionKeys) {
      db.prepare('DELETE FROM cms_revisions WHERE entity_type = ? AND entity_key = ?').run(rev.type, rev.key);
    }

    for (const oid of createdOrderIds) {
      db.prepare('DELETE FROM email_delivery_logs WHERE order_id = ?').run(oid);
      db.prepare('DELETE FROM order_audit_logs WHERE order_id = ?').run(oid);
      db.prepare('DELETE FROM payments WHERE order_id = ?').run(oid);
      db.prepare('DELETE FROM orders WHERE id = ?').run(oid);
    }
    for (const poid of createdPromptOrderIds) {
      db.prepare('DELETE FROM prompt_order_items WHERE order_id = ?').run(poid);
      db.prepare('DELETE FROM prompt_orders WHERE id = ?').run(poid);
    }

    if (primaryAdminEmail) {
      db.prepare('DELETE FROM otp_verifications WHERE LOWER(email) = ?').run(primaryAdminEmail.toLowerCase());
      db.prepare('DELETE FROM security_audit_logs WHERE LOWER(actor_email) = ?').run(primaryAdminEmail.toLowerCase());
    }
    if (primaryAdminId) {
      db.prepare('DELETE FROM admin_trusted_devices WHERE admin_id = ?').run(primaryAdminId);
      db.prepare('DELETE FROM admin_sessions WHERE admin_id = ?').run(primaryAdminId);
      db.prepare('DELETE FROM admin_accounts WHERE id = ?').run(primaryAdminId);
    }
    if (testCustomerId) db.prepare('DELETE FROM customers WHERE id = ?').run(testCustomerId);

    if (server) {
      server.closeAllConnections?.();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  function extractOtpFromLastEmail(): string {
    const last = sentEmails[sentEmails.length - 1];
    expect(last).toBeDefined();
    const match = `${last.text}\n${last.html}`.match(/\b(\d{6})\b/);
    expect(match).not.toBeNull();
    return match![1];
  }

  it('enforces Admin first-time password setup via Email OTP, lockout after 5 bad attempts, single-use OTP, session revocation, and trusted devices', async () => {
    // 1. requiresPasswordSetup must be true while admin password_hash is empty and ADMIN_PASSWORD is unset
    const statusRes = await fetch(`${baseUrl}/api/admin/auth/status`);
    expect(statusRes.status).toBe(200);
    const statusBody = (await statusRes.json()) as { requiresPasswordSetup: boolean };
    expect(statusBody.requiresPasswordSetup).toBe(true);

    // 2. First-time password setup via setup_password OTP flow + trustDevice: true
    sentEmails = [];
    const reqSetupOtp = await fetch(`${baseUrl}/api/admin/auth/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'BookCraftStudio' },
      body: JSON.stringify({ email: primaryAdminEmail, mode: 'setup_password' }),
    });
    expect(reqSetupOtp.status).toBe(200);
    const setupOtp = extractOtpFromLastEmail();

    const initialPassword = 'RoyalAdmin#2026First!';
    const verifySetupRes = await fetch(`${baseUrl}/api/admin/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'BookCraftStudio' },
      body: JSON.stringify({
        email: primaryAdminEmail,
        otp: setupOtp,
        mode: 'setup_password',
        newPassword: initialPassword,
        trustDevice: true,
        deviceLabel: 'Vitest Studio Workstation',
      }),
    });
    expect(verifySetupRes.status).toBe(200);
    const setupSetCookies = verifySetupRes.headers.getSetCookie?.() || [
      verifySetupRes.headers.get('set-cookie') || '',
    ];
    const joinedSetupCookies = setupSetCookies.join('; ');
    expect(joinedSetupCookies).toContain('bc_admin_session=');
    expect(joinedSetupCookies).toContain('bc_admin_device=');

    const sessionMatch = joinedSetupCookies.match(/bc_admin_session=([^;]+)/);
    const firstSessionCookie = `${ADMIN_COOKIE_NAME}=${decodeURIComponent(sessionMatch![1])}`;

    // Single-use OTP check: reusing the exact OTP must fail 401
    const replayOtpRes = await fetch(`${baseUrl}/api/admin/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'BookCraftStudio' },
      body: JSON.stringify({ email: primaryAdminEmail, otp: setupOtp, mode: 'login' }),
    });
    expect(replayOtpRes.status).toBe(401);

    // 3. Trusted device appears and can be revoked
    const tdListRes = await fetch(`${baseUrl}/api/admin/trusted-devices`, {
      headers: { Cookie: firstSessionCookie },
    });
    expect(tdListRes.status).toBe(200);
    const tdListBody = (await tdListRes.json()) as {
      devices: Array<{ id: number; admin_id: number; device_label: string }>;
    };
    const myDevice = tdListBody.devices.find(
      (d) => d.admin_id === primaryAdminId && d.device_label === 'Vitest Studio Workstation'
    );
    expect(myDevice).toBeDefined();

    const revokeTdRes = await fetch(`${baseUrl}/api/admin/trusted-devices/${myDevice!.id}`, {
      method: 'DELETE',
      headers: { Cookie: firstSessionCookie, 'X-Requested-With': 'BookCraftStudio' },
    });
    expect(revokeTdRes.status).toBe(200);

    // 4. Change password revokes all prior admin sessions
    const rotatedPassword = 'RoyalAdmin#2026Rotated!';
    const chgPwdRes = await fetch(`${baseUrl}/api/admin/auth/change-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: firstSessionCookie,
        'X-Requested-With': 'BookCraftStudio',
      },
      body: JSON.stringify({
        currentPassword: initialPassword,
        newPassword: rotatedPassword,
      }),
    });
    expect(chgPwdRes.status).toBe(200);
    const chgSetCookies = chgPwdRes.headers.getSetCookie?.() || [
      chgPwdRes.headers.get('set-cookie') || '',
    ];
    const rotatedMatch = chgSetCookies.join('; ').match(/bc_admin_session=([^;]+)/);
    const rotatedSessionCookie = `${ADMIN_COOKIE_NAME}=${decodeURIComponent(rotatedMatch![1])}`;
    superAdminCookie = rotatedSessionCookie;

    // Prior session must now be rejected with 401
    const oldSessionProbe = await fetch(`${baseUrl}/api/admin/security-logs`, {
      headers: { Cookie: firstSessionCookie },
    });
    expect(oldSessionProbe.status).toBe(401);

    // New rotated session works and sees security audit logs
    const secLogsRes = await fetch(`${baseUrl}/api/admin/security-logs`, {
      headers: { Cookie: rotatedSessionCookie },
    });
    expect(secLogsRes.status).toBe(200);
    const secLogsBody = (await secLogsRes.json()) as {
      logs: Array<{ event_type: string }>;
    };
    expect(secLogsBody.logs.some((l) => l.event_type === 'admin_password_changed')).toBe(true);

    // 5. 5 consecutive bad password attempts trigger 429 lockout
    for (let i = 1; i <= 4; i++) {
      const badRes = await fetch(`${baseUrl}/api/admin/auth/request-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'BookCraftStudio' },
        body: JSON.stringify({ email: primaryAdminEmail, password: 'WrongPassword123!', mode: 'login' }),
      });
      expect(badRes.status).toBe(401);
    }
    const lockRes = await fetch(`${baseUrl}/api/admin/auth/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'BookCraftStudio' },
      body: JSON.stringify({ email: primaryAdminEmail, password: 'WrongPassword123!', mode: 'login' }),
    });
    expect(lockRes.status).toBe(429);

    // Even a valid password is blocked while locked
    const blockedValidRes = await fetch(`${baseUrl}/api/admin/auth/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'BookCraftStudio' },
      body: JSON.stringify({ email: primaryAdminEmail, password: rotatedPassword, mode: 'login' }),
    });
    expect(blockedValidRes.status).toBe(429);

    // Clear lock for subsequent admin operations
    db.prepare(`UPDATE admin_accounts SET failed_login_attempts = 0, locked_until = NULL WHERE id = ?`).run(
      primaryAdminId
    );
  });

  it('handles payment.authorized, order.paid, refund.failed webhooks with idempotency and prompt checkout failure logging', async () => {
    // 1. Place studio order + initiate Razorpay order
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
        billingName: 'Kavya Rao',
        billingEmail: 'kavya@example.com',
        billingAddress: '88 Obsidian Row, Bengaluru',
        idempotencyKey: `mu_ord_${crypto.randomBytes(5).toString('hex')}`,
      }),
    });
    expect(createOrdRes.status).toBe(201);
    const { order } = (await createOrdRes.json()) as { order: { id: number; order_number: string } };
    createdOrderIds.push(order.id);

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
    const { razorpayOrderId } = (await initPayRes.json()) as { razorpayOrderId: string };
    const rzpPayId = `pay_mu_${crypto.randomBytes(4).toString('hex')}`;

    const signWebhook = (raw: string) =>
      crypto
        .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET!)
        .update(Buffer.from(raw, 'utf8'))
        .digest('hex');

    // A) payment.authorized
    const authPayload = JSON.stringify({
      event: 'payment.authorized',
      payload: {
        payment: { entity: { id: rzpPayId, order_id: razorpayOrderId, method: 'card' } },
      },
    });
    const authRes = await fetch(`${baseUrl}/api/webhooks/razorpay`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-signature': signWebhook(authPayload),
        'x-razorpay-event-id': `evt_auth_${crypto.randomBytes(4).toString('hex')}`,
      },
      body: authPayload,
    });
    expect(authRes.status).toBe(200);
    const payRowAfterAuth = db
      .prepare('SELECT status, method FROM payments WHERE razorpay_order_id = ?')
      .get(razorpayOrderId) as { status: string; method: string };
    expect(payRowAfterAuth.status).toBe('authorized');
    expect(payRowAfterAuth.method).toBe('card');

    // B) order.paid confirms order + prevents duplicate replay
    sentEmails = [];
    const orderPaidPayload = JSON.stringify({
      event: 'order.paid',
      payload: {
        payment: { entity: { id: rzpPayId, order_id: razorpayOrderId, method: 'card' } },
        order: { entity: { id: razorpayOrderId } },
      },
    });
    const paidEvtId = `evt_paid_${crypto.randomBytes(4).toString('hex')}`;
    const paidRes1 = await fetch(`${baseUrl}/api/webhooks/razorpay`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-signature': signWebhook(orderPaidPayload),
        'x-razorpay-event-id': paidEvtId,
      },
      body: orderPaidPayload,
    });
    expect(paidRes1.status).toBe(200);
    const ordAfterPaid = db
      .prepare('SELECT status, payment_status, transaction_id FROM orders WHERE id = ?')
      .get(order.id) as { status: string; payment_status: string; transaction_id: string };
    expect(ordAfterPaid.status).toBe('Payment Confirmed');
    expect(ordAfterPaid.payment_status).toBe('Paid (Razorpay)');
    expect(ordAfterPaid.transaction_id).toBe(rzpPayId);

    const paidRes2 = await fetch(`${baseUrl}/api/webhooks/razorpay`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-signature': signWebhook(orderPaidPayload),
        'x-razorpay-event-id': paidEvtId,
      },
      body: orderPaidPayload,
    });
    expect(paidRes2.status).toBe(200);
    expect(((await paidRes2.json()) as { duplicate: boolean }).duplicate).toBe(true);

    // C) refund.failed sets Refund Failed and dispatches notification
    sentEmails = [];
    const refundFailPayload = JSON.stringify({
      event: 'refund.failed',
      payload: {
        refund: {
          entity: {
            id: `rfnd_fail_${crypto.randomBytes(3).toString('hex')}`,
            payment_id: rzpPayId,
            amount: 5000,
            error_description: 'Acquirer bank rejected instant refund',
          },
        },
      },
    });
    const rfRes = await fetch(`${baseUrl}/api/webhooks/razorpay`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-signature': signWebhook(refundFailPayload),
        'x-razorpay-event-id': `evt_rfail_${crypto.randomBytes(4).toString('hex')}`,
      },
      body: refundFailPayload,
    });
    expect(rfRes.status).toBe(200);
    const ordAfterRf = db.prepare('SELECT payment_status FROM orders WHERE id = ?').get(order.id) as {
      payment_status: string;
    };
    expect(ordAfterRf.payment_status).toBe('Refund Failed');
    expect(sentEmails.length).toBeGreaterThanOrEqual(1);

    // 2. GuruPrompt AI checkout/failed marks prompt order Payment Failed
    const promptInitRes = await fetch(`${baseUrl}/api/prompts/checkout/create-order`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: customerCookie,
        'X-Requested-With': 'BookCraftStudio',
      },
      body: JSON.stringify({ itemType: 'prompt', refId: paidPromptId }),
    });
    expect(promptInitRes.status).toBe(200);
    const promptInitBody = (await promptInitRes.json()) as {
      orderNumber: string;
      razorpayOrderId: string;
    };
    const pOrderRow = db
      .prepare('SELECT id FROM prompt_orders WHERE order_number = ?')
      .get(promptInitBody.orderNumber) as { id: number };
    createdPromptOrderIds.push(pOrderRow.id);

    const promptFailRes = await fetch(`${baseUrl}/api/prompts/checkout/failed`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: customerCookie,
        'X-Requested-With': 'BookCraftStudio',
      },
      body: JSON.stringify({
        orderNumber: promptInitBody.orderNumber,
        razorpay_order_id: promptInitBody.razorpayOrderId,
        error_description: 'UPI collect timed out',
      }),
    });
    expect(promptFailRes.status).toBe(200);
    const pOrderAfter = db
      .prepare('SELECT payment_status FROM prompt_orders WHERE id = ?')
      .get(pOrderRow.id) as { payment_status: string };
    expect(pOrderAfter.payment_status).toBe('Payment Failed');
  });

  it('supports Blog draft preview, publish to sitemap, Custom CMS Pages, Navigation editor & 1-click CMS Rollback', async () => {
    // 1. Create Draft Blog Post -> blocked publicly, allowed via Admin ?preview=1
    const slugSuffix = crypto.randomBytes(3).toString('hex');
    const blogCreateRes = await fetch(`${baseUrl}/api/admin/blog`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: superAdminCookie,
        'X-Requested-With': 'BookCraftStudio',
      },
      body: JSON.stringify({
        title: `Royal Foil Spine Guide ${slugSuffix}`,
        slug: `royal-foil-guide-${slugSuffix}`,
        excerpt: 'Editorial guide to gold stamping on obsidian cloth.',
        content: 'Full editorial craftsmanship guide v1.',
        category: 'Editorial Craft',
        tags: ['Foil', 'Typography'],
        status: 'draft',
      }),
    });
    expect(blogCreateRes.status).toBe(201);
    const { post: draftPost } = (await blogCreateRes.json()) as {
      post: { id: number; slug: string; status: string };
    };
    createdBlogIds.push(draftPost.id);
    createdRevisionKeys.push({ type: 'blog_post', key: String(draftPost.id) });

    expect((await fetch(`${baseUrl}/api/blog/${draftPost.slug}`)).status).toBe(404);
    const previewRes = await fetch(`${baseUrl}/api/blog/${draftPost.slug}?preview=1`, {
      headers: { Cookie: superAdminCookie },
    });
    expect(previewRes.status).toBe(200);
    const previewJson = (await previewRes.json()) as { isDraftPreview: boolean };
    expect(previewJson.isDraftPreview).toBe(true);

    // Publish post -> update title & verify publicly + sitemap
    const publishBlogRes = await fetch(`${baseUrl}/api/admin/blog/${draftPost.id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: superAdminCookie,
        'X-Requested-With': 'BookCraftStudio',
      },
      body: JSON.stringify({
        title: `Royal Foil Spine Guide Updated ${slugSuffix}`,
        status: 'published',
      }),
    });
    expect(publishBlogRes.status).toBe(200);
    expect((await fetch(`${baseUrl}/api/blog/${draftPost.slug}`)).status).toBe(200);

    // 2. Custom CMS Page CRUD (/p/:slug)
    const pageSlug = `atelier-manifesto-${slugSuffix}`;
    const createPageRes = await fetch(`${baseUrl}/api/admin/pages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: superAdminCookie,
        'X-Requested-With': 'BookCraftStudio',
      },
      body: JSON.stringify({
        title: 'Atelier Manifesto',
        slug: pageSlug,
        summary: 'Craft principles behind BookCraft Studio.',
        sections: [{ heading: 'Material Discipline', body: 'Gold foil and marble aesthetics.' }],
        status: 'published',
        show_in_nav: true,
        nav_label: 'Manifesto',
      }),
    });
    expect(createPageRes.status).toBe(201);
    const { page } = (await createPageRes.json()) as { page: { id: number; slug: string } };
    createdPageIds.push(page.id);
    createdRevisionKeys.push({ type: 'cms_page', key: String(page.id) });

    const pubPageRes = await fetch(`${baseUrl}/api/pages/${page.slug}`);
    expect(pubPageRes.status).toBe(200);

    const sitemapText = await (await fetch(`${baseUrl}/sitemap.xml`)).text();
    expect(sitemapText).toContain(`/blog/${draftPost.slug}`);
    expect(sitemapText).toContain(`/p/${page.slug}`);

    // 3. Navigation Editor + CMS Revision History + 1-Click Rollback
    const navUpdate1 = await fetch(`${baseUrl}/api/admin/navigation`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: superAdminCookie,
        'X-Requested-With': 'BookCraftStudio',
      },
      body: JSON.stringify({
        headerLinks: [{ label: 'First Nav', path: '/services', visible: true }],
        headerCtaLabel: 'Start Project',
        headerCtaPath: '/design-finder',
        footerLinks: [{ label: 'Journal', path: '/blog', visible: true }],
      }),
    });
    expect(navUpdate1.status).toBe(200);

    const navUpdate2 = await fetch(`${baseUrl}/api/admin/navigation`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: superAdminCookie,
        'X-Requested-With': 'BookCraftStudio',
      },
      body: JSON.stringify({
        headerLinks: [{ label: 'Second Nav', path: '/prompts', visible: true }],
        headerCtaLabel: 'Second CTA',
        headerCtaPath: '/contact',
        footerLinks: [],
      }),
    });
    expect(navUpdate2.status).toBe(200);

    const revListRes = await fetch(
      `${baseUrl}/api/admin/cms-revisions?entityType=site_setting&entityKey=navigation_settings`,
      { headers: { Cookie: superAdminCookie } }
    );
    expect(revListRes.status).toBe(200);
    const revListBody = (await revListRes.json()) as {
      revisions: Array<{ id: number; snapshot_json: string }>;
    };
    const v1Revision = revListBody.revisions.find((r) => r.snapshot_json.includes('First Nav'));
    expect(v1Revision).toBeDefined();

    const rollbackRes = await fetch(`${baseUrl}/api/admin/cms-revisions/${v1Revision!.id}/restore`, {
      method: 'POST',
      headers: { Cookie: superAdminCookie, 'X-Requested-With': 'BookCraftStudio' },
    });
    expect(rollbackRes.status).toBe(200);

    const navPublic = (await (await fetch(`${baseUrl}/api/navigation`)).json()) as {
      navigation: { headerLinks: Array<{ label: string }> };
    };
    expect(navPublic.navigation.headerLinks[0].label).toBe('First Nav');
  });

  it('handles Media metadata, in-place image replace keeping URL, protected endpoints, and verified SQLite Backups', async () => {
    // 1. Unauthenticated access to enterprise admin APIs returns 401
    expect((await fetch(`${baseUrl}/api/admin/backups`)).status).toBe(401);
    expect((await fetch(`${baseUrl}/api/admin/security-logs`)).status).toBe(401);
    expect((await fetch(`${baseUrl}/api/admin/cms-revisions`)).status).toBe(401);

    // 2. Upload public image + update title/alt + replace in-place preserving URL
    const pngBytes = Buffer.from(TINY_PNG_BASE64, 'base64');
    const fd1 = new FormData();
    fd1.append('image', new Blob([pngBytes], { type: 'image/png' }), 'initial-art.png');
    fd1.append('purpose', 'blog_media');
    fd1.append('title', 'Initial Cover');
    fd1.append('alt_text', 'Gold texture');

    const upRes = await fetch(`${baseUrl}/api/admin/upload-public-image`, {
      method: 'POST',
      headers: { Cookie: superAdminCookie, 'X-Requested-With': 'BookCraftStudio' },
      body: fd1,
    });
    expect(upRes.status).toBe(201);
    const { fileId, url } = (await upRes.json()) as { fileId: number; url: string };
    createdFileIds.push(Number(fileId));
    expect(url).toBe(`/api/public-media/${fileId}`);

    const patchRes = await fetch(`${baseUrl}/api/admin/files/${fileId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: superAdminCookie,
        'X-Requested-With': 'BookCraftStudio',
      },
      body: JSON.stringify({
        title: 'Refined Royal Cover',
        alt_text: 'Embossed gold spine close-up',
      }),
    });
    expect(patchRes.status).toBe(200);
    const patchBody = (await patchRes.json()) as {
      file: { title: string; alt_text: string };
    };
    expect(patchBody.file.title).toBe('Refined Royal Cover');
    expect(patchBody.file.alt_text).toBe('Embossed gold spine close-up');

    const fd2 = new FormData();
    fd2.append('image', new Blob([pngBytes], { type: 'image/png' }), 'replaced-art.png');
    const repRes = await fetch(`${baseUrl}/api/admin/files/${fileId}/replace`, {
      method: 'PUT',
      headers: { Cookie: superAdminCookie, 'X-Requested-With': 'BookCraftStudio' },
      body: fd2,
    });
    expect(repRes.status).toBe(200);
    const repBody = (await repRes.json()) as { url: string };
    expect(repBody.url).toBe(url);

    const mediaFetch = await fetch(`${baseUrl}${url}`);
    expect(mediaFetch.status).toBe(200);
    expect(mediaFetch.headers.get('content-type')).toContain('image/png');

    // 3. Create real SQLite backup, verify PRAGMA integrity_check, download .db, delete
    const createBakRes = await fetch(`${baseUrl}/api/admin/backups/create`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: superAdminCookie,
        'X-Requested-With': 'BookCraftStudio',
      },
      body: JSON.stringify({ notes: 'Vitest integrity snapshot' }),
    });
    expect(createBakRes.status).toBe(201);
    const { backup } = (await createBakRes.json()) as {
      backup: { id: number; sha256: string; size_bytes: number; file_name: string };
    };
    createdBackupIds.push(backup.id);
    expect(backup.size_bytes).toBeGreaterThan(1024);
    expect(backup.sha256).toMatch(/^[a-f0-9]{64}$/);

    const verifyBakRes = await fetch(`${baseUrl}/api/admin/backups/${backup.id}/verify`, {
      method: 'POST',
      headers: { Cookie: superAdminCookie, 'X-Requested-With': 'BookCraftStudio' },
    });
    expect(verifyBakRes.status).toBe(200);
    const verifyBakBody = (await verifyBakRes.json()) as {
      ok: boolean;
      integrityCheck: string;
      counts: { orders: number; services: number; customers: number };
    };
    expect(verifyBakBody.ok).toBe(true);
    expect(verifyBakBody.integrityCheck).toBe('ok');
    expect(verifyBakBody.counts.services).toBeGreaterThan(0);

    const dlRes = await fetch(`${baseUrl}/api/admin/backups/${backup.id}/download`, {
      headers: { Cookie: superAdminCookie },
    });
    expect(dlRes.status).toBe(200);
    const buf = Buffer.from(await dlRes.arrayBuffer());
    expect(buf.subarray(0, 15).toString('utf8')).toBe('SQLite format 3');

    const delBakRes = await fetch(`${baseUrl}/api/admin/backups/${backup.id}`, {
      method: 'DELETE',
      headers: { Cookie: superAdminCookie, 'X-Requested-With': 'BookCraftStudio' },
    });
    expect(delBakRes.status).toBe(200);
    expect(fs.existsSync(path.join(BACKUP_STORAGE_DIR, backup.file_name))).toBe(false);
  });
});
