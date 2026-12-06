import { createRoute } from '@tanstack/react-router';
import { TrafficPage } from '../sections/TrafficPage.js';
import { rootRoute } from './root.js';

export const trafficRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/traffic',
  component: TrafficPage,
});
