import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { fetchJson, UpstreamError } from './fetcher.js';

const schema = z.object({ a: z.number() });

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('fetchJson', () => {
  it('mengembalikan payload yang cocok dengan schema', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ a: 1 })));

    await expect(fetchJson('https://contoh/api', { schema })).resolves.toEqual({ a: 1 });
  });

  it('memetakan AbortSignal timeout menjadi code timeout', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(Object.assign(new Error('aborted'), { name: 'TimeoutError' })),
    );

    await expect(fetchJson('https://contoh/api', { schema })).rejects.toMatchObject({
      code: 'timeout',
    });
  });

  it('memetakan kegagalan koneksi menjadi code network', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('getaddrinfo ENOTFOUND')));

    await expect(fetchJson('https://contoh/api', { schema })).rejects.toMatchObject({
      code: 'network',
    });
  });

  it('memetakan 401 menjadi unauthorized dengan status asli', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 401 })));

    const error = await fetchJson('https://contoh/api', { schema }).catch(
      (reason: unknown) => reason,
    );

    expect(error).toBeInstanceOf(UpstreamError);
    expect(error).toMatchObject({ code: 'unauthorized', status: 401 });
  });

  it('memetakan JSON rusak menjadi bad_payload', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('bukan json', { status: 200 })));

    await expect(fetchJson('https://contoh/api', { schema })).rejects.toMatchObject({
      code: 'bad_payload',
    });
  });

  it('memetakan bentuk data yang tidak cocok menjadi bad_payload', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ a: 'teks' })));

    await expect(fetchJson('https://contoh/api', { schema })).rejects.toMatchObject({
      code: 'bad_payload',
    });
  });

  it('mengirim method POST dan JSON body saat diberikan', async () => {
    const mockFetch = vi.fn().mockResolvedValue(jsonResponse({ a: 2 }));
    vi.stubGlobal('fetch', mockFetch);

    await expect(
      fetchJson('https://contoh/api', { method: 'POST', body: { query: 'SELECT 1' }, schema }),
    ).resolves.toEqual({ a: 2 });

    expect(mockFetch).toHaveBeenCalledWith(
      'https://contoh/api',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ query: 'SELECT 1' }),
        headers: expect.objectContaining({
          accept: 'application/json',
          'content-type': 'application/json',
        }),
      }),
    );
  });
});
