import { formatCurrency } from '../shared/pricing.ts';
import { db } from './db.ts';
import { sendTransactionalEmail } from './email.ts';

function esc(value: unknown): string {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function getAppBaseUrl(): string {
  const configured = (process.env.APP_URL || '').trim();
  if (configured && configured.startsWith('http')) {
    return configured.replace(/\/+$/, '');
  }
  return 'http://localhost:3000';
}

export function getAdminNotificationEmail(): string {
  const envAdmin = (process.env.ADMIN_EMAIL || '').trim();
  if (envAdmin && envAdmin.includes('@')) return envAdmin;

  const row = db
    .prepare(
      `SELECT email FROM admin_accounts WHERE is_active = 1 ORDER BY CASE WHEN role = 'super_admin' THEN 0 ELSE 1 END, id ASC LIMIT 1`
    )
    .get() as { email?: string } | undefined;

  return row?.email ? row.email.trim() : '';
}

export function writeOrderAuditLog(params: {
  orderId?: number | null;
  orderNumber?: string | null;
  actorRole: 'admin' | 'customer' | 'system' | 'webhook';
  actorEmail?: string;
  action: string;
  details?: Record<string, unknown>;
}): void {
  db.prepare(
    `INSERT INTO order_audit_logs (order_id, order_number, actor_role, actor_email, action, details_json)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    params.orderId ?? null,
    params.orderNumber ?? null,
    params.actorRole,
    params.actorEmail || '',
    params.action,
    JSON.stringify(params.details || {})
  );
}

interface OrderEmailContext {
  id: number;
  order_number: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  billing_name?: string;
  billing_email?: string;
  billing_phone?: string;
  billing_address?: string;
  shipping_address?: string;
  status: string;
  payment_status: string;
  pricing_status: string;
  payment_method?: string;
  transaction_id?: string;
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  total_amount: number;
  currency: string;
  instructions?: string;
  created_at: string;
  itemsSummary: string;
}

function loadOrderEmailContext(orderId: number): OrderEmailContext | null {
  const ord = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as
    | Record<string, unknown>
    | undefined;
  if (!ord) return null;

  const itemRows = db
    .prepare('SELECT item_name, package_name, quantity FROM order_items WHERE order_id = ? ORDER BY id ASC')
    .all(orderId) as Array<{ item_name: string; package_name: string | null; quantity: number }>;

  const itemsSummary =
    itemRows.length > 0
      ? itemRows
          .map(
            (i) =>
              `${i.item_name}${i.package_name ? ` (${i.package_name})` : ''} × ${i.quantity}`
          )
          .join(', ')
      : String(ord.order_type || 'Digital Service');

  return {
    id: Number(ord.id),
    order_number: String(ord.order_number),
    customer_name: String(ord.customer_name || ''),
    customer_email: String(ord.customer_email || ''),
    customer_phone: String(ord.customer_phone || ''),
    billing_name: ord.billing_name ? String(ord.billing_name) : String(ord.customer_name || ''),
    billing_email: ord.billing_email ? String(ord.billing_email) : String(ord.customer_email || ''),
    billing_phone: ord.billing_phone ? String(ord.billing_phone) : String(ord.customer_phone || ''),
    billing_address: ord.billing_address ? String(ord.billing_address) : '',
    shipping_address: ord.shipping_address ? String(ord.shipping_address) : '',
    status: String(ord.status || ''),
    payment_status: String(ord.payment_status || ''),
    pricing_status: String(ord.pricing_status || ''),
    payment_method: ord.payment_method ? String(ord.payment_method) : '',
    transaction_id: ord.transaction_id ? String(ord.transaction_id) : '',
    subtotal: Number(ord.subtotal || 0),
    discount_amount: Number(ord.discount_amount || 0),
    tax_amount: Number(ord.tax_amount || 0),
    total_amount: Number(ord.total_amount || 0),
    currency: String(ord.currency || 'USD'),
    instructions: ord.instructions ? String(ord.instructions) : '',
    created_at: String(ord.created_at || new Date().toISOString()),
    itemsSummary,
  };
}

function buildRoyalEmailShell(params: {
  eyebrow: string;
  title: string;
  greeting: string;
  intro: string;
  details: Array<{ label: string; value: string }>;
  highlightNote?: string;
  ctaLabel: string;
  ctaUrl: string;
  footerNote?: string;
}): { html: string; text: string } {
  const rowsHtml = params.details
    .filter((d) => d.value !== '')
    .map(
      (d) => `
      <tr>
        <td style="padding:8px 12px;border-bottom:1px solid rgba(212,175,55,0.12);font-size:12px;color:#B5AFA4;width:38%;vertical-align:top;">${esc(d.label)}</td>
        <td style="padding:8px 12px;border-bottom:1px solid rgba(212,175,55,0.12);font-size:13px;color:#F5F0E6;font-weight:500;">${esc(d.value)}</td>
      </tr>`
    )
    .join('');

  const highlightHtml = params.highlightNote
    ? `<div style="margin:20px 0;padding:14px 16px;background:#171D20;border:1px solid rgba(212,175,55,0.28);border-radius:6px;font-size:13px;line-height:1.6;color:#DFD9CE;">${esc(params.highlightNote)}</div>`
    : '';

  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:28px 14px;background-color:#0A0D0E;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#F5F0E6;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background:#121719;border:1px solid rgba(212,175,55,0.3);border-radius:10px;overflow:hidden;">
      <tr>
        <td style="padding:26px 30px;background:#0F1315;border-bottom:1px solid rgba(212,175,55,0.2);">
          <p style="margin:0;font-size:11px;letter-spacing:0.18em;text-transform:uppercase;color:#D4AF37;font-weight:600;">${esc(params.eyebrow)}</p>
          <h1 style="margin:6px 0 0;font-size:24px;font-weight:600;color:#F5F0E6;font-family:Georgia,serif;">GurucraftPro · BookCraft Studio</h1>
        </td>
      </tr>
      <tr>
        <td style="padding:28px 30px;">
          <h2 style="margin:0 0 12px;font-size:20px;font-weight:600;color:#F5F0E6;font-family:Georgia,serif;">${esc(params.title)}</h2>
          <p style="margin:0 0 10px;font-size:14px;color:#F5F0E6;">${esc(params.greeting)}</p>
          <p style="margin:0 0 22px;font-size:14px;line-height:1.65;color:#DFD9CE;">${esc(params.intro)}</p>
          ${
            rowsHtml
              ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#0A0D0E;border:1px solid rgba(212,175,55,0.2);border-radius:8px;overflow:hidden;margin-bottom:22px;">${rowsHtml}</table>`
              : ''
          }
          ${highlightHtml}
          <div style="margin:24px 0 8px;">
            <a href="${esc(params.ctaUrl)}" style="display:inline-block;padding:12px 24px;background:#D4AF37;color:#0A0D0E;text-decoration:none;font-weight:600;font-size:13px;border-radius:6px;">${esc(params.ctaLabel)}</a>
          </div>
        </td>
      </tr>
      <tr>
        <td style="padding:18px 30px;background:#0F1315;border-top:1px solid rgba(245,240,230,0.08);font-size:12px;color:#B5AFA4;line-height:1.5;">
          ${esc(params.footerNote || 'GurucraftPro · BookCraft Studio — Automated Order & Delivery Desk')}
        </td>
      </tr>
    </table>
  </body>
</html>`.trim();

  const text = [
    `GurucraftPro · BookCraft Studio — ${params.title}`,
    '',
    params.greeting,
    params.intro,
    '',
    ...params.details.filter((d) => d.value !== '').map((d) => `${d.label}: ${d.value}`),
    ...(params.highlightNote ? ['', params.highlightNote] : []),
    '',
    `${params.ctaLabel}: ${params.ctaUrl}`,
  ].join('\n');

  return { html, text };
}

function buildOrderSummaryDetails(ctx: OrderEmailContext, extra: Array<{ label: string; value: string }> = []) {
  const formattedTotal =
    ctx.pricing_status === 'Quote Requested'
      ? 'Custom Quotation Pending'
      : formatCurrency(ctx.total_amount, ctx.currency);
  return [
    { label: 'Order ID', value: ctx.order_number },
    { label: 'Customer Name', value: ctx.customer_name },
    { label: 'Customer Email', value: ctx.customer_email },
    ...(ctx.customer_phone ? [{ label: 'Phone / WhatsApp', value: ctx.customer_phone }] : []),
    { label: 'Service / Product', value: ctx.itemsSummary },
    { label: 'Order Amount', value: formattedTotal },
    { label: 'Payment Status', value: ctx.payment_status },
    ...(ctx.payment_method ? [{ label: 'Payment Method', value: ctx.payment_method }] : []),
    ...(ctx.transaction_id ? [{ label: 'Transaction ID', value: ctx.transaction_id }] : []),
    { label: 'Order Status', value: ctx.status },
    { label: 'Order Date & Time', value: ctx.created_at },
    ...extra,
  ];
}

export async function notifyNewOrderPlaced(orderId: number): Promise<void> {
  const ctx = loadOrderEmailContext(orderId);
  if (!ctx) return;

  const base = getAppBaseUrl();
  const adminEmail = getAdminNotificationEmail();
  const adminUrl = `${base}/admin?order=${encodeURIComponent(ctx.order_number)}`;
  const customerUrl = `${base}/dashboard?order=${encodeURIComponent(ctx.order_number)}`;

  if (ctx.customer_email) {
    const custTemplate = buildRoyalEmailShell({
      eyebrow: 'Order Confirmation',
      title: `We Received Your Order (${ctx.order_number})`,
      greeting: `Hello ${ctx.customer_name},`,
      intro:
        ctx.pricing_status === 'Quote Requested'
          ? 'Thank you for submitting your custom creative brief. Our studio team will review your requirements and prepare your tailored quotation.'
          : 'Thank you for placing your order with GurucraftPro · BookCraft Studio. You can track live status updates and complete any pending actions in your Order Portal.',
      details: buildOrderSummaryDetails(ctx),
      ctaLabel: 'Track Your Order',
      ctaUrl: customerUrl,
    });
    await sendTransactionalEmail({
      to: ctx.customer_email,
      subject: `Order Confirmation — ${ctx.order_number} | BookCraft Studio`,
      html: custTemplate.html,
      text: custTemplate.text,
      purpose: 'customer_order_confirmation',
      orderId: ctx.id,
      orderNumber: ctx.order_number,
      recipientRole: 'customer',
      eventKey: `cust_order_conf_${ctx.order_number}`,
    });
  }

  if (adminEmail) {
    const adminTemplate = buildRoyalEmailShell({
      eyebrow: 'Admin Order Alert',
      title: `New Order Received — ${ctx.order_number}`,
      greeting: 'Studio Admin,',
      intro: `A new order has been placed by ${ctx.customer_name} for ${ctx.itemsSummary}.`,
      details: buildOrderSummaryDetails(ctx, [
        ...(ctx.billing_address ? [{ label: 'Billing Address', value: ctx.billing_address }] : []),
        ...(ctx.shipping_address ? [{ label: 'Shipping Address', value: ctx.shipping_address }] : []),
      ]),
      highlightNote: ctx.instructions ? `Customer Instructions: ${ctx.instructions}` : undefined,
      ctaLabel: 'Open Order in Admin Dashboard',
      ctaUrl: adminUrl,
    });
    await sendTransactionalEmail({
      to: adminEmail,
      subject: `[New Order] ${ctx.order_number} — ${ctx.customer_name}`,
      html: adminTemplate.html,
      text: adminTemplate.text,
      purpose: 'admin_new_order',
      orderId: ctx.id,
      orderNumber: ctx.order_number,
      recipientRole: 'admin',
      eventKey: `admin_new_order_${ctx.order_number}`,
    });
  }
}

export async function notifyPaymentSuccess(params: {
  orderId: number;
  transactionId: string;
  paymentMethod?: string;
}): Promise<void> {
  const ctx = loadOrderEmailContext(params.orderId);
  if (!ctx) return;

  const base = getAppBaseUrl();
  const adminEmail = getAdminNotificationEmail();
  const txId = params.transactionId || ctx.transaction_id || 'verified';

  if (ctx.customer_email) {
    const custTemplate = buildRoyalEmailShell({
      eyebrow: 'Payment Successful Receipt',
      title: `Payment Confirmed for ${ctx.order_number}`,
      greeting: `Hello ${ctx.customer_name},`,
      intro:
        'Your online payment has been verified on our server. Your digital service order is now queued for studio review and production.',
      details: buildOrderSummaryDetails(ctx, [
        { label: 'Verified Transaction ID', value: txId },
        ...(params.paymentMethod ? [{ label: 'Method', value: params.paymentMethod }] : []),
      ]),
      ctaLabel: 'View Receipt & Order Progress',
      ctaUrl: `${base}/dashboard?order=${encodeURIComponent(ctx.order_number)}`,
    });
    await sendTransactionalEmail({
      to: ctx.customer_email,
      subject: `Payment Receipt — ${ctx.order_number} | BookCraft Studio`,
      html: custTemplate.html,
      text: custTemplate.text,
      purpose: 'customer_payment_receipt',
      orderId: ctx.id,
      orderNumber: ctx.order_number,
      recipientRole: 'customer',
      eventKey: `cust_pay_ok_${ctx.order_number}_${txId}`,
    });
  }

  if (adminEmail) {
    const adminTemplate = buildRoyalEmailShell({
      eyebrow: 'Admin Payment Alert',
      title: `Payment Successful — ${ctx.order_number}`,
      greeting: 'Studio Admin,',
      intro: `Server-verified payment has been captured for order ${ctx.order_number}. Production can begin immediately.`,
      details: buildOrderSummaryDetails(ctx, [{ label: 'Verified Transaction ID', value: txId }]),
      ctaLabel: 'Manage Order in Dashboard',
      ctaUrl: `${base}/admin?order=${encodeURIComponent(ctx.order_number)}`,
    });
    await sendTransactionalEmail({
      to: adminEmail,
      subject: `[Payment Paid] ${ctx.order_number} — ${formatCurrency(ctx.total_amount, ctx.currency)}`,
      html: adminTemplate.html,
      text: adminTemplate.text,
      purpose: 'admin_payment_success',
      orderId: ctx.id,
      orderNumber: ctx.order_number,
      recipientRole: 'admin',
      eventKey: `admin_pay_ok_${ctx.order_number}_${txId}`,
    });
  }
}

export async function notifyPaymentFailed(params: {
  orderId: number;
  reason?: string;
  attemptRef?: string;
}): Promise<void> {
  const ctx = loadOrderEmailContext(params.orderId);
  if (!ctx) return;

  const base = getAppBaseUrl();
  const adminEmail = getAdminNotificationEmail();
  const ref = params.attemptRef || String(Date.now());

  if (ctx.customer_email) {
    const custTemplate = buildRoyalEmailShell({
      eyebrow: 'Payment Notice',
      title: `Payment Could Not Be Completed (${ctx.order_number})`,
      greeting: `Hello ${ctx.customer_name},`,
      intro:
        'Your recent payment attempt did not succeed. No funds have been captured for this attempt, and you can retry safely from your Order Portal.',
      details: buildOrderSummaryDetails(ctx, [
        ...(params.reason ? [{ label: 'Failure Reason', value: params.reason }] : []),
      ]),
      ctaLabel: 'Retry Payment in Portal',
      ctaUrl: `${base}/dashboard?order=${encodeURIComponent(ctx.order_number)}`,
    });
    await sendTransactionalEmail({
      to: ctx.customer_email,
      subject: `Payment Unsuccessful — ${ctx.order_number} | BookCraft Studio`,
      html: custTemplate.html,
      text: custTemplate.text,
      purpose: 'customer_payment_failed',
      orderId: ctx.id,
      orderNumber: ctx.order_number,
      recipientRole: 'customer',
      eventKey: `cust_pay_fail_${ctx.order_number}_${ref}`,
    });
  }

  if (adminEmail) {
    const adminTemplate = buildRoyalEmailShell({
      eyebrow: 'Admin Payment Alert',
      title: `Payment Failed — ${ctx.order_number}`,
      greeting: 'Studio Admin,',
      intro: `A payment attempt failed for order ${ctx.order_number}.`,
      details: buildOrderSummaryDetails(ctx, [
        ...(params.reason ? [{ label: 'Failure Reason', value: params.reason }] : []),
      ]),
      ctaLabel: 'Inspect Order Payment Logs',
      ctaUrl: `${base}/admin?order=${encodeURIComponent(ctx.order_number)}`,
    });
    await sendTransactionalEmail({
      to: adminEmail,
      subject: `[Payment Failed] ${ctx.order_number} — ${ctx.customer_name}`,
      html: adminTemplate.html,
      text: adminTemplate.text,
      purpose: 'admin_payment_failed',
      orderId: ctx.id,
      orderNumber: ctx.order_number,
      recipientRole: 'admin',
      eventKey: `admin_pay_fail_${ctx.order_number}_${ref}`,
    });
  }
}

export async function notifyCustomerRegistered(params: {
  customerId: number;
  fullName: string;
  email: string;
  phone?: string;
}): Promise<void> {
  const adminEmail = getAdminNotificationEmail();
  if (!adminEmail) return;
  const base = getAppBaseUrl();

  const tmpl = buildRoyalEmailShell({
    eyebrow: 'Customer Registration',
    title: `New Customer Registered: ${params.fullName}`,
    greeting: 'Studio Admin,',
    intro: 'A new customer account has been created on GurucraftPro · BookCraft Studio.',
    details: [
      { label: 'Customer ID', value: String(params.customerId) },
      { label: 'Full Name', value: params.fullName },
      { label: 'Email', value: params.email },
      ...(params.phone ? [{ label: 'Phone', value: params.phone }] : []),
      { label: 'Registered At', value: new Date().toISOString() },
    ],
    ctaLabel: 'View Customers in Admin',
    ctaUrl: `${base}/admin`,
  });

  await sendTransactionalEmail({
    to: adminEmail,
    subject: `[New Customer] ${params.fullName} (${params.email})`,
    html: tmpl.html,
    text: tmpl.text,
    purpose: 'admin_customer_registered',
    recipientRole: 'admin',
    eventKey: `admin_cust_reg_${params.customerId}`,
  });
}

export async function notifyCustomerInfoSubmitted(params: {
  orderId: number;
  submittedDetails: string;
}): Promise<void> {
  const ctx = loadOrderEmailContext(params.orderId);
  const adminEmail = getAdminNotificationEmail();
  if (!ctx || !adminEmail) return;
  const base = getAppBaseUrl();

  const tmpl = buildRoyalEmailShell({
    eyebrow: 'Customer Brief Update',
    title: `Customer Information Submitted — ${ctx.order_number}`,
    greeting: 'Studio Admin,',
    intro: `${ctx.customer_name} submitted additional project information for order ${ctx.order_number}.`,
    details: buildOrderSummaryDetails(ctx),
    highlightNote: `Submitted Details: ${params.submittedDetails}`,
    ctaLabel: 'Review Order in Dashboard',
    ctaUrl: `${base}/admin?order=${encodeURIComponent(ctx.order_number)}`,
  });

  await sendTransactionalEmail({
    to: adminEmail,
    subject: `[Customer Info Submitted] ${ctx.order_number} — ${ctx.customer_name}`,
    html: tmpl.html,
    text: tmpl.text,
    purpose: 'admin_customer_info_submitted',
    orderId: ctx.id,
    orderNumber: ctx.order_number,
    recipientRole: 'admin',
  });
}

export async function notifyRevisionRequested(params: {
  orderId: number;
  revisionNote: string;
}): Promise<void> {
  const ctx = loadOrderEmailContext(params.orderId);
  if (!ctx) return;
  const base = getAppBaseUrl();
  const adminEmail = getAdminNotificationEmail();

  if (adminEmail) {
    const adminTmpl = buildRoyalEmailShell({
      eyebrow: 'Revision Alert',
      title: `Revision Requested — ${ctx.order_number}`,
      greeting: 'Studio Admin,',
      intro: `${ctx.customer_name} requested a revision on order ${ctx.order_number}.`,
      details: buildOrderSummaryDetails(ctx),
      highlightNote: `Revision Feedback: ${params.revisionNote}`,
      ctaLabel: 'Open Order & Revision Notes',
      ctaUrl: `${base}/admin?order=${encodeURIComponent(ctx.order_number)}`,
    });
    await sendTransactionalEmail({
      to: adminEmail,
      subject: `[Revision Requested] ${ctx.order_number} — ${ctx.customer_name}`,
      html: adminTmpl.html,
      text: adminTmpl.text,
      purpose: 'admin_revision_requested',
      orderId: ctx.id,
      orderNumber: ctx.order_number,
      recipientRole: 'admin',
    });
  }

  if (ctx.customer_email) {
    const custTmpl = buildRoyalEmailShell({
      eyebrow: 'Revision Logged',
      title: `Revision Request Received (${ctx.order_number})`,
      greeting: `Hello ${ctx.customer_name},`,
      intro: 'We have logged your revision request and notified your assigned studio designer.',
      details: buildOrderSummaryDetails(ctx),
      highlightNote: `Your Revision Notes: ${params.revisionNote}`,
      ctaLabel: 'View Order Progress',
      ctaUrl: `${base}/dashboard?order=${encodeURIComponent(ctx.order_number)}`,
    });
    await sendTransactionalEmail({
      to: ctx.customer_email,
      subject: `Revision Update — ${ctx.order_number} | BookCraft Studio`,
      html: custTmpl.html,
      text: custTmpl.text,
      purpose: 'customer_revision_update',
      orderId: ctx.id,
      orderNumber: ctx.order_number,
      recipientRole: 'customer',
    });
  }
}

export async function notifyOrderStatusLifecycle(params: {
  orderId: number;
  newStatus: string;
  note?: string;
}): Promise<void> {
  const ctx = loadOrderEmailContext(params.orderId);
  if (!ctx) return;
  const base = getAppBaseUrl();
  const adminEmail = getAdminNotificationEmail();
  const status = params.newStatus;

  if (status === 'Processing' || status === 'In Progress') {
    if (ctx.customer_email) {
      const tmpl = buildRoyalEmailShell({
        eyebrow: 'Production Update',
        title: `Order Processing Started (${ctx.order_number})`,
        greeting: `Hello ${ctx.customer_name},`,
        intro: 'Great news — our design team has started active work on your order.',
        details: buildOrderSummaryDetails(ctx),
        highlightNote: params.note || undefined,
        ctaLabel: 'Track Progress',
        ctaUrl: `${base}/dashboard?order=${encodeURIComponent(ctx.order_number)}`,
      });
      await sendTransactionalEmail({
        to: ctx.customer_email,
        subject: `Order Processing Started — ${ctx.order_number} | BookCraft Studio`,
        html: tmpl.html,
        text: tmpl.text,
        purpose: 'customer_processing_started',
        orderId: ctx.id,
        orderNumber: ctx.order_number,
        recipientRole: 'customer',
      });
    }
    return;
  }

  if (status === 'Awaiting Customer Information') {
    if (ctx.customer_email) {
      const tmpl = buildRoyalEmailShell({
        eyebrow: 'Action Required',
        title: `Additional Information Needed (${ctx.order_number})`,
        greeting: `Hello ${ctx.customer_name},`,
        intro:
          'Before our studio can proceed with the next milestone, we need a few additional details from you.',
        details: buildOrderSummaryDetails(ctx),
        highlightNote: params.note || 'Please open your Order Portal and submit the requested details.',
        ctaLabel: 'Submit Information Now',
        ctaUrl: `${base}/dashboard?order=${encodeURIComponent(ctx.order_number)}`,
      });
      await sendTransactionalEmail({
        to: ctx.customer_email,
        subject: `Action Required: Additional Information for ${ctx.order_number}`,
        html: tmpl.html,
        text: tmpl.text,
        purpose: 'customer_info_required',
        orderId: ctx.id,
        orderNumber: ctx.order_number,
        recipientRole: 'customer',
      });
    }
    return;
  }

  if (status === 'Revision' || status === 'Revision Requested' || status === 'Design Review') {
    if (ctx.customer_email) {
      const tmpl = buildRoyalEmailShell({
        eyebrow: 'Studio Revision Update',
        title: `Order Update: ${status} (${ctx.order_number})`,
        greeting: `Hello ${ctx.customer_name},`,
        intro: `Your order status has been updated to "${status}".`,
        details: buildOrderSummaryDetails(ctx),
        highlightNote: params.note || undefined,
        ctaLabel: 'Review Order Updates',
        ctaUrl: `${base}/dashboard?order=${encodeURIComponent(ctx.order_number)}`,
      });
      await sendTransactionalEmail({
        to: ctx.customer_email,
        subject: `Revision & Review Update — ${ctx.order_number} | BookCraft Studio`,
        html: tmpl.html,
        text: tmpl.text,
        purpose: 'customer_revision_update',
        orderId: ctx.id,
        orderNumber: ctx.order_number,
        recipientRole: 'customer',
      });
    }
    return;
  }

  if (status === 'Completed' || status === 'Delivered') {
    if (ctx.customer_email) {
      const tmpl = buildRoyalEmailShell({
        eyebrow: 'Order Completed',
        title: `Your Order ${ctx.order_number} is Completed`,
        greeting: `Hello ${ctx.customer_name},`,
        intro:
          'Your digital creative order has been marked Completed. Visit your Customer Order Portal to review and download your deliverables.',
        details: buildOrderSummaryDetails(ctx),
        highlightNote: params.note || undefined,
        ctaLabel: 'Open Order & Downloads',
        ctaUrl: `${base}/dashboard?order=${encodeURIComponent(ctx.order_number)}`,
      });
      await sendTransactionalEmail({
        to: ctx.customer_email,
        subject: `Order Completed — ${ctx.order_number} | BookCraft Studio`,
        html: tmpl.html,
        text: tmpl.text,
        purpose: 'customer_order_completed',
        orderId: ctx.id,
        orderNumber: ctx.order_number,
        recipientRole: 'customer',
      });
    }
    if (adminEmail) {
      const adminTmpl = buildRoyalEmailShell({
        eyebrow: 'Completion Confirmation',
        title: `Order Completed — ${ctx.order_number}`,
        greeting: 'Studio Admin,',
        intro: `Order ${ctx.order_number} for ${ctx.customer_name} has been marked ${status}.`,
        details: buildOrderSummaryDetails(ctx),
        ctaLabel: 'View Completed Order',
        ctaUrl: `${base}/admin?order=${encodeURIComponent(ctx.order_number)}`,
      });
      await sendTransactionalEmail({
        to: adminEmail,
        subject: `[Order Completed] ${ctx.order_number} — ${ctx.customer_name}`,
        html: adminTmpl.html,
        text: adminTmpl.text,
        purpose: 'admin_order_completed',
        orderId: ctx.id,
        orderNumber: ctx.order_number,
        recipientRole: 'admin',
      });
    }
    return;
  }

  if (status === 'Cancelled') {
    if (ctx.customer_email) {
      const tmpl = buildRoyalEmailShell({
        eyebrow: 'Cancellation Confirmation',
        title: `Order Cancelled (${ctx.order_number})`,
        greeting: `Hello ${ctx.customer_name},`,
        intro: `Your order ${ctx.order_number} has been cancelled as confirmed by our studio desk.`,
        details: buildOrderSummaryDetails(ctx),
        highlightNote: params.note || undefined,
        ctaLabel: 'View Order Record',
        ctaUrl: `${base}/dashboard?order=${encodeURIComponent(ctx.order_number)}`,
      });
      await sendTransactionalEmail({
        to: ctx.customer_email,
        subject: `Cancellation Confirmation — ${ctx.order_number} | BookCraft Studio`,
        html: tmpl.html,
        text: tmpl.text,
        purpose: 'customer_order_cancelled',
        orderId: ctx.id,
        orderNumber: ctx.order_number,
        recipientRole: 'customer',
      });
    }
  }
}

export async function notifyFinalDelivery(params: {
  orderId: number;
  fileNames: string[];
  message?: string;
}): Promise<void> {
  const ctx = loadOrderEmailContext(params.orderId);
  if (!ctx) return;
  const base = getAppBaseUrl();
  const adminEmail = getAdminNotificationEmail();

  const fileListText =
    params.fileNames.length > 0 ? params.fileNames.join(', ') : 'Available in your Order Portal';

  if (ctx.customer_email) {
    const custTmpl = buildRoyalEmailShell({
      eyebrow: 'Final Digital Delivery',
      title: `Your Final Files Are Ready (${ctx.order_number})`,
      greeting: `Hello ${ctx.customer_name},`,
      intro:
        'Your completed digital files have been securely uploaded to your BookCraft Studio Order Portal and are ready for immediate download.',
      details: buildOrderSummaryDetails(ctx, [{ label: 'Delivered Files', value: fileListText }]),
      highlightNote: params.message || undefined,
      ctaLabel: 'Download Final Files',
      ctaUrl: `${base}/dashboard?order=${encodeURIComponent(ctx.order_number)}`,
    });
    await sendTransactionalEmail({
      to: ctx.customer_email,
      subject: `Final Delivery Ready — ${ctx.order_number} | BookCraft Studio`,
      html: custTmpl.html,
      text: custTmpl.text,
      purpose: 'customer_final_delivery',
      orderId: ctx.id,
      orderNumber: ctx.order_number,
      recipientRole: 'customer',
    });
  }

  if (adminEmail) {
    const adminTmpl = buildRoyalEmailShell({
      eyebrow: 'Delivery Dispatched',
      title: `Order Completed & Delivered — ${ctx.order_number}`,
      greeting: 'Studio Admin,',
      intro: `Final deliverables for ${ctx.order_number} (${fileListText}) were sent to ${ctx.customer_name}.`,
      details: buildOrderSummaryDetails(ctx, [{ label: 'Delivered Files', value: fileListText }]),
      ctaLabel: 'Open Order in Admin',
      ctaUrl: `${base}/admin?order=${encodeURIComponent(ctx.order_number)}`,
    });
    await sendTransactionalEmail({
      to: adminEmail,
      subject: `[Order Delivered] ${ctx.order_number} — ${ctx.customer_name}`,
      html: adminTmpl.html,
      text: adminTmpl.text,
      purpose: 'admin_order_completed',
      orderId: ctx.id,
      orderNumber: ctx.order_number,
      recipientRole: 'admin',
    });
  }
}

export async function notifyCustomerCustomUpdate(params: {
  orderId: number;
  subject: string;
  message: string;
}): Promise<{ ok: boolean; error?: string }> {
  const ctx = loadOrderEmailContext(params.orderId);
  if (!ctx || !ctx.customer_email) {
    return { ok: false, error: 'Order or customer email not found.' };
  }
  const base = getAppBaseUrl();
  const tmpl = buildRoyalEmailShell({
    eyebrow: 'Studio Update',
    title: params.subject || `Update Regarding Order ${ctx.order_number}`,
    greeting: `Hello ${ctx.customer_name},`,
    intro: params.message,
    details: buildOrderSummaryDetails(ctx),
    ctaLabel: 'View Order in Portal',
    ctaUrl: `${base}/dashboard?order=${encodeURIComponent(ctx.order_number)}`,
  });

  const res = await sendTransactionalEmail({
    to: ctx.customer_email,
    subject: `${params.subject || `Order Update — ${ctx.order_number}`} | BookCraft Studio`,
    html: tmpl.html,
    text: tmpl.text,
    purpose: 'customer_studio_update',
    orderId: ctx.id,
    orderNumber: ctx.order_number,
    recipientRole: 'customer',
  });
  return { ok: res.ok, error: res.error };
}

export async function notifyRefundInitiated(params: {
  orderId: number;
  refundAmount: number;
  reason?: string;
  refundRef?: string;
}): Promise<void> {
  const ctx = loadOrderEmailContext(params.orderId);
  const adminEmail = getAdminNotificationEmail();
  if (!ctx || !adminEmail) return;
  const base = getAppBaseUrl();

  const tmpl = buildRoyalEmailShell({
    eyebrow: 'Refund Initiated',
    title: `Refund Initiated — ${ctx.order_number}`,
    greeting: 'Studio Admin,',
    intro: `A refund of ${formatCurrency(params.refundAmount, ctx.currency)} has been initiated for order ${ctx.order_number}.`,
    details: buildOrderSummaryDetails(ctx, [
      { label: 'Refund Amount', value: formatCurrency(params.refundAmount, ctx.currency) },
      ...(params.reason ? [{ label: 'Refund Reason', value: params.reason }] : []),
      ...(params.refundRef ? [{ label: 'Refund Reference', value: params.refundRef }] : []),
    ]),
    ctaLabel: 'View Order & Refund Status',
    ctaUrl: `${base}/admin?order=${encodeURIComponent(ctx.order_number)}`,
  });

  await sendTransactionalEmail({
    to: adminEmail,
    subject: `[Refund Initiated] ${ctx.order_number} — ${formatCurrency(params.refundAmount, ctx.currency)}`,
    html: tmpl.html,
    text: tmpl.text,
    purpose: 'admin_refund_initiated',
    orderId: ctx.id,
    orderNumber: ctx.order_number,
    recipientRole: 'admin',
    eventKey: `admin_ref_init_${ctx.order_number}_${params.refundRef || 'manual'}`,
  });
}

export async function notifyRefundCompleted(params: {
  orderId: number;
  refundAmount: number;
  reason?: string;
  refundRef?: string;
}): Promise<void> {
  const ctx = loadOrderEmailContext(params.orderId);
  if (!ctx) return;
  const base = getAppBaseUrl();
  const adminEmail = getAdminNotificationEmail();
  const ref = params.refundRef || 'completed';

  if (ctx.customer_email) {
    const custTmpl = buildRoyalEmailShell({
      eyebrow: 'Refund Confirmation',
      title: `Refund Processed for ${ctx.order_number}`,
      greeting: `Hello ${ctx.customer_name},`,
      intro: `Your refund of ${formatCurrency(params.refundAmount, ctx.currency)} for order ${ctx.order_number} has been processed.`,
      details: buildOrderSummaryDetails(ctx, [
        { label: 'Refund Amount', value: formatCurrency(params.refundAmount, ctx.currency) },
        ...(params.reason ? [{ label: 'Notes', value: params.reason }] : []),
        ...(params.refundRef ? [{ label: 'Refund Reference', value: params.refundRef }] : []),
      ]),
      ctaLabel: 'View Order Record',
      ctaUrl: `${base}/dashboard?order=${encodeURIComponent(ctx.order_number)}`,
    });
    await sendTransactionalEmail({
      to: ctx.customer_email,
      subject: `Refund Confirmation — ${ctx.order_number} | BookCraft Studio`,
      html: custTmpl.html,
      text: custTmpl.text,
      purpose: 'customer_refund_confirmed',
      orderId: ctx.id,
      orderNumber: ctx.order_number,
      recipientRole: 'customer',
      eventKey: `cust_ref_done_${ctx.order_number}_${ref}`,
    });
  }

  if (adminEmail) {
    const adminTmpl = buildRoyalEmailShell({
      eyebrow: 'Refund Completed',
      title: `Refund Completed — ${ctx.order_number}`,
      greeting: 'Studio Admin,',
      intro: `Refund of ${formatCurrency(params.refundAmount, ctx.currency)} has completed for order ${ctx.order_number}.`,
      details: buildOrderSummaryDetails(ctx, [
        { label: 'Refund Amount', value: formatCurrency(params.refundAmount, ctx.currency) },
        ...(params.refundRef ? [{ label: 'Refund Reference', value: params.refundRef }] : []),
      ]),
      ctaLabel: 'Open Order in Admin',
      ctaUrl: `${base}/admin?order=${encodeURIComponent(ctx.order_number)}`,
    });
    await sendTransactionalEmail({
      to: adminEmail,
      subject: `[Refund Completed] ${ctx.order_number} — ${formatCurrency(params.refundAmount, ctx.currency)}`,
      html: adminTmpl.html,
      text: adminTmpl.text,
      purpose: 'admin_refund_completed',
      orderId: ctx.id,
      orderNumber: ctx.order_number,
      recipientRole: 'admin',
      eventKey: `admin_ref_done_${ctx.order_number}_${ref}`,
    });
  }
}

export async function notifyRefundFailed(params: {
  orderId: number;
  refundAmount?: number;
  reason?: string;
  refundRef?: string;
}): Promise<void> {
  const ctx = loadOrderEmailContext(params.orderId);
  const adminEmail = getAdminNotificationEmail();
  if (!ctx || !adminEmail) return;
  const base = getAppBaseUrl();
  const amtText = params.refundAmount
    ? formatCurrency(params.refundAmount, ctx.currency)
    : formatCurrency(ctx.total_amount, ctx.currency);

  const tmpl = buildRoyalEmailShell({
    eyebrow: 'Refund Attention Required',
    title: `Refund Failed — ${ctx.order_number}`,
    greeting: 'Studio Admin,',
    intro: `Razorpay reported a failed refund attempt for order ${ctx.order_number} (${amtText}). Review gateway logs or retry manually.`,
    details: buildOrderSummaryDetails(ctx, [
      { label: 'Refund Amount', value: amtText },
      ...(params.reason ? [{ label: 'Gateway Reason', value: params.reason }] : []),
      ...(params.refundRef ? [{ label: 'Refund Reference', value: params.refundRef }] : []),
    ]),
    ctaLabel: 'Open Order in Admin',
    ctaUrl: `${base}/admin?order=${encodeURIComponent(ctx.order_number)}`,
  });

  await sendTransactionalEmail({
    to: adminEmail,
    subject: `[Refund Failed] ${ctx.order_number} — Action Required`,
    html: tmpl.html,
    text: tmpl.text,
    purpose: 'admin_refund_failed',
    orderId: ctx.id,
    orderNumber: ctx.order_number,
    recipientRole: 'admin',
    eventKey: `admin_ref_fail_${ctx.order_number}_${params.refundRef || 'failed'}`,
  });
}

export async function notifyPromptOrderEvent(params: {
  promptOrderId: number;
  kind: 'payment_success' | 'payment_failed' | 'refund_completed';
  transactionId?: string;
  reason?: string;
}): Promise<void> {
  const po = db.prepare('SELECT * FROM prompt_orders WHERE id = ?').get(params.promptOrderId) as
    | Record<string, unknown>
    | undefined;
  if (!po) return;

  const base = getAppBaseUrl();
  const adminEmail = getAdminNotificationEmail();
  const orderNumber = String(po.order_number);
  const custName = String(po.customer_name || 'Customer');
  const custEmail = String(po.customer_email || '');
  const amount = formatCurrency(Number(po.total_amount || 0), String(po.currency || 'INR'));
  const txId = params.transactionId || String(po.razorpay_payment_id || '');

  const items = db
    .prepare('SELECT item_title FROM prompt_order_items WHERE order_id = ?')
    .all(params.promptOrderId) as Array<{ item_title: string }>;
  const itemSummary = items.map((i) => i.item_title).join(', ') || 'GuruPrompt AI Pack';

  if (params.kind === 'payment_success') {
    if (custEmail) {
      const tmpl = buildRoyalEmailShell({
        eyebrow: 'Prompt Library Unlocked',
        title: `Payment Receipt — ${orderNumber}`,
        greeting: `Hello ${custName},`,
        intro: `Your payment of ${amount} is verified and your prompt library items (${itemSummary}) are now unlocked.`,
        details: [
          { label: 'Order ID', value: orderNumber },
          { label: 'Prompts / Packs', value: itemSummary },
          { label: 'Amount Paid', value: amount },
          ...(txId ? [{ label: 'Transaction ID', value: txId }] : []),
        ],
        ctaLabel: 'Open My Prompt Library',
        ctaUrl: `${base}/prompts/library`,
      });
      await sendTransactionalEmail({
        to: custEmail,
        subject: `Payment Receipt & Library Unlocked — ${orderNumber}`,
        html: tmpl.html,
        text: tmpl.text,
        purpose: 'customer_payment_receipt',
        orderNumber,
        recipientRole: 'customer',
        eventKey: `cust_po_paid_${orderNumber}_${txId || 'ok'}`,
      });
    }
    if (adminEmail) {
      const tmpl = buildRoyalEmailShell({
        eyebrow: 'Prompt Order Paid',
        title: `Payment Successful — ${orderNumber}`,
        greeting: 'Studio Admin,',
        intro: `${custName} completed payment of ${amount} for ${itemSummary}.`,
        details: [
          { label: 'Order ID', value: orderNumber },
          { label: 'Customer', value: `${custName} (${custEmail})` },
          { label: 'Amount', value: amount },
          ...(txId ? [{ label: 'Transaction ID', value: txId }] : []),
        ],
        ctaLabel: 'View Prompt Orders',
        ctaUrl: `${base}/admin`,
      });
      await sendTransactionalEmail({
        to: adminEmail,
        subject: `[Prompt Payment Paid] ${orderNumber} — ${amount}`,
        html: tmpl.html,
        text: tmpl.text,
        purpose: 'admin_payment_success',
        orderNumber,
        recipientRole: 'admin',
        eventKey: `admin_po_paid_${orderNumber}_${txId || 'ok'}`,
      });
    }
  } else if (params.kind === 'payment_failed') {
    if (custEmail) {
      const tmpl = buildRoyalEmailShell({
        eyebrow: 'Payment Notice',
        title: `Payment Failed — ${orderNumber}`,
        greeting: `Hello ${custName},`,
        intro: `Your payment attempt for ${itemSummary} did not succeed.${params.reason ? ` Reason: ${params.reason}` : ''}`,
        details: [
          { label: 'Order ID', value: orderNumber },
          { label: 'Amount', value: amount },
        ],
        ctaLabel: 'Return to Prompt Store',
        ctaUrl: `${base}/prompts`,
      });
      await sendTransactionalEmail({
        to: custEmail,
        subject: `Payment Unsuccessful — ${orderNumber}`,
        html: tmpl.html,
        text: tmpl.text,
        purpose: 'customer_payment_failed',
        orderNumber,
        recipientRole: 'customer',
      });
    }
    if (adminEmail) {
      const tmpl = buildRoyalEmailShell({
        eyebrow: 'Prompt Payment Failed',
        title: `Payment Failed — ${orderNumber}`,
        greeting: 'Studio Admin,',
        intro: `Payment failed for prompt order ${orderNumber} (${custEmail}).`,
        details: [
          { label: 'Order ID', value: orderNumber },
          { label: 'Reason', value: params.reason || 'Payment failed' },
        ],
        ctaLabel: 'Open Admin',
        ctaUrl: `${base}/admin`,
      });
      await sendTransactionalEmail({
        to: adminEmail,
        subject: `[Prompt Payment Failed] ${orderNumber}`,
        html: tmpl.html,
        text: tmpl.text,
        purpose: 'admin_payment_failed',
        orderNumber,
        recipientRole: 'admin',
      });
    }
  } else if (params.kind === 'refund_completed') {
    if (custEmail) {
      const tmpl = buildRoyalEmailShell({
        eyebrow: 'Refund Confirmation',
        title: `Refund Processed — ${orderNumber}`,
        greeting: `Hello ${custName},`,
        intro: `Your refund of ${amount} for ${itemSummary} has been processed.`,
        details: [{ label: 'Order ID', value: orderNumber }],
        ctaLabel: 'Open My Account',
        ctaUrl: `${base}/prompts/orders`,
      });
      await sendTransactionalEmail({
        to: custEmail,
        subject: `Refund Confirmation — ${orderNumber}`,
        html: tmpl.html,
        text: tmpl.text,
        purpose: 'customer_refund_confirmed',
        orderNumber,
        recipientRole: 'customer',
        eventKey: `cust_po_ref_${orderNumber}`,
      });
    }
    if (adminEmail) {
      const tmpl = buildRoyalEmailShell({
        eyebrow: 'Refund Completed',
        title: `Prompt Order Refunded — ${orderNumber}`,
        greeting: 'Studio Admin,',
        intro: `Refund completed for prompt order ${orderNumber}.`,
        details: [{ label: 'Order ID', value: orderNumber }],
        ctaLabel: 'Open Admin',
        ctaUrl: `${base}/admin`,
      });
      await sendTransactionalEmail({
        to: adminEmail,
        subject: `[Prompt Refund Completed] ${orderNumber}`,
        html: tmpl.html,
        text: tmpl.text,
        purpose: 'admin_refund_completed',
        orderNumber,
        recipientRole: 'admin',
        eventKey: `admin_po_ref_${orderNumber}`,
      });
    }
  }
}
