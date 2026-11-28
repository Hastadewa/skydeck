import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import {
  AlertTriangle,
  ArrowUpRight,
  ChevronDown,
  Clock,
  Cloud,
  Database,
  FileCode2,
  FolderOpen,
  HardDrive,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import type {
  StorageBreakdownItem,
  StorageBucketDetail,
  StorageProviderKind,
  StorageSourceStatus,
} from '@skydeck/shared';
import {
  useAddStorageBucket,
  useDeleteStorageBucket,
  useStorage,
} from '../api/queries.js';
import { KpiGridShimmer, RowListShimmer, Shimmer } from '../components/Shimmer.js';
import { EmptyState, SectionError } from '../components/States.js';
import { formatBytes, formatDate, timeAgo } from '../lib/format.js';
import { formatDateTime } from '../lib/tumbuh.js';
import { useUi } from '../lib/ui.js';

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

function providerMeta(provider: StorageProviderKind): {
  label: string;
  badgeClass: string;
  icon: ReactNode;
} {
  if (provider === 'cloudflare_r2') {
    return {
      label: 'Cloudflare R2',
      badgeClass: 'bg-warn/10 text-warn',
      icon: <Cloud size={11} />,
    };
  }
  if (provider === 'supabase_storage') {
    return {
      label: 'Supabase Storage',
      badgeClass: 'bg-ok/10 text-ok',
      icon: <Database size={11} />,
    };
  }
  return {
    label: 'R2 / S3',
    badgeClass: 'bg-accent-soft text-accent-ink',
    icon: <HardDrive size={11} />,
  };
}

function percentTone(percent: number | null): { bar: string; pill: string } {
  if (percent === null) return { bar: 'bg-accent', pill: 'bg-track text-muted' };
  if (percent >= 90) return { bar: 'bg-danger', pill: 'bg-danger/10 text-danger' };
  if (percent >= 75) return { bar: 'bg-warn', pill: 'bg-warn/10 text-warn' };
  return { bar: 'bg-ok', pill: 'bg-ok/10 text-ok' };
}

function formatCount(n: number): string {
  return new Intl.NumberFormat('id-ID').format(n);
}

function AddBucketModal({ onClose }: { onClose: () => void }): ReactNode {
  const addMutation = useAddStorageBucket();
  const [kind, setKind] = useState<'r2' | 's3'>('r2');
  const [label, setLabel] = useState('');
  const [accountId, setAccountId] = useState('');
  const [endpoint, setEndpoint] = useState('');
  const [bucket, setBucket] = useState('');
  const [region, setRegion] = useState('auto');
  const [accessKeyId, setAccessKeyId] = useState('');
  const [secretAccessKey, setSecretAccessKey] = useState('');
  const [quotaGb, setQuotaGb] = useState('10');
  const [formErr, setFormErr] = useState<string | null>(null);

  const handleKindChange = (next: 'r2' | 's3') => {
    setKind(next);
    setRegion(next === 'r2' ? 'auto' : 'us-east-1');
    setQuotaGb(next === 'r2' ? '10' : '');
    setFormErr(null);
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setFormErr(null);

    if (!label.trim()) {
      setFormErr('Label bucket wajib diisi.');
      return;
    }
    if (!bucket.trim()) {
      setFormErr('Nama bucket wajib diisi.');
      return;
    }
    if (kind === 'r2' && !accountId.trim()) {
      setFormErr('Cloudflare Account ID wajib diisi untuk bucket R2.');
      return;
    }
    if (kind === 's3' && !endpoint.trim().startsWith('http')) {
      setFormErr('Endpoint URL harus diawali http:// atau https://.');
      return;
    }
    if (!accessKeyId.trim() || !secretAccessKey.trim()) {
      setFormErr('Access Key ID dan Secret Access Key wajib diisi.');
      return;
    }

    const parsedQuota = quotaGb.trim() ? Number(quotaGb.trim()) : null;
    if (parsedQuota !== null && (!Number.isFinite(parsedQuota) || parsedQuota <= 0)) {
      setFormErr('Kuota (GB) harus berupa angka lebih dari 0.');
      return;
    }

    addMutation.mutate(
      {
        label: label.trim(),
        kind,
        ...(kind === 'r2' ? { accountId: accountId.trim() } : { endpoint: endpoint.trim() }),
        bucket: bucket.trim(),
        ...(region.trim() ? { region: region.trim() } : {}),
        accessKeyId: accessKeyId.trim(),
        secretAccessKey: secretAccessKey.trim(),
        quotaGb: parsedQuota,
      },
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
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="card w-full max-w-lg overflow-hidden bg-bg shadow-xl">
        <header className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 className="text-[14px] font-semibold text-ink">Tambah Bucket R2 / S3</h2>
          <button type="button" onClick={onClose} aria-label="Tutup" className="icon-btn">
            <X size={15} />
          </button>
        </header>

        <form onSubmit={handleSubmit} className="max-h-[82vh] space-y-3 overflow-y-auto p-4">
          {formErr ? (
            <div className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-[12px] text-danger">
              {formErr}
            </div>
          ) : null}

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleKindChange('r2')}
              className={`flex-1 rounded-[10px] border px-3 py-1.5 text-[12px] ${
                kind === 'r2'
                  ? 'border-accent/40 bg-accent-soft font-medium text-accent-ink'
                  : 'border-line bg-surface text-muted hover:text-ink'
              }`}
            >
              Cloudflare R2
            </button>
            <button
              type="button"
              onClick={() => handleKindChange('s3')}
              className={`flex-1 rounded-[10px] border px-3 py-1.5 text-[12px] ${
                kind === 's3'
                  ? 'border-accent/40 bg-accent-soft font-medium text-accent-ink'
                  : 'border-line bg-surface text-muted hover:text-ink'
              }`}
            >
              S3 / MinIO Compatible
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-[12px] text-muted">Label Bucket</label>
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="mis. R2 Tumbuh Media"
                className="w-full rounded-[10px] border border-line bg-surface px-3 py-1.5 text-[12.5px] text-ink focus:border-accent/50 focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[12px] text-muted">Nama Bucket</label>
              <input
                type="text"
                value={bucket}
                onChange={(e) => setBucket(e.target.value)}
                placeholder="mis. tumbuh-storage"
                className="w-full rounded-[10px] border border-line bg-surface px-3 py-1.5 font-mono text-[12px] text-ink focus:border-accent/50 focus:outline-none"
              />
            </div>

            {kind === 'r2' ? (
              <div className="space-y-1 sm:col-span-2">
                <label className="text-[12px] text-muted">Cloudflare Account ID</label>
                <input
                  type="text"
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                  placeholder="mis. 833049e6413b00d4008408353be0d7e4"
                  className="w-full rounded-[10px] border border-line bg-surface px-3 py-1.5 font-mono text-[12px] text-ink focus:border-accent/50 focus:outline-none"
                />
                <p className="text-[11px] text-muted">
                  Endpoint otomatis:{' '}
                  <span className="font-mono">
                    https://{accountId.trim() || '<accountId>'}.r2.cloudflarestorage.com
                  </span>
                </p>
              </div>
            ) : (
              <div className="space-y-1 sm:col-span-2">
                <label className="text-[12px] text-muted">Endpoint URL</label>
                <input
                  type="url"
                  value={endpoint}
                  onChange={(e) => setEndpoint(e.target.value)}
                  placeholder="https://s3.ap-southeast-1.amazonaws.com"
                  className="w-full rounded-[10px] border border-line bg-surface px-3 py-1.5 font-mono text-[12px] text-ink focus:border-accent/50 focus:outline-none"
                />
              </div>
            )}

            <div className="space-y-1">
              <label className="text-[12px] text-muted">Region</label>
              <input
                type="text"
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                placeholder={kind === 'r2' ? 'auto' : 'us-east-1'}
                className="w-full rounded-[10px] border border-line bg-surface px-3 py-1.5 font-mono text-[12px] text-ink focus:border-accent/50 focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[12px] text-muted">Kuota Referensi (GB, opsional)</label>
              <input
                type="number"
                min="0.1"
                step="0.1"
                value={quotaGb}
                onChange={(e) => setQuotaGb(e.target.value)}
                placeholder={kind === 'r2' ? '10 (Free Tier R2)' : 'kosong = tanpa batas'}
                className="w-full rounded-[10px] border border-line bg-surface px-3 py-1.5 text-[12.5px] text-ink focus:border-accent/50 focus:outline-none"
              />
            </div>

            <div className="space-y-1 sm:col-span-2">
              <label className="text-[12px] text-muted">Access Key ID</label>
              <input
                type="text"
                value={accessKeyId}
                onChange={(e) => setAccessKeyId(e.target.value)}
                placeholder="S3 / R2 Access Key ID"
                className="w-full rounded-[10px] border border-line bg-surface px-3 py-1.5 font-mono text-[12px] text-ink focus:border-accent/50 focus:outline-none"
              />
            </div>

            <div className="space-y-1 sm:col-span-2">
              <label className="text-[12px] text-muted">Secret Access Key</label>
              <input
                type="password"
                value={secretAccessKey}
                onChange={(e) => setSecretAccessKey(e.target.value)}
                placeholder="S3 / R2 Secret Access Key"
                className="w-full rounded-[10px] border border-line bg-surface px-3 py-1.5 font-mono text-[12px] text-ink focus:border-accent/50 focus:outline-none"
              />
            </div>
          </div>

          <p className="text-[11px] text-muted">
            Kredensial disimpan lokal di <span className="font-mono">storage.json</span> (gitignored)
            dan hanya dipakai server Control Tower untuk membaca metadata daftar objek (<span className="font-mono">ListObjectsV2</span>).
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
              disabled={addMutation.isPending}
              className="rounded-[10px] bg-accent px-3.5 py-1.5 text-[12.5px] font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              {addMutation.isPending ? 'Menyimpan…' : 'Simpan Bucket'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function BreakdownCard({
  title,
  icon,
  items,
  emptyText,
}: {
  title: string;
  icon: ReactNode;
  items: StorageBreakdownItem[];
  emptyText: string;
}): ReactNode {
  const maxBytes = Math.max(1, ...items.map((item) => item.bytes));
  const maxCount = Math.max(1, ...items.map((item) => item.count));

  return (
    <div className="overflow-hidden rounded-xl border border-line bg-surface">
      <div className="flex items-center justify-between border-b border-line/70 bg-surface2/40 px-3 py-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.04em] text-muted">
          {icon}
          {title}
        </span>
        <span className="text-[10.5px] tabular-nums text-muted">{items.length} grup</span>
      </div>

      {items.length === 0 ? (
        <p className="px-3 py-3 text-[12px] text-muted">{emptyText}</p>
      ) : (
        <div className="space-y-2 p-3">
          {items.slice(0, 8).map((item) => {
            const pct =
              item.bytes > 0
                ? Math.max(4, Math.round((item.bytes / maxBytes) * 100))
                : Math.max(4, Math.round((item.count / maxCount) * 100));

            return (
              <div key={item.label} className="space-y-1 text-[11.5px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-mono text-ink">{item.label}</span>
                  <span className="shrink-0 tabular-nums text-muted">
                    {formatCount(item.count)} file · {formatBytes(item.bytes)}
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-track">
                  <div
                    className="h-full rounded-full bg-accent/80"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function BucketDetailPanel({
  bucket,
  onDelete,
  deleting,
}: {
  bucket: StorageBucketDetail;
  onDelete: (id: string) => void;
  deleting: boolean;
}): ReactNode {
  const tone = percentTone(bucket.percent);
  const [fileTab, setFileTab] = useState<'recent' | 'largest'>('recent');
  const largest = bucket.largestObjects ?? [];
  const displayedObjects = fileTab === 'largest' && largest.length > 0 ? largest : bucket.recentObjects;

  return (
    <div className="space-y-3 border-t border-line bg-surface2/25 p-4">
      {bucket.error ? (
        <div className="flex items-start gap-2 rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-[12px] text-danger">
          <AlertTriangle size={14} className="mt-0.5 shrink-0" />
          <span>{bucket.error}</span>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-muted">
          <span className="inline-flex items-center gap-1">
            <Clock size={12} />
            Upload terakhir:{' '}
            <strong className="font-medium text-ink">
              {bucket.lastUploadAt
                ? `${timeAgo(bucket.lastUploadAt)} (${formatDate(bucket.lastUploadAt)})`
                : 'belum ada'}
            </strong>
          </span>
          {bucket.createdAt ? (
            <span>Dibuat: {formatDate(bucket.createdAt)}</span>
          ) : null}
          {bucket.fileSizeLimitBytes ? (
            <span>Maks file: {formatBytes(bucket.fileSizeLimitBytes)}</span>
          ) : null}
          {bucket.location ? (
            <span className="font-mono text-[11.5px]">Lokasi: {bucket.location}</span>
          ) : null}
        </div>

        <div className="flex items-center gap-1.5">
          {bucket.dashboardUrl ? (
            <a
              href={bucket.dashboardUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1 text-[11.5px] text-muted hover:text-ink"
            >
              Dashboard
              <ArrowUpRight size={11} />
            </a>
          ) : null}
          {bucket.customConfigId ? (
            <button
              type="button"
              disabled={deleting}
              onClick={() => onDelete(bucket.customConfigId!)}
              className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1 text-[11.5px] text-muted hover:border-danger/40 hover:text-danger disabled:opacity-50"
            >
              <Trash2 size={11} />
              Hapus
            </button>
          ) : null}
        </div>
      </div>

      {bucket.allowedMimeTypes && bucket.allowedMimeTypes.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="text-muted">MIME diizinkan:</span>
          {bucket.allowedMimeTypes.map((mime) => (
            <span
              key={mime}
              className="rounded-md bg-track px-1.5 py-0.5 font-mono text-[10.5px] text-ink"
            >
              {mime}
            </span>
          ))}
        </div>
      ) : null}

      {bucket.quotaBytes !== null ? (
        <div className="space-y-1.5 rounded-xl border border-line bg-surface p-3">
          <div className="flex flex-wrap items-center justify-between gap-1 text-[12px]">
            <span className="text-muted">Penggunaan Kuota</span>
            <span className="font-medium tabular-nums text-ink">
              {formatBytes(bucket.totalBytes)} / {formatBytes(bucket.quotaBytes)}
              {bucket.percent !== null ? ` (${bucket.percent}%)` : ''}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-track">
            <div
              className={`h-full rounded-full ${tone.bar}`}
              style={{ width: `${Math.min(100, Math.max(bucket.totalBytes > 0 ? 2 : 0, bucket.percent ?? 0))}%` }}
            />
          </div>
        </div>
      ) : null}

      {bucket.truncated ? (
        <p className="text-[11.5px] text-warn">
          Catatan: Bucket memiliki lebih dari 5.000 objek; statistik dihitung dari 5.000 objek pertama.
        </p>
      ) : null}

      <div className="grid gap-3 md:grid-cols-2">
        <BreakdownCard
          title="Breakdown Folder / Prefix"
          icon={<FolderOpen size={12} />}
          items={bucket.byPrefix}
          emptyText="Belum ada folder atau objek di bucket ini."
        />
        <BreakdownCard
          title="Breakdown Ekstensi File"
          icon={<FileCode2 size={12} />}
          items={bucket.byExtension}
          emptyText="Belum ada file terdeteksi."
        />
      </div>

      <div className="overflow-hidden rounded-xl border border-line bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/70 bg-surface2/40 px-3 py-2">
          <span className="text-[11px] font-medium uppercase tracking-[0.04em] text-muted">
            {fileTab === 'largest' ? 'File Terbesar' : 'File Terbaru'} ({displayedObjects.length})
          </span>
          {largest.length > 0 ? (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setFileTab('recent')}
                className={`rounded-md px-2 py-0.5 text-[11px] ${
                  fileTab === 'recent'
                    ? 'bg-accent-soft font-medium text-accent-ink'
                    : 'text-muted hover:text-ink'
                }`}
              >
                Terbaru
              </button>
              <button
                type="button"
                onClick={() => setFileTab('largest')}
                className={`rounded-md px-2 py-0.5 text-[11px] ${
                  fileTab === 'largest'
                    ? 'bg-accent-soft font-medium text-accent-ink'
                    : 'text-muted hover:text-ink'
                }`}
              >
                Terbesar
              </button>
            </div>
          ) : null}
        </div>
        {displayedObjects.length === 0 ? (
          <p className="px-3 py-3 text-[12px] text-muted">
            Belum ada file di dalam bucket ini.
          </p>
        ) : (
          <>
            <div className="divide-y divide-line/60 sm:hidden">
              {displayedObjects.map((obj) => (
                <div
                  key={`m-${fileTab}-${obj.key}-${obj.lastModified ?? ''}`}
                  className="space-y-1 px-3 py-2.5 text-[12px]"
                >
                  <div className="break-all font-mono text-[11.5px] text-ink">{obj.key}</div>
                  <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums text-muted">
                    <span>{formatBytes(obj.sizeBytes)}</span>
                    <span title={formatDateTime(obj.lastModified)}>
                      {obj.lastModified ? timeAgo(obj.lastModified) : '—'}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full border-collapse text-left text-[12px]">
                <thead>
                  <tr>
                    {['Path / Nama File', 'Ukuran', 'Terakhir Diubah'].map((heading) => (
                      <th
                        key={heading}
                        className="border-b border-line/70 bg-surface2/20 px-3 py-2 text-[10.5px] font-medium uppercase tracking-[0.04em] text-muted"
                      >
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {displayedObjects.map((obj) => (
                    <tr
                      key={`${fileTab}-${obj.key}-${obj.lastModified ?? ''}`}
                      className="border-b border-line/60 last:border-0 hover:bg-surface2/40"
                    >
                      <td className="max-w-[380px] break-all px-3 py-2 font-mono text-[11.5px] text-ink">
                        {obj.key}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 tabular-nums text-muted">
                        {formatBytes(obj.sizeBytes)}
                      </td>
                      <td
                        className="whitespace-nowrap px-3 py-2 tabular-nums text-muted"
                        title={formatDateTime(obj.lastModified)}
                      >
                        {obj.lastModified ? timeAgo(obj.lastModified) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function SourceStatusCard({
  source,
  onAddBucket,
}: {
  source: StorageSourceStatus;
  onAddBucket: () => void;
}): ReactNode {
  return (
    <div className="card flex flex-col justify-between gap-2 px-3.5 py-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={`h-2 w-2 shrink-0 rounded-full ${
              source.available ? 'bg-ok' : source.error ? 'bg-warn' : 'bg-muted'
            }`}
          />
          <span className="text-[12.5px] font-semibold text-ink">{source.label}</span>
        </div>
        <span className="rounded-full bg-track px-2 py-0.5 text-[11px] tabular-nums text-muted">
          {source.bucketCount} bucket
        </span>
      </div>

      {source.error ? (
        <div className="space-y-1.5 text-[11.5px] text-muted">
          <p>{source.error}</p>
          <div className="flex flex-wrap items-center gap-2">
            {source.source === 'cloudflare_r2' ? (
              <>
                <button
                  type="button"
                  onClick={onAddBucket}
                  className="text-accent-ink underline-offset-2 hover:underline"
                >
                  Hubungkan via R2 Access Key
                </button>
                <span>·</span>
                <Link to="/settings" className="inline-flex items-center gap-1 hover:text-ink">
                  <KeyRound size={11} />
                  Pengaturan
                </Link>
              </>
            ) : (
              <Link to="/settings" className="inline-flex items-center gap-1 hover:text-ink">
                <KeyRound size={11} />
                Atur di Pengaturan
              </Link>
            )}
          </div>
        </div>
      ) : (
        <p className="text-[11.5px] text-muted">
          {source.bucketCount > 0
            ? 'Terhubung & siap dipantau.'
            : source.source === 's3_bucket'
              ? 'Klik "Tambah Bucket R2 / S3" untuk menambahkan bucket pakai Access Key.'
              : 'Terhubung, belum ada bucket dibuat.'}
        </p>
      )}
    </div>
  );
}

export function StoragePage(): ReactNode {
  const { search } = useUi();
  const query = useStorage(true);
  const deleteMutation = useDeleteStorageBucket();
  const [providerFilter, setProviderFilter] = useState<'all' | StorageProviderKind>('all');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [modalOpen, setModalOpen] = useState(false);

  const error = query.data && !query.data.ok ? query.data.error.message : null;
  const overview = query.data?.ok ? query.data.data : null;
  const buckets = overview?.buckets ?? [];
  const sources = overview?.sources ?? [];

  const countsByProvider = useMemo(() => {
    const counts: Record<StorageProviderKind, number> = {
      s3_bucket: 0,
      cloudflare_r2: 0,
      supabase_storage: 0,
    };
    for (const bucket of buckets) {
      counts[bucket.provider] += 1;
    }
    return counts;
  }, [buckets]);

  const visibleBuckets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return buckets.filter((bucket) => {
      if (providerFilter !== 'all' && bucket.provider !== providerFilter) return false;
      if (!q) return true;
      const haystack = [
        bucket.name,
        bucket.accountLabel,
        bucket.location ?? '',
        bucket.provider,
        bucket.byPrefix.map((p) => p.label).join(' '),
        bucket.recentObjects.map((o) => o.key).join(' '),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [buckets, providerFilter, search]);

  const activeSourceCount = sources.filter((s) => s.available).length;
  const defaultOpen = visibleBuckets.length <= 2;

  const isBucketOpen = (id: string) =>
    expanded[id] !== undefined ? expanded[id]! : defaultOpen;

  const toggleBucket = (id: string) => {
    setExpanded((prev) => ({ ...prev, [id]: !isBucketOpen(id) }));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[21px] font-semibold leading-tight tracking-[-0.01em]">
            Object Storage
          </h1>
          <p className="mt-1 text-[12.5px] text-muted">
            Ringkasan dan detail bucket Cloudflare R2, S3 / MinIO, dan Supabase Storage — lengkap
            dengan ukuran, kuota, breakdown folder, ekstensi, dan file terbaru.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={query.refetch}
            className="inline-flex items-center gap-1.5 rounded-[10px] border border-line bg-surface px-3 py-1.5 text-[12.5px] text-muted hover:text-ink"
          >
            <RefreshCw
              size={13}
              className={query.isFetching ? 'motion-safe:animate-spin' : undefined}
            />
            Muat ulang
          </button>

          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-[10px] bg-accent px-3 py-1.5 text-[12.5px] font-medium text-white hover:opacity-90"
          >
            <Plus size={14} />
            Tambah Bucket R2 / S3
          </button>
        </div>
      </div>

      {error ? (
        <SectionError message={error} onRetry={query.refetch} />
      ) : query.isFetching && !overview ? (
        <div className="space-y-4">
          <KpiGridShimmer count={4} />
          <div className="grid gap-3 md:grid-cols-3">
            {[0, 1, 2].map((idx) => (
              <div key={idx} className="card space-y-2.5 px-3.5 py-3">
                <div className="flex items-center justify-between">
                  <Shimmer className="h-3.5 w-28" />
                  <Shimmer className="h-5 w-16 rounded-full" />
                </div>
                <Shimmer className="h-3 w-44" />
              </div>
            ))}
          </div>
          <RowListShimmer rows={4} />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4">
            <KpiCard
              label="Total Bucket"
              value={overview?.summary.totalBuckets ?? 0}
              hint={`dari ${activeSourceCount} sumber aktif`}
            />
            <KpiCard
              label="Total Objek / File"
              value={formatCount(overview?.summary.totalObjects ?? 0)}
              hint="semua bucket terindeks"
            />
            <KpiCard
              label="Total Ukuran"
              value={formatBytes(overview?.summary.totalBytes ?? 0)}
              hint="akumulasi ukuran file"
            />
            <KpiCard
              label="Sumber Aktif"
              value={`${activeSourceCount}/${sources.length}`}
              hint="R2 / S3 & Supabase Storage"
            />
          </div>

          {sources.length > 0 ? (
            <div className="grid gap-3 md:grid-cols-3">
              {sources.map((src) => (
                <SourceStatusCard
                  key={src.source}
                  source={src}
                  onAddBucket={() => setModalOpen(true)}
                />
              ))}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'Semua', count: buckets.length },
                { id: 's3_bucket', label: 'Bucket R2 / S3', count: countsByProvider.s3_bucket },
                {
                  id: 'cloudflare_r2',
                  label: 'Cloudflare R2 API',
                  count: countsByProvider.cloudflare_r2,
                },
                {
                  id: 'supabase_storage',
                  label: 'Supabase Storage',
                  count: countsByProvider.supabase_storage,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setProviderFilter(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-[10px] border px-2.5 py-1 text-[12px] ${
                  providerFilter === tab.id
                    ? 'border-accent/40 bg-accent-soft font-medium text-accent-ink'
                    : 'border-line bg-surface text-muted hover:text-ink'
                }`}
              >
                {tab.label}
                <span className="tabular-nums opacity-75">{tab.count}</span>
              </button>
            ))}
          </div>

          {visibleBuckets.length === 0 ? (
            <EmptyState
              text={
                buckets.length === 0
                  ? 'Belum ada bucket terdeteksi. Klik "Tambah Bucket R2 / S3" untuk menambahkan bucket R2 atau S3 dengan Access Key.'
                  : 'Tidak ada bucket yang cocok dengan filter atau pencarian.'
              }
            />
          ) : (
            <div className="card divide-y divide-line overflow-hidden">
              {visibleBuckets.map((bucket) => {
                const open = isBucketOpen(bucket.id);
                const meta = providerMeta(bucket.provider);
                const tone = percentTone(bucket.percent);

                return (
                  <div key={bucket.id}>
                    <button
                      type="button"
                      onClick={() => toggleBucket(bucket.id)}
                      aria-expanded={open}
                      className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-surface2/60"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <ChevronDown
                          size={15}
                          className={`shrink-0 text-muted transition-transform ${
                            open ? 'rotate-0' : '-rotate-90'
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="break-words font-mono text-[13.5px] font-semibold text-ink">
                              {bucket.name}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium ${meta.badgeClass}`}
                            >
                              {meta.icon}
                              {meta.label}
                            </span>
                            {bucket.isPublic !== null ? (
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] ${
                                  bucket.isPublic
                                    ? 'bg-warn/10 text-warn'
                                    : 'bg-track text-muted'
                                }`}
                              >
                                {bucket.isPublic ? <Unlock size={10} /> : <Lock size={10} />}
                                {bucket.isPublic ? 'Public' : 'Private'}
                              </span>
                            ) : null}
                            {bucket.error ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-danger/10 px-2 py-0.5 text-[10.5px] text-danger">
                                <AlertTriangle size={10} />
                                Error
                              </span>
                            ) : null}
                          </div>

                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11.5px] text-muted">
                            <span>{bucket.accountLabel}</span>
                            {bucket.location ? (
                              <>
                                <span>·</span>
                                <span className="font-mono">{bucket.location}</span>
                              </>
                            ) : null}
                            {bucket.lastUploadAt ? (
                              <>
                                <span>·</span>
                                <span>upload {timeAgo(bucket.lastUploadAt)}</span>
                              </>
                            ) : null}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pl-7 text-[12px] tabular-nums sm:pl-0">
                        <span className="rounded-md bg-surface2 px-2 py-0.5 text-muted">
                          {formatCount(bucket.objectCount)} file
                        </span>
                        <span className="font-medium text-ink">
                          {formatBytes(bucket.totalBytes)}
                        </span>
                        {bucket.percent !== null ? (
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${tone.pill}`}
                          >
                            {bucket.percent}%
                          </span>
                        ) : null}
                      </div>
                    </button>

                    {open ? (
                      <BucketDetailPanel
                        bucket={bucket}
                        onDelete={(id) => deleteMutation.mutate(id)}
                        deleting={deleteMutation.isPending}
                      />
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {modalOpen ? <AddBucketModal onClose={() => setModalOpen(false)} /> : null}
    </div>
  );
}
