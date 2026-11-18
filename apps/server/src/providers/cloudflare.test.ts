import { describe, expect, it } from 'vitest';
import type { FetchJson } from '../fetcher.js';
import { getCloudflareInventory, normalizeZones } from './cloudflare.js';

const zonesPayload = {
  success: true,
  result: [
    { id: 'z1', name: 'toko.id', status: 'active', plan: { name: 'Free' } },
    { id: 'z2', name: 'baru.id', status: 'pending', plan: null },
  ],
};

const recordsByZone: Record<string, unknown> = {
  z1: {
    success: true,
    result: [
      { id: 'r1', type: 'A', name: 'toko.id', content: '1.2.3.4', proxied: true },
      { id: 'r2', type: 'CNAME', name: 'www.toko.id', content: 'toko.id', proxied: false },
    ],
  },
  z2: { success: true, result: [] },
};

describe('normalizeZones', () => {
  it('memetakan zone dan mengisi plan kosong dengan tanda pisah', () => {
    const zones = normalizeZones(zonesPayload);

    expect(zones).toEqual([
      { id: 'z1', name: 'toko.id', status: 'active', plan: 'Free' },
      { id: 'z2', name: 'baru.id', status: 'pending', plan: '—' },
    ]);
  });

  it('melempar bad_payload saat success bukan true', () => {
    expect(() => normalizeZones({ success: false, result: [] })).toThrow(/bentuk data/i);
  });
});

describe('getCloudflareInventory', () => {
  it('menggabungkan record dari semua zone dengan zoneName terisi', async () => {
    const fetchJson: FetchJson = (async (url: string) => {
      if (url.includes('/dns_records')) {
        const zoneId = url.split('/zones/')[1]?.split('/')[0] ?? '';
        return recordsByZone[zoneId];
      }
      return zonesPayload;
    }) as FetchJson;

    const inventory = await getCloudflareInventory({ token: 't', fetchJson });

    expect(inventory.zones).toHaveLength(2);
    expect(inventory.records).toEqual([
      { id: 'r1', zoneName: 'toko.id', type: 'A', name: 'toko.id', content: '1.2.3.4', proxied: true },
      { id: 'r2', zoneName: 'toko.id', type: 'CNAME', name: 'www.toko.id', content: 'toko.id', proxied: false },
    ]);
  });

  it('tetap mengembalikan zone walau record-nya gagal diambil', async () => {
    const fetchJson: FetchJson = (async (url: string) => {
      if (url.includes('/dns_records')) throw new Error('gagal');
      return zonesPayload;
    }) as FetchJson;

    const inventory = await getCloudflareInventory({ token: 't', fetchJson });

    expect(inventory.zones.map((zone) => zone.name)).toEqual(['toko.id', 'baru.id']);
    expect(inventory.records).toEqual([]);
  });
});
