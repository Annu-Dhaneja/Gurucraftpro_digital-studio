import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Banknote, CheckCircle2, CreditCard, ShieldCheck, Truck } from 'lucide-react';
import { CustomerAuthFields, type CustomerPublic } from '../components/CustomerAuthFields.tsx';
import { apiFetch } from '../lib/api.ts';
import { useCartWishlist } from '../lib/cartContext.tsx';
import { startRazorpayOrderCheckout } from '../lib/razorpayClient.ts';
import { formatCurrency } from '../shared/pricing.ts';
import type { Order, RazorpayConfigPublic } from '../shared/types.ts';

interface CheckoutPageProps {
  customer: CustomerPublic | null;
  studioName: string;
  onCustomerChange: (customer: CustomerPublic) => void;
  onNavigate: (path: string) => void;
}

export function CheckoutPage({
  customer,
  studioName,
  onCustomerChange,
  onNavigate,
}: CheckoutPageProps) {
  const { items, summary, couponCode, applyCoupon, refreshCartAndWishlist } = useCartWishlist();

  const [regState, setRegState] = useState({
    fullName: '',
    email: '',
    phone: '',
    companyOrPenName: '',
    password: '',
  });
  const [billingName, setBillingName] = useState(customer?.full_name || '');
  const [billingEmail, setBillingEmail] = useState(customer?.email || '');
  const [billingPhone, setBillingPhone] = useState(customer?.phone || '');
  const [billingAddress, setBillingAddress] = useState('');

  // Structured shipping address fields for physical & gift store products
  const [shipStreet, setShipStreet] = useState('');
  const [shipCity, setShipCity] = useState('');
  const [shipState, setShipState] = useState('');
  const [shipPincode, setShipPincode] = useState('');

  const [deliveryPreference, setDeliveryPreference] = useState('Standard');
  const [instructions, setInstructions] = useState('');
  const [promoInput, setPromoInput] = useState(couponCode);
  const [paymentMethod, setPaymentMethod] = useState<'razorpay' | 'cod'>('razorpay');
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const [paymentCfg, setPaymentCfg] = useState<
    (RazorpayConfigPublic & { codEnabled?: boolean; codMaxAmount?: number }) | null
  >(null);

  const idempotencyKeyRef = useRef<string>(
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? `chk-${crypto.randomUUID()}`
      : `chk-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  );

  useEffect(() => {
    apiFetch<RazorpayConfigPublic & { codEnabled?: boolean; codMaxAmount?: number }>(
      '/api/payments/config'
    )
      .then((cfg) => setPaymentCfg(cfg))
      .catch(() => setPaymentCfg(null));
  }, []);

  useEffect(() => {
    if (customer) {
      setBillingName((prev) => prev || customer.full_name);
      setBillingEmail((prev) => prev || customer.email);
      setBillingPhone((prev) => prev || customer.phone || '');
    }
  }, [customer]);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [placedOrder, setPlacedOrder] = useState<Order | null>(null);
  const [razorpayConfigured, setRazorpayConfigured] = useState(false);
  const [paymentMessage, setPaymentMessage] = useState<string | null>(null);

  const hasPhysical = items.some((i) => i.itemType === 'custom_product');
  const codEnabled = Boolean(paymentCfg?.codEnabled ?? true);
  const codMaxAmount = Number(paymentCfg?.codMaxAmount ?? 5000);
  const codEligible = hasPhysical && codEnabled && summary.totalAmount <= codMaxAmount;

  useEffect(() => {
    if (!codEligible && paymentMethod === 'cod') {
      setPaymentMethod('razorpay');
    }
  }, [codEligible, paymentMethod]);

  const handleCheckout = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    if (!acceptedTerms) {
      setError('Please accept Studio Terms & Cancellation Policy before submitting.');
      return;
    }

    const assembledShipping = hasPhysical
      ? [
          billingName.trim() || regState.fullName.trim() || customer?.full_name || '',
          shipStreet.trim(),
          [shipCity.trim(), shipState.trim(), shipPincode.trim()].filter(Boolean).join(', '),
          billingPhone.trim() || regState.phone.trim() || customer?.phone || '',
        ]
          .filter(Boolean)
          .join(' · ')
      : '';

    if (hasPhysical && (!shipStreet.trim() || !shipCity.trim() || !shipPincode.trim())) {
      setError('Please complete your Street Address, City, and Pincode for delivery.');
      return;
    }

    setBusy(true);
    try {
      let activeCustomer = customer;
      if (!activeCustomer) {
        if (!regState.fullName.trim() || !regState.email.trim() || regState.password.length < 8) {
          throw new Error(
            'Sign in or complete your name, email, and portal password (min 8 chars) to place your order.'
          );
        }
        const regRes = await apiFetch<{ customer: CustomerPublic }>('/api/customer/register', {
          method: 'POST',
          json: regState,
        });
        activeCustomer = regRes.customer;
        onCustomerChange(activeCustomer);
        await refreshCartAndWishlist();
      }

      const finalBillingName = billingName.trim() || activeCustomer.full_name;
      const finalBillingEmail = billingEmail.trim() || activeCustomer.email;
      const finalBillingPhone = billingPhone.trim() || activeCustomer.phone;

      const res = await apiFetch<{ order: Order; razorpayConfigured: boolean }>(
        '/api/customer/cart/checkout',
        {
          method: 'POST',
          json: {
            idempotencyKey: idempotencyKeyRef.current,
            billingName: finalBillingName,
            billingEmail: finalBillingEmail,
            billingPhone: finalBillingPhone,
            billingAddress: billingAddress.trim() || assembledShipping,
            shippingAddress: assembledShipping,
            deliveryPreference,
            instructions,
            couponCode: summary.appliedCouponCode || promoInput || '',
            paymentMethod,
            acceptedTerms: true,
          },
        }
      );

      setPlacedOrder(res.order);
      setRazorpayConfigured(res.razorpayConfigured);
      await refreshCartAndWishlist();

      if (res.order.payment_method === 'cod') {
        setPaymentMessage(
          'Your Cash on Delivery order is confirmed and queued for dispatch. Pay upon delivery.'
        );
      } else if (res.razorpayConfigured && !res.order.payment_status.startsWith('Paid')) {
        await startRazorpayOrderCheckout({
          orderNumber: res.order.order_number,
          studioName,
          description: `BookCraft Studio Order ${res.order.order_number}`,
          onSuccess: async () => {
            setPaymentMessage('Payment verified and recorded. Receipt email sent.');
            const refreshed = await apiFetch<{ order: Order }>(
              `/api/customer/orders/${res.order.order_number}`
            );
            setPlacedOrder(refreshed.order);
          },
          onError: (msg) => setError(msg),
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to place checkout order.');
    } finally {
      setBusy(false);
    }
  };

  if (placedOrder) {
    const isPaid = placedOrder.payment_status.startsWith('Paid');
    const isCod =
      placedOrder.payment_method === 'cod' || placedOrder.payment_status === 'Cash on Delivery';

    return (
      <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-14 flex justify-center">
        <div className="w-full max-w-3xl rounded-xl border border-[#D4AF37]/20 bg-white/95 dark:bg-[#121719] p-8 space-y-4 shadow-[0_12px_32px_rgba(20,24,26,0.06)] dark:shadow-[0_18px_40px_rgba(0,0,0,0.45)]">
          <div className="flex items-center gap-2.5 text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-6 w-6" />
            <h1 className="font-display text-3xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
              {isCod ? 'Order Confirmed (Cash on Delivery)' : 'Order Saved in Studio Ledger'}
            </h1>
          </div>

          <p className="text-sm text-[#4B463D] dark:text-[#B5AFA4]">
            Unique Order ID:{' '}
            <span className="font-mono font-semibold text-[#14181A] dark:text-[#F5F0E6]">
              {placedOrder.order_number}
            </span>
          </p>

          <div className="rounded-lg bg-[#FAF7F0] dark:bg-[#0F1315] p-4 space-y-2 text-xs">
            <div className="flex justify-between">
              <span>Order Status</span>
              <span className="font-semibold">{placedOrder.status}</span>
            </div>
            <div className="flex justify-between">
              <span>Payment Status</span>
              <span className="font-semibold">{placedOrder.payment_status}</span>
            </div>
            {placedOrder.payment_method && (
              <div className="flex justify-between">
                <span>Payment Method</span>
                <span className="uppercase font-semibold">{placedOrder.payment_method}</span>
              </div>
            )}
            {placedOrder.transaction_id && (
              <div className="flex justify-between">
                <span>Transaction ID</span>
                <span className="font-mono font-semibold">{placedOrder.transaction_id}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span>Billing Contact</span>
              <span>
                {placedOrder.billing_name || placedOrder.customer_name} (
                {placedOrder.billing_email || placedOrder.customer_email})
              </span>
            </div>
            {placedOrder.shipping_address && (
              <div className="flex justify-between gap-4">
                <span>Delivery Address</span>
                <span className="text-right">{placedOrder.shipping_address}</span>
              </div>
            )}
            {placedOrder.discount_amount > 0 && (
              <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                <span>Discount Applied</span>
                <span className="font-mono tabular-nums">
                  -{formatCurrency(placedOrder.discount_amount, placedOrder.currency)}
                </span>
              </div>
            )}
            <div className="flex justify-between">
              <span>Tax</span>
              <span className="font-mono tabular-nums">
                {formatCurrency(placedOrder.tax_amount, placedOrder.currency)}
              </span>
            </div>
            <div className="flex justify-between pt-2 border-t border-[#E5DEC9]/50 dark:border-[#D4AF37]/15 text-sm">
              <span className="font-semibold">Total Amount</span>
              <span className="font-mono font-semibold tabular-nums">
                {formatCurrency(placedOrder.total_amount, placedOrder.currency)}
              </span>
            </div>
          </div>

          {paymentMessage && (
            <div className="rounded-md border border-emerald-400/60 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-3 text-xs text-emerald-900 dark:text-emerald-200">
              {paymentMessage}
            </div>
          )}

          {error && (
            <div className="rounded-md border border-red-400/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-800 dark:text-red-200">
              {error}
            </div>
          )}

          {!isCod && !razorpayConfigured && placedOrder.payment_status === 'Payment Not Configured' && (
            <div className="rounded-md border border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
              Online payment gateway is currently unconfigured (`Payment Not Configured`). Your
              authentic order has been recorded and our studio will confirm payment instructions
              via your dashboard.
            </div>
          )}

          <div className="pt-2 flex flex-wrap gap-3">
            {!isCod && razorpayConfigured && !isPaid && (
              <button
                type="button"
                onClick={() =>
                  startRazorpayOrderCheckout({
                    orderNumber: placedOrder.order_number,
                    studioName,
                    description: `BookCraft Studio Order ${placedOrder.order_number}`,
                    onSuccess: async () => {
                      setPaymentMessage('Payment verified and recorded.');
                      const refreshed = await apiFetch<{ order: Order }>(
                        `/api/customer/orders/${placedOrder.order_number}`
                      );
                      setPlacedOrder(refreshed.order);
                    },
                    onError: (msg) => setError(msg),
                  })
                }
                className="inline-flex items-center gap-2 rounded-md bg-[#121719] dark:bg-[#D4AF37] px-5 py-2.5 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
              >
                <CreditCard className="h-4 w-4" />
                <span>Complete Razorpay Payment</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('/dashboard')}
              className="rounded-md bg-[#121719] dark:bg-[#D4AF37] px-5 py-2.5 text-xs font-semibold text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
            >
              Track Order in Portal
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/gift-store')}
              className="rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/35 px-5 py-2.5 text-xs font-medium cursor-pointer"
            >
              Continue Shopping
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-20 text-center space-y-4">
        <h1 className="font-display text-3xl font-semibold">No Items Ready for Checkout</h1>
        <p className="text-sm text-[#4B463D] dark:text-[#B5AFA4]">
          Add gifts or studio items to your cart first before completing checkout.
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('/gift-store')}
            className="rounded-lg bg-[#121719] dark:bg-[#D4AF37] px-5 py-2.5 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
          >
            Browse Gift Store
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/products')}
            className="rounded-lg border border-[#D8CEB8] dark:border-[#D4AF37]/30 px-5 py-2.5 text-xs font-medium cursor-pointer"
          >
            Browse Custom Products
          </button>
        </div>
      </div>
    );
  }

  const inputCls =
    'mt-1 w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#0A0D0E] px-3 py-2 text-sm text-[#14181A] dark:text-[#F5F0E6] focus:border-[#D4AF37] focus:outline-none';

  return (
    <form onSubmit={handleCheckout} className="w-full">
      <section className="royal-band-charcoal">
        <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-12">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#8E6822] dark:text-[#D4AF37]">
            Unified Studio &amp; Gift Checkout
          </p>
          <h1 className="mt-1 font-display text-4xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
            Complete Your Order &amp; Delivery Details
          </h1>
        </div>
      </section>

      <section className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-10 space-y-8">
        {error && (
          <div className="rounded-lg border border-red-400/60 bg-red-50 dark:bg-red-950/50 px-4 py-3 text-xs text-red-800 dark:text-red-200">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-8 xl:gap-10 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-6">
            <CustomerAuthFields
              customer={customer}
              onAuthenticated={(c) => {
                onCustomerChange(c);
                refreshCartAndWishlist();
              }}
              inlineRegistrationState={
                customer
                  ? undefined
                  : {
                      ...regState,
                      onChange: (field, val) => setRegState((p) => ({ ...p, [field]: val })),
                    }
              }
            />

            <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-6 sm:p-7 space-y-4 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
              <h2 className="font-display text-2xl font-semibold">Contact &amp; Delivery Address</h2>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#14181A] dark:text-[#DFD9CE]">
                    Recipient / Billing Name
                  </label>
                  <input
                    type="text"
                    value={billingName}
                    onChange={(e) => setBillingName(e.target.value)}
                    placeholder={regState.fullName || 'Full legal or recipient name'}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#14181A] dark:text-[#DFD9CE]">
                    Email for Receipt &amp; Tracking
                  </label>
                  <input
                    type="email"
                    value={billingEmail}
                    onChange={(e) => setBillingEmail(e.target.value)}
                    placeholder={regState.email || 'Receipts & delivery email'}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#14181A] dark:text-[#DFD9CE]">
                    Phone / WhatsApp *
                  </label>
                  <input
                    type="tel"
                    required={hasPhysical}
                    value={billingPhone}
                    onChange={(e) => setBillingPhone(e.target.value)}
                    placeholder={regState.phone || '+91 / phone number for courier'}
                    className={inputCls}
                  />
                </div>
                {!hasPhysical && (
                  <div>
                    <label className="block text-xs font-medium text-[#14181A] dark:text-[#DFD9CE]">
                      Billing Address
                    </label>
                    <input
                      type="text"
                      value={billingAddress}
                      onChange={(e) => setBillingAddress(e.target.value)}
                      placeholder="City, State, Country, PIN/ZIP"
                      className={inputCls}
                    />
                  </div>
                )}
              </div>

              {hasPhysical && (
                <div className="space-y-4 pt-2 border-t border-[#EFE9DA]/80 dark:border-[#D4AF37]/10">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#8E6822] dark:text-[#D4AF37]">
                    <Truck className="h-4 w-4" />
                    <span>Shipping Address</span>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#14181A] dark:text-[#DFD9CE]">
                      House / Flat No., Building, Street &amp; Landmark *
                    </label>
                    <textarea
                      required
                      rows={2}
                      value={shipStreet}
                      onChange={(e) => setShipStreet(e.target.value)}
                      placeholder="e.g. 42-B, Royal Enclave, MG Road, Near Central Park"
                      className={inputCls}
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div>
                      <label className="block text-xs font-medium text-[#14181A] dark:text-[#DFD9CE]">
                        City *
                      </label>
                      <input
                        type="text"
                        required
                        value={shipCity}
                        onChange={(e) => setShipCity(e.target.value)}
                        placeholder="City"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#14181A] dark:text-[#DFD9CE]">
                        State *
                      </label>
                      <input
                        type="text"
                        required
                        value={shipState}
                        onChange={(e) => setShipState(e.target.value)}
                        placeholder="State"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#14181A] dark:text-[#DFD9CE]">
                        Pincode / ZIP *
                      </label>
                      <input
                        type="text"
                        required
                        value={shipPincode}
                        onChange={(e) => setShipPincode(e.target.value)}
                        placeholder="e.g. 110001"
                        className={`${inputCls} font-mono`}
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#14181A] dark:text-[#DFD9CE]">
                    Delivery Preference
                  </label>
                  <select
                    value={deliveryPreference}
                    onChange={(e) => setDeliveryPreference(e.target.value)}
                    className={inputCls}
                  >
                    <option value="Standard">Standard Studio &amp; Gift Dispatch</option>
                    <option value="Priority">Priority Production &amp; Dispatch</option>
                    <option value="Digital First">Digital Proof First</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#14181A] dark:text-[#DFD9CE]">
                    Promo Code (Try GIFT10)
                  </label>
                  <div className="mt-1 flex gap-2">
                    <input
                      type="text"
                      value={promoInput}
                      onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                      placeholder="Optional code"
                      className="w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#0A0D0E] px-3 py-2 text-xs uppercase focus:border-[#D4AF37] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => applyCoupon(promoInput)}
                      className="rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/35 px-3 py-2 text-xs font-medium cursor-pointer"
                    >
                      Apply
                    </button>
                  </div>
                  {summary.couponError && (
                    <p className="mt-1 text-xs text-red-600 dark:text-red-400">{summary.couponError}</p>
                  )}
                  {summary.appliedCouponCode && !summary.couponError && (
                    <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-400">
                      Applied promo code {summary.appliedCouponCode}.
                    </p>
                  )}
                </div>
              </div>

              {/* Payment Method Selection */}
              <div className="space-y-3 pt-2 border-t border-[#EFE9DA]/80 dark:border-[#D4AF37]/10">
                <p className="text-xs font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                  Select Payment Method
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('razorpay')}
                    className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                      paymentMethod === 'razorpay'
                        ? 'border-[#8E6822] dark:border-[#D4AF37] bg-[#FAF7F0] dark:bg-[#D4AF37]/10'
                        : 'border-[#D8CEB8] dark:border-[#D4AF37]/20'
                    }`}
                  >
                    <CreditCard className="h-4 w-4 text-[#8E6822] dark:text-[#D4AF37] shrink-0 mt-0.5" />
                    <div className="text-xs">
                      <p className="font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                        Pay Online (Razorpay)
                      </p>
                      <p className="mt-0.5 text-[#6E685D] dark:text-[#B5AFA4]">
                        UPI, Credit/Debit Cards, NetBanking &amp; Wallets
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={!codEligible}
                    onClick={() => codEligible && setPaymentMethod('cod')}
                    className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all ${
                      !codEligible
                        ? 'border-[#E5DEC9]/50 dark:border-[#242A2D] opacity-50 cursor-not-allowed'
                        : paymentMethod === 'cod'
                          ? 'border-[#8E6822] dark:border-[#D4AF37] bg-[#FAF7F0] dark:bg-[#D4AF37]/10 cursor-pointer'
                          : 'border-[#D8CEB8] dark:border-[#D4AF37]/20 cursor-pointer'
                    }`}
                  >
                    <Banknote className="h-4 w-4 text-[#8E6822] dark:text-[#D4AF37] shrink-0 mt-0.5" />
                    <div className="text-xs">
                      <p className="font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                        Cash on Delivery (COD)
                      </p>
                      <p className="mt-0.5 text-[#6E685D] dark:text-[#B5AFA4]">
                        {codEligible
                          ? 'Pay in cash or UPI upon delivery'
                          : !hasPhysical
                            ? 'Available for physical gift & product orders'
                            : !codEnabled
                              ? 'Currently disabled by store admin'
                              : `Available up to ${formatCurrency(codMaxAmount, summary.currency)}`}
                      </p>
                    </div>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#14181A] dark:text-[#DFD9CE]">
                  Gift Message / Additional Instructions
                </label>
                <textarea
                  rows={3}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="Optional gift card note, delivery landmark, or coordination instructions..."
                  className={inputCls}
                />
              </div>

              <label className="flex items-start gap-2.5 text-xs text-[#4B463D] dark:text-[#B5AFA4] cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(e) => setAcceptedTerms(e.target.checked)}
                  className="mt-0.5 accent-[#C89D54] dark:accent-[#D4AF37]"
                />
                <span>
                  I confirm my order specifications and accept the{' '}
                  <button
                    type="button"
                    onClick={() => onNavigate('/policies/terms')}
                    className="text-[#8E6822] dark:text-[#D4AF37] underline cursor-pointer"
                  >
                    Studio Terms &amp; Conditions
                  </button>{' '}
                  and{' '}
                  <button
                    type="button"
                    onClick={() => onNavigate('/policies/refunds')}
                    className="text-[#8E6822] dark:text-[#D4AF37] underline cursor-pointer"
                  >
                    Refund Policy
                  </button>
                  .
                </span>
              </label>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-6 sm:p-7 space-y-4 sticky top-24 shadow-[0_8px_28px_rgba(20,24,26,0.06)] dark:shadow-[0_16px_38px_rgba(0,0,0,0.4)]">
              <h2 className="font-display text-2xl font-semibold">Order Summary ({items.length})</h2>
              <div className="space-y-2.5">
                {items.map((it) => (
                  <div
                    key={String(it.id)}
                    className="rounded-lg bg-[#FAF7F0] dark:bg-[#0F1315] px-3.5 py-2.5 flex justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="font-semibold text-[#14181A] dark:text-[#F5F0E6]">{it.title}</p>
                      <p className="text-[#6E685D] dark:text-[#B5AFA4]">
                        Qty {it.quantity}
                        {it.breakdown.packageName ? ` · ${it.breakdown.packageName}` : ''}
                        {it.format ? ` · ${it.format}` : ''}
                      </p>
                      {it.customizations && (
                        <div className="space-y-0.5 text-[11px] text-[#4B463D] dark:text-[#B5AFA4]">
                          {Boolean(it.customizations.size || it.customizations.color) && (
                            <p>
                              {it.customizations.size ? `Size: ${String(it.customizations.size)}` : ''}
                              {it.customizations.size && it.customizations.color ? ' · ' : ''}
                              {it.customizations.color ? `Color: ${String(it.customizations.color)}` : ''}
                            </p>
                          )}
                          {Boolean(it.customizations.customText) && (
                            <p className="truncate">
                              Name/Text: <strong>{String(it.customizations.customText)}</strong>
                            </p>
                          )}
                          {typeof it.customizations.uploadedPhotoPreviewUrl === 'string' &&
                            it.customizations.uploadedPhotoPreviewUrl && (
                              <div className="flex items-center gap-1.5 pt-0.5">
                                <img
                                  src={it.customizations.uploadedPhotoPreviewUrl}
                                  alt="Gift photo"
                                  className="h-7 w-7 rounded object-cover border border-[#D4AF37]/40"
                                />
                                <span className="text-[#8E6822] dark:text-[#D4AF37]">
                                  Custom photo included
                                </span>
                              </div>
                            )}
                        </div>
                      )}
                    </div>
                    <span className="font-mono font-medium tabular-nums shrink-0">
                      {formatCurrency(it.breakdown.totalAmount, it.breakdown.currency)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="space-y-2 rounded-lg bg-[#FAF7F0] dark:bg-[#0F1315] p-4 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#4B463D] dark:text-[#B5AFA4]">Subtotal</span>
                  <span className="font-mono tabular-nums">
                    {formatCurrency(summary.subtotal, summary.currency)}
                  </span>
                </div>
                {summary.discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                    <span>Discounts</span>
                    <span className="font-mono tabular-nums">
                      -{formatCurrency(summary.discountAmount, summary.currency)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-[#4B463D] dark:text-[#B5AFA4]">Tax</span>
                  <span className="font-mono tabular-nums">
                    {formatCurrency(summary.taxAmount, summary.currency)}
                  </span>
                </div>
                <div className="flex justify-between pt-3 text-base font-semibold">
                  <span>Total Payable</span>
                  <span className="font-mono tabular-nums">
                    {formatCurrency(summary.totalAmount, summary.currency)}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#121719] dark:bg-[#D4AF37] px-5 py-3 text-sm font-medium text-[#F5F0E6] dark:text-[#0A0D0E] hover:bg-[#1E2528] dark:hover:bg-[#E2C05B] disabled:opacity-50 cursor-pointer"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>
                  {busy
                    ? 'Creating Order...'
                    : paymentMethod === 'cod'
                      ? 'Confirm Cash on Delivery Order'
                      : 'Place Order & Proceed to Payment'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </section>
    </form>
  );
}
