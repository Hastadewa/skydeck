import { z } from 'zod';
import type {
  ProviderUsage,
  UsageMetric,
  UsageProjectRow,
  UsageSeriesPoint,
} from '@skydeck/shared';
import { UpstreamError, type FetchJson } from '../fetcher.js';

const projectSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    status: z.string().nullable().optional(),
  })
  .passthrough();

const projectsSchema = z.array(z.unknown());

const diskSchema = z
  .object({
    metrics: z
      .object({
        fs_size_bytes: z.number(),
        fs_used_bytes: z.number(),
      })
      .passthrough(),
  })
  .passthrough();

const countsSchema = z
  .object({
    result: z.array(z.object({ timestamp: z.string() }).passthrough()),
  })
  .passthrough();

export interface SupabaseUsageInput {
  projects: unknown;
  disk: Record<string, unknown>;
  counts: Record<string, unknown>;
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

function toIso(timestamp: string): string {
  return /(?:Z|[+-]\d{2}:?\d{2})$/.test(timestamp) ? timestamp : `${timestamp}Z`;
}

function countTotal(row: Record<string, unknown>): number {
  let total = 0;
  for (const key of [
    'total_rest_requests',
    'total_auth_requests',
    'total_storage_requests',
    'total_realtime_requests',
  ]) {
    const value = row[key];
    if (typeof value === 'number' && Number.isFinite(value)) total += value;
  }
  return total;
}

export function normalizeSupabaseUsage({
  projects,
  disk,
  counts,
}: SupabaseUsageInput): ProviderUsage {
  const parsedProjects = projectsSchema.safeParse(projects);
  if (!parsedProjects.success) {
    throw new UpstreamError('bad_payload', 'Bentuk data project Supabase tidak dikenali');
  }

  const rows: UsageProjectRow[] = [];

  for (const raw of parsedProjects.data) {
    const project = projectSchema.safeParse(raw);
    if (!project.success) {
      throw new UpstreamError('bad_payload', 'Bentuk data project Supabase tidak dikenali');
    }

    const value = project.data;
    const diskParsed = diskSchema.safeParse(disk[value.id]);
    const metrics: UsageMetric[] = [];

    if (diskParsed.success) {
      metrics.push(
        metric(
          'disk',
          'Disk',
          diskParsed.data.metrics.fs_used_bytes,
          diskParsed.data.metrics.fs_size_bytes,
          'bytes',
        ),
      );
    }

    rows.push({
      id: value.id,
      name: value.name,
      status: value.status?.trim() ? value.status : '—',
      dashboardUrl: `https://supabase.com/dashboard/project/${encodeURIComponent(value.id)}`,
      metrics,
    });
  }

  const totals = new Map<string, number>();
  let hasCounts = false;

  for (const project of rows) {
    const parsed = countsSchema.safeParse(counts[project.id]);
    if (!parsed.success) continue;
    hasCounts = true;

    for (const row of parsed.data.result) {
      const date = toIso(row.timestamp);
      totals.set(date, (totals.get(date) ?? 0) + countTotal(row));
    }
  }

  const points: UsageSeriesPoint[] = [...totals.entries()]
    .map(([date, value]) => ({ date, value }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const requestTotal = points.reduce((total, point) => total + point.value, 0);

  return {
    provider: 'supabase',
    plan: null,
    available: true,
    error: null,
    periodLabel: '24 jam terakhir',
    metrics: hasCounts ? [metric('requests', 'Request', requestTotal, null, 'count')] : [],
    projects: rows,
    series: points.length
      ? [{ key: 'requests', label: 'Request per jam', unit: 'count', points }]
      : [],
  };
}

export async function getSupabaseUsage({
  token,
  fetchJson,
}: {
  token: string;
  fetchJson: FetchJson;
}): Promise<ProviderUsage> {
  const headers = { authorization: `Bearer ${token}` };

  const projects = await fetchJson('https://api.supabase.com/v1/projects', {
    headers,
    schema: z.unknown(),
  });

  const parsed = projectsSchema.safeParse(projects);
  if (!parsed.success) {
    throw new UpstreamError('bad_payload', 'Bentuk data project Supabase tidak dikenali');
  }

  const disk: Record<string, unknown> = {};
  const counts: Record<string, unknown> = {};

  await Promise.all(
    parsed.data.map(async (raw) => {
      const project = projectSchema.safeParse(raw);
      if (!project.success) return;

      const base = `https://api.supabase.com/v1/projects/${encodeURIComponent(project.data.id)}`;

      const [diskResult, countsResult] = await Promise.allSettled([
        fetchJson(`${base}/config/disk/util`, { headers, schema: z.unknown() }),
        fetchJson(`${base}/analytics/endpoints/usage.api-counts?interval=1day`, {
          headers,
          schema: z.unknown(),
        }),
      ]);

      if (diskResult.status === 'fulfilled') disk[project.data.id] = diskResult.value;
      if (countsResult.status === 'fulfilled') counts[project.data.id] = countsResult.value;
    }),
  );

  return normalizeSupabaseUsage({ projects: parsed.data, disk, counts });
}
