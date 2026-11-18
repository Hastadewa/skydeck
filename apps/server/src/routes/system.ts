import type { FastifyInstance } from 'fastify';
import type { SystemMetrics } from '@skydeck/shared';

export function registerSystem(
  app: FastifyInstance,
  { sample }: { sample: () => Promise<SystemMetrics> },
): void {
  app.get('/api/system', async (_request, reply) => {
    reply.header('cache-control', 'no-store');
    return { ok: true, data: await sample(), fetchedAt: new Date().toISOString() };
  });
}
