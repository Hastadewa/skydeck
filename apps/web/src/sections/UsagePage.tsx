import type { ReactNode } from 'react';
import { AlertCircle, Database, Info, Triangle } from 'lucide-react';
import type { ProviderUsage } from '@skydeck/shared';
import { useUsage } from '../api/queries.js';
import { PageHeader } from '../components/PageHeader.js';
import { SectionError } from '../components/States.js';
import { UsageBar } from '../components/UsageBar.js';
import { UsageChart } from '../components/UsageChart.js';

function projectStatusBadge(status: string): ReactNode {
  const healthy = status === 'ACTIVE_HEALTHY';
  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-[10.5px] ${
        healthy ? 'bg-ok/10 text-ok' : 'bg-track text-muted'
      }`}
    >
      {healthy ? 'aktif' : status === 'INACTIVE' ? 'nonaktif' : status}
    </span>
  );
}

function ProviderCard({ provider }: { provider: ProviderUsage }): ReactNode {
  const isVercel = provider.provider === 'vercel';
  const Icon = isVercel ? Triangle : Database;
  const baseTitle = isVercel ? 'Vercel' : 'Supabase';
  const title = provider.accountLabel ? `${baseTitle} · ${provider.accountLabel}` : baseTitle;

  return (
    <div className="card flex flex-col space-y-5 p-4 md:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
        <div className="flex items-center gap-2.5">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-surface2 text-ink">
            <Icon size={15} />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-[14px] font-semibold text-ink">{title}</h3>
              {provider.plan ? (
                <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent-ink">
                  {provider.plan}
                </span>
              ) : null}
            </div>
            <p className="text-[11.5px] text-muted">Periode: {provider.periodLabel}</p>
          </div>
        </div>

        <span
          className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
            provider.available ? 'bg-ok/10 text-ok' : 'bg-danger/10 text-danger'
          }`}
        >
          {provider.available ? 'Aktif' : 'Tidak tersedia'}
        </span>
      </div>

      {!provider.available ? (
        <div className="flex items-start gap-2.5 rounded-lg border border-line bg-surface2/60 p-3 text-[12.5px] text-muted">
          <AlertCircle size={15} className="mt-0.5 shrink-0 text-warn" />
          <div>
            <p className="font-medium text-ink">Data pemakaian tidak tersedia</p>
            <p className="mt-0.5">
              {provider.error ?? 'Token API belum dikonfigurasi atau tidak memiliki izin yang cukup.'}
            </p>
          </div>
        </div>
      ) : (
        <>
          {provider.metrics.length > 0 ? (
            <div className="space-y-3.5">
              <h4 className="text-[11px] font-medium uppercase tracking-[0.04em] text-muted">
                Metrik Pemakaian
              </h4>
              <div className="grid gap-3.5 sm:grid-cols-2">
                {provider.metrics.map((metric) => (
                  <UsageBar key={metric.key} metric={metric} />
                ))}
              </div>
            </div>
          ) : null}

          {provider.projects && provider.projects.length > 0 ? (
            <div className="space-y-2.5 pt-1">
              <h4 className="text-[11px] font-medium uppercase tracking-[0.04em] text-muted">
                Pemakaian per Project ({provider.projects.length})
              </h4>
              <div className="space-y-2.5">
                {provider.projects.map((proj) => (
                  <div
                    key={proj.id}
                    className="space-y-2 rounded-lg border border-line/70 bg-surface2/30 p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <a
                        href={proj.dashboardUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="font-mono text-[12.5px] font-medium hover:text-accent"
                      >
                        {proj.name}
                      </a>
                      {projectStatusBadge(proj.status)}
                    </div>
                    {proj.metrics.length > 0 ? (
                      <div className="space-y-2">
                        {proj.metrics.map((m) => (
                          <UsageBar key={m.key} metric={m} />
                        ))}
                      </div>
                    ) : (
                      <p className="text-[11.5px] text-muted">
                        Project nonaktif — metrik disk tidak tersedia.
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {provider.series && provider.series.length > 0 ? (
            <div className="space-y-3 border-t border-line/60 pt-3">
              <h4 className="text-[11px] font-medium uppercase tracking-[0.04em] text-muted">
                Tren Aktivitas
              </h4>
              <div className="grid gap-4 sm:grid-cols-2">
                {provider.series.map((s) => (
                  <UsageChart key={s.key} series={s} />
                ))}
              </div>
            </div>
          ) : null}

          {!isVercel ? (
            <div className="mt-auto flex items-start gap-2 rounded-lg border border-line/60 bg-surface2/40 px-3 py-2 text-[11.5px] text-muted">
              <Info size={14} className="mt-0.5 shrink-0 text-muted" />
              <span>
                Catatan: Egress, MAU, storage, dan invoice Supabase tidak tersedia via Management API.
              </span>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

export function UsagePage(): ReactNode {
  const query = useUsage();
  const error = query.data && !query.data.ok ? query.data.error.message : null;
  const report = query.data?.ok ? query.data.data : null;

  const vercelProviders = report?.providers.filter((p) => p.provider === 'vercel') ?? [];
  const supabaseProviders = report?.providers.filter((p) => p.provider === 'supabase') ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Kuota & Pemakaian"
        subtitle="Pemakaian semua akun Vercel & Supabase vs batas kuota (cache 30 menit)."
        url="https://vercel.com/dashboard/usage"
        onRefresh={query.refetch}
        isFetching={query.isFetching}
        fetchedAt={query.data?.ok ? query.data.fetchedAt : null}
      />

      {error ? (
        <SectionError message={error} onRetry={query.refetch} />
      ) : query.isFetching && !report ? (
        <div className="card flex items-center justify-center p-12 text-[13px] text-muted">
          Memuat data pemakaian kuota…
        </div>
      ) : report ? (
        <div className="space-y-6">
          {vercelProviders.length > 0 ? (
            <section className="space-y-3">
              <div className="flex items-center gap-2 px-1">
                <Triangle size={13} className="text-muted" />
                <h2 className="text-[12px] font-semibold uppercase tracking-[0.04em] text-muted">
                  Vercel
                </h2>
                <span className="rounded-full bg-track px-2 py-0.5 text-[11px] tabular-nums text-muted">
                  {vercelProviders.length} akun
                </span>
              </div>
              <div className="grid gap-4 lg:grid-cols-2">
                {vercelProviders.map((p, index) => (
                  <ProviderCard key={`vercel-${p.accountId ?? index}`} provider={p} />
                ))}
              </div>
            </section>
          ) : null}

          {supabaseProviders.length > 0 ? (
            <section className="space-y-3">
              <div className="flex items-center gap-2 px-1">
                <Database size={13} className="text-muted" />
                <h2 className="text-[12px] font-semibold uppercase tracking-[0.04em] text-muted">
                  Supabase
                </h2>
                <span className="rounded-full bg-track px-2 py-0.5 text-[11px] tabular-nums text-muted">
                  {supabaseProviders.length} akun
                </span>
              </div>
              <div className="grid gap-4 lg:grid-cols-2">
                {supabaseProviders.map((p, index) => (
                  <ProviderCard key={`supabase-${p.accountId ?? index}`} provider={p} />
                ))}
              </div>
            </section>
          ) : null}
        </div>
      ) : (
        <div className="card p-8 text-center text-[13px] text-muted">
          Belum ada data pemakaian.
        </div>
      )}
    </div>
  );
}
