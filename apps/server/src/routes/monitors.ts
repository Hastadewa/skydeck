import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { cached, isForce } from './helpers.js';
import type { Config } from '../env.js';
import type { TtlCache } from '../cache.js';
import type { MonitorService } from '../system/monitors.js';

const addMonitorSchema = z.object({
  name: z.string().trim().min(1, 'Nama layanan wajib diisi').max(80),
  url: z
    .string()
    .trim()
    .url('URL tidak valid')
    .refine(
      (value) => value.startsWith('http://') || value.startsWith('https://'),
      'URL harus diawali http:// atau https://',
    ),
});

export function registerMonitors(
  app: FastifyInstance,
  {
    config,
    cache,
    monitors,
  }: { config: Config; cache: TtlCache; monitors: MonitorService },
): void {
  app.get('/api/monitors', async (request, reply) => {
    reply.header('cache-control', 'no-store');
    return cached({
      cache,
      key: 'monitors',
      ttlMs: config.cacheTtlMs,
      force: isForce(app, request.query),
      load: () => monitors.checkAll(),
    });
  });

  app.post('/api/monitors', async (request, reply) => {
    reply.header('cache-control', 'no-store');
    const parsed = addMonitorSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        ok: false,
        error: {
          code: 'bad_request',
          message: parsed.error.issues[0]?.message ?? 'Data monitor tidak valid',
        },
      });
    }

    const created = await monitors.add(parsed.data);
    cache.delete?.('monitors');
    return reply.status(201).send({ ok: true, data: created, fetchedAt: new Date().toISOString() });
  });

  app.delete('/api/monitors/:id', async (request, reply) => {
    reply.header('cache-control', 'no-store');
    const id = ((request.params as { id?: string }).id ?? '').trim();
    const removed = await monitors.remove(id);
    if (!removed) {
      return reply.status(404).send({
        ok: false,
        error: { code: 'not_found', message: 'Monitor tidak ditemukan' },
      });
    }

    cache.delete?.('monitors');
    return { ok: true, data: { deleted: true }, fetchedAt: new Date().toISOString() };
  });
}
