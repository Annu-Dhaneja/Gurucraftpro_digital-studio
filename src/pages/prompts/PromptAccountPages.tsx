import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ChevronDown, Download, LogOut, ReceiptText, ShieldCheck, UserCheck } from 'lucide-react';
import type { CustomerPublic } from '../../components/CustomerAuthFields.tsx';
import { PromptSubNav } from '../../components/prompts/PromptSubNav.tsx';
import { apiFetch } from '../../lib/api.ts';
import type { PromptOrder } from '../../shared/promptTypes.ts';
import type { FaqItem } from '../../shared/types.ts';

interface CommonProps {
  currentPath: string;
  customer: CustomerPublic | null;
  onCustomerChange: (cust: CustomerPublic | null) => void;
  onNavigate: (path: string) => void;
}

export function PromptLoginPage({
  currentPath,
  customer,
  onCustomerChange,
  onNavigate,
}: CommonProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const endpoint = mode === 'login' ? '/api/customer/login' : '/api/customer/register';
      const res = await apiFetch<{ customer: CustomerPublic }>(endpoint, {
        method: 'POST',
        json: mode === 'login' ? { email, password } : { email, fullName, phone, password },
      });
      onCustomerChange(res.customer);
      onNavigate('/prompts/library');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to authenticate.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PromptSubNav
        currentPath={currentPath}
        onNavigate={onNavigate}
        isSignedIn={Boolean(customer)}
      />
      <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-12">
        <div className="mx-auto max-w-md rounded-xl bg-white/95 dark:bg-[#121719] p-7 space-y-5 shadow-[0_12px_34px_rgba(20,24,26,0.08)] dark:shadow-[0_18px_45px_rgba(0,0,0,0.45)]">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#8E6822] dark:text-[#D4AF37]">
              Creator Vault Access
            </p>
            <h1 className="mt-1 font-display text-3xl font-semibold">
              {mode === 'login' ? 'Sign In' : 'Create Free Account'}
            </h1>
          </div>

          <div className="flex rounded-lg bg-[#FAF7F0] dark:bg-[#0A0D0E] p-1 text-xs">
            <button
              type="button"
              onClick={() => setMode('login')}
              className={`flex-1 rounded-md py-1.5 font-medium cursor-pointer transition-colors ${
                mode === 'login' ? 'bg-[#121719] text-[#F5F0E6] dark:bg-[#D4AF37] dark:text-[#0A0D0E]' : ''
              }`}
            >
              Login
            </button>
            <button
              type="button"
              onClick={() => setMode('register')}
              className={`flex-1 rounded-md py-1.5 font-medium cursor-pointer transition-colors ${
                mode === 'register' ? 'bg-[#121719] text-[#F5F0E6] dark:bg-[#D4AF37] dark:text-[#0A0D0E]' : ''
              }`}
            >
              Register
            </button>
          </div>

          {error && (
            <div className="rounded-md bg-red-50 dark:bg-red-950/50 px-3.5 py-2.5 text-xs text-red-800 dark:text-red-200">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === 'register' && (
              <>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Full Name"
                  className="w-full rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2.5 text-xs"
                />
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Phone / WhatsApp (Optional)"
                  className="w-full rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2.5 text-xs"
                />
              </>
            )}
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email address"
              className="w-full rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2.5 text-xs"
            />
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (8+ characters)"
              className="w-full rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2.5 text-xs"
            />
            <button
              type="submit"
              disabled={busy}
              className="gc-swipe-glow w-full rounded-md bg-[#121719] dark:bg-[#D4AF37] px-4 py-2.5 text-xs font-semibold text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Please wait...' : mode === 'login' ? 'Sign In to GuruPrompt AI' : 'Register & Open Library'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

export function PromptOrdersPage({
  currentPath,
  customer,
  onNavigate,
}: Omit<CommonProps, 'onCustomerChange'>) {
  const [orders, setOrders] = useState<PromptOrder[]>([]);
  const [loading, setLoading] = useState(true);

  const loadOrders = useCallback(async () => {
    if (!customer) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch<{ orders: PromptOrder[] }>('/api/prompts/me/orders');
      setOrders(res.orders || []);
    } catch {
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }, [customer]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const downloadTextReceipt = (ord: PromptOrder) => {
    const lines = [
      `GURUCRAFTPRO · GURUPROMPT AI RECEIPT`,
      `Receipt #: ${ord.receipt_number}`,
      `Order #: ${ord.order_number}`,
      `Customer: ${ord.customer_name} (${ord.customer_email})`,
      `Status: ${ord.payment_status}`,
      `Razorpay Payment ID: ${ord.razorpay_payment_id || 'Pending'}`,
      `----------------------------------------`,
      ...ord.items.map((it) => `- ${it.item_title} (${it.item_type}) : ₹${it.unit_price}`),
      `----------------------------------------`,
      `Subtotal: ₹${ord.subtotal}`,
      `Discount: -₹${ord.discount_amount}`,
      `Total Paid: ₹${ord.total_amount} ${ord.currency}`,
      `Date: ${ord.created_at}`,
    ].join('\n');
    const blob = new Blob([lines], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${ord.receipt_number}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <PromptSubNav
        currentPath={currentPath}
        onNavigate={onNavigate}
        isSignedIn={Boolean(customer)}
      />
      <section className="royal-band-charcoal">
        <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-10 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#8E6822] dark:text-[#D4AF37]">
              Verified Purchase History
            </p>
            <h1 className="mt-1 font-display text-3xl sm:text-4xl font-semibold">My Prompt Orders &amp; Receipts</h1>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/dashboard')}
            className="text-xs font-medium text-[#8E6822] dark:text-[#D4AF37] underline cursor-pointer"
          >
            View Studio Service Orders
          </button>
        </div>
      </section>

      <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-10 space-y-6">
        {!customer ? (
          <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-10 text-center space-y-3 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
            <ReceiptText className="mx-auto h-8 w-8 text-[#8E6822] dark:text-[#D4AF37]" />
            <p className="text-sm font-medium">Sign in to view your prompt orders &amp; receipts.</p>
            <button
              type="button"
              onClick={() => onNavigate('/prompts/login')}
              className="rounded-md bg-[#121719] dark:bg-[#D4AF37] px-5 py-2 text-xs font-semibold text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
            >
              Sign In
            </button>
          </div>
        ) : loading ? (
          <div className="py-12 text-sm text-[#4B463D] dark:text-[#B5AFA4]">Loading orders...</div>
        ) : orders.length === 0 ? (
          <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-10 text-center space-y-3 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
            <p className="text-sm">You have no prompt orders yet.</p>
            <button
              type="button"
              onClick={() => onNavigate('/prompts/combos')}
              className="rounded-md bg-[#121719] dark:bg-[#D4AF37] px-4 py-2 text-xs font-semibold text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
            >
              Explore ₹99 Combos
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {orders.map((ord) => (
              <div
                key={ord.id}
                className="rounded-xl bg-white/95 dark:bg-[#121719] p-5 sm:p-6 space-y-3 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[#FAF7F0] dark:bg-[#0A0D0E] px-4 py-3">
                  <div>
                    <p className="text-xs font-mono font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                      {ord.order_number} · Receipt {ord.receipt_number}
                    </p>
                    <p className="text-[11px] text-[#6E685D] dark:text-[#B5AFA4]">
                      {ord.payment_status} · {ord.created_at}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-display text-xl font-semibold tabular-nums">
                      ₹{ord.total_amount}
                    </span>
                    <button
                      type="button"
                      onClick={() => downloadTextReceipt(ord)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#D8CEB8]/80 dark:border-[#D4AF37]/25 px-3 py-1.5 text-xs font-medium cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Receipt</span>
                    </button>
                  </div>
                </div>
                <ul className="space-y-1 text-xs px-1">
                  {ord.items.map((it) => (
                    <li key={it.id} className="flex justify-between">
                      <span>
                        {it.item_title} ({it.item_type})
                      </span>
                      <span className="tabular-nums">₹{it.unit_price}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function PromptProfilePage({
  currentPath,
  customer,
  onCustomerChange,
  onNavigate,
}: CommonProps) {
  const [fullName, setFullName] = useState(customer?.full_name || '');
  const [phone, setPhone] = useState(customer?.phone || '');
  const [companyOrPenName, setCompanyOrPenName] = useState(customer?.company_or_pen_name || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (customer) {
      setFullName(customer.full_name);
      setPhone(customer.phone || '');
      setCompanyOrPenName(customer.company_or_pen_name || '');
    }
  }, [customer]);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setStatus(null);
    setBusy(true);
    try {
      const res = await apiFetch<{ customer: CustomerPublic }>('/api/prompts/me/profile', {
        method: 'PUT',
        json: {
          full_name: fullName,
          phone,
          company_or_pen_name: companyOrPenName,
          current_password: currentPassword || undefined,
          new_password: newPassword || undefined,
        },
      });
      onCustomerChange(res.customer);
      setCurrentPassword('');
      setNewPassword('');
      setStatus({ type: 'ok', text: 'Profile updated successfully.' });
    } catch (err) {
      setStatus({ type: 'err', text: err instanceof Error ? err.message : 'Update failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    await apiFetch('/api/customer/logout', { method: 'POST' });
    onCustomerChange(null);
    onNavigate('/prompts');
  };

  return (
    <div>
      <PromptSubNav
        currentPath={currentPath}
        onNavigate={onNavigate}
        isSignedIn={Boolean(customer)}
      />
      <section className="royal-band-charcoal">
        <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-10 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#8E6822] dark:text-[#D4AF37]">
              Creator Identity
            </p>
            <h1 className="mt-1 font-display text-3xl sm:text-4xl font-semibold">User Profile</h1>
          </div>
          {customer && (
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#D8CEB8]/80 dark:border-[#D4AF37]/25 px-3 py-1.5 text-xs font-medium cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign Out</span>
            </button>
          )}
        </div>
      </section>

      <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-10">
        {!customer ? (
          <div className="mx-auto max-w-xl rounded-xl bg-white/95 dark:bg-[#121719] p-8 text-center space-y-3 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
            <UserCheck className="mx-auto h-8 w-8 text-[#8E6822] dark:text-[#D4AF37]" />
            <p className="text-sm">Sign in to manage your profile and password.</p>
            <button
              type="button"
              onClick={() => onNavigate('/prompts/login')}
              className="rounded-md bg-[#121719] dark:bg-[#D4AF37] px-4 py-2 text-xs font-semibold text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
            >
              Go to Login / Register
            </button>
          </div>
        ) : (
          <form
            onSubmit={handleSaveProfile}
            className="mx-auto max-w-3xl rounded-xl bg-white/95 dark:bg-[#121719] p-6 sm:p-7 space-y-4 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]"
          >
            <div className="flex items-center justify-between rounded-lg bg-[#FAF7F0] dark:bg-[#0A0D0E] px-4 py-3 text-xs">
              <span>Email: {customer.email}</span>
              <span className="inline-flex items-center gap-1 text-[#8E6822] dark:text-[#DFC089] font-medium">
                <ShieldCheck className="h-3.5 w-3.5" />
                Active Account
              </span>
            </div>

            {status && (
              <div
                className={`rounded-md px-3.5 py-2.5 text-xs ${
                  status.type === 'ok'
                    ? 'bg-[#EFE9DA] dark:bg-[#0F1315] text-[#8E6822] dark:text-[#DFC089]'
                    : 'bg-red-50 dark:bg-red-950/50 text-red-800 dark:text-red-200'
                }`}
              >
                {status.text}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Phone / WhatsApp</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Brand / Studio / Pen Name</label>
              <input
                type="text"
                value={companyOrPenName}
                onChange={(e) => setCompanyOrPenName(e.target.value)}
                className="w-full rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
              />
            </div>

            <div className="rounded-lg bg-[#FAF7F0]/70 dark:bg-[#0A0D0E]/70 p-4 space-y-3">
              <p className="text-xs font-semibold">Change Password (Optional)</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Current Password"
                  className="w-full rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-white dark:bg-[#121719] px-3 py-2 text-xs"
                />
                <input
                  type="password"
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New Password (8+ chars)"
                  className="w-full rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-white dark:bg-[#121719] px-3 py-2 text-xs"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="gc-swipe-glow rounded-md bg-[#121719] dark:bg-[#D4AF37] px-5 py-2.5 text-xs font-semibold text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Saving...' : 'Save Profile Changes'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export function PromptFaqPage({
  currentPath,
  customer,
  onNavigate,
}: Omit<CommonProps, 'onCustomerChange'>) {
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [openId, setOpenId] = useState<number | null>(null);

  useEffect(() => {
    apiFetch<{ faqs: FaqItem[] }>('/api/prompts/faqs')
      .then((res) => {
        setFaqs(res.faqs || []);
        if (res.faqs?.[0]) setOpenId(res.faqs[0].id);
      })
      .catch(() => setFaqs([]));
  }, []);

  return (
    <div>
      <PromptSubNav
        currentPath={currentPath}
        onNavigate={onNavigate}
        isSignedIn={Boolean(customer)}
      />
      <section className="royal-band-charcoal">
        <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-10">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#8E6822] dark:text-[#D4AF37]">
            Knowledge &amp; Licensing
          </p>
          <h1 className="mt-1 font-display text-3xl sm:text-4xl font-semibold">
            GuruPrompt AI &amp; Studio FAQ
          </h1>
        </div>
      </section>

      <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-10">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          {faqs.map((faq) => {
            const isOpen = openId === faq.id;
            return (
              <div
                key={faq.id}
                className="rounded-xl bg-white/95 dark:bg-[#121719] overflow-hidden shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]"
              >
                <button
                  type="button"
                  onClick={() => setOpenId(isOpen ? null : faq.id)}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left cursor-pointer"
                >
                  <div>
                    <p className="text-[11px] font-medium text-[#8E6822] dark:text-[#D4AF37]">
                      {faq.category}
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                      {faq.question}
                    </p>
                  </div>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                  />
                </button>
                {isOpen && (
                  <div className="bg-[#FAF7F0]/70 dark:bg-[#0A0D0E]/70 px-5 py-4 text-xs leading-relaxed text-[#4B463D] dark:text-[#B5AFA4]">
                    {faq.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
