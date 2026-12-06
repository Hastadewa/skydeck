import { describe, expect, it } from 'vitest';
import type { DomainRow, SupabaseProjectRow } from '@skydeck/shared';
import { attentionItems, summarize } from './aggregate.js';

const supabase: SupabaseProjectRow[] = [
  {
    id: 'abc',
    name: 'produksi',
    region: 'ap-southeast-1',
    status: 'ACTIVE_HEALTHY',
    createdAt: '2026-01-02T00:00:00.000Z',
    dashboardUrl: 'https://supabase.com/dashboard/project/abc',
  },
  {
    id: 'def',
    name: 'arsip',
    region: 'ap-southeast-1',
    status: 'INACTIVE',
    createdAt: '2026-01-01T00:00:00.000Z',
    dashboardUrl: 'https://supabase.com/dashboard/project/def',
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

const input = { supabase, domains, errors: [] };

describe('summarize', () => {
  it('menghitung total project, sehat, dan bucket domain', () => {
    const summary = summarize(input);

    expect(summary.totalProjects).toBe(2);
    expect(summary.healthy).toBe(1);
    expect(summary.expiringSoon).toBe(1);
    expect(summary.domainBuckets).toEqual({ under30: 1, mid: 1, far: 1, unknown: 1 });
    expect(summary.platformErrors).toBe(0);
  });

  it('menghitung platform error dari daftar errors', () => {
    const summary = summarize({ ...input, errors: ['Cloudflare gagal', 'Domain gagal'] });

    expect(summary.platformErrors).toBe(2);
  });
});

describe('attentionItems', () => {
  it('mengutamakan domain yang akan kedaluwarsa di bawah 30 hari', () => {
    const items = attentionItems(input);

    expect(items[0]?.tone).toBe('danger');
    expect(items[0]?.label).toBe('segera.id');
  });

  it('maksimal lima item', () => {
    const manyDomains = Array.from({ length: 9 }, (_, index) => domain(`k-${index}.id`, 3));
    const items = attentionItems({ ...input, domains: manyDomains });

    expect(items).toHaveLength(5);
  });

  it('menyertakan platform error sebagai item peringatan', () => {
    const items = attentionItems({ ...input, errors: ['Token Supabase ditolak'] });

    expect(items.at(-1)).toMatchObject({
      label: 'Supabase',
      detail: 'Token Supabase ditolak',
      tone: 'warn',
      href: null,
    });
  });

  it('menyertakan peringatan kuota jika pemakaian mencapai atau melebihi 90%', () => {
    const usage = {
      providers: [
        {
          provider: 'supabase' as const,
          plan: 'Free',
          available: true,
          error: null,
          periodLabel: '24 jam terakhir',
          metrics: [
            { key: 'disk', label: 'Disk database', used: 95, limit: 100, unit: 'bytes' as const, percent: 95 },
            { key: 'requests', label: 'Request API', used: 50, limit: 100, unit: 'count' as const, percent: 50 },
          ],
          projects: [],
          series: [],
        },
      ],
    };

    const items = attentionItems({ ...input, usage });
    const quotaItem = items.find((item) => item.key === 'quota-supabase-default-disk');
    expect(quotaItem).toMatchObject({
      label: 'Supabase Disk database',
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
