import type { FastifyInstance } from 'fastify';
import {
  addKeywordToState,
  addLeadToState,
  createKeywordSchema,
  createLeadSchema,
  createThreadsLeadsFileStore,
  deleteKeywordFromState,
  deleteLeadFromState,
  updateKeywordInState,
  updateKeywordSchema,
  updateLeadInState,
  updateLeadSchema,
  updateSettingsInState,
  updateSettingsSchema,
  type ThreadsLeadsStore,
} from '../providers/threads-leads.js';
import {
  createThreadsAuthFileStore,
  getThreadsMe,
  listOwnThreadsPosts,
  listPostReplies,
  publishThreadsPost,
  publishThreadsPostSchema,
  refreshThreadsToken,
  replyThreadsPostSchema,
  replyToOwnThread,
  saveThreadsTokenSchema,
  toThreadsConnectionStatus,
  type FetchLike,
  type StoredThreadsAuth,
  type ThreadsAuthStore,
} from '../providers/threads-api.js';

export interface LeadsRouteOptions {
  leadsFile?: string;
  authFile?: string;
  leadsStore?: ThreadsLeadsStore;
  authStore?: ThreadsAuthStore;
  fetchFn?: FetchLike;
}

export function registerLeads(app: FastifyInstance, opts: LeadsRouteOptions): void {
  const leadsStore =
    opts.leadsStore ?? createThreadsLeadsFileStore(opts.leadsFile || './threads-leads.json');
  const authStore =
    opts.authStore ?? createThreadsAuthFileStore(opts.authFile || './threads-auth.json');
  const fetchFn = opts.fetchFn ?? fetch;

  app.get('/api/leads', async (_req, reply) => {
    reply.header('cache-control', 'no-store');
    const data = await leadsStore.get();
    return { ok: true, data, fetchedAt: new Date().toISOString() };
  });

  app.post('/api/leads', async (request, reply) => {
    reply.header('cache-control', 'no-store');
    const parsed = createLeadSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      return reply.status(400).send({
        ok: false,
        error: {
          code: 'bad_request',
          message: parsed.error.issues[0]?.message ?? 'Data lead tidak valid',
        },
      });
    }
    const current = await leadsStore.get();
    try {
      const { next, lead } = addLeadToState(current, parsed.data);
      await leadsStore.save(next);
      return { ok: true, data: lead, fetchedAt: new Date().toISOString() };
    } catch (err) {
      return reply.status(400).send({
        ok: false,
        error: {
          code: 'bad_request',
          message: err instanceof Error ? err.message : 'Format link/username tidak valid',
        },
      });
    }
  });

  app.patch<{ Params: { id: string } }>('/api/leads/:id', async (request, reply) => {
    reply.header('cache-control', 'no-store');
    const parsed = updateLeadSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      return reply.status(400).send({
        ok: false,
        error: {
          code: 'bad_request',
          message: parsed.error.issues[0]?.message ?? 'Perubahan lead tidak valid',
        },
      });
    }
    const current = await leadsStore.get();
    const { next, lead } = updateLeadInState(current, request.params.id, parsed.data);
    if (!lead) {
      return reply
        .status(404)
        .send({ ok: false, error: { code: 'not_found', message: 'Lead tidak ditemukan' } });
    }
    await leadsStore.save(next);
    return { ok: true, data: lead, fetchedAt: new Date().toISOString() };
  });

  app.delete<{ Params: { id: string } }>('/api/leads/:id', async (request, reply) => {
    reply.header('cache-control', 'no-store');
    const current = await leadsStore.get();
    const { next, deleted } = deleteLeadFromState(current, request.params.id);
    if (!deleted) {
      return reply
        .status(404)
        .send({ ok: false, error: { code: 'not_found', message: 'Lead tidak ditemukan' } });
    }
    await leadsStore.save(next);
    return { ok: true, data: { deleted: true }, fetchedAt: new Date().toISOString() };
  });

  app.post('/api/leads/keywords', async (request, reply) => {
    reply.header('cache-control', 'no-store');
    const parsed = createKeywordSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      return reply.status(400).send({
        ok: false,
        error: {
          code: 'bad_request',
          message: parsed.error.issues[0]?.message ?? 'Keyword tidak valid',
        },
      });
    }
    const current = await leadsStore.get();
    const { next, keyword } = addKeywordToState(current, parsed.data);
    await leadsStore.save(next);
    return { ok: true, data: keyword, fetchedAt: new Date().toISOString() };
  });

  app.patch<{ Params: { id: string } }>('/api/leads/keywords/:id', async (request, reply) => {
    reply.header('cache-control', 'no-store');
    const parsed = updateKeywordSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      return reply.status(400).send({
        ok: false,
        error: {
          code: 'bad_request',
          message: parsed.error.issues[0]?.message ?? 'Update keyword tidak valid',
        },
      });
    }
    const current = await leadsStore.get();
    const { next, keyword } = updateKeywordInState(current, request.params.id, parsed.data);
    if (!keyword) {
      return reply
        .status(404)
        .send({ ok: false, error: { code: 'not_found', message: 'Keyword tidak ditemukan' } });
    }
    await leadsStore.save(next);
    return { ok: true, data: keyword, fetchedAt: new Date().toISOString() };
  });

  app.delete<{ Params: { id: string } }>('/api/leads/keywords/:id', async (request, reply) => {
    reply.header('cache-control', 'no-store');
    const current = await leadsStore.get();
    const { next, deleted } = deleteKeywordFromState(current, request.params.id);
    if (!deleted) {
      return reply
        .status(404)
        .send({ ok: false, error: { code: 'not_found', message: 'Keyword tidak ditemukan' } });
    }
    await leadsStore.save(next);
    return { ok: true, data: { deleted: true }, fetchedAt: new Date().toISOString() };
  });

  app.put('/api/leads/settings', async (request, reply) => {
    reply.header('cache-control', 'no-store');
    const parsed = updateSettingsSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      return reply.status(400).send({
        ok: false,
        error: {
          code: 'bad_request',
          message: parsed.error.issues[0]?.message ?? 'Pengaturan leads tidak valid',
        },
      });
    }
    const current = await leadsStore.get();
    const next = updateSettingsInState(current, parsed.data);
    await leadsStore.save(next);
    return { ok: true, data: next, fetchedAt: new Date().toISOString() };
  });

  // Threads Development Mode API (0 App Review — Threads Tester account)
  app.get('/api/leads/threads/status', async (_req, reply) => {
    reply.header('cache-control', 'no-store');
    const auth = await authStore.get();
    return {
      ok: true,
      data: toThreadsConnectionStatus(auth),
      fetchedAt: new Date().toISOString(),
    };
  });

  app.put('/api/leads/threads/token', async (request, reply) => {
    reply.header('cache-control', 'no-store');
    const parsed = saveThreadsTokenSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      return reply.status(400).send({
        ok: false,
        error: {
          code: 'bad_request',
          message: parsed.error.issues[0]?.message ?? 'Token Threads tidak valid',
        },
      });
    }
    try {
      const me = await getThreadsMe(parsed.data.accessToken, fetchFn);
      const stored: StoredThreadsAuth = {
        accessToken: parsed.data.accessToken,
        userId: me.id,
        username: me.username,
        ...(me.name ? { name: me.name } : {}),
        ...(me.profilePictureUrl ? { profilePictureUrl: me.profilePictureUrl } : {}),
        connectedAt: new Date().toISOString(),
      };
      await authStore.save(stored);
      return {
        ok: true,
        data: toThreadsConnectionStatus(stored),
        fetchedAt: new Date().toISOString(),
      };
    } catch (err) {
      return reply.status(400).send({
        ok: false,
        error: {
          code: 'threads_auth_failed',
          message: err instanceof Error ? err.message : 'Token Threads ditolak oleh Meta.',
        },
      });
    }
  });

  app.delete('/api/leads/threads/token', async (_req, reply) => {
    reply.header('cache-control', 'no-store');
    await authStore.save(null);
    return { ok: true, data: { connected: false }, fetchedAt: new Date().toISOString() };
  });

  app.post('/api/leads/threads/refresh', async (_req, reply) => {
    reply.header('cache-control', 'no-store');
    const auth = await authStore.get();
    if (!auth) {
      return reply.status(400).send({
        ok: false,
        error: { code: 'not_connected', message: 'Akun Threads belum dihubungkan.' },
      });
    }
    try {
      const refreshed = await refreshThreadsToken(auth.accessToken, fetchFn);
      const next: StoredThreadsAuth = {
        ...auth,
        accessToken: refreshed.accessToken,
        ...(refreshed.expiresAt ? { expiresAt: refreshed.expiresAt } : {}),
      };
      await authStore.save(next);
      return {
        ok: true,
        data: toThreadsConnectionStatus(next),
        fetchedAt: new Date().toISOString(),
      };
    } catch (err) {
      return reply.status(502).send({
        ok: false,
        error: {
          code: 'threads_refresh_failed',
          message: err instanceof Error ? err.message : 'Gagal memperpanjang token Threads.',
        },
      });
    }
  });

  app.get('/api/leads/threads/posts', async (_req, reply) => {
    reply.header('cache-control', 'no-store');
    const auth = await authStore.get();
    if (!auth) {
      return reply.status(400).send({
        ok: false,
        error: { code: 'not_connected', message: 'Hubungkan token Threads dulu.' },
      });
    }
    try {
      const posts = await listOwnThreadsPosts(auth.accessToken, 20, fetchFn);
      return { ok: true, data: posts, fetchedAt: new Date().toISOString() };
    } catch (err) {
      return reply.status(502).send({
        ok: false,
        error: {
          code: 'threads_upstream',
          message: err instanceof Error ? err.message : 'Gagal memuat postingan Threads.',
        },
      });
    }
  });

  app.get<{ Params: { postId: string } }>(
    '/api/leads/threads/posts/:postId/replies',
    async (request, reply) => {
      reply.header('cache-control', 'no-store');
      const auth = await authStore.get();
      if (!auth) {
        return reply.status(400).send({
          ok: false,
          error: { code: 'not_connected', message: 'Hubungkan token Threads dulu.' },
        });
      }
      try {
        const replies = await listPostReplies(auth.accessToken, request.params.postId, fetchFn);
        return { ok: true, data: replies, fetchedAt: new Date().toISOString() };
      } catch (err) {
        return reply.status(502).send({
          ok: false,
          error: {
            code: 'threads_upstream',
            message: err instanceof Error ? err.message : 'Gagal memuat komentar Threads.',
          },
        });
      }
    },
  );

  app.post('/api/leads/threads/publish', async (request, reply) => {
    reply.header('cache-control', 'no-store');
    const auth = await authStore.get();
    if (!auth) {
      return reply.status(400).send({
        ok: false,
        error: { code: 'not_connected', message: 'Hubungkan token Threads dulu.' },
      });
    }
    const parsed = publishThreadsPostSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      return reply.status(400).send({
        ok: false,
        error: {
          code: 'bad_request',
          message: parsed.error.issues[0]?.message ?? 'Teks postingan tidak valid',
        },
      });
    }
    try {
      const published = await publishThreadsPost(auth.accessToken, auth.userId, parsed.data.text, fetchFn);
      return { ok: true, data: published, fetchedAt: new Date().toISOString() };
    } catch (err) {
      return reply.status(502).send({
        ok: false,
        error: {
          code: 'threads_publish_failed',
          message: err instanceof Error ? err.message : 'Gagal mempublikasikan post Threads.',
        },
      });
    }
  });

  app.post('/api/leads/threads/reply', async (request, reply) => {
    reply.header('cache-control', 'no-store');
    const auth = await authStore.get();
    if (!auth) {
      return reply.status(400).send({
        ok: false,
        error: { code: 'not_connected', message: 'Hubungkan token Threads dulu.' },
      });
    }
    const parsed = replyThreadsPostSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      return reply.status(400).send({
        ok: false,
        error: {
          code: 'bad_request',
          message: parsed.error.issues[0]?.message ?? 'Balasan tidak valid',
        },
      });
    }
    try {
      const published = await replyToOwnThread(
        auth.accessToken,
        auth.userId,
        parsed.data.replyToId,
        parsed.data.text,
        fetchFn,
      );
      return { ok: true, data: published, fetchedAt: new Date().toISOString() };
    } catch (err) {
      return reply.status(502).send({
        ok: false,
        error: {
          code: 'threads_reply_failed',
          message: err instanceof Error ? err.message : 'Gagal mengirim balasan Threads.',
        },
      });
    }
  });
}
