import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from '../app.js';
import { createTtlCache } from '../cache.js';
import { UpstreamError } from '../fetcher.js';
import type { Config } from '../env.js';
import type { Providers } from '../providers/index.js';
import { signSession } from '../auth/session.js';

const tempDirs: string[] = [];

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) await rm(dir, { recursive: true, force: true });
  }
});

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
  usageCacheTtlMs: 1_800_000,
  usageLimitsFile: './usage-limits.json',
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

  it('mendukung tambah, edit tanggal exp, dan hapus domain tanpa token Cloudflare', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'skydeck-domains-'));
    tempDirs.push(dir);
    const localConfig: Config = {
      ...config,
      cloudflareToken: '',
      domainsFile: join(dir, 'domains.json'),
    };

    const app = buildApp({
      config: localConfig,
      providers: {
        ...providers,
        cloudflare: async () => {
          throw new UpstreamError('unauthorized', 'Token Cloudflare belum diisi');
        },
      },
      lookup: async () => ({ expiresAt: null, registrar: null, source: 'whois' }),
    });

    const created = await app.inject({
      method: 'POST',
      url: '/api/domains',
      headers,
      payload: {
        domain: 'hastadewa.my.id',
        registrar: 'Rumahweb',
        expiresAt: '2027-01-15',
        note: 'Domain utama',
      },
    });
    expect(created.statusCode).toBe(201);

    const list1 = await app.inject({ method: 'GET', url: '/api/domains', headers });
    expect(list1.statusCode).toBe(200);
    expect(list1.json().data).toHaveLength(1);
    expect(list1.json().data[0]).toMatchObject({
      domain: 'hastadewa.my.id',
      registrar: 'Rumahweb',
      source: 'manual',
      note: 'Domain utama',
    });

    const updated = await app.inject({
      method: 'PUT',
      url: '/api/domains/hastadewa.my.id',
      headers,
      payload: {
        domain: 'hastadewa.my.id',
        registrar: 'Rumahweb',
        expiresAt: '2028-01-15',
        note: 'Sudah diperpanjang',
      },
    });
    expect(updated.statusCode).toBe(200);

    const list2 = await app.inject({ method: 'GET', url: '/api/domains', headers });
    expect(list2.json().data[0].note).toBe('Sudah diperpanjang');

    const deleted = await app.inject({
      method: 'DELETE',
      url: '/api/domains/hastadewa.my.id',
      headers,
    });
    expect(deleted.statusCode).toBe(200);

    const list3 = await app.inject({ method: 'GET', url: '/api/domains', headers });
    expect(list3.json().data).toHaveLength(0);

    await app.close();
  });

  it('mengecek kesehatan domain dan meng-cache hasilnya per host', async () => {
    let calls = 0;
    const app = buildApp({
      config,
      providers,
      healthChecker: async (host) => {
        calls += 1;
        return {
          host,
          state: host === 'farmasyn.com' ? 'inactive_dns' : 'active',
          statusCode: host === 'farmasyn.com' ? null : 200,
          latencyMs: host === 'farmasyn.com' ? null : 40,
          message: host === 'farmasyn.com' ? 'Domain sudah tidak aktif (DNS tidak ditemukan)' : 'Domain aktif',
          checkedAt: '2026-11-27T02:00:00.000Z',
        };
      },
    });

    const r1 = await app.inject({
      method: 'POST',
      url: '/api/domains/health',
      headers,
      payload: { hosts: ['farmasyn.com', 'tumbuh.hastadewa.my.id'] },
    });
    expect(r1.statusCode).toBe(200);
    expect(r1.json().data).toHaveLength(2);
    expect(r1.json().data[0].state).toBe('inactive_dns');
    expect(calls).toBe(2);

    await app.inject({
      method: 'POST',
      url: '/api/domains/health',
      headers,
      payload: { hosts: ['farmasyn.com'] },
    });
    expect(calls).toBe(2);

    await app.inject({
      method: 'POST',
      url: '/api/domains/health',
      headers,
      payload: { hosts: ['farmasyn.com'], force: true },
    });
    expect(calls).toBe(3);

    await app.close();
  });
});
