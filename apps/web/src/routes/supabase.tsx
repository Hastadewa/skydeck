import { createRoute } from '@tanstack/react-router';
import { SupabasePage } from '../sections/SupabasePage.js';
import { rootRoute } from './root.js';

export const supabaseRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/supabase',
  component: SupabasePage,
});
