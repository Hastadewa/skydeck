import type {
  DomainRow,
  MonitorStatus,
  SupabaseProjectRow,
  UsageReport,
  VercelProjectRow,
} from '@skydeck/shared';

export interface Summary {
  totalProjects: number;
  healthy: number;
  building: number;
  failed: number;
  neverDeployed: number;
  expiringSoon: number;
  domainBuckets: { under30: number; mid: number; far: number; unknown: number };
  platformErrors: number;
}

export interface AttentionItem {
  key: string;
  label: string;
  detail: string;
  tone: 'danger' | 'warn';
  href: string | null;
}

export interface SummaryInput {
  vercel: VercelProjectRow[];
  supabase: SupabaseProjectRow[];
  domains: DomainRow[];
  errors: string[];
  usage?: UsageReport | null;
  monitors?: MonitorStatus[] | null;
}

const IN_PROGRESS = new Set(['BUILDING', 'QUEUED', 'INITIALIZING']);

export function summarize({ vercel, supabase, domains, errors }: SummaryInput): Summary {
  const deployStates = vercel.map((project) => project.latestDeployment?.state ?? null);

  const domainBuckets = { under30: 0, mid: 0, far: 0, unknown: 0 };

  for (const row of domains) {
    if (row.daysLeft === null) domainBuckets.unknown += 1;
    else if (row.daysLeft < 30) domainBuckets.under30 += 1;
    else if (row.daysLeft <= 60) domainBuckets.mid += 1;
    else domainBuckets.far += 1;
  }

  return {
    totalProjects: vercel.length + supabase.length,
    healthy:
      deployStates.filter((state) => state === 'READY').length +
      supabase.filter((project) => project.status === 'ACTIVE_HEALTHY').length,
    building: deployStates.filter((state) => state !== null && IN_PROGRESS.has(state)).length,
    failed: deployStates.filter((state) => state === 'ERROR').length,
    neverDeployed: deployStates.filter((state) => state === null).length,
    expiringSoon: domainBuckets.under30,
    domainBuckets,
    platformErrors: errors.length,
  };
}

const PLATFORMS = ['Vercel', 'Supabase', 'Cloudflare', 'Domain'] as const;

function splitError(error: string): { label: string; detail: string } {
  const lower = error.toLowerCase();
  const platform = PLATFORMS.find((name) => lower.includes(name.toLowerCase()));
  if (!platform) return { label: 'Platform', detail: error };

  if (!lower.startsWith(platform.toLowerCase())) {
    return { label: platform, detail: error };
  }

  const rest = error.slice(platform.length).replace(/^:\s*/, '');
  return { label: platform, detail: rest || error };
}

export function attentionItems(input: SummaryInput): AttentionItem[] {
  const items: AttentionItem[] = [];

  for (const project of input.vercel) {
    if (project.latestDeployment?.state === 'ERROR') {
      items.push({
        key: `deploy-${project.id}`,
        label: project.name,
        detail: 'deploy terakhir gagal',
        tone: 'danger',
        href: project.dashboardUrl,
      });
    }
  }

  const expiring = input.domains
    .filter((row) => row.daysLeft !== null && row.daysLeft < 30)
    .sort((a, b) => (a.daysLeft ?? 0) - (b.daysLeft ?? 0));

  for (const row of expiring) {
    const days = row.daysLeft ?? 0;
    items.push({
      key: `domain-${row.domain}`,
      label: row.domain,
      detail: days < 0 ? `sudah lewat ${Math.abs(days)} hari` : `${days} hari lagi`,
      tone: 'danger',
      href: '/domains',
    });
  }

  if (input.usage?.providers) {
    for (const provider of input.usage.providers) {
      if (!provider.available) continue;
      const baseName = provider.provider === 'vercel' ? 'Vercel' : 'Supabase';
      const provName = provider.accountLabel ? `${baseName} (${provider.accountLabel})` : baseName;
      for (const metric of provider.metrics) {
        if (metric.percent !== null && metric.percent >= 90) {
          items.push({
            key: `quota-${provider.provider}-${provider.accountId ?? 'default'}-${metric.key}`,
            label: `${provName} ${metric.label}`,
            detail: `kuota terpakai ${metric.percent}%`,
            tone: 'danger',
            href: '/kuota',
          });
        }
      }
    }
  }

  if (input.monitors) {
    for (const monitor of input.monitors) {
      if (!monitor.ok) {
        items.push({
          key: `monitor-${monitor.id}`,
          label: monitor.name,
          detail: monitor.error ? `layanan down (${monitor.error})` : 'layanan down',
          tone: 'danger',
          href: '/server',
        });
      }
    }
  }

  for (const error of input.errors) {
    const { label, detail } = splitError(error);
    items.push({
      key: `error-${error}`,
      label,
      detail,
      tone: 'warn',
      href: null,
    });
  }

  return items.slice(0, 5);
}
