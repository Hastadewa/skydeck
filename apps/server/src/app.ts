import Fastify, { type FastifyInstance } from 'fastify';
import { UpstreamError } from './fetcher.js';
import type { Config } from './env.js';
import type { TtlCache } from './cache.js';
import { createTtlCache } from './cache.js';
import type { Providers } from './providers/index.js';
import { registerVercel } from './routes/vercel.js';
import { registerSupabase } from './routes/supabase.js';
import { registerCloudflare } from './routes/cloudflare.js';

export interface BuildAppOptions {
  config: Config;
  providers: Providers;
  cache?: TtlCache;
  logger?: boolean;
}

export function buildApp({
  config,
  providers,
  cache = createTtlCache(),
  logger = false,
}: BuildAppOptions): FastifyInstance {
  const app = Fastify({ logger });

  app.get('/api/health', async () => ({ ok: true }));

  registerVercel(app, { config, cache, providers });
  registerSupabase(app, { config, cache, providers });
  registerCloudflare(app, { config, cache, providers });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof UpstreamError) {
      const status = error.code === 'timeout' ? 504 : 502;
      return reply.status(status).send({
        ok: false,
        error: { code: error.code, message: error.message },
      });
    }

    request.log.error(error);
    return reply
      .status(500)
      .send({ ok: false, error: { code: 'internal', message: 'Terjadi kesalahan' } });
  });

  return app;
}
