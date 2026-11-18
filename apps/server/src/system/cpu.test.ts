import { describe, expect, it } from 'vitest';
import type { CpuInfo } from 'node:os';
import { cpuUsagePercent, createCpuTracker, summarizeCpus } from './cpu.js';

function cpu(times: Partial<CpuInfo['times']>): CpuInfo {
  return {
    model: 'test',
    speed: 1000,
    times: { user: 0, nice: 0, sys: 0, idle: 0, irq: 0, ...times },
  };
}

describe('summarizeCpus', () => {
  it('menjumlahkan idle dan seluruh waktu CPU', () => {
    const result = summarizeCpus([
      cpu({ user: 100, sys: 50, idle: 200 }),
      cpu({ user: 50, sys: 25, idle: 100 }),
    ]);
    expect(result).toEqual({ idle: 300, total: 525 });
  });
});

describe('cpuUsagePercent', () => {
  it('menghitung 50 persen dari delta', () => {
    expect(cpuUsagePercent({ idle: 100, total: 400 }, { idle: 150, total: 500 })).toBe(50);
  });

  it('mengembalikan null saat tidak ada delta', () => {
    expect(cpuUsagePercent({ idle: 100, total: 400 }, { idle: 100, total: 400 })).toBeNull();
  });

  it('membatasi hasil ke 0 sampai 100', () => {
    expect(cpuUsagePercent({ idle: 100, total: 400 }, { idle: 50, total: 500 })).toBe(100);
    expect(cpuUsagePercent({ idle: 100, total: 400 }, { idle: 700, total: 500 })).toBe(0);
  });
});

describe('createCpuTracker', () => {
  it('sampel pertama null, sampel kedua memakai delta', () => {
    let idle = 100;
    let total = 400;
    const tracker = createCpuTracker();

    expect(tracker.read([cpu({ idle, user: total - idle })])).toBeNull();

    idle = 150;
    total = 500;
    expect(tracker.read([cpu({ idle, user: total - idle })])).toBe(50);
  });
});
