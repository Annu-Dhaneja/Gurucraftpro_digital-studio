import { apiFetch } from './api.ts';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, cb: (resp: unknown) => void) => void;
    };
  }
}

let scriptPromise: Promise<boolean> | null = null;

export function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<boolean>((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => {
      scriptPromise = null;
      resolve(false);
    };
    document.body.appendChild(script);
  });
  return scriptPromise;
}

export async function startRazorpayOrderCheckout(params: {
  orderNumber: string;
  studioName: string;
  description: string;
  onSuccess: () => Promise<void>;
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
      customerName: string;
      customerEmail: string;
      customerPhone: string;
    }>('/api/payments/razorpay/create-order', {
      method: 'POST',
      json: { orderNumber: params.orderNumber },
    });

    const rzpKey = String(session.keyId || import.meta.env.VITE_RAZORPAY_KEY_ID || '').trim();
    const rzpOrderId = String(session.razorpayOrderId || '').trim();
    if (!rzpKey || !rzpOrderId) {
      params.onError(
        'Razorpay payment gateway Key ID or Order ID is missing. Verify RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in server settings.'
      );
      return;
    }

    const loaded = await loadRazorpayCheckoutScript();
    if (!loaded || !window.Razorpay) {
      params.onError('Could not load Razorpay Checkout script. Please check your network connection.');
      return;
    }

    const rzp = new window.Razorpay({
      key: rzpKey,
      amount: session.amountMinor,
      currency: session.currency,
      name: params.studioName || 'BookCraft Studio',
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
          await apiFetch('/api/payments/razorpay/verify', {
            method: 'POST',
            json: {
              orderNumber: params.orderNumber,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            },
          });
          await params.onSuccess();
        } catch (verifyErr) {
          params.onError(
            verifyErr instanceof Error
              ? verifyErr.message
              : 'Payment signature verification failed.'
          );
        }
      },
    });

    rzp.on('payment.failed', (resp: unknown) => {
      const errObj = (resp as {
        error?: { description?: string; metadata?: { order_id?: string; payment_id?: string } };
      })?.error;
      const errDesc = errObj?.description || 'Razorpay payment failed.';
      void apiFetch('/api/payments/razorpay/failed', {
        method: 'POST',
        json: {
          orderNumber: params.orderNumber,
          razorpay_order_id: errObj?.metadata?.order_id || session.razorpayOrderId,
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
