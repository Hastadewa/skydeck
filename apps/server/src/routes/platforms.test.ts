import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from '../app.js';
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

const providers: Providers = {
  vercel: async () => [],
  supabase: async () => [],
  cloudflare: async () => ({ zones: [], records: [] }),
  domains: async () => [],
};

describe('/api/platforms/custom', () => {
  it('mendukung tambah, list, dan hapus platform kustom', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'skydeck-platforms-'));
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
      platformsFile: join(dir, 'platforms.json'),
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

    const app = buildApp({ config, providers });

    const created = await app.inject({
      method: 'POST',
      url: '/api/platforms/custom',
      headers,
      payload: {
        name: 'Postflow',
        url: 'https://app-postlow.hastadewa.my.id',
        domains: ['app-postlow.hastadewa.my.id'],
        keywords: ['posflow', 'postflow', 'postlow'],
        status: 'active',
        note: 'Hosted di VPS lokal',
      },
    });
    expect(created.statusCode).toBe(201);
    const id = created.json().data.id as string;

    const listed = await app.inject({ method: 'GET', url: '/api/platforms/custom', headers });
    expect(listed.statusCode).toBe(200);
    expect(listed.json().data).toHaveLength(1);
    expect(listed.json().data[0].name).toBe('Postflow');

    const updated = await app.inject({
      method: 'PUT',
      url: `/api/platforms/custom/${id}`,
      headers,
      payload: {
        name: 'Dailycare',
        url: 'https://happyeducare.vercel.app',
        domains: [],
        keywords: ['dailycare'],
        status: 'active',
        vercelProjectId: 'prj_educare',
        supabaseProjectId: 'kjqhntqrzkxrtjsgsneo',
      },
    });
    expect(updated.statusCode).toBe(200);
    expect(updated.json().data).toMatchObject({
      name: 'Dailycare',
      vercelProjectId: 'prj_educare',
      supabaseProjectId: 'kjqhntqrzkxrtjsgsneo',
    });

    const deleted = await app.inject({
      method: 'DELETE',
      url: `/api/platforms/custom/${id}`,
      headers,
    });
    expect(deleted.statusCode).toBe(200);

    await app.close();
  });
});
