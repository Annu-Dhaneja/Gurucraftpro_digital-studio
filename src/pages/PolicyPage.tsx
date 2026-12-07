import { ArrowLeft } from 'lucide-react';
import type { PoliciesSettings } from '../shared/types.ts';

interface PolicyPageProps {
  policyType: string;
  policiesSettings: PoliciesSettings;
  onNavigate: (path: string) => void;
}

const POLICY_META: Record<string, { title: string; key: keyof PoliciesSettings }> = {
  privacy: { title: 'Privacy Policy', key: 'privacyPolicy' },
  terms: { title: 'Terms & Conditions', key: 'termsConditions' },
  refunds: { title: 'Refund & Cancellation Policy', key: 'refundCancellation' },
  shipping: { title: 'Shipping & Delivery Policy', key: 'shippingDelivery' },
};

export function PolicyPage({ policyType, policiesSettings, onNavigate }: PolicyPageProps) {
  const meta = POLICY_META[policyType] || POLICY_META.terms;
  const content = policiesSettings[meta.key] || '';

  return (
    <div className="w-full">
      <section className="royal-band-charcoal">
        <div className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-12 space-y-5">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8E6822] dark:text-[#D4AF37] hover:underline cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Return to Studio</span>
          </button>

          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#8E6822] dark:text-[#D4AF37]">
              BookCraft Studio Policies · GurucraftPro
            </p>
            <h1 className="mt-2 font-display text-4xl font-semibold text-[#14181A] dark:text-[#F5F0E6]">
              {meta.title}
            </h1>
          </div>

          <div className="flex flex-wrap gap-2.5 text-xs pt-2">
            {Object.entries(POLICY_META).map(([slug, info]) => (
              <button
                key={slug}
                type="button"
                onClick={() => onNavigate(`/policies/${slug}`)}
                className={`rounded-lg px-3.5 py-2 cursor-pointer transition-colors ${
                  policyType === slug
                    ? 'bg-[#121719] text-[#F5F0E6] dark:bg-[#D4AF37] dark:text-[#0A0D0E] font-medium shadow-sm'
                    : 'bg-white/90 dark:bg-[#171D20] text-[#4B463D] dark:text-[#B5AFA4] hover:text-[#14181A] dark:hover:text-[#F5F0E6]'
                }`}
              >
                {info.title}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="w-full max-w-full px-4 sm:px-6 lg:px-8 py-12">
        <div className="max-w-4xl rounded-xl bg-white/95 dark:bg-[#121719] p-6 sm:p-8 space-y-4 shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]">
          {content.split('\n\n').map((para, idx) => (
            <p
              key={idx}
              className="text-sm leading-relaxed text-[#14181A] dark:text-[#DFD9CE] whitespace-pre-line"
            >
              {para}
            </p>
          ))}
        </div>
      </section>
    </div>
  );
}
