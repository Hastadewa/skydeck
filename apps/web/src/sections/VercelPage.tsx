import type { ReactNode } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import type { VercelProjectRow } from '@skydeck/shared';
import { useVercel } from '../api/queries.js';
import { DataTable } from '../components/DataTable.js';
import { PageHeader } from '../components/PageHeader.js';
import { StatusDot, type DeploymentStatus } from '../components/StatusDot.js';
import { timeAgo } from '../lib/format.js';
import { useUi } from '../lib/ui.js';

const columns: ColumnDef<VercelProjectRow, unknown>[] = [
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
    id: 'framework',
    accessorFn: (row) => row.framework ?? '',
    header: 'Framework',
    cell: ({ row }) => (
      <span className="text-[12.5px] text-muted">{row.original.framework ?? '—'}</span>
    ),
  },
  {
    id: 'status',
    accessorFn: (row) => row.latestDeployment?.state ?? 'unknown',
    header: 'Status',
    cell: ({ row }) => (
      <StatusDot state={(row.original.latestDeployment?.state ?? 'unknown') as DeploymentStatus} />
    ),
  },
  {
    id: 'deployment',
    accessorFn: (row) =>
      row.latestDeployment ? new Date(row.latestDeployment.createdAt).getTime() : 0,
    header: 'Deploy terakhir',
    cell: ({ row }) => (
      <span className="text-[12.5px] text-muted">
        {row.original.latestDeployment
          ? timeAgo(row.original.latestDeployment.createdAt)
          : 'belum pernah deploy'}
      </span>
    ),
  },
];

export function VercelPage(): ReactNode {
  const { force } = useUi();
  const query = useVercel(force);
  const error = query.data && !query.data.ok ? query.data.error.message : null;
  const rows = query.data?.ok ? query.data.data : [];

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
      <DataTable
        columns={columns}
        rows={rows}
        isLoading={query.isFetching && !query.data}
        error={error}
        onRetry={query.refetch}
        emptyText="Belum ada project Vercel."
        initialSorting={[{ id: 'deployment', desc: true }]}
      />
    </div>
  );
}
