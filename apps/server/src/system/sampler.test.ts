import { describe, expect, it } from 'vitest';
import { createSystemSampler } from './sampler.js';

const emptyPm2 = { available: true as const, services: [], error: null };

describe('createSystemSampler', () => {
  it('menghitung disk dari statfs dan memakai tracker CPU', async () => {
    const sampler = createSystemSampler({
      cpus: () => [],
      tracker: { read: () => 42 },
      pm2: async () => emptyPm2,
      statfs: async () => ({ bsize: 4096, blocks: 1000, bavail: 250 }),
      now: () => Date.parse('2026-11-18T10:00:00Z'),
    });

    const metrics = await sampler.sample();

    expect(metrics.sampledAt).toBe('2026-11-18T10:00:00.000Z');
    expect(metrics.cpu.usagePercent).toBe(42);
    expect(metrics.cpu.cores).toBe(0);
    expect(metrics.disk).toEqual({
      path: process.cwd(),
      totalBytes: 4_096_000,
      usedBytes: 3_072_000,
    });
    expect(metrics.memory.totalBytes).toBeGreaterThan(0);
    expect(metrics.memory.usedBytes).toBeLessThanOrEqual(metrics.memory.totalBytes);
    expect(metrics.uptimeSeconds).toBeGreaterThanOrEqual(0);
  });

  it('mengembalikan disk null saat statfs gagal', async () => {
    const sampler = createSystemSampler({
      cpus: () => [],
      tracker: { read: () => null },
      pm2: async () => emptyPm2,
      statfs: async () => {
        throw new Error('tidak didukung');
      },
    });

    const metrics = await sampler.sample();
    expect(metrics.disk).toBeNull();
    expect(metrics.cpu.usagePercent).toBeNull();
  });

  it('menurunkan PM2 yang melempar error menjadi available false', async () => {
    const sampler = createSystemSampler({
      cpus: () => [],
      tracker: { read: () => 10 },
      pm2: async () => {
        throw new Error('boom');
      },
      statfs: async () => ({ bsize: 1, blocks: 1, bavail: 1 }),
    });

    const metrics = await sampler.sample();
    expect(metrics.pm2).toEqual({
      available: false,
      services: [],
      error: 'Tidak bisa membaca status PM2',
    });
  });
});
