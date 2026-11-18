import { createRoute } from '@tanstack/react-router';
import { useVercel } from '../api/queries.js';
import { PageHeader } from '../components/PageHeader.js';
import { EmptyState, SectionError } from '../components/States.js';
import { useUi } from '../lib/ui.js';
import { rootRoute } from './root.js';

function VercelRoute() {
  const { force } = useUi();
  const query = useVercel(force);
  const error = query.data && !query.data.ok ? query.data.error.message : null;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Vercel"
        subtitle="Project dan deployment terakhir."
        url="https://vercel.com/dashboard"
        onRefresh={query.refetch}
        isFetching={query.isFetching}
        fetchedAt={query.data?.ok ? query.data.fetchedAt : null}
      />
      {error ? (
        <SectionError message={error} onRetry={query.refetch} />
      ) : (
        <EmptyState text="Daftar project Vercel akan tampil di sini." />
      )}
    </div>
  );
}

export const vercelRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/vercel',
  component: VercelRoute,
});
