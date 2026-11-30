import { describe, expect, it } from 'vitest';
import { createWorkerApp } from './app.js';
import { hashEdgePassphrase } from './auth.js';
import type { WorkerBindings } from './config.js';
import { createMemoryStateStore } from './state.js';

const PASSPHRASE = 'langit cerah menara kontrol jaya';

async function makeTestEnv(): Promise<WorkerBindings> {
  return {
    AUTH_USERNAME: 'owner',
    AUTH_PASSWORD_HASH: await hashEdgePassphrase(PASSPHRASE, 10_000),
    AUTH_SECRET: 's'.repeat(32),
    AUTH_SESSION_DAYS: '7',
    SUPABASE_TOKEN: 'sbp_1234567890abcd',
    VERCEL_TOKEN: 'vcp_1234567890wxyz',
    CLOUDFLARE_TOKEN: 'cf_1234567890efgh',
  };
}

describe('Control Tower Cloudflare Worker', () => {
  it('membuka /api/health, menolak tanpa sesi, dan menerima login 1-field passphrase', async () => {
    const env = await makeTestEnv();
    const state = createMemoryStateStore();
    const app = createWorkerApp({ state });

    const health = await app.request('/api/health', {}, env);
    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({ ok: true });

    const unauth = await app.request('/api/system', {}, env);
    expect(unauth.status).toBe(401);

    const bad = await app.request(
      '/api/auth/login',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ passphrase: 'salah' }),
      },
      env,
    );
    expect(bad.status).toBe(401);

    const ok = await app.request(
      '/api/auth/login',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ passphrase: PASSPHRASE }),
      },
      env,
    );
    expect(ok.status).toBe(200);
    const cookie = ok.headers.get('set-cookie')?.match(/sd_session=([^;]+)/)?.[1];
    expect(cookie).toBeTruthy();

    const sys = await app.request(
      '/api/system',
      { headers: { cookie: `sd_session=${cookie}` } },
      env,
    );
    expect(sys.status).toBe(200);
    const sysBody = (await sys.json()) as { ok: boolean; data: { platform: string } };
    expect(sysBody.data.platform).toBe('Cloudflare Edge');
  });

  it('menyimpan state custom platforms, monitors, dan overrides ke R2 StateStore', async () => {
    const env = await makeTestEnv();
    const state = createMemoryStateStore();
    const app = createWorkerApp({ state });

    const login = await app.request(
      '/api/auth/login',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ passphrase: PASSPHRASE }),
      },
      env,
    );
    const cookie = login.headers.get('set-cookie')?.match(/sd_session=([^;]+)/)?.[1];
    const authHeaders = { cookie: `sd_session=${cookie}`, 'content-type': 'application/json' };

    const created = await app.request(
      '/api/platforms/custom',
      {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ name: 'Dailycare', url: 'https://dailycare.id', status: 'active' }),
      },
      env,
    );
    expect(created.status).toBe(201);

    const list = await app.request('/api/platforms/custom', { headers: authHeaders }, env);
    const listBody = (await list.json()) as { data: Array<{ name: string }> };
    expect(listBody.data.map((p) => p.name)).toEqual(['Dailycare']);

    const envPut = await app.request(
      '/api/env',
      {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({ updates: { R2_BUCKET: '*', CACHE_TTL_MS: '600000' } }),
      },
      env,
    );
    expect(envPut.status).toBe(200);

    const envGet = await app.request('/api/env', { headers: authHeaders }, env);
    const envBody = (await envGet.json()) as {
      data: { entries: Array<{ key: string; value: string }> };
    };
    expect(envBody.data.entries.find((e) => e.key === 'R2_BUCKET')?.value).toBe('*');
    expect(envBody.data.entries.find((e) => e.key === 'CACHE_TTL_MS')?.value).toBe('600000');

    const uid = '4494788a-23b7-43e7-8ae2-c412196c6f63';
    const crmBad = await app.request(
      '/api/platforms/tumbuh/crm/invalid-id',
      {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({ status: 'to_contact', note: 'tes' }),
      },
      env,
    );
    expect(crmBad.status).toBe(400);

    const crmPut = await app.request(
      `/api/platforms/tumbuh/crm/${uid}`,
      {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({ status: 'contacted', note: 'Sudah WA pagi ini' }),
      },
      env,
    );
    expect(crmPut.status).toBe(200);

    const crmGet = await app.request('/api/platforms/tumbuh/crm', { headers: authHeaders }, env);
    expect(crmGet.status).toBe(200);
    const crmBody = (await crmGet.json()) as {
      data: Record<string, { status: string; note: string }>;
    };
    expect(crmBody.data[uid]).toMatchObject({
      status: 'contacted',
      note: 'Sudah WA pagi ini',
    });

    const crmReset = await app.request(
      `/api/platforms/tumbuh/crm/${uid}`,
      {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({ status: 'none', note: '' }),
      },
      env,
    );
    expect(crmReset.status).toBe(200);

    const crmAfter = await app.request('/api/platforms/tumbuh/crm', { headers: authHeaders }, env);
    expect(((await crmAfter.json()) as { data: Record<string, unknown> }).data).toEqual({});
  });
});
