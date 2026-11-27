import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from './app.js';
import type { Config } from './env.js';
import type { Providers } from './providers/index.js';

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
  cloudflare: async () => ({ zones: [], records: [] }),
  domains: async () => [],
};

let webDist = '';

beforeAll(async () => {
  webDist = await mkdtemp(join(tmpdir(), 'skydeck-web-'));
  await writeFile(join(webDist, 'index.html'), '<!doctype html><title>Skydeck</title>', 'utf8');
  await writeFile(join(webDist, 'app.js'), 'console.log("skydeck")', 'utf8');
});

afterAll(async () => {
  await rm(webDist, { recursive: true, force: true });
});

describe('penyajian SPA', () => {
  it('menyajikan index.html untuk path non-API', async () => {
    const app = buildApp({ config, providers, webDist });
    const res = await app.inject({ method: 'GET', url: '/dashboard' });

    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.body).toContain('Skydeck');
    await app.close();
  });

  it('menyajikan aset statis', async () => {
    const app = buildApp({ config, providers, webDist });
    const res = await app.inject({ method: 'GET', url: '/app.js' });

    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('skydeck');
    await app.close();
  });

  it('tetap membalas 401 untuk API tanpa sesi', async () => {
    const app = buildApp({ config, providers, webDist });
    const res = await app.inject({ method: 'GET', url: '/api/vercel' });

    expect(res.statusCode).toBe(401);
    await app.close();
  });

  it('menolak API tak dikenal tanpa sesi', async () => {
    const app = buildApp({ config, providers, webDist });
    const res = await app.inject({ method: 'GET', url: '/api/tidak-ada' });

    expect(res.statusCode).toBe(401);
    await app.close();
  });

  it('membalas 404 JSON untuk endpoint API yang tidak ada saat sudah masuk', async () => {
    const app = buildApp({ config, providers, webDist });
    const { signSession } = await import('./auth/session.js');
    const cookie = signSession(
      { sub: 'admin', exp: Math.floor(Date.now() / 1000) + 60 },
      config.authSecret,
    );
    const res = await app.inject({
      method: 'GET',
      url: '/api/tidak-ada',
      headers: { cookie: `sd_session=${cookie}` },
    });

    expect(res.statusCode).toBe(404);
    expect(res.json()).toMatchObject({ ok: false, error: { code: 'not_found' } });
    await app.close();
  });
});
