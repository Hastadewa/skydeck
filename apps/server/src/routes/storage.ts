import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { cached, isForce } from './helpers.js';
import type { TtlCache } from '../cache.js';
import type { StorageService } from '../storage/index.js';

const STORAGE_TTL_MS = 10 * 60_000;

const addBucketSchema = z
  .object({
    label: z.string().trim().min(1, 'Label bucket wajib diisi').max(80),
    kind: z.enum(['r2', 's3']).default('r2'),
    accountId: z.string().trim().max(120).optional(),
    endpoint: z.string().trim().max(300).optional(),
    bucket: z.string().trim().min(1, 'Nama bucket wajib diisi').max(120),
    region: z.string().trim().max(60).optional(),
    accessKeyId: z.string().trim().min(4, 'Access Key ID wajib diisi').max(256),
    secretAccessKey: z.string().trim().min(4, 'Secret Access Key wajib diisi').max(512),
    quotaGb: z.coerce.number().positive().nullable().optional(),
  })
  .refine(
    (data) =>
      (data.kind === 'r2' && Boolean(data.accountId?.trim())) ||
      Boolean(data.endpoint?.trim()?.startsWith('http')),
    'Untuk Cloudflare R2 isi Account ID, atau isi Endpoint URL (https://...) untuk S3/MinIO',
  );

export function registerStorage(
  app: FastifyInstance,
  { cache, storage }: { cache: TtlCache; storage: StorageService },
): void {
  app.get('/api/storage', async (request, reply) => {
    reply.header('cache-control', 'no-store');
    return cached({
      cache,
      key: 'storage',
      ttlMs: STORAGE_TTL_MS,
      force: isForce(app, request.query),
      load: () => storage.overview(),
    });
  });

  app.post('/api/storage/buckets', async (request, reply) => {
    reply.header('cache-control', 'no-store');
    const parsed = addBucketSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        ok: false,
        error: {
          code: 'bad_request',
          message: parsed.error.issues[0]?.message ?? 'Data bucket tidak valid',
        },
      });
    }

    const created = await storage.addBucket({
      label: parsed.data.label,
      kind: parsed.data.kind,
      ...(parsed.data.accountId ? { accountId: parsed.data.accountId } : {}),
      ...(parsed.data.endpoint ? { endpoint: parsed.data.endpoint } : {}),
      bucket: parsed.data.bucket,
      ...(parsed.data.region ? { region: parsed.data.region } : {}),
      accessKeyId: parsed.data.accessKeyId,
      secretAccessKey: parsed.data.secretAccessKey,
      ...(parsed.data.quotaGb !== undefined ? { quotaGb: parsed.data.quotaGb } : {}),
    });

    cache.delete?.('storage');
    return reply.status(201).send({ ok: true, data: created, fetchedAt: new Date().toISOString() });
  });

  app.delete('/api/storage/buckets/:id', async (request, reply) => {
    reply.header('cache-control', 'no-store');
    const id = ((request.params as { id?: string }).id ?? '').trim();
    const removed = await storage.removeBucket(id);
    if (!removed) {
      return reply.status(404).send({
        ok: false,
        error: { code: 'not_found', message: 'Bucket tidak ditemukan' },
      });
    }

    cache.delete?.('storage');
    return { ok: true, data: { deleted: true }, fetchedAt: new Date().toISOString() };
  });
}
