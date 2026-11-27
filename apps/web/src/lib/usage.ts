import type { UsageMetric, UsageReport, UsageUnit } from '@skydeck/shared';
import { formatBytes } from './format.js';

export function formatMetricValue(value: number, unit: UsageUnit): string {
  if (!Number.isFinite(value) || value < 0) return '0';

  if (unit === 'bytes') {
    return formatBytes(value);
  }

  if (unit === 'hours') {
    const formatted = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(value);
    return `${formatted} jam`;
  }

  return new Intl.NumberFormat('id-ID').format(value);
}

export interface HighestUsage {
  metric: UsageMetric;
  providerName: string;
  accountLabel: string | null;
}

export function highestUsage(report: UsageReport | null | undefined): HighestUsage | null {
  if (!report?.providers) return null;

  let best: HighestUsage | null = null;

  for (const provider of report.providers) {
    if (!provider.available) continue;
    const providerName = provider.provider === 'vercel' ? 'Vercel' : 'Supabase';
    const accountLabel = provider.accountLabel ?? null;

    for (const metric of provider.metrics) {
      if (metric.percent === null || !Number.isFinite(metric.percent)) continue;
      if (!best || metric.percent > (best.metric.percent ?? -1)) {
        best = { metric, providerName, accountLabel };
      }
    }
  }

  return best;
}
