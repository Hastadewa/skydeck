import { describe, expect, it } from 'vitest';
import { normalizeVercelProjects } from './vercel.js';

const payload = {
  projects: [
    {
      id: 'prj_1',
      name: 'toko',
      framework: 'nextjs',
      latestDeployments: [{ state: 'READY', createdAt: '2026-11-01T10:00:00.000Z' }],
      alias: [{ domain: 'toko.id' }],
      targets: { production: { alias: [{ domain: 'www.toko.id' }] } },
    },
    {
      id: 'prj_2',
      name: 'playground',
      framework: null,
      latestDeployments: [],
    },
  ],
};

describe('normalizeVercelProjects', () => {
  it('memetakan project dan deployment terakhir', () => {
    const rows = normalizeVercelProjects(payload);

    expect(rows[0]).toEqual({
      id: 'prj_1',
      name: 'toko',
      framework: 'nextjs',
      latestDeployment: { state: 'READY', createdAt: '2026-11-01T10:00:00.000Z' },
      domains: ['toko.id', 'www.toko.id'],
      dashboardUrl: 'https://vercel.com/dashboard/toko',
    });
  });

  it('mengembalikan latestDeployment null saat tidak ada deployment', () => {
    const rows = normalizeVercelProjects(payload);

    expect(rows[1]?.latestDeployment).toBeNull();
    expect(rows[1]?.framework).toBeNull();
    expect(rows[1]?.domains).toEqual([]);
  });

  it('tidak menggandakan domain yang sama', () => {
    const rows = normalizeVercelProjects({
      projects: [
        {
          id: 'prj_3',
          name: 'dobel',
          latestDeployments: [],
          alias: [{ domain: 'dobel.id' }],
          targets: { production: { alias: [{ domain: 'dobel.id' }] } },
        },
      ],
    });

    expect(rows[0]?.domains).toEqual(['dobel.id']);
  });

  it('melempar bad_payload saat bentuk data tidak dikenali', () => {
    expect(() => normalizeVercelProjects({ projects: 'bukan array' })).toThrow(/bentuk data/i);
  });
});
