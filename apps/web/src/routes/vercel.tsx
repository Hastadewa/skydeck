import { createRoute, redirect } from '@tanstack/react-router';
import { rootRoute } from './root.js';

export const vercelRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/vercel',
  beforeLoad: () => {
    throw redirect({ to: '/platforms' });
  },
});
