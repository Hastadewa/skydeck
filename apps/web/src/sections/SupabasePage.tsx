import { useMemo, useState, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import {
  ArrowUpRight,
  ChevronDown,
  Database,
  HardDrive,
  KeyRound,
  RefreshCw,
  Table2,
  Users,
  Activity,
} from 'lucide-react';
import type { SupabaseProjectRow } from '@skydeck/shared';
import { useAccounts, useSupabase, useSupabaseDetail } from '../api/queries.js';
import { PageHeader } from '../components/PageHeader.js';
import { EmptyState, SectionError } from '../components/States.js';
import { formatBytes, formatDate, timeAgo, usageTone } from '../lib/format.js';
import { useUi } from '../lib/ui.js';

const TONE_BAR = {
  ok: 'bg-ok',
  warn: 'bg-warn',
  danger: 'bg-danger',
  unknown: 'bg-muted/40',
} as const;

function statusBadge(status: string): ReactNode {
  const healthy = status === 'ACTIVE_HEALTHY';
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11.5px] ${
        healthy ? 'bg-ok/10 text-ok' : 'bg-track text-muted'
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${healthy ? 'bg-ok' : 'bg-muted'}`} />
      {healthy ? 'aktif' : status === 'INACTIVE' ? 'nonaktif' : status}
    </span>
  );
}

function formatCount(value: number): string {
  return new Intl.NumberFormat('id-ID').format(value);
}

function ProjectAccordionPanel({ project }: { project: SupabaseProjectRow }): ReactNode {
  const isActive = project.status === 'ACTIVE_HEALTHY';
  const accountId = project.accountId ?? 'env-default';
  const detailQuery = useSupabaseDetail(accountId, project.id, isActive);
  const detail = detailQuery.data?.ok ? detailQuery.data.data : null;
  const error = detailQuery.data && !detailQuery.data.ok ? detailQuery.data.error.message : null;
  const isTumbuh = project.name.trim().toLowerCase() === 'tumbuh';

  const quickLinks = [
    { label: 'Overview', href: project.dashboardUrl },
    { label: 'Table Editor', href: `${project.dashboardUrl}/editor` },
    { label: 'Auth Users', href: `${project.dashboardUrl}/auth/users` },
    { label: 'SQL Editor', href: `${project.dashboardUrl}/sql` },
  ];

  return (
    <div className="space-y-4 border-t border-line bg-surface2/25 px-4 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-muted">
          <span className="rounded bg-track px-1.5 py-0.5 font-mono text-ink">
            ref: {project.id}
          </span>
          <span>Region: {project.region}</span>
          {project.databaseVersion ? <span>· Postgres {project.databaseVersion}</span> : null}
          <span>· Dibuat {formatDate(project.createdAt)}</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {isTumbuh ? (
            <Link
              to="/platform/tumbuh"
              className="inline-flex items-center gap-1 rounded-lg border border-accent/40 bg-accent-soft px-2.5 py-1 text-[11.5px] font-medium text-accent-ink hover:opacity-90"
            >
              Detail User Tumbuh
              <ArrowUpRight size={12} />
            </Link>
          ) : null}

          {quickLinks.map((item) => (
            <a
              key={item.label}
              href={item.href}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2 py-1 text-[11.5px] text-muted hover:text-ink"
            >
              {item.label}
              <ArrowUpRight size={11} />
            </a>
          ))}

          {isActive ? (
            <button
              type="button"
              onClick={detailQuery.refetch}
              className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2 py-1 text-[11.5px] text-muted hover:text-ink"
              title="Muat ulang detail project ini"
            >
              <RefreshCw
                size={11}
                className={detailQuery.isFetching ? 'motion-safe:animate-spin' : undefined}
              />
              Refresh
            </button>
          ) : null}
        </div>
      </div>

      {!isActive ? (
        <div className="rounded-lg border border-line/70 bg-surface px-3.5 py-3 text-[12.5px] text-muted">
          Project ini berstatus <span className="font-medium text-ink">{project.status}</span>{' '}
          (dipause/nonaktif), sehingga metrik database dan health layanan tidak tersedia. Buka
          dashboard Supabase jika ingin mengaktifkannya kembali.
        </div>
      ) : error ? (
        <SectionError message={error} onRetry={detailQuery.refetch} />
      ) : detailQuery.isFetching && !detail ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="h-[88px] rounded-xl border border-line bg-track/40 motion-safe:animate-pulse" />
          ))}
        </div>
      ) : detail ? (
        <>
          {detail.services.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[11px] font-medium uppercase tracking-[0.04em] text-muted">
                Layanan:
              </span>
              {detail.services.map((svc) => (
                <span
                  key={svc.name}
                  title={svc.version ? `${svc.name} ${svc.version}` : svc.status}
                  className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] ${
                    svc.healthy ? 'bg-ok/10 text-ok' : 'bg-danger/10 text-danger'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${svc.healthy ? 'bg-ok' : 'bg-danger'}`}
                  />
                  {svc.name}
                </span>
              ))}
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-xl border border-line bg-surface px-3.5 py-3">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.04em] text-muted">
                <span>Database Logis</span>
                <Database size={13} />
              </div>
              <div className="mt-1.5 text-[20px] font-semibold leading-none tabular-nums">
                {detail.database ? formatBytes(detail.database.sizeBytes) : '—'}
              </div>
              <div className="mt-1.5 text-[11.5px] text-muted">
                {detail.database
                  ? `${detail.database.publicTableCount} tabel public`
                  : 'tidak tersedia'}
                {detail.storage ? ` · ${detail.storage.bucketCount} bucket` : ''}
              </div>
            </div>

            <div className="rounded-xl border border-line bg-surface px-3.5 py-3">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.04em] text-muted">
                <span>Disk Fisik</span>
                <HardDrive size={13} />
              </div>
              <div className="mt-1.5 text-[20px] font-semibold leading-none tabular-nums">
                {detail.disk ? `${detail.disk.percent ?? 0}%` : '—'}
              </div>
              <div className="mt-1.5 text-[11.5px] text-muted">
                {detail.disk
                  ? `${formatBytes(detail.disk.usedBytes)} / ${formatBytes(detail.disk.sizeBytes)}`
                  : 'tidak tersedia'}
              </div>
              {detail.disk && detail.disk.percent !== null ? (
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-track">
                  <div
                    className={`h-full rounded-full ${TONE_BAR[usageTone(detail.disk.percent)]}`}
                    style={{ width: `${Math.min(detail.disk.percent, 100)}%` }}
                  />
                </div>
              ) : null}
            </div>

            <div className="rounded-xl border border-line bg-surface px-3.5 py-3">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.04em] text-muted">
                <span>Auth Users</span>
                <Users size={13} />
              </div>
              <div className="mt-1.5 text-[20px] font-semibold leading-none tabular-nums">
                {detail.auth ? formatCount(detail.auth.totalUsers) : '—'}
              </div>
              <div className="mt-1.5 text-[11.5px] text-muted">
                {detail.auth
                  ? `aktif 24j: ${detail.auth.active24h} · 7h: ${detail.auth.active7d}`
                  : 'tidak tersedia'}
              </div>
              {detail.auth?.lastUsedAt ? (
                <div className="mt-0.5 text-[11px] text-muted">
                  terakhir {timeAgo(detail.auth.lastUsedAt)}
                </div>
              ) : null}
            </div>

            <div className="rounded-xl border border-line bg-surface px-3.5 py-3">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.04em] text-muted">
                <span>Request API (24j)</span>
                <Activity size={13} />
              </div>
              <div className="mt-1.5 text-[20px] font-semibold leading-none tabular-nums">
                {detail.requests24h ? formatCount(detail.requests24h.total) : '—'}
              </div>
              <div className="mt-1.5 text-[11.5px] text-muted">
                {detail.requests24h
                  ? `REST ${formatCount(detail.requests24h.rest)} · Auth ${formatCount(detail.requests24h.auth)}`
                  : 'tidak tersedia'}
              </div>
            </div>
          </div>

          {detail.database && detail.database.tables.length > 0 ? (
            <div className="overflow-hidden rounded-xl border border-line bg-surface">
              <div className="flex items-center justify-between border-b border-line px-3.5 py-2">
                <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium uppercase tracking-[0.04em] text-muted">
                  <Table2 size={13} />
                  Tabel Public Teratas
                </span>
                {detail.storage ? (
                  <span className="text-[11px] text-muted">
                    Storage: {formatBytes(detail.storage.totalBytes)} ({detail.storage.bucketCount}{' '}
                    bucket)
                  </span>
                ) : null}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-[12px]">
                  <thead>
                    <tr className="border-b border-line text-[11px] uppercase tracking-[0.04em] text-muted">
                      <th className="px-3.5 py-2 font-medium">Tabel</th>
                      <th className="px-3.5 py-2 font-medium text-right">Estimasi Baris</th>
                      <th className="px-3.5 py-2 font-medium text-right">Ukuran</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.database.tables.map((table) => (
                      <tr
                        key={table.name}
                        className="border-b border-line/60 last:border-0 hover:bg-surface2/60"
                      >
                        <td className="px-3.5 py-2 font-mono text-ink">{table.name}</td>
                        <td className="px-3.5 py-2 text-right tabular-nums text-muted">
                          {formatCount(table.rowEstimate)}
                        </td>
                        <td className="px-3.5 py-2 text-right tabular-nums text-muted">
                          {formatBytes(table.totalBytes)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

export function SupabasePage(): ReactNode {
  const { search } = useUi();
  const query = useSupabase();
  const accountsQuery = useAccounts();
  const [accountFilter, setAccountFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const error = query.data && !query.data.ok ? query.data.error.message : null;
  const rows = query.data?.ok ? query.data.data : [];
  const supabaseAccounts = (accountsQuery.data?.ok ? accountsQuery.data.data : []).filter(
    (a) => a.provider === 'supabase',
  );

  const countByAccount = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of rows) {
      const id = row.accountId ?? 'env-default';
      map.set(id, (map.get(id) ?? 0) + 1);
    }
    return map;
  }, [rows]);

  const activeTotal = useMemo(
    () => rows.filter((r) => r.status === 'ACTIVE_HEALTHY').length,
    [rows],
  );
  const inactiveTotal = rows.length - activeTotal;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      const accId = row.accountId ?? 'env-default';
      if (accountFilter !== 'all' && accId !== accountFilter) return false;
      const isHealthy = row.status === 'ACTIVE_HEALTHY';
      if (statusFilter === 'active' && !isHealthy) return false;
      if (statusFilter === 'inactive' && isHealthy) return false;
      if (!q) return true;
      return `${row.name} ${row.id} ${row.region} ${row.status} ${row.accountLabel ?? ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [rows, search, accountFilter, statusFilter]);

  const groups = useMemo(() => {
    const map = new Map<string, { id: string; label: string; projects: SupabaseProjectRow[] }>();
    for (const acc of supabaseAccounts) {
      if (accountFilter !== 'all' && acc.id !== accountFilter) continue;
      map.set(acc.id, { id: acc.id, label: acc.label, projects: [] });
    }
    for (const row of filtered) {
      const id = row.accountId ?? 'env-default';
      const label = row.accountLabel ?? 'Akun Utama';
      const existing = map.get(id) ?? { id, label, projects: [] };
      existing.projects.push(row);
      map.set(id, existing);
    }
    const list = [...map.values()].filter(
      (g) =>
        g.projects.length > 0 ||
        (search.trim() === '' && statusFilter === 'all' && supabaseAccounts.length > 1),
    );
    for (const group of list) {
      group.projects.sort((a, b) => {
        const aActive = a.status === 'ACTIVE_HEALTHY' ? 1 : 0;
        const bActive = b.status === 'ACTIVE_HEALTHY' ? 1 : 0;
        if (bActive !== aActive) return bActive - aActive;
        return Date.parse(b.createdAt) - Date.parse(a.createdAt);
      });
    }
    return list;
  }, [filtered, supabaseAccounts, search, accountFilter, statusFilter]);

  const toggleProject = (key: string) => {
    setExpandedIds((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 flex-1">
          <PageHeader
            title="Supabase"
            subtitle="Klik project untuk membuka detail database, disk, auth, dan layanan (di-cache 5 menit)."
            url="https://supabase.com/dashboard/projects"
            onRefresh={query.refetch}
            isFetching={query.isFetching}
            fetchedAt={query.data?.ok ? query.data.fetchedAt : null}
          />
        </div>
        <Link
          to="/env"
          className="inline-flex items-center gap-1.5 rounded-[10px] border border-line bg-surface px-3 py-1.5 text-[12.5px] text-muted hover:text-ink"
        >
          <KeyRound size={13} />
          Kelola di Env ({supabaseAccounts.length})
        </Link>
      </div>

      {rows.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {supabaseAccounts.length > 1 ? (
              <>
                <button
                  type="button"
                  onClick={() => setAccountFilter('all')}
                  className={`inline-flex items-center gap-1.5 rounded-[10px] border px-2.5 py-1 text-[12px] ${
                    accountFilter === 'all'
                      ? 'border-accent/40 bg-accent-soft font-medium text-accent-ink'
                      : 'border-line bg-surface text-muted hover:text-ink'
                  }`}
                >
                  Semua Akun
                  <span className="tabular-nums opacity-75">{rows.length}</span>
                </button>
                {supabaseAccounts.map((acc) => (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => setAccountFilter(acc.id)}
                    className={`inline-flex items-center gap-1.5 rounded-[10px] border px-2.5 py-1 text-[12px] ${
                      accountFilter === acc.id
                        ? 'border-accent/40 bg-accent-soft font-medium text-accent-ink'
                        : 'border-line bg-surface text-muted hover:text-ink'
                    }`}
                  >
                    {acc.label}
                    <span className="tabular-nums opacity-75">
                      {countByAccount.get(acc.id) ?? 0}
                    </span>
                  </button>
                ))}
              </>
            ) : null}
          </div>

          <div className="flex items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'Semua', count: rows.length },
                { id: 'active', label: 'Aktif', count: activeTotal },
                { id: 'inactive', label: 'Nonaktif', count: inactiveTotal },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setStatusFilter(btn.id)}
                className={`inline-flex items-center gap-1.5 rounded-[10px] border px-2.5 py-1 text-[12px] ${
                  statusFilter === btn.id
                    ? 'border-accent/40 bg-accent-soft font-medium text-accent-ink'
                    : 'border-line bg-surface text-muted hover:text-ink'
                }`}
              >
                {btn.label}
                <span className="tabular-nums opacity-75">{btn.count}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {error ? (
        <SectionError message={error} onRetry={query.refetch} />
      ) : query.isFetching && rows.length === 0 ? (
        <div className="card divide-y divide-line">
          {[0, 1, 2].map((index) => (
            <div key={index} className="h-[58px] motion-safe:animate-pulse bg-track/40" />
          ))}
        </div>
      ) : groups.length === 0 ? (
        <EmptyState
          text={
            rows.length === 0
              ? 'Belum ada project Supabase. Tambahkan akun lewat menu Env.'
              : 'Tidak ada project yang cocok dengan filter atau pencarian.'
          }
        />
      ) : (
        <div className="space-y-4">
          {groups.map((group) => {
            const activeInGroup = group.projects.filter(
              (p) => p.status === 'ACTIVE_HEALTHY',
            ).length;
            const inactiveInGroup = group.projects.length - activeInGroup;

            return (
              <section key={group.id} className="space-y-2">
                {groups.length > 1 || supabaseAccounts.length > 1 ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                    <div className="flex items-center gap-2">
                      <h2 className="text-[12px] font-semibold uppercase tracking-[0.04em] text-ink">
                        {group.label}
                      </h2>
                      <span className="rounded-full bg-track px-2 py-0.5 text-[11px] tabular-nums text-muted">
                        {group.projects.length} project
                      </span>
                    </div>
                    <span className="text-[11.5px] tabular-nums text-muted">
                      <span className={activeInGroup > 0 ? 'text-ok' : undefined}>
                        {activeInGroup} aktif
                      </span>
                      {' · '}
                      {inactiveInGroup} nonaktif
                    </span>
                  </div>
                ) : null}

                {group.projects.length === 0 ? (
                  <EmptyState text={`Belum ada project di ${group.label}.`} />
                ) : (
                  <div className="card divide-y divide-line overflow-hidden">
                    {group.projects.map((project) => {
                      const key = `${group.id}:${project.id}`;
                      const open = Boolean(expandedIds[key]);

                      return (
                        <div key={key}>
                          <button
                            type="button"
                            onClick={() => toggleProject(key)}
                            aria-expanded={open}
                            className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-surface2/60"
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <ChevronDown
                                size={15}
                                className={`shrink-0 text-muted transition-transform ${
                                  open ? 'rotate-0' : '-rotate-90'
                                }`}
                              />
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono text-[13px] font-semibold text-ink">
                                    {project.name}
                                  </span>
                                  {statusBadge(project.status)}
                                </div>
                                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11.5px] text-muted">
                                  <span className="font-mono">{project.region}</span>
                                  <span>·</span>
                                  <span className="font-mono text-muted/80">{project.id}</span>
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-3 text-[12px] text-muted">
                              {project.databaseVersion ? (
                                <span className="hidden rounded bg-track px-1.5 py-0.5 font-mono text-[11px] sm:inline">
                                  PG {project.databaseVersion.split('.').slice(0, 2).join('.')}
                                </span>
                              ) : null}
                              <span className="tabular-nums">{timeAgo(project.createdAt)}</span>
                            </div>
                          </button>

                          {open ? <ProjectAccordionPanel project={project} /> : null}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
