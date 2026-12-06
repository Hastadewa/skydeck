import { readFile, stat, writeFile } from 'node:fs/promises';
import dotenv from 'dotenv';
import type { EnvEntryItem } from '@skydeck/shared';
import { maskToken } from './accounts/store.js';
import type { TtlCache } from './cache.js';
import type { Config } from './env.js';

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
  read: (config: Config) => string;
  apply: (config: Config, value: string) => void;
}

export const MANAGED_ENV_SPECS: readonly EnvFieldSpec[] = [
  {
    key: 'SUPABASE_TOKEN',
    label: 'Supabase Token Utama',
    group: 'tokens',
    secret: true,
    description: 'Personal Access Token (sbp_...) bawaan untuk akun utama Supabase.',
    read: (c) => c.supabaseToken,
    apply: (c, v) => {
      c.supabaseToken = v;
    },
  },
  {
    key: 'VERCEL_TOKEN',
    label: 'Vercel Token Utama',
    group: 'tokens',
    secret: true,
    description: 'Access Token bawaan untuk akun utama Vercel.',
    read: (c) => c.vercelToken,
    apply: (c, v) => {
      c.vercelToken = v;
    },
  },
  {
    key: 'VERCEL_TEAM_ID',
    label: 'Vercel Team ID',
    group: 'tokens',
    secret: false,
    description: 'Opsional. Isi bila akun utama Vercel menggunakan scope Team.',
    read: (c) => c.vercelTeamId ?? '',
    apply: (c, v) => {
      if (v) c.vercelTeamId = v;
      else delete c.vercelTeamId;
    },
  },
  {
    key: 'CLOUDFLARE_TOKEN',
    label: 'Cloudflare API Token',
    group: 'tokens',
    secret: true,
    description: 'Token Zone:Read + DNS:Read untuk daftar zone & record DNS Cloudflare.',
    read: (c) => c.cloudflareToken,
    apply: (c, v) => {
      c.cloudflareToken = v;
    },
  },
  {
    key: 'R2_ACCOUNT_ID',
    label: 'Cloudflare R2 Account ID',
    group: 'tokens',
    secret: false,
    description: 'Account ID Cloudflare untuk endpoint R2 (https://<accountId>.r2.cloudflarestorage.com).',
    read: (c) => c.r2AccountId ?? '',
    apply: (c, v) => {
      if (v) c.r2AccountId = v;
      else delete c.r2AccountId;
    },
  },
  {
    key: 'R2_BUCKET',
    label: 'Cloudflare R2 Bucket',
    group: 'tokens',
    secret: false,
    description: 'Opsional. Kosongkan atau isi "*" untuk otomatis memantau SEMUA bucket R2; atau isi nama bucket dipisah koma.',
    read: (c) => c.r2Bucket ?? '',
    apply: (c, v) => {
      if (v) c.r2Bucket = v;
      else delete c.r2Bucket;
    },
  },
  {
    key: 'R2_ACCESS_KEY_ID',
    label: 'Cloudflare R2 Access Key ID',
    group: 'tokens',
    secret: true,
    description: 'S3-compatible Access Key ID untuk membaca metadata objek bucket R2.',
    read: (c) => c.r2AccessKeyId ?? '',
    apply: (c, v) => {
      if (v) c.r2AccessKeyId = v;
      else delete c.r2AccessKeyId;
    },
  },
  {
    key: 'R2_SECRET_ACCESS_KEY',
    label: 'Cloudflare R2 Secret Access Key',
    group: 'tokens',
    secret: true,
    description: 'S3-compatible Secret Access Key untuk autentikasi AWS SigV4 ke bucket R2.',
    read: (c) => c.r2SecretAccessKey ?? '',
    apply: (c, v) => {
      if (v) c.r2SecretAccessKey = v;
      else delete c.r2SecretAccessKey;
    },
  },
  {
    key: 'TUMBUH_SUPABASE_REF',
    label: 'Supabase Project Ref (Tumbuh)',
    group: 'platform',
    secret: false,
    description: 'Opsional. Jika kosong, Control Tower otomatis mencari project bernama "tumbuh".',
    read: (c) => c.tumbuhSupabaseRef ?? '',
    apply: (c, v) => {
      if (v) c.tumbuhSupabaseRef = v;
      else delete c.tumbuhSupabaseRef;
    },
  },
  {
    key: 'GSC_SITE_URL',
    label: 'Google Search Console Site URL',
    group: 'platform',
    secret: false,
    description: 'Properti GSC domain utama (default sc-domain:hastadewa.my.id).',
    read: (c) => c.gscSiteUrl ?? '',
    apply: (c, v) => {
      if (v) c.gscSiteUrl = v;
      else delete c.gscSiteUrl;
    },
  },
  {
    key: 'GSC_CLIENT_EMAIL',
    label: 'Google Search Console Service Account Email',
    group: 'platform',
    secret: false,
    description: 'Email Service Account Google Cloud yang diberi akses Read di Google Search Console.',
    read: (c) => c.gscClientEmail ?? '',
    apply: (c, v) => {
      if (v) c.gscClientEmail = v;
      else delete c.gscClientEmail;
    },
  },
  {
    key: 'GSC_PRIVATE_KEY',
    label: 'Google Search Console Private Key (PEM)',
    group: 'platform',
    secret: true,
    description: 'Private key PKCS#8 dari JSON Service Account Google Cloud untuk autentikasi GSC API.',
    read: (c) => c.gscPrivateKey ?? '',
    apply: (c, v) => {
      if (v) c.gscPrivateKey = v;
      else delete c.gscPrivateKey;
    },
  },
  {
    key: 'CACHE_TTL_MS',
    label: 'Cache Platform & Server (ms)',
    group: 'cache',
    secret: false,
    numeric: true,
    description: 'Durasi cache server untuk Vercel, Supabase, Cloudflare & Monitors (default 300000 = 5 menit).',
    read: (c) => String(c.cacheTtlMs),
    apply: (c, v) => {
      c.cacheTtlMs = Number(v);
    },
  },
  {
    key: 'USAGE_CACHE_TTL_MS',
    label: 'Cache Kuota (ms)',
    group: 'cache',
    secret: false,
    numeric: true,
    description: 'Durasi cache server untuk halaman Kuota (default 1800000 = 30 menit).',
    read: (c) => String(c.usageCacheTtlMs),
    apply: (c, v) => {
      c.usageCacheTtlMs = Number(v);
    },
  },
  {
    key: 'DOMAINS_CACHE_TTL_MS',
    label: 'Cache Domain RDAP/WHOIS (ms)',
    group: 'cache',
    secret: false,
    numeric: true,
    description: 'Durasi cache lookup domain (default 43200000 = 12 jam).',
    read: (c) => String(c.domainsCacheTtlMs),
    apply: (c, v) => {
      c.domainsCacheTtlMs = Number(v);
    },
  },
  {
    key: 'TUMBUH_CACHE_TTL_MS',
    label: 'Cache Platform Tumbuh (ms)',
    group: 'cache',
    secret: false,
    numeric: true,
    description: 'Durasi cache data user Tumbuh (default 300000 = 5 menit).',
    read: (c) => String(c.tumbuhCacheTtlMs ?? c.cacheTtlMs),
    apply: (c, v) => {
      c.tumbuhCacheTtlMs = Number(v);
    },
  },
];

const SPEC_MAP = new Map<string, EnvFieldSpec>(MANAGED_ENV_SPECS.map((spec) => [spec.key, spec]));

export function getManagedEnvSpec(key: string): EnvFieldSpec | undefined {
  return SPEC_MAP.get(key);
}

export function buildEnvEntries(config: Config): EnvEntryItem[] {
  return MANAGED_ENV_SPECS.map((spec) => {
    const raw = spec.read(config).trim();
    const configured = raw.length > 0;
    return {
      key: spec.key,
      label: spec.label,
      group: spec.group,
      secret: spec.secret,
      configured,
      value: spec.secret ? (configured ? maskToken(raw) : '') : raw,
      description: spec.description,
    };
  });
}

function formatEnvValue(value: string): string {
  if (/[\s#"'`]/.test(value)) {
    return JSON.stringify(value);
  }
  return value;
}

export function mergeEnvText(existingText: string, updates: Record<string, string>): string {
  const eol = existingText.includes('\r\n') ? '\r\n' : '\n';
  const lines = existingText === '' ? [] : existingText.split(/\r?\n/);
  const remaining = new Map<string, string>(Object.entries(updates));

  const nextLines = lines.map((line) => {
    const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(line);
    if (!match) return line;
    const key = match[1]!;
    if (!remaining.has(key)) return line;
    const value = remaining.get(key)!;
    remaining.delete(key);
    return `${key}=${formatEnvValue(value)}`;
  });

  if (remaining.size > 0) {
    if (nextLines.length > 0 && nextLines[nextLines.length - 1] !== '') {
      // keep trailing newline tidy
    } else if (nextLines.length > 0 && nextLines[nextLines.length - 1] === '') {
      nextLines.pop();
    }
    for (const [key, value] of remaining.entries()) {
      nextLines.push(`${key}=${formatEnvValue(value)}`);
    }
    nextLines.push('');
  }

  return nextLines.join(eol);
}

export async function persistEnvUpdates({
  envFile,
  config,
  cache,
  updates,
}: {
  envFile: string;
  config: Config;
  cache: TtlCache;
  updates: Record<string, string>;
}): Promise<{ ok: true } | { ok: false; message: string }> {
  const validated: Record<string, string> = {};

  for (const [key, rawValue] of Object.entries(updates)) {
    const spec = getManagedEnvSpec(key);
    if (!spec) {
      return { ok: false, message: `Variabel ${key} tidak diizinkan diubah lewat UI` };
    }

    const value = rawValue.trim();
    if (value.includes('\n') || value.includes('\r')) {
      return { ok: false, message: `Nilai ${key} tidak boleh mengandung baris baru` };
    }

    if (spec.numeric) {
      const parsed = Number(value);
      if (!Number.isInteger(parsed) || parsed <= 0) {
        return { ok: false, message: `${key} harus berupa angka bulat positif (milidetik)` };
      }
      validated[key] = String(parsed);
    } else {
      validated[key] = value;
    }
  }

  let existing = '';
  try {
    existing = await readFile(envFile, 'utf8');
  } catch {
    existing = '';
  }

  const merged = mergeEnvText(existing, validated);
  await writeFile(envFile, merged, { encoding: 'utf8', mode: 0o600 });

  for (const [key, value] of Object.entries(validated)) {
    const spec = getManagedEnvSpec(key);
    spec?.apply(config, value);
    process.env[key] = value;
  }

  cache.clear();
  return { ok: true };
}

export function createEnvReloader({
  envFile,
  config,
  cache,
  minCheckIntervalMs = 2000,
  now = Date.now,
}: {
  envFile: string;
  config: Config;
  cache: TtlCache;
  minCheckIntervalMs?: number;
  now?: () => number;
}): { sync(force?: boolean): Promise<boolean> } {
  let lastCheckedAt = 0;
  let lastMtimeMs: number | null = null;

  return {
    async sync(force = false): Promise<boolean> {
      const current = now();
      if (!force && lastCheckedAt > 0 && current - lastCheckedAt < minCheckIntervalMs) {
        return false;
      }
      lastCheckedAt = current;

      let mtimeMs: number;
      try {
        const info = await stat(envFile);
        mtimeMs = info.mtimeMs;
      } catch {
        return false;
      }

      if (lastMtimeMs !== null && mtimeMs === lastMtimeMs) {
        return false;
      }
      lastMtimeMs = mtimeMs;

      let rawText: string;
      try {
        rawText = await readFile(envFile, 'utf8');
      } catch {
        return false;
      }

      const parsed = dotenv.parse(rawText);
      let changed = false;

      for (const spec of MANAGED_ENV_SPECS) {
        if (!(spec.key in parsed)) continue;
        const nextVal = (parsed[spec.key] ?? '').trim();
        if (spec.numeric) {
          const num = Number(nextVal);
          if (!Number.isInteger(num) || num <= 0) continue;
        }
        const prevVal = spec.read(config).trim();
        if (nextVal !== prevVal) {
          spec.apply(config, nextVal);
          process.env[spec.key] = nextVal;
          changed = true;
        }
      }

      if (changed) {
        cache.clear();
      }
      return changed;
    },
  };
}
