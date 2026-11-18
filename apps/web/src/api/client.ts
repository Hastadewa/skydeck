import type { ApiResponse } from '@skydeck/shared';

export interface FetchOptions {
  force?: boolean;
}

export async function fetchApi<T>(path: string, options: FetchOptions = {}): Promise<ApiResponse<T>> {
  const url = options.force ? `${path}${path.includes('?') ? '&' : '?'}force=1` : path;

  try {
    const response = await fetch(url, { headers: { accept: 'application/json' } });

    if (response.status === 401) {
      return {
        ok: false,
        error: { code: 'unauthorized', message: 'Silakan masuk kembali' },
      };
    }

    return (await response.json()) as ApiResponse<T>;
  } catch {
    return {
      ok: false,
      error: { code: 'network', message: 'Tidak bisa menghubungi server' },
    };
  }
}
