import { useMemo, useState, type ReactNode } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { ArrowUpRight } from 'lucide-react';
import type { TumbuhUserRow } from '@skydeck/shared';
import { useTumbuh } from '../api/queries.js';
import { DataTable } from '../components/DataTable.js';
import { PageHeader } from '../components/PageHeader.js';
import { formatDate, timeAgo } from '../lib/format.js';
import {
  activityBucket,
  activityMeta,
  filterTumbuhUsers,
  formatDateTime,
  type TumbuhFilter,
} from '../lib/tumbuh.js';

function KpiCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: ReactNode;
  hint: string;
}): ReactNode {
  return (
    <div className="card px-4 py-3.5">
      <div className="text-[11.5px] uppercase tracking-[0.04em] text-muted">{label}</div>
      <div className="mt-1.5 text-[26px] font-semibold leading-none tabular-nums">{value}</div>
      <div className="mt-1.5 text-[11.5px] text-muted">{hint}</div>
    </div>
  );
}

const columns: ColumnDef<TumbuhUserRow, unknown>[] = [
  {
    id: 'user',
    accessorKey: 'username',
    header: 'User',
    cell: ({ row }) => {
      const user = row.original;
      const isDemo = user.username.toLowerCase() === 'rina';
      const subtitle = [user.displayName, user.tutoringName].filter(Boolean).join(' · ');

      return (
        <div className="min-w-[160px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[12.5px] font-medium text-ink">{user.username}</span>
            {isDemo ? (
              <span className="rounded-full bg-accent-soft px-1.5 py-0.5 text-[10px] font-medium text-accent-ink">
                demo
              </span>
            ) : null}
            {!user.hasProfile ? (
              <span className="rounded-full bg-track px-1.5 py-0.5 text-[10px] text-muted">
                belum isi profil
              </span>
            ) : null}
          </div>
          {subtitle ? <div className="mt-0.5 text-[11.5px] text-muted">{subtitle}</div> : null}
        </div>
      );
    },
  },
  {
    id: 'status',
    accessorFn: (row) => (row.lastUsedAt ? Date.parse(row.lastUsedAt) : 0),
    header: 'Status',
    cell: ({ row }) => {
      const meta = activityMeta(activityBucket(row.original.lastUsedAt));
      return (
        <span className={`inline-flex rounded-full px-2 py-0.5 text-[11.5px] ${meta.className}`}>
          {meta.label}
        </span>
      );
    },
  },
  {
    id: 'lastUsed',
    accessorFn: (row) => (row.lastUsedAt ? Date.parse(row.lastUsedAt) : 0),
    header: 'Terakhir dipakai',
    cell: ({ row }) => {
      const { lastUsedAt } = row.original;
      if (!lastUsedAt) {
        return <span className="text-[12.5px] text-muted">belum pernah</span>;
      }
      return (
        <div title={formatDateTime(lastUsedAt)}>
          <div className="text-[12.5px] text-ink">{timeAgo(lastUsedAt)}</div>
          <div className="text-[11px] text-muted">{formatDateTime(lastUsedAt)}</div>
        </div>
      );
    },
  },
  {
    id: 'activity',
    accessorFn: (row) => row.reportCount * 1000 + row.studentCount,
    header: 'Aktivitas',
    cell: ({ row }) => {
      const { studentCount, reportCount, lastReportAt } = row.original;
      return (
        <div>
          <div className="text-[12.5px] text-ink">
            {studentCount} anak · {reportCount} laporan
          </div>
          {lastReportAt ? (
            <div className="text-[11px] text-muted">laporan {timeAgo(lastReportAt)}</div>
          ) : null}
        </div>
      );
    },
  },
  {
    id: 'created',
    accessorFn: (row) => Date.parse(row.createdAt) || 0,
    header: 'Terdaftar',
    cell: ({ row }) => (
      <span className="text-[12.5px] text-muted">{formatDate(row.original.createdAt)}</span>
    ),
  },
];

export function TumbuhPage(): ReactNode {
  const query = useTumbuh();
  const [filter, setFilter] = useState<TumbuhFilter>('all');

  const error = query.data && !query.data.ok ? query.data.error.message : null;
  const overview = query.data?.ok ? query.data.data : null;
  const users = overview?.users ?? [];
  const filteredUsers = useMemo(() => filterTumbuhUsers(users, filter), [users, filter]);

  const filterButtons: Array<{ id: TumbuhFilter; label: string; count?: number }> = [
    { id: 'all', label: 'Semua', count: overview?.summary.totalUsers },
    { id: '24h', label: 'Aktif 24 jam', count: overview?.summary.active24h },
    { id: '7d', label: 'Aktif 7 hari', count: overview?.summary.active7d },
    { id: 'reports', label: 'Punya laporan', count: overview?.summary.withReports },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Tumbuh"
        subtitle="Semua akun terdaftar, user aktif, dan waktu terakhir aplikasi dipakai."
        url={overview?.appUrl ?? 'https://tumbuh.hastadewa.my.id'}
        onRefresh={query.refetch}
        isFetching={query.isFetching}
        fetchedAt={query.data?.ok ? query.data.fetchedAt : null}
      />

      {overview ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            label="User aktif (24 jam)"
            value={overview.summary.active24h}
            hint={`dari ${overview.summary.totalUsers} total akun`}
          />
          <KpiCard
            label="User aktif (7 hari)"
            value={overview.summary.active7d}
            hint={`aktif 30 hari: ${overview.summary.active30d}`}
          />
          <KpiCard
            label="Total akun"
            value={overview.summary.totalUsers}
            hint={`${overview.summary.withProfile} isi profil · ${overview.summary.withReports} buat laporan`}
          />
          <KpiCard
            label="Terakhir dipakai"
            value={
              <span className="text-[20px]">
                {overview.summary.lastUsedAt ? timeAgo(overview.summary.lastUsedAt) : '—'}
              </span>
            }
            hint={formatDateTime(overview.summary.lastUsedAt)}
          />
        </div>
      ) : query.isFetching && !error ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((index) => (
            <div key={index} className="card h-[104px] motion-safe:animate-pulse bg-track/40" />
          ))}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {filterButtons.map((btn) => {
            const active = filter === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => setFilter(btn.id)}
                className={`inline-flex items-center gap-1.5 rounded-[10px] border px-2.5 py-1 text-[12px] ${
                  active
                    ? 'border-accent/40 bg-accent-soft font-medium text-accent-ink'
                    : 'border-line bg-surface text-muted hover:text-ink'
                }`}
              >
                <span>{btn.label}</span>
                {btn.count !== undefined ? (
                  <span className="tabular-nums opacity-75">{btn.count}</span>
                ) : null}
              </button>
            );
          })}
        </div>

        {overview ? (
          <a
            href={overview.dashboardUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-[12px] text-muted hover:text-ink"
          >
            Supabase project
            <ArrowUpRight size={13} />
          </a>
        ) : null}
      </div>

      <div className="overflow-x-auto">
        <DataTable
          columns={columns}
          rows={filteredUsers}
          isLoading={query.isFetching && !query.data}
          error={error}
          onRetry={query.refetch}
          emptyText="Belum ada user yang cocok dengan filter."
          initialSorting={[{ id: 'lastUsed', desc: true }]}
        />
      </div>
    </div>
  );
}
