import { describe, expect, it } from 'vitest';
import type { DomainEntry } from '@skydeck/shared';
import { createTtlCache } from '../../cache.js';
import { daysLeft, getDomains, mergeDomainEntries } from './index.js';

describe('daysLeft', () => {
  it('menghitung selisih hari', () => {
    expect(daysLeft('2026-12-18T00:00:00Z', new Date('2026-11-18T00:00:00Z'))).toBe(30);
  });

  it('mengembalikan null saat tanggal tidak ada', () => {
    expect(daysLeft(null, new Date())).toBeNull();
  });
});

describe('mergeDomainEntries', () => {
  it('menggabungkan daftar manual dengan nama zone tanpa duplikat', () => {
    const merged = mergeDomainEntries(
      [{ domain: 'a.id' }, { domain: 'B.id', expiresAt: '2027-01-01' }],
      ['a.id', 'b.id', 'c.com'],
    );

    expect(merged).toHaveLength(3);
    expect(merged.find((entry) => entry.domain.toLowerCase() === 'b.id')?.expiresAt).toBe(
      '2027-01-01',
    );
  });
});

describe('getDomains', () => {
  it('memakai nilai manual tanpa memanggil lookup', async () => {
    const entries: DomainEntry[] = [
      { domain: 'manual.id', expiresAt: '2027-01-01', registrar: 'Rumahweb' },
    ];
    let lookups = 0;

    const rows = await getDomains({
      entries,
      zoneNames: [],
      cache: createTtlCache(),
      ttlMs: 1000,
      lookup: async () => {
        lookups++;
        return { expiresAt: null, registrar: null, source: 'rdap' };
      },
    });

    expect(lookups).toBe(0);
    expect(rows[0]).toMatchObject({ domain: 'manual.id', source: 'manual', registrar: 'Rumahweb' });
  });

  it('tetap mencari kedaluwarsa saat hanya registrar yang diisi manual', async () => {
    const rows = await getDomains({
      entries: [{ domain: 'toko.id', registrar: 'Rumahweb' }],
      zoneNames: [],
      cache: createTtlCache(),
      ttlMs: 1000,
      lookup: async () => ({
        expiresAt: '2026-12-01T00:00:00Z',
        registrar: 'PANDI',
        source: 'rdap',
      }),
    });

    expect(rows[0]).toMatchObject({
      registrar: 'Rumahweb',
      expiresAt: '2026-12-01T00:00:00Z',
      source: 'rdap',
    });
  });

  it('mencari data otomatis untuk domain tanpa nilai manual', async () => {
    const rows = await getDomains({
      entries: [{ domain: 'toko.id' }],
      zoneNames: [],
      cache: createTtlCache(),
      ttlMs: 1000,
      lookup: async () => ({
        expiresAt: '2026-12-01T00:00:00Z',
        registrar: 'PANDI',
        source: 'rdap',
      }),
    });

    expect(rows[0]?.source).toBe('rdap');
    expect(rows[0]?.daysLeft).not.toBeNull();
  });

  it('mempertahankan baris saat lookup tidak menemukan tanggal', async () => {
    const rows = await getDomains({
      entries: [{ domain: 'lamaku.my.id' }],
      zoneNames: [],
      cache: createTtlCache(),
      ttlMs: 1000,
      lookup: async () => ({ expiresAt: null, registrar: null, source: 'whois' }),
    });

    expect(rows).toHaveLength(1);
    expect(rows[0]?.expiresAt).toBeNull();
    expect(rows[0]?.daysLeft).toBeNull();
  });

  it('memakai cache sehingga lookup tidak diulang', async () => {
    let lookups = 0;
    const args = {
      entries: [{ domain: 'toko.id' }],
      zoneNames: [],
      cache: createTtlCache(),
      ttlMs: 1000,
      lookup: async () => {
        lookups++;
        return { expiresAt: null, registrar: null, source: 'rdap' as const };
      },
    };

    await getDomains(args);
    await getDomains(args);

    expect(lookups).toBe(1);
  });
});
