import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterEach, describe, expect, it } from 'vitest';
import { createMonitorService } from './monitors.js';

const tempDirs: string[] = [];

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) await rm(dir, { recursive: true, force: true });
  }
});

describe('createMonitorService', () => {
  it('menyimpan target, mengecek status UP/DOWN, dan menghapus target', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'skydeck-mon-'));
    tempDirs.push(dir);
    const file = join(dir, 'monitors.json');

    const service = createMonitorService(file, {
      probe: async (url) =>
        url.includes('ok')
          ? { ok: true, statusCode: 200, latencyMs: 42, error: null }
          : { ok: false, statusCode: 503, latencyMs: 120, error: 'HTTP 503' },
      now: () => new Date('2026-11-26T10:00:00.000Z'),
    });

    const a = await service.add({ name: 'Tumbuh', url: 'https://ok.contoh.id' });
    const b = await service.add({ name: 'API Down', url: 'https://fail.contoh.id' });

    const statuses = await service.checkAll();
    expect(statuses).toHaveLength(2);
    expect(statuses[0]).toMatchObject({ id: a.id, ok: true, statusCode: 200, latencyMs: 42 });
    expect(statuses[1]).toMatchObject({ id: b.id, ok: false, statusCode: 503, error: 'HTTP 503' });

    expect(await service.remove(b.id)).toBe(true);
    expect(await service.remove('tidak-ada')).toBe(false);
    expect(await service.list()).toHaveLength(1);
  });
});
