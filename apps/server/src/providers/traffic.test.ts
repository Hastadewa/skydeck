import { describe, expect, it, vi } from 'vitest';
import {
  clampTrafficDays,
  createR2S3TrafficService,
  recentTrafficDateKeys,
  summarizeTrafficRecords,
  trafficDailyObjectKey,
  wibDateKey,
  type StoredDailyTraffic,
} from './traffic.js';

describe('traffic provider helpers', () => {
  it('menghitung tanggal WIB (UTC+7) secara akurat saat lewat tengah malam WIB', () => {
    // 2026-12-05 18:30 UTC == 2026-12-06 01:30 WIB
    expect(wibDateKey(new Date('2026-12-05T18:30:00Z'))).toBe('2026-12-06');
    // 2026-12-05 16:59 UTC == 2026-12-05 23:59 WIB
    expect(wibDateKey(new Date('2026-12-05T16:59:00Z'))).toBe('2026-12-05');
  });

  it('membatasi rentang hari antara 1..90 dengan default 30', () => {
    expect(clampTrafficDays(undefined)).toBe(30);
    expect(clampTrafficDays('abc')).toBe(30);
    expect(clampTrafficDays(0)).toBe(30);
    expect(clampTrafficDays(7)).toBe(7);
    expect(clampTrafficDays(365)).toBe(90);
  });

  it('membuat daftar tanggal berurutan dan object key R2 yang benar', () => {
    const keys = recentTrafficDateKeys(3, new Date('2026-12-06T05:00:00Z'));
    expect(keys).toEqual(['2026-12-04', '2026-12-05', '2026-12-06']);
    expect(trafficDailyObjectKey('2026-12-06')).toBe('analytics/hastadewa/daily/2026-12-06.json');
  });

  it('mengagregasi data harian, mengisi hari kosong dengan 0, dan menghitung metrik hari ini & CTA', () => {
    const records: StoredDailyTraffic[] = [
      {
        date: '2026-12-04',
        pageviews: 5,
        visitorHashes: ['a', 'b'],
        paths: { '/': 4, '/solusi/tumbuh': 1 },
        referrers: { direct: 2 },
        devices: { mobile: 1, tablet: 0, desktop: 1 },
        countries: { ID: 2 },
        events: { cta_wa_hero: 1, tab_showcase: 2 },
        updatedAt: '2026-12-04T15:00:00Z',
      },
      {
        date: '2026-12-06',
        pageviews: 15,
        visitorHashes: ['c', 'd', 'e'],
        paths: { '/': 12, '/solusi/daycare': 3 },
        referrers: { 'threads.com': 3, direct: 1 },
        devices: { mobile: 3, tablet: 0, desktop: 0 },
        countries: { ID: 2, SG: 1 },
        events: { cta_tumbuh_story_home: 2, cta_wa_hero: 1 },
        updatedAt: '2026-12-06T10:00:00Z',
      },
    ];

    const summary = summarizeTrafficRecords(records, ['2026-12-04', '2026-12-05', '2026-12-06']);
    expect(summary.site).toBe('hastadewa.my.id');
    expect(summary.days).toBe(3);
    expect(summary.totals).toEqual({
      pageviews: 20,
      uniqueVisitors: 5,
      ctaClicks: 4,
      todayPageviews: 15,
      todayVisitors: 3,
    });
    expect(summary.daily[1]).toMatchObject({
      date: '2026-12-05',
      pageviews: 0,
      uniqueVisitors: 0,
      ctaClicks: 0,
    });
    expect(summary.topPaths[0]).toEqual({ label: '/', count: 16 });
    expect(summary.topReferrers[0]).toEqual({ label: 'direct', count: 3 });
    expect(summary.topReferrers[1]).toEqual({ label: 'threads.com', count: 3 });
    expect(summary.devices).toEqual({ mobile: 4, tablet: 0, desktop: 1 });
    expect(summary.lastUpdatedAt).toBe('2026-12-06T10:00:00Z');
  });

  it('membaca objek harian via R2 S3 SigV4 dan mengabaikan 404 pada hari tanpa kunjungan', async () => {
    const fetchFn = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.endsWith('2026-12-06.json')) {
        return new Response(
          JSON.stringify({
            date: '2026-12-06',
            pageviews: 8,
            visitorHashes: ['v1', 'v2'],
            paths: { '/': 8 },
            referrers: { 'threads.com': 2 },
            devices: { mobile: 2, tablet: 0, desktop: 0 },
            countries: { ID: 2 },
            events: { cta_tumbuh_nav: 1 },
            updatedAt: '2026-12-06T09:00:00Z',
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      return new Response('Not Found', { status: 404 });
    }) as unknown as typeof fetch;

    const svc = createR2S3TrafficService(
      {
        r2AccountId: 'acct123',
        r2AccessKeyId: 'akid123',
        r2SecretAccessKey: 'secret456',
      },
      { fetchFn, now: () => new Date('2026-12-06T05:00:00Z') },
    );

    const overview = await svc.overview(2);
    expect(overview.totals.pageviews).toBe(8);
    expect(overview.totals.uniqueVisitors).toBe(2);
    expect(overview.totals.ctaClicks).toBe(1);
    expect(overview.daily.map((d) => d.date)).toEqual(['2026-12-05', '2026-12-06']);
  });

  it('melempar error unconfigured jika kredensial R2 belum diisi', async () => {
    const svc = createR2S3TrafficService({});
    await expect(svc.overview(7)).rejects.toThrow(/belum diisi/i);
  });
});
