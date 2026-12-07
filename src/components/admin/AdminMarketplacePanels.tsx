import { useEffect, useState, type FormEvent } from 'react';
import { Check, Crosshair, ExternalLink, MapPin, Plus, Trash2, Upload } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import type {
  AboutSettings,
  AnnouncementSettings,
  ContactInquiry,
  ContactSettings,
  HomepageSettings,
  NewsletterSubscriber,
  PortfolioItem,
  PoliciesSettings,
  StorePaymentSettings,
  StudioGalleryItem,
  StudioTeamMember,
  TestimonialItem,
} from '../../shared/types.ts';

interface AdminMarketplacePanelsProps {
  section: string;
  announcementSettings: AnnouncementSettings;
  homepageSettings: HomepageSettings;
  aboutSettings: AboutSettings;
  contactSettings: ContactSettings;
  policiesSettings: PoliciesSettings;
  storePaymentSettings?: StorePaymentSettings;
  testimonials: TestimonialItem[];
  studioGallery: StudioGalleryItem[];
  teamMembers: StudioTeamMember[];
  contactInquiries: ContactInquiry[];
  newsletterSubscribers: NewsletterSubscriber[];
  onRefresh: () => Promise<void>;
  onError: (msg: string) => void;
  onSuccess: (msg: string) => void;
}

const CARD_CLS =
  'rounded-xl bg-white/95 dark:bg-[#121719] p-6 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]';
const INPUT_CLS =
  'mt-1 w-full rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-sm text-[#14181A] dark:text-[#F5F0E6] focus:border-[#D4AF37] focus:outline-none';
const LABEL_CLS = 'block text-xs font-medium text-[#14181A] dark:text-[#DFD9CE]';
const BTN_PRIMARY =
  'rounded-md bg-[#121719] dark:bg-[#D4AF37] px-5 py-2.5 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] hover:bg-[#1E2528] dark:hover:bg-[#E2C05B] cursor-pointer';

export function AdminMarketplacePanels({
  section,
  announcementSettings,
  homepageSettings,
  aboutSettings,
  contactSettings,
  policiesSettings,
  storePaymentSettings,
  testimonials,
  studioGallery,
  teamMembers,
  contactInquiries,
  newsletterSubscribers,
  onRefresh,
  onError,
  onSuccess,
}: AdminMarketplacePanelsProps) {
  const [annForm, setAnnForm] = useState<AnnouncementSettings>(announcementSettings);
  const [homeForm, setHomeForm] = useState<HomepageSettings>(homepageSettings);
  const [aboutForm, setAboutForm] = useState<AboutSettings>(aboutSettings);
  const [contactForm, setContactForm] = useState<ContactSettings>(contactSettings);
  const [latInput, setLatInput] = useState(
    contactSettings.lat !== null && contactSettings.lat !== undefined ? String(contactSettings.lat) : ''
  );
  const [lngInput, setLngInput] = useState(
    contactSettings.lng !== null && contactSettings.lng !== undefined ? String(contactSettings.lng) : ''
  );
  const [policyForm, setPolicyForm] = useState<PoliciesSettings>(policiesSettings);
  const [storePayForm, setStorePayForm] = useState<StorePaymentSettings>(
    storePaymentSettings || {
      codEnabled: true,
      codMaxAmount: 5000,
      freeShippingThreshold: 499,
      shippingFeeInr: 49,
    }
  );

  useEffect(() => {
    setAnnForm(announcementSettings);
    setHomeForm(homepageSettings);
    setAboutForm(aboutSettings);
    setContactForm(contactSettings);
    setLatInput(
      contactSettings.lat !== null && contactSettings.lat !== undefined ? String(contactSettings.lat) : ''
    );
    setLngInput(
      contactSettings.lng !== null && contactSettings.lng !== undefined ? String(contactSettings.lng) : ''
    );
    setPolicyForm(policiesSettings);
    if (storePaymentSettings) {
      setStorePayForm(storePaymentSettings);
    }
  }, [
    announcementSettings,
    homepageSettings,
    aboutSettings,
    contactSettings,
    policiesSettings,
    storePaymentSettings,
  ]);

  // Gallery / Team / Testimonial forms
  const [galleryForm, setGalleryForm] = useState({
    title: '',
    caption: '',
    image_url: '/src/assets/images/hero_studio_desk_1795839504365.jpg',
    sort_order: '0',
  });
  const [teamForm, setTeamForm] = useState({
    full_name: '',
    role_title: '',
    bio: '',
    photo_url: '',
    sort_order: '0',
  });
  const [testimonialForm, setTestimonialForm] = useState({
    client_name: '',
    client_role: '',
    project_type: 'Book Cover Design',
    quote: '',
    is_approved: true,
    is_published: true,
    sort_order: '0',
  });
  const [inquiryEdits, setInquiryEdits] = useState<
    Record<number, { status: string; admin_notes: string }>
  >({});
  const [uploadingAsset, setUploadingAsset] = useState(false);
  const [detectingLiveLoc, setDetectingLiveLoc] = useState(false);

  const uploadPublicAsset = async (
    file: File | undefined,
    onDone: (url: string) => void
  ) => {
    if (!file) return;
    setUploadingAsset(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      fd.append('purpose', 'portfolio');
      const res = await apiFetch<{ url: string }>('/api/admin/upload-public-image', {
        method: 'POST',
        body: fd,
      });
      onDone(res.url);
      onSuccess('Image uploaded.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to upload image.');
    } finally {
      setUploadingAsset(false);
    }
  };

  const saveMarketplacePatch = async (payload: Record<string, unknown>, message: string) => {
    try {
      await apiFetch('/api/admin/marketplace-settings', {
        method: 'PUT',
        json: payload,
      });
      onSuccess(message);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save marketplace settings.');
    }
  };

  if (section === 'marketplace-cms') {
    return (
      <div className="space-y-8">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMarketplacePatch(
              { announcementSettings: annForm },
              'Announcement bar settings saved.'
            );
          }}
          className={`${CARD_CLS} space-y-4`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                Top Announcement Bar
              </h2>
              <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">
                Display seasonal studio dispatches, limited packages, or collection launches above navigation.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={annForm.enabled}
                onChange={(e) => setAnnForm({ ...annForm, enabled: e.target.checked })}
              />
              <span>Enable Announcement Bar</span>
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="md:col-span-2">
              <label className={LABEL_CLS}>Announcement Message</label>
              <input
                type="text"
                placeholder="Custom Invitation Orders Open · Autumn Publishing Slots"
                value={annForm.text}
                onChange={(e) => setAnnForm({ ...annForm, text: e.target.value })}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Link Path (internal route)</label>
              <input
                type="text"
                placeholder="/invitations"
                value={annForm.linkPath}
                onChange={(e) => setAnnForm({ ...annForm, linkPath: e.target.value })}
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Link CTA Label</label>
              <input
                type="text"
                placeholder="Explore"
                value={annForm.linkLabel}
                onChange={(e) => setAnnForm({ ...annForm, linkLabel: e.target.value })}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Schedule Start Date/Time (Optional)</label>
              <input
                type="datetime-local"
                value={annForm.startAt ? annForm.startAt.slice(0, 16) : ''}
                onChange={(e) => setAnnForm({ ...annForm, startAt: e.target.value })}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Schedule End Date/Time (Optional)</label>
              <input
                type="datetime-local"
                value={annForm.endAt ? annForm.endAt.slice(0, 16) : ''}
                onChange={(e) => setAnnForm({ ...annForm, endAt: e.target.value })}
                className={INPUT_CLS}
              />
            </div>
          </div>

          <button type="submit" className={BTN_PRIMARY}>
            Save Announcement Bar
          </button>
        </form>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMarketplacePatch(
              { homepageSettings: homeForm },
              'Homepage layout & hero settings saved.'
            );
          }}
          className={`${CARD_CLS} space-y-5`}
        >
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
              Homepage Sections & Editorial Hero Copy
            </h2>
            <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">
              Toggle public marketplace bands and customize hero copy directly from the database.
            </p>
          </div>

          <div className="space-y-4">
            <div>
              <label className={LABEL_CLS}>Hero Headline</label>
              <input
                type="text"
                value={homeForm.heroHeadlineOverride}
                onChange={(e) =>
                  setHomeForm({ ...homeForm, heroHeadlineOverride: e.target.value })
                }
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Hero Supporting Copy</label>
              <textarea
                rows={2}
                value={homeForm.heroSubheadlineOverride}
                onChange={(e) =>
                  setHomeForm({ ...homeForm, heroSubheadlineOverride: e.target.value })
                }
                className={INPUT_CLS}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs">
            {(
              [
                ['showCreativeWorld', 'Explore Our Creative World'],
                ['showSignatureServices', 'Signature Design Services'],
                ['showFeaturedCreations', 'Featured Creations Portfolio'],
                ['showFeaturedProducts', 'Curated Custom Products'],
                ['showWorkflowSection', 'How We Bring Your Vision to Life'],
                ['showTestimonials', 'Client Stories & Reviews'],
                ['showNewsletterCta', 'Studio Journal & Final CTA'],
              ] as const
            ).map(([key, label]) => (
              <label
                key={key}
                className="flex items-center gap-2.5 rounded-xl bg-[#FAF7F0]/90 dark:bg-[#0A0D0E] px-3 py-2.5 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={Boolean(homeForm[key])}
                  onChange={(e) => setHomeForm({ ...homeForm, [key]: e.target.checked })}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>

          <button type="submit" className={BTN_PRIMARY}>
            Save Homepage Configuration
          </button>
        </form>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMarketplacePatch(
              { storePaymentSettings: storePayForm },
              'Gift Store payment & COD settings saved.'
            );
          }}
          className={`${CARD_CLS} space-y-5`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                Gift Store Payment &amp; Cash on Delivery Controls
              </h2>
              <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">
                Manage Cash on Delivery availability, COD order limit, and shipping thresholds for Gift Store purchases.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={storePayForm.codEnabled}
                onChange={(e) =>
                  setStorePayForm({ ...storePayForm, codEnabled: e.target.checked })
                }
              />
              <span>Enable Cash on Delivery (COD)</span>
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className={LABEL_CLS}>Max COD Order Limit (₹)</label>
              <input
                type="number"
                min={0}
                value={storePayForm.codMaxAmount}
                onChange={(e) =>
                  setStorePayForm({
                    ...storePayForm,
                    codMaxAmount: Number(e.target.value) || 0,
                  })
                }
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Free Shipping Threshold (₹)</label>
              <input
                type="number"
                min={0}
                value={storePayForm.freeShippingThreshold}
                onChange={(e) =>
                  setStorePayForm({
                    ...storePayForm,
                    freeShippingThreshold: Number(e.target.value) || 0,
                  })
                }
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Standard Shipping Fee (₹)</label>
              <input
                type="number"
                min={0}
                value={storePayForm.shippingFeeInr}
                onChange={(e) =>
                  setStorePayForm({
                    ...storePayForm,
                    shippingFeeInr: Number(e.target.value) || 0,
                  })
                }
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
          </div>

          <button type="submit" className={BTN_PRIMARY}>
            Save Gift Store Payment Settings
          </button>
        </form>
      </div>
    );
  }

  if (section === 'about-team') {
    const principles = Array.isArray(aboutForm.principles) ? aboutForm.principles : [];
    const differentiators = Array.isArray(aboutForm.differentiators)
      ? aboutForm.differentiators
      : [];

    const handleSaveAbout = (e: FormEvent) => {
      e.preventDefault();
      saveMarketplacePatch({ aboutSettings: aboutForm }, 'About Us editorial content saved.');
    };

    const handleAddGalleryItem = async (e: FormEvent) => {
      e.preventDefault();
      try {
        await apiFetch('/api/admin/studio-gallery', {
          method: 'POST',
          json: {
            ...galleryForm,
            sort_order: Number(galleryForm.sort_order) || 0,
            is_published: true,
          },
        });
        setGalleryForm({
          title: '',
          caption: '',
          image_url: '/src/assets/images/hero_studio_desk_1795839504365.jpg',
          sort_order: '0',
        });
        onSuccess('Studio gallery specimen added.');
        await onRefresh();
      } catch (err) {
        onError(err instanceof Error ? err.message : 'Failed to add gallery item.');
      }
    };

    const handleAddTeamMember = async (e: FormEvent) => {
      e.preventDefault();
      try {
        await apiFetch('/api/admin/team-members', {
          method: 'POST',
          json: {
            ...teamForm,
            photo_url: teamForm.photo_url || null,
            sort_order: Number(teamForm.sort_order) || 0,
            is_published: true,
          },
        });
        setTeamForm({ full_name: '', role_title: '', bio: '', photo_url: '', sort_order: '0' });
        onSuccess('Team member published.');
        await onRefresh();
      } catch (err) {
        onError(err instanceof Error ? err.message : 'Failed to add team member.');
      }
    };

    return (
      <div className="space-y-8">
        <form onSubmit={handleSaveAbout} className={`${CARD_CLS} space-y-5`}>
          <h2 className="font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
            About Us Page Editorial Content
          </h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="md:col-span-2">
              <label className={LABEL_CLS}>Hero Headline</label>
              <input
                type="text"
                value={aboutForm.heroHeadline || ''}
                onChange={(e) => setAboutForm({ ...aboutForm, heroHeadline: e.target.value })}
                className={INPUT_CLS}
              />
            </div>
            <div className="md:col-span-2">
              <label className={LABEL_CLS}>Hero Subheadline</label>
              <textarea
                rows={2}
                value={aboutForm.heroSubheadline || ''}
                onChange={(e) => setAboutForm({ ...aboutForm, heroSubheadline: e.target.value })}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Story Title</label>
              <input
                type="text"
                value={aboutForm.storyTitle || ''}
                onChange={(e) => setAboutForm({ ...aboutForm, storyTitle: e.target.value })}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Differentiators Title</label>
              <input
                type="text"
                value={aboutForm.differentiatorsTitle || ''}
                onChange={(e) =>
                  setAboutForm({ ...aboutForm, differentiatorsTitle: e.target.value })
                }
                className={INPUT_CLS}
              />
            </div>
            <div className="md:col-span-2">
              <label className={LABEL_CLS}>Brand & Studio Story (separate paragraphs with blank line)</label>
              <textarea
                rows={4}
                value={aboutForm.storyBody || ''}
                onChange={(e) => setAboutForm({ ...aboutForm, storyBody: e.target.value })}
                className={INPUT_CLS}
              />
            </div>
            <div className="md:col-span-2">
              <label className={LABEL_CLS}>Differentiators (one per line)</label>
              <textarea
                rows={4}
                value={differentiators.join('\n')}
                onChange={(e) =>
                  setAboutForm({
                    ...aboutForm,
                    differentiators: e.target.value
                      .split('\n')
                      .map((line) => line.trim())
                      .filter(Boolean),
                  })
                }
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Promise Closing Headline</label>
              <input
                type="text"
                value={aboutForm.promiseHeadline || ''}
                onChange={(e) => setAboutForm({ ...aboutForm, promiseHeadline: e.target.value })}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Promise CTA Button Label</label>
              <input
                type="text"
                value={aboutForm.promiseCtaLabel || ''}
                onChange={(e) => setAboutForm({ ...aboutForm, promiseCtaLabel: e.target.value })}
                className={INPUT_CLS}
              />
            </div>
          </div>

          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between">
              <label className={LABEL_CLS}>Studio Principles ({principles.length})</label>
              <button
                type="button"
                onClick={() =>
                  setAboutForm({
                    ...aboutForm,
                    principles: [...principles, { title: 'New Principle', description: '' }],
                  })
                }
                className="inline-flex items-center gap-1 text-xs font-medium text-[#8E6822] dark:text-[#D4AF37] hover:underline cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> Add Principle
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {principles.map((p, idx) => (
                <div
                  key={idx}
                  className="rounded-xl bg-[#FAF7F0]/90 dark:bg-[#0A0D0E] p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      value={p.title}
                      onChange={(e) => {
                        const next = [...principles];
                        next[idx] = { ...p, title: e.target.value };
                        setAboutForm({ ...aboutForm, principles: next });
                      }}
                      className={INPUT_CLS}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setAboutForm({
                          ...aboutForm,
                          principles: principles.filter((_, i) => i !== idx),
                        })
                      }
                      className="text-red-700 dark:text-red-400 p-1 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={p.description}
                    onChange={(e) => {
                      const next = [...principles];
                      next[idx] = { ...p, description: e.target.value };
                      setAboutForm({ ...aboutForm, principles: next });
                    }}
                    className={INPUT_CLS}
                  />
                </div>
              ))}
            </div>
          </div>

          <button type="submit" className={BTN_PRIMARY}>
            Save About Us Content
          </button>
        </form>

        {/* Behind-the-Studio Gallery */}
        <div className={`${CARD_CLS} space-y-5`}>
          <h2 className="font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
            Behind-the-Studio Gallery
          </h2>
          <form onSubmit={handleAddGalleryItem} className="grid grid-cols-1 gap-4 md:grid-cols-4 items-end">
            <div>
              <label className={LABEL_CLS}>Title *</label>
              <input
                type="text"
                required
                value={galleryForm.title}
                onChange={(e) => setGalleryForm({ ...galleryForm, title: e.target.value })}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Caption</label>
              <input
                type="text"
                value={galleryForm.caption}
                onChange={(e) => setGalleryForm({ ...galleryForm, caption: e.target.value })}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Image URL or Upload</label>
              <div className="mt-1 flex gap-2">
                <input
                  type="text"
                  required
                  value={galleryForm.image_url}
                  onChange={(e) => setGalleryForm({ ...galleryForm, image_url: e.target.value })}
                  className="w-full rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#0A0D0E] px-3 py-2 text-xs"
                />
                <label className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 px-2.5 text-xs">
                  <Upload className="h-3.5 w-3.5" />
                  <input
                    type="file"
                    accept=".png,.jpg,.jpeg,.webp"
                    disabled={uploadingAsset}
                    onChange={(e) =>
                      uploadPublicAsset(e.target.files?.[0], (url) =>
                        setGalleryForm((prev) => ({ ...prev, image_url: url }))
                      )
                    }
                    className="sr-only"
                  />
                </label>
              </div>
            </div>
            <button type="submit" className={BTN_PRIMARY}>
              Add Studio Photo
            </button>
          </form>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {studioGallery.map((item) => (
              <div
                key={item.id}
                className="overflow-hidden rounded-xl bg-[#FAF7F0]/90 dark:bg-[#0A0D0E]"
              >
                <img src={item.image_url} alt={item.title} className="h-32 w-full object-cover" />
                <div className="p-3 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate">{item.title}</p>
                    <p className="text-[11px] text-[#6E685D] dark:text-[#B5AFA4] truncate">
                      {item.caption}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch(`/api/admin/studio-gallery/${item.id}`, { method: 'DELETE' });
                      onSuccess('Gallery photo removed.');
                      await onRefresh();
                    }}
                    className="text-red-700 dark:text-red-400 p-1 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Studio Team Members */}
        <div className={`${CARD_CLS} space-y-5`}>
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
              Creative Team Members
            </h2>
            <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">
              The Team section appears on About Us only when published team members exist here.
            </p>
          </div>
          <form onSubmit={handleAddTeamMember} className="grid grid-cols-1 gap-4 md:grid-cols-4 items-end">
            <div>
              <label className={LABEL_CLS}>Full Name *</label>
              <input
                type="text"
                required
                value={teamForm.full_name}
                onChange={(e) => setTeamForm({ ...teamForm, full_name: e.target.value })}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Role / Discipline *</label>
              <input
                type="text"
                required
                value={teamForm.role_title}
                onChange={(e) => setTeamForm({ ...teamForm, role_title: e.target.value })}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Short Bio</label>
              <input
                type="text"
                value={teamForm.bio}
                onChange={(e) => setTeamForm({ ...teamForm, bio: e.target.value })}
                className={INPUT_CLS}
              />
            </div>
            <button type="submit" className={BTN_PRIMARY}>
              Add Team Member
            </button>
          </form>

          {teamMembers.length === 0 ? (
            <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">
              No team members added yet (About Us team section remains hidden until real profiles are added).
            </p>
          ) : (
            <div className="space-y-2">
              {teamMembers.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between rounded-xl bg-[#FAF7F0]/90 dark:bg-[#0A0D0E] px-4 py-3 text-xs"
                >
                  <div>
                    <p className="font-semibold">
                      {m.full_name} — <span className="text-[#8E6822] dark:text-[#D4AF37]">{m.role_title}</span>
                    </p>
                    <p className="text-[#4B463D] dark:text-[#B5AFA4]">{m.bio}</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch(`/api/admin/team-members/${m.id}`, { method: 'DELETE' });
                      onSuccess('Team member removed.');
                      await onRefresh();
                    }}
                    className="text-red-700 dark:text-red-400 p-1 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (section === 'testimonials') {
    const handleAddTestimonial = async (e: FormEvent) => {
      e.preventDefault();
      try {
        await apiFetch('/api/admin/testimonials', {
          method: 'POST',
          json: {
            ...testimonialForm,
            sort_order: Number(testimonialForm.sort_order) || 0,
          },
        });
        setTestimonialForm({
          client_name: '',
          client_role: '',
          project_type: 'Book Cover Design',
          quote: '',
          is_approved: true,
          is_published: true,
          sort_order: '0',
        });
        onSuccess('Client testimonial saved.');
        await onRefresh();
      } catch (err) {
        onError(err instanceof Error ? err.message : 'Failed to save testimonial.');
      }
    };

    return (
      <div className="space-y-8">
        <form onSubmit={handleAddTestimonial} className={`${CARD_CLS} space-y-4`}>
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
              Publish Approved Client Testimonial
            </h2>
            <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">
              Only approved and published reviews from this database table appear on the storefront.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className={LABEL_CLS}>Client Name *</label>
              <input
                type="text"
                required
                value={testimonialForm.client_name}
                onChange={(e) =>
                  setTestimonialForm({ ...testimonialForm, client_name: e.target.value })
                }
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Role / Publication / Event</label>
              <input
                type="text"
                placeholder="Author, Indie Imprint, Bride..."
                value={testimonialForm.client_role}
                onChange={(e) =>
                  setTestimonialForm({ ...testimonialForm, client_role: e.target.value })
                }
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Project Type</label>
              <input
                type="text"
                value={testimonialForm.project_type}
                onChange={(e) =>
                  setTestimonialForm({ ...testimonialForm, project_type: e.target.value })
                }
                className={INPUT_CLS}
              />
            </div>
            <div className="md:col-span-3">
              <label className={LABEL_CLS}>Client Quote *</label>
              <textarea
                rows={3}
                required
                value={testimonialForm.quote}
                onChange={(e) => setTestimonialForm({ ...testimonialForm, quote: e.target.value })}
                className={INPUT_CLS}
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={testimonialForm.is_approved}
                onChange={(e) =>
                  setTestimonialForm({ ...testimonialForm, is_approved: e.target.checked })
                }
              />
              <span>Approved</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={testimonialForm.is_published}
                onChange={(e) =>
                  setTestimonialForm({ ...testimonialForm, is_published: e.target.checked })
                }
              />
              <span>Published on Storefront</span>
            </label>
            <button type="submit" className={BTN_PRIMARY}>
              Add Testimonial
            </button>
          </div>
        </form>

        <div className="space-y-3">
          {testimonials.length === 0 ? (
            <div className={`${CARD_CLS} text-xs text-[#6E685D] dark:text-[#B5AFA4]`}>
              No testimonials recorded in database yet.
            </div>
          ) : (
            testimonials.map((t) => (
              <div
                key={t.id}
                className={`${CARD_CLS} flex flex-wrap items-start justify-between gap-4`}
              >
                <div className="max-w-2xl space-y-1.5">
                  <p className="font-serif-editorial text-lg italic text-[#14181A] dark:text-[#F5F0E6]">
                    “{t.quote}”
                  </p>
                  <p className="text-xs text-[#4B463D] dark:text-[#B5AFA4]">
                    <strong className="text-[#14181A] dark:text-[#F5F0E6]">{t.client_name}</strong>
                    {t.client_role ? ` · ${t.client_role}` : ''}
                    {t.project_type ? ` · ${t.project_type}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch(`/api/admin/testimonials/${t.id}`, {
                        method: 'PUT',
                        json: { is_published: t.is_published ? 0 : 1 },
                      });
                      await onRefresh();
                    }}
                    className="underline text-[#8E6822] dark:text-[#D4AF37] cursor-pointer"
                  >
                    {t.is_published ? 'Published' : 'Hidden'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch(`/api/admin/testimonials/${t.id}`, { method: 'DELETE' });
                      onSuccess('Testimonial deleted.');
                      await onRefresh();
                    }}
                    className="text-red-700 dark:text-red-400 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  if (section === 'contact-map') {
    const parsedLat = latInput.trim() !== '' ? Number(latInput) : NaN;
    const parsedLng = lngInput.trim() !== '' ? Number(lngInput) : NaN;
    const hasDraftCoords = Number.isFinite(parsedLat) && Number.isFinite(parsedLng);

    const handleDetectAdminLocation = () => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        onError('Live GPS location is not supported in this browser.');
        return;
      }
      setDetectingLiveLoc(true);
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const latVal = pos.coords.latitude.toFixed(6);
          const lngVal = pos.coords.longitude.toFixed(6);
          setLatInput(latVal);
          setLngInput(lngVal);

          try {
            const resp = await fetch(
              `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
                latVal
              )}&lon=${encodeURIComponent(lngVal)}`,
              { headers: { Accept: 'application/json' } }
            );
            if (resp.ok) {
              const geo = (await resp.json()) as {
                display_name?: string;
                address?: {
                  city?: string;
                  town?: string;
                  village?: string;
                  state?: string;
                  country?: string;
                };
              };
              const cityPart =
                geo.address?.city || geo.address?.town || geo.address?.village || '';
              const statePart = geo.address?.state || '';
              const countryPart = geo.address?.country || '';
              const nextCityCountry = [cityPart, statePart, countryPart]
                .filter(Boolean)
                .join(', ');

              setContactForm((prev) => ({
                ...prev,
                address: prev.address.trim() ? prev.address : geo.display_name || '',
                cityCountry: prev.cityCountry.trim() ? prev.cityCountry : nextCityCountry,
                mapEnabled: true,
              }));
            }
          } catch {
            // Coordinates are still populated even if reverse geocoding is unavailable
          } finally {
            setDetectingLiveLoc(false);
            onSuccess(
              `Detected live coordinates (${latVal}, ${lngVal}). Review address and click Save Contact & Map Settings.`
            );
          }
        },
        (err) => {
          setDetectingLiveLoc(false);
          onError(
            err.code === err.PERMISSION_DENIED
              ? 'Location permission was declined. Enable location access in your browser to capture live coordinates.'
              : 'Unable to detect your current live location.'
          );
        },
        { enableHighAccuracy: true, timeout: 10000 }
      );
    };

    const handleSaveContact = (e: FormEvent) => {
      e.preventDefault();
      saveMarketplacePatch(
        {
          contactSettings: {
            ...contactForm,
            lat: latInput.trim() === '' ? null : Number(latInput),
            lng: lngInput.trim() === '' ? null : Number(lngInput),
          },
        },
        'Contact details and studio map coordinates saved.'
      );
    };

    return (
      <div className="space-y-8">
        <form onSubmit={handleSaveContact} className={`${CARD_CLS} space-y-5`}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                Studio Contact Details &amp; Live Location
              </h2>
              <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">
                Save your full studio address and live GPS coordinates so visitors can view your pinned company location on Contact Us.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleDetectAdminLocation}
                disabled={detectingLiveLoc}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D4AF37]/50 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs font-medium text-[#8E6822] dark:text-[#D4AF37] hover:border-[#D4AF37] disabled:opacity-60 cursor-pointer"
              >
                <Crosshair className="h-3.5 w-3.5" />
                <span>{detectingLiveLoc ? 'Detecting GPS...' : 'Use My Live Location (GPS)'}</span>
              </button>
              <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={contactForm.mapEnabled}
                  onChange={(e) => setContactForm({ ...contactForm, mapEnabled: e.target.checked })}
                />
                <span>Enable Interactive Studio Map</span>
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className={LABEL_CLS}>Business Name</label>
              <input
                type="text"
                value={contactForm.businessName}
                onChange={(e) => setContactForm({ ...contactForm, businessName: e.target.value })}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Studio Email</label>
              <input
                type="email"
                value={contactForm.email}
                onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Studio Phone</label>
              <input
                type="text"
                value={contactForm.phone}
                onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>WhatsApp Number</label>
              <input
                type="text"
                value={contactForm.whatsapp}
                onChange={(e) => setContactForm({ ...contactForm, whatsapp: e.target.value })}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>City / Country</label>
              <input
                type="text"
                value={contactForm.cityCountry}
                onChange={(e) => setContactForm({ ...contactForm, cityCountry: e.target.value })}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Business Hours</label>
              <input
                type="text"
                value={contactForm.businessHours}
                onChange={(e) => setContactForm({ ...contactForm, businessHours: e.target.value })}
                className={INPUT_CLS}
              />
            </div>
            <div className="md:col-span-3">
              <label className={LABEL_CLS}>Full Studio Address</label>
              <input
                type="text"
                value={contactForm.address}
                onChange={(e) => setContactForm({ ...contactForm, address: e.target.value })}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Latitude (decimal, e.g. 12.9716)</label>
              <input
                type="text"
                placeholder="Leave blank until set"
                value={latInput}
                onChange={(e) => setLatInput(e.target.value)}
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Longitude (decimal, e.g. 77.5946)</label>
              <input
                type="text"
                placeholder="Leave blank until set"
                value={lngInput}
                onChange={(e) => setLngInput(e.target.value)}
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>Map Zoom (1–20)</label>
              <input
                type="number"
                min={1}
                max={20}
                value={contactForm.zoom}
                onChange={(e) =>
                  setContactForm({ ...contactForm, zoom: Number(e.target.value) || 14 })
                }
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" className="inline-flex items-center gap-2 rounded-md bg-[#121719] dark:bg-[#D4AF37] px-5 py-2.5 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer">
              <MapPin className="h-3.5 w-3.5" /> Save Contact &amp; Map Settings
            </button>
            {hasDraftCoords && (
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                  `${parsedLat},${parsedLng}`
                )}&utm_campaign=gmp_mcp_codeassist_v1_aistudio`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 px-4 py-2.5 text-xs font-medium text-[#8E6822] dark:text-[#D4AF37] hover:border-[#D4AF37]"
              >
                <span>Verify Pin on Google Maps</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        </form>

        {/* Contact Inquiries Inbox */}
        <div className={`${CARD_CLS} space-y-4`}>
          <h2 className="font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
            Contact Inquiries Inbox ({contactInquiries.length})
          </h2>
          {contactInquiries.length === 0 ? (
            <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">
              No customer contact inquiries submitted yet.
            </p>
          ) : (
            <div className="space-y-4">
              {contactInquiries.map((inq) => {
                const draft = inquiryEdits[inq.id] || {
                  status: inq.status,
                  admin_notes: inq.admin_notes || '',
                };
                return (
                  <div
                    key={inq.id}
                    className="rounded-xl bg-[#FAF7F0]/90 dark:bg-[#0A0D0E] p-4 space-y-3 text-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-mono font-semibold text-[#8E6822] dark:text-[#D4AF37]">
                          {inq.inquiry_number} · {inq.subject}
                        </p>
                        <p className="mt-0.5 font-medium text-[#14181A] dark:text-[#F5F0E6]">
                          {inq.full_name} ({inq.email}
                          {inq.phone ? ` · ${inq.phone}` : ''})
                        </p>
                        {inq.order_number && (
                          <p className="font-mono text-[#4B463D] dark:text-[#B5AFA4]">
                            Order Ref: {inq.order_number}
                          </p>
                        )}
                      </div>
                      <span className="font-mono text-[#6E685D] dark:text-[#B5AFA4]">
                        {new Date(inq.created_at).toLocaleString()}
                      </span>
                    </div>

                    <p className="whitespace-pre-line text-[#14181A] dark:text-[#DFD9CE]">
                      {inq.message}
                    </p>

                    {inq.file_name && (
                      <p className="text-[11px] text-[#4B463D] dark:text-[#B5AFA4]">
                        Attachment: <strong className="font-mono">{inq.file_name}</strong>
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#E5DEC9]/60 dark:border-[#D4AF37]/10">
                      <select
                        value={draft.status}
                        onChange={(e) =>
                          setInquiryEdits({
                            ...inquiryEdits,
                            [inq.id]: { ...draft, status: e.target.value },
                          })
                        }
                        className="rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#121719] px-2.5 py-1.5 text-xs"
                      >
                        <option value="New">New</option>
                        <option value="In Review">In Review</option>
                        <option value="Replied">Replied</option>
                        <option value="Resolved">Resolved</option>
                      </select>
                      <input
                        type="text"
                        placeholder="Internal studio notes..."
                        value={draft.admin_notes}
                        onChange={(e) =>
                          setInquiryEdits({
                            ...inquiryEdits,
                            [inq.id]: { ...draft, admin_notes: e.target.value },
                          })
                        }
                        className="flex-1 min-w-[200px] rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#121719] px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/admin/contact-inquiries/${inq.id}`, {
                            method: 'PATCH',
                            json: draft,
                          });
                          onSuccess(`Updated ${inq.inquiry_number}.`);
                          await onRefresh();
                        }}
                        className="inline-flex items-center gap-1 rounded-md bg-[#121719] dark:bg-[#D4AF37] px-3 py-1.5 font-medium text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" /> Save
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/admin/contact-inquiries/${inq.id}`, {
                            method: 'DELETE',
                          });
                          onSuccess('Inquiry removed.');
                          await onRefresh();
                        }}
                        className="text-red-700 dark:text-red-400 p-1 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Policies & Newsletter
  return (
    <div className="space-y-8">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          saveMarketplacePatch({ policiesSettings: policyForm }, 'Studio policies saved.');
        }}
        className={`${CARD_CLS} space-y-5`}
      >
        <h2 className="font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
          Storefront Policies & Legal Terms
        </h2>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div>
            <label className={LABEL_CLS}>Privacy Policy</label>
            <textarea
              rows={5}
              value={policyForm.privacyPolicy || ''}
              onChange={(e) => setPolicyForm({ ...policyForm, privacyPolicy: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>Terms & Conditions</label>
            <textarea
              rows={5}
              value={policyForm.termsConditions || ''}
              onChange={(e) => setPolicyForm({ ...policyForm, termsConditions: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>Refund & Cancellation Policy</label>
            <textarea
              rows={5}
              value={policyForm.refundCancellation || ''}
              onChange={(e) =>
                setPolicyForm({ ...policyForm, refundCancellation: e.target.value })
              }
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label className={LABEL_CLS}>Shipping & Digital Delivery Policy</label>
            <textarea
              rows={5}
              value={policyForm.shippingDelivery || ''}
              onChange={(e) => setPolicyForm({ ...policyForm, shippingDelivery: e.target.value })}
              className={INPUT_CLS}
            />
          </div>
        </div>
        <button type="submit" className={BTN_PRIMARY}>
          Save Studio Policies
        </button>
      </form>

      <div className={`${CARD_CLS} space-y-4`}>
        <h2 className="font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
          Newsletter Subscribers ({newsletterSubscribers.length})
        </h2>
        {newsletterSubscribers.length === 0 ? (
          <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">No newsletter subscribers yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E5DEC9]/60 dark:border-[#D4AF37]/10 text-[#4B463D] dark:text-[#B5AFA4]">
                <tr>
                  <th className="py-2 pr-4 font-medium">Email</th>
                  <th className="py-2 pr-4 font-medium">Status</th>
                  <th className="py-2 pr-4 font-medium">Subscribed</th>
                  <th className="py-2 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE9DA]/60 dark:divide-[#D4AF37]/10">
                {newsletterSubscribers.map((sub) => (
                  <tr key={sub.id}>
                    <td className="py-2.5 pr-4 font-medium">{sub.email}</td>
                    <td className="py-2.5 pr-4 capitalize">{sub.status}</td>
                    <td className="py-2.5 pr-4 font-mono text-[#6E685D] dark:text-[#B5AFA4]">
                      {new Date(sub.created_at).toLocaleDateString()}
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/admin/newsletter-subscribers/${sub.id}`, {
                            method: 'DELETE',
                          });
                          onSuccess('Subscriber removed.');
                          await onRefresh();
                        }}
                        className="text-red-700 dark:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="inline h-3.5 w-3.5" />
                      </button>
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
