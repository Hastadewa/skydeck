import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import type { ColumnDef } from '@tanstack/react-table';
import { ChevronDown, Cloud, KeyRound, Pencil, Plus, Shield, Trash2, X } from 'lucide-react';
import type { DnsRecordRow, DomainRow } from '@skydeck/shared';
import { useCloudflare, useDeleteDomain, useDomains, useSaveDomain } from '../api/queries.js';
import { DataTable } from '../components/DataTable.js';
import { ExpiryBar } from '../components/ExpiryBar.js';
import { PageHeader } from '../components/PageHeader.js';
import { RowListShimmer } from '../components/Shimmer.js';
import { EmptyState, SectionError } from '../components/States.js';
import { formatDate, formatDays } from '../lib/format.js';
import { useUi } from '../lib/ui.js';

function zoneStatus(status: string): { label: string; className: string } {
  if (status === 'active') return { label: 'aktif', className: 'bg-ok/10 text-ok' };
  if (status === 'pending') return { label: 'tertunda', className: 'bg-warn/10 text-warn' };
  if (status === 'moved') return { label: 'dipindah', className: 'bg-track text-muted' };
  return { label: status, className: 'bg-track text-muted' };
}

const DEFAULT_DNS_TYPES = new Set(['A', 'AAAA', 'CNAME']);

function toDateInputValue(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
}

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

function DomainFormModal({
  editing,
  open,
  onClose,
}: {
  editing: DomainRow | null;
  open: boolean;
  onClose: () => void;
}): ReactNode {
  const saveMutation = useSaveDomain();
  const [domain, setDomain] = useState(editing?.domain ?? '');
  const [expiresAt, setExpiresAt] = useState(toDateInputValue(editing?.expiresAt ?? null));
  const [registrar, setRegistrar] = useState(editing?.registrar ?? '');
  const [note, setNote] = useState(editing?.note ?? '');
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    if (!domain.trim()) {
      setError('Nama domain wajib diisi.');
      return;
    }

    saveMutation.mutate(
      {
        ...(editing ? { originalDomain: editing.domain } : {}),
        entry: {
          domain: domain.trim().toLowerCase(),
          ...(expiresAt.trim() ? { expiresAt: expiresAt.trim() } : {}),
          ...(registrar.trim() ? { registrar: registrar.trim() } : {}),
          ...(note.trim() ? { note: note.trim() } : {}),
        },
      },
      {
        onSuccess: (res) => {
          if (!res.ok) {
            setError(res.error.message);
            return;
          }
          onClose();
        },
      },
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="card w-full max-w-md overflow-hidden bg-bg shadow-xl">
        <header className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 className="text-[14px] font-semibold text-ink">
            {editing ? `Edit Domain · ${editing.domain}` : 'Tambah Domain'}
          </h2>
          <button type="button" onClick={onClose} aria-label="Tutup" className="icon-btn">
            <X size={15} />
          </button>
        </header>

        <form onSubmit={handleSubmit} className="space-y-3 p-4">
          {error ? (
            <div className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-[12px] text-danger">
              {error}
            </div>
          ) : null}

          <div className="space-y-1">
            <label className="text-[12px] text-muted">Nama Domain</label>
            <input
              type="text"
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              placeholder="mis. hastadewa.my.id"
              className="w-full rounded-[10px] border border-line bg-surface px-3 py-1.5 font-mono text-[12.5px] text-ink focus:border-accent/50 focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[12px] text-muted">
              Tanggal Kedaluwarsa (opsional — kosong = cek RDAP/WHOIS otomatis)
            </label>
            <input
              type="date"
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
              className="w-full rounded-[10px] border border-line bg-surface px-3 py-1.5 text-[12.5px] text-ink focus:border-accent/50 focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[12px] text-muted">Registrar (opsional)</label>
            <input
              type="text"
              value={registrar}
              onChange={(e) => setRegistrar(e.target.value)}
              placeholder="mis. Rumahweb, Niagahoster, Cloudflare"
              className="w-full rounded-[10px] border border-line bg-surface px-3 py-1.5 text-[12.5px] text-ink focus:border-accent/50 focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[12px] text-muted">Catatan (opsional)</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="mis. untuk app Tumbuh"
              className="w-full rounded-[10px] border border-line bg-surface px-3 py-1.5 text-[12.5px] text-ink focus:border-accent/50 focus:outline-none"
            />
          </div>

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
              disabled={saveMutation.isPending}
              className="rounded-[10px] bg-accent px-3.5 py-1.5 text-[12.5px] font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              {saveMutation.isPending ? 'Menyimpan…' : 'Simpan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function DomainPage(): ReactNode {
  const { search } = useUi();
  const query = useDomains();
  const cfQuery = useCloudflare();
  const deleteMutation = useDeleteDomain();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<DomainRow | null>(null);
  const [allRecords, setAllRecords] = useState(false);
  const [toggledZones, setToggledZones] = useState<Record<string, boolean>>({});

  const error = query.data && !query.data.ok ? query.data.error.message : null;
  const rows = query.data?.ok ? query.data.data : [];

  const cfError = cfQuery.data && !cfQuery.data.ok ? cfQuery.data.error.message : null;
  const zones = cfQuery.data?.ok ? cfQuery.data.data.zones : [];
  const records = cfQuery.data?.ok ? cfQuery.data.data.records : [];
  const q = search.trim().toLowerCase();

  const groupedZones = useMemo(() => {
    const byZone = new Map<string, DnsRecordRow[]>();
    for (const record of records) {
      const list = byZone.get(record.zoneName) ?? [];
      list.push(record);
      byZone.set(record.zoneName, list);
    }

    return zones
      .map((zone) => {
        const allZoneRecords = (byZone.get(zone.name) ?? []).sort((a, b) => {
          const nameCmp = a.name.localeCompare(b.name);
          return nameCmp !== 0 ? nameCmp : a.type.localeCompare(b.type);
        });
        const typeFiltered = allRecords
          ? allZoneRecords
          : allZoneRecords.filter((rec) => DEFAULT_DNS_TYPES.has(rec.type));

        const visibleRecords = q
          ? typeFiltered.filter((rec) =>
              `${rec.name} ${rec.type} ${rec.content} ${rec.zoneName}`.toLowerCase().includes(q),
            )
          : typeFiltered;

        const zoneMatches = !q || zone.name.toLowerCase().includes(q) || visibleRecords.length > 0;
        return {
          zone,
          totalRecords: allZoneRecords.length,
          visibleRecords,
          zoneMatches,
        };
      })
      .filter((item) => item.zoneMatches);
  }, [zones, records, allRecords, q]);

  const defaultZoneOpen = zones.length <= 3;
  const isZoneOpen = (zoneId: string) =>
    toggledZones[zoneId] !== undefined ? toggledZones[zoneId]! : defaultZoneOpen;
  const toggleZone = (zoneId: string) => {
    setToggledZones((prev) => ({ ...prev, [zoneId]: !isZoneOpen(zoneId) }));
  };

  const handleRefreshAll = () => {
    query.refetch();
    cfQuery.refetch();
  };

  const visibleDomainRows = useMemo(() => {
    const filtered = q
      ? rows.filter((r) => JSON.stringify(r).toLowerCase().includes(q))
      : rows;
    return [...filtered].sort(
      (a, b) => (a.daysLeft ?? Number.MAX_SAFE_INTEGER) - (b.daysLeft ?? Number.MAX_SAFE_INTEGER),
    );
  }, [rows, q]);

  const stats = useMemo(() => {
    let under30 = 0;
    let mid = 0;
    let safe = 0;
    let unknown = 0;
    for (const row of rows) {
      if (row.daysLeft === null) {
        unknown += 1;
        continue;
      }
      if (row.daysLeft < 30) under30 += 1;
      else if (row.daysLeft <= 60) mid += 1;
      else safe += 1;
    }
    return { total: rows.length, under30, mid, safe, unknown };
  }, [rows]);

  const openAdd = () => {
    setEditing(null);
    setModalOpen(true);
  };

  const openEdit = (row: DomainRow) => {
    setEditing(row);
    setModalOpen(true);
  };

  const columns = useMemo<ColumnDef<DomainRow, unknown>[]>(
    () => [
      {
        id: 'domain',
        accessorKey: 'domain',
        header: 'Domain',
        cell: ({ row }) => (
          <div>
            <span className="font-mono text-[12.5px] font-medium">{row.original.domain}</span>
            {row.original.note ? (
              <span className="ml-2 text-[11.5px] text-muted">{row.original.note}</span>
            ) : null}
          </div>
        ),
      },
      {
        id: 'registrar',
        accessorFn: (row) => row.registrar ?? '',
        header: 'Registrar',
        cell: ({ row }) => (
          <span className="text-[12.5px] text-muted">{row.original.registrar ?? '—'}</span>
        ),
      },
      {
        id: 'expires',
        accessorFn: (row) => (row.expiresAt ? new Date(row.expiresAt).getTime() : 0),
        header: 'Kedaluwarsa',
        cell: ({ row }) => (
          <span className="text-[12.5px] text-muted">{formatDate(row.original.expiresAt)}</span>
        ),
      },
      {
        id: 'daysLeft',
        accessorFn: (row) => row.daysLeft ?? Number.MAX_SAFE_INTEGER,
        header: 'Sisa',
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <ExpiryBar daysLeft={row.original.daysLeft} />
            <span className="text-[12px] tabular-nums text-muted">
              {formatDays(row.original.daysLeft)}
            </span>
          </div>
        ),
      },
      {
        id: 'source',
        accessorKey: 'source',
        header: 'Sumber',
        cell: ({ row }) => (
          <span className="text-[12px] text-muted">
            {row.original.source === 'manual' ? 'manual' : 'otomatis'}
          </span>
        ),
      },
      {
        id: 'actions',
        header: 'Aksi',
        enableSorting: false,
        cell: ({ row }) => {
          const item = row.original;
          const missingExp = item.expiresAt === null;
          return (
            <div className="flex items-center gap-1.5">
              {missingExp ? (
                <button
                  type="button"
                  onClick={() => openEdit(item)}
                  className="inline-flex items-center gap-1 rounded-lg border border-accent/40 bg-accent-soft px-2 py-1 text-[11.5px] font-medium text-accent-ink hover:opacity-90"
                >
                  <Pencil size={11} />
                  Isi tgl exp
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => openEdit(item)}
                  aria-label={`Edit ${item.domain}`}
                  title="Edit domain & tanggal exp"
                  className="rounded-lg border border-line p-1.5 text-muted hover:text-ink"
                >
                  <Pencil size={12} />
                </button>
              )}
              {item.source === 'manual' ? (
                <button
                  type="button"
                  onClick={() => deleteMutation.mutate(item.domain)}
                  disabled={deleteMutation.isPending}
                  aria-label={`Hapus ${item.domain}`}
                  title="Hapus dari domains.json"
                  className="rounded-lg border border-line p-1.5 text-muted hover:border-danger/40 hover:text-danger disabled:opacity-50"
                >
                  <Trash2 size={12} />
                </button>
              ) : null}
            </div>
          );
        },
      },
    ],
    [deleteMutation],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 flex-1">
          <PageHeader
            title="Domain & DNS"
            subtitle="Kelola masa berlaku domain, registrar, serta zone & record DNS Cloudflare."
            url="https://dash.cloudflare.com"
            onRefresh={handleRefreshAll}
            isFetching={query.isFetching || cfQuery.isFetching}
            fetchedAt={query.data?.ok ? query.data.fetchedAt : null}
          />
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 rounded-[10px] bg-accent px-3 py-1.5 text-[12.5px] font-medium text-white hover:opacity-90"
        >
          <Plus size={14} />
          Tambah Domain
        </button>
      </div>

      {rows.length > 0 ? (
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4">
          <KpiCard
            label="Total domain"
            value={stats.total}
            hint={stats.unknown > 0 ? `${stats.unknown} belum ada tgl exp` : 'dipantau di Control Tower'}
          />
          <KpiCard label="Segera exp (< 30h)" value={stats.under30} hint="butuh perpanjangan" />
          <KpiCard label="30–60 hari" value={stats.mid} hint="siapkan perpanjangan" />
          <KpiCard label="Aman (> 60 hari)" value={stats.safe} hint="masa aktif panjang" />
        </div>
      ) : null}

      {/* Mobile Domain Cards (< md) */}
      <div className="md:hidden">
        {error ? (
          <SectionError message={error} onRetry={query.refetch} />
        ) : query.isFetching && !query.data ? (
          <RowListShimmer rows={4} />
        ) : rows.length === 0 ? (
          <EmptyState text="Belum ada domain. Klik 'Tambah Domain' untuk mulai memantau masa berlaku." />
        ) : visibleDomainRows.length === 0 ? (
          <EmptyState text="Tidak ada yang cocok dengan pencarian." />
        ) : (
          <div className="card divide-y divide-line overflow-hidden">
            {visibleDomainRows.map((item) => {
              const missingExp = item.expiresAt === null;
              return (
                <div key={item.domain} className="space-y-2 px-3.5 py-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="break-all font-mono text-[13px] font-semibold text-ink">
                        {item.domain}
                      </div>
                      {item.note ? (
                        <div className="mt-0.5 text-[11.5px] text-muted">{item.note}</div>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {missingExp ? (
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          className="inline-flex items-center gap-1 rounded-lg border border-accent/40 bg-accent-soft px-2 py-1 text-[11px] font-medium text-accent-ink"
                        >
                          <Pencil size={10} />
                          Isi exp
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          aria-label={`Edit ${item.domain}`}
                          className="rounded-lg border border-line p-1.5 text-muted hover:text-ink"
                        >
                          <Pencil size={12} />
                        </button>
                      )}
                      {item.source === 'manual' ? (
                        <button
                          type="button"
                          onClick={() => deleteMutation.mutate(item.domain)}
                          disabled={deleteMutation.isPending}
                          aria-label={`Hapus ${item.domain}`}
                          className="rounded-lg border border-line p-1.5 text-muted hover:border-danger/40 hover:text-danger disabled:opacity-50"
                        >
                          <Trash2 size={12} />
                        </button>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-muted">
                    <div className="flex items-center gap-2">
                      <ExpiryBar daysLeft={item.daysLeft} />
                      <span className="tabular-nums text-ink">{formatDays(item.daysLeft)}</span>
                    </div>
                    <span className="tabular-nums">{formatDate(item.expiresAt)}</span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
                    <span>Registrar: {item.registrar ?? '—'}</span>
                    <span className="rounded-full bg-track px-2 py-0.5 text-[10px]">
                      {item.source === 'manual' ? 'manual' : 'otomatis'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Desktop Domain Table (>= md) */}
      <div className="hidden md:block">
        <DataTable
          columns={columns}
          rows={rows}
          isLoading={query.isFetching && !query.data}
          error={error}
          onRetry={query.refetch}
          emptyText="Belum ada domain. Klik 'Tambah Domain' untuk mulai memantau masa berlaku."
          initialSorting={[{ id: 'daysLeft', desc: false }]}
        />
      </div>

      {/* Cloudflare DNS Zones Accordion */}
      <section className="space-y-3 pt-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Cloud size={16} className="text-muted" />
            <h2 className="text-[15px] font-semibold text-ink">DNS Cloudflare per Zone</h2>
            {zones.length > 0 ? (
              <span className="text-[12px] text-muted">
                · {zones.length} zone · {records.length} record
              </span>
            ) : null}
          </div>

          {zones.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setAllRecords(false)}
                className={`rounded-[10px] border px-2.5 py-1 text-[12px] ${
                  !allRecords
                    ? 'border-accent/40 bg-accent-soft font-medium text-accent-ink'
                    : 'border-line bg-surface text-muted hover:text-ink'
                }`}
              >
                Utama (A / AAAA / CNAME)
              </button>
              <button
                type="button"
                onClick={() => setAllRecords(true)}
                className={`rounded-[10px] border px-2.5 py-1 text-[12px] ${
                  allRecords
                    ? 'border-accent/40 bg-accent-soft font-medium text-accent-ink'
                    : 'border-line bg-surface text-muted hover:text-ink'
                }`}
              >
                Semua tipe ({records.length})
              </button>
            </div>
          ) : null}
        </div>

        {cfError ? (
          <div className="space-y-2">
            <SectionError message={cfError} onRetry={cfQuery.refetch} />
            <div className="flex justify-end">
              <Link
                to="/settings"
                className="inline-flex items-center gap-1.5 rounded-[10px] border border-line bg-surface px-3 py-1.5 text-[12px] text-muted hover:text-ink"
              >
                <KeyRound size={12} />
                Periksa / Atur Token Cloudflare di Pengaturan
              </Link>
            </div>
          </div>
        ) : cfQuery.isFetching && zones.length === 0 ? (
          <RowListShimmer rows={2} />
        ) : groupedZones.length === 0 ? (
          <EmptyState
            text={
              zones.length === 0
                ? 'Belum ada zone Cloudflare terhubung.'
                : 'Tidak ada zone atau DNS record yang cocok dengan pencarian.'
            }
          />
        ) : (
          <div className="space-y-3">
            {groupedZones.map(({ zone, totalRecords, visibleRecords }) => {
              const open = isZoneOpen(zone.id);
              const tone = zoneStatus(zone.status);

              return (
                <div key={zone.id} className="card overflow-hidden">
                  <button
                    type="button"
                    onClick={() => toggleZone(zone.id)}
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
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[13.5px] font-semibold text-ink">
                          {zone.name}
                        </span>
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[11px] ${tone.className}`}
                        >
                          {tone.label}
                        </span>
                        {zone.plan ? (
                          <span className="rounded-full bg-track px-2 py-0.5 text-[11px] text-muted">
                            {zone.plan}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <span className="text-[12px] tabular-nums text-muted">
                      {visibleRecords.length === totalRecords
                        ? `${totalRecords} record`
                        : `${visibleRecords.length} / ${totalRecords} record`}
                    </span>
                  </button>

                  {open ? (
                    <div className="border-t border-line">
                      {visibleRecords.length === 0 ? (
                        <p className="px-4 py-4 text-[12.5px] text-muted">
                          Tidak ada record DNS yang ditampilkan untuk zone ini.
                        </p>
                      ) : (
                        <>
                          <div className="divide-y divide-line/60 md:hidden">
                            {visibleRecords.map((rec) => (
                              <div key={rec.id} className="space-y-1 px-3.5 py-2.5 text-[12px]">
                                <div className="flex flex-wrap items-center justify-between gap-1.5">
                                  <div className="flex min-w-0 items-center gap-1.5">
                                    <span className="shrink-0 rounded bg-track px-1.5 py-0.5 font-mono text-[10.5px] text-muted">
                                      {rec.type}
                                    </span>
                                    <span className="break-all font-mono text-[12px] font-medium text-ink">
                                      {rec.name}
                                    </span>
                                  </div>
                                  {rec.proxied ? (
                                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-warn/10 px-2 py-0.5 text-[10.5px] text-warn">
                                      <Shield size={10} />
                                      proxied
                                    </span>
                                  ) : (
                                    <span className="shrink-0 text-[11px] text-muted">DNS only</span>
                                  )}
                                </div>
                                <div className="break-all font-mono text-[11.5px] text-muted">
                                  {rec.content}
                                </div>
                              </div>
                            ))}
                          </div>

                          <div className="hidden overflow-x-auto md:block">
                            <table className="w-full border-collapse text-left">
                              <thead>
                                <tr>
                                  {['Nama', 'Tipe', 'Target', 'Proxied'].map((heading) => (
                                    <th
                                      key={heading}
                                      className="border-b border-line bg-surface2/30 px-4 py-2 text-[11px] font-medium uppercase tracking-[0.04em] text-muted"
                                    >
                                      {heading}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {visibleRecords.map((rec) => (
                                  <tr
                                    key={rec.id}
                                    className="border-b border-line/60 last:border-0 hover:bg-surface2/50"
                                  >
                                    <td className="px-4 py-2.5 font-mono text-[12px] text-ink">
                                      {rec.name}
                                    </td>
                                    <td className="px-4 py-2.5">
                                      <span className="rounded bg-track px-1.5 py-0.5 font-mono text-[11px] text-muted">
                                        {rec.type}
                                      </span>
                                    </td>
                                    <td className="max-w-[360px] break-all px-4 py-2.5 font-mono text-[12px] text-muted">
                                      {rec.content}
                                    </td>
                                    <td className="px-4 py-2.5 text-[12px]">
                                      {rec.proxied ? (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-warn/10 px-2 py-0.5 text-[11px] text-warn">
                                          <Shield size={11} />
                                          proxied
                                        </span>
                                      ) : (
                                        <span className="text-muted">DNS only</span>
                                      )}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </>
                      )}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {modalOpen ? (
        <DomainFormModal
          key={editing?.domain ?? 'new'}
          editing={editing}
          open={modalOpen}
          onClose={() => setModalOpen(false)}
        />
      ) : null}
    </div>
  );
}
