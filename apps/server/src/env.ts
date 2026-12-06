import { z } from 'zod';

const numberFromEnv = (fallback: number) =>
  z
    .preprocess(
      (v) => (v === undefined || v === '' ? undefined : v),
      z.coerce.number().int().positive(),
    )
    .default(fallback);

const numbers = z.object({
  PORT: numberFromEnv(3000),
  CACHE_TTL_MS: numberFromEnv(300_000),
  DOMAINS_CACHE_TTL_MS: numberFromEnv(43_200_000),
  USAGE_CACHE_TTL_MS: numberFromEnv(1_800_000),
  TUMBUH_CACHE_TTL_MS: numberFromEnv(300_000),
  AUTH_SESSION_DAYS: numberFromEnv(7),
});

const REQUIRED = ['AUTH_USERNAME', 'AUTH_PASSWORD_HASH'] as const;

export interface Config {
  port: number;
  host: string;
  vercelToken: string;
  vercelTeamId?: string;
  supabaseToken: string;
  cloudflareToken: string;
  r2AccountId?: string;
  r2Bucket?: string;
  r2AccessKeyId?: string;
  r2SecretAccessKey?: string;
  cacheTtlMs: number;
  domainsCacheTtlMs: number;
  domainsFile: string;
  usageCacheTtlMs: number;
  usageLimitsFile: string;
  accountsFile?: string;
  monitorsFile?: string;
  platformsFile?: string;
  storageFile?: string;
  tumbuhCrmFile?: string;
  threadsLeadsFile?: string;
  threadsAuthFile?: string;
  tumbuhSupabaseRef?: string;
  tumbuhCacheTtlMs?: number;
  gscSiteUrl?: string;
  gscClientEmail?: string;
  gscPrivateKey?: string;
  authUsername: string;
  authPasswordHash: string;
  authSecret: string;
  authSessionDays: number;
}

export function loadConfig(raw: NodeJS.ProcessEnv = process.env): Config {
  for (const key of REQUIRED) {
    if (!raw[key]?.trim()) throw new Error(`${key} wajib diisi`);
  }

  if ((raw.AUTH_SECRET ?? '').length < 32) {
    throw new Error('AUTH_SECRET minimal 32 karakter');
  }

  const parsed = numbers.safeParse(raw);
  if (!parsed.success) {
    const messages = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Konfigurasi tidak valid: ${messages}`);
  }

  const env = parsed.data;
  return {
    port: env.PORT,
    host: raw.HOST || '127.0.0.1',
    vercelToken: raw.VERCEL_TOKEN ?? '',
    ...(raw.VERCEL_TEAM_ID ? { vercelTeamId: raw.VERCEL_TEAM_ID } : {}),
    supabaseToken: raw.SUPABASE_TOKEN ?? '',
    cloudflareToken: raw.CLOUDFLARE_TOKEN ?? '',
    ...(raw.R2_ACCOUNT_ID?.trim() ? { r2AccountId: raw.R2_ACCOUNT_ID.trim() } : {}),
    ...(raw.R2_BUCKET?.trim() ? { r2Bucket: raw.R2_BUCKET.trim() } : {}),
    ...(raw.R2_ACCESS_KEY_ID?.trim() ? { r2AccessKeyId: raw.R2_ACCESS_KEY_ID.trim() } : {}),
    ...(raw.R2_SECRET_ACCESS_KEY?.trim()
      ? { r2SecretAccessKey: raw.R2_SECRET_ACCESS_KEY.trim() }
      : {}),
    cacheTtlMs: env.CACHE_TTL_MS,
    domainsCacheTtlMs: env.DOMAINS_CACHE_TTL_MS,
    domainsFile: raw.DOMAINS_FILE || './domains.json',
    usageCacheTtlMs: env.USAGE_CACHE_TTL_MS,
    usageLimitsFile: raw.USAGE_LIMITS_FILE || './usage-limits.json',
    accountsFile: raw.ACCOUNTS_FILE || './accounts.json',
    monitorsFile: raw.MONITORS_FILE || './monitors.json',
    platformsFile: raw.PLATFORMS_FILE || './platforms.json',
    storageFile: raw.STORAGE_FILE || './storage.json',
    tumbuhCrmFile: raw.TUMBUH_CRM_FILE || './tumbuh-crm.json',
    threadsLeadsFile: raw.THREADS_LEADS_FILE || './threads-leads.json',
    threadsAuthFile: raw.THREADS_AUTH_FILE || './threads-auth.json',
    ...(raw.TUMBUH_SUPABASE_REF?.trim()
      ? { tumbuhSupabaseRef: raw.TUMBUH_SUPABASE_REF.trim() }
      : {}),
    tumbuhCacheTtlMs: env.TUMBUH_CACHE_TTL_MS,
    ...(raw.GSC_SITE_URL?.trim() ? { gscSiteUrl: raw.GSC_SITE_URL.trim() } : {}),
    ...(raw.GSC_CLIENT_EMAIL?.trim() ? { gscClientEmail: raw.GSC_CLIENT_EMAIL.trim() } : {}),
    ...(raw.GSC_PRIVATE_KEY?.trim() ? { gscPrivateKey: raw.GSC_PRIVATE_KEY.trim() } : {}),
    authUsername: raw.AUTH_USERNAME!,
    authPasswordHash: raw.AUTH_PASSWORD_HASH!,
    authSecret: raw.AUTH_SECRET!,
    authSessionDays: env.AUTH_SESSION_DAYS,
  };
}
