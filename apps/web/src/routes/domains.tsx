import { createRoute } from '@tanstack/react-router';
import { DomainPage } from '../sections/DomainPage.js';
import { rootRoute } from './root.js';

export const domainsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/domains',
  component: DomainPage,
});
