import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  CheckCircle2,
  Download,
  Edit3,
  Plus,
  Sparkles,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import type {
  AiPlatform,
  AiPrompt,
  PromptAnalyticsSummary,
  PromptAuditLog,
  PromptCategory,
  PromptCollection,
  PromptCombo,
  PromptCoupon,
  PromptDifficulty,
  PromptOrder,
  PromptReview,
} from '../../shared/promptTypes.ts';

interface AdminPromptPanelsProps {
  section: string;
  onRefresh: () => Promise<void>;
  onError: (msg: string) => void;
  onSuccess: (msg: string) => void;
}

export function AdminPromptPanels({
  section,
  onError,
  onSuccess,
}: AdminPromptPanelsProps) {
  const [tab, setTab] = useState<'analytics' | 'prompts' | 'taxonomy' | 'combos' | 'commerce'>(
    () => {
      if (section === 'prompt-combos') return 'combos';
      if (section === 'prompt-commerce') return 'commerce';
      if (section === 'prompt-taxonomy') return 'taxonomy';
      return 'prompts';
    }
  );

  const [analytics, setAnalytics] = useState<PromptAnalyticsSummary | null>(null);
  const [prompts, setPrompts] = useState<AiPrompt[]>([]);
  const [platforms, setPlatforms] = useState<AiPlatform[]>([]);
  const [categories, setCategories] = useState<PromptCategory[]>([]);
  const [combos, setCombos] = useState<PromptCombo[]>([]);
  const [collections, setCollections] = useState<PromptCollection[]>([]);
  const [orders, setOrders] = useState<PromptOrder[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [coupons, setCoupons] = useState<PromptCoupon[]>([]);
  const [reviews, setReviews] = useState<PromptReview[]>([]);
  const [logs, setLogs] = useState<PromptAuditLog[]>([]);
  const [loading, setLoading] = useState(true);

  // Add/Edit Prompt Form State
  const [editingPromptId, setEditingPromptId] = useState<number | null>(null);
  const [pTitle, setPTitle] = useState('');
  const [pShortDesc, setPShortDesc] = useState('');
  const [pFullPrompt, setPFullPrompt] = useState('');
  const [pPlatformId, setPPlatformId] = useState<number>(1);
  const [pCategoryId, setPCategoryId] = useState<number>(1);
  const [pTags, setPTags] = useState('');
  const [pPreviewImg, setPPreviewImg] = useState('');
  const [pResultImgs, setPResultImgs] = useState<string[]>([]);
  const [pIsFree, setPIsFree] = useState(false);
  const [pPrice, setPPrice] = useState('99');
  const [pDifficulty, setPDifficulty] = useState<PromptDifficulty>('Intermediate');
  const [pPurpose, setPPurpose] = useState('');
  const [pExpectedOutput, setPExpectedOutput] = useState('');
  const [pRecommendedSettings, setPRecommendedSettings] = useState('');
  const [pVersion, setPVersion] = useState('v1.0');
  const [pUpdateNotes, setPUpdateNotes] = useState('');
  const [pIsFeatured, setPIsFeatured] = useState(true);
  const [pIsPromptOfDay, setPIsPromptOfDay] = useState(false);
  const [pIsPublished, setPIsPublished] = useState(true);
  const [uploadingImgs, setUploadingImgs] = useState(false);

  // Platform / Category form
  const [newPlatName, setNewPlatName] = useState('');
  const [newPlatTagline, setNewPlatTagline] = useState('');
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');

  // Combo form
  const [editingComboId, setEditingComboId] = useState<number | null>(null);
  const [cTitle, setCTitle] = useState('');
  const [cDesc, setCDesc] = useState('');
  const [cPrice, setCPrice] = useState('99');
  const [cOrigPrice, setCOrigPrice] = useState('299');
  const [cBadge, setCBadge] = useState('₹99 Combo Deal');
  const [cPreviewImg, setCPreviewImg] = useState('');
  const [cPromptIds, setCPromptIds] = useState<number[]>([]);
  const [cPublished, setCPublished] = useState(true);

  // Collection form
  const [colTitle, setColTitle] = useState('');
  const [colDesc, setColDesc] = useState('');
  const [colPromptIds, setColPromptIds] = useState<number[]>([]);

  // Coupon form
  const [cpCode, setCpCode] = useState('');
  const [cpTitle, setCpTitle] = useState('');
  const [cpType, setCpType] = useState<'percent' | 'flat'>('percent');
  const [cpValue, setCpValue] = useState('20');
  const [cpMin, setCpMin] = useState('99');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [
        anRes,
        prRes,
        plRes,
        caRes,
        coRes,
        clRes,
        orRes,
        cuRes,
        cpRes,
        rvRes,
        lgRes,
      ] = await Promise.all([
        apiFetch<{ analytics: PromptAnalyticsSummary }>('/api/admin/prompts/analytics'),
        apiFetch<{ prompts: AiPrompt[] }>('/api/admin/prompts'),
        apiFetch<{ platforms: AiPlatform[] }>('/api/admin/prompts/platforms'),
        apiFetch<{ categories: PromptCategory[] }>('/api/admin/prompts/categories'),
        apiFetch<{ combos: PromptCombo[] }>('/api/admin/prompts/combos'),
        apiFetch<{ collections: PromptCollection[] }>('/api/admin/prompts/collections'),
        apiFetch<{ orders: PromptOrder[] }>('/api/admin/prompts/orders'),
        apiFetch<{ customers: any[] }>('/api/admin/prompts/customers'),
        apiFetch<{ coupons: PromptCoupon[] }>('/api/admin/prompts/coupons'),
        apiFetch<{ reviews: PromptReview[] }>('/api/admin/prompts/reviews'),
        apiFetch<{ logs: PromptAuditLog[] }>('/api/admin/prompts/logs'),
      ]);

      setAnalytics(anRes.analytics);
      setPrompts(prRes.prompts || []);
      setPlatforms(plRes.platforms || []);
      setCategories(caRes.categories || []);
      setCombos(coRes.combos || []);
      setCollections(clRes.collections || []);
      setOrders(orRes.orders || []);
      setCustomers(cuRes.customers || []);
      setCoupons(cpRes.coupons || []);
      setReviews(rvRes.reviews || []);
      setLogs(lgRes.logs || []);

      if (plRes.platforms?.[0] && !editingPromptId) {
        setPPlatformId((prev) => prev || plRes.platforms[0].id);
      }
      if (caRes.categories?.[0] && !editingPromptId) {
        setPCategoryId((prev) => prev || caRes.categories[0].id);
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to load prompt admin data.');
    } finally {
      setLoading(false);
    }
  }, [editingPromptId, onError]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (section === 'prompt-analytics') setTab('analytics');
    else if (section === 'prompt-catalog') setTab('prompts');
    else if (section === 'prompt-taxonomy') setTab('taxonomy');
    else if (section === 'prompt-combos') setTab('combos');
    else if (section === 'prompt-commerce') setTab('commerce');
  }, [section]);

  const resetPromptForm = () => {
    setEditingPromptId(null);
    setPTitle('');
    setPShortDesc('');
    setPFullPrompt('');
    setPTags('');
    setPPreviewImg('');
    setPResultImgs([]);
    setPIsFree(false);
    setPPrice('99');
    setPDifficulty('Intermediate');
    setPPurpose('');
    setPExpectedOutput('');
    setPRecommendedSettings('');
    setPVersion('v1.0');
    setPUpdateNotes('');
    setPIsFeatured(true);
    setPIsPromptOfDay(false);
    setPIsPublished(true);
  };

  const handleEditPrompt = (p: AiPrompt) => {
    setEditingPromptId(p.id);
    setPTitle(p.title);
    setPShortDesc(p.short_description);
    setPFullPrompt(p.full_prompt || '');
    setPPlatformId(p.platform_id);
    setPCategoryId(p.category_id);
    setPTags(p.tags.join(', '));
    setPPreviewImg(p.preview_image || '');
    setPResultImgs(p.result_images || []);
    setPIsFree(p.is_free === 1);
    setPPrice(String(p.price || 99));
    setPDifficulty(p.difficulty);
    setPPurpose(p.purpose || '');
    setPExpectedOutput(p.expected_output || '');
    setPRecommendedSettings(p.dna_settings?.recommendedSettings || '');
    setPVersion(p.version || 'v1.0');
    setPUpdateNotes(p.update_notes || '');
    setPIsFeatured(p.is_featured === 1);
    setPIsPromptOfDay(p.is_prompt_of_day === 1);
    setPIsPublished(p.is_published === 1);
    setTab('prompts');
  };

  const uploadImagesToServer = async (files: FileList | null, target: 'preview' | 'gallery' | 'combo') => {
    if (!files || files.length === 0) return;
    setUploadingImgs(true);
    try {
      const fd = new FormData();
      Array.from(files).forEach((f) => fd.append('images', f));
      const res = await apiFetch<{ urls: string[] }>('/api/admin/prompts/upload-images', {
        method: 'POST',
        body: fd,
      });
      if (target === 'preview' && res.urls[0]) {
        setPPreviewImg(res.urls[0]);
      } else if (target === 'combo' && res.urls[0]) {
        setCPreviewImg(res.urls[0]);
      } else if (target === 'gallery') {
        setPResultImgs((prev) => Array.from(new Set([...prev, ...res.urls])));
      }
      onSuccess(`Uploaded ${res.urls.length} verified image(s).`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploadingImgs(false);
    }
  };

  const handleSavePrompt = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        title: pTitle,
        short_description: pShortDesc,
        full_prompt: pFullPrompt,
        platform_id: pPlatformId,
        category_id: pCategoryId,
        tags: pTags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        preview_image: pPreviewImg || pResultImgs[0] || null,
        result_images: pResultImgs,
        is_free: pIsFree,
        price: pIsFree ? 0 : Number(pPrice || 99),
        difficulty: pDifficulty,
        purpose: pPurpose,
        expected_output: pExpectedOutput,
        dna_settings: {
          recommendedSettings: pRecommendedSettings,
          purpose: pPurpose,
        },
        version: pVersion,
        update_notes: pUpdateNotes,
        is_featured: pIsFeatured,
        is_prompt_of_day: pIsPromptOfDay,
        is_published: pIsPublished,
      };

      if (editingPromptId) {
        const res = await apiFetch<{ notifiedCount?: number }>(
          `/api/admin/prompts/${editingPromptId}`,
          { method: 'PUT', json: payload }
        );
        onSuccess(
          `Prompt updated (${pVersion})${
            res.notifiedCount ? ` · Notified ${res.notifiedCount} buyer(s) in My Library` : '.'
          }`
        );
      } else {
        await apiFetch('/api/admin/prompts', { method: 'POST', json: payload });
        onSuccess('New AI Prompt published to GuruPrompt AI Store.');
      }
      resetPromptForm();
      await loadAll();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save prompt.');
    }
  };

  const handleDeletePrompt = async (id: number) => {
    try {
      await apiFetch(`/api/admin/prompts/${id}`, { method: 'DELETE' });
      onSuccess('Prompt deleted.');
      await loadAll();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to delete prompt.');
    }
  };

  const handleSetDay = async (id: number) => {
    await apiFetch(`/api/admin/prompts/${id}/set-of-day`, { method: 'POST' });
    onSuccess('Updated Prompt of the Day.');
    await loadAll();
  };

  const handleSaveCombo = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        title: cTitle,
        description: cDesc,
        price: Number(cPrice || 99),
        original_price: Number(cOrigPrice || 299),
        badge_label: cBadge,
        preview_image: cPreviewImg || null,
        prompt_ids: cPromptIds,
        is_published: cPublished,
        is_featured: true,
      };
      if (editingComboId) {
        await apiFetch(`/api/admin/prompts/combos/${editingComboId}`, {
          method: 'PUT',
          json: payload,
        });
        onSuccess('Combo pack updated.');
      } else {
        await apiFetch('/api/admin/prompts/combos', { method: 'POST', json: payload });
        onSuccess('New Combo Pack created.');
      }
      setEditingComboId(null);
      setCTitle('');
      setCDesc('');
      setCPrice('99');
      setCOrigPrice('299');
      setCPreviewImg('');
      setCPromptIds([]);
      await loadAll();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to save combo pack.');
    }
  };

  const handleDownloadBackup = async () => {
    try {
      const res = await apiFetch<{ backup: Record<string, unknown> }>('/api/admin/prompts/backup');
      const blob = new Blob([JSON.stringify(res.backup, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `guruprompt-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      onSuccess('JSON backup downloaded.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Backup export failed.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white/95 dark:bg-[#121719] p-4 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'analytics', label: 'Analytics & Revenue' },
            { id: 'prompts', label: 'Prompts Manager' },
            { id: 'taxonomy', label: 'Platforms & Categories' },
            { id: 'combos', label: '₹99 Combos & Collections' },
            { id: 'commerce', label: 'Orders, Coupons & Reviews' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                tab === item.id
                  ? 'bg-[#121719] text-[#F5F0E6] dark:bg-[#D4AF37] dark:text-[#0A0D0E]'
                  : 'bg-[#FAF7F0] dark:bg-[#0A0D0E] text-[#4B463D] dark:text-[#B5AFA4] hover:text-[#14181A] dark:hover:text-[#F5F0E6]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleDownloadBackup}
          className="inline-flex items-center gap-1.5 rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/25 px-3 py-1.5 text-xs font-medium cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Export JSON Backup</span>
        </button>
      </div>

      {loading && !analytics ? (
        <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">Loading GuruPrompt AI Admin...</p>
      ) : tab === 'analytics' && analytics ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-4 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
              <p className="text-[11px] uppercase tracking-wider text-[#6E685D] dark:text-[#B5AFA4]">
                Verified Prompt Revenue
              </p>
              <p className="mt-1 font-display text-2xl font-semibold tabular-nums text-[#8E6822] dark:text-[#D4AF37]">
                ₹{analytics.totalRevenue}
              </p>
              <p className="mt-0.5 text-[11px] text-[#6E685D] tabular-nums">
                {analytics.paidOrders} paid / {analytics.totalOrders} total orders
              </p>
            </div>
            <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-4 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
              <p className="text-[11px] uppercase tracking-wider text-[#6E685D] dark:text-[#B5AFA4]">
                Prompt Inventory
              </p>
              <p className="mt-1 font-display text-2xl font-semibold tabular-nums">
                {analytics.publishedPrompts} / {analytics.totalPrompts}
              </p>
              <p className="mt-0.5 text-[11px] text-[#6E685D] tabular-nums">
                {analytics.freePrompts} free · {analytics.premiumPrompts} premium
              </p>
            </div>
            <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-4 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
              <p className="text-[11px] uppercase tracking-wider text-[#6E685D] dark:text-[#B5AFA4]">
                Active Combo Packs
              </p>
              <p className="mt-1 font-display text-2xl font-semibold tabular-nums">
                {analytics.totalCombos}
              </p>
            </div>
            <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-4 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
              <p className="text-[11px] uppercase tracking-wider text-[#6E685D] dark:text-[#B5AFA4]">
                Library Unlocks
              </p>
              <p className="mt-1 font-display text-2xl font-semibold tabular-nums">
                {analytics.totalLibraryUnlocks}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-5 space-y-3 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
              <h3 className="font-display text-lg font-semibold">Top Performing Prompts</h3>
              <ul className="space-y-2 text-xs">
                {analytics.topSellingPrompts.map((tp) => (
                  <li
                    key={tp.id}
                    className="flex items-center justify-between border-b border-[#EFE9DA]/60 dark:border-[#D4AF37]/10 pb-2"
                  >
                    <span className="truncate pr-2 font-medium">
                      {tp.title} ({tp.platform_name})
                    </span>
                    <span className="shrink-0 tabular-nums text-[#6E685D] dark:text-[#B5AFA4]">
                      {tp.sales_count} sales · ₹{tp.price}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-5 space-y-3 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
              <h3 className="font-display text-lg font-semibold">Platform Distribution</h3>
              <ul className="space-y-2 text-xs">
                {analytics.revenueByPlatform.map((rp) => (
                  <li
                    key={rp.platform_name}
                    className="flex items-center justify-between border-b border-[#EFE9DA]/60 dark:border-[#D4AF37]/10 pb-2"
                  >
                    <span className="font-medium">{rp.platform_name}</span>
                    <span className="tabular-nums text-[#6E685D] dark:text-[#B5AFA4]">
                      {rp.prompt_count} prompts · {rp.total_sales} unlocks
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      ) : tab === 'prompts' ? (
        <div className="space-y-8">
          <form
            onSubmit={handleSavePrompt}
            className="rounded-xl bg-white/95 dark:bg-[#121719] p-6 space-y-4 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-semibold">
                {editingPromptId ? 'Edit AI Prompt' : 'Add New AI Prompt'}
              </h2>
              {editingPromptId && (
                <button
                  type="button"
                  onClick={resetPromptForm}
                  className="text-xs underline cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-medium mb-1">1. Prompt Title</label>
                <input
                  type="text"
                  required
                  value={pTitle}
                  onChange={(e) => setPTitle(e.target.value)}
                  placeholder="e.g. Royal Portrait Studio Retouch"
                  className="w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">2. AI Platform</label>
                <select
                  value={pPlatformId}
                  onChange={(e) => setPPlatformId(Number(e.target.value))}
                  className="w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
                >
                  {platforms.map((pl) => (
                    <option key={pl.id} value={pl.id}>
                      {pl.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">3. Category</label>
                <select
                  value={pCategoryId}
                  onChange={(e) => setPCategoryId(Number(e.target.value))}
                  className="w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
                >
                  {categories.map((ca) => (
                    <option key={ca.id} value={ca.id}>
                      {ca.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-medium mb-1">4. Prompt Description</label>
                <input
                  type="text"
                  required
                  value={pShortDesc}
                  onChange={(e) => setPShortDesc(e.target.value)}
                  placeholder="Concise benefit & result overview shown on cards"
                  className="w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">
                5. Full Prompt Text (Auto-locked behind Razorpay for Premium Prompts)
              </label>
              <textarea
                rows={4}
                required
                value={pFullPrompt}
                onChange={(e) => setPFullPrompt(e.target.value)}
                placeholder="Write complete structured prompt including placeholders & model parameters..."
                className="w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-[#FAF7F0] dark:bg-[#0A0D0E] p-3 font-mono text-xs"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="block text-xs font-medium">6. Upload Preview Image</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={pPreviewImg}
                    onChange={(e) => setPPreviewImg(e.target.value)}
                    placeholder="Image URL or upload file..."
                    className="flex-1 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
                  />
                  <label className="inline-flex items-center gap-1.5 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/35 px-3 py-2 text-xs font-medium cursor-pointer hover:border-[#D4AF37]">
                    <Upload className="h-3.5 w-3.5" />
                    <span>{uploadingImgs ? '...' : 'Upload'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e: ChangeEvent<HTMLInputElement>) =>
                        uploadImagesToServer(e.target.files, 'preview')
                      }
                    />
                  </label>
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-medium">
                  7. Additional Result Images (Multi-upload)
                </label>
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/35 px-3 py-2 text-xs font-medium cursor-pointer hover:border-[#D4AF37]">
                    <Upload className="h-3.5 w-3.5" />
                    <span>Add Result Images ({pResultImgs.length})</span>
                    <input
                      type="file"
                      multiple
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e: ChangeEvent<HTMLInputElement>) =>
                        uploadImagesToServer(e.target.files, 'gallery')
                      }
                    />
                  </label>
                  {pResultImgs.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setPResultImgs([])}
                      className="text-xs text-red-600 underline cursor-pointer"
                    >
                      Clear Gallery
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
              <div>
                <label className="flex items-center gap-2 text-xs font-medium cursor-pointer py-2">
                  <input
                    type="checkbox"
                    checked={pIsFree}
                    onChange={(e) => setPIsFree(e.target.checked)}
                    className="accent-[#C89D54]"
                  />
                  <span>8. Free Prompt (₹0)</span>
                </label>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">9. Price (INR ₹)</label>
                <input
                  type="number"
                  min={0}
                  disabled={pIsFree}
                  value={pIsFree ? '0' : pPrice}
                  onChange={(e) => setPPrice(e.target.value)}
                  className="w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs disabled:opacity-50"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-medium mb-1">10. Tags (comma separated)</label>
                <input
                  type="text"
                  value={pTags}
                  onChange={(e) => setPTags(e.target.value)}
                  placeholder="portrait, cyberpunk, 85mm, editorial"
                  className="w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
                />
              </div>
            </div>

            {/* Prompt DNA & Versioning */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-2">
              <div>
                <label className="block text-xs font-medium mb-1">Difficulty</label>
                <select
                  value={pDifficulty}
                  onChange={(e) => setPDifficulty(e.target.value as PromptDifficulty)}
                  className="w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
                >
                  <option value="Beginner">Beginner</option>
                  <option value="Intermediate">Intermediate</option>
                  <option value="Pro">Pro</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Purpose / DNA</label>
                <input
                  type="text"
                  value={pPurpose}
                  onChange={(e) => setPPurpose(e.target.value)}
                  placeholder="e.g. Commercial Product Ad"
                  className="w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Version (Notifies Buyers on Change)</label>
                <input
                  type="text"
                  value={pVersion}
                  onChange={(e) => setPVersion(e.target.value)}
                  className="w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Recommended Settings</label>
                <input
                  type="text"
                  value={pRecommendedSettings}
                  onChange={(e) => setPRecommendedSettings(e.target.value)}
                  placeholder="--v 6.1 --style raw"
                  className="w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
                />
              </div>
            </div>

            {editingPromptId && (
              <div>
                <label className="block text-xs font-medium mb-1">Version Update Notes (Sent to Library Owners)</label>
                <input
                  type="text"
                  value={pUpdateNotes}
                  onChange={(e) => setPUpdateNotes(e.target.value)}
                  placeholder="Describe improvements in this prompt version..."
                  className="w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
                />
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
              <div className="flex flex-wrap gap-5 text-xs">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pIsPublished}
                    onChange={(e) => setPIsPublished(e.target.checked)}
                    className="accent-[#C89D54]"
                  />
                  <span>11. Publish Immediately</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pIsFeatured}
                    onChange={(e) => setPIsFeatured(e.target.checked)}
                    className="accent-[#C89D54]"
                  />
                  <span>Featured in Store</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pIsPromptOfDay}
                    onChange={(e) => setPIsPromptOfDay(e.target.checked)}
                    className="accent-[#C89D54]"
                  />
                  <span>Set as Prompt of the Day</span>
                </label>
              </div>

              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-md bg-[#121719] dark:bg-[#D4AF37] px-5 py-2.5 text-xs font-semibold text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>{editingPromptId ? 'Save Prompt Changes' : 'Publish Prompt'}</span>
              </button>
            </div>
          </form>

          {/* Existing Prompts List */}
          <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-5 space-y-3 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
            <h3 className="font-display text-lg font-semibold">
              Manage Store Prompts ({prompts.length})
            </h3>
            <div className="space-y-2.5">
              {prompts.map((pr) => (
                <div
                  key={pr.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#FAF7F0]/90 dark:bg-[#0A0D0E] p-3 text-xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {pr.preview_image && (
                      <img
                        src={pr.preview_image}
                        alt=""
                        className="h-10 w-12 rounded object-cover shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="font-semibold truncate">
                        {pr.title}{' '}
                        {pr.is_prompt_of_day === 1 && (
                          <span className="text-[#8E6822] dark:text-[#DFC089]">· Prompt of the Day</span>
                        )}
                      </p>
                      <p className="text-[11px] text-[#6E685D] dark:text-[#B5AFA4]">
                        {pr.platform_name} · {pr.category_name} · {pr.is_free === 1 ? 'Free' : `₹${pr.price}`} ·{' '}
                        {pr.version} · {pr.is_published === 1 ? 'Published' : 'Draft'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleSetDay(pr.id)}
                      className="rounded border border-[#D8CEB8] dark:border-[#D4AF37]/30 px-2.5 py-1 text-[11px] cursor-pointer"
                    >
                      Prompt of Day
                    </button>
                    <button
                      type="button"
                      onClick={() => handleEditPrompt(pr)}
                      aria-label={`Edit ${pr.title}`}
                      className="inline-flex items-center gap-1 rounded border border-[#D8CEB8] dark:border-[#D4AF37]/30 px-2.5 py-1 text-[11px] cursor-pointer"
                    >
                      <Edit3 className="h-3 w-3" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeletePrompt(pr.id)}
                      aria-label={`Delete ${pr.title}`}
                      className="inline-flex items-center gap-1 rounded border border-red-400/50 px-2.5 py-1 text-[11px] text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : tab === 'taxonomy' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-5 space-y-4 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
            <h3 className="font-display text-lg font-semibold">AI Platforms ({platforms.length})</h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await apiFetch('/api/admin/prompts/platforms', {
                    method: 'POST',
                    json: { name: newPlatName, tagline: newPlatTagline },
                  });
                  setNewPlatName('');
                  setNewPlatTagline('');
                  onSuccess('AI Platform added.');
                  await loadAll();
                } catch (err) {
                  onError(err instanceof Error ? err.message : 'Failed to add platform.');
                }
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                required
                value={newPlatName}
                onChange={(e) => setNewPlatName(e.target.value)}
                placeholder="Platform name (e.g. Kling AI)"
                className="flex-1 rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="rounded-md bg-[#121719] dark:bg-[#D4AF37] px-3.5 py-2 text-xs font-semibold text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
              >
                Add
              </button>
            </form>
            <ul className="space-y-2 text-xs">
              {platforms.map((pl) => (
                <li
                  key={pl.id}
                  className="flex items-center justify-between border-b border-[#EFE9DA]/60 dark:border-[#D4AF37]/10 pb-2"
                >
                  <span>
                    <strong>{pl.name}</strong> · {pl.tagline}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await apiFetch(`/api/admin/prompts/platforms/${pl.id}`, { method: 'DELETE' });
                        await loadAll();
                      } catch (err) {
                        onError(err instanceof Error ? err.message : 'Cannot delete platform.');
                      }
                    }}
                    className="text-red-600 cursor-pointer"
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-5 space-y-4 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
            <h3 className="font-display text-lg font-semibold">Prompt Categories ({categories.length})</h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await apiFetch('/api/admin/prompts/categories', {
                    method: 'POST',
                    json: { name: newCatName, description: newCatDesc },
                  });
                  setNewCatName('');
                  setNewCatDesc('');
                  onSuccess('Category added.');
                  await loadAll();
                } catch (err) {
                  onError(err instanceof Error ? err.message : 'Failed to add category.');
                }
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                required
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="Category name"
                className="flex-1 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="rounded-md bg-[#121719] dark:bg-[#D4AF37] px-3.5 py-2 text-xs font-semibold text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
              >
                Add
              </button>
            </form>
            <ul className="space-y-2 text-xs">
              {categories.map((ca) => (
                <li
                  key={ca.id}
                  className="flex items-center justify-between border-b border-[#EFE9DA] dark:border-[#D4AF37]/15 pb-2"
                >
                  <span>
                    <strong>{ca.name}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await apiFetch(`/api/admin/prompts/categories/${ca.id}`, { method: 'DELETE' });
                        await loadAll();
                      } catch (err) {
                        onError(err instanceof Error ? err.message : 'Cannot delete category.');
                      }
                    }}
                    className="text-red-600 cursor-pointer"
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : tab === 'combos' ? (
        <div className="space-y-8">
          <form
            onSubmit={handleSaveCombo}
            className="rounded-xl bg-white/95 dark:bg-[#121719] p-6 space-y-4 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]"
          >
            <h2 className="font-display text-xl font-semibold">
              {editingComboId ? 'Edit Combo Pack' : 'Create ₹99 / Custom Combo Pack'}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-medium mb-1">Combo Pack Title</label>
                <input
                  type="text"
                  required
                  value={cTitle}
                  onChange={(e) => setCTitle(e.target.value)}
                  placeholder="e.g. AI Video Creator Combo"
                  className="w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Bundle Price (₹)</label>
                <input
                  type="number"
                  required
                  value={cPrice}
                  onChange={(e) => setCPrice(e.target.value)}
                  className="w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Original Value (₹)</label>
                <input
                  type="number"
                  required
                  value={cOrigPrice}
                  onChange={(e) => setCOrigPrice(e.target.value)}
                  className="w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-medium mb-1">Description</label>
                <input
                  type="text"
                  value={cDesc}
                  onChange={(e) => setCDesc(e.target.value)}
                  className="w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Label &amp; Bundle Image</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={cBadge}
                    onChange={(e) => setCBadge(e.target.value)}
                    className="flex-1 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
                  />
                  <label className="inline-flex items-center gap-1 rounded-md border border-[#D8CEB8] px-2.5 py-2 text-xs cursor-pointer">
                    <Upload className="h-3.5 w-3.5" />
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => uploadImagesToServer(e.target.files, 'combo')}
                    />
                  </label>
                </div>
              </div>
            </div>

            <div>
              <p className="text-xs font-medium mb-2">
                Select Included Prompts ({cPromptIds.length} selected)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-48 overflow-y-auto rounded-lg border border-[#EFE9DA] dark:border-[#D4AF37]/20 p-3">
                {prompts.map((p) => {
                  const checked = cPromptIds.includes(p.id);
                  return (
                    <label key={p.id} className="flex items-center gap-2 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setCPromptIds((prev) =>
                            checked ? prev.filter((id) => id !== p.id) : [...prev, p.id]
                          )
                        }
                      />
                      <span className="truncate">{p.title}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={cPublished}
                  onChange={(e) => setCPublished(e.target.checked)}
                />
                <span>Published in Combo Store</span>
              </label>
              <button
                type="submit"
                className="rounded-md bg-[#121719] dark:bg-[#D4AF37] px-5 py-2 text-xs font-semibold text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
              >
                {editingComboId ? 'Update Combo' : 'Create Combo Pack'}
              </button>
            </div>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {combos.map((c) => (
              <div
                key={c.id}
                className="rounded-xl bg-white/95 dark:bg-[#121719] p-4 flex items-center justify-between gap-3 text-xs shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]"
              >
                <div>
                  <p className="font-semibold text-sm">{c.title}</p>
                  <p className="text-[#6E685D] dark:text-[#B5AFA4] tabular-nums">
                    ₹{c.price} (Orig ₹{c.original_price}) · {c.prompts.length} prompts ·{' '}
                    {c.is_published === 1 ? 'Published' : 'Unpublished'}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingComboId(c.id);
                      setCTitle(c.title);
                      setCDesc(c.description);
                      setCPrice(String(c.price));
                      setCOrigPrice(String(c.original_price));
                      setCBadge(c.badge_label);
                      setCPreviewImg(c.preview_image || '');
                      setCPromptIds(c.prompt_ids);
                      setCPublished(c.is_published === 1);
                    }}
                    className="rounded border border-[#D8CEB8]/70 dark:border-[#D4AF37]/25 px-2.5 py-1 cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch(`/api/admin/prompts/combos/${c.id}`, { method: 'DELETE' });
                      await loadAll();
                    }}
                    className="rounded border border-red-400/50 px-2.5 py-1 text-red-600 cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-5 space-y-4 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
            <h3 className="font-display text-lg font-semibold">
              Prompt Collections ({collections.length})
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await apiFetch('/api/admin/prompts/collections', {
                  method: 'POST',
                  json: {
                    title: colTitle,
                    description: colDesc,
                    prompt_ids: colPromptIds.length ? colPromptIds : prompts.slice(0, 3).map((p) => p.id),
                  },
                });
                setColTitle('');
                setColDesc('');
                setColPromptIds([]);
                onSuccess('Collection created.');
                await loadAll();
              }}
              className="grid grid-cols-1 md:grid-cols-3 gap-3"
            >
              <input
                type="text"
                required
                value={colTitle}
                onChange={(e) => setColTitle(e.target.value)}
                placeholder="Collection Title"
                className="rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={colDesc}
                onChange={(e) => setColDesc(e.target.value)}
                placeholder="Description"
                className="rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="rounded-md bg-[#121719] dark:bg-[#D4AF37] px-4 py-2 text-xs font-semibold text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
              >
                Add Collection
              </button>
            </form>
            <div className="space-y-2 text-xs">
              {collections.map((col) => (
                <div key={col.id} className="flex justify-between border-b border-[#EFE9DA] pb-2">
                  <span>
                    <strong>{col.title}</strong> ({col.prompts.length} prompts)
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch(`/api/admin/prompts/collections/${col.id}`, { method: 'DELETE' });
                      await loadAll();
                    }}
                    className="text-red-600 cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        /* Commerce: Orders, Coupons, Customers, Reviews, Audit Logs */
        <div className="space-y-8">
          {/* Coupons */}
          <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-5 space-y-4 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
            <h3 className="font-display text-lg font-semibold">Coupons &amp; Discounts ({coupons.length})</h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await apiFetch('/api/admin/prompts/coupons', {
                    method: 'POST',
                    json: {
                      code: cpCode,
                      title: cpTitle,
                      discount_type: cpType,
                      discount_value: Number(cpValue || 10),
                      min_order_amount: Number(cpMin || 0),
                    },
                  });
                  setCpCode('');
                  setCpTitle('');
                  onSuccess('Promo coupon created.');
                  await loadAll();
                } catch (err) {
                  onError(err instanceof Error ? err.message : 'Unable to create coupon.');
                }
              }}
              className="grid grid-cols-2 md:grid-cols-6 gap-2"
            >
              <input
                type="text"
                required
                value={cpCode}
                onChange={(e) => setCpCode(e.target.value.toUpperCase())}
                placeholder="CODE"
                className="rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
              />
              <input
                type="text"
                required
                value={cpTitle}
                onChange={(e) => setCpTitle(e.target.value)}
                placeholder="Title"
                className="md:col-span-2 rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
              />
              <select
                value={cpType}
                onChange={(e) => setCpType(e.target.value as 'percent' | 'flat')}
                className="rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
              >
                <option value="percent">% Off</option>
                <option value="flat">₹ Flat</option>
              </select>
              <input
                type="number"
                required
                value={cpValue}
                onChange={(e) => setCpValue(e.target.value)}
                placeholder="Val"
                className="rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="rounded-md bg-[#121719] dark:bg-[#D4AF37] px-3 py-2 text-xs font-semibold text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
              >
                Add Coupon
              </button>
            </form>
            <div className="space-y-1.5 text-xs">
              {coupons.map((cp) => (
                <div key={cp.id} className="flex items-center justify-between border-b border-[#EFE9DA]/60 dark:border-[#D4AF37]/10 pb-1.5">
                  <span>
                    <strong>{cp.code}</strong> · {cp.title} · Used {cp.used_count}x
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch(`/api/admin/prompts/coupons/${cp.id}`, { method: 'DELETE' });
                      await loadAll();
                    }}
                    className="text-red-600 cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Orders */}
          <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-5 space-y-3 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
            <h3 className="font-display text-lg font-semibold">Prompt &amp; Combo Orders ({orders.length})</h3>
            {orders.length === 0 ? (
              <p className="text-xs text-[#6E685D]">No prompt orders recorded yet.</p>
            ) : (
              <div className="space-y-2 text-xs">
                {orders.map((o) => (
                  <div
                    key={o.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#FAF7F0]/90 dark:bg-[#0A0D0E] p-3"
                  >
                    <div>
                      <p className="font-semibold">
                        {o.order_number} · {o.customer_name} ({o.customer_email})
                      </p>
                      <p className="text-[11px] text-[#6E685D] dark:text-[#B5AFA4]">
                        {o.payment_status} · ₹{o.total_amount} · {o.razorpay_payment_id || 'Unpaid'}
                      </p>
                    </div>
                    {o.payment_status !== 'Paid (Razorpay)' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/admin/prompts/orders/${o.id}/grant-access`, {
                            method: 'POST',
                          });
                          onSuccess(`Unlocked order ${o.order_number}`);
                          await loadAll();
                        }}
                        className="inline-flex items-center gap-1 rounded bg-[#121719] dark:bg-[#D4AF37] px-2.5 py-1 text-[#F5F0E6] dark:text-[#0A0D0E] font-medium cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Verify &amp; Unlock</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Customers & Reviews */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-5 space-y-3 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
              <h3 className="font-display text-lg font-semibold">Customers ({customers.length})</h3>
              <div className="space-y-2 text-xs max-h-60 overflow-y-auto">
                {customers.map((c) => (
                  <div key={c.id} className="flex justify-between border-b border-[#EFE9DA]/60 dark:border-[#D4AF37]/10 pb-1.5">
                    <span>
                      <strong>{c.full_name}</strong> ({c.email})
                    </span>
                    <span className="tabular-nums text-[#6E685D]">
                      {c.unlocked_prompts} prompts · ₹{c.total_spent}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-5 space-y-3 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
              <h3 className="font-display text-lg font-semibold">Customer Reviews ({reviews.length})</h3>
              <div className="space-y-2 text-xs max-h-60 overflow-y-auto">
                {reviews.map((r) => (
                  <div key={r.id} className="flex items-start justify-between gap-2 border-b border-[#EFE9DA]/60 dark:border-[#D4AF37]/10 pb-2">
                    <div>
                      <p className="font-semibold">
                        <Star className="inline h-3 w-3 text-[#D4AF37] fill-[#D4AF37] mr-1" />
                        {r.rating}.0 · {r.customer_name} on {r.prompt_title}
                      </p>
                      <p className="text-[#4B463D] dark:text-[#B5AFA4]">{r.comment}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/admin/prompts/reviews/${r.id}`, { method: 'DELETE' });
                        await loadAll();
                      }}
                      className="text-red-600 shrink-0 cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Audit Logs */}
          <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-5 space-y-2 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
            <h3 className="font-display text-lg font-semibold">Marketplace Security &amp; Audit Logs</h3>
            <div className="space-y-1 text-[11px] font-mono max-h-48 overflow-y-auto text-[#4B463D] dark:text-[#B5AFA4]">
              {logs.map((lg) => (
                <p key={lg.id}>
                  [{lg.created_at}] {lg.actor_role} ({lg.actor_email}) · {lg.action} · {lg.target_type}#{lg.target_id}
                </p>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
