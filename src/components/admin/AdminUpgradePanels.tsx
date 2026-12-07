import { useEffect, useState, type FormEvent } from 'react';
import { ExternalLink, Trash2, Upload } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import { formatCurrency } from '../../shared/pricing.ts';
import type {
  FaqItem,
  InvitationCategory,
  InvitationDesign,
  InvitationFormatKey,
  SeoRedirect,
  SocialGalleryItem,
  SocialLink,
  ThemeSettings,
  WhatsappSettings,
} from '../../shared/types.ts';

interface AdminUpgradePanelsProps {
  section: string;
  invitationCategories: InvitationCategory[];
  invitations: InvitationDesign[];
  socialLinks: SocialLink[];
  socialGallery: SocialGalleryItem[];
  faqs: FaqItem[];
  seoRedirects: SeoRedirect[];
  whatsappInquiries: Array<{
    id: number;
    context_type: string;
    context_label: string;
    page_path: string;
    message_preview: string;
    created_at: string;
  }>;
  whatsappSettings: WhatsappSettings;
  themeSettings: ThemeSettings;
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

const ALL_FORMATS: InvitationFormatKey[] = ['digital', 'printable', 'animated', 'video', 'custom'];

export function AdminUpgradePanels({
  section,
  invitationCategories,
  invitations,
  socialLinks,
  socialGallery,
  faqs,
  seoRedirects,
  whatsappInquiries,
  whatsappSettings,
  themeSettings,
  onRefresh,
  onError,
  onSuccess,
}: AdminUpgradePanelsProps) {
  // Invitations state
  const [newInvCat, setNewInvCat] = useState({ name: '', description: '' });
  const [editingInvId, setEditingInvId] = useState<number | null>(null);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [invForm, setInvForm] = useState({
    category_id: invitationCategories[0]?.id || 1,
    title: '',
    short_description: '',
    full_description: '',
    style_tag: 'Royal Editorial',
    orientation: 'portrait' as 'portrait' | 'landscape',
    supported_formats: ['digital', 'printable'] as InvitationFormatKey[],
    digitalPrice: '45',
    printablePrice: '75',
    animatedPrice: '120',
    videoPrice: '165',
    pricing_mode: 'fixed' as InvitationDesign['pricing_mode'],
    base_price: '45',
    delivery_days: '3',
    extra_revision_fee: '20',
    urgent_delivery_available: true,
    urgent_delivery_fee: '35',
    preview_image: '/src/assets/images/invitation_royal_wedding_1795840784129.jpg',
    image_alt: '',
    seo_title: '',
    seo_description: '',
    focus_keyword: '',
    is_featured: false,
    is_published: true,
    is_available: true,
  });

  // Social state
  const [socialForm, setSocialForm] = useState({
    platform: 'instagram',
    label: 'Instagram',
    url: '',
    handle: '',
  });
  const [galleryForm, setGalleryForm] = useState({
    platform: 'instagram',
    title: '',
    caption: '',
    image_url: '',
    post_url: '',
  });

  // WhatsApp & Theme state
  const [waForm, setWaForm] = useState<WhatsappSettings>(whatsappSettings);
  const [themeForm, setThemeForm] = useState<ThemeSettings>(themeSettings);

  useEffect(() => {
    setWaForm(whatsappSettings);
  }, [whatsappSettings]);

  useEffect(() => {
    setThemeForm(themeSettings);
  }, [themeSettings]);

  // FAQs & Redirects state
  const [faqForm, setFaqForm] = useState({ category: 'General', question: '', answer: '' });
  const [redirForm, setRedirForm] = useState({ from_path: '', to_path: '', status_code: 301 });

  const uploadAdminImage = async (file: File | undefined, onDone: (url: string) => void) => {
    if (!file) return;
    setUploadingImg(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      fd.append('purpose', 'invitation_media');
      const res = await apiFetch<{ url: string }>('/api/admin/upload-public-image', {
        method: 'POST',
        body: fd,
      });
      onDone(res.url);
      onSuccess('Image uploaded successfully.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploadingImg(false);
    }
  };

  if (section === 'invitations') {
    const loadInvIntoForm = (inv: InvitationDesign) => {
      setEditingInvId(inv.id);
      setInvForm({
        category_id: inv.category_id,
        title: inv.title,
        short_description: inv.short_description,
        full_description: inv.full_description,
        style_tag: inv.style_tag,
        orientation: inv.orientation,
        supported_formats: inv.supported_formats,
        digitalPrice: inv.format_prices.digital ? String(inv.format_prices.digital) : '',
        printablePrice: inv.format_prices.printable ? String(inv.format_prices.printable) : '',
        animatedPrice: inv.format_prices.animated ? String(inv.format_prices.animated) : '',
        videoPrice: inv.format_prices.video ? String(inv.format_prices.video) : '',
        pricing_mode: inv.pricing_mode,
        base_price: inv.base_price !== null ? String(inv.base_price) : '',
        delivery_days: inv.delivery_days !== null ? String(inv.delivery_days) : '3',
        extra_revision_fee: String(inv.extra_revision_fee),
        urgent_delivery_available: inv.urgent_delivery_available === 1,
        urgent_delivery_fee: String(inv.urgent_delivery_fee),
        preview_image: inv.preview_image || '',
        image_alt: inv.image_alt || '',
        seo_title: inv.seo_title || '',
        seo_description: inv.seo_description || '',
        focus_keyword: inv.focus_keyword || '',
        is_featured: inv.is_featured === 1,
        is_published: inv.is_published === 1,
        is_available: inv.is_available === 1,
      });
    };

    const handleSaveInvitation = async (e: FormEvent) => {
      e.preventDefault();
      try {
        const format_prices: Partial<Record<InvitationFormatKey, number>> = {};
        if (invForm.digitalPrice) format_prices.digital = Number(invForm.digitalPrice);
        if (invForm.printablePrice) format_prices.printable = Number(invForm.printablePrice);
        if (invForm.animatedPrice) format_prices.animated = Number(invForm.animatedPrice);
        if (invForm.videoPrice) format_prices.video = Number(invForm.videoPrice);

        const payload = {
          category_id: Number(invForm.category_id),
          title: invForm.title,
          short_description: invForm.short_description,
          full_description: invForm.full_description,
          style_tag: invForm.style_tag,
          orientation: invForm.orientation,
          supported_formats: invForm.supported_formats,
          format_prices,
          pricing_mode: invForm.pricing_mode,
          base_price: invForm.base_price === '' ? null : Number(invForm.base_price),
          delivery_days: invForm.delivery_days ? Number(invForm.delivery_days) : 3,
          extra_revision_fee: Number(invForm.extra_revision_fee) || 0,
          urgent_delivery_available: invForm.urgent_delivery_available,
          urgent_delivery_fee: Number(invForm.urgent_delivery_fee) || 0,
          preview_image: invForm.preview_image || null,
          image_alt: invForm.image_alt,
          seo_title: invForm.seo_title,
          seo_description: invForm.seo_description,
          focus_keyword: invForm.focus_keyword,
          is_featured: invForm.is_featured,
          is_published: invForm.is_published,
          is_available: invForm.is_available,
        };

        if (editingInvId) {
          await apiFetch(`/api/admin/invitations/${editingInvId}`, {
            method: 'PUT',
            json: payload,
          });
          onSuccess('Invitation design updated.');
        } else {
          await apiFetch('/api/admin/invitations', { method: 'POST', json: payload });
          onSuccess('New invitation design added.');
        }
        setEditingInvId(null);
        await onRefresh();
      } catch (err) {
        onError(err instanceof Error ? err.message : 'Failed to save invitation.');
      }
    };

    return (
      <div className="space-y-8">
        {/* Invitation Form */}
        <form onSubmit={handleSaveInvitation} className={`${CARD_CLS} space-y-4`}>
          <h2 className="font-display text-2xl font-semibold">
            {editingInvId ? 'Edit Invitation Design' : 'Add Invitation Suite / Template'}
          </h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className="block text-xs font-medium mb-1">Category *</label>
              <select
                value={invForm.category_id}
                onChange={(e) => setInvForm({ ...invForm, category_id: Number(e.target.value) })}
                className={INPUT_CLS}
              >
                {invitationCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Design Title *</label>
              <input
                type="text"
                required
                value={invForm.title}
                onChange={(e) => setInvForm({ ...invForm, title: e.target.value })}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Style Tag</label>
              <input
                type="text"
                value={invForm.style_tag}
                onChange={(e) => setInvForm({ ...invForm, style_tag: e.target.value })}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Pricing Mode</label>
              <select
                value={invForm.pricing_mode}
                onChange={(e) =>
                  setInvForm({
                    ...invForm,
                    pricing_mode: e.target.value as InvitationDesign['pricing_mode'],
                  })
                }
                className={INPUT_CLS}
              >
                <option value="fixed">Format / Fixed Pricing</option>
                <option value="starting_from">Starting From</option>
                <option value="quote_only">Request Custom Quote</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Base Price (USD)</label>
              <input
                type="number"
                step="0.01"
                value={invForm.base_price}
                onChange={(e) => setInvForm({ ...invForm, base_price: e.target.value })}
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Specimen Photo</label>
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs">
                <Upload className="h-3.5 w-3.5 text-[#D4AF37]" />
                <span>{uploadingImg ? 'Uploading...' : 'Upload Specimen'}</span>
                <input
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp"
                  onChange={(e) =>
                    uploadAdminImage(e.target.files?.[0], (url) =>
                      setInvForm((prev) => ({ ...prev, preview_image: url }))
                    )
                  }
                  className="sr-only"
                />
              </label>
            </div>
            <div className="md:col-span-3">
              <label className="block text-xs font-medium mb-1">Short Description</label>
              <input
                type="text"
                value={invForm.short_description}
                onChange={(e) => setInvForm({ ...invForm, short_description: e.target.value })}
                className={INPUT_CLS}
              />
            </div>
          </div>

          {/* Format Prices */}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 pt-2 border-t border-[#E5DEC9] dark:border-[#D4AF37]/15">
            <div>
              <label className="block text-xs font-medium mb-1">Digital Price ($)</label>
              <input
                type="number"
                step="0.01"
                value={invForm.digitalPrice}
                onChange={(e) => setInvForm({ ...invForm, digitalPrice: e.target.value })}
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Print-Ready Price ($)</label>
              <input
                type="number"
                step="0.01"
                value={invForm.printablePrice}
                onChange={(e) => setInvForm({ ...invForm, printablePrice: e.target.value })}
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Animated Video ($)</label>
              <input
                type="number"
                step="0.01"
                value={invForm.animatedPrice}
                onChange={(e) => setInvForm({ ...invForm, animatedPrice: e.target.value })}
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Full Video Invite ($)</label>
              <input
                type="number"
                step="0.01"
                value={invForm.videoPrice}
                onChange={(e) => setInvForm({ ...invForm, videoPrice: e.target.value })}
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-4 text-xs">
            <span className="font-semibold">Supported Formats:</span>
            {ALL_FORMATS.map((fmt) => (
              <label key={fmt} className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={invForm.supported_formats.includes(fmt)}
                  onChange={() =>
                    setInvForm((prev) => ({
                      ...prev,
                      supported_formats: prev.supported_formats.includes(fmt)
                        ? prev.supported_formats.filter((x) => x !== fmt)
                        : [...prev.supported_formats, fmt],
                    }))
                  }
                />
                <span className="capitalize">{fmt}</span>
              </label>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <input
              type="text"
              placeholder="SEO Title override"
              value={invForm.seo_title}
              onChange={(e) => setInvForm({ ...invForm, seo_title: e.target.value })}
              className={INPUT_CLS}
            />
            <input
              type="text"
              placeholder="SEO Focus Keyword"
              value={invForm.focus_keyword}
              onChange={(e) => setInvForm({ ...invForm, focus_keyword: e.target.value })}
              className={INPUT_CLS}
            />
            <input
              type="text"
              placeholder="Image Alt Text"
              value={invForm.image_alt}
              onChange={(e) => setInvForm({ ...invForm, image_alt: e.target.value })}
              className={INPUT_CLS}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-4 text-xs">
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={invForm.is_featured}
                  onChange={(e) => setInvForm({ ...invForm, is_featured: e.target.checked })}
                />
                <span>Featured on Home</span>
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={invForm.is_published}
                  onChange={(e) => setInvForm({ ...invForm, is_published: e.target.checked })}
                />
                <span>Published</span>
              </label>
            </div>
            <div className="flex gap-2">
              {editingInvId && (
                <button
                  type="button"
                  onClick={() => setEditingInvId(null)}
                  className="rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 px-4 py-2 text-xs cursor-pointer"
                >
                  Cancel
                </button>
              )}
              <button type="submit" className={BTN_PRIMARY}>
                {editingInvId ? 'Save Invitation Changes' : 'Create Invitation'}
              </button>
            </div>
          </div>
        </form>

        {/* Invitations Table */}
        <div className="rounded-xl bg-white/95 dark:bg-[#121719] overflow-x-auto shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E5DEC9]/60 dark:border-[#D4AF37]/10 bg-[#EFE9DA]/80 dark:bg-[#171D20] text-[#4B463D] dark:text-[#B5AFA4]">
              <tr>
                <th className="px-4 py-3 font-medium">Invitation</th>
                <th className="px-4 py-3 font-medium">Category</th>
                <th className="px-4 py-3 font-medium">Formats</th>
                <th className="px-4 py-3 font-medium text-right">Base Rate</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFE9DA]/60 dark:divide-[#D4AF37]/10">
              {invitations.map((inv) => (
                <tr key={inv.id}>
                  <td className="px-4 py-3 font-medium">{inv.title}</td>
                  <td className="px-4 py-3 text-[#4B463D] dark:text-[#B5AFA4]">{inv.category_name}</td>
                  <td className="px-4 py-3 font-mono">{inv.supported_formats.join(', ')}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">
                    {inv.base_price !== null ? formatCurrency(inv.base_price) : 'Quote'}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/admin/invitations/${inv.id}`, {
                          method: 'PUT',
                          json: { is_published: inv.is_published ? 0 : 1 },
                        });
                        await onRefresh();
                      }}
                      className="underline cursor-pointer"
                    >
                      {inv.is_published ? 'Published' : 'Hidden'}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-right space-x-3">
                    <button
                      type="button"
                      onClick={() => loadInvIntoForm(inv)}
                      className="text-[#8E6822] dark:text-[#D4AF37] hover:underline cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/admin/invitations/${inv.id}`, { method: 'DELETE' });
                        onSuccess('Invitation deleted.');
                        await onRefresh();
                      }}
                      className="text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Invitation Categories */}
        <div className={`${CARD_CLS} space-y-4`}>
          <h3 className="font-display text-xl font-semibold">Invitation Categories</h3>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiFetch('/api/admin/invitation-categories', {
                  method: 'POST',
                  json: newInvCat,
                });
                setNewInvCat({ name: '', description: '' });
                onSuccess('Invitation category added.');
                await onRefresh();
              } catch (err) {
                onError(err instanceof Error ? err.message : 'Failed to create category.');
              }
            }}
            className="grid grid-cols-1 gap-3 md:grid-cols-3"
          >
            <input
              type="text"
              required
              placeholder="Category Name"
              value={newInvCat.name}
              onChange={(e) => setNewInvCat({ ...newInvCat, name: e.target.value })}
              className={INPUT_CLS}
            />
            <input
              type="text"
              placeholder="Description"
              value={newInvCat.description}
              onChange={(e) => setNewInvCat({ ...newInvCat, description: e.target.value })}
              className={INPUT_CLS}
            />
            <button type="submit" className={BTN_PRIMARY}>
              Add Invitation Category
            </button>
          </form>

          <div className="divide-y divide-[#EFE9DA] dark:divide-[#D4AF37]/15 text-xs">
            {invitationCategories.map((c) => (
              <div key={c.id} className="flex items-center justify-between py-2.5">
                <div>
                  <span className="font-semibold">{c.name}</span>
                  <span className="ml-2 text-[#6E685D] dark:text-[#B5AFA4]">/invitations/category/{c.slug}</span>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await apiFetch(`/api/admin/invitation-categories/${c.id}`, {
                      method: 'PUT',
                      json: { ...c, is_active: c.is_active ? 0 : 1 },
                    });
                    await onRefresh();
                  }}
                  className="underline cursor-pointer"
                >
                  {c.is_active ? 'Enabled' : 'Disabled'}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (section === 'social') {
    return (
      <div className="space-y-8">
        {/* Social Links Manager */}
        <div className={`${CARD_CLS} space-y-4`}>
          <h2 className="font-display text-2xl font-semibold">Social Media Profiles</h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiFetch('/api/admin/social-links', { method: 'POST', json: socialForm });
                setSocialForm({ platform: 'instagram', label: 'Instagram', url: '', handle: '' });
                onSuccess('Social link added.');
                await onRefresh();
              } catch (err) {
                onError(err instanceof Error ? err.message : 'Failed to add social link.');
              }
            }}
            className="grid grid-cols-1 gap-3 md:grid-cols-4 items-end"
          >
            <div>
              <label className="block text-xs font-medium mb-1">Platform</label>
              <select
                value={socialForm.platform}
                onChange={(e) =>
                  setSocialForm({
                    ...socialForm,
                    platform: e.target.value,
                    label: e.target.options[e.target.selectedIndex].text,
                  })
                }
                className={INPUT_CLS}
              >
                <option value="instagram">Instagram</option>
                <option value="facebook">Facebook</option>
                <option value="youtube">YouTube</option>
                <option value="linkedin">LinkedIn</option>
                <option value="pinterest">Pinterest</option>
                <option value="behance">Behance</option>
                <option value="whatsapp">WhatsApp Channel</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Profile URL *</label>
              <input
                type="url"
                required
                placeholder="https://instagram.com/..."
                value={socialForm.url}
                onChange={(e) => setSocialForm({ ...socialForm, url: e.target.value })}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Handle (optional)</label>
              <input
                type="text"
                placeholder="@bookcraftstudio"
                value={socialForm.handle}
                onChange={(e) => setSocialForm({ ...socialForm, handle: e.target.value })}
                className={INPUT_CLS}
              />
            </div>
            <button type="submit" className={BTN_PRIMARY}>
              Add Profile
            </button>
          </form>

          <div className="divide-y divide-[#EFE9DA] dark:divide-[#D4AF37]/15 text-xs">
            {socialLinks.map((link) => (
              <div key={link.id} className="flex items-center justify-between py-2.5 gap-3">
                <div className="min-w-0">
                  <span className="font-semibold uppercase text-[#8E6822] dark:text-[#D4AF37] mr-2">
                    {link.platform}
                  </span>
                  <span className="font-medium">{link.handle || link.label}</span>
                  <span className="ml-2 text-[#6E685D] dark:text-[#B5AFA4] truncate">
                    {link.url}
                  </span>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch(`/api/admin/social-links/${link.id}`, {
                        method: 'PUT',
                        json: { ...link, is_active: link.is_active ? 0 : 1 },
                      });
                      await onRefresh();
                    }}
                    className="underline cursor-pointer"
                  >
                    {link.is_active ? 'Visible' : 'Hidden'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch(`/api/admin/social-links/${link.id}`, { method: 'DELETE' });
                      onSuccess('Social profile removed.');
                      await onRefresh();
                    }}
                    className="text-red-600 dark:text-red-400 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Social Showcase Gallery */}
        <div className={`${CARD_CLS} space-y-4`}>
          <h3 className="font-display text-xl font-semibold">Social Showcase Gallery (Optional Homepage Grid)</h3>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiFetch('/api/admin/social-gallery', { method: 'POST', json: galleryForm });
                setGalleryForm({ platform: 'instagram', title: '', caption: '', image_url: '', post_url: '' });
                onSuccess('Social showcase post added.');
                await onRefresh();
              } catch (err) {
                onError(err instanceof Error ? err.message : 'Failed to add social post.');
              }
            }}
            className="grid grid-cols-1 gap-3 md:grid-cols-3"
          >
            <input
              type="text"
              required
              placeholder="Post Title"
              value={galleryForm.title}
              onChange={(e) => setGalleryForm({ ...galleryForm, title: e.target.value })}
              className={INPUT_CLS}
            />
            <input
              type="text"
              placeholder="Post Link URL (optional)"
              value={galleryForm.post_url}
              onChange={(e) => setGalleryForm({ ...galleryForm, post_url: e.target.value })}
              className={INPUT_CLS}
            />
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs">
              <Upload className="h-3.5 w-3.5 text-[#D4AF37]" />
              <span>{galleryForm.image_url ? 'Photo Uploaded' : 'Upload Highlight Photo'}</span>
              <input
                type="file"
                accept=".png,.jpg,.jpeg,.webp"
                onChange={(e) =>
                  uploadAdminImage(e.target.files?.[0], (url) =>
                    setGalleryForm((prev) => ({ ...prev, image_url: url }))
                  )
                }
                className="sr-only"
              />
            </label>
            <input
              type="text"
              placeholder="Caption"
              value={galleryForm.caption}
              onChange={(e) => setGalleryForm({ ...galleryForm, caption: e.target.value })}
              className={`${INPUT_CLS} md:col-span-2`}
            />
            <button type="submit" className={BTN_PRIMARY}>
              Add Showcase Post
            </button>
          </form>

          {socialGallery.length > 0 && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {socialGallery.map((g) => (
                <div
                  key={g.id}
                  className="flex items-center justify-between rounded-xl bg-[#FAF7F0]/90 dark:bg-[#0A0D0E] p-3 text-xs"
                >
                  <div>
                    <p className="font-semibold">{g.title}</p>
                    <p className="text-[#6E685D] dark:text-[#B5AFA4] uppercase">{g.platform}</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch(`/api/admin/social-gallery/${g.id}`, { method: 'DELETE' });
                      await onRefresh();
                    }}
                    className="text-red-600 dark:text-red-400 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (section === 'whatsapp-theme') {
    return (
      <div className="space-y-8">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await apiFetch('/api/admin/site-settings', {
                method: 'PUT',
                json: { whatsappSettings: waForm, themeSettings: themeForm },
              });
              onSuccess('WhatsApp integration & theme preferences saved.');
              await onRefresh();
            } catch (err) {
              onError(err instanceof Error ? err.message : 'Failed to save settings.');
            }
          }}
          className={`${CARD_CLS} space-y-6`}
        >
          <div>
            <h2 className="font-display text-2xl font-semibold">
              WhatsApp Consultation & Floating Button
            </h2>
            <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">
              When enabled with a valid business WhatsApp number, the floating consultation button opens WhatsApp with context-aware templates.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="flex items-center justify-between gap-4 rounded-xl bg-[#FAF7F0]/90 dark:bg-[#0A0D0E] px-4 py-3 md:col-span-2">
              <div>
                <p className="text-xs font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                  WhatsApp Toggle across Storefront
                </p>
                <p className="text-[11px] text-[#6E685D] dark:text-[#B5AFA4]">
                  Show the header &amp; floating WhatsApp concierge toggle to visitors.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={waForm.enabled}
                aria-label="Toggle WhatsApp integration"
                onClick={() => setWaForm({ ...waForm, enabled: !waForm.enabled })}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                  waForm.enabled
                    ? 'border-emerald-500 bg-emerald-600'
                    : 'border-[#D8CEB8] dark:border-[#D4AF37]/35 bg-[#D8CEB8] dark:bg-[#242A2D]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                    waForm.enabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={waForm.trackInquiries}
                onChange={(e) => setWaForm({ ...waForm, trackInquiries: e.target.checked })}
              />
              <span>Track WhatsApp Click Inquiries</span>
            </label>
            <div>
              <label className="block text-xs font-medium mb-1">Business WhatsApp Number (E.164 digits)</label>
              <input
                type="text"
                placeholder="+919876543210"
                value={waForm.phoneNumber}
                onChange={(e) => setWaForm({ ...waForm, phoneNumber: e.target.value })}
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Screen Corner Position</label>
              <select
                value={waForm.position}
                onChange={(e) =>
                  setWaForm({
                    ...waForm,
                    position: e.target.value as 'bottom-right' | 'bottom-left',
                  })
                }
                className={INPUT_CLS}
              >
                <option value="bottom-right">Bottom Right</option>
                <option value="bottom-left">Bottom Left</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Availability Notice (shown in Footer)</label>
              <input
                type="text"
                value={waForm.availabilityText}
                onChange={(e) => setWaForm({ ...waForm, availabilityText: e.target.value })}
                className={INPUT_CLS}
              />
            </div>
            <div className="md:col-span-3">
              <label className="block text-xs font-medium mb-1">Default General Inquiry Template</label>
              <input
                type="text"
                value={waForm.defaultMessage}
                onChange={(e) => setWaForm({ ...waForm, defaultMessage: e.target.value })}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">
                Service Template ({'{{title}}'}, {'{{url}}'})
              </label>
              <input
                type="text"
                value={waForm.serviceMessageTemplate}
                onChange={(e) => setWaForm({ ...waForm, serviceMessageTemplate: e.target.value })}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">
                Product Template ({'{{title}}'}, {'{{url}}'})
              </label>
              <input
                type="text"
                value={waForm.productMessageTemplate}
                onChange={(e) => setWaForm({ ...waForm, productMessageTemplate: e.target.value })}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">
                Invitation Template ({'{{title}}'}, {'{{url}}'})
              </label>
              <input
                type="text"
                value={waForm.invitationMessageTemplate}
                onChange={(e) =>
                  setWaForm({ ...waForm, invitationMessageTemplate: e.target.value })
                }
                className={INPUT_CLS}
              />
            </div>
          </div>

          <div className="border-t border-[#E5DEC9] dark:border-[#D4AF37]/20 pt-5 space-y-4">
            <h3 className="font-display text-xl font-semibold">Website Default Theme Configuration</h3>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 items-center">
              <div>
                <label className="block text-xs font-medium mb-1">First-Visit Theme Policy</label>
                <select
                  value={themeForm.defaultTheme}
                  onChange={(e) =>
                    setThemeForm({
                      ...themeForm,
                      defaultTheme: e.target.value as ThemeSettings['defaultTheme'],
                    })
                  }
                  className={INPUT_CLS}
                >
                  <option value="system">Respect Device System Theme (Recommended)</option>
                  <option value="dark">Royal Dark Theme (Midnight Navy & Gold)</option>
                  <option value="light">Editorial Light Theme (Warm Ivory & Charcoal)</option>
                </select>
              </div>
              <label className="flex items-center gap-2 text-xs font-medium pt-4">
                <input
                  type="checkbox"
                  checked={themeForm.allowUserToggle}
                  onChange={(e) =>
                    setThemeForm({ ...themeForm, allowUserToggle: e.target.checked })
                  }
                />
                <span>Show Sun/Moon Theme Toggle in Top Navigation</span>
              </label>
            </div>
          </div>

          <button type="submit" className={BTN_PRIMARY}>
            Save WhatsApp & Theme Settings
          </button>
        </form>

        <div className="rounded-xl bg-white/95 dark:bg-[#121719] p-5 space-y-3 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
          <h3 className="font-display text-xl font-semibold">Recent WhatsApp Click Inquiries</h3>
          {whatsappInquiries.length === 0 ? (
            <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">
              No tracked WhatsApp clicks recorded yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E5DEC9]/60 dark:border-[#D4AF37]/10 text-[#6E685D] dark:text-[#B5AFA4]">
                  <tr>
                    <th className="py-2 pr-4 font-medium">Context</th>
                    <th className="py-2 pr-4 font-medium">Page</th>
                    <th className="py-2 pr-4 font-medium">Preview</th>
                    <th className="py-2 text-right font-medium">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE9DA]/60 dark:divide-[#D4AF37]/10">
                  {whatsappInquiries.map((q) => (
                    <tr key={q.id}>
                      <td className="py-2 pr-4 font-medium">{q.context_label || q.context_type}</td>
                      <td className="py-2 pr-4 font-mono">{q.page_path}</td>
                      <td className="py-2 pr-4 truncate max-w-xs">{q.message_preview}</td>
                      <td className="py-2 text-right font-mono tabular-nums text-[#6E685D] dark:text-[#B5AFA4]">
                        {new Date(q.created_at).toLocaleString()}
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

  // FAQs, Redirects & Technical SEO Endpoints
  return (
    <div className="space-y-8">
      <div className={`${CARD_CLS} flex flex-wrap items-center justify-between gap-4`}>
        <div>
          <h2 className="font-display text-2xl font-semibold">Technical SEO Endpoints</h2>
          <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">
            Dynamic database-driven XML sitemap and crawl directives served live at studio root.
          </p>
        </div>
        <div className="flex gap-3 text-xs">
          <a
            href="/sitemap.xml"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D4AF37]/50 px-3.5 py-2 font-mono hover:bg-[#D4AF37]/10"
          >
            <span>/sitemap.xml</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <a
            href="/robots.txt"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D4AF37]/50 px-3.5 py-2 font-mono hover:bg-[#D4AF37]/10"
          >
            <span>/robots.txt</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      {/* FAQs CRUD */}
      <div className={`${CARD_CLS} space-y-4`}>
        <h3 className="font-display text-xl font-semibold">Studio FAQs & FAQPage Schema</h3>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await apiFetch('/api/admin/faqs', { method: 'POST', json: faqForm });
              setFaqForm({ category: 'General', question: '', answer: '' });
              onSuccess('FAQ published and added to FAQPage schema.');
              await onRefresh();
            } catch (err) {
              onError(err instanceof Error ? err.message : 'Failed to save FAQ.');
            }
          }}
          className="space-y-3"
        >
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <input
              type="text"
              placeholder="Category"
              value={faqForm.category}
              onChange={(e) => setFaqForm({ ...faqForm, category: e.target.value })}
              className={INPUT_CLS}
            />
            <input
              type="text"
              required
              placeholder="Question *"
              value={faqForm.question}
              onChange={(e) => setFaqForm({ ...faqForm, question: e.target.value })}
              className={`${INPUT_CLS} md:col-span-2`}
            />
          </div>
          <textarea
            rows={2}
            required
            placeholder="Clear editorial answer *"
            value={faqForm.answer}
            onChange={(e) => setFaqForm({ ...faqForm, answer: e.target.value })}
            className={INPUT_CLS}
          />
          <button type="submit" className={BTN_PRIMARY}>
            Publish FAQ
          </button>
        </form>

        <div className="divide-y divide-[#EFE9DA] dark:divide-[#D4AF37]/15 text-xs">
          {faqs.map((f) => (
            <div key={f.id} className="flex items-start justify-between gap-4 py-3">
              <div>
                <p className="font-semibold">{f.question}</p>
                <p className="mt-1 text-[#4B463D] dark:text-[#B5AFA4]">{f.answer}</p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await apiFetch(`/api/admin/faqs/${f.id}`, { method: 'DELETE' });
                  onSuccess('FAQ removed.');
                  await onRefresh();
                }}
                className="text-red-600 dark:text-red-400 shrink-0 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* SEO Redirects */}
      <div className={`${CARD_CLS} space-y-4`}>
        <h3 className="font-display text-xl font-semibold">301 / 302 URL Redirect Rules</h3>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await apiFetch('/api/admin/seo-redirects', { method: 'POST', json: redirForm });
              setRedirForm({ from_path: '', to_path: '', status_code: 301 });
              onSuccess('Redirect rule saved.');
              await onRefresh();
            } catch (err) {
              onError(err instanceof Error ? err.message : 'Failed to create redirect.');
            }
          }}
          className="grid grid-cols-1 gap-3 md:grid-cols-4"
        >
          <input
            type="text"
            required
            placeholder="/old-path"
            value={redirForm.from_path}
            onChange={(e) => setRedirForm({ ...redirForm, from_path: e.target.value })}
            className={`${INPUT_CLS} font-mono`}
          />
          <input
            type="text"
            required
            placeholder="/new-path"
            value={redirForm.to_path}
            onChange={(e) => setRedirForm({ ...redirForm, to_path: e.target.value })}
            className={`${INPUT_CLS} font-mono`}
          />
          <select
            value={redirForm.status_code}
            onChange={(e) =>
              setRedirForm({ ...redirForm, status_code: Number(e.target.value) })
            }
            className={INPUT_CLS}
          >
            <option value={301}>301 Permanent</option>
            <option value={302}>302 Temporary</option>
          </select>
          <button type="submit" className={BTN_PRIMARY}>
            Add Redirect
          </button>
        </form>

        {seoRedirects.length > 0 && (
          <div className="divide-y divide-[#EFE9DA] dark:divide-[#D4AF37]/15 text-xs">
            {seoRedirects.map((r) => (
              <div key={r.id} className="flex items-center justify-between py-2.5">
                <span className="font-mono">
                  [{r.status_code}] {r.from_path} → {r.to_path}
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    await apiFetch(`/api/admin/seo-redirects/${r.id}`, { method: 'DELETE' });
                    onSuccess('Redirect deleted.');
                    await onRefresh();
                  }}
                  className="text-red-600 dark:text-red-400 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
