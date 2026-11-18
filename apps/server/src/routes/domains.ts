import { readFile } from 'node:fs/promises';
import type { FastifyInstance } from 'fastify';
import type { DomainEntry } from '@skydeck/shared';
import { cached } from './helpers.js';
import type { Config } from '../env.js';
import type { Providers } from '../providers/index.js';
import type { TtlCache } from '../cache.js';
import { getDomains, type DomainLookup } from '../providers/domains/index.js';

export async function readDomainEntries(file: string): Promise<DomainEntry[]> {
  try {
    const text = await readFile(file, 'utf8');
    const parsed: unknown = JSON.parse(text);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is DomainEntry =>
        Boolean(entry) && typeof entry === 'object' && typeof (entry as DomainEntry).domain === 'string',
    );
  } catch {
    return [];
  }
}

export function registerDomains(
  app: FastifyInstance,
  options: {
    config: Config;
    cache: TtlCache;
    providers: Providers;
    lookup: DomainLookup;
  },
): void {
  const { config, cache, providers, lookup } = options;

  app.get('/api/domains', async () => {
    return cached({
      cache,
      key: 'domains',
      ttlMs: config.cacheTtlMs,
      force: false,
      load: async () => {
        const [entries, cloudflare] = await Promise.all([
          readDomainEntries(config.domainsFile),
          providers.cloudflare().catch(() => ({ zones: [], records: [] })),
        ]);

        return getDomains({
          entries,
          zoneNames: cloudflare.zones.map((zone) => zone.name),
          cache,
          ttlMs: config.domainsCacheTtlMs,
          lookup,
        });
      },
    });
  });
}
