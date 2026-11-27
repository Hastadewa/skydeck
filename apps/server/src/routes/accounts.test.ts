import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from '../app.js';
import type { Config } from '../env.js';
import type { Providers } from '../providers/index.js';
import { signSession } from '../auth/session.js';

const tempDirs: string[] = [];

async function makeConfig(): Promise<Config> {
  const dir = await mkdtemp(join(tmpdir(), 'skydeck-route-acc-'));
  tempDirs.push(dir);
  return {
    port: 3000,
    host: '127.0.0.1',
    vercelToken: 'vcp_envtoken1234',
    supabaseToken: 'sbp_envtoken1234',
    cloudflareToken: 'c',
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
}

const providers: Providers = {
  vercel: async () => [],
  supabase: async () => [],
  cloudflare: async () => ({ zones: [], records: [] }),
  domains: async () => [],
};

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) await rm(dir, { recursive: true, force: true });
  }
});

describe('/api/accounts', () => {
  it('mengelola tambah, list (token tersamar), dan hapus akun', async () => {
    const config = await makeConfig();
    const headers = {
      cookie: `sd_session=${signSession(
        { sub: 'admin', exp: Math.floor(Date.now() / 1000) + 60 },
        config.authSecret,
      )}`,
    };
    const app = buildApp({ config, providers });

    const created = await app.inject({
      method: 'POST',
      url: '/api/accounts',
      headers,
      payload: { provider: 'supabase', label: 'Proyek Klien', token: 'sbp_rahasia_9988' },
    });
    expect(created.statusCode).toBe(201);
    const id = created.json().data.id as string;
    expect(created.json().data.tokenHint).toBe('sbp_••••9988');
    expect(JSON.stringify(created.json())).not.toContain('sbp_rahasia_9988');

    const listed = await app.inject({ method: 'GET', url: '/api/accounts', headers });
    expect(listed.statusCode).toBe(200);
    expect(listed.json().data.some((a: { id: string }) => a.id === id)).toBe(true);

    const delEnv = await app.inject({
      method: 'DELETE',
      url: '/api/accounts/supabase/env-default',
      headers,
    });
    expect(delEnv.statusCode).toBe(400);

    const delOk = await app.inject({
      method: 'DELETE',
      url: `/api/accounts/supabase/${id}`,
      headers,
    });
    expect(delOk.statusCode).toBe(200);

    await app.close();
  });
});
