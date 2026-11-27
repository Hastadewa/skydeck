import { createRoute } from '@tanstack/react-router';
import { EnvPage } from '../sections/EnvPage.js';
import { rootRoute } from './root.js';

export const envRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/env',
  component: EnvPage,
});
