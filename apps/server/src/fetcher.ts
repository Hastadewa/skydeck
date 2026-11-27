import type { ZodType } from 'zod';

export class UpstreamError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status?: number,
  ) {
    super(message);
    this.name = 'UpstreamError';
  }
}

export interface FetchJsonOptions<T> {
  method?: 'GET' | 'POST';
  headers?: Record<string, string>;
  body?: unknown;
  schema: ZodType<T>;
  timeoutMs?: number;
}

export const DEFAULT_TIMEOUT_MS = 8000;

export async function fetchJson<T>(
  url: string,
  { method = 'GET', headers, body, schema, timeoutMs = DEFAULT_TIMEOUT_MS }: FetchJsonOptions<T>,
): Promise<T> {
  let response: Response;
  try {
    const requestHeaders: Record<string, string> = {
      accept: 'application/json',
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...headers,
    };

    response = await fetch(url, {
      method,
      headers: requestHeaders,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
      throw new UpstreamError(
        'timeout',
        `Upstream tidak merespons dalam ${timeoutMs} ms`,
      );
    }
    throw new UpstreamError('network', 'Tidak bisa menghubungi upstream');
  }

  if (response.status === 401 || response.status === 403) {
    throw new UpstreamError('unauthorized', 'Token upstream ditolak', response.status);
  }

  if (!response.ok) {
    throw new UpstreamError(
      'upstream_error',
      `Upstream menjawab ${response.status}`,
      response.status,
    );
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new UpstreamError('bad_payload', 'Upstream mengirim JSON yang tidak valid');
  }

  const parsed = schema.safeParse(payload);
  if (!parsed.success) {
    throw new UpstreamError('bad_payload', 'Bentuk data upstream tidak dikenali');
  }

  return parsed.data;
}

export type FetchJson = typeof fetchJson;
