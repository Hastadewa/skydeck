import { readFile, writeFile } from 'node:fs/promises';
import { z } from 'zod';
import type {
  ThreadsConnectionStatus,
  ThreadsOwnPost,
  ThreadsPostReply,
} from '@skydeck/shared';

const GRAPH_BASE = 'https://graph.threads.net';

export interface StoredThreadsAuth {
  accessToken: string;
  userId: string;
  username: string;
  name?: string;
  profilePictureUrl?: string;
  expiresAt?: string;
  connectedAt: string;
}

export const saveThreadsTokenSchema = z.object({
  accessToken: z.string().trim().min(20, 'Access token Threads tidak valid').max(1000),
});

export const publishThreadsPostSchema = z.object({
  text: z
    .string()
    .trim()
    .min(3, 'Teks postingan minimal 3 karakter')
    .max(500, 'Teks Threads maksimal 500 karakter'),
});

export const replyThreadsPostSchema = z.object({
  replyToId: z.string().trim().min(1, 'ID komentar/post tujuan wajib diisi'),
  text: z
    .string()
    .trim()
    .min(2, 'Balasan minimal 2 karakter')
    .max(500, 'Balasan Threads maksimal 500 karakter'),
});

const storedAuthSchema = z.object({
  accessToken: z.string().min(1),
  userId: z.string().min(1),
  username: z.string().min(1),
  name: z.string().optional(),
  profilePictureUrl: z.string().optional(),
  expiresAt: z.string().optional(),
  connectedAt: z.string(),
});

export function sanitizeStoredThreadsAuth(raw: unknown): StoredThreadsAuth | null {
  const parsed = storedAuthSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export function toThreadsConnectionStatus(auth: StoredThreadsAuth | null): ThreadsConnectionStatus {
  if (!auth) return { connected: false };
  return {
    connected: true,
    userId: auth.userId,
    username: auth.username,
    ...(auth.name ? { name: auth.name } : {}),
    ...(auth.profilePictureUrl ? { profilePictureUrl: auth.profilePictureUrl } : {}),
    ...(auth.expiresAt ? { expiresAt: auth.expiresAt } : {}),
    connectedAt: auth.connectedAt,
  };
}

export type FetchLike = (input: string | URL, init?: RequestInit) => Promise<Response>;

async function parseGraphJson<T>(res: Response, fallbackMessage: string): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as {
    error?: { message?: string; code?: number };
  };
  if (!res.ok || data.error) {
    const detail = data.error?.message || `${fallbackMessage} (HTTP ${res.status})`;
    throw new Error(detail);
  }
  return data as T;
}

export async function getThreadsMe(
  accessToken: string,
  fetchFn: FetchLike = fetch,
): Promise<{ id: string; username: string; name?: string; profilePictureUrl?: string }> {
  const url = `${GRAPH_BASE}/v1.0/me?fields=id,username,name,threads_profile_picture_url&access_token=${encodeURIComponent(accessToken)}`;
  const res = await fetchFn(url);
  const body = await parseGraphJson<{
    id?: string;
    username?: string;
    name?: string;
    threads_profile_picture_url?: string;
  }>(res, 'Gagal memverifikasi token Threads');

  if (!body.id || !body.username) {
    throw new Error('Respons profil Threads tidak lengkap. Pastikan scope threads_basic aktif.');
  }

  return {
    id: body.id,
    username: body.username,
    ...(body.name ? { name: body.name } : {}),
    ...(body.threads_profile_picture_url
      ? { profilePictureUrl: body.threads_profile_picture_url }
      : {}),
  };
}

export async function listOwnThreadsPosts(
  accessToken: string,
  limit = 15,
  fetchFn: FetchLike = fetch,
): Promise<ThreadsOwnPost[]> {
  const safeLimit = Math.max(1, Math.min(limit, 50));
  const url = `${GRAPH_BASE}/v1.0/me/threads?fields=id,text,timestamp,permalink,media_type&limit=${safeLimit}&access_token=${encodeURIComponent(accessToken)}`;
  const res = await fetchFn(url);
  const body = await parseGraphJson<{
    data?: Array<{
      id?: string;
      text?: string;
      timestamp?: string;
      permalink?: string;
      media_type?: string;
    }>;
  }>(res, 'Gagal memuat daftar postingan Threads');

  return (body.data ?? [])
    .filter((item): item is Required<Pick<typeof item, 'id'>> & typeof item => Boolean(item.id))
    .map((item) => ({
      id: item.id,
      text: item.text ?? '',
      timestamp: item.timestamp ?? '',
      permalink: item.permalink ?? '',
      ...(item.media_type ? { mediaType: item.media_type } : {}),
    }));
}

export async function listPostReplies(
  accessToken: string,
  postId: string,
  fetchFn: FetchLike = fetch,
): Promise<ThreadsPostReply[]> {
  const url = `${GRAPH_BASE}/v1.0/${encodeURIComponent(postId)}/replies?fields=id,text,username,timestamp,permalink,hide_status&reverse=true&access_token=${encodeURIComponent(accessToken)}`;
  const res = await fetchFn(url);
  const body = await parseGraphJson<{
    data?: Array<{
      id?: string;
      text?: string;
      username?: string;
      timestamp?: string;
      permalink?: string;
      hide_status?: string;
    }>;
  }>(res, 'Gagal memuat komentar postingan Threads');

  return (body.data ?? [])
    .filter((item): item is Required<Pick<typeof item, 'id'>> & typeof item => Boolean(item.id))
    .map((item) => ({
      id: item.id,
      text: item.text ?? '',
      username: (item.username ?? '').replace(/^@+/, ''),
      timestamp: item.timestamp ?? '',
      ...(item.permalink ? { permalink: item.permalink } : {}),
      ...(item.hide_status ? { hideStatus: item.hide_status } : {}),
    }));
}

async function createAndPublishTextContainer(
  accessToken: string,
  userId: string,
  text: string,
  replyToId: string | undefined,
  fetchFn: FetchLike,
): Promise<{ id: string }> {
  const createParams = new URLSearchParams({
    media_type: 'TEXT',
    text,
    access_token: accessToken,
  });
  if (replyToId) {
    createParams.set('reply_to_id', replyToId);
  }

  const createRes = await fetchFn(
    `${GRAPH_BASE}/v1.0/${encodeURIComponent(userId)}/threads`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: createParams.toString(),
    },
  );
  const container = await parseGraphJson<{ id?: string }>(
    createRes,
    'Gagal membuat container Threads',
  );
  if (!container.id) {
    throw new Error('Threads API tidak mengembalikan container ID.');
  }

  const publishParams = new URLSearchParams({
    creation_id: container.id,
    access_token: accessToken,
  });
  const publishRes = await fetchFn(
    `${GRAPH_BASE}/v1.0/${encodeURIComponent(userId)}/threads_publish`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: publishParams.toString(),
    },
  );
  const published = await parseGraphJson<{ id?: string }>(
    publishRes,
    'Gagal mempublikasikan postingan Threads',
  );
  if (!published.id) {
    throw new Error('Threads API tidak mengembalikan ID postingan yang dipublikasikan.');
  }
  return { id: published.id };
}

export async function publishThreadsPost(
  accessToken: string,
  userId: string,
  text: string,
  fetchFn: FetchLike = fetch,
): Promise<{ id: string }> {
  return createAndPublishTextContainer(accessToken, userId, text, undefined, fetchFn);
}

export async function replyToOwnThread(
  accessToken: string,
  userId: string,
  replyToId: string,
  text: string,
  fetchFn: FetchLike = fetch,
): Promise<{ id: string }> {
  return createAndPublishTextContainer(accessToken, userId, text, replyToId, fetchFn);
}

export async function refreshThreadsToken(
  accessToken: string,
  fetchFn: FetchLike = fetch,
  now: Date = new Date(),
): Promise<{ accessToken: string; expiresAt?: string }> {
  const url = `${GRAPH_BASE}/refresh_access_token?grant_type=th_refresh_token&access_token=${encodeURIComponent(accessToken)}`;
  const res = await fetchFn(url);
  const body = await parseGraphJson<{ access_token?: string; expires_in?: number }>(
    res,
    'Gagal memperpanjang token Threads',
  );
  if (!body.access_token) {
    throw new Error('Respons refresh token Threads tidak valid.');
  }
  const expiresAt =
    typeof body.expires_in === 'number' && Number.isFinite(body.expires_in)
      ? new Date(now.getTime() + body.expires_in * 1000).toISOString()
      : undefined;
  return {
    accessToken: body.access_token,
    ...(expiresAt ? { expiresAt } : {}),
  };
}

export interface ThreadsAuthStore {
  get(): Promise<StoredThreadsAuth | null>;
  save(auth: StoredThreadsAuth | null): Promise<void>;
}

export function createThreadsAuthFileStore(file: string): ThreadsAuthStore {
  return {
    async get(): Promise<StoredThreadsAuth | null> {
      try {
        const raw = await readFile(file, 'utf8');
        return sanitizeStoredThreadsAuth(JSON.parse(raw));
      } catch {
        return null;
      }
    },
    async save(auth: StoredThreadsAuth | null): Promise<void> {
      await writeFile(file, `${JSON.stringify(auth, null, 2)}\n`, 'utf8');
    },
  };
}
