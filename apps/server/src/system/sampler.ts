import os, { type CpuInfo } from 'node:os';
import { statfs } from 'node:fs/promises';
import type { SystemMetrics } from '@skydeck/shared';
import { createCpuTracker, type CpuTracker } from './cpu.js';
import { readPm2Services, type Pm2Result } from './pm2.js';

type StatfsFn = (path: string) => Promise<{ bsize: number; blocks: number; bavail: number }>;

export interface SamplerDeps {
  cpus?: () => CpuInfo[];
  tracker?: CpuTracker;
  pm2?: () => Promise<Pm2Result>;
  statfs?: StatfsFn;
  now?: () => number;
}

export interface SystemSampler {
  sample(): Promise<SystemMetrics>;
}

async function readDisk(statfsFn: StatfsFn): Promise<SystemMetrics['disk']> {
  const path = process.cwd();

  try {
    const stats = await statfsFn(path);
    const totalBytes = stats.bsize * stats.blocks;
    const freeBytes = stats.bsize * stats.bavail;
    return { path, totalBytes, usedBytes: Math.max(0, totalBytes - freeBytes) };
  } catch {
    return null;
  }
}

export function createSystemSampler(deps: SamplerDeps = {}): SystemSampler {
  const readCpus = deps.cpus ?? (() => os.cpus());
  const tracker = deps.tracker ?? createCpuTracker();
  const readPm2 = deps.pm2 ?? (() => readPm2Services());
  const readStats: StatfsFn = deps.statfs ?? ((path) => statfs(path));
  const now = deps.now ?? Date.now;

  return {
    async sample(): Promise<SystemMetrics> {
      const cpus = readCpus();
      const usagePercent = tracker.read(cpus);

      const [pm2, disk] = await Promise.all([
        readPm2().catch(
          (): Pm2Result => ({
            available: false,
            services: [],
            error: 'Tidak bisa membaca status PM2',
          }),
        ),
        readDisk(readStats),
      ]);

      const totalBytes = os.totalmem();
      const freeBytes = os.freemem();
      const platform = os.platform();
      const load = os.loadavg();
      const loadAverage: [number, number, number] | null =
        platform === 'win32' ? null : [load[0] ?? 0, load[1] ?? 0, load[2] ?? 0];

      return {
        sampledAt: new Date(now()).toISOString(),
        hostname: os.hostname(),
        platform,
        uptimeSeconds: os.uptime(),
        cpu: { usagePercent, cores: cpus.length, load: loadAverage },
        memory: { totalBytes, usedBytes: Math.max(0, totalBytes - freeBytes) },
        disk,
        pm2,
      };
    },
  };
}
