import { z } from 'zod';
import type { GscDailyPoint, GscOverview, GscPageRow, GscQueryRow } from '@skydeck/shared';
import { clampTrafficDays, wibDateKey } from './traffic.js';

export const DEFAULT_GSC_SITE_URL = 'sc-domain:hastadewa.my.id';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GSC_SCOPE = 'https://www.googleapis.com/auth/webmasters.readonly';
const DAY_MS = 24 * 60 * 60 * 1000;

const tokenResponseSchema = z.object({
  access_token: z.string().min(1),
  expires_in: z.number().optional(),
});

const gscRowSchema = z.object({
  keys: z.array(z.string()).default([]),
  clicks: z.number().default(0),
  impressions: z.number().default(0),
  ctr: z.number().default(0),
  position: z.number().default(0),
});

const gscQueryResponseSchema = z.object({
  rows: z.array(gscRowSchema).optional().default([]),
});

function base64UrlEncodeBytes(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlEncodeJson(obj: unknown): string {
  return base64UrlEncodeBytes(new TextEncoder().encode(JSON.stringify(obj)));
}

export function normalizePrivateKeyPem(raw: string): string {
  return raw.trim().replace(/^"(.*)"$/s, '$1').replace(/\\n/g, '\n');
}

function pemToDerBytes(pem: string): Uint8Array {
  const cleaned = normalizePrivateKeyPem(pem)
    .replace(/-----BEGIN [A-Z0-9 ]+-----/g, '')
    .replace(/-----END [A-Z0-9 ]+-----/g, '')
    .replace(/\s+/g, '');
  if (!cleaned) {
    throw new Error('Format GSC_PRIVATE_KEY tidak valid (PEM kosong)');
  }
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function createGoogleServiceAccountJwt({
  clientEmail,
  privateKey,
  scope = GSC_SCOPE,
  now = new Date(),
}: {
  clientEmail: string;
  privateKey: string;
  scope?: string;
  now?: Date;
}): Promise<string> {
  const iat = Math.floor(now.getTime() / 1000);
  const exp = iat + 3600;

  const header = base64UrlEncodeJson({ alg: 'RS256', typ: 'JWT' });
  const payload = base64UrlEncodeJson({
    iss: clientEmail.trim(),
    scope,
    aud: GOOGLE_TOKEN_URL,
    iat,
    exp,
  });

  const signingInput = `${header}.${payload}`;
  const der = pemToDerBytes(privateKey);
  const keyBuffer = der.buffer.slice(der.byteOffset, der.byteOffset + der.byteLength) as ArrayBuffer;

  const cryptoKey = await crypto.subtle.importKey(
    'pkcs8',
    keyBuffer,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );

  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    cryptoKey,
    new TextEncoder().encode(signingInput),
  );

  return `${signingInput}.${base64UrlEncodeBytes(new Uint8Array(signature))}`;
}

async function fetchGoogleAccessToken(
  clientEmail: string,
  privateKey: string,
  fetchFn: typeof fetch,
  now: Date,
): Promise<string> {
  const assertion = await createGoogleServiceAccountJwt({ clientEmail, privateKey, now });
  const body = new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion,
  });

  const response = await fetchFn(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    const errText = (await response.text().catch(() => '')).slice(0, 200);
    throw new Error(`OAuth Google gagal (HTTP ${response.status})${errText ? `: ${errText}` : ''}`);
  }

  const parsed = tokenResponseSchema.safeParse(await response.json());
  if (!parsed.success) {
    throw new Error('Respons token OAuth Google tidak valid');
  }
  return parsed.data.access_token;
}

async function runGscQuery(
  siteUrl: string,
  accessToken: string,
  payload: {
    startDate: string;
    endDate: string;
    dimensions: string[];
    rowLimit: number;
  },
  fetchFn: typeof fetch,
) {
  const endpoint = `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`;
  const response = await fetchFn(endpoint, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${accessToken}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(12_000),
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error(
      `Akses Google Search Console ditolak (${response.status}). Pastikan email Service Account sudah ditambahkan sebagai pengguna di properti ${siteUrl}.`,
    );
  }
  if (!response.ok) {
    const text = (await response.text().catch(() => '')).slice(0, 200);
    throw new Error(`Google Search Console API error (HTTP ${response.status})${text ? `: ${text}` : ''}`);
  }

  const parsed = gscQueryResponseSchema.safeParse(await response.json());
  return parsed.success ? parsed.data.rows : [];
}

export async function fetchGscOverview({
  siteUrl,
  clientEmail,
  privateKey,
  days = 28,
  fetchFn = fetch,
  now = new Date(),
}: {
  siteUrl?: string;
  clientEmail?: string;
  privateKey?: string;
  days?: number;
  fetchFn?: typeof fetch;
  now?: Date;
}): Promise<GscOverview> {
  const resolvedSite = siteUrl?.trim() || DEFAULT_GSC_SITE_URL;
  const clampedDays = clampTrafficDays(days, 28);
  const email = clientEmail?.trim() ?? '';
  const key = privateKey?.trim() ?? '';

  if (!email || !key) {
    return {
      configured: false,
      siteUrl: resolvedSite,
      days: clampedDays,
      totals: { clicks: 0, impressions: 0, ctr: 0, position: 0 },
      topQueries: [],
      topPages: [],
      daily: [],
      error: null,
    };
  }

  // GSC search analytics data typically lags 1–2 days; query up to today WIB
  const endDate = wibDateKey(now);
  const startDate = wibDateKey(new Date(now.getTime() - (clampedDays - 1) * DAY_MS));

  try {
    const accessToken = await fetchGoogleAccessToken(email, key, fetchFn, now);
    const [dailyRows, queryRows, pageRows] = await Promise.all([
      runGscQuery(
        resolvedSite,
        accessToken,
        { startDate, endDate, dimensions: ['date'], rowLimit: 90 },
        fetchFn,
      ),
      runGscQuery(
        resolvedSite,
        accessToken,
        { startDate, endDate, dimensions: ['query'], rowLimit: 20 },
        fetchFn,
      ),
      runGscQuery(
        resolvedSite,
        accessToken,
        { startDate, endDate, dimensions: ['page'], rowLimit: 15 },
        fetchFn,
      ),
    ]);

    const daily: GscDailyPoint[] = dailyRows
      .map((row) => ({
        date: row.keys[0] ?? '',
        clicks: row.clicks,
        impressions: row.impressions,
        ctr: row.ctr,
        position: row.position,
      }))
      .filter((row) => row.date.length > 0)
      .sort((a, b) => a.date.localeCompare(b.date));

    const totalClicks = daily.reduce((sum, item) => sum + item.clicks, 0);
    const totalImpressions = daily.reduce((sum, item) => sum + item.impressions, 0);
    const weightedPositionSum = daily.reduce((sum, item) => sum + item.position * item.impressions, 0);
    const avgCtr = totalImpressions > 0 ? totalClicks / totalImpressions : 0;
    const avgPosition = totalImpressions > 0 ? weightedPositionSum / totalImpressions : 0;

    const topQueries: GscQueryRow[] = queryRows
      .map((row) => ({
        query: row.keys[0] ?? '(kosong)',
        clicks: row.clicks,
        impressions: row.impressions,
        ctr: row.ctr,
        position: row.position,
      }))
      .sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions);

    const topPages: GscPageRow[] = pageRows
      .map((row) => ({
        page: row.keys[0] ?? '/',
        clicks: row.clicks,
        impressions: row.impressions,
        ctr: row.ctr,
        position: row.position,
      }))
      .sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions);

    return {
      configured: true,
      siteUrl: resolvedSite,
      days: clampedDays,
      totals: {
        clicks: totalClicks,
        impressions: totalImpressions,
        ctr: avgCtr,
        position: avgPosition,
      },
      topQueries,
      topPages,
      daily,
      error: null,
    };
  } catch (err) {
    return {
      configured: true,
      siteUrl: resolvedSite,
      days: clampedDays,
      totals: { clicks: 0, impressions: 0, ctr: 0, position: 0 },
      topQueries: [],
      topPages: [],
      daily: [],
      error: err instanceof Error ? err.message : 'Gagal memuat data Google Search Console',
    };
  }
}
