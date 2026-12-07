import { useEffect, useState, type FormEvent } from 'react';
import { Lock, ShieldCheck, Tag, X } from 'lucide-react';
import type { CustomerPublic } from '../CustomerAuthFields.tsx';
import { apiFetch } from '../../lib/api.ts';
import {
  previewPromptCheckout,
  startPromptRazorpayCheckout,
  type PromptCheckoutPreview,
} from '../../lib/promptRazorpay.ts';
import type { PromptOrder } from '../../shared/promptTypes.ts';

interface PromptCheckoutModalProps {
  item: {
    itemType: 'prompt' | 'combo';
    refId: number;
    title: string;
    price: number;
    subtitle?: string;
  } | null;
  customer: CustomerPublic | null;
  studioName: string;
  onCustomerChange: (cust: CustomerPublic | null) => void;
  onClose: () => void;
  onUnlocked: (order: PromptOrder) => Promise<void> | void;
}

export function PromptCheckoutModal({
  item,
  customer,
  studioName,
  onCustomerChange,
  onClose,
  onUnlocked,
}: PromptCheckoutModalProps) {
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState('');
  const [preview, setPreview] = useState<PromptCheckoutPreview | null>(null);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('register');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!item) return;
    setError(null);
    setCouponInput('');
    setAppliedCoupon('');
    previewPromptCheckout({ itemType: item.itemType, refId: item.refId })
      .then(setPreview)
      .catch(() => setPreview(null));
  }, [item]);

  if (!item) return null;

  const handleApplyCoupon = async () => {
    setError(null);
    try {
      const next = await previewPromptCheckout({
        itemType: item.itemType,
        refId: item.refId,
        couponCode: couponInput.trim(),
      });
      setPreview(next);
      if (next.couponError) {
        setError(next.couponError);
        setAppliedCoupon('');
      } else {
        setAppliedCoupon(next.appliedCouponCode || '');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify promo code.');
    }
  };

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const endpoint = authMode === 'login' ? '/api/customer/login' : '/api/customer/register';
      const res = await apiFetch<{ customer: CustomerPublic }>(endpoint, {
        method: 'POST',
        json:
          authMode === 'login'
            ? { email, password }
            : { email, fullName, phone, password },
      });
      onCustomerChange(res.customer);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  const handlePayNow = async () => {
    setError(null);
    setBusy(true);
    await startPromptRazorpayCheckout({
      itemType: item.itemType,
      refId: item.refId,
      couponCode: appliedCoupon,
      studioName,
      description: `GuruPrompt AI · ${item.title}`,
      onSuccess: async (order) => {
        setBusy(false);
        await onUnlocked(order);
        onClose();
      },
      onError: (msg) => {
        setBusy(false);
        setError(msg);
      },
      onCancel: () => {
        setBusy(false);
      },
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A0D0E]/75 p-4">
      <div className="relative w-full max-w-lg rounded-xl border border-[#D4AF37]/35 bg-white dark:bg-[#121719] p-6 shadow-2xl space-y-5 max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 pb-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8E6822] dark:text-[#D4AF37]">
              Secure Prompt Checkout
            </p>
            <h2 className="mt-1 font-display text-xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
              {item.title}
            </h2>
            {item.subtitle && (
              <p className="mt-0.5 text-xs text-[#6E685D] dark:text-[#B5AFA4]">{item.subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close checkout"
            className="rounded-lg p-1.5 text-[#4B463D] dark:text-[#B5AFA4] hover:bg-[#EFE9DA] dark:hover:bg-[#171D20] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="rounded-xl bg-[#FAF7F0] dark:bg-[#0A0D0E] p-4 space-y-2 text-xs">
          <div className="flex justify-between">
            <span className="text-[#4B463D] dark:text-[#B5AFA4]">Item Price</span>
            <span className="font-medium tabular-nums">₹{preview?.subtotal ?? item.price}</span>
          </div>
          {preview && preview.discountAmount > 0 && (
            <div className="flex justify-between text-[#8E6822] dark:text-[#DFC089]">
              <span>Promo Discount ({preview.appliedCouponCode})</span>
              <span className="tabular-nums">-₹{preview.discountAmount}</span>
            </div>
          )}
          <div className="flex justify-between pt-2 text-sm font-semibold">
            <span>Total Payable</span>
            <span className="tabular-nums text-[#8E6822] dark:text-[#D4AF37]">
              ₹{preview?.totalAmount ?? item.price} INR
            </span>
          </div>
        </div>

        <div className="flex gap-2">
          <div className="relative flex-1">
            <Tag className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#6E685D]" />
            <input
              type="text"
              value={couponInput}
              onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
              placeholder="Promo code (e.g. GURU20)"
              className="w-full rounded-md border border-[#D8CEB8] dark:border-[#242A2D] bg-white dark:bg-[#0A0D0E] pl-8 pr-3 py-2 text-xs text-[#14181A] dark:text-[#F5F0E6]"
            />
          </div>
          <button
            type="button"
            onClick={handleApplyCoupon}
            className="rounded-md border border-[#D8CEB8] dark:border-[#242A2D] px-3.5 py-2 text-xs font-medium hover:border-[#8E6822] dark:hover:border-[#D4AF37] cursor-pointer"
          >
            Apply
          </button>
        </div>

        {error && (
          <div className="rounded-md border border-red-400/60 bg-red-50 dark:bg-red-950/50 px-3.5 py-2.5 text-xs text-red-800 dark:text-red-200">
            {error}
          </div>
        )}

        {!customer ? (
          <form onSubmit={handleAuthSubmit} className="space-y-3 border-t border-[#E5DEC9] dark:border-[#242A2D] pt-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                Sign in or create account to save unlocked prompts
              </p>
              <button
                type="button"
                onClick={() => setAuthMode((m) => (m === 'login' ? 'register' : 'login'))}
                className="text-xs font-medium text-[#8E6822] dark:text-[#D4AF37] hover:underline cursor-pointer"
              >
                {authMode === 'login' ? 'Create Account' : 'Existing User Login'}
              </button>
            </div>
            {authMode === 'register' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Full Name"
                  className="rounded-md border border-[#D8CEB8] dark:border-[#242A2D] bg-white dark:bg-[#0A0D0E] px-3 py-2 text-xs"
                />
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Phone / WhatsApp (Optional)"
                  className="rounded-md border border-[#D8CEB8] dark:border-[#242A2D] bg-white dark:bg-[#0A0D0E] px-3 py-2 text-xs"
                />
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email address"
                className="rounded-md border border-[#D8CEB8] dark:border-[#242A2D] bg-white dark:bg-[#0A0D0E] px-3 py-2 text-xs"
              />
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password (8+ chars)"
                className="rounded-md border border-[#D8CEB8] dark:border-[#242A2D] bg-white dark:bg-[#0A0D0E] px-3 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-md bg-[#121719] dark:bg-[#D4AF37] px-4 py-2.5 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Signing In...' : authMode === 'login' ? 'Sign In & Continue to Razorpay' : 'Register & Continue to Razorpay'}
            </button>
          </form>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-md bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3.5 py-2.5 text-xs border border-[#E5DEC9] dark:border-[#242A2D]">
              <span>
                Account: <strong>{customer.email}</strong>
              </span>
              <span className="inline-flex items-center gap-1 text-[#8E6822] dark:text-[#DFC089] font-medium">
                <ShieldCheck className="h-3.5 w-3.5" />
                Verified
              </span>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={handlePayNow}
              className="gc-swipe-glow w-full inline-flex items-center justify-center gap-2 rounded-md bg-[#121719] dark:bg-[#D4AF37] px-5 py-3 text-xs font-semibold text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer disabled:opacity-50 tabular-nums"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>
                {busy
                  ? 'Connecting to Razorpay...'
                  : `Pay ₹${preview?.totalAmount ?? item.price} Securely via Razorpay`}
              </span>
            </button>
            <p className="text-[11px] text-center text-[#6E685D] dark:text-[#B5AFA4]">
              Prompts unlock inside My Library only after server HMAC signature verification.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
