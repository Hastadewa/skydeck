import { createRoute } from '@tanstack/react-router';
import { DashboardPage } from '../sections/DashboardPage.js';
import { rootRoute } from './root.js';

export const dashboardRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/dashboard',
  component: DashboardPage,
});
