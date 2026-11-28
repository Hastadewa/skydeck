import { useState, type FormEvent, type ReactNode } from 'react';
import {
  Check,
  Cloud,
  Copy,
  Database,
  Eye,
  EyeOff,
  HardDrive,
  KeyRound,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Triangle,
} from 'lucide-react';
import type { AccountProvider, EnvEntryItem, ManagedAccount } from '@skydeck/shared';
import {
  revealEnvSecret,
  useAddAccount,
  useDeleteAccount,
  useEnv,
  useUpdateEnv,
} from '../api/queries.js';
import { KpiGridShimmer, RowListShimmer } from '../components/Shimmer.js';
import { SectionError } from '../components/States.js';

type SettingsTab = 'integrations' | 'advanced';

const CLOUDFLARE_KEYS = new Set([
  'CLOUDFLARE_TOKEN',
  'R2_ACCOUNT_ID',
  'R2_BUCKET',
  'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY',
]);

const PRIMARY_TOKEN_KEYS = new Set(['SUPABASE_TOKEN', 'VERCEL_TOKEN', 'VERCEL_TEAM_ID']);

function formatMsHelper(raw: string): string | null {
  const ms = Number(raw);
  if (!Number.isFinite(ms) || ms <= 0) return null;
  if (ms >= 3_600_000) {
    const hours = ms / 3_600_000;
    return `= ${Number.isInteger(hours) ? hours : hours.toFixed(1)} jam`;
  }
  if (ms >= 60_000) {
    const mins = ms / 60_000;
    return `= ${Number.isInteger(mins) ? mins : mins.toFixed(1)} menit`;
  }
  return `= ${Math.round(ms / 1000)} detik`;
}

function ConnectionCard({
  icon,
  label,
  active,
  detail,
}: {
  icon: ReactNode;
  label: string;
  active: boolean;
  detail: string;
}): ReactNode {
  return (
    <div className="card px-3.5 py-3">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-ink">
          <span className="text-muted">{icon}</span>
          {label}
        </span>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium ${
            active ? 'bg-ok/10 text-ok' : 'bg-track text-muted'
          }`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${active ? 'bg-ok' : 'bg-muted'}`} />
          {active ? 'Terhubung' : 'Kosong'}
        </span>
      </div>
      <div className="mt-1.5 truncate text-[11.5px] text-muted">{detail}</div>
    </div>
  );
}

export function EnvPage(): ReactNode {
  const envQuery = useEnv();
  const updateEnv = useUpdateEnv();
  const addAccount = useAddAccount();
  const deleteAccount = useDeleteAccount();

  const [tab, setTab] = useState<SettingsTab>('integrations');
  const [revealed, setRevealed] = useState<Record<string, string>>({});
  const [revealingKey, setRevealingKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [envMessage, setEnvMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Add account form
  const [accProvider, setAccProvider] = useState<AccountProvider>('supabase');
  const [accLabel, setAccLabel] = useState('');
  const [accToken, setAccToken] = useState('');
  const [accTeamId, setAccTeamId] = useState('');
  const [accMessage, setAccMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const overview = envQuery.data?.ok ? envQuery.data.data : null;
  const loadError = envQuery.data && !envQuery.data.ok ? envQuery.data.error.message : null;

  const toggleReveal = async (
    cacheKey: string,
    payload:
      | { target: 'env'; key: string }
      | { target: 'account'; provider: AccountProvider; id: string },
  ) => {
    if (revealed[cacheKey] !== undefined) {
      setRevealed((prev) => {
        const next = { ...prev };
        delete next[cacheKey];
        return next;
      });
      return;
    }

    setRevealingKey(cacheKey);
    const res = await revealEnvSecret(payload);
    setRevealingKey(null);
    if (res.ok) {
      setRevealed((prev) => ({ ...prev, [cacheKey]: res.data.value }));
    }
  };

  const handleCopy = async (
    cacheKey: string,
    payload:
      | { target: 'env'; key: string }
      | { target: 'account'; provider: AccountProvider; id: string },
  ) => {
    let value = revealed[cacheKey];
    if (value === undefined) {
      setRevealingKey(cacheKey);
      const res = await revealEnvSecret(payload);
      setRevealingKey(null);
      if (!res.ok) return;
      value = res.data.value;
    }

    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(cacheKey);
      setTimeout(() => {
        setCopiedKey((current) => (current === cacheKey ? null : current));
      }, 1500);
    } catch {
      /* clipboard mungkin diblokir browser */
    }
  };

  const handleSaveEnv = (event: FormEvent) => {
    event.preventDefault();
    setEnvMessage(null);

    const changed: Record<string, string> = {};
    for (const [key, value] of Object.entries(drafts)) {
      if (value !== undefined) changed[key] = value;
    }

    if (Object.keys(changed).length === 0) {
      setEnvMessage({ type: 'ok', text: 'Belum ada perubahan yang perlu disimpan.' });
      return;
    }

    updateEnv.mutate(changed, {
      onSuccess: (res) => {
        if (!res.ok) {
          setEnvMessage({ type: 'err', text: res.error.message });
          return;
        }
        setDrafts({});
        setRevealed({});
        setEnvMessage({
          type: 'ok',
          text: 'Perubahan tersimpan ke .env dan langsung aktif tanpa restart server.',
        });
      },
    });
  };

  const handleAddAccount = (event: FormEvent) => {
    event.preventDefault();
    setAccMessage(null);

    if (!accLabel.trim() || !accToken.trim()) {
      setAccMessage({ type: 'err', text: 'Nama akun dan token wajib diisi.' });
      return;
    }

    addAccount.mutate(
      {
        provider: accProvider,
        label: accLabel.trim(),
        token: accToken.trim(),
        ...(accProvider === 'vercel' && accTeamId.trim() ? { teamId: accTeamId.trim() } : {}),
      },
      {
        onSuccess: (res) => {
          if (!res.ok) {
            setAccMessage({ type: 'err', text: res.error.message });
            return;
          }
          setAccLabel('');
          setAccToken('');
          setAccTeamId('');
          setAccMessage({
            type: 'ok',
            text: `Akun "${res.data.label}" berhasil ditambahkan ke accounts.json.`,
          });
        },
      },
    );
  };

  const handleDeleteAccount = (account: ManagedAccount) => {
    setAccMessage(null);
    deleteAccount.mutate(
      { provider: account.provider, id: account.id },
      {
        onSuccess: (res) => {
          if (!res.ok) setAccMessage({ type: 'err', text: res.error.message });
        },
      },
    );
  };

  const renderEntryRow = (entry: EnvEntryItem) => {
    const cacheKey = `env:${entry.key}`;
    const isRevealed = revealed[cacheKey] !== undefined;
    const hasDraft = drafts[entry.key] !== undefined;
    const inputValue = hasDraft ? drafts[entry.key]! : entry.secret ? '' : entry.value;
    const helper = entry.group === 'cache' ? formatMsHelper(inputValue || entry.value) : null;

    return (
      <div
        key={entry.key}
        className="flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-start sm:justify-between"
      >
        <div className="min-w-0 sm:max-w-[44%]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[12.5px] font-medium text-ink">{entry.label}</span>
            <span className="rounded bg-surface2 px-1.5 py-0.5 font-mono text-[10.5px] text-muted">
              {entry.key}
            </span>
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                entry.configured ? 'bg-ok/10 text-ok' : 'bg-track text-muted'
              }`}
            >
              {entry.configured ? 'terisi' : 'kosong'}
            </span>
          </div>
          <p className="mt-0.5 text-[11.5px] text-muted">{entry.description}</p>
        </div>

        <div className="flex flex-1 flex-col gap-1.5 sm:max-w-[52%]">
          <div className="flex items-center gap-1.5">
            <input
              type={entry.secret && !isRevealed && !hasDraft ? 'password' : 'text'}
              value={
                hasDraft
                  ? drafts[entry.key]!
                  : isRevealed
                    ? revealed[cacheKey]!
                    : entry.secret
                      ? ''
                      : entry.value
              }
              onChange={(e) => setDrafts((prev) => ({ ...prev, [entry.key]: e.target.value }))}
              placeholder={
                entry.secret
                  ? entry.configured
                    ? `${entry.value} (ketik untuk mengganti)`
                    : 'belum diisi — ketik token baru'
                  : 'kosong'
              }
              autoComplete="off"
              className="min-w-0 flex-1 rounded-[10px] border border-line bg-surface px-3 py-1.5 font-mono text-[12px] text-ink placeholder:text-muted/70 focus:border-accent/50 focus:outline-none"
            />

            {entry.secret && entry.configured ? (
              <>
                <button
                  type="button"
                  onClick={() => void toggleReveal(cacheKey, { target: 'env', key: entry.key })}
                  disabled={revealingKey === cacheKey}
                  title={isRevealed ? 'Sembunyikan' : 'Lihat nilai asli'}
                  aria-label={isRevealed ? `Sembunyikan ${entry.key}` : `Lihat ${entry.key}`}
                  className="icon-btn shrink-0"
                >
                  {isRevealed ? <EyeOff size={13} /> : <Eye size={13} />}
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopy(cacheKey, { target: 'env', key: entry.key })}
                  title="Salin nilai"
                  aria-label={`Salin ${entry.key}`}
                  className="icon-btn shrink-0"
                >
                  {copiedKey === cacheKey ? (
                    <Check size={13} className="text-ok" />
                  ) : (
                    <Copy size={13} />
                  )}
                </button>
              </>
            ) : null}
          </div>

          {helper ? <span className="text-[11px] tabular-nums text-muted">{helper}</span> : null}
        </div>
      </div>
    );
  };

  const entries = overview?.entries ?? [];
  const accounts = overview?.accounts ?? [];
  const cloudflareEntries = entries.filter((e) => CLOUDFLARE_KEYS.has(e.key));
  const primaryTokenEntries = entries.filter((e) => PRIMARY_TOKEN_KEYS.has(e.key));
  const advancedEntries = entries.filter(
    (e) => !CLOUDFLARE_KEYS.has(e.key) && !PRIMARY_TOKEN_KEYS.has(e.key),
  );

  const vercelCount = accounts.filter((a) => a.provider === 'vercel').length;
  const supabaseCount = accounts.filter((a) => a.provider === 'supabase').length;
  const cfConfigured = entries.find((e) => e.key === 'CLOUDFLARE_TOKEN')?.configured ?? false;
  const r2Configured =
    (entries.find((e) => e.key === 'R2_ACCOUNT_ID')?.configured ?? false) &&
    (entries.find((e) => e.key === 'R2_ACCESS_KEY_ID')?.configured ?? false) &&
    (entries.find((e) => e.key === 'R2_SECRET_ACCESS_KEY')?.configured ?? false);
  const r2BucketVal = entries.find((e) => e.key === 'R2_BUCKET')?.value || '*';

  const dirtyCount = Object.keys(drafts).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[21px] font-semibold leading-tight tracking-[-0.01em]">Pengaturan</h1>
          <p className="mt-1 text-[12.5px] text-muted">
            Kelola akun integrasi, kredensial layanan, dan preferensi cache Control Tower — sinkron
            otomatis dengan file <span className="font-mono">.env</span>.
          </p>
        </div>

        <button
          type="button"
          onClick={envQuery.refetch}
          className="inline-flex items-center gap-1.5 rounded-[10px] border border-line bg-surface px-3 py-1.5 text-[12.5px] text-muted hover:text-ink"
        >
          <RefreshCw
            size={13}
            className={envQuery.isFetching ? 'motion-safe:animate-spin' : undefined}
          />
          Muat ulang
        </button>
      </div>

      {loadError ? (
        <SectionError message={loadError} onRetry={envQuery.refetch} />
      ) : envQuery.isFetching && !overview ? (
        <div className="space-y-4">
          <KpiGridShimmer count={4} />
          <RowListShimmer rows={4} />
        </div>
      ) : overview ? (
        <>
          {/* Connection Status Strip */}
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4">
            <ConnectionCard
              icon={<Triangle size={12} />}
              label="Vercel"
              active={vercelCount > 0}
              detail={vercelCount > 0 ? `${vercelCount} akun terhubung` : 'Belum ada token Vercel'}
            />
            <ConnectionCard
              icon={<Database size={12} />}
              label="Supabase"
              active={supabaseCount > 0}
              detail={
                supabaseCount > 0 ? `${supabaseCount} akun terhubung` : 'Belum ada token Supabase'
              }
            />
            <ConnectionCard
              icon={<Cloud size={12} />}
              label="Cloudflare DNS"
              active={cfConfigured}
              detail={cfConfigured ? 'Token DNS aktif' : 'Token Cloudflare belum diisi'}
            />
            <ConnectionCard
              icon={<HardDrive size={12} />}
              label="Cloudflare R2"
              active={r2Configured}
              detail={
                r2Configured
                  ? r2BucketVal === '*'
                    ? 'Auto-discover semua bucket'
                    : `Bucket: ${r2BucketVal}`
                  : 'Tambahkan R2 key atau bucket via Storage'
              }
            />
          </div>

          {/* Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setTab('integrations')}
                className={`inline-flex items-center gap-1.5 rounded-[10px] border px-3 py-1.5 text-[12.5px] ${
                  tab === 'integrations'
                    ? 'border-accent/40 bg-accent-soft font-medium text-accent-ink'
                    : 'border-line bg-surface text-muted hover:text-ink'
                }`}
              >
                <KeyRound size={13} />
                Akun & Integrasi
              </button>
              <button
                type="button"
                onClick={() => setTab('advanced')}
                className={`inline-flex items-center gap-1.5 rounded-[10px] border px-3 py-1.5 text-[12.5px] ${
                  tab === 'advanced'
                    ? 'border-accent/40 bg-accent-soft font-medium text-accent-ink'
                    : 'border-line bg-surface text-muted hover:text-ink'
                }`}
              >
                <SlidersHorizontal size={13} />
                Cache & Lanjutan
              </button>
            </div>

            {dirtyCount > 0 ? (
              <span className="text-[12px] text-warn">
                {dirtyCount} perubahan belum disimpan
              </span>
            ) : null}
          </div>

          {tab === 'integrations' ? (
            <div className="space-y-6">
              {/* Multi-Account Section */}
              <section className="space-y-3">
                <div>
                  <h2 className="text-[12px] font-medium uppercase tracking-[0.04em] text-muted">
                    Multi-Akun Platform (Supabase & Vercel)
                  </h2>
                  <p className="mt-0.5 text-[11.5px] text-muted">
                    Tambahkan akun tambahan tanpa batas — tersimpan di{' '}
                    <span className="font-mono">accounts.json</span> di server.
                  </p>
                </div>

                {accMessage ? (
                  <div
                    className={`rounded-xl border px-3.5 py-2.5 text-[12.5px] ${
                      accMessage.type === 'ok'
                        ? 'border-ok/40 bg-ok/10 text-ok'
                        : 'border-danger/40 bg-danger/10 text-danger'
                    }`}
                  >
                    {accMessage.text}
                  </div>
                ) : null}

                <div className="card divide-y divide-line overflow-hidden">
                  {accounts.length === 0 ? (
                    <div className="px-4 py-5 text-[12.5px] text-muted">
                      Belum ada akun Supabase atau Vercel yang terhubung.
                    </div>
                  ) : (
                    accounts.map((account) => {
                      const cacheKey = `acc:${account.provider}:${account.id}`;
                      const isRevealed = revealed[cacheKey] !== undefined;
                      const Icon = account.provider === 'supabase' ? Database : Triangle;

                      return (
                        <div
                          key={cacheKey}
                          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-surface2 text-ink">
                              <Icon size={14} />
                            </span>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[13px] font-medium text-ink">
                                  {account.label}
                                </span>
                                <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[10.5px] font-medium text-accent-ink">
                                  {account.provider === 'supabase' ? 'Supabase' : 'Vercel'}
                                </span>
                                <span className="rounded-full bg-track px-1.5 py-0.5 text-[10px] text-muted">
                                  {account.source === 'env' ? 'dari .env' : 'accounts.json'}
                                </span>
                              </div>
                              <div className="mt-0.5 break-all font-mono text-[11.5px] text-muted">
                                {isRevealed ? revealed[cacheKey] : account.tokenHint}
                                {account.teamId ? ` · team: ${account.teamId}` : ''}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                void toggleReveal(cacheKey, {
                                  target: 'account',
                                  provider: account.provider,
                                  id: account.id,
                                })
                              }
                              disabled={revealingKey === cacheKey}
                              title={isRevealed ? 'Sembunyikan token' : 'Lihat token'}
                              className="icon-btn"
                            >
                              {isRevealed ? <EyeOff size={13} /> : <Eye size={13} />}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void handleCopy(cacheKey, {
                                  target: 'account',
                                  provider: account.provider,
                                  id: account.id,
                                })
                              }
                              title="Salin token"
                              className="icon-btn"
                            >
                              {copiedKey === cacheKey ? (
                                <Check size={13} className="text-ok" />
                              ) : (
                                <Copy size={13} />
                              )}
                            </button>
                            {account.source === 'file' ? (
                              <button
                                type="button"
                                onClick={() => handleDeleteAccount(account)}
                                disabled={deleteAccount.isPending}
                                title={`Hapus ${account.label}`}
                                className="rounded-lg border border-line p-1.5 text-muted hover:border-danger/40 hover:text-danger disabled:opacity-50"
                              >
                                <Trash2 size={13} />
                              </button>
                            ) : null}
                          </div>
                        </div>
                      );
                    })
                  )}

                  <form onSubmit={handleAddAccount} className="space-y-3 bg-surface2/25 p-4">
                    <div className="text-[11.5px] font-medium uppercase tracking-[0.04em] text-muted">
                      Tambah Akun Baru
                    </div>
                    <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                      <select
                        value={accProvider}
                        onChange={(e) => setAccProvider(e.target.value as AccountProvider)}
                        aria-label="Provider"
                        className="rounded-[10px] border border-line bg-surface px-3 py-1.5 text-[12.5px] text-ink focus:border-accent/50 focus:outline-none"
                      >
                        <option value="supabase">Supabase</option>
                        <option value="vercel">Vercel</option>
                      </select>

                      <input
                        type="text"
                        value={accLabel}
                        onChange={(e) => setAccLabel(e.target.value)}
                        placeholder="Label akun (mis. Klien A)"
                        className="rounded-[10px] border border-line bg-surface px-3 py-1.5 text-[12.5px] text-ink focus:border-accent/50 focus:outline-none"
                      />

                      <input
                        type="password"
                        value={accToken}
                        onChange={(e) => setAccToken(e.target.value)}
                        placeholder={
                          accProvider === 'supabase' ? 'Token sbp_...' : 'Token Vercel...'
                        }
                        autoComplete="off"
                        className="rounded-[10px] border border-line bg-surface px-3 py-1.5 font-mono text-[12px] text-ink focus:border-accent/50 focus:outline-none"
                      />

                      {accProvider === 'vercel' ? (
                        <input
                          type="text"
                          value={accTeamId}
                          onChange={(e) => setAccTeamId(e.target.value)}
                          placeholder="Team ID (opsional)"
                          className="rounded-[10px] border border-line bg-surface px-3 py-1.5 font-mono text-[12px] text-ink focus:border-accent/50 focus:outline-none"
                        />
                      ) : (
                        <button
                          type="submit"
                          disabled={addAccount.isPending}
                          className="inline-flex items-center justify-center gap-1.5 rounded-[10px] bg-accent px-3 py-1.5 text-[12.5px] font-medium text-white hover:opacity-90 disabled:opacity-50"
                        >
                          <Plus size={14} />
                          {addAccount.isPending ? 'Menyimpan…' : 'Tambah Akun'}
                        </button>
                      )}
                    </div>

                    {accProvider === 'vercel' ? (
                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={addAccount.isPending}
                          className="inline-flex items-center gap-1.5 rounded-[10px] bg-accent px-3.5 py-1.5 text-[12.5px] font-medium text-white hover:opacity-90 disabled:opacity-50"
                        >
                          <Plus size={14} />
                          {addAccount.isPending ? 'Menyimpan…' : 'Tambah Akun Vercel'}
                        </button>
                      </div>
                    ) : null}
                  </form>
                </div>
              </section>

              {/* Credentials synced with .env */}
              <form onSubmit={handleSaveEnv} className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="break-all text-[12px] font-medium uppercase tracking-[0.04em] text-muted">
                      Kredensial Layanan · <span className="font-mono">{overview.envFile}</span>
                    </h2>
                    <p className="mt-0.5 text-[11.5px] text-muted">
                      Sinkron dua arah — edit di sini atau langsung di file{' '}
                      <span className="font-mono">.env</span> langsung aktif tanpa restart.
                    </p>
                  </div>

                  <button
                    type="submit"
                    disabled={updateEnv.isPending || dirtyCount === 0}
                    className="inline-flex items-center gap-1.5 rounded-[10px] bg-accent px-3.5 py-1.5 text-[12.5px] font-medium text-white hover:opacity-90 disabled:opacity-40"
                  >
                    <Save size={13} />
                    {updateEnv.isPending
                      ? 'Menyimpan…'
                      : dirtyCount > 0
                        ? `Simpan Perubahan (${dirtyCount})`
                        : 'Simpan Perubahan'}
                  </button>
                </div>

                {envMessage ? (
                  <div
                    className={`rounded-xl border px-3.5 py-2.5 text-[12.5px] ${
                      envMessage.type === 'ok'
                        ? 'border-ok/40 bg-ok/10 text-ok'
                        : 'border-danger/40 bg-danger/10 text-danger'
                    }`}
                  >
                    {envMessage.text}
                  </div>
                ) : null}

                <div className="card overflow-hidden">
                  <header className="flex items-center gap-2 border-b border-line bg-surface2/40 px-4 py-2 text-[11px] font-medium uppercase tracking-[0.04em] text-muted">
                    <Cloud size={12} />
                    Cloudflare (DNS & R2 Object Storage)
                  </header>
                  <div className="divide-y divide-line">
                    {cloudflareEntries.map(renderEntryRow)}
                  </div>
                </div>

                <div className="card overflow-hidden">
                  <header className="flex items-center gap-2 border-b border-line bg-surface2/40 px-4 py-2 text-[11px] font-medium uppercase tracking-[0.04em] text-muted">
                    <KeyRound size={12} />
                    Token Akun Utama (Supabase & Vercel)
                  </header>
                  <div className="divide-y divide-line">
                    {primaryTokenEntries.map(renderEntryRow)}
                  </div>
                </div>
              </form>
            </div>
          ) : (
            /* Tab 2: Cache & Lanjutan */
            <form onSubmit={handleSaveEnv} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[12px] font-medium uppercase tracking-[0.04em] text-muted">
                    Durasi Cache & Pengaturan Lanjutan
                  </h2>
                  <p className="mt-0.5 text-[11.5px] text-muted">
                    Atur TTL cache server (dalam milidetik) dan referensi project khusus.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={updateEnv.isPending || dirtyCount === 0}
                  className="inline-flex items-center gap-1.5 rounded-[10px] bg-accent px-3.5 py-1.5 text-[12.5px] font-medium text-white hover:opacity-90 disabled:opacity-40"
                >
                  <Save size={13} />
                  {updateEnv.isPending
                    ? 'Menyimpan…'
                    : dirtyCount > 0
                      ? `Simpan Perubahan (${dirtyCount})`
                      : 'Simpan Perubahan'}
                </button>
              </div>

              {envMessage ? (
                <div
                  className={`rounded-xl border px-3.5 py-2.5 text-[12.5px] ${
                    envMessage.type === 'ok'
                      ? 'border-ok/40 bg-ok/10 text-ok'
                      : 'border-danger/40 bg-danger/10 text-danger'
                  }`}
                >
                  {envMessage.text}
                </div>
              ) : null}

              <div className="card divide-y divide-line overflow-hidden">
                {advancedEntries.map(renderEntryRow)}
              </div>

              <div className="flex items-start gap-2.5 rounded-xl border border-line/70 bg-surface2/40 px-4 py-3 text-[12px] text-muted">
                <ShieldCheck size={15} className="mt-0.5 shrink-0 text-ok" />
                <span>
                  Kredensial autentikasi Control Tower (<span className="font-mono">AUTH_USERNAME</span>,{' '}
                  <span className="font-mono">AUTH_PASSWORD_HASH</span>, dan{' '}
                  <span className="font-mono">AUTH_SECRET</span>) dilindungi dan hanya bisa diubah
                  langsung di file <span className="font-mono">.env</span> server.
                </span>
              </div>
            </form>
          )}
        </>
      ) : null}
    </div>
  );
}
