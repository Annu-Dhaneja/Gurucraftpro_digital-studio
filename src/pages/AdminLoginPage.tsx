import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { RoyalCornerFlourishes } from '../components/RoyalOrnament.tsx';
import { apiFetch, ApiError, setAdminBearerToken } from '../lib/api.ts';
import type { EmailConfigStatus } from '../shared/types.ts';

interface AdminLoginPageProps {
  onAuthenticated: () => void;
  onNavigate: (path: string) => void;
}

type AuthMode = 'login' | 'setup_password' | 'reset_password';

export function AdminLoginPage({ onAuthenticated, onNavigate }: AdminLoginPageProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [step, setStep] = useState<'credentials' | 'otp'>('credentials');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);

  const [trustDevice, setTrustDevice] = useState(false);
  const [deviceLabel, setDeviceLabel] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  const [emailStatus, setEmailStatus] = useState<EmailConfigStatus | null>(null);
  const [hasAdminAccounts, setHasAdminAccounts] = useState<boolean>(true);
  const [hasConfiguredOwnerEmail, setHasConfiguredOwnerEmail] = useState<boolean>(true);
  const [requiresPasswordSetup, setRequiresPasswordSetup] = useState<boolean>(false);

  useEffect(() => {
    apiFetch<{
      authenticated: boolean;
      emailStatus: EmailConfigStatus;
      hasAdminAccounts: boolean;
      hasConfiguredOwnerEmail?: boolean;
      requiresPasswordSetup?: boolean;
    }>('/api/admin/auth/status')
      .then((res) => {
        if (res.authenticated) {
          onAuthenticated();
          return;
        }
        setEmailStatus(res.emailStatus);
        setHasAdminAccounts(res.hasAdminAccounts);
        setHasConfiguredOwnerEmail(Boolean(res.hasConfiguredOwnerEmail));
        const needsSetup = Boolean(res.requiresPasswordSetup);
        setRequiresPasswordSetup(needsSetup);
        if (needsSetup) {
          setMode('setup_password');
        }
      })
      .catch(() => {
        // ignore transient status errors
      });
  }, [onAuthenticated]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setInterval(() => {
      setCooldown((c) => Math.max(0, c - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [cooldown]);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setStep('credentials');
    setOtp('');
    setNewPassword('');
    setConfirmPassword('');
    setError(null);
    setInfo(null);
  };

  const handleRequestOtp = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      const res = await apiFetch<{
        ok: boolean;
        message: string;
        resendCooldownSeconds: number;
      }>('/api/admin/auth/request-otp', {
        method: 'POST',
        json: {
          email: email.trim(),
          password: mode === 'login' ? password : '',
          mode,
        },
      });
      setInfo(res.message || 'OTP sent successfully.');
      setCooldown(res.resendCooldownSeconds || 60);
      setStep('otp');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.data.requiresPasswordSetup) {
          setRequiresPasswordSetup(true);
          setMode('setup_password');
        }
        if (err.status === 403) {
          setError(err.message || 'Account is not authorized as admin.');
        } else if (err.status === 401) {
          setError(err.message || 'Invalid email or password.');
        } else if (err.status === 502 || err.status === 503) {
          setError(err.message || 'Email delivery failed.');
        } else if (err.status >= 500) {
          setError('Server authentication error. Please try again shortly.');
        } else {
          setError(err.message);
        }
      } else {
        setError('Unable to reach authentication server. Please try again.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'setup_password' || mode === 'reset_password') {
      if (!/^(?=.*[A-Za-z])(?=.*[\d\W_]).{10,}$/.test(newPassword)) {
        setError(
          'New password must be at least 10 characters and include at least one letter and one number or symbol.'
        );
        return;
      }
      if (newPassword !== confirmPassword) {
        setError('Passwords do not match. Please re-enter carefully.');
        return;
      }
    }

    setBusy(true);
    try {
      const res = await apiFetch<{ ok: boolean; token?: string }>('/api/admin/auth/verify-otp', {
        method: 'POST',
        json: {
          email: email.trim(),
          otp: otp.trim(),
          mode,
          newPassword: mode === 'login' ? undefined : newPassword,
          trustDevice,
          deviceLabel: trustDevice ? deviceLabel.trim() : '',
        },
      });
      if (res.token) {
        setAdminBearerToken(res.token);
      }
      onAuthenticated();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status >= 500) {
          setError('Server authentication error. Please try again.');
        } else {
          setError(err.message);
        }
      } else {
        setError('Invalid OTP.');
      }
    } finally {
      setBusy(false);
    }
  };

  const emailProviderReady = Boolean(
    emailStatus && emailStatus.hasEmailFrom && emailStatus.hasProviderCredentials && emailStatus.provider !== 'none'
  );

  return (
    <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-12 sm:py-16 flex justify-center">
      <div className="relative w-full max-w-xl rounded-xl border border-[#C89D54]/30 dark:border-[#D4AF37]/25 bg-white/95 dark:bg-[#121719] royal-marble-surface p-6 sm:p-10 space-y-6 shadow-[0_18px_48px_rgba(20,24,26,0.1)] dark:shadow-[0_24px_64px_rgba(0,0,0,0.58)]">
        <RoyalCornerFlourishes subtle />

        <div className="relative space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#8E6822] dark:text-[#D4AF37]">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>Gurucraftpro · Enterprise Admin Security</span>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
            {mode === 'login'
              ? 'Studio Admin Sign-In'
              : mode === 'setup_password'
                ? 'Owner Password Setup'
                : 'Reset Admin Password'}
          </h1>
          <p className="text-xs sm:text-sm leading-relaxed text-[#4B463D] dark:text-[#B5AFA4]">
            {mode === 'login'
              ? 'Two-factor access: verify your Admin email and password, followed by a single-use 6-digit email verification code.'
              : mode === 'setup_password'
                ? 'First-time setup is restricted to the configured Studio owner email. Verify your identity with a 6-digit email OTP to set your cryptographic password.'
                : 'Verify your authorized Admin email with a 6-digit OTP to rotate your cryptographic password.'}
          </p>
        </div>

        {/* Interactive Mode Selector */}
        <div className="relative grid grid-cols-3 gap-1 rounded-lg bg-[#EFE9DA]/80 dark:bg-[#0A0D0E] p-1 border border-[#D8CEB8]/60 dark:border-[#D4AF37]/15">
          {(
            [
              { id: 'login', label: 'Sign In' },
              { id: 'setup_password', label: 'First Setup' },
              { id: 'reset_password', label: 'Forgot Password' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => switchMode(tab.id)}
              className={`rounded-md px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                mode === tab.id
                  ? 'bg-[#121719] text-[#F5F0E6] dark:bg-[#D4AF37] dark:text-[#0A0D0E]'
                  : 'text-[#4B463D] dark:text-[#B5AFA4] hover:text-[#14181A] dark:hover:text-[#F5F0E6]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {requiresPasswordSetup && mode === 'login' && (
          <div className="relative rounded-md border border-[#C89D54]/50 dark:border-[#D4AF37]/40 bg-[#FAF7F0] dark:bg-[#0A0D0E]/90 p-3.5 text-xs text-[#4B463D] dark:text-[#DFD9CE] flex items-center justify-between gap-3">
            <span>No admin password is stored yet. Complete First-Time Setup using your OTP.</span>
            <button
              type="button"
              onClick={() => switchMode('setup_password')}
              className="shrink-0 rounded-md bg-[#121719] dark:bg-[#D4AF37] px-3 py-1.5 font-semibold text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
            >
              Set Up Now
            </button>
          </div>
        )}

        {emailStatus && (!emailProviderReady || !hasAdminAccounts || !hasConfiguredOwnerEmail) && (
          <div className="relative rounded-md border border-amber-400/60 bg-amber-50 dark:bg-amber-950/40 p-4 text-xs text-amber-950 dark:text-amber-200 space-y-1.5">
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4 text-amber-700 dark:text-amber-400 shrink-0" />
              <span>Admin Email Verification Unavailable</span>
            </div>
            <p className="leading-relaxed">
              {!hasAdminAccounts && !hasConfiguredOwnerEmail
                ? 'Primary Admin access is not configured on the server yet. Only the configured Studio owner account is eligible for Administrator sign-in.'
                : 'Transactional email delivery is not configured on the server yet. The site administrator must configure a verified sender address and mail provider before 6-digit OTP emails can be delivered.'}
            </p>
          </div>
        )}

        {emailProviderReady && hasAdminAccounts && (
          <div className="relative flex items-center gap-2 rounded-md border border-emerald-400/50 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 text-xs text-emerald-900 dark:text-emerald-200">
            <CheckCircle2 className="h-4 w-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
            <span>
              Two-factor email delivery active via{' '}
              <strong className="uppercase">{emailStatus?.provider}</strong>
            </span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="relative rounded-md border border-red-400/60 bg-red-50 dark:bg-red-950/50 px-4 py-3 text-xs text-red-800 dark:text-red-200"
          >
            {error}
          </div>
        )}

        {info && (
          <div className="relative rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-4 py-3 text-xs text-[#14181A] dark:text-[#F5F0E6]">
            {info}
          </div>
        )}

        {step === 'credentials' ? (
          <form onSubmit={handleRequestOtp} className="relative space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                {mode === 'setup_password' ? 'Configured Owner Admin Email' : 'Registered Admin Email'}
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E685D] dark:text-[#B5AFA4]" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@gurucraftpro.in"
                  className="w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#0A0D0E] py-2.5 pl-9 pr-3 text-sm text-[#14181A] dark:text-[#F5F0E6] focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
            </div>

            {mode === 'login' && (
              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                    Admin Password
                  </label>
                  <button
                    type="button"
                    onClick={() => switchMode('reset_password')}
                    className="text-xs text-[#8E6822] dark:text-[#D4AF37] hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative mt-1.5">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E685D] dark:text-[#B5AFA4]" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your studio password"
                    className="w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#0A0D0E] py-2.5 pl-9 pr-10 text-sm text-[#14181A] dark:text-[#F5F0E6] focus:border-[#D4AF37] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#6E685D] dark:text-[#B5AFA4] hover:text-[#14181A] dark:hover:text-[#F5F0E6] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="gc-swipe-glow royal-cta-primary w-full rounded-md bg-[#121719] dark:bg-[#D4AF37] px-5 py-3 text-sm font-semibold text-[#F5F0E6] dark:text-[#0A0D0E] hover:bg-[#1E2528] dark:hover:bg-[#E2C05B] disabled:opacity-50 cursor-pointer"
            >
              {busy
                ? 'Verifying & Sending OTP...'
                : mode === 'login'
                  ? 'Verify Password & Send 6-Digit OTP'
                  : mode === 'setup_password'
                    ? 'Send 6-Digit Setup OTP'
                    : 'Send Recovery Verification Code'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="relative space-y-4">
            <div>
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                  6-Digit Verification Code
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setStep('credentials');
                    setOtp('');
                    setError(null);
                  }}
                  className="text-xs text-[#8E6822] dark:text-[#D4AF37] hover:underline cursor-pointer"
                >
                  Change email
                </button>
              </div>
              <div className="relative mt-1.5">
                <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E685D] dark:text-[#B5AFA4]" />
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  required
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#0A0D0E] py-2.5 pl-9 pr-3 font-mono text-lg tracking-[0.35em] text-[#14181A] dark:text-[#F5F0E6] focus:border-[#D4AF37] focus:outline-none tabular-nums"
                />
              </div>
              <p className="mt-1.5 text-xs text-[#6E685D] dark:text-[#B5AFA4]">
                Sent to <span className="font-medium text-[#14181A] dark:text-[#F5F0E6]">{email}</span>. Valid for 5 minutes (single use).
              </p>
            </div>

            {mode !== 'login' && (
              <div className="space-y-3 rounded-lg border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0]/75 dark:bg-[#0A0D0E]/75 p-4">
                <div>
                  <label className="block text-xs font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                    New Admin Password
                  </label>
                  <div className="relative mt-1">
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      required
                      minLength={10}
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Min 10 chars, letter + number/symbol"
                      className="w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/25 bg-white dark:bg-[#121719] px-3 py-2 pr-9 text-sm focus:border-[#D4AF37] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((v) => !v)}
                      aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#6E685D] dark:text-[#B5AFA4] cursor-pointer"
                    >
                      {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                    Confirm New Password
                  </label>
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    minLength={10}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    className="mt-1 w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/25 bg-white dark:bg-[#121719] px-3 py-2 text-sm focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div className="space-y-2 rounded-lg border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0]/75 dark:bg-[#0A0D0E]/75 p-3.5 text-xs">
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={trustDevice}
                  onChange={(e) => setTrustDevice(e.target.checked)}
                  className="accent-[#C89D54] dark:accent-[#D4AF37]"
                />
                <span className="font-medium text-[#14181A] dark:text-[#F5F0E6]">
                  Trust this browser for 14 days
                </span>
              </label>
              {trustDevice && (
                <input
                  type="text"
                  maxLength={80}
                  value={deviceLabel}
                  onChange={(e) => setDeviceLabel(e.target.value)}
                  placeholder="Optional device label (e.g. Studio Workstation)"
                  className="mt-1.5 w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/25 bg-white dark:bg-[#121719] px-3 py-1.5 text-xs focus:border-[#D4AF37] focus:outline-none"
                />
              )}
            </div>

            <button
              type="submit"
              disabled={busy || otp.length !== 6}
              className="gc-swipe-glow royal-cta-primary w-full rounded-md bg-[#121719] dark:bg-[#D4AF37] px-5 py-3 text-sm font-semibold text-[#F5F0E6] dark:text-[#0A0D0E] hover:bg-[#1E2528] dark:hover:bg-[#E2C05B] disabled:opacity-50 cursor-pointer"
            >
              {busy
                ? 'Verifying...'
                : mode === 'login'
                  ? 'Verify OTP & Enter Studio Console'
                  : 'Save Password & Enter Studio Console'}
            </button>

            <button
              type="button"
              disabled={busy || cooldown > 0}
              onClick={() => handleRequestOtp()}
              className="w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 px-4 py-2 text-xs font-medium hover:bg-[#FAF7F0] dark:hover:bg-[#171D20] disabled:opacity-50 cursor-pointer tabular-nums"
            >
              {cooldown > 0 ? `Resend available in ${cooldown}s` : 'Resend Verification Code'}
            </button>
          </form>
        )}

        <div className="relative pt-2 text-center">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="text-xs text-[#4B463D] dark:text-[#B5AFA4] hover:text-[#14181A] dark:hover:text-[#F5F0E6] cursor-pointer"
          >
            Return to Gurucraftpro Storefront
          </button>
        </div>
      </div>
    </div>
  );
}
