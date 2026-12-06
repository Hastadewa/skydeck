import { z } from 'zod';
import type { SeoCheckItem, SeoHealthOverview } from '@skydeck/shared';

const dohTxtSchema = z.object({
  Answer: z
    .array(
      z.object({
        type: z.number().optional(),
        data: z.string(),
      }),
    )
    .optional(),
});

function extractXmlLocs(xml: string): string[] {
  const locs: string[] = [];
  const regex = /<loc>\s*([^<\s]+)\s*<\/loc>/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(xml)) !== null) {
    const url = match[1]?.trim();
    if (url) locs.push(url);
  }
  return locs;
}

export async function checkSeoHealth({
  domain = 'hastadewa.my.id',
  fetchFn = fetch,
}: {
  domain?: string;
  fetchFn?: typeof fetch;
} = {}): Promise<SeoHealthOverview> {
  const checkedAt = new Date().toISOString();
  const siteBase = `https://${domain}`;
  const checks: SeoCheckItem[] = [];
  let gscVerificationFound = false;
  let sitemapUrls: string[] = [];

  // 1. Google Search Console DNS TXT Verification (via Cloudflare DoH)
  try {
    const dohRes = await fetchFn(
      `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=TXT`,
      {
        headers: { accept: 'application/dns-json' },
        signal: AbortSignal.timeout(8_000),
      },
    );
    if (!dohRes.ok) {
      checks.push({
        id: 'gsc-dns',
        label: 'Verifikasi DNS Google Search Console',
        status: 'warn',
        detail: `DoH lookup mengembalikan HTTP ${dohRes.status}`,
      });
    } else {
      const parsed = dohTxtSchema.safeParse(await dohRes.json().catch(() => ({})));
      const answers = parsed.success ? (parsed.data.Answer ?? []) : [];
      const token = answers.find((a) => a.data.includes('google-site-verification='));
      gscVerificationFound = Boolean(token);
      checks.push({
        id: 'gsc-dns',
        label: 'Verifikasi DNS Google Search Console',
        status: gscVerificationFound ? 'ok' : 'warn',
        detail: gscVerificationFound
          ? `Record TXT google-site-verification aktif di ${domain}`
          : `Belum ditemukan TXT google-site-verification pada ${domain}`,
      });
    }
  } catch (err) {
    checks.push({
      id: 'gsc-dns',
      label: 'Verifikasi DNS Google Search Console',
      status: 'warn',
      detail: err instanceof Error ? err.message : 'Gagal memeriksa DNS TXT',
    });
  }

  // 2. Main domain robots.txt
  const mainRobotsUrl = `${siteBase}/robots.txt`;
  try {
    const res = await fetchFn(mainRobotsUrl, { signal: AbortSignal.timeout(8_000) });
    const body = await res.text();
    const hasHtml = /<!doctype\s+html|<html[\s>]/i.test(body);
    const hasSitemap = /sitemap:\s*https?:\/\//i.test(body);
    const disallowsApi = /disallow:\s*\/api\/?/i.test(body);
    const hasCloudflareManaged = /BEGIN Cloudflare Managed content/i.test(body);

    if (!res.ok || hasHtml) {
      checks.push({
        id: 'main-robots',
        label: `robots.txt (${domain})`,
        status: 'error',
        detail: hasHtml
          ? 'robots.txt mengembalikan HTML, bukan plain text'
          : `HTTP ${res.status}`,
        url: mainRobotsUrl,
      });
    } else if (!hasSitemap) {
      checks.push({
        id: 'main-robots',
        label: `robots.txt (${domain})`,
        status: 'warn',
        detail: 'Aktif, tetapi belum mendeklarasikan direktif Sitemap:',
        url: mainRobotsUrl,
      });
    } else {
      const notes = ['Allow: / + Sitemap aktif'];
      if (disallowsApi) notes.push('Disallow: /api/ aktif');
      else notes.push('disarankan tambah Disallow: /api/');
      if (hasCloudflareManaged) notes.push('Cloudflare Managed AI block aktif');
      checks.push({
        id: 'main-robots',
        label: `robots.txt (${domain})`,
        status: disallowsApi ? 'ok' : 'warn',
        detail: notes.join(' · '),
        url: mainRobotsUrl,
      });
    }
  } catch (err) {
    checks.push({
      id: 'main-robots',
      label: `robots.txt (${domain})`,
      status: 'error',
      detail: err instanceof Error ? err.message : 'Gagal memeriksa robots.txt',
      url: mainRobotsUrl,
    });
  }

  // 3. Sitemap index + child sitemap URLs
  const sitemapIndexUrl = `${siteBase}/sitemap-index.xml`;
  try {
    const res = await fetchFn(sitemapIndexUrl, { signal: AbortSignal.timeout(8_000) });
    const xml = await res.text();
    if (!res.ok || !xml.includes('<sitemapindex')) {
      checks.push({
        id: 'main-sitemap',
        label: `Sitemap XML (${domain})`,
        status: 'error',
        detail: `sitemap-index.xml tidak valid (HTTP ${res.status})`,
        url: sitemapIndexUrl,
      });
    } else {
      const childSitemaps = extractXmlLocs(xml);
      const urls: string[] = [];
      for (const childUrl of childSitemaps.slice(0, 3)) {
        try {
          const childRes = await fetchFn(childUrl, { signal: AbortSignal.timeout(8_000) });
          if (childRes.ok) {
            const childXml = await childRes.text();
            urls.push(...extractXmlLocs(childXml));
          }
        } catch {
          /* abaikan child sitemap error individual */
        }
      }
      sitemapUrls = [...new Set(urls)];
      checks.push({
        id: 'main-sitemap',
        label: `Sitemap XML (${domain})`,
        status: sitemapUrls.length > 0 ? 'ok' : 'warn',
        detail:
          sitemapUrls.length > 0
            ? `${sitemapUrls.length} URL siap diindeks Google (${childSitemaps.length} file sitemap)`
            : 'sitemap-index.xml ditemukan tetapi belum ada URL di dalamnya',
        url: sitemapIndexUrl,
      });
    }
  } catch (err) {
    checks.push({
      id: 'main-sitemap',
      label: `Sitemap XML (${domain})`,
      status: 'error',
      detail: err instanceof Error ? err.message : 'Gagal memeriksa sitemap-index.xml',
      url: sitemapIndexUrl,
    });
  }

  // 4. Homepage canonical & indexable meta robots on main domain
  const homepageUrl = `${siteBase}/`;
  try {
    const res = await fetchFn(homepageUrl, { signal: AbortSignal.timeout(8_000) });
    const html = await res.text();
    const canonicalMatch = /<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i.exec(html);
    const robotsMatch = /<meta[^>]+name=["']robots["'][^>]+content=["']([^"']+)["']/i.exec(html);
    const canonical = canonicalMatch?.[1] ?? '';
    const robotsMeta = robotsMatch?.[1] ?? '';
    const isNoindex = /noindex/i.test(robotsMeta);
    const canonicalMatches = canonical === homepageUrl;

    if (!res.ok || isNoindex) {
      checks.push({
        id: 'main-canonical',
        label: `Canonical & Meta Robots (${domain})`,
        status: 'error',
        detail: isNoindex
          ? `Halaman utama memiliki meta noindex (${robotsMeta})`
          : `HTTP ${res.status}`,
        url: homepageUrl,
      });
    } else if (!canonicalMatches) {
      checks.push({
        id: 'main-canonical',
        label: `Canonical & Meta Robots (${domain})`,
        status: 'warn',
        detail: canonical
          ? `Canonical saat ini: ${canonical}`
          : 'Tag <link rel="canonical"> belum ditemukan',
        url: homepageUrl,
      });
    } else {
      checks.push({
        id: 'main-canonical',
        label: `Canonical & Meta Robots (${domain})`,
        status: 'ok',
        detail: `Canonical ${homepageUrl} cocok · meta robots: ${robotsMeta || 'index, follow (default)'}`,
        url: homepageUrl,
      });
    }
  } catch (err) {
    checks.push({
      id: 'main-canonical',
      label: `Canonical & Meta Robots (${domain})`,
      status: 'warn',
      detail: err instanceof Error ? err.message : 'Gagal memeriksa halaman utama',
      url: homepageUrl,
    });
  }

  return {
    domain,
    checkedAt,
    gscVerificationFound,
    sitemapUrls,
    checks,
  };
}
