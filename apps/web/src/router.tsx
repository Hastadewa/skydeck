import { createRoute, createRouter, redirect } from '@tanstack/react-router';
import { rootRoute } from './routes/root.js';
import { loginRoute } from './routes/login.js';
import { dashboardRoute } from './routes/dashboard.js';
import { serverRoute } from './routes/server.js';
import { kuotaRoute } from './routes/kuota.js';
import { platformsRoute } from './routes/platforms.js';
import { leadsRoute } from './routes/leads.js';
import { trafficRoute } from './routes/traffic.js';
import { tumbuhRoute } from './routes/tumbuh.js';
import { vercelRoute } from './routes/vercel.js';
import { supabaseRoute } from './routes/supabase.js';
import { cloudflareRoute } from './routes/cloudflare.js';
import { domainsRoute } from './routes/domains.js';
import { storageRoute } from './routes/storage.js';
import { settingsRoute } from './routes/settings.js';
import { envRoute } from './routes/env.js';

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  beforeLoad: () => {
    throw redirect({ to: '/dashboard' });
  },
});

const platformAliasRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/platform',
  beforeLoad: () => {
    throw redirect({ to: '/platforms' });
  },
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  loginRoute,
  dashboardRoute,
  serverRoute,
  kuotaRoute,
  platformAliasRoute,
  platformsRoute,
  leadsRoute,
  trafficRoute,
  tumbuhRoute,
  vercelRoute,
  supabaseRoute,
  cloudflareRoute,
  domainsRoute,
  storageRoute,
  settingsRoute,
  envRoute,
]);

export const router = createRouter({ routeTree, defaultPreload: 'intent' });

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
