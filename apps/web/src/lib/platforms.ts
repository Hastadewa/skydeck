import type {
  CloudflareInventory,
  CustomPlatformEntry,
  DnsRecordRow,
  DomainRow,
  MonitorStatus,
  ServiceRow,
  SupabaseProjectRow,
  SystemMetrics,
  VercelProjectRow,
} from '@skydeck/shared';
import { partitionVercelDomains } from './vercel.js';

export interface PlatformItem {
  key: string;
  name: string;
  status: 'active' | 'inactive';
  statusNote: string | null;
  primaryUrl: string | null;
  customId?: string;
  customEntry?: CustomPlatformEntry;
  note?: string;
  vercel: VercelProjectRow | null;
  supabase: SupabaseProjectRow | null;
  cloudflareRecords: DnsRecordRow[];
  matchedDomains: DomainRow[];
  pm2Services: ServiceRow[];
  monitors: MonitorStatus[];
}

export interface BuildPlatformListInput {
  vercel: VercelProjectRow[];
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

function isSupabaseMatch(vercelName: string, supabaseName: string): boolean {
  const vSlug = slugify(vercelName);
  const sSlug = slugify(supabaseName);
  if (!vSlug || !sSlug) return false;
  if (vSlug === sSlug) return true;

  const vFirst = firstToken(vercelName);
  const sFirst = firstToken(supabaseName);
  if (
    vFirst.length >= 4 &&
    sFirst.length >= 4 &&
    !GENERIC_TOKENS.has(vFirst) &&
    vFirst === sFirst &&
    (vSlug === sFirst || sSlug === vFirst)
  ) {
    return true;
  }
  return false;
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
  vercel,
  extraDomains,
  extraKeywords,
  cloudflare,
  domains,
  monitors,
  pm2Services,
}: {
  name: string;
  vercel: VercelProjectRow | null;
  extraDomains: string[];
  extraKeywords: string[];
  cloudflare: CloudflareInventory | null;
  domains: DomainRow[];
  monitors: MonitorStatus[];
  pm2Services: ServiceRow[];
}) {
  const domInfo = vercel ? partitionVercelDomains(vercel.domains) : null;
  const hostnames = new Set<string>([
    ...(domInfo?.custom.map((d) => d.toLowerCase()) ?? []),
    ...extraDomains.map((d) => d.toLowerCase()),
  ]);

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

  return { cfRecords, matchedDomains, matchedMonitors, matchedPm2, domInfo };
}

function deriveStatus(
  v: VercelProjectRow | null,
  s: SupabaseProjectRow | null,
  fallbackStatus: 'active' | 'inactive',
  hasDownMonitor: boolean,
): { status: 'active' | 'inactive'; statusNote: string | null } {
  const webActive = v
    ? v.latestDeployment?.state === 'READY' || v.latestDeployment?.state === 'BUILDING'
    : null;
  const dbActive = s ? s.status === 'ACTIVE_HEALTHY' : null;

  let status: 'active' | 'inactive';
  if (webActive !== null || dbActive !== null) {
    status = webActive === true || dbActive === true ? 'active' : 'inactive';
  } else {
    status = fallbackStatus;
  }

  let statusNote: string | null = null;
  if (hasDownMonitor) statusNote = 'Monitor down';
  else if (webActive === true && dbActive === false) statusNote = 'DB nonaktif';
  else if (v?.latestDeployment?.state === 'ERROR') statusNote = 'Deploy gagal';
  else if (!v && dbActive === false) statusNote = 'Supabase nonaktif';

  return { status, statusNote };
}

export function buildPlatformList({
  vercel,
  supabase,
  cloudflare,
  domains,
  monitors,
  system,
  custom,
}: BuildPlatformListInput): PlatformItem[] {
  const pm2List = system?.pm2.available ? system.pm2.services : [];
  const usedVercelIds = new Set<string>();
  const usedSupabaseIds = new Set<string>();
  const items: PlatformItem[] = [];

  // 1. Proses platform yang ditautkan / dikonfigurasi di platforms.json terlebih dahulu
  for (const c of custom) {
    const linkedVercel = c.vercelProjectId
      ? (vercel.find((v) => v.id === c.vercelProjectId) ?? null)
      : null;
    const linkedSupabase = c.supabaseProjectId
      ? (supabase.find((s) => s.id === c.supabaseProjectId) ?? null)
      : null;

    if (linkedVercel) usedVercelIds.add(linkedVercel.id);
    if (linkedSupabase) usedSupabaseIds.add(linkedSupabase.id);

    const hostFromUrl = extractHostname(c.url);
    const extraDomains = [...c.domains, ...(hostFromUrl ? [hostFromUrl] : [])];
    const { cfRecords, matchedDomains, matchedMonitors, matchedPm2, domInfo } = matchRelatedData({
      name: c.name,
      vercel: linkedVercel,
      extraDomains,
      extraKeywords: c.keywords,
      cloudflare,
      domains,
      monitors,
      pm2Services: pm2List,
    });

    const hasDownMonitor = matchedMonitors.some((m) => !m.ok);
    const { status, statusNote } = deriveStatus(
      linkedVercel,
      linkedSupabase,
      c.status,
      hasDownMonitor,
    );

    const primaryUrl =
      c.url ||
      (domInfo?.primary ? `https://${domInfo.primary}` : null) ||
      (c.domains[0] ? `https://${c.domains[0]}` : null);

    items.push({
      key: `custom:${c.id}`,
      name: c.name,
      status,
      statusNote,
      primaryUrl,
      customId: c.id,
      customEntry: c,
      ...(c.note ? { note: c.note } : {}),
      vercel: linkedVercel,
      supabase: linkedSupabase,
      cloudflareRecords: cfRecords,
      matchedDomains,
      pm2Services: matchedPm2,
      monitors: matchedMonitors,
    });
  }

  // 2. Proses project Vercel yang belum ditautkan secara manual
  for (const v of vercel) {
    if (usedVercelIds.has(v.id)) continue;

    const supaMatch =
      supabase.find((s) => !usedSupabaseIds.has(s.id) && isSupabaseMatch(v.name, s.name)) ?? null;
    if (supaMatch) usedSupabaseIds.add(supaMatch.id);

    const { cfRecords, matchedDomains, matchedMonitors, matchedPm2, domInfo } = matchRelatedData({
      name: v.name,
      vercel: v,
      extraDomains: [],
      extraKeywords: [],
      cloudflare,
      domains,
      monitors,
      pm2Services: pm2List,
    });

    const { status, statusNote } = deriveStatus(
      v,
      supaMatch,
      'inactive',
      matchedMonitors.some((m) => !m.ok),
    );

    items.push({
      key: `vercel:${v.accountId ?? 'default'}:${v.id}`,
      name: v.name,
      status,
      statusNote,
      primaryUrl: domInfo?.primary ? `https://${domInfo.primary}` : null,
      vercel: v,
      supabase: supaMatch,
      cloudflareRecords: cfRecords,
      matchedDomains,
      pm2Services: matchedPm2,
      monitors: matchedMonitors,
    });
  }

  // 3. Proses project Supabase tersisa
  for (const s of supabase) {
    if (usedSupabaseIds.has(s.id)) continue;

    const { cfRecords, matchedDomains, matchedMonitors, matchedPm2 } = matchRelatedData({
      name: s.name,
      vercel: null,
      extraDomains: [],
      extraKeywords: [],
      cloudflare,
      domains,
      monitors,
      pm2Services: pm2List,
    });

    const { status, statusNote } = deriveStatus(
      null,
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
      vercel: null,
      supabase: s,
      cloudflareRecords: cfRecords,
      matchedDomains,
      pm2Services: matchedPm2,
      monitors: matchedMonitors,
    });
  }

  // Urutkan: Aktif di atas (layanan paling lengkap dulu), lalu Nonaktif
  items.sort((a, b) => {
    const aActive = a.status === 'active' ? 1 : 0;
    const bActive = b.status === 'active' ? 1 : 0;
    if (bActive !== aActive) return bActive - aActive;

    const score = (p: PlatformItem) =>
      (p.vercel ? 2 : 0) +
      (p.supabase ? 2 : 0) +
      (p.cloudflareRecords.length > 0 ? 1 : 0) +
      (p.pm2Services.length > 0 || p.monitors.length > 0 ? 1 : 0);
    const diff = score(b) - score(a);
    if (diff !== 0) return diff;
    return a.name.localeCompare(b.name);
  });

  return items;
}
