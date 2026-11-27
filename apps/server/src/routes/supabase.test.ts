import { describe, expect, it } from 'vitest';
import type { SupabaseProjectDetail } from '@skydeck/shared';
import { buildApp } from '../app.js';
import type { Config } from '../env.js';
import type { Providers } from '../providers/index.js';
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

const sampleDetail: SupabaseProjectDetail = {
  id: 'ctsqtqytkyflgvpcblri',
  dashboardUrl: 'https://supabase.com/dashboard/project/ctsqtqytkyflgvpcblri',
  services: [{ name: 'db', healthy: true, status: 'ACTIVE_HEALTHY', version: null }],
  disk: { usedBytes: 200, sizeBytes: 1000, percent: 20 },
  database: { sizeBytes: 5000, publicTableCount: 3, tables: [] },
  storage: { bucketCount: 1, totalBytes: 0 },
  auth: { totalUsers: 10, active24h: 2, active7d: 5, lastUsedAt: '2026-11-26T07:00:00.000Z' },
  requests24h: { total: 50, rest: 40, auth: 10, storage: 0, realtime: 0 },
};

describe('/api/supabase/detail/:accountId/:projectId', () => {
  it('menolak request tanpa sesi', async () => {
    const app = buildApp({
      config,
      providers,
      supabaseDetail: { detail: async () => sampleDetail },
    });

    const res = await app.inject({
      method: 'GET',
      url: '/api/supabase/detail/env-default/ctsqtqytkyflgvpcblri',
    });
    expect(res.statusCode).toBe(401);
    await app.close();
  });

  it('menolak projectId tidak valid dengan 400', async () => {
    const app = buildApp({
      config,
      providers,
      supabaseDetail: { detail: async () => sampleDetail },
    });

    const res = await app.inject({
      method: 'GET',
      url: '/api/supabase/detail/env-default/x',
      headers,
    });
    expect(res.statusCode).toBe(400);
    await app.close();
  });

  it('meng-cache detail per project sampai force=1 diminta', async () => {
    let calls = 0;
    const app = buildApp({
      config,
      providers,
      supabaseDetail: {
        detail: async () => {
          calls += 1;
          return sampleDetail;
        },
      },
    });

    const r1 = await app.inject({
      method: 'GET',
      url: '/api/supabase/detail/env-default/ctsqtqytkyflgvpcblri',
      headers,
    });
    expect(r1.statusCode).toBe(200);
    expect(r1.json().data.id).toBe('ctsqtqytkyflgvpcblri');

    await app.inject({
      method: 'GET',
      url: '/api/supabase/detail/env-default/ctsqtqytkyflgvpcblri',
      headers,
    });
    expect(calls).toBe(1);

    await app.inject({
      method: 'GET',
      url: '/api/supabase/detail/env-default/ctsqtqytkyflgvpcblri?force=1',
      headers,
    });
    expect(calls).toBe(2);

    await app.close();
  });
});
