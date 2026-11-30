import { describe, expect, it } from 'vitest';
import type { TumbuhCrmMap, TumbuhUserRow } from '@skydeck/shared';
import {
  activityBucket,
  crmStatusMeta,
  filterTumbuhUsers,
  formatDateTime,
  formatRupiah,
  formatThreadsUrl,
  formatWhatsappUrl,
  groupActivityEvents,
  isChurnRiskUser,
  isDemoUser,
} from './tumbuh.js';

const now = new Date('2026-11-26T12:00:00.000Z');

const sampleUsers: TumbuhUserRow[] = [
  {
    id: '1',
    username: 'rina',
    displayName: 'Rina Kusuma',
    tutoringName: 'Bimbel Pelangi',
    logoPath: 'logos/bimbel-pelangi/logo-1234.webp',
    hasProfile: true,
    studentCount: 2,
    reportCount: 4,
    createdAt: '2026-11-19T00:00:00.000Z',
    lastSignInAt: '2026-11-26T08:00:00.000Z',
    lastReportAt: '2026-11-26T09:00:00.000Z',
    lastUsedAt: '2026-11-26T09:00:00.000Z',
  },
  {
    id: '2',
    username: 'budi',
    displayName: 'Budi',
    tutoringName: '',
    hasProfile: true,
    studentCount: 1,
    reportCount: 0,
    createdAt: '2026-11-20T00:00:00.000Z',
    lastSignInAt: '2026-11-22T08:00:00.000Z',
    lastReportAt: null,
    lastUsedAt: '2026-11-22T08:00:00.000Z',
  },
  {
    id: '3',
    username: 'lama',
    displayName: '',
    tutoringName: '',
    hasProfile: false,
    studentCount: 0,
    reportCount: 0,
    createdAt: '2026-09-01T00:00:00.000Z',
    lastSignInAt: null,
    lastReportAt: null,
    lastUsedAt: null,
  },
];

describe('activityBucket', () => {
  it('mengelompokkan 24j, 7h, 30h, dan tidak aktif', () => {
    expect(activityBucket('2026-11-26T08:00:00.000Z', now)).toBe('24h');
    expect(activityBucket('2026-11-22T08:00:00.000Z', now)).toBe('7d');
    expect(activityBucket('2026-11-05T08:00:00.000Z', now)).toBe('30d');
    expect(activityBucket('2026-10-01T08:00:00.000Z', now)).toBe('inactive');
    expect(activityBucket(null, now)).toBe('inactive');
  });
});

describe('filterTumbuhUsers', () => {
  it('menyaring daftar user sesuai filter', () => {
    expect(filterTumbuhUsers(sampleUsers, 'all', now)).toHaveLength(3);
    expect(filterTumbuhUsers(sampleUsers, '24h', now).map((u) => u.username)).toEqual(['rina']);
    expect(filterTumbuhUsers(sampleUsers, '7d', now).map((u) => u.username)).toEqual([
      'rina',
      'budi',
    ]);
    expect(filterTumbuhUsers(sampleUsers, 'reports', now).map((u) => u.username)).toEqual(['rina']);
    expect(filterTumbuhUsers(sampleUsers, 'logo', now).map((u) => u.username)).toEqual(['rina']);
    expect(filterTumbuhUsers(sampleUsers, 'stuck', now).map((u) => u.username)).toEqual(['lama']);
  });
});

describe('formatRupiah', () => {
  it('memformat nominal rupiah dan strip untuk kosong/nol', () => {
    expect(formatRupiah(150000)).toBe('Rp 150.000');
    expect(formatRupiah(0)).toBe('—');
    expect(formatRupiah(null)).toBe('—');
  });
});

describe('formatDateTime', () => {
  it('mengembalikan tanda strip untuk nilai kosong atau tidak valid', () => {
    expect(formatDateTime(null)).toBe('—');
    expect(formatDateTime('tidak-valid')).toBe('—');
  });
});

describe('isDemoUser', () => {
  it('mengenali akun demo dari flag isDemo atau username rina', () => {
    expect(isDemoUser({ username: 'rina' })).toBe(true);
    expect(isDemoUser({ username: 'sari', isDemo: true })).toBe(true);
    expect(isDemoUser({ username: 'sari', isDemo: false })).toBe(false);
  });
});

describe('groupActivityEvents', () => {
  it('menggabungkan burst event berurutan dengan kind & user sama dalam 30 menit', () => {
    const grouped = groupActivityEvents([
      {
        id: 'rep:1',
        kind: 'report',
        username: 'bimbel_a',
        tutoringName: 'Bimbel A',
        detail: 'Membaca',
        occurredAt: '2026-11-28T08:05:00.000Z',
      },
      {
        id: 'stu:1',
        kind: 'student',
        username: 'miss_ann',
        tutoringName: 'SEAN',
        detail: 'Alkhan',
        occurredAt: '2026-11-28T08:00:00.000Z',
      },
      {
        id: 'stu:2',
        kind: 'student',
        username: 'miss_ann',
        tutoringName: 'SEAN',
        detail: 'Hafizah',
        occurredAt: '2026-11-28T07:58:00.000Z',
      },
      {
        id: 'stu:3',
        kind: 'student',
        username: 'miss_ann',
        tutoringName: 'SEAN',
        detail: 'Sakhi',
        occurredAt: '2026-11-28T07:56:00.000Z',
      },
    ]);

    expect(grouped).toHaveLength(2);
    expect(grouped[0]).toMatchObject({ id: 'rep:1', count: 1, detail: 'Membaca' });
    expect(grouped[1]).toMatchObject({
      id: 'stu:1',
      count: 3,
      detail: 'Alkhan, Hafizah +1 lainnya',
    });
  });
});

describe('formatWhatsappUrl & formatThreadsUrl', () => {
  it('menormalkan nomor WA Indonesia dan handle Threads dengan aman', () => {
    expect(formatWhatsappUrl('0812-3456-7890')).toBe('https://wa.me/6281234567890');
    expect(formatWhatsappUrl('+62 813 1111 2222')).toBe('https://wa.me/6281311112222');
    expect(formatWhatsappUrl('123')).toBeNull();
    expect(formatWhatsappUrl('')).toBeNull();

    expect(formatThreadsUrl('@bimbel_pelangi')).toBe('https://www.threads.com/@bimbel_pelangi');
    expect(formatThreadsUrl('https://www.threads.net/@tumbuh.id?hl=id')).toBe(
      'https://www.threads.com/@tumbuh.id',
    );
    expect(formatThreadsUrl('   ')).toBeNull();
  });
});

describe('isChurnRiskUser, crmStatusMeta & filter churn/followup', () => {
  it('mendeteksi akun real berisiko churn (>=3 laporan & >7 hari pasif) dan mengecualikan demo', () => {
    const churnUser: TumbuhUserRow = {
      id: 'u-churn',
      username: 'sari',
      displayName: 'Sari',
      tutoringName: 'Bimbel Sari',
      hasProfile: true,
      studentCount: 4,
      reportCount: 5,
      createdAt: '2026-10-01T00:00:00.000Z',
      lastSignInAt: '2026-11-10T00:00:00.000Z',
      lastReportAt: '2026-11-10T00:00:00.000Z',
      lastUsedAt: '2026-11-10T00:00:00.000Z',
    };
    const activePowerUser: TumbuhUserRow = {
      ...churnUser,
      id: 'u-active',
      username: 'dewi',
      lastUsedAt: '2026-11-24T00:00:00.000Z',
    };
    const oldDemoUser: TumbuhUserRow = {
      ...churnUser,
      id: 'u-demo',
      username: 'rina',
      isDemo: true,
    };

    expect(isChurnRiskUser(churnUser, now)).toBe(true);
    expect(isChurnRiskUser(activePowerUser, now)).toBe(false);
    expect(isChurnRiskUser(oldDemoUser, now)).toBe(false);

    const crmMap: TumbuhCrmMap = {
      'u-churn': {
        userId: 'u-churn',
        status: 'to_contact',
        note: 'Follow-up minggu ini',
        updatedAt: now.toISOString(),
      },
      'u-active': {
        userId: 'u-active',
        status: 'power_user',
        note: 'Super aktif',
        updatedAt: now.toISOString(),
      },
    };

    const pool = [churnUser, activePowerUser, oldDemoUser];
    expect(filterTumbuhUsers(pool, 'churn', now, crmMap).map((u) => u.username)).toEqual(['sari']);
    expect(filterTumbuhUsers(pool, 'followup', now, crmMap).map((u) => u.username)).toEqual([
      'sari',
    ]);

    expect(crmStatusMeta('to_contact')?.label).toBe('Perlu di-WA');
    expect(crmStatusMeta('needs_help')?.label).toBe('Perlu bantuan');
    expect(crmStatusMeta('contacted')?.label).toBe('Sudah di-WA');
    expect(crmStatusMeta('power_user')?.label).toBe('Power User');
    expect(crmStatusMeta('none')).toBeNull();
  });
});
