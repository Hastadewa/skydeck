import { createRoute, redirect } from '@tanstack/react-router';
import { rootRoute } from './root.js';

export const supabaseRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/supabase',
  beforeLoad: () => {
    throw redirect({ to: '/platforms' });
  },
});
