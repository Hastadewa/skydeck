import { createRoute } from '@tanstack/react-router';
import { useDomains } from '../api/queries.js';
import { PageHeader } from '../components/PageHeader.js';
import { EmptyState, SectionError } from '../components/States.js';
import { useUi } from '../lib/ui.js';
import { rootRoute } from './root.js';

function DomainsRoute() {
  const { force } = useUi();
  const query = useDomains(force);
  const error = query.data && !query.data.ok ? query.data.error.message : null;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Domain"
        subtitle="Masa berlaku domain."
        url="https://dash.cloudflare.com"
        onRefresh={query.refetch}
        isFetching={query.isFetching}
        fetchedAt={query.data?.ok ? query.data.fetchedAt : null}
      />
      {error ? (
        <SectionError message={error} onRetry={query.refetch} />
      ) : (
        <EmptyState text="Daftar domain akan tampil di sini." />
      )}
    </div>
  );
}

export const domainsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/domains',
  component: DomainsRoute,
});
