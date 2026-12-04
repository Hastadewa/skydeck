import type {
  ThreadsKeywordIntent,
  ThreadsLead,
  ThreadsLeadAngle,
  ThreadsLeadsState,
  ThreadsLeadStatus,
} from '@skydeck/shared';

export const TUMBUH_PUBLIC_URL = 'https://tumbuh.hastadewa.my.id';

export const LEAD_STATUS_META: Record<
  ThreadsLeadStatus,
  { label: string; tone: string }
> = {
  new: { label: 'Baru', tone: 'bg-sky-500/12 text-sky-700 dark:text-sky-300' },
  replied: { label: 'Sudah Reply', tone: 'bg-amber-500/15 text-amber-700 dark:text-amber-300' },
  dm_sent: { label: 'Sudah DM', tone: 'bg-violet-500/15 text-violet-700 dark:text-violet-300' },
  interested: { label: 'Tertarik', tone: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' },
  converted: { label: 'Daftar Tumbuh', tone: 'bg-emerald-600 text-white' },
  skipped: { label: 'Skip', tone: 'bg-ink/8 text-muted' },
};

export const KEYWORD_INTENT_META: Record<
  ThreadsKeywordIntent,
  { label: string; subtitle: string; badge: string }
> = {
  high_intent: {
    label: 'High Intent (Lagi Cari Alat)',
    subtitle: 'Paling dekat dengan konversi — cek setiap hari',
    badge: 'bg-rose-500/12 text-rose-700 dark:text-rose-300',
  },
  pain_point: {
    label: 'Curhat Administrasi',
    subtitle: 'Guru yang sedang capek bikin laporan atau rekap manual',
    badge: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  },
  audience: {
    label: 'Owner Bimbel & PAUD',
    subtitle: 'Kenalan lebih awal & bangun kepercayaan',
    badge: 'bg-sky-500/12 text-sky-700 dark:text-sky-300',
  },
};

export const ANGLE_LABELS: Record<ThreadsLeadAngle, string> = {
  report_pdf: 'Laporan & PDF',
  invoice_recap: 'Rekap & Invoice',
  new_bimbel: 'Baru Buka Bimbel',
  paud_indicator: 'PAUD & Indikator',
  follow_up: 'Follow-up H+3',
};

export function normalizeThreadsUsername(raw: string): string | null {
  const cleaned = raw.trim().replace(/^@+/, '').toLowerCase();
  if (!/^[a-z0-9._]{1,40}$/.test(cleaned)) return null;
  return cleaned;
}

export function parseThreadsInput(raw: string): {
  username: string;
  profileUrl: string;
  postUrl?: string;
} | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const urlCandidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : /(?:^|www\.)threads\.(?:com|net)\//i.test(trimmed)
      ? `https://${trimmed}`
      : null;

  if (urlCandidate) {
    try {
      const parsed = new URL(urlCandidate);
      const host = parsed.hostname.toLowerCase();
      if (host.endsWith('threads.com') || host.endsWith('threads.net')) {
        const parts = parsed.pathname.split('/').filter(Boolean);
        const handlePart = parts.find((p) => p.startsWith('@')) ?? parts[0];
        const username = normalizeThreadsUsername(handlePart ?? '');
        if (!username) return null;
        const postIdx = parts.findIndex((p) => p.toLowerCase() === 'post');
        const postCode = postIdx >= 0 ? parts[postIdx + 1] : undefined;
        const profileUrl = `https://www.threads.com/@${username}`;
        const postUrl = postCode ? `${profileUrl}/post/${postCode}` : undefined;
        return { username, profileUrl, ...(postUrl ? { postUrl } : {}) };
      }
    } catch {
      return null;
    }
  }

  const username = normalizeThreadsUsername(trimmed);
  if (!username) return null;
  return { username, profileUrl: `https://www.threads.com/@${username}` };
}

export function buildThreadsRecentSearchUrl(query: string): string {
  return `https://www.threads.com/search?q=${encodeURIComponent(query.trim())}&serp_type=recent`;
}

export function buildGoogleThreadsSearchUrl(query: string, range: 'w' | 'd' = 'w'): string {
  const q = `site:threads.com "${query.trim()}"`;
  return `https://www.google.com/search?q=${encodeURIComponent(q)}&tbs=qdr:${range}`;
}

export function renderLeadScript(
  template: string,
  lead: { username: string; displayName?: string; sourceKeyword?: string },
): string {
  const nama = lead.displayName?.trim() || `@${lead.username}`;
  return template
    .replaceAll('{nama}', nama)
    .replaceAll('{username}', `@${lead.username}`)
    .replaceAll('{link}', TUMBUH_PUBLIC_URL)
    .replaceAll('{topik}', lead.sourceKeyword?.trim() || 'les privat');
}

export function findDuplicateLead(
  leads: readonly ThreadsLead[],
  rawInput: string,
): ThreadsLead | undefined {
  const parsed = parseThreadsInput(rawInput);
  if (!parsed) return undefined;
  return leads.find((item) => item.username.toLowerCase() === parsed.username);
}

const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;

export function isLeadFollowUpDue(lead: ThreadsLead, now: Date = new Date()): boolean {
  if (lead.status !== 'replied' && lead.status !== 'dm_sent') return false;
  if (lead.nextFollowUpAt) {
    const dueMs = Date.parse(lead.nextFollowUpAt);
    if (Number.isFinite(dueMs)) return dueMs <= now.getTime();
  }
  const ref = lead.lastContactedAt ?? lead.updatedAt;
  const refMs = Date.parse(ref);
  if (!Number.isFinite(refMs)) return false;
  return now.getTime() - refMs >= THREE_DAYS_MS;
}

export function isCheckedTodayWib(iso?: string, now: Date = new Date()): boolean {
  if (!iso) return false;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  const toKey = (date: Date) =>
    new Date(date.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
  return toKey(d) === toKey(now);
}

export function computeLeadsStats(state: ThreadsLeadsState, now: Date = new Date()) {
  let todayOutreach = 0;
  let followUpDue = 0;
  let interestedAndConverted = 0;
  let converted = 0;

  for (const lead of state.leads) {
    if (lead.lastContactedAt && isCheckedTodayWib(lead.lastContactedAt, now)) {
      todayOutreach += 1;
    }
    if (isLeadFollowUpDue(lead, now)) followUpDue += 1;
    if (lead.status === 'interested' || lead.status === 'converted') {
      interestedAndConverted += 1;
    }
    if (lead.status === 'converted') converted += 1;
  }

  const keywordsCheckedToday = state.keywords.filter((kw) =>
    isCheckedTodayWib(kw.lastCheckedAt, now),
  ).length;

  return {
    totalLeads: state.leads.length,
    todayOutreach,
    dailyTarget: state.dailyTarget,
    followUpDue,
    interestedAndConverted,
    converted,
    keywordsCheckedToday,
    totalKeywords: state.keywords.length,
  };
}

/**
 * Menghasilkan URL Bookmarklet 1-klik untuk Chrome/Edge di laptop.
 * Saat user sedang membuka post Threads lalu klik bookmark ini, Skydeck `/leads`
 * terbuka di tab baru dengan URL post & teks yang sedang diblok otomatis terisi.
 */
export function buildThreadsBookmarkletCode(origin: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  return `javascript:(()=>{const u=location.href;const t=(window.getSelection?String(window.getSelection()):'').trim().slice(0,500);window.open('${cleanOrigin}/leads?capture=1&url='+encodeURIComponent(u)+(t?'&text='+encodeURIComponent(t):''),'_blank');})();`;
}
