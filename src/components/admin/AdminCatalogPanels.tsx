import { useState, type FormEvent } from 'react';
import { Plus, Trash2, Upload } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import { formatCurrency } from '../../shared/pricing.ts';
import type {
  CustomProduct,
  PortfolioItem,
  ProductCategory,
  ProductOptionChoice,
  ProductReview,
  Service,
  ServiceCategory,
  ServicePricingMode,
} from '../../shared/types.ts';

interface CatalogPanelsProps {
  section: string;
  serviceCategories: ServiceCategory[];
  productCategories: ProductCategory[];
  services: Service[];
  products: CustomProduct[];
  portfolio: PortfolioItem[];
  productReviews?: ProductReview[];
  onRefresh: () => Promise<void>;
  onError: (msg: string) => void;
  onSuccess: (msg: string) => void;
}

export function AdminCatalogPanels({
  section,
  serviceCategories,
  productCategories,
  services,
  products,
  portfolio,
  productReviews = [],
  onRefresh,
  onError,
  onSuccess,
}: CatalogPanelsProps) {
  // Service Form State
  const [editingServiceId, setEditingServiceId] = useState<number | null>(null);
  const [svcForm, setSvcForm] = useState({
    category_id: serviceCategories[0]?.id || 1,
    name: '',
    short_description: '',
    full_description: '',
    pricing_mode: 'fixed' as ServicePricingMode,
    base_price: '150',
    min_quantity: '1',
    unit_label: 'project',
    delivery_days_min: '3',
    delivery_days_max: '5',
    revision_policy: '3 revision rounds included.',
    deliverablesText: 'Print-Ready PDF\nHigh-Res PNG/JPEG',
    express_delivery_available: true,
    express_delivery_fee: '45',
    tax_rate: '0',
    discount_percent: '0',
    promo_label: '',
    promo_start_at: '',
    promo_end_at: '',
    preview_image: '/src/assets/images/service_book_mockup_1795839508679.jpg',
    is_featured: false,
    sort_order: '0',
    is_published: true,
    is_available: true,
  });

  // Pricing Package Form
  const [selectedPricingServiceId, setSelectedPricingServiceId] = useState<number>(
    services[0]?.id || 0
  );
  const [pkgForm, setPkgForm] = useState({
    name: '',
    description: '',
    price: '250',
    delivery_days: '5',
    revisions_count: '3',
    featuresText: 'Primary Concept\nSource Files',
    is_popular: false,
  });

  // Product Form State
  const [editingProductId, setEditingProductId] = useState<number | null>(null);
  const [productStoreFilter, setProductStoreFilter] = useState<'all' | 'gift_store' | 'studio'>('all');
  const [prodForm, setProdForm] = useState({
    category_id: productCategories[0]?.id || 1,
    store_section: 'studio' as 'studio' | 'gift_store',
    currency: 'USD',
    name: '',
    description: '',
    image_url: '/src/assets/images/product_custom_notebook_1795839506661.jpg',
    gallery_images: [] as string[],
    pricing_mode: 'calculated' as CustomProduct['pricing_mode'],
    base_price: '40',
    original_price: '',
    min_quantity: '1',
    stock_quantity: '25',
    delivery_days: '7',
    express_delivery_available: true,
    express_delivery_fee: '25',
    discount_percent: '0',
    sizesText: '',
    colorsText: '',
    is_featured: false,
    is_bestseller: false,
    is_trending: false,
    is_new_arrival: false,
    is_special_offer: false,
    allow_photo_upload: false,
    allow_custom_text: false,
    is_published: true,
    is_available: true,
  });

  // Product Option Form
  const [selectedOptionProductId, setSelectedOptionProductId] = useState<number>(
    products[0]?.id || 0
  );
  const [optForm, setOptForm] = useState({
    option_label: '',
    option_type: 'select' as 'select' | 'color' | 'text' | 'number' | 'boolean',
    is_required: true,
    default_value: '',
    choicesText: 'Standard|standard|0\nPremium|premium|15',
  });

  // Category Form
  const [newCatType, setNewCatType] = useState<'service' | 'product'>('service');
  const [newCatStoreSection, setNewCatStoreSection] = useState<'studio' | 'gift_store'>('gift_store');
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');

  // Portfolio Form
  const [portForm, setPortForm] = useState({
    title: '',
    category: 'Book Cover Design',
    client_label: 'Studio Specimen',
    description: '',
    image_url: '',
    is_placeholder: false,
  });
  const [uploadingImg, setUploadingImg] = useState(false);

  const loadServiceIntoForm = (s: Service) => {
    setEditingServiceId(s.id);
    setSvcForm({
      category_id: s.category_id,
      name: s.name,
      short_description: s.short_description,
      full_description: s.full_description,
      pricing_mode: s.pricing_mode,
      base_price: s.base_price !== null ? String(s.base_price) : '',
      min_quantity: String(s.min_quantity),
      unit_label: s.unit_label,
      delivery_days_min: s.delivery_days_min ? String(s.delivery_days_min) : '',
      delivery_days_max: s.delivery_days_max ? String(s.delivery_days_max) : '',
      revision_policy: s.revision_policy,
      deliverablesText: s.deliverables.join('\n'),
      express_delivery_available: s.express_delivery_available === 1,
      express_delivery_fee: String(s.express_delivery_fee),
      tax_rate: String(s.tax_rate),
      discount_percent: String(s.discount_percent),
      promo_label: s.promo_label || '',
      promo_start_at: s.promo_start_at || '',
      promo_end_at: s.promo_end_at || '',
      preview_image: s.preview_image || '',
      is_featured: s.is_featured === 1,
      sort_order: String(s.sort_order ?? 0),
      is_published: s.is_published === 1,
      is_available: s.is_available === 1,
    });
  };

  const handleSaveService = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        ...svcForm,
        category_id: Number(svcForm.category_id),
        base_price: svcForm.base_price === '' ? null : Number(svcForm.base_price),
        min_quantity: Number(svcForm.min_quantity) || 1,
        delivery_days_min: svcForm.delivery_days_min ? Number(svcForm.delivery_days_min) : null,
        delivery_days_max: svcForm.delivery_days_max ? Number(svcForm.delivery_days_max) : null,
        deliverables: svcForm.deliverablesText
          .split('\n')
          .map((x) => x.trim())
          .filter(Boolean),
        express_delivery_fee: Number(svcForm.express_delivery_fee) || 0,
        tax_rate: Number(svcForm.tax_rate) || 0,
        discount_percent: Number(svcForm.discount_percent) || 0,
        sort_order: Number(svcForm.sort_order) || 0,
      };
      if (editingServiceId) {
        await apiFetch(`/api/admin/services/${editingServiceId}`, {
          method: 'PUT',
          json: payload,
        });
        onSuccess('Service updated in database.');
      } else {
        await apiFetch('/api/admin/services', { method: 'POST', json: payload });
        onSuccess('New service created.');
      }
      setEditingServiceId(null);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save service.');
    }
  };

  const handleToggleServiceFlag = async (
    s: Service,
    field: 'is_published' | 'is_available'
  ) => {
    try {
      await apiFetch(`/api/admin/services/${s.id}`, {
        method: 'PUT',
        json: { [field]: s[field] === 1 ? 0 : 1 },
      });
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update service.');
    }
  };

  const handleDeleteService = async (id: number) => {
    try {
      await apiFetch(`/api/admin/services/${id}`, { method: 'DELETE' });
      onSuccess('Service removed.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to delete service.');
    }
  };

  const handleAddPackage = async (e: FormEvent) => {
    e.preventDefault();
    const targetId = selectedPricingServiceId || services[0]?.id;
    if (!targetId) return;
    try {
      await apiFetch(`/api/admin/services/${targetId}/packages`, {
        method: 'POST',
        json: {
          name: pkgForm.name,
          description: pkgForm.description,
          price: Number(pkgForm.price),
          delivery_days: Number(pkgForm.delivery_days),
          revisions_count: Number(pkgForm.revisions_count),
          features: pkgForm.featuresText
            .split('\n')
            .map((x) => x.trim())
            .filter(Boolean),
          is_popular: pkgForm.is_popular,
        },
      });
      setPkgForm({ ...pkgForm, name: '', description: '' });
      onSuccess('Package tier added.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to add package.');
    }
  };

  const handleDeletePackage = async (pkgId: number) => {
    try {
      await apiFetch(`/api/admin/packages/${pkgId}`, { method: 'DELETE' });
      onSuccess('Package removed.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to delete package.');
    }
  };

  const handleSaveProduct = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        ...prodForm,
        category_id: Number(prodForm.category_id),
        base_price: prodForm.base_price === '' ? null : Number(prodForm.base_price),
        original_price: prodForm.original_price === '' ? null : Number(prodForm.original_price),
        min_quantity: Number(prodForm.min_quantity) || 1,
        stock_quantity: Math.max(0, Number(prodForm.stock_quantity || 0)),
        delivery_days: prodForm.delivery_days ? Number(prodForm.delivery_days) : null,
        express_delivery_fee: Number(prodForm.express_delivery_fee) || 0,
        discount_percent: Number(prodForm.discount_percent) || 0,
        sizes: prodForm.sizesText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        colors: prodForm.colorsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        gallery_images: prodForm.gallery_images,
      };
      if (editingProductId) {
        await apiFetch(`/api/admin/products/${editingProductId}`, {
          method: 'PUT',
          json: payload,
        });
        onSuccess('Product updated.');
      } else {
        await apiFetch('/api/admin/products', { method: 'POST', json: payload });
        onSuccess('Product created.');
      }
      setEditingProductId(null);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save product.');
    }
  };

  const handleAddProductOption = async (e: FormEvent) => {
    e.preventDefault();
    const targetId = selectedOptionProductId || products[0]?.id;
    if (!targetId) return;
    try {
      const choices: ProductOptionChoice[] =
        optForm.option_type === 'select' || optForm.option_type === 'color'
          ? optForm.choicesText
              .split('\n')
              .map((line) => line.trim())
              .filter(Boolean)
              .map((line) => {
                const [label, value, delta, hex] = line.split('|').map((p) => p.trim());
                return {
                  label: label || value || 'Option',
                  value: value || label || 'option',
                  priceDelta: Number(delta || 0),
                  ...(hex ? { swatchHex: hex } : {}),
                };
              })
          : [];
      await apiFetch(`/api/admin/products/${targetId}/options`, {
        method: 'POST',
        json: {
          option_label: optForm.option_label,
          option_type: optForm.option_type,
          is_required: optForm.is_required,
          default_value: optForm.default_value || choices[0]?.value || '',
          choices,
        },
      });
      setOptForm({ ...optForm, option_label: '' });
      onSuccess('Customization option added.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to add option.');
    }
  };

  const handleUploadPublicImage = async (
    file: File | undefined,
    target: 'portfolio' | 'product' | 'product_gallery' | 'service'
  ) => {
    if (!file) return;
    setUploadingImg(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      fd.append('purpose', target === 'product' || target === 'product_gallery' ? 'product_image' : 'portfolio');
      const res = await apiFetch<{ url: string }>('/api/admin/upload-public-image', {
        method: 'POST',
        body: fd,
      });
      if (target === 'portfolio') setPortForm((p) => ({ ...p, image_url: res.url }));
      if (target === 'product') setProdForm((p) => ({ ...p, image_url: res.url }));
      if (target === 'product_gallery') {
        setProdForm((p) => ({
          ...p,
          gallery_images: p.gallery_images.includes(res.url) ? p.gallery_images : [...p.gallery_images, res.url],
        }));
      }
      if (target === 'service') setSvcForm((p) => ({ ...p, preview_image: res.url }));
      onSuccess('Image uploaded cleanly.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploadingImg(false);
    }
  };

  const cardCls =
    'rounded-xl bg-white/95 dark:bg-[#121719] p-6 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]';
  const inputCls =
    'mt-1 w-full rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-sm text-[#14181A] dark:text-[#F5F0E6] focus:border-[#D4AF37] focus:outline-none';
  const compactInputCls =
    'rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs text-[#14181A] dark:text-[#F5F0E6] focus:border-[#D4AF37] focus:outline-none';
  const labelCls = 'block text-xs font-medium text-[#14181A] dark:text-[#DFD9CE]';
  const primaryBtnCls =
    'rounded-md bg-[#121719] dark:bg-[#D4AF37] px-5 py-2.5 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] hover:bg-[#1E2528] dark:hover:bg-[#E2C05B] cursor-pointer';
  const secondaryBtnCls =
    'rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/25 px-4 py-2.5 text-xs font-medium text-[#14181A] dark:text-[#F5F0E6] hover:border-[#D4AF37] cursor-pointer';

  if (section === 'services' || section === 'pricing') {
    const pricingSvc = services.find((s) => s.id === (selectedPricingServiceId || services[0]?.id));
    return (
      <div className="space-y-8">
        <div className={cardCls}>
          <h2 className="font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
            {editingServiceId ? 'Edit Service & Pricing Rules' : 'Create Service & Pricing'}
          </h2>
          <form onSubmit={handleSaveService} className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className={labelCls}>Category</label>
              <select
                value={svcForm.category_id}
                onChange={(e) => setSvcForm({ ...svcForm, category_id: Number(e.target.value) })}
                className={inputCls}
              >
                {serviceCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Service Name *</label>
              <input
                type="text"
                required
                value={svcForm.name}
                onChange={(e) => setSvcForm({ ...svcForm, name: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Pricing Mode</label>
              <select
                value={svcForm.pricing_mode}
                onChange={(e) =>
                  setSvcForm({ ...svcForm, pricing_mode: e.target.value as ServicePricingMode })
                }
                className={inputCls}
              >
                <option value="fixed">Fixed Price</option>
                <option value="starting_from">Starting From Price</option>
                <option value="package">Package-Based Pricing</option>
                <option value="quantity">Quantity-Based Pricing</option>
                <option value="quote_only">Custom Quotation Only</option>
                <option value="unconfigured">Price Coming Soon (Unconfigured)</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Base Price (USD)</label>
              <input
                type="number"
                step="0.01"
                value={svcForm.base_price}
                onChange={(e) => setSvcForm({ ...svcForm, base_price: e.target.value })}
                placeholder="Leave empty for quote"
                className={`${inputCls} font-mono`}
              />
            </div>
            <div>
              <label className={labelCls}>Min Quantity</label>
              <input
                type="number"
                min={1}
                value={svcForm.min_quantity}
                onChange={(e) => setSvcForm({ ...svcForm, min_quantity: e.target.value })}
                className={`${inputCls} font-mono`}
              />
            </div>
            <div>
              <label className={labelCls}>Express Fee (USD)</label>
              <input
                type="number"
                step="0.01"
                value={svcForm.express_delivery_fee}
                onChange={(e) => setSvcForm({ ...svcForm, express_delivery_fee: e.target.value })}
                className={`${inputCls} font-mono`}
              />
            </div>
            <div>
              <label className={labelCls}>Promo Discount (%)</label>
              <input
                type="number"
                min={0}
                max={90}
                value={svcForm.discount_percent}
                onChange={(e) => setSvcForm({ ...svcForm, discount_percent: e.target.value })}
                className={`${inputCls} font-mono`}
              />
            </div>
            <div>
              <label className={labelCls}>Promo Start (ISO Date)</label>
              <input
                type="date"
                value={svcForm.promo_start_at.slice(0, 10)}
                onChange={(e) => setSvcForm({ ...svcForm, promo_start_at: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Promo End (ISO Date)</label>
              <input
                type="date"
                value={svcForm.promo_end_at.slice(0, 10)}
                onChange={(e) => setSvcForm({ ...svcForm, promo_end_at: e.target.value })}
                className={inputCls}
              />
            </div>
            <div className="md:col-span-2">
              <label className={labelCls}>Short Description</label>
              <input
                type="text"
                value={svcForm.short_description}
                onChange={(e) => setSvcForm({ ...svcForm, short_description: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Tax Rate (%)</label>
              <input
                type="number"
                step="0.1"
                value={svcForm.tax_rate}
                onChange={(e) => setSvcForm({ ...svcForm, tax_rate: e.target.value })}
                className={`${inputCls} font-mono`}
              />
            </div>
            <div className="md:col-span-3 flex flex-wrap items-center gap-6 text-xs text-[#14181A] dark:text-[#DFD9CE]">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={svcForm.is_published}
                  onChange={(e) => setSvcForm({ ...svcForm, is_published: e.target.checked })}
                />
                <span>Published on Storefront</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={svcForm.is_available}
                  onChange={(e) => setSvcForm({ ...svcForm, is_available: e.target.checked })}
                />
                <span>Available for Orders</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={svcForm.express_delivery_available}
                  onChange={(e) =>
                    setSvcForm({ ...svcForm, express_delivery_available: e.target.checked })
                  }
                />
                <span>Express Delivery Option</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={svcForm.is_featured}
                  onChange={(e) => setSvcForm({ ...svcForm, is_featured: e.target.checked })}
                />
                <span>Featured on Homepage</span>
              </label>
              <div className="flex items-center gap-2">
                <span>Sort Order:</span>
                <input
                  type="number"
                  value={svcForm.sort_order}
                  onChange={(e) => setSvcForm({ ...svcForm, sort_order: e.target.value })}
                  className="w-16 rounded border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#0A0D0E] px-2 py-1 font-mono text-xs"
                />
              </div>
            </div>
            <div className="md:col-span-3 flex gap-3">
              <button type="submit" className={primaryBtnCls}>
                {editingServiceId ? 'Save Service Changes' : 'Create Service'}
              </button>
              {editingServiceId && (
                <button
                  type="button"
                  onClick={() => setEditingServiceId(null)}
                  className={secondaryBtnCls}
                >
                  Cancel Edit
                </button>
              )}
            </div>
          </form>
        </div>

        {/* Package Manager for Package-Based Services */}
        <div className={`${cardCls} space-y-5`}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
              Service Packages Manager
            </h2>
            <select
              value={pricingSvc?.id || ''}
              onChange={(e) => setSelectedPricingServiceId(Number(e.target.value))}
              className="rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#0A0D0E] px-3 py-2 text-sm text-[#14181A] dark:text-[#F5F0E6] focus:border-[#D4AF37] focus:outline-none"
            >
              {services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.pricing_mode})
                </option>
              ))}
            </select>
          </div>

          {pricingSvc && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="space-y-2.5">
                {(pricingSvc.packages || []).length === 0 ? (
                  <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">
                    No packages attached to this service yet.
                  </p>
                ) : (
                  (pricingSvc.packages || []).map((pkg) => (
                    <div
                      key={pkg.id}
                      className="flex items-start justify-between rounded-xl bg-[#FAF7F0]/90 dark:bg-[#0A0D0E] p-3.5 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                          {pkg.name} —{' '}
                          <span className="font-mono tabular-nums text-[#8E6822] dark:text-[#D4AF37]">
                            {formatCurrency(pkg.price)}
                          </span>
                        </p>
                        <p className="mt-0.5 text-[#4B463D] dark:text-[#B5AFA4]">{pkg.description}</p>
                        <p className="mt-1 text-[#6E685D] dark:text-[#B5AFA4]/80">
                          {pkg.delivery_days} days · {pkg.revisions_count} revisions
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeletePackage(pkg.id)}
                        className="text-red-700 dark:text-red-400 hover:opacity-80 p-1 cursor-pointer"
                        title="Delete package"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>

              <form
                onSubmit={handleAddPackage}
                className="space-y-3 rounded-xl bg-[#FAF7F0]/90 dark:bg-[#0A0D0E] p-4"
              >
                <p className="text-xs font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                  Add Package Tier
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="Package Name"
                    value={pkgForm.name}
                    onChange={(e) => setPkgForm({ ...pkgForm, name: e.target.value })}
                    className={compactInputCls}
                  />
                  <input
                    type="number"
                    required
                    step="0.01"
                    placeholder="Price (USD)"
                    value={pkgForm.price}
                    onChange={(e) => setPkgForm({ ...pkgForm, price: e.target.value })}
                    className={`${compactInputCls} font-mono`}
                  />
                  <input
                    type="number"
                    placeholder="Delivery days"
                    value={pkgForm.delivery_days}
                    onChange={(e) => setPkgForm({ ...pkgForm, delivery_days: e.target.value })}
                    className={`${compactInputCls} font-mono`}
                  />
                  <input
                    type="number"
                    placeholder="Revisions"
                    value={pkgForm.revisions_count}
                    onChange={(e) => setPkgForm({ ...pkgForm, revisions_count: e.target.value })}
                    className={`${compactInputCls} font-mono`}
                  />
                </div>
                <input
                  type="text"
                  placeholder="Short description"
                  value={pkgForm.description}
                  onChange={(e) => setPkgForm({ ...pkgForm, description: e.target.value })}
                  className={`w-full ${compactInputCls}`}
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#121719] dark:bg-[#D4AF37] px-4 py-2 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] hover:bg-[#1E2528] dark:hover:bg-[#E2C05B] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Package
                </button>
              </form>
            </div>
          )}
        </div>

        {/* Services Table */}
        <div className="rounded-xl bg-white/95 dark:bg-[#121719] overflow-x-auto shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E5DEC9]/60 dark:border-[#D4AF37]/10 bg-[#EFE9DA]/80 dark:bg-[#0F1315] text-[#4B463D] dark:text-[#B5AFA4]">
              <tr>
                <th className="px-4 py-3 font-medium">Service</th>
                <th className="px-4 py-3 font-medium">Category</th>
                <th className="px-4 py-3 font-medium">Mode</th>
                <th className="px-4 py-3 font-medium text-right">Base Price</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFE9DA]/60 dark:divide-[#D4AF37]/10">
              {services.map((s) => (
                <tr key={s.id} className="hover:bg-[#FAF7F0] dark:hover:bg-[#171D20]">
                  <td className="px-4 py-3 font-medium text-[#14181A] dark:text-[#F5F0E6]">
                    {s.name}
                  </td>
                  <td className="px-4 py-3 text-[#4B463D] dark:text-[#B5AFA4]">
                    {s.category_name}
                  </td>
                  <td className="px-4 py-3 font-mono text-[#4B463D] dark:text-[#B5AFA4]">
                    {s.pricing_mode}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-[#14181A] dark:text-[#F5F0E6]">
                    {s.base_price !== null ? formatCurrency(s.base_price) : 'Quote'}
                  </td>
                  <td className="px-4 py-3 space-x-2">
                    <button
                      type="button"
                      onClick={() => handleToggleServiceFlag(s, 'is_published')}
                      className="underline text-[#14181A] dark:text-[#F5F0E6] cursor-pointer"
                    >
                      {s.is_published ? 'Published' : 'Unpublished'}
                    </button>
                    <span className="text-[#6E685D] dark:text-[#B5AFA4]">·</span>
                    <button
                      type="button"
                      onClick={() => handleToggleServiceFlag(s, 'is_available')}
                      className="underline text-[#4B463D] dark:text-[#B5AFA4] cursor-pointer"
                    >
                      {s.is_available ? 'Available' : 'Paused'}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-right space-x-3">
                    <button
                      type="button"
                      onClick={() => loadServiceIntoForm(s)}
                      className="font-medium text-[#8E6822] dark:text-[#D4AF37] hover:underline cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteService(s.id)}
                      className="text-red-700 dark:text-red-400 hover:underline cursor-pointer"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (section === 'products' || section === 'product-options') {
    const optProduct = products.find((p) => p.id === (selectedOptionProductId || products[0]?.id));
    const filteredProducts = products.filter((p) =>
      productStoreFilter === 'all' ? true : (p.store_section || 'studio') === productStoreFilter
    );
    return (
      <div className="space-y-8">
        <div className={cardCls}>
          <h2 className="font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
            {editingProductId ? 'Edit Product / Gift Item' : 'Create Product / Gift Store Item'}
          </h2>
          <form onSubmit={handleSaveProduct} className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className={labelCls}>Storefront Section</label>
              <select
                value={prodForm.store_section}
                onChange={(e) => {
                  const nextStore = e.target.value as 'studio' | 'gift_store';
                  const matchingCat = productCategories.find(
                    (c) => (c.store_section || 'studio') === nextStore
                  );
                  setProdForm({
                    ...prodForm,
                    store_section: nextStore,
                    currency: nextStore === 'gift_store' ? 'INR' : 'USD',
                    category_id: matchingCat ? matchingCat.id : prodForm.category_id,
                  });
                }}
                className={inputCls}
              >
                <option value="gift_store">Gift & Accessories Store (INR)</option>
                <option value="studio">Studio Custom Products (USD)</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Category</label>
              <select
                value={prodForm.category_id}
                onChange={(e) => setProdForm({ ...prodForm, category_id: Number(e.target.value) })}
                className={inputCls}
              >
                {productCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.store_section === 'gift_store' ? 'Gift Store' : 'Studio'})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Product Name *</label>
              <input
                type="text"
                required
                value={prodForm.name}
                onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Currency</label>
              <select
                value={prodForm.currency}
                onChange={(e) => setProdForm({ ...prodForm, currency: e.target.value })}
                className={inputCls}
              >
                <option value="INR">INR (₹)</option>
                <option value="USD">USD ($)</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Pricing Mode</label>
              <select
                value={prodForm.pricing_mode}
                onChange={(e) =>
                  setProdForm({
                    ...prodForm,
                    pricing_mode: e.target.value as CustomProduct['pricing_mode'],
                  })
                }
                className={inputCls}
              >
                <option value="fixed">Fixed Per Unit</option>
                <option value="calculated">Calculated (Base + Options)</option>
                <option value="quote_only">Request a Quote</option>
                <option value="unconfigured">Price Coming Soon</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Selling Price ({prodForm.currency})</label>
              <input
                type="number"
                step="0.01"
                value={prodForm.base_price}
                onChange={(e) => setProdForm({ ...prodForm, base_price: e.target.value })}
                className={`${inputCls} font-mono`}
              />
            </div>
            <div>
              <label className={labelCls}>Original MRP ({prodForm.currency})</label>
              <input
                type="number"
                step="0.01"
                placeholder="Optional strikethrough MRP"
                value={prodForm.original_price}
                onChange={(e) => setProdForm({ ...prodForm, original_price: e.target.value })}
                className={`${inputCls} font-mono`}
              />
            </div>
            <div>
              <label className={labelCls}>Stock Quantity</label>
              <input
                type="number"
                min={0}
                value={prodForm.stock_quantity}
                onChange={(e) => setProdForm({ ...prodForm, stock_quantity: e.target.value })}
                className={`${inputCls} font-mono`}
              />
            </div>
            <div>
              <label className={labelCls}>Min Quantity</label>
              <input
                type="number"
                min={1}
                value={prodForm.min_quantity}
                onChange={(e) => setProdForm({ ...prodForm, min_quantity: e.target.value })}
                className={`${inputCls} font-mono`}
              />
            </div>
            <div>
              <label className={labelCls}>Promo Discount (%)</label>
              <input
                type="number"
                min={0}
                max={90}
                value={prodForm.discount_percent}
                onChange={(e) => setProdForm({ ...prodForm, discount_percent: e.target.value })}
                className={`${inputCls} font-mono`}
              />
            </div>
            <div>
              <label className={labelCls}>Sizes (comma-separated)</label>
              <input
                type="text"
                placeholder="Standard, Large, 11oz"
                value={prodForm.sizesText}
                onChange={(e) => setProdForm({ ...prodForm, sizesText: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Colors (comma-separated)</label>
              <input
                type="text"
                placeholder="Black, Royal Gold, Ivory"
                value={prodForm.colorsText}
                onChange={(e) => setProdForm({ ...prodForm, colorsText: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Primary Photo</label>
              <label className="mt-1 flex cursor-pointer items-center justify-center gap-2 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs text-[#14181A] dark:text-[#F5F0E6] hover:border-[#D4AF37]">
                <Upload className="h-3.5 w-3.5 text-[#8E6822] dark:text-[#D4AF37]" />
                <span>{uploadingImg ? 'Uploading...' : 'Upload Main Image'}</span>
                <input
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp"
                  onChange={(e) => handleUploadPublicImage(e.target.files?.[0], 'product')}
                  className="sr-only"
                />
              </label>
            </div>
            <div className="md:col-span-2">
              <label className={labelCls}>Additional Gallery Angles</label>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <label className="flex cursor-pointer items-center gap-2 rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs text-[#14181A] dark:text-[#F5F0E6] hover:border-[#D4AF37]">
                  <Upload className="h-3.5 w-3.5 text-[#8E6822] dark:text-[#D4AF37]" />
                  <span>Add Gallery Angle</span>
                  <input
                    type="file"
                    accept=".png,.jpg,.jpeg,.webp"
                    onChange={(e) => handleUploadPublicImage(e.target.files?.[0], 'product_gallery')}
                    className="sr-only"
                  />
                </label>
                {prodForm.gallery_images.map((imgUrl, idx) => (
                  <div
                    key={`${imgUrl}-${idx}`}
                    className="relative h-10 w-10 overflow-hidden rounded border border-[#D4AF37]/30"
                  >
                    <img src={imgUrl} alt="" className="h-full w-full object-cover" />
                    <button
                      type="button"
                      onClick={() =>
                        setProdForm((p) => ({
                          ...p,
                          gallery_images: p.gallery_images.filter((_, i) => i !== idx),
                        }))
                      }
                      aria-label="Remove angle"
                      className="absolute inset-0 flex items-center justify-center bg-black/55 text-[10px] font-bold text-white opacity-0 hover:opacity-100 cursor-pointer"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            </div>
            <div className="md:col-span-3">
              <label className={labelCls}>Description</label>
              <textarea
                rows={2}
                value={prodForm.description}
                onChange={(e) => setProdForm({ ...prodForm, description: e.target.value })}
                className={inputCls}
              />
            </div>
            <div className="md:col-span-3 flex flex-wrap items-center gap-5 text-xs text-[#14181A] dark:text-[#DFD9CE]">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prodForm.is_featured}
                  onChange={(e) => setProdForm({ ...prodForm, is_featured: e.target.checked })}
                />
                <span>Featured</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prodForm.is_bestseller}
                  onChange={(e) => setProdForm({ ...prodForm, is_bestseller: e.target.checked })}
                />
                <span>Bestseller</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prodForm.is_trending}
                  onChange={(e) => setProdForm({ ...prodForm, is_trending: e.target.checked })}
                />
                <span>Trending Gift</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prodForm.is_new_arrival}
                  onChange={(e) => setProdForm({ ...prodForm, is_new_arrival: e.target.checked })}
                />
                <span>New Arrival</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prodForm.is_special_offer}
                  onChange={(e) => setProdForm({ ...prodForm, is_special_offer: e.target.checked })}
                />
                <span>Special Offer</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prodForm.allow_photo_upload}
                  onChange={(e) => setProdForm({ ...prodForm, allow_photo_upload: e.target.checked })}
                />
                <span>Photo Upload Enabled</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prodForm.allow_custom_text}
                  onChange={(e) => setProdForm({ ...prodForm, allow_custom_text: e.target.checked })}
                />
                <span>Custom Text Enabled</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prodForm.is_published}
                  onChange={(e) => setProdForm({ ...prodForm, is_published: e.target.checked })}
                />
                <span>Published</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prodForm.is_available}
                  onChange={(e) => setProdForm({ ...prodForm, is_available: e.target.checked })}
                />
                <span>Available</span>
              </label>
            </div>
            <div className="md:col-span-3 flex gap-3">
              <button type="submit" className={primaryBtnCls}>
                {editingProductId ? 'Save Product' : 'Create Product'}
              </button>
              {editingProductId && (
                <button
                  type="button"
                  onClick={() => setEditingProductId(null)}
                  className={secondaryBtnCls}
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        </div>

        {/* Product Customization Options Manager */}
        <div className={`${cardCls} space-y-5`}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
              Product Customization Options
            </h2>
            <select
              value={optProduct?.id || ''}
              onChange={(e) => setSelectedOptionProductId(Number(e.target.value))}
              className="rounded-md border border-[#D8CEB8] dark:border-[#D4AF37]/30 bg-white dark:bg-[#0A0D0E] px-3 py-2 text-sm text-[#14181A] dark:text-[#F5F0E6] focus:border-[#D4AF37] focus:outline-none"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          {optProduct && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="space-y-2.5">
                {(optProduct.options || []).map((opt) => (
                  <div
                    key={opt.id}
                    className="flex items-start justify-between rounded-xl bg-[#FAF7F0]/90 dark:bg-[#0A0D0E] p-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                        {opt.option_label}{' '}
                        <span className="font-mono text-[#6E685D] dark:text-[#B5AFA4]">
                          ({opt.option_type})
                        </span>
                      </p>
                      {opt.choices.length > 0 && (
                        <p className="mt-1 text-[#4B463D] dark:text-[#B5AFA4]">
                          {opt.choices.map((c) => `${c.label} (+$${c.priceDelta})`).join(' · ')}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/admin/product-options/${opt.id}`, { method: 'DELETE' });
                        onSuccess('Option deleted.');
                        await onRefresh();
                      }}
                      className="text-red-700 dark:text-red-400 p-1 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>

              <form
                onSubmit={handleAddProductOption}
                className="space-y-3 rounded-xl bg-[#FAF7F0]/90 dark:bg-[#0A0D0E] p-4"
              >
                <p className="text-xs font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                  Add Customization Option
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="Option Label (e.g. Paper Weight)"
                    value={optForm.option_label}
                    onChange={(e) => setOptForm({ ...optForm, option_label: e.target.value })}
                    className={compactInputCls}
                  />
                  <select
                    value={optForm.option_type}
                    onChange={(e) =>
                      setOptForm({
                        ...optForm,
                        option_type: e.target.value as typeof optForm.option_type,
                      })
                    }
                    className={compactInputCls}
                  >
                    <option value="select">Dropdown Select</option>
                    <option value="color">Color Swatches</option>
                    <option value="text">Personalization Text</option>
                    <option value="number">Number Input</option>
                  </select>
                </div>
                {(optForm.option_type === 'select' || optForm.option_type === 'color') && (
                  <div>
                    <label className="block text-[11px] text-[#4B463D] dark:text-[#B5AFA4]">
                      Choices (one per line: Label|value|priceDelta|optionalHex)
                    </label>
                    <textarea
                      rows={3}
                      value={optForm.choicesText}
                      onChange={(e) => setOptForm({ ...optForm, choicesText: e.target.value })}
                      className={`mt-1 w-full font-mono ${compactInputCls}`}
                    />
                  </div>
                )}
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#121719] dark:bg-[#D4AF37] px-4 py-2 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] hover:bg-[#1E2528] dark:hover:bg-[#E2C05B] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Option
                </button>
              </form>
            </div>
          )}
        </div>

        {/* Products List */}
        <div className="rounded-xl bg-white/95 dark:bg-[#121719] overflow-x-auto shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5DEC9]/60 dark:border-[#D4AF37]/10 px-4 py-3">
            <p className="text-xs font-semibold text-[#14181A] dark:text-[#F5F0E6]">
              All Catalog Products ({filteredProducts.length})
            </p>
            <div className="flex items-center gap-2 text-xs">
              {(['all', 'gift_store', 'studio'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setProductStoreFilter(tab)}
                  className={`rounded-md px-2.5 py-1 font-medium cursor-pointer ${
                    productStoreFilter === tab
                      ? 'bg-[#121719] dark:bg-[#D4AF37] text-[#F5F0E6] dark:text-[#0A0D0E]'
                      : 'bg-[#FAF7F0] dark:bg-[#0A0D0E] text-[#4B463D] dark:text-[#B5AFA4]'
                  }`}
                >
                  {tab === 'all' ? 'All' : tab === 'gift_store' ? 'Gift Store' : 'Studio'}
                </button>
              ))}
            </div>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E5DEC9]/60 dark:border-[#D4AF37]/10 bg-[#EFE9DA]/80 dark:bg-[#0F1315] text-[#4B463D] dark:text-[#B5AFA4]">
              <tr>
                <th className="px-4 py-3 font-medium">Product</th>
                <th className="px-4 py-3 font-medium">Store & Category</th>
                <th className="px-4 py-3 font-medium">Stock</th>
                <th className="px-4 py-3 font-medium text-right">Price</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFE9DA]/60 dark:divide-[#D4AF37]/10">
              {filteredProducts.map((p) => (
                <tr key={p.id} className="hover:bg-[#FAF7F0] dark:hover:bg-[#171D20]">
                  <td className="px-4 py-3 font-medium text-[#14181A] dark:text-[#F5F0E6]">
                    {p.name}
                  </td>
                  <td className="px-4 py-3 text-[#4B463D] dark:text-[#B5AFA4]">
                    <span className="mr-2 rounded bg-[#D4AF37]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#8E6822] dark:text-[#D4AF37]">
                      {p.store_section === 'gift_store' ? 'Gift Store' : 'Studio'}
                    </span>
                    {p.category_name}
                  </td>
                  <td className="px-4 py-3 font-mono tabular-nums text-[#4B463D] dark:text-[#B5AFA4]">
                    {p.stock_quantity ?? 25}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-[#14181A] dark:text-[#F5F0E6]">
                    {p.base_price !== null
                      ? formatCurrency(p.base_price, p.currency || 'USD')
                      : 'Quote'}
                    {p.original_price && p.base_price !== null && p.original_price > p.base_price && (
                      <span className="ml-1.5 line-through text-[11px] text-[#6E685D] dark:text-[#B5AFA4]">
                        {formatCurrency(p.original_price, p.currency || 'USD')}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 space-x-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/admin/products/${p.id}`, {
                          method: 'PUT',
                          json: { is_published: p.is_published ? 0 : 1 },
                        });
                        await onRefresh();
                      }}
                      className="underline text-[#14181A] dark:text-[#F5F0E6] cursor-pointer"
                    >
                      {p.is_published ? 'Published' : 'Unpublished'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/admin/products/${p.id}`, {
                          method: 'PUT',
                          json: { is_available: p.is_available ? 0 : 1 },
                        });
                        await onRefresh();
                      }}
                      className="underline text-[#8E6822] dark:text-[#D4AF37] cursor-pointer"
                    >
                      {p.is_available ? 'In Stock' : 'Hidden'}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-right space-x-3">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingProductId(p.id);
                        setProdForm({
                          category_id: p.category_id,
                          store_section: p.store_section === 'gift_store' ? 'gift_store' : 'studio',
                          currency: p.currency || (p.store_section === 'gift_store' ? 'INR' : 'USD'),
                          name: p.name,
                          description: p.description,
                          image_url: p.image_url || '',
                          gallery_images: Array.isArray(p.gallery_images) ? p.gallery_images : [],
                          pricing_mode: p.pricing_mode,
                          base_price: p.base_price !== null ? String(p.base_price) : '',
                          original_price: p.original_price ? String(p.original_price) : '',
                          min_quantity: String(p.min_quantity),
                          stock_quantity: String(p.stock_quantity ?? 25),
                          delivery_days: p.delivery_days ? String(p.delivery_days) : '',
                          express_delivery_available: p.express_delivery_available === 1,
                          express_delivery_fee: String(p.express_delivery_fee),
                          discount_percent: String(p.discount_percent ?? 0),
                          sizesText: Array.isArray(p.sizes) ? p.sizes.join(', ') : '',
                          colorsText: Array.isArray(p.colors) ? p.colors.join(', ') : '',
                          is_featured: p.is_featured === 1,
                          is_bestseller: p.is_bestseller === 1,
                          is_trending: p.is_trending === 1,
                          is_new_arrival: p.is_new_arrival === 1,
                          is_special_offer: p.is_special_offer === 1,
                          allow_photo_upload: p.allow_photo_upload === 1,
                          allow_custom_text: p.allow_custom_text === 1,
                          is_published: p.is_published === 1,
                          is_available: p.is_available === 1,
                        });
                      }}
                      className="text-[#8E6822] dark:text-[#D4AF37] hover:underline cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/admin/products/${p.id}`, { method: 'DELETE' });
                        onSuccess('Product deleted.');
                        await onRefresh();
                      }}
                      className="text-red-700 dark:text-red-400 hover:underline cursor-pointer"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Gift Store Product Reviews Moderation */}
        <div className={`${cardCls} space-y-4`}>
          <h2 className="font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
            Customer Product Reviews ({productReviews.length})
          </h2>
          {productReviews.length === 0 ? (
            <p className="text-xs text-[#6E685D] dark:text-[#B5AFA4]">
              No customer product reviews have been submitted yet.
            </p>
          ) : (
            <div className="space-y-2.5">
              {productReviews.map((rev) => (
                <div
                  key={rev.id}
                  className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-[#D8CEB8]/60 dark:border-[#D4AF37]/15 bg-[#FAF7F0] dark:bg-[#0A0D0E] p-3 text-xs"
                >
                  <div className="space-y-1 max-w-2xl">
                    <p className="font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                      {rev.product_name || `Product #${rev.product_id}`} · {rev.rating}/5 Stars ·{' '}
                      {rev.customer_name}
                    </p>
                    {rev.title && (
                      <p className="font-medium text-[#8E6822] dark:text-[#D4AF37]">{rev.title}</p>
                    )}
                    <p className="text-[#4B463D] dark:text-[#B5AFA4]">{rev.comment}</p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/admin/product-reviews/${rev.id}`, {
                          method: 'PATCH',
                          json: { is_published: rev.is_published ? 0 : 1 },
                        });
                        onSuccess('Review visibility updated.');
                        await onRefresh();
                      }}
                      className="underline text-[#8E6822] dark:text-[#D4AF37] cursor-pointer"
                    >
                      {rev.is_published ? 'Published (Hide)' : 'Hidden (Publish)'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/admin/product-reviews/${rev.id}`, { method: 'DELETE' });
                        onSuccess('Review deleted.');
                        await onRefresh();
                      }}
                      className="text-red-700 dark:text-red-400 hover:underline cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (section === 'categories') {
    const handleAddCategory = async (e: FormEvent) => {
      e.preventDefault();
      try {
        const endpoint =
          newCatType === 'service'
            ? '/api/admin/service-categories'
            : '/api/admin/product-categories';
        await apiFetch(endpoint, {
          method: 'POST',
          json: {
            name: newCatName,
            description: newCatDesc,
            ...(newCatType === 'product' ? { store_section: newCatStoreSection } : {}),
            is_active: true,
          },
        });
        setNewCatName('');
        setNewCatDesc('');
        onSuccess('Category created.');
        await onRefresh();
      } catch (err) {
        onError(err instanceof Error ? err.message : 'Failed to create category.');
      }
    };

    return (
      <div className="space-y-8">
        <form
          onSubmit={handleAddCategory}
          className={`${cardCls} grid grid-cols-1 gap-4 md:grid-cols-5 items-end`}
        >
          <div>
            <label className={labelCls}>Category Type</label>
            <select
              value={newCatType}
              onChange={(e) => setNewCatType(e.target.value as 'service' | 'product')}
              className={inputCls}
            >
              <option value="service">Service Category</option>
              <option value="product">Custom Product Category</option>
            </select>
          </div>
          {newCatType === 'product' && (
            <div>
              <label className={labelCls}>Storefront Section</label>
              <select
                value={newCatStoreSection}
                onChange={(e) =>
                  setNewCatStoreSection(e.target.value as 'studio' | 'gift_store')
                }
                className={inputCls}
              >
                <option value="gift_store">Gift & Accessories Store</option>
                <option value="studio">Studio Custom Products</option>
              </select>
            </div>
          )}
          <div>
            <label className={labelCls}>Name *</label>
            <input
              type="text"
              required
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              className={inputCls}
            />
          </div>
          <div className={newCatType === 'product' ? '' : 'md:col-span-2'}>
            <label className={labelCls}>Description</label>
            <input
              type="text"
              value={newCatDesc}
              onChange={(e) => setNewCatDesc(e.target.value)}
              className={inputCls}
            />
          </div>
          <button type="submit" className={primaryBtnCls}>
            Add Category
          </button>
        </form>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className={`${cardCls} space-y-3`}>
            <h3 className="font-display text-xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
              Service Categories
            </h3>
            {serviceCategories.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between border-b border-[#EFE9DA] dark:border-[#D4AF37]/15 pb-2 text-xs"
              >
                <div>
                  <p className="font-semibold text-[#14181A] dark:text-[#F5F0E6]">{c.name}</p>
                  <p className="text-[#6E685D] dark:text-[#B5AFA4]">{c.description}</p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await apiFetch(`/api/admin/service-categories/${c.id}`, {
                      method: 'PUT',
                      json: { ...c, is_active: c.is_active ? 0 : 1 },
                    });
                    await onRefresh();
                  }}
                  className="underline text-[#8E6822] dark:text-[#D4AF37] cursor-pointer shrink-0 ml-3"
                >
                  {c.is_active ? 'Enabled' : 'Disabled'}
                </button>
              </div>
            ))}
          </div>

          <div className={`${cardCls} space-y-3`}>
            <h3 className="font-display text-xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
              Product & Gift Store Categories
            </h3>
            {productCategories.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between border-b border-[#EFE9DA] dark:border-[#D4AF37]/15 pb-2 text-xs"
              >
                <div>
                  <p className="font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                    {c.name}{' '}
                    <span className="ml-1.5 rounded bg-[#D4AF37]/15 px-1.5 py-0.5 text-[10px] font-medium text-[#8E6822] dark:text-[#D4AF37]">
                      {c.store_section === 'gift_store' ? 'Gift Store' : 'Studio'}
                    </span>
                  </p>
                  <p className="text-[#6E685D] dark:text-[#B5AFA4]">{c.description}</p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await apiFetch(`/api/admin/product-categories/${c.id}`, {
                      method: 'PUT',
                      json: { ...c, is_active: c.is_active ? 0 : 1 },
                    });
                    await onRefresh();
                  }}
                  className="underline text-[#8E6822] dark:text-[#D4AF37] cursor-pointer shrink-0 ml-3"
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

  // Portfolio Management
  return (
    <div className="space-y-8">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await apiFetch('/api/admin/portfolio', {
              method: 'POST',
              json: portForm,
            });
            setPortForm({
              title: '',
              category: 'Book Cover Design',
              client_label: 'Studio Specimen',
              description: '',
              image_url: '',
              is_placeholder: false,
            });
            onSuccess('Portfolio item published.');
            await onRefresh();
          } catch (err) {
            onError(err instanceof Error ? err.message : 'Failed to save portfolio item.');
          }
        }}
        className={`${cardCls} grid grid-cols-1 gap-4 md:grid-cols-3`}
      >
        <div className="md:col-span-3">
          <h2 className="font-display text-2xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
            Add Portfolio Project
          </h2>
        </div>
        <input
          type="text"
          required
          placeholder="Project Title"
          value={portForm.title}
          onChange={(e) => setPortForm({ ...portForm, title: e.target.value })}
          className={compactInputCls}
        />
        <input
          type="text"
          required
          placeholder="Category"
          value={portForm.category}
          onChange={(e) => setPortForm({ ...portForm, category: e.target.value })}
          className={compactInputCls}
        />
        <label className="flex cursor-pointer items-center justify-center gap-2 rounded-md border border-[#D8CEB8]/70 dark:border-[#D4AF37]/20 bg-[#FAF7F0] dark:bg-[#0A0D0E] px-3 py-2 text-xs text-[#14181A] dark:text-[#F5F0E6] hover:border-[#D4AF37]">
          <Upload className="h-3.5 w-3.5 text-[#8E6822] dark:text-[#D4AF37]" />
          <span>
            {portForm.image_url
              ? 'Image Uploaded'
              : uploadingImg
                ? 'Uploading...'
                : 'Upload Portfolio Image'}
          </span>
          <input
            type="file"
            accept=".png,.jpg,.jpeg,.webp"
            onChange={(e) => handleUploadPublicImage(e.target.files?.[0], 'portfolio')}
            className="sr-only"
          />
        </label>
        <input
          type="text"
          placeholder="Client / Specimen Label"
          value={portForm.client_label}
          onChange={(e) => setPortForm({ ...portForm, client_label: e.target.value })}
          className={compactInputCls}
        />
        <input
          type="text"
          placeholder="Description"
          value={portForm.description}
          onChange={(e) => setPortForm({ ...portForm, description: e.target.value })}
          className={`md:col-span-2 ${compactInputCls}`}
        />
        <div className="md:col-span-3 flex flex-wrap items-center justify-between gap-4">
          <label className="flex items-center gap-2 text-xs text-[#14181A] dark:text-[#DFD9CE] cursor-pointer">
            <input
              type="checkbox"
              checked={portForm.is_placeholder}
              onChange={(e) => setPortForm({ ...portForm, is_placeholder: e.target.checked })}
            />
            <span>Mark as Placeholder (when no artwork image is uploaded yet)</span>
          </label>
          <button type="submit" className={primaryBtnCls}>
            Publish Portfolio Item
          </button>
        </div>
      </form>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {portfolio.map((item) => (
          <div
            key={item.id}
            className="rounded-xl bg-white/95 dark:bg-[#121719] p-4 space-y-2 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]"
          >
            <p className="text-xs text-[#8E6822] dark:text-[#D4AF37]">{item.category}</p>
            <p className="font-semibold text-sm text-[#14181A] dark:text-[#F5F0E6]">{item.title}</p>
            <p className="text-xs text-[#4B463D] dark:text-[#B5AFA4] line-clamp-2">
              {item.description}
            </p>
            <button
              type="button"
              onClick={async () => {
                await apiFetch(`/api/admin/portfolio/${item.id}`, { method: 'DELETE' });
                onSuccess('Portfolio item deleted.');
                await onRefresh();
              }}
              className="text-xs text-red-700 dark:text-red-400 hover:underline cursor-pointer"
            >
              Remove
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
