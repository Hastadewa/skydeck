import { generateKeyPairSync } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { createGoogleServiceAccountJwt, fetchGscOverview, normalizePrivateKeyPem } from './gsc.js';

describe('Google Search Console provider', () => {
  it('mengembalikan configured=false dengan aman saat kredensial belum diisi', async () => {
    const res = await fetchGscOverview({ days: 28 });
    expect(res.configured).toBe(false);
    expect(res.siteUrl).toBe('sc-domain:hastadewa.my.id');
    expect(res.totals.clicks).toBe(0);
    expect(res.error).toBeNull();
  });

  it('menormalisasi literal \\n pada PEM private key', () => {
    const pem = normalizePrivateKeyPem('"-----BEGIN PRIVATE KEY-----\\nABC\\n-----END PRIVATE KEY-----"');
    expect(pem).toBe('-----BEGIN PRIVATE KEY-----\nABC\n-----END PRIVATE KEY-----');
  });

  it('menandatangani JWT RS256 dan mengambil ringkasan klik/impresi/query dari GSC API', async () => {
    const { privateKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      publicKeyEncoding: { type: 'spki', format: 'pem' },
    });

    const jwt = await createGoogleServiceAccountJwt({
      clientEmail: 'skydeck@demo.iam.gserviceaccount.com',
      privateKey,
      now: new Date('2026-12-06T00:00:00Z'),
    });
    expect(jwt.split('.')).toHaveLength(3);

    const fetchFn = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('oauth2.googleapis.com/token')) {
        return new Response(JSON.stringify({ access_token: 'ya29.test-token', expires_in: 3600 }), {
          status: 200,
        });
      }
      const body = JSON.parse(String(init?.body ?? '{}')) as { dimensions?: string[] };
      if (body.dimensions?.[0] === 'date') {
        return new Response(
          JSON.stringify({
            rows: [
              { keys: ['2026-12-05'], clicks: 6, impressions: 120, ctr: 0.05, position: 8.5 },
              { keys: ['2026-12-06'], clicks: 4, impressions: 80, ctr: 0.05, position: 6.0 },
            ],
          }),
          { status: 200 },
        );
      }
      if (body.dimensions?.[0] === 'query') {
        return new Response(
          JSON.stringify({
            rows: [
              {
                keys: ['aplikasi rapor tk'],
                clicks: 7,
                impressions: 140,
                ctr: 0.05,
                position: 7.2,
              },
            ],
          }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({
          rows: [
            {
              keys: ['https://hastadewa.my.id/solusi/sistem-sekolah/'],
              clicks: 8,
              impressions: 150,
              ctr: 0.0533,
              position: 7.0,
            },
          ],
        }),
        { status: 200 },
      );
    }) as unknown as typeof fetch;

    const overview = await fetchGscOverview({
      siteUrl: 'sc-domain:hastadewa.my.id',
      clientEmail: 'skydeck@demo.iam.gserviceaccount.com',
      privateKey,
      days: 7,
      fetchFn,
      now: new Date('2026-12-06T05:00:00Z'),
    });

    expect(overview.configured).toBe(true);
    expect(overview.error).toBeNull();
    expect(overview.totals.clicks).toBe(10);
    expect(overview.totals.impressions).toBe(200);
    expect(overview.totals.ctr).toBeCloseTo(0.05, 5);
    expect(overview.totals.position).toBeCloseTo(7.5, 5);
    expect(overview.topQueries[0]?.query).toBe('aplikasi rapor tk');
    expect(overview.topPages[0]?.page).toBe('https://hastadewa.my.id/solusi/sistem-sekolah/');
  });
});
