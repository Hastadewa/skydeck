import type { ReactNode } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import type { SupabaseProjectRow } from '@skydeck/shared';
import { useSupabase } from '../api/queries.js';
import { DataTable } from '../components/DataTable.js';
import { PageHeader } from '../components/PageHeader.js';
import { timeAgo } from '../lib/format.js';
import { useUi } from '../lib/ui.js';

function statusBadge(status: string): ReactNode {
  const healthy = status === 'ACTIVE_HEALTHY';
  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-[11.5px] ${
        healthy ? 'bg-ok/10 text-ok' : 'bg-track text-muted'
      }`}
    >
      {healthy ? 'aktif' : status === 'INACTIVE' ? 'nonaktif' : status}
    </span>
  );
}

const columns: ColumnDef<SupabaseProjectRow, unknown>[] = [
  {
    id: 'project',
    accessorKey: 'name',
    header: 'Project',
    cell: ({ row }) => (
      <a
        href={row.original.dashboardUrl}
        target="_blank"
        rel="noreferrer"
        className="font-mono text-[12.5px] hover:text-accent"
      >
        {row.original.name}
      </a>
    ),
  },
  {
    id: 'region',
    accessorKey: 'region',
    header: 'Region',
    cell: ({ row }) => <span className="font-mono text-[12px] text-muted">{row.original.region}</span>,
  },
  {
    id: 'status',
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => statusBadge(row.original.status),
  },
  {
    id: 'created',
    accessorFn: (row) => new Date(row.createdAt).getTime(),
    header: 'Dibuat',
    cell: ({ row }) => (
      <span className="text-[12.5px] text-muted">{timeAgo(row.original.createdAt)}</span>
    ),
  },
];

export function SupabasePage(): ReactNode {
  const { force } = useUi();
  const query = useSupabase(force);
  const error = query.data && !query.data.ok ? query.data.error.message : null;
  const rows = query.data?.ok ? query.data.data : [];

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
      <DataTable
        columns={columns}
        rows={rows}
        isLoading={query.isFetching && !query.data}
        error={error}
        onRetry={query.refetch}
        emptyText="Belum ada project Supabase."
        initialSorting={[{ id: 'created', desc: true }]}
      />
    </div>
  );
}
