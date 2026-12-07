import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { ThemeSettings } from '../shared/types.ts';

export type ResolvedTheme = 'light' | 'dark';

interface ThemeContextValue {
  theme: ResolvedTheme;
  preference: 'system' | 'light' | 'dark';
  allowToggle: boolean;
  setTheme: (next: ResolvedTheme) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'dark',
  preference: 'dark',
  allowToggle: true,
  setTheme: () => {},
  toggleTheme: () => {},
});

const STORAGE_KEY = 'bookcraft_theme_choice';

function readStoredTheme(): string | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage.getItem(STORAGE_KEY) : null;
  } catch {
    return null;
  }
}

function writeStoredTheme(value: ResolvedTheme): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_KEY, value);
    }
  } catch {
    // ignore storage access errors in restricted preview sandboxes
  }
}

function resolveSystemTheme(): ResolvedTheme {
  return 'dark';
}

export function ThemeProvider({
  adminSettings,
  children,
}: {
  adminSettings: ThemeSettings;
  children: ReactNode;
}) {
  const [preference, setPreference] = useState<'system' | 'light' | 'dark'>(() => {
    const saved = readStoredTheme();
    if (saved === 'light' || saved === 'dark') return saved;
    return adminSettings.defaultTheme === 'light' ? 'light' : 'dark';
  });

  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(resolveSystemTheme);

  // Sync with admin explicit default when user hasn't explicitly chosen a manual theme
  useEffect(() => {
    const saved = readStoredTheme();
    if (!saved && adminSettings.defaultTheme) {
      setPreference(adminSettings.defaultTheme === 'light' ? 'light' : 'dark');
    }
  }, [adminSettings.defaultTheme]);

  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => setSystemTheme('dark');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const resolved: ResolvedTheme =
    preference === 'light' ? 'light' : preference === 'dark' ? 'dark' : systemTheme;

  useEffect(() => {
    const root = document.documentElement;
    if (resolved === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [resolved]);

  const setTheme = useCallback((next: ResolvedTheme) => {
    writeStoredTheme(next);
    setPreference(next);
  }, []);

  const toggleTheme = useCallback(() => {
    const next: ResolvedTheme = resolved === 'dark' ? 'light' : 'dark';
    writeStoredTheme(next);
    setPreference(next);
  }, [resolved]);

  return (
    <ThemeContext.Provider
      value={{
        theme: resolved,
        preference,
        allowToggle: adminSettings.allowUserToggle !== false,
        setTheme,
        toggleTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
