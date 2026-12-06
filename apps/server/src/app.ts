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
import { registerMonitors } from './routes/monitors.js';
import { registerUsage } from './routes/usage.js';
import { registerTumbuh } from './routes/tumbuh.js';
import { registerLeads } from './routes/leads.js';
import { registerTraffic } from './routes/traffic.js';
import { registerCustomPlatforms } from './routes/platforms.js';
import { registerStorage } from './routes/storage.js';
import { registerAccounts } from './routes/accounts.js';
import { registerEnv } from './routes/env.js';
import { createAuthGuard } from './auth/guard.js';
import { createEnvReloader } from './env-store.js';
import { createAccountStore, type AccountStore } from './accounts/store.js';
import { createDomainLookup, type DomainLookup } from './providers/domains/index.js';
import type { DomainHealthChecker } from './providers/domains/health.js';
import {
  createSupabaseDetailService,
  type SupabaseDetailService,
} from './providers/supabase.js';
import { createMonitorService, type MonitorService } from './system/monitors.js';
import { createSystemSampler, type SystemSampler } from './system/sampler.js';
import { createUsageService, type UsageService } from './usage/index.js';
import { createStorageService, type StorageService } from './storage/index.js';
import { createTumbuhService, type TumbuhService } from './providers/tumbuh.js';
import type { TumbuhCrmStore } from './providers/tumbuh-crm.js';
import { createR2S3TrafficService, type TrafficService } from './providers/traffic.js';

export interface BuildAppOptions {
  config: Config;
  providers: Providers;
  accounts?: AccountStore;
  supabaseDetail?: SupabaseDetailService;
  monitors?: MonitorService;
  storage?: StorageService;
  cache?: TtlCache;
  logger?: boolean;
  lookup?: DomainLookup;
  healthChecker?: DomainHealthChecker;
  system?: SystemSampler;
  usage?: UsageService;
  tumbuh?: TumbuhService;
  tumbuhCrm?: TumbuhCrmStore;
  traffic?: TrafficService;
  envFile?: string;
  webDist?: string;
}

export function buildApp(opts: BuildAppOptions): FastifyInstance {
  const { config, providers, cache = createTtlCache(), logger = false, lookup } = opts;
  const app = Fastify({ logger });

  app.addHook('preHandler', createAuthGuard(config.authSecret));

  if (opts.envFile) {
    const reloader = createEnvReloader({ envFile: opts.envFile, config, cache });
    app.addHook('preHandler', async (request) => {
      if (request.url.startsWith('/api/')) {
        const force = request.url.includes('force=1');
        await reloader.sync(force);
      }
    });
  }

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

  const accounts = opts.accounts ?? createAccountStore(config);
  const supabaseDetail = opts.supabaseDetail ?? createSupabaseDetailService(accounts);

  app.get('/api/health', async () => ({ ok: true }));
  registerAuth(app, { config });
  registerAccounts(app, { accounts, cache });
  registerEnv(app, { config, accounts, cache, envFile: opts.envFile ?? resolve(process.cwd(), '.env') });

  registerVercel(app, { config, cache, providers });
  registerSupabase(app, { config, cache, providers, supabaseDetail });
  registerCloudflare(app, { config, cache, providers });
  registerDomains(app, {
    config,
    cache,
    providers,
    lookup: lookup ?? createDomainLookup(fetchJson),
    ...(opts.healthChecker ? { healthChecker: opts.healthChecker } : {}),
  });

  const sampler = opts.system ?? createSystemSampler();
  registerSystem(app, { sample: () => sampler.sample() });

  const monitors = opts.monitors ?? createMonitorService(config.monitorsFile || './monitors.json');
  registerMonitors(app, { config, cache, monitors });

  const usage = opts.usage ?? createUsageService(config, { accounts });
  registerUsage(app, { config, cache, usage });

  const tumbuh = opts.tumbuh ?? createTumbuhService(config);
  registerTumbuh(app, {
    config,
    cache,
    tumbuh,
    ...(opts.tumbuhCrm ? { crmStore: opts.tumbuhCrm } : {}),
  });
  registerCustomPlatforms(app, { file: config.platformsFile || './platforms.json' });

  const storage = opts.storage ?? createStorageService(config, { accounts });
  registerStorage(app, { cache, storage });

  registerLeads(app, {
    leadsFile: config.threadsLeadsFile || './threads-leads.json',
    authFile: config.threadsAuthFile || './threads-auth.json',
  });

  const traffic = opts.traffic ?? createR2S3TrafficService(config);
  registerTraffic(app, { config, cache, traffic });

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
