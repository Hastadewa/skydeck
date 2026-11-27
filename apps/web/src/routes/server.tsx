import { createRoute } from '@tanstack/react-router';
import { ServerPage } from '../sections/ServerPage.js';
import { rootRoute } from './root.js';

export const serverRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/server',
  component: ServerPage,
});
