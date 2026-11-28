import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterEach, describe, expect, it } from 'vitest';
import { createTtlCache } from './cache.js';
import type { Config } from './env.js';
import { buildEnvEntries, createEnvReloader, mergeEnvText, persistEnvUpdates } from './env-store.js';

const tempDirs: string[] = [];

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) await rm(dir, { recursive: true, force: true });
  }
});

const baseConfig = (): Config => ({
  port: 3000,
  host: '127.0.0.1',
  vercelToken: 'vcp_1234567890abcd',
  supabaseToken: 'sbp_1234567890wxyz',
  cloudflareToken: '',
  cacheTtlMs: 300_000,
  domainsCacheTtlMs: 43_200_000,
  domainsFile: './domains.json',
  usageCacheTtlMs: 1_800_000,
  usageLimitsFile: './usage-limits.json',
  tumbuhCacheTtlMs: 300_000,
  authUsername: 'admin',
  authPasswordHash: 'hash',
  authSecret: 'x'.repeat(32),
  authSessionDays: 7,
});

describe('mergeEnvText', () => {
  it('memperbarui key yang ada sambil mempertahankan komentar dan AUTH_*', () => {
    const initial = [
      '# Konfigurasi',
      'CLOUDFLARE_TOKEN=',
      'AUTH_SECRET=rahasia_jangan_hilang',
      '',
    ].join('\n');

    const result = mergeEnvText(initial, {
      CLOUDFLARE_TOKEN: 'cf_token_baru',
      TUMBUH_SUPABASE_REF: 'ctsqtqytkyflgvpcblri',
    });

    expect(result).toContain('# Konfigurasi');
    expect(result).toContain('CLOUDFLARE_TOKEN=cf_token_baru');
    expect(result).toContain('AUTH_SECRET=rahasia_jangan_hilang');
    expect(result).toContain('TUMBUH_SUPABASE_REF=ctsqtqytkyflgvpcblri');
  });
});

describe('buildEnvEntries & persistEnvUpdates', () => {
  it('menyamarkan token secret dan menerapkan perubahan langsung ke config & file', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'skydeck-env-'));
    tempDirs.push(dir);
    const envFile = join(dir, '.env');
    await writeFile(envFile, 'AUTH_SECRET=tetap_utuh\nCACHE_TTL_MS=300000\n', 'utf8');

    const config = baseConfig();
    const entries = buildEnvEntries(config);
    const supa = entries.find((e) => e.key === 'SUPABASE_TOKEN');
    expect(supa?.value).toBe('sbp_••••wxyz');
    expect(entries.some((e) => e.key === 'AUTH_SECRET')).toBe(false);

    const cache = createTtlCache();
    const bad = await persistEnvUpdates({
      envFile,
      config,
      cache,
      updates: { AUTH_SECRET: 'hacked' },
    });
    expect(bad.ok).toBe(false);

    const ok = await persistEnvUpdates({
      envFile,
      config,
      cache,
      updates: { CLOUDFLARE_TOKEN: 'cf_live_9999', CACHE_TTL_MS: '600000' },
    });
    expect(ok.ok).toBe(true);
    expect(config.cloudflareToken).toBe('cf_live_9999');
    expect(config.cacheTtlMs).toBe(600_000);

    const saved = await readFile(envFile, 'utf8');
    expect(saved).toContain('AUTH_SECRET=tetap_utuh');
    expect(saved).toContain('CLOUDFLARE_TOKEN=cf_live_9999');
    expect(saved).toContain('CACHE_TTL_MS=600000');
  });

  it('auto-reload .env saat file diubah manual di disk', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'skydeck-env-reload-'));
    tempDirs.push(dir);
    const envFile = join(dir, '.env');
    await writeFile(envFile, 'CLOUDFLARE_TOKEN=\n', 'utf8');

    const config = baseConfig();
    const cache = createTtlCache();
    let now = 1000;
    const reloader = createEnvReloader({ envFile, config, cache, minCheckIntervalMs: 1000, now: () => now });

    expect(await reloader.sync()).toBe(false);
    expect(config.cloudflareToken).toBe('');

    // Simulasikan edit manual .env di disk dengan mtime berbeda
    await new Promise((r) => setTimeout(r, 25));
    await writeFile(envFile, 'CLOUDFLARE_TOKEN=cf_manual_edit_777\n', 'utf8');
    now += 2500;

    expect(await reloader.sync()).toBe(true);
    expect(config.cloudflareToken).toBe('cf_manual_edit_777');
  });

  it('menyimpan, menyamarkan secret, dan auto-reload variabel R2_*', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'skydeck-env-r2-'));
    tempDirs.push(dir);
    const envFile = join(dir, '.env');
    await writeFile(envFile, 'AUTH_SECRET=tetap_utuh\n', 'utf8');

    const config = baseConfig();
    const cache = createTtlCache();

    const saved = await persistEnvUpdates({
      envFile,
      config,
      cache,
      updates: {
        R2_ACCOUNT_ID: 'acc_r2_123',
        R2_BUCKET: 'tumbuh-media',
        R2_ACCESS_KEY_ID: 'r2key_1234567890abcd',
        R2_SECRET_ACCESS_KEY: 'r2sec_1234567890wxyz',
      },
    });
    expect(saved.ok).toBe(true);
    expect(config.r2AccountId).toBe('acc_r2_123');
    expect(config.r2Bucket).toBe('tumbuh-media');
    expect(config.r2AccessKeyId).toBe('r2key_1234567890abcd');
    expect(config.r2SecretAccessKey).toBe('r2sec_1234567890wxyz');

    const entries = buildEnvEntries(config);
    expect(entries.find((e) => e.key === 'R2_ACCOUNT_ID')).toMatchObject({
      secret: false,
      value: 'acc_r2_123',
    });
    expect(entries.find((e) => e.key === 'R2_ACCESS_KEY_ID')).toMatchObject({
      secret: true,
      value: 'r2ke••••abcd',
    });
    expect(entries.find((e) => e.key === 'R2_SECRET_ACCESS_KEY')).toMatchObject({
      secret: true,
      value: 'r2se••••wxyz',
    });
  });
});
