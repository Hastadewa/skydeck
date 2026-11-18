import { describe, expect, it } from 'vitest';
import { loadConfig } from './env.js';

const base = {
  VERCEL_TOKEN: 'v',
  SUPABASE_TOKEN: 's',
  CLOUDFLARE_TOKEN: 'c',
  AUTH_USERNAME: 'admin',
  AUTH_PASSWORD_HASH: 'hash',
  AUTH_SECRET: 'x'.repeat(32),
};

describe('loadConfig', () => {
  it('mengisi default saat env opsional tidak ada', () => {
    const config = loadConfig(base);

    expect(config.port).toBe(3000);
    expect(config.cacheTtlMs).toBe(300_000);
    expect(config.domainsCacheTtlMs).toBe(43_200_000);
    expect(config.domainsFile).toBe('./domains.json');
    expect(config.vercelToken).toBe('v');
  });

  it('membaca nilai env yang diberikan', () => {
    const config = loadConfig({ ...base, PORT: '8080', CACHE_TTL_MS: '1000' });

    expect(config.port).toBe(8080);
    expect(config.cacheTtlMs).toBe(1000);
  });

  it('melempar error yang menyebut VERCEL_TOKEN bila kosong', () => {
    const { VERCEL_TOKEN: _drop, ...rest } = base;

    expect(() => loadConfig(rest)).toThrow(/VERCEL_TOKEN/);
  });

  it('melempar error yang menyebut AUTH_SECRET bila terlalu pendek', () => {
    expect(() => loadConfig({ ...base, AUTH_SECRET: 'pendek' })).toThrow(/AUTH_SECRET/);
  });
});
