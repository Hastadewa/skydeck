import { describe, expect, it } from 'vitest';
import { normalizeSupabaseProjects } from './supabase.js';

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
