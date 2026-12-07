import { useState } from 'react';
import { apiFetch } from '../lib/api.ts';
import type { CustomerUser } from '../server/auth.ts';

export interface CustomerPublic {
  id: number;
  email: string;
  full_name: string;
  phone: string;
  company_or_pen_name: string;
}

interface CustomerAuthFieldsProps {
  customer: CustomerPublic | null;
  onAuthenticated: (customer: CustomerPublic) => void;
  inlineRegistrationState?: {
    fullName: string;
    email: string;
    phone: string;
    companyOrPenName: string;
    password: string;
    onChange: (field: string, value: string) => void;
  };
}

export function CustomerAuthFields({
  customer,
  onAuthenticated,
  inlineRegistrationState,
}: CustomerAuthFieldsProps) {
  const [mode, setMode] = useState<'register' | 'login'>(
    inlineRegistrationState ? 'register' : 'login'
  );
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPen, setRegPen] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (customer) {
    return (
      <div className="rounded-md border border-[#E5DEC9] dark:border-[#D4AF37]/25 bg-[#FAF7F0] dark:bg-[#0F1315] px-4 py-3 text-sm">
        <p className="font-medium text-[#14181A] dark:text-[#F5F0E6]">
          Ordering as {customer.full_name}
        </p>
        <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">{customer.email}</p>
      </div>
    );
  }

  const handleLogin = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await apiFetch<{ customer: CustomerPublic }>('/api/customer/login', {
        method: 'POST',
        json: { email: loginEmail, password: loginPassword },
      });
      onAuthenticated(res.customer);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleStandaloneRegister = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await apiFetch<{ customer: CustomerPublic }>('/api/customer/register', {
        method: 'POST',
        json: {
          fullName: regName,
          email: regEmail,
          phone: regPhone,
          companyOrPenName: regPen,
          password: regPassword,
        },
      });
      onAuthenticated(res.customer);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setBusy(false);
    }
  };

  const inputCls =
    'mt-1 w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#0A0D0E] px-3 py-2 text-sm text-[#14181A] dark:text-[#F5F0E6] placeholder:text-[#6E685D] dark:placeholder:text-[#B5AFA4]/50 focus:border-[#D4AF37] focus:outline-none';
  const labelCls = 'block text-xs font-medium text-[#14181A] dark:text-[#DFD9CE]';

  return (
    <div className="rounded-xl bg-[#FAF7F0] dark:bg-[#0F1315] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-2">
        <p className="text-sm font-semibold text-[#14181A] dark:text-[#F5F0E6]">
          {mode === 'login' ? 'Sign In to Customer Account' : 'Customer Details & Portal Account'}
        </p>
        <div className="flex items-center gap-1 rounded-md bg-[#EFE9DA] dark:bg-[#171D20] p-0.5 text-xs">
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`rounded px-2.5 py-1 font-medium cursor-pointer ${
              mode === 'register'
                ? 'bg-white dark:bg-[#171D20] text-[#14181A] dark:text-[#F5F0E6]'
                : 'text-[#4B463D] dark:text-[#B5AFA4]'
            }`}
          >
            New Customer
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`rounded px-2.5 py-1 font-medium cursor-pointer ${
              mode === 'login'
                ? 'bg-white dark:bg-[#171D20] text-[#14181A] dark:text-[#F5F0E6]'
                : 'text-[#4B463D] dark:text-[#B5AFA4]'
            }`}
          >
            Existing Account
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded border border-red-400/60 bg-red-50 dark:bg-red-950/50 px-3 py-2 text-xs text-red-800 dark:text-red-200">
          {error}
        </div>
      )}

      {mode === 'login' ? (
        <div className="space-y-3">
          <div>
            <label className={labelCls}>Email Address</label>
            <input
              type="email"
              value={loginEmail}
              onChange={(e) => setLoginEmail(e.target.value)}
              placeholder="author@domain.com"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Password</label>
            <input
              type="password"
              value={loginPassword}
              onChange={(e) => setLoginPassword(e.target.value)}
              placeholder="••••••••"
              className={inputCls}
            />
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={handleLogin}
            className="w-full rounded-md bg-[#121719] dark:bg-[#D4AF37] px-4 py-2.5 text-xs font-medium text-white dark:text-[#0A0D0E] hover:bg-[#1E2528] dark:hover:bg-[#E2C05B] disabled:opacity-50 cursor-pointer"
          >
            {busy ? 'Signing In...' : 'Sign In'}
          </button>
        </div>
      ) : inlineRegistrationState ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className={labelCls}>Full Name *</label>
            <input
              type="text"
              required
              value={inlineRegistrationState.fullName}
              onChange={(e) => inlineRegistrationState.onChange('fullName', e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Email Address *</label>
            <input
              type="email"
              required
              value={inlineRegistrationState.email}
              onChange={(e) => inlineRegistrationState.onChange('email', e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Phone Number</label>
            <input
              type="tel"
              value={inlineRegistrationState.phone}
              onChange={(e) => inlineRegistrationState.onChange('phone', e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Pen Name / Imprint</label>
            <input
              type="text"
              value={inlineRegistrationState.companyOrPenName}
              onChange={(e) => inlineRegistrationState.onChange('companyOrPenName', e.target.value)}
              className={inputCls}
            />
          </div>
          <div className="sm:col-span-2">
            <label className={labelCls}>
              Create Portal Password (min 8 chars, protects private files & tracking) *
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={inlineRegistrationState.password}
              onChange={(e) => inlineRegistrationState.onChange('password', e.target.value)}
              className={inputCls}
            />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className={labelCls}>Full Name *</label>
            <input
              type="text"
              value={regName}
              onChange={(e) => setRegName(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Email Address *</label>
            <input
              type="email"
              value={regEmail}
              onChange={(e) => setRegEmail(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Phone Number</label>
            <input
              type="tel"
              value={regPhone}
              onChange={(e) => setRegPhone(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Pen Name / Imprint</label>
            <input
              type="text"
              value={regPen}
              onChange={(e) => setRegPen(e.target.value)}
              className={inputCls}
            />
          </div>
          <div className="sm:col-span-2">
            <label className={labelCls}>Password (min 8 chars) *</label>
            <input
              type="password"
              value={regPassword}
              onChange={(e) => setRegPassword(e.target.value)}
              className={inputCls}
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleStandaloneRegister}
              className="w-full rounded-md bg-[#121719] dark:bg-[#D4AF37] px-4 py-2.5 text-xs font-medium text-white dark:text-[#0A0D0E] hover:bg-[#1E2528] dark:hover:bg-[#E2C05B] disabled:opacity-50 cursor-pointer"
            >
              {busy ? 'Creating Account...' : 'Create Customer Account'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export type { CustomerUser };
