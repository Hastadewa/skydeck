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
});
