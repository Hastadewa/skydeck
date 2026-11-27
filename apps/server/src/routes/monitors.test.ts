import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from '../app.js';
import type { Config } from '../env.js';
import type { Providers } from '../providers/index.js';
import { createMonitorService } from '../system/monitors.js';
import { signSession } from '../auth/session.js';

const tempDirs: string[] = [];

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) await rm(dir, { recursive: true, force: true });
  }
});

const providers: Providers = {
  vercel: async () => [],
  supabase: async () => [],
  cloudflare: async () => ({ zones: [], records: [] }),
  domains: async () => [],
};

describe('/api/monitors', () => {
  it('mendukung tambah, cek uptime (dengan cache), dan hapus monitor', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'skydeck-route-mon-'));
    tempDirs.push(dir);
    const config: Config = {
      port: 3000,
      host: '127.0.0.1',
      vercelToken: 'v',
      supabaseToken: 's',
      cloudflareToken: 'c',
      cacheTtlMs: 300_000,
      domainsCacheTtlMs: 43_200_000,
      domainsFile: join(dir, 'domains.json'),
      usageCacheTtlMs: 1_800_000,
      usageLimitsFile: './usage-limits.json',
      monitorsFile: join(dir, 'monitors.json'),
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

    let probeCalls = 0;
    const monitors = createMonitorService(config.monitorsFile!, {
      probe: async () => {
        probeCalls += 1;
        return { ok: true, statusCode: 200, latencyMs: 35, error: null };
      },
    });

    const app = buildApp({ config, providers, monitors });

    const created = await app.inject({
      method: 'POST',
      url: '/api/monitors',
      headers,
      payload: { name: 'Tumbuh Web', url: 'https://tumbuh.hastadewa.my.id' },
    });
    expect(created.statusCode).toBe(201);
    const id = created.json().data.id as string;

    const r1 = await app.inject({ method: 'GET', url: '/api/monitors', headers });
    expect(r1.statusCode).toBe(200);
    expect(r1.json().data).toHaveLength(1);
    expect(r1.json().data[0]).toMatchObject({ ok: true, statusCode: 200, latencyMs: 35 });

    await app.inject({ method: 'GET', url: '/api/monitors', headers });
    expect(probeCalls).toBe(1);

    await app.inject({ method: 'GET', url: '/api/monitors?force=1', headers });
    expect(probeCalls).toBe(2);

    const deleted = await app.inject({ method: 'DELETE', url: `/api/monitors/${id}`, headers });
    expect(deleted.statusCode).toBe(200);

    await app.close();
  });
});
