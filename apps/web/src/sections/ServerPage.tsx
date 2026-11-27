import { useState, type FormEvent, type ReactNode } from 'react';
import { ArrowUpRight, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useAddMonitor, useDeleteMonitor, useMonitors } from '../api/queries.js';
import { EmptyState, SectionError } from '../components/States.js';
import { timeAgo } from '../lib/format.js';
import { ServerSection } from './ServerSection.js';

export function ServerPage(): ReactNode {
  const monitorsQuery = useMonitors();
  const addMutation = useAddMonitor();
  const deleteMutation = useDeleteMonitor();

  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const monitors = monitorsQuery.data?.ok ? monitorsQuery.data.data : [];
  const monitorError =
    monitorsQuery.data && !monitorsQuery.data.ok ? monitorsQuery.data.error.message : null;
  const downCount = monitors.filter((m) => !m.ok).length;

  const handleAdd = (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    if (!name.trim() || !url.trim()) {
      setFormError('Nama layanan dan URL wajib diisi.');
      return;
    }

    addMutation.mutate(
      { name: name.trim(), url: url.trim() },
      {
        onSuccess: (res) => {
          if (!res.ok) {
            setFormError(res.error.message);
            return;
          }
          setName('');
          setUrl('');
          setAdding(false);
        },
      },
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[21px] font-semibold leading-tight tracking-[-0.01em]">
          Monitoring Server
        </h1>
        <p className="mt-1 text-[12.5px] text-muted">
          Status resource VPS lokal (CPU, RAM, Disk, PM2) dan pemantauan uptime URL layanan.
        </p>
      </div>

      <ServerSection />

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[12px] font-medium uppercase tracking-[0.04em] text-muted">
              Uptime URL & Endpoint
            </h2>
            <p className="mt-0.5 text-[11.5px] text-muted">
              Dicek berkala (cache 5 menit) — {monitors.length} target
              {downCount > 0 ? ` · ${downCount} down` : ''}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {monitorsQuery.data?.ok ? (
              <span className="hidden text-[11.5px] tabular-nums text-muted sm:inline">
                Diperbarui {timeAgo(monitorsQuery.data.fetchedAt)}
              </span>
            ) : null}

            <button
              type="button"
              onClick={monitorsQuery.refetch}
              className="inline-flex items-center gap-1.5 rounded-[10px] border border-line bg-surface px-3 py-1.5 text-[12px] text-muted hover:text-ink"
            >
              <RefreshCw
                size={12}
                className={monitorsQuery.isFetching ? 'motion-safe:animate-spin' : undefined}
              />
              Cek sekarang
            </button>

            <button
              type="button"
              onClick={() => {
                setAdding((v) => !v);
                setFormError(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-[10px] bg-accent px-3 py-1.5 text-[12px] font-medium text-white hover:opacity-90"
            >
              <Plus size={13} />
              Tambah URL
            </button>
          </div>
        </div>

        {adding ? (
          <form onSubmit={handleAdd} className="card space-y-3 p-4">
            {formError ? (
              <div className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-[12px] text-danger">
                {formError}
              </div>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-[12px] text-muted">Nama Layanan / Aplikasi</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="mis. Tumbuh Web"
                  className="w-full rounded-[10px] border border-line bg-surface px-3 py-1.5 text-[12.5px] text-ink focus:border-accent/50 focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[12px] text-muted">URL Target</label>
                <input
                  type="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://tumbuh.hastadewa.my.id"
                  className="w-full rounded-[10px] border border-line bg-surface px-3 py-1.5 font-mono text-[12.5px] text-ink focus:border-accent/50 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAdding(false)}
                className="rounded-[10px] border border-line px-3 py-1.5 text-[12px] text-muted hover:text-ink"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={addMutation.isPending}
                className="rounded-[10px] bg-accent px-3.5 py-1.5 text-[12px] font-medium text-white hover:opacity-90 disabled:opacity-50"
              >
                {addMutation.isPending ? 'Menyimpan…' : 'Simpan & Cek'}
              </button>
            </div>
          </form>
        ) : null}

        {monitorError ? (
          <SectionError message={monitorError} onRetry={monitorsQuery.refetch} />
        ) : monitorsQuery.isFetching && monitors.length === 0 ? (
          <div className="card divide-y divide-line">
            {[0, 1].map((idx) => (
              <div key={idx} className="h-[52px] motion-safe:animate-pulse bg-track/40" />
            ))}
          </div>
        ) : monitors.length === 0 ? (
          <EmptyState text="Belum ada URL yang dipantau. Klik 'Tambah URL' untuk memantau uptime website atau API." />
        ) : (
          <div className="card divide-y divide-line overflow-hidden">
            {monitors.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-surface2/50"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        item.ok ? 'bg-ok/10 text-ok' : 'bg-danger/10 text-danger'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${item.ok ? 'bg-ok' : 'bg-danger'}`}
                      />
                      {item.ok ? 'UP' : 'DOWN'}
                    </span>
                    <span className="text-[13px] font-medium text-ink">{item.name}</span>
                  </div>
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-0.5 inline-flex items-center gap-1 font-mono text-[11.5px] text-muted hover:text-accent"
                  >
                    {item.url}
                    <ArrowUpRight size={11} />
                  </a>
                </div>

                <div className="flex items-center gap-3 text-[12px] tabular-nums">
                  {item.statusCode !== null ? (
                    <span className="rounded bg-track px-1.5 py-0.5 font-mono text-[11px] text-muted">
                      HTTP {item.statusCode}
                    </span>
                  ) : null}
                  {item.error ? (
                    <span className="text-[11.5px] text-danger">{item.error}</span>
                  ) : null}
                  {item.latencyMs !== null ? (
                    <span className="text-muted">{item.latencyMs} ms</span>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => deleteMutation.mutate(item.id)}
                    disabled={deleteMutation.isPending}
                    aria-label={`Hapus ${item.name}`}
                    className="rounded-lg border border-line p-1.5 text-muted hover:border-danger/40 hover:text-danger disabled:opacity-50"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
