import { ArrowRight, Columns, Trash2 } from 'lucide-react';
import { StudioMedia } from '../components/StudioMedia.tsx';
import { useCartWishlist } from '../lib/cartContext.tsx';
import { getProductPriceSummary } from '../lib/priceDisplay.ts';
import { formatCurrency } from '../shared/pricing.ts';
import type { CustomProduct } from '../shared/types.ts';

interface CompareProductsPageProps {
  products: CustomProduct[];
  onNavigate: (path: string) => void;
}

export function CompareProductsPage({ products, onNavigate }: CompareProductsPageProps) {
  const { compareIds, toggleCompare, clearCompare } = useCartWishlist();
  const selected = products.filter((p) => compareIds.includes(p.id));

  return (
    <div className="w-full">
      <section className="royal-band-charcoal">
        <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-12 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#8E6822] dark:text-[#D4AF37]">
              Specification Matrix
            </p>
            <h1 className="mt-1 font-display text-4xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
              Compare Custom-Made Products
            </h1>
          </div>
          {selected.length > 0 && (
            <button
              type="button"
              onClick={clearCompare}
              className="text-xs text-[#6E685D] hover:text-red-600 dark:text-[#B5AFA4] cursor-pointer"
            >
              Clear Comparison
            </button>
          )}
        </div>
      </section>

      <section className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-12">
        {selected.length === 0 ? (
          <div className="py-16 text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-white dark:bg-[#121719] text-[#8E6822] dark:text-[#D4AF37] shadow-sm">
              <Columns className="h-5 w-5" />
            </div>
            <p className="font-display text-2xl font-semibold">No Products Selected to Compare</p>
            <p className="mx-auto max-w-md text-sm text-[#4B463D] dark:text-[#B5AFA4]">
              Select up to 4 custom-made products from the catalog to compare dimensions, pricing modes, delivery lead times, and customization options side-by-side.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/products')}
              className="rounded-lg bg-[#121719] dark:bg-[#D4AF37] px-5 py-2.5 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
            >
              Browse Custom Products
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl bg-white/95 dark:bg-[#121719] shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead className="bg-[#FAF7F0]/80 dark:bg-[#0F1315]">
                <tr>
                  <th className="w-44 p-4 font-semibold uppercase tracking-wider text-[#6E685D] dark:text-[#B5AFA4]">
                    Specification
                  </th>
                  {selected.map((p) => (
                    <th key={p.id} className="p-4 align-top">
                      <div className="space-y-2.5">
                        <div className="overflow-hidden rounded-lg">
                          <StudioMedia
                            src={p.image_url}
                            alt={p.name}
                            title={p.name}
                            aspectClass="aspect-[4/3]"
                          />
                        </div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-[11px] font-normal text-[#8E6822] dark:text-[#D4AF37]">
                              {p.category_name}
                            </p>
                            <p className="font-display text-base font-semibold text-[#14181A] dark:text-[#F5F0E6]">
                              {p.name}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleCompare(p.id)}
                            aria-label={`Remove ${p.name}`}
                            className="text-[#6E685D] hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr className="odd:bg-transparent even:bg-[#FAF7F0]/50 dark:even:bg-[#0F1315]/60">
                  <td className="p-4 font-semibold">Pricing</td>
                  {selected.map((p) => (
                    <td key={p.id} className="p-4 font-mono font-semibold tabular-nums">
                      {getProductPriceSummary(p).headline}
                    </td>
                  ))}
                </tr>
                <tr className="odd:bg-transparent even:bg-[#FAF7F0]/50 dark:even:bg-[#0F1315]/60">
                  <td className="p-4 font-semibold">Minimum Quantity</td>
                  {selected.map((p) => (
                    <td key={p.id} className="p-4 tabular-nums">
                      {p.min_quantity} unit(s)
                    </td>
                  ))}
                </tr>
                <tr className="odd:bg-transparent even:bg-[#FAF7F0]/50 dark:even:bg-[#0F1315]/60">
                  <td className="p-4 font-semibold">Standard Turnaround</td>
                  {selected.map((p) => (
                    <td key={p.id} className="p-4 tabular-nums">
                      {p.delivery_days ? `${p.delivery_days} business days` : 'Confirmed upon review'}
                    </td>
                  ))}
                </tr>
                <tr className="odd:bg-transparent even:bg-[#FAF7F0]/50 dark:even:bg-[#0F1315]/60">
                  <td className="p-4 font-semibold">Express Option</td>
                  {selected.map((p) => (
                    <td key={p.id} className="p-4 tabular-nums">
                      {p.express_delivery_available
                        ? `Available (+${formatCurrency(p.express_delivery_fee)})`
                        : 'Standard Only'}
                    </td>
                  ))}
                </tr>
                <tr className="odd:bg-transparent even:bg-[#FAF7F0]/50 dark:even:bg-[#0F1315]/60">
                  <td className="p-4 font-semibold">Customizable Attributes</td>
                  {selected.map((p) => (
                    <td key={p.id} className="p-4 text-[#4B463D] dark:text-[#B5AFA4]">
                      {p.options && p.options.length > 0
                        ? p.options.map((o) => o.option_label).join(' · ')
                        : 'Custom instructions & artwork upload'}
                    </td>
                  ))}
                </tr>
                <tr className="odd:bg-transparent even:bg-[#FAF7F0]/50 dark:even:bg-[#0F1315]/60">
                  <td className="p-4 font-semibold">Action</td>
                  {selected.map((p) => (
                    <td key={p.id} className="p-4">
                      <button
                        type="button"
                        onClick={() => onNavigate(`/products/${p.slug}`)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#121719] dark:bg-[#D4AF37] px-3.5 py-2 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] cursor-pointer"
                      >
                        <span>Customize</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
