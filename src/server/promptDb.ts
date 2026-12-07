import type Database from 'better-sqlite3';

export function initPromptTablesAndSeed(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS ai_platforms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      tagline TEXT NOT NULL DEFAULT '',
      accent_color TEXT NOT NULL DEFAULT '#C6A46A',
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS prompt_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS ai_prompts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      short_description TEXT NOT NULL DEFAULT '',
      full_prompt TEXT NOT NULL,
      platform_id INTEGER NOT NULL REFERENCES ai_platforms(id) ON DELETE RESTRICT,
      category_id INTEGER NOT NULL REFERENCES prompt_categories(id) ON DELETE RESTRICT,
      tags_json TEXT NOT NULL DEFAULT '[]',
      preview_image TEXT,
      result_images_json TEXT NOT NULL DEFAULT '[]',
      is_free INTEGER NOT NULL DEFAULT 0,
      price REAL NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'INR',
      difficulty TEXT NOT NULL DEFAULT 'Intermediate',
      purpose TEXT NOT NULL DEFAULT '',
      expected_output TEXT NOT NULL DEFAULT '',
      dna_settings_json TEXT NOT NULL DEFAULT '{}',
      version TEXT NOT NULL DEFAULT 'v1.0',
      update_notes TEXT NOT NULL DEFAULT '',
      rating_avg REAL NOT NULL DEFAULT 4.9,
      rating_count INTEGER NOT NULL DEFAULT 0,
      sales_count INTEGER NOT NULL DEFAULT 0,
      copy_count INTEGER NOT NULL DEFAULT 0,
      is_featured INTEGER NOT NULL DEFAULT 0,
      is_prompt_of_day INTEGER NOT NULL DEFAULT 0,
      is_published INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS prompt_combos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      price REAL NOT NULL DEFAULT 99,
      original_price REAL NOT NULL DEFAULT 299,
      currency TEXT NOT NULL DEFAULT 'INR',
      preview_image TEXT,
      badge_label TEXT NOT NULL DEFAULT '₹99 Combo Deal',
      is_published INTEGER NOT NULL DEFAULT 1,
      is_featured INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS prompt_combo_items (
      combo_id INTEGER NOT NULL REFERENCES prompt_combos(id) ON DELETE CASCADE,
      prompt_id INTEGER NOT NULL REFERENCES ai_prompts(id) ON DELETE CASCADE,
      sort_order INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (combo_id, prompt_id)
    );

    CREATE TABLE IF NOT EXISTS prompt_collections (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      cover_image TEXT,
      is_published INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS prompt_collection_items (
      collection_id INTEGER NOT NULL REFERENCES prompt_collections(id) ON DELETE CASCADE,
      prompt_id INTEGER NOT NULL REFERENCES ai_prompts(id) ON DELETE CASCADE,
      sort_order INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (collection_id, prompt_id)
    );

    CREATE TABLE IF NOT EXISTS prompt_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT NOT NULL UNIQUE,
      receipt_number TEXT NOT NULL UNIQUE,
      customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      customer_name TEXT NOT NULL,
      customer_email TEXT NOT NULL,
      subtotal REAL NOT NULL,
      discount_amount REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL,
      currency TEXT NOT NULL DEFAULT 'INR',
      coupon_code TEXT,
      payment_status TEXT NOT NULL DEFAULT 'Pending',
      razorpay_order_id TEXT UNIQUE,
      razorpay_payment_id TEXT UNIQUE,
      razorpay_signature TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS prompt_order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES prompt_orders(id) ON DELETE CASCADE,
      item_type TEXT NOT NULL,
      ref_id INTEGER NOT NULL,
      item_title TEXT NOT NULL,
      unit_price REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS prompt_library (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      prompt_id INTEGER NOT NULL REFERENCES ai_prompts(id) ON DELETE CASCADE,
      source_type TEXT NOT NULL DEFAULT 'purchase',
      source_order_id INTEGER REFERENCES prompt_orders(id) ON DELETE SET NULL,
      unlocked_version TEXT NOT NULL DEFAULT 'v1.0',
      unlocked_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(customer_id, prompt_id)
    );

    CREATE TABLE IF NOT EXISTS prompt_wishlists (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      prompt_id INTEGER NOT NULL REFERENCES ai_prompts(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(customer_id, prompt_id)
    );

    CREATE TABLE IF NOT EXISTS prompt_reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      prompt_id INTEGER NOT NULL REFERENCES ai_prompts(id) ON DELETE CASCADE,
      customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      customer_name TEXT NOT NULL,
      rating INTEGER NOT NULL,
      comment TEXT NOT NULL DEFAULT '',
      is_approved INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS prompt_notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      prompt_id INTEGER NOT NULL REFERENCES ai_prompts(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      version_tag TEXT NOT NULL DEFAULT 'v1.0',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS prompt_coupons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      discount_type TEXT NOT NULL DEFAULT 'percent',
      discount_value REAL NOT NULL,
      min_order_amount REAL NOT NULL DEFAULT 0,
      usage_limit INTEGER,
      used_count INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      expires_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS prompt_audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_role TEXT NOT NULL,
      actor_id INTEGER,
      actor_email TEXT NOT NULL DEFAULT '',
      action TEXT NOT NULL,
      target_type TEXT NOT NULL DEFAULT '',
      target_id INTEGER,
      details_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_ai_prompts_platform ON ai_prompts(platform_id);
    CREATE INDEX IF NOT EXISTS idx_ai_prompts_category ON ai_prompts(category_id);
    CREATE INDEX IF NOT EXISTS idx_ai_prompts_published ON ai_prompts(is_published);
    CREATE INDEX IF NOT EXISTS idx_prompt_orders_customer ON prompt_orders(customer_id);
    CREATE INDEX IF NOT EXISTS idx_prompt_library_customer ON prompt_library(customer_id);
    CREATE INDEX IF NOT EXISTS idx_prompt_notif_customer ON prompt_notifications(customer_id, is_read);
  `);

  // Seed Platforms if empty
  const platCount = (db.prepare('SELECT COUNT(*) as c FROM ai_platforms').get() as { c: number }).c;
  if (platCount === 0) {
    const insPlat = db.prepare(
      `INSERT INTO ai_platforms (name, slug, tagline, accent_color, sort_order, is_active) VALUES (?, ?, ?, ?, ?, 1)`
    );
    const platforms = [
      ['ChatGPT', 'chatgpt', 'Structured reasoning, workflows & copy systems', '#10A37F', 1],
      ['Google Gemini', 'google-gemini', 'Multimodal photography direction & reasoning', '#3B82F6', 2],
      ['Claude', 'claude', 'Long-form editorial craft & precision coding', '#D97757', 3],
      ['Midjourney', 'midjourney', 'Flagship photorealistic & editorial imagery', '#6366F1', 4],
      ['Leonardo AI', 'leonardo-ai', 'Game art, product concepts & texture packs', '#A855F7', 5],
      ['Adobe Firefly', 'adobe-firefly', 'Commercial-safe studio retouching & fill', '#EF4444', 6],
      ['Sora', 'sora', 'Hyper-real cinematic video scene synthesis', '#0EA5E9', 7],
      ['Veo', 'veo', '4K architectural & storytelling motion shots', '#14B8A6', 8],
      ['Runway', 'runway', 'Gen-3 camera control & stylized transitions', '#8B5CF6', 9],
      ['DALL-E 3', 'dall-e-3', 'Precise typography & illustration scenes', '#F59E0B', 10],
    ] as const;
    for (const p of platforms) insPlat.run(...p);
  }

  // Seed Categories if empty
  const catCount = (db.prepare('SELECT COUNT(*) as c FROM prompt_categories').get() as { c: number }).c;
  if (catCount === 0) {
    const insCat = db.prepare(
      `INSERT INTO prompt_categories (name, slug, description, sort_order, is_active) VALUES (?, ?, ?, ?, 1)`
    );
    const cats = [
      ['AI Photo Editing', 'ai-photo-editing', 'Portrait retouching, studio lighting, wardrobe swaps, and color grading.', 1],
      ['AI Image Generation', 'ai-image-generation', 'Editorial photography, luxury products, book covers, and architecture.', 2],
      ['AI Video & Cinema', 'ai-video-cinema', 'Camera choreography, twilight establishing shots, and Sora/Veo motion.', 3],
      ['Social Media & Reels', 'social-media-reels', 'High-retention hooks, carousel blueprints, and viral visual concepts.', 4],
      ['Business & Marketing', 'business-marketing', 'Brand positioning, ad creatives, pitch decks, and conversion copy.', 5],
      ['Coding & Automation', 'coding-automation', 'Full-stack architecture specs, code reviews, and n8n/API agents.', 6],
      ['Writing & SEO', 'writing-seo', 'Authority articles, fiction outlining, and semantic SEO briefs.', 7],
    ] as const;
    for (const c of cats) insCat.run(...c);
  }

  // Seed Prompts if empty
  const promptCount = (db.prepare('SELECT COUNT(*) as c FROM ai_prompts').get() as { c: number }).c;
  if (promptCount === 0) {
    const getPlat = (slug: string) =>
      (db.prepare('SELECT id FROM ai_platforms WHERE slug = ?').get(slug) as { id: number }).id;
    const getCat = (slug: string) =>
      (db.prepare('SELECT id FROM prompt_categories WHERE slug = ?').get(slug) as { id: number }).id;

    const insPrompt = db.prepare(`
      INSERT INTO ai_prompts (
        title, slug, short_description, full_prompt, platform_id, category_id,
        tags_json, preview_image, result_images_json, is_free, price, currency,
        difficulty, purpose, expected_output, dna_settings_json, version, update_notes,
        rating_avg, rating_count, sales_count, copy_count, is_featured, is_prompt_of_day, is_published
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'INR', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);

    const p1 = Number(
      insPrompt.run(
        'Neon Cyberpunk Studio Portrait Director',
        'neon-cyberpunk-studio-portrait-director',
        'Ultra-crisp 85mm editorial portrait balancing electric teal rim lighting against warm peach studio highlights.',
        'Editorial fashion portrait of [SUBJECT DESCRIPTION], shot on Hasselblad H6D-100c with 85mm f/1.4 prime lens. Dual-tone studio lighting: crisp electric cyan key light from camera left and soft warm peach rim highlight from camera right against deep midnight navy backdrop (#080B18). Natural skin pores, subtle film grain, razor-sharp iris catchlights, minimalist haute-couture styling, zero plastic airbrushing --ar 3:4 --style raw --stylize 180 --v 6.1',
        getPlat('midjourney'),
        getCat('ai-photo-editing'),
        JSON.stringify(['portrait', 'neon-studio', 'editorial', '85mm']),
        '/src/assets/images/prompt_cyberpunk_portrait_1796210292220.jpg',
        JSON.stringify([
          '/src/assets/images/prompt_cyberpunk_portrait_1796210292220.jpg',
          '/src/assets/images/prompt_ai_hero_studio_1796210291791.jpg',
        ]),
        1,
        0,
        'Beginner',
        'Editorial Portrait Retouch',
        'Magazine-grade dual-lit portrait with natural skin fidelity',
        JSON.stringify({
          aspectRatio: '3:4',
          lighting: 'Dual Teal + Warm Peach Rim Light',
          camera: '85mm f/1.4 Medium Format',
          stylePreset: 'Raw Editorial',
          recommendedSettings: '--v 6.1 --style raw --s 180',
          outputFormat: 'High-Res Editorial Image',
        }),
        'v1.2',
        'Refined highlight roll-off and added Hasselblad lens skin-texture anchors.',
        4.9,
        42,
        0,
        318,
        1,
        1
      ).lastInsertRowid
    );

    const p2 = Number(
      insPrompt.run(
        'Luxury Perfume Dark Marble Product Commercial',
        'luxury-perfume-dark-marble-commercial',
        'Create billboard-ready luxury glass fragrance campaigns on obsidian marble with volumetric peach amber glow.',
        'High-fashion commercial tabletop product photograph of [BRAND / BOTTLE DESCRIPTION] resting on honed obsidian Nero Marquina marble beside a brushed champagne gold pedestal. Warm volumetric sunrise amber and soft peach-gold caustic light refracting cleanly through faceted crystal glass. Soft water mist droplets on pedestal edge, subtle dark navy velvet shadow depth, macro focus stacking, zero artificial glare --ar 4:3 --style raw --stylize 240 --v 6.1',
        getPlat('midjourney'),
        getCat('ai-image-generation'),
        JSON.stringify(['product-ad', 'perfume', 'luxury', 'commercial']),
        '/src/assets/images/prompt_luxury_perfume_1796210291160.jpg',
        JSON.stringify([
          '/src/assets/images/prompt_luxury_perfume_1796210291160.jpg',
          '/src/assets/images/prompt_combo_bundle_showcase_1796210291477.jpg',
        ]),
        0,
        79,
        'Intermediate',
        'Luxury E-Commerce Hero Visual',
        'Studio glass refraction & caustics product photograph',
        JSON.stringify({
          aspectRatio: '4:3',
          lighting: 'Volumetric Amber Caustics',
          camera: '100mm Macro Studio',
          stylePreset: 'Commercial Tabletop',
          recommendedSettings: '--v 6.1 --style raw --ar 4:3',
          outputFormat: 'Campaign Print Ready',
        }),
        'v1.0',
        '',
        4.8,
        29,
        64,
        184,
        1,
        0
      ).lastInsertRowid
    );

    const p3 = Number(
      insPrompt.run(
        'Royal Heritage Bridal & Zari Gold Portrait Suite',
        'royal-heritage-bridal-zari-portrait',
        'Transform portrait subjects into royal palace editorial spreads preserving authentic facial geometry and gold zari textures.',
        'Ultra-refined luxury bridal editorial portrait inside an arched sandstone heritage palace courtyard during golden dusk. Subject adorned in heirloom crimson-silk attire woven with intricate champagne zari embroidery and polki jewelry. Warm diffused directional sunset key light, teal-emerald palace shadow accents, Leica SL2-S 50mm APO-Summicron sharpness, authentic skin grain, zero over-smoothing, editorial Vogue India color science --ar 3:4',
        getPlat('google-gemini'),
        getCat('ai-photo-editing'),
        JSON.stringify(['bridal', 'royal', 'gemini-imagen', 'fashion']),
        '/src/assets/images/prompt_royal_bridal_editorial_1796210291528.jpg',
        JSON.stringify([
          '/src/assets/images/prompt_royal_bridal_editorial_1796210291528.jpg',
          '/src/assets/images/prompt_cyberpunk_portrait_1796210292220.jpg',
        ]),
        0,
        99,
        'Pro',
        'Heritage Fashion & Bridal Shoot',
        'Photoreal palace editorial portrait with rich textile weave',
        JSON.stringify({
          aspectRatio: '3:4',
          lighting: 'Golden Dusk Courtyard Key',
          camera: '50mm APO-Summicron f/2',
          stylePreset: 'Vogue Heritage Film',
          recommendedSettings: 'Gemini 2.5 Flash Image / Imagen 3 High Quality',
          outputFormat: 'Print & Reel Portrait',
        }),
        'v1.1',
        'Added zari gold weave preservation cues & balanced dusk skin tone color science.',
        5.0,
        51,
        88,
        0,
        1,
        0
      ).lastInsertRowid
    );

    const p4 = Number(
      insPrompt.run(
        'Sora Cosmos Cliffside Villa Drone Cinema',
        'sora-cosmos-cliffside-villa-drone-cinema',
        'Master 8-second continuous FPV-to-crane camera prompt for twilight glass cliffside villas over glowing bioluminescent surf.',
        'Continuous single-take slow aerial dolly-in shot beginning high above a dramatic basalt sea cliff at twilight. Camera glides smoothly toward an architectural infinity-pool glass villa glowing with warm peach amber interior lamps while pale teal bioluminescent surf breaks softly against dark slate rocks below. Subtle atmospheric mist drifts across glass railings, 24fps anamorphic lens flare, deep royal midnight sky transitioning to indigo horizon, zero jitter.',
        getPlat('sora'),
        getCat('ai-video-cinema'),
        JSON.stringify(['sora', 'drone-shot', 'architecture', 'cinematic']),
        '/src/assets/images/prompt_sora_cosmos_villa_1796210291202.jpg',
        JSON.stringify([
          '/src/assets/images/prompt_sora_cosmos_villa_1796210291202.jpg',
          '/src/assets/images/prompt_ai_hero_studio_1796210291791.jpg',
        ]),
        0,
        149,
        'Pro',
        'Cinematic B-Roll & Brand Intro',
        '8s stabilized anamorphic twilight architecture fly-in',
        JSON.stringify({
          aspectRatio: '16:9',
          lighting: 'Twilight Indigo + Warm Interior Amber',
          camera: 'Anamorphic Aerial Dolly 24fps',
          stylePreset: 'Architectural Cinema',
          recommendedSettings: 'Duration 8–10s · 1080p/4K · Motion Smoothness High',
          outputFormat: '16:9 Master Video',
        }),
        'v1.0',
        '',
        4.9,
        34,
        52,
        0,
        1,
        0
      ).lastInsertRowid
    );

    const p5 = Number(
      insPrompt.run(
        'Brand Positioning & Launch Funnel Architect',
        'brand-positioning-launch-funnel-architect',
        'Free flagship ChatGPT system prompt that builds an entire ICP matrix, offer ladder, and 7-day launch sequence in one pass.',
        'Act as a Chief Brand Strategist and Direct-Response Copy Director. Using the product details below ([PRODUCT / SERVICE], [TARGET AUDIENCE], [PRICE POINT]), produce:\n1. Core Positioning Statement (Enemy, Promise, Proof).\n2. Three high-converting Offer Hooks tailored for Instagram, LinkedIn, and Landing Hero.\n3. A 5-part Landing Page Wireframe with exact headline formulas.\n4. Three Objection-Crushing FAQ responses.\nKeep tone authoritative, warm, and concrete—avoid generic AI buzzwords.',
        getPlat('chatgpt'),
        getCat('business-marketing'),
        JSON.stringify(['funnel', 'positioning', 'copywriting', 'free']),
        '/src/assets/images/prompt_ai_hero_studio_1796210291791.jpg',
        JSON.stringify(['/src/assets/images/prompt_ai_hero_studio_1796210291791.jpg']),
        1,
        0,
        'Beginner',
        'Startup Offer & Copy Blueprint',
        'Structured positioning + 5-section landing copy framework',
        JSON.stringify({
          aspectRatio: 'Text Blueprint',
          lighting: 'N/A',
          camera: 'Structured Framework',
          stylePreset: 'Executive Direct-Response',
          recommendedSettings: 'GPT-4o / o3 · Temperature 0.6',
          outputFormat: 'Markdown Strategy Doc',
        }),
        'v1.0',
        '',
        4.9,
        67,
        0,
        490,
        1,
        0
      ).lastInsertRowid
    );

    const p6 = Number(
      insPrompt.run(
        'Generative Studio Background Replacement & Relight',
        'adobe-firefly-studio-background-relight',
        'Free Adobe Firefly commercial-safe prompt for clean e-commerce product cutouts with soft contact shadows.',
        'Minimalist Scandinavian dark teal and warm sand plaster studio backdrop with soft window gobo shadow falling diagonally at 35 degrees, clean natural contact shadow beneath product silhouette, zero clutter, color-calibrated commercial photography atmosphere --content-type photo --lighting studio-softbox',
        getPlat('adobe-firefly'),
        getCat('ai-photo-editing'),
        JSON.stringify(['firefly', 'background-swap', 'ecommerce', 'free']),
        '/src/assets/images/prompt_luxury_perfume_1796210291160.jpg',
        JSON.stringify(['/src/assets/images/prompt_luxury_perfume_1796210291160.jpg']),
        1,
        0,
        'Beginner',
        'Clean E-Commerce Relighting',
        'Commercial-safe backdrop with realistic contact shadows',
        JSON.stringify({
          aspectRatio: '1:1 / 4:3',
          lighting: '35-Degree Diagonal Gobo Window',
          camera: 'Commercial Studio',
          stylePreset: 'Minimalist Plaster',
          recommendedSettings: 'Firefly Image 3 · Photo Mode',
          outputFormat: 'Retouched Asset',
        }),
        'v1.0',
        '',
        4.8,
        19,
        0,
        215,
        0,
        0
      ).lastInsertRowid
    );

    const p7 = Number(
      insPrompt.run(
        'Viral Instagram Reel Hook & Carousel Script Engine',
        'viral-instagram-reel-hook-script-engine',
        'Engineered for creators and agencies: converts any raw topic into 5 scroll-stopping visual hooks plus 35-second retention beats.',
        'You are a short-form retention editor and visual storyteller. Given topic: [TOPIC] and creator niche: [NICHE]:\n- Write 5 Pattern-Interrupt Visual + Spoken Hooks (max 9 words each).\n- Break a 35-second script into exact 4-second B-roll cues, on-screen kinetic text overlays, and audio pacing notes.\n- Include a 7-slide Instagram Carousel outline with save-worthy takeaway checklists.\nAvoid clickbait fluff; optimize for saves and shares.',
        getPlat('claude'),
        getCat('social-media-reels'),
        JSON.stringify(['reels', 'hooks', 'carousel', 'creator']),
        '/src/assets/images/prompt_combo_bundle_showcase_1796210291477.jpg',
        JSON.stringify(['/src/assets/images/prompt_combo_bundle_showcase_1796210291477.jpg']),
        0,
        59,
        'Intermediate',
        'Short-Form Creator Growth',
        '5 visual hooks + 35s timed script + 7-slide carousel deck',
        JSON.stringify({
          aspectRatio: '9:16 Reel Script',
          lighting: 'N/A',
          camera: 'Paced 4s Cut Structure',
          stylePreset: 'High-Retention Editorial',
          recommendedSettings: 'Claude 3.7 Sonnet · Thinking Mode Optional',
          outputFormat: 'Production Shotlist',
        }),
        'v1.0',
        '',
        4.9,
        28,
        74,
        0,
        0,
        0
      ).lastInsertRowid
    );

    const p8 = Number(
      insPrompt.run(
        'Veo 3D Product Orbit & Liquid Silk Motion Prompt',
        'veo-3d-product-orbit-liquid-silk',
        'Premium Google Veo motion prompt generating hypnotic 180-degree hero product reveals wrapped in floating champagne silk.',
        'Slow 180-degree orbital macro camera movement gliding smoothly around [LUXURY PRODUCT] suspended over dark royal purple obsidian slate. Translucent ribbons of warm champagne gold and soft peach liquid silk ripple gracefully in slow motion (120fps feel) behind the silhouette, crisp specular edge lighting, shallow depth of field fading to velvet midnight navy, ultra-stable temporal coherence.',
        getPlat('veo'),
        getCat('ai-video-cinema'),
        JSON.stringify(['veo', 'product-reel', 'slow-motion', '3d-orbit']),
        '/src/assets/images/prompt_luxury_perfume_1796210291160.jpg',
        JSON.stringify([
          '/src/assets/images/prompt_luxury_perfume_1796210291160.jpg',
          '/src/assets/images/prompt_sora_cosmos_villa_1796210291202.jpg',
        ]),
        0,
        129,
        'Pro',
        'Luxury Ad Reveal Motion',
        '180-degree orbital slow-motion studio video clip',
        JSON.stringify({
          aspectRatio: '16:9 / 9:16',
          lighting: 'Champagne Specular Edge Light',
          camera: '180° Macro Orbital Gimbal',
          stylePreset: 'Liquid Silk Commercial',
          recommendedSettings: 'Google Veo 2 / 3 · High Temporal Stability',
          outputFormat: 'Ad Reveal Video',
        }),
        'v1.0',
        '',
        4.9,
        21,
        41,
        0,
        0,
        0
      ).lastInsertRowid
    );

    const p9 = Number(
      insPrompt.run(
        'Leonardo Isometric 3D SaaS & Creator Workstation',
        'leonardo-isometric-3d-creator-workstation',
        'Tactile miniature 3D desk dioramas with subtle subsurface scattering glow—ideal for hero illustrations and social thumbnails.',
        'Ultra-clean isometric 3D diorama of an AI creative studio workstation glowing in dark teal, royal purple, and soft peach rim accents on a matte navy void. Floating holographic typography frame above sleek aluminum display, warm brass desk lamp casting soft global illumination, subtle matte clay and anodized glass textures, Octane Render path tracing clarity, zero visual clutter.',
        getPlat('leonardo-ai'),
        getCat('ai-image-generation'),
        JSON.stringify(['isometric', '3d-diorama', 'saas-hero', 'leonardo']),
        '/src/assets/images/prompt_ai_hero_studio_1796210291791.jpg',
        JSON.stringify([
          '/src/assets/images/prompt_ai_hero_studio_1796210291791.jpg',
          '/src/assets/images/prompt_combo_bundle_showcase_1796210291477.jpg',
        ]),
        1,
        0,
        'Beginner',
        '3D Web Hero & Feature Icons',
        'Clean Octane-style isometric studio render',
        JSON.stringify({
          aspectRatio: '16:9',
          lighting: 'Soft Path-Traced Rim Glow',
          camera: 'Isometric 35° Orthographic',
          stylePreset: 'Leonardo Phoenix 3D Render',
          recommendedSettings: 'Phoenix / Kino XL · Alchemy On',
          outputFormat: 'UI Hero Artwork',
        }),
        'v1.0',
        '',
        4.8,
        16,
        0,
        142,
        0,
        0
      ).lastInsertRowid
    );

    const p10 = Number(
      insPrompt.run(
        'Full-Stack TypeScript Architecture & Security Specifier',
        'fullstack-typescript-architecture-specifier',
        'Production engineering prompt for Claude & ChatGPT that audits API routes, database transactions, and OWASP security guards.',
        'Review the proposed feature specification: [FEATURE SPEC]. Act as a Principal Security & Systems Architect:\n1. Design normalized SQLite/PostgreSQL tables with foreign keys, indexes, and uniqueness constraints.\n2. List every API endpoint with strict input validation rules, server-side authorization checks, and idempotency guarantees.\n3. Flag any potential privilege escalation, price-tampering, SSRF, or XSS vectors.\n4. Output concise production TypeScript interfaces first.',
        getPlat('claude'),
        getCat('coding-automation'),
        JSON.stringify(['typescript', 'architecture', 'security-audit', 'claude']),
        '/src/assets/images/prompt_combo_bundle_showcase_1796210291477.jpg',
        JSON.stringify(['/src/assets/images/prompt_combo_bundle_showcase_1796210291477.jpg']),
        0,
        89,
        'Pro',
        'Backend Engineering & Security Spec',
        'Complete DB schema + hardened REST API security checklist',
        JSON.stringify({
          aspectRatio: 'Spec Output',
          lighting: 'N/A',
          camera: 'Systems Blueprint',
          stylePreset: 'Principal Engineer',
          recommendedSettings: 'Claude 3.7 Sonnet · Structured Output',
          outputFormat: 'Architecture Document',
        }),
        'v1.0',
        '',
        4.9,
        17,
        37,
        0,
        0,
        0
      ).lastInsertRowid
    );

    // Seed Combo Packs
    const insCombo = db.prepare(`
      INSERT INTO prompt_combos (
        title, slug, description, price, original_price, currency, preview_image, badge_label, is_published, is_featured
      ) VALUES (?, ?, ?, ?, ?, 'INR', ?, ?, 1, 1)
    `);
    const insComboItem = db.prepare(
      `INSERT INTO prompt_combo_items (combo_id, prompt_id, sort_order) VALUES (?, ?, ?)`
    );

    const c1 = Number(
      insCombo.run(
        'AI Photo Editing Combo',
        'ai-photo-editing-combo',
        'Portrait retouching, royal bridal zari color science, dual neon rim lighting, and commercial studio relight prompts in one instant pack.',
        99,
        297,
        '/src/assets/images/prompt_cyberpunk_portrait_1796210292220.jpg',
        '₹99 Combo Deal'
      ).lastInsertRowid
    );
    [p1, p3, p6].forEach((pid, idx) => insComboItem.run(c1, pid, idx + 1));

    const c2 = Number(
      insCombo.run(
        'AI Image Generation Combo',
        'ai-image-generation-combo',
        'Commercial product tabletop lighting, editorial luxury perfume caustics, and 3D workstation prompts calibrated for Midjourney & Leonardo.',
        99,
        347,
        '/src/assets/images/prompt_luxury_perfume_1796210291160.jpg',
        '₹99 Best Value'
      ).lastInsertRowid
    );
    [p2, p3, p9].forEach((pid, idx) => insComboItem.run(c2, pid, idx + 1));

    const c3 = Number(
      insCombo.run(
        'AI Video Creator Combo',
        'ai-video-creator-combo',
        'Master Sora twilight cliffside drone choreography and Veo 180-degree luxury silk orbital commercials with zero motion flicker.',
        99,
        278,
        '/src/assets/images/prompt_sora_cosmos_villa_1796210291202.jpg',
        '₹99 Video Pack'
      ).lastInsertRowid
    );
    [p4, p8].forEach((pid, idx) => insComboItem.run(c3, pid, idx + 1));

    const c4 = Number(
      insCombo.run(
        'Social Media Creator Combo',
        'social-media-creator-combo',
        'Scroll-stopping Instagram Reel visual hooks, 7-slide carousel outlines, and hero cyberpunk & luxury imagery ready for creator campaigns.',
        99,
        299,
        '/src/assets/images/prompt_royal_bridal_editorial_1796210291528.jpg',
        '₹99 Creator Pack'
      ).lastInsertRowid
    );
    [p7, p1, p3].forEach((pid, idx) => insComboItem.run(c4, pid, idx + 1));

    const c5 = Number(
      insCombo.run(
        'Business & Marketing Combo',
        'business-marketing-combo',
        'Offer positioning blueprints, luxury tabletop ad prompts, and full-stack technical specifiers built for agencies and founders.',
        149,
        447,
        '/src/assets/images/prompt_ai_hero_studio_1796210291791.jpg',
        'Pro Agency Pack'
      ).lastInsertRowid
    );
    [p2, p5, p10].forEach((pid, idx) => insComboItem.run(c5, pid, idx + 1));

    const c6 = Number(
      insCombo.run(
        'Ultimate AI Creator Bundle',
        'ultimate-ai-creator-bundle',
        'Every flagship GuruPrompt AI system unlocked in one vault—Midjourney, Gemini, Sora, Veo, Claude, ChatGPT, and Leonardo AI.',
        299,
        999,
        '/src/assets/images/prompt_combo_bundle_showcase_1796210291477.jpg',
        'All-Access Vault'
      ).lastInsertRowid
    );
    [p1, p2, p3, p4, p5, p6, p7, p8, p9, p10].forEach((pid, idx) => insComboItem.run(c6, pid, idx + 1));

    // Seed Collections
    const insColl = db.prepare(
      `INSERT INTO prompt_collections (title, slug, description, cover_image, is_published) VALUES (?, ?, ?, ?, 1)`
    );
    const insCollItem = db.prepare(
      `INSERT INTO prompt_collection_items (collection_id, prompt_id, sort_order) VALUES (?, ?, ?)`
    );
    const col1 = Number(
      insColl.run(
        'Editorial Portrait Architecture',
        'editorial-portrait-architecture',
        'Curated lighting & skin-texture prompts crafted for fashion photographers and AI portrait studios.',
        '/src/assets/images/prompt_royal_bridal_editorial_1796210291528.jpg'
      ).lastInsertRowid
    );
    [p1, p3, p6].forEach((pid, idx) => insCollItem.run(col1, pid, idx + 1));

    const col2 = Number(
      insColl.run(
        'Cinema & Motion Mastery',
        'cinema-motion-mastery',
        'Stable anamorphic camera movements calibrated specifically for Sora and Google Veo.',
        '/src/assets/images/prompt_sora_cosmos_villa_1796210291202.jpg'
      ).lastInsertRowid
    );
    [p4, p8].forEach((pid, idx) => insCollItem.run(col2, pid, idx + 1));

    const col3 = Number(
      insColl.run(
        'Creator Business Stack',
        'creator-business-stack',
        'Go from blank page to positioned offer, viral reel hook, and flagship visual identity.',
        '/src/assets/images/prompt_combo_bundle_showcase_1796210291477.jpg'
      ).lastInsertRowid
    );
    [p2, p5, p7, p10].forEach((pid, idx) => insCollItem.run(col3, pid, idx + 1));
  }

  // Seed Promo Coupons if empty
  const couponCount = (db.prepare('SELECT COUNT(*) as c FROM prompt_coupons').get() as { c: number }).c;
  if (couponCount === 0) {
    db.prepare(
      `INSERT INTO prompt_coupons (code, title, discount_type, discount_value, min_order_amount, is_active) VALUES (?, ?, ?, ?, ?, 1)`
    ).run('GURU20', '20% Off Any Prompt or Combo', 'percent', 20, 49);
    db.prepare(
      `INSERT INTO prompt_coupons (code, title, discount_type, discount_value, min_order_amount, is_active) VALUES (?, ?, ?, ?, ?, 1)`
    ).run('WELCOME30', '₹30 Instant Off Orders ₹99+', 'flat', 30, 99);
  }

  // Ensure Prompt Marketplace FAQs exist
  const promptFaqCnt = (
    db.prepare(`SELECT COUNT(*) as c FROM faqs WHERE category = 'AI Prompt Marketplace'`).get() as { c: number }
  ).c;
  if (promptFaqCnt === 0) {
    const insFaq = db.prepare(
      `INSERT INTO faqs (category, question, answer, sort_order, is_published) VALUES (?, ?, ?, ?, 1)`
    );
    insFaq.run(
      'AI Prompt Marketplace',
      'How do Free vs. Premium prompts work in GuruPrompt AI?',
      'Free prompts display full prompt text immediately and can be copied with one click or claimed into My Library. Premium prompts stay encrypted/locked until payment is verified securely via Razorpay.',
      10
    );
    insFaq.run(
      'AI Prompt Marketplace',
      'What is included inside the ₹99 Combo Packs?',
      'Each ₹99 Combo Pack bundles curated prompts (and their recommended Prompt DNA settings) tailored to one workflow such as Photo Editing, Image Generation, Sora/Veo Video, or Social Media Reels. Purchasing a combo unlocks every prompt in the bundle inside your library forever.',
      11
    );
    insFaq.run(
      'AI Prompt Marketplace',
      'Do I receive future prompt updates after purchasing?',
      'Yes. Whenever our engineers upgrade a prompt version (for example, adjusting Midjourney v6.1 or Gemini parameters) and publish release notes, an update alert appears directly inside My Library.',
      12
    );
  }
}
