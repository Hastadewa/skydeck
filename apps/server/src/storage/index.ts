import { randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { z } from 'zod';
import type {
  StorageBucketDetail,
  StorageObjectSample,
  StorageOverview,
  StorageSourceStatus,
} from '@skydeck/shared';
import { createAccountStore, type AccountStore } from '../accounts/store.js';
import type { Config } from '../env.js';
import { fetchJson as defaultFetchJson, UpstreamError, type FetchJson } from '../fetcher.js';
import { parsePgTimestamp } from '../providers/tumbuh.js';
import { inspectS3Bucket, listS3Buckets, summarizeStorageObjects } from './s3.js';

const R2_FREE_QUOTA_BYTES = 10 * 1024 * 1024 * 1024; // 10 GB

const storedBucketSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  kind: z.enum(['r2', 's3']).default('r2'),
  accountId: z.string().optional(),
  endpoint: z.string().url(),
  bucket: z.string().min(1),
  region: z.string().default('auto'),
  accessKeyId: z.string().min(1),
  secretAccessKey: z.string().min(1),
  quotaGb: z.number().positive().nullable().optional(),
});

const storageFileSchema = z.array(storedBucketSchema);

export type StoredBucketConfig = z.infer<typeof storedBucketSchema>;

export interface AddBucketInput {
  label: string;
  kind: 'r2' | 's3';
  accountId?: string;
  endpoint?: string;
  bucket: string;
  region?: string;
  accessKeyId: string;
  secretAccessKey: string;
  quotaGb?: number | null;
}

const supabaseProjectsSchema = z.array(
  z
    .object({
      id: z.string(),
      name: z.string(),
      status: z.string().nullable().optional(),
      region: z.string().nullable().optional(),
    })
    .passthrough(),
);

const supabaseStorageSqlSchema = z.array(
  z.object({
    id: z.string(),
    name: z.string(),
    public: z.boolean().nullable().optional(),
    file_size_limit: z.coerce.number().nullable().optional(),
    allowed_mime_types: z.array(z.string()).nullable().optional(),
    created_at: z.string().nullable().optional(),
    objects: z
      .array(
        z.object({
          key: z.string(),
          size_bytes: z.coerce.number().nonnegative(),
          last_modified: z.string().nullable().optional(),
          content_type: z.string().nullable().optional(),
        }),
      )
      .nullable()
      .optional(),
  }),
);

const SUPABASE_STORAGE_SQL = `
SELECT
  b.id,
  b.name,
  b.public,
  b.file_size_limit,
  b.allowed_mime_types,
  b.created_at::text AS created_at,
  (
    SELECT coalesce(json_agg(obj), '[]'::json)
    FROM (
      SELECT
        o.name AS key,
        coalesce((o.metadata->>'size')::bigint, 0) AS size_bytes,
        coalesce(o.updated_at, o.created_at)::text AS last_modified,
        o.metadata->>'mimetype' AS content_type
      FROM storage.objects o
      WHERE o.bucket_id = b.id
      ORDER BY coalesce(o.updated_at, o.created_at) DESC
      LIMIT 1000
    ) obj
  ) AS objects
FROM storage.buckets b
ORDER BY b.created_at DESC;
`.trim();

const cfAccountsSchema = z
  .object({
    success: z.boolean(),
    result: z.array(z.object({ id: z.string(), name: z.string().optional() }).passthrough()),
  })
  .passthrough();

const cfZonesSchema = z
  .object({
    success: z.boolean(),
    result: z.array(
      z
        .object({
          account: z.object({ id: z.string(), name: z.string().optional() }).passthrough().optional(),
        })
        .passthrough(),
    ),
  })
  .passthrough();

const cfR2BucketsSchema = z
  .object({
    success: z.boolean(),
    result: z
      .object({
        buckets: z.array(
          z
            .object({
              name: z.string(),
              creation_date: z.string().optional(),
              location: z.string().optional(),
            })
            .passthrough(),
        ),
      })
      .passthrough(),
  })
  .passthrough();

const cfR2UsageSchema = z
  .object({
    success: z.boolean(),
    result: z
      .object({
        payloadSize: z.coerce.number().optional(),
        metadataSize: z.coerce.number().optional(),
        objectCount: z.coerce.number().optional(),
      })
      .passthrough(),
  })
  .passthrough();

async function readStoredBuckets(file: string): Promise<StoredBucketConfig[]> {
  try {
    const raw = await readFile(file, 'utf8');
    const parsed = storageFileSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

async function writeStoredBuckets(file: string, items: StoredBucketConfig[]): Promise<void> {
  await writeFile(file, `${JSON.stringify(items, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 });
}

function makeId(label: string): string {
  const slug = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 20);
  const suffix = randomBytes(3).toString('hex');
  return slug ? `${slug}-${suffix}` : `bkt-${suffix}`;
}

export interface StorageService {
  overview(): Promise<StorageOverview>;
  addBucket(input: AddBucketInput): Promise<{ id: string; label: string; bucket: string }>;
  removeBucket(id: string): Promise<boolean>;
}

export function createStorageService(
  config: Pick<
    Config,
    | 'cloudflareToken'
    | 'supabaseToken'
    | 'vercelToken'
    | 'vercelTeamId'
    | 'accountsFile'
    | 'storageFile'
    | 'r2AccountId'
    | 'r2Bucket'
    | 'r2AccessKeyId'
    | 'r2SecretAccessKey'
  >,
  {
    accounts: accountStore,
    fetchJson = defaultFetchJson,
    inspectS3 = inspectS3Bucket,
    listS3 = listS3Buckets,
  }: {
    accounts?: AccountStore;
    fetchJson?: FetchJson;
    inspectS3?: typeof inspectS3Bucket;
    listS3?: typeof listS3Buckets;
  } = {},
): StorageService {
  const accounts = accountStore ?? createAccountStore(config);
  const file = config.storageFile || './storage.json';

  async function loadSupabaseStorage(): Promise<{
    status: StorageSourceStatus;
    buckets: StorageBucketDetail[];
  }> {
    const supaAccounts = await accounts.list('supabase');
    if (supaAccounts.length === 0) {
      return {
        status: {
          source: 'supabase_storage',
          label: 'Supabase Storage',
          available: false,
          error: 'Token Supabase belum diisi',
          bucketCount: 0,
        },
        buckets: [],
      };
    }

    const buckets: StorageBucketDetail[] = [];
    let anySuccess = false;
    let firstError: string | null = null;

    await Promise.all(
      supaAccounts.map(async (account) => {
        const headers = { authorization: `Bearer ${account.token}` };
        try {
          const projects = await fetchJson('https://api.supabase.com/v1/projects', {
            headers,
            schema: supabaseProjectsSchema,
          });
          anySuccess = true;

          const activeProjects = projects.filter((p) => p.status === 'ACTIVE_HEALTHY');
          await Promise.all(
            activeProjects.map(async (proj) => {
              try {
                const rows = await fetchJson(
                  `https://api.supabase.com/v1/projects/${encodeURIComponent(proj.id)}/database/query`,
                  {
                    method: 'POST',
                    headers,
                    body: { query: SUPABASE_STORAGE_SQL },
                    schema: supabaseStorageSqlSchema,
                    timeoutMs: 12_000,
                  },
                );

                for (const row of rows) {
                  const samples: StorageObjectSample[] = (row.objects ?? []).map((o) => ({
                    key: o.key,
                    sizeBytes: o.size_bytes,
                    lastModified: parsePgTimestamp(o.last_modified),
                    contentType: o.content_type ?? null,
                  }));
                  const stats = summarizeStorageObjects(samples);
                  buckets.push({
                    id: `sb:${proj.id}:${row.id}`,
                    provider: 'supabase_storage',
                    name: `${proj.name} / ${row.name}`,
                    accountLabel: account.label,
                    location: proj.region ?? null,
                    isPublic: Boolean(row.public),
                    objectCount: stats.objectCount,
                    totalBytes: stats.totalBytes,
                    quotaBytes: 1024 * 1024 * 1024, // 1 GB Free plan Supabase Storage
                    percent: Math.round((stats.totalBytes / (1024 * 1024 * 1024)) * 100),
                    fileSizeLimitBytes: row.file_size_limit ?? null,
                    allowedMimeTypes: row.allowed_mime_types ?? null,
                    createdAt: parsePgTimestamp(row.created_at),
                    lastUploadAt: stats.lastUploadAt,
                    dashboardUrl: `https://supabase.com/dashboard/project/${encodeURIComponent(proj.id)}/storage/buckets/${encodeURIComponent(row.id)}`,
                    byExtension: stats.byExtension,
                    byPrefix: stats.byPrefix,
                    recentObjects: stats.recentObjects,
                    largestObjects: stats.largestObjects,
                  });
                }
              } catch {
                /* lewati project yang gagal query */
              }
            }),
          );
        } catch (err) {
          if (!firstError) {
            firstError = err instanceof UpstreamError ? err.message : 'Gagal membaca Supabase Storage';
          }
        }
      }),
    );

    return {
      status: {
        source: 'supabase_storage',
        label: 'Supabase Storage',
        available: anySuccess,
        error: anySuccess ? null : firstError,
        bucketCount: buckets.length,
      },
      buckets,
    };
  }

  async function loadCloudflareR2Api(): Promise<{
    status: StorageSourceStatus;
    buckets: StorageBucketDetail[];
  }> {
    const token = config.cloudflareToken.trim();
    if (!token) {
      return {
        status: {
          source: 'cloudflare_r2',
          label: 'Cloudflare R2 API',
          available: false,
          error: 'Token Cloudflare belum diisi',
          bucketCount: 0,
        },
        buckets: [],
      };
    }

    const headers = { authorization: `Bearer ${token}` };
    try {
      let accountId: string | null = null;
      let accountName = 'Cloudflare';

      const accRes = await fetchJson('https://api.cloudflare.com/client/v4/accounts', {
        headers,
        schema: cfAccountsSchema,
      });
      if (accRes.result.length > 0) {
        accountId = accRes.result[0]!.id;
        accountName = accRes.result[0]!.name || accountName;
      } else {
        const zRes = await fetchJson('https://api.cloudflare.com/client/v4/zones?per_page=1', {
          headers,
          schema: cfZonesSchema,
        });
        const acc = zRes.result[0]?.account;
        if (acc?.id) {
          accountId = acc.id;
          accountName = acc.name || accountName;
        }
      }

      if (!accountId) {
        return {
          status: {
            source: 'cloudflare_r2',
            label: 'Cloudflare R2 API',
            available: false,
            error: 'Account ID Cloudflare tidak ditemukan',
            bucketCount: 0,
          },
          buckets: [],
        };
      }

      const listRes = await fetchJson(
        `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/r2/buckets`,
        { headers, schema: cfR2BucketsSchema },
      );

      const buckets: StorageBucketDetail[] = await Promise.all(
        listRes.result.buckets.map(async (b) => {
          let payloadBytes = 0;
          let objectCount = 0;
          try {
            const usageRes = await fetchJson(
              `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId!)}/r2/buckets/${encodeURIComponent(b.name)}/usage`,
              { headers, schema: cfR2UsageSchema },
            );
            payloadBytes = (usageRes.result.payloadSize ?? 0) + (usageRes.result.metadataSize ?? 0);
            objectCount = usageRes.result.objectCount ?? 0;
          } catch {
            /* usage endpoint opsional */
          }

          return {
            id: `cfr2:${accountId}:${b.name}`,
            provider: 'cloudflare_r2' as const,
            name: b.name,
            accountLabel: accountName,
            location: b.location ?? 'auto',
            isPublic: null,
            objectCount,
            totalBytes: payloadBytes,
            quotaBytes: R2_FREE_QUOTA_BYTES,
            percent: Math.round((payloadBytes / R2_FREE_QUOTA_BYTES) * 100),
            createdAt: b.creation_date ?? null,
            lastUploadAt: null,
            dashboardUrl: `https://dash.cloudflare.com/${encodeURIComponent(accountId!)}/r2/default/buckets/${encodeURIComponent(b.name)}`,
            byExtension: [],
            byPrefix: [],
            recentObjects: [],
          };
        }),
      );

      return {
        status: {
          source: 'cloudflare_r2',
          label: 'Cloudflare R2 API',
          available: true,
          error: null,
          bucketCount: buckets.length,
        },
        buckets,
      };
    } catch (err) {
      const msg =
        err instanceof UpstreamError && err.code === 'unauthorized'
          ? 'Token Cloudflare perlu izin Workers R2 Storage: Read (atau tambah bucket via R2 S3 Key)'
          : err instanceof UpstreamError
            ? err.message
            : 'Gagal membaca Cloudflare R2';
      return {
        status: {
          source: 'cloudflare_r2',
          label: 'Cloudflare R2 API',
          available: false,
          error: msg,
          bucketCount: 0,
        },
        buckets: [],
      };
    }
  }

  async function resolveEnvR2Buckets(): Promise<{
    buckets: Array<StoredBucketConfig & { fromEnv: true; createdAt?: string | null }>;
    error: string | null;
  }> {
    const accountId = config.r2AccountId?.trim() ?? '';
    const rawBucket = config.r2Bucket?.trim() ?? '';
    const accessKeyId = config.r2AccessKeyId?.trim() ?? '';
    const secretAccessKey = config.r2SecretAccessKey?.trim() ?? '';
    if (!accountId || !accessKeyId || !secretAccessKey) {
      return { buckets: [], error: null };
    }

    const endpoint = `https://${accountId}.r2.cloudflarestorage.com`;
    const autoAll = !rawBucket || rawBucket === '*' || rawBucket.toLowerCase() === 'all';

    if (autoAll) {
      try {
        const discovered = await listS3({
          endpoint,
          accessKeyId,
          secretAccessKey,
          region: 'auto',
        });
        return {
          buckets: discovered.map((item) => ({
            id: `env-r2:${item.name}`,
            label: 'Cloudflare R2 (.env)',
            kind: 'r2' as const,
            accountId,
            endpoint,
            bucket: item.name,
            region: 'auto',
            accessKeyId,
            secretAccessKey,
            quotaGb: 10,
            fromEnv: true as const,
            createdAt: item.createdAt,
          })),
          error: null,
        };
      } catch (err) {
        return {
          buckets: [],
          error: err instanceof Error ? err.message : 'Gagal auto-discover bucket R2',
        };
      }
    }

    const names = [...new Set(rawBucket.split(',').map((b) => b.trim()).filter(Boolean))];
    return {
      buckets: names.map((bucket) => ({
        id: `env-r2:${bucket}`,
        label: 'Cloudflare R2 (.env)',
        kind: 'r2' as const,
        accountId,
        endpoint,
        bucket,
        region: 'auto',
        accessKeyId,
        secretAccessKey,
        quotaGb: 10,
        fromEnv: true as const,
      })),
      error: null,
    };
  }

  async function loadS3Buckets(): Promise<{
    status: StorageSourceStatus;
    buckets: StorageBucketDetail[];
  }> {
    const [stored, envResolved] = await Promise.all([
      readStoredBuckets(file),
      resolveEnvR2Buckets(),
    ]);
    const storedKeys = new Set(
      stored.map((item) => `${item.endpoint.toLowerCase()}::${item.bucket.toLowerCase()}`),
    );
    const envBuckets = envResolved.buckets.filter(
      (item) => !storedKeys.has(`${item.endpoint.toLowerCase()}::${item.bucket.toLowerCase()}`),
    );
    const allItems: Array<StoredBucketConfig & { fromEnv?: boolean; createdAt?: string | null }> = [
      ...envBuckets,
      ...stored,
    ];

    if (allItems.length === 0) {
      return {
        status: {
          source: 's3_bucket',
          label: 'Bucket R2 / S3',
          available: !envResolved.error,
          error: envResolved.error,
          bucketCount: 0,
        },
        buckets: [],
      };
    }

    const buckets: StorageBucketDetail[] = await Promise.all(
      allItems.map(async (item) => {
        const quotaBytes =
          item.quotaGb !== undefined && item.quotaGb !== null
            ? Math.round(item.quotaGb * 1024 * 1024 * 1024)
            : item.kind === 'r2'
              ? R2_FREE_QUOTA_BYTES
              : null;

        const dashboardUrl =
          item.kind === 'r2' && item.accountId
            ? `https://dash.cloudflare.com/${encodeURIComponent(item.accountId)}/r2/default/buckets/${encodeURIComponent(item.bucket)}`
            : null;

        const bucketId = item.fromEnv ? item.id : `s3:${item.id}`;

        try {
          const inspected = await inspectS3({
            endpoint: item.endpoint,
            bucket: item.bucket,
            accessKeyId: item.accessKeyId,
            secretAccessKey: item.secretAccessKey,
            region: item.region,
          });

          return {
            id: bucketId,
            provider: 's3_bucket' as const,
            name: item.bucket,
            accountLabel: item.label,
            location: item.kind === 'r2' ? 'Cloudflare R2' : item.region,
            isPublic: false,
            objectCount: inspected.objectCount,
            totalBytes: inspected.totalBytes,
            quotaBytes,
            percent:
              quotaBytes && quotaBytes > 0
                ? Math.round((inspected.totalBytes / quotaBytes) * 100)
                : null,
            createdAt: item.createdAt ?? null,
            lastUploadAt: inspected.lastUploadAt,
            truncated: inspected.truncated,
            ...(item.fromEnv ? {} : { customConfigId: item.id }),
            dashboardUrl,
            error: null,
            byExtension: inspected.byExtension,
            byPrefix: inspected.byPrefix,
            recentObjects: inspected.recentObjects,
            largestObjects: inspected.largestObjects,
          };
        } catch (err) {
          return {
            id: bucketId,
            provider: 's3_bucket' as const,
            name: item.bucket,
            accountLabel: item.label,
            location: item.kind === 'r2' ? 'Cloudflare R2' : item.region,
            isPublic: false,
            objectCount: 0,
            totalBytes: 0,
            quotaBytes,
            percent: null,
            createdAt: item.createdAt ?? null,
            lastUploadAt: null,
            ...(item.fromEnv ? {} : { customConfigId: item.id }),
            dashboardUrl,
            error: err instanceof Error ? err.message : 'Gagal membaca bucket S3/R2',
            byExtension: [],
            byPrefix: [],
            recentObjects: [],
            largestObjects: [],
          };
        }
      }),
    );

    return {
      status: {
        source: 's3_bucket',
        label: 'Bucket R2 / S3',
        available: true,
        error: envResolved.error,
        bucketCount: buckets.length,
      },
      buckets,
    };
  }

  return {
    async overview(): Promise<StorageOverview> {
      const [s3Res, cfRes, sbRes] = await Promise.all([
        loadS3Buckets(),
        loadCloudflareR2Api(),
        loadSupabaseStorage(),
      ]);

      const buckets = [...s3Res.buckets, ...cfRes.buckets, ...sbRes.buckets].sort(
        (a, b) => b.totalBytes - a.totalBytes || b.objectCount - a.objectCount || a.name.localeCompare(b.name),
      );
      const totalObjects = buckets.reduce((sum, b) => sum + b.objectCount, 0);
      const totalBytes = buckets.reduce((sum, b) => sum + b.totalBytes, 0);

      return {
        summary: {
          totalBuckets: buckets.length,
          totalObjects,
          totalBytes,
        },
        sources: [s3Res.status, cfRes.status, sbRes.status],
        buckets,
      };
    },
    async addBucket(input: AddBucketInput) {
      const stored = await readStoredBuckets(file);
      const endpoint =
        input.kind === 'r2' && input.accountId?.trim()
          ? `https://${input.accountId.trim()}.r2.cloudflarestorage.com`
          : (input.endpoint ?? '').trim();

      const entry: StoredBucketConfig = {
        id: makeId(input.label || input.bucket),
        label: input.label.trim(),
        kind: input.kind,
        ...(input.accountId?.trim() ? { accountId: input.accountId.trim() } : {}),
        endpoint,
        bucket: input.bucket.trim(),
        region: input.region?.trim() || 'auto',
        accessKeyId: input.accessKeyId.trim(),
        secretAccessKey: input.secretAccessKey.trim(),
        ...(input.quotaGb !== undefined ? { quotaGb: input.quotaGb } : {}),
      };

      stored.push(entry);
      await writeStoredBuckets(file, stored);
      return { id: entry.id, label: entry.label, bucket: entry.bucket };
    },
    async removeBucket(id: string): Promise<boolean> {
      const stored = await readStoredBuckets(file);
      const next = stored.filter((item) => item.id !== id);
      if (next.length === stored.length) return false;
      await writeStoredBuckets(file, next);
      return true;
    },
  };
}
