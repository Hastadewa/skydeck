import { z } from 'zod';
import type {
  TumbuhActivityEvent,
  TumbuhDailyPoint,
  TumbuhFeedbackItem,
  TumbuhFeedbackMood,
  TumbuhFeedbackStatus,
  TumbuhFeedbackSummary,
  TumbuhOverview,
  TumbuhUserDetail,
  TumbuhUserRow,
} from '@skydeck/shared';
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
  logo_path: z.string().nullable().optional(),
  has_signature: z.boolean().nullable().optional(),
  has_profile: z.boolean().nullable().optional(),
  feedback_status: z.enum(['submitted', 'snoozed', 'dismissed']).nullable().optional(),
  feedback_mood: z.enum(['', 'great', 'good', 'needs_work']).nullable().optional(),
  created_at: z.string(),
  last_sign_in_at: z.string().nullable().optional(),
  last_session_at: z.string().nullable().optional(),
  last_report_at: z.string().nullable().optional(),
  last_student_at: z.string().nullable().optional(),
  last_journal_at: z.string().nullable().optional(),
  report_count: z.coerce.number().int().nonnegative().default(0),
  paid_report_count: z.coerce.number().int().nonnegative().optional().default(0),
  student_count: z.coerce.number().int().nonnegative().default(0),
  photo_count: z.coerce.number().int().nonnegative().optional().default(0),
  journal_count: z.coerce.number().int().nonnegative().optional().default(0),
  service_count: z.coerce.number().int().nonnegative().optional().default(0),
  teacher_count: z.coerce.number().int().nonnegative().optional().default(0),
});

const queryRowsSchema = z.array(queryRowSchema);

const analyticsSchema = z.array(
  z.object({
    daily_trend: z
      .array(
        z.object({
          date: z.string(),
          new_users: z.coerce.number().int().nonnegative().default(0),
          reports: z.coerce.number().int().nonnegative().default(0),
        }),
      )
      .nullable()
      .optional(),
    recent_events: z
      .array(
        z.object({
          id: z.string(),
          kind: z.enum(['report', 'student', 'signup', 'feedback']),
          username: z.string().nullable().optional(),
          tutoring_name: z.string().nullable().optional(),
          detail: z.string().nullable().optional(),
          occurred_at: z.string(),
        }),
      )
      .nullable()
      .optional(),
    feedbacks: z
      .array(
        z.object({
          tutor_id: z.string(),
          message_id: z.string().nullable().optional(),
          status: z.enum(['submitted', 'snoozed', 'dismissed']),
          username: z.string().nullable().optional(),
          display_name: z.string().nullable().optional(),
          tutoring_name: z.string().nullable().optional(),
          mood: z.enum(['', 'great', 'good', 'needs_work']).nullable().optional(),
          region: z.string().nullable().optional(),
          phone: z.string().nullable().optional(),
          threads_handle: z.string().nullable().optional(),
          suggestion: z.string().nullable().optional(),
          daily_friction: z.string().nullable().optional(),
          report_count: z.coerce.number().int().nonnegative().default(0),
          created_at: z.string(),
          updated_at: z.string(),
        }),
      )
      .nullable()
      .optional(),
  }),
);

const userDetailSchema = z.array(
  z.object({
    active_students: z.coerce.number().int().nonnegative().default(0),
    archived_students: z.coerce.number().int().nonnegative().default(0),
    total_photos: z.coerce.number().int().nonnegative().default(0),
    total_journals: z.coerce.number().int().nonnegative().default(0),
    total_session_fee: z.coerce.number().nonnegative().default(0),
    services: z
      .array(
        z.object({
          name: z.string(),
          format: z.string().default('indicator'),
        }),
      )
      .nullable()
      .optional(),
    teachers: z.array(z.string()).nullable().optional(),
    recent_reports: z
      .array(
        z.object({
          id: z.string(),
          report_date: z.string().nullable().optional(),
          topic: z.string().nullable().optional(),
          service_name: z.string().nullable().optional(),
          service_format: z.string().nullable().optional(),
          attendance: z.string().nullable().optional(),
          teacher_name: z.string().nullable().optional(),
          session_fee: z.coerce.number().nullable().optional(),
          photo_count: z.coerce.number().int().nonnegative().default(0),
          photos: z
            .array(
              z.object({
                id: z.string(),
                storage_path: z.string(),
                caption: z.string().nullable().optional(),
              }),
            )
            .nullable()
            .optional(),
          created_at: z.string(),
        }),
      )
      .nullable()
      .optional(),
    recent_photos: z
      .array(
        z.object({
          id: z.string(),
          report_id: z.string(),
          storage_path: z.string(),
          caption: z.string().nullable().optional(),
          report_topic: z.string().nullable().optional(),
          report_date: z.string().nullable().optional(),
          created_at: z.string(),
        }),
      )
      .nullable()
      .optional(),
  }),
);

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DEMO_USERNAMES = new Set(['rina']);

export function isDemoTumbuhUser(username: string): boolean {
  return DEMO_USERNAMES.has(username.trim().toLowerCase());
}

const TUMBUH_USERS_SQL = `
SELECT
  u.id::text AS id,
  coalesce(nullif(tp.username, ''), split_part(coalesce(u.email, ''), '@', 1)) AS username,
  coalesce(tp.display_name, '') AS display_name,
  coalesce(tp.tutoring_name, '') AS tutoring_name,
  coalesce(tp.logo_path, '') AS logo_path,
  (coalesce(nullif(tp.signature_path, ''), '') <> '') AS has_signature,
  (tp.id IS NOT NULL) AS has_profile,
  uf.status AS feedback_status,
  coalesce(uf.mood, '') AS feedback_mood,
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
    FROM public.daily_reports r
    WHERE r.tutor_id = u.id AND r.session_fee IS NOT NULL AND r.session_fee > 0
  ) AS paid_report_count,
  (
    SELECT count(*)::int
    FROM public.students st
    WHERE st.tutor_id = u.id AND NOT st.archived
  ) AS student_count,
  (
    SELECT count(*)::int
    FROM public.report_photos rp
    WHERE rp.tutor_id = u.id
  ) AS photo_count,
  (
    SELECT count(*)::int
    FROM public.teaching_journals tj
    WHERE tj.tutor_id = u.id
  ) AS journal_count,
  (
    SELECT count(*)::int
    FROM public.services sv
    WHERE sv.tutor_id = u.id AND NOT sv.archived
  ) AS service_count,
  (
    SELECT count(*)::int
    FROM public.teachers tc
    WHERE tc.tutor_id = u.id AND NOT tc.archived
  ) AS teacher_count,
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
LEFT JOIN public.user_feedback uf ON uf.tutor_id = u.id
ORDER BY u.created_at DESC;
`.trim();

const TUMBUH_ANALYTICS_SQL = `
WITH demo_ids AS (
  SELECT u.id
  FROM auth.users u
  LEFT JOIN public.tutor_profiles tp ON tp.id = u.id
  WHERE lower(coalesce(nullif(tp.username, ''), split_part(coalesce(u.email, ''), '@', 1))) IN ('rina')
),
days AS (
  SELECT generate_series(
    (now() AT TIME ZONE 'Asia/Jakarta')::date - 29,
    (now() AT TIME ZONE 'Asia/Jakarta')::date,
    interval '1 day'
  )::date AS day
),
signups AS (
  SELECT (u.created_at AT TIME ZONE 'Asia/Jakarta')::date AS day, count(*)::int AS cnt
  FROM auth.users u
  WHERE u.created_at >= now() - interval '32 days'
    AND u.id NOT IN (SELECT id FROM demo_ids)
  GROUP BY 1
),
reps AS (
  SELECT (r.created_at AT TIME ZONE 'Asia/Jakarta')::date AS day, count(*)::int AS cnt
  FROM public.daily_reports r
  WHERE r.created_at >= now() - interval '32 days'
    AND r.tutor_id NOT IN (SELECT id FROM demo_ids)
  GROUP BY 1
)
SELECT
  (
    SELECT coalesce(json_agg(json_build_object(
      'date', to_char(d.day, 'YYYY-MM-DD'),
      'new_users', coalesce(s.cnt, 0),
      'reports', coalesce(r.cnt, 0)
    ) ORDER BY d.day ASC), '[]'::json)
    FROM days d
    LEFT JOIN signups s ON s.day = d.day
    LEFT JOIN reps r ON r.day = d.day
  ) AS daily_trend,
  (
    SELECT coalesce(json_agg(ev), '[]'::json)
    FROM (
      SELECT id, kind, username, tutoring_name, detail, occurred_at::text AS occurred_at
      FROM (
        (
          SELECT
            'rep:' || r.id::text AS id,
            'report' AS kind,
            coalesce(nullif(tp.username, ''), split_part(coalesce(u.email, ''), '@', 1)) AS username,
            coalesce(tp.tutoring_name, '') AS tutoring_name,
            coalesce(nullif(trim(r.topic), ''), nullif(trim(r.service_name), ''), 'Sesi belajar') AS detail,
            r.created_at AS occurred_at
          FROM public.daily_reports r
          JOIN auth.users u ON u.id = r.tutor_id
          LEFT JOIN public.tutor_profiles tp ON tp.id = u.id
          WHERE r.tutor_id NOT IN (SELECT id FROM demo_ids)
          ORDER BY r.created_at DESC
          LIMIT 15
        )
        UNION ALL
        (
          SELECT
            'stu:' || st.id::text AS id,
            'student' AS kind,
            coalesce(nullif(tp.username, ''), split_part(coalesce(u.email, ''), '@', 1)) AS username,
            coalesce(tp.tutoring_name, '') AS tutoring_name,
            coalesce(nullif(trim(st.full_name), ''), 'Anak didik baru') AS detail,
            st.created_at AS occurred_at
          FROM public.students st
          JOIN auth.users u ON u.id = st.tutor_id
          LEFT JOIN public.tutor_profiles tp ON tp.id = u.id
          WHERE st.tutor_id NOT IN (SELECT id FROM demo_ids)
          ORDER BY st.created_at DESC
          LIMIT 12
        )
        UNION ALL
        (
          SELECT
            'usr:' || u.id::text AS id,
            'signup' AS kind,
            coalesce(nullif(tp.username, ''), split_part(coalesce(u.email, ''), '@', 1)) AS username,
            coalesce(tp.tutoring_name, '') AS tutoring_name,
            'Akun baru terdaftar' AS detail,
            u.created_at AS occurred_at
          FROM auth.users u
          LEFT JOIN public.tutor_profiles tp ON tp.id = u.id
          WHERE u.id NOT IN (SELECT id FROM demo_ids)
          ORDER BY u.created_at DESC
          LIMIT 10
        )
        UNION ALL
        (
          SELECT
            'fb:' || uf.tutor_id::text AS id,
            'feedback' AS kind,
            coalesce(nullif(uf.username, ''), nullif(tp.username, ''), split_part(coalesce(u.email, ''), '@', 1)) AS username,
            coalesce(nullif(uf.tutoring_name, ''), tp.tutoring_name, '') AS tutoring_name,
            coalesce(
              nullif(trim(uf.suggestion), ''),
              nullif(trim(uf.daily_friction), ''),
              CASE uf.mood
                WHEN 'great' THEN 'Sangat membantu'
                WHEN 'good' THEN 'Cukup membantu'
                WHEN 'needs_work' THEN 'Ada kendala'
                ELSE 'Mengisi feedback'
              END
            ) AS detail,
            uf.updated_at AS occurred_at
          FROM public.user_feedback uf
          JOIN auth.users u ON u.id = uf.tutor_id
          LEFT JOIN public.tutor_profiles tp ON tp.id = u.id
          WHERE uf.status = 'submitted'
            AND uf.tutor_id NOT IN (SELECT id FROM demo_ids)
          ORDER BY uf.updated_at DESC
          LIMIT 10
        )
      ) combined
      ORDER BY occurred_at DESC
      LIMIT 24
    ) ev
  ) AS recent_events,
  (
    SELECT coalesce(json_agg(fb), '[]'::json)
    FROM (
      SELECT
        uf.tutor_id::text AS tutor_id,
        coalesce(uf.message_id, '') AS message_id,
        uf.status,
        coalesce(nullif(uf.username, ''), nullif(tp.username, ''), split_part(coalesce(u.email, ''), '@', 1)) AS username,
        coalesce(nullif(uf.display_name, ''), tp.display_name, '') AS display_name,
        coalesce(nullif(uf.tutoring_name, ''), tp.tutoring_name, '') AS tutoring_name,
        coalesce(uf.mood, '') AS mood,
        coalesce(uf.region, '') AS region,
        coalesce(uf.phone, '') AS phone,
        coalesce(uf.threads_handle, '') AS threads_handle,
        coalesce(uf.suggestion, '') AS suggestion,
        coalesce(uf.daily_friction, '') AS daily_friction,
        coalesce(uf.report_count, 0)::int AS report_count,
        uf.created_at::text AS created_at,
        uf.updated_at::text AS updated_at
      FROM public.user_feedback uf
      LEFT JOIN auth.users u ON u.id = uf.tutor_id
      LEFT JOIN public.tutor_profiles tp ON tp.id = uf.tutor_id
      ORDER BY uf.updated_at DESC
      LIMIT 100
    ) fb
  ) AS feedbacks;
`.trim();

function buildUserDetailSql(userId: string): string {
  return `
SELECT
  (SELECT count(*)::int FROM public.students WHERE tutor_id = '${userId}'::uuid AND NOT archived) AS active_students,
  (SELECT count(*)::int FROM public.students WHERE tutor_id = '${userId}'::uuid AND archived) AS archived_students,
  (SELECT count(*)::int FROM public.report_photos WHERE tutor_id = '${userId}'::uuid) AS total_photos,
  (SELECT count(*)::int FROM public.teaching_journals WHERE tutor_id = '${userId}'::uuid) AS total_journals,
  (SELECT coalesce(sum(session_fee), 0)::bigint FROM public.daily_reports WHERE tutor_id = '${userId}'::uuid AND session_fee IS NOT NULL AND session_fee > 0) AS total_session_fee,
  (
    SELECT coalesce(json_agg(json_build_object('name', sv.name, 'format', coalesce(sv.format, 'indicator')) ORDER BY sv.sort_order, sv.name), '[]'::json)
    FROM public.services sv
    WHERE sv.tutor_id = '${userId}'::uuid AND NOT sv.archived
  ) AS services,
  (
    SELECT coalesce(json_agg(tc.name ORDER BY tc.name), '[]'::json)
    FROM public.teachers tc
    WHERE tc.tutor_id = '${userId}'::uuid AND NOT tc.archived
  ) AS teachers,
  (
    SELECT coalesce(json_agg(rep), '[]'::json)
    FROM (
      SELECT
        r.id::text AS id,
        coalesce(r.report_date::text, '') AS report_date,
        coalesce(r.topic, '') AS topic,
        coalesce(r.service_name, '') AS service_name,
        coalesce(r.service_format, 'indicator') AS service_format,
        coalesce(r.attendance, '') AS attendance,
        coalesce(r.teacher_name, '') AS teacher_name,
        r.session_fee,
        (SELECT count(*)::int FROM public.report_photos rp WHERE rp.report_id = r.id) AS photo_count,
        (
          SELECT coalesce(
            json_agg(
              json_build_object(
                'id', rp.id::text,
                'storage_path', rp.storage_path,
                'caption', coalesce(rp.caption, '')
              ) ORDER BY rp.sort_order, rp.id
            ),
            '[]'::json
          )
          FROM public.report_photos rp
          WHERE rp.report_id = r.id
        ) AS photos,
        r.created_at::text AS created_at
      FROM public.daily_reports r
      WHERE r.tutor_id = '${userId}'::uuid
      ORDER BY r.created_at DESC
      LIMIT 5
    ) rep
  ) AS recent_reports,
  (
    SELECT coalesce(json_agg(ph), '[]'::json)
    FROM (
      SELECT
        rp.id::text AS id,
        rp.report_id::text AS report_id,
        rp.storage_path,
        coalesce(rp.caption, '') AS caption,
        coalesce(r.topic, r.service_name, '') AS report_topic,
        coalesce(r.report_date::text, '') AS report_date,
        coalesce(r.created_at::text, '') AS created_at
      FROM public.report_photos rp
      LEFT JOIN public.daily_reports r ON r.id = rp.report_id
      WHERE rp.tutor_id = '${userId}'::uuid
      ORDER BY r.created_at DESC NULLS LAST, rp.sort_order ASC
      LIMIT 12
    ) ph
  ) AS recent_photos;
`.trim();
}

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
  {
    projectRef,
    now = new Date(),
    analyticsPayload,
  }: { projectRef: string; now?: Date; analyticsPayload?: unknown },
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

    const username = row.username?.trim() || row.id.slice(0, 8);
    const isDemo = isDemoTumbuhUser(username);

    return {
      id: row.id,
      username,
      displayName: row.display_name?.trim() ?? '',
      tutoringName: row.tutoring_name?.trim() ?? '',
      isDemo,
      logoPath: row.logo_path?.trim() || null,
      hasSignature: Boolean(row.has_signature),
      hasProfile: Boolean(row.has_profile),
      feedbackStatus: (row.feedback_status ?? null) as TumbuhFeedbackStatus | null,
      feedbackMood: (row.feedback_mood ?? null) as TumbuhFeedbackMood | null,
      studentCount: row.student_count,
      reportCount: row.report_count,
      photoCount: row.photo_count,
      journalCount: row.journal_count,
      serviceCount: row.service_count,
      teacherCount: row.teacher_count,
      paidReportCount: row.paid_report_count,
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
  let realUsersCount = 0;
  let demoUsers = 0;
  let demoReports = 0;
  let withProfile = 0;
  let withReports = 0;
  let withLogo = 0;
  let withSignature = 0;
  let withStudents = 0;
  let withPricing = 0;
  let withFeedback = 0;
  let totalStudents = 0;
  let totalReports = 0;
  let totalPhotos = 0;
  let totalJournals = 0;
  let active24h = 0;
  let active7d = 0;
  let active30d = 0;
  const realLastUsed: Array<string | null> = [];

  for (const user of users) {
    if (user.isDemo) {
      demoUsers += 1;
      demoReports += user.reportCount;
      continue;
    }

    realUsersCount += 1;
    realLastUsed.push(user.lastUsedAt);
    if (user.hasProfile) withProfile += 1;
    if (user.reportCount > 0) withReports += 1;
    if (user.logoPath) withLogo += 1;
    if (user.hasSignature) withSignature += 1;
    if (user.studentCount > 0) withStudents += 1;
    if ((user.paidReportCount ?? 0) > 0) withPricing += 1;
    if (user.feedbackStatus === 'submitted') withFeedback += 1;
    totalStudents += user.studentCount;
    totalReports += user.reportCount;
    totalPhotos += user.photoCount ?? 0;
    totalJournals += user.journalCount ?? 0;

    if (user.lastUsedAt) {
      const ageMs = nowMs - Date.parse(user.lastUsedAt);
      if (ageMs <= DAY_MS) active24h += 1;
      if (ageMs <= 7 * DAY_MS) active7d += 1;
      if (ageMs <= 30 * DAY_MS) active30d += 1;
    }
  }

  let dailyTrend: TumbuhDailyPoint[] = [];
  let recentEvents: TumbuhActivityEvent[] = [];
  let feedbacks: TumbuhFeedbackItem[] = [];

  if (analyticsPayload !== undefined) {
    const parsedAnalytics = analyticsSchema.safeParse(analyticsPayload);
    const row = parsedAnalytics.success ? parsedAnalytics.data[0] : undefined;
    if (row) {
      dailyTrend = (row.daily_trend ?? []).map((pt) => ({
        date: pt.date,
        newUsers: pt.new_users,
        reports: pt.reports,
      }));
      recentEvents = (row.recent_events ?? [])
        .map((ev) => ({
          id: ev.id,
          kind: ev.kind,
          username: ev.username?.trim() || 'user',
          tutoringName: ev.tutoring_name?.trim() || '',
          detail: ev.detail?.trim() || '',
          occurredAt: parsePgTimestamp(ev.occurred_at) ?? ev.occurred_at,
        }))
        .filter((ev) => !isDemoTumbuhUser(ev.username));
      feedbacks = (row.feedbacks ?? []).map((fb) => {
        const username = fb.username?.trim() || fb.tutor_id.slice(0, 8);
        return {
          tutorId: fb.tutor_id,
          messageId: fb.message_id?.trim() ?? '',
          status: fb.status,
          username,
          displayName: fb.display_name?.trim() ?? '',
          tutoringName: fb.tutoring_name?.trim() ?? '',
          isDemo: isDemoTumbuhUser(username),
          mood: (fb.mood ?? '') as TumbuhFeedbackMood,
          region: fb.region?.trim() ?? '',
          phone: fb.phone?.trim() ?? '',
          threadsHandle: fb.threads_handle?.trim() ?? '',
          suggestion: fb.suggestion?.trim() ?? '',
          dailyFriction: fb.daily_friction?.trim() ?? '',
          reportCount: fb.report_count,
          createdAt: parsePgTimestamp(fb.created_at) ?? fb.created_at,
          updatedAt: parsePgTimestamp(fb.updated_at) ?? fb.updated_at,
        };
      });
    }
  }

  const feedbackSummary: TumbuhFeedbackSummary = {
    totalResponses: 0,
    submitted: 0,
    snoozed: 0,
    dismissed: 0,
    withContact: 0,
    moodGreat: 0,
    moodGood: 0,
    moodNeedsWork: 0,
  };

  for (const fb of feedbacks) {
    if (fb.isDemo) continue;
    feedbackSummary.totalResponses += 1;
    if (fb.status === 'submitted') feedbackSummary.submitted += 1;
    else if (fb.status === 'snoozed') feedbackSummary.snoozed += 1;
    else if (fb.status === 'dismissed') feedbackSummary.dismissed += 1;
    if (fb.phone || fb.threadsHandle) feedbackSummary.withContact += 1;
    if (fb.mood === 'great') feedbackSummary.moodGreat += 1;
    else if (fb.mood === 'good') feedbackSummary.moodGood += 1;
    else if (fb.mood === 'needs_work') feedbackSummary.moodNeedsWork += 1;
  }

  if (withFeedback === 0 && feedbackSummary.submitted > 0) {
    withFeedback = feedbackSummary.submitted;
  }

  return {
    projectRef,
    dashboardUrl: `https://supabase.com/dashboard/project/${encodeURIComponent(projectRef)}`,
    appUrl: 'https://tumbuh.hastadewa.my.id',
    summary: {
      totalUsers: realUsersCount,
      withProfile,
      withReports,
      withLogo,
      withSignature,
      withStudents,
      withPricing,
      withFeedback,
      totalStudents,
      totalReports,
      totalPhotos,
      totalJournals,
      demoUsers,
      demoReports,
      active24h,
      active7d,
      active30d,
      lastUsedAt: latestIso(realLastUsed),
    },
    dailyTrend,
    recentEvents,
    feedbackSummary,
    feedbacks,
    users,
  };
}

export interface TumbuhService {
  overview(): Promise<TumbuhOverview>;
  userDetail?(userId: string): Promise<TumbuhUserDetail>;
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
      const queryUrl = `https://api.supabase.com/v1/projects/${encodeURIComponent(projectRef)}/database/query`;

      const [rows, analytics] = await Promise.all([
        fetchJson(queryUrl, {
          method: 'POST',
          headers,
          body: { query: TUMBUH_USERS_SQL },
          schema: z.unknown(),
          timeoutMs: 12_000,
        }),
        fetchJson(queryUrl, {
          method: 'POST',
          headers,
          body: { query: TUMBUH_ANALYTICS_SQL },
          schema: z.unknown(),
          timeoutMs: 12_000,
        }).catch(() => undefined),
      ]);

      return normalizeTumbuhOverview(rows, {
        projectRef,
        now: now(),
        analyticsPayload: analytics,
      });
    },

    async userDetail(userId: string): Promise<TumbuhUserDetail> {
      if (!UUID_REGEX.test(userId)) {
        throw new UpstreamError('bad_request', 'ID user tidak valid');
      }
      const token = config.supabaseToken.trim();
      if (!token) {
        throw new UpstreamError('unconfigured', 'Token Supabase belum diisi');
      }

      const headers = { authorization: `Bearer ${token}` };
      const projectRef = await resolveProjectRef(headers);
      const queryUrl = `https://api.supabase.com/v1/projects/${encodeURIComponent(projectRef)}/database/query`;

      const raw = await fetchJson(queryUrl, {
        method: 'POST',
        headers,
        body: { query: buildUserDetailSql(userId) },
        schema: userDetailSchema,
        timeoutMs: 12_000,
      });

      const row = raw[0];
      return {
        userId,
        activeStudents: row?.active_students ?? 0,
        archivedStudents: row?.archived_students ?? 0,
        totalPhotos: row?.total_photos ?? 0,
        totalJournals: row?.total_journals ?? 0,
        totalSessionFee: row?.total_session_fee ?? 0,
        services: row?.services ?? [],
        teachers: row?.teachers ?? [],
        recentReports: (row?.recent_reports ?? []).map((rep) => ({
          id: rep.id,
          reportDate: rep.report_date?.trim() ?? '',
          topic: rep.topic?.trim() ?? '',
          serviceName: rep.service_name?.trim() ?? '',
          serviceFormat: rep.service_format?.trim() || 'indicator',
          attendance: rep.attendance?.trim() ?? '',
          teacherName: rep.teacher_name?.trim() ?? '',
          sessionFee: rep.session_fee ?? null,
          photoCount: rep.photo_count,
          photos: (rep.photos ?? [])
            .filter((p) => Boolean(p.storage_path?.trim()))
            .map((p) => ({
              id: p.id,
              storagePath: p.storage_path.trim(),
              caption: p.caption?.trim() ?? '',
            })),
          createdAt: parsePgTimestamp(rep.created_at) ?? rep.created_at,
        })),
        recentPhotos: (row?.recent_photos ?? [])
          .filter((ph) => Boolean(ph.storage_path?.trim()))
          .map((ph) => ({
            id: ph.id,
            reportId: ph.report_id,
            storagePath: ph.storage_path.trim(),
            caption: ph.caption?.trim() ?? '',
            reportTopic: ph.report_topic?.trim() ?? '',
            reportDate: ph.report_date?.trim() ?? '',
            createdAt: parsePgTimestamp(ph.created_at) ?? ph.created_at,
          })),
      };
    },
  };
}
