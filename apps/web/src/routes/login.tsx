import type { ReactNode } from 'react';
import { useState } from 'react';
import { createRoute, useNavigate } from '@tanstack/react-router';
import { AlertCircle, Eye, EyeOff, Moon, Sun } from 'lucide-react';
import { useLogin } from '../api/auth.js';
import { useUi } from '../lib/ui.js';
import { rootRoute } from './root.js';

export function LoginPage(): ReactNode {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useUi();
  const mutation = useLogin();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);

  const error =
    mutation.data && !mutation.data.ok
      ? mutation.data.error.message
      : mutation.error
        ? 'Tidak bisa menghubungi server'
        : null;

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (mutation.isPending) return;

    mutation.mutate(
      { username, password },
      {
        onSuccess: (result) => {
          if (result.ok) void navigate({ to: '/dashboard' });
        },
      },
    );
  };

  return (
    <div className="grid min-h-screen place-items-center bg-bg px-6 py-10 text-ink">
      <button
        type="button"
        onClick={toggleTheme}
        className="icon-btn fixed right-[18px] top-[18px] h-[34px] w-[34px]"
        aria-label="Ganti tema"
        title="Ganti tema"
      >
        {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
      </button>

      <div className="w-full max-w-[380px]">
        <div className="mb-6 flex items-center justify-center gap-2.5 text-[17px] font-semibold">
          <span className="h-[11px] w-[11px] rounded-full bg-accent" />
          Skydeck
        </div>

        <div className="rounded-2xl border border-line bg-surface p-6">
          <h1 className="text-[18px] font-semibold leading-tight">Masuk</h1>
          <p className="mt-1.5 text-[13px] text-muted">
            Satu akun, satu pemilik. Tidak ada pendaftaran.
          </p>

          {error ? (
            <div
              role="alert"
              className="mt-4 flex items-center gap-2 rounded-[10px] bg-danger/10 px-3 py-2 text-[12.5px] text-danger"
            >
              <AlertCircle size={14} className="shrink-0" />
              {error}
            </div>
          ) : null}

          <form onSubmit={submit} className="mt-4">
            <label htmlFor="username" className="mb-1.5 block text-[12px] text-muted">
              Username
            </label>
            <input
              id="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              autoComplete="username"
              placeholder="admin"
              autoFocus
              className="mb-3.5 w-full rounded-[10px] border border-line bg-bg px-3 py-2.5 text-[14px] text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-[3px] focus:ring-accent-soft"
            />

            <label htmlFor="password" className="mb-1.5 block text-[12px] text-muted">
              Password
            </label>
            <div className="relative mb-4">
              <input
                id="password"
                type={visible ? 'text' : 'password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                placeholder="••••••••"
                className="w-full rounded-[10px] border border-line bg-bg px-3 py-2.5 pr-16 text-[14px] text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-[3px] focus:ring-accent-soft"
              />
              <button
                type="button"
                onClick={() => setVisible((value) => !value)}
                className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1 rounded px-1.5 py-1 text-[12px] text-muted hover:text-ink"
              >
                {visible ? <EyeOff size={13} /> : <Eye size={13} />}
                {visible ? 'tutup' : 'lihat'}
              </button>
            </div>

            <button
              type="submit"
              disabled={mutation.isPending}
              className="w-full rounded-[10px] bg-accent px-3 py-2.5 text-[14px] font-medium text-white hover:brightness-105 disabled:opacity-60"
            >
              {mutation.isPending ? 'Memeriksa…' : 'Masuk'}
            </button>
          </form>

          <p className="mt-4 text-center text-[11.5px] text-muted">
            Sesi berlaku 7 hari di perangkat ini.
          </p>
        </div>
      </div>
    </div>
  );
}

export const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/login',
  component: LoginPage,
});
