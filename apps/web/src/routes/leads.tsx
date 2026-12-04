import { createRoute } from '@tanstack/react-router';
import { LeadsPage } from '../sections/LeadsPage.js';
import { rootRoute } from './root.js';

export const leadsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/leads',
  component: LeadsPage,
});
