import { createRoute } from '@tanstack/react-router';
import { rootRoute } from './root.js';

function DashboardRoute() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[21px] font-semibold leading-tight tracking-[-0.01em]">Dashboard</h1>
        <p className="mt-1 text-[12.5px] text-muted">Ringkasan semua platform dalam satu layar.</p>
      </div>
      <div className="card px-4 py-10 text-[13px] text-muted">
        Ringkasan dan grafik akan tampil di sini.
      </div>
    </div>
  );
}

export const dashboardRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/dashboard',
  component: DashboardRoute,
});
