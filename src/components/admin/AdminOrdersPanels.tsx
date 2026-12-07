import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Mail,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import { formatCurrency } from '../../shared/pricing.ts';
import {
  ORDER_STATUSES,
  type Order,
  type OrderStatus,
  type OverviewTrendPoint,
  type PaymentRecord,
  type RazorpayConfigPublic,
} from '../../shared/types.ts';

interface OverviewStats {
  totalOrders: number;
  todaysOrders?: number;
  pendingOrders?: number;
  paidOrders?: number;
  processingOrders?: number;
  completedOrders?: number;
  cancelledOrders?: number;
  openOrders: number;
  quotesPending: number;
  totalRevenue: number;
  pendingPaymentsAmount?: number;
  refundsCount?: number;
  refundsAmount?: number;
  failedEmailsCount?: number;
  newInquiriesCount?: number;
  activeServices: number;
  activeProducts: number;
  customerCount: number;
}

interface AdminCustomerRow {
  id: number;
  email: string;
  full_name: string;
  phone: string;
  company_or_pen_name: string;
  order_count: number;
  total_value: number;
  created_at: string;
}

interface AdminFileRow {
  id: number;
  order_id: number | null;
  order_number: string | null;
  uploader_role: string;
  file_purpose: string;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  is_public: number;
  created_at: string;
}

interface WebhookEventRow {
  id: number;
  event_id: string;
  event_type: string;
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
  processed_at: string;
}

interface OrdersPanelsProps {
  section: string;
  stats: OverviewStats | null;
  revenueTrend?: OverviewTrendPoint[];
  orders: Order[];
  customers: AdminCustomerRow[];
  files: AdminFileRow[];
  gatewayStatus: RazorpayConfigPublic | null;
  payments: PaymentRecord[];
  webhookEvents: WebhookEventRow[];
  onNavigateSection?: (section: string) => void;
  onRefresh: () => Promise<void>;
  onError: (msg: string) => void;
  onSuccess: (msg: string) => void;
}

export function AdminOrdersPanels({
  section,
  stats,
  revenueTrend = [],
  orders,
  customers,
  files,
  gatewayStatus,
  payments,
  webhookEvents,
  onNavigateSection,
  onRefresh,
  onError,
  onSuccess,
}: OrdersPanelsProps) {
  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(orders[0]?.id || null);
  const [statusNote, setStatusNote] = useState('');
  const [adminNotes, setAdminNotes] = useState('');
  const [quoteAmount, setQuoteAmount] = useState('');
  const [quoteNotes, setQuoteNotes] = useState('');
  const [quoteValidUntil, setQuoteValidUntil] = useState('');
  const [uploadingFinal, setUploadingFinal] = useState(false);

  // Order workbench search & filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [paymentFilter, setPaymentFilter] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Order communication & action forms
  const [missingInfoMessage, setMissingInfoMessage] = useState('');
  const [requestingInfo, setRequestingInfo] = useState(false);

  const [updateSubject, setUpdateSubject] = useState('');
  const [updateMessage, setUpdateMessage] = useState('');
  const [sendingUpdate, setSendingUpdate] = useState(false);

  const [deliveryMessage, setDeliveryMessage] = useState('');
  const [markDeliveryCompleted, setMarkDeliveryCompleted] = useState(true);
  const [sendingDelivery, setSendingDelivery] = useState(false);

  const [refundReason, setRefundReason] = useState('');
  const [refundAmount, setRefundAmount] = useState('');
  const [processGatewayRefund, setProcessGatewayRefund] = useState(false);
  const [processingRefundAction, setProcessingRefundAction] = useState(false);

  const [resendingLogId, setResendingLogId] = useState<number | null>(null);

  const sectionBaseOrders = useMemo(() => {
    if (section === 'custom-orders') {
      return orders.filter((o) => o.order_type === 'custom_product');
    }
    if (section === 'cover-orders') {
      return orders.filter((o) => o.order_type !== 'custom_product');
    }
    if (section === 'quotations') {
      return orders.filter((o) => o.pricing_status !== 'Calculated' || o.quotation);
    }
    return orders;
  }, [orders, section]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sectionBaseOrders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;

      if (paymentFilter !== 'all') {
        if (paymentFilter === 'paid') {
          if (!o.payment_status.startsWith('Paid')) return false;
        } else if (paymentFilter === 'unpaid') {
          if (o.payment_status.startsWith('Paid') || o.payment_status.startsWith('Refund')) {
            return false;
          }
        } else if (paymentFilter === 'refunded') {
          if (!o.payment_status.startsWith('Refund') && o.status !== 'Refunded') return false;
        } else if (o.payment_status !== paymentFilter) {
          return false;
        }
      }

      const orderDay = (o.created_at || '').slice(0, 10);
      if (dateFrom && orderDay && orderDay < dateFrom) return false;
      if (dateTo && orderDay && orderDay > dateTo) return false;

      if (q) {
        const latestPayId = o.payments?.find((p) => p.razorpay_payment_id)?.razorpay_payment_id || '';
        const haystack = [
          o.order_number,
          o.customer_name,
          o.customer_email,
          o.billing_name || '',
          o.billing_email || '',
          o.transaction_id || '',
          latestPayId,
          o.items?.map((it) => it.item_name).join(' ') || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [sectionBaseOrders, statusFilter, paymentFilter, dateFrom, dateTo, searchQuery]);

  const activeOrder =
    filteredOrders.find((o) => o.id === selectedOrderId) || filteredOrders[0] || null;

  useEffect(() => {
    if (activeOrder) {
      setAdminNotes(activeOrder.admin_notes || '');
      setRefundAmount(String(activeOrder.total_amount || ''));
    }
  }, [activeOrder?.id]);

  const exportCsvUrl = useMemo(() => {
    const params = new URLSearchParams();
    if (section === 'custom-orders') params.set('order_type', 'custom_product');
    if (statusFilter !== 'all') params.set('status', statusFilter);
    if (paymentFilter !== 'all') params.set('payment_status', paymentFilter);
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    if (dateFrom) params.set('date_from', dateFrom);
    if (dateTo) params.set('date_to', dateTo);
    const qs = params.toString();
    return `/api/admin/orders/export.csv${qs ? `?${qs}` : ''}`;
  }, [section, statusFilter, paymentFilter, searchQuery, dateFrom, dateTo]);

  const handleUpdateOrder = async (
    orderId: number,
    patch: { status?: OrderStatus; admin_notes?: string; payment_status?: string; statusNote?: string }
  ) => {
    try {
      await apiFetch(`/api/admin/orders/${orderId}`, {
        method: 'PATCH',
        json: patch,
      });
      setStatusNote('');
      onSuccess('Order updated.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update order.');
    }
  };

  const handleUploadFinalArtwork = async (orderId: number, fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploadingFinal(true);
    try {
      const fd = new FormData();
      for (const f of Array.from(fileList)) {
        fd.append('files', f);
      }
      await apiFetch(`/api/admin/orders/${orderId}/final-files`, {
        method: 'POST',
        body: fd,
      });
      onSuccess('Final delivery file(s) uploaded privately for customer download.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploadingFinal(false);
    }
  };

  const handleRequestMissingInfo = async (e: FormEvent, orderId: number) => {
    e.preventDefault();
    if (!missingInfoMessage.trim()) return;
    setRequestingInfo(true);
    try {
      await apiFetch(`/api/admin/orders/${orderId}/request-info`, {
        method: 'POST',
        json: { message: missingInfoMessage.trim() },
      });
      setMissingInfoMessage('');
      onSuccess('Customer notified to submit missing project details.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to request customer information.');
    } finally {
      setRequestingInfo(false);
    }
  };

  const handleSendCustomerUpdate = async (e: FormEvent, orderId: number) => {
    e.preventDefault();
    if (!updateMessage.trim()) return;
    setSendingUpdate(true);
    try {
      const res = await apiFetch<{ ok: boolean; error?: string }>(
        `/api/admin/orders/${orderId}/customer-update`,
        {
          method: 'POST',
          json: {
            subject: updateSubject.trim() || undefined,
            message: updateMessage.trim(),
          },
        }
      );
      setUpdateSubject('');
      setUpdateMessage('');
      if (!res.ok && res.error) {
        onError(`Logged in history, but email failed: ${res.error}`);
      } else {
        onSuccess('Customer update email sent and logged.');
      }
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to send customer update.');
    } finally {
      setSendingUpdate(false);
    }
  };

  const handleSendDelivery = async (orderId: number) => {
    setSendingDelivery(true);
    try {
      await apiFetch(`/api/admin/orders/${orderId}/send-delivery`, {
        method: 'POST',
        json: {
          message: deliveryMessage.trim() || undefined,
          markCompleted: markDeliveryCompleted,
        },
      });
      setDeliveryMessage('');
      onSuccess('Final delivery notification sent to customer.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to send final delivery notice.');
    } finally {
      setSendingDelivery(false);
    }
  };

  const handleCancelOrRefund = async (
    orderId: number,
    action: 'cancel' | 'initiate_refund' | 'complete_refund'
  ) => {
    setProcessingRefundAction(true);
    try {
      await apiFetch(`/api/admin/orders/${orderId}/cancel-refund`, {
        method: 'POST',
        json: {
          action,
          reason: refundReason.trim(),
          refundAmount: Number(refundAmount) > 0 ? Number(refundAmount) : undefined,
          processGatewayRefund: action === 'initiate_refund' ? processGatewayRefund : false,
        },
      });
      setRefundReason('');
      onSuccess(
        action === 'cancel'
          ? 'Order cancelled and notifications triggered.'
          : action === 'initiate_refund'
            ? 'Refund initiated and logged.'
            : 'Refund marked as completed.'
      );
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to process order action.');
    } finally {
      setProcessingRefundAction(false);
    }
  };

  const handleResendEmailLog = async (logId: number) => {
    setResendingLogId(logId);
    try {
      await apiFetch(`/api/admin/email-logs/${logId}/resend`, { method: 'POST' });
      onSuccess('Email resent successfully.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to resend email.');
    } finally {
      setResendingLogId(null);
    }
  };

  const handleSendQuotation = async (e: FormEvent, orderId: number) => {
    e.preventDefault();
    try {
      await apiFetch(`/api/admin/orders/${orderId}/quotation`, {
        method: 'POST',
        json: {
          quoted_amount: Number(quoteAmount),
          notes: quoteNotes,
          valid_until: quoteValidUntil || null,
          send: true,
        },
      });
      setQuoteAmount('');
      setQuoteNotes('');
      onSuccess('Quotation sent to customer.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to issue quotation.');
    }
  };

  if (section === 'overview' && stats) {
    const failedEmailsCount = stats.failedEmailsCount || 0;
    return (
      <div className="space-y-6">
        {failedEmailsCount > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/50 bg-amber-50 dark:bg-amber-950/35 px-5 py-3.5 text-xs text-amber-950 dark:text-amber-200">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                <strong>{failedEmailsCount}</strong> email notification
                {failedEmailsCount === 1 ? '' : 's'} failed or awaited mail provider setup. Review and
                resend from Email Logs.
              </span>
            </div>
            {onNavigateSection && (
              <button
                type="button"
                onClick={() => onNavigateSection('email')}
                className="rounded-md bg-amber-900 dark:bg-[#D4AF37] px-3 py-1.5 font-medium text-white dark:text-[#0A0D0E] cursor-pointer"
              >
                Review Email Queue
              </button>
            )}
          </div>
        )}

        {/* Primary 10 Order & Financial KPIs */}
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-4 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
            <p className="text-[11px] text-[#6E685D] dark:text-[#B5AFA4]">Total Orders</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">{stats.totalOrders}</p>
          </div>
          <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-4 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
            <p className="text-[11px] text-[#6E685D] dark:text-[#B5AFA4]">Today&apos;s Orders</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-[#8E6822] dark:text-[#D4AF37] tabular-nums">
              {stats.todaysOrders ?? 0}
            </p>
          </div>
          <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-4 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
            <p className="text-[11px] text-[#6E685D] dark:text-[#B5AFA4]">Pending Orders</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
              {stats.pendingOrders ?? 0}
            </p>
          </div>
          <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-4 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
            <p className="text-[11px] text-[#6E685D] dark:text-[#B5AFA4]">Paid Orders</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
              {stats.paidOrders ?? 0}
            </p>
          </div>
          <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-4 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
            <p className="text-[11px] text-[#6E685D] dark:text-[#B5AFA4]">Processing Orders</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">
              {stats.processingOrders ?? stats.openOrders}
            </p>
          </div>
          <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-4 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
            <p className="text-[11px] text-[#6E685D] dark:text-[#B5AFA4]">Completed Orders</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
              {stats.completedOrders ?? 0}
            </p>
          </div>
          <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-4 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
            <p className="text-[11px] text-[#6E685D] dark:text-[#B5AFA4]">Cancelled Orders</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-red-700 dark:text-red-300 tabular-nums">
              {stats.cancelledOrders ?? 0}
            </p>
          </div>
          <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-4 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
            <p className="text-[11px] text-[#6E685D] dark:text-[#B5AFA4]">Total Revenue (Verified)</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-[#8E6822] dark:text-[#D4AF37] tabular-nums">
              {formatCurrency(stats.totalRevenue)}
            </p>
          </div>
          <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-4 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
            <p className="text-[11px] text-[#6E685D] dark:text-[#B5AFA4]">Pending Payments</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">
              {formatCurrency(stats.pendingPaymentsAmount ?? 0)}
            </p>
          </div>
          <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-4 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
            <p className="text-[11px] text-[#6E685D] dark:text-[#B5AFA4]">
              Refunds ({stats.refundsCount ?? 0})
            </p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">
              {formatCurrency(stats.refundsAmount ?? 0)}
            </p>
          </div>
        </div>

        {(stats.newInquiriesCount ?? 0) > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#C89D54]/45 dark:border-[#D4AF37]/30 bg-white/95 dark:bg-[#121719] px-5 py-3.5 text-xs">
            <span>
              <strong className="font-mono tabular-nums text-[#8E6822] dark:text-[#D4AF37]">
                {stats.newInquiriesCount}
              </strong>{' '}
              new studio contact inquiry{stats.newInquiriesCount === 1 ? '' : 's'} awaiting response.
            </span>
            {onNavigateSection && (
              <button
                type="button"
                onClick={() => onNavigateSection('contact-map')}
                className="rounded-md bg-[#121719] dark:bg-[#D4AF37] px-3 py-1.5 font-medium text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
              >
                Review Inquiries
              </button>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
          <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-4 text-xs shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
            <span className="text-[#6E685D] dark:text-[#B5AFA4]">Quotations Pending: </span>
            <strong className="font-mono tabular-nums">{stats.quotesPending}</strong>
          </div>
          <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-4 text-xs shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
            <span className="text-[#6E685D] dark:text-[#B5AFA4]">Published Services: </span>
            <strong className="font-mono tabular-nums">{stats.activeServices}</strong>
          </div>
          <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-4 text-xs shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
            <span className="text-[#6E685D] dark:text-[#B5AFA4]">Published Products: </span>
            <strong className="font-mono tabular-nums">{stats.activeProducts}</strong>
          </div>
          <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-4 text-xs shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
            <span className="text-[#6E685D] dark:text-[#B5AFA4]">Registered Customers: </span>
            <strong className="font-mono tabular-nums">{stats.customerCount}</strong>
          </div>
        </div>

        {/* 14-Day Revenue & Order Volume Pure-SVG Dual Chart */}
        {revenueTrend.length > 0 && (() => {
          const maxRev = Math.max(100, ...revenueTrend.map((d) => d.revenue));
          const maxOrd = Math.max(1, ...revenueTrend.map((d) => d.orders));
          const total14dRev = revenueTrend.reduce((acc, d) => acc + d.revenue, 0);
          const total14dOrd = revenueTrend.reduce((acc, d) => acc + d.orders, 0);
          const w = 720;
          const h = 190;
          const padL = 12;
          const padR = 12;
          const padT = 18;
          const padB = 26;
          const plotW = w - padL - padR;
          const plotH = h - padT - padB;
          const barSlot = plotW / revenueTrend.length;
          const linePoints = revenueTrend
            .map((pt, i) => {
              const x = padL + barSlot * i + barSlot / 2;
              const y = padT + plotH - (pt.revenue / maxRev) * plotH;
              return `${x.toFixed(1)},${y.toFixed(1)}`;
            })
            .join(' ');
          const areaPoints = `${padL + barSlot / 2},${padT + plotH} ${linePoints} ${
            padL + barSlot * (revenueTrend.length - 1) + barSlot / 2
          },${padT + plotH}`;

          return (
            <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-5 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-xl font-semibold">14-Day Revenue &amp; Order Volume</h3>
                  <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">
                    Daily verified revenue line overlaid against order count bars.
                  </p>
                </div>
                <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
                  <span>
                    Orders: <strong className="text-[#14181A] dark:text-[#F5F0E6]">{total14dOrd}</strong>
                  </span>
                  <span>
                    Revenue:{' '}
                    <strong className="text-[#8E6822] dark:text-[#D4AF37]">
                      {formatCurrency(total14dRev)}
                    </strong>
                  </span>
                </div>
              </div>

              <div className="w-full overflow-x-auto">
                <svg
                  viewBox={`0 0 ${w} ${h}`}
                  role="img"
                  aria-label="14-day revenue and order volume chart"
                  className="w-full min-w-[480px] h-48"
                >
                  <defs>
                    <linearGradient id="royalGoldArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#D4AF37" stopOpacity="0.32" />
                      <stop offset="100%" stopColor="#D4AF37" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>
                  {[0.25, 0.5, 0.75, 1].map((frac) => {
                    const gy = padT + plotH * (1 - frac);
                    return (
                      <line
                        key={frac}
                        x1={padL}
                        x2={w - padR}
                        y1={gy}
                        y2={gy}
                        stroke="currentColor"
                        strokeOpacity="0.08"
                        strokeDasharray="3 3"
                      />
                    );
                  })}
                  {revenueTrend.map((pt, i) => {
                    const bw = Math.max(10, barSlot * 0.42);
                    const bx = padL + barSlot * i + (barSlot - bw) / 2;
                    const bh = Math.max(pt.orders > 0 ? 4 : 0, (pt.orders / maxOrd) * (plotH * 0.65));
                    const by = padT + plotH - bh;
                    return (
                      <g key={pt.date}>
                        <rect
                          x={bx}
                          y={by}
                          width={bw}
                          height={bh}
                          rx="3"
                          fill="#013839"
                          fillOpacity="0.65"
                        >
                          <title>{`${pt.date}: ${pt.orders} orders · ${formatCurrency(pt.revenue)}`}</title>
                        </rect>
                        {(i % 2 === 0 || i === revenueTrend.length - 1) && (
                          <text
                            x={padL + barSlot * i + barSlot / 2}
                            y={h - 6}
                            textAnchor="middle"
                            fontSize="10"
                            fill="currentColor"
                            fillOpacity="0.55"
                          >
                            {pt.date.slice(5)}
                          </text>
                        )}
                      </g>
                    );
                  })}
                  <polygon points={areaPoints} fill="url(#royalGoldArea)" />
                  <polyline
                    fill="none"
                    stroke="#D4AF37"
                    strokeWidth="2.2"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    points={linePoints}
                  />
                  {revenueTrend.map((pt, i) => {
                    const cx = padL + barSlot * i + barSlot / 2;
                    const cy = padT + plotH - (pt.revenue / maxRev) * plotH;
                    return (
                      <circle key={`dot-${pt.date}`} cx={cx} cy={cy} r="3" fill="#D4AF37">
                        <title>{`${pt.date}: ${formatCurrency(pt.revenue)} (${pt.orders} orders)`}</title>
                      </circle>
                    );
                  })}
                </svg>
              </div>
            </div>
          );
        })()}

        <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-5 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-xl font-semibold">Recent Orders</h3>
            {onNavigateSection && (
              <button
                type="button"
                onClick={() => onNavigateSection('all-orders')}
                className="text-xs font-medium text-[#8E6822] dark:text-[#D4AF37] hover:underline cursor-pointer"
              >
                Open Full Order Management →
              </button>
            )}
          </div>
          {orders.length === 0 ? (
            <p className="mt-3 text-xs text-[#6E685D] dark:text-[#B5AFA4]">
              No customer orders have been placed yet. Real orders submitted through the storefront will appear here.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E5DEC9]/60 dark:border-[#D4AF37]/10 text-[#6E685D] dark:text-[#B5AFA4]">
                  <tr>
                    <th className="py-2 pr-4 font-medium">Order ID</th>
                    <th className="py-2 pr-4 font-medium">Customer</th>
                    <th className="py-2 pr-4 font-medium">Item</th>
                    <th className="py-2 pr-4 font-medium">Order Status</th>
                    <th className="py-2 pr-4 font-medium">Payment</th>
                    <th className="py-2 text-right font-medium">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE9DA]/60 dark:divide-[#D4AF37]/10">
                  {orders.slice(0, 8).map((o) => (
                    <tr
                      key={o.id}
                      onClick={() => {
                        setSelectedOrderId(o.id);
                        onNavigateSection?.('all-orders');
                      }}
                      className="cursor-pointer hover:bg-[#FAF7F0]/60 dark:hover:bg-[#171D20]/60"
                    >
                      <td className="py-2.5 pr-4 font-mono tabular-nums text-[#8E6822] dark:text-[#D4AF37]">
                        {o.order_number}
                      </td>
                      <td className="py-2.5 pr-4">{o.customer_name}</td>
                      <td className="py-2.5 pr-4">{o.items?.[0]?.item_name || o.order_type}</td>
                      <td className="py-2.5 pr-4">{o.status}</td>
                      <td className="py-2.5 pr-4">{o.payment_status}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">
                        {o.pricing_status === 'Quote Requested'
                          ? 'Quote Pending'
                          : formatCurrency(o.total_amount, o.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (section === 'customers') {
    return (
      <div className="rounded-xl bg-white/95 dark:bg-[#121719] overflow-x-auto shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#E5DEC9]/60 dark:border-[#D4AF37]/10 bg-[#EFE9DA]/80 dark:bg-[#171D20] text-[#4B463D] dark:text-[#B5AFA4]">
            <tr>
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Email</th>
              <th className="px-4 py-3 font-medium">Phone</th>
              <th className="px-4 py-3 font-medium">Imprint / Pen Name</th>
              <th className="px-4 py-3 font-medium text-right">Orders</th>
              <th className="px-4 py-3 font-medium text-right">Total Value</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EFE9DA]/60 dark:divide-[#D4AF37]/10">
            {customers.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-[#6E685D] dark:text-[#B5AFA4]">
                  No registered customers yet.
                </td>
              </tr>
            ) : (
              customers.map((c) => (
                <tr key={c.id} className="hover:bg-[#FAF7F0]/60 dark:hover:bg-[#171D20]/60">
                  <td className="px-4 py-3 font-medium">{c.full_name}</td>
                  <td className="px-4 py-3">{c.email}</td>
                  <td className="px-4 py-3 font-mono tabular-nums">{c.phone || '—'}</td>
                  <td className="px-4 py-3">{c.company_or_pen_name || '—'}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{c.order_count}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">
                    {formatCurrency(c.total_value)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    );
  }

  if (section === 'files') {
    return (
      <div className="rounded-xl bg-white/95 dark:bg-[#121719] overflow-x-auto shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#E5DEC9]/60 dark:border-[#D4AF37]/10 bg-[#EFE9DA]/80 dark:bg-[#171D20] text-[#4B463D] dark:text-[#B5AFA4]">
            <tr>
              <th className="px-4 py-3 font-medium">File Name</th>
              <th className="px-4 py-3 font-medium">Order</th>
              <th className="px-4 py-3 font-medium">Purpose</th>
              <th className="px-4 py-3 font-medium">Visibility</th>
              <th className="px-4 py-3 font-medium text-right">Size</th>
              <th className="px-4 py-3 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EFE9DA]/60 dark:divide-[#D4AF37]/10">
            {files.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-[#6E685D] dark:text-[#B5AFA4]">
                  No uploaded files stored yet.
                </td>
              </tr>
            ) : (
              files.map((f) => (
                <tr key={f.id}>
                  <td className="px-4 py-3 font-medium">{f.original_name}</td>
                  <td className="px-4 py-3 font-mono tabular-nums">{f.order_number || '—'}</td>
                  <td className="px-4 py-3">{f.file_purpose}</td>
                  <td className="px-4 py-3">{f.is_public ? 'Public Media' : 'Private Authorized'}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">
                    {(f.size_bytes / 1024).toFixed(1)} KB
                  </td>
                  <td className="px-4 py-3 text-right space-x-3">
                    <a
                      href={f.is_public ? `/api/public-media/${f.id}` : `/api/files/${f.id}/download`}
                      className="inline-flex items-center gap-1 hover:underline"
                    >
                      <Download className="h-3.5 w-3.5" /> Download
                    </a>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/admin/files/${f.id}`, { method: 'DELETE' });
                        onSuccess('File deleted.');
                        await onRefresh();
                      }}
                      className="text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                    >
                      <Trash2 className="inline h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    );
  }

  if (section === 'payments') {
    return (
      <div className="space-y-6">
        {gatewayStatus?.configured ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-400/50 bg-emerald-50 dark:bg-emerald-950/35 px-5 py-4 text-xs text-emerald-900 dark:text-emerald-200">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                Razorpay Payment Gateway is active in <strong className="uppercase">{gatewayStatus.mode}</strong> mode. Key ID:{' '}
                <code className="font-mono">{gatewayStatus.keyId}</code>
              </span>
            </div>
            <span className="font-mono">
              Webhook Secret: {gatewayStatus.webhookConfigured ? 'Configured' : 'Not Set'}
            </span>
          </div>
        ) : (
          <div className="rounded-lg border border-amber-400/50 bg-amber-50 dark:bg-amber-950/35 p-5 text-xs text-amber-950 dark:text-amber-200 space-y-2">
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>Razorpay Gateway Not Configured Yet</span>
            </div>
            <p>
              To enable genuine online Razorpay checkout and webhook verification, add the following secrets in your server environment:
            </p>
            <p className="font-mono">
              {(gatewayStatus?.missingVariables || ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET']).join(', ')}
            </p>
          </div>
        )}

        {/* Order Settlement Management */}
        <div className="rounded-xl bg-white/95 dark:bg-[#121719] overflow-x-auto shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E5DEC9]/60 dark:border-[#D4AF37]/10 bg-[#EFE9DA]/80 dark:bg-[#171D20] text-[#4B463D] dark:text-[#B5AFA4]">
              <tr>
                <th className="px-4 py-3 font-medium">Order ID</th>
                <th className="px-4 py-3 font-medium">Customer</th>
                <th className="px-4 py-3 font-medium">Transaction ID</th>
                <th className="px-4 py-3 font-medium">Amount</th>
                <th className="px-4 py-3 font-medium">Payment Status</th>
                <th className="px-4 py-3 font-medium text-right">Manual Settlement Override</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFE9DA]/60 dark:divide-[#D4AF37]/10">
              {orders.map((o) => (
                <tr key={o.id} className="hover:bg-[#FAF7F0]/60 dark:hover:bg-[#171D20]/60">
                  <td className="px-4 py-3 font-mono tabular-nums">{o.order_number}</td>
                  <td className="px-4 py-3">{o.customer_name}</td>
                  <td className="px-4 py-3 font-mono text-[11px]">{o.transaction_id || '—'}</td>
                  <td className="px-4 py-3 font-mono tabular-nums">
                    {formatCurrency(o.total_amount, o.currency)}
                  </td>
                  <td className="px-4 py-3">{o.payment_status}</td>
                  <td className="px-4 py-3 text-right">
                    <select
                      value={o.payment_status}
                      onChange={(e) =>
                        handleUpdateOrder(o.id, { payment_status: e.target.value })
                      }
                      className="rounded border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-white dark:bg-[#0A0D0E] px-2 py-1 text-xs"
                    >
                      <option value="Payment Not Configured">Payment Not Configured</option>
                      <option value="Quotation Pending">Quotation Pending</option>
                      <option value="Awaiting Payment">Awaiting Payment</option>
                      <option value="Paid (Razorpay)">Paid (Razorpay)</option>
                      <option value="Paid (Manual/Invoice)">Paid (Manual/Invoice)</option>
                      <option value="Payment Failed">Payment Failed</option>
                      <option value="Refund Initiated">Refund Initiated</option>
                      <option value="Refunded (Razorpay)">Refunded (Razorpay)</option>
                      <option value="Refunded">Refunded</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Razorpay Transaction Ledger */}
        <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-5 space-y-3 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
          <h3 className="font-display text-xl font-semibold">Razorpay Transaction Ledger</h3>
          {payments.length === 0 ? (
            <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">
              No Razorpay payment sessions have been initiated yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E5DEC9]/60 dark:border-[#D4AF37]/10 text-[#6E685D] dark:text-[#B5AFA4]">
                  <tr>
                    <th className="py-2 pr-4 font-medium">Order</th>
                    <th className="py-2 pr-4 font-medium">Razorpay Order ID</th>
                    <th className="py-2 pr-4 font-medium">Payment ID</th>
                    <th className="py-2 pr-4 font-medium">Mode</th>
                    <th className="py-2 pr-4 font-medium">Status</th>
                    <th className="py-2 text-right font-medium">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE9DA]/60 dark:divide-[#D4AF37]/10">
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2 pr-4 font-mono">{p.order_number || p.order_id}</td>
                      <td className="py-2 pr-4 font-mono">{p.razorpay_order_id}</td>
                      <td className="py-2 pr-4 font-mono">{p.razorpay_payment_id || '—'}</td>
                      <td className="py-2 pr-4 uppercase">{p.mode}</td>
                      <td className="py-2 pr-4">{p.status}</td>
                      <td className="py-2 text-right font-mono tabular-nums">
                        {formatCurrency(p.amount, p.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Webhook Audit Trail */}
        {webhookEvents.length > 0 && (
          <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-5 space-y-3 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
            <h3 className="font-display text-xl font-semibold">Processed Webhook Events</h3>
            <div className="divide-y divide-[#EFE9DA]/60 dark:divide-[#D4AF37]/10 text-xs">
              {webhookEvents.map((ev) => (
                <div key={ev.id} className="flex flex-wrap justify-between gap-2 py-2">
                  <span className="font-mono">
                    {ev.event_type} · {ev.event_id}
                  </span>
                  <span className="font-mono text-[#6E685D] dark:text-[#B5AFA4]">
                    {ev.razorpay_payment_id || ev.razorpay_order_id} ·{' '}
                    {new Date(ev.processed_at).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // Orders & Quotations Workbench ('all-orders', 'custom-orders', 'cover-orders', 'quotations')
  const activeRazorpayPaymentId =
    activeOrder?.payments?.find((p) => p.razorpay_payment_id)?.razorpay_payment_id ||
    (activeOrder?.transaction_id?.startsWith('pay_') ? activeOrder.transaction_id : '');
  const activeFinalFiles = (activeOrder?.files || []).filter(
    (f) => f.file_purpose === 'final_artwork'
  );
  const activeReferenceFiles = (activeOrder?.files || []).filter(
    (f) => f.file_purpose !== 'final_artwork'
  );

  return (
    <div className="space-y-5">
      {/* Search, Filter & CSV Export Bar */}
      <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-4 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12 items-end">
          <div className="md:col-span-4">
            <label className="block text-[11px] font-medium text-[#6E685D] dark:text-[#B5AFA4] mb-1">
              Search Order ID, Customer, Email, Transaction ID
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#6E685D]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="BCS-2026..., name, email, pay_..."
                className="w-full rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] pl-8 pr-3 py-1.5 text-xs"
              />
            </div>
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] font-medium text-[#6E685D] dark:text-[#B5AFA4] mb-1">
              Order Status
            </label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-2.5 py-1.5 text-xs"
            >
              <option value="all">All Statuses</option>
              {ORDER_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] font-medium text-[#6E685D] dark:text-[#B5AFA4] mb-1">
              Payment Status
            </label>
            <select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value)}
              className="w-full rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-2.5 py-1.5 text-xs"
            >
              <option value="all">All Payments</option>
              <option value="paid">Paid</option>
              <option value="unpaid">Unpaid / Pending</option>
              <option value="Payment Failed">Payment Failed</option>
              <option value="refunded">Refunded</option>
            </select>
          </div>
          <div className="md:col-span-1">
            <label className="block text-[11px] font-medium text-[#6E685D] dark:text-[#B5AFA4] mb-1">
              From
            </label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-2 py-1.5 text-[11px]"
            />
          </div>
          <div className="md:col-span-1">
            <label className="block text-[11px] font-medium text-[#6E685D] dark:text-[#B5AFA4] mb-1">
              To
            </label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-2 py-1.5 text-[11px]"
            />
          </div>
          <div className="md:col-span-2 flex gap-2">
            <a
              href={exportCsvUrl}
              download="gurucraftpro-orders.csv"
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-[#121719] dark:bg-[#D4AF37] px-3 py-2 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] hover:opacity-90"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </a>
          </div>
        </div>
        <p className="mt-2 text-[11px] text-[#6E685D] dark:text-[#B5AFA4]">
          Showing <strong className="font-mono">{filteredOrders.length}</strong> of{' '}
          <strong className="font-mono">{sectionBaseOrders.length}</strong> orders
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Queue */}
        <div className="lg:col-span-4 space-y-2.5 max-h-[82vh] overflow-y-auto pr-1">
          {filteredOrders.length === 0 ? (
            <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-8 text-center text-xs text-[#6E685D] dark:text-[#B5AFA4] shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
              No matching orders found in this queue.
            </div>
          ) : (
            filteredOrders.map((o) => {
              const selected = activeOrder?.id === o.id;
              return (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => {
                    setSelectedOrderId(o.id);
                    setAdminNotes(o.admin_notes || '');
                    setRefundAmount(String(o.total_amount || ''));
                  }}
                  className={`w-full text-left rounded-xl p-4 cursor-pointer transition-colors ${
                    selected
                      ? 'bg-white dark:bg-[#121719] ring-1 ring-[#8E6822]/40 dark:ring-[#D4AF37]/50 shadow-[0_6px_22px_rgba(20,24,26,0.08)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.38)]'
                      : 'bg-[#EFE9DA]/60 dark:bg-[#0F1315] hover:bg-white dark:hover:bg-[#121719]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-semibold text-[#8E6822] dark:text-[#D4AF37] tabular-nums">
                      {o.order_number}
                    </span>
                    <span className="font-medium truncate">{o.status}</span>
                  </div>
                  <p className="mt-1 text-sm font-semibold truncate">
                    {o.items?.[0]?.item_name || o.order_type}
                  </p>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-[#6E685D] dark:text-[#B5AFA4]">
                    <span className="truncate">{o.customer_name}</span>
                    <span className="font-mono tabular-nums">
                      {o.pricing_status === 'Quote Requested'
                        ? 'Quote Requested'
                        : formatCurrency(o.total_amount, o.currency)}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[10px] text-[#6E685D] dark:text-[#B5AFA4]">
                    <span>{o.payment_status}</span>
                    <span>{new Date(o.created_at).toLocaleDateString()}</span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Right Full Order Inspector */}
        {activeOrder && (
          <div className="lg:col-span-8 rounded-xl bg-white/95 dark:bg-[#121719] p-6 space-y-6 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
            {/* Header */}
            <div className="border-b border-[#E5DEC9]/60 dark:border-[#D4AF37]/10 pb-4 flex flex-wrap justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-[#8E6822] dark:text-[#D4AF37] tabular-nums">
                    {activeOrder.order_number}
                  </span>
                  <span className="rounded bg-[#EFE9DA] dark:bg-[#1B2226] px-2 py-0.5 text-[11px] font-medium">
                    {activeOrder.status}
                  </span>
                  <span className="rounded bg-[#FAF7F0] dark:bg-[#0A0D0E] border border-[#D8CEB8]/60 dark:border-[#D4AF37]/20 px-2 py-0.5 text-[11px]">
                    {activeOrder.payment_status}
                  </span>
                </div>
                <h3 className="mt-1 font-display text-2xl font-semibold">
                  {activeOrder.items?.map((i) => i.item_name).join(' · ') || activeOrder.order_type}
                </h3>
                <p className="text-xs text-[#4B463D] dark:text-[#B5AFA4]">
                  Created {new Date(activeOrder.created_at).toLocaleString()}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">
                  {activeOrder.pricing_status}
                </p>
                <p className="font-mono text-2xl font-semibold text-[#8E6822] dark:text-[#D4AF37] tabular-nums">
                  {activeOrder.pricing_status === 'Quote Requested'
                    ? 'Unpriced'
                    : formatCurrency(activeOrder.total_amount, activeOrder.currency)}
                </p>
              </div>
            </div>

            {/* Customer, Billing & Payment Details */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xl bg-[#FAF7F0]/90 dark:bg-[#0A0D0E] p-4 text-xs space-y-1.5">
                <p className="font-semibold text-[#8E6822] dark:text-[#D4AF37]">
                  Customer & Billing Details
                </p>
                <p>
                  Customer: <strong>{activeOrder.customer_name}</strong>
                </p>
                <p>Email: {activeOrder.customer_email}</p>
                {activeOrder.customer_phone && <p>Phone: {activeOrder.customer_phone}</p>}
                {activeOrder.billing_name && activeOrder.billing_name !== activeOrder.customer_name && (
                  <p>Billing Name: {activeOrder.billing_name}</p>
                )}
                {activeOrder.billing_email && activeOrder.billing_email !== activeOrder.customer_email && (
                  <p>Billing Email: {activeOrder.billing_email}</p>
                )}
                {activeOrder.billing_phone && activeOrder.billing_phone !== activeOrder.customer_phone && (
                  <p>Billing Phone: {activeOrder.billing_phone}</p>
                )}
                {activeOrder.billing_address && (
                  <p className="text-[#4B463D] dark:text-[#B5AFA4]">
                    Billing Address: {activeOrder.billing_address}
                  </p>
                )}
                {activeOrder.shipping_address && (
                  <p className="text-[#4B463D] dark:text-[#B5AFA4]">
                    Shipping Address: {activeOrder.shipping_address}
                  </p>
                )}
                <p>Delivery Preference: {activeOrder.delivery_preference}</p>
              </div>

              <div className="rounded-xl bg-[#FAF7F0]/90 dark:bg-[#0A0D0E] p-4 text-xs space-y-1.5">
                <p className="font-semibold text-[#8E6822] dark:text-[#D4AF37]">
                  Payment & Financial Breakdown
                </p>
                <p>Payment Method: {activeOrder.payment_method || 'Standard Studio Checkout'}</p>
                <p className="font-mono">
                  Transaction ID: {activeOrder.transaction_id || activeRazorpayPaymentId || 'Pending'}
                </p>
                {activeOrder.paid_at && (
                  <p>Paid At: {new Date(activeOrder.paid_at).toLocaleString()}</p>
                )}
                <div className="pt-1 border-t border-[#E5DEC9]/60 dark:border-[#D4AF37]/10 space-y-0.5 font-mono">
                  <div className="flex justify-between">
                    <span>Subtotal</span>
                    <span>{formatCurrency(activeOrder.subtotal, activeOrder.currency)}</span>
                  </div>
                  {activeOrder.discount_amount > 0 && (
                    <div className="flex justify-between text-emerald-700 dark:text-emerald-300">
                      <span>Discount</span>
                      <span>-{formatCurrency(activeOrder.discount_amount, activeOrder.currency)}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span>Tax</span>
                    <span>{formatCurrency(activeOrder.tax_amount, activeOrder.currency)}</span>
                  </div>
                  {Number(activeOrder.refund_amount || 0) > 0 && (
                    <div className="flex justify-between text-red-700 dark:text-red-300">
                      <span>Refunded</span>
                      <span>{formatCurrency(Number(activeOrder.refund_amount), activeOrder.currency)}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Active Customer Alerts: Missing Info / Revision Request */}
            {(activeOrder.missing_info_request ||
              activeOrder.customer_submitted_info ||
              activeOrder.revision_request_note) && (
              <div className="space-y-2 rounded-xl border border-amber-400/50 bg-amber-50/70 dark:bg-amber-950/25 p-4 text-xs">
                {activeOrder.missing_info_request && (
                  <p>
                    <strong>Requested Info from Customer:</strong> {activeOrder.missing_info_request}
                  </p>
                )}
                {activeOrder.customer_submitted_info && (
                  <p className="text-emerald-900 dark:text-emerald-200">
                    <strong>Customer Submitted Info:</strong> {activeOrder.customer_submitted_info}
                  </p>
                )}
                {activeOrder.revision_request_note && (
                  <p>
                    <strong>Revision Requested ({activeOrder.revision_count || 1}):</strong>{' '}
                    {activeOrder.revision_request_note}
                  </p>
                )}
              </div>
            )}

            {/* Specifications & Brief */}
            <div className="rounded-xl bg-[#FAF7F0]/90 dark:bg-[#0A0D0E] p-4 text-xs space-y-2">
              <p className="font-semibold">Items, Specifications & Brief</p>
              {activeOrder.items?.map((it) => (
                <div
                  key={it.id}
                  className="space-y-1 border-b border-[#E5DEC9]/50 dark:border-[#D4AF37]/10 pb-2 last:border-b-0 last:pb-0 text-[#4B463D] dark:text-[#B5AFA4]"
                >
                  <p className="font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                    {it.item_name} {it.package_name ? `(${it.package_name})` : ''} · Qty {it.quantity}
                  </p>
                  {Object.entries(it.customizations || {}).map(([k, v]) => {
                    if (!v || k === 'uploadedPhotoFileId') return null;
                    if (k === 'uploadedPhotoPreviewUrl' && typeof v === 'string') {
                      return (
                        <div key={k} className="flex items-center gap-2 pt-1">
                          <img
                            src={v}
                            alt="Customer gift photo"
                            className="h-12 w-12 rounded object-cover border border-[#D4AF37]/40"
                          />
                          <a
                            href={v}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-semibold text-[#8E6822] dark:text-[#D4AF37] underline"
                          >
                            Open / Download Customer Gift Photo
                          </a>
                        </div>
                      );
                    }
                    return (
                      <p key={k}>
                        {k}: <strong className="text-[#14181A] dark:text-[#F5F0E6]">{String(v)}</strong>
                      </p>
                    );
                  })}
                </div>
              ))}
              {activeOrder.instructions && (
                <p className="pt-2 border-t border-[#E5DEC9]/60 dark:border-[#D4AF37]/10">
                  Customer Instructions: {activeOrder.instructions}
                </p>
              )}
            </div>

            {/* Update Status & Internal Notes */}
            <div className="space-y-3">
              <p className="text-xs font-semibold">Update Order Status & Admin Notes</p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <select
                  value={activeOrder.status}
                  onChange={(e) =>
                    handleUpdateOrder(activeOrder.id, {
                      status: e.target.value as OrderStatus,
                      statusNote,
                    })
                  }
                  className="rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs font-medium"
                >
                  {ORDER_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="Optional milestone note included in customer email..."
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                  className="rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
                />
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Internal admin production notes..."
                  value={adminNotes}
                  onChange={(e) => setAdminNotes(e.target.value)}
                  className="flex-1 rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  onClick={() => handleUpdateOrder(activeOrder.id, { admin_notes: adminNotes })}
                  className="rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/25 px-3.5 py-2 text-xs font-medium cursor-pointer"
                >
                  Save Note
                </button>
              </div>
            </div>

            {/* Request Missing Information + Send Customer Email Update */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <form
                onSubmit={(e) => handleRequestMissingInfo(e, activeOrder.id)}
                className="space-y-2.5 rounded-xl bg-[#FAF7F0]/90 dark:bg-[#0A0D0E] p-4"
              >
                <p className="text-xs font-semibold">Request Missing Customer Information</p>
                <textarea
                  rows={2}
                  required
                  placeholder="Specify missing manuscript files, trim size, dimensions, or details..."
                  value={missingInfoMessage}
                  onChange={(e) => setMissingInfoMessage(e.target.value)}
                  className="w-full rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-white dark:bg-[#121719] px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  disabled={requestingInfo}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#121719] dark:bg-[#D4AF37] px-3.5 py-2 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer disabled:opacity-50"
                >
                  <Mail className="h-3.5 w-3.5" />
                  <span>{requestingInfo ? 'Sending...' : 'Request Info & Notify'}</span>
                </button>
              </form>

              <form
                onSubmit={(e) => handleSendCustomerUpdate(e, activeOrder.id)}
                className="space-y-2.5 rounded-xl bg-[#FAF7F0]/90 dark:bg-[#0A0D0E] p-4"
              >
                <p className="text-xs font-semibold">Send Direct Customer Update Email</p>
                <input
                  type="text"
                  placeholder={`Subject (default: Update Regarding Order ${activeOrder.order_number})`}
                  value={updateSubject}
                  onChange={(e) => setUpdateSubject(e.target.value)}
                  className="w-full rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-white dark:bg-[#121719] px-3 py-1.5 text-xs"
                />
                <textarea
                  rows={2}
                  required
                  placeholder="Write update message for the customer..."
                  value={updateMessage}
                  onChange={(e) => setUpdateMessage(e.target.value)}
                  className="w-full rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-white dark:bg-[#121719] px-3 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  disabled={sendingUpdate}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/30 px-3.5 py-2 text-xs font-medium cursor-pointer disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{sendingUpdate ? 'Sending...' : 'Send Email Update'}</span>
                </button>
              </form>
            </div>

            {/* Issue Quotation */}
            <form
              onSubmit={(e) => handleSendQuotation(e, activeOrder.id)}
              className="space-y-3 rounded-xl bg-[#FAF7F0]/90 dark:bg-[#0A0D0E] p-4"
            >
              <p className="text-xs font-semibold">Issue / Update Studio Quotation</p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <input
                  type="number"
                  required
                  step="0.01"
                  placeholder="Quoted Amount"
                  value={quoteAmount}
                  onChange={(e) => setQuoteAmount(e.target.value)}
                  className="rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-white dark:bg-[#121719] px-3 py-2 font-mono text-xs"
                />
                <input
                  type="date"
                  value={quoteValidUntil}
                  onChange={(e) => setQuoteValidUntil(e.target.value)}
                  className="rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-white dark:bg-[#121719] px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  placeholder="Scope notes"
                  value={quoteNotes}
                  onChange={(e) => setQuoteNotes(e.target.value)}
                  className="rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-white dark:bg-[#121719] px-3 py-2 text-xs"
                />
              </div>
              <button
                type="submit"
                className="rounded-md bg-[#121719] dark:bg-[#D4AF37] px-4 py-2 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
              >
                Send Quotation to Customer
              </button>
            </form>

            {/* Final Artwork Upload & Delivery Notification */}
            <div className="space-y-3 rounded-xl bg-[#FAF7F0]/90 dark:bg-[#0A0D0E] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold">Final Deliverables & Customer Files</p>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[#121719] dark:bg-[#D4AF37] px-3.5 py-2 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E]">
                  <Upload className="h-3.5 w-3.5" />
                  <span>{uploadingFinal ? 'Uploading...' : 'Upload Final Artwork'}</span>
                  <input
                    type="file"
                    multiple
                    disabled={uploadingFinal}
                    onChange={(e) => handleUploadFinalArtwork(activeOrder.id, e.target.files)}
                    className="sr-only"
                  />
                </label>
              </div>

              {activeFinalFiles.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                    Final Delivery Files ({activeFinalFiles.length})
                  </p>
                  {activeFinalFiles.map((f) => (
                    <div
                      key={f.id}
                      className="flex items-center justify-between rounded-lg bg-white dark:bg-[#121719] px-3 py-2 text-xs"
                    >
                      <span>{f.original_name}</span>
                      <a
                        href={`/api/files/${f.id}/download`}
                        className="inline-flex items-center gap-1 text-[#8E6822] dark:text-[#D4AF37] hover:underline"
                      >
                        <Download className="h-3.5 w-3.5" /> Download
                      </a>
                    </div>
                  ))}
                  <div className="pt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
                    <input
                      type="text"
                      placeholder="Optional delivery note for customer email..."
                      value={deliveryMessage}
                      onChange={(e) => setDeliveryMessage(e.target.value)}
                      className="flex-1 rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-white dark:bg-[#121719] px-3 py-1.5 text-xs"
                    />
                    <label className="inline-flex items-center gap-1.5 text-[11px]">
                      <input
                        type="checkbox"
                        checked={markDeliveryCompleted}
                        onChange={(e) => setMarkDeliveryCompleted(e.target.checked)}
                      />
                      <span>Mark Completed</span>
                    </label>
                    <button
                      type="button"
                      disabled={sendingDelivery}
                      onClick={() => handleSendDelivery(activeOrder.id)}
                      className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3.5 py-2 text-xs font-medium text-white cursor-pointer disabled:opacity-50"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>{sendingDelivery ? 'Sending...' : 'Send Final Delivery Email'}</span>
                    </button>
                  </div>
                </div>
              )}

              {activeReferenceFiles.length > 0 && (
                <div className="space-y-1.5 pt-2">
                  <p className="text-[11px] font-medium text-[#6E685D] dark:text-[#B5AFA4]">
                    Customer Uploaded Reference / Manuscript Files ({activeReferenceFiles.length})
                  </p>
                  {activeReferenceFiles.map((f) => (
                    <div
                      key={f.id}
                      className="flex items-center justify-between rounded-lg bg-white dark:bg-[#121719] px-3 py-2 text-xs"
                    >
                      <span>{f.original_name}</span>
                      <a
                        href={`/api/files/${f.id}/download`}
                        className="inline-flex items-center gap-1 text-[#8E6822] dark:text-[#D4AF37] hover:underline"
                      >
                        <Download className="h-3.5 w-3.5" /> Download
                      </a>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Cancellation & Refund Actions */}
            <div className="space-y-3 rounded-xl border border-red-400/30 bg-red-50/40 dark:bg-red-950/15 p-4 text-xs">
              <p className="font-semibold text-red-800 dark:text-red-300">
                Order Cancellation & Refund Controls
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <input
                  type="number"
                  step="0.01"
                  placeholder="Refund Amount"
                  value={refundAmount}
                  onChange={(e) => setRefundAmount(e.target.value)}
                  className="rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-white dark:bg-[#121719] px-3 py-1.5 font-mono text-xs"
                />
                <input
                  type="text"
                  placeholder="Cancellation or refund reason..."
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  className="sm:col-span-2 rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-white dark:bg-[#121719] px-3 py-1.5 text-xs"
                />
              </div>
              {activeRazorpayPaymentId && (
                <label className="inline-flex items-center gap-2 text-[11px]">
                  <input
                    type="checkbox"
                    checked={processGatewayRefund}
                    onChange={(e) => setProcessGatewayRefund(e.target.checked)}
                  />
                  <span>
                    Process refund automatically via Razorpay API (
                    <code className="font-mono">{activeRazorpayPaymentId}</code>)
                  </span>
                </label>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={processingRefundAction}
                  onClick={() => handleCancelOrRefund(activeOrder.id, 'cancel')}
                  className="rounded-md border border-red-500/40 bg-white dark:bg-[#121719] px-3 py-1.5 font-medium text-red-700 dark:text-red-300 cursor-pointer disabled:opacity-50"
                >
                  Cancel Order
                </button>
                <button
                  type="button"
                  disabled={processingRefundAction}
                  onClick={() => handleCancelOrRefund(activeOrder.id, 'initiate_refund')}
                  className="inline-flex items-center gap-1 rounded-md bg-red-700 px-3 py-1.5 font-medium text-white cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Initiate Refund</span>
                </button>
                <button
                  type="button"
                  disabled={processingRefundAction}
                  onClick={() => handleCancelOrRefund(activeOrder.id, 'complete_refund')}
                  className="rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/25 px-3 py-1.5 font-medium cursor-pointer disabled:opacity-50"
                >
                  Mark Refund Completed
                </button>
              </div>
            </div>

            {/* Timeline & Audit History + Email Notification Logs */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="rounded-xl bg-[#FAF7F0]/90 dark:bg-[#0A0D0E] p-4 space-y-2 text-xs">
                <p className="font-semibold">Status & Audit Timeline</p>
                <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
                  {(activeOrder.history || []).map((h) => (
                    <div key={`hist-${h.id}`} className="border-l-2 border-[#D4AF37]/60 pl-2.5">
                      <p className="font-medium">
                        {h.previous_status ? `${h.previous_status} → ` : ''}
                        {h.new_status}
                      </p>
                      <p className="text-[#4B463D] dark:text-[#B5AFA4]">{h.note}</p>
                      <p className="text-[10px] text-[#6E685D] dark:text-[#B5AFA4]">
                        {h.changed_by} · {new Date(h.created_at).toLocaleString()}
                      </p>
                    </div>
                  ))}
                  {(activeOrder.auditLogs || []).map((a) => (
                    <div key={`audit-${a.id}`} className="border-l-2 border-[#D8CEB8] dark:border-[#2A3236] pl-2.5">
                      <p className="font-mono text-[11px]">{a.action}</p>
                      <p className="text-[10px] text-[#6E685D] dark:text-[#B5AFA4]">
                        {a.actor_role} ({a.actor_email}) · {new Date(a.created_at).toLocaleString()}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl bg-[#FAF7F0]/90 dark:bg-[#0A0D0E] p-4 space-y-2 text-xs">
                <p className="font-semibold">Automated Email Notifications Log</p>
                {!activeOrder.emailLogs || activeOrder.emailLogs.length === 0 ? (
                  <p className="text-[#6E685D] dark:text-[#B5AFA4]">
                    No automated emails logged for this order yet.
                  </p>
                ) : (
                  <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
                    {activeOrder.emailLogs.map((log) => (
                      <div
                        key={log.id}
                        className="rounded-lg bg-white dark:bg-[#121719] p-2.5 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-medium truncate">
                            {log.purpose} ({log.recipient_role})
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                              log.status === 'sent'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
                                : 'bg-red-100 text-red-800 dark:bg-red-950/50 dark:text-red-200'
                            }`}
                          >
                            {log.status}
                          </span>
                        </div>
                        <p className="text-[11px] truncate text-[#4B463D] dark:text-[#B5AFA4]">
                          To: {log.recipient_email}
                        </p>
                        {log.error_message && (
                          <p className="text-[10px] text-red-700 dark:text-red-300">
                            {log.error_message}
                          </p>
                        )}
                        <div className="flex items-center justify-between text-[10px] text-[#6E685D] dark:text-[#B5AFA4]">
                          <span>{new Date(log.created_at).toLocaleString()}</span>
                          {log.status !== 'sent' && (
                            <button
                              type="button"
                              disabled={resendingLogId === log.id}
                              onClick={() => handleResendEmailLog(log.id)}
                              className="inline-flex items-center gap-1 font-medium text-[#8E6822] dark:text-[#D4AF37] hover:underline cursor-pointer"
                            >
                              <RefreshCw className="h-3 w-3" />
                              <span>{resendingLogId === log.id ? 'Retrying...' : 'Resend'}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
