import { describe, expect, it, vi } from 'vitest';
import type { FetchJson } from '../fetcher.js';
import { createTumbuhService, normalizeTumbuhOverview, parsePgTimestamp } from './tumbuh.js';

describe('parsePgTimestamp', () => {
  it('mengonversi format timestamptz Postgres ke ISO UTC', () => {
    expect(parsePgTimestamp('2026-11-26 07:00:37.093+00')).toBe('2026-11-26T07:00:37.093Z');
    expect(parsePgTimestamp(null)).toBeNull();
    expect(parsePgTimestamp('')).toBeNull();
  });
});

describe('normalizeTumbuhOverview', () => {
  const now = new Date('2026-11-26T12:00:00.000Z');

  it('menghitung user aktif 24j/7h/30h, lastUsedAt terbesar, dan mengurutkan terbaru di atas', () => {
    const overview = normalizeTumbuhOverview(
      [
        {
          id: 'u-old',
          username: 'lama',
          display_name: 'Bu Lama',
          tutoring_name: 'Bimbel Lama',
          has_profile: true,
          created_at: '2026-10-01 08:00:00+00',
          last_sign_in_at: '2026-10-10 08:00:00+00',
          last_session_at: null,
          last_report_at: null,
          last_student_at: null,
          last_journal_at: null,
          report_count: 0,
          student_count: 1,
        },
        {
          id: 'u-active',
          username: 'rina',
          display_name: 'Rina Kusuma',
          tutoring_name: 'Bimbel Pelangi',
          has_profile: true,
          created_at: '2026-11-19 08:00:00+00',
          last_sign_in_at: '2026-11-20 08:00:00+00',
          last_session_at: '2026-11-26 10:00:00+00',
          last_report_at: '2026-11-26 11:30:00+00',
          last_student_at: '2026-11-21 08:00:00+00',
          last_journal_at: null,
          report_count: 5,
          student_count: 3,
        },
        {
          id: 'u-week',
          username: 'budi',
          display_name: '',
          tutoring_name: '',
          has_profile: false,
          created_at: '2026-11-22 08:00:00+00',
          last_sign_in_at: '2026-11-22 09:00:00+00',
          last_session_at: null,
          last_report_at: null,
          last_student_at: null,
          last_journal_at: null,
          report_count: 0,
          student_count: 0,
        },
      ],
      { projectRef: 'ref123', now },
    );

    expect(overview.summary).toEqual({
      totalUsers: 3,
      withProfile: 2,
      withReports: 1,
      active24h: 1,
      active7d: 2,
      active30d: 2,
      lastUsedAt: '2026-11-26T11:30:00.000Z',
    });

    expect(overview.users.map((u) => u.username)).toEqual(['rina', 'budi', 'lama']);
    expect(overview.users[0]?.lastUsedAt).toBe('2026-11-26T11:30:00.000Z');
  });

  it('melempar bad_payload bila bentuk data tidak valid', () => {
    expect(() => normalizeTumbuhOverview({ invalid: true }, { projectRef: 'ref', now })).toThrow(
      /bentuk data user tumbuh/i,
    );
  });
});

describe('createTumbuhService', () => {
  it('melempar unconfigured saat token Supabase kosong', async () => {
    const service = createTumbuhService({ supabaseToken: '  ' });

    await expect(service.overview()).rejects.toMatchObject({
      code: 'unconfigured',
    });
  });

  it('mencari project ref bernama tumbuh otomatis bila TUMBUH_SUPABASE_REF tidak diset', async () => {
    const mockFetch = vi.fn(async (url: string) => {
      if (url.endsWith('/v1/projects')) {
        return [
          { id: 'other', name: 'dailycare' },
          { id: 'tumbuh-ref', name: 'tumbuh' },
        ];
      }
      if (url.includes('/v1/projects/tumbuh-ref/database/query')) {
        return [
          {
            id: 'u1',
            username: 'siti',
            display_name: 'Siti',
            tutoring_name: 'Rumah Belajar',
            has_profile: true,
            created_at: '2026-11-25 08:00:00+00',
            last_sign_in_at: '2026-11-26 07:00:00+00',
            last_session_at: null,
            last_report_at: null,
            last_student_at: null,
            last_journal_at: null,
            report_count: 1,
            student_count: 2,
          },
        ];
      }
      throw new Error(`Unexpected URL: ${url}`);
    }) as unknown as FetchJson;

    const service = createTumbuhService(
      { supabaseToken: 'sbp_test' },
      { fetchJson: mockFetch, now: () => new Date('2026-11-26T10:00:00.000Z') },
    );

    const overview = await service.overview();
    expect(overview.projectRef).toBe('tumbuh-ref');
    expect(overview.summary.totalUsers).toBe(1);
    expect(overview.summary.active24h).toBe(1);

    // Panggilan kedua memakai cachedRef sehingga tidak memanggil /v1/projects lagi
    await service.overview();
    expect(mockFetch).toHaveBeenCalledTimes(3);
  });
});
