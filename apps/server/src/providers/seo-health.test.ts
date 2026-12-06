import { describe, expect, it, vi } from 'vitest';
import { checkSeoHealth } from './seo-health.js';

describe('SEO health checker', () => {
  it('melaporkan semua check ok saat DNS TXT GSC, robots.txt, sitemap, dan proteksi tower valid', async () => {
    const fetchFn = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes('cloudflare-dns.com/dns-query')) {
        return new Response(
          JSON.stringify({ Answer: [{ type: 16, data: '"google-site-verification=abc123"' }] }),
          { status: 200 },
        );
      }
      if (url === 'https://hastadewa.my.id/robots.txt') {
        return new Response(
          'User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: https://hastadewa.my.id/sitemap-index.xml\n',
          { status: 200 },
        );
      }
      if (url === 'https://hastadewa.my.id/sitemap-index.xml') {
        return new Response(
          '<sitemapindex><sitemap><loc>https://hastadewa.my.id/sitemap-0.xml</loc></sitemap></sitemapindex>',
          { status: 200 },
        );
      }
      if (url === 'https://hastadewa.my.id/sitemap-0.xml') {
        return new Response(
          '<urlset><url><loc>https://hastadewa.my.id/</loc></url><url><loc>https://hastadewa.my.id/solusi/tumbuh/</loc></url></urlset>',
          { status: 200 },
        );
      }
      if (url === 'https://tower.hastadewa.my.id/robots.txt') {
        return new Response('User-agent: *\nDisallow: /\n', { status: 200 });
      }
      return new Response('Not Found', { status: 404 });
    }) as unknown as typeof fetch;

    const result = await checkSeoHealth({ fetchFn });
    expect(result.gscVerificationFound).toBe(true);
    expect(result.sitemapUrls).toEqual([
      'https://hastadewa.my.id/',
      'https://hastadewa.my.id/solusi/tumbuh/',
    ]);
    expect(result.checks.every((c) => c.status === 'ok')).toBe(true);
  });

  it('menandai error jika tower.hastadewa.my.id/robots.txt masih fallback ke HTML SPA', async () => {
    const fetchFn = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes('cloudflare-dns.com')) return new Response(JSON.stringify({ Answer: [] }), { status: 200 });
      if (url === 'https://tower.hastadewa.my.id/robots.txt') {
        return new Response('<!doctype html><html><body>SPA</body></html>', { status: 200 });
      }
      return new Response('', { status: 404 });
    }) as unknown as typeof fetch;

    const result = await checkSeoHealth({ fetchFn });
    const towerCheck = result.checks.find((c) => c.id === 'tower-robots');
    expect(towerCheck?.status).toBe('error');
    expect(towerCheck?.detail).toMatch(/HTML SPA/i);
  });
});
