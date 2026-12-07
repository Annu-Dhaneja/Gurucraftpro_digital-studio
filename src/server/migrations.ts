import crypto from 'crypto';
import type Database from 'better-sqlite3';
import { initPromptTablesAndSeed } from './promptDb.ts';

function ensureColumn(
  db: Database.Database,
  table: string,
  column: string,
  definition: string
): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

export function runUpgradeMigrations(db: Database.Database): void {
  // 0. Enterprise Security, Admin Password + Lockout, and Media Library Metadata
  ensureColumn(db, 'admin_accounts', 'password_hash', `TEXT NOT NULL DEFAULT ''`);
  ensureColumn(db, 'admin_accounts', 'password_updated_at', `TEXT`);
  ensureColumn(db, 'admin_accounts', 'failed_login_attempts', `INTEGER NOT NULL DEFAULT 0`);
  ensureColumn(db, 'admin_accounts', 'locked_until', `TEXT`);
  ensureColumn(db, 'otp_verifications', 'purpose', `TEXT NOT NULL DEFAULT 'login'`);

  ensureColumn(db, 'uploaded_files', 'alt_text', `TEXT NOT NULL DEFAULT ''`);
  ensureColumn(db, 'uploaded_files', 'title', `TEXT NOT NULL DEFAULT ''`);
  ensureColumn(db, 'uploaded_files', 'updated_at', `TEXT`);

  const rawEnvEmail = (process.env.ADMIN_EMAIL || '').trim().replace(/^["']|["']$/g, '').toLowerCase();
  const envAdminEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEnvEmail) ? rawEnvEmail : '';
  const envAdminPassword = (process.env.ADMIN_PASSWORD || '').trim().replace(/^["']|["']$/g, '');
  if (envAdminEmail && envAdminPassword) {
    const admRow = db
      .prepare('SELECT id, password_hash FROM admin_accounts WHERE LOWER(email) = ?')
      .get(envAdminEmail) as { id: number; password_hash: string } | undefined;
    if (admRow && !admRow.password_hash) {
      const salt = crypto.randomBytes(16).toString('hex');
      const derived = crypto.scryptSync(envAdminPassword, salt, 64).toString('hex');
      db.prepare(
        `UPDATE admin_accounts SET password_hash = ?, password_updated_at = datetime('now') WHERE id = ?`
      ).run(`${salt}:${derived}`, admRow.id);
    }
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS admin_trusted_devices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      admin_id INTEGER NOT NULL REFERENCES admin_accounts(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      device_label TEXT NOT NULL DEFAULT 'Trusted Browser',
      ip_address TEXT NOT NULL DEFAULT '',
      user_agent TEXT NOT NULL DEFAULT '',
      expires_at TEXT NOT NULL,
      last_used_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS security_audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_role TEXT NOT NULL DEFAULT 'system',
      actor_id INTEGER,
      actor_email TEXT NOT NULL DEFAULT '',
      event_type TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'info',
      ip_address TEXT NOT NULL DEFAULT '',
      user_agent TEXT NOT NULL DEFAULT '',
      details_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_security_audit_created ON security_audit_logs(id DESC);

    CREATE TABLE IF NOT EXISTS blog_posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      excerpt TEXT NOT NULL DEFAULT '',
      content TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'Editorial Craft',
      tags_json TEXT NOT NULL DEFAULT '[]',
      cover_image TEXT,
      cover_alt TEXT NOT NULL DEFAULT '',
      author_name TEXT NOT NULL DEFAULT 'BookCraft Editorial Desk',
      status TEXT NOT NULL DEFAULT 'draft',
      seo_title TEXT NOT NULL DEFAULT '',
      seo_description TEXT NOT NULL DEFAULT '',
      focus_keyword TEXT NOT NULL DEFAULT '',
      noindex INTEGER NOT NULL DEFAULT 0,
      published_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS cms_pages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      summary TEXT NOT NULL DEFAULT '',
      content_json TEXT NOT NULL DEFAULT '[]',
      hero_image TEXT,
      template TEXT NOT NULL DEFAULT 'editorial',
      status TEXT NOT NULL DEFAULT 'draft',
      seo_title TEXT NOT NULL DEFAULT '',
      seo_description TEXT NOT NULL DEFAULT '',
      noindex INTEGER NOT NULL DEFAULT 0,
      show_in_nav INTEGER NOT NULL DEFAULT 0,
      nav_label TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      published_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS cms_revisions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entity_type TEXT NOT NULL,
      entity_key TEXT NOT NULL,
      version_number INTEGER NOT NULL DEFAULT 1,
      snapshot_json TEXT NOT NULL,
      change_summary TEXT NOT NULL DEFAULT '',
      changed_by TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_cms_revisions_entity ON cms_revisions(entity_type, entity_key, id DESC);

    CREATE TABLE IF NOT EXISTS database_backups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      backup_name TEXT NOT NULL,
      file_name TEXT NOT NULL UNIQUE,
      backup_type TEXT NOT NULL DEFAULT 'manual',
      size_bytes INTEGER NOT NULL DEFAULT 0,
      sha256 TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'completed',
      verified_at TEXT,
      notes TEXT NOT NULL DEFAULT '',
      created_by TEXT NOT NULL DEFAULT 'system',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  // 1. Additive SEO columns on existing services & products tables
  ensureColumn(db, 'services', 'seo_title', `TEXT NOT NULL DEFAULT ''`);
  ensureColumn(db, 'services', 'seo_description', `TEXT NOT NULL DEFAULT ''`);
  ensureColumn(db, 'services', 'focus_keyword', `TEXT NOT NULL DEFAULT ''`);
  ensureColumn(db, 'services', 'og_image', `TEXT`);
  ensureColumn(db, 'services', 'image_alt', `TEXT NOT NULL DEFAULT ''`);
  ensureColumn(db, 'services', 'canonical_url', `TEXT NOT NULL DEFAULT ''`);
  ensureColumn(db, 'services', 'noindex', `INTEGER NOT NULL DEFAULT 0`);
  ensureColumn(db, 'services', 'is_featured', `INTEGER NOT NULL DEFAULT 0`);
  ensureColumn(db, 'services', 'sort_order', `INTEGER NOT NULL DEFAULT 0`);

  ensureColumn(db, 'product_categories', 'store_section', `TEXT NOT NULL DEFAULT 'studio'`);
  ensureColumn(db, 'product_categories', 'image_url', `TEXT`);

  ensureColumn(db, 'products', 'seo_title', `TEXT NOT NULL DEFAULT ''`);
  ensureColumn(db, 'products', 'seo_description', `TEXT NOT NULL DEFAULT ''`);
  ensureColumn(db, 'products', 'focus_keyword', `TEXT NOT NULL DEFAULT ''`);
  ensureColumn(db, 'products', 'image_alt', `TEXT NOT NULL DEFAULT ''`);
  ensureColumn(db, 'products', 'noindex', `INTEGER NOT NULL DEFAULT 0`);
  ensureColumn(db, 'products', 'is_featured', `INTEGER NOT NULL DEFAULT 0`);
  ensureColumn(db, 'products', 'is_bestseller', `INTEGER NOT NULL DEFAULT 0`);
  ensureColumn(db, 'products', 'discount_percent', `REAL NOT NULL DEFAULT 0`);
  ensureColumn(db, 'products', 'gallery_images_json', `TEXT NOT NULL DEFAULT '[]'`);
  ensureColumn(db, 'products', 'store_section', `TEXT NOT NULL DEFAULT 'studio'`);
  ensureColumn(db, 'products', 'currency', `TEXT NOT NULL DEFAULT 'USD'`);
  ensureColumn(db, 'products', 'original_price', `REAL`);
  ensureColumn(db, 'products', 'stock_quantity', `INTEGER NOT NULL DEFAULT 25`);
  ensureColumn(db, 'products', 'rating_avg', `REAL NOT NULL DEFAULT 0`);
  ensureColumn(db, 'products', 'review_count', `INTEGER NOT NULL DEFAULT 0`);
  ensureColumn(db, 'products', 'is_trending', `INTEGER NOT NULL DEFAULT 0`);
  ensureColumn(db, 'products', 'is_new_arrival', `INTEGER NOT NULL DEFAULT 0`);
  ensureColumn(db, 'products', 'is_special_offer', `INTEGER NOT NULL DEFAULT 0`);
  ensureColumn(db, 'products', 'allow_photo_upload', `INTEGER NOT NULL DEFAULT 0`);
  ensureColumn(db, 'products', 'allow_custom_text', `INTEGER NOT NULL DEFAULT 0`);
  ensureColumn(db, 'products', 'sizes_json', `TEXT NOT NULL DEFAULT '[]'`);
  ensureColumn(db, 'products', 'colors_json', `TEXT NOT NULL DEFAULT '[]'`);

  ensureColumn(db, 'discounts_offers', 'usage_limit', `INTEGER`);
  ensureColumn(db, 'discounts_offers', 'used_count', `INTEGER NOT NULL DEFAULT 0`);

  // 1b. Automated Order Management, Billing, Payment Tracking & Email Reliability Columns
  ensureColumn(db, 'orders', 'billing_name', `TEXT NOT NULL DEFAULT ''`);
  ensureColumn(db, 'orders', 'billing_email', `TEXT NOT NULL DEFAULT ''`);
  ensureColumn(db, 'orders', 'billing_phone', `TEXT NOT NULL DEFAULT ''`);
  ensureColumn(db, 'orders', 'billing_address', `TEXT NOT NULL DEFAULT ''`);
  ensureColumn(db, 'orders', 'shipping_address', `TEXT NOT NULL DEFAULT ''`);
  ensureColumn(db, 'orders', 'payment_method', `TEXT NOT NULL DEFAULT ''`);
  ensureColumn(db, 'orders', 'transaction_id', `TEXT NOT NULL DEFAULT ''`);
  ensureColumn(db, 'orders', 'paid_at', `TEXT`);
  ensureColumn(db, 'orders', 'idempotency_key', `TEXT`);
  ensureColumn(db, 'orders', 'missing_info_request', `TEXT NOT NULL DEFAULT ''`);
  ensureColumn(db, 'orders', 'customer_submitted_info', `TEXT NOT NULL DEFAULT ''`);
  ensureColumn(db, 'orders', 'revision_request_note', `TEXT NOT NULL DEFAULT ''`);
  ensureColumn(db, 'orders', 'revision_count', `INTEGER NOT NULL DEFAULT 0`);
  ensureColumn(db, 'orders', 'refund_amount', `REAL NOT NULL DEFAULT 0`);
  ensureColumn(db, 'orders', 'refund_reason', `TEXT NOT NULL DEFAULT ''`);
  ensureColumn(db, 'orders', 'cancelled_at', `TEXT`);
  ensureColumn(db, 'orders', 'completed_at', `TEXT`);

  ensureColumn(db, 'email_delivery_logs', 'order_id', `INTEGER`);
  ensureColumn(db, 'email_delivery_logs', 'order_number', `TEXT`);
  ensureColumn(db, 'email_delivery_logs', 'recipient_role', `TEXT NOT NULL DEFAULT 'customer'`);
  ensureColumn(db, 'email_delivery_logs', 'event_key', `TEXT`);
  ensureColumn(db, 'email_delivery_logs', 'html_body', `TEXT NOT NULL DEFAULT ''`);
  ensureColumn(db, 'email_delivery_logs', 'text_body', `TEXT NOT NULL DEFAULT ''`);
  ensureColumn(db, 'email_delivery_logs', 'retry_count', `INTEGER NOT NULL DEFAULT 0`);
  ensureColumn(db, 'email_delivery_logs', 'last_retry_at', `TEXT`);

  db.exec(`
    CREATE TABLE IF NOT EXISTS order_audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER REFERENCES orders(id) ON DELETE SET NULL,
      order_number TEXT,
      actor_role TEXT NOT NULL,
      actor_email TEXT NOT NULL DEFAULT '',
      action TEXT NOT NULL,
      details_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_order_audit_order ON order_audit_logs(order_id, id DESC);
    CREATE INDEX IF NOT EXISTS idx_email_logs_order ON email_delivery_logs(order_id, id DESC);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_idempotency
      ON orders(idempotency_key)
      WHERE idempotency_key IS NOT NULL AND idempotency_key != '';
    CREATE UNIQUE INDEX IF NOT EXISTS idx_email_logs_event_sent
      ON email_delivery_logs(event_key)
      WHERE event_key IS NOT NULL AND event_key != '' AND status = 'sent';
  `);

  // 2. New Business Platform & Marketplace Tables
  db.exec(`
    CREATE TABLE IF NOT EXISTS invitation_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      seo_title TEXT NOT NULL DEFAULT '',
      seo_description TEXT NOT NULL DEFAULT '',
      display_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS invitations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id INTEGER NOT NULL REFERENCES invitation_categories(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      short_description TEXT NOT NULL DEFAULT '',
      full_description TEXT NOT NULL DEFAULT '',
      style_tag TEXT NOT NULL DEFAULT 'Royal Editorial',
      orientation TEXT NOT NULL DEFAULT 'portrait',
      supported_formats_json TEXT NOT NULL DEFAULT '["digital","printable"]',
      format_prices_json TEXT NOT NULL DEFAULT '{}',
      pricing_mode TEXT NOT NULL DEFAULT 'fixed',
      base_price REAL,
      currency TEXT NOT NULL DEFAULT 'USD',
      delivery_days INTEGER DEFAULT 3,
      revision_policy TEXT NOT NULL DEFAULT '2 revision rounds included.',
      extra_revision_fee REAL NOT NULL DEFAULT 20,
      urgent_delivery_available INTEGER NOT NULL DEFAULT 1,
      urgent_delivery_fee REAL NOT NULL DEFAULT 35,
      preview_image TEXT,
      image_alt TEXT NOT NULL DEFAULT '',
      default_headline TEXT NOT NULL DEFAULT 'Together With Their Families',
      default_names TEXT NOT NULL DEFAULT 'Aarav & Ananya',
      default_date_line TEXT NOT NULL DEFAULT 'Saturday, November 21 · 6:30 PM',
      default_venue_line TEXT NOT NULL DEFAULT 'The Grand Heritage Conservatory',
      default_palette_hex TEXT NOT NULL DEFAULT '#080B18',
      default_accent_hex TEXT NOT NULL DEFAULT '#C6A46A',
      seo_title TEXT NOT NULL DEFAULT '',
      seo_description TEXT NOT NULL DEFAULT '',
      focus_keyword TEXT NOT NULL DEFAULT '',
      noindex INTEGER NOT NULL DEFAULT 0,
      is_featured INTEGER NOT NULL DEFAULT 0,
      is_published INTEGER NOT NULL DEFAULT 1,
      is_available INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      gateway TEXT NOT NULL DEFAULT 'razorpay',
      mode TEXT NOT NULL DEFAULT 'test',
      razorpay_order_id TEXT NOT NULL UNIQUE,
      razorpay_payment_id TEXT UNIQUE,
      razorpay_signature TEXT,
      amount REAL NOT NULL,
      currency TEXT NOT NULL DEFAULT 'USD',
      status TEXT NOT NULL DEFAULT 'created',
      method TEXT,
      refund_status TEXT,
      error_reason TEXT,
      raw_payload_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS payment_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id TEXT NOT NULL UNIQUE,
      event_type TEXT NOT NULL,
      razorpay_order_id TEXT,
      razorpay_payment_id TEXT,
      payload_json TEXT NOT NULL DEFAULT '{}',
      processed_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS social_links (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      platform TEXT NOT NULL,
      label TEXT NOT NULL,
      url TEXT NOT NULL,
      handle TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS social_gallery (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      platform TEXT NOT NULL,
      title TEXT NOT NULL,
      caption TEXT NOT NULL DEFAULT '',
      image_url TEXT NOT NULL,
      post_url TEXT NOT NULL DEFAULT '',
      is_published INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS whatsapp_inquiries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      context_type TEXT NOT NULL DEFAULT 'general',
      context_label TEXT NOT NULL DEFAULT '',
      page_path TEXT NOT NULL DEFAULT '/',
      message_preview TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS seo_redirects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      from_path TEXT NOT NULL UNIQUE,
      to_path TEXT NOT NULL,
      status_code INTEGER NOT NULL DEFAULT 301,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS faqs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category TEXT NOT NULL DEFAULT 'General',
      question TEXT NOT NULL,
      answer TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_published INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS cart_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      item_type TEXT NOT NULL,
      ref_id INTEGER NOT NULL,
      package_id INTEGER,
      format TEXT,
      quantity INTEGER NOT NULL DEFAULT 1,
      selected_addons_json TEXT NOT NULL DEFAULT '[]',
      extra_revisions INTEGER NOT NULL DEFAULT 0,
      express_delivery INTEGER NOT NULL DEFAULT 0,
      customizations_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS wishlist_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      item_type TEXT NOT NULL,
      ref_id INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(customer_id, item_type, ref_id)
    );

    CREATE TABLE IF NOT EXISTS contact_inquiries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      inquiry_number TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      subject TEXT NOT NULL DEFAULT '',
      message TEXT NOT NULL,
      order_number TEXT NOT NULL DEFAULT '',
      file_id INTEGER REFERENCES uploaded_files(id) ON DELETE SET NULL,
      status TEXT NOT NULL DEFAULT 'New',
      admin_notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS testimonials (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      client_name TEXT NOT NULL,
      client_role TEXT NOT NULL DEFAULT '',
      quote TEXT NOT NULL,
      project_type TEXT NOT NULL DEFAULT '',
      is_approved INTEGER NOT NULL DEFAULT 0,
      is_published INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS studio_team_members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      role_title TEXT NOT NULL,
      bio TEXT NOT NULL DEFAULT '',
      photo_url TEXT,
      is_published INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS studio_gallery_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      caption TEXT NOT NULL DEFAULT '',
      image_url TEXT NOT NULL,
      is_published INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS newsletter_subscribers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      consent_given INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'Active',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS product_reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
      customer_name TEXT NOT NULL,
      customer_email TEXT NOT NULL DEFAULT '',
      rating INTEGER NOT NULL CHECK(rating >= 1 AND rating <= 5),
      title TEXT NOT NULL DEFAULT '',
      comment TEXT NOT NULL,
      is_verified_purchase INTEGER NOT NULL DEFAULT 0,
      is_published INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_invitations_category ON invitations(category_id);
    CREATE INDEX IF NOT EXISTS idx_payments_order ON payments(order_id);
    CREATE INDEX IF NOT EXISTS idx_cart_customer ON cart_items(customer_id);
    CREATE INDEX IF NOT EXISTS idx_wishlist_customer ON wishlist_items(customer_id);
    CREATE INDEX IF NOT EXISTS idx_inquiries_status ON contact_inquiries(status);
    CREATE INDEX IF NOT EXISTS idx_product_reviews_product ON product_reviews(product_id, is_published, id DESC);
  `);

  // 3. Seed or upgrade site_settings keys idempotently
  const ensureSetting = (key: string, value: unknown) => {
    const row = db.prepare('SELECT key FROM site_settings WHERE key = ?').get(key);
    if (!row) {
      db.prepare(`INSERT INTO site_settings (key, value_json) VALUES (?, ?)`).run(
        key,
        JSON.stringify(value)
      );
    }
  };

  ensureSetting('whatsapp_settings', {
    enabled: true,
    phoneNumber: '+15550148820',
    availabilityText: 'Mon–Sat · 10:00 AM – 7:00 PM IST',
    position: 'bottom-right',
    defaultMessage:
      'Hello Gurucraftpro, I would like to discuss a custom design project.',
    serviceMessageTemplate:
      'Hello Gurucraftpro, I am interested in your "{{title}}" service ({{url}}).',
    productMessageTemplate:
      'Hello Gurucraftpro, I would like to customize "{{title}}" ({{url}}).',
    invitationMessageTemplate:
      'Hello Gurucraftpro, I would like to personalize the "{{title}}" invitation ({{url}}).',
    trackInquiries: true,
  });

  ensureSetting('theme_settings', {
    defaultTheme: 'dark',
    allowUserToggle: true,
  });

  ensureSetting('announcement_settings', {
    enabled: true,
    text: 'New Design Collections Available · Custom Invitations & Book Cover Commissions Open',
    linkPath: '/invitations',
    linkLabel: 'Explore Studio',
    startAt: '',
    endAt: '',
  });

  ensureSetting('homepage_settings', {
    showCreativeWorld: true,
    showSignatureServices: true,
    showFeaturedCreations: true,
    showFeaturedProducts: true,
    showWorkflowSection: true,
    showTestimonials: true,
    showNewsletterCta: true,
    heroHeadlineOverride: 'Where Creative Ideas Become Beautiful Designs.',
    heroSubheadlineOverride:
      'Discover thoughtfully crafted book covers, personalized invitations and premium creative designs — made to bring your ideas to life.',
  });

  ensureSetting('about_settings', {
    heroHeadline: 'Beyond Design. We Create Meaningful Impressions.',
    heroSubheadline:
      'BookCraft Studio under GurucraftPro brings editorial discipline, tactile craftsmanship, and bespoke design clarity to authors, celebrations, and visionary brands.',
    storyTitle: 'Why BookCraft Studio Exists',
    storyBody:
      'Every manuscript, milestone celebration, and custom product begins as an intimate idea waiting for form. Under GurucraftPro, BookCraft Studio was established to bridge the divide between generic online templates and slow, opaque agencies—combining senior art direction, print-accurate engineering, and transparent real-time pricing.',
    principles: [
      {
        title: 'Thoughtful Craftsmanship',
        description:
          'From spine width calculations and 300 DPI CMYK wraps to cotton-rag textures and foil masks, every detail is engineered with precision.',
      },
      {
        title: 'Creative Storytelling',
        description:
          'We translate themes, genre cues, and personal heritage into covers, invitations, and objects that speak before a single word is read.',
      },
      {
        title: 'Personalized Collaboration',
        description:
          'Structured revision milestones, private reference vaults, and clear communication ensure your vision stays central at every stage.',
      },
      {
        title: 'Timeless Aesthetic',
        description:
          'We favor disciplined typography, enduring proportions, and refined material palettes over fleeting visual trends.',
      },
    ],
    differentiatorsTitle: 'What Makes Us Different',
    differentiators: [
      'Custom-created around your story, never recycled generic layouts',
      'Direct transparent pricing and formal bespoke quotations where needed',
      'End-to-end digital and press-ready physical production coordination',
      'Dedicated Customer Portal with private reference storage and milestone tracking',
    ],
    promiseHeadline: 'Your Ideas Deserve More Than Ordinary Design.',
    promiseCtaLabel: 'Start Your Custom Project',
  });

  ensureSetting('contact_settings', {
    businessName: 'BookCraft Studio by GurucraftPro',
    address: '',
    cityCountry: '',
    phone: '',
    whatsapp: '',
    email: process.env.EMAIL_FROM || 'studio@gurucraftpro.com',
    businessHours: 'Monday – Saturday · 9:30 AM – 7:00 PM',
    lat: null,
    lng: null,
    zoom: 14,
    mapEnabled: true,
    directionsLabel: 'Open in Google Maps',
  });

  ensureSetting('policies_settings', {
    privacyPolicy:
      'BookCraft Studio by GurucraftPro collects only the contact, project brief, and reference file information required to fulfill your creative design commissions, track order milestones, and deliver purchased files. Uploaded manuscripts and personal reference files are stored in private access-controlled storage and are never shared with third parties.',
    termsConditions:
      'All commissions begin upon order registration and confirmation of scope or payment. Turnaround timelines reflect business days from receipt of complete project brief and required materials. Custom artwork rights and commercial licensing transfer as specified on your selected service tier or quotation.',
    refundCancellation:
      'Orders cancelled prior to designer assignment and concept initiation are eligible for a full refund or studio credit. Once concept drafts or custom physical production have begun, partial charges apply strictly for completed milestone work.',
    shippingDelivery:
      'Digital deliverables (print-ready PDFs, ebook covers, digital & animated invitations) are delivered directly via your Customer Order Portal. Custom-made physical products dispatch via tracked courier according to the production lead time shown on each item.',
  });

  // Ensure initial featured flags exist on seeded services/products if none marked yet
  const featSvc = db.prepare('SELECT COUNT(*) as cnt FROM services WHERE is_featured = 1').get() as { cnt: number };
  if (featSvc.cnt === 0) {
    db.prepare(
      `UPDATE services SET is_featured = 1 WHERE slug IN ('ebook-cover', 'paperback-full-cover', 'hardcover-cover', 'author-branding-kit')`
    ).run();
  }
  const featProd = db.prepare('SELECT COUNT(*) as cnt FROM products WHERE is_featured = 1').get() as { cnt: number };
  if (featProd.cnt === 0) {
    db.prepare(
      `UPDATE products SET is_featured = 1, is_bestseller = 1 WHERE slug IN ('linen-monogrammed-notebook', 'bespoke-author-signing-box', 'engraved-brass-bookmark-set')`
    ).run();
  }
  const galleryCount = db.prepare('SELECT COUNT(*) as cnt FROM studio_gallery_items').get() as { cnt: number };
  if (galleryCount.cnt === 0) {
    const insGal = db.prepare(
      `INSERT INTO studio_gallery_items (title, caption, image_url, is_published, sort_order) VALUES (?, ?, ?, 1, ?)`
    );
    insGal.run(
      'Editorial Hardcover & Cloth Proofing',
      'Print-ready cover architecture alongside cloth and champagne gold foil material swatches.',
      '/src/assets/images/hero_bookcraft_studio_1795839505877.jpg',
      1
    );
    insGal.run(
      'Archival Bookbinding & Monograph Finishing',
      'Custom-made European linen notebooks and brass keepsake bookmarks inspected before dispatch.',
      '/src/assets/images/product_custom_notebook_1795839506661.jpg',
      2
    );
    insGal.run(
      'Luxury Invitation Cotton Suite Craft',
      'Fine rag stocks paired with metallic foil calligraphy and custom wax seal detailing.',
      '/src/assets/images/invitation_royal_wedding_1795840784129.jpg',
      3
    );
  }

  // Upgrade existing site_content, seo, and whatsapp_settings to Gurucraftpro branding & logo/favicon cleanly
  const scRow = db.prepare(`SELECT value_json FROM site_settings WHERE key = 'site_content'`).get() as
    | { value_json: string }
    | undefined;
  if (scRow) {
    try {
      const parsed = JSON.parse(scRow.value_json) as Record<string, unknown>;
      let changed = false;
      if (!parsed.tagline) {
        parsed.tagline = 'Every Great Story Deserves a Beautiful Cover.';
        changed = true;
      }
      if (!parsed.studioName || parsed.studioName === 'BookCraft Studio') {
        parsed.studioName = 'Gurucraftpro';
        parsed.parentBrand = 'BookCraft Studio';
        parsed.heroEyebrow = 'Gurucraftpro · Creative Design Studio';
        parsed.footerNote = 'Gurucraftpro · Creative Publishing & Design Enterprise';
        changed = true;
      }
      if (!parsed.logoUrl || parsed.logoUrl === '/assets/aistudio/3_fav_2e9e4b08.jpg') {
        parsed.logoUrl = '/assets/aistudio/Selected_photo_260393ef.jfif';
        changed = true;
      }
      if (!parsed.faviconUrl || parsed.faviconUrl === '/assets/aistudio/3_fav_2e9e4b08.jpg') {
        parsed.faviconUrl = '/assets/aistudio/Selected_photo_260393ef.jfif';
        changed = true;
      }
      if (changed) {
        db.prepare(`UPDATE site_settings SET value_json = ? WHERE key = 'site_content'`).run(
          JSON.stringify(parsed)
        );
      }
    } catch {
      // ignore malformed JSON
    }
  }

  const seoRow = db.prepare(`SELECT value_json FROM site_settings WHERE key = 'seo'`).get() as
    | { value_json: string }
    | undefined;
  if (seoRow) {
    try {
      const parsedSeo = JSON.parse(seoRow.value_json) as Record<string, unknown>;
      if (
        typeof parsedSeo.siteTitle === 'string' &&
        parsedSeo.siteTitle.startsWith('BookCraft Studio')
      ) {
        parsedSeo.siteTitle = 'Gurucraftpro — Creative Design & Custom Studio';
        parsedSeo.ogTitle = 'Gurucraftpro';
        db.prepare(`UPDATE site_settings SET value_json = ? WHERE key = 'seo'`).run(
          JSON.stringify(parsedSeo)
        );
      }
    } catch {
      // ignore
    }
  }

  const waRow = db.prepare(`SELECT value_json FROM site_settings WHERE key = 'whatsapp_settings'`).get() as
    | { value_json: string }
    | undefined;
  if (waRow) {
    try {
      const parsedWa = JSON.parse(waRow.value_json) as Record<string, unknown>;
      if (!parsedWa.phoneNumber && parsedWa.enabled === false) {
        parsedWa.enabled = true;
        parsedWa.phoneNumber = '+15550148820';
        db.prepare(`UPDATE site_settings SET value_json = ? WHERE key = 'whatsapp_settings'`).run(
          JSON.stringify(parsedWa)
        );
      }
    } catch {
      // ignore
    }
  }

  // 4. Seed Invitation Categories & Invitation Designs if empty
  const invCatCount = db
    .prepare('SELECT COUNT(*) as cnt FROM invitation_categories')
    .get() as { cnt: number };

  if (invCatCount.cnt === 0) {
    const insertInvCat = db.prepare(`
      INSERT INTO invitation_categories (name, slug, description, seo_title, seo_description, display_order, is_active)
      VALUES (?, ?, ?, ?, ?, ?, 1)
    `);

    const cWedding = Number(
      insertInvCat.run(
        'Wedding Invitations',
        'wedding',
        'Royal wedding cards, save-the-date announcements, reception suites, RSVP cards, and gold-foil invitation systems.',
        'Royal Wedding Invitation Design | Digital & Print Wedding Cards — BookCraft Studio',
        'Bespoke wedding invitations, Save the Date cards, engagement announcements, and luxury gold-foil print suites by BookCraft Studio under GurucraftPro.',
        1
      ).lastInsertRowid
    );
    const cBirthday = Number(
      insertInvCat.run(
        'Birthday Invitations',
        'birthday',
        'Milestone birthday soirées, 1st birthday keepsakes, themed youth parties, and luxury dinner invitations.',
        'Custom Birthday Invitation Design | Milestone & Party Cards — BookCraft Studio',
        'Personalized birthday invitation cards for kids, 1st birthdays, and milestone celebrations in digital, printable, and animated formats.',
        2
      ).lastInsertRowid
    );
    const cReligious = Number(
      insertInvCat.run(
        'Religious & Spiritual',
        'religious-spiritual',
        'Puja ceremonies, house blessings, naming ceremonies, Eid, Diwali, Christmas, and sacred family gatherings.',
        'Religious & Festive Invitation Design | Puja, Diwali, Eid & Christmas — BookCraft Studio',
        'Traditional and contemporary religious, spiritual, and festival invitation cards crafted with respectful cultural motifs.',
        3
      ).lastInsertRowid
    );
    const cFamily = Number(
      insertInvCat.run(
        'Family & Personal Events',
        'family-personal-events',
        'Anniversaries, baby showers, housewarming ceremonies, graduation dinners, and intimate retirement celebrations.',
        'Family Celebration Invitations | Baby Shower, Housewarming & Anniversary — BookCraft Studio',
        'Custom designed invitations for housewarming, baby showers, anniversaries, and family milestones.',
        4
      ).lastInsertRowid
    );
    const cCorporate = Number(
      insertInvCat.run(
        'Corporate & Professional',
        'corporate-professional',
        'Executive summits, book launch receptions, award galas, store inaugurations, and VIP networking evenings.',
        'Corporate Event & Gala Invitation Design — BookCraft Studio',
        'Architectural corporate event invitations, award gala cards, and book launch invites designed for executive brands.',
        5
      ).lastInsertRowid
    );
    const cDigital = Number(
      insertInvCat.run(
        'Digital Invitations',
        'digital-invitations',
        'Instant-share WhatsApp cards, vertical story invites, animated motion invitations, and custom video invitations.',
        'Digital & WhatsApp Invitation Cards | Video & Animated Invites — BookCraft Studio',
        'Mobile-optimized WhatsApp invitations, animated invitation reels, and bespoke digital celebration cards.',
        6
      ).lastInsertRowid
    );

    const insertInv = db.prepare(`
      INSERT INTO invitations (
        category_id, title, slug, short_description, full_description,
        style_tag, orientation, supported_formats_json, format_prices_json,
        pricing_mode, base_price, currency, delivery_days, revision_policy,
        extra_revision_fee, urgent_delivery_available, urgent_delivery_fee,
        preview_image, image_alt, default_headline, default_names,
        default_date_line, default_venue_line, default_palette_hex, default_accent_hex,
        seo_title, seo_description, focus_keyword, is_featured, is_published, is_available
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'USD', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1)
    `);

    insertInv.run(
      cWedding,
      'Imperial Midnight & Filigree Wedding Suite',
      'imperial-midnight-wedding-suite',
      'Midnight navy and deep royal purple cotton suite framed with champagne gold filigree and matching RSVP inserts.',
      'Designed for grand formal weddings and heritage ceremonies. Includes main invitation card, RSVP enclosure, and digital WhatsApp guest preview prepared by our senior editorial designers.',
      'Royal Luxury',
      'portrait',
      JSON.stringify(['digital', 'printable', 'animated', 'custom']),
      JSON.stringify({ digital: 65, printable: 120, animated: 155 }),
      'package',
      65,
      4,
      '3 rounds of typography, wording, and palette refinement.',
      25,
      1,
      40,
      '/src/assets/images/invitation_royal_wedding_1795840784129.jpg',
      'Midnight navy and gold foil royal wedding invitation suite with wax seal',
      'Together With Their Families',
      'Elizabeth & Alexander',
      'Saturday, 14th November · 5:00 PM',
      'The Royal Conservatory, Heritage Estate',
      '#080B18',
      '#C6A46A',
      'Imperial Midnight & Gold Wedding Invitation Design | BookCraft Studio',
      'Order the Imperial Midnight & Gold Foil Wedding Invitation in digital, printable CMYK PDF, or animated motion format.',
      'royal wedding invitation design',
      1
    );

    insertInv.run(
      cDigital,
      'Botanical Ivory WhatsApp & Mobile Wedding Invite',
      'botanical-ivory-whatsapp-invite',
      'Crisp vertical mobile-first invitation engineered for effortless WhatsApp sharing and instant calendar readability.',
      'Crafted specifically at 1080x1920px mobile ratio with balanced botanical gold linework and effortless guest legibility on every smartphone screen.',
      'Minimal Editorial',
      'portrait',
      JSON.stringify(['digital', 'animated', 'video']),
      JSON.stringify({ digital: 45, animated: 95, video: 165 }),
      'package',
      45,
      2,
      '2 revision rounds included for guest details and timing.',
      20,
      1,
      30,
      '/src/assets/images/invitation_digital_mobile_1795840784904.jpg',
      'Mobile smartphone displaying warm ivory and gold botanical digital wedding invitation',
      'Celebration of Love',
      'Sarah & Daniel',
      'Saturday, September 21 · 4:00 PM',
      'The Stone House Conservatory',
      '#F7F3EB',
      '#C6A46A',
      'WhatsApp Digital Wedding Invitation Card | BookCraft Studio',
      'Mobile-first WhatsApp digital wedding invitation with live text preview, animated reel, and video upgrade options.',
      'whatsapp wedding invitation',
      1
    );

    insertInv.run(
      cCorporate,
      'Executive Obsidian & Gold Gala Invitation',
      'executive-obsidian-gala-invitation',
      'Architectural dark slate and warm ivory invitation card tailored for leadership summits, book launches, and award galas.',
      'Built with disciplined swiss-editorial spacing, monogram seal header, and formal dress-code & RSVP hierarchy suited for print foil or executive digital dispatch.',
      'Architectural Modern',
      'landscape',
      JSON.stringify(['digital', 'printable', 'custom']),
      JSON.stringify({ digital: 75, printable: 135 }),
      'package',
      75,
      3,
      '3 structured studio revisions.',
      25,
      1,
      45,
      '/src/assets/images/invitation_corporate_gala_1795840797980.jpg',
      'Charcoal and gold foil corporate gala invitation stationery on walnut desk',
      'An Evening of Distinction',
      'The Global Leadership Gala',
      'Thursday, October 24 · 7:30 PM',
      'The Grand Atrium, Metropolitan Hall',
      '#25232B',
      '#C6A46A',
      'Corporate Gala & Summit Invitation Design | BookCraft Studio',
      'Luxury corporate gala, book launch, and executive summit invitation design in printable and digital formats.',
      'corporate gala invitation',
      1
    );

    insertInv.run(
      cReligious,
      'Heritage Cotton & Gold Floral Puja / Festive Invite',
      'heritage-cotton-festive-invite',
      'Warm ivory textured rag invitation adorned with burnished gold botanical motifs for Diwali, Puja, Eid, and sacred family blessings.',
      'Respectful cultural typography available in English or bilingual layout upon custom brief, ready for both family WhatsApp groups and fine cotton printing.',
      'Heritage Botanical',
      'portrait',
      JSON.stringify(['digital', 'printable', 'animated']),
      JSON.stringify({ digital: 49, printable: 95, animated: 125 }),
      'package',
      49,
      3,
      '2 revision rounds included.',
      20,
      1,
      35,
      '/src/assets/images/invitation_festive_celebration_1795840785506.jpg',
      'Ivory cotton rag celebration invitation with gold floral border and ribbon seal',
      'With Gratitude & Blessings',
      'The Sharma & Kapoor Families',
      'Sunday, October 19 · 10:30 AM',
      'Lotus Courtyard Residence',
      '#F7F3EB',
      '#C6A46A',
      'Puja, Housewarming & Festive Celebration Invitation | BookCraft Studio',
      'Custom festive, Diwali, Puja, and spiritual invitation designs in digital and printable gold-border editions.',
      'festive spiritual invitation',
      1
    );

    insertInv.run(
      cBirthday,
      'Atelier Milestone Birthday Soirée Card',
      'atelier-milestone-birthday-card',
      'Refined champagne-gold monogrammed invitation for 1st, 25th, 30th, 50th, and private milestone birthday dinners.',
      'Personalized with custom age emblem, dinner dress code, and optional animated countdown reel for private guest lists.',
      'Luxury Editorial',
      'portrait',
      JSON.stringify(['digital', 'printable', 'animated']),
      JSON.stringify({ digital: 45, printable: 88, animated: 115 }),
      'package',
      45,
      2,
      '2 revision rounds included.',
      18,
      1,
      30,
      '/src/assets/images/invitation_festive_celebration_1795840785506.jpg',
      'Luxury cream and gold foil milestone birthday invitation card',
      'Celebrating Fifty Years',
      'Haris & Family',
      'Friday, March 14 · 8:00 PM',
      'The Terrace Pavilion',
      '#25143D',
      '#C6A46A',
      'Milestone Birthday Invitation Design | BookCraft Studio',
      'Bespoke milestone birthday invitation design in digital WhatsApp, printable PDF, and animated formats.',
      'milestone birthday invitation',
      0
    );

    insertInv.run(
      cFamily,
      'Warm Ivory Housewarming & Baby Shower Suite',
      'warm-ivory-housewarming-suite',
      'Gentle editorial crest invitation tailored for housewarmings, baby showers, naming ceremonies, and golden anniversaries.',
      'Pairs soft warm ivory framing with crisp serif names and clear RSVP instructions for family and close friends.',
      'Warm Heritage',
      'portrait',
      JSON.stringify(['digital', 'printable']),
      JSON.stringify({ digital: 42, printable: 84 }),
      'package',
      42,
      3,
      '2 revision rounds included.',
      15,
      1,
      25,
      '/src/assets/images/invitation_digital_mobile_1795840784904.jpg',
      'Warm ivory digital and printable housewarming and baby shower invitation',
      'Join Us to Celebrate',
      'Our New Home Blessing',
      'Saturday, December 6 · 11:00 AM',
      '42 Cedarwood Lane, Garden Estate',
      '#F7F3EB',
      '#C6A46A',
      'Housewarming & Baby Shower Invitation Design | BookCraft Studio',
      'Custom housewarming, baby shower, and family anniversary invitations crafted by BookCraft Studio.',
      'housewarming baby shower invitation',
      0
    );

    insertInv.run(
      cWedding,
      'Bespoke Multi-Event Wedding Suite & Video Production',
      'bespoke-multi-event-wedding-commission',
      'End-to-end commissioned invitation system covering Save the Date, Mehendi, Sangeet, Ceremony, Reception, and custom motion video.',
      'Tailored individually by our art director with bespoke venue illustration, monogram crest, multilingual text support, and animated video storytelling.',
      'Bespoke Commission',
      'portrait',
      JSON.stringify(['custom', 'video', 'printable']),
      JSON.stringify({}),
      'quote_only',
      null,
      10,
      'Milestone sketch, typography, and motion storyboard approvals.',
      35,
      0,
      0,
      '/src/assets/images/invitation_royal_wedding_1795840784129.jpg',
      'Bespoke multi-card royal wedding invitation commission suite',
      'A Royal Celebration Across Three Evenings',
      'Your Bespoke Wedding Monogram',
      'Custom Event Calendar & Itinerary',
      'Destination Palace / Heritage Venue',
      '#080B18',
      '#C6A46A',
      'Custom Multi-Event Wedding Invitation Commission | BookCraft Studio',
      'Commission a custom multi-card wedding invitation suite and animated video invitation from BookCraft Studio.',
      'custom wedding invitation commission',
      0
    );
  }

  // 5. Seed initial Social Links if empty
  const socialCount = db.prepare('SELECT COUNT(*) as cnt FROM social_links').get() as { cnt: number };
  if (socialCount.cnt === 0) {
    const insertSocial = db.prepare(`
      INSERT INTO social_links (platform, label, url, handle, is_active, sort_order)
      VALUES (?, ?, ?, ?, 1, ?)
    `);
    insertSocial.run('instagram', 'Instagram', 'https://instagram.com/gurucraftpro', '@gurucraftpro', 1);
    insertSocial.run('pinterest', 'Pinterest', 'https://pinterest.com/gurucraftpro', 'BookCraft Studio', 2);
    insertSocial.run('linkedin', 'LinkedIn', 'https://linkedin.com/company/gurucraftpro', 'GurucraftPro', 3);
    insertSocial.run('youtube', 'YouTube', 'https://youtube.com/@gurucraftpro', '@gurucraftpro', 4);
  }

  // 6. Seed FAQs if empty (powers both FAQ accordion & FAQPage JSON-LD SEO schema)
  const faqCount = db.prepare('SELECT COUNT(*) as cnt FROM faqs').get() as { cnt: number };
  if (faqCount.cnt === 0) {
    const insertFaq = db.prepare(`
      INSERT INTO faqs (category, question, answer, sort_order, is_published)
      VALUES (?, ?, ?, ?, 1)
    `);
    insertFaq.run(
      'Book Covers & Design',
      'Do I receive print-ready files formatted for Amazon KDP and IngramSpark?',
      'Yes. Every Paperback Full Cover and Hardcover Cover service is calibrated to your exact page count, trim size, and paper stock, and delivered as 300 DPI CMYK press-ready PDFs alongside matching high-resolution digital ebook covers.',
      1
    );
    insertFaq.run(
      'Custom-Made Products',
      'Can I customize sizes, materials, and monograph text before ordering?',
      'Yes. Every product in our Custom-Made Products catalog offers live configuration for dimensions, linen/cotton/brass finishes, color swatches, quantity, and personalization text with real-time pricing or instant studio quotation requests.',
      2
    );
    insertFaq.run(
      'The Invitation Studio',
      'What is the difference between the browser preview and the delivered invitation design?',
      'The live personalization preview lets you test your wording, colors, and typography immediately in the browser. Once you place an order, BookCraft Studio designers refine the kerning, custom gold filigree framing, print bleeds, or motion animation into final studio-grade files.',
      3
    );
    insertFaq.run(
      'Payments & Tracking',
      'How do quotations, payments, and order tracking work?',
      'Fixed and package orders compute exact pricing immediately and support secure Razorpay online checkout when enabled. Custom commissions create a tracked Order ID so you can review studio quotations, upload manuscripts or reference images privately, and download final delivered files from your dashboard.',
      4
    );
  }

  // 7. Seed Navigation Settings if missing
  ensureSetting('store_payment_settings', {
    codEnabled: true,
    codMaxAmount: 25000,
    freeShippingThreshold: 499,
    shippingFeeInr: 49,
  });

  // 7. Seed Navigation Settings if missing, or update legacy default tabs cleanly
  const requestedHeaderLinks = [
    { label: 'Home', path: '/', visible: true },
    { label: 'Service & Price', path: '/services', visible: true },
    { label: 'Gift', path: '/gift-store', visible: true },
    { label: 'AI Prompt', path: '/prompts', visible: true },
    { label: 'Portfolio', path: '/portfolio', visible: true },
    { label: 'Journal & Guides', path: '/blog', visible: true },
    { label: 'Accounts & Order', path: '/dashboard', visible: true },
    { label: 'Save List', path: '/wishlist', visible: true },
    { label: 'About Us', path: '/about', visible: true },
    { label: 'Contact', path: '/contact', visible: true },
  ];
  const navRow = db
    .prepare(`SELECT value_json FROM site_settings WHERE key = 'navigation_settings'`)
    .get() as { value_json: string } | undefined;
  if (!navRow) {
    db.prepare(`INSERT INTO site_settings (key, value_json) VALUES ('navigation_settings', ?)`).run(
      JSON.stringify({
        headerLinks: requestedHeaderLinks,
        headerCtaLabel: 'Get Custom Design',
        headerCtaPath: '/design-finder',
        footerLinks: [
          { label: 'About Us', path: '/about', visible: true },
          { label: 'Gift & Accessories Store', path: '/gift-store', visible: true },
          { label: 'Services & Pricing', path: '/services', visible: true },
          { label: 'Custom Products', path: '/products', visible: true },
          { label: 'Invitation Studio', path: '/invitations', visible: true },
          { label: 'Portfolio Archive', path: '/portfolio', visible: true },
          { label: 'Journal & Guides', path: '/blog', visible: true },
          { label: 'OCR Studio (Hindi + English)', path: '/ocr', visible: true },
          { label: 'AI Prompt Store (GuruPrompt AI)', path: '/prompts', visible: true },
          { label: 'FAQ & Help', path: '/faq', visible: true },
          { label: 'Smart Design Finder', path: '/design-finder', visible: true },
        ],
        footerNote: 'Gurucraftpro · Creative Publishing & Design Enterprise',
      })
    );
  } else {
    try {
      const parsedNav = JSON.parse(navRow.value_json) as {
        headerLinks?: Array<{ label: string; path: string; visible: boolean }>;
        footerLinks?: Array<{ label: string; path: string; visible: boolean }>;
        [k: string]: unknown;
      };
      let navChanged = false;
      const hLinks = Array.isArray(parsedNav.headerLinks) ? parsedNav.headerLinks : [];
      const hasLegacyDefaults =
        hLinks.some((l) => l.path === '/' && l.label === 'Home') &&
        (hLinks.some((l) => l.label === 'Services & Pricing' || l.label === 'AI Prompt Store' || l.label === 'Gift Store') ||
          !hLinks.some((l) => l.path === '/wishlist'));
      if (hasLegacyDefaults) {
        parsedNav.headerLinks = requestedHeaderLinks;
        navChanged = true;
      }
      const fLinks = Array.isArray(parsedNav.footerLinks) ? parsedNav.footerLinks : [];
      if (!fLinks.some((l) => l.path === '/gift-store')) {
        fLinks.unshift({ label: 'Gift & Accessories Store', path: '/gift-store', visible: true });
        parsedNav.footerLinks = fLinks;
        navChanged = true;
      }
      if (navChanged) {
        db.prepare(`UPDATE site_settings SET value_json = ? WHERE key = 'navigation_settings'`).run(
          JSON.stringify(parsedNav)
        );
      }
    } catch {
      // ignore malformed navigation JSON
    }
  }

  // 8. Seed initial editorial studio guides in blog_posts if empty
  const blogCount = db.prepare('SELECT COUNT(*) as cnt FROM blog_posts').get() as { cnt: number };
  if (blogCount.cnt === 0) {
    const insertPost = db.prepare(`
      INSERT INTO blog_posts (
        title, slug, excerpt, content, category, tags_json, cover_image, cover_alt,
        author_name, status, seo_title, seo_description, focus_keyword, noindex, published_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', ?, ?, ?, 0, datetime('now'))
    `);

    insertPost.run(
      'Preparing KDP & IngramSpark Full-Wrap Book Covers: Bleed, Spine & CMYK Guide',
      'kdp-ingramspark-full-wrap-cover-guide',
      'Practical technical checklist covering trim sizes, paper caliper spine math, 0.125-inch bleed margins, and barcode safe zones before press export.',
      'Designing a memorable front cover is only half the publishing workflow. Print-on-demand presses including Amazon KDP and IngramSpark validate spine width down to the millimeter based on final interior page count and paper stock (cream vs. white offset).\n\nAlways allow at least 0.125 inches (3.2 mm) of external bleed around the trim perimeter, keep spine text centered with 0.0625-inch safety margins on either side of the hinge crease, and export print interiors and wraps in 300 DPI CMYK PDF/X-1a without transparent flattener artifacts.\n\nWhen ordering Paperback Full Cover or Hardcover Cover services through BookCraft Studio, submit your final page count and trim size inside your project brief so spine geometry and ISBN barcode placement are verified prior to delivery.',
      'Publishing Craft',
      JSON.stringify(['Book Covers', 'KDP', 'Print Production']),
      '/src/assets/images/hero_bookcraft_studio_1795839505877.jpg',
      'Bespoke linen and foil hardcover print editions crafted by BookCraft Studio',
      'BookCraft Editorial Desk',
      'KDP & IngramSpark Full-Wrap Book Cover Technical Guide | Gurucraftpro',
      'Complete production checklist for bleed, spine calculation, barcode safe margins, and CMYK PDF export.',
      'kdp full wrap cover guide'
    );

    insertPost.run(
      'Digital vs. Foil Printable Invitations: Choosing the Right Suite for Your Event',
      'digital-vs-printable-invitation-guide',
      'How to decide between mobile WhatsApp invitations, press-ready foil printable suites, and animated invitation reels for weddings and milestone galas.',
      'Modern celebrations rarely rely on a single invitation medium. Guest lists spread across cities often appreciate a crisp portrait WhatsApp Digital Invite with clickable itinerary spacing, while close family keepsakes call for textured cotton cardstock with antique gold accents.\n\nInside the BookCraft Invitation Studio, every invitation template previews your names, event schedule, and venue in real time before production. Choose Digital (WhatsApp & Web) for fast 48–72 hour turnarounds, Printable Press PDF (300 DPI CMYK with crop & bleed marks) for local foil stamping, or Animated / Video Suites for save-the-date announcements.',
      'Invitation Studio',
      JSON.stringify(['Invitations', 'Wedding Stationery', 'Print Design']),
      '/src/assets/images/invitation_royal_wedding_1795840784129.jpg',
      'Royal dark obsidian and antique gold wedding invitation suite',
      'BookCraft Editorial Desk',
      'Digital vs Printable Wedding Invitation Guide | Gurucraftpro',
      'Compare WhatsApp digital invitations, 300 DPI printable suites, and animated video invitations.',
      'digital vs printable invitations'
    );
  }

  // 9. GuruPrompt AI Marketplace schema & initial seed
  initPromptTablesAndSeed(db);

  // 10. Seed Gift & Accessories Store categories, sample products, and GIFT10 coupon idempotently
  const giftCatCnt = db
    .prepare(`SELECT COUNT(*) as cnt FROM product_categories WHERE store_section = 'gift_store'`)
    .get() as { cnt: number };

  if (giftCatCnt.cnt === 0) {
    const insGiftCat = db.prepare(`
      INSERT INTO product_categories (name, slug, description, store_section, image_url, display_order, is_active)
      VALUES (?, ?, ?, 'gift_store', ?, ?, 1)
    `);
    const giftCats = [
      {
        name: 'Customized Mouse Pads',
        slug: 'customized-mouse-pads',
        description: 'Stitched-edge neoprene gaming & desk mouse pads printed with custom artwork, monograms, or photos.',
        image: '/src/assets/images/gift_mouse_pad_1796574935506.jpg',
      },
      {
        name: 'Personalized Coffee Mugs',
        slug: 'personalized-coffee-mugs',
        description: 'Dishwasher-safe matte black, champagne rim, and white ceramic mugs featuring custom photos and names.',
        image: '/src/assets/images/gift_photo_mug_1796574934634.jpg',
      },
      {
        name: 'Photo Frames',
        slug: 'photo-frames',
        description: 'Walnut, oak, and brass-accented tabletop & wall photo frames crafted with archival glass.',
        image: '/src/assets/images/gift_frame_keychain_1796574936795.jpg',
      },
      {
        name: 'Customized Keychains',
        slug: 'customized-keychains',
        description: 'Laser-engraved full-grain leather, brass, and acrylic photo keychains for daily keepsakes.',
        image: '/src/assets/images/gift_frame_keychain_1796574936795.jpg',
      },
      {
        name: 'LED Photo Lamps',
        slug: 'led-photo-lamps',
        description: 'Warm oak and backlit acrylic LED photo frame lamps illuminating your favorite portrait in soft amber glow.',
        image: '/src/assets/images/gift_crystal_led_lamp_1796574936594.jpg',
      },
      {
        name: 'Night Lamps',
        slug: 'night-lamps',
        description: '3D laser-engraved optical crystal globe and moon night lamps seated on solid walnut LED bases.',
        image: '/src/assets/images/gift_crystal_led_lamp_1796574936594.jpg',
      },
      {
        name: 'Personalized Gifts',
        slug: 'personalized-gifts',
        description: 'Bespoke custom-printed and engraved keepsakes tailored with your uploaded photograph and custom message.',
        image: '/src/assets/images/gift_couple_hamper_1796574936844.jpg',
      },
      {
        name: 'Birthday Gifts',
        slug: 'birthday-gifts',
        description: 'Curated birthday hampers, photo mugs, illuminated lamps, and engraved keepsakes ready for celebration.',
        image: '/src/assets/images/gift_couple_hamper_1796574936844.jpg',
      },
      {
        name: 'Anniversary Gifts',
        slug: 'anniversary-gifts',
        description: 'Heirloom walnut photo frames, crystal lamps, and dual gold-trimmed gift boxes honoring milestone years.',
        image: '/src/assets/images/gift_store_hero_banner_1796574934289.jpg',
      },
      {
        name: 'Couple Gifts',
        slug: 'couple-gifts',
        description: 'Matching mug duos, engraved couple frames, and luxury ribboned celebration combos.',
        image: '/src/assets/images/gift_couple_hamper_1796574936844.jpg',
      },
      {
        name: 'Home & Desk Accessories',
        slug: 'home-desk-accessories',
        description: 'Stitched desk mats, monogrammed linen notebooks, and brass stationery essentials for calm workspaces.',
        image: '/src/assets/images/gift_mouse_pad_1796574935506.jpg',
      },
      {
        name: 'Festival & Special Occasion Gifts',
        slug: 'festival-special-occasion-gifts',
        description: 'Diwali, Eid, Christmas, and housewarming gift hampers finished in obsidian black and champagne gold.',
        image: '/src/assets/images/gift_couple_hamper_1796574936844.jpg',
      },
    ];

    const catIds: Record<string, number> = {};
    giftCats.forEach((c, idx) => {
      const id = Number(
        insGiftCat.run(c.name, c.slug, c.description, c.image, 10 + idx + 1).lastInsertRowid
      );
      catIds[c.slug] = id;
    });

    const giftProdCnt = db
      .prepare(`SELECT COUNT(*) as cnt FROM products WHERE store_section = 'gift_store'`)
      .get() as { cnt: number };

    if (giftProdCnt.cnt === 0) {
      const insGiftProd = db.prepare(`
        INSERT INTO products (
          category_id, store_section, currency, name, slug, description, image_url, gallery_images_json,
          pricing_mode, base_price, original_price, min_quantity, stock_quantity, delivery_days,
          tax_rate, discount_percent, express_delivery_available, express_delivery_fee,
          is_featured, is_bestseller, is_trending, is_new_arrival, is_special_offer,
          allow_photo_upload, allow_custom_text, sizes_json, colors_json,
          seo_title, seo_description, is_published, is_available
        ) VALUES (?, 'gift_store', 'INR', ?, ?, ?, ?, ?, 'fixed', ?, ?, 1, ?, ?, 0, ?, 1, 79, ?, ?, ?, ?, ?, 1, 1, ?, ?, ?, ?, 1, 1)
      `);

      const giftProducts = [
        {
          cat: 'personalized-coffee-mugs',
          name: 'Personalized Photo Mug',
          slug: 'personalized-photo-mug',
          desc: 'High-definition wraparound ceramic photo coffee mug (330 ml) with scratch-resistant glossy or matte black glaze. Upload your favorite portrait and add a custom name or milestone date.',
          image: '/src/assets/images/gift_photo_mug_1796574934634.jpg',
          gallery: [
            '/src/assets/images/gift_photo_mug_1796574934634.jpg',
            '/src/assets/images/gift_store_hero_banner_1796574934289.jpg',
            '/src/assets/images/gift_couple_hamper_1796574936844.jpg',
          ],
          price: 199,
          mrp: 399,
          stock: 65,
          days: 3,
          discount: 50,
          featured: 1,
          bestseller: 1,
          trending: 1,
          newArrival: 0,
          offer: 1,
          sizes: ['330 ml Standard', '450 ml Large Mug'],
          colors: ['Matte Black', 'Classic Ivory White', 'Champagne Rim'],
        },
        {
          cat: 'customized-mouse-pads',
          name: 'Customized Mouse Pad',
          slug: 'customized-mouse-pad',
          desc: 'Smooth micro-weave fabric surface with anti-fray stitched edges and non-slip natural rubber grip. Print any custom photograph, artwork, or monogram for work or gaming setups.',
          image: '/src/assets/images/gift_mouse_pad_1796574935506.jpg',
          gallery: [
            '/src/assets/images/gift_mouse_pad_1796574935506.jpg',
            '/src/assets/images/gift_store_hero_banner_1796574934289.jpg',
          ],
          price: 149,
          mrp: 299,
          stock: 90,
          days: 3,
          discount: 50,
          featured: 1,
          bestseller: 1,
          trending: 1,
          newArrival: 0,
          offer: 1,
          sizes: ['Standard (240x200 mm)', 'Extended Desk Mat (800x300 mm)'],
          colors: ['Warm Marble', 'Obsidian Black', 'Midnight Teal'],
        },
        {
          cat: 'customized-keychains',
          name: 'Personalized Keychain',
          slug: 'personalized-keychain',
          desc: 'Full-grain leather and solid brushed brass strap keychain paired with custom laser-engraved initials, coordinates, or photo pendant.',
          image: '/src/assets/images/gift_frame_keychain_1796574936795.jpg',
          gallery: [
            '/src/assets/images/gift_frame_keychain_1796574936795.jpg',
            '/src/assets/images/gift_store_hero_banner_1796574934289.jpg',
          ],
          price: 99,
          mrp: 199,
          stock: 120,
          days: 2,
          discount: 50,
          featured: 0,
          bestseller: 1,
          trending: 1,
          newArrival: 0,
          offer: 1,
          sizes: ['Classic Strap', 'Double Tag Pendant'],
          colors: ['Obsidian Leather & Brass', 'Saddle Tan & Gold', 'Espresso Matte'],
        },
        {
          cat: 'led-photo-lamps',
          name: 'LED Photo Frame Lamp',
          slug: 'led-photo-frame-lamp',
          desc: 'Solid oak wood illuminated photo frame lamp with warm amber 3000K LED halo backlight and high-clarity acrylic print panel. Ideal for bedside tables, anniversaries, and birthdays.',
          image: '/src/assets/images/gift_crystal_led_lamp_1796574936594.jpg',
          gallery: [
            '/src/assets/images/gift_crystal_led_lamp_1796574936594.jpg',
            '/src/assets/images/gift_store_hero_banner_1796574934289.jpg',
          ],
          price: 499,
          mrp: 899,
          stock: 42,
          days: 4,
          discount: 44,
          featured: 1,
          bestseller: 1,
          trending: 1,
          newArrival: 1,
          offer: 1,
          sizes: ['6x8 Inch Portrait', '8x10 Inch Studio'],
          colors: ['Warm Oak Glow', 'Walnut Dark Base'],
        },
        {
          cat: 'photo-frames',
          name: 'Customized Photo Frame',
          slug: 'customized-photo-frame',
          desc: 'Handcrafted dark walnut wooden frame inlaid with brushed antique gold trim, anti-glare archival glass, and custom museum-grade photo printing with bottom caption engraving.',
          image: '/src/assets/images/gift_frame_keychain_1796574936795.jpg',
          gallery: [
            '/src/assets/images/gift_frame_keychain_1796574936795.jpg',
            '/src/assets/images/gift_couple_hamper_1796574936844.jpg',
          ],
          price: 299,
          mrp: 499,
          stock: 55,
          days: 4,
          discount: 40,
          featured: 1,
          bestseller: 0,
          trending: 1,
          newArrival: 1,
          offer: 0,
          sizes: ['5x7 Inch Tabletop', '8x10 Inch Wall & Desk', '12x16 Inch Gallery'],
          colors: ['Walnut & Antique Brass', 'Obsidian Matte & Gold'],
        },
        {
          cat: 'night-lamps',
          name: '3D Crystal Night Lamp',
          slug: '3d-crystal-night-lamp',
          desc: 'Optical K9 crystal sphere laser-engraved internally with delicate 3D artwork or portrait silhouette atop a USB-powered solid walnut warm night light base.',
          image: '/src/assets/images/gift_crystal_led_lamp_1796574936594.jpg',
          gallery: [
            '/src/assets/images/gift_crystal_led_lamp_1796574936594.jpg',
            '/src/assets/images/gift_store_hero_banner_1796574934289.jpg',
          ],
          price: 599,
          mrp: 999,
          stock: 38,
          days: 4,
          discount: 40,
          featured: 1,
          bestseller: 1,
          trending: 1,
          newArrival: 1,
          offer: 1,
          sizes: ['60 mm Crystal Sphere', '80 mm Deluxe Crystal Sphere'],
          colors: ['Warm Amber LED', 'Soft Champagne White'],
        },
        {
          cat: 'couple-gifts',
          name: 'Couple Gift Combo',
          slug: 'couple-gift-combo',
          desc: 'Signature obsidian black & champagne ribbon presentation box holding two custom-rim ceramic coffee mugs, a brass-lid amber soy candle, and a personalized framed couple keepsake print.',
          image: '/src/assets/images/gift_couple_hamper_1796574936844.jpg',
          gallery: [
            '/src/assets/images/gift_couple_hamper_1796574936844.jpg',
            '/src/assets/images/gift_photo_mug_1796574934634.jpg',
            '/src/assets/images/gift_store_hero_banner_1796574934289.jpg',
          ],
          price: 799,
          mrp: 1299,
          stock: 30,
          days: 5,
          discount: 38,
          featured: 1,
          bestseller: 1,
          trending: 1,
          newArrival: 0,
          offer: 1,
          sizes: ['4-Piece Classic Hamper', '6-Piece Deluxe Anniversary Box'],
          colors: ['Obsidian & Champagne Gold', 'Deep Teal & Antique Gold'],
        },
        {
          cat: 'personalized-gifts',
          name: 'Monogrammed Keepsake Gift Box',
          slug: 'monogrammed-keepsake-gift-box',
          desc: 'Custom foil-stamped rigid gift box containing a personalized linen journal, engraved brass bookmark, and custom photo keepsake card for memorable gifting.',
          image: '/src/assets/images/product_author_branding_kit_1795839506653.jpg',
          gallery: [
            '/src/assets/images/product_author_branding_kit_1795839506653.jpg',
            '/src/assets/images/gift_couple_hamper_1796574936844.jpg',
          ],
          price: 649,
          mrp: 999,
          stock: 28,
          days: 4,
          discount: 35,
          featured: 0,
          bestseller: 0,
          trending: 0,
          newArrival: 1,
          offer: 0,
          sizes: ['Standard Signature Box', 'Executive Collector Set'],
          colors: ['Midnight Black & Gold', 'Ivory Linen & Champagne'],
        },
        {
          cat: 'birthday-gifts',
          name: 'Golden Milestone Birthday Gift Set',
          slug: 'golden-milestone-birthday-gift-set',
          desc: 'Birthday celebration gift box combining a custom birthday photo mug, engraved leather keychain, and personalized milestone wish card wrapped in gold satin ribbon.',
          image: '/src/assets/images/gift_couple_hamper_1796574936844.jpg',
          gallery: [
            '/src/assets/images/gift_couple_hamper_1796574936844.jpg',
            '/src/assets/images/gift_photo_mug_1796574934634.jpg',
          ],
          price: 549,
          mrp: 899,
          stock: 44,
          days: 3,
          discount: 39,
          featured: 0,
          bestseller: 1,
          trending: 1,
          newArrival: 0,
          offer: 1,
          sizes: ['Birthday Trio Box', 'Birthday + LED Lamp Box'],
          colors: ['Royal Gold & Black', 'Rose Peach & Champagne'],
        },
        {
          cat: 'anniversary-gifts',
          name: 'Royal Gold Anniversary Frame & Candle',
          slug: 'royal-gold-anniversary-frame-candle',
          desc: 'Commemorative anniversary tabletop walnut & brass frame paired with a hand-poured sandalwood amber candle in a brushed brass jar.',
          image: '/src/assets/images/gift_store_hero_banner_1796574934289.jpg',
          gallery: [
            '/src/assets/images/gift_store_hero_banner_1796574934289.jpg',
            '/src/assets/images/gift_frame_keychain_1796574936795.jpg',
          ],
          price: 699,
          mrp: 1199,
          stock: 34,
          days: 4,
          discount: 42,
          featured: 1,
          bestseller: 1,
          trending: 0,
          newArrival: 1,
          offer: 1,
          sizes: ['Standard Set', 'Large Frame & Twin Candle'],
          colors: ['Walnut & Brass', 'Obsidian Marble & Gold'],
        },
        {
          cat: 'home-desk-accessories',
          name: 'Obsidian Marble Desk Organizer Mat',
          slug: 'obsidian-marble-desk-organizer-mat',
          desc: 'Extended executive desk pad crafted with stitched borders and custom monogram corner badge paired with a hardbound studio notebook.',
          image: '/src/assets/images/product_custom_notebook_1795839506661.jpg',
          gallery: [
            '/src/assets/images/product_custom_notebook_1795839506661.jpg',
            '/src/assets/images/gift_mouse_pad_1796574935506.jpg',
          ],
          price: 349,
          mrp: 599,
          stock: 50,
          days: 3,
          discount: 42,
          featured: 0,
          bestseller: 0,
          trending: 0,
          newArrival: 1,
          offer: 0,
          sizes: ['800x300 mm Desk Mat', '900x400 mm Studio XL'],
          colors: ['Warm Stone Marble', 'Obsidian Charcoal'],
        },
        {
          cat: 'festival-special-occasion-gifts',
          name: 'Festive Gold Keepsake Gift Hamper',
          slug: 'festive-gold-keepsake-gift-hamper',
          desc: 'Festive luxury box curated for Diwali, Eid, Christmas, and housewarming celebrations — includes custom printed photo keepsake, brass candle, and two gold-trimmed ceramic mugs.',
          image: '/src/assets/images/gift_couple_hamper_1796574936844.jpg',
          gallery: [
            '/src/assets/images/gift_couple_hamper_1796574936844.jpg',
            '/src/assets/images/invitation_festive_celebration_1795840785506.jpg',
          ],
          price: 899,
          mrp: 1499,
          stock: 36,
          days: 4,
          discount: 40,
          featured: 1,
          bestseller: 0,
          trending: 1,
          newArrival: 1,
          offer: 1,
          sizes: ['Festival Classic Hamper', 'Grand Celebration Hamper'],
          colors: ['Antique Gold & Black', 'Festive Ivory & Gold'],
        },
      ];

      for (const p of giftProducts) {
        const catId = catIds[p.cat];
        if (!catId) continue;
        insGiftProd.run(
          catId,
          p.name,
          p.slug,
          p.desc,
          p.image,
          JSON.stringify(p.gallery),
          p.price,
          p.mrp,
          p.stock,
          p.days,
          p.discount,
          p.featured,
          p.bestseller,
          p.trending,
          p.newArrival,
          p.offer,
          JSON.stringify(p.sizes),
          JSON.stringify(p.colors),
          `${p.name} — Custom Personalized Gift | GurucraftPro Gift Store`,
          p.desc
        );
      }
    }
  }

  // Seed a Gift Store discount coupon if not present
  const giftCoupon = db.prepare(`SELECT id FROM discounts_offers WHERE code = 'GIFT10'`).get();
  if (!giftCoupon) {
    db.prepare(`
      INSERT INTO discounts_offers (code, title, description, discount_type, discount_value, min_order_amount, is_active, applies_to)
      VALUES ('GIFT10', 'Gift Store 10% Welcome Offer', 'Extra 10% off personalized gifts and hampers above ₹299.', 'percent', 10, 299, 1, 'products')
    `).run();
  }
}
