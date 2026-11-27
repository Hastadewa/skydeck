import { describe, expect, it } from 'vitest';
import type { StorageOverview } from '@skydeck/shared';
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

const sample: StorageOverview = {
  summary: { totalBuckets: 1, totalObjects: 5, totalBytes: 1024 },
  sources: [{ source: 'supabase_storage', label: 'Supabase Storage', available: true, error: null, bucketCount: 1 }],
  buckets: [],
};

describe('/api/storage', () => {
  it('menolak request tanpa sesi dan meng-cache overview sampai force=1', async () => {
    let calls = 0;
    const app = buildApp({
      config,
      providers,
      storage: {
        overview: async () => {
          calls += 1;
          return sample;
        },
        addBucket: async () => ({ id: 'b1', label: 'R2', bucket: 'tumbuh' }),
        removeBucket: async () => true,
      },
    });

    expect((await app.inject({ method: 'GET', url: '/api/storage' })).statusCode).toBe(401);

    const r1 = await app.inject({ method: 'GET', url: '/api/storage', headers });
    expect(r1.statusCode).toBe(200);
    expect(r1.json().data.summary.totalObjects).toBe(5);

    await app.inject({ method: 'GET', url: '/api/storage', headers });
    expect(calls).toBe(1);

    await app.inject({ method: 'GET', url: '/api/storage?force=1', headers });
    expect(calls).toBe(2);

    const added = await app.inject({
      method: 'POST',
      url: '/api/storage/buckets',
      headers,
      payload: {
        label: 'R2 Tumbuh',
        kind: 'r2',
        accountId: 'acc123',
        bucket: 'tumbuh',
        accessKeyId: 'AKIA1234',
        secretAccessKey: 'SECRET1234',
      },
    });
    expect(added.statusCode).toBe(201);

    await app.close();
  });
});
