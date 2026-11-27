import type { FastifyInstance } from 'fastify';
import { cached, isForce } from './helpers.js';
import type { Config } from '../env.js';
import type { TtlCache } from '../cache.js';
import type { TumbuhService } from '../providers/tumbuh.js';

export function registerTumbuh(
  app: FastifyInstance,
  { config, cache, tumbuh }: { config: Config; cache: TtlCache; tumbuh: TumbuhService },
): void {
  app.get('/api/platforms/tumbuh', async (request, reply) => {
    reply.header('cache-control', 'no-store');

    return cached({
      cache,
      key: 'platform:tumbuh',
      ttlMs: config.tumbuhCacheTtlMs ?? config.cacheTtlMs,
      force: isForce(app, request.query),
      load: () => tumbuh.overview(),
    });
  });
}
