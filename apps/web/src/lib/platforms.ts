import type {
  CloudflareInventory,
  CustomPlatformEntry,
  DnsRecordRow,
  DomainRow,
  MonitorStatus,
  ServiceRow,
  SupabaseProjectRow,
  SystemMetrics,
} from '@skydeck/shared';

export interface PlatformItem {
  key: string;
  name: string;
  status: 'active' | 'inactive';
  statusNote: string | null;
  primaryUrl: string | null;
  customId?: string;
  customEntry?: CustomPlatformEntry;
  note?: string;
  supabase: SupabaseProjectRow | null;
  cloudflareRecords: DnsRecordRow[];
  matchedDomains: DomainRow[];
  pm2Services: ServiceRow[];
  monitors: MonitorStatus[];
}

export interface BuildPlatformListInput {
  supabase: SupabaseProjectRow[];
  cloudflare: CloudflareInventory | null;
  domains: DomainRow[];
  monitors: MonitorStatus[];
  system: SystemMetrics | null;
  custom: CustomPlatformEntry[];
}

const GENERIC_TOKENS = new Set(['project', 'app', 'web', 'api', 'server', 'main', 'prod']);

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function firstToken(value: string): string {
  return slugify(value).split('-')[0] ?? '';
}

function extractHostname(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

function matchRelatedData({
  name,
  extraDomains,
  extraKeywords,
  cloudflare,
  domains,
  monitors,
  pm2Services,
}: {
  name: string;
  extraDomains: string[];
  extraKeywords: string[];
  cloudflare: CloudflareInventory | null;
  domains: DomainRow[];
  monitors: MonitorStatus[];
  pm2Services: ServiceRow[];
}) {
  const hostnames = new Set<string>(extraDomains.map((d) => d.toLowerCase()));

  const keywords = new Set<string>(
    extraKeywords.map((k) => k.toLowerCase()).filter((k) => k.length >= 3),
  );
  const nameSlug = slugify(name);
  if (nameSlug.length >= 4 && !GENERIC_TOKENS.has(nameSlug)) {
    keywords.add(nameSlug);
  }
  const head = firstToken(name);
  if (head.length >= 4 && !GENERIC_TOKENS.has(head) && head === nameSlug) {
    keywords.add(head);
  }

  const cfRecords = (cloudflare?.records ?? []).filter((rec) => {
    const recName = rec.name.toLowerCase();
    if (hostnames.has(recName)) return true;
    const subPrefix = recName.endsWith(`.${rec.zoneName.toLowerCase()}`)
      ? recName.slice(0, -(rec.zoneName.length + 1))
      : recName;
    for (const kw of keywords) {
      if (subPrefix === kw || subPrefix.includes(kw)) return true;
    }
    return false;
  });

  const matchedZoneNames = new Set<string>(cfRecords.map((r) => r.zoneName.toLowerCase()));
  const matchedDomains = domains.filter((d) => {
    const domLower = d.domain.toLowerCase();
    if (matchedZoneNames.has(domLower)) return true;
    for (const host of hostnames) {
      if (host === domLower || host.endsWith(`.${domLower}`)) return true;
    }
    return false;
  });

  const matchedMonitors = monitors.filter((m) => {
    const mHost = extractHostname(m.url);
    if (mHost && hostnames.has(mHost)) return true;
    const haystack = `${m.name} ${m.url}`.toLowerCase();
    for (const kw of keywords) {
      if (haystack.includes(kw)) return true;
    }
    return false;
  });

  const matchedPm2 = pm2Services.filter((svc) => {
    const svcName = svc.name.toLowerCase();
    for (const kw of keywords) {
      if (svcName.includes(kw)) return true;
    }
    return false;
  });

  return { cfRecords, matchedDomains, matchedMonitors, matchedPm2 };
}

function deriveStatus(
  s: SupabaseProjectRow | null,
  fallbackStatus: 'active' | 'inactive',
  hasDownMonitor: boolean,
): { status: 'active' | 'inactive'; statusNote: string | null } {
  const dbActive = s ? s.status === 'ACTIVE_HEALTHY' : null;
  const status: 'active' | 'inactive' =
    dbActive !== null ? (dbActive ? 'active' : 'inactive') : fallbackStatus;

  let statusNote: string | null = null;
  if (hasDownMonitor) statusNote = 'Monitor down';
  else if (dbActive === false) statusNote = 'Supabase nonaktif';

  return { status, statusNote };
}

export function buildPlatformList({
  supabase,
  cloudflare,
  domains,
  monitors,
  system,
  custom,
}: BuildPlatformListInput): PlatformItem[] {
  const pm2List = system?.pm2.available ? system.pm2.services : [];
  const usedSupabaseIds = new Set<string>();
  const items: PlatformItem[] = [];

  for (const c of custom) {
    const linkedSupabase = c.supabaseProjectId
      ? (supabase.find((s) => s.id === c.supabaseProjectId) ?? null)
      : null;

    if (linkedSupabase) usedSupabaseIds.add(linkedSupabase.id);

    const hostFromUrl = extractHostname(c.url);
    const extraDomains = [...c.domains, ...(hostFromUrl ? [hostFromUrl] : [])];
    const { cfRecords, matchedDomains, matchedMonitors, matchedPm2 } = matchRelatedData({
      name: c.name,
      extraDomains,
      extraKeywords: c.keywords,
      cloudflare,
      domains,
      monitors,
      pm2Services: pm2List,
    });

    const hasDownMonitor = matchedMonitors.some((m) => !m.ok);
    const { status, statusNote } = deriveStatus(linkedSupabase, c.status, hasDownMonitor);

    const primaryUrl = c.url || (c.domains[0] ? `https://${c.domains[0]}` : null);

    items.push({
      key: `custom:${c.id}`,
      name: c.name,
      status,
      statusNote,
      primaryUrl,
      customId: c.id,
      customEntry: c,
      ...(c.note ? { note: c.note } : {}),
      supabase: linkedSupabase,
      cloudflareRecords: cfRecords,
      matchedDomains,
      pm2Services: matchedPm2,
      monitors: matchedMonitors,
    });
  }

  for (const s of supabase) {
    if (usedSupabaseIds.has(s.id)) continue;

    const { cfRecords, matchedDomains, matchedMonitors, matchedPm2 } = matchRelatedData({
      name: s.name,
      extraDomains: [],
      extraKeywords: [],
      cloudflare,
      domains,
      monitors,
      pm2Services: pm2List,
    });

    const { status, statusNote } = deriveStatus(
      s,
      'inactive',
      matchedMonitors.some((m) => !m.ok),
    );

    items.push({
      key: `supabase:${s.accountId ?? 'default'}:${s.id}`,
      name: s.name,
      status,
      statusNote,
      primaryUrl: null,
      supabase: s,
      cloudflareRecords: cfRecords,
      matchedDomains,
      pm2Services: matchedPm2,
      monitors: matchedMonitors,
    });
  }

  items.sort((a, b) => {
    const aActive = a.status === 'active' ? 1 : 0;
    const bActive = b.status === 'active' ? 1 : 0;
    if (bActive !== aActive) return bActive - aActive;

    const score = (p: PlatformItem) =>
      (p.supabase ? 2 : 0) +
      (p.cloudflareRecords.length > 0 ? 1 : 0) +
      (p.pm2Services.length > 0 || p.monitors.length > 0 ? 1 : 0);
    const diff = score(b) - score(a);
    if (diff !== 0) return diff;
    return a.name.localeCompare(b.name);
  });

  return items;
}
