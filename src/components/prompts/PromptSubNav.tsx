import { Sparkles } from 'lucide-react';

interface PromptSubNavProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  isSignedIn: boolean;
  unreadUpdatesCount?: number;
}

const SUB_TABS = [
  { label: 'AI Prompt Store', path: '/prompts' },
  { label: 'Free Prompts', path: '/prompts/free' },
  { label: 'Premium Prompts', path: '/prompts/premium' },
  { label: '₹99 Combo Packs', path: '/prompts/combos' },
  { label: 'AI Prompt Builder', path: '/prompts/builder' },
  { label: 'My Library', path: '/prompts/library' },
  { label: 'My Orders', path: '/prompts/orders' },
  { label: 'User Profile', path: '/prompts/profile' },
  { label: 'FAQ', path: '/prompts/faq' },
];

export function PromptSubNav({
  currentPath,
  onNavigate,
  isSignedIn,
  unreadUpdatesCount = 0,
}: PromptSubNavProps) {
  const isTabActive = (tabPath: string) => {
    if (tabPath === '/prompts') {
      return currentPath === '/prompts';
    }
    if (tabPath === '/prompts/faq') {
      return currentPath === '/prompts/faq' || currentPath === '/faq';
    }
    return currentPath === tabPath;
  };

  return (
    <div className="bg-[#EFE9DA]/90 dark:bg-[#0F1315]/95">
      <div className="flex w-full max-w-full items-center justify-between gap-4 px-4 sm:px-6 lg:px-8 py-3 overflow-x-auto">
        <div className="flex items-center gap-2 shrink-0 pr-3">
          <Sparkles className="h-4 w-4 text-[#D4AF37]" />
          <span className="text-xs font-semibold tracking-wider uppercase text-[#8E6822] dark:text-[#F5F0E6] whitespace-nowrap">
            GuruPrompt AI
          </span>
        </div>

        <nav className="flex items-center gap-1.5" aria-label="Prompt Marketplace Navigation">
          {SUB_TABS.map((tab) => {
            const active = isTabActive(tab.path);
            return (
              <button
                key={tab.path}
                type="button"
                onClick={() => onNavigate(tab.path)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#121719] text-[#F5F0E6] dark:bg-[#D4AF37] dark:text-[#0A0D0E]'
                    : 'text-[#4B463D] dark:text-[#B5AFA4] hover:bg-[#FAF7F0] dark:hover:bg-[#171D20] hover:text-[#8E6822] dark:hover:text-[#F5F0E6]'
                }`}
              >
                <span>{tab.label}</span>
                {tab.path === '/prompts/library' && unreadUpdatesCount > 0 && (
                  <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#D4AF37] px-1 text-[10px] font-semibold text-[#14181A] tabular-nums">
                    {unreadUpdatesCount}
                  </span>
                )}
              </button>
            );
          })}

          {!isSignedIn && (
            <button
              type="button"
              onClick={() => onNavigate('/prompts/login')}
              className={`inline-flex items-center rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                currentPath === '/prompts/login'
                  ? 'bg-[#121719] text-[#F5F0E6] dark:bg-[#D4AF37] dark:text-[#0A0D0E]'
                  : 'bg-white dark:bg-[#121719] text-[#8E6822] dark:text-[#DFC089] hover:text-[#D4AF37]'
              }`}
            >
              Login / Register
            </button>
          )}
        </nav>
      </div>
    </div>
  );
}
