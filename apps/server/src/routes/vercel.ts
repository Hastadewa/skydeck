import type { FastifyInstance } from 'fastify';
import { cached, isForce } from './helpers.js';
import type { Config } from '../env.js';
import type { Providers } from '../providers/index.js';
import type { TtlCache } from '../cache.js';

export function registerVercel(
  app: FastifyInstance,
  { config, cache, providers }: { config: Config; cache: TtlCache; providers: Providers },
): void {
  app.get('/api/vercel', async (request) => {
    return cached({
      cache,
      key: 'vercel',
      ttlMs: config.cacheTtlMs,
      force: isForce(app, request.query),
      load: () => providers.vercel(),
    });
  });
}
