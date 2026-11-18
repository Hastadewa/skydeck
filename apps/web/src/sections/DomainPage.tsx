import type { ReactNode } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import type { DomainRow } from '@skydeck/shared';
import { useDomains } from '../api/queries.js';
import { DataTable } from '../components/DataTable.js';
import { ExpiryBar } from '../components/ExpiryBar.js';
import { PageHeader } from '../components/PageHeader.js';
import { formatDate, formatDays } from '../lib/format.js';
import { useUi } from '../lib/ui.js';

const columns: ColumnDef<DomainRow, unknown>[] = [
  {
    id: 'domain',
    accessorKey: 'domain',
    header: 'Domain',
    cell: ({ row }) => (
      <div>
        <span className="font-mono text-[12.5px]">{row.original.domain}</span>
        {row.original.note ? (
          <span className="ml-2 text-[11.5px] text-muted">{row.original.note}</span>
        ) : null}
      </div>
    ),
  },
  {
    id: 'registrar',
    accessorFn: (row) => row.registrar ?? '',
    header: 'Registrar',
    cell: ({ row }) => (
      <span className="text-[12.5px] text-muted">{row.original.registrar ?? '—'}</span>
    ),
  },
  {
    id: 'expires',
    accessorFn: (row) => (row.expiresAt ? new Date(row.expiresAt).getTime() : 0),
    header: 'Kedaluwarsa',
    cell: ({ row }) => (
      <span className="text-[12.5px] text-muted">{formatDate(row.original.expiresAt)}</span>
    ),
  },
  {
    id: 'daysLeft',
    accessorFn: (row) => row.daysLeft ?? Number.MAX_SAFE_INTEGER,
    header: 'Sisa',
    cell: ({ row }) => (
      <div className="flex items-center gap-2">
        <ExpiryBar daysLeft={row.original.daysLeft} />
        <span className="text-[12px] tabular-nums text-muted">
          {formatDays(row.original.daysLeft)}
        </span>
      </div>
    ),
  },
  {
    id: 'source',
    accessorKey: 'source',
    header: 'Sumber',
    cell: ({ row }) => (
      <span className="text-[12px] text-muted">
        {row.original.source === 'manual' ? 'manual' : 'otomatis'}
      </span>
    ),
  },
];

export function DomainPage(): ReactNode {
  const { force } = useUi();
  const query = useDomains(force);
  const error = query.data && !query.data.ok ? query.data.error.message : null;
  const rows = query.data?.ok ? query.data.data : [];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Domain"
        subtitle="Masa berlaku domain, dari RDAP/WHOIS atau domains.json."
        url="https://dash.cloudflare.com"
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
        emptyText="Belum ada domain. Tambahkan di domains.json."
        initialSorting={[{ id: 'domain', desc: false }]}
      />
    </div>
  );
}
