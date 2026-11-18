import { describe, expect, it } from 'vitest';
import { createTtlCache } from './cache.js';

describe('createTtlCache', () => {
  it('mengembalikan nilai cache selama TTL belum lewat', async () => {
    let now = 0;
    const cache = createTtlCache(() => now);
    let calls = 0;
    const fn = async () => ({ n: ++calls });

    const first = await cache.run('k', 300_000, false, fn);
    now = 100_000;
    const second = await cache.run('k', 300_000, false, fn);

    expect(first.value).toEqual({ n: 1 });
    expect(second.value).toEqual({ n: 1 });
    expect(calls).toBe(1);
  });

  it('memanggil ulang setelah TTL lewat', async () => {
    let now = 0;
    const cache = createTtlCache(() => now);
    let calls = 0;
    const fn = async () => ({ n: ++calls });

    await cache.run('k', 300_000, false, fn);
    now = 300_001;
    const second = await cache.run('k', 300_000, false, fn);

    expect(second.value).toEqual({ n: 2 });
    expect(calls).toBe(2);
  });

  it('force melewati cache', async () => {
    const cache = createTtlCache(() => 0);
    let calls = 0;
    const fn = async () => ({ n: ++calls });

    await cache.run('k', 300_000, false, fn);
    const forced = await cache.run('k', 300_000, true, fn);

    expect(forced.value).toEqual({ n: 2 });
    expect(calls).toBe(2);
  });

  it('tidak menyimpan hasil saat fn gagal', async () => {
    const cache = createTtlCache(() => 0);
    let calls = 0;
    const fn = async () => {
      calls++;
      if (calls === 1) throw new Error('gagal');
      return 'ok';
    };

    await expect(cache.run('k', 300_000, false, fn)).rejects.toThrow('gagal');
    await expect(cache.run('k', 300_000, false, fn)).resolves.toMatchObject({ value: 'ok' });
  });

  it('mengembalikan fetchedAt dalam bentuk ISO', async () => {
    const cache = createTtlCache(() => 1_700_000_000_000);
    const result = await cache.run('k', 1000, false, async () => 1);

    expect(result.fetchedAt).toBe(new Date(1_700_000_000_000).toISOString());
  });
});
