import { basename } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { EnvOverview } from '@skydeck/shared';
import type { AccountStore } from '../accounts/store.js';
import type { TtlCache } from '../cache.js';
import type { Config } from '../env.js';
import { buildEnvEntries, getManagedEnvSpec, persistEnvUpdates } from '../env-store.js';

const updateEnvSchema = z.object({
  updates: z.record(z.string(), z.string()),
});

const revealSchema = z.discriminatedUnion('target', [
  z.object({
    target: z.literal('env'),
    key: z.string().min(1),
  }),
  z.object({
    target: z.literal('account'),
    provider: z.enum(['supabase', 'vercel']),
    id: z.string().min(1),
  }),
]);

export function registerEnv(
  app: FastifyInstance,
  {
    config,
    accounts,
    cache,
    envFile,
  }: {
    config: Config;
    accounts: AccountStore;
    cache: TtlCache;
    envFile: string;
  },
): void {
  app.get('/api/env', async (_request, reply) => {
    reply.header('cache-control', 'no-store');
    const data: EnvOverview = {
      envFile: basename(envFile),
      entries: buildEnvEntries(config),
      accounts: await accounts.listPublic(),
    };
    return { ok: true, data, fetchedAt: new Date().toISOString() };
  });

  app.put('/api/env', async (request, reply) => {
    reply.header('cache-control', 'no-store');
    const parsed = updateEnvSchema.safeParse(request.body);
    if (!parsed.success || Object.keys(parsed.data.updates).length === 0) {
      return reply.status(400).send({
        ok: false,
        error: { code: 'bad_request', message: 'Tidak ada perubahan env yang dikirim' },
      });
    }

    const result = await persistEnvUpdates({
      envFile,
      config,
      cache,
      updates: parsed.data.updates,
    });

    if (!result.ok) {
      return reply.status(400).send({
        ok: false,
        error: { code: 'bad_request', message: result.message },
      });
    }

    const data: EnvOverview = {
      envFile: basename(envFile),
      entries: buildEnvEntries(config),
      accounts: await accounts.listPublic(),
    };
    return { ok: true, data, fetchedAt: new Date().toISOString() };
  });

  app.post('/api/env/reveal', async (request, reply) => {
    reply.header('cache-control', 'no-store');
    const parsed = revealSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        ok: false,
        error: { code: 'bad_request', message: 'Permintaan buka secret tidak valid' },
      });
    }

    if (parsed.data.target === 'env') {
      const spec = getManagedEnvSpec(parsed.data.key);
      if (!spec) {
        return reply.status(403).send({
          ok: false,
          error: { code: 'forbidden', message: 'Variabel ini tidak diizinkan dibuka lewat UI' },
        });
      }
      return {
        ok: true,
        data: { value: spec.read(config) },
        fetchedAt: new Date().toISOString(),
      };
    }

    const record = await accounts.get(parsed.data.provider, parsed.data.id);
    if (!record) {
      return reply.status(404).send({
        ok: false,
        error: { code: 'not_found', message: 'Akun tidak ditemukan' },
      });
    }

    return {
      ok: true,
      data: { value: record.token },
      fetchedAt: new Date().toISOString(),
    };
  });
}
