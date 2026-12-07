export const ORDER_STATUSES = [
  'Pending Payment',
  'Payment Failed',
  'Payment Confirmed',
  'New',
  'Under Review',
  'Quotation Sent',
  'Accepted',
  'Processing',
  'In Progress',
  'Awaiting Customer Information',
  'Design Review',
  'Revision Requested',
  'Revision',
  'Completed',
  'Delivered',
  'Cancelled',
  'Refunded',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export type ServicePricingMode =
  | 'fixed'
  | 'starting_from'
  | 'package'
  | 'quantity'
  | 'quote_only'
  | 'unconfigured';

export type ProductPricingMode =
  | 'fixed'
  | 'calculated'
  | 'quote_only'
  | 'unconfigured';

export interface ServiceAddon {
  id: string;
  name: string;
  description?: string;
  price: number;
}

export interface QuantityTier {
  minQty: number;
  maxQty: number | null;
  unitPrice: number;
}

export interface ServiceCategory {
  id: number;
  name: string;
  slug: string;
  description: string;
  display_order: number;
  is_active: number;
  created_at: string;
}

export interface PricingPackage {
  id: number;
  service_id: number;
  name: string;
  description: string;
  price: number;
  delivery_days: number;
  revisions_count: number;
  features: string[];
  is_popular: number;
  sort_order: number;
}

export interface Service {
  id: number;
  category_id: number;
  category_name?: string;
  category_slug?: string;
  name: string;
  slug: string;
  short_description: string;
  full_description: string;
  pricing_mode: ServicePricingMode;
  base_price: number | null;
  min_quantity: number;
  unit_label: string;
  currency: string;
  delivery_days_min: number | null;
  delivery_days_max: number | null;
  revision_policy: string;
  deliverables: string[];
  addons: ServiceAddon[];
  quantity_tiers: QuantityTier[];
  express_delivery_available: number;
  express_delivery_fee: number;
  tax_rate: number;
  discount_percent: number;
  promo_label: string | null;
  promo_start_at: string | null;
  promo_end_at: string | null;
  preview_image: string | null;
  is_featured?: number;
  sort_order?: number;
  is_published: number;
  is_available: number;
  packages?: PricingPackage[];
  created_at: string;
  updated_at: string;
}

export interface ProductCategory {
  id: number;
  name: string;
  slug: string;
  description: string;
  store_section?: 'studio' | 'gift_store';
  image_url?: string | null;
  display_order: number;
  is_active: number;
  created_at: string;
}

export interface ProductOptionChoice {
  label: string;
  value: string;
  priceDelta: number;
  priceMultiplier?: number;
  swatchHex?: string;
}

export interface ProductOption {
  id: number;
  product_id: number;
  option_key: string;
  option_label: string;
  option_type: 'select' | 'color' | 'number' | 'text' | 'textarea' | 'boolean';
  is_required: number;
  choices: ProductOptionChoice[];
  default_value: string;
  sort_order: number;
}

export interface CustomProduct {
  id: number;
  category_id: number;
  category_name?: string;
  category_slug?: string;
  store_section?: 'studio' | 'gift_store';
  currency?: string;
  name: string;
  slug: string;
  description: string;
  image_url: string | null;
  gallery_images?: string[];
  pricing_mode: ProductPricingMode;
  base_price: number | null;
  original_price?: number | null;
  min_quantity: number;
  stock_quantity?: number;
  delivery_days: number | null;
  tax_rate: number;
  discount_percent?: number;
  express_delivery_available: number;
  express_delivery_fee: number;
  rating_avg?: number;
  review_count?: number;
  is_featured?: number;
  is_bestseller?: number;
  is_trending?: number;
  is_new_arrival?: number;
  is_special_offer?: number;
  allow_photo_upload?: number;
  allow_custom_text?: number;
  sizes?: string[];
  colors?: string[];
  is_published: number;
  is_available: number;
  options?: ProductOption[];
  created_at: string;
  updated_at: string;
}

export interface ProductReview {
  id: number;
  product_id: number;
  product_name?: string;
  product_slug?: string;
  customer_name: string;
  customer_email?: string;
  rating: number;
  title: string;
  comment: string;
  is_verified_purchase: number;
  is_published: number;
  created_at: string;
}

export interface StorePaymentSettings {
  codEnabled: boolean;
  codMaxAmount: number;
  freeShippingThreshold: number;
  shippingFeeInr: number;
}

export interface PortfolioItem {
  id: number;
  title: string;
  category: string;
  client_label: string;
  service_id: number | null;
  service_name?: string | null;
  description: string;
  image_url: string | null;
  is_placeholder: number;
  is_published: number;
  created_at: string;
}

export interface DiscountOffer {
  id: number;
  code: string;
  title: string;
  description: string;
  discount_type: 'percent' | 'fixed';
  discount_value: number;
  min_order_amount: number;
  usage_limit?: number | null;
  used_count?: number;
  start_at: string | null;
  end_at: string | null;
  is_active: number;
  applies_to: 'all' | 'services' | 'products';
  created_at: string;
}

export interface PriceBreakdown {
  pricingStatus: 'Calculated' | 'Quote Requested' | 'Price Coming Soon';
  basePrice: number;
  packageName?: string;
  quantity: number;
  unitPrice: number;
  quantityCharge: number;
  addonsTotal: number;
  customizationDelta: number;
  expressFee: number;
  subtotal: number;
  promoDiscountAmount: number;
  couponDiscountAmount: number;
  discountAmount: number;
  taxRate: number;
  taxAmount: number;
  totalAmount: number;
  currency: string;
  appliedPromoLabel?: string;
  appliedCouponCode?: string;
}

export interface UploadedFileRecord {
  id: number;
  order_id: number | null;
  uploader_role: 'customer' | 'admin';
  file_purpose:
    | 'reference'
    | 'manuscript'
    | 'final_artwork'
    | 'portfolio'
    | 'product_image'
    | 'blog_media'
    | 'page_media'
    | 'brand_asset'
    | 'invitation_media'
    | 'gift_personalization';
  original_name: string;
  mime_type: string;
  size_bytes: number;
  is_public: number;
  alt_text?: string;
  title?: string;
  updated_at?: string | null;
  created_at: string;
}

export interface OrderItem {
  id: number;
  order_id: number;
  item_type: 'service' | 'custom_product' | 'invitation' | 'quotation';
  ref_id: number | null;
  item_name: string;
  package_name: string | null;
  quantity: number;
  unit_price: number;
  customizations: Record<string, unknown>;
  price_breakdown: PriceBreakdown | null;
}

export interface OrderStatusHistoryEntry {
  id: number;
  order_id: number;
  previous_status: string | null;
  new_status: OrderStatus;
  note: string;
  changed_by: string;
  created_at: string;
}

export interface Quotation {
  id: number;
  order_id: number;
  quoted_amount: number;
  currency: string;
  breakdown: Record<string, unknown>;
  valid_until: string | null;
  notes: string;
  status: 'Draft' | 'Sent' | 'Accepted' | 'Declined';
  created_at: string;
  updated_at: string;
}

export interface OrderAuditLog {
  id: number;
  order_id: number | null;
  order_number: string | null;
  actor_role: 'admin' | 'customer' | 'system' | 'webhook';
  actor_email: string;
  action: string;
  details: Record<string, unknown>;
  created_at: string;
}

export interface EmailDeliveryLog {
  id: number;
  order_id: number | null;
  order_number: string | null;
  recipient_email: string;
  recipient_role: 'admin' | 'customer';
  subject: string;
  purpose: string;
  event_key: string | null;
  provider: string;
  status: 'sent' | 'failed' | 'unconfigured';
  provider_message_id: string | null;
  error_message: string | null;
  retry_count: number;
  last_retry_at: string | null;
  created_at: string;
}

export interface Order {
  id: number;
  order_number: string;
  order_type: 'service' | 'custom_product' | 'invitation' | 'quotation';
  customer_id: number | null;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  billing_name?: string;
  billing_email?: string;
  billing_phone?: string;
  billing_address?: string;
  shipping_address?: string;
  payment_method?: string;
  transaction_id?: string;
  paid_at?: string | null;
  missing_info_request?: string;
  customer_submitted_info?: string;
  revision_request_note?: string;
  revision_count?: number;
  refund_amount?: number;
  refund_reason?: string;
  cancelled_at?: string | null;
  completed_at?: string | null;
  status: OrderStatus;
  payment_status: string;
  pricing_status: 'Calculated' | 'Quote Requested' | 'Quoted';
  subtotal: number;
  addons_total: number;
  quantity_charge: number;
  express_fee: number;
  discount_amount: number;
  tax_amount: number;
  total_amount: number;
  currency: string;
  admin_notes: string;
  delivery_preference: string;
  instructions: string;
  created_at: string;
  updated_at: string;
  items?: OrderItem[];
  history?: OrderStatusHistoryEntry[];
  files?: UploadedFileRecord[];
  quotation?: Quotation | null;
  payments?: PaymentRecord[];
  auditLogs?: OrderAuditLog[];
  emailLogs?: EmailDeliveryLog[];
}

export interface SiteContentSettings {
  studioName: string;
  parentBrand: string;
  tagline?: string;
  logoUrl?: string;
  faviconUrl?: string;
  heroEyebrow: string;
  heroHeadline: string;
  heroSubheadline: string;
  studioAbout: string;
  contactEmail: string;
  contactPhone: string;
  studioLocation: string;
  footerNote: string;
  announcementBanner?: string;
  announcementEnabled?: boolean;
}

export interface SeoSettings {
  siteTitle: string;
  metaDescription: string;
  keywords: string;
  ogTitle: string;
  ogDescription: string;
  ogImage?: string;
  canonicalBaseUrl?: string;
  robotsIndex?: boolean;
  googleSiteVerification?: string;
  ga4Id?: string;
  gtmId?: string;
  metaPixelId?: string;
}

export interface EmailConfigStatus {
  configured: boolean;
  provider: 'resend' | 'sendgrid' | 'smtp' | 'none';
  hasAdminEmail: boolean;
  hasEmailFrom: boolean;
  hasProviderCredentials: boolean;
  missingVariables: string[];
}

export type InvitationFormatKey = 'digital' | 'printable' | 'animated' | 'video' | 'custom';

export type InvitationPricingMode = 'fixed' | 'package' | 'quote_only' | 'unconfigured';

export interface InvitationCategory {
  id: number;
  name: string;
  slug: string;
  description: string;
  seo_title: string;
  seo_description: string;
  display_order: number;
  is_active: number;
  created_at: string;
}

export interface InvitationDesign {
  id: number;
  category_id: number;
  category_name?: string;
  category_slug?: string;
  title: string;
  slug: string;
  short_description: string;
  full_description: string;
  style_tag: string;
  orientation: 'portrait' | 'landscape';
  supported_formats: InvitationFormatKey[];
  format_prices: Partial<Record<InvitationFormatKey, number>>;
  pricing_mode: InvitationPricingMode;
  base_price: number | null;
  currency: string;
  delivery_days: number | null;
  revision_policy: string;
  extra_revision_fee: number;
  urgent_delivery_available: number;
  urgent_delivery_fee: number;
  preview_image: string | null;
  image_alt: string;
  default_headline: string;
  default_names: string;
  default_date_line: string;
  default_venue_line: string;
  default_palette_hex: string;
  default_accent_hex: string;
  seo_title: string;
  seo_description: string;
  focus_keyword: string;
  noindex: number;
  is_featured: number;
  is_published: number;
  is_available: number;
  created_at: string;
  updated_at: string;
}

export interface PaymentRecord {
  id: number;
  order_id: number;
  order_number?: string;
  customer_name?: string;
  customer_email?: string;
  gateway: string;
  mode: string;
  razorpay_order_id: string;
  razorpay_payment_id: string | null;
  amount: number;
  currency: string;
  status: string;
  method: string | null;
  refund_status: string | null;
  error_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface RazorpayConfigPublic {
  configured: boolean;
  keyId: string | null;
  mode: 'test' | 'live' | 'unconfigured';
  webhookConfigured: boolean;
  missingVariables: string[];
}

export interface SocialLink {
  id: number;
  platform: string;
  label: string;
  url: string;
  handle: string;
  is_active: number;
  sort_order: number;
}

export interface SocialGalleryItem {
  id: number;
  platform: string;
  title: string;
  caption: string;
  image_url: string;
  post_url: string;
  is_published: number;
  sort_order: number;
  created_at: string;
}

export interface WhatsappSettings {
  enabled: boolean;
  phoneNumber: string;
  availabilityText: string;
  position: 'bottom-right' | 'bottom-left';
  defaultMessage: string;
  serviceMessageTemplate: string;
  productMessageTemplate: string;
  invitationMessageTemplate: string;
  trackInquiries: boolean;
}

export interface ThemeSettings {
  defaultTheme: 'system' | 'light' | 'dark';
  allowUserToggle: boolean;
}

export interface SeoRedirect {
  id: number;
  from_path: string;
  to_path: string;
  status_code: number;
  is_active: number;
  created_at: string;
}

export interface FaqItem {
  id: number;
  category: string;
  question: string;
  answer: string;
  sort_order: number;
  is_published: number;
}

export interface AnnouncementSettings {
  enabled: boolean;
  text: string;
  linkPath: string;
  linkLabel: string;
  startAt: string;
  endAt: string;
}

export interface HomepageSettings {
  showCreativeWorld: boolean;
  showSignatureServices: boolean;
  showFeaturedCreations: boolean;
  showFeaturedProducts: boolean;
  showWorkflowSection: boolean;
  showTestimonials: boolean;
  showNewsletterCta: boolean;
  heroHeadlineOverride: string;
  heroSubheadlineOverride: string;
}

export interface AboutPrinciple {
  title: string;
  description: string;
}

export interface AboutSettings {
  heroHeadline: string;
  heroSubheadline: string;
  storyTitle: string;
  storyBody: string;
  principles: AboutPrinciple[];
  differentiatorsTitle: string;
  differentiators: string[];
  promiseHeadline: string;
  promiseCtaLabel: string;
}

export interface ContactSettings {
  businessName: string;
  address: string;
  cityCountry: string;
  phone: string;
  whatsapp: string;
  email: string;
  businessHours: string;
  lat: number | null;
  lng: number | null;
  zoom: number;
  mapEnabled: boolean;
  directionsLabel: string;
}

export interface PoliciesSettings {
  privacyPolicy: string;
  termsConditions: string;
  refundCancellation: string;
  shippingDelivery: string;
}

export interface TestimonialItem {
  id: number;
  client_name: string;
  client_role: string;
  quote: string;
  project_type: string;
  is_approved: number;
  is_published: number;
  sort_order: number;
  created_at: string;
}

export interface StudioTeamMember {
  id: number;
  full_name: string;
  role_title: string;
  bio: string;
  photo_url: string | null;
  is_published: number;
  sort_order: number;
}

export interface StudioGalleryItem {
  id: number;
  title: string;
  caption: string;
  image_url: string;
  is_published: number;
  sort_order: number;
  created_at: string;
}

export interface ContactInquiry {
  id: number;
  inquiry_number: string;
  full_name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  order_number: string;
  file_id: number | null;
  file_name?: string | null;
  status: string;
  admin_notes: string;
  created_at: string;
}

export interface NewsletterSubscriber {
  id: number;
  email: string;
  consent_given: number;
  status: string;
  created_at: string;
}

export type CartItemType = 'service' | 'custom_product' | 'invitation';

export interface CartItemInput {
  id?: number | string;
  itemType: CartItemType;
  refId: number;
  packageId?: number | null;
  format?: InvitationFormatKey | null;
  quantity: number;
  selectedAddonIds?: string[];
  extraRevisions?: number;
  expressDelivery?: boolean;
  customizations?: Record<string, unknown>;
}

export interface HydratedCartItem extends CartItemInput {
  id: number | string;
  slug: string;
  title: string;
  categoryName: string;
  imageUrl: string | null;
  minQuantity: number;
  breakdown: PriceBreakdown;
}

export interface WishlistItemRecord {
  id: number;
  item_type: CartItemType;
  ref_id: number;
  slug: string;
  title: string;
  category_name: string;
  image_url: string | null;
  headline_price: string;
  can_add_to_cart: boolean;
  created_at: string;
}

export interface NavigationLinkItem {
  label: string;
  path: string;
  visible: boolean;
}

export interface NavigationSettings {
  headerLinks: NavigationLinkItem[];
  headerCtaLabel: string;
  headerCtaPath: string;
  footerLinks: NavigationLinkItem[];
  footerNote: string;
}

export interface BlogPost {
  id: number;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  category: string;
  tags: string[];
  cover_image: string | null;
  cover_alt: string;
  author_name: string;
  status: 'draft' | 'published';
  seo_title: string;
  seo_description: string;
  focus_keyword: string;
  noindex: number;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CmsPageSection {
  heading: string;
  body: string;
}

export interface CmsPage {
  id: number;
  title: string;
  slug: string;
  summary: string;
  sections: CmsPageSection[];
  content_sections?: CmsPageSection[];
  hero_image: string | null;
  template: 'editorial' | 'landing' | 'policy';
  status: 'draft' | 'published';
  seo_title: string;
  seo_description: string;
  noindex: number;
  show_in_nav: number;
  nav_label: string;
  sort_order: number;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CmsRevision {
  id: number;
  entity_type: string;
  entity_key: string;
  version_number: number;
  snapshot?: Record<string, unknown>;
  snapshot_json?: string;
  change_summary: string;
  changed_by: string;
  created_at: string;
}

export interface SecurityAuditLog {
  id: number;
  actor_role: string;
  actor_id: number | null;
  actor_email: string;
  event_type: string;
  severity: 'info' | 'warning' | 'critical';
  ip_address: string;
  user_agent: string;
  details?: Record<string, unknown>;
  details_json?: string;
  created_at: string;
}

export interface TrustedDevice {
  id: number;
  admin_id: number;
  email?: string;
  device_label: string;
  ip_address: string;
  user_agent: string;
  expires_at: string;
  last_used_at: string | null;
  created_at: string;
}

export interface DatabaseBackup {
  id: number;
  backup_name: string;
  file_name: string;
  backup_type: 'manual' | 'scheduled';
  size_bytes: number;
  sha256: string;
  status: 'completed' | 'verified' | 'failed';
  verified_at: string | null;
  notes: string;
  created_by: string;
  created_at: string;
}

export interface OverviewTrendPoint {
  date: string;
  orders: number;
  revenue: number;
}

