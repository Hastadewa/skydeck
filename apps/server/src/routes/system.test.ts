import { describe, expect, it } from 'vitest';
import type { SystemMetrics } from '@skydeck/shared';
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

const fixture: SystemMetrics = {
  sampledAt: '2026-11-18T10:00:00.000Z',
  hostname: 'vps',
  platform: 'linux',
  uptimeSeconds: 3600,
  cpu: { usagePercent: null, cores: 2, load: [0.1, 0.2, 0.3] },
  memory: { totalBytes: 1000, usedBytes: 400 },
  disk: { path: '/srv', totalBytes: 2000, usedBytes: 500 },
  pm2: { available: false, services: [], error: 'PM2 tidak terdeteksi' },
};

function appWith(sample: () => Promise<SystemMetrics>) {
  return buildApp({ config, providers, system: { sample } });
}

describe('/api/system', () => {
  it('menolak request tanpa sesi', async () => {
    const app = appWith(async () => fixture);
    const res = await app.inject({ method: 'GET', url: '/api/system' });

    expect(res.statusCode).toBe(401);
    await app.close();
  });

  it('mengembalikan snapshot dengan no-store', async () => {
    const app = appWith(async () => fixture);
    const res = await app.inject({ method: 'GET', url: '/api/system', headers });
    const body = res.json();

    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(body).toEqual({ ok: true, data: fixture, fetchedAt: body.fetchedAt });
    expect(Number.isNaN(Date.parse(body.fetchedAt))).toBe(false);
    await app.close();
  });

  it('membalas 500 saat sampler melempar error', async () => {
    const app = appWith(async () => {
      throw new Error('boom');
    });
    const res = await app.inject({ method: 'GET', url: '/api/system', headers });

    expect(res.statusCode).toBe(500);
    expect(res.json()).toEqual({
      ok: false,
      error: { code: 'internal', message: 'Terjadi kesalahan' },
    });
    await app.close();
  });
});
