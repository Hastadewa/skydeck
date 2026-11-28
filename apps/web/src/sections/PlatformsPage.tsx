import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  ChevronDown,
  Clock,
  Cloud,
  Database,
  Globe,
  KeyRound,
  Pencil,
  Plus,
  RefreshCw,
  Server,
  Shield,
  Table2,
  Trash2,
  Triangle,
  Users,
  X,
} from 'lucide-react';
import type {
  DomainHealthCheck,
  SupabaseProjectRow,
  VercelProjectRow,
} from '@skydeck/shared';
import {
  useAddCustomPlatform,
  useCloudflare,
  useCustomPlatforms,
  useDeleteCustomPlatform,
  useDomainHealth,
  useDomains,
  useMonitors,
  useSupabase,
  useSupabaseDetail,
  useSystem,
  useUpdateCustomPlatform,
  useVercel,
} from '../api/queries.js';
import { DetailPanelShimmer, RowListShimmer } from '../components/Shimmer.js';
import { EmptyState } from '../components/States.js';
import { StatusDot, type DeploymentStatus } from '../components/StatusDot.js';
import { TumbuhLogo } from '../components/TumbuhLogo.js';
import { formatBytes, formatDate, formatDays, timeAgo } from '../lib/format.js';
import { buildPlatformList, type PlatformItem } from '../lib/platforms.js';
import { formatDateTime } from '../lib/tumbuh.js';
import { useUi } from '../lib/ui.js';
import { partitionVercelDomains } from '../lib/vercel.js';

function KpiCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: ReactNode;
  hint: string;
}): ReactNode {
  return (
    <div className="card px-3.5 py-3 sm:px-4 sm:py-3.5">
      <div className="text-[11px] uppercase tracking-[0.04em] text-muted sm:text-[11.5px]">
        {label}
      </div>
      <div className="mt-1.5 text-[22px] font-semibold leading-none tabular-nums sm:text-[24px]">
        {value}
      </div>
      <div className="mt-1.5 text-[11px] leading-snug text-muted sm:text-[11.5px]">{hint}</div>
    </div>
  );
}

function DomainHealthPill({
  health,
  compact = false,
}: {
  health: DomainHealthCheck | undefined;
  compact?: boolean;
}): ReactNode {
  if (!health) return null;
  if (health.state === 'inactive_dns') {
    return (
      <span
        title={health.message}
        className="inline-flex items-center gap-1 rounded-full bg-danger/10 px-2 py-0.5 text-[10.5px] font-medium text-danger"
      >
        <AlertTriangle size={10} />
        Domain sudah tidak aktif
      </span>
    );
  }
  if (health.state === 'http_error' || health.state === 'unreachable') {
    return (
      <span
        title={health.message}
        className="inline-flex items-center gap-1 rounded-full bg-warn/10 px-2 py-0.5 text-[10.5px] font-medium text-warn"
      >
        {health.statusCode ? `HTTP ${health.statusCode}` : 'Tidak terjangkau'}
      </span>
    );
  }
  if (compact) {
    return (
      <span
        title={`${health.message}${health.latencyMs ? ` (${health.latencyMs} ms)` : ''}`}
        className="inline-flex items-center gap-1 rounded-full bg-ok/10 px-2 py-0.5 text-[10.5px] text-ok"
      >
        <span className="h-1.5 w-1.5 rounded-full bg-ok" />
        aktif
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-ok/10 px-2 py-0.5 text-[10.5px] text-ok">
      <span className="h-1.5 w-1.5 rounded-full bg-ok" />
      HTTP {health.statusCode ?? 200}
      {health.latencyMs ? ` · ${health.latencyMs} ms` : ''}
    </span>
  );
}

function PlatformFormModal({
  editing,
  vercelProjects,
  supabaseProjects,
  onClose,
}: {
  editing: PlatformItem | null;
  vercelProjects: VercelProjectRow[];
  supabaseProjects: SupabaseProjectRow[];
  onClose: () => void;
}): ReactNode {
  const addMutation = useAddCustomPlatform();
  const updateMutation = useUpdateCustomPlatform();

  const [name, setName] = useState(editing?.name ?? '');
  const [url, setUrl] = useState(editing?.customEntry?.url ?? editing?.primaryUrl ?? '');
  const [vercelProjectId, setVercelProjectId] = useState(
    editing?.customEntry?.vercelProjectId ?? editing?.vercel?.id ?? '',
  );
  const [supabaseProjectId, setSupabaseProjectId] = useState(
    editing?.customEntry?.supabaseProjectId ?? editing?.supabase?.id ?? '',
  );
  const [keywords, setKeywords] = useState(editing?.customEntry?.keywords.join(', ') ?? '');
  const [status, setStatus] = useState<'active' | 'inactive'>(editing?.status ?? 'active');
  const [note, setNote] = useState(editing?.note ?? '');
  const [formErr, setFormErr] = useState<string | null>(null);

  const isPending = addMutation.isPending || updateMutation.isPending;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setFormErr(null);

    if (!name.trim()) {
      setFormErr('Nama platform wajib diisi.');
      return;
    }

    const kwList = keywords
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const payload = {
      name: name.trim(),
      ...(url.trim() ? { url: url.trim() } : {}),
      domains: [],
      keywords: kwList,
      status,
      ...(note.trim() ? { note: note.trim() } : {}),
      ...(vercelProjectId ? { vercelProjectId } : {}),
      ...(supabaseProjectId ? { supabaseProjectId } : {}),
    };

    if (editing?.customId) {
      updateMutation.mutate(
        { id: editing.customId, input: payload },
        {
          onSuccess: (res) => {
            if (!res.ok) {
              setFormErr(res.error.message);
              return;
            }
            onClose();
          },
        },
      );
      return;
    }

    addMutation.mutate(payload, {
      onSuccess: (res) => {
        if (!res.ok) {
          setFormErr(res.error.message);
          return;
        }
        onClose();
      },
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="card w-full max-w-lg overflow-hidden bg-bg shadow-xl">
        <header className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 className="text-[14px] font-semibold text-ink">
            {editing ? `Edit & Hubungkan · ${editing.name}` : 'Tambah Platform'}
          </h2>
          <button type="button" onClick={onClose} aria-label="Tutup" className="icon-btn">
            <X size={15} />
          </button>
        </header>

        <form onSubmit={handleSubmit} className="max-h-[80vh] space-y-3 overflow-y-auto p-4">
          {formErr ? (
            <div className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-[12px] text-danger">
              {formErr}
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-[12px] text-muted">Nama Platform</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="mis. Dailycare / Postflow"
                className="w-full rounded-[10px] border border-line bg-surface px-3 py-1.5 text-[12.5px] text-ink focus:border-accent/50 focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[12px] text-muted">URL Web (opsional)</label>
              <input
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-[10px] border border-line bg-surface px-3 py-1.5 font-mono text-[12px] text-ink focus:border-accent/50 focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[12px] text-muted">Hubungkan Project Vercel</label>
              <select
                value={vercelProjectId}
                onChange={(e) => setVercelProjectId(e.target.value)}
                className="w-full rounded-[10px] border border-line bg-surface px-3 py-1.5 text-[12.5px] text-ink focus:border-accent/50 focus:outline-none"
              >
                <option value="">— Tidak dihubungkan —</option>
                {vercelProjects.map((vp) => (
                  <option key={`${vp.accountId ?? 'def'}:${vp.id}`} value={vp.id}>
                    {vp.name}
                    {vp.accountLabel ? ` (${vp.accountLabel})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[12px] text-muted">Hubungkan Project Supabase</label>
              <select
                value={supabaseProjectId}
                onChange={(e) => setSupabaseProjectId(e.target.value)}
                className="w-full rounded-[10px] border border-line bg-surface px-3 py-1.5 text-[12.5px] text-ink focus:border-accent/50 focus:outline-none"
              >
                <option value="">— Tidak dihubungkan —</option>
                {supabaseProjects.map((sp) => (
                  <option key={`${sp.accountId ?? 'def'}:${sp.id}`} value={sp.id}>
                    {sp.name}
                    {sp.accountLabel ? ` (${sp.accountLabel})` : ''}
                    {sp.status !== 'ACTIVE_HEALTHY' ? ' · nonaktif' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[12px] text-muted">Kata kunci DNS/PM2 (pisahkan koma)</label>
              <input
                type="text"
                value={keywords}
                onChange={(e) => setKeywords(e.target.value)}
                placeholder="mis. posflow, postflow"
                className="w-full rounded-[10px] border border-line bg-surface px-3 py-1.5 font-mono text-[12px] text-ink focus:border-accent/50 focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[12px] text-muted">Status (bila tanpa Vercel/Supabase)</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as 'active' | 'inactive')}
                className="w-full rounded-[10px] border border-line bg-surface px-3 py-1.5 text-[12.5px] text-ink focus:border-accent/50 focus:outline-none"
              >
                <option value="active">Aktif</option>
                <option value="inactive">Nonaktif</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[12px] text-muted">Catatan (opsional)</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="mis. Web di VPS atau digabung dengan project Vercel"
              className="w-full rounded-[10px] border border-line bg-surface px-3 py-1.5 text-[12.5px] text-ink focus:border-accent/50 focus:outline-none"
            />
          </div>

          <p className="text-[11px] text-muted">
            Tips: Jika nama project Vercel & Supabase berbeda (mis. <span className="font-mono">educare</span> &{' '}
            <span className="font-mono">dailycare</span>), pilih keduanya di atas agar otomatis
            menyatu menjadi 1 kartu platform.
          </p>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-[10px] border border-line px-3 py-1.5 text-[12.5px] text-muted hover:text-ink"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="rounded-[10px] bg-accent px-3.5 py-1.5 text-[12.5px] font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              {isPending ? 'Menyimpan…' : 'Simpan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function SupabaseActivityAndDetail({ item }: { item: PlatformItem }): ReactNode {
  const supa = item.supabase;
  if (!supa) return null;

  const isActive = supa.status === 'ACTIVE_HEALTHY';
  const accountId = supa.accountId ?? 'env-default';
  const detailQuery = useSupabaseDetail(accountId, supa.id, isActive);
  const detail = detailQuery.data?.ok ? detailQuery.data.data : null;
  const isTumbuh = supa.name.trim().toLowerCase() === 'tumbuh';

  const totalUserCount =
    detail?.auth && detail.auth.totalUsers > 0
      ? detail.auth.totalUsers
      : detail?.appUserCount ?? 0;
  const userSourceLabel =
    detail?.auth && detail.auth.totalUsers > 0
      ? 'auth.users'
      : detail?.appUserCount !== null && detail?.appUserCount !== undefined
        ? 'public.users'
        : 'user';

  return (
    <div className="space-y-3 lg:col-span-2">
      <div className="space-y-3 rounded-xl border border-line bg-surface p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock size={14} className="text-accent" />
            <span className="text-[12.5px] font-semibold text-ink">
              Aktivitas User & Update Terakhir
            </span>
            {detail?.lastDataUpdateAt ? (
              <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent-ink">
                Update {timeAgo(detail.lastDataUpdateAt)}
              </span>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {isTumbuh ? (
              <Link
                to="/platform/tumbuh"
                className="inline-flex items-center gap-1 rounded-lg border border-accent/40 bg-accent-soft px-2.5 py-1 text-[11.5px] font-medium text-accent-ink hover:opacity-90"
              >
                Lihat Semua {detail?.auth?.totalUsers ?? ''} User Tumbuh
                <ArrowUpRight size={11} />
              </Link>
            ) : null}
            {isActive ? (
              <button
                type="button"
                onClick={detailQuery.refetch}
                className="inline-flex items-center gap-1 rounded-lg border border-line px-2 py-1 text-[11px] text-muted hover:text-ink"
              >
                <RefreshCw
                  size={11}
                  className={detailQuery.isFetching ? 'motion-safe:animate-spin' : undefined}
                />
                Refresh
              </button>
            ) : null}
          </div>
        </div>

        {!isActive ? (
          <p className="text-[12px] text-muted">
            Database Supabase sedang berstatus <span className="font-medium text-ink">nonaktif</span>{' '}
            — data aktivitas user & update tabel tidak tersedia saat database dipause.
          </p>
        ) : detailQuery.isFetching && !detail ? (
          <DetailPanelShimmer />
        ) : detail ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5 text-[12px] sm:grid-cols-4">
              <div className="rounded-lg bg-surface2/50 px-3 py-2">
                <div className="text-[10.5px] uppercase text-muted">Update Terakhir</div>
                <div className="mt-0.5 font-semibold text-ink">
                  {detail.lastDataUpdateAt ? timeAgo(detail.lastDataUpdateAt) : 'belum ada'}
                </div>
                <div className="text-[10.5px] text-muted">
                  {formatDateTime(detail.lastDataUpdateAt ?? null)}
                </div>
              </div>

              <div className="rounded-lg bg-surface2/50 px-3 py-2">
                <div className="text-[10.5px] uppercase text-muted">
                  Total User ({userSourceLabel})
                </div>
                <div className="mt-0.5 font-semibold tabular-nums text-ink">{totalUserCount}</div>
                <div className="text-[10.5px] text-muted">
                  {detail.auth && detail.auth.totalUsers > 0
                    ? `aktif 24j: ${detail.auth.active24h} · 7h: ${detail.auth.active7d}`
                    : 'tabel aplikasi'}
                </div>
              </div>

              <div className="rounded-lg bg-surface2/50 px-3 py-2">
                <div className="text-[10.5px] uppercase text-muted">Database & Disk</div>
                <div className="mt-0.5 font-semibold tabular-nums text-ink">
                  {detail.database ? formatBytes(detail.database.sizeBytes) : '—'}
                </div>
                <div className="text-[10.5px] text-muted">
                  {detail.disk
                    ? `disk ${detail.disk.percent ?? 0}% (${formatBytes(detail.disk.usedBytes)})`
                    : `${detail.database?.publicTableCount ?? 0} tabel`}
                </div>
              </div>

              <div className="rounded-lg bg-surface2/50 px-3 py-2">
                <div className="text-[10.5px] uppercase text-muted">Request API (24j)</div>
                <div className="mt-0.5 font-semibold tabular-nums text-ink">
                  {detail.requests24h
                    ? new Intl.NumberFormat('id-ID').format(detail.requests24h.total)
                    : '—'}
                </div>
                <div className="text-[10.5px] text-muted">
                  {detail.requests24h
                    ? `REST ${detail.requests24h.rest} · Auth ${detail.requests24h.auth}`
                    : '—'}
                </div>
              </div>
            </div>

            {detail.services.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10.5px] font-medium uppercase tracking-[0.04em] text-muted">
                  Service:
                </span>
                {detail.services.map((svc) => (
                  <span
                    key={svc.name}
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] ${
                      svc.healthy ? 'bg-ok/10 text-ok' : 'bg-danger/10 text-danger'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${svc.healthy ? 'bg-ok' : 'bg-danger'}`}
                    />
                    {svc.name}
                  </span>
                ))}
                <div className="flex w-full items-center justify-between gap-2 pt-1 sm:ml-auto sm:w-auto sm:pt-0">
                  <span className="font-mono text-[11px] text-muted">
                    {supa.region}
                    {supa.databaseVersion
                      ? ` · PG ${supa.databaseVersion.split('.').slice(0, 2).join('.')}`
                      : ''}
                  </span>
                  <a
                    href={supa.dashboardUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-0.5 text-[11px] text-muted hover:text-ink"
                  >
                    Supabase
                    <ArrowUpRight size={11} />
                  </a>
                </div>
              </div>
            ) : null}

            <div className="grid gap-3 md:grid-cols-2">
              {detail.recentUsers && detail.recentUsers.length > 0 ? (
                <div className="overflow-hidden rounded-lg border border-line/70">
                  <div className="flex items-center justify-between border-b border-line/70 bg-surface2/40 px-3 py-1.5">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.04em] text-muted">
                      <Users size={12} />
                      User Terakhir Aktif
                    </span>
                    <span className="text-[10.5px] text-muted">
                      Top {detail.recentUsers.length}
                    </span>
                  </div>
                  <div className="divide-y divide-line/60 text-[11.5px]">
                    {detail.recentUsers.slice(0, 6).map((user) => (
                      <div
                        key={user.id}
                        className="flex items-center justify-between gap-2 px-3 py-1.5"
                      >
                        <span className="truncate font-mono text-ink">{user.label}</span>
                        <span
                          title={formatDateTime(user.lastActiveAt ?? user.createdAt)}
                          className="shrink-0 tabular-nums text-muted"
                        >
                          {user.lastActiveAt ? timeAgo(user.lastActiveAt) : 'baru daftar'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {detail.tableActivity && detail.tableActivity.length > 0 ? (
                <div
                  className={`overflow-hidden rounded-lg border border-line/70 ${
                    !detail.recentUsers || detail.recentUsers.length === 0 ? 'md:col-span-2' : ''
                  }`}
                >
                  <div className="flex items-center justify-between border-b border-line/70 bg-surface2/40 px-3 py-1.5">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.04em] text-muted">
                      <Table2 size={12} />
                      Update Terakhir per Tabel
                    </span>
                    <span className="text-[10.5px] text-muted">
                      {detail.tableActivity.length} tabel
                    </span>
                  </div>
                  <div className="divide-y divide-line/60 text-[11.5px]">
                    {detail.tableActivity.slice(0, 6).map((tbl) => (
                      <div
                        key={tbl.tableName}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-ink">{tbl.tableName}</span>
                          <span className="rounded bg-track px-1.5 py-0.5 text-[10px] tabular-nums text-muted">
                            {new Intl.NumberFormat('id-ID').format(tbl.rowCount)} baris
                          </span>
                        </div>
                        <span
                          title={formatDateTime(tbl.lastUpdatedAt)}
                          className="tabular-nums text-muted"
                        >
                          {tbl.lastUpdatedAt
                            ? `${timeAgo(tbl.lastUpdatedAt)} (${formatDate(tbl.lastUpdatedAt)})`
                            : 'kosong'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function PlatformDetailPanel({
  item,
  healthByHost,
  onEdit,
  onDeleteCustom,
}: {
  item: PlatformItem;
  healthByHost: Map<string, DomainHealthCheck>;
  onEdit: (item: PlatformItem) => void;
  onDeleteCustom?: (id: string) => void;
}): ReactNode {
  const dom = item.vercel ? partitionVercelDomains(item.vercel.domains) : null;
  const primaryHost = item.primaryUrl
    ? item.primaryUrl.replace(/^https?:\/\//, '').split('/')[0]?.toLowerCase() ?? ''
    : '';
  const customHosts = [...(dom?.custom ?? []), ...(primaryHost ? [primaryHost] : [])].filter(
    Boolean,
  );
  const uniqueCustomHosts = [...new Set(customHosts.map((h) => h.toLowerCase()))];
  const deadDomains = uniqueCustomHosts
    .map((h) => healthByHost.get(h))
    .filter((h): h is DomainHealthCheck => Boolean(h && h.state === 'inactive_dns'));

  return (
    <div className="space-y-3 border-t border-line bg-surface2/25 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-[12px] text-muted">
          {item.note ? (
            item.note
          ) : !item.primaryUrl ? (
            <span>
              Belum ada URL web terhubung. Klik <strong className="text-ink">Edit / Atur URL</strong>{' '}
              untuk mengisi URL web atau menghubungkan ke project Vercel.
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {item.primaryUrl ? (
            <a
              href={item.primaryUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-accent/40 bg-accent-soft px-2.5 py-1 text-[11.5px] font-medium text-accent-ink hover:opacity-90"
            >
              Buka Web
              <ArrowUpRight size={11} />
            </a>
          ) : null}

          <button
            type="button"
            onClick={() => onEdit(item)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1 text-[11.5px] text-muted hover:text-ink"
          >
            <Pencil size={11} />
            Edit / Atur URL
          </button>

          {item.customId && onDeleteCustom ? (
            <button
              type="button"
              onClick={() => onDeleteCustom(item.customId!)}
              className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1 text-[11.5px] text-muted hover:border-danger/40 hover:text-danger"
            >
              <Trash2 size={11} />
              {item.vercel || item.supabase ? 'Reset tautan' : 'Hapus'}
            </button>
          ) : null}
        </div>
      </div>

      {deadDomains.length > 0 ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-danger/40 bg-danger/10 px-3.5 py-2.5 text-[12px] text-danger">
          <AlertTriangle size={15} className="mt-0.5 shrink-0" />
          <div>
            <span className="font-semibold">Domain sudah tidak aktif: </span>
            <span className="font-mono">{deadDomains.map((d) => d.host).join(', ')}</span> — DNS
            tidak ditemukan (kemungkinan domain sudah kedaluwarsa atau belum diarahkan).
          </div>
        </div>
      ) : null}

      <div className="grid gap-3 lg:grid-cols-2">
        {/* Aktivitas User & Update Terakhir + Detail Supabase */}
        {item.supabase ? <SupabaseActivityAndDetail item={item} /> : null}

        {/* Web / Vercel atau URL Kustom */}
        {item.vercel ? (
          <div className="space-y-2.5 rounded-xl border border-line bg-surface p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Triangle size={14} className="text-muted" />
                <span className="text-[12px] font-semibold text-ink">Web · Vercel</span>
                <StatusDot
                  state={(item.vercel.latestDeployment?.state ?? 'unknown') as DeploymentStatus}
                />
                {item.vercel.accountLabel ? (
                  <span className="rounded-full bg-track px-1.5 py-0.5 text-[10px] text-muted">
                    {item.vercel.accountLabel}
                  </span>
                ) : null}
              </div>

              <a
                href={item.vercel.dashboardUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-line px-2 py-0.5 text-[11px] text-muted hover:text-ink"
              >
                Vercel
                <ArrowUpRight size={11} />
              </a>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-muted">
              <span>Framework: {item.vercel.framework ?? '—'}</span>
              <span>·</span>
              <span>
                Update deploy terakhir:{' '}
                <strong className="font-medium text-ink">
                  {item.vercel.latestDeployment
                    ? `${timeAgo(item.vercel.latestDeployment.createdAt)} (${formatDate(item.vercel.latestDeployment.createdAt)})`
                    : 'belum pernah'}
                </strong>
              </span>
            </div>

            {dom && (dom.custom.length > 0 || dom.vercelPrimary.length > 0) ? (
              <div className="space-y-1.5 pt-0.5">
                {[...dom.custom, ...dom.vercelPrimary].map((d) => {
                  const health = healthByHost.get(d.toLowerCase());
                  const isDead = health?.state === 'inactive_dns';
                  return (
                    <div
                      key={d}
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[11.5px] ${
                        isDead ? 'border-danger/40 bg-danger/5' : 'border-line/70 bg-surface2/30'
                      }`}
                    >
                      <a
                        href={`https://${d}`}
                        target="_blank"
                        rel="noreferrer"
                        className={`inline-flex min-w-0 items-center gap-1.5 break-all font-mono ${
                          isDead ? 'text-danger line-through' : 'text-ink hover:text-accent'
                        }`}
                      >
                        <Globe size={11} className="shrink-0" />
                        {d}
                      </a>
                      <DomainHealthPill health={health} />
                    </div>
                  );
                })}
              </div>
            ) : null}
          </div>
        ) : item.primaryUrl ? (
          <div className="space-y-2.5 rounded-xl border border-line bg-surface p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Globe size={14} className="text-muted" />
                <span className="text-[12px] font-semibold text-ink">URL Web</span>
              </div>
              <DomainHealthPill health={healthByHost.get(primaryHost)} />
            </div>
            <a
              href={item.primaryUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex max-w-full items-center gap-1.5 break-all font-mono text-[12px] text-ink hover:text-accent"
            >
              {item.primaryUrl}
              <ArrowUpRight size={12} className="shrink-0" />
            </a>
          </div>
        ) : null}

        {/* Cloudflare DNS & Domain */}
        <div className="space-y-2.5 rounded-xl border border-line bg-surface p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Cloud size={14} className="text-muted" />
              <span className="text-[12px] font-semibold text-ink">Cloudflare DNS & Domain</span>
            </div>
            <Link
              to="/domains"
              className="inline-flex items-center gap-1 text-[11px] text-muted hover:text-ink"
            >
              Semua DNS
              <ArrowUpRight size={11} />
            </Link>
          </div>

          {item.matchedDomains.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {item.matchedDomains.map((d) => (
                <span
                  key={d.domain}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface2/40 px-2 py-1 text-[11px]"
                >
                  <Globe size={11} className="text-muted" />
                  <span className="font-mono text-ink">{d.domain}</span>
                  <span className="text-muted">· {formatDays(d.daysLeft)}</span>
                </span>
              ))}
            </div>
          ) : null}

          {item.cloudflareRecords.length > 0 ? (
            <div className="divide-y divide-line/60 rounded-lg border border-line/70 text-[11.5px]">
              {item.cloudflareRecords.map((rec) => (
                <div
                  key={rec.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5"
                >
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="rounded bg-track px-1 py-0.5 font-mono text-[10px] text-muted">
                      {rec.type}
                    </span>
                    <span className="truncate font-mono text-ink">{rec.name}</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px]">
                    <span className="max-w-[160px] truncate font-mono text-muted">
                      {rec.content}
                    </span>
                    {rec.proxied ? (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-warn/10 px-1.5 py-0.5 text-[10px] text-warn">
                        <Shield size={9} />
                        proxied
                      </span>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[11.5px] text-muted">
              Tidak ada record DNS Cloudflare yang terhubung langsung ke platform ini.
            </p>
          )}
        </div>

        {/* Server / PM2 & Uptime Monitor */}
        <div className="space-y-2.5 rounded-xl border border-line bg-surface p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Server size={14} className="text-muted" />
              <span className="text-[12px] font-semibold text-ink">Server (PM2 & Uptime)</span>
            </div>
            <Link
              to="/server"
              className="inline-flex items-center gap-1 text-[11px] text-muted hover:text-ink"
            >
              Kelola di Server
              <ArrowUpRight size={11} />
            </Link>
          </div>

          {item.monitors.length > 0 ? (
            <div className="space-y-1.5">
              {item.monitors.map((mon) => (
                <div
                  key={mon.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line/70 px-2.5 py-1.5 text-[11.5px]"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-medium ${
                        mon.ok ? 'bg-ok/10 text-ok' : 'bg-danger/10 text-danger'
                      }`}
                    >
                      {mon.ok ? 'UP' : 'DOWN'}
                    </span>
                    <span className="truncate font-medium text-ink">{mon.name}</span>
                  </div>
                  <span className="tabular-nums text-muted">
                    {mon.statusCode ? `HTTP ${mon.statusCode}` : mon.error ?? '—'}
                    {mon.latencyMs !== null ? ` · ${mon.latencyMs} ms` : ''}
                  </span>
                </div>
              ))}
            </div>
          ) : null}

          {item.pm2Services.length > 0 ? (
            <div className="space-y-1.5">
              {item.pm2Services.map((svc, idx) => (
                <div
                  key={`${svc.name}-${idx}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line/70 px-2.5 py-1.5 text-[11.5px]"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <Activity size={12} className="shrink-0 text-ok" />
                    <span className="truncate font-mono text-ink">{svc.name}</span>
                    <span className="shrink-0 text-[10.5px] text-muted">{svc.status}</span>
                  </div>
                  <span className="tabular-nums text-muted">
                    {formatBytes(svc.memoryBytes)} · CPU {Math.round(svc.cpu)}%
                  </span>
                </div>
              ))}
            </div>
          ) : null}

          {item.monitors.length === 0 && item.pm2Services.length === 0 ? (
            <p className="text-[11.5px] text-muted">
              Belum ada proses PM2 atau URL Uptime Monitor yang cocok. Tambahkan URL di menu Server
              untuk memantau uptime & latensi.
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function PlatformsPage(): ReactNode {
  const { search, refreshAll } = useUi();
  const vercel = useVercel();
  const supabase = useSupabase();
  const cloudflare = useCloudflare();
  const domains = useDomains();
  const monitors = useMonitors();
  const system = useSystem();
  const custom = useCustomPlatforms();
  const deleteCustom = useDeleteCustomPlatform();

  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PlatformItem | null>(null);

  const vercelProjects = vercel.data?.ok ? vercel.data.data : [];
  const supabaseProjects = supabase.data?.ok ? supabase.data.data : [];

  const platforms = useMemo(
    () =>
      buildPlatformList({
        vercel: vercelProjects,
        supabase: supabaseProjects,
        cloudflare: cloudflare.data?.ok ? cloudflare.data.data : null,
        domains: domains.data?.ok ? domains.data.data : [],
        monitors: monitors.data?.ok ? monitors.data.data : [],
        system: system.data?.ok ? system.data.data : null,
        custom: custom.data?.ok ? custom.data.data : [],
      }),
    [
      vercelProjects,
      supabaseProjects,
      cloudflare.data,
      domains.data,
      monitors.data,
      system.data,
      custom.data,
    ],
  );

  const hostsToCheck = useMemo(() => {
    const hosts = new Set<string>();
    for (const p of platforms) {
      if (p.primaryUrl) {
        const host = p.primaryUrl.replace(/^https?:\/\//, '').split('/')[0];
        if (host) hosts.add(host.toLowerCase());
      }
      if (p.vercel) {
        const dom = partitionVercelDomains(p.vercel.domains);
        for (const c of dom.custom) hosts.add(c.toLowerCase());
        for (const vp of dom.vercelPrimary) hosts.add(vp.toLowerCase());
      }
    }
    return [...hosts];
  }, [platforms]);

  const domainHealthQuery = useDomainHealth(hostsToCheck);
  const healthByHost = useMemo(() => {
    const map = new Map<string, DomainHealthCheck>();
    if (domainHealthQuery.data?.ok) {
      for (const item of domainHealthQuery.data.data) {
        map.set(item.host.toLowerCase(), item);
      }
    }
    return map;
  }, [domainHealthQuery.data]);

  const deadDomainCount = useMemo(() => {
    let count = 0;
    for (const h of healthByHost.values()) {
      if (h.state === 'inactive_dns') count += 1;
    }
    return count;
  }, [healthByHost]);

  const activeCount = platforms.filter((p) => p.status === 'active').length;
  const inactiveCount = platforms.length - activeCount;

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return platforms.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      const haystack = [
        item.name,
        item.primaryUrl ?? '',
        item.vercel?.accountLabel ?? '',
        item.supabase?.accountLabel ?? '',
        item.cloudflareRecords.map((r) => r.name).join(' '),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [platforms, statusFilter, search]);

  const isFetching =
    vercel.isFetching ||
    supabase.isFetching ||
    cloudflare.isFetching ||
    domainHealthQuery.isFetching;

  const handleRefresh = () => {
    refreshAll();
    domainHealthQuery.refetch();
  };

  const openAdd = () => {
    setEditing(null);
    setModalOpen(true);
  };

  const openEdit = (item: PlatformItem) => {
    setEditing(item);
    setModalOpen(true);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[21px] font-semibold leading-tight tracking-[-0.01em]">Platform</h1>
          <p className="mt-1 text-[12.5px] text-muted">
            Semua platform (aktif & nonaktif) — klik tiap platform untuk melihat aktivitas user
            terakhir, status domain, database, Cloudflare DNS, dan server.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/settings"
            className="inline-flex items-center gap-1.5 rounded-[10px] border border-line bg-surface px-3 py-1.5 text-[12.5px] text-muted hover:text-ink"
          >
            <KeyRound size={13} />
            Kelola Akun
          </Link>

          <button
            type="button"
            onClick={handleRefresh}
            className="inline-flex items-center gap-1.5 rounded-[10px] border border-line bg-surface px-3 py-1.5 text-[12.5px] text-muted hover:text-ink"
          >
            <RefreshCw size={13} className={isFetching ? 'motion-safe:animate-spin' : undefined} />
            Muat ulang
          </button>

          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 rounded-[10px] bg-accent px-3 py-1.5 text-[12.5px] font-medium text-white hover:opacity-90"
          >
            <Plus size={14} />
            Tambah Platform
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4">
        <KpiCard label="Total platform" value={platforms.length} hint="gabungan semua akun" />
        <KpiCard label="Aktif" value={activeCount} hint="web siap / database aktif" />
        <KpiCard label="Nonaktif" value={inactiveCount} hint="dipause atau belum aktif" />
        <KpiCard
          label="Domain tidak aktif"
          value={deadDomainCount}
          hint={deadDomainCount > 0 ? 'DNS mati / perlu dicek' : 'semua domain merespons'}
        />
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            { id: 'all', label: 'Semua', count: platforms.length },
            { id: 'active', label: 'Aktif', count: activeCount },
            { id: 'inactive', label: 'Nonaktif', count: inactiveCount },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setStatusFilter(tab.id)}
            className={`inline-flex items-center gap-1.5 rounded-[10px] border px-2.5 py-1 text-[12px] ${
              statusFilter === tab.id
                ? 'border-accent/40 bg-accent-soft font-medium text-accent-ink'
                : 'border-line bg-surface text-muted hover:text-ink'
            }`}
          >
            {tab.label}
            <span className="tabular-nums opacity-75">{tab.count}</span>
          </button>
        ))}
      </div>

      {platforms.length === 0 && (vercel.isFetching || supabase.isFetching) ? (
        <RowListShimmer rows={5} />
      ) : visible.length === 0 ? (
        <EmptyState
          text={
            platforms.length === 0
              ? 'Belum ada platform yang terdeteksi.'
              : 'Tidak ada platform yang cocok dengan filter atau pencarian.'
          }
        />
      ) : (
        <div className="card divide-y divide-line overflow-hidden">
          {visible.map((item) => {
            const open = Boolean(expanded[item.key]);
            const primaryHost = item.primaryUrl
              ? item.primaryUrl.replace(/^https?:\/\//, '').split('/')[0]?.toLowerCase()
              : null;
            const primaryHealth = primaryHost ? healthByHost.get(primaryHost) : undefined;
            const isTumbuh =
              item.supabase?.name.trim().toLowerCase() === 'tumbuh' ||
              item.name.trim().toLowerCase() === 'tumbuh';

            return (
              <div key={item.key}>
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-surface2/60">
                  <button
                    type="button"
                    onClick={() => setExpanded((prev) => ({ ...prev, [item.key]: !prev[item.key] }))}
                    aria-expanded={open}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <ChevronDown
                      size={15}
                      className={`shrink-0 text-muted transition-transform ${
                        open ? 'rotate-0' : '-rotate-90'
                      }`}
                    />
                    {isTumbuh ? (
                      <TumbuhLogo size={24} decorative className="shrink-0" />
                    ) : null}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[13.5px] font-semibold text-ink">
                          {item.name}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            item.status === 'active'
                              ? 'bg-ok/10 text-ok'
                              : 'bg-track text-muted'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              item.status === 'active' ? 'bg-ok' : 'bg-muted'
                            }`}
                          />
                          {item.status === 'active' ? 'Aktif' : 'Nonaktif'}
                        </span>
                        {item.statusNote ? (
                          <span className="rounded-full bg-warn/10 px-2 py-0.5 text-[10.5px] text-warn">
                            {item.statusNote}
                          </span>
                        ) : null}
                        {primaryHealth && primaryHealth.state !== 'active' ? (
                          <DomainHealthPill health={primaryHealth} compact />
                        ) : null}
                      </div>

                      {primaryHost ? (
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-[11.5px] text-muted">
                          <span
                            className={`break-all ${
                              primaryHealth?.state === 'inactive_dns'
                                ? 'text-danger/80 line-through'
                                : ''
                            }`}
                          >
                            {primaryHost}
                          </span>
                          {primaryHealth?.state === 'active' ? (
                            <DomainHealthPill health={primaryHealth} compact />
                          ) : null}
                        </div>
                      ) : (
                        <div className="mt-0.5 text-[11.5px] text-muted/70">
                          belum ada URL web · klik untuk atur / hubungkan
                        </div>
                      )}
                    </div>
                  </button>

                  <div className="flex flex-wrap items-center gap-1.5 pl-7 text-[11px] sm:pl-0">
                    {isTumbuh ? (
                      <Link
                        to="/platform/tumbuh"
                        className="inline-flex items-center gap-1 rounded-lg border border-accent/40 bg-accent-soft px-2.5 py-1 text-[11.5px] font-medium text-accent-ink hover:opacity-90"
                      >
                        <Users size={12} />
                        Monitor User
                        <ArrowUpRight size={11} />
                      </Link>
                    ) : null}
                    {item.primaryUrl && primaryHealth?.state !== 'inactive_dns' ? (
                      <a
                        href={item.primaryUrl}
                        target="_blank"
                        rel="noreferrer"
                        title={`Buka ${item.primaryUrl}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2 py-1 text-[11px] text-muted hover:text-ink"
                      >
                        Web
                        <ArrowUpRight size={11} />
                      </a>
                    ) : null}
                    {item.vercel ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2 py-0.5 text-muted">
                        <Triangle size={10} />
                        Vercel
                      </span>
                    ) : null}
                    {item.supabase ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2 py-0.5 text-muted">
                        <Database size={10} />
                        Supabase
                      </span>
                    ) : null}
                    {item.cloudflareRecords.length > 0 ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2 py-0.5 text-muted">
                        <Cloud size={10} />
                        CF ({item.cloudflareRecords.length})
                      </span>
                    ) : null}
                    {item.pm2Services.length > 0 || item.monitors.length > 0 ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2 py-0.5 text-muted">
                        <Server size={10} />
                        Server
                      </span>
                    ) : null}
                  </div>
                </div>

                {open ? (
                  <PlatformDetailPanel
                    item={item}
                    healthByHost={healthByHost}
                    onEdit={openEdit}
                    onDeleteCustom={(id) => deleteCustom.mutate(id)}
                  />
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      {modalOpen ? (
        <PlatformFormModal
          key={editing?.key ?? 'new'}
          editing={editing}
          vercelProjects={vercelProjects}
          supabaseProjects={supabaseProjects}
          onClose={() => setModalOpen(false)}
        />
      ) : null}
    </div>
  );
}
