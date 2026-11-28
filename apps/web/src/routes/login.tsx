import type { ReactNode } from 'react';
import { useState } from 'react';
import { createRoute, useNavigate } from '@tanstack/react-router';
import { AlertCircle, Eye, EyeOff, KeyRound, Moon, Sun } from 'lucide-react';
import { useLogin } from '../api/auth.js';
import { ControlTowerLogo } from '../components/ControlTowerLogo.js';
import { useUi } from '../lib/ui.js';
import { rootRoute } from './root.js';

export function LoginPage(): ReactNode {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useUi();
  const mutation = useLogin();

  const [passphrase, setPassphrase] = useState('');
  const [visible, setVisible] = useState(false);

  const error =
    mutation.data && !mutation.data.ok
      ? mutation.data.error.message
      : mutation.error
        ? 'Tidak bisa menghubungi server'
        : null;

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (mutation.isPending || !passphrase.trim()) return;

    mutation.mutate(
      { passphrase: passphrase.trim() },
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

      <div className="w-full max-w-[400px]">
        <div className="mb-6 flex flex-col items-center gap-2 text-center">
          <ControlTowerLogo size={46} />
          <div>
            <div className="text-[18px] font-semibold tracking-[-0.02em]">Control Tower</div>
            <p className="mt-0.5 text-[12px] text-muted">
              Pusat pantau platform, domain, storage & server
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-6">
          <div className="flex items-center gap-2">
            <KeyRound size={15} className="text-accent" />
            <h1 className="text-[16px] font-semibold leading-tight">Masuk dengan Passphrase</h1>
          </div>
          <p className="mt-1.5 text-[12.5px] text-muted">
            Khusus pemilik. Masukkan seed phrase / passphrase rahasia untuk membuka dashboard.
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
            <label htmlFor="passphrase" className="mb-1.5 block text-[12px] text-muted">
              Passphrase / Seed Phrase
            </label>
            <div className="relative mb-4">
              <input
                id="passphrase"
                type={visible ? 'text' : 'password'}
                value={passphrase}
                onChange={(event) => setPassphrase(event.target.value)}
                autoComplete="current-password"
                placeholder="kata-1 kata-2 kata-3 …"
                autoFocus
                className="w-full rounded-[10px] border border-line bg-bg px-3 py-2.5 pr-16 font-mono text-[13.5px] text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-[3px] focus:ring-accent-soft"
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
              disabled={mutation.isPending || !passphrase.trim()}
              className="w-full rounded-[10px] bg-accent px-3 py-2.5 text-[14px] font-medium text-white hover:brightness-105 disabled:opacity-50"
            >
              {mutation.isPending ? 'Memverifikasi…' : 'Buka Control Tower'}
            </button>
          </form>

          <p className="mt-4 text-center text-[11.5px] text-muted">
            Sesi tersimpan aman selama 7 hari di perangkat ini.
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
