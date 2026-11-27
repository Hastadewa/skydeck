import { describe, expect, it } from 'vitest';
import { normalizeSupabaseUsage } from './supabase.js';

const projects = [
  { id: 'aaa', name: 'tumbuh', status: 'ACTIVE_HEALTHY' },
  { id: 'bbb', name: 'dailycare', status: 'ACTIVE_HEALTHY' },
];

const disk = {
  aaa: { metrics: { fs_size_bytes: 2000, fs_used_bytes: 500 } },
  bbb: { metrics: { fs_size_bytes: 1000, fs_used_bytes: 250 } },
};

const counts = {
  aaa: {
    result: [{ timestamp: '2026-11-25T08:00:00', total_rest_requests: 10, total_auth_requests: 1 }],
  },
  bbb: {
    result: [{ timestamp: '2026-11-25T08:00:00', total_rest_requests: 5 }],
  },
};

describe('normalizeSupabaseUsage', () => {
  it('menampilkan disk per project terhadap ukuran disk', () => {
    const usage = normalizeSupabaseUsage({ projects, disk, counts });

    expect(usage.available).toBe(true);
    expect(usage.periodLabel).toBe('24 jam terakhir');
    expect(usage.projects[0]).toMatchObject({
      id: 'aaa',
      name: 'tumbuh',
      status: 'ACTIVE_HEALTHY',
      dashboardUrl: 'https://supabase.com/dashboard/project/aaa',
    });
    expect(usage.projects[0]?.metrics[0]).toMatchObject({
      key: 'disk',
      used: 500,
      limit: 2000,
      unit: 'bytes',
      percent: 25,
    });
  });

  it('menjumlahkan request lintas project dan menormalkan waktu ke UTC', () => {
    const usage = normalizeSupabaseUsage({ projects, disk, counts });

    expect(usage.metrics[0]).toMatchObject({ key: 'requests', used: 16, limit: null });
    expect(usage.series[0]?.points).toEqual([
      { date: '2026-11-25T08:00:00Z', value: 16 },
    ]);
  });

  it('tetap menampilkan project walau disk tidak tersedia', () => {
    const usage = normalizeSupabaseUsage({ projects, disk: {}, counts: {} });

    expect(usage.projects[0]?.metrics).toEqual([]);
    expect(usage.metrics).toEqual([]);
    expect(usage.series).toEqual([]);
  });

  it('melempar bad_payload saat daftar project tidak dikenali', () => {
    expect(() =>
      normalizeSupabaseUsage({ projects: 'bukan array', disk, counts }),
    ).toThrow(/bentuk data project supabase/i);
  });
});
