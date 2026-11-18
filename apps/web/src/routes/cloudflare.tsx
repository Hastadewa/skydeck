import { createRoute } from '@tanstack/react-router';
import { CloudflarePage } from '../sections/CloudflarePage.js';
import { rootRoute } from './root.js';

export const cloudflareRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/cloudflare',
  component: CloudflarePage,
});
