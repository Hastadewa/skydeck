import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type {
  ApiResponse,
  CloudflareInventory,
  DomainRow,
  SupabaseProjectRow,
  SystemMetrics,
  VercelProjectRow,
} from '@skydeck/shared';
import { fetchApi } from './client.js';

function useApi<T>(name: string, force: boolean) {
  return useQuery({
    queryKey: [name, force],
    queryFn: () => fetchApi<T>(`/api/${name}`, { force }),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    retry: false,
  });
}

export type ApiQuery<T> = {
  data?: ApiResponse<T>;
  isFetching: boolean;
  refetch: () => void;
};

function shape<T>(query: ReturnType<typeof useApi<T>>): ApiQuery<T> {
  return {
    data: query.data,
    isFetching: query.isFetching,
    refetch: () => {
      void query.refetch();
    },
  };
}

export const useVercel = (force: boolean) => shape<VercelProjectRow[]>(useApi('vercel', force));
export const useSupabase = (force: boolean) =>
  shape<SupabaseProjectRow[]>(useApi('supabase', force));
export const useCloudflare = (force: boolean) =>
  shape<CloudflareInventory>(useApi('cloudflare', force));
export const useDomains = (force: boolean) => shape<DomainRow[]>(useApi('domains', force));

export function useSystem() {
  return useQuery({
    queryKey: ['system'],
    queryFn: () => fetchApi<SystemMetrics>('/api/system'),
    refetchInterval: 5000,
    staleTime: 0,
    retry: false,
  });
}
