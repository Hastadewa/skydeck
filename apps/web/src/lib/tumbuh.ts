import type {
  TumbuhActivityEvent,
  TumbuhCrmMap,
  TumbuhCrmStatus,
  TumbuhUserRow,
} from '@skydeck/shared';

export type ActivityBucket = '24h' | '7d' | '30d' | 'inactive';
export type TumbuhFilter =
  | 'all'
  | '24h'
  | '7d'
  | 'reports'
  | 'logo'
  | 'feedback'
  | 'stuck'
  | 'churn'
  | 'followup';

export interface GroupedActivityEvent {
  id: string;
  kind: TumbuhActivityEvent['kind'];
  username: string;
  tutoringName: string;
  detail: string;
  count: number;
  occurredAt: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const BURST_WINDOW_MS = 30 * 60 * 1000;

export function isDemoUser(user: Pick<TumbuhUserRow, 'username' | 'isDemo'>): boolean {
  return Boolean(user.isDemo || user.username.trim().toLowerCase() === 'rina');
}

export function isChurnRiskUser(
  user: Pick<TumbuhUserRow, 'username' | 'isDemo' | 'reportCount' | 'lastUsedAt'>,
  now: Date = new Date(),
): boolean {
  if (isDemoUser(user)) return false;
  if (user.reportCount < 3) return false;
  if (!user.lastUsedAt) return true;
  const ms = Date.parse(user.lastUsedAt);
  if (!Number.isFinite(ms)) return true;
  return now.getTime() - ms > 7 * DAY_MS;
}

export function crmStatusMeta(status: TumbuhCrmStatus | undefined): {
  label: string;
  className: string;
} | null {
  switch (status) {
    case 'to_contact':
      return {
        label: 'Perlu di-WA',
        className: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30',
      };
    case 'needs_help':
      return {
        label: 'Perlu bantuan',
        className: 'bg-err/12 text-err border border-err/30',
      };
    case 'contacted':
      return {
        label: 'Sudah di-WA',
        className: 'bg-accent-soft text-accent-ink border border-accent/25',
      };
    case 'power_user':
      return {
        label: 'Power User',
        className: 'bg-ok/12 text-ok border border-ok/30',
      };
    default:
      return null;
  }
}

export function isFollowUpCrmStatus(status: TumbuhCrmStatus | undefined): boolean {
  return status === 'to_contact' || status === 'needs_help';
}

export function groupActivityEvents(
  events: TumbuhActivityEvent[],
  windowMs: number = BURST_WINDOW_MS,
): GroupedActivityEvent[] {
  const groups: Array<{
    id: string;
    kind: TumbuhActivityEvent['kind'];
    username: string;
    tutoringName: string;
    details: string[];
    count: number;
    occurredAt: string;
    lastMs: number;
  }> = [];

  for (const ev of events) {
    const ms = Date.parse(ev.occurredAt);
    const prev = groups.at(-1);
    const sameBurst =
      prev !== undefined &&
      prev.kind === ev.kind &&
      prev.username.toLowerCase() === ev.username.toLowerCase() &&
      Number.isFinite(ms) &&
      Number.isFinite(prev.lastMs) &&
      Math.abs(prev.lastMs - ms) <= windowMs;

    if (sameBurst) {
      prev.count += 1;
      prev.lastMs = ms;
      if (ev.detail && !prev.details.includes(ev.detail)) {
        prev.details.push(ev.detail);
      }
      continue;
    }

    groups.push({
      id: ev.id,
      kind: ev.kind,
      username: ev.username,
      tutoringName: ev.tutoringName,
      details: ev.detail ? [ev.detail] : [],
      count: 1,
      occurredAt: ev.occurredAt,
      lastMs: ms,
    });
  }

  return groups.map((g) => {
    let detail = g.details[0] ?? '';
    if (g.count > 1) {
      const shown = g.details.slice(0, 2);
      const remaining = g.count - shown.length;
      detail =
        shown.length > 0
          ? remaining > 0
            ? `${shown.join(', ')} +${remaining} lainnya`
            : shown.join(', ')
          : `${g.count} aktivitas`;
    }
    return {
      id: g.id,
      kind: g.kind,
      username: g.username,
      tutoringName: g.tutoringName,
      detail,
      count: g.count,
      occurredAt: g.occurredAt,
    };
  });
}

export function activityBucket(
  lastUsedAt: string | null,
  now: Date = new Date(),
): ActivityBucket {
  if (!lastUsedAt) return 'inactive';
  const ms = Date.parse(lastUsedAt);
  if (!Number.isFinite(ms)) return 'inactive';

  const age = now.getTime() - ms;
  if (age <= DAY_MS) return '24h';
  if (age <= 7 * DAY_MS) return '7d';
  if (age <= 30 * DAY_MS) return '30d';
  return 'inactive';
}

export function activityMeta(bucket: ActivityBucket): { label: string; className: string } {
  switch (bucket) {
    case '24h':
      return { label: 'Aktif 24j', className: 'bg-ok/10 text-ok' };
    case '7d':
      return { label: 'Aktif 7h', className: 'bg-accent-soft text-accent-ink' };
    case '30d':
      return { label: 'Aktif 30h', className: 'bg-warn/10 text-warn' };
    default:
      return { label: 'Tidak aktif', className: 'bg-track text-muted' };
  }
}

export function formatDateTime(iso: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatShortDay(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return isoDate;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    timeZone: 'UTC',
  }).format(date);
}

export function formatRupiah(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount) || amount <= 0) {
    return '—';
  }
  return `Rp ${new Intl.NumberFormat('id-ID').format(Math.round(amount))}`;
}

export function formatWhatsappUrl(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D+/g, '');
  if (digits.length < 8) return null;
  const normalized = digits.startsWith('0')
    ? `62${digits.slice(1)}`
    : digits.startsWith('8')
      ? `62${digits}`
      : digits;
  return `https://wa.me/${normalized}`;
}

export function formatThreadsUrl(handle: string | null | undefined): string | null {
  if (!handle) return null;
  const cleaned = handle
    .trim()
    .replace(/^https?:\/\/(www\.)?threads\.(net|com)\/@?/i, '')
    .replace(/^@+/, '')
    .replace(/[/?#].*$/, '')
    .trim();
  if (!cleaned) return null;
  return `https://www.threads.com/@${encodeURIComponent(cleaned)}`;
}

export function filterTumbuhUsers(
  users: TumbuhUserRow[],
  filter: TumbuhFilter,
  now: Date = new Date(),
  crmMap: TumbuhCrmMap = {},
): TumbuhUserRow[] {
  if (filter === 'all') return users;
  if (filter === 'reports') return users.filter((user) => user.reportCount > 0);
  if (filter === 'logo') return users.filter((user) => Boolean(user.logoPath));
  if (filter === 'feedback') return users.filter((user) => user.feedbackStatus === 'submitted');
  if (filter === 'stuck') return users.filter((user) => !user.hasProfile || user.studentCount === 0);
  if (filter === 'churn') return users.filter((user) => isChurnRiskUser(user, now));
  if (filter === 'followup') {
    return users.filter((user) => isFollowUpCrmStatus(crmMap[user.id]?.status));
  }
  if (filter === '24h') return users.filter((user) => activityBucket(user.lastUsedAt, now) === '24h');
  return users.filter((user) => {
    const bucket = activityBucket(user.lastUsedAt, now);
    return bucket === '24h' || bucket === '7d';
  });
}
