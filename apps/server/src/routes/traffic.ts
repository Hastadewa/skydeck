import type { FastifyInstance } from 'fastify';
import type { TtlCache } from '../cache.js';
import type { Config } from '../env.js';
import { fetchGscOverview } from '../providers/gsc.js';
import { checkSeoHealth } from '../providers/seo-health.js';
import { clampTrafficDays, type TrafficService } from '../providers/traffic.js';
import { cached, isForce } from './helpers.js';

export function registerTraffic(
  app: FastifyInstance,
  {
    config,
    cache,
    traffic,
    fetchFn = fetch,
  }: {
    config: Config;
    cache: TtlCache;
    traffic: TrafficService;
    fetchFn?: typeof fetch;
  },
): void {
  app.get('/api/traffic', async (request, reply) => {
    reply.header('cache-control', 'no-store');
    const query = request.query as { days?: unknown };
    const days = clampTrafficDays(query?.days, 30);

    return cached({
      cache,
      key: `traffic:${days}`,
      ttlMs: config.cacheTtlMs,
      force: isForce(app, request.query),
      load: () => traffic.overview(days),
    });
  });

  app.get('/api/traffic/gsc', async (request, reply) => {
    reply.header('cache-control', 'no-store');
    const query = request.query as { days?: unknown };
    const days = clampTrafficDays(query?.days, 28);

    return cached({
      cache,
      key: `traffic:gsc:${days}`,
      ttlMs: config.usageCacheTtlMs,
      force: isForce(app, request.query),
      load: () =>
        fetchGscOverview({
          ...(config.gscSiteUrl ? { siteUrl: config.gscSiteUrl } : {}),
          ...(config.gscClientEmail ? { clientEmail: config.gscClientEmail } : {}),
          ...(config.gscPrivateKey ? { privateKey: config.gscPrivateKey } : {}),
          days,
          fetchFn,
        }),
    });
  });

  app.get('/api/traffic/seo', async (request, reply) => {
    reply.header('cache-control', 'no-store');

    return cached({
      cache,
      key: 'traffic:seo',
      ttlMs: config.domainsCacheTtlMs,
      force: isForce(app, request.query),
      load: () => checkSeoHealth({ fetchFn }),
    });
  });
}
