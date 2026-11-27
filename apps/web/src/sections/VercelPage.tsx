import { useMemo, useState, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { ArrowUpRight, ChevronDown, Globe, KeyRound } from 'lucide-react';
import type { VercelProjectRow } from '@skydeck/shared';
import { useAccounts, useVercel } from '../api/queries.js';
import { PageHeader } from '../components/PageHeader.js';
import { EmptyState, SectionError } from '../components/States.js';
import { StatusDot, type DeploymentStatus } from '../components/StatusDot.js';
import { formatDate, timeAgo } from '../lib/format.js';
import { useUi } from '../lib/ui.js';
import { partitionVercelDomains } from '../lib/vercel.js';

function DomainChips({
  domains,
  highlight = false,
}: {
  domains: string[];
  highlight?: boolean;
}): ReactNode {
  return (
    <div className="flex flex-wrap gap-1.5">
      {domains.map((domain) => (
        <a
          key={domain}
          href={`https://${domain}`}
          target="_blank"
          rel="noreferrer"
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-[11.5px] transition-colors ${
            highlight
              ? 'border-accent/35 bg-accent-soft/60 text-ink hover:border-accent hover:text-accent'
              : 'border-line bg-surface text-muted hover:border-accent/40 hover:text-ink'
          }`}
        >
          <Globe size={11} className={highlight ? 'text-accent' : 'text-muted'} />
          {domain}
          <ArrowUpRight size={11} className="opacity-70" />
        </a>
      ))}
    </div>
  );
}

export function VercelPage(): ReactNode {
  const { search } = useUi();
  const query = useVercel();
  const accountsQuery = useAccounts();
  const [accountFilter, setAccountFilter] = useState<string>('all');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [showPreviews, setShowPreviews] = useState<Record<string, boolean>>({});

  const error = query.data && !query.data.ok ? query.data.error.message : null;
  const rows = query.data?.ok ? query.data.data : [];
  const vercelAccounts = (accountsQuery.data?.ok ? accountsQuery.data.data : []).filter(
    (a) => a.provider === 'vercel',
  );

  const countByAccount = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of rows) {
      const id = row.accountId ?? 'env-default';
      map.set(id, (map.get(id) ?? 0) + 1);
    }
    return map;
  }, [rows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      const accId = row.accountId ?? 'env-default';
      if (accountFilter !== 'all' && accId !== accountFilter) return false;
      if (!q) return true;
      return `${row.name} ${row.framework ?? ''} ${row.domains.join(' ')} ${row.accountLabel ?? ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [rows, search, accountFilter]);

  const groups = useMemo(() => {
    const map = new Map<string, { id: string; label: string; projects: VercelProjectRow[] }>();
    for (const acc of vercelAccounts) {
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
      (g) => g.projects.length > 0 || (search.trim() === '' && vercelAccounts.length > 1),
    );
    for (const group of list) {
      group.projects.sort((a, b) => {
        const aMs = a.latestDeployment ? Date.parse(a.latestDeployment.createdAt) : 0;
        const bMs = b.latestDeployment ? Date.parse(b.latestDeployment.createdAt) : 0;
        return bMs - aMs;
      });
    }
    return list;
  }, [filtered, vercelAccounts, search, accountFilter]);

  const toggleProject = (key: string) => {
    setExpandedIds((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 flex-1">
          <PageHeader
            title="Vercel"
            subtitle="Project, custom domain, dan deployment terakhir dari semua akun Vercel."
            url="https://vercel.com/dashboard"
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
          Kelola di Env ({vercelAccounts.length})
        </Link>
      </div>

      {vercelAccounts.length > 1 ? (
        <div className="flex flex-wrap items-center gap-1.5">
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
          {vercelAccounts.map((acc) => {
            const active = accountFilter === acc.id;
            return (
              <button
                key={acc.id}
                type="button"
                onClick={() => setAccountFilter(acc.id)}
                className={`inline-flex items-center gap-1.5 rounded-[10px] border px-2.5 py-1 text-[12px] ${
                  active
                    ? 'border-accent/40 bg-accent-soft font-medium text-accent-ink'
                    : 'border-line bg-surface text-muted hover:text-ink'
                }`}
              >
                {acc.label}
                <span className="tabular-nums opacity-75">{countByAccount.get(acc.id) ?? 0}</span>
              </button>
            );
          })}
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
              ? 'Belum ada project Vercel. Tambahkan akun lewat menu Env.'
              : 'Tidak ada project yang cocok dengan filter atau pencarian.'
          }
        />
      ) : (
        <div className="space-y-4">
          {groups.map((group) => {
            const readyCount = group.projects.filter(
              (p) => p.latestDeployment?.state === 'READY',
            ).length;
            const failedCount = group.projects.filter(
              (p) => p.latestDeployment?.state === 'ERROR',
            ).length;

            return (
              <section key={group.id} className="space-y-2">
                {groups.length > 1 || vercelAccounts.length > 1 ? (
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
                      {readyCount} siap
                      {failedCount > 0 ? (
                        <span className="text-danger"> · {failedCount} gagal</span>
                      ) : null}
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
                      const dom = partitionVercelDomains(project.domains);
                      const showingAll = Boolean(showPreviews[key]);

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
                                <div className="flex flex-wrap items-center gap-2.5">
                                  <span className="font-mono text-[13px] font-semibold text-ink">
                                    {project.name}
                                  </span>
                                  <StatusDot
                                    state={
                                      (project.latestDeployment?.state ??
                                        'unknown') as DeploymentStatus
                                    }
                                  />
                                  {project.framework ? (
                                    <span className="rounded bg-track px-1.5 py-0.5 font-mono text-[10.5px] text-muted">
                                      {project.framework}
                                    </span>
                                  ) : null}
                                </div>
                                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11.5px] text-muted">
                                  {dom.primary ? (
                                    <span className="inline-flex items-center gap-1 font-mono text-ink/80">
                                      <Globe size={11} className="text-muted" />
                                      {dom.primary}
                                    </span>
                                  ) : (
                                    <span>tanpa domain</span>
                                  )}
                                  {dom.custom.length > 1 ? (
                                    <span className="text-[11px] text-muted">
                                      +{dom.custom.length - 1} custom
                                    </span>
                                  ) : null}
                                </div>
                              </div>
                            </div>

                            <span className="text-[12px] tabular-nums text-muted">
                              {project.latestDeployment
                                ? timeAgo(project.latestDeployment.createdAt)
                                : 'belum pernah deploy'}
                            </span>
                          </button>

                          {open ? (
                            <div className="space-y-3 border-t border-line bg-surface2/25 px-4 py-3.5 text-[12.5px]">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="text-[11.5px] text-muted">
                                  ID: <span className="font-mono text-ink">{project.id}</span>
                                  {project.latestDeployment ? (
                                    <>
                                      {' · '}Deploy terakhir:{' '}
                                      {formatDate(project.latestDeployment.createdAt)}
                                    </>
                                  ) : null}
                                </div>

                                <div className="flex items-center gap-1.5">
                                  {dom.primary ? (
                                    <a
                                      href={`https://${dom.primary}`}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="inline-flex items-center gap-1 rounded-lg border border-accent/40 bg-accent-soft px-2.5 py-1 text-[11.5px] font-medium text-accent-ink hover:opacity-90"
                                    >
                                      Buka Web
                                      <ArrowUpRight size={12} />
                                    </a>
                                  ) : null}
                                  <a
                                    href={project.dashboardUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1 text-[11.5px] text-muted hover:text-ink"
                                  >
                                    Dashboard Vercel
                                    <ArrowUpRight size={12} />
                                  </a>
                                </div>
                              </div>

                              {dom.custom.length > 0 ? (
                                <div className="space-y-1.5">
                                  <div className="text-[11px] font-medium uppercase tracking-[0.04em] text-muted">
                                    Domain Custom ({dom.custom.length})
                                  </div>
                                  <DomainChips domains={dom.custom} highlight />
                                </div>
                              ) : null}

                              {dom.vercelPrimary.length > 0 || dom.vercelPreview.length > 0 ? (
                                <div className="space-y-1.5">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-[11px] font-medium uppercase tracking-[0.04em] text-muted">
                                      Alias Vercel
                                    </span>
                                    {dom.vercelPreview.length > 0 ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setShowPreviews((prev) => ({
                                            ...prev,
                                            [key]: !prev[key],
                                          }))
                                        }
                                        className="text-[11px] text-muted hover:text-ink"
                                      >
                                        {showingAll
                                          ? 'Sembunyikan alias preview'
                                          : `Tampilkan +${dom.vercelPreview.length} alias preview`}
                                      </button>
                                    ) : null}
                                  </div>
                                  <DomainChips
                                    domains={
                                      showingAll
                                        ? [...dom.vercelPrimary, ...dom.vercelPreview]
                                        : dom.vercelPrimary.length > 0
                                          ? dom.vercelPrimary
                                          : dom.vercelPreview.slice(0, 1)
                                    }
                                  />
                                </div>
                              ) : null}
                            </div>
                          ) : null}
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
