import { apiFetch } from './api.ts';
import { loadRazorpayCheckoutScript } from './razorpayClient.ts';
import type { PromptOrder } from '../shared/promptTypes.ts';

export interface PromptCheckoutPreview {
  itemType: 'prompt' | 'combo';
  refId: number;
  itemTitle: string;
  subtotal: number;
  discountAmount: number;
  totalAmount: number;
  currency: string;
  appliedCouponCode: string | null;
  couponError: string | null;
}

export async function previewPromptCheckout(params: {
  itemType: 'prompt' | 'combo';
  refId: number;
  couponCode?: string;
}): Promise<PromptCheckoutPreview> {
  return apiFetch<PromptCheckoutPreview>('/api/prompts/checkout/preview', {
    method: 'POST',
    json: params,
  });
}

export async function startPromptRazorpayCheckout(params: {
  itemType: 'prompt' | 'combo';
  refId: number;
  couponCode?: string;
  studioName?: string;
  description: string;
  onSuccess: (order: PromptOrder) => Promise<void> | void;
  onError: (msg: string) => void;
  onCancel?: () => void;
}): Promise<void> {
  try {
    const session = await apiFetch<{
      keyId: string;
      mode: string;
      razorpayOrderId: string;
      amountMinor: number;
      currency: string;
      orderNumber: string;
      receiptNumber: string;
      totalAmount: number;
      customerName: string;
      customerEmail: string;
      customerPhone: string;
    }>('/api/prompts/checkout/create-order', {
      method: 'POST',
      json: {
        itemType: params.itemType,
        refId: params.refId,
        couponCode: params.couponCode || '',
      },
    });

    const rzpKey = String(session.keyId || import.meta.env.VITE_RAZORPAY_KEY_ID || '').trim();
    const rzpOrderId = String(session.razorpayOrderId || '').trim();
    if (!rzpKey || !rzpOrderId) {
      params.onError(
        'Razorpay payment gateway Key ID or Order ID is missing. Configure RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET on the server.'
      );
      return;
    }

    const loaded = await loadRazorpayCheckoutScript();
    if (!loaded || !window.Razorpay) {
      params.onError(
        'Could not load Razorpay Checkout script. Please check your internet connection.'
      );
      return;
    }

    const rzp = new window.Razorpay({
      key: rzpKey,
      amount: session.amountMinor,
      currency: session.currency || 'INR',
      name: params.studioName || 'Gurucraftpro · GuruPrompt AI',
      description: params.description,
      order_id: rzpOrderId,
      prefill: {
        name: session.customerName,
        email: session.customerEmail,
        contact: session.customerPhone,
      },
      theme: {
        color: '#121719',
      },
      modal: {
        ondismiss: () => {
          if (params.onCancel) params.onCancel();
        },
      },
      handler: async (response: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => {
        try {
          const verified = await apiFetch<{ ok: boolean; order: PromptOrder }>(
            '/api/prompts/checkout/verify',
            {
              method: 'POST',
              json: {
                orderNumber: session.orderNumber,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              },
            }
          );
          await params.onSuccess(verified.order);
        } catch (err) {
          params.onError(
            err instanceof Error ? err.message : 'Payment signature verification failed.'
          );
        }
      },
    });

    rzp.on('payment.failed', (resp: unknown) => {
      const errObj = (resp as {
        error?: { description?: string; metadata?: { order_id?: string; payment_id?: string } };
      })?.error;
      const errDesc = errObj?.description || 'Razorpay payment failed.';
      void apiFetch('/api/prompts/checkout/failed', {
        method: 'POST',
        json: {
          orderNumber: session.orderNumber,
          razorpay_order_id: errObj?.metadata?.order_id || rzpOrderId,
          razorpay_payment_id: errObj?.metadata?.payment_id || '',
          error_description: errDesc,
        },
      }).catch(() => {});
      params.onError(errDesc);
    });

    rzp.open();
  } catch (err) {
    params.onError(err instanceof Error ? err.message : 'Unable to start Razorpay checkout.');
  }
}

const GUEST_WISHLIST_KEY = 'guruprompt_guest_wishlist';

export function getGuestPromptWishlist(): number[] {
  try {
    const raw = localStorage.getItem(GUEST_WISHLIST_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((n) => Number.isInteger(n)) : [];
  } catch {
    return [];
  }
}

export function toggleGuestPromptWishlist(promptId: number): number[] {
  const current = new Set(getGuestPromptWishlist());
  if (current.has(promptId)) {
    current.delete(promptId);
  } else {
    current.add(promptId);
  }
  const next = Array.from(current);
  try {
    localStorage.setItem(GUEST_WISHLIST_KEY, JSON.stringify(next));
  } catch {
    // ignore storage limits
  }
  return next;
}
