import { describe, expect, it } from 'vitest';
import type { UsageReport } from '@skydeck/shared';
import type { Config } from '../env.js';
import type { FetchJson } from '../fetcher.js';
import { createUsageService } from './index.js';

const config: Config = {
  port: 3000,
  host: '127.0.0.1',
  supabaseToken: 'supabase-token',
  cloudflareToken: 'c',
  cacheTtlMs: 300_000,
  domainsCacheTtlMs: 43_200_000,
  domainsFile: './domains.json',
  authUsername: 'admin',
  authPasswordHash: 'hash',
  authSecret: 'x'.repeat(32),
  authSessionDays: 7,
  usageCacheTtlMs: 1_800_000,
  accountsFile: './accounts-yang-tidak-ada.json',
};

const supabaseProjects = [{ id: 'aaa', name: 'tumbuh', status: 'ACTIVE_HEALTHY' }];

function fakeFetch(overrides: Record<string, () => Promise<unknown>> = {}): FetchJson {
  return (async (url: string) => {
    const match = Object.entries(overrides).find(([fragment]) => url.includes(fragment));
    if (match) return match[1]();

    if (url.endsWith('/v1/projects')) return supabaseProjects;
    if (url.includes('/config/disk/util')) {
      return { metrics: { fs_size_bytes: 2000, fs_used_bytes: 500 } };
    }
    if (url.includes('usage.api-counts')) {
      return { result: [{ timestamp: '2026-11-26T00:00:00', total_rest_requests: 3 }] };
    }
    throw new Error(`URL tidak dikenal: ${url}`);
  }) as unknown as FetchJson;
}

describe('createUsageService', () => {
  it('mengambil pemakaian Supabase', async () => {
    const service = createUsageService(config, {
      fetchJson: fakeFetch(),
    });

    const report = await service.report();

    expect(report.providers).toHaveLength(1);
    expect(report.providers[0]).toMatchObject({ provider: 'supabase', available: true });
  });

  it('menandai provider gagal saat jaringan putus', async () => {
    const service = createUsageService(config, {
      fetchJson: fakeFetch({
        '/v1/projects': async () => {
          throw new Error('jaringan putus');
        },
      }),
    });

    const report: UsageReport = await service.report();

    expect(report.providers[0]).toMatchObject({
      provider: 'supabase',
      available: false,
      error: 'Gagal membaca pemakaian',
    });
  });

  it('menampilkan pesan token kosong sebagai provider tidak tersedia', async () => {
    const service = createUsageService(
      { ...config, supabaseToken: '  ' },
      { fetchJson: fakeFetch() },
    );

    const report = await service.report();

    expect(report.providers[0]).toMatchObject({
      provider: 'supabase',
      available: false,
      error: 'Token Supabase belum diisi',
    });
  });
});
