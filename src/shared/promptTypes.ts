export type PromptDifficulty = 'Beginner' | 'Intermediate' | 'Pro';

export interface AiPlatform {
  id: number;
  name: string;
  slug: string;
  tagline: string;
  accent_color: string;
  sort_order: number;
  is_active: number;
}

export interface PromptCategory {
  id: number;
  name: string;
  slug: string;
  description: string;
  sort_order: number;
  is_active: number;
}

export interface PromptDnaSettings {
  aspectRatio?: string;
  lighting?: string;
  camera?: string;
  stylePreset?: string;
  modelHint?: string;
  recommendedSettings?: string;
  outputFormat?: string;
  purpose?: string;
}

export interface AiPrompt {
  id: number;
  title: string;
  slug: string;
  short_description: string;
  full_prompt: string | null;
  is_locked: boolean;
  is_unlocked: boolean;
  platform_id: number;
  platform_name: string;
  platform_slug: string;
  category_id: number;
  category_name: string;
  category_slug: string;
  tags: string[];
  preview_image: string | null;
  result_images: string[];
  is_free: number;
  price: number;
  currency: string;
  difficulty: PromptDifficulty;
  purpose: string;
  expected_output: string;
  dna_settings: PromptDnaSettings;
  version: string;
  update_notes: string;
  rating_avg: number;
  rating_count: number;
  sales_count: number;
  copy_count: number;
  is_featured: number;
  is_prompt_of_day: number;
  is_published: number;
  created_at: string;
  updated_at: string;
}

export interface PromptCombo {
  id: number;
  title: string;
  slug: string;
  description: string;
  price: number;
  original_price: number;
  currency: string;
  preview_image: string | null;
  badge_label: string;
  is_published: number;
  is_featured: number;
  prompt_ids: number[];
  prompts: AiPrompt[];
  is_unlocked: boolean;
  created_at: string;
  updated_at: string;
}

export interface PromptCollection {
  id: number;
  title: string;
  slug: string;
  description: string;
  cover_image: string | null;
  is_published: number;
  prompt_ids: number[];
  prompts: AiPrompt[];
  created_at: string;
}

export interface PromptReview {
  id: number;
  prompt_id: number;
  prompt_title?: string;
  customer_id: number;
  customer_name: string;
  rating: number;
  comment: string;
  is_approved: number;
  created_at: string;
}

export interface PromptOrderItem {
  id: number;
  order_id: number;
  item_type: 'prompt' | 'combo';
  ref_id: number;
  item_title: string;
  unit_price: number;
}

export interface PromptOrder {
  id: number;
  order_number: string;
  receipt_number: string;
  customer_id: number;
  customer_name: string;
  customer_email: string;
  subtotal: number;
  discount_amount: number;
  total_amount: number;
  currency: string;
  coupon_code: string | null;
  payment_status: string;
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
  items: PromptOrderItem[];
  created_at: string;
  updated_at: string;
}

export interface PromptLibraryEntry {
  id: number;
  prompt_id: number;
  source_type: 'free' | 'purchase' | 'combo' | 'admin_grant';
  source_order_id: number | null;
  unlocked_version: string;
  unlocked_at: string;
  has_update: boolean;
  prompt: AiPrompt;
}

export interface PromptNotification {
  id: number;
  customer_id: number;
  prompt_id: number;
  prompt_title?: string;
  prompt_slug?: string;
  title: string;
  message: string;
  version_tag: string;
  is_read: number;
  created_at: string;
}

export interface PromptCoupon {
  id: number;
  code: string;
  title: string;
  discount_type: 'percent' | 'flat';
  discount_value: number;
  min_order_amount: number;
  usage_limit: number | null;
  used_count: number;
  is_active: number;
  expires_at: string | null;
  created_at: string;
}

export interface PromptAuditLog {
  id: number;
  actor_role: string;
  actor_email: string;
  action: string;
  target_type: string;
  target_id: number | null;
  details_json: string;
  created_at: string;
}

export interface PromptAnalyticsSummary {
  totalPrompts: number;
  publishedPrompts: number;
  freePrompts: number;
  premiumPrompts: number;
  totalCombos: number;
  totalOrders: number;
  paidOrders: number;
  totalRevenue: number;
  totalLibraryUnlocks: number;
  topSellingPrompts: Array<{
    id: number;
    title: string;
    slug: string;
    sales_count: number;
    price: number;
    platform_name: string;
  }>;
  revenueByPlatform: Array<{
    platform_name: string;
    prompt_count: number;
    total_sales: number;
  }>;
}
