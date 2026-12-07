import { useState } from 'react';
import { Check, Copy, Eye, Heart, Lock, ShoppingBag, Sparkles, Star } from 'lucide-react';
import type { AiPrompt } from '../../shared/promptTypes.ts';

interface PromptCardProps {
  prompt: AiPrompt;
  isWishlisted: boolean;
  onToggleWishlist: (promptId: number) => void;
  onPreview: (prompt: AiPrompt) => void;
  onBuy: (prompt: AiPrompt) => void;
  onCopySuccess?: (prompt: AiPrompt) => void;
}

export function PromptCard({
  prompt,
  isWishlisted,
  onToggleWishlist,
  onPreview,
  onBuy,
  onCopySuccess,
}: PromptCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [copied, setCopied] = useState(false);

  const canCopy = Boolean(prompt.is_unlocked && prompt.full_prompt && !prompt.is_locked);

  const handleCopy = async () => {
    if (!canCopy || !prompt.full_prompt) return;
    try {
      await navigator.clipboard.writeText(prompt.full_prompt);
      setCopied(true);
      onCopySuccess?.(prompt);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // fallback ignore
    }
  };

  return (
    <article className="gc-card-swipe group flex flex-col justify-between rounded-xl bg-white/95 dark:bg-[#121719] shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)] overflow-hidden">
      <div>
        <div
          onClick={() => onPreview(prompt)}
          className="relative aspect-[4/3] w-full overflow-hidden bg-[#0F1315] cursor-pointer"
        >
          {prompt.preview_image && !imgFailed ? (
            <img
              src={prompt.preview_image}
              alt={prompt.title}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center p-6 text-center text-[#F5F0E6]">
              <Sparkles className="h-8 w-8 mb-2 text-[#D4AF37]" />
              <p className="text-xs font-medium tracking-wider uppercase">{prompt.platform_name}</p>
            </div>
          )}

          <div className="absolute top-3 right-3 flex items-center gap-1.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleWishlist(prompt.id);
              }}
              aria-label={isWishlisted ? 'Remove from favourite prompts' : 'Save to favourite prompts'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#FAF7F0]/95 dark:bg-[#0A0D0E]/90 text-[#14181A] dark:text-[#F5F0E6] hover:text-[#D4AF37] cursor-pointer transition-colors"
            >
              <Heart
                className={`h-4 w-4 ${isWishlisted ? 'fill-[#D4AF37] text-[#D4AF37]' : 'text-[#14181A] dark:text-[#F5F0E6]'}`}
              />
            </button>
          </div>

          <div className="absolute inset-x-0 bottom-0 bg-[#0A0D0E]/90 px-3.5 py-2 flex items-center justify-between text-[11px] font-medium text-[#F5F0E6]">
            <span className="truncate">
              {prompt.platform_name} · {prompt.version}
            </span>
            <span className="tabular-nums shrink-0 text-[#D4AF37]">
              {prompt.is_free === 1 ? 'Free' : `₹${prompt.price}`}
            </span>
          </div>
        </div>

        <div className="p-5 space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[#6E685D] dark:text-[#B5AFA4]">
            <span className="truncate">
              {prompt.category_name} · {prompt.difficulty}
            </span>
            <span className="inline-flex items-center gap-1 shrink-0 tabular-nums text-[#14181A] dark:text-[#F5F0E6]">
              <Star className="h-3.5 w-3.5 fill-[#D4AF37] text-[#D4AF37]" />
              {prompt.rating_avg.toFixed(1)} ({prompt.rating_count})
            </span>
          </div>

          <h3
            onClick={() => onPreview(prompt)}
            className="font-display text-lg font-semibold leading-snug text-[#14181A] dark:text-[#F5F0E6] group-hover:text-[#8E6822] dark:group-hover:text-[#D4AF37] transition-colors cursor-pointer"
          >
            {prompt.title}
          </h3>

          <p className="text-xs leading-relaxed text-[#4B463D] dark:text-[#B5AFA4] line-clamp-2">
            {prompt.short_description}
          </p>

          <p className="text-[11px] text-[#8E6822] dark:text-[#DFC089] font-medium truncate">
            DNA: {[prompt.purpose, prompt.dna_settings?.aspectRatio, prompt.dna_settings?.lighting]
              .filter(Boolean)
              .join(' · ') || prompt.expected_output}
          </p>
        </div>
      </div>

      <div className="px-5 py-3.5 flex items-center justify-between gap-2 bg-[#FAF7F0] dark:bg-[#0F1315]">
        <button
          type="button"
          onClick={() => onPreview(prompt)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#14181A] dark:text-[#F5F0E6] hover:text-[#8E6822] dark:hover:text-[#D4AF37] cursor-pointer whitespace-nowrap shrink-0"
        >
          <Eye className="h-3.5 w-3.5" />
          <span>Preview Details</span>
        </button>

        {canCopy ? (
          <button
            type="button"
            onClick={handleCopy}
            className="royal-cta-primary gc-swipe-glow inline-flex items-center gap-1.5 rounded-lg bg-[#121719] dark:bg-[#D4AF37] px-3.5 py-1.5 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] hover:bg-[#1E2528] dark:hover:bg-[#E2C05B] cursor-pointer whitespace-nowrap shrink-0"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Copied' : 'Copy Prompt'}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onBuy(prompt)}
            className="royal-cta-primary gc-swipe-glow inline-flex items-center gap-1.5 rounded-lg bg-[#121719] dark:bg-[#D4AF37] px-3.5 py-1.5 text-xs font-medium text-[#F5F0E6] dark:text-[#0A0D0E] hover:bg-[#1E2528] dark:hover:bg-[#E2C05B] cursor-pointer whitespace-nowrap shrink-0 tabular-nums"
          >
            <Lock className="h-3 w-3" />
            <ShoppingBag className="h-3.5 w-3.5" />
            <span>Buy ₹{prompt.price}</span>
          </button>
        )}
      </div>
    </article>
  );
}
