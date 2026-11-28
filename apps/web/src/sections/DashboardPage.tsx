import { useMemo, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import {
  Activity,
  ArrowUpRight,
  Cloud,
  Database,
  FileText,
  Gauge,
  Globe,
  GraduationCap,
  HardDrive,
  Layers,
  MessageSquareHeart,
  Server,
  Triangle,
  UserPlus,
  Users,
} from 'lucide-react';
import type { ApiResponse, TumbuhActivityEvent, UsageMetric } from '@skydeck/shared';
import {
  useCloudflare,
  useCustomPlatforms,
  useDomains,
  useMonitors,
  useStorage,
  useSupabase,
  useSystem,
  useTumbuh,
  useUsage,
  useVercel,
} from '../api/queries.js';
import { AttentionList } from '../components/AttentionList.js';
import { CardRowsShimmer, KpiGridShimmer, RowListShimmer, Shimmer } from '../components/Shimmer.js';
import { SectionError } from '../components/States.js';
import { TumbuhLogo } from '../components/TumbuhLogo.js';
import { attentionItems, summarize } from '../lib/aggregate.js';
import {
  formatBytes,
  formatDays,
  formatUptime,
  timeAgo,
  usageTone,
  usedPercent,
  type Tone,
} from '../lib/format.js';
import { buildPlatformList } from '../lib/platforms.js';
import { groupActivityEvents } from '../lib/tumbuh.js';
import { formatMetricValue, highestUsage } from '../lib/usage.js';
import { useUi } from '../lib/ui.js';

const TONE_BAR: Record<Tone, string> = {
  ok: 'bg-ok',
  warn: 'bg-warn',
  danger: 'bg-danger',
  unknown: 'bg-muted/40',
};

function okData<T>(response: ApiResponse<T> | undefined): T | null {
  return response?.ok ? response.data : null;
}

function errorOf(name: string, response: ApiResponse<unknown> | undefined): string | null {
  return response && !response.ok ? `${name}: ${response.error.message}` : null;
}

function formatCount(n: number): string {
  return new Intl.NumberFormat('id-ID').format(n);
}

function ClickableKpiCard({
  to,
  label,
  value,
  hint,
  icon,
}: {
  to: '/platforms' | '/platform/tumbuh' | '/storage' | '/kuota' | '/domains';
  label: string;
  value: ReactNode;
  hint: string;
  icon: ReactNode;
}): ReactNode {
  return (
    <Link
      to={to}
      className="card group block px-3.5 py-3 transition-colors hover:border-accent/40 hover:bg-surface2/50 sm:px-4 sm:py-3.5"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex min-w-0 items-center gap-1.5 truncate text-[11px] uppercase tracking-[0.04em] text-muted sm:text-[11.5px]">
          <span className="shrink-0">{icon}</span>
          <span className="truncate">{label}</span>
        </span>
        <ArrowUpRight
          size={13}
          className="shrink-0 text-muted/60 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-ink"
        />
      </div>
      <div className="mt-2 text-[22px] font-semibold leading-none tabular-nums text-ink sm:text-[25px]">
        {value}
      </div>
      <div className="mt-1.5 truncate text-[11px] text-muted sm:text-[11.5px]">{hint}</div>
    </Link>
  );
}

function MiniBar({ percent, barClass }: { percent: number; barClass?: string }): ReactNode {
  const clamped = Math.min(100, Math.max(percent > 0 ? 3 : 0, percent));
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-track">
      <div
        className={`h-full rounded-full ${barClass ?? TONE_BAR[usageTone(percent)]}`}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}

function Skeleton(): ReactNode {
  return (
    <div className="space-y-4">
      <KpiGridShimmer count={4} />
      <div className="card flex items-center gap-3 px-4 py-3.5">
        <Shimmer className="h-3.5 w-3.5 rounded-full" />
        <Shimmer className="h-3.5 w-56" />
      </div>
      <div className="grid gap-3 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <RowListShimmer rows={5} />
        </div>
        <div className="card space-y-3 p-4 lg:col-span-5">
          <div className="grid grid-cols-3 gap-2">
            {[0, 1, 2].map((i) => (
              <Shimmer key={i} className="h-14 rounded-lg" />
            ))}
          </div>
          <CardRowsShimmer rows={4} />
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="card space-y-3 p-4">
            <Shimmer className="h-3.5 w-28" />
            <CardRowsShimmer rows={3} />
          </div>
        ))}
      </div>
    </div>
  );
}

function eventMeta(kind: TumbuhActivityEvent['kind']) {
  if (kind === 'report') {
    return {
      label: 'Sesi',
      className: 'bg-accent-soft text-accent-ink',
      icon: <FileText size={10} />,
    };
  }
  if (kind === 'student') {
    return {
      label: 'Anak',
      className: 'bg-ok/10 text-ok',
      icon: <GraduationCap size={10} />,
    };
  }
  if (kind === 'feedback') {
    return {
      label: 'Feedback',
      className: 'bg-pink-500/15 text-pink-700 dark:text-pink-300',
      icon: <MessageSquareHeart size={10} />,
    };
  }
  return {
    label: 'Daftar',
    className: 'bg-warn/10 text-warn',
    icon: <UserPlus size={10} />,
  };
}

export function DashboardPage(): ReactNode {
  const { refreshAll } = useUi();
  const vercel = useVercel();
  const supabase = useSupabase();
  const cloudflare = useCloudflare();
  const domains = useDomains();
  const usage = useUsage();
  const monitors = useMonitors();
  const customPlatforms = useCustomPlatforms();
  const tumbuh = useTumbuh();
  const storage = useStorage();
  const system = useSystem();

  const vRows = okData(vercel.data);
  const sRows = okData(supabase.data);
  const cfData = okData(cloudflare.data);
  const dRows = okData(domains.data);
  const uReport = okData(usage.data);
  const mRows = okData(monitors.data);
  const cRows = okData(customPlatforms.data);
  const tumbuhData = okData(tumbuh.data);
  const storageData = okData(storage.data);
  const sysData = okData(system.data);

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

  const platforms = useMemo(
    () =>
      buildPlatformList({
        vercel: vRows ?? [],
        supabase: sRows ?? [],
        cloudflare: cfData,
        domains: dRows ?? [],
        monitors: mRows ?? [],
        system: sysData,
        custom: cRows ?? [],
      }),
    [vRows, sRows, cfData, dRows, mRows, sysData, cRows],
  );

  const activePlatforms = platforms.filter((p) => p.status === 'active').length;
  const inactivePlatforms = platforms.length - activePlatforms;

  const topUsageMetrics = useMemo(() => {
    if (!uReport?.providers) return [];
    const list: Array<{ providerName: string; metric: UsageMetric }> = [];
    for (const provider of uReport.providers) {
      if (!provider.available) continue;
      const base = provider.provider === 'vercel' ? 'Vercel' : 'Supabase';
      const providerName = provider.accountLabel ? `${base} (${provider.accountLabel})` : base;
      for (const metric of provider.metrics) {
        if (metric.percent !== null && Number.isFinite(metric.percent)) {
          list.push({ providerName, metric });
        }
      }
    }
    return list.sort((a, b) => (b.metric.percent ?? 0) - (a.metric.percent ?? 0)).slice(0, 2);
  }, [uReport]);

  const sortedDomains = useMemo(() => {
    if (!dRows) return [];
    return [...dRows]
      .sort((a, b) => (a.daysLeft ?? Number.MAX_SAFE_INTEGER) - (b.daysLeft ?? Number.MAX_SAFE_INTEGER))
      .slice(0, 3);
  }, [dRows]);

  const all = [vercel, supabase, cloudflare, domains, usage];
  const settled = all.every((query) => query.data !== undefined);
  const allFailed = all.every((query) => query.data !== undefined && !query.data.ok);
  const nothingLoaded = all.every((query) => query.data === undefined);

  const ramPercent = sysData ? usedPercent(sysData.memory.usedBytes, sysData.memory.totalBytes) : null;
  const diskPercent = sysData?.disk
    ? usedPercent(sysData.disk.usedBytes, sysData.disk.totalBytes)
    : null;
  const pm2Online = sysData?.pm2.available
    ? sysData.pm2.services.filter((s) => s.status === 'online').length
    : null;
  const monitorUp = mRows ? mRows.filter((m) => m.ok).length : null;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[21px] font-semibold leading-tight tracking-[-0.01em]">Dashboard</h1>
        <p className="mt-1 text-[12.5px] text-muted">
          Ringkasan status platform, produk Tumbuh, storage, server, dan kuota dalam satu layar.
        </p>
      </div>

      {nothingLoaded ? (
        <Skeleton />
      ) : allFailed ? (
        <SectionError message={errors.join(' · ')} onRetry={refreshAll} />
      ) : (
        <>
          {/* Row 1: 4 Clickable Executive KPIs */}
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4">
            <ClickableKpiCard
              to="/platforms"
              icon={<Layers size={12} />}
              label="Platform aktif"
              value={
                vRows && sRows ? (
                  <>
                    {activePlatforms}
                    <span className="text-[15px] font-normal text-muted">/{platforms.length}</span>
                  </>
                ) : (
                  '—'
                )
              }
              hint={
                vRows && sRows
                  ? `${vRows.length} Vercel · ${sRows.length} Supabase · ${inactivePlatforms} nonaktif`
                  : 'Memuat daftar platform…'
              }
            />

            <ClickableKpiCard
              to="/platform/tumbuh"
              icon={<Users size={12} />}
              label="User Tumbuh (24j)"
              value={
                tumbuhData ? (
                  tumbuhData.summary.active24h
                ) : tumbuh.isFetching ? (
                  <Shimmer className="h-6 w-12 rounded-md" />
                ) : (
                  '—'
                )
              }
              hint={
                tumbuhData
                  ? `dari ${tumbuhData.summary.totalUsers} akun · ${tumbuhData.summary.totalReports ?? 0} sesi`
                  : 'Menyiapkan data Tumbuh…'
              }
            />

            <ClickableKpiCard
              to="/storage"
              icon={<HardDrive size={12} />}
              label="Object Storage"
              value={
                storageData ? (
                  formatBytes(storageData.summary.totalBytes)
                ) : storage.isFetching ? (
                  <Shimmer className="h-6 w-20 rounded-md" />
                ) : (
                  '—'
                )
              }
              hint={
                storageData
                  ? `${storageData.summary.totalBuckets} bucket · ${formatCount(storageData.summary.totalObjects)} file`
                  : 'Menyiapkan data storage…'
              }
            />

            <ClickableKpiCard
              to={summary.expiringSoon > 0 ? '/domains' : '/kuota'}
              icon={<Gauge size={12} />}
              label={summary.expiringSoon > 0 ? 'Domain < 30 hari' : 'Kuota tertinggi'}
              value={
                summary.expiringSoon > 0
                  ? summary.expiringSoon
                  : uReport
                    ? peakUsage?.metric.percent !== null && peakUsage?.metric.percent !== undefined
                      ? `${peakUsage.metric.percent}%`
                      : '0%'
                    : '—'
              }
              hint={
                summary.expiringSoon > 0
                  ? 'segera diperpanjang · klik cek domain'
                  : peakUsage
                    ? `${peakUsage.providerName}${peakUsage.accountLabel ? ` (${peakUsage.accountLabel})` : ''} · ${peakUsage.metric.label}`
                    : `${dRows?.length ?? 0} domain · semua kuota aman`
              }
            />
          </div>

          {/* Row 2: Priority Attention Alerts */}
          {settled ? (
            <AttentionList items={attention} />
          ) : (
            <div className="card flex items-center gap-3 px-4 py-3.5">
              <Shimmer className="h-3.5 w-3.5 rounded-full" />
              <Shimmer className="h-3.5 w-52" />
            </div>
          )}

          {/* Row 3: Platforms Overview + Tumbuh Pulse */}
          <div className="grid gap-3 lg:grid-cols-12">
            {/* Left: All Platforms Status */}
            <section className="card flex min-w-0 flex-col overflow-hidden lg:col-span-7">
              <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <Layers size={13} className="text-muted" />
                  <h2 className="text-[12px] font-medium uppercase tracking-[0.04em] text-muted">
                    Status Semua Platform
                  </h2>
                  <span className="text-[11px] tabular-nums text-muted">
                    · {activePlatforms} aktif
                  </span>
                </div>
                <Link
                  to="/platforms"
                  className="inline-flex items-center gap-1 text-[11.5px] text-muted hover:text-ink"
                >
                  Kelola semua
                  <ArrowUpRight size={11} />
                </Link>
              </header>

              {platforms.length === 0 ? (
                <p className="px-4 py-6 text-[12.5px] text-muted">Belum ada platform terdeteksi.</p>
              ) : (
                <div className="divide-y divide-line/60">
                  {platforms.slice(0, 7).map((item) => {
                    const isTumbuh =
                      item.supabase?.name.trim().toLowerCase() === 'tumbuh' ||
                      item.name.trim().toLowerCase() === 'tumbuh';
                    const host = item.primaryUrl
                      ? item.primaryUrl.replace(/^https?:\/\//, '').split('/')[0]
                      : null;

                    return (
                      <div
                        key={item.key}
                        className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 transition-colors hover:bg-surface2/50"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full ${
                              item.status === 'active' ? 'bg-ok' : 'bg-muted/50'
                            }`}
                          />
                          {isTumbuh ? (
                            <TumbuhLogo size={20} decorative className="shrink-0" />
                          ) : null}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate font-mono text-[12.5px] font-semibold text-ink">
                                {item.name}
                              </span>
                              <span
                                className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                                  item.status === 'active'
                                    ? 'bg-ok/10 text-ok'
                                    : 'bg-track text-muted'
                                }`}
                              >
                                {item.status === 'active' ? 'Aktif' : 'Nonaktif'}
                              </span>
                            </div>
                            {host ? (
                              <div className="truncate font-mono text-[11px] text-muted">{host}</div>
                            ) : null}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 pl-4 text-[10.5px] sm:pl-0">
                          {isTumbuh ? (
                            <Link
                              to="/platform/tumbuh"
                              className="inline-flex items-center gap-1 rounded-md border border-accent/40 bg-accent-soft px-2 py-0.5 font-medium text-accent-ink hover:opacity-90"
                            >
                              <Users size={10} />
                              Monitor User
                            </Link>
                          ) : null}
                          {item.vercel ? (
                            <span
                              title="Vercel"
                              className="inline-flex items-center gap-1 rounded border border-line bg-surface px-1.5 py-0.5 text-muted"
                            >
                              <Triangle size={9} />
                              Vercel
                            </span>
                          ) : null}
                          {item.supabase ? (
                            <span
                              title="Supabase"
                              className="inline-flex items-center gap-1 rounded border border-line bg-surface px-1.5 py-0.5 text-muted"
                            >
                              <Database size={9} />
                              DB
                            </span>
                          ) : null}
                          {item.cloudflareRecords.length > 0 ? (
                            <span
                              title="Cloudflare DNS"
                              className="inline-flex items-center gap-1 rounded border border-line bg-surface px-1.5 py-0.5 text-muted"
                            >
                              <Cloud size={9} />
                              CF
                            </span>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Right: Tumbuh Pulse */}
            <section className="card flex min-w-0 flex-col overflow-hidden lg:col-span-5">
              <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <TumbuhLogo size={18} decorative className="shrink-0" />
                  <h2 className="text-[12px] font-medium uppercase tracking-[0.04em] text-muted">
                    Pulse Tumbuh
                  </h2>
                </div>
                <Link
                  to="/platform/tumbuh"
                  className="inline-flex items-center gap-1 text-[11.5px] font-medium text-accent-ink hover:underline"
                >
                  Analitik lengkap
                  <ArrowUpRight size={11} />
                </Link>
              </header>

              {!tumbuhData ? (
                <div className="space-y-3 p-4">
                  {tumbuh.isFetching ? (
                    <>
                      <div className="grid grid-cols-3 gap-2">
                        {[0, 1, 2].map((i) => (
                          <Shimmer key={i} className="h-12 rounded-lg" />
                        ))}
                      </div>
                      <CardRowsShimmer rows={4} />
                    </>
                  ) : (
                    <p className="text-[12.5px] text-muted">Data Tumbuh belum tersedia.</p>
                  )}
                </div>
              ) : (
                <div className="flex flex-1 flex-col justify-between p-4">
                  <div className="grid grid-cols-3 gap-2">
                    <div className="rounded-lg bg-surface2/60 px-2.5 py-2">
                      <div className="text-[10px] uppercase text-muted">Aktif 24j</div>
                      <div className="mt-0.5 text-[16px] font-semibold tabular-nums text-ink">
                        {tumbuhData.summary.active24h}
                      </div>
                    </div>
                    <div className="rounded-lg bg-surface2/60 px-2.5 py-2">
                      <div className="text-[10px] uppercase text-muted">Total Akun</div>
                      <div className="mt-0.5 text-[16px] font-semibold tabular-nums text-ink">
                        {tumbuhData.summary.totalUsers}
                      </div>
                    </div>
                    <div className="rounded-lg bg-surface2/60 px-2.5 py-2">
                      <div className="text-[10px] uppercase text-muted">Total Sesi</div>
                      <div className="mt-0.5 text-[16px] font-semibold tabular-nums text-ink">
                        {tumbuhData.summary.totalReports ?? 0}
                      </div>
                    </div>
                  </div>

                  <div className="mt-3">
                    <div className="mb-1.5 flex items-center gap-1 text-[10.5px] font-medium uppercase tracking-[0.04em] text-muted">
                      <Activity size={11} />
                      Aktivitas terbaru
                    </div>
                    {(tumbuhData.recentEvents ?? []).length === 0 ? (
                      <p className="py-3 text-[12px] text-muted">Belum ada aktivitas terbaru.</p>
                    ) : (
                      <div className="divide-y divide-line/60">
                        {groupActivityEvents(tumbuhData.recentEvents ?? [])
                          .slice(0, 5)
                          .map((ev) => {
                            const meta = eventMeta(ev.kind);
                            const actor = ev.tutoringName || ev.username;
                            return (
                              <div
                                key={ev.id}
                                className="flex min-w-0 items-start justify-between gap-2 py-2 first:pt-1 last:pb-0"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex min-w-0 items-center gap-1.5">
                                    <span
                                      className={`inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9.5px] font-medium ${meta.className}`}
                                    >
                                      {meta.icon}
                                      {meta.label}
                                      {ev.count > 1 ? ` ×${ev.count}` : ''}
                                    </span>
                                    <span className="min-w-0 truncate text-[12px] font-medium text-ink">
                                      {actor}
                                    </span>
                                  </div>
                                  <div className="mt-0.5 truncate text-[11px] text-muted">
                                    {ev.detail}
                                  </div>
                                </div>
                                <span className="shrink-0 whitespace-nowrap text-[10.5px] tabular-nums text-muted">
                                  {timeAgo(ev.occurredAt)}
                                </span>
                              </div>
                            );
                          })}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* Row 4: 3 Compact Infrastructure Cards */}
          <div className="grid gap-3 md:grid-cols-3">
            {/* Card 1: Object Storage */}
            <section className="card flex min-w-0 flex-col overflow-hidden">
              <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5">
                <span className="inline-flex items-center gap-1.5 text-[12px] font-medium uppercase tracking-[0.04em] text-muted">
                  <HardDrive size={12} />
                  Object Storage
                </span>
                <Link
                  to="/storage"
                  className="inline-flex items-center gap-0.5 text-[11.5px] text-muted hover:text-ink"
                >
                  Detail
                  <ArrowUpRight size={11} />
                </Link>
              </header>

              <div className="flex-1 space-y-2.5 p-4">
                {!storageData ? (
                  storage.isFetching ? (
                    <CardRowsShimmer rows={3} />
                  ) : (
                    <p className="text-[12px] text-muted">Belum ada data storage.</p>
                  )
                ) : storageData.buckets.length === 0 ? (
                  <p className="text-[12px] text-muted">Belum ada bucket terhubung.</p>
                ) : (
                  <>
                    <div className="flex items-baseline justify-between text-[12px]">
                      <span className="text-muted">
                        {storageData.summary.totalBuckets} bucket ·{' '}
                        {formatCount(storageData.summary.totalObjects)} file
                      </span>
                      <span className="font-semibold tabular-nums text-ink">
                        {formatBytes(storageData.summary.totalBytes)}
                      </span>
                    </div>
                    <div className="space-y-2.5 pt-1">
                      {storageData.buckets.slice(0, 3).map((b) => {
                        const relPct =
                          b.percent !== null
                            ? b.percent
                            : storageData.summary.totalBytes > 0
                              ? Math.round((b.totalBytes / storageData.summary.totalBytes) * 100)
                              : 0;
                        return (
                          <div key={b.id} className="space-y-1 text-[11.5px]">
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate font-mono text-ink">{b.name}</span>
                              <span className="shrink-0 tabular-nums text-muted">
                                {formatCount(b.objectCount)} · {formatBytes(b.totalBytes)}
                              </span>
                            </div>
                            <MiniBar
                              percent={relPct}
                              barClass={b.percent !== null ? undefined : 'bg-accent/80'}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            </section>

            {/* Card 2: Compact Server & Uptime */}
            <section className="card flex min-w-0 flex-col overflow-hidden">
              <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5">
                <span className="inline-flex items-center gap-1.5 text-[12px] font-medium uppercase tracking-[0.04em] text-muted">
                  <Server size={12} />
                  Server & Uptime
                </span>
                <Link
                  to="/server"
                  className="inline-flex items-center gap-0.5 text-[11.5px] text-muted hover:text-ink"
                >
                  Detail
                  <ArrowUpRight size={11} />
                </Link>
              </header>

              <div className="flex-1 space-y-2.5 p-4">
                {!sysData ? (
                  <CardRowsShimmer rows={3} />
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-2 text-[11.5px] text-muted">
                      <span className="truncate font-mono text-ink">{sysData.hostname}</span>
                      <span className="shrink-0 tabular-nums">
                        up {formatUptime(sysData.uptimeSeconds)}
                      </span>
                    </div>

                    <div className="space-y-2 text-[11.5px]">
                      <div className="space-y-1">
                        <div className="flex justify-between">
                          <span className="text-muted">CPU ({sysData.cpu.cores} core)</span>
                          <span className="tabular-nums text-ink">
                            {sysData.cpu.usagePercent ?? 0}%
                          </span>
                        </div>
                        <MiniBar percent={sysData.cpu.usagePercent ?? 0} />
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between">
                          <span className="text-muted">RAM</span>
                          <span className="tabular-nums text-ink">
                            {ramPercent ?? 0}% ({formatBytes(sysData.memory.usedBytes)})
                          </span>
                        </div>
                        <MiniBar percent={ramPercent ?? 0} />
                      </div>

                      {sysData.disk && diskPercent !== null ? (
                        <div className="space-y-1">
                          <div className="flex justify-between">
                            <span className="text-muted">Disk</span>
                            <span className="tabular-nums text-ink">{diskPercent}%</span>
                          </div>
                          <MiniBar percent={diskPercent} />
                        </div>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px]">
                      <span className="rounded-md bg-surface2 px-2 py-0.5 text-muted">
                        PM2:{' '}
                        <strong className="font-medium text-ink">
                          {pm2Online !== null ? `${pm2Online} online` : 'nonaktif'}
                        </strong>
                      </span>
                      {mRows && mRows.length > 0 ? (
                        <span
                          className={`rounded-md px-2 py-0.5 font-medium ${
                            monitorUp === mRows.length
                              ? 'bg-ok/10 text-ok'
                              : 'bg-danger/10 text-danger'
                          }`}
                        >
                          Monitor {monitorUp}/{mRows.length} UP
                        </span>
                      ) : null}
                    </div>
                  </>
                )}
              </div>
            </section>

            {/* Card 3: Domain & Top Quotas */}
            <section className="card flex min-w-0 flex-col overflow-hidden">
              <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5">
                <span className="inline-flex items-center gap-1.5 text-[12px] font-medium uppercase tracking-[0.04em] text-muted">
                  <Globe size={12} />
                  Domain & Kuota
                </span>
                <div className="flex items-center gap-2 text-[11.5px]">
                  <Link to="/domains" className="text-muted hover:text-ink">
                    Domain
                  </Link>
                  <span className="text-line">·</span>
                  <Link to="/kuota" className="text-muted hover:text-ink">
                    Kuota
                  </Link>
                </div>
              </header>

              <div className="flex-1 space-y-3 p-4">
                <div className="space-y-1.5">
                  <div className="text-[10.5px] font-medium uppercase tracking-[0.04em] text-muted">
                    Domain ({dRows?.length ?? 0})
                  </div>
                  {sortedDomains.length === 0 ? (
                    <p className="text-[12px] text-muted">Belum ada domain dipantau.</p>
                  ) : (
                    <div className="space-y-1.5 text-[11.5px]">
                      {sortedDomains.map((d) => {
                        const toneClass =
                          d.daysLeft === null
                            ? 'bg-track text-muted'
                            : d.daysLeft < 30
                              ? 'bg-danger/10 text-danger'
                              : d.daysLeft <= 60
                                ? 'bg-warn/10 text-warn'
                                : 'bg-ok/10 text-ok';
                        return (
                          <div key={d.domain} className="flex items-center justify-between gap-2">
                            <span className="truncate font-mono text-ink">{d.domain}</span>
                            <span
                              className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] tabular-nums ${toneClass}`}
                            >
                              {formatDays(d.daysLeft)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="space-y-2 border-t border-line/60 pt-2.5">
                  <div className="text-[10.5px] font-medium uppercase tracking-[0.04em] text-muted">
                    Kuota Tertinggi
                  </div>
                  {topUsageMetrics.length === 0 ? (
                    <p className="text-[12px] text-muted">Semua pemakaian kuota aman.</p>
                  ) : (
                    topUsageMetrics.map(({ providerName, metric }) => (
                      <div
                        key={`${providerName}-${metric.key}`}
                        className="space-y-1 text-[11.5px]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-ink">
                            {providerName} · {metric.label}
                          </span>
                          <span className="shrink-0 tabular-nums text-muted">
                            {formatMetricValue(metric.used, metric.unit)} ({metric.percent}%)
                          </span>
                        </div>
                        <MiniBar percent={metric.percent ?? 0} />
                      </div>
                    ))
                  )}
                </div>
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
