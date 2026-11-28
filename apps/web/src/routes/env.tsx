import { createRoute, redirect } from '@tanstack/react-router';
import { rootRoute } from './root.js';

export const envRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/env',
  beforeLoad: () => {
    throw redirect({ to: '/settings' });
  },
});
