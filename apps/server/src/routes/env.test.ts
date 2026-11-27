import { mkdtemp, rm, writeFile } from 'node:fs/promises';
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

describe('/api/env', () => {
  it('menyembunyikan token secara default, mendukung reveal on-demand, menolak AUTH_SECRET, dan menyimpan update', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'skydeck-route-env-'));
    tempDirs.push(dir);
    const envFile = join(dir, '.env');
    await writeFile(envFile, 'SUPABASE_TOKEN=sbp_rahasia_1234\nAUTH_SECRET=super_secret\n', 'utf8');

    const config: Config = {
      port: 3000,
      host: '127.0.0.1',
      vercelToken: 'vcp_awal_9876',
      supabaseToken: 'sbp_rahasia_1234',
      cloudflareToken: '',
      cacheTtlMs: 300_000,
      domainsCacheTtlMs: 43_200_000,
      domainsFile: join(dir, 'domains.json'),
      usageCacheTtlMs: 1_800_000,
      usageLimitsFile: './usage-limits.json',
      accountsFile: join(dir, 'accounts.json'),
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

    const app = buildApp({ config, providers, envFile });

    const overview = await app.inject({ method: 'GET', url: '/api/env', headers });
    expect(overview.statusCode).toBe(200);
    expect(JSON.stringify(overview.json())).not.toContain('sbp_rahasia_1234');

    const revealForbidden = await app.inject({
      method: 'POST',
      url: '/api/env/reveal',
      headers,
      payload: { target: 'env', key: 'AUTH_SECRET' },
    });
    expect(revealForbidden.statusCode).toBe(403);

    const revealOk = await app.inject({
      method: 'POST',
      url: '/api/env/reveal',
      headers,
      payload: { target: 'env', key: 'SUPABASE_TOKEN' },
    });
    expect(revealOk.statusCode).toBe(200);
    expect(revealOk.json().data.value).toBe('sbp_rahasia_1234');

    const updated = await app.inject({
      method: 'PUT',
      url: '/api/env',
      headers,
      payload: { updates: { CLOUDFLARE_TOKEN: 'cf_baru_5555', CACHE_TTL_MS: '600000' } },
    });
    expect(updated.statusCode).toBe(200);
    expect(config.cloudflareToken).toBe('cf_baru_5555');
    expect(config.cacheTtlMs).toBe(600_000);

    await app.close();
  });
});
