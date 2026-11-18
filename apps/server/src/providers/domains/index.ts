import { z } from 'zod';
import type { DomainEntry, DomainRow } from '@skydeck/shared';
import type { TtlCache } from '../../cache.js';
import type { FetchJson } from '../../fetcher.js';
import { parseRdap } from './rdap.js';
import { parseWhoisExpiry, queryWhois } from './whois.js';

export type DomainLookupResult = {
  expiresAt: string | null;
  registrar: string | null;
  source: 'rdap' | 'whois';
};

export type DomainLookup = (domain: string) => Promise<DomainLookupResult>;

const DAY_MS = 24 * 60 * 60 * 1000;

export function daysLeft(expiresAt: string | null, now: Date): number | null {
  if (!expiresAt) return null;
  const target = new Date(expiresAt);
  if (Number.isNaN(target.getTime())) return null;
  return Math.floor((target.getTime() - now.getTime()) / DAY_MS);
}

export function mergeDomainEntries(entries: DomainEntry[], zoneNames: string[]): DomainEntry[] {
  const merged = new Map<string, DomainEntry>();

  for (const entry of entries) {
    const key = entry.domain.trim().toLowerCase();
    if (!key) continue;
    merged.set(key, entry);
  }

  for (const zoneName of zoneNames) {
    const key = zoneName.trim().toLowerCase();
    if (!key || merged.has(key)) continue;
    merged.set(key, { domain: zoneName.trim() });
  }

  return [...merged.values()];
}

export async function getDomains({
  entries,
  zoneNames,
  cache,
  ttlMs,
  lookup,
  now = new Date(),
}: {
  entries: DomainEntry[];
  zoneNames: string[];
  cache: TtlCache;
  ttlMs: number;
  lookup: DomainLookup;
  now?: Date;
}): Promise<DomainRow[]> {
  const merged = mergeDomainEntries(entries, zoneNames);

  return Promise.all(
    merged.map(async (entry) => {
      if (entry.expiresAt || entry.registrar) {
        return {
          domain: entry.domain,
          registrar: entry.registrar ?? null,
          expiresAt: entry.expiresAt ?? null,
          daysLeft: daysLeft(entry.expiresAt ?? null, now),
          source: 'manual' as const,
          ...(entry.note ? { note: entry.note } : {}),
        };
      }

      const key = `domain:${entry.domain.toLowerCase()}`;
      const cached = await cache.run(key, ttlMs, false, () => lookup(entry.domain));
      const result = cached.value;

      return {
        domain: entry.domain,
        registrar: result.registrar,
        expiresAt: result.expiresAt,
        daysLeft: daysLeft(result.expiresAt, now),
        source: result.source,
        ...(entry.note ? { note: entry.note } : {}),
      };
    }),
  );
}

export function createDomainLookup(
  fetchJson: FetchJson,
  whoisTimeoutMs = 8000,
): DomainLookup {
  return async (domain) => {
    try {
      const payload = await fetchJson(`https://rdap.org/domain/${encodeURIComponent(domain)}`, {
        schema: z.unknown(),
      });
      const parsed = parseRdap(payload);
      if (parsed.expiresAt) return { ...parsed, source: 'rdap' };
    } catch {
      // RDAP tidak tersedia untuk semua TLD; lanjut ke WHOIS.
    }

    try {
      const text = await queryWhois(domain, whoisTimeoutMs);
      return {
        expiresAt: parseWhoisExpiry(text),
        registrar: null,
        source: 'whois',
      };
    } catch {
      return { expiresAt: null, registrar: null, source: 'whois' };
    }
  };
}
