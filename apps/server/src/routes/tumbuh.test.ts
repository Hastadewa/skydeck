import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Fastify from 'fastify';
import { describe, expect, it } from 'vitest';
import type { TumbuhOverview } from '@skydeck/shared';
import { buildApp } from '../app.js';
import { createTtlCache } from '../cache.js';
import type { Config } from '../env.js';
import type { Providers } from '../providers/index.js';
import type { TumbuhService } from '../providers/tumbuh.js';
import { createTumbuhCrmStore } from '../providers/tumbuh-crm.js';
import { signSession } from '../auth/session.js';
import { registerTumbuh } from './tumbuh.js';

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
  tumbuhCacheTtlMs: 300_000,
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

const sample: TumbuhOverview = {
  projectRef: 'ctsqtqytkyflgvpcblri',
  dashboardUrl: 'https://supabase.com/dashboard/project/ctsqtqytkyflgvpcblri',
  appUrl: 'https://tumbuh.hastadewa.my.id',
  summary: {
    totalUsers: 2,
    withProfile: 2,
    withReports: 1,
    active24h: 1,
    active7d: 2,
    active30d: 2,
    lastUsedAt: '2026-11-26T07:00:00.000Z',
  },
  users: [
    {
      id: 'u1',
      username: 'rina',
      displayName: 'Rina Kusuma',
      tutoringName: 'Bimbel Pelangi',
      hasProfile: true,
      studentCount: 2,
      reportCount: 4,
      createdAt: '2026-11-19T13:00:00.000Z',
      lastSignInAt: '2026-11-26T06:00:00.000Z',
      lastReportAt: '2026-11-26T07:00:00.000Z',
      lastUsedAt: '2026-11-26T07:00:00.000Z',
    },
  ],
};

function appWith(tumbuh: TumbuhService) {
  return buildApp({ config, providers, tumbuh });
}

describe('/api/platforms/tumbuh', () => {
  it('menolak request tanpa sesi', async () => {
    const app = appWith({ overview: async () => sample });
    const res = await app.inject({ method: 'GET', url: '/api/platforms/tumbuh' });

    expect(res.statusCode).toBe(401);
    await app.close();
  });

  it('mengembalikan ringkasan Tumbuh dengan cache-control no-store', async () => {
    const app = appWith({ overview: async () => sample });
    const res = await app.inject({ method: 'GET', url: '/api/platforms/tumbuh', headers });
    const body = res.json();

    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(body).toEqual({ ok: true, data: sample, fetchedAt: body.fetchedAt });
    await app.close();
  });

  it('memakai cache server sampai force=1 diminta', async () => {
    let calls = 0;
    const app = appWith({
      overview: async () => {
        calls += 1;
        return sample;
      },
    });

    await app.inject({ method: 'GET', url: '/api/platforms/tumbuh', headers });
    await app.inject({ method: 'GET', url: '/api/platforms/tumbuh', headers });
    expect(calls).toBe(1);

    await app.inject({ method: 'GET', url: '/api/platforms/tumbuh?force=1', headers });
    expect(calls).toBe(2);

    await app.close();
  });

  it('memvalidasi path logo dan menyajikan gambar dari R2 lewat proxy terproteksi', async () => {
    const app = appWith({ overview: async () => sample });

    const unauth = await app.inject({
      method: 'GET',
      url: '/api/platforms/tumbuh/logo?path=logos/bimbel/logo-1234.webp',
    });
    expect(unauth.statusCode).toBe(401);

    const badPath = await app.inject({
      method: 'GET',
      url: '/api/platforms/tumbuh/logo?path=tutors/secret/photo.webp',
      headers,
    });
    expect(badPath.statusCode).toBe(400);

    const noR2 = await app.inject({
      method: 'GET',
      url: '/api/platforms/tumbuh/logo?path=logos/bimbel/logo-1234.webp',
      headers,
    });
    expect(noR2.statusCode).toBe(404);
    await app.close();

    // Uji proxy sukses dengan mock fetchFn
    const directApp = Fastify();
    registerTumbuh(directApp, {
      config: {
        ...config,
        r2AccountId: 'acc123',
        r2AccessKeyId: 'AKIA',
        r2SecretAccessKey: 'SECRET',
      },
      cache: createTtlCache(),
      tumbuh: { overview: async () => sample },
      fetchFn: async () =>
        new Response(Buffer.from([0x89, 0x50, 0x4e, 0x47]), {
          status: 200,
          headers: { 'content-type': 'image/png' },
        }),
    });

    const ok = await directApp.inject({
      method: 'GET',
      url: '/api/platforms/tumbuh/logo?path=logos/qur-ania/logo-f2a35e81.webp',
    });
    expect(ok.statusCode).toBe(200);
    expect(ok.headers['content-type']).toBe('image/png');
    expect(ok.headers['cache-control']).toBe('private, max-age=2592000, immutable');
    expect(ok.rawPayload.length).toBe(4);

    const photoOk = await directApp.inject({
      method: 'GET',
      url: '/api/platforms/tumbuh/photo?path=tutors/sari/reports/rep-1/photo-1.webp',
    });
    expect(photoOk.statusCode).toBe(200);
    expect(photoOk.headers['cache-control']).toBe('private, max-age=2592000, immutable');

    const photoBad = await directApp.inject({
      method: 'GET',
      url: '/api/platforms/tumbuh/photo?path=tutors/sari/../secret.webp',
    });
    expect(photoBad.statusCode).toBe(400);

    await directApp.close();
  });

  it('menyajikan detail per user dengan validasi UUID dan cache', async () => {
    let calls = 0;
    const uid = '4494788a-23b7-43e7-8ae2-c412196c6f63';
    const app = appWith({
      overview: async () => sample,
      userDetail: async (id) => {
        calls += 1;
        return {
          userId: id,
          activeStudents: 3,
          archivedStudents: 0,
          totalPhotos: 4,
          totalJournals: 1,
          totalSessionFee: 150000,
          services: [{ name: 'Privat', format: 'manual' }],
          teachers: [],
          recentReports: [],
        };
      },
    });

    const bad = await app.inject({ method: 'GET', url: '/api/platforms/tumbuh/users/invalid', headers });
    expect(bad.statusCode).toBe(400);

    const r1 = await app.inject({ method: 'GET', url: `/api/platforms/tumbuh/users/${uid}`, headers });
    expect(r1.statusCode).toBe(200);
    expect(r1.json().data.totalSessionFee).toBe(150000);

    await app.inject({ method: 'GET', url: `/api/platforms/tumbuh/users/${uid}`, headers });
    expect(calls).toBe(1);

    await app.inject({ method: 'GET', url: `/api/platforms/tumbuh/users/${uid}?force=1`, headers });
    expect(calls).toBe(2);
    await app.close();
  });

  it('menyimpan, membaca, dan mereset CRM founder dengan validasi UUID', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'ct-route-crm-'));
    try {
      const uid = '4494788a-23b7-43e7-8ae2-c412196c6f63';
      const app = buildApp({
        config,
        providers,
        tumbuh: { overview: async () => sample },
        tumbuhCrm: createTumbuhCrmStore(join(dir, 'crm.json')),
      });

      const unauth = await app.inject({ method: 'GET', url: '/api/platforms/tumbuh/crm' });
      expect(unauth.statusCode).toBe(401);

      const badUuid = await app.inject({
        method: 'PUT',
        url: '/api/platforms/tumbuh/crm/not-a-uuid',
        headers,
        payload: { status: 'to_contact', note: 'halo' },
      });
      expect(badUuid.statusCode).toBe(400);

      const put = await app.inject({
        method: 'PUT',
        url: `/api/platforms/tumbuh/crm/${uid}`,
        headers,
        payload: { status: 'needs_help', note: 'Kendala import daftar siswa' },
      });
      expect(put.statusCode).toBe(200);
      expect(put.json().data).toMatchObject({
        userId: uid,
        status: 'needs_help',
        note: 'Kendala import daftar siswa',
      });

      const list = await app.inject({ method: 'GET', url: '/api/platforms/tumbuh/crm', headers });
      expect(list.statusCode).toBe(200);
      expect(list.json().data[uid].status).toBe('needs_help');

      const reset = await app.inject({
        method: 'PUT',
        url: `/api/platforms/tumbuh/crm/${uid}`,
        headers,
        payload: { status: 'none', note: '' },
      });
      expect(reset.statusCode).toBe(200);
      expect(reset.json().data).toEqual({ deleted: true, userId: uid });

      const afterReset = await app.inject({
        method: 'GET',
        url: '/api/platforms/tumbuh/crm',
        headers,
      });
      expect(afterReset.json().data).toEqual({});
      await app.close();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
