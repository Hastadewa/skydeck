import type { FastifyInstance } from 'fastify';
import { cached, isForce } from './helpers.js';
import type { Config } from '../env.js';
import type { Providers } from '../providers/index.js';
import type { TtlCache } from '../cache.js';

export function registerCloudflare(
  app: FastifyInstance,
  { config, cache, providers }: { config: Config; cache: TtlCache; providers: Providers },
): void {
  app.get('/api/cloudflare', async (request) =>
    cached({
      cache,
      key: 'cloudflare',
      ttlMs: config.cacheTtlMs,
      force: isForce(app, request.query),
      load: () => providers.cloudflare(),
    }),
  );
}
