import { randomBytes } from 'node:crypto';
import { Hono } from 'hono';
import { z } from 'zod';
import type {
  AccountProvider,
  CloudflareInventory,
  CustomPlatformEntry,
  DomainEntry,
  DomainRow,
  GscOverview,
  ManagedAccount,
  MonitorStatus,
  MonitorTarget,
  SeoHealthOverview,
  StorageBucketDetail,
  StorageObjectSample,
  StorageOverview,
  StorageSourceStatus,
  SupabaseProjectRow,
  SystemMetrics,
  TrafficOverview,
  UsageReport,
  VercelProjectRow,
} from '@skydeck/shared';
import { SESSION_COOKIE, signSession, verifySession } from '../../server/src/auth/session.js';
import { createTtlCache, type TtlCache } from '../../server/src/cache.js';
import { fetchJson as defaultFetchJson, UpstreamError, type FetchJson } from '../../server/src/fetcher.js';
import { getCloudflareInventory } from '../../server/src/providers/cloudflare.js';
import { parseRdap } from '../../server/src/providers/domains/rdap.js';
import { createSupabaseDetailService, getSupabaseProjects } from '../../server/src/providers/supabase.js';
import { createTumbuhService, parsePgTimestamp } from '../../server/src/providers/tumbuh.js';
import {
  applyTumbuhCrmUpdate,
  sanitizeTumbuhCrmMap,
  tumbuhCrmUpsertSchema,
} from '../../server/src/providers/tumbuh-crm.js';
import {
  addKeywordToState,
  addLeadToState,
  createKeywordSchema,
  createLeadSchema,
  deleteKeywordFromState,
  deleteLeadFromState,
  sanitizeThreadsLeadsState,
  updateKeywordInState,
  updateKeywordSchema,
  updateLeadInState,
  updateLeadSchema,
  updateSettingsInState,
  updateSettingsSchema,
} from '../../server/src/providers/threads-leads.js';
import {
  getThreadsMe,
  listOwnThreadsPosts,
  listPostReplies,
  publishThreadsPost,
  publishThreadsPostSchema,
  refreshThreadsToken,
  replyThreadsPostSchema,
  replyToOwnThread,
  sanitizeStoredThreadsAuth,
  saveThreadsTokenSchema,
  toThreadsConnectionStatus,
  type StoredThreadsAuth,
} from '../../server/src/providers/threads-api.js';
import { getVercelProjects } from '../../server/src/providers/vercel.js';
import {
  clampTrafficDays,
  recentTrafficDateKeys,
  storedDailyTrafficSchema,
  summarizeTrafficRecords,
  trafficDailyObjectKey,
  type StoredDailyTraffic,
} from '../../server/src/providers/traffic.js';
import { fetchGscOverview } from '../../server/src/providers/gsc.js';
import { checkSeoHealth } from '../../server/src/providers/seo-health.js';
import {
  inspectS3Bucket,
  listS3Buckets,
  signS3GetHeaders,
  summarizeStorageObjects,
} from '../../server/src/storage/s3.js';
import { getSupabaseUsage } from '../../server/src/usage/supabase.js';
import { getVercelUsage } from '../../server/src/usage/vercel.js';
import { verifyEdgePassphrase } from './auth.js';
import {
  buildWorkerEnvEntries,
  getWorkerEnvSpec,
  loadRuntimeConfig,
  maskSecret,
  type RuntimeConfig,
  type WorkerBindings,
} from './config.js';
import { createDohHealthChecker } from './health-doh.js';
import { createR2StateStore, type StateStore } from './state.js';

const OPEN_API_PATHS = new Set(['/api/health', '/api/auth/login', '/api/auth/logout']);
const SAFE_LOGO_PATH = /^logos\/[a-z0-9-]{1,64}\/[a-z0-9._-]{1,64}$/i;
const SAFE_PHOTO_PATH =
  /^(?:tutors\/[a-z0-9._-]{1,64}\/reports\/|[0-9a-f-]{36}\/(?:reports\/)?)[a-z0-9._/-]{1,160}\.(?:webp|png|jpe?g|gif|avif)$/i;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const R2_FREE_QUOTA_BYTES = 10 * 1024 * 1024 * 1024;
const DAY_MS = 24 * 60 * 60 * 1000;
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;

const DEFAULT_USAGE_LIMITS = {
  vercel: {
    bandwidthBytes: 100_000_000_000,
    requests: 1_000_000,
    functionInvocations: 1_000_000,
  },
};

const storedAccountSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  token: z.string().min(1),
  teamId: z.string().optional(),
});

const accountsFileSchema = z.object({
  supabase: z.array(storedAccountSchema).default([]),
  vercel: z.array(storedAccountSchema).default([]),
});

const domainEntrySchema = z.object({
  domain: z.string().trim().min(3).max(253),
  expiresAt: z.string().trim().optional(),
  registrar: z.string().trim().max(120).optional(),
  note: z.string().trim().max(240).optional(),
});

const customPlatformSchema = z.object({
  name: z.string().trim().min(1).max(80),
  url: z.string().trim().max(300).optional(),
  domains: z.array(z.string().trim().min(1)).default([]),
  keywords: z.array(z.string().trim().min(1)).default([]),
  status: z.enum(['active', 'inactive']).default('active'),
  note: z.string().trim().max(240).optional(),
  vercelProjectId: z.string().trim().max(120).optional(),
  supabaseProjectId: z.string().trim().max(120).optional(),
});

const addBucketSchema = z
  .object({
    label: z.string().trim().min(1).max(80),
    kind: z.enum(['r2', 's3']).default('r2'),
    accountId: z.string().trim().max(120).optional(),
    endpoint: z.string().trim().max(300).optional(),
    bucket: z.string().trim().min(1).max(120),
    region: z.string().trim().max(60).optional(),
    accessKeyId: z.string().trim().min(4).max(256),
    secretAccessKey: z.string().trim().min(4).max(512),
    quotaGb: z.coerce.number().positive().nullable().optional(),
  })
  .refine(
    (d) =>
      (d.kind === 'r2' && Boolean(d.accountId?.trim())) ||
      Boolean(d.endpoint?.trim()?.startsWith('http')),
    'Untuk Cloudflare R2 isi Account ID, atau isi Endpoint URL (https://...) untuk S3/MinIO',
  );

interface StoredBucketConfig {
  id: string;
  label: string;
  kind: 'r2' | 's3';
  accountId?: string;
  endpoint: string;
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  quotaGb?: number | null;
}

interface AccountRecord {
  id: string;
  provider: AccountProvider;
  label: string;
  token: string;
  teamId?: string;
  source: 'env' | 'file';
}

function makeId(prefix: string, seed: string): string {
  const slug = seed
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 20);
  const suffix = randomBytes(3).toString('hex');
  return slug ? `${slug}-${suffix}` : `${prefix}-${suffix}`;
}

function readCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) return part.slice(idx + 1).trim();
  }
  return undefined;
}

function makeCookie(value: string, maxAge: number, isHttps: boolean): string {
  const secure = isHttps ? '; Secure' : '';
  return `${SESSION_COOKIE}=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${secure}`;
}

function daysLeft(expiresAt: string | null): number | null {
  if (!expiresAt) return null;
  const target = new Date(expiresAt);
  if (Number.isNaN(target.getTime())) return null;
  return Math.floor((target.getTime() - Date.now()) / DAY_MS);
}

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

export interface WorkerAppDeps {
  cache?: TtlCache;
  state?: StateStore;
  fetchJson?: FetchJson;
  fetchFn?: typeof fetch;
}

export function createWorkerApp(deps: WorkerAppDeps = {}) {
  const cache = deps.cache ?? createTtlCache();
  const fetchJson = deps.fetchJson ?? defaultFetchJson;
  const fetchFn = deps.fetchFn ?? fetch;
  const healthChecker = createDohHealthChecker(fetchFn);
  const attempts = new Map<string, { count: number; resetAt: number }>();
  const startedAt = Date.now();

  let stateCache: StateStore | null = deps.state ?? null;
  function getState(env: WorkerBindings): StateStore {
    if (stateCache) return stateCache;
    if (!env.STATE_BUCKET) {
      throw new Error('STATE_BUCKET R2 binding belum terpasang');
    }
    stateCache = createR2StateStore(env.STATE_BUCKET);
    return stateCache;
  }

  function createAccounts(config: RuntimeConfig, state: StateStore) {
    function envAccounts(provider?: AccountProvider): AccountRecord[] {
      const list: AccountRecord[] = [];
      if ((!provider || provider === 'supabase') && config.supabaseToken.trim()) {
        list.push({
          id: 'env-default',
          provider: 'supabase',
          label: 'Akun Utama',
          token: config.supabaseToken.trim(),
          source: 'env',
        });
      }
      if ((!provider || provider === 'vercel') && config.vercelToken.trim()) {
        list.push({
          id: 'env-default',
          provider: 'vercel',
          label: 'Akun Utama',
          token: config.vercelToken.trim(),
          ...(config.vercelTeamId ? { teamId: config.vercelTeamId } : {}),
          source: 'env',
        });
      }
      return list;
    }

    async function readFile() {
      const raw = await state.getJson<unknown>('state/accounts.json', { supabase: [], vercel: [] });
      const parsed = accountsFileSchema.safeParse(raw);
      return parsed.success ? parsed.data : { supabase: [], vercel: [] };
    }

    async function list(provider?: AccountProvider): Promise<AccountRecord[]> {
      const stored = await readFile();
      const extra: AccountRecord[] = [];
      if (!provider || provider === 'supabase') {
        for (const item of stored.supabase) {
          extra.push({ ...item, provider: 'supabase', source: 'file' });
        }
      }
      if (!provider || provider === 'vercel') {
        for (const item of stored.vercel) {
          extra.push({ ...item, provider: 'vercel', source: 'file' });
        }
      }
      return [...envAccounts(provider), ...extra];
    }

    const toPublic = (r: AccountRecord): ManagedAccount => ({
      id: r.id,
      provider: r.provider,
      label: r.label,
      ...(r.teamId ? { teamId: r.teamId } : {}),
      tokenHint: maskSecret(r.token),
      source: r.source,
    });

    return {
      list,
      async listPublic(provider?: AccountProvider): Promise<ManagedAccount[]> {
        return (await list(provider)).map(toPublic);
      },
      async get(provider: AccountProvider, id: string): Promise<AccountRecord | undefined> {
        return (await list(provider)).find((a) => a.id === id);
      },
      async add(input: {
        provider: AccountProvider;
        label: string;
        token: string;
        teamId?: string;
      }): Promise<ManagedAccount> {
        const stored = await readFile();
        const entry = {
          id: makeId('acc', input.label),
          label: input.label.trim(),
          token: input.token.trim(),
          ...(input.teamId?.trim() ? { teamId: input.teamId.trim() } : {}),
        };
        stored[input.provider].push(entry);
        await state.putJson('state/accounts.json', stored);
        return toPublic({ ...entry, provider: input.provider, source: 'file' });
      },
      async remove(provider: AccountProvider, id: string): Promise<'removed' | 'not_found' | 'readonly'> {
        if (id === 'env-default') return 'readonly';
        const stored = await readFile();
        const before = stored[provider].length;
        stored[provider] = stored[provider].filter((a) => a.id !== id);
        if (stored[provider].length === before) return 'not_found';
        await state.putJson('state/accounts.json', stored);
        return 'removed';
      },
    };
  }

  const app = new Hono<{ Bindings: WorkerBindings }>();

  // Auth guard for /api/*
  app.use('/api/*', async (c, next) => {
    const path = new URL(c.req.url).pathname;
    if (OPEN_API_PATHS.has(path)) return next();

    const state = getState(c.env);
    const config = await loadRuntimeConfig(c.env, state);
    const cookieVal = readCookie(c.req.header('cookie'), SESSION_COOKIE);
    const session = cookieVal && config.authSecret ? verifySession(cookieVal, config.authSecret) : null;
    if (!session) {
      return c.json(
        { ok: false, error: { code: 'unauthorized', message: 'Silakan masuk terlebih dahulu' } },
        401,
      );
    }
    return next();
  });

  app.get('/api/health', (c) => c.json({ ok: true }));

  app.post('/api/auth/login', async (c) => {
    const state = getState(c.env);
    const config = await loadRuntimeConfig(c.env, state);
    const ip = c.req.header('cf-connecting-ip') ?? 'edge';
    const now = Date.now();
    const entry = attempts.get(ip);

    if (entry && entry.resetAt > now && entry.count >= MAX_ATTEMPTS) {
      return c.json(
        {
          ok: false,
          error: {
            code: 'too_many_attempts',
            message: 'Terlalu banyak percobaan. Coba lagi 15 menit lagi.',
          },
        },
        429,
      );
    }

    const body = (await c.req.json().catch(() => ({}))) as {
      passphrase?: unknown;
      username?: unknown;
      password?: unknown;
    };
    const isPassphraseMode = typeof body.passphrase === 'string';
    const username = typeof body.username === 'string' ? body.username : '';
    const secret = isPassphraseMode
      ? (body.passphrase as string).trim()
      : typeof body.password === 'string'
        ? body.password
        : '';

    const usernameMatches = isPassphraseMode ? true : username === config.authUsername;
    const valid =
      usernameMatches &&
      Boolean(config.authPasswordHash) &&
      (await verifyEdgePassphrase(secret, config.authPasswordHash));

    if (!valid) {
      const within = entry !== undefined && entry.resetAt > now;
      attempts.set(ip, {
        count: within ? entry.count + 1 : 1,
        resetAt: within ? entry.resetAt : now + WINDOW_MS,
      });
      return c.json(
        {
          ok: false,
          error: {
            code: 'unauthorized',
            message: isPassphraseMode ? 'Passphrase salah' : 'Username atau password salah',
          },
        },
        401,
      );
    }

    attempts.delete(ip);
    const maxAge = config.authSessionDays * 24 * 60 * 60;
    const exp = Math.floor(now / 1000) + maxAge;
    const token = signSession({ sub: config.authUsername, exp }, config.authSecret);
    const isHttps = new URL(c.req.url).protocol === 'https:';
    c.header('set-cookie', makeCookie(token, maxAge, isHttps));
    return c.json({ ok: true });
  });

  app.post('/api/auth/logout', (c) => {
    const isHttps = new URL(c.req.url).protocol === 'https:';
    c.header('set-cookie', makeCookie('', 0, isHttps));
    return c.json({ ok: true });
  });

  app.get('/api/auth/session', async (c) => {
    const config = await loadRuntimeConfig(c.env, getState(c.env));
    return c.json({ ok: true, data: { username: config.authUsername } });
  });

  async function cachedJson<T>(
    c: { req: { query: (k: string) => string | undefined }; header: (k: string, v: string) => void; json: (b: unknown, s?: number) => Response },
    key: string,
    ttlMs: number,
    load: () => Promise<T>,
  ) {
    c.header('cache-control', 'no-store');
    const force = c.req.query('force') === '1';
    try {
      const res = await cache.run(key, ttlMs, force, load);
      return c.json({ ok: true, data: res.value, fetchedAt: res.fetchedAt });
    } catch (err) {
      if (err instanceof UpstreamError) {
        return c.json({ ok: false, error: { code: err.code, message: err.message } }, 200);
      }
      return c.json(
        {
          ok: false,
          error: { code: 'internal', message: err instanceof Error ? err.message : 'Terjadi kesalahan' },
        },
        200,
      );
    }
  }

  // Vercel
  app.get('/api/vercel', async (c) => {
    const state = getState(c.env);
    const config = await loadRuntimeConfig(c.env, state);
    const accounts = createAccounts(config, state);
    return cachedJson<VercelProjectRow[]>(c, 'vercel', config.cacheTtlMs, async () => {
      const list = await accounts.list('vercel');
      if (list.length === 0) throw new UpstreamError('unconfigured', 'Token Vercel belum diisi');
      const results = await Promise.all(
        list.map(async (acc) => {
          const rows = await getVercelProjects({
            token: acc.token,
            ...(acc.teamId ? { teamId: acc.teamId } : {}),
            fetchJson,
          });
          return rows.map((row) => ({ ...row, accountId: acc.id, accountLabel: acc.label }));
        }),
      );
      return results.flat();
    });
  });

  // Supabase
  app.get('/api/supabase', async (c) => {
    const state = getState(c.env);
    const config = await loadRuntimeConfig(c.env, state);
    const accounts = createAccounts(config, state);
    return cachedJson<SupabaseProjectRow[]>(c, 'supabase', config.cacheTtlMs, async () => {
      const list = await accounts.list('supabase');
      if (list.length === 0) throw new UpstreamError('unconfigured', 'Token Supabase belum diisi');
      const results = await Promise.all(
        list.map(async (acc) => {
          const rows = await getSupabaseProjects({ token: acc.token, fetchJson });
          return rows.map((row) => ({ ...row, accountId: acc.id, accountLabel: acc.label }));
        }),
      );
      return results.flat();
    });
  });

  app.get('/api/supabase/detail/:accountId/:projectId', async (c) => {
    const state = getState(c.env);
    const config = await loadRuntimeConfig(c.env, state);
    const accounts = createAccounts(config, state);
    const detailSvc = createSupabaseDetailService(accounts, { fetchJson });
    const accountId = c.req.param('accountId');
    const projectId = c.req.param('projectId');
    return cachedJson(c, `supabase:detail:${accountId}:${projectId}`, config.cacheTtlMs, () =>
      detailSvc.detail(accountId, projectId),
    );
  });

  // Cloudflare DNS
  app.get('/api/cloudflare', async (c) => {
    const config = await loadRuntimeConfig(c.env, getState(c.env));
    return cachedJson<CloudflareInventory>(c, 'cloudflare', config.cacheTtlMs, () =>
      getCloudflareInventory({ token: config.cloudflareToken, fetchJson }),
    );
  });

  // Domains + RDAP + CRUD + DoH health
  app.get('/api/domains', async (c) => {
    const state = getState(c.env);
    const config = await loadRuntimeConfig(c.env, state);
    return cachedJson<DomainRow[]>(c, 'domains', config.cacheTtlMs, async () => {
      const manual = await state.getJson<DomainEntry[]>('state/domains.json', []);
      let zoneNames: string[] = [];
      if (config.cloudflareToken.trim()) {
        try {
          const cf = await cache.run('cloudflare', config.cacheTtlMs, false, () =>
            getCloudflareInventory({ token: config.cloudflareToken, fetchJson }),
          );
          zoneNames = cf.value.zones.map((z) => z.name);
        } catch {
          /* abaikan bila Cloudflare error */
        }
      }

      const merged = new Map<string, DomainEntry>();
      for (const e of manual) merged.set(e.domain.trim().toLowerCase(), e);
      for (const zn of zoneNames) {
        const k = zn.trim().toLowerCase();
        if (k && !merged.has(k)) merged.set(k, { domain: zn.trim() });
      }

      return Promise.all(
        [...merged.values()].map(async (entry) => {
          if (entry.expiresAt) {
            return {
              domain: entry.domain,
              registrar: entry.registrar ?? null,
              expiresAt: entry.expiresAt,
              daysLeft: daysLeft(entry.expiresAt),
              source: 'manual' as const,
              ...(entry.note ? { note: entry.note } : {}),
            };
          }
          const rdap = await cache.run(
            `domain:${entry.domain.toLowerCase()}`,
            config.domainsCacheTtlMs,
            false,
            async () => {
              try {
                const payload = await fetchJson(
                  `https://rdap.org/domain/${encodeURIComponent(entry.domain)}`,
                  { schema: z.unknown() },
                );
                return parseRdap(payload);
              } catch {
                return { expiresAt: null, registrar: null };
              }
            },
          );
          return {
            domain: entry.domain,
            registrar: entry.registrar ?? rdap.value.registrar,
            expiresAt: rdap.value.expiresAt,
            daysLeft: daysLeft(rdap.value.expiresAt),
            source: 'rdap' as const,
            ...(entry.note ? { note: entry.note } : {}),
          };
        }),
      );
    });
  });

  app.post('/api/domains', async (c) => {
    const state = getState(c.env);
    const parsed = domainEntrySchema.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) {
      return c.json({ ok: false, error: { code: 'bad_request', message: 'Data domain tidak valid' } }, 400);
    }
    const list = await state.getJson<DomainEntry[]>('state/domains.json', []);
    const key = parsed.data.domain.toLowerCase();
    const next = list.filter((d) => d.domain.toLowerCase() !== key);
    const entry: DomainEntry = {
      domain: key,
      ...(parsed.data.expiresAt ? { expiresAt: parsed.data.expiresAt } : {}),
      ...(parsed.data.registrar ? { registrar: parsed.data.registrar } : {}),
      ...(parsed.data.note ? { note: parsed.data.note } : {}),
    };
    next.push(entry);
    await state.putJson('state/domains.json', next);
    cache.delete?.('domains');
    return c.json({ ok: true, data: entry, fetchedAt: new Date().toISOString() }, 201);
  });

  app.put('/api/domains/:domain', async (c) => {
    const state = getState(c.env);
    const orig = c.req.param('domain').trim().toLowerCase();
    const parsed = domainEntrySchema.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) {
      return c.json({ ok: false, error: { code: 'bad_request', message: 'Data domain tidak valid' } }, 400);
    }
    const list = await state.getJson<DomainEntry[]>('state/domains.json', []);
    const key = parsed.data.domain.toLowerCase();
    const next = list.filter((d) => {
      const lower = d.domain.toLowerCase();
      return lower !== orig && lower !== key;
    });
    const entry: DomainEntry = {
      domain: key,
      ...(parsed.data.expiresAt ? { expiresAt: parsed.data.expiresAt } : {}),
      ...(parsed.data.registrar ? { registrar: parsed.data.registrar } : {}),
      ...(parsed.data.note ? { note: parsed.data.note } : {}),
    };
    next.push(entry);
    await state.putJson('state/domains.json', next);
    cache.delete?.('domains');
    return c.json({ ok: true, data: entry, fetchedAt: new Date().toISOString() });
  });

  app.delete('/api/domains/:domain', async (c) => {
    const state = getState(c.env);
    const target = c.req.param('domain').trim().toLowerCase();
    const list = await state.getJson<DomainEntry[]>('state/domains.json', []);
    const next = list.filter((d) => d.domain.toLowerCase() !== target);
    if (next.length === list.length) {
      return c.json({ ok: false, error: { code: 'not_found', message: 'Domain tidak ditemukan' } }, 404);
    }
    await state.putJson('state/domains.json', next);
    cache.delete?.('domains');
    return c.json({ ok: true, data: { deleted: true }, fetchedAt: new Date().toISOString() });
  });

  app.post('/api/domains/health', async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { hosts?: unknown; force?: unknown };
    const hosts = Array.isArray(body.hosts) ? body.hosts.filter((h): h is string => typeof h === 'string') : [];
    const results = await healthChecker.checkMany(hosts, body.force === true);
    return c.json({ ok: true, data: results, fetchedAt: new Date().toISOString() });
  });

  // Usage / Kuota
  app.get('/api/usage', async (c) => {
    const state = getState(c.env);
    const config = await loadRuntimeConfig(c.env, state);
    const accounts = createAccounts(config, state);
    return cachedJson<UsageReport>(c, 'usage', config.usageCacheTtlMs, async () => {
      const [vercelList, supabaseList] = await Promise.all([
        accounts.list('vercel'),
        accounts.list('supabase'),
      ]);
      const vercelProviders = await Promise.all(
        vercelList.map(async (acc) => {
          const u = await getVercelUsage({
            token: acc.token,
            ...(acc.teamId ? { teamId: acc.teamId } : {}),
            limits: DEFAULT_USAGE_LIMITS,
            fetchJson,
          });
          return { ...u, accountId: acc.id, accountLabel: acc.label };
        }),
      );
      const supabaseProviders = await Promise.all(
        supabaseList.map(async (acc) => {
          const u = await getSupabaseUsage({ token: acc.token, fetchJson });
          return { ...u, accountId: acc.id, accountLabel: acc.label };
        }),
      );
      return { providers: [...vercelProviders, ...supabaseProviders] };
    });
  });

  // Tumbuh
  app.get('/api/platforms/tumbuh', async (c) => {
    const config = await loadRuntimeConfig(c.env, getState(c.env));
    const svc = createTumbuhService(config, { fetchJson });
    return cachedJson(c, 'platform:tumbuh', config.tumbuhCacheTtlMs, () => svc.overview());
  });

  app.get('/api/platforms/tumbuh/users/:userId', async (c) => {
    const userId = c.req.param('userId').trim();
    if (!UUID_REGEX.test(userId)) {
      return c.json({ ok: false, error: { code: 'bad_request', message: 'ID user tidak valid' } }, 400);
    }
    const config = await loadRuntimeConfig(c.env, getState(c.env));
    const svc = createTumbuhService(config, { fetchJson });
    return cachedJson(c, `platform:tumbuh:user:${userId}`, config.tumbuhCacheTtlMs, () =>
      svc.userDetail!(userId),
    );
  });

  app.get('/api/platforms/tumbuh/crm', async (c) => {
    c.header('cache-control', 'no-store');
    const state = getState(c.env);
    const raw = await state.getJson<unknown>('state/tumbuh-crm.json', {});
    return c.json({
      ok: true,
      data: sanitizeTumbuhCrmMap(raw),
      fetchedAt: new Date().toISOString(),
    });
  });

  app.put('/api/platforms/tumbuh/crm/:userId', async (c) => {
    c.header('cache-control', 'no-store');
    const userId = c.req.param('userId').trim();
    if (!UUID_REGEX.test(userId)) {
      return c.json({ ok: false, error: { code: 'bad_request', message: 'ID user tidak valid' } }, 400);
    }
    const parsed = tumbuhCrmUpsertSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) {
      return c.json(
        {
          ok: false,
          error: {
            code: 'bad_request',
            message: parsed.error.issues[0]?.message ?? 'Data CRM tidak valid',
          },
        },
        400,
      );
    }
    const state = getState(c.env);
    const current = sanitizeTumbuhCrmMap(await state.getJson<unknown>('state/tumbuh-crm.json', {}));
    const { next, record } = applyTumbuhCrmUpdate(current, userId, parsed.data);
    await state.putJson('state/tumbuh-crm.json', next);
    return c.json({
      ok: true,
      data: record ?? { deleted: true, userId },
      fetchedAt: new Date().toISOString(),
    });
  });

  // Tumbuh Threads Leads Radar & Dev Mode API (0 Meta App Review)
  app.get('/api/leads', async (c) => {
    c.header('cache-control', 'no-store');
    const state = getState(c.env);
    const raw = await state.getJson<unknown>('state/threads-leads.json', null);
    return c.json({
      ok: true,
      data: sanitizeThreadsLeadsState(raw),
      fetchedAt: new Date().toISOString(),
    });
  });

  app.post('/api/leads', async (c) => {
    c.header('cache-control', 'no-store');
    const parsed = createLeadSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) {
      return c.json(
        {
          ok: false,
          error: {
            code: 'bad_request',
            message: parsed.error.issues[0]?.message ?? 'Data lead tidak valid',
          },
        },
        400,
      );
    }
    const state = getState(c.env);
    const current = sanitizeThreadsLeadsState(
      await state.getJson<unknown>('state/threads-leads.json', null),
    );
    try {
      const { next, lead } = addLeadToState(current, parsed.data);
      await state.putJson('state/threads-leads.json', next);
      return c.json({ ok: true, data: lead, fetchedAt: new Date().toISOString() });
    } catch (err) {
      return c.json(
        {
          ok: false,
          error: {
            code: 'bad_request',
            message: err instanceof Error ? err.message : 'Format link/username tidak valid',
          },
        },
        400,
      );
    }
  });

  app.patch('/api/leads/:id', async (c) => {
    c.header('cache-control', 'no-store');
    const id = c.req.param('id').trim();
    const parsed = updateLeadSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) {
      return c.json(
        {
          ok: false,
          error: {
            code: 'bad_request',
            message: parsed.error.issues[0]?.message ?? 'Perubahan lead tidak valid',
          },
        },
        400,
      );
    }
    const state = getState(c.env);
    const current = sanitizeThreadsLeadsState(
      await state.getJson<unknown>('state/threads-leads.json', null),
    );
    const { next, lead } = updateLeadInState(current, id, parsed.data);
    if (!lead) {
      return c.json({ ok: false, error: { code: 'not_found', message: 'Lead tidak ditemukan' } }, 404);
    }
    await state.putJson('state/threads-leads.json', next);
    return c.json({ ok: true, data: lead, fetchedAt: new Date().toISOString() });
  });

  app.delete('/api/leads/:id', async (c) => {
    c.header('cache-control', 'no-store');
    const id = c.req.param('id').trim();
    const state = getState(c.env);
    const current = sanitizeThreadsLeadsState(
      await state.getJson<unknown>('state/threads-leads.json', null),
    );
    const { next, deleted } = deleteLeadFromState(current, id);
    if (!deleted) {
      return c.json({ ok: false, error: { code: 'not_found', message: 'Lead tidak ditemukan' } }, 404);
    }
    await state.putJson('state/threads-leads.json', next);
    return c.json({ ok: true, data: { deleted: true }, fetchedAt: new Date().toISOString() });
  });

  app.post('/api/leads/keywords', async (c) => {
    c.header('cache-control', 'no-store');
    const parsed = createKeywordSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) {
      return c.json(
        {
          ok: false,
          error: {
            code: 'bad_request',
            message: parsed.error.issues[0]?.message ?? 'Keyword tidak valid',
          },
        },
        400,
      );
    }
    const state = getState(c.env);
    const current = sanitizeThreadsLeadsState(
      await state.getJson<unknown>('state/threads-leads.json', null),
    );
    const { next, keyword } = addKeywordToState(current, parsed.data);
    await state.putJson('state/threads-leads.json', next);
    return c.json({ ok: true, data: keyword, fetchedAt: new Date().toISOString() });
  });

  app.patch('/api/leads/keywords/:id', async (c) => {
    c.header('cache-control', 'no-store');
    const id = c.req.param('id').trim();
    const parsed = updateKeywordSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) {
      return c.json(
        {
          ok: false,
          error: {
            code: 'bad_request',
            message: parsed.error.issues[0]?.message ?? 'Update keyword tidak valid',
          },
        },
        400,
      );
    }
    const state = getState(c.env);
    const current = sanitizeThreadsLeadsState(
      await state.getJson<unknown>('state/threads-leads.json', null),
    );
    const { next, keyword } = updateKeywordInState(current, id, parsed.data);
    if (!keyword) {
      return c.json({ ok: false, error: { code: 'not_found', message: 'Keyword tidak ditemukan' } }, 404);
    }
    await state.putJson('state/threads-leads.json', next);
    return c.json({ ok: true, data: keyword, fetchedAt: new Date().toISOString() });
  });

  app.delete('/api/leads/keywords/:id', async (c) => {
    c.header('cache-control', 'no-store');
    const id = c.req.param('id').trim();
    const state = getState(c.env);
    const current = sanitizeThreadsLeadsState(
      await state.getJson<unknown>('state/threads-leads.json', null),
    );
    const { next, deleted } = deleteKeywordFromState(current, id);
    if (!deleted) {
      return c.json({ ok: false, error: { code: 'not_found', message: 'Keyword tidak ditemukan' } }, 404);
    }
    await state.putJson('state/threads-leads.json', next);
    return c.json({ ok: true, data: { deleted: true }, fetchedAt: new Date().toISOString() });
  });

  app.put('/api/leads/settings', async (c) => {
    c.header('cache-control', 'no-store');
    const parsed = updateSettingsSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) {
      return c.json(
        {
          ok: false,
          error: {
            code: 'bad_request',
            message: parsed.error.issues[0]?.message ?? 'Pengaturan leads tidak valid',
          },
        },
        400,
      );
    }
    const state = getState(c.env);
    const current = sanitizeThreadsLeadsState(
      await state.getJson<unknown>('state/threads-leads.json', null),
    );
    const next = updateSettingsInState(current, parsed.data);
    await state.putJson('state/threads-leads.json', next);
    return c.json({ ok: true, data: next, fetchedAt: new Date().toISOString() });
  });

  app.get('/api/leads/threads/status', async (c) => {
    c.header('cache-control', 'no-store');
    const state = getState(c.env);
    const auth = sanitizeStoredThreadsAuth(
      await state.getJson<unknown>('state/threads-auth.json', null),
    );
    return c.json({
      ok: true,
      data: toThreadsConnectionStatus(auth),
      fetchedAt: new Date().toISOString(),
    });
  });

  app.put('/api/leads/threads/token', async (c) => {
    c.header('cache-control', 'no-store');
    const parsed = saveThreadsTokenSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) {
      return c.json(
        {
          ok: false,
          error: {
            code: 'bad_request',
            message: parsed.error.issues[0]?.message ?? 'Token Threads tidak valid',
          },
        },
        400,
      );
    }
    try {
      const me = await getThreadsMe(parsed.data.accessToken, fetchFn);
      const stored: StoredThreadsAuth = {
        accessToken: parsed.data.accessToken,
        userId: me.id,
        username: me.username,
        ...(me.name ? { name: me.name } : {}),
        ...(me.profilePictureUrl ? { profilePictureUrl: me.profilePictureUrl } : {}),
        connectedAt: new Date().toISOString(),
      };
      await getState(c.env).putJson('state/threads-auth.json', stored);
      return c.json({
        ok: true,
        data: toThreadsConnectionStatus(stored),
        fetchedAt: new Date().toISOString(),
      });
    } catch (err) {
      return c.json(
        {
          ok: false,
          error: {
            code: 'threads_auth_failed',
            message: err instanceof Error ? err.message : 'Token Threads ditolak oleh Meta.',
          },
        },
        400,
      );
    }
  });

  app.delete('/api/leads/threads/token', async (c) => {
    c.header('cache-control', 'no-store');
    await getState(c.env).putJson('state/threads-auth.json', null);
    return c.json({ ok: true, data: { connected: false }, fetchedAt: new Date().toISOString() });
  });

  app.post('/api/leads/threads/refresh', async (c) => {
    c.header('cache-control', 'no-store');
    const state = getState(c.env);
    const auth = sanitizeStoredThreadsAuth(
      await state.getJson<unknown>('state/threads-auth.json', null),
    );
    if (!auth) {
      return c.json(
        { ok: false, error: { code: 'not_connected', message: 'Akun Threads belum dihubungkan.' } },
        400,
      );
    }
    try {
      const refreshed = await refreshThreadsToken(auth.accessToken, fetchFn);
      const next: StoredThreadsAuth = {
        ...auth,
        accessToken: refreshed.accessToken,
        ...(refreshed.expiresAt ? { expiresAt: refreshed.expiresAt } : {}),
      };
      await state.putJson('state/threads-auth.json', next);
      return c.json({
        ok: true,
        data: toThreadsConnectionStatus(next),
        fetchedAt: new Date().toISOString(),
      });
    } catch (err) {
      return c.json(
        {
          ok: false,
          error: {
            code: 'threads_refresh_failed',
            message: err instanceof Error ? err.message : 'Gagal memperpanjang token Threads.',
          },
        },
        502,
      );
    }
  });

  app.get('/api/leads/threads/posts', async (c) => {
    c.header('cache-control', 'no-store');
    const auth = sanitizeStoredThreadsAuth(
      await getState(c.env).getJson<unknown>('state/threads-auth.json', null),
    );
    if (!auth) {
      return c.json(
        { ok: false, error: { code: 'not_connected', message: 'Hubungkan token Threads dulu.' } },
        400,
      );
    }
    try {
      const posts = await listOwnThreadsPosts(auth.accessToken, 20, fetchFn);
      return c.json({ ok: true, data: posts, fetchedAt: new Date().toISOString() });
    } catch (err) {
      return c.json(
        {
          ok: false,
          error: {
            code: 'threads_upstream',
            message: err instanceof Error ? err.message : 'Gagal memuat postingan Threads.',
          },
        },
        502,
      );
    }
  });

  app.get('/api/leads/threads/posts/:postId/replies', async (c) => {
    c.header('cache-control', 'no-store');
    const auth = sanitizeStoredThreadsAuth(
      await getState(c.env).getJson<unknown>('state/threads-auth.json', null),
    );
    if (!auth) {
      return c.json(
        { ok: false, error: { code: 'not_connected', message: 'Hubungkan token Threads dulu.' } },
        400,
      );
    }
    try {
      const replies = await listPostReplies(auth.accessToken, c.req.param('postId'), fetchFn);
      return c.json({ ok: true, data: replies, fetchedAt: new Date().toISOString() });
    } catch (err) {
      return c.json(
        {
          ok: false,
          error: {
            code: 'threads_upstream',
            message: err instanceof Error ? err.message : 'Gagal memuat komentar Threads.',
          },
        },
        502,
      );
    }
  });

  app.post('/api/leads/threads/publish', async (c) => {
    c.header('cache-control', 'no-store');
    const auth = sanitizeStoredThreadsAuth(
      await getState(c.env).getJson<unknown>('state/threads-auth.json', null),
    );
    if (!auth) {
      return c.json(
        { ok: false, error: { code: 'not_connected', message: 'Hubungkan token Threads dulu.' } },
        400,
      );
    }
    const parsed = publishThreadsPostSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) {
      return c.json(
        {
          ok: false,
          error: {
            code: 'bad_request',
            message: parsed.error.issues[0]?.message ?? 'Teks postingan tidak valid',
          },
        },
        400,
      );
    }
    try {
      const published = await publishThreadsPost(auth.accessToken, auth.userId, parsed.data.text, fetchFn);
      return c.json({ ok: true, data: published, fetchedAt: new Date().toISOString() });
    } catch (err) {
      return c.json(
        {
          ok: false,
          error: {
            code: 'threads_publish_failed',
            message: err instanceof Error ? err.message : 'Gagal mempublikasikan post Threads.',
          },
        },
        502,
      );
    }
  });

  app.post('/api/leads/threads/reply', async (c) => {
    c.header('cache-control', 'no-store');
    const auth = sanitizeStoredThreadsAuth(
      await getState(c.env).getJson<unknown>('state/threads-auth.json', null),
    );
    if (!auth) {
      return c.json(
        { ok: false, error: { code: 'not_connected', message: 'Hubungkan token Threads dulu.' } },
        400,
      );
    }
    const parsed = replyThreadsPostSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) {
      return c.json(
        {
          ok: false,
          error: {
            code: 'bad_request',
            message: parsed.error.issues[0]?.message ?? 'Balasan tidak valid',
          },
        },
        400,
      );
    }
    try {
      const published = await replyToOwnThread(
        auth.accessToken,
        auth.userId,
        parsed.data.replyToId,
        parsed.data.text,
        fetchFn,
      );
      return c.json({ ok: true, data: published, fetchedAt: new Date().toISOString() });
    } catch (err) {
      return c.json(
        {
          ok: false,
          error: {
            code: 'threads_reply_failed',
            message: err instanceof Error ? err.message : 'Gagal mengirim balasan Threads.',
          },
        },
        502,
      );
    }
  });

  app.get('/api/platforms/tumbuh/logo', async (c) => {
    const rawPath = (c.req.query('path') ?? '').trim();
    if (!SAFE_LOGO_PATH.test(rawPath) || rawPath.includes('..')) {
      return c.json({ ok: false, error: { code: 'bad_request', message: 'Path logo tidak valid' } }, 400);
    }
    const config = await loadRuntimeConfig(c.env, getState(c.env));
    const accountId = config.r2AccountId?.trim() ?? '';
    const accessKeyId = config.r2AccessKeyId?.trim() ?? '';
    const secretAccessKey = config.r2SecretAccessKey?.trim() ?? '';
    if (!accountId || !accessKeyId || !secretAccessKey) {
      return c.json({ ok: false, error: { code: 'not_found', message: 'R2 belum dikonfigurasi' } }, 404);
    }

    const url = new URL(`https://${accountId}.r2.cloudflarestorage.com/tumbuh/${rawPath}`);
    const headers = signS3GetHeaders({ url, accessKeyId, secretAccessKey, region: 'auto' });
    const upstream = await fetchFn(url.toString(), { headers, signal: AbortSignal.timeout(8_000) });
    if (!upstream.ok) {
      return c.json({ ok: false, error: { code: 'not_found', message: 'Logo tidak ditemukan' } }, 404);
    }
    return new Response(upstream.body, {
      status: 200,
      headers: {
        'content-type': upstream.headers.get('content-type') || 'image/webp',
        'cache-control': 'private, max-age=2592000, immutable',
      },
    });
  });

  app.get('/api/platforms/tumbuh/photo', async (c) => {
    const rawPath = (c.req.query('path') ?? '').trim();
    if (!SAFE_PHOTO_PATH.test(rawPath) || rawPath.includes('..')) {
      return c.json({ ok: false, error: { code: 'bad_request', message: 'Path foto tidak valid' } }, 400);
    }
    const config = await loadRuntimeConfig(c.env, getState(c.env));
    const accountId = config.r2AccountId?.trim() ?? '';
    const accessKeyId = config.r2AccessKeyId?.trim() ?? '';
    const secretAccessKey = config.r2SecretAccessKey?.trim() ?? '';
    if (!accountId || !accessKeyId || !secretAccessKey) {
      return c.json({ ok: false, error: { code: 'not_found', message: 'R2 belum dikonfigurasi' } }, 404);
    }

    const url = new URL(`https://${accountId}.r2.cloudflarestorage.com/tumbuh/${rawPath}`);
    const headers = signS3GetHeaders({ url, accessKeyId, secretAccessKey, region: 'auto' });
    const upstream = await fetchFn(url.toString(), { headers, signal: AbortSignal.timeout(10_000) });
    if (!upstream.ok) {
      return c.json({ ok: false, error: { code: 'not_found', message: 'Foto tidak ditemukan' } }, 404);
    }
    return new Response(upstream.body, {
      status: 200,
      headers: {
        'content-type': upstream.headers.get('content-type') || 'image/webp',
        'cache-control': 'private, max-age=2592000, immutable',
      },
    });
  });

  // Custom Platforms CRUD
  app.get('/api/platforms/custom', async (c) => {
    const state = getState(c.env);
    const items = await state.getJson<CustomPlatformEntry[]>('state/platforms.json', []);
    return c.json({ ok: true, data: items, fetchedAt: new Date().toISOString() });
  });

  app.post('/api/platforms/custom', async (c) => {
    const state = getState(c.env);
    const parsed = customPlatformSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) {
      return c.json({ ok: false, error: { code: 'bad_request', message: 'Data platform tidak valid' } }, 400);
    }
    const items = await state.getJson<CustomPlatformEntry[]>('state/platforms.json', []);
    const created: CustomPlatformEntry = {
      id: makeId('plt', parsed.data.name),
      name: parsed.data.name,
      ...(parsed.data.url ? { url: parsed.data.url } : {}),
      domains: parsed.data.domains,
      keywords: parsed.data.keywords,
      status: parsed.data.status,
      ...(parsed.data.note ? { note: parsed.data.note } : {}),
      ...(parsed.data.vercelProjectId ? { vercelProjectId: parsed.data.vercelProjectId } : {}),
      ...(parsed.data.supabaseProjectId ? { supabaseProjectId: parsed.data.supabaseProjectId } : {}),
    };
    items.push(created);
    await state.putJson('state/platforms.json', items);
    return c.json({ ok: true, data: created, fetchedAt: new Date().toISOString() }, 201);
  });

  app.put('/api/platforms/custom/:id', async (c) => {
    const state = getState(c.env);
    const id = c.req.param('id').trim();
    const parsed = customPlatformSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) {
      return c.json({ ok: false, error: { code: 'bad_request', message: 'Data platform tidak valid' } }, 400);
    }
    const items = await state.getJson<CustomPlatformEntry[]>('state/platforms.json', []);
    const idx = items.findIndex((i) => i.id === id);
    if (idx === -1) {
      return c.json({ ok: false, error: { code: 'not_found', message: 'Platform tidak ditemukan' } }, 404);
    }
    const updated: CustomPlatformEntry = {
      id,
      name: parsed.data.name,
      ...(parsed.data.url ? { url: parsed.data.url } : {}),
      domains: parsed.data.domains,
      keywords: parsed.data.keywords,
      status: parsed.data.status,
      ...(parsed.data.note ? { note: parsed.data.note } : {}),
      ...(parsed.data.vercelProjectId ? { vercelProjectId: parsed.data.vercelProjectId } : {}),
      ...(parsed.data.supabaseProjectId ? { supabaseProjectId: parsed.data.supabaseProjectId } : {}),
    };
    items[idx] = updated;
    await state.putJson('state/platforms.json', items);
    return c.json({ ok: true, data: updated, fetchedAt: new Date().toISOString() });
  });

  app.delete('/api/platforms/custom/:id', async (c) => {
    const state = getState(c.env);
    const id = c.req.param('id').trim();
    const items = await state.getJson<CustomPlatformEntry[]>('state/platforms.json', []);
    const next = items.filter((i) => i.id !== id);
    if (next.length === items.length) {
      return c.json({ ok: false, error: { code: 'not_found', message: 'Platform tidak ditemukan' } }, 404);
    }
    await state.putJson('state/platforms.json', next);
    return c.json({ ok: true, data: { deleted: true }, fetchedAt: new Date().toISOString() });
  });

  // Object Storage
  app.get('/api/storage', async (c) => {
    const state = getState(c.env);
    const config = await loadRuntimeConfig(c.env, state);
    const accounts = createAccounts(config, state);
    return cachedJson<StorageOverview>(c, 'storage', 10 * 60_000, async () => {
      const stored = await state.getJson<StoredBucketConfig[]>('state/storage.json', []);
      const storedKeys = new Set(
        stored.map((i) => `${i.endpoint.toLowerCase()}::${i.bucket.toLowerCase()}`),
      );

      let envBuckets: Array<StoredBucketConfig & { fromEnv: true; createdAt?: string | null }> = [];
      let envErr: string | null = null;
      const r2AccountId = config.r2AccountId?.trim() ?? '';
      const r2Key = config.r2AccessKeyId?.trim() ?? '';
      const r2Sec = config.r2SecretAccessKey?.trim() ?? '';
      const r2Raw = config.r2Bucket?.trim() ?? '';

      if (r2AccountId && r2Key && r2Sec) {
        const endpoint = `https://${r2AccountId}.r2.cloudflarestorage.com`;
        const autoAll = !r2Raw || r2Raw === '*' || r2Raw.toLowerCase() === 'all';
        if (autoAll) {
          try {
            const discovered = await listS3Buckets({
              endpoint,
              accessKeyId: r2Key,
              secretAccessKey: r2Sec,
              region: 'auto',
              fetchFn,
            });
            envBuckets = discovered
              .filter((d) => !storedKeys.has(`${endpoint.toLowerCase()}::${d.name.toLowerCase()}`))
              .map((d) => ({
                id: `env-r2:${d.name}`,
                label: 'Cloudflare R2',
                kind: 'r2',
                accountId: r2AccountId,
                endpoint,
                bucket: d.name,
                region: 'auto',
                accessKeyId: r2Key,
                secretAccessKey: r2Sec,
                quotaGb: 10,
                fromEnv: true,
                createdAt: d.createdAt,
              }));
          } catch (err) {
            envErr = err instanceof Error ? err.message : 'Gagal auto-discover bucket R2';
          }
        } else {
          envBuckets = [...new Set(r2Raw.split(',').map((b) => b.trim()).filter(Boolean))]
            .filter((name) => !storedKeys.has(`${endpoint.toLowerCase()}::${name.toLowerCase()}`))
            .map((name) => ({
              id: `env-r2:${name}`,
              label: 'Cloudflare R2',
              kind: 'r2',
              accountId: r2AccountId,
              endpoint,
              bucket: name,
              region: 'auto',
              accessKeyId: r2Key,
              secretAccessKey: r2Sec,
              quotaGb: 10,
              fromEnv: true,
            }));
        }
      }

      const allS3: Array<StoredBucketConfig & { fromEnv?: boolean; createdAt?: string | null }> = [
        ...envBuckets,
        ...stored,
      ];

      const [s3Buckets, sbRes] = await Promise.all([
        Promise.all(
          allS3.map(async (item): Promise<StorageBucketDetail> => {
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
            const id = item.fromEnv ? item.id : `s3:${item.id}`;

            try {
              const inspected = await inspectS3Bucket({
                endpoint: item.endpoint,
                bucket: item.bucket,
                accessKeyId: item.accessKeyId,
                secretAccessKey: item.secretAccessKey,
                region: item.region,
                fetchFn,
              });
              return {
                id,
                provider: 's3_bucket',
                name: item.bucket,
                accountLabel: item.label,
                location: item.kind === 'r2' ? 'Cloudflare R2' : item.region,
                isPublic: false,
                objectCount: inspected.objectCount,
                totalBytes: inspected.totalBytes,
                quotaBytes,
                percent: quotaBytes ? Math.round((inspected.totalBytes / quotaBytes) * 100) : null,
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
                id,
                provider: 's3_bucket',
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
        ),
        (async () => {
          const supaAccounts = await accounts.list('supabase');
          const buckets: StorageBucketDetail[] = [];
          let anyOk = false;
          let firstErr: string | null = null;
          await Promise.all(
            supaAccounts.map(async (acc) => {
              const headers = { authorization: `Bearer ${acc.token}` };
              try {
                const projs = await fetchJson('https://api.supabase.com/v1/projects', {
                  headers,
                  schema: supabaseProjectsSchema,
                });
                anyOk = true;
                await Promise.all(
                  projs
                    .filter((p) => p.status === 'ACTIVE_HEALTHY')
                    .map(async (proj) => {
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
                            accountLabel: acc.label,
                            location: proj.region ?? null,
                            isPublic: Boolean(row.public),
                            objectCount: stats.objectCount,
                            totalBytes: stats.totalBytes,
                            quotaBytes: 1024 * 1024 * 1024,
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
                        /* abaikan project error */
                      }
                    }),
                );
              } catch (err) {
                if (!firstErr) firstErr = err instanceof UpstreamError ? err.message : 'Gagal membaca Supabase Storage';
              }
            }),
          );
          const status: StorageSourceStatus = {
            source: 'supabase_storage',
            label: 'Supabase Storage',
            available: anyOk,
            error: anyOk ? null : firstErr ?? 'Token Supabase belum diisi',
            bucketCount: buckets.length,
          };
          return { status, buckets };
        })(),
      ]);

      const s3Status: StorageSourceStatus = {
        source: 's3_bucket',
        label: 'Cloudflare R2 / S3',
        available: !envErr,
        error: envErr,
        bucketCount: s3Buckets.length,
      };

      const buckets = [...s3Buckets, ...sbRes.buckets].sort(
        (a, b) => b.totalBytes - a.totalBytes || b.objectCount - a.objectCount || a.name.localeCompare(b.name),
      );
      return {
        summary: {
          totalBuckets: buckets.length,
          totalObjects: buckets.reduce((s, b) => s + b.objectCount, 0),
          totalBytes: buckets.reduce((s, b) => s + b.totalBytes, 0),
        },
        sources: [s3Status, sbRes.status],
        buckets,
      };
    });
  });

  app.post('/api/storage/buckets', async (c) => {
    const state = getState(c.env);
    const parsed = addBucketSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) {
      return c.json(
        { ok: false, error: { code: 'bad_request', message: parsed.error.issues[0]?.message ?? 'Data bucket tidak valid' } },
        400,
      );
    }
    const stored = await state.getJson<StoredBucketConfig[]>('state/storage.json', []);
    const endpoint =
      parsed.data.kind === 'r2' && parsed.data.accountId?.trim()
        ? `https://${parsed.data.accountId.trim()}.r2.cloudflarestorage.com`
        : (parsed.data.endpoint ?? '').trim();
    const entry: StoredBucketConfig = {
      id: makeId('bkt', parsed.data.label || parsed.data.bucket),
      label: parsed.data.label,
      kind: parsed.data.kind,
      ...(parsed.data.accountId ? { accountId: parsed.data.accountId } : {}),
      endpoint,
      bucket: parsed.data.bucket,
      region: parsed.data.region || 'auto',
      accessKeyId: parsed.data.accessKeyId,
      secretAccessKey: parsed.data.secretAccessKey,
      ...(parsed.data.quotaGb !== undefined ? { quotaGb: parsed.data.quotaGb } : {}),
    };
    stored.push(entry);
    await state.putJson('state/storage.json', stored);
    cache.delete?.('storage');
    return c.json(
      { ok: true, data: { id: entry.id, label: entry.label, bucket: entry.bucket }, fetchedAt: new Date().toISOString() },
      201,
    );
  });

  app.delete('/api/storage/buckets/:id', async (c) => {
    const state = getState(c.env);
    const id = c.req.param('id').trim();
    const stored = await state.getJson<StoredBucketConfig[]>('state/storage.json', []);
    const next = stored.filter((b) => b.id !== id);
    if (next.length === stored.length) {
      return c.json({ ok: false, error: { code: 'not_found', message: 'Bucket tidak ditemukan' } }, 404);
    }
    await state.putJson('state/storage.json', next);
    cache.delete?.('storage');
    return c.json({ ok: true, data: { deleted: true }, fetchedAt: new Date().toISOString() });
  });

  // Monitors (URL Uptime)
  app.get('/api/monitors', async (c) => {
    const state = getState(c.env);
    const config = await loadRuntimeConfig(c.env, state);
    return cachedJson<MonitorStatus[]>(c, 'monitors', config.cacheTtlMs, async () => {
      const targets = await state.getJson<MonitorTarget[]>('state/monitors.json', []);
      return Promise.all(
        targets.map(async (target) => {
          const start = Date.now();
          const checkedAt = new Date().toISOString();
          try {
            const res = await fetchFn(target.url, {
              method: 'GET',
              redirect: 'follow',
              signal: AbortSignal.timeout(8_000),
            });
            return {
              ...target,
              ok: res.status >= 200 && res.status < 400,
              statusCode: res.status,
              latencyMs: Date.now() - start,
              error: res.status >= 400 ? `HTTP ${res.status}` : null,
              checkedAt,
            };
          } catch (err) {
            return {
              ...target,
              ok: false,
              statusCode: null,
              latencyMs: Date.now() - start,
              error: err instanceof Error ? err.message : 'Timeout',
              checkedAt,
            };
          }
        }),
      );
    });
  });

  app.post('/api/monitors', async (c) => {
    const state = getState(c.env);
    const body = (await c.req.json().catch(() => ({}))) as { name?: unknown; url?: unknown };
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const url = typeof body.url === 'string' ? body.url.trim() : '';
    if (!name || !url.startsWith('http')) {
      return c.json({ ok: false, error: { code: 'bad_request', message: 'Nama dan URL valid wajib diisi' } }, 400);
    }
    const targets = await state.getJson<MonitorTarget[]>('state/monitors.json', []);
    const created: MonitorTarget = { id: makeId('mon', name), name, url };
    targets.push(created);
    await state.putJson('state/monitors.json', targets);
    cache.delete?.('monitors');
    return c.json({ ok: true, data: created, fetchedAt: new Date().toISOString() }, 201);
  });

  app.delete('/api/monitors/:id', async (c) => {
    const state = getState(c.env);
    const id = c.req.param('id').trim();
    const targets = await state.getJson<MonitorTarget[]>('state/monitors.json', []);
    const next = targets.filter((t) => t.id !== id);
    if (next.length === targets.length) {
      return c.json({ ok: false, error: { code: 'not_found', message: 'Monitor tidak ditemukan' } }, 404);
    }
    await state.putJson('state/monitors.json', next);
    cache.delete?.('monitors');
    return c.json({ ok: true, data: { deleted: true }, fetchedAt: new Date().toISOString() });
  });

  // Accounts CRUD
  app.get('/api/accounts', async (c) => {
    const state = getState(c.env);
    const config = await loadRuntimeConfig(c.env, state);
    const accounts = createAccounts(config, state);
    return c.json({ ok: true, data: await accounts.listPublic(), fetchedAt: new Date().toISOString() });
  });

  app.post('/api/accounts', async (c) => {
    const state = getState(c.env);
    const config = await loadRuntimeConfig(c.env, state);
    const accounts = createAccounts(config, state);
    const body = (await c.req.json().catch(() => ({}))) as {
      provider?: unknown;
      label?: unknown;
      token?: unknown;
      teamId?: unknown;
    };
    const provider = body.provider === 'supabase' || body.provider === 'vercel' ? body.provider : null;
    const label = typeof body.label === 'string' ? body.label.trim() : '';
    const token = typeof body.token === 'string' ? body.token.trim() : '';
    const teamId = typeof body.teamId === 'string' ? body.teamId.trim() : undefined;
    if (!provider || !label || token.length < 4) {
      return c.json({ ok: false, error: { code: 'bad_request', message: 'Data akun tidak valid' } }, 400);
    }
    const created = await accounts.add({ provider, label, token, ...(teamId ? { teamId } : {}) });
    cache.clear();
    return c.json({ ok: true, data: created, fetchedAt: new Date().toISOString() }, 201);
  });

  app.delete('/api/accounts/:provider/:id', async (c) => {
    const state = getState(c.env);
    const config = await loadRuntimeConfig(c.env, state);
    const accounts = createAccounts(config, state);
    const provider = c.req.param('provider');
    const id = c.req.param('id');
    if (provider !== 'supabase' && provider !== 'vercel') {
      return c.json({ ok: false, error: { code: 'bad_request', message: 'Provider tidak dikenal' } }, 400);
    }
    const res = await accounts.remove(provider, id);
    if (res === 'readonly') {
      return c.json({ ok: false, error: { code: 'bad_request', message: 'Akun bawaan Worker Secret tidak dapat dihapus' } }, 400);
    }
    if (res === 'not_found') {
      return c.json({ ok: false, error: { code: 'not_found', message: 'Akun tidak ditemukan' } }, 404);
    }
    cache.clear();
    return c.json({ ok: true, data: { deleted: true }, fetchedAt: new Date().toISOString() });
  });

  // Settings / Env
  app.get('/api/env', async (c) => {
    const state = getState(c.env);
    const config = await loadRuntimeConfig(c.env, state);
    const accounts = createAccounts(config, state);
    return c.json({
      ok: true,
      data: {
        envFile: 'Cloudflare Worker Secrets + R2',
        entries: buildWorkerEnvEntries(config),
        accounts: await accounts.listPublic(),
      },
      fetchedAt: new Date().toISOString(),
    });
  });

  app.put('/api/env', async (c) => {
    const state = getState(c.env);
    const body = (await c.req.json().catch(() => ({}))) as { updates?: Record<string, string> };
    const updates = body.updates ?? {};
    const overrides = await state.getJson<Record<string, string>>('state/overrides.json', {});

    for (const [key, rawVal] of Object.entries(updates)) {
      const spec = getWorkerEnvSpec(key);
      if (!spec) {
        return c.json(
          { ok: false, error: { code: 'bad_request', message: `Variabel ${key} tidak diizinkan diubah lewat UI` } },
          400,
        );
      }
      const value = String(rawVal ?? '').trim();
      if (spec.numeric) {
        const num = Number(value);
        if (!Number.isInteger(num) || num <= 0) {
          return c.json(
            { ok: false, error: { code: 'bad_request', message: `${key} harus angka bulat positif` } },
            400,
          );
        }
        overrides[key] = String(num);
      } else {
        overrides[key] = value;
      }
    }

    await state.putJson('state/overrides.json', overrides);
    cache.clear();
    const config = await loadRuntimeConfig(c.env, state);
    const accounts = createAccounts(config, state);
    return c.json({
      ok: true,
      data: {
        envFile: 'Cloudflare Worker Secrets + R2',
        entries: buildWorkerEnvEntries(config),
        accounts: await accounts.listPublic(),
      },
      fetchedAt: new Date().toISOString(),
    });
  });

  app.post('/api/env/reveal', async (c) => {
    const state = getState(c.env);
    const config = await loadRuntimeConfig(c.env, state);
    const accounts = createAccounts(config, state);
    const body = (await c.req.json().catch(() => ({}))) as {
      target?: string;
      key?: string;
      provider?: AccountProvider;
      id?: string;
    };

    if (body.target === 'env' && body.key) {
      const spec = getWorkerEnvSpec(body.key);
      if (!spec) {
        return c.json({ ok: false, error: { code: 'not_found', message: 'Variabel tidak ditemukan' } }, 404);
      }
      return c.json({ ok: true, data: { value: spec.read(config) }, fetchedAt: new Date().toISOString() });
    }
    if (body.target === 'account' && body.provider && body.id) {
      const acc = await accounts.get(body.provider, body.id);
      if (!acc) {
        return c.json({ ok: false, error: { code: 'not_found', message: 'Akun tidak ditemukan' } }, 404);
      }
      return c.json({ ok: true, data: { value: acc.token }, fetchedAt: new Date().toISOString() });
    }
    return c.json({ ok: false, error: { code: 'bad_request', message: 'Permintaan tidak valid' } }, 400);
  });

  // Traffic (hastadewa.my.id first-party R2 analytics + Google Search Console + SEO Health)
  app.get('/api/traffic', async (c) => {
    const state = getState(c.env);
    const config = await loadRuntimeConfig(c.env, state);
    const days = clampTrafficDays(c.req.query('days'), 30);

    return cachedJson<TrafficOverview>(c, `traffic:${days}`, config.cacheTtlMs, async () => {
      const dateKeys = recentTrafficDateKeys(days);
      const bucket = c.env.STATE_BUCKET;

      const fetched = await Promise.all(
        dateKeys.map(async (dateKey): Promise<StoredDailyTraffic | null> => {
          const objectKey = trafficDailyObjectKey(dateKey);
          try {
            let raw: unknown = null;
            if (bucket) {
              const obj = await bucket.get(objectKey);
              if (!obj) return null;
              raw = await obj.json();
            } else {
              raw = await state.getJson<unknown>(objectKey, null);
              if (!raw) return null;
            }
            const parsed = storedDailyTrafficSchema.safeParse(raw);
            return parsed.success ? parsed.data : null;
          } catch {
            return null;
          }
        }),
      );

      const records = fetched.filter((item): item is StoredDailyTraffic => item !== null);
      return summarizeTrafficRecords(records, dateKeys);
    });
  });

  app.get('/api/traffic/gsc', async (c) => {
    const state = getState(c.env);
    const config = await loadRuntimeConfig(c.env, state);
    const days = clampTrafficDays(c.req.query('days'), 28);

    return cachedJson<GscOverview>(c, `traffic:gsc:${days}`, config.usageCacheTtlMs, () =>
      fetchGscOverview({
        ...(config.gscSiteUrl ? { siteUrl: config.gscSiteUrl } : {}),
        ...(config.gscClientEmail ? { clientEmail: config.gscClientEmail } : {}),
        ...(config.gscPrivateKey ? { privateKey: config.gscPrivateKey } : {}),
        days,
        fetchFn,
      }),
    );
  });

  app.get('/api/traffic/seo', async (c) => {
    const state = getState(c.env);
    const config = await loadRuntimeConfig(c.env, state);

    return cachedJson<SeoHealthOverview>(c, 'traffic:seo', config.domainsCacheTtlMs, () =>
      checkSeoHealth({ fetchFn }),
    );
  });

  // System (Serverless Edge status — never polled repeatedly by client)
  app.get('/api/system', (c) => {
    const data: SystemMetrics = {
      sampledAt: new Date().toISOString(),
      hostname: 'control-tower.edge',
      platform: 'Cloudflare Edge',
      uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
      cpu: { usagePercent: null, cores: 0, load: null },
      memory: { totalBytes: 128 * 1024 * 1024, usedBytes: 0 },
      disk: null,
      pm2: {
        available: false,
        services: [],
        error: 'Mode Serverless (Cloudflare Workers) — pantau uptime layanan via Uptime URL di bawah.',
      },
    };
    return c.json({ ok: true, data, fetchedAt: data.sampledAt });
  });

  // Fallback to Static Assets for SPA
  app.all('*', async (c) => {
    if (c.env.ASSETS) {
      return c.env.ASSETS.fetch(c.req.raw);
    }
    return c.json({ ok: false, error: { code: 'not_found', message: 'Endpoint tidak ditemukan' } }, 404);
  });

  return app;
}
