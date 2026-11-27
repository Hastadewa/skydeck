import { z } from 'zod';
import type { TumbuhOverview, TumbuhUserRow } from '@skydeck/shared';
import type { Config } from '../env.js';
import { fetchJson as defaultFetchJson, UpstreamError, type FetchJson } from '../fetcher.js';

const projectsSchema = z.array(
  z
    .object({
      id: z.string(),
      name: z.string(),
    })
    .passthrough(),
);

const queryRowSchema = z.object({
  id: z.string(),
  username: z.string().nullable().optional(),
  display_name: z.string().nullable().optional(),
  tutoring_name: z.string().nullable().optional(),
  has_profile: z.boolean().nullable().optional(),
  created_at: z.string(),
  last_sign_in_at: z.string().nullable().optional(),
  last_session_at: z.string().nullable().optional(),
  last_report_at: z.string().nullable().optional(),
  last_student_at: z.string().nullable().optional(),
  last_journal_at: z.string().nullable().optional(),
  report_count: z.coerce.number().int().nonnegative().default(0),
  student_count: z.coerce.number().int().nonnegative().default(0),
});

const queryRowsSchema = z.array(queryRowSchema);

const TUMBUH_USERS_SQL = `
SELECT
  u.id::text AS id,
  coalesce(nullif(tp.username, ''), split_part(coalesce(u.email, ''), '@', 1)) AS username,
  coalesce(tp.display_name, '') AS display_name,
  coalesce(tp.tutoring_name, '') AS tutoring_name,
  (tp.id IS NOT NULL) AS has_profile,
  u.created_at::text AS created_at,
  u.last_sign_in_at::text AS last_sign_in_at,
  (
    SELECT max(greatest(s.updated_at, s.refreshed_at AT TIME ZONE 'UTC'))
    FROM auth.sessions s
    WHERE s.user_id = u.id
  )::text AS last_session_at,
  (
    SELECT max(r.created_at)
    FROM public.daily_reports r
    WHERE r.tutor_id = u.id
  )::text AS last_report_at,
  (
    SELECT count(*)::int
    FROM public.daily_reports r
    WHERE r.tutor_id = u.id
  ) AS report_count,
  (
    SELECT count(*)::int
    FROM public.students st
    WHERE st.tutor_id = u.id AND NOT st.archived
  ) AS student_count,
  (
    SELECT max(st.created_at)
    FROM public.students st
    WHERE st.tutor_id = u.id
  )::text AS last_student_at,
  (
    SELECT max(tj.created_at)
    FROM public.teaching_journals tj
    WHERE tj.tutor_id = u.id
  )::text AS last_journal_at
FROM auth.users u
LEFT JOIN public.tutor_profiles tp ON tp.id = u.id
ORDER BY u.created_at DESC;
`.trim();

const DAY_MS = 24 * 60 * 60 * 1000;

export function parsePgTimestamp(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Postgres timestamptz text format: "2026-11-26 07:00:37.09363+00"
  let normalized = trimmed.replace(' ', 'T');
  if (/[+-]\d{2}$/.test(normalized)) {
    normalized = `${normalized}:00`;
  } else if (!/(?:Z|[+-]\d{2}:\d{2})$/i.test(normalized)) {
    normalized = `${normalized}Z`;
  }

  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

function latestIso(values: Array<string | null>): string | null {
  let best: string | null = null;
  let bestTime = -Infinity;

  for (const value of values) {
    if (!value) continue;
    const ms = Date.parse(value);
    if (!Number.isFinite(ms)) continue;
    if (ms > bestTime) {
      bestTime = ms;
      best = value;
    }
  }

  return best;
}

export function normalizeTumbuhOverview(
  payload: unknown,
  { projectRef, now = new Date() }: { projectRef: string; now?: Date },
): TumbuhOverview {
  const parsed = queryRowsSchema.safeParse(payload);
  if (!parsed.success) {
    throw new UpstreamError('bad_payload', 'Bentuk data user Tumbuh tidak dikenali');
  }

  const users: TumbuhUserRow[] = parsed.data.map((row) => {
    const createdAt = parsePgTimestamp(row.created_at) ?? row.created_at;
    const lastSignInAt = parsePgTimestamp(row.last_sign_in_at);
    const lastSessionAt = parsePgTimestamp(row.last_session_at);
    const lastReportAt = parsePgTimestamp(row.last_report_at);
    const lastStudentAt = parsePgTimestamp(row.last_student_at);
    const lastJournalAt = parsePgTimestamp(row.last_journal_at);

    const lastUsedAt = latestIso([
      lastSignInAt,
      lastSessionAt,
      lastReportAt,
      lastStudentAt,
      lastJournalAt,
    ]);

    return {
      id: row.id,
      username: row.username?.trim() || row.id.slice(0, 8),
      displayName: row.display_name?.trim() ?? '',
      tutoringName: row.tutoring_name?.trim() ?? '',
      hasProfile: Boolean(row.has_profile),
      studentCount: row.student_count,
      reportCount: row.report_count,
      createdAt,
      lastSignInAt,
      lastReportAt,
      lastUsedAt,
    };
  });

  users.sort((a, b) => {
    const aMs = a.lastUsedAt ? Date.parse(a.lastUsedAt) : -1;
    const bMs = b.lastUsedAt ? Date.parse(b.lastUsedAt) : -1;
    if (bMs !== aMs) return bMs - aMs;
    return Date.parse(b.createdAt) - Date.parse(a.createdAt);
  });

  const nowMs = now.getTime();
  let withProfile = 0;
  let withReports = 0;
  let active24h = 0;
  let active7d = 0;
  let active30d = 0;

  for (const user of users) {
    if (user.hasProfile) withProfile += 1;
    if (user.reportCount > 0) withReports += 1;

    if (user.lastUsedAt) {
      const ageMs = nowMs - Date.parse(user.lastUsedAt);
      if (ageMs <= DAY_MS) active24h += 1;
      if (ageMs <= 7 * DAY_MS) active7d += 1;
      if (ageMs <= 30 * DAY_MS) active30d += 1;
    }
  }

  return {
    projectRef,
    dashboardUrl: `https://supabase.com/dashboard/project/${encodeURIComponent(projectRef)}`,
    appUrl: 'https://tumbuh.hastadewa.my.id',
    summary: {
      totalUsers: users.length,
      withProfile,
      withReports,
      active24h,
      active7d,
      active30d,
      lastUsedAt: latestIso(users.map((user) => user.lastUsedAt)),
    },
    users,
  };
}

export interface TumbuhService {
  overview(): Promise<TumbuhOverview>;
}

export function createTumbuhService(
  config: Pick<Config, 'supabaseToken' | 'tumbuhSupabaseRef'>,
  {
    fetchJson = defaultFetchJson,
    now = () => new Date(),
  }: { fetchJson?: FetchJson; now?: () => Date } = {},
): TumbuhService {
  let cachedRef: string | null = config.tumbuhSupabaseRef?.trim() || null;

  async function resolveProjectRef(headers: Record<string, string>): Promise<string> {
    const explicit = config.tumbuhSupabaseRef?.trim();
    if (explicit) return explicit;
    if (cachedRef) return cachedRef;

    const projects = await fetchJson('https://api.supabase.com/v1/projects', {
      headers,
      schema: projectsSchema,
    });

    const match = projects.find((project) => project.name.trim().toLowerCase() === 'tumbuh');
    if (!match) {
      throw new UpstreamError(
        'not_found',
        'Project Supabase "tumbuh" tidak ditemukan. Isi TUMBUH_SUPABASE_REF di .env.',
      );
    }

    cachedRef = match.id;
    return match.id;
  }

  return {
    async overview(): Promise<TumbuhOverview> {
      const token = config.supabaseToken.trim();
      if (!token) {
        throw new UpstreamError('unconfigured', 'Token Supabase belum diisi');
      }

      const headers = { authorization: `Bearer ${token}` };
      const projectRef = await resolveProjectRef(headers);

      const rows = await fetchJson(
        `https://api.supabase.com/v1/projects/${encodeURIComponent(projectRef)}/database/query`,
        {
          method: 'POST',
          headers,
          body: { query: TUMBUH_USERS_SQL },
          schema: z.unknown(),
          timeoutMs: 12_000,
        },
      );

      return normalizeTumbuhOverview(rows, { projectRef, now: now() });
    },
  };
}
