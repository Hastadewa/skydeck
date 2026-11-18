import { describe, expect, it } from 'vitest';
import { buildApp } from '../app.js';
import { createTtlCache } from '../cache.js';
import { UpstreamError } from '../fetcher.js';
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
  domainsFile: './file-yang-tidak-ada.json',
  authUsername: 'admin',
  authPasswordHash: 'hash',
  authSecret: 'x'.repeat(32),
  authSessionDays: 7,
};

const providers: Providers = {
  vercel: async () => [],
  supabase: async () => [],
  cloudflare: async () => ({
    zones: [{ id: 'z1', name: 'toko.id', status: 'active', plan: 'Free' }],
    records: [],
  }),
  domains: async () => [],
};

const headers = {
  cookie: `sd_session=${signSession(
    { sub: 'admin', exp: Math.floor(Date.now() / 1000) + 60 },
    config.authSecret,
  )}`,
};

describe('GET /api/domains', () => {
  it('memasukkan zone Cloudflare walau domains.json tidak ada', async () => {
    const app = buildApp({
      config,
      providers,
      lookup: async () => ({ expiresAt: null, registrar: null, source: 'whois' }),
    });

    const res = await app.inject({ method: 'GET', url: '/api/domains', headers });
    const body = res.json();

    expect(res.statusCode).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.data).toHaveLength(1);
    expect(body.data[0].domain).toBe('toko.id');
    await app.close();
  });

  it('meneruskan kegagalan Cloudflare sebagai error section, bukan daftar kosong', async () => {
    const app = buildApp({
      config,
      providers: {
        ...providers,
        cloudflare: async () => {
          throw new UpstreamError('unauthorized', 'Token Cloudflare ditolak');
        },
      },
      lookup: async () => ({ expiresAt: null, registrar: null, source: 'whois' }),
    });

    const res = await app.inject({ method: 'GET', url: '/api/domains', headers });

    expect(res.statusCode).toBe(502);
    expect(res.json()).toMatchObject({
      ok: false,
      error: { code: 'unauthorized', message: 'Token Cloudflare ditolak' },
    });
    await app.close();
  });

  it('meng-cache daftar domain selama 12 jam, bukan 5 menit', async () => {
    let now = 0;
    let zoneName = 'awal.id';
    const cache = createTtlCache(() => now);

    const app = buildApp({
      config,
      cache,
      providers: {
        ...providers,
        cloudflare: async () => ({
          zones: [{ id: 'z1', name: zoneName, status: 'active', plan: 'Free' }],
          records: [],
        }),
      },
      lookup: async () => ({ expiresAt: null, registrar: null, source: 'whois' }),
    });

    const first = await app.inject({ method: 'GET', url: '/api/domains', headers });
    expect(first.json().data[0].domain).toBe('awal.id');

    zoneName = 'baru.id';
    now = 6 * 60 * 1000;
    const second = await app.inject({ method: 'GET', url: '/api/domains', headers });
    expect(second.json().data[0].domain).toBe('awal.id');

    now = 12 * 60 * 60 * 1000 + 1;
    const third = await app.inject({ method: 'GET', url: '/api/domains', headers });
    expect(third.json().data[0].domain).toBe('baru.id');

    await app.close();
  });
});
