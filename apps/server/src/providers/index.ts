import type {
  CloudflareInventory,
  DomainRow,
  SupabaseProjectRow,
  VercelProjectRow,
} from '@skydeck/shared';
import { createAccountStore, type AccountStore } from '../accounts/store.js';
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

export function createProviders(
  config: Config,
  _cache: TtlCache,
  accountStore?: AccountStore,
): Providers {
  const accounts = accountStore ?? createAccountStore(config);

  return {
    vercel: async () => {
      const list = await accounts.list('vercel');
      if (list.length === 0) {
        throw new UpstreamError('unauthorized', 'Token Vercel belum diisi');
      }

      const settled = await Promise.allSettled(
        list.map(async (account) => {
          const rows = await getVercelProjects({
            token: account.token,
            ...(account.teamId ? { teamId: account.teamId } : {}),
            fetchJson,
          });
          return rows.map((row) => ({
            ...row,
            accountId: account.id,
            accountLabel: account.label,
          }));
        }),
      );

      const merged: VercelProjectRow[] = [];
      let firstError: unknown = null;
      for (const result of settled) {
        if (result.status === 'fulfilled') merged.push(...result.value);
        else if (!firstError) firstError = result.reason;
      }

      if (merged.length === 0 && firstError) throw firstError;
      return merged;
    },
    supabase: async () => {
      const list = await accounts.list('supabase');
      if (list.length === 0) {
        throw new UpstreamError('unauthorized', 'Token Supabase belum diisi');
      }

      const settled = await Promise.allSettled(
        list.map(async (account) => {
          const rows = await getSupabaseProjects({
            token: account.token,
            fetchJson,
          });
          return rows.map((row) => ({
            ...row,
            accountId: account.id,
            accountLabel: account.label,
          }));
        }),
      );

      const merged: SupabaseProjectRow[] = [];
      let firstError: unknown = null;
      for (const result of settled) {
        if (result.status === 'fulfilled') merged.push(...result.value);
        else if (!firstError) firstError = result.reason;
      }

      if (merged.length === 0 && firstError) throw firstError;
      return merged;
    },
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
