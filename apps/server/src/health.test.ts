import { describe, expect, it } from 'vitest';
import type { Providers } from './providers/index.js';
import { UpstreamError } from './fetcher.js';
import { buildApp } from './app.js';
import type { Config } from './env.js';
import { signSession } from './auth/session.js';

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

function providers(overrides: Partial<Providers> = {}): Providers {
  return {
    vercel: async () => [],
    supabase: async () => [],
    cloudflare: async () => ({ zones: [], records: [] }),
    domains: async () => [],
    ...overrides,
  };
}

describe('buildApp', () => {
  it('menjawab /api/health', async () => {
    const app = buildApp({ config, providers: providers() });
    const res = await app.inject({ method: 'GET', url: '/api/health' });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ ok: true });
    await app.close();
  });

  it('mengubah UpstreamError menjadi 502 dengan pesan aslinya', async () => {
    const app = buildApp({
      config,
      providers: providers({
        vercel: async () => {
          throw new UpstreamError('unauthorized', 'Token Vercel ditolak', 401);
        },
      }),
    });

    const res = await app.inject({ method: 'GET', url: '/api/vercel', headers });

    expect(res.statusCode).toBe(502);
    expect(res.json()).toEqual({
      ok: false,
      error: { code: 'unauthorized', message: 'Token Vercel ditolak' },
    });
    await app.close();
  });

  it('membalas 504 saat upstream timeout', async () => {
    const app = buildApp({
      config,
      providers: providers({
        vercel: async () => {
          throw new UpstreamError('timeout', 'Upstream tidak merespons dalam 8000 ms');
        },
      }),
    });

    const res = await app.inject({ method: 'GET', url: '/api/vercel', headers });

    expect(res.statusCode).toBe(504);
    expect(res.json()).toMatchObject({ ok: false, error: { code: 'timeout' } });
    await app.close();
  });

  it('membalas 200 dengan envelope ApiResponse saat berhasil', async () => {
    const app = buildApp({ config, providers: providers() });
    const res = await app.inject({ method: 'GET', url: '/api/vercel', headers });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ ok: true, data: [] });
    await app.close();
  });
});
