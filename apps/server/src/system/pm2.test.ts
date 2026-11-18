import { describe, expect, it } from 'vitest';
import { parsePm2List, readPm2Services } from './pm2.js';

const now = 1_700_000_060_000;

const raw = JSON.stringify([
  {
    name: 'skydeck',
    pm2_env: { status: 'online', restart_time: 3, pm_uptime: 1_700_000_000_000 },
    monit: { memory: 104_857_600, cpu: 2.5 },
  },
  {
    name: 'worker',
    pm2_env: { status: 'errored', restart_time: 17, pm_uptime: 0 },
    monit: { memory: 0, cpu: 0 },
  },
]);

describe('parsePm2List', () => {
  it('memetakan proses PM2 ke ServiceRow', () => {
    const rows = parsePm2List(raw, now);
    expect(rows).toEqual([
      {
        name: 'skydeck',
        status: 'online',
        restarts: 3,
        memoryBytes: 104_857_600,
        cpu: 2.5,
        uptimeMs: 60_000,
      },
      {
        name: 'worker',
        status: 'errored',
        restarts: 17,
        memoryBytes: 0,
        cpu: 0,
        uptimeMs: null,
      },
    ]);
  });

  it('mengabaikan teks sebelum JSON', () => {
    expect(parsePm2List(`>> In-memory PM2 is out-of-date\n${raw}`, now)).toHaveLength(2);
  });

  it('melewati entri tanpa nama dan mengisi field hilang', () => {
    const dirty = JSON.stringify([
      null,
      'bukan objek',
      { name: '' },
      { name: 'polos', pm2_env: {}, monit: {} },
    ]);
    expect(parsePm2List(dirty, now)).toEqual([
      {
        name: 'polos',
        status: 'unknown',
        restarts: 0,
        memoryBytes: 0,
        cpu: 0,
        uptimeMs: null,
      },
    ]);
  });

  it('melempar saat output bukan JSON', () => {
    expect(() => parsePm2List('bukan json', now)).toThrow();
  });
});

describe('readPm2Services', () => {
  it('menandai PM2 tidak terdeteksi saat ENOENT', async () => {
    const result = await readPm2Services({
      exec: async () => {
        throw Object.assign(new Error('spawn pm2 ENOENT'), { code: 'ENOENT' });
      },
    });
    expect(result).toEqual({
      available: false,
      services: [],
      error: 'PM2 tidak terdeteksi',
    });
  });

  it('menandai gagal baca untuk error lain', async () => {
    const result = await readPm2Services({
      exec: async () => {
        throw new Error('timeout');
      },
    });
    expect(result).toEqual({
      available: false,
      services: [],
      error: 'Tidak bisa membaca status PM2',
    });
  });

  it('mengembalikan daftar saat pm2 menjawab', async () => {
    const result = await readPm2Services({ exec: async () => ({ stdout: raw }), now: () => now });
    expect(result.available).toBe(true);
    expect(result.services).toHaveLength(2);
    expect(result.error).toBeNull();
  });

  it('menganggap output rusak sebagai tidak tersedia', async () => {
    const result = await readPm2Services({
      exec: async () => ({ stdout: 'rusak' }),
      now: () => now,
    });
    expect(result.available).toBe(false);
    expect(result.error).toBe('Tidak bisa membaca status PM2');
  });
});
