import { createRoute } from '@tanstack/react-router';
import { StoragePage } from '../sections/StoragePage.js';
import { rootRoute } from './root.js';

export const storageRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/storage',
  component: StoragePage,
});
