import type { CpuInfo } from 'node:os';

export interface CpuTimes {
  idle: number;
  total: number;
}

export function summarizeCpus(cpus: CpuInfo[]): CpuTimes {
  let idle = 0;
  let total = 0;

  for (const cpu of cpus) {
    const { user, nice, sys, irq } = cpu.times;
    idle += cpu.times.idle;
    total += user + nice + sys + cpu.times.idle + irq;
  }

  return { idle, total };
}

export function cpuUsagePercent(previous: CpuTimes, current: CpuTimes): number | null {
  const totalDelta = current.total - previous.total;
  const idleDelta = current.idle - previous.idle;

  if (totalDelta <= 0) return null;

  const usage = 100 - (idleDelta / totalDelta) * 100;
  return Math.min(100, Math.max(0, Math.round(usage)));
}

export interface CpuTracker {
  read(cpus: CpuInfo[]): number | null;
}

export function createCpuTracker(): CpuTracker {
  let previous: CpuTimes | null = null;

  return {
    read(cpus) {
      const current = summarizeCpus(cpus);
      const usage = previous ? cpuUsagePercent(previous, current) : null;
      previous = current;
      return usage;
    },
  };
}
