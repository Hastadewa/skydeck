import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';
import fastifyStatic from '@fastify/static';
import { fetchJson, UpstreamError } from './fetcher.js';
import type { Config } from './env.js';
import type { TtlCache } from './cache.js';
import { createTtlCache } from './cache.js';
import type { Providers } from './providers/index.js';
import { registerVercel } from './routes/vercel.js';
import { registerSupabase } from './routes/supabase.js';
import { registerCloudflare } from './routes/cloudflare.js';
import { registerDomains } from './routes/domains.js';
import { registerAuth } from './routes/auth.js';
import { registerSystem } from './routes/system.js';
import { createAuthGuard } from './auth/guard.js';
import { createDomainLookup, type DomainLookup } from './providers/domains/index.js';
import { createSystemSampler, type SystemSampler } from './system/sampler.js';

export interface BuildAppOptions {
  config: Config;
  providers: Providers;
  cache?: TtlCache;
  logger?: boolean;
  lookup?: DomainLookup;
  system?: SystemSampler;
  webDist?: string;
}

export function buildApp(opts: BuildAppOptions): FastifyInstance {
  const { config, providers, cache = createTtlCache(), logger = false, lookup } = opts;
  const app = Fastify({ logger });

  app.addHook('preHandler', createAuthGuard(config.authSecret));

  const webDist = opts.webDist ?? resolve(process.cwd(), 'apps/web/dist');
  const hasWebBuild = existsSync(join(webDist, 'index.html'));

  if (hasWebBuild) {
    void app.register(fastifyStatic, { root: webDist, prefix: '/' });

    app.setNotFoundHandler((request, reply) => {
      const path = request.url.split('?')[0] ?? '';
      if (path.startsWith('/api/')) {
        return reply
          .status(404)
          .send({ ok: false, error: { code: 'not_found', message: 'Endpoint tidak ditemukan' } });
      }

      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return reply
          .status(404)
          .send({ ok: false, error: { code: 'not_found', message: 'Halaman tidak ditemukan' } });
      }

      return reply.type('text/html').sendFile('index.html');
    });
  }

  app.get('/api/health', async () => ({ ok: true }));
  registerAuth(app, { config });

  registerVercel(app, { config, cache, providers });
  registerSupabase(app, { config, cache, providers });
  registerCloudflare(app, { config, cache, providers });
  registerDomains(app, { config, cache, providers, lookup: lookup ?? createDomainLookup(fetchJson) });

  const sampler = opts.system ?? createSystemSampler();
  registerSystem(app, { sample: () => sampler.sample() });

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
