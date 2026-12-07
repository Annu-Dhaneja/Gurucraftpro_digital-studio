export type RoyalButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type RoyalCardVariant = 'surface' | 'heroFeature' | 'elevated' | 'quiet';

export interface RoyalThemeTokens {
  name: string;
  colors: {
    obsidianBg: string;
    charcoalBg: string;
    obsidianTeal: string;
    cardSurface: string;
    elevatedSurface: string;
    royalGold: string;
    antiqueBrass: string;
    royalGoldHover: string;
    champagneHighlight: string;
    deepPeach: string;
    royalPurple: string;
    ivoryText: string;
    stoneSecondaryText: string;
    stoneMutedText: string;
    borderSubtle: string;
    borderGoldSubtle: string;
    lightCanvas: string;
    lightSecondary: string;
    lightInk: string;
    lightBrassAccent: string;
  };
  typography: {
    displayFont: string;
    editorialFont: string;
    sansFont: string;
    monoFont: string;
  };
  spacing: {
    sectionPaddingY: string;
    containerMaxWidth: string;
    horizontalPadding: string;
    cardPadding: string;
  };
  radii: {
    card: string;
    control: string;
    badge: string;
  };
  effects: {
    goldGlow: string;
    cardShadowDark: string;
  };
}

export const ROYAL_THEME_TOKENS: RoyalThemeTokens = {
  name: 'Royal Dark Marble & Antique Gold',
  colors: {
    obsidianBg: '#0A0D0E',
    charcoalBg: '#0F1315',
    obsidianTeal: '#013839',
    cardSurface: '#121719',
    elevatedSurface: '#171D20',
    royalGold: '#D4AF37',
    antiqueBrass: '#C89D54',
    royalGoldHover: '#E2C05B',
    champagneHighlight: '#E5C57B',
    deepPeach: '#f6a192',
    royalPurple: '#7851A9',
    ivoryText: '#F5F0E6',
    stoneSecondaryText: '#B5AFA4',
    stoneMutedText: '#9B9489',
    borderSubtle: 'rgba(245, 240, 230, 0.045)',
    borderGoldSubtle: 'rgba(212, 175, 55, 0.22)',
    lightCanvas: '#FAF7F0',
    lightSecondary: '#F1ECE1',
    lightInk: '#14181A',
    lightBrassAccent: '#8E6822',
  },
  typography: {
    displayFont: '"Playfair Display", Georgia, serif',
    editorialFont: '"Cormorant Garamond", Georgia, serif',
    sansFont: '"Outfit", ui-sans-serif, system-ui, sans-serif',
    monoFont: '"JetBrains Mono", ui-monospace, monospace',
  },
  spacing: {
    sectionPaddingY: '3.5rem',
    containerMaxWidth: '100%',
    horizontalPadding: '1.5rem',
    cardPadding: '1.5rem',
  },
  radii: {
    card: '0.75rem',
    control: '0.5rem',
    badge: '0.375rem',
  },
  effects: {
    goldGlow: '0 0 24px rgba(212, 175, 55, 0.2)',
    cardShadowDark: '0 14px 32px rgba(0, 0, 0, 0.42)',
  },
};

export const ROYAL_CONTAINER_CLASS = 'w-full max-w-full px-4 sm:px-6 lg:px-8';

export const ROYAL_BUTTON_CLASSES: Record<RoyalButtonVariant, string> = {
  primary:
    'royal-cta-primary inline-flex items-center justify-center rounded-lg bg-[#121719] dark:bg-[#D4AF37] px-5 py-2.5 text-xs font-semibold text-[#F5F0E6] dark:text-[#0A0D0E] transition-all hover:bg-[#1D2427] dark:hover:bg-[#E2C05B] whitespace-nowrap shrink-0 cursor-pointer',
  secondary:
    'royal-cta-outline inline-flex items-center justify-center rounded-lg border border-[#D8CEB8]/70 dark:border-[#D4AF37]/30 bg-white/95 dark:bg-[#121719] px-5 py-2.5 text-xs font-medium text-[#14181A] dark:text-[#F5F0E6] transition-all hover:border-[#8E6822] dark:hover:border-[#D4AF37] whitespace-nowrap shrink-0 cursor-pointer',
  ghost:
    'inline-flex items-center justify-center rounded-lg px-3 py-2 text-xs font-medium text-[#4B463D] dark:text-[#B5AFA4] transition-colors hover:text-[#8E6822] dark:hover:text-[#D4AF37] cursor-pointer',
  danger:
    'inline-flex items-center justify-center rounded-lg bg-red-950/30 px-4 py-2 text-xs font-medium text-red-200 hover:bg-red-950/50 cursor-pointer',
};

export const ROYAL_CARD_CLASSES: Record<RoyalCardVariant, string> = {
  surface:
    'rounded-xl bg-white/95 dark:bg-[#121719] shadow-[0_6px_22px_rgba(20,24,26,0.05)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.34)]',
  heroFeature:
    'royal-marble-surface relative overflow-hidden rounded-xl border border-[#D8CEB8]/50 dark:border-[#D4AF37]/22 bg-[#121719] text-[#F5F0E6] shadow-[0_18px_45px_rgba(0,0,0,0.42)]',
  elevated:
    'rounded-xl bg-[#F8F4EA] dark:bg-[#171D20] shadow-[0_8px_24px_rgba(20,24,26,0.06)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.38)]',
  quiet:
    'rounded-xl bg-[#F1ECE1] dark:bg-[#0F1315]',
};

export function royalButtonClass(variant: RoyalButtonVariant = 'primary'): string {
  return ROYAL_BUTTON_CLASSES[variant];
}

export function royalCardClass(variant: RoyalCardVariant = 'surface'): string {
  return ROYAL_CARD_CLASSES[variant];
}
