import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterEach, describe, expect, it } from 'vitest';
import { UpstreamError, type FetchJson } from '../fetcher.js';
import { createStorageService } from './index.js';

const tempDirs: string[] = [];

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) await rm(dir, { recursive: true, force: true });
  }
});

describe('createStorageService', () => {
  it('menggabungkan S3/R2 bucket dan Supabase Storage walau Cloudflare R2 API 403', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'skydeck-storage-'));
    tempDirs.push(dir);

    const fakeFetch = (async (url: string) => {
      if (url.includes('/client/v4/accounts') && !url.includes('/r2/')) {
        return { success: true, result: [{ id: 'cf-acc-1', name: 'CF Utama' }] };
      }
      if (url.includes('/r2/buckets')) {
        throw new UpstreamError('unauthorized', 'Token upstream ditolak', 403);
      }
      if (url.endsWith('/v1/projects')) {
        return [{ id: 'proj1', name: 'tumbuh', status: 'ACTIVE_HEALTHY', region: 'ap-northeast-1' }];
      }
      if (url.includes('/database/query')) {
        return [
          {
            id: 'report-photos',
            name: 'report-photos',
            public: false,
            file_size_limit: 5242880,
            allowed_mime_types: ['image/webp'],
            created_at: '2026-11-19 13:00:00+00',
            objects: [
              {
                key: 'u1/a.webp',
                size_bytes: 50000,
                last_modified: '2026-11-26 07:00:00+00',
                content_type: 'image/webp',
              },
            ],
          },
        ];
      }
      throw new Error(`Unexpected URL: ${url}`);
    }) as unknown as FetchJson;

    const svc = createStorageService(
      {
        cloudflareToken: 'cf_tok',
        supabaseToken: 'sb_tok',
        vercelToken: '',
        accountsFile: join(dir, 'accounts.json'),
        storageFile: join(dir, 'storage.json'),
      },
      {
        fetchJson: fakeFetch,
        inspectS3: async () => ({
          objectCount: 12,
          totalBytes: 2_500_000,
          lastUploadAt: '2026-11-27T01:00:00.000Z',
          byExtension: [{ label: '.webp', count: 12, bytes: 2_500_000 }],
          byPrefix: [{ label: 'u1/', count: 12, bytes: 2_500_000 }],
          recentObjects: [{ key: 'u1/new.webp', sizeBytes: 100_000, lastModified: '2026-11-27T01:00:00.000Z' }],
          largestObjects: [{ key: 'u1/new.webp', sizeBytes: 100_000, lastModified: '2026-11-27T01:00:00.000Z' }],
          truncated: false,
        }),
      },
    );

    const added = await svc.addBucket({
      label: 'R2 Tumbuh',
      kind: 'r2',
      accountId: 'acc123',
      bucket: 'tumbuh',
      accessKeyId: 'AKIA',
      secretAccessKey: 'SECRET',
    });

    const res = await svc.overview();
    expect(res.summary).toEqual({
      totalBuckets: 2,
      totalObjects: 13,
      totalBytes: 2_550_000,
    });
    expect(res.sources.find((s) => s.source === 'cloudflare_r2')?.available).toBe(false);
    expect(res.sources.find((s) => s.source === 'supabase_storage')?.available).toBe(true);
    expect(res.buckets[0]).toMatchObject({ provider: 's3_bucket', name: 'tumbuh', objectCount: 12 });
    expect(res.buckets[1]).toMatchObject({ provider: 'supabase_storage', name: 'tumbuh / report-photos', objectCount: 1 });

    expect(await svc.removeBucket(added.id)).toBe(true);
    expect(await svc.removeBucket('nope')).toBe(false);
  });

  it('otomatis memuat bucket Cloudflare R2 dari konfigurasi .env (termasuk multi-bucket koma)', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'skydeck-storage-env-'));
    tempDirs.push(dir);

    const inspectedBuckets: string[] = [];
    const svc = createStorageService(
      {
        cloudflareToken: '',
        supabaseToken: '',
        vercelToken: '',
        accountsFile: join(dir, 'accounts.json'),
        storageFile: join(dir, 'storage.json'),
        r2AccountId: 'acc999',
        r2Bucket: 'tumbuh-assets, backup-media',
        r2AccessKeyId: 'AKIA_ENV',
        r2SecretAccessKey: 'SECRET_ENV',
      },
      {
        inspectS3: async (opts) => {
          inspectedBuckets.push(`${opts.endpoint}::${opts.bucket}`);
          return {
            objectCount: 5,
            totalBytes: 1_000_000,
            lastUploadAt: '2026-11-28T01:00:00.000Z',
            byExtension: [{ label: '.webp', count: 5, bytes: 1_000_000 }],
            byPrefix: [{ label: 'reports/', count: 5, bytes: 1_000_000 }],
            recentObjects: [
              { key: 'reports/1.webp', sizeBytes: 200_000, lastModified: '2026-11-28T01:00:00.000Z' },
            ],
            largestObjects: [
              { key: 'reports/1.webp', sizeBytes: 200_000, lastModified: '2026-11-28T01:00:00.000Z' },
            ],
            truncated: false,
          };
        },
      },
    );

    const res = await svc.overview();
    expect(inspectedBuckets).toEqual([
      'https://acc999.r2.cloudflarestorage.com::tumbuh-assets',
      'https://acc999.r2.cloudflarestorage.com::backup-media',
    ]);
    expect(res.summary).toEqual({
      totalBuckets: 2,
      totalObjects: 10,
      totalBytes: 2_000_000,
    });
    expect(res.buckets[0]).toMatchObject({
      id: 'env-r2:backup-media',
      name: 'backup-media',
      accountLabel: 'Cloudflare R2 (.env)',
    });
    expect(res.buckets[0]?.customConfigId).toBeUndefined();
  });

  it('auto-discover semua bucket R2 saat R2_BUCKET kosong atau "*"', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'skydeck-storage-auto-'));
    tempDirs.push(dir);

    const svc = createStorageService(
      {
        cloudflareToken: '',
        supabaseToken: '',
        vercelToken: '',
        accountsFile: join(dir, 'accounts.json'),
        storageFile: join(dir, 'storage.json'),
        r2AccountId: 'acc999',
        r2Bucket: '*',
        r2AccessKeyId: 'AKIA_ENV',
        r2SecretAccessKey: 'SECRET_ENV',
      },
      {
        listS3: async () => [
          { name: 'schedo', createdAt: '2026-06-01T00:00:00.000Z' },
          { name: 'bengkel', createdAt: '2025-09-01T00:00:00.000Z' },
        ],
        inspectS3: async (opts) => ({
          objectCount: opts.bucket === 'bengkel' ? 40 : 2,
          totalBytes: opts.bucket === 'bengkel' ? 5_000_000 : 1_000,
          lastUploadAt: '2026-11-28T01:00:00.000Z',
          byExtension: [],
          byPrefix: [],
          recentObjects: [],
          largestObjects: [],
          truncated: false,
        }),
      },
    );

    const res = await svc.overview();
    expect(res.buckets.map((b) => b.name)).toEqual(['bengkel', 'schedo']);
    expect(res.summary).toEqual({
      totalBuckets: 2,
      totalObjects: 42,
      totalBytes: 5_001_000,
    });
  });
});
