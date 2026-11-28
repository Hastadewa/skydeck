import type { DomainHealthCheck } from '@skydeck/shared';

const CACHE_TTL_MS = 10 * 60_000;

interface DohResponse {
  Status?: number;
  Answer?: Array<{ data?: string }>;
}

async function resolveViaDoh(host: string, fetchFn: typeof fetch): Promise<boolean> {
  for (const type of ['A', 'AAAA', 'CNAME']) {
    try {
      const res = await fetchFn(
        `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=${type}`,
        {
          headers: { accept: 'application/dns-json' },
          signal: AbortSignal.timeout(4000),
        },
      );
      if (!res.ok) continue;
      const body = (await res.json()) as DohResponse;
      if (body.Status === 0 && Array.isArray(body.Answer) && body.Answer.length > 0) {
        return true;
      }
    } catch {
      /* lanjut ke tipe berikutnya */
    }
  }
  return false;
}

export function createDohHealthChecker(fetchFn: typeof fetch = fetch) {
  const cache = new Map<string, { value: DomainHealthCheck; expiresAt: number }>();

  async function probe(host: string): Promise<DomainHealthCheck> {
    const checkedAt = new Date().toISOString();
    const resolved = await resolveViaDoh(host, fetchFn);

    if (!resolved) {
      return {
        host,
        state: 'inactive_dns',
        statusCode: null,
        latencyMs: null,
        message: 'Domain sudah tidak aktif (DNS tidak ditemukan)',
        checkedAt,
      };
    }

    const start = Date.now();
    try {
      const res = await fetchFn(`https://${host}`, {
        method: 'HEAD',
        redirect: 'follow',
        signal: AbortSignal.timeout(6000),
      });
      const latencyMs = Date.now() - start;
      if (res.status < 400 || res.status === 401 || res.status === 403 || res.status === 405) {
        return {
          host,
          state: 'active',
          statusCode: res.status,
          latencyMs,
          message: `Aktif (HTTP ${res.status})`,
          checkedAt,
        };
      }
      return {
        host,
        state: 'http_error',
        statusCode: res.status,
        latencyMs,
        message: `Merespons HTTP ${res.status}`,
        checkedAt,
      };
    } catch {
      return {
        host,
        state: 'unreachable',
        statusCode: null,
        latencyMs: Date.now() - start,
        message: 'Tidak dapat dijangkau (HTTPS timeout / ditolak)',
        checkedAt,
      };
    }
  }

  return {
    async checkMany(hosts: string[], force = false): Promise<DomainHealthCheck[]> {
      const unique = [...new Set(hosts.map((h) => h.trim().toLowerCase()).filter(Boolean))].slice(
        0,
        30,
      );
      const now = Date.now();

      return Promise.all(
        unique.map(async (host) => {
          const hit = cache.get(host);
          if (!force && hit && hit.expiresAt > now) return hit.value;
          const result = await probe(host);
          cache.set(host, { value: result, expiresAt: now + CACHE_TTL_MS });
          return result;
        }),
      );
    },
  };
}
