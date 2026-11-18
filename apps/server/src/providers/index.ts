import type {
  CloudflareInventory,
  DomainRow,
  SupabaseProjectRow,
  VercelProjectRow,
} from '@skydeck/shared';
import type { TtlCache } from '../cache.js';
import type { Config } from '../env.js';
import { UpstreamError } from '../fetcher.js';

export interface Providers {
  vercel(): Promise<VercelProjectRow[]>;
  supabase(): Promise<SupabaseProjectRow[]>;
  cloudflare(): Promise<CloudflareInventory>;
  domains(force: boolean): Promise<DomainRow[]>;
}

export function createProviders(_config: Config, _cache: TtlCache): Providers {
  const notImplemented = (): never => {
    throw new UpstreamError('not_implemented', 'Belum diimplementasikan', 501);
  };

  return {
    vercel: async () => notImplemented(),
    supabase: async () => notImplemented(),
    cloudflare: async () => notImplemented(),
    domains: async () => notImplemented(),
  };
}
