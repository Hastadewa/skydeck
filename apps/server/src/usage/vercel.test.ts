import { describe, expect, it } from 'vitest';
import { DEFAULT_LIMITS } from './limits.js';
import { normalizeVercelUsage } from './vercel.js';

const requests = {
  data: [
    {
      date: '2026-11-25T00:00:00.000Z',
      request_hit_count: 10,
      request_miss_count: 5,
      bandwidth_outgoing_bytes: 1000,
      function_invocation_successful_count: 3,
      function_invocation_error_count: 1,
    },
    {
      date: '2026-11-26T00:00:00.000Z',
      request_hit_count: 20,
      request_miss_count: 5,
      bandwidth_outgoing_bytes: 2000,
      function_invocation_successful_count: 2,
      function_invocation_error_count: 0,
    },
  ],
};

const builds = {
  data: [{ date: '2026-11-25T00:00:00.000Z', build_completed_count: 2, build_failed_count: 1 }],
};

const limits = {
  vercel: { bandwidthBytes: 10_000, requests: 100, functionInvocations: 20 },
};

describe('normalizeVercelUsage', () => {
  it('menjumlahkan metrik dan menghitung persentase', () => {
    const usage = normalizeVercelUsage({ requests, builds, limits });

    expect(usage.available).toBe(true);
    expect(usage.periodLabel).toBe('30 hari terakhir');

    const byKey = Object.fromEntries(usage.metrics.map((metric) => [metric.key, metric]));
    expect(byKey.transfer).toMatchObject({ used: 3000, limit: 10_000, percent: 30 });
    expect(byKey.requests).toMatchObject({ used: 40, limit: 100, percent: 40 });
    expect(byKey.invocations).toMatchObject({ used: 6, limit: 20, percent: 30 });
    expect(byKey.builds).toMatchObject({ used: 3, limit: null, percent: null });
  });

  it('membuat seri harian yang terurut', () => {
    const usage = normalizeVercelUsage({ requests, builds, limits });
    const series = usage.series.find((item) => item.key === 'requests');

    expect(series?.points).toEqual([
      { date: '2026-11-25T00:00:00.000Z', value: 15 },
      { date: '2026-11-26T00:00:00.000Z', value: 25 },
    ]);
  });

  it('melempar bad_payload saat bentuk data tidak dikenali', () => {
    expect(() =>
      normalizeVercelUsage({ requests: { data: 'bukan array' }, builds, limits }),
    ).toThrow(/bentuk data pemakaian vercel/i);
  });

  it('memakai limit default saat batas tidak diberikan', () => {
    const usage = normalizeVercelUsage({ requests, builds, limits: DEFAULT_LIMITS });
    const transfer = usage.metrics.find((metric) => metric.key === 'transfer');

    expect(transfer?.limit).toBe(DEFAULT_LIMITS.vercel.bandwidthBytes);
  });
});
