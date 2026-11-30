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

  it('menghitung user aktif 24j/7h/30h, mengecualikan akun demo (rina) dari akumulasi, dan mengurutkan terbaru di atas', () => {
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
          username: 'sari',
          display_name: 'Sari Dewi',
          tutoring_name: 'Bimbel Ceria',
          logo_path: 'logos/bimbel-ceria/logo-1234abcd.webp',
          has_signature: true,
          has_profile: true,
          created_at: '2026-11-19 08:00:00+00',
          last_sign_in_at: '2026-11-20 08:00:00+00',
          last_session_at: '2026-11-26 10:00:00+00',
          last_report_at: '2026-11-26 11:30:00+00',
          last_student_at: '2026-11-21 08:00:00+00',
          last_journal_at: null,
          report_count: 5,
          paid_report_count: 3,
          student_count: 3,
          photo_count: 4,
          journal_count: 2,
          service_count: 2,
          teacher_count: 1,
        },
        {
          id: 'u-demo',
          username: 'rina',
          display_name: 'Rina Kusuma',
          tutoring_name: 'Bimbel Pelangi',
          has_profile: true,
          created_at: '2026-11-19 08:00:00+00',
          last_sign_in_at: '2026-11-26 11:45:00+00',
          last_session_at: null,
          last_report_at: '2026-11-26 11:40:00+00',
          last_student_at: null,
          last_journal_at: null,
          report_count: 25,
          paid_report_count: 7,
          student_count: 6,
          photo_count: 4,
          journal_count: 17,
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
      withLogo: 1,
      withSignature: 1,
      withStudents: 2,
      withPricing: 1,
      withFeedback: 0,
      totalStudents: 4,
      totalReports: 5,
      totalPhotos: 4,
      totalJournals: 2,
      demoUsers: 1,
      demoReports: 25,
      active24h: 1,
      active7d: 2,
      active30d: 2,
      lastUsedAt: '2026-11-26T11:30:00.000Z',
    });

    expect(overview.users.map((u) => u.username)).toEqual(['rina', 'sari', 'budi', 'lama']);
    expect(overview.users[0]?.isDemo).toBe(true);
    expect(overview.users[1]?.isDemo).toBe(false);
    expect(overview.users[1]?.lastUsedAt).toBe('2026-11-26T11:30:00.000Z');
    expect(overview.users[1]?.logoPath).toBe('logos/bimbel-ceria/logo-1234abcd.webp');
    expect(overview.users[1]?.hasSignature).toBe(true);
    expect(overview.users[1]?.paidReportCount).toBe(3);
    expect(overview.users[2]?.logoPath).toBeNull();
  });

  it('menormalisasi user_feedback, menghitung feedbackSummary real, dan mengecualikan akun demo', () => {
    const overview = normalizeTumbuhOverview(
      [
        {
          id: 'u-1',
          username: 'sari',
          display_name: 'Sari',
          tutoring_name: 'Bimbel Ceria',
          has_profile: true,
          feedback_status: 'submitted',
          feedback_mood: 'great',
          created_at: '2026-11-25 08:00:00+00',
          report_count: 3,
          student_count: 2,
        },
      ],
      {
        projectRef: 'ref123',
        now,
        analyticsPayload: [
          {
            daily_trend: [],
            recent_events: [],
            feedbacks: [
              {
                tutor_id: 'u-1',
                message_id: 'creator-intro-v2',
                status: 'submitted',
                username: 'sari',
                display_name: 'Sari',
                tutoring_name: 'Bimbel Ceria',
                mood: 'great',
                region: 'Bandung',
                phone: '08123456789',
                threads_handle: '@bimbelceria',
                suggestion: 'Tambah export PDF bulanan',
                daily_friction: 'Rekap absen manual',
                report_count: 3,
                created_at: '2026-11-26 10:00:00+00',
                updated_at: '2026-11-26 10:05:00+00',
              },
              {
                tutor_id: 'u-demo',
                message_id: 'creator-intro-v2',
                status: 'submitted',
                username: 'rina',
                display_name: 'Rina',
                tutoring_name: 'Bimbel Pelangi',
                mood: 'needs_work',
                region: 'Jakarta',
                phone: '08111111111',
                threads_handle: '',
                suggestion: 'Demo feedback',
                daily_friction: '',
                report_count: 25,
                created_at: '2026-11-26 11:00:00+00',
                updated_at: '2026-11-26 11:00:00+00',
              },
            ],
          },
        ],
      },
    );

    expect(overview.summary.withFeedback).toBe(1);
    expect(overview.feedbackSummary).toEqual({
      totalResponses: 1,
      submitted: 1,
      snoozed: 0,
      dismissed: 0,
      withContact: 1,
      moodGreat: 1,
      moodGood: 0,
      moodNeedsWork: 0,
    });
    expect(overview.feedbacks).toHaveLength(2);
    expect(overview.feedbacks?.[0]?.isDemo).toBe(false);
    expect(overview.feedbacks?.[1]?.isDemo).toBe(true);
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
    let projectCalls = 0;
    const mockFetch = vi.fn(async (url: string) => {
      if (url.endsWith('/v1/projects')) {
        projectCalls += 1;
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
    expect(projectCalls).toBe(1);
  });

  it('memuat detail user (layanan, guru, nilai sesi, dan 5 laporan terbaru)', async () => {
    const uid = '4494788a-23b7-43e7-8ae2-c412196c6f63';
    const mockFetch = vi.fn(async () => [
      {
        active_students: 4,
        archived_students: 1,
        total_photos: 8,
        total_journals: 2,
        total_session_fee: 450000,
        services: [{ name: 'Calistung', format: 'indicator' }],
        teachers: ['Bu Ani'],
        recent_reports: [
          {
            id: 'rep-1',
            report_date: '2026-11-26',
            topic: 'Membaca suku kata',
            service_name: 'Calistung',
            service_format: 'indicator',
            attendance: 'hadir',
            teacher_name: 'Bu Ani',
            session_fee: 75000,
            photo_count: 2,
            photos: [
              { id: 'ph-1', storage_path: 'tutors/sari/reports/rep-1/p1.webp', caption: 'Belajar' },
            ],
            created_at: '2026-11-26 10:00:00+00',
          },
        ],
        recent_photos: [
          {
            id: 'ph-1',
            report_id: 'rep-1',
            storage_path: 'tutors/sari/reports/rep-1/p1.webp',
            caption: 'Belajar',
            report_topic: 'Membaca suku kata',
            report_date: '2026-11-26',
            created_at: '2026-11-26 10:00:00+00',
          },
        ],
      },
    ]) as unknown as FetchJson;

    const service = createTumbuhService(
      { supabaseToken: 'sbp_test', tumbuhSupabaseRef: 'ref123' },
      { fetchJson: mockFetch },
    );

    const detail = await service.userDetail!(uid);
    expect(detail.activeStudents).toBe(4);
    expect(detail.totalSessionFee).toBe(450000);
    expect(detail.services).toEqual([{ name: 'Calistung', format: 'indicator' }]);
    expect(detail.recentReports[0]?.topic).toBe('Membaca suku kata');
    expect(detail.recentReports[0]?.photos?.[0]?.storagePath).toBe(
      'tutors/sari/reports/rep-1/p1.webp',
    );
    expect(detail.recentPhotos?.[0]?.caption).toBe('Belajar');

    await expect(service.userDetail!('bukan-uuid')).rejects.toMatchObject({ code: 'bad_request' });
  });
});
