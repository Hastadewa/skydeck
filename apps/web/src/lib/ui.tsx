import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { refreshAllQueries } from '../api/queries.js';

interface UiState {
  refreshAll: () => void;
  search: string;
  setSearch: (value: string) => void;
  collapsed: boolean;
  toggleCollapsed: () => void;
  mobileNavOpen: boolean;
  setMobileNavOpen: (open: boolean) => void;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
}

const UiContext = createContext<UiState | null>(null);

function readTheme(): 'light' | 'dark' {
  if (typeof document === 'undefined') return 'light';
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
}

export function UiProvider({ children }: { children: ReactNode }) {
  const [search, setSearch] = useState('');
  const [collapsed, setCollapsed] = useState(
    () => typeof localStorage !== 'undefined' && localStorage.getItem('sd.sidebar') === 'mini',
  );
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>(readTheme);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', theme === 'dark' ? '#0c0a09' : '#fafaf9');
    }
    try {
      localStorage.setItem('sd.theme', theme);
    } catch {
      /* storage bisa diblokir */
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem('sd.sidebar', collapsed ? 'mini' : 'full');
    } catch {
      /* storage bisa diblokir */
    }
  }, [collapsed]);

  const value = useMemo<UiState>(
    () => ({
      refreshAll: () => refreshAllQueries(),
      search,
      setSearch,
      collapsed,
      toggleCollapsed: () => setCollapsed((value) => !value),
      mobileNavOpen,
      setMobileNavOpen,
      theme,
      toggleTheme: () => setTheme((value) => (value === 'dark' ? 'light' : 'dark')),
    }),
    [search, collapsed, mobileNavOpen, theme],
  );

  return <UiContext.Provider value={value}>{children}</UiContext.Provider>;
}

export function useUi(): UiState {
  const context = useContext(UiContext);
  if (!context) throw new Error('useUi harus dipakai di dalam UiProvider');
  return context;
}
