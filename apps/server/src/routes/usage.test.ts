import { describe, expect, it } from 'vitest';
import type { UsageReport } from '@skydeck/shared';
import { buildApp } from '../app.js';
import type { Config } from '../env.js';
import type { Providers } from '../providers/index.js';
import type { UsageService } from '../usage/index.js';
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
  authUsername: 'admin',
  authPasswordHash: 'hash',
  authSecret: 'x'.repeat(32),
  authSessionDays: 7,
  usageCacheTtlMs: 1_800_000,
  usageLimitsFile: './usage-limits.json',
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

const report: UsageReport = {
  providers: [
    {
      provider: 'vercel',
      plan: null,
      available: true,
      error: null,
      periodLabel: '30 hari terakhir',
      metrics: [
        { key: 'transfer', label: 'Transfer keluar', used: 10, limit: 100, unit: 'bytes', percent: 10 },
      ],
      projects: [],
      series: [],
    },
  ],
};

function appWith(usage: UsageService) {
  return buildApp({ config, providers, usage });
}

describe('/api/usage', () => {
  it('menolak request tanpa sesi', async () => {
    const app = appWith({ report: async () => report });
    const res = await app.inject({ method: 'GET', url: '/api/usage' });

    expect(res.statusCode).toBe(401);
    await app.close();
  });

  it('mengembalikan laporan dengan no-store', async () => {
    const app = appWith({ report: async () => report });
    const res = await app.inject({ method: 'GET', url: '/api/usage', headers });
    const body = res.json();

    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(body).toEqual({ ok: true, data: report, fetchedAt: body.fetchedAt });
    await app.close();
  });

  it('memakai cache sampai force=1 diminta', async () => {
    let calls = 0;
    const app = appWith({
      report: async () => {
        calls += 1;
        return report;
      },
    });

    await app.inject({ method: 'GET', url: '/api/usage', headers });
    await app.inject({ method: 'GET', url: '/api/usage', headers });
    expect(calls).toBe(1);

    await app.inject({ method: 'GET', url: '/api/usage?force=1', headers });
    expect(calls).toBe(2);

    await app.close();
  });
});
