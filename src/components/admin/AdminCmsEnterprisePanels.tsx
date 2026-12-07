import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  Crop,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FilePlus2,
  History,
  Image as ImageIcon,
  KeyRound,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiFetch, setAdminBearerToken } from '../../lib/api.ts';
import type {
  BlogPost,
  CmsPage,
  CmsPageSection,
  CmsRevision,
  DatabaseBackup,
  NavigationLinkItem,
  NavigationSettings,
  SecurityAuditLog,
  TrustedDevice,
} from '../../shared/types.ts';
import { ImageCropModal } from './ImageCropModal.tsx';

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
  alt_text?: string;
  title?: string;
  created_at: string;
  updated_at?: string;
}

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

interface EnterprisePanelsProps {
  section: string;
  blogPosts: BlogPost[];
  cmsPages: CmsPage[];
  navigationSettings: NavigationSettings;
  cmsRevisions: CmsRevision[];
  files: AdminFileRow[];
  backups: DatabaseBackup[];
  backupRetentionCount: number;
  securityLogs: SecurityAuditLog[];
  trustedDevices: TrustedDevice[];
  adminAccounts: AdminAccountRow[];
  adminSessions: AdminSessionRow[];
  currentAdminRole: string;
  onRefresh: () => Promise<void>;
  onError: (msg: string) => void;
  onSuccess: (msg: string) => void;
  onNavigate?: (path: string) => void;
}

const INPUT_CLS =
  'w-full rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs text-[#14181A] dark:text-[#F5F0E6] focus:border-[#D4AF37] focus:outline-none';
const CARD_CLS =
  'rounded-xl bg-white/95 dark:bg-[#121719] p-5 sm:p-6 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]';
const BTN_PRIMARY =
  'inline-flex items-center justify-center gap-1.5 rounded-md bg-[#121719] dark:bg-[#D4AF37] px-4 py-2 text-xs font-semibold text-[#F5F0E6] dark:text-[#0A0D0E] hover:bg-[#1E2528] dark:hover:bg-[#E2C05B] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50';
const BTN_SECONDARY =
  'inline-flex items-center justify-center gap-1.5 rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/25 bg-white dark:bg-[#0A0D0E] px-3 py-2 text-xs font-medium text-[#14181A] dark:text-[#F5F0E6] hover:bg-[#EFE9DA] dark:hover:bg-[#171D20] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50';

function parseLogDetails(log: SecurityAuditLog): string {
  if (log.details && Object.keys(log.details).length > 0) {
    return Object.entries(log.details)
      .map(([k, v]) => `${k}: ${String(v)}`)
      .join(' · ');
  }
  if (!log.details_json) return '';
  try {
    const parsed = JSON.parse(log.details_json) as Record<string, unknown>;
    return Object.entries(parsed)
      .map(([k, v]) => `${k}: ${String(v)}`)
      .join(' · ');
  } catch {
    return log.details_json;
  }
}

export function AdminCmsEnterprisePanels({
  section,
  blogPosts,
  cmsPages,
  navigationSettings,
  cmsRevisions,
  files,
  backups,
  backupRetentionCount,
  securityLogs,
  trustedDevices,
  adminAccounts,
  adminSessions,
  currentAdminRole,
  onRefresh,
  onError,
  onSuccess,
  onNavigate,
}: EnterprisePanelsProps) {
  // Cropper Modal state
  const [cropContext, setCropContext] = useState<{
    file: File;
    target: 'blog_cover' | 'page_hero' | 'media_upload' | 'media_replace';
    replaceFileId?: number;
  } | null>(null);

  // Blog Editor State
  const [blogFilter, setBlogFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [blogSearch, setBlogSearch] = useState('');
  const [editingPostId, setEditingPostId] = useState<number | null>(null);
  const [blogForm, setBlogForm] = useState({
    title: '',
    slug: '',
    category: 'Editorial Craft',
    tags: '',
    excerpt: '',
    content: '',
    cover_image: '',
    cover_alt: '',
    author_name: 'BookCraft Editorial Desk',
    status: 'draft' as 'draft' | 'published',
    seo_title: '',
    seo_description: '',
    focus_keyword: '',
  });
  const [savingBlog, setSavingBlog] = useState(false);

  // Pages & Navigation Sub-Tabs State
  const [pagesNavTab, setPagesNavTab] = useState<'navigation' | 'pages' | 'revisions'>('navigation');
  const [navForm, setNavForm] = useState<NavigationSettings>(navigationSettings);
  const [savingNav, setSavingNav] = useState(false);

  useEffect(() => {
    setNavForm(navigationSettings);
  }, [navigationSettings]);

  const [editingPageId, setEditingPageId] = useState<number | null>(null);
  const [pageForm, setPageForm] = useState<{
    title: string;
    slug: string;
    summary: string;
    hero_image: string;
    template: 'editorial' | 'landing' | 'policy';
    status: 'draft' | 'published';
    show_in_nav: boolean;
    nav_label: string;
    sort_order: number;
    seo_title: string;
    seo_description: string;
    sections: CmsPageSection[];
  }>({
    title: '',
    slug: '',
    summary: '',
    hero_image: '',
    template: 'editorial',
    status: 'draft',
    show_in_nav: false,
    nav_label: '',
    sort_order: 0,
    seo_title: '',
    seo_description: '',
    sections: [{ heading: '', body: '' }],
  });
  const [savingPage, setSavingPage] = useState(false);

  const [revEntityFilter, setRevEntityFilter] = useState<string>('all');
  const [restoringRevId, setRestoringRevId] = useState<number | null>(null);

  // Media Library State
  const [mediaSearch, setMediaSearch] = useState('');
  const [mediaPurposeFilter, setMediaPurposeFilter] = useState('all');
  const [uploadPurpose, setUploadPurpose] = useState('blog_media');
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadAltText, setUploadAltText] = useState('');
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [editingMediaId, setEditingMediaId] = useState<number | null>(null);
  const [mediaMetaForm, setMediaMetaForm] = useState({ title: '', alt_text: '' });
  const [copiedFileId, setCopiedFileId] = useState<number | null>(null);
  const [replacingFileId, setReplacingFileId] = useState<number | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);

  // Backups Console State
  const [backupNotes, setBackupNotes] = useState('');
  const [creatingBackup, setCreatingBackup] = useState(false);
  const [verifyingBackupId, setVerifyingBackupId] = useState<number | null>(null);
  const [lastVerifyResult, setLastVerifyResult] = useState<{
    backupName: string;
    integrityCheck: string;
    counts: { orders: number; services: number; customers: number };
  } | null>(null);

  // Security Console State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showPwdFields, setShowPwdFields] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [logSeverityFilter, setLogSeverityFilter] = useState<'all' | 'info' | 'warning' | 'critical'>('all');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminName, setNewAdminName] = useState('');

  // Confirm Cropper Upload Handler
  const handleCroppedUpload = async (croppedFile: File) => {
    if (!cropContext) return;
    const ctx = cropContext;
    setCropContext(null);

    try {
      if (ctx.target === 'media_replace' && ctx.replaceFileId) {
        const fd = new FormData();
        fd.append('image', croppedFile);
        await apiFetch(`/api/admin/files/${ctx.replaceFileId}/replace`, {
          method: 'PUT',
          body: fd,
        });
        onSuccess(`Image #${ctx.replaceFileId} replaced seamlessly (existing URL preserved).`);
        await onRefresh();
        return;
      }

      setUploadingMedia(true);
      const fd = new FormData();
      fd.append('image', croppedFile);
      fd.append(
        'purpose',
        ctx.target === 'blog_cover'
          ? 'blog_media'
          : ctx.target === 'page_hero'
            ? 'page_media'
            : uploadPurpose
      );
      if (ctx.target === 'media_upload') {
        if (uploadTitle.trim()) fd.append('title', uploadTitle.trim());
        if (uploadAltText.trim()) fd.append('alt_text', uploadAltText.trim());
      } else if (ctx.target === 'blog_cover' && blogForm.title.trim()) {
        fd.append('title', blogForm.title.trim());
        fd.append('alt_text', blogForm.cover_alt.trim() || blogForm.title.trim());
      }

      const res = await apiFetch<{ fileId: number; url: string }>('/api/admin/upload-public-image', {
        method: 'POST',
        body: fd,
      });

      if (ctx.target === 'blog_cover') {
        setBlogForm((f) => ({ ...f, cover_image: res.url }));
      } else if (ctx.target === 'page_hero') {
        setPageForm((p) => ({ ...p, hero_image: res.url }));
      } else {
        setUploadTitle('');
        setUploadAltText('');
      }
      onSuccess(`Image uploaded and cropped (${res.url}).`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Cropped image upload failed.');
    } finally {
      setUploadingMedia(false);
    }
  };

  // Filtered Lists
  const filteredBlogPosts = useMemo(() => {
    const q = blogSearch.trim().toLowerCase();
    return blogPosts.filter((p) => {
      if (blogFilter !== 'all' && p.status !== blogFilter) return false;
      if (q) {
        const hay = `${p.title} ${p.slug} ${p.category} ${p.excerpt}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [blogPosts, blogFilter, blogSearch]);

  const filteredMediaFiles = useMemo(() => {
    const q = mediaSearch.trim().toLowerCase();
    return files.filter((f) => {
      if (mediaPurposeFilter !== 'all' && f.file_purpose !== mediaPurposeFilter) return false;
      if (q) {
        const hay = `${f.original_name} ${f.title || ''} ${f.alt_text || ''} ${f.file_purpose} ${f.order_number || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [files, mediaSearch, mediaPurposeFilter]);

  const filteredRevisions = useMemo(() => {
    if (revEntityFilter === 'all') return cmsRevisions;
    return cmsRevisions.filter((r) => r.entity_type === revEntityFilter);
  }, [cmsRevisions, revEntityFilter]);

  const filteredSecurityLogs = useMemo(() => {
    if (logSeverityFilter === 'all') return securityLogs;
    return securityLogs.filter((l) => l.severity === logSeverityFilter);
  }, [securityLogs, logSeverityFilter]);

  const openPreview = (path: string) => {
    if (onNavigate) {
      onNavigate(path);
    } else {
      window.history.pushState({}, '', path);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  const resetBlogForm = () => {
    setEditingPostId(null);
    setBlogForm({
      title: '',
      slug: '',
      category: 'Editorial Craft',
      tags: '',
      excerpt: '',
      content: '',
      cover_image: '',
      cover_alt: '',
      author_name: 'BookCraft Editorial Desk',
      status: 'draft',
      seo_title: '',
      seo_description: '',
      focus_keyword: '',
    });
  };

  const loadPostIntoEditor = (post: BlogPost) => {
    setEditingPostId(post.id);
    setBlogForm({
      title: post.title,
      slug: post.slug,
      category: post.category,
      tags: Array.isArray(post.tags) ? post.tags.join(', ') : '',
      excerpt: post.excerpt,
      content: post.content,
      cover_image: post.cover_image || '',
      cover_alt: post.cover_alt || '',
      author_name: post.author_name || 'BookCraft Editorial Desk',
      status: post.status,
      seo_title: post.seo_title || '',
      seo_description: post.seo_description || '',
      focus_keyword: post.focus_keyword || '',
    });
  };

  const handleSaveBlogPost = async (e: FormEvent, forcedStatus?: 'draft' | 'published') => {
    e.preventDefault();
    setSavingBlog(true);
    try {
      const payload = {
        ...blogForm,
        status: forcedStatus ?? blogForm.status,
        tags: blogForm.tags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
      };
      if (editingPostId) {
        await apiFetch(`/api/admin/blog/${editingPostId}`, { method: 'PUT', json: payload });
        onSuccess('Journal article updated (revision snapshot recorded).');
      } else {
        const res = await apiFetch<{ post: BlogPost }>('/api/admin/blog', {
          method: 'POST',
          json: payload,
        });
        setEditingPostId(res.post.id);
        setBlogForm((f) => ({ ...f, slug: res.post.slug, status: res.post.status }));
        onSuccess('Journal article created.');
      }
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to save journal article.');
    } finally {
      setSavingBlog(false);
    }
  };

  // =========================================================================
  // 1. BLOG & JOURNAL STUDIO MANAGEMENT
  // =========================================================================
  if (section === 'blog') {
    return (
      <div className="space-y-6">
        <ImageCropModal
          file={cropContext?.file || null}
          onCancel={() => setCropContext(null)}
          onConfirm={handleCroppedUpload}
        />

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Post List */}
          <div className="xl:col-span-5 space-y-4">
            <div className={`${CARD_CLS} space-y-3`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-xl font-semibold">Studio Journal &amp; Articles</h2>
                <button type="button" onClick={resetBlogForm} className={BTN_PRIMARY}>
                  <FilePlus2 className="h-3.5 w-3.5" />
                  <span>New Article</span>
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {(['all', 'published', 'draft'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setBlogFilter(tab)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                      blogFilter === tab
                        ? 'bg-[#121719] text-[#F5F0E6] dark:bg-[#D4AF37] dark:text-[#0A0D0E]'
                        : 'bg-[#FAF7F0] dark:bg-[#0A0D0E] text-[#4B463D] dark:text-[#B5AFA4]'
                    }`}
                  >
                    {tab === 'all' ? 'All' : tab === 'published' ? 'Published' : 'Drafts'}
                  </button>
                ))}
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#6E685D]" />
                <input
                  type="search"
                  placeholder="Search articles by title, category..."
                  value={blogSearch}
                  onChange={(e) => setBlogSearch(e.target.value)}
                  className={`${INPUT_CLS} pl-8`}
                />
              </div>

              <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
                {filteredBlogPosts.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[#6E685D] dark:text-[#B5AFA4]">
                    No articles match your filter. Click New Article to draft one.
                  </p>
                ) : (
                  filteredBlogPosts.map((post) => (
                    <div
                      key={post.id}
                      onClick={() => loadPostIntoEditor(post)}
                      className={`rounded-lg border p-3 text-xs cursor-pointer transition-colors ${
                        editingPostId === post.id
                          ? 'border-[#C89D54] dark:border-[#D4AF37] bg-[#FAF7F0] dark:bg-[#171D20]'
                          : 'border-[#E5DEC9]/70 dark:border-[#D4AF37]/15 hover:bg-[#FAF7F0]/60 dark:hover:bg-[#171D20]/60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-semibold text-[#14181A] dark:text-[#F5F0E6] leading-snug">
                          {post.title}
                        </p>
                        <span
                          className={`shrink-0 text-[11px] font-medium ${
                            post.status === 'published'
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : 'text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {post.status === 'published' ? 'Published' : 'Draft'}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-[#6E685D] dark:text-[#B5AFA4]">
                        {post.category} · /blog/{post.slug}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Post Editor */}
          <form onSubmit={(e) => handleSaveBlogPost(e)} className={`xl:col-span-7 ${CARD_CLS} space-y-4`}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5DEC9]/70 dark:border-[#D4AF37]/15 pb-3">
              <h3 className="font-display text-2xl font-semibold">
                {editingPostId ? 'Edit Journal Article' : 'Compose New Article'}
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                {blogForm.slug && (
                  <button
                    type="button"
                    onClick={() =>
                      openPreview(
                        blogForm.status === 'published'
                          ? `/blog/${blogForm.slug}`
                          : `/blog/${blogForm.slug}?preview=1`
                      )
                    }
                    className={BTN_SECONDARY}
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>{blogForm.status === 'published' ? 'View Live' : 'Preview Draft'}</span>
                  </button>
                )}
                {editingPostId && (
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch(`/api/admin/blog/${editingPostId}`, { method: 'DELETE' });
                      onSuccess('Article deleted.');
                      resetBlogForm();
                      await onRefresh();
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-red-400/40 px-3 py-2 text-xs font-medium text-red-700 dark:text-red-300 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete</span>
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium mb-1">Article Title *</label>
                <input
                  type="text"
                  required
                  value={blogForm.title}
                  onChange={(e) => setBlogForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="How Spine Width Math Prevents Print Margin Rejection"
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1">URL Slug</label>
                <input
                  type="text"
                  value={blogForm.slug}
                  onChange={(e) => setBlogForm((f) => ({ ...f, slug: e.target.value }))}
                  placeholder="auto-generated-from-title"
                  className={`${INPUT_CLS} font-mono`}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1">Category</label>
                <input
                  type="text"
                  value={blogForm.category}
                  onChange={(e) => setBlogForm((f) => ({ ...f, category: e.target.value }))}
                  placeholder="Editorial Craft"
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1">Author Name</label>
                <input
                  type="text"
                  value={blogForm.author_name}
                  onChange={(e) => setBlogForm((f) => ({ ...f, author_name: e.target.value }))}
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1">Status</label>
                <select
                  value={blogForm.status}
                  onChange={(e) =>
                    setBlogForm((f) => ({ ...f, status: e.target.value === 'published' ? 'published' : 'draft' }))
                  }
                  className={INPUT_CLS}
                >
                  <option value="draft">Draft (Admin Preview Only)</option>
                  <option value="published">Published (Live &amp; Indexed)</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium mb-1">Tags (comma-separated)</label>
                <input
                  type="text"
                  value={blogForm.tags}
                  onChange={(e) => setBlogForm((f) => ({ ...f, tags: e.target.value }))}
                  placeholder="book design, typography, print finishing"
                  className={INPUT_CLS}
                />
              </div>
            </div>

            <div className="rounded-lg border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0]/75 dark:bg-[#0A0D0E]/75 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold">Cover Artwork &amp; Alt Text</span>
                <label className={BTN_SECONDARY}>
                  <Crop className="h-3.5 w-3.5" />
                  <span>Upload &amp; Crop Cover</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) setCropContext({ file: f, target: 'blog_cover' });
                    }}
                    className="sr-only"
                  />
                </label>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  placeholder="/api/public-media/... or asset URL"
                  value={blogForm.cover_image}
                  onChange={(e) => setBlogForm((f) => ({ ...f, cover_image: e.target.value }))}
                  className={`${INPUT_CLS} font-mono`}
                />
                <input
                  type="text"
                  placeholder="Accessible cover image alt text"
                  value={blogForm.cover_alt}
                  onChange={(e) => setBlogForm((f) => ({ ...f, cover_alt: e.target.value }))}
                  className={INPUT_CLS}
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium mb-1">Editorial Excerpt</label>
              <textarea
                rows={2}
                value={blogForm.excerpt}
                onChange={(e) => setBlogForm((f) => ({ ...f, excerpt: e.target.value }))}
                placeholder="Brief summary displayed on the journal grid and search previews..."
                className={INPUT_CLS}
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium mb-1">Article Body Content *</label>
              <textarea
                rows={8}
                required
                value={blogForm.content}
                onChange={(e) => setBlogForm((f) => ({ ...f, content: e.target.value }))}
                placeholder="Write clear editorial paragraphs separated by blank lines..."
                className={INPUT_CLS}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 pt-1">
              <input
                type="text"
                placeholder="SEO Meta Title"
                value={blogForm.seo_title}
                onChange={(e) => setBlogForm((f) => ({ ...f, seo_title: e.target.value }))}
                className={INPUT_CLS}
              />
              <input
                type="text"
                placeholder="SEO Focus Keyword"
                value={blogForm.focus_keyword}
                onChange={(e) => setBlogForm((f) => ({ ...f, focus_keyword: e.target.value }))}
                className={INPUT_CLS}
              />
              <input
                type="text"
                placeholder="SEO Meta Description"
                value={blogForm.seo_description}
                onChange={(e) => setBlogForm((f) => ({ ...f, seo_description: e.target.value }))}
                className={INPUT_CLS}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2">
              <button type="submit" disabled={savingBlog} className={BTN_PRIMARY}>
                <span>{savingBlog ? 'Saving...' : editingPostId ? 'Save Changes' : 'Save Article'}</span>
              </button>
              {blogForm.status === 'draft' && (
                <button
                  type="button"
                  disabled={savingBlog}
                  onClick={(e) => handleSaveBlogPost(e as unknown as FormEvent, 'published')}
                  className={BTN_SECONDARY}
                >
                  Publish Live Now
                </button>
              )}
            </div>
          </form>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 2. CUSTOM CMS PAGES, NAVIGATION & VERSION ROLLBACK
  // =========================================================================
  if (section === 'pages-nav') {
    const updateNavLink = (
      group: 'headerLinks' | 'footerLinks',
      idx: number,
      patch: Partial<NavigationLinkItem>
    ) => {
      setNavForm((prev) => ({
        ...prev,
        [group]: prev[group].map((item, i) => (i === idx ? { ...item, ...patch } : item)),
      }));
    };

    const removeNavLink = (group: 'headerLinks' | 'footerLinks', idx: number) => {
      setNavForm((prev) => ({
        ...prev,
        [group]: prev[group].filter((_, i) => i !== idx),
      }));
    };

    const resetPageForm = () => {
      setEditingPageId(null);
      setPageForm({
        title: '',
        slug: '',
        summary: '',
        hero_image: '',
        template: 'editorial',
        status: 'draft',
        show_in_nav: false,
        nav_label: '',
        sort_order: 0,
        seo_title: '',
        seo_description: '',
        sections: [{ heading: '', body: '' }],
      });
    };

    const loadPageIntoEditor = (pg: CmsPage) => {
      const secs =
        Array.isArray(pg.sections) && pg.sections.length > 0
          ? pg.sections
          : Array.isArray(pg.content_sections) && pg.content_sections.length > 0
            ? pg.content_sections
            : [{ heading: '', body: '' }];
      setEditingPageId(pg.id);
      setPageForm({
        title: pg.title,
        slug: pg.slug,
        summary: pg.summary || '',
        hero_image: pg.hero_image || '',
        template: pg.template || 'editorial',
        status: pg.status || 'draft',
        show_in_nav: pg.show_in_nav === 1,
        nav_label: pg.nav_label || '',
        sort_order: pg.sort_order || 0,
        seo_title: pg.seo_title || '',
        seo_description: pg.seo_description || '',
        sections: secs,
      });
    };

    return (
      <div className="space-y-6">
        <ImageCropModal
          file={cropContext?.file || null}
          onCancel={() => setCropContext(null)}
          onConfirm={handleCroppedUpload}
        />

        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'navigation', label: 'Header & Footer Navigation' },
              { id: 'pages', label: `Custom CMS Pages (${cmsPages.length})` },
              { id: 'revisions', label: `Version History & Rollback (${cmsRevisions.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setPagesNavTab(t.id)}
              className={`rounded-md px-3.5 py-2 text-xs font-medium cursor-pointer ${
                pagesNavTab === t.id
                  ? 'bg-[#121719] text-[#F5F0E6] dark:bg-[#D4AF37] dark:text-[#0A0D0E]'
                  : 'bg-white dark:bg-[#121719] text-[#4B463D] dark:text-[#B5AFA4] border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {pagesNavTab === 'navigation' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSavingNav(true);
              try {
                await apiFetch('/api/admin/navigation', {
                  method: 'PUT',
                  json: { navigation: navForm },
                });
                onSuccess('Header & footer navigation saved (revision stored).');
                await onRefresh();
              } catch (err) {
                onError(err instanceof Error ? err.message : 'Unable to save navigation.');
              } finally {
                setSavingNav(false);
              }
            }}
            className={`${CARD_CLS} space-y-6`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-semibold">Navigation Menu Manager</h2>
                <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">
                  Control primary header links, call-to-action button, and footer studio links live across every page.
                </p>
              </div>
              <button type="submit" disabled={savingNav} className={BTN_PRIMARY}>
                {savingNav ? 'Saving...' : 'Save Navigation'}
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 rounded-lg border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0]/75 dark:bg-[#0A0D0E]/75 p-4">
              <div>
                <label className="block text-[11px] font-medium mb-1">Header Primary CTA Label</label>
                <input
                  type="text"
                  value={navForm.headerCtaLabel}
                  onChange={(e) => setNavForm((n) => ({ ...n, headerCtaLabel: e.target.value }))}
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1">Header Primary CTA Path</label>
                <input
                  type="text"
                  value={navForm.headerCtaPath}
                  onChange={(e) => setNavForm((n) => ({ ...n, headerCtaPath: e.target.value }))}
                  className={`${INPUT_CLS} font-mono`}
                />
              </div>
            </div>

            {(['headerLinks', 'footerLinks'] as const).map((group) => (
              <div key={group} className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold">
                    {group === 'headerLinks' ? 'Header Navigation Links' : 'Footer Studio Links'}
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      setNavForm((prev) => ({
                        ...prev,
                        [group]: [...prev[group], { label: 'New Link', path: '/', visible: true }],
                      }))
                    }
                    className={BTN_SECONDARY}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Link</span>
                  </button>
                </div>
                <div className="space-y-2">
                  {navForm[group].map((link, idx) => (
                    <div
                      key={`${group}-${idx}`}
                      className="grid grid-cols-1 gap-2 sm:grid-cols-12 items-center rounded-lg border border-[#E5DEC9]/70 dark:border-[#D4AF37]/15 p-2.5"
                    >
                      <input
                        type="text"
                        value={link.label}
                        onChange={(e) => updateNavLink(group, idx, { label: e.target.value })}
                        placeholder="Label"
                        className={`${INPUT_CLS} sm:col-span-4`}
                      />
                      <input
                        type="text"
                        value={link.path}
                        onChange={(e) => updateNavLink(group, idx, { path: e.target.value })}
                        placeholder="/route-path"
                        className={`${INPUT_CLS} sm:col-span-5 font-mono`}
                      />
                      <label className="sm:col-span-2 inline-flex items-center gap-1.5 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={link.visible !== false}
                          onChange={(e) => updateNavLink(group, idx, { visible: e.target.checked })}
                        />
                        <span>Visible</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => removeNavLink(group, idx)}
                        aria-label="Remove navigation link"
                        className="sm:col-span-1 justify-self-end text-red-600 dark:text-red-400 p-1 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </form>
        )}

        {pagesNavTab === 'pages' && (
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            <div className="xl:col-span-4 space-y-3">
              <div className={`${CARD_CLS} space-y-3`}>
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-xl font-semibold">Custom Pages</h3>
                  <button type="button" onClick={resetPageForm} className={BTN_PRIMARY}>
                    <Plus className="h-3.5 w-3.5" />
                    <span>New Page</span>
                  </button>
                </div>
                {cmsPages.length === 0 ? (
                  <p className="py-4 text-xs text-[#6E685D] dark:text-[#B5AFA4]">
                    No custom pages created yet. Build landing pages accessible at /p/your-slug.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {cmsPages.map((pg) => (
                      <div
                        key={pg.id}
                        onClick={() => loadPageIntoEditor(pg)}
                        className={`rounded-lg border p-3 text-xs cursor-pointer ${
                          editingPageId === pg.id
                            ? 'border-[#C89D54] dark:border-[#D4AF37] bg-[#FAF7F0] dark:bg-[#171D20]'
                            : 'border-[#E5DEC9]/70 dark:border-[#D4AF37]/15'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold">{pg.title}</span>
                          <span
                            className={
                              pg.status === 'published'
                                ? 'text-emerald-700 dark:text-emerald-300'
                                : 'text-amber-700 dark:text-amber-300'
                            }
                          >
                            {pg.status}
                          </span>
                        </div>
                        <p className="mt-1 font-mono text-[11px] text-[#6E685D] dark:text-[#B5AFA4]">
                          /p/{pg.slug}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setSavingPage(true);
                try {
                  const payload = {
                    ...pageForm,
                    sections: pageForm.sections.filter((s) => s.heading.trim() || s.body.trim()),
                  };
                  if (editingPageId) {
                    await apiFetch(`/api/admin/pages/${editingPageId}`, { method: 'PUT', json: payload });
                    onSuccess('Custom page updated.');
                  } else {
                    const res = await apiFetch<{ page: CmsPage }>('/api/admin/pages', {
                      method: 'POST',
                      json: payload,
                    });
                    setEditingPageId(res.page.id);
                    setPageForm((p) => ({ ...p, slug: res.page.slug }));
                    onSuccess('Custom page created.');
                  }
                  await onRefresh();
                } catch (err) {
                  onError(err instanceof Error ? err.message : 'Unable to save CMS page.');
                } finally {
                  setSavingPage(false);
                }
              }}
              className={`xl:col-span-8 ${CARD_CLS} space-y-4`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5DEC9]/70 dark:border-[#D4AF37]/15 pb-3">
                <h3 className="font-display text-2xl font-semibold">
                  {editingPageId ? 'Edit Custom Page' : 'Create Custom Page'}
                </h3>
                <div className="flex items-center gap-2">
                  {pageForm.slug && (
                    <button
                      type="button"
                      onClick={() =>
                        openPreview(
                          pageForm.status === 'published'
                            ? `/p/${pageForm.slug}`
                            : `/p/${pageForm.slug}?preview=1`
                        )
                      }
                      className={BTN_SECONDARY}
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Preview</span>
                    </button>
                  )}
                  {editingPageId && (
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/admin/pages/${editingPageId}`, { method: 'DELETE' });
                        onSuccess('Page deleted.');
                        resetPageForm();
                        await onRefresh();
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-red-400/40 px-3 py-2 text-xs text-red-700 dark:text-red-300 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium mb-1">Page Title *</label>
                  <input
                    type="text"
                    required
                    value={pageForm.title}
                    onChange={(e) => setPageForm((p) => ({ ...p, title: e.target.value }))}
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1">Status</label>
                  <select
                    value={pageForm.status}
                    onChange={(e) =>
                      setPageForm((p) => ({ ...p, status: e.target.value === 'published' ? 'published' : 'draft' }))
                    }
                    className={INPUT_CLS}
                  >
                    <option value="draft">Draft</option>
                    <option value="published">Published</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1">URL Slug (/p/...)</label>
                  <input
                    type="text"
                    value={pageForm.slug}
                    onChange={(e) => setPageForm((p) => ({ ...p, slug: e.target.value }))}
                    placeholder="custom-guidelines"
                    className={`${INPUT_CLS} font-mono`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1">Layout Template</label>
                  <select
                    value={pageForm.template}
                    onChange={(e) =>
                      setPageForm((p) => ({ ...p, template: e.target.value as 'editorial' | 'landing' | 'policy' }))
                    }
                    className={INPUT_CLS}
                  >
                    <option value="editorial">Editorial Essay</option>
                    <option value="landing">Showcase Landing</option>
                    <option value="policy">Reference / Policy</option>
                  </select>
                </div>
                <div className="flex items-end pb-1">
                  <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pageForm.show_in_nav}
                      onChange={(e) => setPageForm((p) => ({ ...p, show_in_nav: e.target.checked }))}
                    />
                    <span>Show in Navigation API</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium mb-1">Lead Summary</label>
                <textarea
                  rows={2}
                  value={pageForm.summary}
                  onChange={(e) => setPageForm((p) => ({ ...p, summary: e.target.value }))}
                  className={INPUT_CLS}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  placeholder="Optional Hero Banner URL"
                  value={pageForm.hero_image}
                  onChange={(e) => setPageForm((p) => ({ ...p, hero_image: e.target.value }))}
                  className={`${INPUT_CLS} flex-1 font-mono`}
                />
                <label className={BTN_SECONDARY}>
                  <Crop className="h-3.5 w-3.5" />
                  <span>Upload &amp; Crop Hero</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) setCropContext({ file: f, target: 'page_hero' });
                    }}
                    className="sr-only"
                  />
                </label>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">Content Sections</span>
                  <button
                    type="button"
                    onClick={() =>
                      setPageForm((p) => ({ ...p, sections: [...p.sections, { heading: '', body: '' }] }))
                    }
                    className={BTN_SECONDARY}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Section</span>
                  </button>
                </div>
                {pageForm.sections.map((sec, idx) => (
                  <div
                    key={idx}
                    className="space-y-2 rounded-lg border border-[#E5DEC9]/70 dark:border-[#D4AF37]/15 bg-[#FAF7F0]/70 dark:bg-[#0A0D0E]/70 p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <input
                        type="text"
                        placeholder={`Section ${idx + 1} Heading`}
                        value={sec.heading}
                        onChange={(e) =>
                          setPageForm((p) => ({
                            ...p,
                            sections: p.sections.map((s, i) =>
                              i === idx ? { ...s, heading: e.target.value } : s
                            ),
                          }))
                        }
                        className={INPUT_CLS}
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setPageForm((p) => ({
                            ...p,
                            sections: p.sections.filter((_, i) => i !== idx),
                          }))
                        }
                        className="text-red-600 dark:text-red-400 p-1.5 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <textarea
                      rows={3}
                      placeholder="Section copy..."
                      value={sec.body}
                      onChange={(e) =>
                        setPageForm((p) => ({
                          ...p,
                          sections: p.sections.map((s, i) =>
                            i === idx ? { ...s, body: e.target.value } : s
                          ),
                        }))
                      }
                      className={INPUT_CLS}
                    />
                  </div>
                ))}
              </div>

              <button type="submit" disabled={savingPage} className={BTN_PRIMARY}>
                {savingPage ? 'Saving Page...' : editingPageId ? 'Save Page Changes' : 'Create Custom Page'}
              </button>
            </form>
          </div>
        )}

        {pagesNavTab === 'revisions' && (
          <div className={`${CARD_CLS} space-y-4`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-semibold">CMS Version History &amp; Rollback</h2>
                <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">
                  Every update to navigation, site settings, blog posts, and custom pages records an immutable snapshot.
                </p>
              </div>
              <select
                value={revEntityFilter}
                onChange={(e) => setRevEntityFilter(e.target.value)}
                className="rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-1.5 text-xs"
              >
                <option value="all">All Entity Types</option>
                <option value="site_setting">Site &amp; Navigation Settings</option>
                <option value="blog_post">Blog Posts</option>
                <option value="cms_page">Custom CMS Pages</option>
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E5DEC9]/60 dark:border-[#D4AF37]/10 text-[#6E685D] dark:text-[#B5AFA4]">
                  <tr>
                    <th className="py-2.5 pr-4 font-medium">Entity</th>
                    <th className="py-2.5 pr-4 font-medium">Version</th>
                    <th className="py-2.5 pr-4 font-medium">Summary</th>
                    <th className="py-2.5 pr-4 font-medium">Author</th>
                    <th className="py-2.5 pr-4 font-medium">Timestamp</th>
                    <th className="py-2.5 text-right font-medium">Restore</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE9DA]/60 dark:divide-[#D4AF37]/10">
                  {filteredRevisions.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-[#6E685D] dark:text-[#B5AFA4]">
                        No version revisions recorded yet.
                      </td>
                    </tr>
                  ) : (
                    filteredRevisions.map((rev) => (
                      <tr key={rev.id}>
                        <td className="py-2.5 pr-4 font-mono">
                          {rev.entity_type} · {rev.entity_key}
                        </td>
                        <td className="py-2.5 pr-4 font-mono tabular-nums">v{rev.version_number}</td>
                        <td className="py-2.5 pr-4">{rev.change_summary}</td>
                        <td className="py-2.5 pr-4">{rev.changed_by}</td>
                        <td className="py-2.5 pr-4 font-mono tabular-nums text-[#6E685D] dark:text-[#B5AFA4]">
                          {new Date(rev.created_at).toLocaleString()}
                        </td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            disabled={restoringRevId === rev.id}
                            onClick={async () => {
                              setRestoringRevId(rev.id);
                              try {
                                await apiFetch(`/api/admin/cms-revisions/${rev.id}/restore`, {
                                  method: 'POST',
                                });
                                onSuccess(`Restored ${rev.entity_type} (${rev.entity_key}) to v${rev.version_number}.`);
                                await onRefresh();
                              } catch (err) {
                                onError(err instanceof Error ? err.message : 'Rollback failed.');
                              } finally {
                                setRestoringRevId(null);
                              }
                            }}
                            className={BTN_SECONDARY}
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>{restoringRevId === rev.id ? 'Restoring...' : 'Restore'}</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // 3. MEDIA LIBRARY & ASSET MANAGER
  // =========================================================================
  if (section === 'files') {
    return (
      <div className="space-y-6">
        <ImageCropModal
          file={cropContext?.file || null}
          onCancel={() => setCropContext(null)}
          onConfirm={handleCroppedUpload}
        />

        <input
          ref={replaceInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => {
            const f = e.target.files?.[0];
            const targetId = replacingFileId;
            e.target.value = '';
            setReplacingFileId(null);
            if (f && targetId) {
              setCropContext({ file: f, target: 'media_replace', replaceFileId: targetId });
            }
          }}
          className="sr-only"
        />

        {/* Upload & Crop Bar */}
        <div className={`${CARD_CLS} space-y-4`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-semibold">Studio Media Library</h2>
              <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">
                Crop, upload, edit accessible alt text, or replace public assets in-place without breaking storefront URLs.
              </p>
            </div>
            <label className={BTN_PRIMARY}>
              <Upload className="h-3.5 w-3.5" />
              <span>{uploadingMedia ? 'Uploading...' : 'Upload & Crop Image'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={uploadingMedia}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) setCropContext({ file: f, target: 'media_upload' });
                }}
                className="sr-only"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <select
              value={uploadPurpose}
              onChange={(e) => setUploadPurpose(e.target.value)}
              className={INPUT_CLS}
            >
              <option value="blog_media">Purpose: Blog Media</option>
              <option value="page_media">Purpose: Custom Page Media</option>
              <option value="portfolio">Purpose: Portfolio Artwork</option>
              <option value="product_image">Purpose: Product Image</option>
              <option value="invitation_media">Purpose: Invitation Suite</option>
              <option value="brand_asset">Purpose: Brand Logo / Asset</option>
            </select>
            <input
              type="text"
              placeholder="Optional Title before upload"
              value={uploadTitle}
              onChange={(e) => setUploadTitle(e.target.value)}
              className={INPUT_CLS}
            />
            <input
              type="text"
              placeholder="Optional Alt Text for SEO"
              value={uploadAltText}
              onChange={(e) => setUploadAltText(e.target.value)}
              className={INPUT_CLS}
            />
          </div>
        </div>

        {/* Search & Filter */}
        <div className={`${CARD_CLS} space-y-4`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#6E685D]" />
              <input
                type="search"
                placeholder="Search filenames, titles, alt text..."
                value={mediaSearch}
                onChange={(e) => setMediaSearch(e.target.value)}
                className={`${INPUT_CLS} pl-8`}
              />
            </div>
            <select
              value={mediaPurposeFilter}
              onChange={(e) => setMediaPurposeFilter(e.target.value)}
              className="rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs"
            >
              <option value="all">All Purposes ({files.length})</option>
              <option value="portfolio">Portfolio</option>
              <option value="product_image">Product Image</option>
              <option value="blog_media">Blog Media</option>
              <option value="page_media">Page Media</option>
              <option value="brand_asset">Brand Asset</option>
              <option value="final_artwork">Final Order Deliverables</option>
              <option value="reference">Customer Reference Uploads</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E5DEC9]/60 dark:border-[#D4AF37]/10 text-[#6E685D] dark:text-[#B5AFA4]">
                <tr>
                  <th className="py-2.5 pr-4 font-medium">Preview / Name</th>
                  <th className="py-2.5 pr-4 font-medium">Metadata (Title &amp; Alt)</th>
                  <th className="py-2.5 pr-4 font-medium">Purpose &amp; Scope</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Size</th>
                  <th className="py-2.5 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE9DA]/60 dark:divide-[#D4AF37]/10">
                {filteredMediaFiles.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-[#6E685D] dark:text-[#B5AFA4]">
                      No media assets match your filter.
                    </td>
                  </tr>
                ) : (
                  filteredMediaFiles.map((f) => {
                    const isImage = f.mime_type?.startsWith('image/');
                    const publicUrl = `/api/public-media/${f.id}`;
                    const isEditingMeta = editingMediaId === f.id;
                    return (
                      <tr key={f.id}>
                        <td className="py-3 pr-4">
                          <div className="flex items-center gap-3">
                            {isImage && f.is_public === 1 ? (
                              <img
                                src={`${publicUrl}?v=${encodeURIComponent(f.updated_at || f.created_at)}`}
                                alt={f.alt_text || f.original_name}
                                className="h-11 w-14 shrink-0 rounded object-cover bg-[#0A0D0E] border border-[#D4AF37]/20"
                              />
                            ) : (
                              <div className="flex h-11 w-14 shrink-0 items-center justify-center rounded bg-[#EFE9DA] dark:bg-[#0A0D0E] text-[#6E685D]">
                                <ImageIcon className="h-4 w-4" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="font-medium truncate max-w-[200px]">{f.original_name}</p>
                              <p className="font-mono text-[10px] text-[#6E685D] dark:text-[#B5AFA4]">
                                ID #{f.id} {f.order_number ? `· ${f.order_number}` : ''}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 pr-4 max-w-[260px]">
                          {isEditingMeta ? (
                            <div className="space-y-1.5">
                              <input
                                type="text"
                                placeholder="Title"
                                value={mediaMetaForm.title}
                                onChange={(e) => setMediaMetaForm((m) => ({ ...m, title: e.target.value }))}
                                className={INPUT_CLS}
                              />
                              <input
                                type="text"
                                placeholder="Alt text"
                                value={mediaMetaForm.alt_text}
                                onChange={(e) => setMediaMetaForm((m) => ({ ...m, alt_text: e.target.value }))}
                                className={INPUT_CLS}
                              />
                              <div className="flex gap-1.5">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await apiFetch(`/api/admin/files/${f.id}`, {
                                      method: 'PATCH',
                                      json: mediaMetaForm,
                                    });
                                    setEditingMediaId(null);
                                    onSuccess('Media metadata saved.');
                                    await onRefresh();
                                  }}
                                  className="rounded bg-[#121719] dark:bg-[#D4AF37] px-2.5 py-1 text-[11px] font-medium text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingMediaId(null)}
                                  className="text-[11px] underline cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-0.5">
                              <p className="font-medium truncate">{f.title || '—'}</p>
                              <p className="text-[11px] text-[#6E685D] dark:text-[#B5AFA4] truncate">
                                Alt: {f.alt_text || 'Not set'}
                              </p>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMediaId(f.id);
                                  setMediaMetaForm({
                                    title: f.title || '',
                                    alt_text: f.alt_text || '',
                                  });
                                }}
                                className="text-[11px] text-[#8E6822] dark:text-[#D4AF37] hover:underline cursor-pointer"
                              >
                                Edit Metadata
                              </button>
                            </div>
                          )}
                        </td>
                        <td className="py-3 pr-4">
                          <p className="font-mono">{f.file_purpose}</p>
                          <p className="text-[11px] text-[#6E685D] dark:text-[#B5AFA4]">
                            {f.is_public ? 'Public CDN Route' : 'Private Authorized'}
                          </p>
                        </td>
                        <td className="py-3 pr-4 text-right font-mono tabular-nums">
                          {(f.size_bytes / 1024).toFixed(1)} KB
                        </td>
                        <td className="py-3 text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            {f.is_public === 1 && (
                              <>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await navigator.clipboard?.writeText(publicUrl);
                                    setCopiedFileId(f.id);
                                    setTimeout(() => setCopiedFileId(null), 1600);
                                  }}
                                  title="Copy public media URL"
                                  className="inline-flex items-center gap-1 text-[11px] text-[#8E6822] dark:text-[#D4AF37] hover:underline cursor-pointer"
                                >
                                  {copiedFileId === f.id ? (
                                    <>
                                      <Check className="h-3.5 w-3.5" /> Copied
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="h-3.5 w-3.5" /> URL
                                    </>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReplacingFileId(f.id);
                                    replaceInputRef.current?.click();
                                  }}
                                  className="inline-flex items-center gap-1 text-[11px] hover:underline cursor-pointer"
                                >
                                  <Crop className="h-3.5 w-3.5" /> Replace
                                </button>
                              </>
                            )}
                            <a
                              href={f.is_public ? publicUrl : `/api/files/${f.id}/download`}
                              download
                              className="inline-flex items-center gap-1 text-[11px] hover:underline"
                            >
                              <Download className="h-3.5 w-3.5" />
                            </a>
                            <button
                              type="button"
                              onClick={async () => {
                                await apiFetch(`/api/admin/files/${f.id}`, { method: 'DELETE' });
                                onSuccess('Asset deleted.');
                                await onRefresh();
                              }}
                              aria-label="Delete asset"
                              className="text-red-600 dark:text-red-400 hover:opacity-80 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 4. REAL SQLITE DATABASE BACKUPS & INTEGRITY VERIFICATION
  // =========================================================================
  if (section === 'backups') {
    return (
      <div className="space-y-6">
        <div className={`${CARD_CLS} space-y-4`}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-[#8E6822] dark:text-[#D4AF37]">
                <Database className="h-4 w-4" />
                <span>SQLite Hot Snapshot Engine · Automated 24-Hour Schedule</span>
              </div>
              <h2 className="mt-1 font-display text-2xl font-semibold">Database Backups &amp; Recovery</h2>
              <p className="mt-1 text-xs text-[#6E685D] dark:text-[#B5AFA4]">
                Every snapshot uses consistent online SQLite backup (`db.backup`), generates a SHA-256 checksum, and retains the newest{' '}
                <strong className="font-mono tabular-nums">{backupRetentionCount}</strong> snapshots automatically.
              </p>
            </div>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setCreatingBackup(true);
              try {
                await apiFetch('/api/admin/backups/create', {
                  method: 'POST',
                  json: { notes: backupNotes },
                });
                setBackupNotes('');
                onSuccess('Consistent SQLite database snapshot created and checksummed.');
                await onRefresh();
              } catch (err) {
                onError(err instanceof Error ? err.message : 'Backup creation failed.');
              } finally {
                setCreatingBackup(false);
              }
            }}
            className="flex flex-col gap-3 sm:flex-row sm:items-center"
          >
            <input
              type="text"
              placeholder="Optional snapshot label/notes (e.g. Pre-promotion checkpoint)..."
              value={backupNotes}
              onChange={(e) => setBackupNotes(e.target.value)}
              className={`${INPUT_CLS} flex-1`}
            />
            <button type="submit" disabled={creatingBackup} className={BTN_PRIMARY}>
              <Database className="h-3.5 w-3.5" />
              <span>{creatingBackup ? 'Creating Snapshot...' : 'Create Database Snapshot'}</span>
            </button>
          </form>

          {lastVerifyResult && (
            <div className="rounded-lg border border-emerald-400/50 bg-emerald-50 dark:bg-emerald-950/35 px-4 py-3 text-xs text-emerald-900 dark:text-emerald-200 flex flex-wrap items-center justify-between gap-2">
              <span>
                Verified <strong>{lastVerifyResult.backupName}</strong> · PRAGMA integrity_check:{' '}
                <strong className="font-mono uppercase">{lastVerifyResult.integrityCheck}</strong> · Records:{' '}
                <span className="font-mono tabular-nums">
                  {lastVerifyResult.counts.orders} orders · {lastVerifyResult.counts.services} services ·{' '}
                  {lastVerifyResult.counts.customers} customers
                </span>
              </span>
              <button
                type="button"
                onClick={() => setLastVerifyResult(null)}
                className="text-[11px] underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}
        </div>

        <div className={`${CARD_CLS} overflow-x-auto`}>
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E5DEC9]/60 dark:border-[#D4AF37]/10 text-[#6E685D] dark:text-[#B5AFA4]">
              <tr>
                <th className="py-2.5 pr-4 font-medium">Snapshot</th>
                <th className="py-2.5 pr-4 font-medium">Type</th>
                <th className="py-2.5 pr-4 font-medium">SHA-256 Digest</th>
                <th className="py-2.5 pr-4 font-medium">Status</th>
                <th className="py-2.5 pr-4 font-medium text-right">Size</th>
                <th className="py-2.5 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFE9DA]/60 dark:divide-[#D4AF37]/10">
              {backups.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-[#6E685D] dark:text-[#B5AFA4]">
                    No database snapshots recorded yet. Click Create Database Snapshot above to store one now.
                  </td>
                </tr>
              ) : (
                backups.map((b) => (
                  <tr key={b.id}>
                    <td className="py-3 pr-4">
                      <p className="font-semibold">{b.backup_name}</p>
                      <p className="font-mono text-[11px] text-[#6E685D] dark:text-[#B5AFA4]">
                        {b.file_name} · {new Date(b.created_at).toLocaleString()}
                      </p>
                      {b.notes && (
                        <p className="text-[11px] text-[#4B463D] dark:text-[#DFD9CE] mt-0.5">{b.notes}</p>
                      )}
                    </td>
                    <td className="py-3 pr-4 uppercase font-mono">{b.backup_type}</td>
                    <td className="py-3 pr-4 font-mono text-[11px] text-[#6E685D] dark:text-[#B5AFA4]">
                      {b.sha256 ? `${b.sha256.slice(0, 14)}…` : '—'}
                    </td>
                    <td className="py-3 pr-4">
                      <span
                        className={`font-medium ${
                          b.status === 'verified'
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : b.status === 'failed'
                              ? 'text-red-700 dark:text-red-300'
                              : 'text-[#8E6822] dark:text-[#D4AF37]'
                        }`}
                      >
                        {b.status === 'verified' ? 'Verified Integrity' : b.status}
                      </span>
                      {b.verified_at && (
                        <p className="font-mono text-[10px] text-[#6E685D] dark:text-[#B5AFA4]">
                          {new Date(b.verified_at).toLocaleString()}
                        </p>
                      )}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums">
                      {(b.size_bytes / 1024).toFixed(1)} KB
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          disabled={verifyingBackupId === b.id}
                          onClick={async () => {
                            setVerifyingBackupId(b.id);
                            try {
                              const res = await apiFetch<{
                                ok: boolean;
                                integrityCheck: string;
                                counts: { orders: number; services: number; customers: number };
                              }>(`/api/admin/backups/${b.id}/verify`, { method: 'POST' });
                              setLastVerifyResult({
                                backupName: b.backup_name,
                                integrityCheck: res.integrityCheck,
                                counts: res.counts,
                              });
                              onSuccess(`Snapshot ${b.backup_name} passed PRAGMA integrity_check.`);
                              await onRefresh();
                            } catch (err) {
                              onError(err instanceof Error ? err.message : 'Integrity check failed.');
                            } finally {
                              setVerifyingBackupId(null);
                            }
                          }}
                          className={BTN_SECONDARY}
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          <span>{verifyingBackupId === b.id ? 'Checking...' : 'Verify'}</span>
                        </button>
                        <a
                          href={`/api/admin/backups/${b.id}/download`}
                          download
                          className={BTN_SECONDARY}
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>.db</span>
                        </a>
                        <button
                          type="button"
                          onClick={async () => {
                            await apiFetch(`/api/admin/backups/${b.id}`, { method: 'DELETE' });
                            onSuccess('Snapshot deleted.');
                            await onRefresh();
                          }}
                          aria-label="Delete backup"
                          className="text-red-600 dark:text-red-400 p-1.5 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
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

  // =========================================================================
  // 5. UNIFIED ENTERPRISE SECURITY CONSOLE
  // =========================================================================
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Change Password */}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!/^(?=.*[A-Za-z])(?=.*[\d\W_]).{10,}$/.test(newPassword)) {
              onError(
                'New password must be at least 10 characters and include at least one letter and one number or symbol.'
              );
              return;
            }
            if (newPassword !== confirmNewPassword) {
              onError('New password confirmation does not match.');
              return;
            }
            setSavingPassword(true);
            try {
              const res = await apiFetch<{ message: string; token?: string }>('/api/admin/auth/change-password', {
                method: 'POST',
                json: { currentPassword, newPassword },
              });
              if (res.token) {
                setAdminBearerToken(res.token);
              }
              setCurrentPassword('');
              setNewPassword('');
              setConfirmNewPassword('');
              onSuccess(res.message || 'Password updated cleanly.');
              await onRefresh();
            } catch (err) {
              onError(err instanceof Error ? err.message : 'Unable to change Admin password.');
            } finally {
              setSavingPassword(false);
            }
          }}
          className={`${CARD_CLS} space-y-4`}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[#8E6822] dark:text-[#D4AF37]" />
              <h2 className="font-display text-xl font-semibold">Rotate Admin Password</h2>
            </div>
            <button
              type="button"
              onClick={() => setShowPwdFields((v) => !v)}
              className="inline-flex items-center gap-1 text-xs text-[#8E6822] dark:text-[#D4AF37] cursor-pointer"
            >
              {showPwdFields ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              <span>{showPwdFields ? 'Hide' : 'Show'}</span>
            </button>
          </div>
          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-medium mb-1">Current Password</label>
              <input
                type={showPwdFields ? 'text' : 'password'}
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium mb-1">
                New Password (10+ chars, letter + number/symbol)
              </label>
              <input
                type={showPwdFields ? 'text' : 'password'}
                required
                minLength={10}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium mb-1">Confirm New Password</label>
              <input
                type={showPwdFields ? 'text' : 'password'}
                required
                minLength={10}
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                className={INPUT_CLS}
              />
            </div>
          </div>
          <button type="submit" disabled={savingPassword} className={BTN_PRIMARY}>
            {savingPassword ? 'Rotating Password...' : 'Update Password & Revoke Old Sessions'}
          </button>
        </form>

        {/* Trusted Browsers */}
        <div className={`${CARD_CLS} space-y-4`}>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#8E6822] dark:text-[#D4AF37]" />
            <h2 className="font-display text-xl font-semibold">Trusted Admin Browsers (14-Day)</h2>
          </div>
          {trustedDevices.length === 0 ? (
            <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">
              No browsers currently hold an active 14-day device pass.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
              {trustedDevices.map((d) => (
                <div
                  key={d.id}
                  className="flex items-center justify-between gap-3 border-b border-[#EFE9DA]/60 dark:border-[#D4AF37]/10 pb-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold truncate">{d.device_label || 'Trusted Browser'}</p>
                    <p className="font-mono text-[11px] text-[#6E685D] dark:text-[#B5AFA4] truncate">
                      {d.email || `Admin #${d.admin_id}`} · IP {d.ip_address} · Expires{' '}
                      {new Date(d.expires_at).toLocaleDateString()}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch(`/api/admin/trusted-devices/${d.id}`, { method: 'DELETE' });
                      onSuccess('Trusted browser pass revoked.');
                      await onRefresh();
                    }}
                    className="shrink-0 text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                  >
                    Revoke
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Add Admin + Accounts & Sessions */}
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
            <label className="block text-[11px] font-medium mb-1">Authorize Admin Email *</label>
            <input
              type="email"
              required
              value={newAdminEmail}
              onChange={(e) => setNewAdminEmail(e.target.value)}
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium mb-1">Full Name</label>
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

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className={`${CARD_CLS} space-y-3`}>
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

        <div className={`${CARD_CLS} space-y-3`}>
          <h3 className="font-display text-xl font-semibold">Active Admin Sessions</h3>
          {adminSessions.map((sess) => (
            <div
              key={sess.id}
              className="flex items-center justify-between border-b border-[#EFE9DA]/60 dark:border-[#D4AF37]/10 pb-2 text-xs"
            >
              <div>
                <p className="font-medium">{sess.email}</p>
                <p className="font-mono text-[#6E685D] dark:text-[#B5AFA4] tabular-nums">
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

      {/* Security Audit Logs */}
      <div className={`${CARD_CLS} space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-[#8E6822] dark:text-[#D4AF37]" />
            <h3 className="font-display text-xl font-semibold">Security Audit Trail</h3>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(['all', 'info', 'warning', 'critical'] as const).map((sev) => (
              <button
                key={sev}
                type="button"
                onClick={() => setLogSeverityFilter(sev)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize cursor-pointer ${
                  logSeverityFilter === sev
                    ? 'bg-[#121719] text-[#F5F0E6] dark:bg-[#D4AF37] dark:text-[#0A0D0E]'
                    : 'bg-[#FAF7F0] dark:bg-[#0A0D0E] text-[#4B463D] dark:text-[#B5AFA4]'
                }`}
              >
                {sev}
              </button>
            ))}
            <button type="button" onClick={onRefresh} className={BTN_SECONDARY}>
              <RefreshCw className="h-3 w-3" />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto max-h-96 overflow-y-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E5DEC9]/60 dark:border-[#D4AF37]/10 text-[#6E685D] dark:text-[#B5AFA4]">
              <tr>
                <th className="py-2 pr-4 font-medium">Event</th>
                <th className="py-2 pr-4 font-medium">Severity</th>
                <th className="py-2 pr-4 font-medium">Actor</th>
                <th className="py-2 pr-4 font-medium">IP / Context</th>
                <th className="py-2 text-right font-medium">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFE9DA]/60 dark:divide-[#D4AF37]/10">
              {filteredSecurityLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-[#6E685D] dark:text-[#B5AFA4]">
                    No security audit events recorded for this filter.
                  </td>
                </tr>
              ) : (
                filteredSecurityLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2.5 pr-4 font-mono">{log.event_type}</td>
                    <td className="py-2.5 pr-4">
                      <span
                        className={`font-medium uppercase text-[11px] ${
                          log.severity === 'critical'
                            ? 'text-red-700 dark:text-red-300'
                            : log.severity === 'warning'
                              ? 'text-amber-700 dark:text-amber-300'
                              : 'text-[#6E685D] dark:text-[#B5AFA4]'
                        }`}
                      >
                        {log.severity}
                      </span>
                    </td>
                    <td className="py-2.5 pr-4">
                      {log.actor_email || log.actor_role}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-[11px] text-[#6E685D] dark:text-[#B5AFA4] max-w-[280px] truncate">
                      {log.ip_address}
                      {parseLogDetails(log) ? ` · ${parseLogDetails(log)}` : ''}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-[#6E685D] dark:text-[#B5AFA4]">
                      {new Date(log.created_at).toLocaleString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
