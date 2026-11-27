import { createRoute } from '@tanstack/react-router';
import { TumbuhPage } from '../sections/TumbuhPage.js';
import { rootRoute } from './root.js';

export const tumbuhRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/platform/tumbuh',
  component: TumbuhPage,
});
