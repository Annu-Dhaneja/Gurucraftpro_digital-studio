import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { db } from './db.ts';

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  return (process.env.SESSION_SECRET || '').trim() || EPHEMERAL_SECRET;
}

export const ADMIN_COOKIE_NAME = 'bc_admin_session';
export const CUSTOMER_COOKIE_NAME = 'bc_customer_session';

export interface AdminUser {
  id: number;
  email: string;
  full_name: string;
  role: string;
}

export interface CustomerUser {
  id: number;
  email: string;
  full_name: string;
  phone: string;
  company_or_pen_name: string;
}

declare global {
  namespace Express {
    interface Request {
      adminUser?: AdminUser;
      customerUser?: CustomerUser;
    }
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function generateSixDigitOtp(): string {
  return crypto.randomInt(100000, 1000000).toString();
}

export function hashOtp(otp: string, salt: string): string {
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update(`${salt}:${otp}`)
    .digest('hex');
}

export function verifyOtpHash(otp: string, salt: string, expectedHash: string): boolean {
  const actualBuf = Buffer.from(hashOtp(otp, salt), 'hex');
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export function hashToken(token: string): string {
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update(token)
    .digest('hex');
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    if (key) out[key] = val;
  }
  return out;
}

function isHttpsRequest(req: Request): boolean {
  return req.secure || req.headers['x-forwarded-proto'] === 'https';
}

export function setSessionCookie(
  req: Request,
  res: Response,
  name: string,
  token: string,
  maxAgeSeconds: number
): void {
  const isHttps = isHttpsRequest(req);
  const parts = [
    `${name}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${maxAgeSeconds}`,
    'HttpOnly',
  ];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.append('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(req: Request, res: Response, name: string): void {
  const isHttps = isHttpsRequest(req);
  const parts = [`${name}=`, 'Path=/', 'Max-Age=0', 'HttpOnly'];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.append('Set-Cookie', parts.join('; '));
}

function extractToken(req: Request, cookieName: string, bearerHeaderName = 'authorization'): string | null {
  const authHeader = req.headers[bearerHeaderName];
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const t = authHeader.slice(7).trim();
    if (t) return t;
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies[cookieName] || null;
}

export function extractAdminToken(req: Request): string | null {
  return extractToken(req, ADMIN_COOKIE_NAME);
}

function normalizeHost(raw: string | undefined): string {
  const first = String(raw || '').split(',')[0].trim().toLowerCase();
  return first.replace(/:(80|443)$/, '');
}

export function isTrustedSameSiteOrigin(originOrUrl: string, req: Request): boolean {
  try {
    const parsedHost = normalizeHost(new URL(originOrUrl).host);
    if (!parsedHost) return false;
    const candidateHosts = new Set<string>();
    const fwdHost = normalizeHost(req.headers['x-forwarded-host'] as string | undefined);
    const reqHost = normalizeHost(req.headers.host);
    if (fwdHost) candidateHosts.add(fwdHost);
    if (reqHost) candidateHosts.add(reqHost);
    const appUrlRaw = String(process.env.APP_URL || '').trim().replace(/^["']|["']$/g, '');
    if (appUrlRaw && /^https?:\/\//i.test(appUrlRaw)) {
      try {
        candidateHosts.add(normalizeHost(new URL(appUrlRaw).host));
      } catch {
        // ignore invalid APP_URL
      }
    }
    return candidateHosts.has(parsedHost);
  } catch {
    return false;
  }
}

export function verifyCsrfOnMutation(req: Request, res: Response, next: NextFunction): void {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    next();
    return;
  }
  // Bearer token auth is not ambient cookie auth
  if (typeof req.headers.authorization === 'string' && req.headers.authorization.startsWith('Bearer ')) {
    next();
    return;
  }
  const customHeader = req.headers['x-requested-with'];
  if (customHeader === 'BookCraftStudio') {
    next();
    return;
  }
  const origin = req.headers.origin;
  if (typeof origin === 'string' && isTrustedSameSiteOrigin(origin, req)) {
    next();
    return;
  }
  const referer = req.headers.referer;
  if (!origin && typeof referer === 'string' && isTrustedSameSiteOrigin(referer, req)) {
    next();
    return;
  }
  res.status(403).json({ error: 'Cross-origin request verification failed.' });
}

export function resolveAdminSession(req: Request): AdminUser | null {
  const token = extractToken(req, ADMIN_COOKIE_NAME);
  if (!token) return null;
  const tokenHash = hashToken(token);
  const row = db
    .prepare(
      `SELECT a.id, a.email, a.full_name, a.role, s.expires_at
       FROM admin_sessions s
       JOIN admin_accounts a ON a.id = s.admin_id
       WHERE s.token_hash = ? AND a.is_active = 1 AND datetime(s.expires_at) > datetime('now')`
    )
    .get(tokenHash) as (AdminUser & { expires_at: string }) | undefined;

  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    full_name: row.full_name,
    role: row.role,
  };
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const admin = resolveAdminSession(req);
  if (!admin) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  req.adminUser = admin;
  next();
}

export function resolveCustomerSession(req: Request): CustomerUser | null {
  const token = extractToken(req, CUSTOMER_COOKIE_NAME);
  if (!token) return null;
  const tokenHash = hashToken(token);
  const row = db
    .prepare(
      `SELECT c.id, c.email, c.full_name, c.phone, c.company_or_pen_name
       FROM customer_sessions s
       JOIN customers c ON c.id = s.customer_id
       WHERE s.token_hash = ? AND datetime(s.expires_at) > datetime('now')`
    )
    .get(tokenHash) as CustomerUser | undefined;

  return row || null;
}

export function requireCustomer(req: Request, res: Response, next: NextFunction): void {
  const customer = resolveCustomerSession(req);
  if (!customer) {
    res.status(401).json({ error: 'Customer sign-in required.' });
    return;
  }
  req.customerUser = customer;
  next();
}

export function createAdminSession(adminId: number, req: Request): string {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  db.prepare(
    `INSERT INTO admin_sessions (admin_id, token_hash, expires_at, ip_address, user_agent)
     VALUES (?, ?, datetime('now', '+8 hours'), ?, ?)`
  ).run(
    adminId,
    tokenHash,
    (req.ip || '').slice(0, 64),
    String(req.headers['user-agent'] || '').slice(0, 200)
  );
  db.prepare(`UPDATE admin_accounts SET last_login_at = datetime('now') WHERE id = ?`).run(adminId);
  return rawToken;
}

export function createCustomerSession(customerId: number): string {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  db.prepare(
    `INSERT INTO customer_sessions (customer_id, token_hash, expires_at)
     VALUES (?, ?, datetime('now', '+7 days'))`
  ).run(customerId, tokenHash);
  return rawToken;
}

export function revokeSessionByToken(token: string, role: 'admin' | 'customer'): void {
  const tokenHash = hashToken(token);
  if (role === 'admin') {
    db.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').run(tokenHash);
  } else {
    db.prepare('DELETE FROM customer_sessions WHERE token_hash = ?').run(tokenHash);
  }
}

export const ADMIN_TRUSTED_DEVICE_COOKIE = 'bc_admin_device';

export function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) {
    return fwd.split(',')[0].trim().slice(0, 64);
  }
  return (req.ip || req.socket.remoteAddress || 'unknown').slice(0, 64);
}

export function recordSecurityAuditEvent(params: {
  actorRole: 'admin' | 'customer' | 'system' | 'anonymous';
  actorId?: number | null;
  actorEmail?: string;
  eventType: string;
  severity?: 'info' | 'warning' | 'critical';
  req?: Request;
  details?: Record<string, unknown>;
}): void {
  try {
    const ip = params.req ? getClientIp(params.req) : '';
    const ua = params.req ? String(params.req.headers['user-agent'] || '').slice(0, 220) : '';
    db.prepare(
      `INSERT INTO security_audit_logs (
        actor_role, actor_id, actor_email, event_type, severity, ip_address, user_agent, details_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      params.actorRole,
      params.actorId ?? null,
      (params.actorEmail || '').slice(0, 160),
      params.eventType.slice(0, 80),
      params.severity || 'info',
      ip,
      ua,
      JSON.stringify(params.details || {})
    );
  } catch {
    // audit logging must never break primary request flow if table not yet migrated
  }
}

export function createTrustedDevice(adminId: number, req: Request, customLabel?: string): string {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const ip = getClientIp(req);
  const ua = String(req.headers['user-agent'] || '').slice(0, 200);
  const label = (customLabel || '').trim() || (ua ? ua.slice(0, 60) : 'Trusted Browser');

  db.prepare(
    `INSERT INTO admin_trusted_devices (admin_id, token_hash, device_label, ip_address, user_agent, expires_at, last_used_at)
     VALUES (?, ?, ?, ?, ?, datetime('now', '+14 days'), datetime('now'))`
  ).run(adminId, tokenHash, label, ip, ua);

  return rawToken;
}

export function verifyTrustedDevice(
  adminId: number,
  req: Request
): { id: number; device_label: string } | null {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[ADMIN_TRUSTED_DEVICE_COOKIE];
  if (!token) return null;
  const tokenHash = hashToken(token);
  const row = db
    .prepare(
      `SELECT id, device_label
       FROM admin_trusted_devices
       WHERE admin_id = ? AND token_hash = ? AND datetime(expires_at) > datetime('now')
       LIMIT 1`
    )
    .get(adminId, tokenHash) as { id: number; device_label: string } | undefined;

  if (row) {
    db.prepare(`UPDATE admin_trusted_devices SET last_used_at = datetime('now') WHERE id = ?`).run(
      row.id
    );
  }
  return row || null;
}

export function hasRecognizedAdminDevice(adminId: number, req: Request): boolean {
  if (verifyTrustedDevice(adminId, req)) return true;
  const ip = getClientIp(req);
  const ua = String(req.headers['user-agent'] || '').slice(0, 200);
  const prior = db
    .prepare(
      `SELECT id FROM admin_sessions
       WHERE admin_id = ? AND ip_address = ? AND user_agent = ?
       LIMIT 1`
    )
    .get(adminId, ip, ua);
  return Boolean(prior);
}

