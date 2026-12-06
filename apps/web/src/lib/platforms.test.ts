import { describe, expect, it } from 'vitest';
import { buildPlatformList } from './platforms.js';

describe('buildPlatformList', () => {
  it('menggabungkan platform kustom + Supabase, menandai aktif/nonaktif, dan mencocokkan Cloudflare + Domain', () => {
    const list = buildPlatformList({
      supabase: [
        {
          id: 's1',
          name: 'tumbuh',
          region: 'ap-northeast-1',
          status: 'ACTIVE_HEALTHY',
          createdAt: '2026-11-19T00:00:00.000Z',
          dashboardUrl: 'https://supabase.com/dashboard/project/s1',
          accountId: 'env-default',
          accountLabel: 'Akun Utama',
        },
        {
          id: 's3',
          name: 'scdulo',
          region: 'ap-northeast-1',
          status: 'INACTIVE',
          createdAt: '2026-10-01T00:00:00.000Z',
          dashboardUrl: 'https://supabase.com/dashboard/project/s3',
          accountId: 'env-default',
          accountLabel: 'Akun Utama',
        },
      ],
      cloudflare: {
        zones: [{ id: 'z1', name: 'hastadewa.my.id', status: 'active', plan: 'Free' }],
        records: [
          {
            id: 'r1',
            zoneName: 'hastadewa.my.id',
            type: 'AAAA',
            name: 'tumbuh.hastadewa.my.id',
            content: '100::',
            proxied: true,
          },
          {
            id: 'r2',
            zoneName: 'hastadewa.my.id',
            type: 'A',
            name: 'api-posflow.hastadewa.my.id',
            content: '1.2.3.4',
            proxied: true,
          },
        ],
      },
      domains: [
        {
          domain: 'hastadewa.my.id',
          registrar: null,
          expiresAt: '2027-09-14',
          daysLeft: 290,
          source: 'whois',
        },
      ],
      monitors: [],
      system: null,
      custom: [
        {
          id: 'c_tumbuh',
          name: 'tumbuh',
          url: 'https://tumbuh.hastadewa.my.id',
          domains: [],
          keywords: ['tumbuh'],
          status: 'active',
          supabaseProjectId: 's1',
        },
        {
          id: 'c1',
          name: 'Postflow',
          url: 'https://app-postlow.hastadewa.my.id',
          domains: [],
          keywords: ['posflow', 'postflow'],
          status: 'active',
        },
      ],
    });

    const tumbuh = list.find((p) => p.name === 'tumbuh');
    expect(tumbuh).toMatchObject({
      status: 'active',
      statusNote: null,
      primaryUrl: 'https://tumbuh.hastadewa.my.id',
    });
    expect(tumbuh?.supabase?.id).toBe('s1');
    expect(tumbuh?.cloudflareRecords).toHaveLength(1);
    expect(tumbuh?.matchedDomains[0]?.domain).toBe('hastadewa.my.id');

    const scdulo = list.find((p) => p.name === 'scdulo');
    expect(scdulo?.status).toBe('inactive');

    const postflow = list.find((p) => p.name === 'Postflow');
    expect(postflow?.cloudflareRecords).toHaveLength(1);
    expect(postflow?.cloudflareRecords[0]?.name).toBe('api-posflow.hastadewa.my.id');

    expect(list.at(-1)?.name).toBe('scdulo');
  });

  it('menggabungkan platform kustom & Supabase yang ditautkan manual tanpa duplikasi', () => {
    const list = buildPlatformList({
      supabase: [
        {
          id: 's_dailycare',
          name: 'dailycare',
          region: 'ap-southeast-1',
          status: 'ACTIVE_HEALTHY',
          createdAt: '2026-11-01T00:00:00.000Z',
          dashboardUrl: 'https://supabase.com/dashboard/project/s_dailycare',
        },
      ],
      cloudflare: null,
      domains: [],
      monitors: [],
      system: null,
      custom: [
        {
          id: 'c_dailycare',
          name: 'Dailycare',
          url: 'https://daycare.hastadewa.my.id',
          domains: [],
          keywords: ['dailycare'],
          status: 'active',
          supabaseProjectId: 's_dailycare',
        },
      ],
    });

    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      name: 'Dailycare',
      status: 'active',
      primaryUrl: 'https://daycare.hastadewa.my.id',
    });
    expect(list[0]?.supabase?.id).toBe('s_dailycare');
  });
});
