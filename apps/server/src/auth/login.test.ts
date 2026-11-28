import { describe, expect, it } from 'vitest';
import bcrypt from 'bcryptjs';
import { buildApp } from '../app.js';
import type { Config } from '../env.js';
import type { Providers } from '../providers/index.js';

const PASSWORD = 'rahasia123';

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
  authPasswordHash: await bcrypt.hash(PASSWORD, 4),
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

function makeApp() {
  return buildApp({
    config,
    providers,
    lookup: async () => ({ expiresAt: null, registrar: null, source: 'whois' }),
  });
}

function sessionCookie(setCookie: string | string[] | undefined): string | undefined {
  const header = Array.isArray(setCookie) ? setCookie.join('; ') : setCookie;
  const match = header?.match(/sd_session=([^;]+)/);
  return match?.[1];
}

describe('POST /api/auth/login', () => {
  it('menerima kredensial benar dan memasang cookie HttpOnly', async () => {
    const app = makeApp();
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { username: 'admin', password: PASSWORD },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ ok: true });

    const header = res.headers['set-cookie'];
    const cookie = Array.isArray(header) ? header.join('; ') : String(header);
    expect(cookie).toContain('sd_session=');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Strict');
    expect(cookie).toContain('Max-Age=604800');
    await app.close();
  });

  it('menerima login 1-field passphrase tanpa username', async () => {
    const app = makeApp();
    const ok = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { passphrase: ` ${PASSWORD} ` },
    });
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toEqual({ ok: true });

    const bad = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { passphrase: 'frasa salah' },
    });
    expect(bad.statusCode).toBe(401);
    expect(bad.json()).toEqual({
      ok: false,
      error: { code: 'unauthorized', message: 'Passphrase salah' },
    });
    await app.close();
  });

  it('menolak password salah tanpa cookie', async () => {
    const app = makeApp();
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { username: 'admin', password: 'salah' },
    });

    expect(res.statusCode).toBe(401);
    expect(res.json()).toEqual({
      ok: false,
      error: { code: 'unauthorized', message: 'Username atau password salah' },
    });
    expect(res.headers['set-cookie']).toBeUndefined();
    await app.close();
  });

  it('membalas 429 pada percobaan keenam', async () => {
    const app = makeApp();

    for (let attempt = 1; attempt <= 5; attempt += 1) {
      const res = await app.inject({
        method: 'POST',
        url: '/api/auth/login',
        payload: { username: 'admin', password: 'salah' },
      });
      expect(res.statusCode).toBe(401);
    }

    const sixth = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { username: 'admin', password: PASSWORD },
    });

    expect(sixth.statusCode).toBe(429);
    expect(sixth.json()).toMatchObject({
      ok: false,
      error: { code: 'too_many_attempts' },
    });
    await app.close();
  });
});

describe('GET /api/auth/session', () => {
  it('membalas 401 tanpa cookie', async () => {
    const app = makeApp();
    const res = await app.inject({ method: 'GET', url: '/api/auth/session' });

    expect(res.statusCode).toBe(401);
    await app.close();
  });

  it('mengembalikan username dengan cookie hasil login', async () => {
    const app = makeApp();
    const login = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { username: 'admin', password: PASSWORD },
    });
    const cookie = sessionCookie(login.headers['set-cookie']);

    const res = await app.inject({
      method: 'GET',
      url: '/api/auth/session',
      headers: { cookie: `sd_session=${cookie}` },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ ok: true, data: { username: 'admin' } });
    await app.close();
  });
});

describe('POST /api/auth/logout', () => {
  it('mengosongkan cookie sesi', async () => {
    const app = makeApp();
    const login = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { username: 'admin', password: PASSWORD },
    });
    const cookie = sessionCookie(login.headers['set-cookie']);

    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/logout',
      headers: { cookie: `sd_session=${cookie}` },
    });

    expect(res.statusCode).toBe(200);
    const header = res.headers['set-cookie'];
    const value = Array.isArray(header) ? header.join('; ') : String(header);
    expect(value).toContain('sd_session=');
    expect(value).toContain('Max-Age=0');
    await app.close();
  });
});

describe('gerbang API', () => {
  it('membiarkan /api/health terbuka', async () => {
    const app = makeApp();
    const res = await app.inject({ method: 'GET', url: '/api/health' });

    expect(res.statusCode).toBe(200);
    await app.close();
  });

  it('menolak /api/vercel tanpa sesi', async () => {
    const app = makeApp();
    const res = await app.inject({ method: 'GET', url: '/api/vercel' });

    expect(res.statusCode).toBe(401);
    expect(res.json()).toMatchObject({ ok: false, error: { code: 'unauthorized' } });
    await app.close();
  });
});
