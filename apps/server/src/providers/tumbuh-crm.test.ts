import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  applyTumbuhCrmUpdate,
  createTumbuhCrmStore,
  sanitizeTumbuhCrmMap,
} from './tumbuh-crm.js';

describe('tumbuh-crm store', () => {
  it('menyimpan, membaca, dan menghapus otomatis saat status none & catatan kosong', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'ct-crm-'));
    try {
      const store = createTumbuhCrmStore(join(dir, 'tumbuh-crm.json'));
      const uid = '4494788a-23b7-43e7-8ae2-c412196c6f63';

      expect(await store.list()).toEqual({});

      const saved = await store.upsert(uid, {
        status: 'to_contact',
        note: '  Minta export PDF bulanan  ',
      });
      expect(saved).toMatchObject({
        userId: uid,
        status: 'to_contact',
        note: 'Minta export PDF bulanan',
      });

      const afterSave = await store.list();
      expect(afterSave[uid]?.status).toBe('to_contact');
      expect(afterSave[uid]?.note).toBe('Minta export PDF bulanan');

      const cleared = await store.upsert(uid, { status: 'none', note: '   ' });
      expect(cleared).toBeNull();
      expect(await store.list()).toEqual({});
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('menghiraukan data korup saat sanitize dan menjaga immutability', () => {
    expect(sanitizeTumbuhCrmMap(null)).toEqual({});
    expect(sanitizeTumbuhCrmMap({ bad: { status: 'invalid' } })).toEqual({});

    const base = {};
    const now = new Date('2026-11-30T10:00:00.000Z');
    const { next, record } = applyTumbuhCrmUpdate(
      base,
      'u1',
      { status: 'power_user', note: 'Aktif tiap hari' },
      now,
    );
    expect(base).toEqual({});
    expect(record).toEqual({
      userId: 'u1',
      status: 'power_user',
      note: 'Aktif tiap hari',
      updatedAt: '2026-11-30T10:00:00.000Z',
    });
    expect(next['u1']).toEqual(record);
  });
});
