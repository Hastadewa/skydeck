import { execFile } from 'node:child_process';
import type { ServiceRow, SystemMetrics } from '@skydeck/shared';

export type Pm2Result = SystemMetrics['pm2'];

export type ExecFn = (file: string, args: string[]) => Promise<{ stdout: string }>;

export interface Pm2Deps {
  exec?: ExecFn;
  now?: () => number;
  bin?: string;
}

const PM2_TIMEOUT_MS = 3000;
const PM2_MAX_BUFFER = 5 * 1024 * 1024;

function defaultExec(file: string, args: string[]): Promise<{ stdout: string }> {
  return new Promise((resolve, reject) => {
    execFile(
      file,
      args,
      { timeout: PM2_TIMEOUT_MS, maxBuffer: PM2_MAX_BUFFER, windowsHide: true },
      (error, stdout) => {
        if (error) reject(error);
        else resolve({ stdout });
      },
    );
  });
}

function numberOrZero(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function textOr(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim() ? value : fallback;
}

export function parsePm2List(raw: string, now: number = Date.now()): ServiceRow[] {
  const start = raw.indexOf('[');
  const end = raw.lastIndexOf(']');
  if (start < 0 || end < start) throw new Error('Output pm2 jlist bukan JSON');

  const parsed: unknown = JSON.parse(raw.slice(start, end + 1));
  if (!Array.isArray(parsed)) throw new Error('Output pm2 jlist bukan array');

  return parsed.flatMap((item): ServiceRow[] => {
    if (!item || typeof item !== 'object') return [];

    const entry = item as {
      name?: unknown;
      pm2_env?: Record<string, unknown>;
      monit?: Record<string, unknown>;
    };
    const name = textOr(entry.name, '');
    if (!name) return [];

    const env = entry.pm2_env ?? {};
    const monit = entry.monit ?? {};
    const startedAt = numberOrZero(env.pm_uptime);

    return [
      {
        name,
        status: textOr(env.status, 'unknown'),
        restarts: numberOrZero(env.restart_time),
        memoryBytes: numberOrZero(monit.memory),
        cpu: numberOrZero(monit.cpu),
        uptimeMs: startedAt > 0 ? Math.max(0, now - startedAt) : null,
      },
    ];
  });
}

function failureMessage(error: unknown): string {
  if (error instanceof Error && (error as NodeJS.ErrnoException).code === 'ENOENT') {
    return 'PM2 tidak terdeteksi';
  }
  return 'Tidak bisa membaca status PM2';
}

export async function readPm2Services(deps: Pm2Deps = {}): Promise<Pm2Result> {
  const bin = deps.bin ?? process.env.PM2_BIN ?? 'pm2';
  const run = deps.exec ?? defaultExec;

  try {
    const { stdout } = await run(bin, ['jlist']);
    const now = (deps.now ?? Date.now)();
    return { available: true, services: parsePm2List(stdout, now), error: null };
  } catch (error) {
    return { available: false, services: [], error: failureMessage(error) };
  }
}
