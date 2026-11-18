import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

interface UiState {
  force: boolean;
  refreshKey: number;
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
  const [refreshKey, setRefreshKey] = useState(0);
  const [search, setSearch] = useState('');
  const [collapsed, setCollapsed] = useState(
    () => typeof localStorage !== 'undefined' && localStorage.getItem('sd.sidebar') === 'mini',
  );
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>(readTheme);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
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
      force: refreshKey > 0,
      refreshKey,
      refreshAll: () => setRefreshKey((key) => key + 1),
      search,
      setSearch,
      collapsed,
      toggleCollapsed: () => setCollapsed((value) => !value),
      mobileNavOpen,
      setMobileNavOpen,
      theme,
      toggleTheme: () => setTheme((value) => (value === 'dark' ? 'light' : 'dark')),
    }),
    [refreshKey, search, collapsed, mobileNavOpen, theme],
  );

  return <UiContext.Provider value={value}>{children}</UiContext.Provider>;
}

export function useUi(): UiState {
  const context = useContext(UiContext);
  if (!context) throw new Error('useUi harus dipakai di dalam UiProvider');
  return context;
}
