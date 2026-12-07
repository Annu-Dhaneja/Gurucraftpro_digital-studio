import nodemailer from 'nodemailer';
import { Resend } from 'resend';
import { db } from './db.ts';
import type { EmailConfigStatus } from '../shared/types.ts';

const PLACEHOLDER_VALUE_RE = /^(my_|your_|replace_|example|placeholder|changeme|undefined|null)/i;

export function cleanEnvValue(raw: string | undefined): string {
  const trimmed = String(raw || '').trim();
  const unquoted =
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
      ? trimmed.slice(1, -1).trim()
      : trimmed;
  if (!unquoted || PLACEHOLDER_VALUE_RE.test(unquoted)) {
    return '';
  }
  return unquoted;
}

export function isValidEmailAddress(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function extractEmailAddress(raw: string): string {
  const trimmed = raw.trim();
  const angleMatch = trimmed.match(/<([^<>]+)>/);
  if (angleMatch) {
    return angleMatch[1].trim();
  }
  return trimmed;
}

export function isValidEmailFrom(emailFrom: string): boolean {
  if (!emailFrom) return false;
  const addr = extractEmailAddress(emailFrom);
  return isValidEmailAddress(addr);
}

export function parseEnvAdminEmails(raw: string | undefined): string[] {
  const cleaned = cleanEnvValue(raw);
  if (!cleaned) return [];
  const seen = new Set<string>();
  for (const token of cleaned.split(/[,;\s]+/)) {
    const candidate = cleanEnvValue(token).toLowerCase();
    if (candidate && isValidEmailAddress(candidate)) {
      seen.add(candidate);
    }
  }
  return Array.from(seen);
}

export function getEmailConfigStatus(): EmailConfigStatus {
  const adminEmails = parseEnvAdminEmails(process.env.ADMIN_EMAIL);
  const emailFrom = cleanEnvValue(process.env.EMAIL_FROM);
  const explicitProvider = cleanEnvValue(process.env.EMAIL_PROVIDER).toLowerCase();
  const apiKey =
    cleanEnvValue(process.env.EMAIL_PROVIDER_API_KEY) ||
    cleanEnvValue(process.env.RESEND_API_KEY) ||
    cleanEnvValue(process.env.SENDGRID_API_KEY);
  const smtpHost = cleanEnvValue(process.env.SMTP_HOST);
  const smtpPortRaw = cleanEnvValue(process.env.SMTP_PORT);
  const smtpPortNum = Number(smtpPortRaw || 0);
  const smtpPortValid = Number.isInteger(smtpPortNum) && smtpPortNum > 0 && smtpPortNum <= 65535;
  const smtpUser = cleanEnvValue(process.env.SMTP_USER);
  const smtpPass = cleanEnvValue(process.env.SMTP_PASSWORD);
  const smtpAllowsUnauth =
    process.env.SMTP_ALLOW_UNAUTH === 'true' ||
    smtpHost === 'localhost' ||
    smtpHost === '127.0.0.1';

  let provider: EmailConfigStatus['provider'] = 'none';
  if (
    explicitProvider === 'resend' ||
    (!explicitProvider && (cleanEnvValue(process.env.RESEND_API_KEY) || apiKey.startsWith('re_')))
  ) {
    provider = 'resend';
  } else if (
    explicitProvider === 'sendgrid' ||
    (!explicitProvider && (cleanEnvValue(process.env.SENDGRID_API_KEY) || apiKey.startsWith('SG.')))
  ) {
    provider = 'sendgrid';
  } else if (explicitProvider === 'smtp' || smtpHost) {
    provider = 'smtp';
  }

  const hasProviderCredentials =
    (provider === 'resend' && Boolean(apiKey)) ||
    (provider === 'sendgrid' && Boolean(apiKey)) ||
    (provider === 'smtp' &&
      Boolean(smtpHost && smtpPortValid && (smtpAllowsUnauth || (smtpUser && smtpPass))));

  const missingVariables: string[] = [];
  if (adminEmails.length === 0) missingVariables.push('ADMIN_EMAIL');
  if (!isValidEmailFrom(emailFrom)) missingVariables.push('EMAIL_FROM');

  if (provider === 'none') {
    missingVariables.push('RESEND_API_KEY (or SMTP_HOST & SMTP_PORT)');
  } else if (provider === 'smtp') {
    if (!smtpHost) missingVariables.push('SMTP_HOST');
    if (!smtpPortValid) missingVariables.push('SMTP_PORT');
    if (!smtpAllowsUnauth) {
      if (!smtpUser) missingVariables.push('SMTP_USER');
      if (!smtpPass) missingVariables.push('SMTP_PASSWORD');
    }
  } else if (!apiKey) {
    missingVariables.push(provider === 'resend' ? 'RESEND_API_KEY' : 'EMAIL_PROVIDER_API_KEY');
  }

  const hasAdminEmail = adminEmails.length > 0;
  const hasEmailFrom = isValidEmailFrom(emailFrom);

  return {
    configured: hasAdminEmail && hasEmailFrom && hasProviderCredentials,
    provider,
    hasAdminEmail,
    hasEmailFrom,
    hasProviderCredentials,
    missingVariables,
  };
}

function escapeHtml(str: string): string {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function buildAdminOtpEmailTemplate(otp: string, expiresMinutes: number): {
  subject: string;
  html: string;
  text: string;
} {
  const safeOtp = escapeHtml(otp);
  const subject = 'GurucraftPro — Admin Verification OTP';
  const text = [
    'GurucraftPro · BookCraft Studio',
    'Admin Login Verification',
    '',
    `Your one-time verification code is: ${otp}`,
    `This code expires in ${expiresMinutes} minutes and can only be used once.`,
    '',
    'Security Notice: Never share this verification code with anyone. BookCraft Studio staff will never ask you for this code.',
  ].join('\n');

  const html = `
<!doctype html>
<html>
  <body style="margin:0;padding:32px 16px;background-color:#0A0D0E;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#F5F0E6;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto;background:#121719;border:1px solid rgba(212,175,55,0.28);border-radius:8px;overflow:hidden;">
      <tr>
        <td style="padding:28px 32px;border-bottom:1px solid rgba(212,175,55,0.18);background:#0F1315;">
          <p style="margin:0;font-size:12px;letter-spacing:0.14em;text-transform:uppercase;color:#D4AF37;font-weight:600;">GurucraftPro Enterprise</p>
          <h1 style="margin:6px 0 0;font-size:24px;font-weight:600;color:#F5F0E6;font-family:Georgia,serif;">BookCraft Studio</h1>
        </td>
      </tr>
      <tr>
        <td style="padding:32px;">
          <h2 style="margin:0 0 12px;font-size:18px;font-weight:600;color:#F5F0E6;">Admin Sign-In Verification</h2>
          <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#B5AFA4;">
            Use the one-time verification code below to complete your sign-in to the BookCraft Studio Admin Control Center.
          </p>
          <div style="padding:20px;background:#0A0D0E;border:1px solid rgba(212,175,55,0.32);border-radius:6px;text-align:center;margin-bottom:24px;">
            <span style="font-family:'Courier New',monospace;font-size:32px;font-weight:700;letter-spacing:0.22em;color:#D4AF37;">${safeOtp}</span>
          </div>
          <p style="margin:0 0 12px;font-size:13px;color:#B5AFA4;">
            This verification code expires in <strong style="color:#F5F0E6;">${expiresMinutes} minutes</strong> and is valid for a single sign-in attempt.
          </p>
          <p style="margin:0;padding:12px 14px;background:#171D20;border:1px solid rgba(212,175,55,0.28);border-radius:6px;font-size:12px;line-height:1.5;color:#DFC089;">
            <strong>Security Warning:</strong> Never share this code with anyone. If you did not request an Admin sign-in, disregard this message and inspect your account security logs.
          </p>
        </td>
      </tr>
      <tr>
        <td style="padding:18px 32px;background:#0F1315;border-top:1px solid rgba(245,240,230,0.08);font-size:12px;color:#B5AFA4;">
          BookCraft Studio · GurucraftPro
        </td>
      </tr>
    </table>
  </body>
</html>`.trim();

  return { subject, html, text };
}

export function buildAdminLoginAlertEmailTemplate(params: {
  adminName: string;
  ipAddress: string;
  userAgent: string;
  timestampIso: string;
}): { subject: string; html: string; text: string } {
  const safeName = escapeHtml(params.adminName || 'Studio Admin');
  const safeIp = escapeHtml(params.ipAddress || 'unknown');
  const safeUa = escapeHtml(params.userAgent || 'unknown');
  const subject = 'GurucraftPro Security Notice — New Admin Sign-In Detected';
  const text = [
    `Hello ${params.adminName || 'Studio Admin'},`,
    '',
    'A new Admin Control Center sign-in was completed from an unrecognized device or IP address.',
    `Time (UTC): ${params.timestampIso}`,
    `IP Address: ${params.ipAddress}`,
    `Device / Browser: ${params.userAgent}`,
    '',
    'If this was you, no action is needed. If you do not recognize this sign-in, immediately revoke active sessions and reset your password.',
  ].join('\n');

  const html = `
<!doctype html>
<html>
  <body style="margin:0;padding:32px 16px;background-color:#0A0D0E;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#F5F0E6;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto;background:#121719;border:1px solid rgba(212,175,55,0.28);border-radius:8px;overflow:hidden;">
      <tr>
        <td style="padding:24px 32px;border-bottom:1px solid rgba(212,175,55,0.18);background:#0F1315;">
          <p style="margin:0;font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#D4AF37;font-weight:600;">GurucraftPro Security Center</p>
          <h1 style="margin:6px 0 0;font-size:22px;font-weight:600;color:#F5F0E6;font-family:Georgia,serif;">New Device Sign-In Alert</h1>
        </td>
      </tr>
      <tr>
        <td style="padding:28px 32px;font-size:13px;line-height:1.6;color:#DFD9CE;">
          <p style="margin:0 0 16px;">Hello ${safeName}, an authorized sign-in completed from an unrecognized device or IP:</p>
          <div style="padding:14px 16px;background:#0A0D0E;border:1px solid rgba(212,175,55,0.22);border-radius:6px;margin-bottom:18px;">
            <p style="margin:0 0 6px;"><strong>Time (UTC):</strong> ${escapeHtml(params.timestampIso)}</p>
            <p style="margin:0 0 6px;"><strong>IP Address:</strong> ${safeIp}</p>
            <p style="margin:0;"><strong>User Agent:</strong> ${safeUa}</p>
          </div>
          <p style="margin:0;color:#B5AFA4;">If this was not you, sign in and revoke all active sessions immediately from Admin Security &amp; Audit Logs.</p>
        </td>
      </tr>
    </table>
  </body>
</html>`.trim();

  return { subject, html, text };
}

export function buildAdminPasswordChangedEmailTemplate(params: {
  adminName: string;
  ipAddress: string;
  timestampIso: string;
}): { subject: string; html: string; text: string } {
  const subject = 'GurucraftPro Security Notice — Admin Password Updated';
  const text = [
    `Hello ${params.adminName || 'Studio Admin'},`,
    '',
    'Your BookCraft Studio / GurucraftPro Admin password was updated following OTP verification.',
    `Time (UTC): ${params.timestampIso}`,
    `IP Address: ${params.ipAddress}`,
    '',
    'All previous admin sessions have been signed out for security.',
  ].join('\n');

  const html = `
<!doctype html>
<html>
  <body style="margin:0;padding:32px 16px;background-color:#0A0D0E;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#F5F0E6;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto;background:#121719;border:1px solid rgba(212,175,55,0.28);border-radius:8px;overflow:hidden;">
      <tr>
        <td style="padding:24px 32px;border-bottom:1px solid rgba(212,175,55,0.18);background:#0F1315;">
          <p style="margin:0;font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#D4AF37;font-weight:600;">GurucraftPro Security Center</p>
          <h1 style="margin:6px 0 0;font-size:22px;font-weight:600;color:#F5F0E6;font-family:Georgia,serif;">Admin Password Updated</h1>
        </td>
      </tr>
      <tr>
        <td style="padding:28px 32px;font-size:13px;line-height:1.6;color:#DFD9CE;">
          <p style="margin:0 0 12px;">Your Studio Admin password was successfully updated after OTP verification.</p>
          <p style="margin:0 0 8px;"><strong>Time (UTC):</strong> ${escapeHtml(params.timestampIso)}</p>
          <p style="margin:0 0 16px;"><strong>IP Address:</strong> ${escapeHtml(params.ipAddress)}</p>
          <p style="margin:0;color:#B5AFA4;">Previous sessions were invalidated automatically.</p>
        </td>
      </tr>
    </table>
  </body>
</html>`.trim();

  return { subject, html, text };
}

function logEmailDelivery(entry: {
  recipientEmail: string;
  subject: string;
  purpose: string;
  provider: string;
  status: 'sent' | 'failed' | 'unconfigured';
  providerMessageId?: string | null;
  errorMessage?: string | null;
  orderId?: number | null;
  orderNumber?: string | null;
  recipientRole?: 'admin' | 'customer';
  eventKey?: string | null;
  htmlBody?: string;
  textBody?: string;
}): number {
  const res = db
    .prepare(
      `INSERT INTO email_delivery_logs (
        recipient_email, subject, purpose, provider, status, provider_message_id, error_message,
        order_id, order_number, recipient_role, event_key, html_body, text_body
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      entry.recipientEmail,
      entry.subject,
      entry.purpose,
      entry.provider,
      entry.status,
      entry.providerMessageId || null,
      entry.errorMessage || null,
      entry.orderId ?? null,
      entry.orderNumber ?? null,
      entry.recipientRole || 'customer',
      entry.eventKey || null,
      entry.htmlBody || '',
      entry.textBody || ''
    );
  return Number(res.lastInsertRowid);
}

async function deliverViaProvider(params: {
  to: string;
  subject: string;
  html: string;
  text: string;
  emailFrom: string;
  provider: EmailConfigStatus['provider'];
}): Promise<{ ok: boolean; transient?: boolean; messageId?: string; error?: string }> {
  if (params.provider === 'resend') {
    const apiKey =
      cleanEnvValue(process.env.EMAIL_PROVIDER_API_KEY) ||
      cleanEnvValue(process.env.RESEND_API_KEY);
    if (!apiKey) {
      return { ok: false, error: 'Resend API key is not configured.' };
    }
    const resend = new Resend(apiKey);
    const result = await resend.emails.send({
      from: params.emailFrom,
      to: [params.to],
      subject: params.subject,
      html: params.html,
      text: params.text,
    });
    if (result.error) {
      const statusCode =
        typeof (result.error as { statusCode?: unknown }).statusCode === 'number'
          ? (result.error as { statusCode: number }).statusCode
          : undefined;
      return {
        ok: false,
        transient: Boolean(statusCode && (statusCode >= 500 || statusCode === 429)),
        error: result.error.message || 'Email delivery failed',
      };
    }
    return { ok: true, messageId: result.data?.id };
  }

  if (params.provider === 'sendgrid') {
    const apiKey =
      cleanEnvValue(process.env.EMAIL_PROVIDER_API_KEY) ||
      cleanEnvValue(process.env.SENDGRID_API_KEY);
    const resp = await fetch('https://api.sendgrid.com/v3/mail/send', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        personalizations: [{ to: [{ email: params.to }] }],
        from: { email: params.emailFrom },
        subject: params.subject,
        content: [
          { type: 'text/plain', value: params.text },
          { type: 'text/html', value: params.html },
        ],
      }),
    });
    if (!resp.ok) {
      const errText = (await resp.text().catch(() => '')) || `SendGrid returned HTTP ${resp.status}`;
      return {
        ok: false,
        transient: resp.status >= 500 || resp.status === 429,
        error: errText.slice(0, 300),
      };
    }
    return { ok: true, messageId: resp.headers.get('x-message-id') || undefined };
  }

  const port = Number(cleanEnvValue(process.env.SMTP_PORT) || 587);
  const secure = cleanEnvValue(process.env.SMTP_SECURE) === 'true' || port === 465;
  const smtpUser = cleanEnvValue(process.env.SMTP_USER);
  const smtpPass = cleanEnvValue(process.env.SMTP_PASSWORD);

  const transporter = nodemailer.createTransport({
    host: cleanEnvValue(process.env.SMTP_HOST),
    port,
    secure,
    auth: smtpUser && smtpPass ? { user: smtpUser, pass: smtpPass } : undefined,
    tls:
      process.env.SMTP_ALLOW_INSECURE_LOCAL === 'true'
        ? { rejectUnauthorized: false }
        : undefined,
  });

  const info = await transporter.sendMail({
    from: params.emailFrom,
    to: params.to,
    subject: params.subject,
    text: params.text,
    html: params.html,
  });

  return { ok: true, messageId: info.messageId };
}

export async function sendTransactionalEmail(params: {
  to: string;
  subject: string;
  html: string;
  text: string;
  purpose: string;
  orderId?: number | null;
  orderNumber?: string | null;
  recipientRole?: 'admin' | 'customer';
  eventKey?: string | null;
  storeBody?: boolean;
}): Promise<{
  ok: boolean;
  provider: string;
  messageId?: string;
  error?: string;
  missingVariables?: string[];
  duplicateSkipped?: boolean;
  logId?: number;
}> {
  const cleanRecipient = String(params.to || '').trim();
  if (!cleanRecipient || !isValidEmailAddress(cleanRecipient)) {
    return {
      ok: false,
      provider: 'none',
      error: 'Invalid recipient email address.',
    };
  }

  if (params.eventKey) {
    const alreadySent = db
      .prepare(
        `SELECT id, provider, provider_message_id FROM email_delivery_logs
         WHERE event_key = ? AND status = 'sent' LIMIT 1`
      )
      .get(params.eventKey) as
      | { id: number; provider: string; provider_message_id: string | null }
      | undefined;

    if (alreadySent) {
      return {
        ok: true,
        duplicateSkipped: true,
        provider: alreadySent.provider,
        messageId: alreadySent.provider_message_id || undefined,
        logId: alreadySent.id,
      };
    }
  }

  const status = getEmailConfigStatus();
  const emailFrom = cleanEnvValue(process.env.EMAIL_FROM);
  const saveHtml = params.storeBody !== false ? params.html : '';
  const saveText = params.storeBody !== false ? params.text : '';

  if (!status.hasEmailFrom || !status.hasProviderCredentials || status.provider === 'none') {
    const errMsg = `Email delivery failed: server mail configuration incomplete (${status.missingVariables.join(', ')}).`;
    console.error('[Email Unconfigured]', {
      purpose: params.purpose,
      provider: status.provider,
      missingVariables: status.missingVariables,
    });
    const logId = logEmailDelivery({
      recipientEmail: cleanRecipient,
      subject: params.subject,
      purpose: params.purpose,
      provider: status.provider,
      status: 'unconfigured',
      errorMessage: errMsg,
      orderId: params.orderId,
      orderNumber: params.orderNumber,
      recipientRole: params.recipientRole,
      eventKey: params.eventKey,
      htmlBody: saveHtml,
      textBody: saveText,
    });
    return {
      ok: false,
      provider: status.provider,
      error: errMsg,
      missingVariables: status.missingVariables,
      logId,
    };
  }

  let lastError = 'Email delivery failed';
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const result = await deliverViaProvider({
        to: cleanRecipient,
        subject: params.subject,
        html: params.html,
        text: params.text,
        emailFrom,
        provider: status.provider,
      });

      if (result.ok) {
        const logId = logEmailDelivery({
          recipientEmail: cleanRecipient,
          subject: params.subject,
          purpose: params.purpose,
          provider: status.provider,
          status: 'sent',
          providerMessageId: result.messageId || null,
          orderId: params.orderId,
          orderNumber: params.orderNumber,
          recipientRole: params.recipientRole,
          eventKey: params.eventKey,
          htmlBody: saveHtml,
          textBody: saveText,
        });
        return { ok: true, provider: status.provider, messageId: result.messageId, logId };
      }

      lastError = result.error || 'Email delivery failed';
      if (!result.transient || attempt === 2) break;
      await new Promise((r) => setTimeout(r, 150));
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Email delivery failed';
      if (attempt === 2) break;
      await new Promise((r) => setTimeout(r, 150));
    }
  }

  console.error('[Email Delivery Failed]', {
    purpose: params.purpose,
    provider: status.provider,
    recipient: cleanRecipient,
    error: lastError,
  });

  const logId = logEmailDelivery({
    recipientEmail: cleanRecipient,
    subject: params.subject,
    purpose: params.purpose,
    provider: status.provider,
    status: 'failed',
    errorMessage: lastError,
    orderId: params.orderId,
    orderNumber: params.orderNumber,
    recipientRole: params.recipientRole,
    eventKey: params.eventKey,
    htmlBody: saveHtml,
    textBody: saveText,
  });
  return { ok: false, provider: status.provider, error: lastError, logId };
}

export async function resendEmailLogEntry(logId: number): Promise<{
  ok: boolean;
  provider: string;
  messageId?: string;
  error?: string;
  log?: Record<string, unknown>;
}> {
  const row = db.prepare('SELECT * FROM email_delivery_logs WHERE id = ?').get(logId) as
    | {
        id: number;
        recipient_email: string;
        subject: string;
        purpose: string;
        html_body: string;
        text_body: string;
        status: string;
      }
    | undefined;

  if (!row) {
    return { ok: false, provider: 'none', error: 'Email log record not found.' };
  }

  const status = getEmailConfigStatus();
  const emailFrom = cleanEnvValue(process.env.EMAIL_FROM);
  if (!status.hasEmailFrom || !status.hasProviderCredentials || status.provider === 'none') {
    const errMsg = `Email delivery is not configured. Missing: ${status.missingVariables.join(', ')}`;
    db.prepare(
      `UPDATE email_delivery_logs
       SET status = 'unconfigured', error_message = ?, retry_count = COALESCE(retry_count, 0) + 1, last_retry_at = datetime('now')
       WHERE id = ?`
    ).run(errMsg, logId);
    return {
      ok: false,
      provider: status.provider,
      error: errMsg,
      log: db.prepare('SELECT * FROM email_delivery_logs WHERE id = ?').get(logId) as Record<string, unknown>,
    };
  }

  try {
    const textBody = row.text_body || row.subject;
    const htmlBody = row.html_body || `<p>${escapeHtml(textBody)}</p>`;
    const delivery = await deliverViaProvider({
      to: row.recipient_email,
      subject: row.subject,
      html: htmlBody,
      text: textBody,
      emailFrom,
      provider: status.provider,
    });

    if (delivery.ok) {
      db.prepare(
        `UPDATE email_delivery_logs
         SET provider = ?, status = 'sent', provider_message_id = ?, error_message = NULL,
             retry_count = COALESCE(retry_count, 0) + 1, last_retry_at = datetime('now')
         WHERE id = ?`
      ).run(status.provider, delivery.messageId || null, logId);
      return {
        ok: true,
        provider: status.provider,
        messageId: delivery.messageId,
        log: db.prepare('SELECT * FROM email_delivery_logs WHERE id = ?').get(logId) as Record<string, unknown>,
      };
    }

    const errMsg = delivery.error || 'Email resend failed';
    db.prepare(
      `UPDATE email_delivery_logs
       SET provider = ?, status = 'failed', error_message = ?,
           retry_count = COALESCE(retry_count, 0) + 1, last_retry_at = datetime('now')
       WHERE id = ?`
    ).run(status.provider, errMsg, logId);
    return {
      ok: false,
      provider: status.provider,
      error: errMsg,
      log: db.prepare('SELECT * FROM email_delivery_logs WHERE id = ?').get(logId) as Record<string, unknown>,
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Email resend error';
    db.prepare(
      `UPDATE email_delivery_logs
       SET provider = ?, status = 'failed', error_message = ?,
           retry_count = COALESCE(retry_count, 0) + 1, last_retry_at = datetime('now')
       WHERE id = ?`
    ).run(status.provider, errMsg, logId);
    return {
      ok: false,
      provider: status.provider,
      error: errMsg,
      log: db.prepare('SELECT * FROM email_delivery_logs WHERE id = ?').get(logId) as Record<string, unknown>,
    };
  }
}
