import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CreditCard,
  Download,
  FileCheck2,
  LogOut,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Send,
  ShoppingBag,
  Upload,
} from 'lucide-react';
import {
  CustomerAuthFields,
  type CustomerPublic,
} from '../components/CustomerAuthFields.tsx';
import { apiFetch } from '../lib/api.ts';
import { useCartWishlist } from '../lib/cartContext.tsx';
import { startRazorpayOrderCheckout } from '../lib/razorpayClient.ts';
import { formatCurrency } from '../shared/pricing.ts';
import type { Order, RazorpayConfigPublic } from '../shared/types.ts';

interface CustomerDashboardPageProps {
  customer: CustomerPublic | null;
  studioName: string;
  onCustomerChange: (c: CustomerPublic | null) => void;
  onNavigate: (path: string) => void;
}

const CUSTOMER_STAGES = [
  'Order Placed',
  'Payment Confirmed',
  'Processing',
  'Review / Revision',
  'Completed',
  'Delivered',
] as const;

function resolveCustomerStageIndex(status: string, paymentStatus: string): number {
  if (status === 'Delivered') return 5;
  if (status === 'Completed') return 4;
  if (['Design Review', 'Revision', 'Revision Requested'].includes(status)) return 3;
  if (['Processing', 'In Progress', 'Awaiting Customer Information', 'Accepted'].includes(status)) return 2;
  if (status === 'Payment Confirmed' || paymentStatus.startsWith('Paid')) return 1;
  return 0;
}

export function CustomerDashboardPage({
  customer,
  studioName,
  onCustomerChange,
  onNavigate,
}: CustomerDashboardPageProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [razorpayConfig, setRazorpayConfig] = useState<RazorpayConfigPublic | null>(null);
  const [selectedOrderNumber, setSelectedOrderNumber] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [payingOrder, setPayingOrder] = useState<string | null>(null);
  const [reordering, setReordering] = useState(false);
  const [missingInfoText, setMissingInfoText] = useState('');
  const [submittingInfo, setSubmittingInfo] = useState(false);
  const [revisionNote, setRevisionNote] = useState('');
  const [submittingRevision, setSubmittingRevision] = useState(false);
  const { refreshCartAndWishlist, setCartOpen } = useCartWishlist();

  const loadOrders = useCallback(async () => {
    if (!customer) return;
    setLoading(true);
    setError(null);
    try {
      const [ordRes, rzpRes] = await Promise.all([
        apiFetch<{ orders: Order[] }>('/api/customer/orders'),
        apiFetch<RazorpayConfigPublic>('/api/payments/config').catch(() => null),
      ]);
      setOrders(ordRes.orders);
      setRazorpayConfig(rzpRes);
      if (ordRes.orders.length > 0) {
        const urlOrder =
          typeof window !== 'undefined'
            ? new URLSearchParams(window.location.search).get('order')
            : null;
        setSelectedOrderNumber((prev) => {
          if (prev && ordRes.orders.some((o) => o.order_number === prev)) return prev;
          if (urlOrder && ordRes.orders.some((o) => o.order_number === urlOrder)) return urlOrder;
          return ordRes.orders[0].order_number;
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load orders.');
    } finally {
      setLoading(false);
    }
  }, [customer]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const handleLogout = async () => {
    await apiFetch('/api/customer/logout', { method: 'POST' });
    onCustomerChange(null);
    setOrders([]);
  };

  const handleQuotationDecision = async (orderNumber: string, decision: 'Accepted' | 'Declined') => {
    try {
      await apiFetch(`/api/customer/orders/${orderNumber}/quotation-response`, {
        method: 'POST',
        json: { decision },
      });
      setNotice(`Quotation ${decision.toLowerCase()}.`);
      await loadOrders();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update quotation.');
    }
  };

  const handleAdditionalUpload = async (orderNumber: string, fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploading(true);
    setError(null);
    try {
      const fd = new FormData();
      for (const f of Array.from(fileList)) {
        fd.append('files', f);
      }
      await apiFetch(`/api/customer/orders/${orderNumber}/files`, {
        method: 'POST',
        body: fd,
      });
      setNotice('Reference file(s) uploaded and studio notified.');
      await loadOrders();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'File upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmitMissingInfo = async (e: FormEvent, orderNumber: string) => {
    e.preventDefault();
    if (!missingInfoText.trim()) return;
    setSubmittingInfo(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/customer/orders/${orderNumber}/submit-info`, {
        method: 'POST',
        json: { details: missingInfoText.trim() },
      });
      setMissingInfoText('');
      setNotice('Information submitted! Our studio admin has been notified.');
      await loadOrders();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit information.');
    } finally {
      setSubmittingInfo(false);
    }
  };

  const handleRequestRevision = async (e: FormEvent, orderNumber: string) => {
    e.preventDefault();
    if (!revisionNote.trim()) return;
    setSubmittingRevision(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/customer/orders/${orderNumber}/request-revision`, {
        method: 'POST',
        json: { note: revisionNote.trim() },
      });
      setRevisionNote('');
      setNotice('Revision request logged and sent to studio team.');
      await loadOrders();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit revision request.');
    } finally {
      setSubmittingRevision(false);
    }
  };

  const handlePayOrder = async (order: Order) => {
    setError(null);
    setNotice(null);
    setPayingOrder(order.order_number);
    await startRazorpayOrderCheckout({
      orderNumber: order.order_number,
      studioName,
      description: order.items?.[0]?.item_name || 'Studio Order',
      onSuccess: async () => {
        setNotice(`Payment verified and recorded for ${order.order_number}.`);
        setPayingOrder(null);
        await loadOrders();
      },
      onError: async (msg) => {
        setError(msg);
        setPayingOrder(null);
        await loadOrders();
      },
      onCancel: () => setPayingOrder(null),
    });
  };

  const handleReorder = async (orderNumber: string) => {
    setError(null);
    setNotice(null);
    setReordering(true);
    try {
      const res = await apiFetch<{ addedCount: number; skippedCount: number }>(
        `/api/customer/orders/${orderNumber}/reorder`,
        { method: 'POST' }
      );
      await refreshCartAndWishlist();
      if (res.addedCount > 0) {
        setNotice(
          `Added ${res.addedCount} item(s) from ${orderNumber} to your Studio Cart.${
            res.skippedCount > 0 ? ` (${res.skippedCount} quote-only item skipped.)` : ''
          }`
        );
        setCartOpen(true);
      } else {
        setNotice(
          'Quote-only commissions cannot be directly added to cart. Use the Inquiry desk or open the service directly.'
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reorder items.');
    } finally {
      setReordering(false);
    }
  };

  if (!customer) {
    return (
      <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-16 flex justify-center">
        <div className="w-full max-w-xl space-y-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#8E6822] dark:text-[#D4AF37]">
              Client Portal
            </p>
            <h1 className="mt-1 font-display text-4xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
              Track Your Orders &amp; Artwork
            </h1>
            <p className="mt-2 text-sm text-[#4B463D] dark:text-[#B5AFA4]">
              Sign in with the email and password you created during checkout to view private order statuses, complete online Razorpay payments, respond to quotations, and download final delivered files.
            </p>
          </div>
          <CustomerAuthFields customer={null} onAuthenticated={onCustomerChange} />
        </div>
      </div>
    );
  }

  const selectedOrder = orders.find((o) => o.order_number === selectedOrderNumber) || orders[0] || null;

  const canPaySelected =
    Boolean(selectedOrder) &&
    Boolean(razorpayConfig?.configured) &&
    (selectedOrder!.pricing_status === 'Calculated' || selectedOrder!.pricing_status === 'Quoted') &&
    selectedOrder!.total_amount > 0 &&
    !selectedOrder!.payment_status.startsWith('Paid') &&
    !['Cancelled', 'Refunded'].includes(selectedOrder!.status);

  const verifiedTransactionId =
    selectedOrder?.transaction_id ||
    selectedOrder?.payments?.find((p) => p.razorpay_payment_id)?.razorpay_payment_id ||
    '';

  const finalFiles = (selectedOrder?.files || []).filter((f) => f.file_purpose === 'final_artwork');
  const referenceFiles = (selectedOrder?.files || []).filter((f) => f.file_purpose !== 'final_artwork');
  const isSpecialTerminalState = Boolean(
    selectedOrder && ['Payment Failed', 'Cancelled', 'Refunded'].includes(selectedOrder.status)
  );
  const canSubmitInfoOrRevision = Boolean(
    selectedOrder && !['Cancelled', 'Refunded'].includes(selectedOrder.status)
  );

  return (
    <div className="w-full">
      <section className="royal-band-charcoal">
        <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-12 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#8E6822] dark:text-[#D4AF37]">
              Customer Order Portal
            </p>
            <h1 className="mt-1 font-display text-4xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
              Welcome, {customer.full_name}
            </h1>
            <p className="mt-1 text-xs text-[#4B463D] dark:text-[#B5AFA4]">{customer.email}</p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={loadOrders}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/95 dark:bg-[#171D20] px-3.5 py-2 text-xs font-medium cursor-pointer shadow-xs hover:text-[#D4AF37]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/95 dark:bg-[#171D20] px-3.5 py-2 text-xs font-medium cursor-pointer shadow-xs hover:text-[#D4AF37]"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </section>

      <section className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-10">
        {error && (
          <div className="mb-6 rounded-lg border border-red-400/60 bg-red-50 dark:bg-red-950/50 px-4 py-3 text-sm text-red-800 dark:text-red-200">
            {error}
          </div>
        )}

        {notice && (
          <div className="mb-6 rounded-lg border border-emerald-400/60 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-sm text-emerald-900 dark:text-emerald-200">
            {notice}
          </div>
        )}

        {loading && orders.length === 0 ? (
          <div className="py-12 text-sm text-[#4B463D] dark:text-[#B5AFA4]">
            Loading your orders...
          </div>
        ) : orders.length === 0 ? (
          <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-10 text-center shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
            <p className="font-display text-2xl font-semibold">No orders yet</p>
            <p className="mt-2 text-sm text-[#4B463D] dark:text-[#B5AFA4]">
              Explore our service pricing, configure a custom-made product, or personalize an invitation to start your first project.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('/services')}
                className="rounded-md bg-[#121719] dark:bg-[#D4AF37] px-4 py-2 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
              >
                Browse Services
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/invitations')}
                className="rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/35 px-4 py-2 text-xs font-medium cursor-pointer"
              >
                Invitation Studio
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/products')}
                className="rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/35 px-4 py-2 text-xs font-medium cursor-pointer"
              >
                Custom Products
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-8 xl:gap-10 lg:grid-cols-12">
            <div className="lg:col-span-4 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#6E685D] dark:text-[#B5AFA4]">
                Order History ({orders.length})
              </p>
              {orders.map((order) => {
                const active = selectedOrder?.order_number === order.order_number;
                const firstItem = order.items?.[0];
                return (
                  <button
                    key={order.id}
                    type="button"
                    onClick={() => {
                      setSelectedOrderNumber(order.order_number);
                      setError(null);
                      setNotice(null);
                    }}
                    className={`w-full text-left rounded-xl p-4 transition-all cursor-pointer ${
                      active
                        ? 'bg-white dark:bg-[#171D20] ring-1 ring-[#D4AF37]/50 shadow-[0_8px_24px_rgba(20,24,26,0.06)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.4)]'
                        : 'bg-[#FAF7F0]/90 dark:bg-[#121719] hover:bg-white dark:hover:bg-[#171D20]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-[#8E6822] dark:text-[#D4AF37] tabular-nums">
                        {order.order_number}
                      </span>
                      <span className="text-xs font-medium">{order.status}</span>
                    </div>
                    <p className="mt-1.5 text-sm font-semibold">
                      {firstItem?.item_name || order.order_type}
                    </p>
                    <div className="mt-2 flex items-center justify-between text-xs text-[#6E685D] dark:text-[#B5AFA4]">
                      <span>{new Date(order.created_at).toLocaleDateString()} · {order.payment_status}</span>
                      <span className="font-mono tabular-nums text-[#14181A] dark:text-[#F5F0E6]">
                        {order.pricing_status === 'Calculated' || order.pricing_status === 'Quoted'
                          ? formatCurrency(order.total_amount, order.currency)
                          : order.pricing_status}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {selectedOrder && (
              <div className="lg:col-span-8 rounded-xl bg-white/95 dark:bg-[#121719] p-6 sm:p-8 space-y-6 shadow-[0_8px_28px_rgba(20,24,26,0.06)] dark:shadow-[0_16px_38px_rgba(0,0,0,0.4)]">
                <div className="flex flex-col gap-3 pb-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-mono text-sm font-semibold text-[#8E6822] dark:text-[#D4AF37] tabular-nums">
                      {selectedOrder.order_number}
                    </p>
                    <h2 className="mt-1 font-display text-3xl font-semibold">
                      {selectedOrder.items?.[0]?.item_name || 'Studio Order'}
                    </h2>
                    <p className="mt-1 text-xs text-[#6E685D] dark:text-[#B5AFA4]">
                      Placed {new Date(selectedOrder.created_at).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex flex-col sm:items-end gap-2">
                    <div className="text-left sm:text-right">
                      <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">Current Status</p>
                      <p className="text-sm font-semibold">{selectedOrder.status}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={reordering}
                        onClick={() => handleReorder(selectedOrder.order_number)}
                        className="inline-flex items-center gap-1.5 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/35 px-3 py-1.5 text-xs font-medium cursor-pointer disabled:opacity-50"
                      >
                        <ShoppingBag className="h-3.5 w-3.5" />
                        <span>{reordering ? 'Adding...' : 'Reorder'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate('/contact')}
                        className="inline-flex items-center gap-1.5 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/35 px-3 py-1.5 text-xs font-medium cursor-pointer"
                      >
                        <MessageSquare className="h-3.5 w-3.5" />
                        <span>Support</span>
                      </button>
                      {canPaySelected && (
                        <button
                          type="button"
                          disabled={payingOrder === selectedOrder.order_number}
                          onClick={() => handlePayOrder(selectedOrder)}
                          className="inline-flex items-center gap-2 rounded-md bg-[#121719] dark:bg-[#D4AF37] px-4 py-2 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] hover:bg-[#1E2528] dark:hover:bg-[#E2C05B] disabled:opacity-50 cursor-pointer"
                        >
                          <CreditCard className="h-3.5 w-3.5" />
                          <span>
                            {payingOrder === selectedOrder.order_number
                              ? 'Opening Razorpay...'
                              : `Pay Now via Razorpay (${formatCurrency(selectedOrder.total_amount, selectedOrder.currency)})`}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Alert Banner for Action Required / Failed / Refunded */}
                {selectedOrder.status === 'Awaiting Customer Information' && (
                  <div className="rounded-lg border border-amber-500/50 bg-amber-50 dark:bg-amber-950/35 px-4 py-3 text-xs text-amber-950 dark:text-amber-200 flex items-start gap-2.5">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold">Additional Information Requested by Studio</p>
                      <p className="mt-1">
                        {selectedOrder.missing_info_request ||
                          'Please submit the missing project specifications below so our studio can continue.'}
                      </p>
                    </div>
                  </div>
                )}

                {isSpecialTerminalState && (
                  <div className="rounded-lg border border-red-400/50 bg-red-50 dark:bg-red-950/35 px-4 py-3 text-xs text-red-900 dark:text-red-200 flex items-start gap-2.5">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold">
                        Order Status: {selectedOrder.status} ({selectedOrder.payment_status})
                      </p>
                      {selectedOrder.refund_reason && (
                        <p className="mt-1">Note: {selectedOrder.refund_reason}</p>
                      )}
                      {selectedOrder.status === 'Refunded' && selectedOrder.refund_amount ? (
                        <p className="mt-1 font-mono">
                          Refunded Amount: {formatCurrency(selectedOrder.refund_amount, selectedOrder.currency)}
                        </p>
                      ) : null}
                    </div>
                  </div>
                )}

                {/* Clean 6-Stage Milestone Tracker */}
                <div>
                  <p className="text-xs font-semibold mb-2">Production Milestones</p>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-6">
                    {CUSTOMER_STAGES.map((stage, idx) => {
                      const currentIdx = resolveCustomerStageIndex(
                        selectedOrder.status,
                        selectedOrder.payment_status
                      );
                      const reached = !isSpecialTerminalState && idx <= currentIdx;
                      return (
                        <div
                          key={stage}
                          className={`rounded border px-2 py-2 text-center text-[11px] leading-tight ${
                            reached
                              ? 'border-[#8E6822] bg-[#121719] text-[#F5F0E6] dark:border-[#D4AF37] dark:bg-[#D4AF37] dark:text-[#0A0D0E] font-medium'
                              : 'border-[#E5DEC9] dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] text-[#6E685D] dark:text-[#B5AFA4]'
                          }`}
                        >
                          {stage}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {selectedOrder.quotation && (
                  <div className="rounded-xl bg-[#FAF7F0] dark:bg-[#0F1315] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-[#8E6822] dark:text-[#D4AF37]">
                          Studio Quotation ({selectedOrder.quotation.status})
                        </p>
                        <p className="font-mono text-xl font-semibold tabular-nums">
                          {formatCurrency(
                            selectedOrder.quotation.quoted_amount,
                            selectedOrder.quotation.currency
                          )}
                        </p>
                      </div>
                      {selectedOrder.quotation.status === 'Sent' && (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              handleQuotationDecision(selectedOrder.order_number, 'Accepted')
                            }
                            className="rounded-lg bg-[#121719] dark:bg-[#D4AF37] px-3.5 py-2 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
                          >
                            Accept Quotation
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleQuotationDecision(selectedOrder.order_number, 'Declined')
                            }
                            className="rounded-lg bg-white dark:bg-[#171D20] px-3.5 py-2 text-xs font-medium cursor-pointer"
                          >
                            Decline
                          </button>
                        </div>
                      )}
                    </div>
                    {selectedOrder.quotation.notes && (
                      <p className="text-xs text-[#4B463D] dark:text-[#B5AFA4]">
                        {selectedOrder.quotation.notes}
                      </p>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                  <div className="rounded-xl bg-[#FAF7F0] dark:bg-[#0F1315] p-5 space-y-2 text-xs">
                    <p className="font-semibold">Order Specifications &amp; Billing</p>
                    {selectedOrder.items?.map((item) => (
                      <div key={item.id} className="space-y-1 text-[#4B463D] dark:text-[#B5AFA4]">
                        <p>
                          Item: <strong className="text-[#14181A] dark:text-[#F5F0E6]">{item.item_name}</strong>
                        </p>
                        {item.package_name && <p>Package / Format: {item.package_name}</p>}
                        <p className="tabular-nums">Quantity: {item.quantity}</p>
                        {Object.entries(item.customizations || {}).map(([k, v]) => {
                          if (!v || k === 'uploadedPhotoFileId') return null;
                          if (k === 'uploadedPhotoPreviewUrl' && typeof v === 'string') {
                            return (
                              <div key={k} className="flex items-center gap-2 pt-1">
                                <img
                                  src={v}
                                  alt="Uploaded personalization"
                                  className="h-10 w-10 rounded object-cover border border-[#D4AF37]/40"
                                />
                                <a
                                  href={v}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-[#8E6822] dark:text-[#D4AF37] underline"
                                >
                                  View Uploaded Gift Photo
                                </a>
                              </div>
                            );
                          }
                          return (
                            <p key={k}>
                              {k}:{' '}
                              <span className="text-[#14181A] dark:text-[#F5F0E6]">{String(v)}</span>
                            </p>
                          );
                        })}
                      </div>
                    ))}
                    <div className="pt-2 border-t border-[#E5DEC9]/60 dark:border-[#D4AF37]/10 space-y-1 text-[#4B463D] dark:text-[#B5AFA4]">
                      <p>
                        Billing:{' '}
                        <span className="text-[#14181A] dark:text-[#F5F0E6]">
                          {selectedOrder.billing_name || selectedOrder.customer_name} (
                          {selectedOrder.billing_email || selectedOrder.customer_email})
                        </span>
                      </p>
                      {selectedOrder.billing_address && <p>Address: {selectedOrder.billing_address}</p>}
                      {selectedOrder.shipping_address && <p>Shipping: {selectedOrder.shipping_address}</p>}
                      {selectedOrder.instructions && <p>Instructions: {selectedOrder.instructions}</p>}
                      {selectedOrder.customer_submitted_info && (
                        <p>Submitted Info: {selectedOrder.customer_submitted_info}</p>
                      )}
                    </div>
                  </div>

                  <div className="rounded-xl bg-[#FAF7F0] dark:bg-[#0F1315] p-5 space-y-1.5 text-xs">
                    <p className="font-semibold">Payment &amp; Financial Summary</p>
                    <div className="flex justify-between text-[#4B463D] dark:text-[#B5AFA4]">
                      <span>Pricing Status</span>
                      <span className="text-[#14181A] dark:text-[#F5F0E6]">
                        {selectedOrder.pricing_status}
                      </span>
                    </div>
                    <div className="flex justify-between text-[#4B463D] dark:text-[#B5AFA4]">
                      <span>Payment Status</span>
                      <span className="text-[#14181A] dark:text-[#F5F0E6] font-medium">
                        {selectedOrder.payment_status}
                      </span>
                    </div>
                    {selectedOrder.payment_method && (
                      <div className="flex justify-between text-[#4B463D] dark:text-[#B5AFA4]">
                        <span>Payment Method</span>
                        <span className="uppercase text-[#14181A] dark:text-[#F5F0E6]">
                          {selectedOrder.payment_method}
                        </span>
                      </div>
                    )}
                    {verifiedTransactionId && (
                      <div className="flex justify-between gap-2 text-[#4B463D] dark:text-[#B5AFA4]">
                        <span>Transaction ID</span>
                        <span className="font-mono text-[#14181A] dark:text-[#F5F0E6] truncate">
                          {verifiedTransactionId}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between text-[#4B463D] dark:text-[#B5AFA4]">
                      <span>Subtotal</span>
                      <span className="font-mono tabular-nums">
                        {formatCurrency(selectedOrder.subtotal, selectedOrder.currency)}
                      </span>
                    </div>
                    {selectedOrder.discount_amount > 0 && (
                      <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                        <span>Discount</span>
                        <span className="font-mono tabular-nums">
                          -{formatCurrency(selectedOrder.discount_amount, selectedOrder.currency)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between text-[#4B463D] dark:text-[#B5AFA4]">
                      <span>Tax</span>
                      <span className="font-mono tabular-nums">
                        {formatCurrency(selectedOrder.tax_amount, selectedOrder.currency)}
                      </span>
                    </div>
                    <div className="flex justify-between pt-2 border-t border-[#E5DEC9]/60 dark:border-[#D4AF37]/10 text-sm font-semibold">
                      <span>Total Amount</span>
                      <span className="font-mono tabular-nums">
                        {selectedOrder.pricing_status === 'Quote Requested'
                          ? 'Quote Requested'
                          : formatCurrency(selectedOrder.total_amount, selectedOrder.currency)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Final Delivered Files (Prominent Download Box) */}
                <div className="rounded-xl border border-[#D4AF37]/30 bg-[#FAF7F0] dark:bg-[#0F1315] p-5 space-y-3">
                  <div className="flex items-center gap-2">
                    <FileCheck2 className="h-4 w-4 text-[#8E6822] dark:text-[#D4AF37]" />
                    <h3 className="text-sm font-semibold">Final Digital Deliverables</h3>
                  </div>
                  {finalFiles.length === 0 ? (
                    <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">
                      Your finished studio files will appear here for secure download once delivered.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {finalFiles.map((file) => (
                        <div
                          key={file.id}
                          className="flex items-center justify-between gap-4 rounded-lg bg-white dark:bg-[#121719] px-4 py-3 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-semibold">{file.original_name}</p>
                            <p className="text-[#6E685D] dark:text-[#B5AFA4]">
                              Final Studio Delivery · {(file.size_bytes / 1024).toFixed(1)} KB
                            </p>
                          </div>
                          <a
                            href={`/api/files/${file.id}/download`}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#121719] dark:bg-[#D4AF37] px-3.5 py-2 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] whitespace-nowrap shrink-0"
                          >
                            <Download className="h-3.5 w-3.5" />
                            <span>Download File</span>
                          </a>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Uploaded References */}
                <div className="pt-1 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-sm font-semibold">Uploaded Reference Files</h3>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/35 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-1.5 text-xs font-medium">
                      <Upload className="h-3.5 w-3.5 text-[#D4AF37]" />
                      <span>{uploading ? 'Uploading...' : 'Add Reference File'}</span>
                      <input
                        type="file"
                        multiple
                        disabled={uploading}
                        onChange={(e) =>
                          handleAdditionalUpload(selectedOrder.order_number, e.target.files)
                        }
                        className="sr-only"
                      />
                    </label>
                  </div>

                  {referenceFiles.length === 0 ? (
                    <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">
                      No reference files uploaded yet.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {referenceFiles.map((file) => (
                        <div
                          key={file.id}
                          className="flex items-center justify-between gap-4 rounded-lg bg-[#FAF7F0] dark:bg-[#0F1315] px-4 py-3 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium">{file.original_name}</p>
                            <p className="text-[#6E685D] dark:text-[#B5AFA4]">
                              Customer Reference · {(file.size_bytes / 1024).toFixed(1)} KB
                            </p>
                          </div>
                          <a
                            href={`/api/files/${file.id}/download`}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8CEB8] dark:border-[#D4AF37]/35 px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0"
                          >
                            <Download className="h-3.5 w-3.5" />
                            <span>Download</span>
                          </a>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Submit Missing Info & Request Revision Forms */}
                {canSubmitInfoOrRevision && (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2 pt-2">
                    <form
                      onSubmit={(e) => handleSubmitMissingInfo(e, selectedOrder.order_number)}
                      className="rounded-xl bg-[#FAF7F0] dark:bg-[#0F1315] p-4 space-y-2.5"
                    >
                      <p className="text-xs font-semibold">Submit Additional Information</p>
                      <textarea
                        rows={2}
                        required
                        value={missingInfoText}
                        onChange={(e) => setMissingInfoText(e.target.value)}
                        placeholder={
                          selectedOrder.missing_info_request
                            ? `Respond to: ${selectedOrder.missing_info_request}`
                            : 'Share missing copy, book title edits, or event schedule details...'
                        }
                        className="w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#0A0D0E] px-3 py-2 text-xs focus:border-[#D4AF37] focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={submittingInfo}
                        className="inline-flex items-center gap-1.5 rounded-md bg-[#121719] dark:bg-[#D4AF37] px-3.5 py-2 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] disabled:opacity-50 cursor-pointer"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>{submittingInfo ? 'Submitting...' : 'Submit Information'}</span>
                      </button>
                    </form>

                    <form
                      onSubmit={(e) => handleRequestRevision(e, selectedOrder.order_number)}
                      className="rounded-xl bg-[#FAF7F0] dark:bg-[#0F1315] p-4 space-y-2.5"
                    >
                      <p className="text-xs font-semibold">
                        Request Revision {selectedOrder.revision_count ? `(${selectedOrder.revision_count} used)` : ''}
                      </p>
                      <textarea
                        rows={2}
                        required
                        value={revisionNote}
                        onChange={(e) => setRevisionNote(e.target.value)}
                        placeholder="Describe specific typography, color, or layout adjustments..."
                        className="w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#0A0D0E] px-3 py-2 text-xs focus:border-[#D4AF37] focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={submittingRevision}
                        className="inline-flex items-center gap-1.5 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/40 px-3.5 py-2 text-xs font-medium hover:border-[#D4AF37] disabled:opacity-50 cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>{submittingRevision ? 'Logging...' : 'Request Revision'}</span>
                      </button>
                    </form>
                  </div>
                )}

                {selectedOrder.history && selectedOrder.history.length > 0 && (
                  <div className="pt-2">
                    <h3 className="text-sm font-semibold mb-3">Status History</h3>
                    <div className="space-y-2 text-xs">
                      {selectedOrder.history.map((h) => (
                        <div
                          key={h.id}
                          className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 rounded-lg bg-[#FAF7F0] dark:bg-[#0F1315] px-3.5 py-2.5"
                        >
                          <div>
                            <span className="font-semibold">{h.new_status}</span>
                            {h.note && (
                              <span className="text-[#4B463D] dark:text-[#B5AFA4]"> — {h.note}</span>
                            )}
                          </div>
                          <span className="font-mono text-[#6E685D] dark:text-[#B5AFA4] tabular-nums">
                            {new Date(h.created_at).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
