import { createRoute } from '@tanstack/react-router';
import { UsagePage } from '../sections/UsagePage.js';
import { rootRoute } from './root.js';

export const kuotaRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/kuota',
  component: UsagePage,
});
