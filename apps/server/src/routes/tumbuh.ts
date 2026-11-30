import type { FastifyInstance } from 'fastify';
import { cached, isForce } from './helpers.js';
import type { Config } from '../env.js';
import type { TtlCache } from '../cache.js';
import type { TumbuhService } from '../providers/tumbuh.js';
import {
  createTumbuhCrmStore,
  tumbuhCrmUpsertSchema,
  type TumbuhCrmStore,
} from '../providers/tumbuh-crm.js';
import { signS3GetHeaders } from '../storage/s3.js';

const SAFE_LOGO_PATH = /^logos\/[a-z0-9-]{1,64}\/[a-z0-9._-]{1,64}$/i;
const SAFE_PHOTO_PATH =
  /^(?:tutors\/[a-z0-9._-]{1,64}\/reports\/|[0-9a-f-]{36}\/(?:reports\/)?)[a-z0-9._/-]{1,160}\.(?:webp|png|jpe?g|gif|avif)$/i;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function registerTumbuh(
  app: FastifyInstance,
  {
    config,
    cache,
    tumbuh,
    crmStore,
    fetchFn = fetch,
  }: {
    config: Config;
    cache: TtlCache;
    tumbuh: TumbuhService;
    crmStore?: TumbuhCrmStore;
    fetchFn?: typeof fetch;
  },
): void {
  const crm = crmStore ?? createTumbuhCrmStore(config.tumbuhCrmFile || './tumbuh-crm.json');
  app.get('/api/platforms/tumbuh', async (request, reply) => {
    reply.header('cache-control', 'no-store');

    return cached({
      cache,
      key: 'platform:tumbuh',
      ttlMs: config.tumbuhCacheTtlMs ?? config.cacheTtlMs,
      force: isForce(app, request.query),
      load: () => tumbuh.overview(),
    });
  });

  app.get('/api/platforms/tumbuh/users/:userId', async (request, reply) => {
    reply.header('cache-control', 'no-store');
    const userId = ((request.params as { userId?: string }).userId ?? '').trim();
    if (!UUID_REGEX.test(userId)) {
      return reply.status(400).send({
        ok: false,
        error: { code: 'bad_request', message: 'ID user tidak valid' },
      });
    }
    if (!tumbuh.userDetail) {
      return reply.status(501).send({
        ok: false,
        error: { code: 'not_implemented', message: 'Detail user tidak tersedia' },
      });
    }

    return cached({
      cache,
      key: `platform:tumbuh:user:${userId}`,
      ttlMs: config.tumbuhCacheTtlMs ?? config.cacheTtlMs,
      force: isForce(app, request.query),
      load: () => tumbuh.userDetail!(userId),
    });
  });

  app.get('/api/platforms/tumbuh/crm', async (_request, reply) => {
    reply.header('cache-control', 'no-store');
    const data = await crm.list();
    return { ok: true, data, fetchedAt: new Date().toISOString() };
  });

  app.put('/api/platforms/tumbuh/crm/:userId', async (request, reply) => {
    reply.header('cache-control', 'no-store');
    const userId = ((request.params as { userId?: string }).userId ?? '').trim();
    if (!UUID_REGEX.test(userId)) {
      return reply.status(400).send({
        ok: false,
        error: { code: 'bad_request', message: 'ID user tidak valid' },
      });
    }

    const parsed = tumbuhCrmUpsertSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      return reply.status(400).send({
        ok: false,
        error: {
          code: 'bad_request',
          message: parsed.error.issues[0]?.message ?? 'Data CRM tidak valid',
        },
      });
    }

    const record = await crm.upsert(userId, parsed.data);
    return {
      ok: true,
      data: record ?? { deleted: true, userId },
      fetchedAt: new Date().toISOString(),
    };
  });

  app.get('/api/platforms/tumbuh/logo', async (request, reply) => {
    const rawPath = ((request.query as { path?: unknown })?.path ?? '').toString().trim();
    if (!SAFE_LOGO_PATH.test(rawPath) || rawPath.includes('..')) {
      reply.header('cache-control', 'no-store');
      return reply.status(400).send({
        ok: false,
        error: { code: 'bad_request', message: 'Path logo tidak valid' },
      });
    }

    const accountId = config.r2AccountId?.trim() ?? '';
    const accessKeyId = config.r2AccessKeyId?.trim() ?? '';
    const secretAccessKey = config.r2SecretAccessKey?.trim() ?? '';
    if (!accountId || !accessKeyId || !secretAccessKey) {
      reply.header('cache-control', 'no-store');
      return reply.status(404).send({
        ok: false,
        error: { code: 'not_found', message: 'R2 belum dikonfigurasi' },
      });
    }

    const url = new URL(`https://${accountId}.r2.cloudflarestorage.com/tumbuh/${rawPath}`);
    const headers = signS3GetHeaders({
      url,
      accessKeyId,
      secretAccessKey,
      region: 'auto',
    });

    try {
      const upstream = await fetchFn(url.toString(), {
        method: 'GET',
        headers,
        signal: AbortSignal.timeout(8_000),
      });

      if (!upstream.ok) {
        reply.header('cache-control', 'no-store');
        return reply.status(upstream.status === 404 ? 404 : 502).send({
          ok: false,
          error: { code: 'not_found', message: 'Logo tidak ditemukan' },
        });
      }

      const contentType = upstream.headers.get('content-type') || 'image/webp';
      const buffer = Buffer.from(await upstream.arrayBuffer());
      reply.header('content-type', contentType);
      reply.header('cache-control', 'private, max-age=2592000, immutable');
      return reply.send(buffer);
    } catch {
      reply.header('cache-control', 'no-store');
      return reply.status(502).send({
        ok: false,
        error: { code: 'upstream_error', message: 'Gagal memuat logo dari R2' },
      });
    }
  });

  app.get('/api/platforms/tumbuh/photo', async (request, reply) => {
    const rawPath = ((request.query as { path?: unknown })?.path ?? '').toString().trim();
    if (!SAFE_PHOTO_PATH.test(rawPath) || rawPath.includes('..')) {
      reply.header('cache-control', 'no-store');
      return reply.status(400).send({
        ok: false,
        error: { code: 'bad_request', message: 'Path foto tidak valid' },
      });
    }

    const accountId = config.r2AccountId?.trim() ?? '';
    const accessKeyId = config.r2AccessKeyId?.trim() ?? '';
    const secretAccessKey = config.r2SecretAccessKey?.trim() ?? '';
    if (!accountId || !accessKeyId || !secretAccessKey) {
      reply.header('cache-control', 'no-store');
      return reply.status(404).send({
        ok: false,
        error: { code: 'not_found', message: 'R2 belum dikonfigurasi' },
      });
    }

    const url = new URL(`https://${accountId}.r2.cloudflarestorage.com/tumbuh/${rawPath}`);
    const headers = signS3GetHeaders({
      url,
      accessKeyId,
      secretAccessKey,
      region: 'auto',
    });

    try {
      const upstream = await fetchFn(url.toString(), {
        method: 'GET',
        headers,
        signal: AbortSignal.timeout(10_000),
      });

      if (!upstream.ok) {
        reply.header('cache-control', 'no-store');
        return reply.status(upstream.status === 404 ? 404 : 502).send({
          ok: false,
          error: { code: 'not_found', message: 'Foto tidak ditemukan' },
        });
      }

      const contentType = upstream.headers.get('content-type') || 'image/webp';
      const buffer = Buffer.from(await upstream.arrayBuffer());
      reply.header('content-type', contentType);
      reply.header('cache-control', 'private, max-age=2592000, immutable');
      return reply.send(buffer);
    } catch {
      reply.header('cache-control', 'no-store');
      return reply.status(502).send({
        ok: false,
        error: { code: 'upstream_error', message: 'Gagal memuat foto dari R2' },
      });
    }
  });
}
