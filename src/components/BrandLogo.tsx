import { useTheme } from '../lib/theme.tsx';

export const DEFAULT_BRAND_LOGO = '/assets/aistudio/Selected_photo_260393ef.jfif';

interface BrandLogoProps {
  src?: string | null;
  alt: string;
  sizeClass?: string;
  interactive?: boolean;
  className?: string;
}

export function BrandLogo({
  src,
  alt,
  sizeClass = 'h-9 w-9',
  interactive = false,
  className = '',
}: BrandLogoProps) {
  const { theme } = useTheme();
  const resolvedSrc = (src || '').trim() || DEFAULT_BRAND_LOGO;
  const isDark = theme === 'dark';

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center rounded-xl overflow-hidden transition-all duration-300 ${sizeClass} ${
        isDark
          ? 'bg-[#090B0C] p-[2px] ring-1 ring-[#D4AF37]/75 shadow-[0_0_16px_rgba(212,175,55,0.28)]'
          : 'bg-gradient-to-br from-[#FBF6EA] via-[#EFE0BA] to-[#C89D54] p-[2px] ring-1 ring-[#8E6822]/50 shadow-[0_4px_12px_rgba(142,104,34,0.2)]'
      } ${interactive ? 'group-hover:scale-105' : ''} ${className}`}
    >
      <img
        src={resolvedSrc}
        alt={alt}
        className={`h-full w-full rounded-[9px] object-cover transition-all duration-300 ${
          isDark
            ? 'brightness-105 contrast-105'
            : 'brightness-[1.06] contrast-[0.98] saturate-[1.04]'
        }`}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 rounded-xl transition-opacity duration-300 ${
          isDark
            ? 'ring-1 ring-inset ring-[#D4AF37]/30'
            : 'bg-gradient-to-tr from-transparent via-transparent to-[#FFF9EB]/22 ring-1 ring-inset ring-[#FFF8E7]/60'
        }`}
      />
    </span>
  );
}
