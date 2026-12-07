// @vitest-environment node
import crypto from 'crypto';
import express from 'express';
import http from 'http';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createCustomerSession,
  CUSTOMER_COOKIE_NAME,
  hashPassword,
} from '../../src/server/auth.ts';
import { db, initDatabase } from '../../src/server/db.ts';
import { createApiRouter } from '../../src/server/routes.ts';

interface CapturedEmail {
  to: string[];
  subject: string;
  html: string;
  text: string;
}

describe('Admin Authentication, Authorization, OTP & 403 Root-Cause Prevention', () => {
  let server: http.Server;
  let baseUrl = '';

  const testAdminsToClean: string[] = [];
  let testCustomerId = 0;
  let customerCookie = '';
  let sentEmails: CapturedEmail[] = [];
  let fetchSpy: ReturnType<typeof vi.spyOn> | null = null;

  const envSnapshot: Record<string, string | undefined> = {
    ADMIN_EMAIL: process.env.ADMIN_EMAIL,
    ADMIN_PASSWORD: process.env.ADMIN_PASSWORD,
    EMAIL_FROM: process.env.EMAIL_FROM,
    EMAIL_PROVIDER: process.env.EMAIL_PROVIDER,
    EMAIL_PROVIDER_API_KEY: process.env.EMAIL_PROVIDER_API_KEY,
    APP_URL: process.env.APP_URL,
  };

  beforeAll(async () => {
    initDatabase();

    process.env.EMAIL_FROM = 'BookCraft Studio <noreply@gurucraftpro.in>';
    process.env.EMAIL_PROVIDER = 'resend';
    process.env.EMAIL_PROVIDER_API_KEY = 're_test_auth_403_mock';
    process.env.APP_URL = 'https://gurucraftpro.in';

    const realFetch = globalThis.fetch;
    fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === 'https://api.resend.com/emails') {
        if (forceEmailFailure) {
          return new Response(
            JSON.stringify({ message: 'Domain not verified on Resend', statusCode: 403 }),
            {
              status: 403,
              headers: { 'Content-Type': 'application/json' },
            }
          );
        }
        const payload = JSON.parse(String(init?.body || '{}')) as CapturedEmail;
        sentEmails.push(payload);
        return new Response(JSON.stringify({ id: `re_msg_${crypto.randomBytes(4).toString('hex')}` }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return realFetch(input, init);
    });

    const app = express();
    app.set('trust proxy', 1);
    app.use(express.json({ limit: '2mb' }));
    app.use('/api', createApiRouter());
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address() as { port: number };
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const suffix = crypto.randomBytes(4).toString('hex');
    const custRes = db
      .prepare(
        `INSERT INTO customers (email, full_name, phone, company_or_pen_name, password_hash)
         VALUES (?, ?, '', '', ?)`
      )
      .run(`nonadmin-cust-${suffix}@example.com`, 'Regular Customer', hashPassword('Customer#1234'));
    testCustomerId = Number(custRes.lastInsertRowid);
    customerCookie = `${CUSTOMER_COOKIE_NAME}=${createCustomerSession(testCustomerId)}`;
  });

  let forceEmailFailure = false;

  beforeEach(() => {
    sentEmails = [];
    forceEmailFailure = false;
  });

  afterAll(async () => {
    fetchSpy?.mockRestore();

    for (const [k, v] of Object.entries(envSnapshot)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }

    for (const em of testAdminsToClean) {
      db.prepare('DELETE FROM otp_verifications WHERE LOWER(email) = ?').run(em.toLowerCase());
      db.prepare('DELETE FROM email_delivery_logs WHERE LOWER(recipient_email) = ?').run(
        em.toLowerCase()
      );
      db.prepare('DELETE FROM security_audit_logs WHERE LOWER(actor_email) = ?').run(em.toLowerCase());
      const row = db
        .prepare('SELECT id FROM admin_accounts WHERE LOWER(email) = ?')
        .get(em.toLowerCase()) as { id: number } | undefined;
      if (row) {
        db.prepare('DELETE FROM admin_trusted_devices WHERE admin_id = ?').run(row.id);
        db.prepare('DELETE FROM admin_sessions WHERE admin_id = ?').run(row.id);
        db.prepare('DELETE FROM admin_accounts WHERE id = ?').run(row.id);
      }
    }
    if (testCustomerId) {
      db.prepare('DELETE FROM customer_sessions WHERE customer_id = ?').run(testCustomerId);
      db.prepare('DELETE FROM customers WHERE id = ?').run(testCustomerId);
    }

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

  it('syncs quoted/updated ADMIN_EMAIL dynamically, supports full login->OTP->dashboard Bearer flow, and rejects wrong password / unauthorized email / bad or expired OTP / expired tokens cleanly', async () => {
    const suffix = crypto.randomBytes(4).toString('hex');
    const adminEmail = `studio-owner-${suffix}@gurucraftpro.in`;
    const adminPassword = 'RoyalPass#2026Valid!';
    testAdminsToClean.push(adminEmail);

    // 1. Dynamic env sync with accidental quotes (prevents false 403 when ADMIN_EMAIL is updated after boot)
    process.env.ADMIN_EMAIL = `"${adminEmail}"`;
    process.env.ADMIN_PASSWORD = `"${adminPassword}"`;

    // Status call must sync the admin account automatically
    const statusRes = await fetch(`${baseUrl}/api/admin/auth/status`);
    expect(statusRes.status).toBe(200);
    const statusBody = (await statusRes.json()) as {
      hasAdminAccounts: boolean;
      hasConfiguredOwnerEmail: boolean;
      emailStatus: { configured: boolean; hasAdminEmail: boolean; missingVariables: string[] };
    };
    expect(statusBody.hasAdminAccounts).toBe(true);
    expect(statusBody.hasConfiguredOwnerEmail).toBe(true);
    expect(statusBody.emailStatus.configured).toBe(true);

    // 2. Direct unauthorized dashboard access -> 401
    const unauthDashRes = await fetch(`${baseUrl}/api/admin/overview`);
    expect(unauthDashRes.status).toBe(401);

    // Customer session cannot access admin dashboard -> 401
    const custDashRes = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: { Cookie: customerCookie },
    });
    expect(custDashRes.status).toBe(401);

    // 3. Unauthorized user email -> 403
    const unauthEmailRes = await fetch(`${baseUrl}/api/admin/auth/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'BookCraftStudio' },
      body: JSON.stringify({
        email: `intruder-${suffix}@example.com`,
        password: adminPassword,
        mode: 'login',
      }),
    });
    expect(unauthEmailRes.status).toBe(403);

    // 4. Incorrect password -> 401 (NOT 403)
    const badPwdRes = await fetch(`${baseUrl}/api/admin/auth/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'BookCraftStudio' },
      body: JSON.stringify({
        email: adminEmail,
        password: 'WrongPassword#999',
        mode: 'login',
      }),
    });
    expect(badPwdRes.status).toBe(401);

    // 5. Correct password via reverse-proxy headers (comma-separated x-forwarded-host + port, no custom header)
    const reqOtpRes = await fetch(`${baseUrl}/api/admin/auth/request-otp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://gurucraftpro.in',
        'X-Forwarded-Host': 'gurucraftpro.in:443, proxy.internal',
      },
      body: JSON.stringify({
        email: adminEmail,
        password: adminPassword,
        mode: 'login',
      }),
    });
    expect(reqOtpRes.status).toBe(200);
    const reqOtpBody = (await reqOtpRes.json()) as { message: string };
    expect(reqOtpBody.message).toContain('OTP sent successfully');
    const validOtp = extractOtpFromLastEmail();
    expect(sentEmails[sentEmails.length - 1].to).toContain(adminEmail);

    // 6. OTP resend within 60s cooldown -> 429
    const earlyResendRes = await fetch(`${baseUrl}/api/admin/auth/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'BookCraftStudio' },
      body: JSON.stringify({ email: adminEmail, password: adminPassword, mode: 'login' }),
    });
    expect(earlyResendRes.status).toBe(429);

    // 7. Invalid OTP -> 401 with clear "Invalid OTP" message
    const wrongOtp = validOtp === '000000' ? '111111' : '000000';
    const invalidOtpRes = await fetch(`${baseUrl}/api/admin/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'BookCraftStudio' },
      body: JSON.stringify({ email: adminEmail, otp: wrongOtp, mode: 'login' }),
    });
    expect(invalidOtpRes.status).toBe(401);
    const invalidOtpBody = (await invalidOtpRes.json()) as { error: string };
    expect(invalidOtpBody.error).toContain('Invalid OTP');

    // Purpose binding check: login OTP cannot be used for reset_password
    const crossPurposeRes = await fetch(`${baseUrl}/api/admin/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'BookCraftStudio' },
      body: JSON.stringify({
        email: adminEmail,
        otp: validOtp,
        mode: 'reset_password',
        newPassword: 'AnotherStrong#Password1',
      }),
    });
    expect(crossPurposeRes.status).toBe(401);

    // 8. Valid OTP -> 200 with Bearer token and dashboard access
    const verifyRes = await fetch(`${baseUrl}/api/admin/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'BookCraftStudio' },
      body: JSON.stringify({ email: adminEmail, otp: validOtp, mode: 'login' }),
    });
    expect(verifyRes.status).toBe(200);
    const verifyBody = (await verifyRes.json()) as {
      ok: boolean;
      token: string;
      admin: { email: string };
    };
    expect(verifyBody.ok).toBe(true);
    expect(verifyBody.admin.email).toBe(adminEmail);
    expect(typeof verifyBody.token).toBe('string');
    expect(verifyBody.token.length).toBeGreaterThan(20);

    const dashOkRes = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: { Authorization: `Bearer ${verifyBody.token}` },
    });
    expect(dashOkRes.status).toBe(200);

    // 9. Expired OTP check + OTP resend after cooldown
    db.prepare(`UPDATE otp_verifications SET created_at = datetime('now', '-65 seconds') WHERE LOWER(email) = ?`).run(
      adminEmail
    );
    const resendOkRes = await fetch(`${baseUrl}/api/admin/auth/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'BookCraftStudio' },
      body: JSON.stringify({ email: adminEmail, password: adminPassword, mode: 'login' }),
    });
    expect(resendOkRes.status).toBe(200);
    const secondOtp = extractOtpFromLastEmail();

    // Expire second OTP in DB and confirm 401 with "OTP expired"
    db.prepare(
      `UPDATE otp_verifications SET expires_at = datetime('now', '-1 minute')
       WHERE LOWER(email) = ? AND used_at IS NULL AND invalidated_at IS NULL`
    ).run(adminEmail);
    const expiredOtpRes = await fetch(`${baseUrl}/api/admin/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'BookCraftStudio' },
      body: JSON.stringify({ email: adminEmail, otp: secondOtp, mode: 'login' }),
    });
    expect(expiredOtpRes.status).toBe(401);
    const expiredOtpBody = (await expiredOtpRes.json()) as { error: string };
    expect(expiredOtpBody.error).toContain('OTP expired');

    // 10. Expired / logged-out Bearer token -> 401
    const logoutRes = await fetch(`${baseUrl}/api/admin/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${verifyBody.token}` },
    });
    expect(logoutRes.status).toBe(200);

    const afterLogoutDashRes = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: { Authorization: `Bearer ${verifyBody.token}` },
    });
    expect(afterLogoutDashRes.status).toBe(401);
  });

  it('restricts initial primary Admin setup strictly to configured owner email, blocks bootstrap_claim, and handles provider failure honestly', async () => {
    const suffix = crypto.randomBytes(4).toString('hex');
    const ownerEmail = `primary-owner-${suffix}@gurucraftpro.in`;
    testAdminsToClean.push(ownerEmail);

    process.env.ADMIN_EMAIL = ownerEmail;
    delete process.env.ADMIN_PASSWORD;

    // 1. bootstrap_claim must always be rejected (no open signup)
    const claimRes = await fetch(`${baseUrl}/api/admin/auth/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'BookCraftStudio' },
      body: JSON.stringify({ email: `attacker-${suffix}@example.com`, mode: 'bootstrap_claim' }),
    });
    expect(claimRes.status).toBe(403);

    // 2. Arbitrary email in setup_password must be rejected (403)
    const rogueSetupRes = await fetch(`${baseUrl}/api/admin/auth/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'BookCraftStudio' },
      body: JSON.stringify({ email: `rogue-${suffix}@example.com`, mode: 'setup_password' }),
    });
    expect(rogueSetupRes.status).toBe(403);

    // 3. When Resend rejects the request, backend must return 502 "Email delivery failed" and invalidate OTP
    forceEmailFailure = true;
    const failedOtpRes = await fetch(`${baseUrl}/api/admin/auth/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'BookCraftStudio' },
      body: JSON.stringify({ email: ownerEmail, mode: 'setup_password' }),
    });
    expect(failedOtpRes.status).toBe(502);
    const failedOtpBody = (await failedOtpRes.json()) as { error: string };
    expect(failedOtpBody.error).toContain('Email delivery failed');

    const activeUnusedOtps = db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM otp_verifications
         WHERE LOWER(email) = ? AND used_at IS NULL AND invalidated_at IS NULL`
      )
      .get(ownerEmail) as { cnt: number };
    expect(activeUnusedOtps.cnt).toBe(0);

    // 4. Configured owner email completes setup_password once provider succeeds
    forceEmailFailure = false;
    db.prepare(`UPDATE otp_verifications SET created_at = datetime('now', '-65 seconds') WHERE LOWER(email) = ?`).run(
      ownerEmail
    );
    const okSetupOtpRes = await fetch(`${baseUrl}/api/admin/auth/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'BookCraftStudio' },
      body: JSON.stringify({ email: ownerEmail, mode: 'setup_password' }),
    });
    expect(okSetupOtpRes.status).toBe(200);
    const setupOtp = extractOtpFromLastEmail();

    const verifySetupRes = await fetch(`${baseUrl}/api/admin/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'BookCraftStudio' },
      body: JSON.stringify({
        email: ownerEmail,
        otp: setupOtp,
        mode: 'setup_password',
        newPassword: 'OwnerSecure#2026Pass!',
      }),
    });
    expect(verifySetupRes.status).toBe(200);

    // 5. Repeat setup_password once initialized must be rejected (409)
    db.prepare(`UPDATE otp_verifications SET created_at = datetime('now', '-65 seconds') WHERE LOWER(email) = ?`).run(
      ownerEmail
    );
    const repeatSetupRes = await fetch(`${baseUrl}/api/admin/auth/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'BookCraftStudio' },
      body: JSON.stringify({ email: ownerEmail, mode: 'setup_password' }),
    });
    expect(repeatSetupRes.status).toBe(409);
  });

  it('rejects placeholder ADMIN_EMAIL values and omits missingVariables from unauthenticated status', async () => {
    process.env.ADMIN_EMAIL = 'MY_ADMIN_EMAIL';
    const statusRes = await fetch(`${baseUrl}/api/admin/auth/status`);
    expect(statusRes.status).toBe(200);
    const statusBody = (await statusRes.json()) as {
      hasConfiguredOwnerEmail: boolean;
      emailStatus: { hasAdminEmail: boolean; missingVariables: string[] };
    };
    expect(statusBody.hasConfiguredOwnerEmail).toBe(false);
    expect(statusBody.emailStatus.hasAdminEmail).toBe(false);
    expect(statusBody.emailStatus.missingVariables).toEqual([]);
  });
});
