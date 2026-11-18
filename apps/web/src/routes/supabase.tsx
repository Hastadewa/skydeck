import { createRoute } from '@tanstack/react-router';
import { useSupabase } from '../api/queries.js';
import { PageHeader } from '../components/PageHeader.js';
import { EmptyState, SectionError } from '../components/States.js';
import { useUi } from '../lib/ui.js';
import { rootRoute } from './root.js';

function SupabaseRoute() {
  const { force } = useUi();
  const query = useSupabase(force);
  const error = query.data && !query.data.ok ? query.data.error.message : null;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Supabase"
        subtitle="Project, region, dan status."
        url="https://supabase.com/dashboard/projects"
        onRefresh={query.refetch}
        isFetching={query.isFetching}
        fetchedAt={query.data?.ok ? query.data.fetchedAt : null}
      />
      {error ? (
        <SectionError message={error} onRetry={query.refetch} />
      ) : (
        <EmptyState text="Daftar project Supabase akan tampil di sini." />
      )}
    </div>
  );
}

export const supabaseRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/supabase',
  component: SupabaseRoute,
});
