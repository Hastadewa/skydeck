import { useEffect, useRef, type ReactNode } from 'react';
import { useRouterState } from '@tanstack/react-router';
import { Moon, PanelLeft, RefreshCw, Search, Sun } from 'lucide-react';
import { useCloudflare, useDomains, useSupabase, useVercel } from '../api/queries.js';
import { timeAgo } from '../lib/format.js';
import { sectionLabel } from '../lib/nav.js';
import { useUi } from '../lib/ui.js';

export function Appbar(): ReactNode {
  const {
    search,
    setSearch,
    collapsed,
    toggleCollapsed,
    setMobileNavOpen,
    theme,
    toggleTheme,
    refreshAll,
  } = useUi();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const inputRef = useRef<HTMLInputElement>(null);

  const vercel = useVercel();
  const supabase = useSupabase();
  const cloudflare = useCloudflare();
  const domains = useDomains();
  const results = [vercel, supabase, cloudflare, domains];

  const latest = results.reduce<string | null>((value, result) => {
    if (!result.data?.ok) return value;
    return !value || result.data.fetchedAt > value ? result.data.fetchedAt : value;
  }, null);
  const isFetching = results.some((result) => result.isFetching);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.isContentEditable;

      if (event.key === '/' && !typing) {
        event.preventDefault();
        inputRef.current?.focus();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-line bg-bg/85 px-3 backdrop-blur md:px-4">
      <button
        type="button"
        onClick={() => {
          if (window.matchMedia('(min-width: 768px)').matches) toggleCollapsed();
          else setMobileNavOpen(true);
        }}
        className="icon-btn"
        aria-label={collapsed ? 'Lebarkan sidebar' : 'Ciutkan sidebar'}
        title={collapsed ? 'Lebarkan sidebar' : 'Ciutkan sidebar'}
      >
        <PanelLeft size={15} />
      </button>

      <div className="hidden items-center gap-1.5 text-[12.5px] sm:flex">
        <span className="text-muted">Control Tower</span>
        <span className="text-muted/60">/</span>
        <span className="font-medium">{sectionLabel(pathname)}</span>
      </div>

      <div className="ml-auto flex min-w-0 flex-1 items-center justify-end gap-1.5 sm:gap-2">
        <div className="relative min-w-0 flex-1 max-w-[220px] sm:flex-none sm:w-[220px] md:w-[270px] md:max-w-none">
          <Search
            size={13}
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted"
          />
          <input
            ref={inputRef}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                setSearch('');
                event.currentTarget.blur();
              }
            }}
            placeholder="Cari project, domain, zone…"
            aria-label="Cari"
            className="w-full rounded-[10px] border border-line bg-surface py-1.5 pl-8 pr-3 text-[12.5px] text-ink placeholder:text-muted focus:border-accent/50 focus:outline-none sm:pr-7"
          />
          {!search ? (
            <kbd className="pointer-events-none absolute right-2 top-1/2 hidden -translate-y-1/2 rounded border border-line px-1 text-[10px] text-muted sm:block">
              /
            </kbd>
          ) : null}
        </div>

        {latest ? (
          <span className="hidden text-[12px] tabular-nums text-muted lg:inline">
            Diperbarui {timeAgo(latest)}
          </span>
        ) : null}

        <button
          type="button"
          onClick={refreshAll}
          className="icon-btn"
          aria-label="Muat ulang semua"
          title="Muat ulang semua"
        >
          <RefreshCw size={14} className={isFetching ? 'motion-safe:animate-spin' : undefined} />
        </button>

        <button
          type="button"
          onClick={toggleTheme}
          className="icon-btn"
          aria-label="Ganti tema"
          title="Ganti tema"
        >
          {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
        </button>
      </div>
    </header>
  );
}
