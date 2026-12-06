import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import type {
  AccountProvider,
  ApiResponse,
  CloudflareInventory,
  CustomPlatformEntry,
  DomainEntry,
  DomainHealthCheck,
  DomainRow,
  EnvOverview,
  GscOverview,
  ManagedAccount,
  MonitorStatus,
  MonitorTarget,
  SeoHealthOverview,
  StorageOverview,
  SupabaseProjectDetail,
  SupabaseProjectRow,
  SystemMetrics,
  ThreadsConnectionStatus,
  ThreadsKeywordIntent,
  ThreadsLead,
  ThreadsLeadAngle,
  ThreadsLeadKeyword,
  ThreadsLeadScript,
  ThreadsLeadsState,
  ThreadsLeadStatus,
  ThreadsOwnPost,
  ThreadsPostReply,
  TrafficOverview,
  TumbuhCrmMap,
  TumbuhCrmRecord,
  TumbuhCrmStatus,
  TumbuhOverview,
  TumbuhUserDetail,
  UsageReport,
  VercelProjectRow,
} from '@skydeck/shared';
import { queryClient } from '../lib/queryClient.js';
import { fetchApi, mutateApi } from './client.js';

export const FIVE_MINUTES_MS = 5 * 60_000;
export const THIRTY_MINUTES_MS = 30 * 60_000;

interface ApiEndpointConfig {
  key: string;
  path: string;
  staleTime: number;
}

const ENDPOINTS = {
  vercel: { key: 'vercel', path: '/api/vercel', staleTime: FIVE_MINUTES_MS },
  supabase: { key: 'supabase', path: '/api/supabase', staleTime: FIVE_MINUTES_MS },
  cloudflare: { key: 'cloudflare', path: '/api/cloudflare', staleTime: FIVE_MINUTES_MS },
  domains: { key: 'domains', path: '/api/domains', staleTime: THIRTY_MINUTES_MS },
  usage: { key: 'usage', path: '/api/usage', staleTime: THIRTY_MINUTES_MS },
  tumbuh: { key: 'platforms/tumbuh', path: '/api/platforms/tumbuh', staleTime: FIVE_MINUTES_MS },
  tumbuhCrm: {
    key: 'platforms/tumbuh/crm',
    path: '/api/platforms/tumbuh/crm',
    staleTime: 15 * 60_000,
  },
  accounts: { key: 'accounts', path: '/api/accounts', staleTime: FIVE_MINUTES_MS },
  monitors: { key: 'monitors', path: '/api/monitors', staleTime: FIVE_MINUTES_MS },
  env: { key: 'env', path: '/api/env', staleTime: FIVE_MINUTES_MS },
  customPlatforms: {
    key: 'platforms/custom',
    path: '/api/platforms/custom',
    staleTime: FIVE_MINUTES_MS,
  },
  storage: {
    key: 'storage',
    path: '/api/storage',
    staleTime: 10 * 60_000,
  },
  leads: {
    key: 'leads',
    path: '/api/leads',
    staleTime: 60_000,
  },
  threadsStatus: {
    key: 'leads/threads/status',
    path: '/api/leads/threads/status',
    staleTime: 60_000,
  },
  trafficSeo: {
    key: 'traffic/seo',
    path: '/api/traffic/seo',
    staleTime: THIRTY_MINUTES_MS,
  },
} as const satisfies Record<string, ApiEndpointConfig>;

const CACHE_PREFIX = 'ct.cache.';

interface StoredCacheEntry<T> {
  savedAt: number;
  data: ApiResponse<T>;
}

function readBrowserCache<T>(key: string, maxAgeMs: number): StoredCacheEntry<T> | null {
  try {
    const raw = sessionStorage.getItem(`${CACHE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredCacheEntry<T>;
    if (!parsed || typeof parsed.savedAt !== 'number' || !parsed.data?.ok) return null;
    if (Date.now() - parsed.savedAt > maxAgeMs) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeBrowserCache<T>(key: string, data: ApiResponse<T>): void {
  if (!data.ok) return;
  try {
    const payload: StoredCacheEntry<T> = { savedAt: Date.now(), data };
    sessionStorage.setItem(`${CACHE_PREFIX}${key}`, JSON.stringify(payload));
  } catch {
    /* abaikan bila quota penuh */
  }
}

function forceFetch<T>(endpoint: ApiEndpointConfig): Promise<ApiResponse<T>> {
  return queryClient.fetchQuery({
    queryKey: [endpoint.key],
    queryFn: async () => {
      const res = await fetchApi<T>(endpoint.path, { force: true });
      writeBrowserCache(endpoint.key, res);
      return res;
    },
    staleTime: 0,
  });
}

function useApi<T>(endpoint: ApiEndpointConfig, enabled = true) {
  const cachedEntry = enabled ? readBrowserCache<T>(endpoint.key, endpoint.staleTime) : null;
  return useQuery({
    queryKey: [endpoint.key],
    queryFn: async () => {
      const res = await fetchApi<T>(endpoint.path);
      writeBrowserCache(endpoint.key, res);
      return res;
    },
    initialData: cachedEntry?.data,
    initialDataUpdatedAt: cachedEntry?.savedAt,
    placeholderData: keepPreviousData,
    staleTime: endpoint.staleTime,
    enabled,
    retry: false,
  });
}

export type ApiQuery<T> = {
  data?: ApiResponse<T>;
  isFetching: boolean;
  refetch: () => void;
};

function shape<T>(endpoint: ApiEndpointConfig, query: ReturnType<typeof useApi<T>>): ApiQuery<T> {
  return {
    data: query.data,
    isFetching: query.isFetching,
    refetch: () => {
      void forceFetch<T>(endpoint);
    },
  };
}

export const useVercel = () => shape<VercelProjectRow[]>(ENDPOINTS.vercel, useApi(ENDPOINTS.vercel));
export const useSupabase = () =>
  shape<SupabaseProjectRow[]>(ENDPOINTS.supabase, useApi(ENDPOINTS.supabase));
export const useCloudflare = () =>
  shape<CloudflareInventory>(ENDPOINTS.cloudflare, useApi(ENDPOINTS.cloudflare));
export const useDomains = () => shape<DomainRow[]>(ENDPOINTS.domains, useApi(ENDPOINTS.domains));
export const useUsage = () => shape<UsageReport>(ENDPOINTS.usage, useApi(ENDPOINTS.usage));
export const useTumbuh = (enabled = true) =>
  shape<TumbuhOverview>(ENDPOINTS.tumbuh, useApi(ENDPOINTS.tumbuh, enabled));

export const useTumbuhCrm = (enabled = true) =>
  shape<TumbuhCrmMap>(ENDPOINTS.tumbuhCrm, useApi(ENDPOINTS.tumbuhCrm, enabled));

export function useSaveTumbuhCrm() {
  return useMutation({
    mutationFn: ({
      userId,
      status,
      note,
    }: {
      userId: string;
      status: TumbuhCrmStatus;
      note: string;
    }) =>
      mutateApi<TumbuhCrmRecord | { deleted: true; userId: string }>(
        `/api/platforms/tumbuh/crm/${encodeURIComponent(userId)}`,
        { method: 'PUT', body: { status, note } },
      ),
    onSuccess: (res, vars) => {
      if (!res.ok) return;
      const prev = queryClient.getQueryData<ApiResponse<TumbuhCrmMap>>([ENDPOINTS.tumbuhCrm.key]);
      const base: TumbuhCrmMap = prev?.ok ? { ...prev.data } : {};
      if ('deleted' in res.data && res.data.deleted) {
        delete base[vars.userId];
      } else {
        base[vars.userId] = res.data as TumbuhCrmRecord;
      }
      const nextRes: ApiResponse<TumbuhCrmMap> = {
        ok: true,
        data: base,
        fetchedAt: res.fetchedAt,
      };
      queryClient.setQueryData([ENDPOINTS.tumbuhCrm.key], nextRes);
      writeBrowserCache(ENDPOINTS.tumbuhCrm.key, nextRes);
    },
  });
}

export function useTumbuhUserDetail(userId: string, enabled: boolean): ApiQuery<TumbuhUserDetail> {
  const endpoint: ApiEndpointConfig = {
    key: `tumbuh-user-detail:${userId}`,
    path: `/api/platforms/tumbuh/users/${encodeURIComponent(userId)}`,
    staleTime: FIVE_MINUTES_MS,
  };
  return shape<TumbuhUserDetail>(endpoint, useApi<TumbuhUserDetail>(endpoint, enabled));
}
export const useAccounts = (enabled = true) =>
  shape<ManagedAccount[]>(ENDPOINTS.accounts, useApi(ENDPOINTS.accounts, enabled));
export const useMonitors = (enabled = true) =>
  shape<MonitorStatus[]>(ENDPOINTS.monitors, useApi(ENDPOINTS.monitors, enabled));
export const useEnv = () => shape<EnvOverview>(ENDPOINTS.env, useApi(ENDPOINTS.env));
export const useCustomPlatforms = (enabled = true) =>
  shape<CustomPlatformEntry[]>(
    ENDPOINTS.customPlatforms,
    useApi(ENDPOINTS.customPlatforms, enabled),
  );
export const useStorage = (enabled = true) =>
  shape<StorageOverview>(ENDPOINTS.storage, useApi(ENDPOINTS.storage, enabled));

export interface AddStorageBucketInput {
  label: string;
  kind: 'r2' | 's3';
  accountId?: string;
  endpoint?: string;
  bucket: string;
  region?: string;
  accessKeyId: string;
  secretAccessKey: string;
  quotaGb?: number | null;
}

export function useAddStorageBucket() {
  return useMutation({
    mutationFn: (input: AddStorageBucketInput) =>
      mutateApi<{ id: string }>('/api/storage/buckets', { method: 'POST', body: input }),
    onSuccess: (res) => {
      if (!res.ok) return;
      void forceFetch(ENDPOINTS.storage);
    },
  });
}

export function useDeleteStorageBucket() {
  return useMutation({
    mutationFn: (id: string) =>
      mutateApi<{ deleted: boolean }>(`/api/storage/buckets/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }),
    onSuccess: (res) => {
      if (!res.ok) return;
      void forceFetch(ENDPOINTS.storage);
    },
  });
}

export function useAddCustomPlatform() {
  return useMutation({
    mutationFn: (input: Omit<CustomPlatformEntry, 'id'>) =>
      mutateApi<CustomPlatformEntry>('/api/platforms/custom', { method: 'POST', body: input }),
    onSuccess: (res) => {
      if (!res.ok) return;
      void forceFetch(ENDPOINTS.customPlatforms);
    },
  });
}

export function useUpdateCustomPlatform() {
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: Omit<CustomPlatformEntry, 'id'> }) =>
      mutateApi<CustomPlatformEntry>(`/api/platforms/custom/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: input,
      }),
    onSuccess: (res) => {
      if (!res.ok) return;
      void forceFetch(ENDPOINTS.customPlatforms);
    },
  });
}

export function useDeleteCustomPlatform() {
  return useMutation({
    mutationFn: (id: string) =>
      mutateApi<{ deleted: boolean }>(`/api/platforms/custom/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }),
    onSuccess: (res) => {
      if (!res.ok) return;
      void forceFetch(ENDPOINTS.customPlatforms);
    },
  });
}

export function revealEnvSecret(
  payload:
    | { target: 'env'; key: string }
    | { target: 'account'; provider: AccountProvider; id: string },
): Promise<ApiResponse<{ value: string }>> {
  return mutateApi<{ value: string }>('/api/env/reveal', { method: 'POST', body: payload });
}

export function useUpdateEnv() {
  return useMutation({
    mutationFn: (updates: Record<string, string>) =>
      mutateApi<EnvOverview>('/api/env', { method: 'PUT', body: { updates } }),
    onSuccess: (res) => {
      if (!res.ok) return;
      queryClient.setQueryData([ENDPOINTS.env.key], res);
      void forceFetch(ENDPOINTS.accounts);
      void forceFetch(ENDPOINTS.supabase);
      void forceFetch(ENDPOINTS.vercel);
      void forceFetch(ENDPOINTS.cloudflare);
      void forceFetch(ENDPOINTS.usage);
      void queryClient.invalidateQueries({ queryKey: [ENDPOINTS.storage.key] });
    },
  });
}

export function useSupabaseDetail(
  accountId: string,
  projectId: string,
  enabled: boolean,
): ApiQuery<SupabaseProjectDetail> {
  const endpoint: ApiEndpointConfig = {
    key: `supabase-detail:${accountId}:${projectId}`,
    path: `/api/supabase/detail/${encodeURIComponent(accountId)}/${encodeURIComponent(projectId)}`,
    staleTime: FIVE_MINUTES_MS,
  };
  return shape<SupabaseProjectDetail>(endpoint, useApi<SupabaseProjectDetail>(endpoint, enabled));
}

export function useDomainHealth(hosts: string[]): ApiQuery<DomainHealthCheck[]> {
  const normalized = [...new Set(hosts.map((h) => h.trim().toLowerCase()).filter(Boolean))].sort();
  const key = `domain-health:${normalized.join(',')}`;

  const query = useQuery({
    queryKey: [key],
    queryFn: () =>
      mutateApi<DomainHealthCheck[]>('/api/domains/health', {
        method: 'POST',
        body: { hosts: normalized },
      }),
    placeholderData: keepPreviousData,
    staleTime: 10 * 60_000,
    enabled: normalized.length > 0,
    retry: false,
  });

  return {
    data: query.data,
    isFetching: query.isFetching,
    refetch: () => {
      if (normalized.length === 0) return;
      void queryClient.fetchQuery({
        queryKey: [key],
        queryFn: () =>
          mutateApi<DomainHealthCheck[]>('/api/domains/health', {
            method: 'POST',
            body: { hosts: normalized, force: true },
          }),
        staleTime: 0,
      });
    },
  };
}

export function useAddAccount() {
  return useMutation({
    mutationFn: (input: {
      provider: AccountProvider;
      label: string;
      token: string;
      teamId?: string;
    }) => mutateApi<ManagedAccount>('/api/accounts', { method: 'POST', body: input }),
    onSuccess: (res, vars) => {
      if (!res.ok) return;
      void forceFetch(ENDPOINTS.accounts);
      void forceFetch(ENDPOINTS.env);
      void forceFetch(vars.provider === 'supabase' ? ENDPOINTS.supabase : ENDPOINTS.vercel);
      void forceFetch(ENDPOINTS.usage);
    },
  });
}

export function useDeleteAccount() {
  return useMutation({
    mutationFn: ({ provider, id }: { provider: AccountProvider; id: string }) =>
      mutateApi<{ deleted: boolean }>(
        `/api/accounts/${encodeURIComponent(provider)}/${encodeURIComponent(id)}`,
        { method: 'DELETE' },
      ),
    onSuccess: (res, vars) => {
      if (!res.ok) return;
      void forceFetch(ENDPOINTS.accounts);
      void forceFetch(ENDPOINTS.env);
      void forceFetch(vars.provider === 'supabase' ? ENDPOINTS.supabase : ENDPOINTS.vercel);
      void forceFetch(ENDPOINTS.usage);
    },
  });
}

export function useSaveDomain() {
  return useMutation({
    mutationFn: ({
      originalDomain,
      entry,
    }: {
      originalDomain?: string;
      entry: DomainEntry;
    }) =>
      originalDomain
        ? mutateApi<DomainEntry>(`/api/domains/${encodeURIComponent(originalDomain)}`, {
            method: 'PUT',
            body: entry,
          })
        : mutateApi<DomainEntry>('/api/domains', { method: 'POST', body: entry }),
    onSuccess: (res) => {
      if (!res.ok) return;
      void forceFetch(ENDPOINTS.domains);
    },
  });
}

export function useDeleteDomain() {
  return useMutation({
    mutationFn: (domain: string) =>
      mutateApi<{ deleted: boolean }>(`/api/domains/${encodeURIComponent(domain)}`, {
        method: 'DELETE',
      }),
    onSuccess: (res) => {
      if (!res.ok) return;
      void forceFetch(ENDPOINTS.domains);
    },
  });
}

export function useAddMonitor() {
  return useMutation({
    mutationFn: (input: { name: string; url: string }) =>
      mutateApi<MonitorTarget>('/api/monitors', { method: 'POST', body: input }),
    onSuccess: (res) => {
      if (!res.ok) return;
      void forceFetch(ENDPOINTS.monitors);
    },
  });
}

export function useDeleteMonitor() {
  return useMutation({
    mutationFn: (id: string) =>
      mutateApi<{ deleted: boolean }>(`/api/monitors/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }),
    onSuccess: (res) => {
      if (!res.ok) return;
      void forceFetch(ENDPOINTS.monitors);
    },
  });
}

export function useThreadsLeads(): ApiQuery<ThreadsLeadsState> {
  return shape(ENDPOINTS.leads, useApi<ThreadsLeadsState>(ENDPOINTS.leads));
}

export function useTraffic(days: number): ApiQuery<TrafficOverview> {
  const endpoint: ApiEndpointConfig = {
    key: `traffic:${days}`,
    path: `/api/traffic?days=${days}`,
    staleTime: FIVE_MINUTES_MS,
  };
  return shape(endpoint, useApi<TrafficOverview>(endpoint));
}

export function useTrafficGsc(days: number): ApiQuery<GscOverview> {
  const endpoint: ApiEndpointConfig = {
    key: `traffic/gsc:${days}`,
    path: `/api/traffic/gsc?days=${days}`,
    staleTime: THIRTY_MINUTES_MS,
  };
  return shape(endpoint, useApi<GscOverview>(endpoint));
}

export function useTrafficSeo(): ApiQuery<SeoHealthOverview> {
  return shape(ENDPOINTS.trafficSeo, useApi<SeoHealthOverview>(ENDPOINTS.trafficSeo));
}

export function useAddThreadsLead() {
  return useMutation({
    mutationFn: (input: {
      input: string;
      displayName?: string;
      postExcerpt?: string;
      sourceKeyword?: string;
      angle?: ThreadsLeadAngle;
      status?: ThreadsLeadStatus;
      note?: string;
    }) => mutateApi<ThreadsLead>('/api/leads', { method: 'POST', body: input }),
    onSuccess: (res) => {
      if (!res.ok) return;
      void forceFetch(ENDPOINTS.leads);
    },
  });
}

export function useUpdateThreadsLead() {
  return useMutation({
    mutationFn: ({
      id,
      patch,
    }: {
      id: string;
      patch: Partial<{
        displayName: string;
        postUrl: string;
        postExcerpt: string;
        sourceKeyword: string;
        angle: ThreadsLeadAngle;
        status: ThreadsLeadStatus;
        note: string;
        lastContactedAt: string | null;
        nextFollowUpAt: string | null;
      }>;
    }) =>
      mutateApi<ThreadsLead>(`/api/leads/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: patch,
      }),
    onSuccess: (res) => {
      if (!res.ok) return;
      void forceFetch(ENDPOINTS.leads);
    },
  });
}

export function useDeleteThreadsLead() {
  return useMutation({
    mutationFn: (id: string) =>
      mutateApi<{ deleted: boolean }>(`/api/leads/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }),
    onSuccess: (res) => {
      if (!res.ok) return;
      void forceFetch(ENDPOINTS.leads);
    },
  });
}

export function useAddThreadsKeyword() {
  return useMutation({
    mutationFn: (input: { query: string; intent: ThreadsKeywordIntent; note?: string }) =>
      mutateApi<ThreadsLeadKeyword>('/api/leads/keywords', { method: 'POST', body: input }),
    onSuccess: (res) => {
      if (!res.ok) return;
      void forceFetch(ENDPOINTS.leads);
    },
  });
}

export function useUpdateThreadsKeyword() {
  return useMutation({
    mutationFn: ({
      id,
      patch,
    }: {
      id: string;
      patch: { query?: string; intent?: ThreadsKeywordIntent; note?: string; markChecked?: boolean };
    }) =>
      mutateApi<ThreadsLeadKeyword>(`/api/leads/keywords/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: patch,
      }),
    onSuccess: (res) => {
      if (!res.ok) return;
      void forceFetch(ENDPOINTS.leads);
    },
  });
}

export function useDeleteThreadsKeyword() {
  return useMutation({
    mutationFn: (id: string) =>
      mutateApi<{ deleted: boolean }>(`/api/leads/keywords/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }),
    onSuccess: (res) => {
      if (!res.ok) return;
      void forceFetch(ENDPOINTS.leads);
    },
  });
}

export function useSaveThreadsLeadsSettings() {
  return useMutation({
    mutationFn: (input: { dailyTarget?: number; scripts?: ThreadsLeadScript[] }) =>
      mutateApi<ThreadsLeadsState>('/api/leads/settings', { method: 'PUT', body: input }),
    onSuccess: (res) => {
      if (!res.ok) return;
      void forceFetch(ENDPOINTS.leads);
    },
  });
}

export function useThreadsConnectionStatus(): ApiQuery<ThreadsConnectionStatus> {
  return shape(
    ENDPOINTS.threadsStatus,
    useApi<ThreadsConnectionStatus>(ENDPOINTS.threadsStatus),
  );
}

export function useSaveThreadsToken() {
  return useMutation({
    mutationFn: (accessToken: string) =>
      mutateApi<ThreadsConnectionStatus>('/api/leads/threads/token', {
        method: 'PUT',
        body: { accessToken },
      }),
    onSuccess: (res) => {
      if (!res.ok) return;
      void forceFetch(ENDPOINTS.threadsStatus);
    },
  });
}

export function useDisconnectThreadsToken() {
  return useMutation({
    mutationFn: () =>
      mutateApi<{ connected: boolean }>('/api/leads/threads/token', { method: 'DELETE' }),
    onSuccess: (res) => {
      if (!res.ok) return;
      void forceFetch(ENDPOINTS.threadsStatus);
    },
  });
}

export function useRefreshThreadsToken() {
  return useMutation({
    mutationFn: () =>
      mutateApi<ThreadsConnectionStatus>('/api/leads/threads/refresh', { method: 'POST' }),
    onSuccess: (res) => {
      if (!res.ok) return;
      void forceFetch(ENDPOINTS.threadsStatus);
    },
  });
}

export function useThreadsOwnPosts(enabled: boolean): ApiQuery<ThreadsOwnPost[]> {
  const endpoint: ApiEndpointConfig = {
    key: 'leads/threads/posts',
    path: '/api/leads/threads/posts',
    staleTime: 60_000,
  };
  return shape(endpoint, useApi<ThreadsOwnPost[]>(endpoint, enabled));
}

export function useThreadsPostReplies(postId: string | null): ApiQuery<ThreadsPostReply[]> {
  const endpoint: ApiEndpointConfig = {
    key: `leads/threads/replies:${postId ?? ''}`,
    path: `/api/leads/threads/posts/${encodeURIComponent(postId ?? '')}/replies`,
    staleTime: 30_000,
  };
  return shape(endpoint, useApi<ThreadsPostReply[]>(endpoint, Boolean(postId)));
}

export function usePublishThreadsPost() {
  return useMutation({
    mutationFn: (text: string) =>
      mutateApi<{ id: string }>('/api/leads/threads/publish', { method: 'POST', body: { text } }),
    onSuccess: (res) => {
      if (!res.ok) return;
      void queryClient.invalidateQueries({ queryKey: ['leads/threads/posts'] });
    },
  });
}

export function useReplyThreadsPost() {
  return useMutation({
    mutationFn: (input: { replyToId: string; text: string; postId?: string }) =>
      mutateApi<{ id: string }>('/api/leads/threads/reply', {
        method: 'POST',
        body: { replyToId: input.replyToId, text: input.text },
      }),
    onSuccess: (res, vars) => {
      if (!res.ok) return;
      if (vars.postId) {
        void queryClient.invalidateQueries({ queryKey: [`leads/threads/replies:${vars.postId}`] });
      }
    },
  });
}

export function refreshAllQueries(): void {
  const core: ApiEndpointConfig[] = [
    ENDPOINTS.vercel,
    ENDPOINTS.supabase,
    ENDPOINTS.cloudflare,
    ENDPOINTS.domains,
    ENDPOINTS.usage,
  ];

  for (const endpoint of core) {
    void forceFetch(endpoint);
  }

  for (const optional of [
    ENDPOINTS.tumbuh,
    ENDPOINTS.accounts,
    ENDPOINTS.monitors,
    ENDPOINTS.storage,
  ]) {
    if (queryClient.getQueryData([optional.key]) !== undefined) {
      void forceFetch(optional);
    }
  }
}

export function useSystem() {
  const cached = readBrowserCache<SystemMetrics>('system', FIVE_MINUTES_MS);
  return useQuery({
    queryKey: ['system'],
    queryFn: async () => {
      const res = await fetchApi<SystemMetrics>('/api/system');
      if (res.ok && res.data.platform === 'Cloudflare Edge') {
        writeBrowserCache('system', res);
      }
      return res;
    },
    initialData: cached?.data,
    initialDataUpdatedAt: cached?.savedAt,
    refetchInterval: (query) => {
      const data = query.state.data;
      if (data?.ok && data.data.platform === 'Cloudflare Edge') return false;
      return 30_000;
    },
    staleTime: 30_000,
    retry: false,
  });
}
