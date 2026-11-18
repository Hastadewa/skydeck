import type { ReactNode } from 'react';
import { Outlet, createRootRoute } from '@tanstack/react-router';
import { Appbar } from '../components/Appbar.js';
import { Sidebar } from '../components/Sidebar.js';

export function RootLayout(): ReactNode {
  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Appbar />
        <main className="flex-1 px-3 py-4 md:px-5 md:py-5">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export const rootRoute = createRootRoute({ component: RootLayout });
