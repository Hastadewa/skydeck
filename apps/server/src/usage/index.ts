import type { ProviderUsage, UsageReport } from '@skydeck/shared';
import { createAccountStore, type AccountStore } from '../accounts/store.js';
import { fetchJson, UpstreamError, type FetchJson } from '../fetcher.js';
import type { Config } from '../env.js';
import { getSupabaseUsage } from './supabase.js';

export interface UsageService {
  report(): Promise<UsageReport>;
}

function failure(
  provider: ProviderUsage['provider'],
  periodLabel: string,
  error: unknown,
  meta?: { accountId?: string; accountLabel?: string },
): ProviderUsage {
  return {
    provider,
    ...(meta?.accountId ? { accountId: meta.accountId } : {}),
    ...(meta?.accountLabel ? { accountLabel: meta.accountLabel } : {}),
    plan: null,
    available: false,
    error: error instanceof UpstreamError ? error.message : 'Gagal membaca pemakaian',
    periodLabel,
    metrics: [],
    projects: [],
    series: [],
  };
}

export interface UsageServiceDeps {
  fetchJson?: FetchJson;
  accounts?: AccountStore;
}

export function createUsageService(
  config: Config,
  deps: UsageServiceDeps = {},
): UsageService {
  const fetcher = deps.fetchJson ?? fetchJson;
  const accounts = deps.accounts ?? createAccountStore(config);

  return {
    async report(): Promise<UsageReport> {
      const supabaseAccounts = await accounts.list('supabase');

      const supabaseTasks =
        supabaseAccounts.length === 0
          ? [
              Promise.resolve(
                failure(
                  'supabase',
                  '24 jam terakhir',
                  new UpstreamError('unauthorized', 'Token Supabase belum diisi'),
                ),
              ),
            ]
          : supabaseAccounts.map((account) =>
              getSupabaseUsage({
                token: account.token,
                fetchJson: fetcher,
              })
                .then((res) => ({
                  ...res,
                  accountId: account.id,
                  accountLabel: account.label,
                }))
                .catch((error: unknown) =>
                  failure('supabase', '24 jam terakhir', error, {
                    accountId: account.id,
                    accountLabel: account.label,
                  }),
                ),
            );

      const providers = await Promise.all(supabaseTasks);
      return { providers };
    },
  };
}
