import type { ReactNode } from 'react';
import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import { LogOut, PanelLeftClose } from 'lucide-react';
import { useLogout } from '../api/auth.js';
import { useCloudflare, useDomains, useSupabase, useVercel } from '../api/queries.js';
import { NAV_ITEMS } from '../lib/nav.js';
import { useUi } from '../lib/ui.js';

export function Sidebar(): ReactNode {
  const { force, collapsed, mobileNavOpen, setMobileNavOpen } = useUi();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const navigate = useNavigate();
  const logout = useLogout();

  const handleLogout = () => {
    logout.mutate(undefined, {
      onSettled: () => {
        void navigate({ to: '/login' });
      },
    });
  };

  const vercel = useVercel(force);
  const supabase = useSupabase(force);
  const cloudflare = useCloudflare(force);
  const domains = useDomains(force);

  const counts: Record<string, number | undefined> = {
    '/vercel': vercel.data?.ok ? vercel.data.data.length : undefined,
    '/supabase': supabase.data?.ok ? supabase.data.data.length : undefined,
    '/cloudflare': cloudflare.data?.ok ? cloudflare.data.data.zones.length : undefined,
    '/domains': domains.data?.ok ? domains.data.data.length : undefined,
  };

  const results = [vercel, supabase, cloudflare, domains];
  const loaded = results.filter((result) => result.data).length;
  const errors = results.filter((result) => result.data && !result.data.ok).length;

  const statusText =
    errors > 0
      ? `${errors} platform error`
      : loaded === results.length
        ? 'semua aman'
        : 'memuat data…';
  const statusTone = errors > 0 ? 'bg-danger' : loaded === results.length ? 'bg-ok' : 'bg-muted';

  return (
    <>
      {mobileNavOpen ? (
        <button
          type="button"
          aria-label="Tutup menu"
          onClick={() => setMobileNavOpen(false)}
          className="fixed inset-0 z-30 bg-black/40 md:hidden"
        />
      ) : null}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex h-screen w-[248px] shrink-0 flex-col border-r border-line bg-bg transition-transform md:sticky md:top-0 md:translate-x-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        } ${collapsed ? 'md:w-16' : 'md:w-[210px]'}`}
      >
        <div className={`flex h-14 items-center gap-2.5 border-b border-line ${collapsed ? 'md:justify-center md:px-0' : ''} px-4`}>
          <span className="grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full bg-accent text-[11px] font-semibold text-white">
            S
          </span>
          <span className={`text-[14px] font-semibold tracking-[-0.01em] ${collapsed ? 'md:hidden' : ''}`}>
            Skydeck
          </span>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="icon-btn ml-auto md:hidden"
            aria-label="Tutup menu"
          >
            <PanelLeftClose size={15} />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-2 py-3">
          {NAV_ITEMS.map((item) => {
            const active = pathname.startsWith(item.to);
            const count = counts[item.to];
            const Icon = item.icon;

            return (
              <Link
                key={item.to}
                to={item.to}
                title={collapsed ? item.label : undefined}
                onClick={() => setMobileNavOpen(false)}
                className={`flex items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-[13px] ${
                  active
                    ? 'bg-accent-soft font-medium text-accent-ink'
                    : 'text-muted hover:bg-surface2 hover:text-ink'
                } ${collapsed ? 'md:justify-center md:px-0' : ''}`}
              >
                <Icon size={16} className="shrink-0" />
                <span className={collapsed ? 'md:hidden' : ''}>{item.label}</span>
                {count !== undefined ? (
                  <span
                    className={`ml-auto rounded-full px-1.5 py-0.5 text-[10.5px] tabular-nums ${
                      active ? 'bg-accent/10 text-accent-ink' : 'bg-track text-muted'
                    } ${collapsed ? 'md:hidden' : ''}`}
                  >
                    {count}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>

        <div
          className={`flex items-center gap-2 border-t border-line px-3 py-3 text-[11.5px] text-muted ${
            collapsed ? 'md:justify-center' : 'justify-between'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${statusTone}`} />
            <span className={collapsed ? 'md:hidden' : ''}>{statusText}</span>
          </span>
          <button
            type="button"
            onClick={handleLogout}
            title="Keluar"
            aria-label="Keluar"
            className="inline-flex items-center gap-1.5 rounded-lg px-1.5 py-1 hover:text-ink"
          >
            <LogOut size={13} />
            <span className={collapsed ? 'md:hidden' : ''}>Keluar</span>
          </button>
        </div>
      </aside>
    </>
  );
}
