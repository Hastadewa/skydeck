import { createRoute } from '@tanstack/react-router';
import { EnvPage } from '../sections/EnvPage.js';
import { rootRoute } from './root.js';

export const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/settings',
  component: EnvPage,
});
