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

function requireToken(token: string, label: string): string {
  if (!token.trim()) {
    throw new UpstreamError('unauthorized', `Token ${label} belum diisi`);
  }
  return token;
}

export function createProviders(config: Config, _cache: TtlCache): Providers {
  return {
    vercel: () =>
      getVercelProjects({
        token: requireToken(config.vercelToken, 'Vercel'),
        ...(config.vercelTeamId ? { teamId: config.vercelTeamId } : {}),
        fetchJson,
      }),
    supabase: () =>
      getSupabaseProjects({ token: requireToken(config.supabaseToken, 'Supabase'), fetchJson }),
    cloudflare: () =>
      getCloudflareInventory({
        token: requireToken(config.cloudflareToken, 'Cloudflare'),
        fetchJson,
      }),
    domains: async () => {
      throw new UpstreamError('not_implemented', 'Belum diimplementasikan', 501);
    },
  };
}
