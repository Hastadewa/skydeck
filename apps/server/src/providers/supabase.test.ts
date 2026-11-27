import { describe, expect, it } from 'vitest';
import { normalizeSupabaseProjectDetail, normalizeSupabaseProjects } from './supabase.js';

const payload = [
  {
    id: 'abcdefgh',
    name: 'produksi',
    region: 'ap-southeast-1',
    status: 'ACTIVE_HEALTHY',
    created_at: '2026-01-02T03:04:05.000Z',
  },
  {
    id: 'ijklmnop',
    name: 'lama',
    region: '',
    status: 'INACTIVE',
    created_at: '2024-05-06T07:08:09.000Z',
  },
];

describe('normalizeSupabaseProjects', () => {
  it('memetakan project ke baris tabel', () => {
    const rows = normalizeSupabaseProjects(payload);

    expect(rows[0]).toEqual({
      id: 'abcdefgh',
      name: 'produksi',
      region: 'ap-southeast-1',
      status: 'ACTIVE_HEALTHY',
      createdAt: '2026-01-02T03:04:05.000Z',
      dashboardUrl: 'https://supabase.com/dashboard/project/abcdefgh',
    });
  });

  it('tidak menyaring project yang tidak aktif', () => {
    const rows = normalizeSupabaseProjects(payload);

    expect(rows).toHaveLength(2);
    expect(rows[1]?.status).toBe('INACTIVE');
  });

  it('mengganti region kosong dengan tanda pisah', () => {
    const rows = normalizeSupabaseProjects(payload);

    expect(rows[1]?.region).toBe('—');
  });

  it('melempar bad_payload saat bentuk data tidak dikenali', () => {
    expect(() => normalizeSupabaseProjects({ projects: [] })).toThrow(/bentuk data/i);
  });
});

describe('normalizeSupabaseProjectDetail', () => {
  it('menggabungkan health, disk, request 24j, dan ringkasan SQL', () => {
    const detail = normalizeSupabaseProjectDetail({
      id: 'proj-1',
      health: [
        { name: 'db', healthy: true, status: 'ACTIVE_HEALTHY' },
        { name: 'auth', healthy: true, status: 'ACTIVE_HEALTHY', info: { version: 'v2.199.0' } },
      ],
      disk: { metrics: { fs_used_bytes: 250, fs_size_bytes: 1000 } },
      counts: {
        result: [
          {
            total_rest_requests: 100,
            total_auth_requests: 20,
            total_storage_requests: 5,
            total_realtime_requests: 2,
          },
        ],
      },
      sql: [
        {
          db_size_bytes: 12_000_000,
          public_tables: 5,
          storage_buckets: 1,
          storage_bytes: 4096,
          total_users: 64,
          active_24h: 3,
          active_7d: 20,
          last_used_at: '2026-11-26 07:00:00+00',
          top_tables: [{ name: 'daily_reports', row_estimate: 47, total_bytes: 163840 }],
          recent_users: [
            {
              id: 'u1',
              label: 'rina',
              last_at: '2026-11-26 07:00:00+00',
              created_at: '2026-11-19 08:00:00+00',
            },
          ],
          table_activity: [
            {
              table_name: 'transactions',
              column_name: 'created_at',
              row_count: 267,
              last_at: '2026-11-26 09:30:00+00',
            },
          ],
          app_user_count: 2,
        },
      ],
    });

    expect(detail.services).toHaveLength(2);
    expect(detail.disk).toEqual({ usedBytes: 250, sizeBytes: 1000, percent: 25 });
    expect(detail.requests24h).toEqual({
      total: 127,
      rest: 100,
      auth: 20,
      storage: 5,
      realtime: 2,
    });
    expect(detail.database).toEqual({
      sizeBytes: 12_000_000,
      publicTableCount: 5,
      tables: [{ name: 'daily_reports', rowEstimate: 47, totalBytes: 163840 }],
    });
    expect(detail.auth).toEqual({
      totalUsers: 64,
      active24h: 3,
      active7d: 20,
      lastUsedAt: '2026-11-26T07:00:00.000Z',
    });
    expect(detail.recentUsers?.[0]).toMatchObject({
      id: 'u1',
      label: 'rina',
      lastActiveAt: '2026-11-26T07:00:00.000Z',
    });
    expect(detail.tableActivity?.[0]).toMatchObject({
      tableName: 'transactions',
      rowCount: 267,
      lastUpdatedAt: '2026-11-26T09:30:00.000Z',
    });
    expect(detail.appUserCount).toBe(2);
    expect(detail.lastDataUpdateAt).toBe('2026-11-26T09:30:00.000Z');
  });

  it('tetap mengembalikan field yang berhasil saat sebagian sumber gagal', () => {
    const detail = normalizeSupabaseProjectDetail({
      id: 'proj-2',
      disk: { metrics: { fs_used_bytes: 10, fs_size_bytes: 100 } },
    });

    expect(detail.services).toEqual([]);
    expect(detail.disk?.percent).toBe(10);
    expect(detail.database).toBeNull();
    expect(detail.auth).toBeNull();
  });
});
