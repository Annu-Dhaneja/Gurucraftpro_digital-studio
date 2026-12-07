import crypto from 'crypto';
import type { RazorpayConfigPublic } from '../shared/types.ts';
import { db } from './db.ts';
import {
  notifyPaymentFailed,
  notifyPaymentSuccess,
  notifyPromptOrderEvent,
  notifyRefundCompleted,
  notifyRefundFailed,
  notifyRefundInitiated,
  writeOrderAuditLog,
} from './orderNotifications.ts';

export function getRazorpayConfigStatus(): RazorpayConfigPublic {
  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  const webhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();

  const missingVariables: string[] = [];
  if (!keyId) missingVariables.push('RAZORPAY_KEY_ID');
  if (!keySecret) missingVariables.push('RAZORPAY_KEY_SECRET');
  if (!webhookSecret) missingVariables.push('RAZORPAY_WEBHOOK_SECRET');

  const configured = Boolean(keyId && keySecret);
  let mode: 'test' | 'live' | 'unconfigured' = 'unconfigured';
  if (configured) {
    if (process.env.RAZORPAY_MODE === 'live' || keyId.startsWith('rzp_live_')) {
      mode = 'live';
    } else {
      mode = 'test';
    }
  }

  return {
    configured,
    keyId: configured ? keyId : null,
    mode,
    webhookConfigured: Boolean(webhookSecret),
    missingVariables,
  };
}

export async function createRazorpayGatewayOrder(params: {
  amount: number;
  currency: string;
  receipt: string;
  notes?: Record<string, string>;
}): Promise<{ id: string; amount: number; currency: string; status: string }> {
  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  if (!keyId || !keySecret) {
    throw new Error('Razorpay API credentials are not configured on the server.');
  }

  const amountMinorUnits = Math.round(params.amount * 100);
  if (!Number.isInteger(amountMinorUnits) || amountMinorUnits <= 0) {
    throw new Error('Order amount must be greater than zero for Razorpay checkout.');
  }

  const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
  const response = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${authHeader}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: amountMinorUnits,
      currency: (params.currency || 'USD').toUpperCase(),
      receipt: params.receipt.slice(0, 40),
      notes: params.notes || {},
    }),
  });

  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok || typeof data.id !== 'string') {
    const errDesc =
      (data.error as { description?: string } | undefined)?.description ||
      'Razorpay order creation failed.';
    throw new Error(errDesc);
  }

  return {
    id: data.id,
    amount: Number(data.amount || amountMinorUnits),
    currency: String(data.currency || params.currency || 'USD'),
    status: String(data.status || 'created'),
  };
}

export async function initiateRazorpayRefund(params: {
  paymentId: string;
  amountMinor?: number;
  notes?: Record<string, string>;
}): Promise<{ ok: boolean; refundId?: string; status?: string; amountMinor?: number; error?: string }> {
  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  if (!keyId || !keySecret) {
    return { ok: false, error: 'Razorpay API credentials are not configured on the server.' };
  }

  const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
  const payload: Record<string, unknown> = {
    speed: 'normal',
    notes: params.notes || {},
  };
  if (params.amountMinor && Number.isInteger(params.amountMinor) && params.amountMinor > 0) {
    payload.amount = params.amountMinor;
  }

  try {
    const response = await fetch(
      `https://api.razorpay.com/v1/payments/${encodeURIComponent(params.paymentId)}/refund`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authHeader}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      }
    );

    const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok || typeof data.id !== 'string') {
      const errDesc =
        (data.error as { description?: string } | undefined)?.description ||
        `Razorpay refund request failed (HTTP ${response.status}).`;
      return { ok: false, error: errDesc };
    }

    return {
      ok: true,
      refundId: data.id,
      status: String(data.status || 'processed'),
      amountMinor: Number(data.amount || params.amountMinor || 0),
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to reach Razorpay Refunds API.',
    };
  }
}

export function verifyRazorpayPaymentSignature(params: {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}): boolean {
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  if (!keySecret) return false;

  const expected = crypto
    .createHmac('sha256', keySecret)
    .update(`${params.razorpay_order_id}|${params.razorpay_payment_id}`)
    .digest('hex');

  const sigBuf = Buffer.from(params.razorpay_signature || '', 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

export function verifyRazorpayWebhookSignature(
  rawBody: Buffer,
  signatureHeader: string
): boolean {
  const webhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  if (!webhookSecret || !signatureHeader) return false;

  const expected = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBody)
    .digest('hex');

  const sigBuf = Buffer.from(signatureHeader.trim(), 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

export function unlockPromptOrderById(params: {
  orderId: number;
  razorpayPaymentId?: string | null;
  razorpaySignature?: string | null;
}): { unlocked: boolean; alreadyPaid: boolean } {
  return db.transaction(() => {
    const order = db
      .prepare('SELECT id, customer_id, coupon_code, payment_status FROM prompt_orders WHERE id = ?')
      .get(params.orderId) as
      | { id: number; customer_id: number; coupon_code: string | null; payment_status: string }
      | undefined;

    if (!order) return { unlocked: false, alreadyPaid: false };
    if (order.payment_status === 'Paid (Razorpay)') {
      return { unlocked: false, alreadyPaid: true };
    }

    const updated = db
      .prepare(
        `UPDATE prompt_orders
         SET payment_status = 'Paid (Razorpay)',
             razorpay_payment_id = COALESCE(?, razorpay_payment_id),
             razorpay_signature = COALESCE(?, razorpay_signature),
             updated_at = datetime('now')
         WHERE id = ? AND payment_status != 'Paid (Razorpay)'`
      )
      .run(params.razorpayPaymentId || null, params.razorpaySignature || null, order.id);

    if (updated.changes === 0) {
      return { unlocked: false, alreadyPaid: true };
    }

    const items = db
      .prepare('SELECT item_type, ref_id FROM prompt_order_items WHERE order_id = ?')
      .all(order.id) as Array<{ item_type: string; ref_id: number }>;

    const upsertLib = db.prepare(`
      INSERT INTO prompt_library (customer_id, prompt_id, source_type, source_order_id, unlocked_version)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(customer_id, prompt_id) DO UPDATE SET
        unlocked_version = excluded.unlocked_version,
        source_order_id = COALESCE(prompt_library.source_order_id, excluded.source_order_id)
    `);
    const getPromptVer = db.prepare('SELECT id, version FROM ai_prompts WHERE id = ?');
    const incSales = db.prepare('UPDATE ai_prompts SET sales_count = sales_count + 1 WHERE id = ?');

    for (const item of items) {
      if (item.item_type === 'prompt') {
        const pr = getPromptVer.get(item.ref_id) as { id: number; version: string } | undefined;
        if (pr) {
          upsertLib.run(order.customer_id, pr.id, 'purchase', order.id, pr.version);
          incSales.run(pr.id);
        }
      } else if (item.item_type === 'combo') {
        const comboPrompts = db
          .prepare('SELECT prompt_id FROM prompt_combo_items WHERE combo_id = ? ORDER BY sort_order ASC')
          .all(item.ref_id) as Array<{ prompt_id: number }>;
        for (const cp of comboPrompts) {
          const pr = getPromptVer.get(cp.prompt_id) as { id: number; version: string } | undefined;
          if (pr) {
            upsertLib.run(order.customer_id, pr.id, 'combo', order.id, pr.version);
            incSales.run(pr.id);
          }
        }
      }
    }

    if (order.coupon_code) {
      db.prepare('UPDATE prompt_coupons SET used_count = used_count + 1 WHERE UPPER(code) = UPPER(?)').run(
        order.coupon_code
      );
    }

    return { unlocked: true, alreadyPaid: false };
  })();
}

export interface WebhookProcessResult {
  ok: boolean;
  duplicate?: boolean;
  eventType?: string;
  error?: string;
  statusCode: number;
}

function processRazorpayWebhookEventCore(params: {
  rawBody: Buffer;
  signatureHeader: string;
  eventIdHeader?: string;
}): { result: WebhookProcessResult; pendingNotifications: Array<() => Promise<void>> } {
  const pendingNotifications: Array<() => Promise<void>> = [];
  const config = getRazorpayConfigStatus();
  if (!config.webhookConfigured) {
    return {
      result: {
        ok: false,
        error: 'RAZORPAY_WEBHOOK_SECRET is not configured.',
        statusCode: 503,
      },
      pendingNotifications,
    };
  }

  if (!verifyRazorpayWebhookSignature(params.rawBody, params.signatureHeader)) {
    return {
      result: {
        ok: false,
        error: 'Invalid Razorpay webhook signature.',
        statusCode: 400,
      },
      pendingNotifications,
    };
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(params.rawBody.toString('utf8')) as Record<string, unknown>;
  } catch {
    return {
      result: { ok: false, error: 'Malformed webhook JSON payload.', statusCode: 400 },
      pendingNotifications,
    };
  }

  const eventType = String(payload.event || 'unknown');
  const paymentEntity =
    ((payload.payload as Record<string, unknown> | undefined)?.payment as Record<string, unknown> | undefined)
      ?.entity as Record<string, unknown> | undefined;
  const orderEntity =
    ((payload.payload as Record<string, unknown> | undefined)?.order as Record<string, unknown> | undefined)
      ?.entity as Record<string, unknown> | undefined;
  const refundEntity =
    ((payload.payload as Record<string, unknown> | undefined)?.refund as Record<string, unknown> | undefined)
      ?.entity as Record<string, unknown> | undefined;

  const rzpOrderId = paymentEntity?.order_id
    ? String(paymentEntity.order_id)
    : orderEntity?.id
      ? String(orderEntity.id)
      : null;
  const rzpPaymentId = paymentEntity?.id
    ? String(paymentEntity.id)
    : refundEntity?.payment_id
      ? String(refundEntity.payment_id)
      : null;

  const eventId =
    (params.eventIdHeader && params.eventIdHeader.trim()) ||
    crypto.createHash('sha256').update(params.rawBody).digest('hex');

  const existing = db
    .prepare('SELECT id FROM payment_events WHERE event_id = ?')
    .get(eventId);
  if (existing) {
    return {
      result: { ok: true, duplicate: true, eventType, statusCode: 200 },
      pendingNotifications,
    };
  }

  db.transaction(() => {
    db.prepare(
      `INSERT INTO payment_events (event_id, event_type, razorpay_order_id, razorpay_payment_id, payload_json)
       VALUES (?, ?, ?, ?, ?)`
    ).run(eventId, eventType, rzpOrderId, rzpPaymentId, JSON.stringify(payload));

    if (eventType === 'payment.authorized' && rzpOrderId) {
      const paymentRow = db
        .prepare('SELECT id, order_id, status FROM payments WHERE razorpay_order_id = ?')
        .get(rzpOrderId) as { id: number; order_id: number; status: string } | undefined;

      if (paymentRow) {
        const method = paymentEntity?.method ? String(paymentEntity.method) : null;
        db.prepare(
          `UPDATE payments
           SET razorpay_payment_id = COALESCE(?, razorpay_payment_id),
               status = CASE WHEN status NOT IN ('verified', 'captured', 'refunded') THEN 'authorized' ELSE status END,
               method = COALESCE(?, method),
               raw_payload_json = ?,
               updated_at = datetime('now')
           WHERE id = ?`
        ).run(rzpPaymentId, method, JSON.stringify(payload), paymentRow.id);

        const ord = db
          .prepare('SELECT id, order_number FROM orders WHERE id = ?')
          .get(paymentRow.order_id) as { id: number; order_number: string } | undefined;
        if (ord) {
          writeOrderAuditLog({
            orderId: ord.id,
            orderNumber: ord.order_number,
            actorRole: 'webhook',
            action: 'payment_authorized',
            details: { eventId, rzpOrderId, rzpPaymentId, method },
          });
        }
      }
    } else if ((eventType === 'payment.captured' || eventType === 'order.paid') && rzpOrderId) {
      const paymentRow = db
        .prepare('SELECT id, order_id FROM payments WHERE razorpay_order_id = ?')
        .get(rzpOrderId) as { id: number; order_id: number } | undefined;

      if (paymentRow) {
        const method = paymentEntity?.method ? String(paymentEntity.method) : null;
        db.prepare(
          `UPDATE payments
           SET razorpay_payment_id = COALESCE(?, razorpay_payment_id),
               status = 'captured',
               method = COALESCE(?, method),
               raw_payload_json = ?,
               updated_at = datetime('now')
           WHERE id = ?`
        ).run(rzpPaymentId, method, JSON.stringify(payload), paymentRow.id);

        const ord = db
          .prepare('SELECT id, order_number, status, payment_status FROM orders WHERE id = ?')
          .get(paymentRow.order_id) as
          | { id: number; order_number: string; status: string; payment_status: string }
          | undefined;

        if (ord) {
          const alreadyPaid = String(ord.payment_status).startsWith('Paid');
          const nextStatus = ['Pending Payment', 'Payment Failed', 'New'].includes(ord.status)
            ? 'Payment Confirmed'
            : ord.status;

          db.prepare(
            `UPDATE orders
             SET payment_status = 'Paid (Razorpay)',
                 status = ?,
                 transaction_id = COALESCE(NULLIF(?, ''), transaction_id),
                 payment_method = COALESCE(NULLIF(?, ''), NULLIF(payment_method, ''), 'razorpay'),
                 paid_at = COALESCE(paid_at, datetime('now')),
                 updated_at = datetime('now')
             WHERE id = ?`
          ).run(nextStatus, rzpPaymentId || '', method || '', ord.id);

          if (!alreadyPaid) {
            db.prepare(
              `INSERT INTO order_status_history (order_id, previous_status, new_status, note, changed_by)
               VALUES (?, ?, ?, ?, ?)`
            ).run(
              ord.id,
              ord.status,
              nextStatus,
              `Razorpay webhook payment.captured (${rzpPaymentId || rzpOrderId}).`,
              'razorpay_webhook'
            );
            writeOrderAuditLog({
              orderId: ord.id,
              orderNumber: ord.order_number,
              actorRole: 'webhook',
              action: 'payment_captured',
              details: { eventId, rzpOrderId, rzpPaymentId, method },
            });
            pendingNotifications.push(() =>
              notifyPaymentSuccess({
                orderId: ord.id,
                transactionId: rzpPaymentId || rzpOrderId,
                paymentMethod: method || undefined,
              })
            );
          }
        }
      } else {
        const promptOrder = db
          .prepare('SELECT id FROM prompt_orders WHERE razorpay_order_id = ?')
          .get(rzpOrderId) as { id: number } | undefined;
        if (promptOrder) {
          const unlockRes = unlockPromptOrderById({
            orderId: promptOrder.id,
            razorpayPaymentId: rzpPaymentId,
          });
          if (unlockRes.unlocked) {
            pendingNotifications.push(() =>
              notifyPromptOrderEvent({
                promptOrderId: promptOrder.id,
                kind: 'payment_success',
                transactionId: rzpPaymentId || undefined,
              })
            );
          }
        }
      }
    } else if (eventType === 'payment.failed' && rzpOrderId) {
      const errReason = String(
        paymentEntity?.error_description || paymentEntity?.error_reason || 'Payment failed'
      );
      const paymentRow = db
        .prepare('SELECT id, order_id FROM payments WHERE razorpay_order_id = ?')
        .get(rzpOrderId) as { id: number; order_id: number } | undefined;
      if (paymentRow) {
        const ord = db
          .prepare('SELECT id, order_number, status, payment_status FROM orders WHERE id = ?')
          .get(paymentRow.order_id) as
          | { id: number; order_number: string; status: string; payment_status: string }
          | undefined;

        db.prepare(
          `UPDATE payments
           SET razorpay_payment_id = COALESCE(?, razorpay_payment_id),
               status = 'failed',
               error_reason = ?,
               raw_payload_json = ?,
               updated_at = datetime('now')
           WHERE id = ? AND status NOT IN ('verified', 'captured', 'refunded')`
        ).run(rzpPaymentId, errReason, JSON.stringify(payload), paymentRow.id);

        if (ord && !String(ord.payment_status).startsWith('Paid')) {
          const nextStatus = ['Pending Payment', 'New'].includes(ord.status)
            ? 'Payment Failed'
            : ord.status;
          db.prepare(
            `UPDATE orders
             SET payment_status = 'Payment Failed', status = ?, updated_at = datetime('now')
             WHERE id = ?`
          ).run(nextStatus, ord.id);
          db.prepare(
            `INSERT INTO order_status_history (order_id, previous_status, new_status, note, changed_by)
             VALUES (?, ?, ?, ?, ?)`
          ).run(ord.id, ord.status, nextStatus, `Payment failed: ${errReason}`, 'razorpay_webhook');
          writeOrderAuditLog({
            orderId: ord.id,
            orderNumber: ord.order_number,
            actorRole: 'webhook',
            action: 'payment_failed',
            details: { eventId, rzpOrderId, rzpPaymentId, reason: errReason },
          });
          pendingNotifications.push(() =>
            notifyPaymentFailed({
              orderId: ord.id,
              reason: errReason,
              attemptRef: eventId,
            })
          );
        }
      } else {
        const promptOrder = db
          .prepare('SELECT id, payment_status FROM prompt_orders WHERE razorpay_order_id = ?')
          .get(rzpOrderId) as { id: number; payment_status: string } | undefined;
        if (promptOrder && promptOrder.payment_status !== 'Paid (Razorpay)') {
          db.prepare(
            `UPDATE prompt_orders
             SET payment_status = 'Payment Failed', updated_at = datetime('now')
             WHERE id = ?`
          ).run(promptOrder.id);
          pendingNotifications.push(() =>
            notifyPromptOrderEvent({
              promptOrderId: promptOrder.id,
              kind: 'payment_failed',
              reason: errReason,
            })
          );
        }
      }
    } else if (eventType === 'refund.created' && rzpPaymentId) {
      const paymentRow = db
        .prepare('SELECT id, order_id, amount FROM payments WHERE razorpay_payment_id = ?')
        .get(rzpPaymentId) as { id: number; order_id: number; amount: number } | undefined;
      if (paymentRow) {
        const refundAmtMinor = Number(refundEntity?.amount || 0);
        const refundAmt = refundAmtMinor > 0 ? refundAmtMinor / 100 : Number(paymentRow.amount || 0);
        const refundRef = refundEntity?.id ? String(refundEntity.id) : eventId;

        db.prepare(
          `UPDATE payments SET refund_status = 'initiated', updated_at = datetime('now') WHERE id = ?`
        ).run(paymentRow.id);

        const ord = db
          .prepare('SELECT id, order_number, status FROM orders WHERE id = ?')
          .get(paymentRow.order_id) as { id: number; order_number: string; status: string } | undefined;

        if (ord) {
          db.prepare(
            `UPDATE orders
             SET payment_status = 'Refund Initiated',
                 refund_amount = CASE WHEN ? > 0 THEN ? ELSE refund_amount END,
                 updated_at = datetime('now')
             WHERE id = ?`
          ).run(refundAmt, refundAmt, ord.id);
          db.prepare(
            `INSERT INTO order_status_history (order_id, previous_status, new_status, note, changed_by)
             VALUES (?, ?, ?, ?, ?)`
          ).run(ord.id, ord.status, ord.status, `Razorpay refund initiated (${refundRef}).`, 'razorpay_webhook');
          writeOrderAuditLog({
            orderId: ord.id,
            orderNumber: ord.order_number,
            actorRole: 'webhook',
            action: 'refund_initiated',
            details: { eventId, rzpPaymentId, refundRef, refundAmount: refundAmt },
          });
          pendingNotifications.push(() =>
            notifyRefundInitiated({
              orderId: ord.id,
              refundAmount: refundAmt,
              refundRef,
            })
          );
        }
      }
    } else if ((eventType === 'refund.processed' || eventType === 'payment.refunded') && rzpPaymentId) {
      const paymentRow = db
        .prepare('SELECT id, order_id, amount FROM payments WHERE razorpay_payment_id = ?')
        .get(rzpPaymentId) as { id: number; order_id: number; amount: number } | undefined;
      if (paymentRow) {
        const refundAmtMinor = Number(refundEntity?.amount || paymentEntity?.amount_refunded || 0);
        const refundAmt = refundAmtMinor > 0 ? refundAmtMinor / 100 : Number(paymentRow.amount || 0);
        const refundRef = refundEntity?.id ? String(refundEntity.id) : eventId;

        db.prepare(
          `UPDATE payments SET refund_status = 'processed', status = 'refunded', updated_at = datetime('now') WHERE id = ?`
        ).run(paymentRow.id);

        const ord = db
          .prepare('SELECT id, order_number, status, total_amount, refund_amount FROM orders WHERE id = ?')
          .get(paymentRow.order_id) as
          | { id: number; order_number: string; status: string; total_amount: number; refund_amount: number }
          | undefined;

        if (ord) {
          const finalRefundAmount =
            refundAmt > 0
              ? refundAmt
              : ord.refund_amount > 0
                ? ord.refund_amount
                : Number(ord.total_amount || 0);

          db.prepare(
            `UPDATE orders
             SET payment_status = 'Refunded (Razorpay)',
                 status = 'Refunded',
                 refund_amount = ?,
                 updated_at = datetime('now')
             WHERE id = ?`
          ).run(finalRefundAmount, ord.id);

          db.prepare(
            `INSERT INTO order_status_history (order_id, previous_status, new_status, note, changed_by)
             VALUES (?, ?, 'Refunded', ?, ?)`
          ).run(ord.id, ord.status, `Razorpay refund processed (${refundRef}).`, 'razorpay_webhook');

          writeOrderAuditLog({
            orderId: ord.id,
            orderNumber: ord.order_number,
            actorRole: 'webhook',
            action: 'refund_completed',
            details: { eventId, rzpPaymentId, refundRef, refundAmount: finalRefundAmount },
          });

          pendingNotifications.push(() =>
            notifyRefundCompleted({
              orderId: ord.id,
              refundAmount: finalRefundAmount,
              refundRef,
            })
          );
        }
      } else {
        const refundedPromptOrder = db
          .prepare('SELECT id FROM prompt_orders WHERE razorpay_payment_id = ?')
          .get(rzpPaymentId) as { id: number } | undefined;
        if (refundedPromptOrder) {
          db.prepare(
            `UPDATE prompt_orders SET payment_status = 'Refunded (Razorpay)', updated_at = datetime('now') WHERE id = ?`
          ).run(refundedPromptOrder.id);
          db.prepare('DELETE FROM prompt_library WHERE source_order_id = ?').run(refundedPromptOrder.id);
          pendingNotifications.push(() =>
            notifyPromptOrderEvent({
              promptOrderId: refundedPromptOrder.id,
              kind: 'refund_completed',
            })
          );
        }
      }
    } else if (eventType === 'refund.failed' && rzpPaymentId) {
      const paymentRow = db
        .prepare('SELECT id, order_id, amount FROM payments WHERE razorpay_payment_id = ?')
        .get(rzpPaymentId) as { id: number; order_id: number; amount: number } | undefined;
      if (paymentRow) {
        const errReason = String(
          refundEntity?.error_description ||
            refundEntity?.failure_reason ||
            paymentEntity?.error_description ||
            'Razorpay refund failed'
        );
        const refundAmtMinor = Number(refundEntity?.amount || 0);
        const refundAmt = refundAmtMinor > 0 ? refundAmtMinor / 100 : Number(paymentRow.amount || 0);
        const refundRef = refundEntity?.id ? String(refundEntity.id) : eventId;

        db.prepare(
          `UPDATE payments
           SET refund_status = 'failed',
               error_reason = ?,
               raw_payload_json = ?,
               updated_at = datetime('now')
           WHERE id = ?`
        ).run(errReason, JSON.stringify(payload), paymentRow.id);

        const ord = db
          .prepare('SELECT id, order_number, status FROM orders WHERE id = ?')
          .get(paymentRow.order_id) as { id: number; order_number: string; status: string } | undefined;

        if (ord) {
          db.prepare(
            `UPDATE orders SET payment_status = 'Refund Failed', updated_at = datetime('now') WHERE id = ?`
          ).run(ord.id);
          db.prepare(
            `INSERT INTO order_status_history (order_id, previous_status, new_status, note, changed_by)
             VALUES (?, ?, ?, ?, ?)`
          ).run(
            ord.id,
            ord.status,
            ord.status,
            `Razorpay refund failed (${refundRef}): ${errReason}`,
            'razorpay_webhook'
          );
          writeOrderAuditLog({
            orderId: ord.id,
            orderNumber: ord.order_number,
            actorRole: 'webhook',
            action: 'refund_failed',
            details: { eventId, rzpPaymentId, refundRef, reason: errReason },
          });
          pendingNotifications.push(() =>
            notifyRefundFailed({
              orderId: ord.id,
              refundAmount: refundAmt,
              reason: errReason,
              refundRef,
            })
          );
        }
      }
    }
  })();

  return {
    result: { ok: true, eventType, statusCode: 200 },
    pendingNotifications,
  };
}

export function processRazorpayWebhookEvent(params: {
  rawBody: Buffer;
  signatureHeader: string;
  eventIdHeader?: string;
}): WebhookProcessResult {
  const { result, pendingNotifications } = processRazorpayWebhookEventCore(params);
  if (pendingNotifications.length > 0) {
    void Promise.allSettled(pendingNotifications.map((fn) => fn()));
  }
  return result;
}

export async function processRazorpayWebhookEventAsync(params: {
  rawBody: Buffer;
  signatureHeader: string;
  eventIdHeader?: string;
}): Promise<WebhookProcessResult> {
  const { result, pendingNotifications } = processRazorpayWebhookEventCore(params);
  if (pendingNotifications.length > 0) {
    await Promise.allSettled(pendingNotifications.map((fn) => fn()));
  }
  return result;
}
