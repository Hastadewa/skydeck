import type { EnvEntryItem } from '@skydeck/shared';
import type { StateStore } from './state.js';

export interface WorkerBindings {
  ASSETS?: Fetcher;
  STATE_BUCKET?: R2Bucket;
  AUTH_USERNAME?: string;
  AUTH_PASSWORD_HASH?: string;
  AUTH_SECRET?: string;
  AUTH_SESSION_DAYS?: string;
  SUPABASE_TOKEN?: string;
  VERCEL_TOKEN?: string;
  VERCEL_TEAM_ID?: string;
  CLOUDFLARE_TOKEN?: string;
  R2_ACCOUNT_ID?: string;
  R2_BUCKET?: string;
  R2_ACCESS_KEY_ID?: string;
  R2_SECRET_ACCESS_KEY?: string;
  TUMBUH_SUPABASE_REF?: string;
  GSC_SITE_URL?: string;
  GSC_CLIENT_EMAIL?: string;
  GSC_PRIVATE_KEY?: string;
  CACHE_TTL_MS?: string;
  USAGE_CACHE_TTL_MS?: string;
  DOMAINS_CACHE_TTL_MS?: string;
  TUMBUH_CACHE_TTL_MS?: string;
}

export interface RuntimeConfig {
  authUsername: string;
  authPasswordHash: string;
  authSecret: string;
  authSessionDays: number;
  supabaseToken: string;
  vercelToken: string;
  vercelTeamId?: string;
  cloudflareToken: string;
  r2AccountId?: string;
  r2Bucket?: string;
  r2AccessKeyId?: string;
  r2SecretAccessKey?: string;
  tumbuhSupabaseRef?: string;
  gscSiteUrl?: string;
  gscClientEmail?: string;
  gscPrivateKey?: string;
  cacheTtlMs: number;
  usageCacheTtlMs: number;
  domainsCacheTtlMs: number;
  tumbuhCacheTtlMs: number;
}

export type ManagedEnvKey =
  | 'SUPABASE_TOKEN'
  | 'VERCEL_TOKEN'
  | 'VERCEL_TEAM_ID'
  | 'CLOUDFLARE_TOKEN'
  | 'R2_ACCOUNT_ID'
  | 'R2_BUCKET'
  | 'R2_ACCESS_KEY_ID'
  | 'R2_SECRET_ACCESS_KEY'
  | 'TUMBUH_SUPABASE_REF'
  | 'GSC_SITE_URL'
  | 'GSC_CLIENT_EMAIL'
  | 'GSC_PRIVATE_KEY'
  | 'CACHE_TTL_MS'
  | 'USAGE_CACHE_TTL_MS'
  | 'DOMAINS_CACHE_TTL_MS'
  | 'TUMBUH_CACHE_TTL_MS';

interface EnvFieldSpec {
  key: ManagedEnvKey;
  label: string;
  group: EnvEntryItem['group'];
  secret: boolean;
  numeric?: boolean;
  description: string;
  read: (c: RuntimeConfig) => string;
}

export const WORKER_ENV_SPECS: readonly EnvFieldSpec[] = [
  {
    key: 'SUPABASE_TOKEN',
    label: 'Supabase Token Utama',
    group: 'tokens',
    secret: true,
    description: 'Personal Access Token (sbp_...) bawaan untuk akun utama Supabase.',
    read: (c) => c.supabaseToken,
  },
  {
    key: 'VERCEL_TOKEN',
    label: 'Vercel Token Utama',
    group: 'tokens',
    secret: true,
    description: 'Access Token bawaan untuk akun utama Vercel.',
    read: (c) => c.vercelToken,
  },
  {
    key: 'VERCEL_TEAM_ID',
    label: 'Vercel Team ID',
    group: 'tokens',
    secret: false,
    description: 'Opsional. Isi bila akun utama Vercel menggunakan scope Team.',
    read: (c) => c.vercelTeamId ?? '',
  },
  {
    key: 'CLOUDFLARE_TOKEN',
    label: 'Cloudflare API Token',
    group: 'tokens',
    secret: true,
    description: 'Token Zone:Read + DNS:Read untuk daftar zone & record DNS Cloudflare.',
    read: (c) => c.cloudflareToken,
  },
  {
    key: 'R2_ACCOUNT_ID',
    label: 'Cloudflare R2 Account ID',
    group: 'tokens',
    secret: false,
    description: 'Account ID Cloudflare untuk endpoint R2.',
    read: (c) => c.r2AccountId ?? '',
  },
  {
    key: 'R2_BUCKET',
    label: 'Cloudflare R2 Bucket',
    group: 'tokens',
    secret: false,
    description: 'Opsional. Kosongkan atau isi "*" untuk otomatis memantau SEMUA bucket R2.',
    read: (c) => c.r2Bucket ?? '',
  },
  {
    key: 'R2_ACCESS_KEY_ID',
    label: 'Cloudflare R2 Access Key ID',
    group: 'tokens',
    secret: true,
    description: 'S3-compatible Access Key ID untuk membaca metadata objek bucket R2.',
    read: (c) => c.r2AccessKeyId ?? '',
  },
  {
    key: 'R2_SECRET_ACCESS_KEY',
    label: 'Cloudflare R2 Secret Access Key',
    group: 'tokens',
    secret: true,
    description: 'S3-compatible Secret Access Key untuk autentikasi AWS SigV4 ke bucket R2.',
    read: (c) => c.r2SecretAccessKey ?? '',
  },
  {
    key: 'TUMBUH_SUPABASE_REF',
    label: 'Supabase Project Ref (Tumbuh)',
    group: 'platform',
    secret: false,
    description: 'Opsional. Jika kosong, Control Tower otomatis mencari project bernama "tumbuh".',
    read: (c) => c.tumbuhSupabaseRef ?? '',
  },
  {
    key: 'GSC_SITE_URL',
    label: 'Google Search Console Site URL',
    group: 'platform',
    secret: false,
    description: 'Properti GSC domain utama (default sc-domain:hastadewa.my.id).',
    read: (c) => c.gscSiteUrl ?? '',
  },
  {
    key: 'GSC_CLIENT_EMAIL',
    label: 'Google Search Console Service Account Email',
    group: 'platform',
    secret: false,
    description: 'Email Service Account Google Cloud yang diberi akses Read di Google Search Console.',
    read: (c) => c.gscClientEmail ?? '',
  },
  {
    key: 'GSC_PRIVATE_KEY',
    label: 'Google Search Console Private Key (PEM)',
    group: 'platform',
    secret: true,
    description: 'Private key PKCS#8 dari JSON Service Account Google Cloud untuk autentikasi GSC API.',
    read: (c) => c.gscPrivateKey ?? '',
  },
  {
    key: 'CACHE_TTL_MS',
    label: 'Cache Platform & Server (ms)',
    group: 'cache',
    secret: false,
    numeric: true,
    description: 'Durasi cache untuk Vercel, Supabase, Cloudflare & Monitors (default 300000 = 5 menit).',
    read: (c) => String(c.cacheTtlMs),
  },
  {
    key: 'USAGE_CACHE_TTL_MS',
    label: 'Cache Kuota (ms)',
    group: 'cache',
    secret: false,
    numeric: true,
    description: 'Durasi cache untuk halaman Kuota (default 1800000 = 30 menit).',
    read: (c) => String(c.usageCacheTtlMs),
  },
  {
    key: 'DOMAINS_CACHE_TTL_MS',
    label: 'Cache Domain RDAP (ms)',
    group: 'cache',
    secret: false,
    numeric: true,
    description: 'Durasi cache lookup domain (default 43200000 = 12 jam).',
    read: (c) => String(c.domainsCacheTtlMs),
  },
  {
    key: 'TUMBUH_CACHE_TTL_MS',
    label: 'Cache Platform Tumbuh (ms)',
    group: 'cache',
    secret: false,
    numeric: true,
    description: 'Durasi cache data user Tumbuh (default 300000 = 5 menit).',
    read: (c) => String(c.tumbuhCacheTtlMs),
  },
];

const SPEC_MAP = new Map<string, EnvFieldSpec>(WORKER_ENV_SPECS.map((s) => [s.key, s]));

export function getWorkerEnvSpec(key: string): EnvFieldSpec | undefined {
  return SPEC_MAP.get(key);
}

export function maskSecret(token: string): string {
  const trimmed = token.trim();
  if (trimmed.length <= 8) return '••••';
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

function posInt(raw: string | undefined, fallback: number): number {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

export async function loadRuntimeConfig(
  env: WorkerBindings,
  state: StateStore,
): Promise<RuntimeConfig> {
  const overrides = await state.getJson<Record<string, string>>('state/overrides.json', {});
  const pick = (key: ManagedEnvKey): string => {
    if (key in overrides) return (overrides[key] ?? '').trim();
    return (env[key] ?? '').trim();
  };

  return {
    authUsername: (env.AUTH_USERNAME ?? 'owner').trim() || 'owner',
    authPasswordHash: (env.AUTH_PASSWORD_HASH ?? '').trim(),
    authSecret: (env.AUTH_SECRET ?? '').trim(),
    authSessionDays: posInt(env.AUTH_SESSION_DAYS, 7),
    supabaseToken: pick('SUPABASE_TOKEN'),
    vercelToken: pick('VERCEL_TOKEN'),
    ...(pick('VERCEL_TEAM_ID') ? { vercelTeamId: pick('VERCEL_TEAM_ID') } : {}),
    cloudflareToken: pick('CLOUDFLARE_TOKEN'),
    ...(pick('R2_ACCOUNT_ID') ? { r2AccountId: pick('R2_ACCOUNT_ID') } : {}),
    ...(pick('R2_BUCKET') ? { r2Bucket: pick('R2_BUCKET') } : {}),
    ...(pick('R2_ACCESS_KEY_ID') ? { r2AccessKeyId: pick('R2_ACCESS_KEY_ID') } : {}),
    ...(pick('R2_SECRET_ACCESS_KEY') ? { r2SecretAccessKey: pick('R2_SECRET_ACCESS_KEY') } : {}),
    ...(pick('TUMBUH_SUPABASE_REF') ? { tumbuhSupabaseRef: pick('TUMBUH_SUPABASE_REF') } : {}),
    ...(pick('GSC_SITE_URL') ? { gscSiteUrl: pick('GSC_SITE_URL') } : {}),
    ...(pick('GSC_CLIENT_EMAIL') ? { gscClientEmail: pick('GSC_CLIENT_EMAIL') } : {}),
    ...(pick('GSC_PRIVATE_KEY') ? { gscPrivateKey: pick('GSC_PRIVATE_KEY') } : {}),
    cacheTtlMs: posInt(pick('CACHE_TTL_MS') || undefined, 300_000),
    usageCacheTtlMs: posInt(pick('USAGE_CACHE_TTL_MS') || undefined, 1_800_000),
    domainsCacheTtlMs: posInt(pick('DOMAINS_CACHE_TTL_MS') || undefined, 43_200_000),
    tumbuhCacheTtlMs: posInt(pick('TUMBUH_CACHE_TTL_MS') || undefined, 300_000),
  };
}

export function buildWorkerEnvEntries(config: RuntimeConfig): EnvEntryItem[] {
  return WORKER_ENV_SPECS.map((spec) => {
    const raw = spec.read(config).trim();
    const configured = raw.length > 0;
    return {
      key: spec.key,
      label: spec.label,
      group: spec.group,
      secret: spec.secret,
      configured,
      value: spec.secret ? (configured ? maskSecret(raw) : '') : raw,
      description: spec.description,
    };
  });
}
