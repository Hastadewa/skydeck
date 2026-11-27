import { describe, expect, it } from 'vitest';
import { buildApp } from '../app.js';
import { createTtlCache } from '../cache.js';
import { signSession } from '../auth/session.js';
import type { Config } from '../env.js';
import { createProviders } from './index.js';

const config: Config = {
  port: 3000,
  host: '127.0.0.1',
  vercelToken: '',
  supabaseToken: 's',
  cloudflareToken: 'c',
  cacheTtlMs: 300_000,
  domainsCacheTtlMs: 43_200_000,
  domainsFile: './file-yang-tidak-ada.json',
  accountsFile: './accounts-yang-tidak-ada.json',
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

describe('token platform kosong', () => {
  it('menggagalkan hanya section Vercel dengan pesan yang jelas', async () => {
    const app = buildApp({
      config,
      providers: createProviders(config, createTtlCache()),
    });

    const res = await app.inject({ method: 'GET', url: '/api/vercel', headers });

    expect(res.statusCode).toBe(502);
    expect(res.json()).toEqual({
      ok: false,
      error: { code: 'unauthorized', message: 'Token Vercel belum diisi' },
    });
    await app.close();
  });
});
