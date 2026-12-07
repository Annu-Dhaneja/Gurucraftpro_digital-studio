import { useState, type FormEvent } from 'react';
import { RefreshCw, Trash2, Upload } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import type {
  DiscountOffer,
  EmailConfigStatus,
  SeoSettings,
  SiteContentSettings,
} from '../../shared/types.ts';

interface AdminAccountRow {
  id: number;
  email: string;
  full_name: string;
  role: string;
  is_active: number;
  created_at: string;
  last_login_at: string | null;
}

interface AdminSessionRow {
  id: number;
  admin_id: number;
  email: string;
  expires_at: string;
  ip_address: string;
  created_at: string;
}

interface EmailLogRow {
  id: number;
  order_id?: number | null;
  order_number?: string | null;
  recipient_email: string;
  recipient_role?: string;
  subject: string;
  purpose: string;
  provider: string;
  status: string;
  provider_message_id?: string | null;
  error_message: string | null;
  retry_count?: number;
  created_at: string;
}

interface SystemPanelsProps {
  section: string;
  discounts: DiscountOffer[];
  siteContent: SiteContentSettings;
  seo: SeoSettings;
  emailStatus: EmailConfigStatus | null;
  emailLogs: EmailLogRow[];
  adminAccounts: AdminAccountRow[];
  adminSessions: AdminSessionRow[];
  currentAdminRole: string;
  onRefresh: () => Promise<void>;
  onError: (msg: string) => void;
  onSuccess: (msg: string) => void;
}

const INPUT_CLS =
  'w-full rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-sm text-[#14181A] dark:text-[#F5F0E6] focus:border-[#D4AF37] focus:outline-none';
const CARD_CLS =
  'rounded-xl bg-white/95 dark:bg-[#121719] p-6 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]';
const BTN_PRIMARY =
  'rounded-md bg-[#121719] dark:bg-[#D4AF37] px-5 py-2.5 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] hover:bg-[#1E2528] dark:hover:bg-[#E2C05B] cursor-pointer';

export function AdminSystemPanels({
  section,
  discounts,
  siteContent,
  seo,
  emailStatus,
  emailLogs,
  adminAccounts,
  adminSessions,
  currentAdminRole,
  onRefresh,
  onError,
  onSuccess,
}: SystemPanelsProps) {
  const [discForm, setDiscForm] = useState({
    code: '',
    title: '',
    description: '',
    discount_type: 'percent' as 'percent' | 'fixed',
    discount_value: '10',
    min_order_amount: '0',
    usage_limit: '',
    start_at: '',
    end_at: '',
    applies_to: 'all' as 'all' | 'services' | 'products',
  });

  const [contentForm, setContentForm] = useState<SiteContentSettings>(siteContent);
  const [seoForm, setSeoForm] = useState<SeoSettings>(seo);
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminName, setNewAdminName] = useState('');
  const [testingEmail, setTestingEmail] = useState(false);
  const [emailStatusFilter, setEmailStatusFilter] = useState<'all' | 'failed_group' | 'sent'>('all');
  const [emailSearch, setEmailSearch] = useState('');
  const [resendingLogId, setResendingLogId] = useState<number | null>(null);

  const uploadBrandImage = async (file: File | undefined, key: 'logoUrl' | 'ogImage') => {
    if (!file) return;
    try {
      const fd = new FormData();
      fd.append('image', file);
      fd.append('purpose', 'brand_asset');
      const res = await apiFetch<{ url: string }>('/api/admin/upload-public-image', {
        method: 'POST',
        body: fd,
      });
      if (key === 'logoUrl') setContentForm((c) => ({ ...c, logoUrl: res.url }));
      if (key === 'ogImage') setSeoForm((s) => ({ ...s, ogImage: res.url }));
      onSuccess('Asset uploaded.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Upload failed.');
    }
  };

  if (section === 'discounts') {
    const handleAddDiscount = async (e: FormEvent) => {
      e.preventDefault();
      try {
        await apiFetch('/api/admin/discounts', {
          method: 'POST',
          json: {
            ...discForm,
            discount_value: Number(discForm.discount_value),
            min_order_amount: Number(discForm.min_order_amount) || 0,
            usage_limit: discForm.usage_limit ? Number(discForm.usage_limit) : null,
            start_at: discForm.start_at || null,
            end_at: discForm.end_at || null,
          },
        });
        setDiscForm({
          code: '',
          title: '',
          description: '',
          discount_type: 'percent',
          discount_value: '10',
          min_order_amount: '0',
          usage_limit: '',
          start_at: '',
          end_at: '',
          applies_to: 'all',
        });
        onSuccess('Promotional offer created.');
        await onRefresh();
      } catch (err) {
        onError(err instanceof Error ? err.message : 'Failed to create offer.');
      }
    };

    return (
      <div className="space-y-8">
        <form onSubmit={handleAddDiscount} className={`${CARD_CLS} grid grid-cols-1 gap-4 md:grid-cols-3`}>
          <div className="md:col-span-3">
            <h2 className="font-display text-2xl font-semibold">Create Promotional Code / Offer</h2>
          </div>
          <input
            type="text"
            required
            placeholder="Code (e.g. LAUNCH15)"
            value={discForm.code}
            onChange={(e) => setDiscForm({ ...discForm, code: e.target.value.toUpperCase() })}
            className={`${INPUT_CLS} font-mono text-xs uppercase`}
          />
          <input
            type="text"
            required
            placeholder="Offer Title"
            value={discForm.title}
            onChange={(e) => setDiscForm({ ...discForm, title: e.target.value })}
            className={INPUT_CLS}
          />
          <select
            value={discForm.applies_to}
            onChange={(e) =>
              setDiscForm({
                ...discForm,
                applies_to: e.target.value as 'all' | 'services' | 'products',
              })
            }
            className={INPUT_CLS}
          >
            <option value="all">Services, Products & Invitations</option>
            <option value="services">Services & Invitations Only</option>
            <option value="products">Custom Products Only</option>
          </select>
          <select
            value={discForm.discount_type}
            onChange={(e) =>
              setDiscForm({
                ...discForm,
                discount_type: e.target.value as 'percent' | 'fixed',
              })
            }
            className={INPUT_CLS}
          >
            <option value="percent">Percentage (%)</option>
            <option value="fixed">Fixed USD ($)</option>
          </select>
          <input
            type="number"
            required
            step="0.01"
            placeholder="Value"
            value={discForm.discount_value}
            onChange={(e) => setDiscForm({ ...discForm, discount_value: e.target.value })}
            className={`${INPUT_CLS} font-mono`}
          />
          <input
            type="number"
            step="0.01"
            placeholder="Min Order USD"
            value={discForm.min_order_amount}
            onChange={(e) => setDiscForm({ ...discForm, min_order_amount: e.target.value })}
            className={`${INPUT_CLS} font-mono`}
          />
          <div>
            <label className="block text-[11px] text-[#6E685D] dark:text-[#B5AFA4]">Start Date (optional)</label>
            <input
              type="date"
              value={discForm.start_at}
              onChange={(e) => setDiscForm({ ...discForm, start_at: e.target.value })}
              className={`${INPUT_CLS} mt-1 text-xs`}
            />
          </div>
          <div>
            <label className="block text-[11px] text-[#6E685D] dark:text-[#B5AFA4]">End Date (optional)</label>
            <input
              type="date"
              value={discForm.end_at}
              onChange={(e) => setDiscForm({ ...discForm, end_at: e.target.value })}
              className={`${INPUT_CLS} mt-1 text-xs`}
            />
          </div>
          <div>
            <label className="block text-[11px] text-[#6E685D] dark:text-[#B5AFA4]">Usage Limit (optional)</label>
            <input
              type="number"
              min={1}
              placeholder="Unlimited"
              value={discForm.usage_limit}
              onChange={(e) => setDiscForm({ ...discForm, usage_limit: e.target.value })}
              className={`${INPUT_CLS} mt-1 font-mono text-xs`}
            />
          </div>
          <div className="md:col-span-2 flex items-end">
            <button type="submit" className={`${BTN_PRIMARY} w-full`}>
              Create Offer
            </button>
          </div>
        </form>

        <div className="rounded-xl bg-white/95 dark:bg-[#121719] overflow-x-auto shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E5DEC9]/60 dark:border-[#D4AF37]/10 bg-[#EFE9DA]/80 dark:bg-[#171D20] text-[#4B463D] dark:text-[#B5AFA4]">
              <tr>
                <th className="px-4 py-3 font-medium">Code</th>
                <th className="px-4 py-3 font-medium">Title</th>
                <th className="px-4 py-3 font-medium">Discount</th>
                <th className="px-4 py-3 font-medium">Usage</th>
                <th className="px-4 py-3 font-medium">Window</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFE9DA]/60 dark:divide-[#D4AF37]/10">
              {discounts.map((d) => (
                <tr key={d.id}>
                  <td className="px-4 py-3 font-mono font-semibold text-[#8E6822] dark:text-[#D4AF37]">
                    {d.code}
                  </td>
                  <td className="px-4 py-3">{d.title}</td>
                  <td className="px-4 py-3 font-mono tabular-nums">
                    {d.discount_type === 'percent' ? `${d.discount_value}%` : `$${d.discount_value}`}
                  </td>
                  <td className="px-4 py-3 font-mono tabular-nums text-[#6E685D] dark:text-[#B5AFA4]">
                    {d.used_count ?? 0} / {d.usage_limit ?? '∞'}
                  </td>
                  <td className="px-4 py-3 font-mono text-[#6E685D] dark:text-[#B5AFA4]">
                    {d.start_at || 'Any'} → {d.end_at || 'Ongoing'}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/admin/discounts/${d.id}`, {
                          method: 'PUT',
                          json: { ...d, is_active: d.is_active ? 0 : 1 },
                        });
                        await onRefresh();
                      }}
                      className="underline cursor-pointer"
                    >
                      {d.is_active ? 'Active' : 'Paused'}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/admin/discounts/${d.id}`, { method: 'DELETE' });
                        onSuccess('Offer deleted.');
                        await onRefresh();
                      }}
                      className="text-red-600 dark:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="inline h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (section === 'content') {
    return (
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await apiFetch('/api/admin/site-settings', {
              method: 'PUT',
              json: { siteContent: contentForm },
            });
            onSuccess('Website content & branding updated.');
            await onRefresh();
          } catch (err) {
            onError(err instanceof Error ? err.message : 'Failed to save content.');
          }
        }}
        className={`${CARD_CLS} space-y-4`}
      >
        <h2 className="font-display text-2xl font-semibold">Website Content & Brand Identity</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="block text-xs font-medium mb-1">Studio Name</label>
            <input
              type="text"
              value={contentForm.studioName}
              onChange={(e) => setContentForm({ ...contentForm, studioName: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Parent Enterprise</label>
            <input
              type="text"
              value={contentForm.parentBrand}
              onChange={(e) => setContentForm({ ...contentForm, parentBrand: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium mb-1">Brand Tagline</label>
            <input
              type="text"
              value={contentForm.tagline || ''}
              onChange={(e) => setContentForm({ ...contentForm, tagline: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium mb-1">Hero Headline</label>
            <input
              type="text"
              value={contentForm.heroHeadline}
              onChange={(e) => setContentForm({ ...contentForm, heroHeadline: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium mb-1">Hero Subheadline</label>
            <textarea
              rows={2}
              value={contentForm.heroSubheadline}
              onChange={(e) => setContentForm({ ...contentForm, heroSubheadline: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Studio Logo URL / Upload</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={contentForm.logoUrl || ''}
                onChange={(e) => setContentForm({ ...contentForm, logoUrl: e.target.value })}
                placeholder="/api/public-media/..."
                className={INPUT_CLS}
              />
              <label className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 px-3 text-xs">
                <Upload className="h-3.5 w-3.5" />
                <input
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp"
                  onChange={(e) => uploadBrandImage(e.target.files?.[0], 'logoUrl')}
                  className="sr-only"
                />
              </label>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Contact Email</label>
            <input
              type="email"
              value={contentForm.contactEmail}
              onChange={(e) => setContentForm({ ...contentForm, contactEmail: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Contact Phone</label>
            <input
              type="text"
              value={contentForm.contactPhone}
              onChange={(e) => setContentForm({ ...contentForm, contactPhone: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Studio Desk / Location</label>
            <input
              type="text"
              value={contentForm.studioLocation || ''}
              onChange={(e) => setContentForm({ ...contentForm, studioLocation: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div className="md:col-span-2 rounded-xl bg-[#FAF7F0]/90 dark:bg-[#0A0D0E] p-4 space-y-2">
            <label className="inline-flex items-center gap-2 text-xs font-medium">
              <input
                type="checkbox"
                checked={Boolean(contentForm.announcementEnabled)}
                onChange={(e) =>
                  setContentForm({ ...contentForm, announcementEnabled: e.target.checked })
                }
              />
              <span>Show Top Announcement Banner</span>
            </label>
            <input
              type="text"
              placeholder="Seasonal turnaround or studio dispatch note..."
              value={contentForm.announcementBanner || ''}
              onChange={(e) =>
                setContentForm({ ...contentForm, announcementBanner: e.target.value })
              }
              className={INPUT_CLS}
            />
          </div>
        </div>
        <button type="submit" className={BTN_PRIMARY}>
          Save Website Content
        </button>
      </form>
    );
  }

  if (section === 'seo') {
    return (
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await apiFetch('/api/admin/site-settings', {
              method: 'PUT',
              json: { seo: seoForm },
            });
            onSuccess('SEO, Search Console & Analytics metadata saved.');
            await onRefresh();
          } catch (err) {
            onError(err instanceof Error ? err.message : 'Failed to save SEO settings.');
          }
        }}
        className={`${CARD_CLS} space-y-4`}
      >
        <h2 className="font-display text-2xl font-semibold">Global SEO, OpenGraph & Analytics</h2>
        <div>
          <label className="block text-xs font-medium mb-1">Site Title</label>
          <input
            type="text"
            value={seoForm.siteTitle}
            onChange={(e) => setSeoForm({ ...seoForm, siteTitle: e.target.value })}
            className={INPUT_CLS}
          />
        </div>
        <div>
          <label className="block text-xs font-medium mb-1">Meta Description</label>
          <textarea
            rows={2}
            value={seoForm.metaDescription}
            onChange={(e) => setSeoForm({ ...seoForm, metaDescription: e.target.value })}
            className={INPUT_CLS}
          />
        </div>
        <div>
          <label className="block text-xs font-medium mb-1">Keywords</label>
          <input
            type="text"
            value={seoForm.keywords}
            onChange={(e) => setSeoForm({ ...seoForm, keywords: e.target.value })}
            className={INPUT_CLS}
          />
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="block text-xs font-medium mb-1">OpenGraph Title</label>
            <input
              type="text"
              value={seoForm.ogTitle}
              onChange={(e) => setSeoForm({ ...seoForm, ogTitle: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">OpenGraph Description</label>
            <input
              type="text"
              value={seoForm.ogDescription}
              onChange={(e) => setSeoForm({ ...seoForm, ogDescription: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Canonical Base URL</label>
            <input
              type="url"
              placeholder="https://bookcraft.gurucraftpro.com"
              value={seoForm.canonicalBaseUrl || ''}
              onChange={(e) => setSeoForm({ ...seoForm, canonicalBaseUrl: e.target.value })}
              className={`${INPUT_CLS} font-mono`}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Default Social Share OG Image</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={seoForm.ogImage || ''}
                onChange={(e) => setSeoForm({ ...seoForm, ogImage: e.target.value })}
                className={INPUT_CLS}
              />
              <label className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 px-3 text-xs">
                <Upload className="h-3.5 w-3.5" />
                <input
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp"
                  onChange={(e) => uploadBrandImage(e.target.files?.[0], 'ogImage')}
                  className="sr-only"
                />
              </label>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Google Search Console Verification Code</label>
            <input
              type="text"
              placeholder="verification token"
              value={seoForm.googleSiteVerification || ''}
              onChange={(e) =>
                setSeoForm({ ...seoForm, googleSiteVerification: e.target.value })
              }
              className={`${INPUT_CLS} font-mono`}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Google Analytics GA4 Measurement ID</label>
            <input
              type="text"
              placeholder="G-XXXXXXXXXX"
              value={seoForm.ga4Id || ''}
              onChange={(e) => setSeoForm({ ...seoForm, ga4Id: e.target.value })}
              className={`${INPUT_CLS} font-mono`}
            />
          </div>
        </div>
        <label className="inline-flex items-center gap-2 text-xs font-medium">
          <input
            type="checkbox"
            checked={seoForm.robotsIndex !== false}
            onChange={(e) => setSeoForm({ ...seoForm, robotsIndex: e.target.checked })}
          />
          <span>Allow Search Engines to Index Public Catalog Pages</span>
        </label>
        <div>
          <button type="submit" className={BTN_PRIMARY}>
            Save SEO Metadata
          </button>
        </div>
      </form>
    );
  }

  if (section === 'email') {
    const q = emailSearch.trim().toLowerCase();
    const filteredLogs = emailLogs.filter((log) => {
      if (emailStatusFilter === 'failed_group' && log.status === 'sent') return false;
      if (emailStatusFilter === 'sent' && log.status !== 'sent') return false;
      if (q) {
        const hay = `${log.recipient_email} ${log.subject} ${log.purpose} ${log.order_number || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const handleResend = async (logId: number) => {
      setResendingLogId(logId);
      try {
        await apiFetch(`/api/admin/email-logs/${logId}/resend`, { method: 'POST' });
        onSuccess('Email resent successfully.');
        await onRefresh();
      } catch (err) {
        onError(err instanceof Error ? err.message : 'Resend failed.');
      } finally {
        setResendingLogId(null);
      }
    };

    return (
      <div className="space-y-6">
        <div className={`${CARD_CLS} space-y-4`}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-semibold">Email Delivery Configuration Status</h2>
              <p className="text-xs text-[#4B463D] dark:text-[#B5AFA4]">
                Provider: <strong className="uppercase">{emailStatus?.provider || 'none'}</strong> · Status:{' '}
                <strong>{emailStatus?.configured ? 'Configured & Ready' : 'Missing Setup'}</strong>
              </p>
            </div>
            <button
              type="button"
              disabled={testingEmail || !emailStatus?.configured}
              onClick={async () => {
                setTestingEmail(true);
                try {
                  await apiFetch('/api/admin/email-test', { method: 'POST' });
                  onSuccess('Test verification email delivered to your Admin email.');
                  await onRefresh();
                } catch (err) {
                  onError(err instanceof Error ? err.message : 'Test email failed.');
                } finally {
                  setTestingEmail(false);
                }
              }}
              className={`${BTN_PRIMARY} disabled:opacity-50`}
            >
              {testingEmail ? 'Sending...' : 'Send Test Email'}
            </button>
          </div>
          {emailStatus && emailStatus.missingVariables.length > 0 && (
            <div className="rounded-md border border-amber-400/50 bg-amber-50 dark:bg-amber-950/40 p-3 text-xs text-amber-950 dark:text-amber-200">
              Missing environment variables: {emailStatus.missingVariables.join(', ')}
            </div>
          )}
        </div>

        <div className={`${CARD_CLS} flex flex-wrap items-center justify-between gap-3 py-4`}>
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'all', label: `All (${emailLogs.length})` },
                {
                  id: 'failed_group',
                  label: `Failed & Unconfigured (${emailLogs.filter((l) => l.status !== 'sent').length})`,
                },
                { id: 'sent', label: `Sent (${emailLogs.filter((l) => l.status === 'sent').length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setEmailStatusFilter(tab.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
                  emailStatusFilter === tab.id
                    ? 'bg-[#121719] text-[#F5F0E6] dark:bg-[#D4AF37] dark:text-[#0A0D0E]'
                    : 'bg-[#FAF7F0] dark:bg-[#0A0D0E] text-[#4B463D] dark:text-[#B5AFA4]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <input
            type="search"
            placeholder="Filter by recipient, order ID, or purpose..."
            value={emailSearch}
            onChange={(e) => setEmailSearch(e.target.value)}
            className="w-full sm:w-64 rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-1.5 text-xs"
          />
        </div>

        <div className="rounded-xl bg-white/95 dark:bg-[#121719] overflow-x-auto shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E5DEC9]/60 dark:border-[#D4AF37]/10 bg-[#EFE9DA]/80 dark:bg-[#171D20] text-[#4B463D] dark:text-[#B5AFA4]">
              <tr>
                <th className="px-4 py-3 font-medium">Order</th>
                <th className="px-4 py-3 font-medium">Recipient</th>
                <th className="px-4 py-3 font-medium">Purpose</th>
                <th className="px-4 py-3 font-medium">Provider / Msg ID</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Retries</th>
                <th className="px-4 py-3 font-medium">Timestamp</th>
                <th className="px-4 py-3 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFE9DA]/60 dark:divide-[#D4AF37]/10">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-6 text-center text-[#6E685D] dark:text-[#B5AFA4]">
                    No email delivery attempts match the selected filter.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="px-4 py-3 font-mono">{log.order_number || '—'}</td>
                    <td className="px-4 py-3">
                      <p>{log.recipient_email}</p>
                      <p className="text-[11px] text-[#6E685D] dark:text-[#B5AFA4] truncate max-w-[220px]">
                        {log.subject}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-mono">{log.purpose}</td>
                    <td className="px-4 py-3">
                      <span className="uppercase">{log.provider}</span>
                      {log.provider_message_id && (
                        <p className="font-mono text-[10px] text-[#6E685D] dark:text-[#B5AFA4] truncate max-w-[140px]">
                          {log.provider_message_id}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded px-2 py-0.5 text-[11px] font-medium ${
                          log.status === 'sent'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
                            : 'bg-red-100 text-red-800 dark:bg-red-950/50 dark:text-red-200'
                        }`}
                      >
                        {log.status}
                      </span>
                      {log.error_message && (
                        <p className="mt-0.5 text-[10px] text-red-700 dark:text-red-300 max-w-[200px]">
                          {log.error_message}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums">{log.retry_count ?? 0}</td>
                    <td className="px-4 py-3 font-mono text-[#6E685D] dark:text-[#B5AFA4] tabular-nums">
                      {new Date(log.created_at).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {log.status !== 'sent' ? (
                        <button
                          type="button"
                          disabled={resendingLogId === log.id}
                          onClick={() => handleResend(log.id)}
                          className="inline-flex items-center gap-1 rounded border border-[#D8CEB8]/70 dark:border-[#D4AF37]/30 px-2.5 py-1 text-[11px] font-medium text-[#8E6822] dark:text-[#D4AF37] hover:bg-[#FAF7F0] dark:hover:bg-[#1B2226] cursor-pointer disabled:opacity-50"
                        >
                          <RefreshCw className="h-3 w-3" />
                          <span>{resendingLogId === log.id ? 'Retrying...' : 'Resend'}</span>
                        </button>
                      ) : (
                        <span className="text-[11px] text-[#6E685D] dark:text-[#B5AFA4]">Delivered</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {currentAdminRole === 'super_admin' && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await apiFetch('/api/admin/accounts', {
                method: 'POST',
                json: { email: newAdminEmail, full_name: newAdminName, role: 'admin' },
              });
              setNewAdminEmail('');
              setNewAdminName('');
              onSuccess('Authorized Admin account added.');
              await onRefresh();
            } catch (err) {
              onError(err instanceof Error ? err.message : 'Failed to add Admin.');
            }
          }}
          className={`${CARD_CLS} grid grid-cols-1 gap-4 md:grid-cols-3 items-end`}
        >
          <div>
            <label className="block text-xs font-medium mb-1">Admin Email *</label>
            <input
              type="email"
              required
              value={newAdminEmail}
              onChange={(e) => setNewAdminEmail(e.target.value)}
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Full Name</label>
            <input
              type="text"
              value={newAdminName}
              onChange={(e) => setNewAdminName(e.target.value)}
              className={INPUT_CLS}
            />
          </div>
          <button type="submit" className={BTN_PRIMARY}>
            Authorize New Admin
          </button>
        </form>
      )}

      <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-5 space-y-3 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
        <h3 className="font-display text-xl font-semibold">Authorized Admin Accounts</h3>
        {adminAccounts.map((acc) => (
          <div
            key={acc.id}
            className="flex items-center justify-between border-b border-[#EFE9DA]/60 dark:border-[#D4AF37]/10 pb-2 text-xs"
          >
            <div>
              <p className="font-semibold">
                {acc.full_name} ({acc.email})
              </p>
              <p className="text-[#6E685D] dark:text-[#B5AFA4]">
                Role: {acc.role} · Last login: {acc.last_login_at || 'Never'}
              </p>
            </div>
            {currentAdminRole === 'super_admin' && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    await apiFetch(`/api/admin/accounts/${acc.id}`, {
                      method: 'PATCH',
                      json: { is_active: acc.is_active ? 0 : 1 },
                    });
                    await onRefresh();
                  } catch (err) {
                    onError(err instanceof Error ? err.message : 'Unable to update admin.');
                  }
                }}
                className="underline cursor-pointer"
              >
                {acc.is_active ? 'Active' : 'Disabled'}
              </button>
            )}
          </div>
        ))}
      </div>

      <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-5 space-y-3 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
        <h3 className="font-display text-xl font-semibold">Active Admin Sessions</h3>
        {adminSessions.map((sess) => (
          <div
            key={sess.id}
            className="flex items-center justify-between border-b border-[#EFE9DA]/60 dark:border-[#D4AF37]/10 pb-2 text-xs"
          >
            <div>
              <p className="font-medium">{sess.email}</p>
              <p className="font-mono text-[#6E685D] dark:text-[#B5AFA4]">
                IP: {sess.ip_address} · Expires: {new Date(sess.expires_at).toLocaleString()}
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                await apiFetch(`/api/admin/sessions/${sess.id}`, { method: 'DELETE' });
                onSuccess('Session revoked.');
                await onRefresh();
              }}
              className="text-red-600 dark:text-red-400 hover:underline cursor-pointer"
            >
              Revoke
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
