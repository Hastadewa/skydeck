import { z } from 'zod';
import type {
  SupabaseProjectDetail,
  SupabaseProjectRow,
  SupabaseRecentUser,
  SupabaseServiceHealth,
  SupabaseTableActivity,
  SupabaseTableStat,
} from '@skydeck/shared';
import type { AccountStore } from '../accounts/store.js';
import { fetchJson as defaultFetchJson, UpstreamError, type FetchJson } from '../fetcher.js';
import { parsePgTimestamp } from './tumbuh.js';

const projectSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    region: z.string().nullable().optional(),
    status: z.string().nullable().optional(),
    created_at: z.string(),
    database: z
      .object({
        version: z.string().nullable().optional(),
      })
      .passthrough()
      .optional(),
  })
  .passthrough();

const healthSchema = z.array(
  z
    .object({
      name: z.string(),
      healthy: z.boolean().optional(),
      status: z.string().optional(),
      info: z
        .object({
          version: z.string().nullable().optional(),
        })
        .passthrough()
        .optional(),
    })
    .passthrough(),
);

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
    result: z.array(z.record(z.string(), z.unknown())),
  })
  .passthrough();

const detailSqlSchema = z.array(
  z.object({
    db_size_bytes: z.coerce.number().nonnegative(),
    public_tables: z.coerce.number().int().nonnegative(),
    storage_buckets: z.coerce.number().int().nonnegative(),
    storage_bytes: z.coerce.number().nonnegative(),
    total_users: z.coerce.number().int().nonnegative(),
    active_24h: z.coerce.number().int().nonnegative(),
    active_7d: z.coerce.number().int().nonnegative(),
    last_used_at: z.string().nullable().optional(),
    top_tables: z
      .array(
        z.object({
          name: z.string(),
          row_estimate: z.coerce.number().nonnegative(),
          total_bytes: z.coerce.number().nonnegative(),
        }),
      )
      .nullable()
      .optional(),
    recent_users: z
      .array(
        z.object({
          id: z.string(),
          label: z.string().nullable().optional(),
          last_at: z.string().nullable().optional(),
          created_at: z.string(),
        }),
      )
      .nullable()
      .optional(),
    table_activity: z
      .array(
        z.object({
          table_name: z.string(),
          column_name: z.string(),
          row_count: z.coerce.number().int().nonnegative(),
          last_at: z.string().nullable().optional(),
        }),
      )
      .nullable()
      .optional(),
    app_user_count: z.coerce.number().int().nonnegative().nullable().optional(),
  }),
);

const PROJECT_DETAIL_SQL = `
WITH auth_activity AS (
  SELECT
    u.id::text AS id,
    coalesce(
      nullif(u.raw_user_meta_data->>'username', ''),
      nullif(u.raw_user_meta_data->>'name', ''),
      nullif(split_part(coalesce(u.email, ''), '@', 1), ''),
      left(u.id::text, 8)
    ) AS label,
    u.created_at,
    greatest(
      u.last_sign_in_at,
      (SELECT max(greatest(s.updated_at, s.refreshed_at AT TIME ZONE 'UTC'))
         FROM auth.sessions s WHERE s.user_id = u.id)
    ) AS last_at
  FROM auth.users u
),
recent_auth AS (
  SELECT id, label, last_at::text AS last_at, created_at::text AS created_at
  FROM auth_activity
  ORDER BY last_at DESC NULLS LAST, created_at DESC
  LIMIT 8
),
top_tbl AS (
  SELECT
    c.relname AS name,
    coalesce(s.n_live_tup, 0)::bigint AS row_estimate,
    pg_total_relation_size(c.oid)::bigint AS total_bytes
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  LEFT JOIN pg_stat_user_tables s ON s.relid = c.oid
  WHERE n.nspname = 'public' AND c.relkind = 'r'
  ORDER BY total_bytes DESC
  LIMIT 10
),
ts_cols AS (
  SELECT
    c.table_name,
    coalesce(
      max(c.column_name) FILTER (WHERE c.column_name IN ('updated_at', 'last_used_at', 'paid_at')),
      max(c.column_name) FILTER (WHERE c.column_name = 'created_at')
    ) AS column_name
  FROM information_schema.columns c
  WHERE c.table_schema = 'public'
    AND c.column_name IN ('updated_at', 'created_at', 'paid_at', 'last_used_at')
  GROUP BY c.table_name
  LIMIT 15
),
tbl_act AS (
  SELECT
    t.table_name,
    t.column_name,
    (xpath('/row/cnt/text()', query_to_xml(
      format('SELECT count(*)::text AS cnt FROM public.%I', t.table_name),
      false, true, ''
    )))[1]::text::int AS row_count,
    (xpath('/row/last_at/text()', query_to_xml(
      format('SELECT max(%I)::text AS last_at FROM public.%I', t.column_name, t.table_name),
      false, true, ''
    )))[1]::text AS last_at
  FROM ts_cols t
  WHERE t.column_name IS NOT NULL
)
SELECT
  pg_database_size(current_database())::bigint AS db_size_bytes,
  (SELECT count(*)::int FROM information_schema.tables
     WHERE table_schema = 'public' AND table_type = 'BASE TABLE') AS public_tables,
  (SELECT count(*)::int FROM storage.buckets) AS storage_buckets,
  (SELECT coalesce(sum((metadata->>'size')::bigint), 0)::bigint FROM storage.objects) AS storage_bytes,
  (SELECT count(*)::int FROM auth_activity) AS total_users,
  (SELECT count(*)::int FROM auth_activity WHERE last_at >= now() - interval '1 day') AS active_24h,
  (SELECT count(*)::int FROM auth_activity WHERE last_at >= now() - interval '7 days') AS active_7d,
  (SELECT max(last_at)::text FROM auth_activity) AS last_used_at,
  (SELECT coalesce(json_agg(t), '[]'::json) FROM top_tbl t) AS top_tables,
  (SELECT coalesce(json_agg(r), '[]'::json) FROM recent_auth r) AS recent_users,
  (SELECT coalesce(json_agg(a ORDER BY a.last_at DESC NULLS LAST), '[]'::json) FROM tbl_act a) AS table_activity,
  (
    SELECT CASE
      WHEN EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'users' AND table_type = 'BASE TABLE'
      )
      THEN (xpath('/row/cnt/text()', query_to_xml('SELECT count(*)::text AS cnt FROM public.users', false, true, '')))[1]::text::int
      ELSE NULL
    END
  ) AS app_user_count;
`.trim();

export function normalizeSupabaseProjects(payload: unknown): SupabaseProjectRow[] {
  const parsed = z.array(z.unknown()).safeParse(payload);
  if (!parsed.success) {
    throw new UpstreamError('bad_payload', 'Bentuk data Supabase tidak dikenali');
  }

  return parsed.data.map((raw) => {
    const project = projectSchema.safeParse(raw);
    if (!project.success) {
      throw new UpstreamError('bad_payload', 'Bentuk data project Supabase tidak dikenali');
    }

    const value = project.data;
    const version = value.database?.version?.trim();
    return {
      id: value.id,
      name: value.name,
      region: value.region?.trim() ? value.region : '—',
      status: value.status?.trim() ? value.status : '—',
      createdAt: value.created_at,
      dashboardUrl: `https://supabase.com/dashboard/project/${encodeURIComponent(value.id)}`,
      ...(version ? { databaseVersion: version } : {}),
    };
  });
}

export async function getSupabaseProjects({
  token,
  fetchJson: fetchJsonFn,
}: {
  token: string;
  fetchJson: FetchJson;
}): Promise<SupabaseProjectRow[]> {
  const payload = await fetchJsonFn('https://api.supabase.com/v1/projects', {
    headers: { authorization: `Bearer ${token}` },
    schema: z.unknown(),
  });

  return normalizeSupabaseProjects(payload);
}

function latestIso(values: Array<string | null | undefined>): string | null {
  let best: string | null = null;
  let bestMs = -Infinity;
  for (const val of values) {
    if (!val) continue;
    const ms = Date.parse(val);
    if (Number.isFinite(ms) && ms > bestMs) {
      bestMs = ms;
      best = val;
    }
  }
  return best;
}

export function normalizeSupabaseProjectDetail({
  id,
  health,
  disk,
  counts,
  sql,
}: {
  id: string;
  health?: unknown;
  disk?: unknown;
  counts?: unknown;
  sql?: unknown;
}): SupabaseProjectDetail {
  const healthParsed = healthSchema.safeParse(health);
  const services: SupabaseServiceHealth[] = healthParsed.success
    ? healthParsed.data.map((item) => ({
        name: item.name,
        healthy: item.healthy ?? item.status === 'ACTIVE_HEALTHY',
        status: item.status ?? (item.healthy ? 'ACTIVE_HEALTHY' : 'UNKNOWN'),
        version: item.info?.version ?? null,
      }))
    : [];

  const diskParsed = diskSchema.safeParse(disk);
  const diskData = diskParsed.success
    ? {
        usedBytes: diskParsed.data.metrics.fs_used_bytes,
        sizeBytes: diskParsed.data.metrics.fs_size_bytes,
        percent:
          diskParsed.data.metrics.fs_size_bytes > 0
            ? Math.round(
                (diskParsed.data.metrics.fs_used_bytes / diskParsed.data.metrics.fs_size_bytes) *
                  100,
              )
            : null,
      }
    : null;

  const countsParsed = countsSchema.safeParse(counts);
  let requests24h: SupabaseProjectDetail['requests24h'] = null;
  if (countsParsed.success) {
    let rest = 0;
    let auth = 0;
    let storage = 0;
    let realtime = 0;
    for (const row of countsParsed.data.result) {
      if (typeof row.total_rest_requests === 'number') rest += row.total_rest_requests;
      if (typeof row.total_auth_requests === 'number') auth += row.total_auth_requests;
      if (typeof row.total_storage_requests === 'number') storage += row.total_storage_requests;
      if (typeof row.total_realtime_requests === 'number') realtime += row.total_realtime_requests;
    }
    requests24h = {
      total: rest + auth + storage + realtime,
      rest,
      auth,
      storage,
      realtime,
    };
  }

  const sqlParsed = detailSqlSchema.safeParse(sql);
  const row = sqlParsed.success ? sqlParsed.data[0] : undefined;

  const tables: SupabaseTableStat[] = (row?.top_tables ?? []).map((t) => ({
    name: t.name,
    rowEstimate: t.row_estimate,
    totalBytes: t.total_bytes,
  }));

  const recentUsers: SupabaseRecentUser[] = (row?.recent_users ?? []).map((u) => ({
    id: u.id,
    label: u.label?.trim() || u.id.slice(0, 8),
    lastActiveAt: parsePgTimestamp(u.last_at),
    createdAt: parsePgTimestamp(u.created_at) ?? u.created_at,
  }));

  const tableActivity: SupabaseTableActivity[] = (row?.table_activity ?? [])
    .map((a) => ({
      tableName: a.table_name,
      columnName: a.column_name,
      rowCount: a.row_count,
      lastUpdatedAt: parsePgTimestamp(a.last_at),
    }))
    .sort((a, b) => {
      const aMs = a.lastUpdatedAt ? Date.parse(a.lastUpdatedAt) : -1;
      const bMs = b.lastUpdatedAt ? Date.parse(b.lastUpdatedAt) : -1;
      return bMs - aMs;
    });

  const authLastUsed = parsePgTimestamp(row?.last_used_at);
  const lastDataUpdateAt = latestIso([
    authLastUsed,
    ...tableActivity.map((item) => item.lastUpdatedAt),
  ]);

  return {
    id,
    dashboardUrl: `https://supabase.com/dashboard/project/${encodeURIComponent(id)}`,
    services,
    disk: diskData,
    database: row
      ? {
          sizeBytes: row.db_size_bytes,
          publicTableCount: row.public_tables,
          tables,
        }
      : null,
    storage: row
      ? {
          bucketCount: row.storage_buckets,
          totalBytes: row.storage_bytes,
        }
      : null,
    auth: row
      ? {
          totalUsers: row.total_users,
          active24h: row.active_24h,
          active7d: row.active_7d,
          lastUsedAt: authLastUsed,
        }
      : null,
    requests24h,
    ...(row
      ? {
          recentUsers,
          appUserCount: row.app_user_count ?? null,
          lastDataUpdateAt,
          tableActivity,
        }
      : {}),
  };
}

export async function getSupabaseProjectDetail({
  id,
  token,
  fetchJson: fetchJsonFn = defaultFetchJson,
}: {
  id: string;
  token: string;
  fetchJson?: FetchJson;
}): Promise<SupabaseProjectDetail> {
  const headers = { authorization: `Bearer ${token}` };
  const base = `https://api.supabase.com/v1/projects/${encodeURIComponent(id)}`;

  const [healthRes, diskRes, countsRes, sqlRes] = await Promise.allSettled([
    fetchJsonFn(`${base}/health?services=auth,db,rest,storage,realtime`, {
      headers,
      schema: z.unknown(),
    }),
    fetchJsonFn(`${base}/config/disk/util`, { headers, schema: z.unknown() }),
    fetchJsonFn(`${base}/analytics/endpoints/usage.api-counts?interval=1day`, {
      headers,
      schema: z.unknown(),
    }),
    fetchJsonFn(`${base}/database/query`, {
      method: 'POST',
      headers,
      body: { query: PROJECT_DETAIL_SQL },
      schema: z.unknown(),
      timeoutMs: 12_000,
    }),
  ]);

  const allFailed = [healthRes, diskRes, countsRes, sqlRes].every(
    (result) => result.status === 'rejected',
  );
  if (allFailed) {
    const first = healthRes.status === 'rejected' ? healthRes.reason : null;
    if (first instanceof UpstreamError) throw first;
    throw new UpstreamError('upstream_error', 'Gagal membaca detail project Supabase');
  }

  return normalizeSupabaseProjectDetail({
    id,
    health: healthRes.status === 'fulfilled' ? healthRes.value : undefined,
    disk: diskRes.status === 'fulfilled' ? diskRes.value : undefined,
    counts: countsRes.status === 'fulfilled' ? countsRes.value : undefined,
    sql: sqlRes.status === 'fulfilled' ? sqlRes.value : undefined,
  });
}

export interface SupabaseDetailService {
  detail(accountId: string, projectId: string): Promise<SupabaseProjectDetail>;
}

export function createSupabaseDetailService(
  accounts: AccountStore,
  { fetchJson: fetchJsonFn = defaultFetchJson }: { fetchJson?: FetchJson } = {},
): SupabaseDetailService {
  return {
    async detail(accountId: string, projectId: string): Promise<SupabaseProjectDetail> {
      const account =
        (await accounts.get('supabase', accountId)) ??
        (await accounts.list('supabase'))[0];

      if (!account) {
        throw new UpstreamError('unauthorized', 'Token Supabase belum diisi');
      }

      return getSupabaseProjectDetail({
        id: projectId,
        token: account.token,
        fetchJson: fetchJsonFn,
      });
    },
  };
}
