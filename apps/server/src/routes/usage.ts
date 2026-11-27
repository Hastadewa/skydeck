import type { FastifyInstance } from 'fastify';
import { cached, isForce } from './helpers.js';
import type { Config } from '../env.js';
import type { TtlCache } from '../cache.js';
import type { UsageService } from '../usage/index.js';

export function registerUsage(
  app: FastifyInstance,
  { config, cache, usage }: { config: Config; cache: TtlCache; usage: UsageService },
): void {
  app.get('/api/usage', async (request, reply) => {
    reply.header('cache-control', 'no-store');

    return cached({
      cache,
      key: 'usage',
      ttlMs: config.usageCacheTtlMs,
      force: isForce(app, request.query),
      load: () => usage.report(),
    });
  });
}
