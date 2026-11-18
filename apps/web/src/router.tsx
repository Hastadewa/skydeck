import { createRoute, createRouter, redirect } from '@tanstack/react-router';
import { rootRoute } from './routes/root.js';
import { loginRoute } from './routes/login.js';
import { dashboardRoute } from './routes/dashboard.js';
import { vercelRoute } from './routes/vercel.js';
import { supabaseRoute } from './routes/supabase.js';
import { cloudflareRoute } from './routes/cloudflare.js';
import { domainsRoute } from './routes/domains.js';

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  beforeLoad: () => {
    throw redirect({ to: '/dashboard' });
  },
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  loginRoute,
  dashboardRoute,
  vercelRoute,
  supabaseRoute,
  cloudflareRoute,
  domainsRoute,
]);

export const router = createRouter({ routeTree, defaultPreload: 'intent' });

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
