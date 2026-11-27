import { describe, expect, it } from 'vitest';
import type { DomainRow, SupabaseProjectRow, VercelProjectRow } from '@skydeck/shared';
import { attentionItems, summarize } from './aggregate.js';

const vercel: VercelProjectRow[] = [
  {
    id: 'prj_1',
    name: 'toko',
    framework: 'nextjs',
    latestDeployment: { state: 'READY', createdAt: '2026-11-01T10:00:00.000Z' },
    domains: ['toko.id'],
    dashboardUrl: 'https://vercel.com/dashboard/toko',
  },
  {
    id: 'prj_2',
    name: 'gagal',
    framework: null,
    latestDeployment: { state: 'ERROR', createdAt: '2026-11-02T10:00:00.000Z' },
    domains: [],
    dashboardUrl: 'https://vercel.com/dashboard/gagal',
  },
];

const supabase: SupabaseProjectRow[] = [
  {
    id: 'abc',
    name: 'produksi',
    region: 'ap-southeast-1',
    status: 'ACTIVE_HEALTHY',
    createdAt: '2026-01-02T00:00:00.000Z',
    dashboardUrl: 'https://supabase.com/dashboard/project/abc',
  },
];

const domain = (name: string, daysLeft: number | null): DomainRow => ({
  domain: name,
  registrar: null,
  expiresAt: null,
  daysLeft,
  source: 'rdap',
});

const domains: DomainRow[] = [
  domain('segera.id', 12),
  domain('sedang.id', 45),
  domain('lama.id', 200),
  domain('tanpa-data.id', null),
];

const input = { vercel, supabase, domains, errors: [] };

describe('summarize', () => {
  it('menghitung total project, sehat, gagal, dan domain', () => {
    const summary = summarize(input);

    expect(summary.totalProjects).toBe(3);
    expect(summary.healthy).toBe(2);
    expect(summary.failed).toBe(1);
    expect(summary.expiringSoon).toBe(1);
    expect(summary.domainBuckets).toEqual({ under30: 1, mid: 1, far: 1, unknown: 1 });
    expect(summary.platformErrors).toBe(0);
  });

  it('menghitung project yang belum pernah deploy', () => {
    const summary = summarize({
      ...input,
      vercel: [
        ...vercel,
        { ...vercel[0]!, id: 'prj_3', name: 'baru', latestDeployment: null },
      ],
    });

    expect(summary.neverDeployed).toBe(1);
  });

  it('menghitung platform error dari daftar errors', () => {
    const summary = summarize({ ...input, errors: ['Cloudflare gagal', 'Domain gagal'] });

    expect(summary.platformErrors).toBe(2);
  });
});

describe('attentionItems', () => {
  it('mengutamakan deploy gagal dan domain di bawah 30 hari', () => {
    const items = attentionItems(input);

    expect(items[0]?.tone).toBe('danger');
    expect(items[0]?.label).toBe('gagal');
    expect(items.some((item) => item.label === 'segera.id')).toBe(true);
  });

  it('maksimal lima item', () => {
    const manyDomains = Array.from({ length: 9 }, (_, index) => domain(`k-${index}.id`, 3));
    const items = attentionItems({ ...input, domains: manyDomains });

    expect(items).toHaveLength(5);
  });

  it('menyertakan platform error sebagai item peringatan', () => {
    const items = attentionItems({ ...input, errors: ['Token Vercel ditolak'] });

    expect(items.at(-1)).toMatchObject({
      label: 'Vercel',
      detail: 'Token Vercel ditolak',
      tone: 'warn',
      href: null,
    });
  });

  it('menyertakan peringatan kuota jika pemakaian mencapai atau melebihi 90%', () => {
    const usage = {
      providers: [
        {
          provider: 'vercel' as const,
          plan: 'Hobby',
          available: true,
          error: null,
          periodLabel: '30 hari terakhir',
          metrics: [
            { key: 'transfer', label: 'Transfer keluar', used: 95, limit: 100, unit: 'bytes' as const, percent: 95 },
            { key: 'requests', label: 'Request CDN', used: 50, limit: 100, unit: 'count' as const, percent: 50 },
          ],
          projects: [],
          series: [],
        },
      ],
    };

    const items = attentionItems({ ...input, usage });
    const quotaItem = items.find((item) => item.key === 'quota-vercel-default-transfer');
    expect(quotaItem).toMatchObject({
      label: 'Vercel Transfer keluar',
      detail: 'kuota terpakai 95%',
      tone: 'danger',
      href: '/kuota',
    });
  });

  it('menyertakan peringatan layanan monitor yang down', () => {
    const items = attentionItems({
      ...input,
      monitors: [
        {
          id: 'm1',
          name: 'Tumbuh Web',
          url: 'https://tumbuh.hastadewa.my.id',
          ok: false,
          statusCode: 503,
          latencyMs: 120,
          error: 'HTTP 503',
          checkedAt: '2026-11-26T10:00:00.000Z',
        },
      ],
    });

    expect(items.find((item) => item.key === 'monitor-m1')).toMatchObject({
      label: 'Tumbuh Web',
      detail: 'layanan down (HTTP 503)',
      tone: 'danger',
      href: '/server',
    });
  });
});
