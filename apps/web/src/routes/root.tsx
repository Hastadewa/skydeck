import type { ReactNode } from 'react';
import { Outlet, createRootRoute, redirect, useRouterState } from '@tanstack/react-router';
import { fetchSession } from '../api/auth.js';
import { Appbar } from '../components/Appbar.js';
import { Sidebar } from '../components/Sidebar.js';
import { queryClient } from '../lib/queryClient.js';

export function RootLayout(): ReactNode {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  if (pathname === '/login') return <Outlet />;

  return (
    <div className="flex min-h-dvh overflow-x-clip">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Appbar />
        <main className="flex-1 px-3 py-3.5 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:py-4 sm:pb-[calc(1.25rem+env(safe-area-inset-bottom))] md:px-5 md:py-5">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export const rootRoute = createRootRoute({
  beforeLoad: async ({ location }) => {
    const session = await queryClient.ensureQueryData({
      queryKey: ['session'],
      queryFn: fetchSession,
      staleTime: 10 * 60_000,
    });

    if (location.pathname === '/login') {
      if (session.authenticated) throw redirect({ to: '/dashboard' });
      return;
    }

    if (!session.authenticated) throw redirect({ to: '/login' });
  },
  component: RootLayout,
});
