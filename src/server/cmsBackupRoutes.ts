import Database from 'better-sqlite3';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { recordSecurityAuditEvent, resolveAdminSession } from './auth.ts';
import { db } from './db.ts';
import {
  PUBLIC_STORAGE_DIR,
  publicImageUpload,
  resolveSafeStoragePath,
  sanitizeDownloadFilename,
  verifyMagicBytes,
} from './uploads.ts';

export const BACKUP_STORAGE_DIR = path.resolve(process.cwd(), 'storage', 'backups');
if (!fs.existsSync(BACKUP_STORAGE_DIR)) {
  fs.mkdirSync(BACKUP_STORAGE_DIR, { recursive: true });
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function resolveSafeBackupPath(fileName: string): string | null {
  const safeName = path.basename(fileName);
  if (!safeName) return null;
  const resolved = path.resolve(BACKUP_STORAGE_DIR, safeName);
  if (!resolved.startsWith(BACKUP_STORAGE_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

export function saveCmsRevision(params: {
  entityType: string;
  entityKey: string;
  snapshot: unknown;
  changeSummary: string;
  changedBy: string;
}): number {
  const maxRow = db
    .prepare(
      `SELECT COALESCE(MAX(version_number), 0) AS maxVer
       FROM cms_revisions WHERE entity_type = ? AND entity_key = ?`
    )
    .get(params.entityType, params.entityKey) as { maxVer: number };

  const nextVer = Number(maxRow?.maxVer || 0) + 1;
  const info = db
    .prepare(
      `INSERT INTO cms_revisions (entity_type, entity_key, version_number, snapshot_json, change_summary, changed_by)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(
      params.entityType,
      params.entityKey,
      nextVer,
      JSON.stringify(params.snapshot),
      params.changeSummary.slice(0, 200),
      params.changedBy.slice(0, 140)
    );

  return Number(info.lastInsertRowid);
}

function mapBlogRow(row: Record<string, unknown>) {
  return {
    id: Number(row.id),
    title: String(row.title),
    slug: String(row.slug),
    excerpt: String(row.excerpt || ''),
    content: String(row.content || ''),
    category: String(row.category || 'Editorial Craft'),
    tags: safeJsonParse<string[]>(String(row.tags_json || '[]'), []),
    cover_image: row.cover_image ? String(row.cover_image) : null,
    cover_alt: String(row.cover_alt || ''),
    author_name: String(row.author_name || 'BookCraft Editorial Desk'),
    status: row.status === 'published' ? 'published' : 'draft',
    seo_title: String(row.seo_title || ''),
    seo_description: String(row.seo_description || ''),
    focus_keyword: String(row.focus_keyword || ''),
    noindex: Number(row.noindex || 0),
    published_at: row.published_at ? String(row.published_at) : null,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

function mapCmsPageRow(row: Record<string, unknown>) {
  return {
    id: Number(row.id),
    title: String(row.title),
    slug: String(row.slug),
    summary: String(row.summary || ''),
    sections: safeJsonParse(String(row.content_json || '[]'), []),
    hero_image: row.hero_image ? String(row.hero_image) : null,
    template: String(row.template || 'editorial'),
    status: row.status === 'published' ? 'published' : 'draft',
    seo_title: String(row.seo_title || ''),
    seo_description: String(row.seo_description || ''),
    noindex: Number(row.noindex || 0),
    show_in_nav: Number(row.show_in_nav || 0),
    nav_label: String(row.nav_label || ''),
    sort_order: Number(row.sort_order || 0),
    published_at: row.published_at ? String(row.published_at) : null,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

export function pruneOldBackups(): number {
  const retention = Math.max(2, Math.min(100, Number(process.env.BACKUP_RETENTION_COUNT || 10)));
  const allRows = db
    .prepare('SELECT id, file_name FROM database_backups ORDER BY id DESC')
    .all() as Array<{ id: number; file_name: string }>;

  if (allRows.length <= retention) return 0;
  let removed = 0;
  for (const row of allRows.slice(retention)) {
    const safePath = resolveSafeBackupPath(row.file_name);
    if (safePath && fs.existsSync(safePath)) {
      try {
        fs.unlinkSync(safePath);
      } catch {
        // continue
      }
    }
    db.prepare('DELETE FROM database_backups WHERE id = ?').run(row.id);
    removed++;
  }
  return removed;
}

export async function createDatabaseBackupRecord(params: {
  type: 'manual' | 'scheduled';
  createdBy: string;
  notes?: string;
}) {
  if (!fs.existsSync(BACKUP_STORAGE_DIR)) {
    fs.mkdirSync(BACKUP_STORAGE_DIR, { recursive: true });
  }
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const suffix = crypto.randomBytes(3).toString('hex');
  const fileName = `bookcraft-backup-${stamp}-${suffix}.db`;
  const targetPath = resolveSafeBackupPath(fileName);
  if (!targetPath) {
    throw new Error('Invalid backup destination path.');
  }

  await db.backup(targetPath);

  const fileBuf = fs.readFileSync(targetPath);
  const sha256 = crypto.createHash('sha256').update(fileBuf).digest('hex');
  const sizeBytes = fileBuf.byteLength;
  const backupName =
    params.type === 'scheduled'
      ? `Scheduled Daily Snapshot (${stamp.slice(0, 10)})`
      : `Manual Studio Backup (${stamp.slice(0, 19).replace('T', ' ')})`;

  const info = db
    .prepare(
      `INSERT INTO database_backups (backup_name, file_name, backup_type, size_bytes, sha256, status, notes, created_by)
       VALUES (?, ?, ?, ?, ?, 'completed', ?, ?)`
    )
    .run(
      backupName,
      fileName,
      params.type,
      sizeBytes,
      sha256,
      (params.notes || '').slice(0, 300),
      params.createdBy.slice(0, 140)
    );

  pruneOldBackups();

  return db
    .prepare('SELECT * FROM database_backups WHERE id = ?')
    .get(Number(info.lastInsertRowid)) as Record<string, unknown>;
}

let backupIntervalHandle: ReturnType<typeof setInterval> | null = null;

export function startScheduledBackupWorker(): void {
  if (backupIntervalHandle) return;

  const maybeRun = async () => {
    try {
      const recent = db
        .prepare(
          `SELECT id FROM database_backups
           WHERE datetime(created_at) > datetime('now', '-24 hours')
           LIMIT 1`
        )
        .get();
      if (!recent) {
        await createDatabaseBackupRecord({
          type: 'scheduled',
          createdBy: 'scheduler',
          notes: 'Automated 24-hour SQLite hot backup snapshot.',
        });
      }
    } catch {
      // do not crash main process on scheduled maintenance error
    }
  };

  setTimeout(() => {
    void maybeRun();
  }, 15_000).unref();

  backupIntervalHandle = setInterval(() => {
    void maybeRun();
  }, 24 * 60 * 60 * 1000);
  backupIntervalHandle.unref();
}

export function registerCmsAndBackupRoutes(
  router: express.Router,
  adminRouter: express.Router
): void {
  // =========================================================================
  // 1. PUBLIC NAVIGATION, BLOG & CUSTOM CMS PAGES
  // =========================================================================
  router.get('/navigation', (_req, res) => {
    const row = db
      .prepare(`SELECT value_json FROM site_settings WHERE key = 'navigation_settings'`)
      .get() as { value_json: string } | undefined;
    const navPages = db
      .prepare(
        `SELECT slug, title, nav_label, sort_order
         FROM cms_pages
         WHERE status = 'published' AND show_in_nav = 1
         ORDER BY sort_order ASC, id ASC`
      )
      .all();

    res.json({
      navigation: safeJsonParse(row?.value_json, {
        headerLinks: [],
        headerCtaLabel: 'Get Custom Design',
        headerCtaPath: '/design-finder',
        footerLinks: [],
      }),
      navPages,
    });
  });

  router.get('/blog', (req, res) => {
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

    let sql = `SELECT * FROM blog_posts WHERE status = 'published'`;
    const params: unknown[] = [];
    if (category && category !== 'All') {
      sql += ` AND category = ?`;
      params.push(category);
    }
    if (q) {
      sql += ` AND (LOWER(title) LIKE ? OR LOWER(excerpt) LIKE ? OR LOWER(content) LIKE ?)`;
      const pat = `%${q}%`;
      params.push(pat, pat, pat);
    }
    sql += ` ORDER BY COALESCE(published_at, created_at) DESC, id DESC`;
    const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
    const categories = db
      .prepare(`SELECT DISTINCT category FROM blog_posts WHERE status = 'published' ORDER BY category ASC`)
      .all() as Array<{ category: string }>;

    res.json({
      posts: rows.map(mapBlogRow),
      categories: categories.map((c) => c.category),
    });
  });

  router.get('/blog/:slug', (req, res) => {
    const isPreview = req.query.preview === '1';
    const isAdmin = Boolean(resolveAdminSession(req));
    const allowDraft = isPreview && isAdmin;

    const row = db
      .prepare(
        `SELECT * FROM blog_posts WHERE slug = ? AND (status = 'published' OR ? = 1) LIMIT 1`
      )
      .get(req.params.slug, allowDraft ? 1 : 0) as Record<string, unknown> | undefined;

    if (!row) {
      res.status(404).json({ error: 'Journal article not found.' });
      return;
    }

    const post = mapBlogRow(row);
    const related = db
      .prepare(
        `SELECT * FROM blog_posts WHERE status = 'published' AND id != ? ORDER BY id DESC LIMIT 3`
      )
      .all(post.id) as Array<Record<string, unknown>>;

    res.json({
      post,
      isDraftPreview: post.status !== 'published',
      relatedPosts: related.map(mapBlogRow),
    });
  });

  router.get('/pages/:slug', (req, res) => {
    const isPreview = req.query.preview === '1';
    const isAdmin = Boolean(resolveAdminSession(req));
    const allowDraft = isPreview && isAdmin;

    const row = db
      .prepare(
        `SELECT * FROM cms_pages WHERE slug = ? AND (status = 'published' OR ? = 1) LIMIT 1`
      )
      .get(req.params.slug, allowDraft ? 1 : 0) as Record<string, unknown> | undefined;

    if (!row) {
      res.status(404).json({ error: 'Page not found.' });
      return;
    }

    const page = mapCmsPageRow(row);
    res.json({
      page,
      isDraftPreview: page.status !== 'published',
    });
  });

  // =========================================================================
  // 2. ADMIN BLOG MANAGEMENT
  // =========================================================================
  adminRouter.get('/blog', (_req, res) => {
    const rows = db.prepare('SELECT * FROM blog_posts ORDER BY id DESC').all() as Array<
      Record<string, unknown>
    >;
    res.json({ posts: rows.map(mapBlogRow) });
  });

  adminRouter.post('/blog', (req, res) => {
    const b = req.body || {};
    const title = String(b.title || '').trim();
    const content = String(b.content || '').trim();
    if (!title || !content) {
      res.status(400).json({ error: 'Article title and body content are required.' });
      return;
    }

    const rawSlug = slugify(String(b.slug || title)) || `post-${Date.now()}`;
    const exists = db.prepare('SELECT id FROM blog_posts WHERE slug = ?').get(rawSlug);
    const slug = exists ? `${rawSlug}-${crypto.randomBytes(2).toString('hex')}` : rawSlug;
    const status = b.status === 'published' ? 'published' : 'draft';
    const tags = Array.isArray(b.tags)
      ? b.tags.map((t: unknown) => String(t).trim()).filter(Boolean)
      : String(b.tags || '')
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean);

    const info = db
      .prepare(
        `INSERT INTO blog_posts (
          title, slug, excerpt, content, category, tags_json, cover_image, cover_alt,
          author_name, status, seo_title, seo_description, focus_keyword, noindex, published_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        title,
        slug,
        String(b.excerpt || '').trim(),
        content,
        String(b.category || 'Editorial Craft').trim(),
        JSON.stringify(tags),
        b.cover_image ? String(b.cover_image).trim() : null,
        String(b.cover_alt || '').trim(),
        String(b.author_name || 'BookCraft Editorial Desk').trim(),
        status,
        String(b.seo_title || '').trim(),
        String(b.seo_description || '').trim(),
        String(b.focus_keyword || '').trim(),
        b.noindex ? 1 : 0,
        status === 'published' ? new Date().toISOString() : null
      );

    const created = db
      .prepare('SELECT * FROM blog_posts WHERE id = ?')
      .get(Number(info.lastInsertRowid)) as Record<string, unknown>;
    const mapped = mapBlogRow(created);

    saveCmsRevision({
      entityType: 'blog_post',
      entityKey: String(mapped.id),
      snapshot: mapped,
      changeSummary: `Created blog post "${mapped.title}" (${mapped.status})`,
      changedBy: req.adminUser!.email,
    });

    res.status(201).json({ post: mapped });
  });

  adminRouter.put('/blog/:id', (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM blog_posts WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Blog post not found.' });
      return;
    }

    const b = req.body || {};
    const nextStatus =
      b.status !== undefined ? (b.status === 'published' ? 'published' : 'draft') : String(existing.status);
    const publishedAt =
      nextStatus === 'published'
        ? existing.published_at
          ? String(existing.published_at)
          : new Date().toISOString()
        : existing.published_at
          ? String(existing.published_at)
          : null;

    const tags =
      b.tags !== undefined
        ? Array.isArray(b.tags)
          ? b.tags.map((t: unknown) => String(t).trim()).filter(Boolean)
          : String(b.tags)
              .split(',')
              .map((t) => t.trim())
              .filter(Boolean)
        : safeJsonParse<string[]>(String(existing.tags_json || '[]'), []);

    const nextSlug =
      b.slug !== undefined && slugify(String(b.slug)) ? slugify(String(b.slug)) : String(existing.slug);

    db.prepare(
      `UPDATE blog_posts SET
        title = ?, slug = ?, excerpt = ?, content = ?, category = ?, tags_json = ?,
        cover_image = ?, cover_alt = ?, author_name = ?, status = ?,
        seo_title = ?, seo_description = ?, focus_keyword = ?, noindex = ?,
        published_at = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      String(b.title ?? existing.title).trim(),
      nextSlug,
      String(b.excerpt ?? existing.excerpt).trim(),
      String(b.content ?? existing.content).trim(),
      String(b.category ?? existing.category).trim(),
      JSON.stringify(tags),
      b.cover_image !== undefined
        ? b.cover_image
          ? String(b.cover_image).trim()
          : null
        : existing.cover_image,
      String(b.cover_alt ?? existing.cover_alt).trim(),
      String(b.author_name ?? existing.author_name).trim(),
      nextStatus,
      String(b.seo_title ?? existing.seo_title).trim(),
      String(b.seo_description ?? existing.seo_description).trim(),
      String(b.focus_keyword ?? existing.focus_keyword).trim(),
      b.noindex !== undefined ? (b.noindex ? 1 : 0) : Number(existing.noindex || 0),
      publishedAt,
      id
    );

    const updated = db.prepare('SELECT * FROM blog_posts WHERE id = ?').get(id) as Record<
      string,
      unknown
    >;
    const mapped = mapBlogRow(updated);
    saveCmsRevision({
      entityType: 'blog_post',
      entityKey: String(mapped.id),
      snapshot: mapped,
      changeSummary: `Updated blog post "${mapped.title}" (${mapped.status})`,
      changedBy: req.adminUser!.email,
    });

    res.json({ post: mapped });
  });

  adminRouter.delete('/blog/:id', (req, res) => {
    db.prepare('DELETE FROM blog_posts WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  });

  // =========================================================================
  // 3. ADMIN CUSTOM PAGES, NAVIGATION & VERSION HISTORY
  // =========================================================================
  adminRouter.get('/pages', (_req, res) => {
    const rows = db.prepare('SELECT * FROM cms_pages ORDER BY sort_order ASC, id DESC').all() as Array<
      Record<string, unknown>
    >;
    res.json({ pages: rows.map(mapCmsPageRow) });
  });

  adminRouter.post('/pages', (req, res) => {
    const b = req.body || {};
    const title = String(b.title || '').trim();
    if (!title) {
      res.status(400).json({ error: 'Page title is required.' });
      return;
    }
    const rawSlug = slugify(String(b.slug || title)) || `page-${Date.now()}`;
    const exists = db.prepare('SELECT id FROM cms_pages WHERE slug = ?').get(rawSlug);
    const slug = exists ? `${rawSlug}-${crypto.randomBytes(2).toString('hex')}` : rawSlug;
    const status = b.status === 'published' ? 'published' : 'draft';
    const sections = Array.isArray(b.sections) ? b.sections : [];

    const info = db
      .prepare(
        `INSERT INTO cms_pages (
          title, slug, summary, content_json, hero_image, template, status,
          seo_title, seo_description, noindex, show_in_nav, nav_label, sort_order, published_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        title,
        slug,
        String(b.summary || '').trim(),
        JSON.stringify(sections),
        b.hero_image ? String(b.hero_image).trim() : null,
        String(b.template || 'editorial'),
        status,
        String(b.seo_title || '').trim(),
        String(b.seo_description || '').trim(),
        b.noindex ? 1 : 0,
        b.show_in_nav ? 1 : 0,
        String(b.nav_label || title).trim(),
        Number(b.sort_order || 0),
        status === 'published' ? new Date().toISOString() : null
      );

    const created = db
      .prepare('SELECT * FROM cms_pages WHERE id = ?')
      .get(Number(info.lastInsertRowid)) as Record<string, unknown>;
    const mapped = mapCmsPageRow(created);
    saveCmsRevision({
      entityType: 'cms_page',
      entityKey: String(mapped.id),
      snapshot: mapped,
      changeSummary: `Created custom page /p/${mapped.slug}`,
      changedBy: req.adminUser!.email,
    });

    res.status(201).json({ page: mapped });
  });

  adminRouter.put('/pages/:id', (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM cms_pages WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'CMS page not found.' });
      return;
    }

    const b = req.body || {};
    const nextStatus =
      b.status !== undefined ? (b.status === 'published' ? 'published' : 'draft') : String(existing.status);
    const publishedAt =
      nextStatus === 'published'
        ? existing.published_at
          ? String(existing.published_at)
          : new Date().toISOString()
        : existing.published_at
          ? String(existing.published_at)
          : null;
    const nextSlug =
      b.slug !== undefined && slugify(String(b.slug)) ? slugify(String(b.slug)) : String(existing.slug);
    const sections = Array.isArray(b.sections)
      ? b.sections
      : safeJsonParse(String(existing.content_json || '[]'), []);

    db.prepare(
      `UPDATE cms_pages SET
        title = ?, slug = ?, summary = ?, content_json = ?, hero_image = ?, template = ?, status = ?,
        seo_title = ?, seo_description = ?, noindex = ?, show_in_nav = ?, nav_label = ?,
        sort_order = ?, published_at = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      String(b.title ?? existing.title).trim(),
      nextSlug,
      String(b.summary ?? existing.summary).trim(),
      JSON.stringify(sections),
      b.hero_image !== undefined
        ? b.hero_image
          ? String(b.hero_image).trim()
          : null
        : existing.hero_image,
      String(b.template ?? existing.template),
      nextStatus,
      String(b.seo_title ?? existing.seo_title).trim(),
      String(b.seo_description ?? existing.seo_description).trim(),
      b.noindex !== undefined ? (b.noindex ? 1 : 0) : Number(existing.noindex || 0),
      b.show_in_nav !== undefined ? (b.show_in_nav ? 1 : 0) : Number(existing.show_in_nav || 0),
      String(b.nav_label ?? existing.nav_label).trim(),
      Number(b.sort_order ?? existing.sort_order ?? 0),
      publishedAt,
      id
    );

    const updated = db.prepare('SELECT * FROM cms_pages WHERE id = ?').get(id) as Record<
      string,
      unknown
    >;
    const mapped = mapCmsPageRow(updated);
    saveCmsRevision({
      entityType: 'cms_page',
      entityKey: String(mapped.id),
      snapshot: mapped,
      changeSummary: `Updated custom page /p/${mapped.slug} (${mapped.status})`,
      changedBy: req.adminUser!.email,
    });

    res.json({ page: mapped });
  });

  adminRouter.delete('/pages/:id', (req, res) => {
    db.prepare('DELETE FROM cms_pages WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  });

  adminRouter.get('/navigation', (_req, res) => {
    const row = db
      .prepare(`SELECT value_json FROM site_settings WHERE key = 'navigation_settings'`)
      .get() as { value_json: string } | undefined;
    res.json({
      navigation: safeJsonParse(row?.value_json, {
        headerLinks: [],
        headerCtaLabel: 'Get Custom Design',
        headerCtaPath: '/design-finder',
        footerLinks: [],
      }),
    });
  });

  adminRouter.put('/navigation', (req, res) => {
    const payload = req.body?.navigation || req.body || {};
    const headerLinks = Array.isArray(payload.headerLinks)
      ? payload.headerLinks.map((l: Record<string, unknown>) => ({
          label: String(l.label || '').trim(),
          path: String(l.path || '/').trim(),
          visible: l.visible !== false,
        }))
      : [];
    const footerLinks = Array.isArray(payload.footerLinks)
      ? payload.footerLinks.map((l: Record<string, unknown>) => ({
          label: String(l.label || '').trim(),
          path: String(l.path || '/').trim(),
          visible: l.visible !== false,
        }))
      : [];

    const normalized = {
      headerLinks: headerLinks.filter((l: { label: string; path: string }) => l.label && l.path),
      headerCtaLabel: String(payload.headerCtaLabel || 'Get Custom Design').trim(),
      headerCtaPath: String(payload.headerCtaPath || '/design-finder').trim(),
      footerLinks: footerLinks.filter((l: { label: string; path: string }) => l.label && l.path),
    };

    db.prepare(
      `INSERT INTO site_settings (key, value_json, updated_at)
       VALUES ('navigation_settings', ?, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')`
    ).run(JSON.stringify(normalized));

    saveCmsRevision({
      entityType: 'site_setting',
      entityKey: 'navigation_settings',
      snapshot: normalized,
      changeSummary: 'Updated header & footer navigation links',
      changedBy: req.adminUser!.email,
    });

    res.json({ ok: true, navigation: normalized });
  });

  adminRouter.get('/cms-revisions', (req, res) => {
    const entityType = typeof req.query.entityType === 'string' ? req.query.entityType.trim() : '';
    const entityKey = typeof req.query.entityKey === 'string' ? req.query.entityKey.trim() : '';

    let sql = 'SELECT * FROM cms_revisions WHERE 1=1';
    const params: unknown[] = [];
    if (entityType) {
      sql += ' AND entity_type = ?';
      params.push(entityType);
    }
    if (entityKey) {
      sql += ' AND entity_key = ?';
      params.push(entityKey);
    }
    sql += ' ORDER BY id DESC LIMIT 80';

    res.json({ revisions: db.prepare(sql).all(...params) });
  });

  adminRouter.post('/cms-revisions/:id/restore', (req, res) => {
    const revId = Number(req.params.id);
    const rev = db.prepare('SELECT * FROM cms_revisions WHERE id = ?').get(revId) as
      | {
          id: number;
          entity_type: string;
          entity_key: string;
          version_number: number;
          snapshot_json: string;
        }
      | undefined;

    if (!rev) {
      res.status(404).json({ error: 'Revision snapshot not found.' });
      return;
    }

    const snapshot = safeJsonParse<Record<string, unknown> | null>(rev.snapshot_json, null);
    if (!snapshot) {
      res.status(400).json({ error: 'Stored snapshot JSON is invalid.' });
      return;
    }

    if (rev.entity_type === 'site_setting') {
      db.prepare(
        `INSERT INTO site_settings (key, value_json, updated_at)
         VALUES (?, ?, datetime('now'))
         ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')`
      ).run(rev.entity_key, JSON.stringify(snapshot));

      saveCmsRevision({
        entityType: 'site_setting',
        entityKey: rev.entity_key,
        snapshot,
        changeSummary: `Rolled back ${rev.entity_key} to v${rev.version_number}`,
        changedBy: req.adminUser!.email,
      });
    } else if (rev.entity_type === 'blog_post') {
      const postId = Number(rev.entity_key);
      const exists = db.prepare('SELECT id FROM blog_posts WHERE id = ?').get(postId);
      if (!exists) {
        res.status(404).json({ error: 'Target blog post no longer exists.' });
        return;
      }
      db.prepare(
        `UPDATE blog_posts SET
          title = ?, excerpt = ?, content = ?, category = ?, tags_json = ?,
          cover_image = ?, cover_alt = ?, author_name = ?, status = ?,
          seo_title = ?, seo_description = ?, focus_keyword = ?, noindex = ?,
          updated_at = datetime('now')
         WHERE id = ?`
      ).run(
        String(snapshot.title || ''),
        String(snapshot.excerpt || ''),
        String(snapshot.content || ''),
        String(snapshot.category || 'Editorial Craft'),
        JSON.stringify(Array.isArray(snapshot.tags) ? snapshot.tags : []),
        snapshot.cover_image ? String(snapshot.cover_image) : null,
        String(snapshot.cover_alt || ''),
        String(snapshot.author_name || 'BookCraft Editorial Desk'),
        snapshot.status === 'published' ? 'published' : 'draft',
        String(snapshot.seo_title || ''),
        String(snapshot.seo_description || ''),
        String(snapshot.focus_keyword || ''),
        snapshot.noindex ? 1 : 0,
        postId
      );

      saveCmsRevision({
        entityType: 'blog_post',
        entityKey: String(postId),
        snapshot,
        changeSummary: `Rolled back post to v${rev.version_number}`,
        changedBy: req.adminUser!.email,
      });
    } else if (rev.entity_type === 'cms_page') {
      const pageId = Number(rev.entity_key);
      const exists = db.prepare('SELECT id FROM cms_pages WHERE id = ?').get(pageId);
      if (!exists) {
        res.status(404).json({ error: 'Target CMS page no longer exists.' });
        return;
      }
      db.prepare(
        `UPDATE cms_pages SET
          title = ?, summary = ?, content_json = ?, hero_image = ?, template = ?, status = ?,
          seo_title = ?, seo_description = ?, noindex = ?, show_in_nav = ?, nav_label = ?,
          sort_order = ?, updated_at = datetime('now')
         WHERE id = ?`
      ).run(
        String(snapshot.title || ''),
        String(snapshot.summary || ''),
        JSON.stringify(Array.isArray(snapshot.sections) ? snapshot.sections : []),
        snapshot.hero_image ? String(snapshot.hero_image) : null,
        String(snapshot.template || 'editorial'),
        snapshot.status === 'published' ? 'published' : 'draft',
        String(snapshot.seo_title || ''),
        String(snapshot.seo_description || ''),
        snapshot.noindex ? 1 : 0,
        snapshot.show_in_nav ? 1 : 0,
        String(snapshot.nav_label || ''),
        Number(snapshot.sort_order || 0),
        pageId
      );

      saveCmsRevision({
        entityType: 'cms_page',
        entityKey: String(pageId),
        snapshot,
        changeSummary: `Rolled back page to v${rev.version_number}`,
        changedBy: req.adminUser!.email,
      });
    } else {
      res.status(400).json({ error: 'Unsupported revision entity type.' });
      return;
    }

    recordSecurityAuditEvent({
      actorRole: 'admin',
      actorId: req.adminUser!.id,
      actorEmail: req.adminUser!.email,
      eventType: 'cms_revision_restored',
      severity: 'info',
      req,
      details: {
        revisionId: revId,
        entityType: rev.entity_type,
        entityKey: rev.entity_key,
        restoredVersion: rev.version_number,
      },
    });

    res.json({ ok: true });
  });

  // =========================================================================
  // 4. MEDIA LIBRARY METADATA & IN-PLACE IMAGE REPLACE
  // =========================================================================
  adminRouter.patch('/files/:id', (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT id FROM uploaded_files WHERE id = ?').get(id);
    if (!existing) {
      res.status(404).json({ error: 'Media record not found.' });
      return;
    }
    const title = String(req.body?.title || '').trim().slice(0, 140);
    const altText = String(req.body?.alt_text || '').trim().slice(0, 240);
    db.prepare(
      `UPDATE uploaded_files SET title = ?, alt_text = ?, updated_at = datetime('now') WHERE id = ?`
    ).run(title, altText, id);
    res.json({
      ok: true,
      file: db
        .prepare(
          `SELECT id, order_id, uploader_role, file_purpose, original_name, mime_type, size_bytes, is_public, alt_text, title, created_at, updated_at
           FROM uploaded_files WHERE id = ?`
        )
        .get(id),
    });
  });

  adminRouter.put('/files/:id/replace', (req, res) => {
    const id = Number(req.params.id);
    const existing = db
      .prepare('SELECT id, stored_name, is_public FROM uploaded_files WHERE id = ?')
      .get(id) as { id: number; stored_name: string; is_public: number } | undefined;

    if (!existing || existing.is_public !== 1) {
      res.status(404).json({ error: 'Public media asset not found.' });
      return;
    }

    publicImageUpload.single('image')(req, res, (err) => {
      if (err || !req.file) {
        res.status(400).json({ error: err?.message || 'Replacement image file is required.' });
        return;
      }
      if (!verifyMagicBytes(req.file.path, req.file.originalname)) {
        if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
        res.status(400).json({ error: 'Replacement image failed magic-byte validation.' });
        return;
      }

      const oldPath = resolveSafeStoragePath(true, existing.stored_name);
      const newStoredName = path.basename(req.file.path);
      if (!newStoredName || !req.file.path.startsWith(PUBLIC_STORAGE_DIR + path.sep)) {
        if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
        res.status(400).json({ error: 'Invalid upload storage location.' });
        return;
      }

      db.prepare(
        `UPDATE uploaded_files
         SET original_name = ?, stored_name = ?, mime_type = ?, size_bytes = ?, updated_at = datetime('now')
         WHERE id = ?`
      ).run(req.file.originalname, newStoredName, req.file.mimetype, req.file.size, id);

      if (oldPath && oldPath !== req.file.path && fs.existsSync(oldPath)) {
        try {
          fs.unlinkSync(oldPath);
        } catch {
          // old file already missing
        }
      }

      res.json({
        ok: true,
        fileId: id,
        url: `/api/public-media/${id}`,
      });
    });
  });

  // =========================================================================
  // 5. REAL SQLITE DATABASE BACKUPS & INTEGRITY VERIFICATION
  // =========================================================================
  adminRouter.get('/backups', (_req, res) => {
    const backups = db.prepare('SELECT * FROM database_backups ORDER BY id DESC').all();
    res.json({
      backups,
      retentionCount: Math.max(2, Math.min(100, Number(process.env.BACKUP_RETENTION_COUNT || 10))),
    });
  });

  adminRouter.post('/backups/create', async (req, res) => {
    try {
      const notes = String(req.body?.notes || '').trim();
      const backup = await createDatabaseBackupRecord({
        type: 'manual',
        createdBy: req.adminUser!.email,
        notes,
      });
      recordSecurityAuditEvent({
        actorRole: 'admin',
        actorId: req.adminUser!.id,
        actorEmail: req.adminUser!.email,
        eventType: 'admin_backup_created',
        severity: 'info',
        req,
        details: { backupId: backup.id, fileName: backup.file_name, sizeBytes: backup.size_bytes },
      });
      res.status(201).json({ backup });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to create SQLite backup.',
      });
    }
  });

  adminRouter.get('/backups/:id/download', (req, res) => {
    const id = Number(req.params.id);
    const row = db
      .prepare('SELECT file_name FROM database_backups WHERE id = ?')
      .get(id) as { file_name: string } | undefined;

    if (!row) {
      res.status(404).json({ error: 'Backup record not found.' });
      return;
    }

    const safePath = resolveSafeBackupPath(row.file_name);
    if (!safePath || !fs.existsSync(safePath)) {
      res.status(404).json({ error: 'Backup snapshot file missing on disk.' });
      return;
    }

    recordSecurityAuditEvent({
      actorRole: 'admin',
      actorId: req.adminUser!.id,
      actorEmail: req.adminUser!.email,
      eventType: 'admin_backup_downloaded',
      severity: 'info',
      req,
      details: { backupId: id, fileName: row.file_name },
    });

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${sanitizeDownloadFilename(row.file_name)}"`
    );
    res.setHeader('Content-Type', 'application/octet-stream');
    res.sendFile(safePath);
  });

  adminRouter.post('/backups/:id/verify', (req, res) => {
    const id = Number(req.params.id);
    const row = db
      .prepare('SELECT * FROM database_backups WHERE id = ?')
      .get(id) as { id: number; file_name: string; sha256: string } | undefined;

    if (!row) {
      res.status(404).json({ error: 'Backup record not found.' });
      return;
    }

    const safePath = resolveSafeBackupPath(row.file_name);
    if (!safePath || !fs.existsSync(safePath)) {
      db.prepare(`UPDATE database_backups SET status = 'failed' WHERE id = ?`).run(id);
      res.status(404).json({ error: 'Backup file is missing from storage.' });
      return;
    }

    const actualSha = crypto
      .createHash('sha256')
      .update(fs.readFileSync(safePath))
      .digest('hex');

    if (row.sha256 && actualSha !== row.sha256) {
      db.prepare(`UPDATE database_backups SET status = 'failed' WHERE id = ?`).run(id);
      res.status(422).json({ error: 'SHA-256 checksum mismatch detected on backup snapshot.' });
      return;
    }

    let snapshotDb: Database.Database | null = null;
    try {
      snapshotDb = new Database(safePath, { readonly: true });
      const integrityRow = snapshotDb.prepare('PRAGMA integrity_check').get() as {
        integrity_check: string;
      };
      const integrityCheck = integrityRow?.integrity_check || 'unknown';
      const ordersCnt = (
        snapshotDb.prepare('SELECT COUNT(*) AS c FROM orders').get() as { c: number }
      ).c;
      const servicesCnt = (
        snapshotDb.prepare('SELECT COUNT(*) AS c FROM services').get() as { c: number }
      ).c;
      const customersCnt = (
        snapshotDb.prepare('SELECT COUNT(*) AS c FROM customers').get() as { c: number }
      ).c;

      const verifiedOk = integrityCheck === 'ok';
      db.prepare(
        `UPDATE database_backups SET status = ?, verified_at = datetime('now') WHERE id = ?`
      ).run(verifiedOk ? 'verified' : 'failed', id);

      const updated = db.prepare('SELECT * FROM database_backups WHERE id = ?').get(id);
      res.json({
        ok: verifiedOk,
        integrityCheck,
        counts: { orders: ordersCnt, services: servicesCnt, customers: customersCnt },
        backup: updated,
      });
    } catch (err) {
      db.prepare(`UPDATE database_backups SET status = 'failed' WHERE id = ?`).run(id);
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Backup integrity verification failed.',
      });
    } finally {
      snapshotDb?.close();
    }
  });

  adminRouter.delete('/backups/:id', (req, res) => {
    const id = Number(req.params.id);
    const row = db
      .prepare('SELECT file_name FROM database_backups WHERE id = ?')
      .get(id) as { file_name: string } | undefined;
    if (row) {
      const safePath = resolveSafeBackupPath(row.file_name);
      if (safePath && fs.existsSync(safePath)) {
        try {
          fs.unlinkSync(safePath);
        } catch {
          // ignore
        }
      }
      db.prepare('DELETE FROM database_backups WHERE id = ?').run(id);
    }
    res.json({ ok: true });
  });
}
