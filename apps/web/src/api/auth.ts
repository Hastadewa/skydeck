import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ApiResponse } from '@skydeck/shared';

type LoginResult =
  | { ok: true }
  | { ok: false; error: { code: string; message: string } };

export interface SessionInfo {
  authenticated: boolean;
  username?: string;
}

export async function fetchSession(): Promise<SessionInfo> {
  try {
    const response = await fetch('/api/auth/session', {
      headers: { accept: 'application/json' },
      credentials: 'same-origin',
    });

    if (!response.ok) return { authenticated: false };

    const body = (await response.json()) as ApiResponse<{ username: string }>;
    return body.ok
      ? { authenticated: true, username: body.data.username }
      : { authenticated: false };
  } catch {
    return { authenticated: false };
  }
}

export function useSession() {
  return useQuery({ queryKey: ['session'], queryFn: fetchSession });
}

async function login(username: string, password: string): Promise<LoginResult> {
  try {
    const response = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ username, password }),
    });

    return (await response.json()) as LoginResult;
  } catch {
    return { ok: false, error: { code: 'network', message: 'Tidak bisa menghubungi server' } };
  }
}

export function useLogin() {
  const client = useQueryClient();

  return useMutation({
    mutationFn: ({ username, password }: { username: string; password: string }) =>
      login(username, password),
    onSuccess: (result) => {
      if (result.ok) client.setQueryData<SessionInfo>(['session'], { authenticated: true });
    },
  });
}

export function useLogout() {
  const client = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          credentials: 'same-origin',
        });
      } catch {
        /* keluar tetap dilanjutkan */
      }
    },
    onSettled: () => {
      client.clear();
      client.setQueryData<SessionInfo>(['session'], { authenticated: false });
    },
  });
}
