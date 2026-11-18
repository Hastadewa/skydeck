import type { FastifyInstance } from 'fastify';
import type { ApiResponse } from '@skydeck/shared';
import type { TtlCache } from '../cache.js';

export interface CacheRouteOptions<T> {
  cache: TtlCache;
  key: string;
  ttlMs: number;
  force: boolean;
  load: () => Promise<T>;
}

export async function cached<T>({
  cache,
  key,
  ttlMs,
  force,
  load,
}: CacheRouteOptions<T>): Promise<ApiResponse<T>> {
  const entry = await cache.run(key, ttlMs, force, load);
  return { ok: true, data: entry.value, fetchedAt: entry.fetchedAt };
}

export function isForce(app: FastifyInstance, query: unknown): boolean {
  return Boolean(query && typeof query === 'object' && (query as { force?: string }).force === '1');
}
