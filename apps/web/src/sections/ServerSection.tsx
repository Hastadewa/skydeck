import { useEffect, useState, type ReactNode } from 'react';
import type { ServiceRow, SystemMetrics } from '@skydeck/shared';
import { useSystem } from '../api/queries.js';
import { Sparkline } from '../components/Sparkline.js';
import { SectionError } from '../components/States.js';
import {
  formatBytes,
  formatUptime,
  timeAgo,
  usageTone,
  usedPercent,
  type Tone,
} from '../lib/format.js';
import { appendSample } from '../lib/history.js';

const TONE_BAR: Record<Tone, string> = {
  ok: 'bg-ok',
  warn: 'bg-warn',
  danger: 'bg-danger',
  unknown: 'bg-muted/40',
};

const SERVICE_STATUS: Record<string, { dot: string; label: string }> = {
  online: { dot: 'bg-ok', label: 'online' },
  launching: { dot: 'bg-warn', label: 'start' },
  stopping: { dot: 'bg-warn', label: 'stop' },
  stopped: { dot: 'bg-muted', label: 'berhenti' },
  errored: { dot: 'bg-danger', label: 'error' },
};

function statusOf(service: ServiceRow): { dot: string; label: string } {
  return (
    SERVICE_STATUS[service.status] ?? {
      dot: 'bg-muted',
      label: service.status || 'tidak diketahui',
    }
  );
}

function MetricCard({
  label,
  value,
  detail,
  percent,
  children,
}: {
  label: string;
  value: string;
  detail: string;
  percent: number | null;
  children?: ReactNode;
}): ReactNode {
  return (
    <div className="card px-4 py-3.5">
      <div className="text-[11.5px] uppercase tracking-[0.04em] text-muted">{label}</div>
      <div className="mt-1.5 text-[26px] font-semibold leading-none tabular-nums">{value}</div>
      <div className="mt-1.5 text-[11.5px] text-muted">{detail}</div>
      {percent !== null ? (
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-track">
          <div
            className={`h-full rounded-full ${TONE_BAR[usageTone(percent)]}`}
            style={{ width: `${percent}%` }}
          />
        </div>
      ) : null}
      {children}
    </div>
  );
}

function ServiceTable({ pm2 }: { pm2: SystemMetrics['pm2'] }): ReactNode {
  return (
    <section className="card overflow-hidden">
      <header className="flex items-center justify-between border-b border-line px-4 py-2.5">
        <h3 className="text-[12px] font-medium uppercase tracking-[0.04em] text-muted">
          Proses PM2
        </h3>
        <span className="text-[11.5px] tabular-nums text-muted">
          {pm2.available ? `${pm2.services.length} proses` : 'tidak tersedia'}
        </span>
      </header>

      {!pm2.available ? (
        <p className="px-4 py-5 text-[13px] text-muted">{pm2.error ?? 'PM2 tidak terdeteksi'}</p>
      ) : pm2.services.length === 0 ? (
        <p className="px-4 py-5 text-[13px] text-muted">Tidak ada proses PM2.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr>
                {['Nama', 'Status', 'Restart', 'Memori', 'CPU', 'Umur'].map((heading) => (
                  <th
                    key={heading}
                    className="border-b border-line px-4 py-2.5 text-[11px] font-medium uppercase tracking-[0.04em] text-muted"
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pm2.services.map((service, index) => {
                const status = statusOf(service);
                return (
                  <tr
                    key={`${service.name}-${index}`}
                    className="border-b border-line/60 last:border-0 hover:bg-surface2"
                  >
                    <td className="px-4 py-3 font-mono text-[12.5px]">{service.name}</td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1.5 text-[12.5px]">
                        <span className={`h-1.5 w-1.5 rounded-full ${status.dot}`} />
                        {status.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[12.5px] tabular-nums">{service.restarts}</td>
                    <td className="px-4 py-3 text-[12.5px] tabular-nums">
                      {formatBytes(service.memoryBytes)}
                    </td>
                    <td className="px-4 py-3 text-[12.5px] tabular-nums">
                      {Math.round(service.cpu)}%
                    </td>
                    <td className="px-4 py-3 text-[12.5px] tabular-nums">
                      {service.uptimeMs === null ? '—' : formatUptime(service.uptimeMs / 1000)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function ServerSection(): ReactNode {
  const system = useSystem();
  const response = system.data;
  const metrics = response?.ok ? response.data : null;
  const [cpuHistory, setCpuHistory] = useState<number[]>([]);

  useEffect(() => {
    if (!metrics) return;
    setCpuHistory((samples) => appendSample(samples, metrics.cpu.usagePercent));
  }, [metrics]);

  const retry = () => {
    void system.refetch();
  };

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[12px] font-medium uppercase tracking-[0.04em] text-muted">Server</h2>
        {metrics ? (
          <span className="text-[11.5px] text-muted">
            {metrics.hostname} · diperbarui {timeAgo(metrics.sampledAt)}
          </span>
        ) : null}
      </div>

      {!response ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((index) => (
            <div
              key={index}
              className="card h-[104px] motion-safe:animate-pulse bg-track/40"
            />
          ))}
        </div>
      ) : !response.ok ? (
        <SectionError message={response.error.message} onRetry={retry} />
      ) : (
        <ServerMetrics data={response.data} cpuHistory={cpuHistory} />
      )}
    </section>
  );
}

function ServerMetrics({
  data,
  cpuHistory,
}: {
  data: SystemMetrics;
  cpuHistory: number[];
}): ReactNode {
  const ramPercent = usedPercent(data.memory.usedBytes, data.memory.totalBytes);
  const diskPercent = data.disk ? usedPercent(data.disk.usedBytes, data.disk.totalBytes) : null;
  const load = data.cpu.load;
  const cpuDetail = [
    `${data.cpu.cores} core`,
    load ? `load ${load[0].toFixed(2)}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="CPU"
          value={data.cpu.usagePercent === null ? '—' : `${data.cpu.usagePercent}%`}
          detail={cpuDetail}
          percent={data.cpu.usagePercent}
        >
          <Sparkline values={cpuHistory} label="Tren pemakaian CPU 5 menit terakhir" />
        </MetricCard>

        <MetricCard
          label="RAM"
          value={ramPercent === null ? '—' : `${ramPercent}%`}
          detail={`${formatBytes(data.memory.usedBytes)} / ${formatBytes(data.memory.totalBytes)}`}
          percent={ramPercent}
        />

        <MetricCard
          label="Disk"
          value={diskPercent === null ? '—' : `${diskPercent}%`}
          detail={
            data.disk
              ? `${formatBytes(data.disk.usedBytes)} / ${formatBytes(data.disk.totalBytes)}`
              : 'tidak tersedia'
          }
          percent={diskPercent}
        />

        <MetricCard
          label="Uptime"
          value={formatUptime(data.uptimeSeconds)}
          detail={data.platform}
          percent={null}
        />
      </div>

      <ServiceTable pm2={data.pm2} />
    </>
  );
}
