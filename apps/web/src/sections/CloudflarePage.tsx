import { useState, type ReactNode } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import type { CloudflareInventory, DnsRecordRow } from '@skydeck/shared';
import { useCloudflare } from '../api/queries.js';
import { DataTable } from '../components/DataTable.js';
import { PageHeader } from '../components/PageHeader.js';
import { EmptyState } from '../components/States.js';
import { useUi } from '../lib/ui.js';

type ZoneRow = CloudflareInventory['zones'][number];

function zoneStatus(status: string): { label: string; className: string } {
  if (status === 'active') return { label: 'aktif', className: 'bg-ok/10 text-ok' };
  if (status === 'pending') return { label: 'tertunda', className: 'bg-warn/10 text-warn' };
  if (status === 'moved') return { label: 'dipindah', className: 'bg-track text-muted' };
  return { label: status, className: 'bg-track text-muted' };
}

const zoneColumns: ColumnDef<ZoneRow, unknown>[] = [
  {
    id: 'name',
    accessorKey: 'name',
    header: 'Zone',
    cell: ({ row }) => <span className="font-mono text-[12.5px]">{row.original.name}</span>,
  },
  {
    id: 'status',
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => {
      const tone = zoneStatus(row.original.status);
      return (
        <span className={`inline-flex rounded-full px-2 py-0.5 text-[11.5px] ${tone.className}`}>
          {tone.label}
        </span>
      );
    },
  },
  {
    id: 'plan',
    accessorKey: 'plan',
    header: 'Plan',
    cell: ({ row }) => <span className="text-[12.5px] text-muted">{row.original.plan ?? '—'}</span>,
  },
];

const recordColumns: ColumnDef<DnsRecordRow, unknown>[] = [
  {
    id: 'name',
    accessorKey: 'name',
    header: 'Nama',
    cell: ({ row }) => <span className="font-mono text-[12px]">{row.original.name}</span>,
  },
  {
    id: 'type',
    accessorKey: 'type',
    header: 'Tipe',
    cell: ({ row }) => (
      <span className="rounded bg-track px-1.5 py-0.5 font-mono text-[11px] text-muted">
        {row.original.type}
      </span>
    ),
  },
  {
    id: 'content',
    accessorKey: 'content',
    header: 'Target',
    cell: ({ row }) => (
      <span className="break-all font-mono text-[12px] text-muted">{row.original.content}</span>
    ),
  },
  {
    id: 'proxied',
    accessorFn: (row) => (row.proxied ? 1 : 0),
    header: 'Proxied',
    cell: ({ row }) => (
      <span className="text-[12.5px] text-muted">{row.original.proxied ? 'ya' : 'tidak'}</span>
    ),
  },
];

const DEFAULT_TYPES = new Set(['A', 'AAAA', 'CNAME']);

export function CloudflarePage(): ReactNode {
  const { force } = useUi();
  const query = useCloudflare(force);
  const [allRecords, setAllRecords] = useState(false);

  const error = query.data && !query.data.ok ? query.data.error.message : null;
  const zones = query.data?.ok ? query.data.data.zones : [];
  const records = query.data?.ok ? query.data.data.records : [];
  const visibleRecords = allRecords
    ? records
    : records.filter((record) => DEFAULT_TYPES.has(record.type));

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

      <section className="space-y-2">
        <h2 className="text-[12px] font-medium uppercase tracking-[0.04em] text-muted">Zone</h2>
        <DataTable
          columns={zoneColumns}
          rows={zones}
          isLoading={query.isFetching && !query.data}
          error={error}
          onRetry={query.refetch}
          emptyText="Belum ada zone Cloudflare."
          initialSorting={[{ id: 'name', desc: false }]}
        />
      </section>

      <section className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[12px] font-medium uppercase tracking-[0.04em] text-muted">
            Subdomain
          </h2>
          <button
            type="button"
            onClick={() => setAllRecords((value) => !value)}
            className="rounded-[10px] border border-line bg-surface px-2.5 py-1 text-[12px] text-muted hover:text-ink"
          >
            {allRecords ? 'Sembunyikan tipe lain' : 'Semua record'}
          </button>
        </div>
        {records.length === 0 && !error && query.data ? (
          <EmptyState text="Belum ada record." />
        ) : (
          <DataTable
            columns={recordColumns}
            rows={visibleRecords}
            isLoading={query.isFetching && !query.data}
            error={error}
            onRetry={query.refetch}
            emptyText="Belum ada record."
            initialSorting={[
              { id: 'name', desc: false },
              { id: 'type', desc: false },
            ]}
          />
        )}
      </section>
    </div>
  );
}
