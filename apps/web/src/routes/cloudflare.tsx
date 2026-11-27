import { createRoute, redirect } from '@tanstack/react-router';
import { rootRoute } from './root.js';

export const cloudflareRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/cloudflare',
  beforeLoad: () => {
    throw redirect({ to: '/domains' });
  },
});
