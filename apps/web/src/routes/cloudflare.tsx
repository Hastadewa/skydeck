import { createRoute } from '@tanstack/react-router';
import { useCloudflare } from '../api/queries.js';
import { PageHeader } from '../components/PageHeader.js';
import { EmptyState, SectionError } from '../components/States.js';
import { useUi } from '../lib/ui.js';
import { rootRoute } from './root.js';

function CloudflareRoute() {
  const { force } = useUi();
  const query = useCloudflare(force);
  const error = query.data && !query.data.ok ? query.data.error.message : null;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Cloudflare"
        subtitle="Zone dan record DNS."
        url="https://dash.cloudflare.com"
        onRefresh={query.refetch}
        isFetching={query.isFetching}
        fetchedAt={query.data?.ok ? query.data.fetchedAt : null}
      />
      {error ? (
        <SectionError message={error} onRetry={query.refetch} />
      ) : (
        <EmptyState text="Daftar zone Cloudflare akan tampil di sini." />
      )}
    </div>
  );
}

export const cloudflareRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/cloudflare',
  component: CloudflareRoute,
});
