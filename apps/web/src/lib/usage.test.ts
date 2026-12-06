import { describe, expect, it } from 'vitest';
import type { UsageReport } from '@skydeck/shared';
import { formatMetricValue, highestUsage } from './usage.js';

describe('formatMetricValue', () => {
  it('memformat byte memakai formatBytes', () => {
    expect(formatMetricValue(1024, 'bytes')).toBe('1 KB');
    expect(formatMetricValue(1048576 * 50, 'bytes')).toBe('50 MB');
  });

  it('memformat jam dengan akhiran jam', () => {
    expect(formatMetricValue(12.5, 'hours')).toBe('12,5 jam');
    expect(formatMetricValue(100, 'hours')).toBe('100 jam');
  });

  it('memformat hitungan memakai format lokal id-ID', () => {
    expect(formatMetricValue(1250000, 'count')).toBe('1.250.000');
  });
});

describe('highestUsage', () => {
  it('mengembalikan null saat report kosong atau tanpa data', () => {
    expect(highestUsage(undefined)).toBeNull();
    expect(highestUsage(null)).toBeNull();
    expect(highestUsage({ providers: [] })).toBeNull();
  });

  it('menemukan metrik dengan persentase tertinggi di antara akun Supabase aktif', () => {
    const report: UsageReport = {
      providers: [
        {
          provider: 'supabase',
          accountLabel: 'Akun Utama',
          plan: 'Free',
          available: true,
          error: null,
          periodLabel: '24 jam terakhir',
          metrics: [
            { key: 'disk', label: 'Disk database', used: 10, limit: 100, unit: 'bytes', percent: 10 },
            { key: 'requests', label: 'Request API', used: 85, limit: 100, unit: 'count', percent: 85 },
          ],
          projects: [],
          series: [],
        },
        {
          provider: 'supabase',
          accountLabel: 'hastadewa',
          plan: null,
          available: true,
          error: null,
          periodLabel: '24 jam terakhir',
          metrics: [
            { key: 'disk', label: 'Disk database', used: 92, limit: 100, unit: 'bytes', percent: 92 },
          ],
          projects: [],
          series: [],
        },
      ],
    };

    const res = highestUsage(report);
    expect(res).not.toBeNull();
    expect(res?.providerName).toBe('Supabase');
    expect(res?.accountLabel).toBe('hastadewa');
    expect(res?.metric.key).toBe('disk');
    expect(res?.metric.percent).toBe(92);
  });

  it('mengabaikan provider yang tidak available', () => {
    const report: UsageReport = {
      providers: [
        {
          provider: 'supabase',
          accountLabel: 'Rusak',
          plan: null,
          available: false,
          error: 'Token Supabase belum diisi',
          periodLabel: '24 jam terakhir',
          metrics: [
            { key: 'disk', label: 'Disk', used: 99, limit: 100, unit: 'bytes', percent: 99 },
          ],
          projects: [],
          series: [],
        },
        {
          provider: 'supabase',
          plan: null,
          available: true,
          error: null,
          periodLabel: '24 jam terakhir',
          metrics: [
            { key: 'requests', label: 'Request', used: 20, limit: 100, unit: 'count', percent: 20 },
          ],
          projects: [],
          series: [],
        },
      ],
    };

    const res = highestUsage(report);
    expect(res?.providerName).toBe('Supabase');
    expect(res?.metric.percent).toBe(20);
  });
});
