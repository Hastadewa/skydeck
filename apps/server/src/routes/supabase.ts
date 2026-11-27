import type { FastifyInstance } from 'fastify';
import { cached, isForce } from './helpers.js';
import type { Config } from '../env.js';
import type { Providers } from '../providers/index.js';
import type { SupabaseDetailService } from '../providers/supabase.js';
import type { TtlCache } from '../cache.js';

const SAFE_ID = /^[a-z0-9_-]{2,64}$/i;

export function registerSupabase(
  app: FastifyInstance,
  {
    config,
    cache,
    providers,
    supabaseDetail,
  }: {
    config: Config;
    cache: TtlCache;
    providers: Providers;
    supabaseDetail?: SupabaseDetailService;
  },
): void {
  app.get('/api/supabase', async (request) =>
    cached({
      cache,
      key: 'supabase',
      ttlMs: config.cacheTtlMs,
      force: isForce(app, request.query),
      load: () => providers.supabase(),
    }),
  );

  if (supabaseDetail) {
    app.get('/api/supabase/detail/:accountId/:projectId', async (request, reply) => {
      reply.header('cache-control', 'no-store');
      const { accountId, projectId } = request.params as {
        accountId: string;
        projectId: string;
      };

      if (!SAFE_ID.test(accountId) || !SAFE_ID.test(projectId)) {
        return reply.status(400).send({
          ok: false,
          error: { code: 'bad_request', message: 'ID project Supabase tidak valid' },
        });
      }

      return cached({
        cache,
        key: `supabase:detail:${accountId}:${projectId}`,
        ttlMs: config.cacheTtlMs,
        force: isForce(app, request.query),
        load: () => supabaseDetail.detail(accountId, projectId),
      });
    });
  }
}
