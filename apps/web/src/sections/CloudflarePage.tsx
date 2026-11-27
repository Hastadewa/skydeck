import { useMemo, useState, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { ChevronDown, KeyRound, Shield } from 'lucide-react';
import type { DnsRecordRow } from '@skydeck/shared';
import { useCloudflare } from '../api/queries.js';
import { PageHeader } from '../components/PageHeader.js';
import { EmptyState, SectionError } from '../components/States.js';
import { useUi } from '../lib/ui.js';

function zoneStatus(status: string): { label: string; className: string } {
  if (status === 'active') return { label: 'aktif', className: 'bg-ok/10 text-ok' };
  if (status === 'pending') return { label: 'tertunda', className: 'bg-warn/10 text-warn' };
  if (status === 'moved') return { label: 'dipindah', className: 'bg-track text-muted' };
  return { label: status, className: 'bg-track text-muted' };
}

const DEFAULT_TYPES = new Set(['A', 'AAAA', 'CNAME']);

export function CloudflarePage(): ReactNode {
  const { search } = useUi();
  const query = useCloudflare();
  const [allRecords, setAllRecords] = useState(false);
  const [toggled, setToggled] = useState<Record<string, boolean>>({});

  const error = query.data && !query.data.ok ? query.data.error.message : null;
  const zones = query.data?.ok ? query.data.data.zones : [];
  const records = query.data?.ok ? query.data.data.records : [];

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
          : allZoneRecords.filter((rec) => DEFAULT_TYPES.has(rec.type));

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

  const defaultOpen = zones.length <= 3;

  const isZoneOpen = (zoneId: string) =>
    toggled[zoneId] !== undefined ? toggled[zoneId]! : defaultOpen;

  const toggleZone = (zoneId: string) => {
    setToggled((prev) => ({ ...prev, [zoneId]: !isZoneOpen(zoneId) }));
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Cloudflare"
        subtitle="Zone dan record DNS dikelompokkan per domain."
        url="https://dash.cloudflare.com"
        onRefresh={query.refetch}
        isFetching={query.isFetching}
        fetchedAt={query.data?.ok ? query.data.fetchedAt : null}
      />

      {zones.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-[12px] text-muted">
            {zones.length} zone · {records.length} total record DNS
          </div>

          <div className="flex items-center gap-1.5">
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
        </div>
      ) : null}

      {error ? (
        <div className="space-y-2">
          <SectionError message={error} onRetry={query.refetch} />
          <div className="flex justify-end">
            <Link
              to="/env"
              className="inline-flex items-center gap-1.5 rounded-[10px] border border-line bg-surface px-3 py-1.5 text-[12px] text-muted hover:text-ink"
            >
              <KeyRound size={12} />
              Periksa / Atur Token di Env
            </Link>
          </div>
        </div>
      ) : query.isFetching && zones.length === 0 ? (
        <div className="card divide-y divide-line">
          {[0, 1].map((idx) => (
            <div key={idx} className="h-[58px] motion-safe:animate-pulse bg-track/40" />
          ))}
        </div>
      ) : groupedZones.length === 0 ? (
        <EmptyState
          text={
            zones.length === 0
              ? 'Belum ada zone Cloudflare.'
              : 'Tidak ada zone atau DNS record yang cocok dengan pencarian.'
          }
        />
      ) : (
        <div className="space-y-3">
          {groupedZones.map(({ zone, totalRecords, visibleRecords }) => {
            const open = isZoneOpen(zone.id);
            const tone = zoneStatus(zone.status);

            return (
              <section key={zone.id} className="card overflow-hidden">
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
                      <div className="overflow-x-auto">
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
                    )}
                  </div>
                ) : null}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
