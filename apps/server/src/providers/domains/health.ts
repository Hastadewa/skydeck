import { lookup as dnsLookup } from 'node:dns/promises';
import type { DomainHealthCheck } from '@skydeck/shared';

export type DomainHealthChecker = (host: string) => Promise<DomainHealthCheck>;

export interface DomainHealthDeps {
  resolveHost?: (host: string) => Promise<unknown>;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
  now?: () => Date;
}

export function createDomainHealthChecker(deps: DomainHealthDeps = {}): DomainHealthChecker {
  const resolveHost = deps.resolveHost ?? ((host) => dnsLookup(host));
  const fetchFn = deps.fetchFn ?? fetch;
  const timeoutMs = deps.timeoutMs ?? 5000;
  const now = deps.now ?? (() => new Date());

  return async (rawHost: string): Promise<DomainHealthCheck> => {
    const host = rawHost.trim().toLowerCase();
    const checkedAt = now().toISOString();

    try {
      await resolveHost(host);
    } catch {
      return {
        host,
        state: 'inactive_dns',
        statusCode: null,
        latencyMs: null,
        message: 'Domain sudah tidak aktif (DNS tidak ditemukan)',
        checkedAt,
      };
    }

    const started = Date.now();
    try {
      let response = await fetchFn(`https://${host}`, {
        method: 'HEAD',
        redirect: 'follow',
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (response.status === 405 || response.status === 403) {
        response = await fetchFn(`https://${host}`, {
          method: 'GET',
          redirect: 'follow',
          signal: AbortSignal.timeout(timeoutMs),
        });
      }

      const latencyMs = Math.max(1, Date.now() - started);
      if (response.status >= 200 && response.status < 400) {
        return {
          host,
          state: 'active',
          statusCode: response.status,
          latencyMs,
          message: 'Domain aktif',
          checkedAt,
        };
      }

      return {
        host,
        state: 'http_error',
        statusCode: response.status,
        latencyMs,
        message: `Respon HTTP ${response.status}`,
        checkedAt,
      };
    } catch {
      return {
        host,
        state: 'unreachable',
        statusCode: null,
        latencyMs: Math.max(1, Date.now() - started),
        message: 'Domain tidak dapat dijangkau (SSL/timeout)',
        checkedAt,
      };
    }
  };
}
