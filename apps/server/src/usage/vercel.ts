import { z } from 'zod';
import type { ProviderUsage, UsageMetric, UsageSeriesPoint } from '@skydeck/shared';
import { UpstreamError, type FetchJson } from '../fetcher.js';
import type { UsageLimits } from './limits.js';

const DAY_MS = 86_400_000;
export const VERCEL_PERIOD_DAYS = 30;

const payloadSchema = z.object({ data: z.array(z.unknown()) }).passthrough();
const rowSchema = z.object({ date: z.string() }).passthrough();

type UsageRow = Record<string, unknown>;

function rowsOf(payload: unknown): UsageRow[] {
  const parsed = payloadSchema.safeParse(payload);
  if (!parsed.success) {
    throw new UpstreamError('bad_payload', 'Bentuk data pemakaian Vercel tidak dikenali');
  }

  return parsed.data.data.map((raw) => {
    const row = rowSchema.safeParse(raw);
    if (!row.success) {
      throw new UpstreamError('bad_payload', 'Bentuk data pemakaian Vercel tidak dikenali');
    }
    return row.data as UsageRow;
  });
}

function sum(rows: UsageRow[], keys: string[]): number {
  let total = 0;
  for (const row of rows) {
    for (const key of keys) {
      const value = row[key];
      if (typeof value === 'number' && Number.isFinite(value)) total += value;
    }
  }
  return total;
}

function metric(
  key: string,
  label: string,
  used: number,
  limit: number | null,
  unit: UsageMetric['unit'],
): UsageMetric {
  return {
    key,
    label,
    used,
    limit,
    unit,
    percent: limit !== null && limit > 0 ? Math.round((used / limit) * 100) : null,
  };
}

function pointsOf(rows: UsageRow[], value: (row: UsageRow) => number): UsageSeriesPoint[] {
  return rows
    .map((row) => ({ date: String(row.date), value: value(row) }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function normalizeVercelUsage({
  requests,
  builds,
  limits,
}: {
  requests: unknown;
  builds: unknown;
  limits: UsageLimits;
}): ProviderUsage {
  const requestRows = rowsOf(requests);
  const buildRows = rowsOf(builds);

  const bandwidthOut = sum(requestRows, ['bandwidth_outgoing_bytes']);
  const requestCount = sum(requestRows, ['request_hit_count', 'request_miss_count']);
  const invocations = sum(requestRows, [
    'function_invocation_successful_count',
    'function_invocation_error_count',
    'function_invocation_throttle_count',
    'function_invocation_timeout_count',
  ]);
  const buildCount = sum(buildRows, ['build_completed_count', 'build_failed_count']);

  return {
    provider: 'vercel',
    plan: null,
    available: true,
    error: null,
    periodLabel: `${VERCEL_PERIOD_DAYS} hari terakhir`,
    metrics: [
      metric('transfer', 'Transfer keluar', bandwidthOut, limits.vercel.bandwidthBytes, 'bytes'),
      metric('requests', 'CDN request', requestCount, limits.vercel.requests, 'count'),
      metric(
        'invocations',
        'Function invocation',
        invocations,
        limits.vercel.functionInvocations,
        'count',
      ),
      metric('builds', 'Build', buildCount, null, 'count'),
    ],
    projects: [],
    series: [
      {
        key: 'requests',
        label: 'Request harian',
        unit: 'count',
        points: pointsOf(requestRows, (row) => sum([row], ['request_hit_count', 'request_miss_count'])),
      },
      {
        key: 'transfer',
        label: 'Transfer harian',
        unit: 'bytes',
        points: pointsOf(requestRows, (row) => sum([row], ['bandwidth_outgoing_bytes'])),
      },
    ],
  };
}

export async function getVercelUsage({
  token,
  teamId,
  limits,
  fetchJson,
  now = () => new Date(),
}: {
  token: string;
  teamId?: string;
  limits: UsageLimits;
  fetchJson: FetchJson;
  now?: () => Date;
}): Promise<ProviderUsage> {
  const to = now();
  const from = new Date(to.getTime() - VERCEL_PERIOD_DAYS * DAY_MS);

  const load = async (type: string): Promise<unknown> => {
    const params = new URLSearchParams({
      type,
      from: from.toISOString(),
      to: to.toISOString(),
    });
    if (teamId) params.set('teamId', teamId);

    return fetchJson(`https://api.vercel.com/v2/usage?${params}`, {
      headers: { authorization: `Bearer ${token}` },
      schema: z.unknown(),
    });
  };

  const [requests, builds] = await Promise.all([load('requests'), load('builds')]);
  return normalizeVercelUsage({ requests, builds, limits });
}
