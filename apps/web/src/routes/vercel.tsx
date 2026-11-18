import { createRoute } from '@tanstack/react-router';
import { VercelPage } from '../sections/VercelPage.js';
import { rootRoute } from './root.js';

export const vercelRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/vercel',
  component: VercelPage,
});
