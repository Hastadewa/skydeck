import { createRoute } from '@tanstack/react-router';
import { PlatformsPage } from '../sections/PlatformsPage.js';
import { rootRoute } from './root.js';

export const platformsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/platforms',
  component: PlatformsPage,
});
