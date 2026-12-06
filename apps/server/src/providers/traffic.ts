import { z } from 'zod';
import type {
  TrafficDailyPoint,
  TrafficDeviceKind,
  TrafficOverview,
  TrafficRankedItem,
} from '@skydeck/shared';
import type { Config } from '../env.js';
import { UpstreamError } from '../fetcher.js';
import { signS3GetHeaders } from '../storage/s3.js';

export const TRAFFIC_SITE = 'hastadewa.my.id';
export const TRAFFIC_ANALYTICS_PREFIX = 'analytics/hastadewa/daily';
export const DEFAULT_TRAFFIC_BUCKET = 'control-tower';

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export const storedDailyTrafficSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  pageviews: z.coerce.number().nonnegative().default(0),
  visitorHashes: z.array(z.string()).default([]),
  paths: z.record(z.string(), z.coerce.number().nonnegative()).default({}),
  referrers: z.record(z.string(), z.coerce.number().nonnegative()).default({}),
  devices: z
    .object({
      mobile: z.coerce.number().nonnegative().default(0),
      tablet: z.coerce.number().nonnegative().default(0),
      desktop: z.coerce.number().nonnegative().default(0),
    })
    .default({ mobile: 0, tablet: 0, desktop: 0 }),
  countries: z.record(z.string(), z.coerce.number().nonnegative()).default({}),
  events: z.record(z.string(), z.coerce.number().nonnegative()).default({}),
  updatedAt: z.string().nullable().optional(),
});

export type StoredDailyTraffic = z.infer<typeof storedDailyTrafficSchema>;

export function clampTrafficDays(raw: unknown, fallback = 30): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return fallback;
  return Math.max(1, Math.min(90, Math.floor(num)));
}

export function wibDateKey(now: Date = new Date()): string {
  const wib = new Date(now.getTime() + WIB_OFFSET_MS);
  return wib.toISOString().slice(0, 10);
}

export function recentTrafficDateKeys(days: number, now: Date = new Date()): string[] {
  const clamped = clampTrafficDays(days);
  const keys: string[] = [];
  for (let i = clamped - 1; i >= 0; i -= 1) {
    keys.push(wibDateKey(new Date(now.getTime() - i * DAY_MS)));
  }
  return keys;
}

export function trafficDailyObjectKey(dateKey: string): string {
  return `${TRAFFIC_ANALYTICS_PREFIX}/${dateKey}.json`;
}

function rankMap(map: Record<string, number>, limit = 15): TrafficRankedItem[] {
  return Object.entries(map)
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([label, count]) => ({ label, count }));
}

export function summarizeTrafficRecords(
  records: ReadonlyArray<StoredDailyTraffic>,
  dateKeys: ReadonlyArray<string>,
  site = TRAFFIC_SITE,
): TrafficOverview {
  const byDate = new Map<string, StoredDailyTraffic>();
  for (const rec of records) {
    byDate.set(rec.date, rec);
  }

  let pageviews = 0;
  let uniqueVisitors = 0;
  let ctaClicks = 0;
  let lastUpdatedAt: string | null = null;
  let lastUpdatedMs = -Infinity;

  const pathTotals: Record<string, number> = {};
  const referrerTotals: Record<string, number> = {};
  const deviceTotals: Record<TrafficDeviceKind, number> = { mobile: 0, tablet: 0, desktop: 0 };
  const countryTotals: Record<string, number> = {};
  const eventTotals: Record<string, number> = {};

  const daily: TrafficDailyPoint[] = dateKeys.map((date) => {
    const rec = byDate.get(date);
    if (!rec) {
      return {
        date,
        pageviews: 0,
        uniqueVisitors: 0,
        ctaClicks: 0,
        paths: {},
        referrers: {},
        devices: { mobile: 0, tablet: 0, desktop: 0 },
        countries: {},
        events: {},
        updatedAt: null,
      };
    }

    const dayVisitors = rec.visitorHashes.length;
    let dayCtaClicks = 0;

    pageviews += rec.pageviews;
    uniqueVisitors += dayVisitors;

    for (const [k, v] of Object.entries(rec.paths)) {
      pathTotals[k] = (pathTotals[k] ?? 0) + v;
    }
    for (const [k, v] of Object.entries(rec.referrers)) {
      referrerTotals[k] = (referrerTotals[k] ?? 0) + v;
    }
    deviceTotals.mobile += rec.devices.mobile;
    deviceTotals.tablet += rec.devices.tablet;
    deviceTotals.desktop += rec.devices.desktop;

    for (const [k, v] of Object.entries(rec.countries)) {
      countryTotals[k] = (countryTotals[k] ?? 0) + v;
    }
    for (const [k, v] of Object.entries(rec.events)) {
      eventTotals[k] = (eventTotals[k] ?? 0) + v;
      if (k.startsWith('cta_')) {
        dayCtaClicks += v;
        ctaClicks += v;
      }
    }

    if (rec.updatedAt) {
      const ms = Date.parse(rec.updatedAt);
      if (Number.isFinite(ms) && ms > lastUpdatedMs) {
        lastUpdatedMs = ms;
        lastUpdatedAt = rec.updatedAt;
      }
    }

    return {
      date,
      pageviews: rec.pageviews,
      uniqueVisitors: dayVisitors,
      ctaClicks: dayCtaClicks,
      paths: rec.paths,
      referrers: rec.referrers,
      devices: rec.devices,
      countries: rec.countries,
      events: rec.events,
      updatedAt: rec.updatedAt ?? null,
    };
  });

  const today = daily.at(-1);

  return {
    site,
    days: dateKeys.length,
    totals: {
      pageviews,
      uniqueVisitors,
      ctaClicks,
      todayPageviews: today?.pageviews ?? 0,
      todayVisitors: today?.uniqueVisitors ?? 0,
    },
    topPaths: rankMap(pathTotals, 15),
    topReferrers: rankMap(referrerTotals, 15),
    devices: deviceTotals,
    countries: rankMap(countryTotals, 15),
    events: rankMap(eventTotals, 20),
    daily,
    lastUpdatedAt,
  };
}

export interface TrafficService {
  overview(days: number): Promise<TrafficOverview>;
}

export function createR2S3TrafficService(
  config: Pick<Config, 'r2AccountId' | 'r2AccessKeyId' | 'r2SecretAccessKey'>,
  deps: { fetchFn?: typeof fetch; now?: () => Date; bucket?: string } = {},
): TrafficService {
  const fetchFn = deps.fetchFn ?? fetch;
  const nowFn = deps.now ?? (() => new Date());
  const bucket = deps.bucket ?? DEFAULT_TRAFFIC_BUCKET;

  return {
    async overview(days: number): Promise<TrafficOverview> {
      const accountId = config.r2AccountId?.trim() ?? '';
      const accessKeyId = config.r2AccessKeyId?.trim() ?? '';
      const secretAccessKey = config.r2SecretAccessKey?.trim() ?? '';

      if (!accountId || !accessKeyId || !secretAccessKey) {
        throw new UpstreamError(
          'unconfigured',
          'Kredensial R2 (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY) belum diisi untuk membaca data traffic.',
        );
      }

      const dateKeys = recentTrafficDateKeys(days, nowFn());
      const endpoint = `https://${accountId}.r2.cloudflarestorage.com`;

      const fetched = await Promise.all(
        dateKeys.map(async (dateKey): Promise<StoredDailyTraffic | null> => {
          const objectKey = trafficDailyObjectKey(dateKey);
          const url = new URL(`${endpoint}/${encodeURIComponent(bucket)}/${objectKey}`);
          const headers = signS3GetHeaders({
            url,
            accessKeyId,
            secretAccessKey,
            region: 'auto',
          });

          const response = await fetchFn(url.toString(), {
            method: 'GET',
            headers,
            signal: AbortSignal.timeout(10_000),
          });

          if (response.status === 404) return null;
          if (response.status === 401 || response.status === 403) {
            throw new UpstreamError('unauthorized', 'Kredensial R2 ditolak saat membaca data traffic (403)');
          }
          if (!response.ok) {
            throw new UpstreamError('upstream', `R2 mengembalikan HTTP ${response.status} saat membaca traffic`);
          }

          const raw: unknown = await response.json().catch(() => null);
          const parsed = storedDailyTrafficSchema.safeParse(raw);
          return parsed.success ? parsed.data : null;
        }),
      );

      const records = fetched.filter((item): item is StoredDailyTraffic => item !== null);
      return summarizeTrafficRecords(records, dateKeys);
    },
  };
}
