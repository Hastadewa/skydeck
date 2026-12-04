import { describe, expect, it } from 'vitest';
import {
  getThreadsMe,
  listOwnThreadsPosts,
  listPostReplies,
  publishThreadsPost,
  refreshThreadsToken,
  replyToOwnThread,
  toThreadsConnectionStatus,
} from './threads-api.js';

function mockJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('threads-api client (Development Mode)', () => {
  it('memverifikasi profil /me dan tidak membocorkan token di status koneksi', async () => {
    const me = await getThreadsMe('tok_secret_123456789012345', async () =>
      mockJsonResponse({ id: '9911', username: 'rezawidodow', name: 'Reza' }),
    );
    expect(me).toEqual({ id: '9911', username: 'rezawidodow', name: 'Reza' });

    const status = toThreadsConnectionStatus({
      accessToken: 'tok_secret_123456789012345',
      userId: me.id,
      username: me.username,
      name: me.name,
      connectedAt: '2026-12-04T00:00:00Z',
    });
    expect(status.connected).toBe(true);
    expect(status.username).toBe('rezawidodow');
    expect('accessToken' in status).toBe(false);
  });

  it('menarik postingan sendiri dan komentar masuk', async () => {
    const posts = await listOwnThreadsPosts('tok_123', 10, async () =>
      mockJsonResponse({
        data: [
          {
            id: 'post-1',
            text: 'Ada guru les mau coba Tumbuh?',
            timestamp: '2026-12-04T01:00:00Z',
            permalink: 'https://www.threads.com/@rezawidodow/post/1',
          },
        ],
      }),
    );
    expect(posts).toHaveLength(1);
    expect(posts[0]?.id).toBe('post-1');

    const replies = await listPostReplies('tok_123', 'post-1', async () =>
      mockJsonResponse({
        data: [
          {
            id: 'rep-1',
            username: '@miss_sari',
            text: 'Mau dong kak!',
            timestamp: '2026-12-04T02:00:00Z',
          },
        ],
      }),
    );
    expect(replies[0]?.username).toBe('miss_sari');
    expect(replies[0]?.text).toBe('Mau dong kak!');
  });

  it('menjalankan alur 2-langkah publish post & reply_to_id serta refresh token', async () => {
    const calls: string[] = [];
    const fetchMock = async (input: string | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push(`${init?.method ?? 'GET'} ${url}`);
      if (url.endsWith('/threads')) return mockJsonResponse({ id: 'container-1' });
      if (url.endsWith('/threads_publish')) return mockJsonResponse({ id: 'published-99' });
      if (url.includes('refresh_access_token')) {
        return mockJsonResponse({ access_token: 'tok_new_60d', expires_in: 5184000 });
      }
      return mockJsonResponse({}, 404);
    };

    const pub = await publishThreadsPost('tok_123', '9911', 'Halo guru les!', fetchMock);
    expect(pub.id).toBe('published-99');

    const rep = await replyToOwnThread('tok_123', '9911', 'rep-1', 'Siap kak!', fetchMock);
    expect(rep.id).toBe('published-99');
    expect(calls).toHaveLength(4);

    const refreshed = await refreshThreadsToken(
      'tok_123',
      fetchMock,
      new Date('2026-12-04T00:00:00Z'),
    );
    expect(refreshed.accessToken).toBe('tok_new_60d');
    expect(refreshed.expiresAt).toBe('2027-02-02T00:00:00.000Z');
  });
});
