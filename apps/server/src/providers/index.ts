import type {
  CloudflareInventory,
  DomainRow,
  SupabaseProjectRow,
  VercelProjectRow,
} from '@skydeck/shared';
import type { TtlCache } from '../cache.js';
import type { Config } from '../env.js';
import { fetchJson, UpstreamError } from '../fetcher.js';
import { getVercelProjects } from './vercel.js';
import { getSupabaseProjects } from './supabase.js';
import { getCloudflareInventory } from './cloudflare.js';

export interface Providers {
  vercel(): Promise<VercelProjectRow[]>;
  supabase(): Promise<SupabaseProjectRow[]>;
  cloudflare(): Promise<CloudflareInventory>;
  domains(force: boolean): Promise<DomainRow[]>;
}

export function createProviders(config: Config, _cache: TtlCache): Providers {
  const notImplemented = (): never => {
    throw new UpstreamError('not_implemented', 'Belum diimplementasikan', 501);
  };

  return {
    vercel: () =>
      getVercelProjects({
        token: config.vercelToken,
        ...(config.vercelTeamId ? { teamId: config.vercelTeamId } : {}),
        fetchJson,
      }),
    supabase: () => getSupabaseProjects({ token: config.supabaseToken, fetchJson }),
    cloudflare: () => getCloudflareInventory({ token: config.cloudflareToken, fetchJson }),
    domains: async () => notImplemented(),
  };
}
