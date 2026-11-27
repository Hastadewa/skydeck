import { describe, expect, it } from 'vitest';
import type { TumbuhOverview } from '@skydeck/shared';
import { buildApp } from '../app.js';
import type { Config } from '../env.js';
import type { Providers } from '../providers/index.js';
import type { TumbuhService } from '../providers/tumbuh.js';
import { signSession } from '../auth/session.js';

const config: Config = {
  port: 3000,
  host: '127.0.0.1',
  vercelToken: 'v',
  supabaseToken: 's',
  cloudflareToken: 'c',
  cacheTtlMs: 300_000,
  domainsCacheTtlMs: 43_200_000,
  domainsFile: './domains.json',
  usageCacheTtlMs: 1_800_000,
  usageLimitsFile: './usage-limits.json',
  tumbuhCacheTtlMs: 300_000,
  authUsername: 'admin',
  authPasswordHash: 'hash',
  authSecret: 'x'.repeat(32),
  authSessionDays: 7,
};

const headers = {
  cookie: `sd_session=${signSession(
    { sub: 'admin', exp: Math.floor(Date.now() / 1000) + 60 },
    config.authSecret,
  )}`,
};

const providers: Providers = {
  vercel: async () => [],
  supabase: async () => [],
  cloudflare: async () => ({ zones: [], records: [] }),
  domains: async () => [],
};

const sample: TumbuhOverview = {
  projectRef: 'ctsqtqytkyflgvpcblri',
  dashboardUrl: 'https://supabase.com/dashboard/project/ctsqtqytkyflgvpcblri',
  appUrl: 'https://tumbuh.hastadewa.my.id',
  summary: {
    totalUsers: 2,
    withProfile: 2,
    withReports: 1,
    active24h: 1,
    active7d: 2,
    active30d: 2,
    lastUsedAt: '2026-11-26T07:00:00.000Z',
  },
  users: [
    {
      id: 'u1',
      username: 'rina',
      displayName: 'Rina Kusuma',
      tutoringName: 'Bimbel Pelangi',
      hasProfile: true,
      studentCount: 2,
      reportCount: 4,
      createdAt: '2026-11-19T13:00:00.000Z',
      lastSignInAt: '2026-11-26T06:00:00.000Z',
      lastReportAt: '2026-11-26T07:00:00.000Z',
      lastUsedAt: '2026-11-26T07:00:00.000Z',
    },
  ],
};

function appWith(tumbuh: TumbuhService) {
  return buildApp({ config, providers, tumbuh });
}

describe('/api/platforms/tumbuh', () => {
  it('menolak request tanpa sesi', async () => {
    const app = appWith({ overview: async () => sample });
    const res = await app.inject({ method: 'GET', url: '/api/platforms/tumbuh' });

    expect(res.statusCode).toBe(401);
    await app.close();
  });

  it('mengembalikan ringkasan Tumbuh dengan cache-control no-store', async () => {
    const app = appWith({ overview: async () => sample });
    const res = await app.inject({ method: 'GET', url: '/api/platforms/tumbuh', headers });
    const body = res.json();

    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(body).toEqual({ ok: true, data: sample, fetchedAt: body.fetchedAt });
    await app.close();
  });

  it('memakai cache server sampai force=1 diminta', async () => {
    let calls = 0;
    const app = appWith({
      overview: async () => {
        calls += 1;
        return sample;
      },
    });

    await app.inject({ method: 'GET', url: '/api/platforms/tumbuh', headers });
    await app.inject({ method: 'GET', url: '/api/platforms/tumbuh', headers });
    expect(calls).toBe(1);

    await app.inject({ method: 'GET', url: '/api/platforms/tumbuh?force=1', headers });
    expect(calls).toBe(2);

    await app.close();
  });
});
