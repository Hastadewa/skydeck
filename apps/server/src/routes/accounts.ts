import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { AccountStore } from '../accounts/store.js';
import type { TtlCache } from '../cache.js';

const addAccountSchema = z.object({
  provider: z.enum(['supabase', 'vercel']),
  label: z.string().trim().min(1, 'Label akun wajib diisi').max(60),
  token: z.string().trim().min(4, 'Token terlalu pendek').max(512),
  teamId: z.string().trim().max(120).optional(),
});

const paramsSchema = z.object({
  provider: z.enum(['supabase', 'vercel']),
  id: z.string().min(1).max(80),
});

function invalidateProviderCaches(cache: TtlCache, provider: 'supabase' | 'vercel'): void {
  cache.delete?.(provider);
  cache.delete?.('usage');
  if (provider === 'supabase') {
    cache.deletePrefix?.('supabase:detail:');
  }
}

export function registerAccounts(
  app: FastifyInstance,
  { accounts, cache }: { accounts: AccountStore; cache: TtlCache },
): void {
  app.get('/api/accounts', async (_request, reply) => {
    reply.header('cache-control', 'no-store');
    const data = await accounts.listPublic();
    return { ok: true, data, fetchedAt: new Date().toISOString() };
  });

  app.post('/api/accounts', async (request, reply) => {
    reply.header('cache-control', 'no-store');
    const parsed = addAccountSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        ok: false,
        error: {
          code: 'bad_request',
          message: parsed.error.issues[0]?.message ?? 'Data akun tidak valid',
        },
      });
    }

    const created = await accounts.add({
      provider: parsed.data.provider,
      label: parsed.data.label,
      token: parsed.data.token,
      ...(parsed.data.teamId ? { teamId: parsed.data.teamId } : {}),
    });

    invalidateProviderCaches(cache, parsed.data.provider);
    return reply.status(201).send({ ok: true, data: created, fetchedAt: new Date().toISOString() });
  });

  app.delete('/api/accounts/:provider/:id', async (request, reply) => {
    reply.header('cache-control', 'no-store');
    const parsed = paramsSchema.safeParse(request.params);
    if (!parsed.success) {
      return reply.status(400).send({
        ok: false,
        error: { code: 'bad_request', message: 'Parameter akun tidak valid' },
      });
    }

    const result = await accounts.remove(parsed.data.provider, parsed.data.id);
    if (result === 'readonly') {
      return reply.status(400).send({
        ok: false,
        error: { code: 'readonly', message: 'Akun dari .env tidak bisa dihapus lewat UI' },
      });
    }
    if (result === 'not_found') {
      return reply.status(404).send({
        ok: false,
        error: { code: 'not_found', message: 'Akun tidak ditemukan' },
      });
    }

    invalidateProviderCaches(cache, parsed.data.provider);
    return { ok: true, data: { deleted: true }, fetchedAt: new Date().toISOString() };
  });
}
