import { describe, expect, it } from 'vitest';
import { buildPlatformList } from './platforms.js';

describe('buildPlatformList', () => {
  it('menggabungkan Vercel + Supabase, menandai aktif/nonaktif, dan mencocokkan Cloudflare + Domain', () => {
    const list = buildPlatformList({
      vercel: [
        {
          id: 'v1',
          name: 'tumbuh',
          framework: 'vite',
          latestDeployment: { state: 'READY', createdAt: '2026-11-26T00:00:00.000Z' },
          domains: ['tumbuh.hastadewa.my.id', 'tumbuh-ind.vercel.app'],
          dashboardUrl: 'https://vercel.com/dashboard/tumbuh',
          accountId: 'env-default',
          accountLabel: 'Akun Utama',
        },
        {
          id: 'v2',
          name: 'bengkel-solobaru',
          framework: 'nextjs',
          latestDeployment: { state: 'READY', createdAt: '2026-11-25T00:00:00.000Z' },
          domains: ['dev.bengkel-mobil.com'],
          dashboardUrl: 'https://vercel.com/dashboard/bengkel-solobaru',
          accountId: 'hastadewa',
          accountLabel: 'hastadewa',
        },
      ],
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
          id: 's2',
          name: 'Bengkel',
          region: 'ap-southeast-1',
          status: 'INACTIVE',
          createdAt: '2026-11-01T00:00:00.000Z',
          dashboardUrl: 'https://supabase.com/dashboard/project/s2',
          accountId: 'hastadewa',
          accountLabel: 'hastadewa',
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
            type: 'CNAME',
            name: 'tumbuh.hastadewa.my.id',
            content: 'cname.vercel-dns.com',
            proxied: false,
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

    const bengkel = list.find((p) => p.name === 'bengkel-solobaru');
    expect(bengkel?.status).toBe('active');
    expect(bengkel?.statusNote).toBe('DB nonaktif');
    expect(bengkel?.supabase?.id).toBe('s2');

    const scdulo = list.find((p) => p.name === 'scdulo');
    expect(scdulo?.status).toBe('inactive');

    const postflow = list.find((p) => p.name === 'Postflow');
    expect(postflow?.cloudflareRecords).toHaveLength(1);
    expect(postflow?.cloudflareRecords[0]?.name).toBe('api-posflow.hastadewa.my.id');

    // Nonaktif berada di bagian akhir
    expect(list.at(-1)?.name).toBe('scdulo');
  });

  it('menggabungkan Vercel & Supabase yang ditautkan manual tanpa duplikasi', () => {
    const list = buildPlatformList({
      vercel: [
        {
          id: 'v_educare',
          name: 'educare',
          framework: 'nextjs',
          latestDeployment: { state: 'READY', createdAt: '2026-11-26T00:00:00.000Z' },
          domains: ['happyeducare.vercel.app'],
          dashboardUrl: 'https://vercel.com/dashboard/educare',
        },
      ],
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
          domains: [],
          keywords: ['dailycare'],
          status: 'active',
          vercelProjectId: 'v_educare',
          supabaseProjectId: 's_dailycare',
        },
      ],
    });

    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      name: 'Dailycare',
      status: 'active',
      primaryUrl: 'https://happyeducare.vercel.app',
    });
    expect(list[0]?.vercel?.id).toBe('v_educare');
    expect(list[0]?.supabase?.id).toBe('s_dailycare');
  });
});
