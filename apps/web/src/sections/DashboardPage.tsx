import type { ReactNode } from 'react';
import type { ApiResponse } from '@skydeck/shared';
import {
  useCloudflare,
  useDomains,
  useMonitors,
  useSupabase,
  useUsage,
  useVercel,
} from '../api/queries.js';
import { AttentionList } from '../components/AttentionList.js';
import { BarList } from '../components/BarList.js';
import { DonutChart } from '../components/DonutChart.js';
import { SectionError } from '../components/States.js';
import { attentionItems, summarize } from '../lib/aggregate.js';
import { highestUsage } from '../lib/usage.js';
import { useUi } from '../lib/ui.js';
import { ServerSection } from './ServerSection.js';

function okData<T>(response: ApiResponse<T> | undefined): T | null {
  return response?.ok ? response.data : null;
}

function errorOf(name: string, response: ApiResponse<unknown> | undefined): string | null {
  return response && !response.ok ? `${name}: ${response.error.message}` : null;
}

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

function Skeleton(): ReactNode {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {[0, 1, 2, 3, 4].map((index) => (
          <div key={index} className="card h-[104px] motion-safe:animate-pulse bg-track/40" />
        ))}
      </div>
      <div className="card h-[64px] motion-safe:animate-pulse bg-track/40" />
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="card h-[230px] motion-safe:animate-pulse bg-track/40" />
        <div className="card h-[230px] motion-safe:animate-pulse bg-track/40" />
      </div>
    </div>
  );
}

export function DashboardPage(): ReactNode {
  const { refreshAll } = useUi();
  const vercel = useVercel();
  const supabase = useSupabase();
  const cloudflare = useCloudflare();
  const domains = useDomains();
  const usage = useUsage();
  const monitors = useMonitors();

  const vRows = okData(vercel.data);
  const sRows = okData(supabase.data);
  const dRows = okData(domains.data);
  const uReport = okData(usage.data);
  const mRows = okData(monitors.data);
  const peakUsage = highestUsage(uReport);

  const errors = [
    errorOf('Vercel', vercel.data),
    errorOf('Supabase', supabase.data),
    errorOf('Cloudflare', cloudflare.data),
    errorOf('Domain', domains.data),
  ].filter((value): value is string => value !== null);

  const input = {
    vercel: vRows ?? [],
    supabase: sRows ?? [],
    domains: dRows ?? [],
    errors,
    usage: uReport,
    monitors: mRows,
  };
  const summary = summarize(input);
  const attention = attentionItems(input);

  const all = [vercel, supabase, cloudflare, domains, usage];
  const settled = all.every((query) => query.data !== undefined);
  const allFailed = all.every((query) => query.data !== undefined && !query.data.ok);
  const nothingLoaded = all.every((query) => query.data === undefined);

  const deploySegments = [
    {
      label: 'siap',
      value: input.vercel.filter((project) => project.latestDeployment?.state === 'READY').length,
      color: 'var(--color-ok)',
    },
    {
      label: 'membangun',
      value: input.vercel.filter((project) => {
        const state = project.latestDeployment?.state;
        return state === 'BUILDING' || state === 'QUEUED' || state === 'INITIALIZING';
      }).length,
      color: 'var(--color-warn)',
    },
    {
      label: 'gagal',
      value: input.vercel.filter((project) => project.latestDeployment?.state === 'ERROR').length,
      color: 'var(--color-danger)',
    },
    {
      label: 'belum deploy',
      value: input.vercel.filter((project) => project.latestDeployment === null).length,
      color: 'var(--color-line)',
    },
  ];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[21px] font-semibold leading-tight tracking-[-0.01em]">Dashboard</h1>
        <p className="mt-1 text-[12.5px] text-muted">Ringkasan semua platform dalam satu layar.</p>
      </div>

      {nothingLoaded ? (
        <Skeleton />
      ) : allFailed ? (
        <SectionError message={errors.join(' · ')} onRetry={refreshAll} />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            <KpiCard
              label="Project total"
              value={vRows && sRows ? summary.totalProjects : '—'}
              hint={
                vRows && sRows
                  ? `${vRows.length} Vercel · ${sRows.length} Supabase`
                  : 'Vercel + Supabase'
              }
            />
            <KpiCard
              label="Project sehat"
              value={vRows && sRows ? summary.healthy : '—'}
              hint="deploy siap / DB aktif"
            />
            <KpiCard
              label="Domain < 30 hari"
              value={dRows ? summary.expiringSoon : '—'}
              hint={
                summary.domainBuckets.unknown > 0
                  ? `${summary.domainBuckets.unknown} belum ada tgl exp`
                  : 'segera diperpanjang'
              }
            />
            <KpiCard
              label="Kuota tertinggi"
              value={
                uReport
                  ? peakUsage?.metric.percent !== null && peakUsage?.metric.percent !== undefined
                    ? `${peakUsage.metric.percent}%`
                    : '0%'
                  : '—'
              }
              hint={
                peakUsage
                  ? `${peakUsage.providerName}${peakUsage.accountLabel ? ` (${peakUsage.accountLabel})` : ''} · ${peakUsage.metric.label}`
                  : 'semua aman'
              }
            />
            <KpiCard
              label="Platform error"
              value={settled ? summary.platformErrors : '—'}
              hint="token atau jaringan"
            />
          </div>

          {settled ? (
            <AttentionList items={attention} />
          ) : (
            <div className="card px-4 py-5 text-[13px] text-muted">Memeriksa semua platform…</div>
          )}
        </>
      )}

      <ServerSection />

      {!nothingLoaded && !allFailed ? (
        <div className="grid gap-3 lg:grid-cols-2">
          <section className="card px-4 py-3.5">
            <h2 className="mb-4 text-[12px] font-medium uppercase tracking-[0.04em] text-muted">
              Status deploy
            </h2>
            {vRows ? (
              <DonutChart
                segments={deploySegments}
                centerLabel="project Vercel"
                centerValue={vRows.length}
              />
            ) : (
              <p className="py-8 text-center text-[12.5px] text-muted">Menunggu data Vercel…</p>
            )}
          </section>

          <section className="card px-4 py-3.5">
            <h2 className="mb-4 text-[12px] font-medium uppercase tracking-[0.04em] text-muted">
              Kedaluwarsa domain
            </h2>
            {dRows ? (
              <BarList
                items={[
                  { label: '< 30 hari', value: summary.domainBuckets.under30, tone: 'danger' },
                  { label: '30–60 hari', value: summary.domainBuckets.mid, tone: 'warn' },
                  { label: '> 60 hari', value: summary.domainBuckets.far, tone: 'ok' },
                  { label: 'tidak diketahui', value: summary.domainBuckets.unknown, tone: 'unknown' },
                ]}
              />
            ) : (
              <p className="py-8 text-center text-[12.5px] text-muted">Menunggu data domain…</p>
            )}
          </section>
        </div>
      ) : null}
    </div>
  );
}
