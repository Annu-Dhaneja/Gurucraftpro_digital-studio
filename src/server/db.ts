import crypto from 'crypto';
import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { cleanEnvValue, parseEnvAdminEmails } from './email.ts';
import { runUpgradeMigrations } from './migrations.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'bookcraft.db');
export const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS service_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      display_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS services (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id INTEGER NOT NULL REFERENCES service_categories(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      short_description TEXT NOT NULL DEFAULT '',
      full_description TEXT NOT NULL DEFAULT '',
      pricing_mode TEXT NOT NULL DEFAULT 'unconfigured',
      base_price REAL,
      min_quantity INTEGER NOT NULL DEFAULT 1,
      unit_label TEXT NOT NULL DEFAULT 'project',
      currency TEXT NOT NULL DEFAULT 'USD',
      delivery_days_min INTEGER,
      delivery_days_max INTEGER,
      revision_policy TEXT NOT NULL DEFAULT '',
      deliverables_json TEXT NOT NULL DEFAULT '[]',
      addons_json TEXT NOT NULL DEFAULT '[]',
      quantity_tiers_json TEXT NOT NULL DEFAULT '[]',
      express_delivery_available INTEGER NOT NULL DEFAULT 0,
      express_delivery_fee REAL NOT NULL DEFAULT 0,
      tax_rate REAL NOT NULL DEFAULT 0,
      discount_percent REAL NOT NULL DEFAULT 0,
      promo_label TEXT,
      promo_start_at TEXT,
      promo_end_at TEXT,
      preview_image TEXT,
      is_published INTEGER NOT NULL DEFAULT 1,
      is_available INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS pricing_packages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      service_id INTEGER NOT NULL REFERENCES services(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      price REAL NOT NULL,
      delivery_days INTEGER NOT NULL DEFAULT 5,
      revisions_count INTEGER NOT NULL DEFAULT 2,
      features_json TEXT NOT NULL DEFAULT '[]',
      is_popular INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS pricing_rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      target_type TEXT NOT NULL,
      target_id INTEGER NOT NULL,
      rule_name TEXT NOT NULL,
      rule_type TEXT NOT NULL,
      config_json TEXT NOT NULL DEFAULT '{}',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS product_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      display_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id INTEGER NOT NULL REFERENCES product_categories(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      image_url TEXT,
      pricing_mode TEXT NOT NULL DEFAULT 'unconfigured',
      base_price REAL,
      min_quantity INTEGER NOT NULL DEFAULT 1,
      delivery_days INTEGER,
      tax_rate REAL NOT NULL DEFAULT 0,
      express_delivery_available INTEGER NOT NULL DEFAULT 0,
      express_delivery_fee REAL NOT NULL DEFAULT 0,
      is_published INTEGER NOT NULL DEFAULT 1,
      is_available INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS product_options (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      option_key TEXT NOT NULL,
      option_label TEXT NOT NULL,
      option_type TEXT NOT NULL DEFAULT 'select',
      is_required INTEGER NOT NULL DEFAULT 1,
      choices_json TEXT NOT NULL DEFAULT '[]',
      default_value TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS portfolio_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      client_label TEXT NOT NULL DEFAULT '',
      service_id INTEGER REFERENCES services(id) ON DELETE SET NULL,
      description TEXT NOT NULL DEFAULT '',
      image_url TEXT,
      is_placeholder INTEGER NOT NULL DEFAULT 0,
      is_published INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      company_or_pen_name TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS customer_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT NOT NULL UNIQUE,
      order_type TEXT NOT NULL,
      customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
      customer_name TEXT NOT NULL,
      customer_email TEXT NOT NULL,
      customer_phone TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'New',
      payment_status TEXT NOT NULL DEFAULT 'Payment Not Configured',
      pricing_status TEXT NOT NULL DEFAULT 'Calculated',
      subtotal REAL NOT NULL DEFAULT 0,
      addons_total REAL NOT NULL DEFAULT 0,
      quantity_charge REAL NOT NULL DEFAULT 0,
      express_fee REAL NOT NULL DEFAULT 0,
      discount_amount REAL NOT NULL DEFAULT 0,
      tax_amount REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'USD',
      admin_notes TEXT NOT NULL DEFAULT '',
      delivery_preference TEXT NOT NULL DEFAULT 'Standard',
      instructions TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      item_type TEXT NOT NULL,
      ref_id INTEGER,
      item_name TEXT NOT NULL,
      package_name TEXT,
      quantity INTEGER NOT NULL DEFAULT 1,
      unit_price REAL NOT NULL DEFAULT 0,
      customizations_json TEXT NOT NULL DEFAULT '{}',
      price_breakdown_json TEXT NOT NULL DEFAULT '{}'
    );

    CREATE TABLE IF NOT EXISTS order_status_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      previous_status TEXT,
      new_status TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      changed_by TEXT NOT NULL DEFAULT 'System',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS quotations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
      quoted_amount REAL NOT NULL,
      currency TEXT NOT NULL DEFAULT 'USD',
      breakdown_json TEXT NOT NULL DEFAULT '{}',
      valid_until TEXT,
      notes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Draft',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS uploaded_files (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER REFERENCES orders(id) ON DELETE CASCADE,
      uploader_role TEXT NOT NULL,
      file_purpose TEXT NOT NULL,
      original_name TEXT NOT NULL,
      stored_name TEXT NOT NULL UNIQUE,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      is_public INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS discounts_offers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      discount_type TEXT NOT NULL DEFAULT 'percent',
      discount_value REAL NOT NULL,
      min_order_amount REAL NOT NULL DEFAULT 0,
      start_at TEXT,
      end_at TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      applies_to TEXT NOT NULL DEFAULT 'all',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS site_settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS admin_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL DEFAULT 'Studio Administrator',
      role TEXT NOT NULL DEFAULT 'admin',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      last_login_at TEXT
    );

    CREATE TABLE IF NOT EXISTS otp_verifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL,
      otp_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      max_attempts INTEGER NOT NULL DEFAULT 5,
      used_at TEXT,
      invalidated_at TEXT,
      ip_address TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS admin_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      admin_id INTEGER NOT NULL REFERENCES admin_accounts(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      ip_address TEXT NOT NULL DEFAULT '',
      user_agent TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS email_delivery_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      recipient_email TEXT NOT NULL,
      subject TEXT NOT NULL,
      purpose TEXT NOT NULL,
      provider TEXT NOT NULL,
      status TEXT NOT NULL,
      provider_message_id TEXT,
      error_message TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders(customer_id);
    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
    CREATE INDEX IF NOT EXISTS idx_otp_email ON otp_verifications(email, created_at);
    CREATE INDEX IF NOT EXISTS idx_files_order ON uploaded_files(order_id);
  `);

  syncAdminFromEnv();
  seedInitialCatalogIfEmpty();
  runUpgradeMigrations(db);
}

export function getConfiguredEnvAdminEmails(): string[] {
  return parseEnvAdminEmails(process.env.ADMIN_EMAIL);
}

export function syncAdminFromEnv(): void {
  const envAdminEmails = getConfiguredEnvAdminEmails();
  if (envAdminEmails.length === 0) {
    return;
  }

  db.transaction(() => {
    const cols = db.prepare(`PRAGMA table_info(admin_accounts)`).all() as Array<{ name: string }>;
    const hasPasswordHashCol = cols.some((c) => c.name === 'password_hash');
    const envAdminPassword = cleanEnvValue(process.env.ADMIN_PASSWORD);

    for (let i = 0; i < envAdminEmails.length; i++) {
      const envAdminEmail = envAdminEmails[i];
      const existing = db
        .prepare('SELECT id, role, is_active FROM admin_accounts WHERE LOWER(email) = ?')
        .get(envAdminEmail) as { id: number; role: string; is_active: number } | undefined;

      if (!existing) {
        db.prepare(
          `INSERT INTO admin_accounts (email, full_name, role, is_active) VALUES (?, ?, 'super_admin', 1)`
        ).run(envAdminEmail, i === 0 ? 'Primary Studio Admin' : 'Authorized Studio Admin');
      } else if (existing.is_active !== 1 || existing.role !== 'super_admin') {
        db.prepare(`UPDATE admin_accounts SET is_active = 1, role = 'super_admin' WHERE id = ?`).run(
          existing.id
        );
      }

      if (envAdminPassword && hasPasswordHashCol) {
        const row = db
          .prepare('SELECT id, password_hash FROM admin_accounts WHERE LOWER(email) = ?')
          .get(envAdminEmail) as { id: number; password_hash: string } | undefined;
        if (row && !row.password_hash) {
          const salt = crypto.randomBytes(16).toString('hex');
          const derived = crypto.scryptSync(envAdminPassword, salt, 64).toString('hex');
          db.prepare(
            `UPDATE admin_accounts SET password_hash = ?, password_updated_at = datetime('now') WHERE id = ?`
          ).run(`${salt}:${derived}`, row.id);
        }
      }
    }
  })();
}

function seedInitialCatalogIfEmpty(): void {
  const existingSettings = db.prepare('SELECT COUNT(*) as cnt FROM site_settings').get() as {
    cnt: number;
  };
  if (existingSettings.cnt === 0) {
    const defaultContent = {
      studioName: 'Gurucraftpro',
      parentBrand: 'BookCraft Studio',
      logoUrl: '/assets/aistudio/Selected_photo_260393ef.jfif',
      faviconUrl: '/assets/aistudio/Selected_photo_260393ef.jfif',
      heroEyebrow: 'Gurucraftpro · Creative Design Studio',
      heroHeadline: 'Bespoke book design, author identity, and custom editions built to endure.',
      heroSubheadline:
        'From editorial cover architecture and press-ready full wraps to custom-made notebooks, stationery suites, and launch kits—crafted with live specifications and tracked production.',
      studioAbout:
        'Gurucraftpro operates BookCraft Studio as an editorial design and custom production house serving independent authors, publishing imprints, and creative brands.',
      contactEmail: process.env.EMAIL_FROM || 'studio@gurucraftpro.com',
      contactPhone: '+1 (555) 014-8820',
      studioLocation: 'Editorial & Print Production Desk',
      footerNote: 'Gurucraftpro · Creative Publishing & Design Enterprise',
    };
    const defaultSeo = {
      siteTitle: 'Gurucraftpro — Creative Design & Custom Studio',
      metaDescription:
        'Professional book cover design, author branding kits, book marketing visuals, and custom-made stationery products by Gurucraftpro.',
      keywords:
        'book cover design, paperback full cover, hardcover design, author branding kit, custom notebooks, book launch poster, Gurucraftpro, BookCraft Studio',
      ogTitle: 'Gurucraftpro',
      ogDescription:
        'Editorial book cover architecture, author branding, and custom-made print products with transparent pricing and tracked studio delivery.',
    };
    db.prepare(`INSERT INTO site_settings (key, value_json) VALUES (?, ?)`).run(
      'site_content',
      JSON.stringify(defaultContent)
    );
    db.prepare(`INSERT INTO site_settings (key, value_json) VALUES (?, ?)`).run(
      'seo',
      JSON.stringify(defaultSeo)
    );
  }

  const catCount = db.prepare('SELECT COUNT(*) as cnt FROM service_categories').get() as {
    cnt: number;
  };
  if (catCount.cnt > 0) {
    return;
  }

  const insertCat = db.prepare(
    `INSERT INTO service_categories (name, slug, description, display_order, is_active) VALUES (?, ?, ?, ?, 1)`
  );

  const cBookCover = Number(
    insertCat.run(
      'Book Cover Design',
      'book-cover-design',
      'Editorial front covers, full print wraps, hardcover dust jackets, and multi-volume series design.',
      1
    ).lastInsertRowid
  );
  const cAuthorBrand = Number(
    insertCat.run(
      'Author Branding',
      'author-branding',
      'Cohesive author monograms, letterpress business cards, press profiles, and complete identity kits.',
      2
    ).lastInsertRowid
  );
  const cBookMkt = Number(
    insertCat.run(
      'Book Marketing Design',
      'book-marketing-design',
      'Launch posters, social campaign creatives, 3D book mockups, and cohesive promotional toolkits.',
      3
    ).lastInsertRowid
  );
  const cGraphic = Number(
    insertCat.run(
      'Graphic Design Services',
      'graphic-design-services',
      'Commercial print collateral, social visuals, certificates, invitations, brochures, and promotional banners.',
      4
    ).lastInsertRowid
  );

  const insertService = db.prepare(`
    INSERT INTO services (
      category_id, name, slug, short_description, full_description,
      pricing_mode, base_price, min_quantity, unit_label, currency,
      delivery_days_min, delivery_days_max, revision_policy,
      deliverables_json, addons_json, quantity_tiers_json,
      express_delivery_available, express_delivery_fee, tax_rate,
      discount_percent, promo_label, preview_image, is_published, is_available
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'USD', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1)
  `);

  const insertPkg = db.prepare(`
    INSERT INTO pricing_packages (
      service_id, name, description, price, delivery_days, revisions_count, features_json, is_popular, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  // A. Book Cover Design
  const sEbook = Number(
    insertService.run(
      cBookCover,
      'Ebook Cover',
      'ebook-cover',
      'High-impact digital front cover calibrated for Kindle, Apple Books, and Kobo thumbnails.',
      'Crafted with genre-authentic typography, balanced visual hierarchy, and crisp legibility down to 120px store thumbnails. Includes licensed commercial imagery integration and bespoke title treatment.',
      'fixed',
      180,
      1,
      'cover',
      4,
      6,
      'Up to 3 structured revision rounds before final master export.',
      JSON.stringify([
        'High-resolution RGB JPEG & PNG (1600x2560px)',
        'Thumbnail legibility proof',
        'Commercial font & asset licensing audit',
      ]),
      JSON.stringify([
        { id: 'source-psd', name: 'Layered Source File (PSD/AI)', price: 45 },
        { id: '3d-promo', name: '3D Tablet & Paperback Reveal Mockup', price: 35 },
        { id: 'alt-color', name: 'Alternate Colorway Variant', price: 30 },
      ]),
      '[]',
      1,
      60,
      0,
      0,
      null,
      '/src/assets/images/cover_scifi_series_1795839506368.jpg'
    ).lastInsertRowid
  );

  insertService.run(
    cBookCover,
    'Paperback Front Cover',
    'paperback-front-cover',
    'Print-ready front cover plate prepared at 300 DPI CMYK with bleed margins.',
    'Designed specifically for print contrast and tactile paper finishes, whether matte or velvet soft-touch laminate.',
    'starting_from',
    220,
    1,
    'cover',
    5,
    7,
    '3 revision rounds included during concept refinement.',
    JSON.stringify(['300 DPI CMYK Print PDF', 'RGB Digital Front Cover', 'Bleed & Trim Guide']),
    JSON.stringify([
      { id: 'source-file', name: 'Editable Source Archive', price: 50 },
      { id: 'spine-back', name: 'Upgrade to Full Wrap Later Credit', price: 40 },
    ]),
    '[]',
    1,
    65,
    0,
    0,
    null,
    '/src/assets/images/cover_scifi_series_1795839506368.jpg'
  );

  const sPaperbackFull = Number(
    insertService.run(
      cBookCover,
      'Paperback Full Cover',
      'paperback-full-cover',
      'Complete front, calibrated spine, and back cover wrap formatted for KDP, IngramSpark, and offset printers.',
      'Precision-calculated spine width based on your exact page count and paper stock, paired with back-cover blurb typography, ISBN barcode placement, and press-ready CMYK PDF/X-1a export.',
      'package',
      290,
      1,
      'cover wrap',
      5,
      10,
      'Up to 4 revision rounds on typography, spine alignment, and back copy layout.',
      JSON.stringify([
        'Press-ready CMYK Full Wrap PDF (KDP & IngramSpark specs)',
        'Matching Ebook Front Cover',
        'ISBN Barcode Placement & Spine Calibration',
      ]),
      JSON.stringify([
        { id: 'source-files', name: 'Layered Source Files (INDD/PSD)', price: 65 },
        { id: 'additional-trim', name: 'Extra Trim Size Adaptation', price: 55 },
        { id: '3d-bundle', name: '3D Launch Mockup Trio', price: 40 },
      ]),
      '[]',
      1,
      85,
      0,
      10,
      'Launch Season 10% Studio Privilege',
      '/src/assets/images/service_book_mockup_1795839508679.jpg'
    ).lastInsertRowid
  );
  insertPkg.run(
    sPaperbackFull,
    'Essential Print',
    'Single concept direction with complete print wrap and ebook adaptation.',
    290,
    7,
    2,
    JSON.stringify(['1 Primary Concept Direction', 'Full Print Wrap PDF + Ebook JPG', '2 Revision Rounds']),
    0,
    1
  );
  insertPkg.run(
    sPaperbackFull,
    'Studio Print',
    'Two distinct typographic and visual concepts with layered source archive.',
    420,
    6,
    4,
    JSON.stringify([
      '2 Concept Directions',
      'KDP + IngramSpark Formatted PDFs',
      '3D Paperback Mockup',
      '4 Revision Rounds',
    ]),
    1,
    2
  );
  insertPkg.run(
    sPaperbackFull,
    'Signature Edition',
    'Bespoke art direction, custom foil-stamp prep, source files, and launch social kit.',
    640,
    10,
    6,
    JSON.stringify([
      '3 Concept Directions',
      'Foil / Spot-UV Mask Separations',
      'Full Layered Source Files',
      'Launch Social Media Banner Set',
    ]),
    0,
    3
  );

  const sHardcover = Number(
    insertService.run(
      cBookCover,
      'Hardcover Cover',
      'hardcover-cover',
      'Case-laminate or dust-jacket hardcover edition engineered with flaps, endpaper guidance, and foil plates.',
      'Tailored for collector editions and flagship literary releases, covering either printed casewrap boards or full dust jacket with front/back inner flaps and cloth-spine foil stamping guides.',
      'package',
      380,
      1,
      'hardcover edition',
      7,
      12,
      '4 revision rounds including flap copy and spine balance proofing.',
      JSON.stringify([
        'Dust Jacket or Casewrap Print PDF',
        'Foil Stamping Vector Plate (if applicable)',
        'Matching Ebook Cover',
      ]),
      JSON.stringify([
        { id: 'foil-plate', name: 'Custom Metallic Foil Vector Die Plate', price: 75 },
        { id: 'cloth-case-combo', name: 'Both Dust Jacket & Cloth Board Layout', price: 110 },
      ]),
      '[]',
      1,
      95,
      0,
      0,
      null,
      '/src/assets/images/cover_literary_fiction_1795839505363.jpg'
    ).lastInsertRowid
  );
  insertPkg.run(
    sHardcover,
    'Casewrap Hardcover',
    'Printed hardcover board wrap ready for POD or offset press.',
    380,
    8,
    3,
    JSON.stringify(['Casewrap Print PDF', 'Ebook Cover Included', '3 Revisions']),
    0,
    1
  );
  insertPkg.run(
    sHardcover,
    'Dust Jacket Collector',
    'Full dust jacket with inner flaps plus foil-ready spine and front emblem.',
    540,
    10,
    5,
    JSON.stringify(['Dust Jacket + Flaps PDF', 'Foil Stamping Vector Guide', '3D Hardcover Mockup', '5 Revisions']),
    1,
    2
  );

  insertService.run(
    cBookCover,
    'Illustrated Book Cover',
    'illustrated-book-cover',
    'Original hand-crafted cover illustration commissioned to your manuscript scenes and worldbuilding.',
    'Because bespoke illustration complexity varies by character count, architectural detail, and print specifications, pricing is scoped individually after reviewing your brief.',
    'quote_only',
    null,
    1,
    'commission',
    14,
    21,
    'Includes sketch approval, color study approval, and final paint refinement.',
    JSON.stringify(['Custom Illustration Artwork', 'Full Wrap Typography', 'Commercial Print Rights']),
    '[]',
    '[]',
    0,
    0,
    0,
    0,
    null,
    '/src/assets/images/cover_literary_fiction_1795839505363.jpg'
  );

  insertService.run(
    cBookCover,
    'Book Series Cover',
    'book-series-cover',
    'Unified typographic grid and visual architecture across 2 to 10+ volumes.',
    'Designed as an expandable series system so every future sequel locks into a recognizable shelf identity. Request a tailored multi-book quotation.',
    'quote_only',
    null,
    2,
    'books',
    10,
    18,
    'Series style-guide lock before producing subsequent volumes.',
    JSON.stringify(['Series Typography System', 'Matching Spine Alignment Across Volumes', 'Ebook & Print Wraps']),
    '[]',
    '[]',
    0,
    0,
    0,
    0,
    null,
    '/src/assets/images/hero_bookcraft_studio_1795839505877.jpg'
  );

  insertService.run(
    cBookCover,
    'Book Cover Redesign',
    'book-cover-redesign',
    'Modern typographic and visual overhaul for backlist titles seeking stronger market conversion.',
    'Retains reader recognition while upgrading typography, composition, and print specs for current retail standards.',
    'starting_from',
    210,
    1,
    'redesign',
    5,
    8,
    '3 revision rounds with side-by-side thumbnail comparison.',
    JSON.stringify(['Updated Ebook & Print Files', 'Genre Positioning Audit']),
    JSON.stringify([{ id: 'blurbs-refresh', name: 'Back Cover Copy & Layout Refresh', price: 45 }]),
    '[]',
    1,
    60,
    0,
    0,
    null,
    '/src/assets/images/service_book_mockup_1795839508679.jpg'
  );

  // B. Author Branding
  insertService.run(
    cAuthorBrand,
    'Author Logo',
    'author-logo',
    'Distinctive author wordmark and monogram seal for book spines, websites, and stamps.',
    'Delivered in clean vector formats suited for blind debossing, foil stamping, social avatars, and title pages.',
    'fixed',
    160,
    1,
    'logo suite',
    4,
    6,
    'Up to 3 concept refinements.',
    JSON.stringify(['SVG, EPS, PDF & Transparent PNG', 'Monogram Seal & Wordmark Lockups', 'Brand Color Palette']),
    JSON.stringify([{ id: 'wax-seal-art', name: 'Engraved Wax Seal Vector Artwork', price: 35 }]),
    '[]',
    1,
    50,
    0,
    0,
    null,
    '/src/assets/images/product_author_branding_kit_1795839506653.jpg'
  );

  insertService.run(
    cAuthorBrand,
    'Author Business Card',
    'author-business-card',
    'Double-sided print-ready author card featuring QR book link and foil/letterpress specs.',
    'Engineered with crisp 3.5x2 inch or 85x55mm bleed margins ready for fine cotton stock printing.',
    'fixed',
    95,
    1,
    'design',
    3,
    4,
    '2 revision rounds.',
    JSON.stringify(['Front & Back CMYK Print PDF', 'QR Code Vector Generation']),
    '[]',
    '[]',
    1,
    30,
    0,
    0,
    null,
    '/src/assets/images/product_author_branding_kit_1795839506653.jpg'
  );

  insertService.run(
    cAuthorBrand,
    'Author Profile Design',
    'author-profile-design',
    'Cohesive media kit, press bio sheet, and social banner system for author outreach.',
    'Pricing is finalized based on page count and media kit format.',
    'unconfigured',
    null,
    1,
    'profile kit',
    5,
    7,
    '2 revision rounds.',
    JSON.stringify(['Interactive PDF Media Kit', 'Social Header Set']),
    '[]',
    '[]',
    0,
    0,
    0,
    0,
    null,
    '/src/assets/images/product_author_branding_kit_1795839506653.jpg'
  );

  insertService.run(
    cAuthorBrand,
    'Author Branding Kit',
    'author-branding-kit',
    'Complete identity system: monogram, color & type guide, business card, bookmark, and social kit.',
    'Everything an author needs for book signings, newsletter headers, press appearances, and cohesive release branding.',
    'fixed',
    390,
    1,
    'complete kit',
    7,
    10,
    '4 structured revision milestones.',
    JSON.stringify([
      'Primary Monogram & Wordmark (Vector + PNG)',
      'Double-Sided Author Card & Bookmark Print PDFs',
      'Typography & Color Specification Sheet',
      'Social Profile & Banner Suite',
    ]),
    JSON.stringify([
      { id: 'media-one-sheet', name: 'Press & Bookstore One-Sheet PDF', price: 65 },
      { id: 'signing-poster', name: 'Event Signing Tabletop Poster', price: 45 },
    ]),
    '[]',
    1,
    90,
    0,
    0,
    null,
    '/src/assets/images/product_author_branding_kit_1795839506653.jpg'
  );

  // C. Book Marketing Design
  insertService.run(
    cBookMkt,
    'Book Launch Poster',
    'book-launch-poster',
    'Print and digital event poster for launch readings, bookstore signings, and literary festivals.',
    'Prepared in A3/18x24 print PDF and high-res digital share formats.',
    'fixed',
    110,
    1,
    'poster',
    3,
    5,
    '2 revision rounds.',
    JSON.stringify(['Print-Ready Poster PDF', 'Instagram & Eventbrite Export']),
    JSON.stringify([{ id: 'size-variant', name: 'Additional Poster Dimension', price: 25 }]),
    '[]',
    1,
    35,
    0,
    0,
    null,
    '/src/assets/images/service_book_mockup_1795839508679.jpg'
  );

  insertService.run(
    cBookMkt,
    'WhatsApp Book Promotion Poster',
    'whatsapp-book-promotion-poster',
    'Vertical mobile-first promotional flyer optimized for WhatsApp Status and direct reader shares.',
    'Crisp 1080x1920px portrait design highlighting release date, synopsis hook, and ordering link.',
    'fixed',
    65,
    1,
    'creative',
    2,
    3,
    '2 revision rounds.',
    JSON.stringify(['1080x1920px Vertical PNG/JPEG', 'Compressed Fast-Share Copy']),
    '[]',
    '[]',
    1,
    25,
    0,
    0,
    null,
    '/src/assets/images/service_book_mockup_1795839508679.jpg'
  );

  insertService.run(
    cBookMkt,
    'Instagram Promotion Post',
    'instagram-promotion-post',
    'Editorial feed or carousel graphic tailored for cover reveals, quote cards, and launch countdowns.',
    'Quantity-tiered pricing scales automatically for multi-slide carousels or launch batches.',
    'quantity',
    45,
    1,
    'post',
    2,
    4,
    '2 revision rounds per batch.',
    JSON.stringify(['1080x1350px Portrait Feed Assets', 'Editable Typography Alignment']),
    '[]',
    JSON.stringify([
      { minQty: 1, maxQty: 2, unitPrice: 45 },
      { minQty: 3, maxQty: 5, unitPrice: 38 },
      { minQty: 6, maxQty: null, unitPrice: 32 },
    ]),
    1,
    30,
    0,
    0,
    null,
    '/src/assets/images/cover_literary_fiction_1795839505363.jpg'
  );

  insertService.run(
    cBookMkt,
    'Book Advertisement Banner',
    'book-advertisement-banner',
    'Multi-ratio ad creative set for Amazon Ads, BookBub, and newsletter sponsorships.',
    'Built with high-contrast callouts and crisp cover framing.',
    'fixed',
    85,
    1,
    'banner set',
    2,
    4,
    '2 revision rounds.',
    JSON.stringify(['3 Standard Ad Ratios', 'Web-Optimized PNG/JPEG']),
    '[]',
    '[]',
    1,
    30,
    0,
    0,
    null,
    '/src/assets/images/service_book_mockup_1795839508679.jpg'
  );

  insertService.run(
    cBookMkt,
    '3D Book Mockup',
    '3d-book-mockup',
    'Photorealistic 3D studio renders of your hardcover, paperback, and e-reader editions.',
    'Order single scenes or volume packs with tiered per-render savings.',
    'quantity',
    35,
    1,
    'mockup scene',
    2,
    3,
    '1 lighting/angle adjustment round.',
    JSON.stringify(['4000px High-Res PNG & Transparent Cutout', 'Hardcover, Paperback or Tablet Angles']),
    '[]',
    JSON.stringify([
      { minQty: 1, maxQty: 2, unitPrice: 35 },
      { minQty: 3, maxQty: 5, unitPrice: 28 },
      { minQty: 6, maxQty: null, unitPrice: 22 },
    ]),
    1,
    25,
    0,
    0,
    null,
    '/src/assets/images/service_book_mockup_1795839508679.jpg'
  );

  const sLaunchKit = Number(
    insertService.run(
      cBookMkt,
      'Book Launch Creative Kit',
      'book-launch-creative-kit',
      'All-in-one promotional suite combining 3D mockups, social reveal posts, banners, and launch poster.',
      'Designed from your finished cover so every pre-order, release day, and review graphic speaks in one cohesive voice.',
      'package',
      240,
      1,
      'launch kit',
      4,
      6,
      '3 revision rounds across the kit.',
      JSON.stringify([
        '3D Hardcover & Ebook Mockups',
        'Cover Reveal & Release Day Graphics',
        'Amazon / Newsletter Banner Set',
      ]),
      JSON.stringify([{ id: 'bookmark-card', name: 'Matching Printable Bookmark Design', price: 40 }]),
      '[]',
      1,
      65,
      0,
      0,
      null,
      '/src/assets/images/service_book_mockup_1795839508679.jpg'
    ).lastInsertRowid
  );
  insertPkg.run(
    sLaunchKit,
    'Essential Launch',
    '3D mockup pair, release day post, and 2 quote graphics.',
    240,
    4,
    2,
    JSON.stringify(['2 3D Mockup Renders', 'Release Day & Pre-Order Posts', '2 Reader Quote Cards']),
    0,
    1
  );
  insertPkg.run(
    sLaunchKit,
    'Full Campaign Suite',
    'Comprehensive 12-asset launch pack spanning Instagram, WhatsApp, email, and print.',
    390,
    6,
    3,
    JSON.stringify([
      '4 3D Studio Mockups',
      '6 Social & Story Creatives',
      'Print Launch Poster + Ad Banners',
    ]),
    1,
    2
  );

  // D. Graphic Design Services
  const graphicSeed: Array<[string, string, string, string, number | null]> = [
    [
      'Social Media Posts',
      'social-media-posts',
      'Cohesive branded social graphics with volume pricing per post.',
      'quantity',
      40,
    ],
    [
      'Promotional Banners',
      'promotional-banners',
      'Web headers, event roll-up banners, and storefront display graphics.',
      'fixed',
      90,
    ],
    [
      'Product Posters',
      'product-posters',
      'High-resolution editorial product and exhibition posters.',
      'fixed',
      110,
    ],
    [
      'Brochures',
      'brochures',
      'Bi-fold and tri-fold editorial brochures scoped by panel count and print specs.',
      'quote_only',
      null,
    ],
    [
      'Flyers',
      'flyers',
      'Single or double-sided promotional flyers ready for commercial print.',
      'fixed',
      85,
    ],
    [
      'Business Cards',
      'business-cards',
      'Bespoke typography-led business cards prepared for offset or letterpress.',
      'fixed',
      80,
    ],
    [
      'Certificates',
      'certificates',
      'Formal commemorative, academic, and award certificates with guilloché or seal accents.',
      'fixed',
      95,
    ],
    [
      'Invitation Cards',
      'invitation-cards',
      'Custom typographic event invitations for launches, galas, and private gatherings.',
      'unconfigured',
      null,
    ],
  ];

  for (const [name, slug, desc, mode, price] of graphicSeed) {
    insertService.run(
      cGraphic,
      name,
      slug,
      desc,
      `${desc} Every deliverable is prepared to press-accurate color and typography standards by BookCraft Studio.`,
      mode,
      price,
      1,
      'design',
      3,
      5,
      '2 structured revision rounds included.',
      JSON.stringify(['Print-Ready CMYK PDF', 'Web-Ready PNG/JPEG']),
      '[]',
      mode === 'quantity'
        ? JSON.stringify([
            { minQty: 1, maxQty: 4, unitPrice: 40 },
            { minQty: 5, maxQty: 9, unitPrice: 34 },
            { minQty: 10, maxQty: null, unitPrice: 28 },
          ])
        : '[]',
      mode === 'fixed' || mode === 'quantity' ? 1 : 0,
      30,
      0,
      0,
      null,
      '/src/assets/images/product_author_branding_kit_1795839506653.jpg'
    );
  }

  // Custom-Made Products Categories (all 12 from prompt)
  const insertProdCat = db.prepare(
    `INSERT INTO product_categories (name, slug, description, display_order, is_active) VALUES (?, ?, ?, ?, 1)`
  );
  const pCatCover = Number(insertProdCat.run('Custom Book Covers', 'custom-book-covers', 'Physical custom-printed jackets and collector wraps.', 1).lastInsertRowid);
  const pCatNote = Number(insertProdCat.run('Personalized Notebooks', 'personalized-notebooks', 'Linen, leatherette, and archival hardcover notebooks.', 2).lastInsertRowid);
  const pCatDiary = Number(insertProdCat.run('Custom Diaries', 'custom-diaries', 'Dated and undated monogrammed studio diaries.', 3).lastInsertRowid);
  const pCatBookm = Number(insertProdCat.run('Bookmarks', 'bookmarks', 'Brass, cotton stock, and illustrated tassel bookmarks.', 4).lastInsertRowid);
  const pCatStat = Number(insertProdCat.run('Business Stationery', 'business-stationery', 'Letterheads, envelopes, and executive cards.', 5).lastInsertRowid);
  const pCatAuth = Number(insertProdCat.run('Author Branding Kits', 'author-branding-kits', 'Boxed signing kits with cards, seals, and bookmarks.', 6).lastInsertRowid);
  const pCatPost = Number(insertProdCat.run('Book Promotion Posters', 'book-promotion-posters', 'Museum-matte printed launch and bookstore posters.', 7).lastInsertRowid);
  const pCatSoc = Number(insertProdCat.run('Social Media Design Kits', 'social-media-design-kits', 'Custom-configured campaign template bundles.', 8).lastInsertRowid);
  const pCatInv = Number(insertProdCat.run('Custom Invitations', 'custom-invitations', 'Fine cotton launch invitations with envelopes.', 9).lastInsertRowid);
  const pCatCert = Number(insertProdCat.run('Certificates', 'certificates', 'Foil-accented archival certificates on heavyweight rag.', 10).lastInsertRowid);
  const pCatPack = Number(insertProdCat.run('Product Packaging Designs', 'product-packaging-designs', 'Custom rigid book boxes and sleeve packaging.', 11).lastInsertRowid);
  const pCatOther = Number(insertProdCat.run('Custom Graphic Design Products', 'custom-graphic-design-products', 'Bespoke print and merchandise requests.', 12).lastInsertRowid);

  const insertProd = db.prepare(`
    INSERT INTO products (
      category_id, name, slug, description, image_url, pricing_mode, base_price, min_quantity, delivery_days, tax_rate, express_delivery_available, express_delivery_fee, is_published, is_available
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 1, 1)
  `);

  const insertOpt = db.prepare(`
    INSERT INTO product_options (
      product_id, option_key, option_label, option_type, is_required, choices_json, default_value, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const prodNotebook = Number(
    insertProd.run(
      pCatNote,
      'Linen Monogrammed Hardcover Notebook',
      'linen-monogrammed-notebook',
      'Archival 120gsm cream laid paper bound in European bookcloth with custom blind-debossed or metallic foil personalization.',
      '/src/assets/images/product_custom_notebook_1795839506661.jpg',
      'calculated',
      38,
      1,
      7,
      1,
      25
    ).lastInsertRowid
  );
  insertOpt.run(
    prodNotebook,
    'size',
    'Size & Dimensions',
    'select',
    1,
    JSON.stringify([
      { label: 'A5 Editorial (148 x 210 mm)', value: 'a5', priceDelta: 0 },
      { label: 'B5 Studio (176 x 250 mm)', value: 'b5', priceDelta: 8 },
      { label: 'Pocket Field (105 x 148 mm)', value: 'a6', priceDelta: -4 },
    ]),
    'a5',
    1
  );
  insertOpt.run(
    prodNotebook,
    'finish',
    'Material & Finish',
    'select',
    1,
    JSON.stringify([
      { label: 'Natural Woven Linen (Blind Deboss)', value: 'linen-deboss', priceDelta: 0 },
      { label: 'Bookcloth + Copper Foil Stamp', value: 'cloth-copper', priceDelta: 10 },
      { label: 'Matte Buckram + Gold Foil', value: 'buckram-gold', priceDelta: 12 },
    ]),
    'linen-deboss',
    2
  );
  insertOpt.run(
    prodNotebook,
    'color',
    'Binding Color',
    'color',
    1,
    JSON.stringify([
      { label: 'Oatmeal Linen', value: 'Oatmeal Linen', priceDelta: 0, swatchHex: '#D8D2C5' },
      { label: 'Midnight Indigo', value: 'Midnight Indigo', priceDelta: 0, swatchHex: '#1E293B' },
      { label: 'Forest Buckram', value: 'Forest Buckram', priceDelta: 0, swatchHex: '#1F3A2E' },
      { label: 'Charcoal Slate', value: 'Charcoal Slate', priceDelta: 0, swatchHex: '#2C2E33' },
    ]),
    'Oatmeal Linen',
    3
  );
  insertOpt.run(
    prodNotebook,
    'design_style',
    'Interior Page Style',
    'select',
    1,
    JSON.stringify([
      { label: 'Minimal Dot Grid (5mm)', value: 'dot-grid', priceDelta: 0 },
      { label: 'Classic Lined', value: 'lined', priceDelta: 0 },
      { label: 'Blank Sketch Archival', value: 'blank', priceDelta: 0 },
    ]),
    'dot-grid',
    4
  );
  insertOpt.run(
    prodNotebook,
    'personalization_text',
    'Personalization Text / Monogram',
    'text',
    0,
    '[]',
    '',
    5
  );

  const prodBookmark = Number(
    insertProd.run(
      pCatBookm,
      'Engraved Brass & Cotton Bookmark Set',
      'engraved-brass-bookmark-set',
      'Precision-etched solid brushed brass bookmark paired with heavyweight 400gsm illustrated cotton keepsakes.',
      '/src/assets/images/product_custom_notebook_1795839506661.jpg',
      'calculated',
      24,
      5,
      6,
      1,
      20
    ).lastInsertRowid
  );
  insertOpt.run(
    prodBookmark,
    'size',
    'Dimensions',
    'select',
    1,
    JSON.stringify([
      { label: 'Classic Slim (40 x 140 mm)', value: 'slim', priceDelta: 0 },
      { label: 'Wide Collector (55 x 175 mm)', value: 'wide', priceDelta: 4 },
    ]),
    'slim',
    1
  );
  insertOpt.run(
    prodBookmark,
    'finish',
    'Material / Finish',
    'select',
    1,
    JSON.stringify([
      { label: '400gsm Cotton Card + Foil', value: 'cotton-foil', priceDelta: 0 },
      { label: 'Brushed Solid Brass Engraved', value: 'solid-brass', priceDelta: 12 },
    ]),
    'cotton-foil',
    2
  );
  insertOpt.run(prodBookmark, 'personalization_text', 'Engraving / Title Text', 'text', 0, '[]', '', 3);

  const prodAuthorBox = Number(
    insertProd.run(
      pCatAuth,
      'Bespoke Author Signing & Branding Box',
      'bespoke-author-signing-box',
      'Physical boxed author suite containing 50 letterpress calling cards, 25 custom bookmarks, brass wax seal stamp, and launch invitation cards.',
      '/src/assets/images/product_author_branding_kit_1795839506653.jpg',
      'calculated',
      185,
      1,
      10,
      1,
      45
    ).lastInsertRowid
  );
  insertOpt.run(
    prodAuthorBox,
    'design_style',
    'Typography & Seal Style',
    'select',
    1,
    JSON.stringify([
      { label: 'Botanical Heritage', value: 'botanical', priceDelta: 0 },
      { label: 'Architectural Minimalist', value: 'architectural', priceDelta: 0 },
      { label: 'Custom Monogram Upload', value: 'custom', priceDelta: 25 },
    ]),
    'botanical',
    1
  );
  insertOpt.run(
    prodAuthorBox,
    'color',
    'Suite Palette',
    'color',
    1,
    JSON.stringify([
      { label: 'Midnight Navy & Gold', value: 'Midnight Navy & Gold', priceDelta: 0, swatchHex: '#1D324D' },
      { label: 'Ivory & Burnished Bronze', value: 'Ivory & Burnished Bronze', priceDelta: 0, swatchHex: '#9A5B25' },
      { label: 'Obsidian & Silver', value: 'Obsidian & Silver', priceDelta: 0, swatchHex: '#18181B' },
    ]),
    'Midnight Navy & Gold',
    2
  );
  insertOpt.run(prodAuthorBox, 'personalization_text', 'Author Name & Book Title', 'text', 1, '[]', '', 3);

  const prodDiary = Number(
    insertProd.run(
      pCatDiary,
      'Personalized Studio Hardbound Diary',
      'personalized-studio-diary',
      'Custom-dated or perpetual writer planner with ribbon markers and embossed spine.',
      '/src/assets/images/hero_bookcraft_studio_1795839505877.jpg',
      'fixed',
      46,
      1,
      8,
      1,
      25
    ).lastInsertRowid
  );
  insertOpt.run(prodDiary, 'personalization_text', 'Cover Embossing Text', 'text', 0, '[]', '', 1);

  const prodPackaging = Number(
    insertProd.run(
      pCatPack,
      'Custom Rigid Collector Book Slipcase & Packaging',
      'custom-collector-book-slipcase',
      'Tailored rigid slipcases, foil-stamped presentation sleeves, and unboxing packaging sized precisely to your book dimensions.',
      '/src/assets/images/cover_literary_fiction_1795839505363.jpg',
      'quote_only',
      null,
      10,
      14,
      0,
      0
    ).lastInsertRowid
  );
  insertOpt.run(prodPackaging, 'personalization_text', 'Book Trim Dimensions & Spine Width', 'text', 1, '[]', '', 1);

  const prodStationery = Number(
    insertProd.run(
      pCatStat,
      'Executive Letterpress Business Stationery',
      'executive-letterpress-stationery',
      'Custom cotton letterheads, matching envelopes, and heavyweight calling cards.',
      '/src/assets/images/product_author_branding_kit_1795839506653.jpg',
      'calculated',
      120,
      1,
      7,
      1,
      30
    ).lastInsertRowid
  );
  insertOpt.run(
    prodStationery,
    'size',
    'Pack Size',
    'select',
    1,
    JSON.stringify([
      { label: '50 Cards + 25 Envelopes', value: 'pack-50', priceDelta: 0 },
      { label: '100 Cards + 50 Envelopes', value: 'pack-100', priceDelta: 45 },
      { label: '250 Cards + 100 Envelopes', value: 'pack-250', priceDelta: 110 },
    ]),
    'pack-50',
    1
  );

  // Additional category products so every initial category is populated cleanly
  insertProd.run(
    pCatCover,
    'Collector Cloth Hardcover Dust Jacket Print',
    'collector-dust-jacket-print',
    'Custom-printed archival matte dust jacket sized to your existing hardcover edition.',
    '/src/assets/images/cover_literary_fiction_1795839505363.jpg',
    'quote_only',
    null,
    1,
    10,
    0,
    0
  );
  insertProd.run(
    pCatPost,
    'Archival Book Launch Signing Poster (Print)',
    'archival-launch-signing-poster',
    '240gsm museum-grade matte cotton poster printed with your cover and event details.',
    '/src/assets/images/service_book_mockup_1795839508679.jpg',
    'fixed',
    42,
    1,
    5,
    1,
    20
  );
  insertProd.run(
    pCatSoc,
    'Bespoke Book Campaign Social Pack',
    'bespoke-book-campaign-social-pack',
    'Tailored set of custom-designed promotional templates calibrated to your genre palette.',
    '/src/assets/images/cover_scifi_series_1795839506368.jpg',
    'fixed',
    95,
    1,
    4,
    1,
    25
  );
  insertProd.run(
    pCatInv,
    'Foil-Accented Book Launch Invitations',
    'foil-launch-invitations',
    'Custom printed 350gsm invitations with matching lined envelopes.',
    '/src/assets/images/product_author_branding_kit_1795839506653.jpg',
    'quote_only',
    null,
    20,
    7,
    0,
    0
  );
  insertProd.run(
    pCatCert,
    'Embossed Commemorative Certificates',
    'embossed-commemorative-certificates',
    'Custom award and fellowship certificates printed on archival cream rag stock.',
    '/src/assets/images/hero_bookcraft_studio_1795839505877.jpg',
    'unconfigured',
    null,
    10,
    7,
    0,
    0
  );
  insertProd.run(
    pCatOther,
    'Bespoke Graphic & Print Commission',
    'bespoke-graphic-print-commission',
    'Custom-engineered graphic design or specialty print item built to your exact dimensions.',
    '/src/assets/images/hero_bookcraft_studio_1795839505877.jpg',
    'quote_only',
    null,
    1,
    10,
    0,
    0
  );

  // Portfolio Items (strictly studio specimens using real generated studio photography, zero fake customer reviews)
  const insertPortfolio = db.prepare(`
    INSERT INTO portfolio_items (title, category, client_label, service_id, description, image_url, is_placeholder, is_published)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertPortfolio.run(
    'The Midnight Threads — Cloth Hardcover & Copper Foil',
    'Book Cover Design',
    'Studio Specimen · Literary Fiction',
    sHardcover,
    'Deep indigo woven bookcloth casewrap with custom botanical foil-stamp geometry and classic serif spine hierarchy.',
    '/src/assets/images/cover_literary_fiction_1795839505363.jpg',
    0,
    1
  );
  insertPortfolio.run(
    'The Silent Horizon — Speculative Paperback Wrap',
    'Book Cover Design',
    'Studio Specimen · Speculative Fiction',
    sPaperbackFull,
    'Matte-laminated 6x9 trade paperback featuring atmospheric horizon art, bronze sans typography, and calibrated spine.',
    '/src/assets/images/cover_scifi_series_1795839506368.jpg',
    0,
    1
  );
  insertPortfolio.run(
    'Eleanor Vance — Author Branding & Stationery Suite',
    'Author Branding',
    'Studio Specimen · Author Identity',
    null,
    'Cohesive monogram seal, cotton letterpress business cards, illustrated botanical bookmarks, and launch invitation suite.',
    '/src/assets/images/product_author_branding_kit_1795839506653.jpg',
    0,
    1
  );
  insertPortfolio.run(
    'Urban Rhythms — Multi-Edition 3D Launch Display',
    'Book Marketing Design',
    'Studio Specimen · Launch Visuals',
    sLaunchKit,
    'Synchronized 3D hardcover, paperback, and e-reader launch render set for cross-platform pre-order campaigns.',
    '/src/assets/images/service_book_mockup_1795839508679.jpg',
    0,
    1
  );
  insertPortfolio.run(
    'Archival Linen Notebook & Etched Brass Bookmark',
    'Custom-Made Products',
    'Studio Specimen · Bespoke Stationery',
    null,
    'Blind-debossed European linen journal paired with solid brushed brass keepsake bookmark.',
    '/src/assets/images/product_custom_notebook_1795839506661.jpg',
    0,
    1
  );
  insertPortfolio.run(
    'BookCraft Editorial Archive & Foil Spine Library',
    'Book Cover Design',
    'Studio Specimen · Print Craft',
    sHardcover,
    'Reference library of foil-stamped linen bindings, 120gsm–250gsm cotton swatches, and archival spine tooling.',
    '/src/assets/images/hero_bookcraft_studio_1795839505877.jpg',
    0,
    1
  );

  // Sample active seasonal promo offer
  db.prepare(`
    INSERT INTO discounts_offers (code, title, description, discount_type, discount_value, min_order_amount, is_active, applies_to)
    VALUES (?, ?, ?, ?, ?, ?, 1, 'all')
  `).run(
    'CRAFT10',
    'Author Launch Privilege (10% Off)',
    '10% off qualifying orders of $150 or more across book cover design and custom stationery.',
    'percent',
    10,
    150
  );
}
