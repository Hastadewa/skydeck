import { useMemo, useState, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Eye,
  Globe,
  MousePointerClick,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  TrendingUp,
  Users,
  XCircle,
} from 'lucide-react';
import type {
  GscOverview,
  SeoCheckStatus,
  SeoHealthOverview,
  TrafficDailyPoint,
  TrafficOverview,
  TrafficRankedItem,
} from '@skydeck/shared';
import { useTraffic, useTrafficGsc, useTrafficSeo } from '../api/queries.js';
import { DonutChart } from '../components/DonutChart.js';
import { PageHeader } from '../components/PageHeader.js';
import { CardRowsShimmer, KpiGridShimmer } from '../components/Shimmer.js';
import { EmptyState, SectionError } from '../components/States.js';
import { formatDate } from '../lib/format.js';

const RANGE_OPTIONS = [7, 14, 30, 90] as const;
type RangeDays = (typeof RANGE_OPTIONS)[number];
type ChartMetric = 'pageviews' | 'uniqueVisitors';

const EVENT_LABELS: Record<string, string> = {
  cta_wa_nav: 'WA · Navbar',
  cta_wa_nav_mobile: 'WA · Navbar Mobile',
  cta_wa_hero: 'WA · Hero',
  cta_wa_floating: 'WA · Tombol Mengambang',
  cta_wa_footer: 'WA · Footer',
  cta_tumbuh_nav: 'Tumbuh · Navbar',
  cta_tumbuh_nav_mobile: 'Tumbuh · Navbar Mobile',
  cta_tumbuh_story_home: 'Tumbuh · Story Beranda',
  cta_tumbuh_hero: 'Tumbuh · Hero',
};

function formatNumber(n: number): string {
  return new Intl.NumberFormat('id-ID').format(Math.round(n));
}

function formatPercent(ratio: number): string {
  return `${(ratio * 100).toFixed(1)}%`;
}

function formatShortDate(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  return `${parts[2]}/${parts[1]}`;
}

function formatEventLabel(raw: string): string {
  if (EVENT_LABELS[raw]) return EVENT_LABELS[raw]!;
  return raw
    .replace(/^cta_/, 'CTA · ')
    .replace(/^tab_/, 'Tab · ')
    .replace(/^nav_/, 'Nav · ')
    .replace(/_/g, ' ');
}

function formatPathDisplay(urlOrPath: string): string {
  try {
    if (urlOrPath.startsWith('http://') || urlOrPath.startsWith('https://')) {
      const parsed = new URL(urlOrPath);
      return parsed.pathname || '/';
    }
  } catch {
    /* fallback ke string asli */
  }
  return urlOrPath || '/';
}

function KpiCard({
  label,
  value,
  hint,
  icon,
}: {
  label: string;
  value: string;
  hint: string;
  icon: ReactNode;
}): ReactNode {
  return (
    <div className="card px-3.5 py-3 sm:px-4 sm:py-3.5">
      <div className="flex items-center justify-between gap-2 text-[11px] uppercase tracking-[0.04em] text-muted sm:text-[11.5px]">
        <span className="inline-flex min-w-0 items-center gap-1.5 truncate">
          <span className="shrink-0">{icon}</span>
          <span className="truncate">{label}</span>
        </span>
      </div>
      <div className="mt-2 text-[22px] font-semibold leading-none tabular-nums text-ink sm:text-[25px]">
        {value}
      </div>
      <div className="mt-1.5 truncate text-[11px] text-muted sm:text-[11.5px]">{hint}</div>
    </div>
  );
}

function RankedBarCard({
  title,
  subtitle,
  items,
  totalBase,
  formatLabel = (v) => v,
  linkPrefix,
  emptyMessage,
}: {
  title: string;
  subtitle: string;
  items: TrafficRankedItem[];
  totalBase: number;
  formatLabel?: (raw: string) => string;
  linkPrefix?: string;
  emptyMessage: string;
}): ReactNode {
  const max = Math.max(...items.map((item) => item.count), 1);

  return (
    <section className="card p-4">
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 className="text-[14px] font-semibold text-ink">{title}</h2>
        <span className="text-[11.5px] text-muted">{subtitle}</span>
      </div>

      {items.length === 0 ? (
        <p className="py-6 text-center text-[12.5px] text-muted">{emptyMessage}</p>
      ) : (
        <ul className="space-y-2.5">
          {items.slice(0, 10).map((item) => {
            const share = totalBase > 0 ? Math.round((item.count / totalBase) * 100) : 0;
            const width = Math.max(4, Math.round((item.count / max) * 100));
            const label = formatLabel(item.label);

            return (
              <li key={item.label} className="space-y-1">
                <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
                  {linkPrefix ? (
                    <a
                      href={`${linkPrefix}${item.label.startsWith('/') ? item.label : `/${item.label}`}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-w-0 items-center gap-1 truncate font-mono text-[12px] text-ink hover:text-accent"
                    >
                      <span className="truncate">{label}</span>
                      <ArrowUpRight size={11} className="shrink-0 text-muted" />
                    </a>
                  ) : (
                    <span className="truncate text-ink">{label}</span>
                  )}
                  <span className="shrink-0 tabular-nums text-muted">
                    <strong className="font-medium text-ink">{formatNumber(item.count)}</strong>
                    {totalBase > 0 ? <span className="ml-1 text-[11px]">({share}%)</span> : null}
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-track">
                  <div className="h-full rounded-full bg-accent/75" style={{ width: `${width}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function DailyTrafficChart({
  daily,
  metric,
  onMetricChange,
}: {
  daily: TrafficDailyPoint[];
  metric: ChartMetric;
  onMetricChange: (m: ChartMetric) => void;
}): ReactNode {
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const values = daily.map((d) => (metric === 'pageviews' ? d.pageviews : d.uniqueVisitors));
  const max = Math.max(...values, 1);

  const activePoint = useMemo(() => {
    if (selectedDate) {
      const found = daily.find((d) => d.date === selectedDate);
      if (found) return found;
    }
    return [...daily].reverse().find((d) => d.pageviews > 0) ?? daily.at(-1) ?? null;
  }, [daily, selectedDate]);

  const firstDate = daily[0]?.date ? formatDate(daily[0].date) : '';
  const lastDate = daily.at(-1)?.date ? formatDate(daily.at(-1)!.date) : '';

  return (
    <section className="card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h2 className="text-[14px] font-semibold text-ink">Tren Kunjungan Harian (WIB)</h2>
          {activePoint ? (
            <p className="mt-0.5 text-[12px] text-muted tabular-nums">
              <strong className="font-medium text-ink">{formatDate(activePoint.date)}</strong> ·{' '}
              {formatNumber(activePoint.pageviews)} pageviews ·{' '}
              {formatNumber(activePoint.uniqueVisitors)} pengunjung unik ·{' '}
              {formatNumber(activePoint.ctaClicks)} klik CTA
            </p>
          ) : null}
        </div>

        <div className="inline-flex rounded-[10px] border border-line bg-bg p-0.5 text-[12px]">
          <button
            type="button"
            onClick={() => onMetricChange('pageviews')}
            className={`rounded-[8px] px-2.5 py-1 transition-colors ${
              metric === 'pageviews'
                ? 'bg-surface font-medium text-ink shadow-xs'
                : 'text-muted hover:text-ink'
            }`}
          >
            Pageviews
          </button>
          <button
            type="button"
            onClick={() => onMetricChange('uniqueVisitors')}
            className={`rounded-[8px] px-2.5 py-1 transition-colors ${
              metric === 'uniqueVisitors'
                ? 'bg-surface font-medium text-ink shadow-xs'
                : 'text-muted hover:text-ink'
            }`}
          >
            Pengunjung
          </button>
        </div>
      </div>

      <div className="mt-4 flex h-36 items-end gap-1 rounded-xl border border-line/70 bg-surface2/50 px-2.5 pt-4 pb-2 sm:h-40">
        {daily.map((day) => {
          const val = metric === 'pageviews' ? day.pageviews : day.uniqueVisitors;
          const heightPercent = val > 0 ? Math.max(8, Math.round((val / max) * 100)) : 2;
          const isSelected = activePoint?.date === day.date;

          return (
            <button
              key={day.date}
              type="button"
              onClick={() => setSelectedDate(day.date)}
              onMouseEnter={() => setSelectedDate(day.date)}
              aria-label={`${formatShortDate(day.date)}: ${day.pageviews} pageviews, ${day.uniqueVisitors} pengunjung`}
              className="group flex h-full min-w-0 flex-1 items-end justify-center focus:outline-none"
            >
              <span
                className={`w-full rounded-t-sm transition-colors ${
                  isSelected
                    ? 'bg-accent'
                    : val > 0
                      ? 'bg-accent/60 group-hover:bg-accent/90'
                      : 'bg-track'
                }`}
                style={{ height: `${heightPercent}%` }}
              />
            </button>
          );
        })}
      </div>

      <div className="mt-2 flex items-center justify-between text-[11px] text-muted tabular-nums">
        <span>{firstDate}</span>
        <span>Puncak: {formatNumber(max)}</span>
        <span>{lastDate}</span>
      </div>
    </section>
  );
}

function statusBadge(status: SeoCheckStatus): ReactNode {
  if (status === 'ok') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-ok/10 px-2 py-0.5 text-[11px] font-medium text-ok">
        <CheckCircle2 size={12} />
        Aman
      </span>
    );
  }
  if (status === 'warn') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-warn/10 px-2 py-0.5 text-[11px] font-medium text-warn">
        <AlertTriangle size={12} />
        Perhatian
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-danger/10 px-2 py-0.5 text-[11px] font-medium text-danger">
      <XCircle size={12} />
      Error
    </span>
  );
}

function GscSection({
  gsc,
  isFetching,
  onRefresh,
}: {
  gsc: GscOverview | null;
  isFetching: boolean;
  onRefresh: () => void;
}): ReactNode {
  const siteParam = encodeURIComponent(gsc?.siteUrl || 'sc-domain:hastadewa.my.id');
  const gscLinks = [
    {
      label: 'Performance',
      href: `https://search.google.com/search-console/performance/search-analytics?resource_id=${siteParam}`,
    },
    {
      label: 'Indexing / Pages',
      href: `https://search.google.com/search-console/index?resource_id=${siteParam}`,
    },
    {
      label: 'Sitemaps',
      href: `https://search.google.com/search-console/sitemaps?resource_id=${siteParam}`,
    },
    {
      label: 'URL Inspection',
      href: `https://search.google.com/search-console/inspect?resource_id=${siteParam}`,
    },
  ];

  return (
    <section className="card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Search size={15} className="text-accent" />
            <h2 className="text-[14px] font-semibold text-ink">Google Search Console</h2>
            <span className="rounded-full bg-surface2 px-2 py-0.5 font-mono text-[11px] text-muted border border-line">
              {gsc?.siteUrl ?? 'sc-domain:hastadewa.my.id'}
            </span>
          </div>
          <p className="mt-0.5 text-[12px] text-muted">
            Performa pencarian organik Google (klik, impresi, CTR, posisi keyword) & pintasan cepat GSC.
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex items-center gap-1.5 rounded-[10px] border border-line bg-surface px-2.5 py-1 text-[12px] text-muted hover:text-ink"
        >
          <RefreshCw size={12} className={isFetching ? 'motion-safe:animate-spin' : undefined} />
          Segarkan GSC
        </button>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {gscLinks.map((item) => (
          <a
            key={item.label}
            href={item.href}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-[9px] border border-line bg-surface2 px-2.5 py-1 text-[12px] text-ink hover:border-accent/40 hover:text-accent"
          >
            {item.label}
            <ArrowUpRight size={12} className="text-muted" />
          </a>
        ))}
      </div>

      {!gsc ? (
        <div className="mt-4">
          <CardRowsShimmer rows={3} />
        </div>
      ) : !gsc.configured ? (
        <div className="mt-4 rounded-xl border border-dashed border-line bg-surface2/60 p-4 text-[12.5px]">
          <p className="font-medium text-ink">
            Hubungkan Google Search Console API untuk melihat keyword & klik organik langsung di sini
          </p>
          <ol className="mt-2 list-decimal space-y-1 pl-4 text-muted">
            <li>
              Buat <strong>Service Account</strong> di Google Cloud Console & aktifkan{' '}
              <em>Google Search Console API</em>.
            </li>
            <li>
              Tambahkan email Service Account sebagai pengguna <em>Restricted</em> di Google Search Console
              untuk properti <code className="font-mono text-ink">{gsc.siteUrl}</code>.
            </li>
            <li>
              Isi <code className="font-mono text-ink">GSC_CLIENT_EMAIL</code> dan{' '}
              <code className="font-mono text-ink">GSC_PRIVATE_KEY</code> di halaman Pengaturan (atau
              Cloudflare Worker Secrets).
            </li>
          </ol>
          <div className="mt-3">
            <Link
              to="/settings"
              className="inline-flex items-center gap-1.5 rounded-[10px] border border-accent/40 bg-accent-soft px-3 py-1.5 text-[12px] font-medium text-accent-ink hover:opacity-90"
            >
              <Settings size={13} />
              Buka Pengaturan Kredensial
            </Link>
          </div>
        </div>
      ) : gsc.error ? (
        <div className="mt-4">
          <SectionError message={gsc.error} onRetry={onRefresh} />
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <KpiCard
              label="Klik Organik"
              value={formatNumber(gsc.totals.clicks)}
              hint={`${gsc.days} hari terakhir`}
              icon={<MousePointerClick size={13} />}
            />
            <KpiCard
              label="Impresi Google"
              value={formatNumber(gsc.totals.impressions)}
              hint="Muncul di hasil Google"
              icon={<Eye size={13} />}
            />
            <KpiCard
              label="CTR Rata-rata"
              value={formatPercent(gsc.totals.ctr)}
              hint="Klik / Impresi"
              icon={<TrendingUp size={13} />}
            />
            <KpiCard
              label="Posisi Rata-rata"
              value={gsc.totals.position > 0 ? `#${gsc.totals.position.toFixed(1)}` : '—'}
              hint="Semakin kecil semakin baik"
              icon={<BarChart3 size={13} />}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-line bg-surface2/40 p-3.5">
              <h3 className="mb-2.5 text-[13px] font-semibold text-ink">Top Keyword Pencarian</h3>
              {gsc.topQueries.length === 0 ? (
                <p className="py-4 text-center text-[12px] text-muted">
                  Belum ada data query pencarian pada periode ini.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[12px]">
                    <thead className="border-b border-line text-[11px] uppercase text-muted">
                      <tr>
                        <th className="py-1.5 pr-2 font-medium">Keyword</th>
                        <th className="px-2 py-1.5 text-right font-medium">Klik</th>
                        <th className="px-2 py-1.5 text-right font-medium">Impresi</th>
                        <th className="py-1.5 pl-2 text-right font-medium">Posisi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line/60 tabular-nums">
                      {gsc.topQueries.slice(0, 10).map((row) => (
                        <tr key={row.query}>
                          <td className="py-1.5 pr-2 text-ink">{row.query}</td>
                          <td className="px-2 py-1.5 text-right font-medium text-ink">
                            {formatNumber(row.clicks)}
                          </td>
                          <td className="px-2 py-1.5 text-right text-muted">
                            {formatNumber(row.impressions)}
                          </td>
                          <td className="py-1.5 pl-2 text-right text-muted">
                            {row.position.toFixed(1)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-line bg-surface2/40 p-3.5">
              <h3 className="mb-2.5 text-[13px] font-semibold text-ink">Top Halaman di Google</h3>
              {gsc.topPages.length === 0 ? (
                <p className="py-4 text-center text-[12px] text-muted">
                  Belum ada data halaman organik pada periode ini.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[12px]">
                    <thead className="border-b border-line text-[11px] uppercase text-muted">
                      <tr>
                        <th className="py-1.5 pr-2 font-medium">Halaman</th>
                        <th className="px-2 py-1.5 text-right font-medium">Klik</th>
                        <th className="px-2 py-1.5 text-right font-medium">Impresi</th>
                        <th className="py-1.5 pl-2 text-right font-medium">Posisi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line/60 tabular-nums">
                      {gsc.topPages.slice(0, 10).map((row) => (
                        <tr key={row.page}>
                          <td className="max-w-[200px] truncate py-1.5 pr-2 font-mono text-[11.5px] text-ink">
                            <a
                              href={row.page}
                              target="_blank"
                              rel="noreferrer"
                              className="hover:text-accent"
                            >
                              {formatPathDisplay(row.page)}
                            </a>
                          </td>
                          <td className="px-2 py-1.5 text-right font-medium text-ink">
                            {formatNumber(row.clicks)}
                          </td>
                          <td className="px-2 py-1.5 text-right text-muted">
                            {formatNumber(row.impressions)}
                          </td>
                          <td className="py-1.5 pl-2 text-right text-muted">
                            {row.position.toFixed(1)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function SeoHealthSection({
  seo,
  isFetching,
  onRefresh,
}: {
  seo: SeoHealthOverview | null;
  isFetching: boolean;
  onRefresh: () => void;
}): ReactNode {
  return (
    <section className="card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <ShieldCheck size={15} className="text-ok" />
          <h2 className="text-[14px] font-semibold text-ink">Kesehatan SEO, Robots & Sitemap</h2>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex items-center gap-1.5 rounded-[10px] border border-line bg-surface px-2.5 py-1 text-[12px] text-muted hover:text-ink"
        >
          <RefreshCw size={12} className={isFetching ? 'motion-safe:animate-spin' : undefined} />
          Cek ulang SEO
        </button>
      </div>

      {!seo ? (
        <div className="mt-3">
          <CardRowsShimmer rows={4} />
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          <ul className="divide-y divide-line/70 rounded-xl border border-line bg-surface2/40">
            {seo.checks.map((check) => (
              <li
                key={check.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-[12.5px]"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 font-medium text-ink">
                    <span>{check.label}</span>
                    {check.url ? (
                      <a
                        href={check.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-muted hover:text-accent"
                        aria-label={`Buka ${check.label}`}
                      >
                        <ArrowUpRight size={12} />
                      </a>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-[11.5px] text-muted">{check.detail}</p>
                </div>
                <div className="shrink-0">{statusBadge(check.status)}</div>
              </li>
            ))}
          </ul>

          {seo.sitemapUrls.length > 0 ? (
            <div className="rounded-xl border border-line/70 bg-surface2/30 px-3.5 py-2.5">
              <p className="text-[11.5px] font-medium uppercase tracking-[0.04em] text-muted">
                URL di Sitemap ({seo.sitemapUrls.length})
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {seo.sitemapUrls.map((url) => (
                  <a
                    key={url}
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2 py-0.5 font-mono text-[11px] text-ink hover:border-accent/40 hover:text-accent"
                  >
                    {formatPathDisplay(url)}
                    <ArrowUpRight size={10} className="text-muted" />
                  </a>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}

export function TrafficPage(): ReactNode {
  const [days, setDays] = useState<RangeDays>(30);
  const [metric, setMetric] = useState<ChartMetric>('pageviews');

  const trafficQuery = useTraffic(days);
  const gscQuery = useTrafficGsc(days);
  const seoQuery = useTrafficSeo();

  const traffic: TrafficOverview | null = trafficQuery.data?.ok ? trafficQuery.data.data : null;
  const gsc: GscOverview | null = gscQuery.data?.ok ? gscQuery.data.data : null;
  const seo: SeoHealthOverview | null = seoQuery.data?.ok ? seoQuery.data.data : null;

  const fetchedAt = trafficQuery.data?.ok ? trafficQuery.data.fetchedAt : null;

  const handleRefreshAll = () => {
    trafficQuery.refetch();
    gscQuery.refetch();
    seoQuery.refetch();
  };

  const avgPageviews = traffic && traffic.days > 0 ? traffic.totals.pageviews / traffic.days : 0;
  const avgVisitors = traffic && traffic.days > 0 ? traffic.totals.uniqueVisitors / traffic.days : 0;
  const ctaRate =
    traffic && traffic.totals.pageviews > 0
      ? traffic.totals.ctaClicks / traffic.totals.pageviews
      : 0;

  const deviceSegments = traffic
    ? [
        { label: 'Mobile', value: traffic.devices.mobile, color: 'var(--color-accent)' },
        { label: 'Desktop', value: traffic.devices.desktop, color: 'var(--color-ok)' },
        { label: 'Tablet', value: traffic.devices.tablet, color: 'var(--color-warn)' },
      ]
    : [];
  const totalDevices = traffic
    ? traffic.devices.mobile + traffic.devices.desktop + traffic.devices.tablet
    : 0;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Traffic & SEO"
        subtitle="Analitik first-party hastadewa.my.id (Cloudflare R2), Google Search Console, & status robots/sitemap."
        url="https://hastadewa.my.id"
        onRefresh={handleRefreshAll}
        isFetching={trafficQuery.isFetching || gscQuery.isFetching || seoQuery.isFetching}
        fetchedAt={fetchedAt}
      />

      {/* Range selector */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-[10px] border border-line bg-surface p-0.5 text-[12.5px]">
          {RANGE_OPTIONS.map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => setDays(opt)}
              className={`rounded-[8px] px-3 py-1 transition-colors tabular-nums ${
                days === opt
                  ? 'bg-accent-soft font-medium text-accent-ink'
                  : 'text-muted hover:text-ink'
              }`}
            >
              {opt} Hari
            </button>
          ))}
        </div>

        {traffic?.lastUpdatedAt ? (
          <span className="text-[11.5px] text-muted">
            Event terakhir terekam: {formatDate(traffic.lastUpdatedAt)}
          </span>
        ) : null}
      </div>

      {/* First-party traffic content */}
      {trafficQuery.data && !trafficQuery.data.ok ? (
        <SectionError
          message={trafficQuery.data.error.message}
          onRetry={trafficQuery.refetch}
        />
      ) : !traffic ? (
        <div className="space-y-4">
          <KpiGridShimmer count={4} />
          <CardRowsShimmer rows={5} />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <KpiCard
              label="Pageviews"
              value={formatNumber(traffic.totals.pageviews)}
              hint={`Hari ini: +${formatNumber(traffic.totals.todayPageviews)}`}
              icon={<Eye size={13} />}
            />
            <KpiCard
              label="Pengunjung Unik"
              value={formatNumber(traffic.totals.uniqueVisitors)}
              hint={`Hari ini: +${formatNumber(traffic.totals.todayVisitors)}`}
              icon={<Users size={13} />}
            />
            <KpiCard
              label="Klik CTA"
              value={formatNumber(traffic.totals.ctaClicks)}
              hint={`CTR interaksi: ${formatPercent(ctaRate)}`}
              icon={<MousePointerClick size={13} />}
            />
            <KpiCard
              label="Rata-rata / Hari"
              value={avgPageviews.toFixed(1)}
              hint={`${avgVisitors.toFixed(1)} pengunjung / hari`}
              icon={<TrendingUp size={13} />}
            />
          </div>

          {traffic.totals.pageviews === 0 ? (
            <EmptyState text="Belum ada kunjungan pada periode ini. Data dari hastadewa.my.id akan muncul otomatis setelah ada pengunjung." />
          ) : (
            <>
              <DailyTrafficChart
                daily={traffic.daily}
                metric={metric}
                onMetricChange={setMetric}
              />

              <div className="grid gap-4 lg:grid-cols-2">
                <RankedBarCard
                  title="Halaman Teratas"
                  subtitle={`${days} hari terakhir`}
                  items={traffic.topPaths}
                  totalBase={traffic.totals.pageviews}
                  linkPrefix="https://hastadewa.my.id"
                  emptyMessage="Belum ada data halaman."
                />
                <RankedBarCard
                  title="Sumber Referrer"
                  subtitle="Asal kunjungan"
                  items={traffic.topReferrers}
                  totalBase={traffic.topReferrers.reduce((sum, item) => sum + item.count, 0)}
                  emptyMessage="Belum ada data referrer."
                />
              </div>

              <div className="grid gap-4 lg:grid-cols-3">
                <section className="card p-4">
                  <div className="mb-3 flex items-baseline justify-between gap-2">
                    <h2 className="text-[14px] font-semibold text-ink">Perangkat</h2>
                    <span className="text-[11.5px] text-muted">Pengunjung unik</span>
                  </div>
                  <DonutChart
                    segments={deviceSegments}
                    centerLabel="perangkat"
                    centerValue={formatNumber(totalDevices)}
                  />
                </section>

                <RankedBarCard
                  title="Interaksi & Klik CTA"
                  subtitle="Event data-track"
                  items={traffic.events}
                  totalBase={traffic.events.reduce((sum, item) => sum + item.count, 0)}
                  formatLabel={formatEventLabel}
                  emptyMessage="Belum ada klik CTA terekam."
                />

                <RankedBarCard
                  title="Negara Pengunjung"
                  subtitle="Cloudflare Edge Geo"
                  items={traffic.countries}
                  totalBase={traffic.countries.reduce((sum, item) => sum + item.count, 0)}
                  formatLabel={(code) => code.toUpperCase()}
                  emptyMessage="Belum ada data negara."
                />
              </div>
            </>
          )}
        </>
      )}

      {/* Google Search Console */}
      <GscSection gsc={gsc} isFetching={gscQuery.isFetching} onRefresh={gscQuery.refetch} />

      {/* SEO, Robots & Sitemap Health */}
      <SeoHealthSection seo={seo} isFetching={seoQuery.isFetching} onRefresh={seoQuery.refetch} />

      <div className="flex items-center gap-2 text-[11.5px] text-muted">
        <Globe size={12} />
        <span>
          Sumber data: R2 <code className="font-mono">control-tower/analytics/hastadewa/daily/</code>{' '}
          (WIB UTC+7) + Google Search Console API + pengecekan live robots & sitemap.
        </span>
      </div>
    </div>
  );
}
