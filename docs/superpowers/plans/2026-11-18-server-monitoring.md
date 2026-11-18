# Server Monitoring Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tambahkan section **Server** di Dashboard Skydeck yang menampilkan CPU, RAM, disk, load, uptime, dan status proses PM2 secara live, dengan sparkline CPU 5 menit yang dikumpulkan di browser.

**Architecture:** Server Fastify menambah satu endpoint tanpa cache, `/api/system`, yang membaca `node:os`, `statfs`, dan `pm2 jlist` lewat helper murni. Web menambah satu query polling 5 detik yang hanya hidup saat Dashboard ter-mount, satu section UI, dan helper riwayat sampel di memori. Tidak ada database, tidak ada dependency baru.

**Tech Stack:** Node 22, TypeScript 5, Fastify 5, React 19, TanStack Query 5, Tailwind 4, Vitest 5.

**Spec:** `docs/superpowers/specs/2026-11-18-server-monitoring-design.md`

## Global Constraints

- Tanpa dependency baru; hanya modul bawaan Node (`node:os`, `node:fs/promises`, `node:child_process`).
- `/api/system` dilindungi sesi yang sama dengan `/api/*` lain; tanpa cache server dan mengirim `cache-control: no-store`.
- Snapshot live: polling 5 detik hanya selama Dashboard ter-mount; maksimal 60 sampel CPU (5 menit) di memori browser, hilang saat reload.
- Tidak ada database, riwayat server, alerting, atau aksi tulis (start/stop/restart PM2).
- Timeout `pm2 jlist`: 3000 ms. PM2 tidak tersedia bukan error endpoint: `available: false` + pesan Indonesia.
- Semua copy UI bahasa Indonesia. Nilai tidak diketahui tampil `—`, bukan `0`.
- Ambang warna pemakaian: `<70%` hijau, `<90%` kuning, `≥90%` merah.
- Node `>=20`, pnpm `12.21.0`; perintah test memakai Vitest yang sudah terpasang.
- Setiap task di-commit sendiri; jangan gabungkan commit antar-task.

## Review Focus

1. **PM2 tidak terpasang / tidak ada di PATH** → endpoint tetap 200, metrik lain tampil, panel proses menulis "PM2 tidak terdeteksi". Test: Task 1 (reader ENOENT), Task 3 (sampler degrade), Task 4 (route 200).
2. **Request pertama setelah server start** → `cpu.usagePercent` `null`, UI `—`, tidak ada pembagian nol. Test: Task 2 (tracker sampel pertama), Task 4 (fixture `null`).
3. **`statfs` gagal / disk tidak terbaca** → `disk: null`, kartu Disk `—` + "tidak tersedia", metrik lain utuh. Test: Task 3.
4. **Output `pm2 jlist` kotor** (teks pembuka, entri rusak, proses tanpa `monit`) → parser mengambil array JSON, melewati entri tanpa nama, mengisi field hilang dengan 0/`unknown`, tidak crash. Test: Task 1.
5. **Angka nol / tidak valid di UI** (`totalBytes` 0, `null`, negatif) → helper mengembalikan `—`/`null`, tidak pernah `NaN`, `Infinity`, atau `0%` palsu. Test: Task 5 dan Task 6.

---

## File Structure

**Dibuat — server**

- `apps/server/src/system/cpu.ts` — matematika waktu CPU dan tracker delta antar-request.
- `apps/server/src/system/pm2.ts` — eksekusi `pm2 jlist`, ekstraksi JSON, normalisasi baris.
- `apps/server/src/system/sampler.ts` — perakitan satu `SystemMetrics`.
- `apps/server/src/routes/system.ts` — endpoint `/api/system`.
- Test berdampingan: `cpu.test.ts`, `pm2.test.ts`, `sampler.test.ts`, `routes/system.test.ts`.

**Diubah — server/shared**

- `packages/shared/src/types.ts` — `ServiceRow`, `SystemMetrics`.
- `apps/server/src/app.ts` — opsi `system` dan registrasi route.

**Dibuat — web**

- `apps/web/src/components/Sparkline.tsx` — SVG polyline tipis.
- `apps/web/src/sections/ServerSection.tsx` — kartu metrik + tabel PM2.
- `apps/web/src/lib/history.ts` — riwayat sampel dan titik sparkline (murni).
- Test: `apps/web/src/lib/history.test.ts`.

**Diubah — web**

- `apps/web/src/api/queries.ts` — `useSystem()`.
- `apps/web/src/lib/format.ts` + `format.test.ts` — `formatBytes`, `formatUptime`, `usedPercent`, `usageTone`.
- `apps/web/src/sections/DashboardPage.tsx` — susun ulang agar section Server selalu tampil.
- `README.md` — catatan monitoring.

---

### Task 1: Tipe shared + pembaca PM2

**Files:**
- Modify: `packages/shared/src/types.ts`
- Create: `apps/server/src/system/pm2.ts`
- Test: `apps/server/src/system/pm2.test.ts`

**Interfaces:**
- Consumes: tidak ada.
- Produces: `ServiceRow`, `SystemMetrics` dari `@skydeck/shared`; `Pm2Result = SystemMetrics['pm2']`; `parsePm2List(raw: string, now?: number): ServiceRow[]`; `readPm2Services(deps?: Pm2Deps): Promise<Pm2Result>`; `Pm2Deps = { exec?, now?, bin? }`.

- [ ] **Step 1: Tambahkan tipe shared**

Di `packages/shared/src/types.ts`, tambahkan (setelah `DomainEntry`):

```ts
export interface ServiceRow {
  name: string;
  status: string;
  restarts: number;
  memoryBytes: number;
  cpu: number;
  uptimeMs: number | null;
}

export interface SystemMetrics {
  sampledAt: string;
  hostname: string;
  platform: string;
  uptimeSeconds: number;
  cpu: {
    usagePercent: number | null;
    cores: number;
    load: [number, number, number] | null;
  };
  memory: { totalBytes: number; usedBytes: number };
  disk: { path: string; totalBytes: number; usedBytes: number } | null;
  pm2: { available: boolean; services: ServiceRow[]; error: string | null };
}
```

- [ ] **Step 2: Tulis test PM2 yang gagal**

`apps/server/src/system/pm2.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { parsePm2List, readPm2Services } from './pm2.js';

const now = 1_700_000_060_000;

const raw = JSON.stringify([
  {
    name: 'skydeck',
    pm2_env: { status: 'online', restart_time: 3, pm_uptime: 1_700_000_000_000 },
    monit: { memory: 104_857_600, cpu: 2.5 },
  },
  {
    name: 'worker',
    pm2_env: { status: 'errored', restart_time: 17, pm_uptime: 0 },
    monit: { memory: 0, cpu: 0 },
  },
]);

describe('parsePm2List', () => {
  it('memetakan proses PM2 ke ServiceRow', () => {
    const rows = parsePm2List(raw, now);
    expect(rows).toEqual([
      {
        name: 'skydeck',
        status: 'online',
        restarts: 3,
        memoryBytes: 104_857_600,
        cpu: 2.5,
        uptimeMs: 60_000,
      },
      {
        name: 'worker',
        status: 'errored',
        restarts: 17,
        memoryBytes: 0,
        cpu: 0,
        uptimeMs: null,
      },
    ]);
  });

  it('mengabaikan teks sebelum JSON', () => {
    expect(parsePm2List(`>> In-memory PM2 is out-of-date\n${raw}`, now)).toHaveLength(2);
  });

  it('melewati entri tanpa nama dan mengisi field hilang', () => {
    const dirty = JSON.stringify([
      null,
      'bukan objek',
      { name: '' },
      { name: 'polos', pm2_env: {}, monit: {} },
    ]);
    expect(parsePm2List(dirty, now)).toEqual([
      {
        name: 'polos',
        status: 'unknown',
        restarts: 0,
        memoryBytes: 0,
        cpu: 0,
        uptimeMs: null,
      },
    ]);
  });

  it('melempar saat output bukan JSON', () => {
    expect(() => parsePm2List('bukan json', now)).toThrow();
  });
});

describe('readPm2Services', () => {
  it('menandai PM2 tidak terdeteksi saat ENOENT', async () => {
    const result = await readPm2Services({
      exec: async () => {
        throw Object.assign(new Error('spawn pm2 ENOENT'), { code: 'ENOENT' });
      },
    });
    expect(result).toEqual({
      available: false,
      services: [],
      error: 'PM2 tidak terdeteksi',
    });
  });

  it('menandai gagal baca untuk error lain', async () => {
    const result = await readPm2Services({
      exec: async () => {
        throw new Error('timeout');
      },
    });
    expect(result).toEqual({
      available: false,
      services: [],
      error: 'Tidak bisa membaca status PM2',
    });
  });

  it('mengembalikan daftar saat pm2 menjawab', async () => {
    const result = await readPm2Services({ exec: async () => ({ stdout: raw }), now: () => now });
    expect(result.available).toBe(true);
    expect(result.services).toHaveLength(2);
    expect(result.error).toBeNull();
  });

  it('menganggap output rusak sebagai tidak tersedia', async () => {
    const result = await readPm2Services({ exec: async () => ({ stdout: 'rusak' }), now: () => now });
    expect(result.available).toBe(false);
    expect(result.error).toBe('Tidak bisa membaca status PM2');
  });
});
```

- [ ] **Step 3: Jalankan test, pastikan gagal**

Run: `pnpm --filter @skydeck/server exec vitest run src/system/pm2.test.ts`
Expected: FAIL karena `./pm2.js` belum ada.

- [ ] **Step 4: Implementasikan `pm2.ts`**

Buat `apps/server/src/system/pm2.ts` dengan signature di atas. Ketentuan:

- `defaultExec` membungkus `execFile(bin, ['jlist'], { timeout: 3000, maxBuffer: 5 * 1024 * 1024, windowsHide: true })` dalam Promise; reject saat error.
- `bin = deps.bin ?? process.env.PM2_BIN ?? 'pm2'`.
- `parsePm2List` mengambil substring dari `[` pertama sampai `]` terakhir, `JSON.parse`, lalu `flatMap` entri objek bernama non-kosong.
- Angka hanya diterima bila `typeof value === 'number' && Number.isFinite(value)`, selain itu `0`.
- Status: string non-kosong dari `pm2_env.status`, selain itu `'unknown'`.
- `uptimeMs = pm_uptime > 0 ? Math.max(0, now - pm_uptime) : null`.
- `readPm2Services` menangkap semua error; `ENOENT` → `'PM2 tidak terdeteksi'`, lainnya → `'Tidak bisa membaca status PM2'`.
- `Pm2Result` didefinisikan sebagai `SystemMetrics['pm2']` agar tidak ada dua bentuk data.

- [ ] **Step 5: Jalankan test, pastikan lulus**

Run: `pnpm --filter @skydeck/server exec vitest run src/system/pm2.test.ts`
Expected: PASS (semua test).

- [ ] **Step 6: Build shared, typecheck, lalu commit**

Server membaca deklarasi `@skydeck/shared` dari `packages/shared/dist`, jadi rebuild dulu:

Run: `pnpm --filter @skydeck/shared build`
Expected: `dist` berisi `SystemMetrics` dan `ServiceRow`.

Run: `pnpm --filter @skydeck/shared typecheck && pnpm --filter @skydeck/server typecheck`
Expected: exit 0.

```bash
git add packages/shared/src/types.ts apps/server/src/system/pm2.ts apps/server/src/system/pm2.test.ts
git commit -m "feat(server): add shared system types and PM2 reader"
```

---

### Task 2: Matematika CPU

**Files:**
- Create: `apps/server/src/system/cpu.ts`
- Test: `apps/server/src/system/cpu.test.ts`

**Interfaces:**
- Consumes: `node:os` tipe `CpuInfo`.
- Produces: `CpuTimes = { idle: number; total: number }`; `summarizeCpus(cpus: CpuInfo[]): CpuTimes`; `cpuUsagePercent(previous: CpuTimes, current: CpuTimes): number | null`; `CpuTracker = { read(cpus: CpuInfo[]): number | null }`; `createCpuTracker(): CpuTracker`.

- [ ] **Step 1: Tulis test yang gagal**

`apps/server/src/system/cpu.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import type { CpuInfo } from 'node:os';
import { cpuUsagePercent, createCpuTracker, summarizeCpus } from './cpu.js';

function cpu(times: Partial<CpuInfo['times']>): CpuInfo {
  return {
    model: 'test',
    speed: 1000,
    times: { user: 0, nice: 0, sys: 0, idle: 0, irq: 0, ...times },
  };
}

describe('summarizeCpus', () => {
  it('menjumlahkan idle dan seluruh waktu CPU', () => {
    const result = summarizeCpus([
      cpu({ user: 100, sys: 50, idle: 200 }),
      cpu({ user: 50, sys: 25, idle: 100 }),
    ]);
    expect(result).toEqual({ idle: 300, total: 525 });
  });
});

describe('cpuUsagePercent', () => {
  it('menghitung 50 persen dari delta', () => {
    expect(cpuUsagePercent({ idle: 100, total: 400 }, { idle: 150, total: 500 })).toBe(50);
  });

  it('mengembalikan null saat tidak ada delta', () => {
    expect(cpuUsagePercent({ idle: 100, total: 400 }, { idle: 100, total: 400 })).toBeNull();
  });

  it('membatasi hasil ke 0 sampai 100', () => {
    expect(cpuUsagePercent({ idle: 100, total: 400 }, { idle: 50, total: 500 })).toBe(100);
    expect(cpuUsagePercent({ idle: 100, total: 400 }, { idle: 700, total: 500 })).toBe(0);
  });
});

describe('createCpuTracker', () => {
  it('sampel pertama null, sampel kedua memakai delta', () => {
    let idle = 100;
    let total = 400;
    const tracker = createCpuTracker();

    expect(tracker.read([cpu({ idle, user: total - idle })])).toBeNull();

    idle = 150;
    total = 500;
    expect(tracker.read([cpu({ idle, user: total - idle })])).toBe(50);
  });
});
```

- [ ] **Step 2: Jalankan test, pastikan gagal**

Run: `pnpm --filter @skydeck/server exec vitest run src/system/cpu.test.ts`
Expected: FAIL karena `./cpu.js` belum ada.

- [ ] **Step 3: Implementasikan `cpu.ts`**

- `summarizeCpus`: jumlahkan `times.idle`; total = jumlah seluruh nilai `times` (user, nice, sys, idle, irq).
- `cpuUsagePercent`: `100 - (idleDelta / totalDelta) * 100`, dibulatkan dengan `Math.round`, di-clamp 0–100; `totalDelta <= 0` → `null`.
- `createCpuTracker`: simpan `CpuTimes` sebelumnya di closure; `read` mengembalikan `null` pada panggilan pertama, lalu memakai delta dan menyimpan nilai terbaru.

- [ ] **Step 4: Jalankan test, pastikan lulus**

Run: `pnpm --filter @skydeck/server exec vitest run src/system/cpu.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/server/src/system/cpu.ts apps/server/src/system/cpu.test.ts
git commit -m "feat(server): add CPU delta sampling"
```

---

### Task 3: Sampler `SystemMetrics`

**Files:**
- Create: `apps/server/src/system/sampler.ts`
- Test: `apps/server/src/system/sampler.test.ts`

**Interfaces:**
- Consumes: `ServiceRow`, `SystemMetrics`; `createCpuTracker`, `CpuTracker`; `readPm2Services`, `Pm2Result`.
- Produces: `SamplerDeps = { cpus?, tracker?, pm2?, statfs?, now? }`; `SystemSampler = { sample(): Promise<SystemMetrics> }`; `createSystemSampler(deps?: SamplerDeps): SystemSampler`.

- [ ] **Step 1: Tulis test yang gagal**

`apps/server/src/system/sampler.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { createSystemSampler } from './sampler.js';

const emptyPm2 = { available: true as const, services: [], error: null };

describe('createSystemSampler', () => {
  it('menghitung disk dari statfs dan memakai tracker CPU', async () => {
    const sampler = createSystemSampler({
      cpus: () => [],
      tracker: { read: () => 42 },
      pm2: async () => emptyPm2,
      statfs: async () => ({ bsize: 4096, blocks: 1000, bavail: 250 }),
      now: () => Date.parse('2026-11-18T10:00:00Z'),
    });

    const metrics = await sampler.sample();

    expect(metrics.sampledAt).toBe('2026-11-18T10:00:00.000Z');
    expect(metrics.cpu.usagePercent).toBe(42);
    expect(metrics.cpu.cores).toBe(0);
    expect(metrics.disk).toEqual({
      path: process.cwd(),
      totalBytes: 4_096_000,
      usedBytes: 3_072_000,
    });
    expect(metrics.memory.totalBytes).toBeGreaterThan(0);
    expect(metrics.memory.usedBytes).toBeLessThanOrEqual(metrics.memory.totalBytes);
    expect(metrics.uptimeSeconds).toBeGreaterThanOrEqual(0);
  });

  it('mengembalikan disk null saat statfs gagal', async () => {
    const sampler = createSystemSampler({
      cpus: () => [],
      tracker: { read: () => null },
      pm2: async () => emptyPm2,
      statfs: async () => {
        throw new Error('tidak didukung');
      },
    });

    const metrics = await sampler.sample();
    expect(metrics.disk).toBeNull();
    expect(metrics.cpu.usagePercent).toBeNull();
  });

  it('menurunkan PM2 yang melempar error menjadi available false', async () => {
    const sampler = createSystemSampler({
      cpus: () => [],
      tracker: { read: () => 10 },
      pm2: async () => {
        throw new Error('boom');
      },
      statfs: async () => ({ bsize: 1, blocks: 1, bavail: 1 }),
    });

    const metrics = await sampler.sample();
    expect(metrics.pm2).toEqual({
      available: false,
      services: [],
      error: 'Tidak bisa membaca status PM2',
    });
  });
});
```

- [ ] **Step 2: Jalankan test, pastikan gagal**

Run: `pnpm --filter @skydeck/server exec vitest run src/system/sampler.test.ts`
Expected: FAIL karena `./sampler.js` belum ada.

- [ ] **Step 3: Implementasikan `sampler.ts`**

- Default dep: `cpus = () => os.cpus()`, `tracker = createCpuTracker()`, `pm2 = () => readPm2Services()`, `statfs`, `now = Date.now`.
- Tiap `sample()`: baca `cpus` sekali; `usagePercent = tracker.read(cpus)`; jalankan PM2 dan disk paralel dengan `Promise.all`; PM2 rejection di-catch menjadi `{ available: false, services: [], error: 'Tidak bisa membaca status PM2' }`.
- RAM: `totalBytes = os.totalmem()`, `usedBytes = Math.max(0, total - os.freemem())`.
- Load: `os.loadavg()`; `null` bila `os.platform() === 'win32'`, selain itu tuple tiga angka (fallback `?? 0`).
- Disk: `statfs(process.cwd())`, `total = bsize * blocks`, `used = total - bsize * bavail` (clamp ≥0), error → `null`.
- Field lain: `hostname`, `platform`, `uptimeSeconds = os.uptime()`, `sampledAt` dari `new Date(now()).toISOString()`.

- [ ] **Step 4: Jalankan test, pastikan lulus**

Run: `pnpm --filter @skydeck/server exec vitest run src/system/sampler.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/server/src/system/sampler.ts apps/server/src/system/sampler.test.ts
git commit -m "feat(server): assemble live system metrics snapshot"
```

---

### Task 4: Route `/api/system`

**Files:**
- Create: `apps/server/src/routes/system.ts`
- Modify: `apps/server/src/app.ts`
- Test: `apps/server/src/routes/system.test.ts`

**Interfaces:**
- Consumes: `SystemMetrics`; `SystemSampler`; `buildApp`.
- Produces: `registerSystem(app, { sample })`; opsi `buildApp({ system?: SystemSampler })`; response `{ ok: true, data: SystemMetrics, fetchedAt }` dengan header `cache-control: no-store`.

- [ ] **Step 1: Tulis test yang gagal**

`apps/server/src/routes/system.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import type { SystemMetrics } from '@skydeck/shared';
import { buildApp } from '../app.js';
import type { Config } from '../env.js';
import type { Providers } from '../providers/index.js';
import { signSession } from '../auth/session.js';

const config: Config = {
  port: 3000,
  host: '127.0.0.1',
  vercelToken: 'v',
  supabaseToken: 's',
  cloudflareToken: 'c',
  cacheTtlMs: 300_000,
  domainsCacheTtlMs: 43_200_000,
  domainsFile: './domains.json',
  authUsername: 'admin',
  authPasswordHash: 'hash',
  authSecret: 'x'.repeat(32),
  authSessionDays: 7,
};

const headers = {
  cookie: `sd_session=${signSession(
    { sub: 'admin', exp: Math.floor(Date.now() / 1000) + 60 },
    config.authSecret,
  )}`,
};

const providers: Providers = {
  vercel: async () => [],
  supabase: async () => [],
  cloudflare: async () => ({ zones: [], records: [] }),
  domains: async () => [],
};

const fixture: SystemMetrics = {
  sampledAt: '2026-11-18T10:00:00.000Z',
  hostname: 'vps',
  platform: 'linux',
  uptimeSeconds: 3600,
  cpu: { usagePercent: null, cores: 2, load: [0.1, 0.2, 0.3] },
  memory: { totalBytes: 1000, usedBytes: 400 },
  disk: { path: '/srv', totalBytes: 2000, usedBytes: 500 },
  pm2: { available: false, services: [], error: 'PM2 tidak terdeteksi' },
};

function appWith(sample: () => Promise<SystemMetrics>) {
  return buildApp({ config, providers, system: { sample } });
}

describe('/api/system', () => {
  it('menolak request tanpa sesi', async () => {
    const app = appWith(async () => fixture);
    const res = await app.inject({ method: 'GET', url: '/api/system' });

    expect(res.statusCode).toBe(401);
    await app.close();
  });

  it('mengembalikan snapshot dengan no-store', async () => {
    const app = appWith(async () => fixture);
    const res = await app.inject({ method: 'GET', url: '/api/system', headers });
    const body = res.json();

    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(body).toEqual({ ok: true, data: fixture, fetchedAt: body.fetchedAt });
    expect(Number.isNaN(Date.parse(body.fetchedAt))).toBe(false);
    await app.close();
  });

  it('membalas 500 saat sampler melempar error', async () => {
    const app = appWith(async () => {
      throw new Error('boom');
    });
    const res = await app.inject({ method: 'GET', url: '/api/system', headers });

    expect(res.statusCode).toBe(500);
    expect(res.json()).toEqual({
      ok: false,
      error: { code: 'internal', message: 'Terjadi kesalahan' },
    });
    await app.close();
  });
});
```

- [ ] **Step 2: Jalankan test, pastikan gagal**

Run: `pnpm --filter @skydeck/server exec vitest run src/routes/system.test.ts`
Expected: FAIL — route belum terdaftar / opsi `system` belum ada.

- [ ] **Step 3: Implementasikan route dan wiring**

- `apps/server/src/routes/system.ts`: `registerSystem(app, { sample })` mendaftarkan `GET /api/system`; set `reply.header('cache-control', 'no-store')`; return `{ ok: true, data: await sample(), fetchedAt: new Date().toISOString() }`.
- `apps/server/src/app.ts`: tambah `system?: SystemSampler` ke `BuildAppOptions`; `const sampler = opts.system ?? createSystemSampler();`; `registerSystem(app, { sample: () => sampler.sample() });` setelah route platform.
- Jangan menambahkan `/api/system` ke `PUBLIC_PATHS`; guard global sudah melindunginya.

- [ ] **Step 4: Jalankan test, pastikan lulus**

Run: `pnpm --filter @skydeck/server exec vitest run src/routes/system.test.ts`
Expected: PASS.

- [ ] **Step 5: Jalankan seluruh test server**

Run: `pnpm --filter @skydeck/server test`
Expected: seluruh test lulus (test lama tetap hijau).

- [ ] **Step 6: Commit**

```bash
git add apps/server/src/routes/system.ts apps/server/src/routes/system.test.ts apps/server/src/app.ts
git commit -m "feat(server): expose protected live system endpoint"
```

---

### Task 5: Helper format web

**Files:**
- Modify: `apps/web/src/lib/format.ts`
- Test: `apps/web/src/lib/format.test.ts`

**Interfaces:**
- Consumes: `Tone` yang sudah ada.
- Produces: `formatBytes(value: number | null | undefined): string`; `formatUptime(seconds: number | null): string`; `usedPercent(used: number, total: number): number | null`; `usageTone(percent: number | null): Tone`.

- [ ] **Step 1: Tambahkan test yang gagal**

Di `apps/web/src/lib/format.test.ts`, perluas import dan tambahkan:

```ts
import {
  expiryTone,
  formatBytes,
  formatDays,
  formatUptime,
  timeAgo,
  usageTone,
  usedPercent,
} from './format.js';

describe('formatBytes', () => {
  it('menulis byte tanpa desimal', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
  });

  it('memakai satuan dan desimal koma', () => {
    expect(formatBytes(1536)).toBe('1,5 KB');
    expect(formatBytes(1024 ** 3)).toBe('1 GB');
  });

  it('tanda pisah untuk nilai tidak valid', () => {
    expect(formatBytes(null)).toBe('—');
    expect(formatBytes(undefined)).toBe('—');
    expect(formatBytes(-1)).toBe('—');
  });
});

describe('formatUptime', () => {
  it('menulis menit, jam, dan hari', () => {
    expect(formatUptime(59)).toBe('<1 mnt');
    expect(formatUptime(90)).toBe('1 mnt');
    expect(formatUptime(3660)).toBe('1 jam 1 mnt');
    expect(formatUptime(86400)).toBe('1 hari');
    expect(formatUptime(90000)).toBe('1 hari 1 jam');
  });

  it('tanda pisah untuk nilai tidak valid', () => {
    expect(formatUptime(null)).toBe('—');
    expect(formatUptime(Number.NaN)).toBe('—');
  });
});

describe('usedPercent', () => {
  it('membulatkan persentase', () => {
    expect(usedPercent(50, 100)).toBe(50);
    expect(usedPercent(1, 3)).toBe(33);
  });

  it('null saat total tidak masuk akal', () => {
    expect(usedPercent(1, 0)).toBeNull();
    expect(usedPercent(1, -10)).toBeNull();
  });

  it('membatasi 0 sampai 100', () => {
    expect(usedPercent(120, 100)).toBe(100);
    expect(usedPercent(-5, 100)).toBe(0);
  });
});

describe('usageTone', () => {
  it('hijau di bawah 70', () => {
    expect(usageTone(69)).toBe('ok');
    expect(usageTone(0)).toBe('ok');
  });

  it('kuning 70 sampai 89', () => {
    expect(usageTone(70)).toBe('warn');
    expect(usageTone(89)).toBe('warn');
  });

  it('merah 90 ke atas', () => {
    expect(usageTone(90)).toBe('danger');
    expect(usageTone(100)).toBe('danger');
  });

  it('unknown saat null', () => {
    expect(usageTone(null)).toBe('unknown');
  });
});
```

- [ ] **Step 2: Jalankan test, pastikan gagal**

Run: `pnpm --filter @skydeck/web exec vitest run src/lib/format.test.ts`
Expected: FAIL — helper belum diekspor.

- [ ] **Step 3: Implementasikan helper**

- `formatBytes`: `—` untuk `null`/`undefined`/non-finite/negatif. Satuan `['B','KB','MB','GB','TB']`, bagi 1024 selama `>= 1024`. Desimal: 0 untuk B atau nilai `>= 100`, selain itu 1; format dengan `Intl.NumberFormat('id-ID', { maximumFractionDigits })`.
- `formatUptime`: `—` untuk null/non-finite/negatif. `<60` → `'<1 mnt'`; `<3600` → `'{m} mnt'`; `<86400` → jam (+ menit bila ada); selebihnya hari (+ jam bila ada).
- `usedPercent`: `null` bila total non-finite atau `<= 0`; `used/total*100`, `Math.round`, clamp 0–100.
- `usageTone`: `null` → `'unknown'`; `<70` → `'ok'`; `<90` → `'warn'`; sisanya `'danger'`.

- [ ] **Step 4: Jalankan test, pastikan lulus**

Run: `pnpm --filter @skydeck/web exec vitest run src/lib/format.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/lib/format.ts apps/web/src/lib/format.test.ts
git commit -m "feat(web): add server metric formatting helpers"
```

---

### Task 6: Riwayat sampel + Sparkline

**Files:**
- Create: `apps/web/src/lib/history.ts`
- Test: `apps/web/src/lib/history.test.ts`
- Create: `apps/web/src/components/Sparkline.tsx`

**Interfaces:**
- Consumes: tidak ada.
- Produces: `HISTORY_LIMIT = 60`; `appendSample(samples: number[], value: number | null, limit?: number): number[]`; `sparklinePoints(values: number[], width: number, height: number, max?: number): string`; `Sparkline({ values, label })`.

- [ ] **Step 1: Tulis test yang gagal**

`apps/web/src/lib/history.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { HISTORY_LIMIT, appendSample, sparklinePoints } from './history.js';

describe('appendSample', () => {
  it('menambah sampel di akhir', () => {
    expect(appendSample([1, 2], 3)).toEqual([1, 2, 3]);
  });

  it('mengabaikan null dan NaN', () => {
    expect(appendSample([1], null)).toEqual([1]);
    expect(appendSample([1], Number.NaN)).toEqual([1]);
  });

  it('menyimpan maksimal 60 sampel terbaru', () => {
    const samples = Array.from({ length: HISTORY_LIMIT }, (_, index) => index);
    const next = appendSample(samples, 60);
    expect(next).toHaveLength(HISTORY_LIMIT);
    expect(next[0]).toBe(1);
    expect(next.at(-1)).toBe(60);
  });

  it('menghormati limit kustom', () => {
    expect(appendSample([1, 2, 3], 4, 2)).toEqual([3, 4]);
  });
});

describe('sparklinePoints', () => {
  it('string kosong saat kurang dari dua titik', () => {
    expect(sparklinePoints([], 100, 28)).toBe('');
    expect(sparklinePoints([50], 100, 28)).toBe('');
  });

  it('garis datar di tengah untuk 50 persen', () => {
    expect(sparklinePoints([50, 50], 100, 28)).toBe('0.00,14.00 100.00,14.00');
  });

  it('memetakan 0 ke bawah dan 100 ke atas', () => {
    expect(sparklinePoints([0, 100], 100, 28)).toBe('0.00,28.00 100.00,0.00');
  });

  it('membatasi nilai di luar 0 sampai 100', () => {
    expect(sparklinePoints([150, -10], 100, 28)).toBe('0.00,0.00 100.00,28.00');
  });

  it('string kosong saat max tidak valid', () => {
    expect(sparklinePoints([10, 20], 100, 28, 0)).toBe('');
  });
});
```

- [ ] **Step 2: Jalankan test, pastikan gagal**

Run: `pnpm --filter @skydeck/web exec vitest run src/lib/history.test.ts`
Expected: FAIL karena `./history.js` belum ada.

- [ ] **Step 3: Implementasikan `history.ts` dan `Sparkline.tsx`**

- `appendSample`: nilai `null`/non-finite dikembalikan apa adanya (array lama); selain itu salin array, tambah nilai, potong dari depan bila melebihi `limit`.
- `sparklinePoints`: `''` bila `< 2` nilai atau `max <= 0`; `step = width / (values.length - 1)`; clamp nilai 0..`max`; `y = height - (value / max) * height`; hasil `x.toFixed(2) + ',' + y.toFixed(2)` digabung spasi.
- `Sparkline`: render `<div className="mt-2 h-7 text-[11px] text-muted">Mengumpulkan tren…</div>` bila points kosong; selain itu `<svg viewBox="0 0 100 28" preserveAspectRatio="none" role="img" aria-label={label} className="mt-2 h-7 w-full text-accent">` berisi `<polyline points={...} fill="none" stroke="currentColor" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />`.

- [ ] **Step 4: Jalankan test dan typecheck**

Run: `pnpm --filter @skydeck/web exec vitest run src/lib/history.test.ts`
Expected: PASS.

Run: `pnpm --filter @skydeck/web typecheck`
Expected: exit 0.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/lib/history.ts apps/web/src/lib/history.test.ts apps/web/src/components/Sparkline.tsx
git commit -m "feat(web): add in-memory sparkline history"
```

---

### Task 7: Hook, section Server, dan wiring Dashboard

**Files:**
- Modify: `apps/web/src/api/queries.ts`
- Create: `apps/web/src/sections/ServerSection.tsx`
- Modify: `apps/web/src/sections/DashboardPage.tsx`

**Interfaces:**
- Consumes: `SystemMetrics`, `ServiceRow`; `fetchApi`; `appendSample`, `Sparkline`; `formatBytes`, `formatUptime`, `usedPercent`, `usageTone`, `timeAgo`.
- Produces: `useSystem()`; `ServerSection()`.

- [ ] **Step 1: Tambahkan `useSystem`**

Di `apps/web/src/api/queries.ts` tambahkan import `SystemMetrics` dan:

```ts
export function useSystem() {
  return useQuery({
    queryKey: ['system'],
    queryFn: () => fetchApi<SystemMetrics>('/api/system'),
    refetchInterval: 5000,
    staleTime: 0,
    retry: false,
  });
}
```

Tidak memakai `shape()` dan tidak menerima `force`: data selalu live dan `force` tidak relevan. Jangan pasang hook ini di Appbar — polling harus berhenti saat Dashboard ditinggal.

- [ ] **Step 2: Buat `ServerSection.tsx`**

Struktur yang harus dihasilkan:

1. `useSystem()`; `metrics = data?.ok ? data.data : null`.
2. State `cpuHistory` + `useEffect` yang menambah `metrics.cpu.usagePercent` setiap objek `metrics` berubah (setiap polling menghasilkan `sampledAt` baru). Bergantung pada `metrics`, bukan pada nilai persen, supaya dua sampel bernilai sama tetap tercatat.
3. Render:
   - Header `h2` "Server" bergaya heading section yang ada + `hostname · diperbarui {timeAgo(sampledAt)}` bila ada data.
   - `data === undefined` → empat kartu pulse (`card h-[104px] motion-safe:animate-pulse bg-track/40`).
   - `data.ok === false` → `<SectionError message={data.error.message} onRetry={...} />` di dalam section.
   - Empat kartu: **CPU**, **RAM**, **Disk**, **Uptime**.
     - CPU: nilai `usagePercent` + `%` atau `—`; detail `{cores} core` + ` · load {load[0].toFixed(2)}` bila load tidak null; bar persen + `<Sparkline values={cpuHistory} label="Tren pemakaian CPU 5 menit terakhir" />`.
     - RAM: nilai `usedPercent(...)` + `%` atau `—`; detail `{formatBytes(used)} / {formatBytes(total)}`; bar.
     - Disk: `null` → nilai `—`, detail "tidak tersedia", tanpa bar; selain itu persen + `formatBytes(used) / formatBytes(total)` + bar.
     - Uptime: `formatUptime(uptimeSeconds)`; detail `platform`.
     - Bar: track `h-1.5 rounded-full bg-track`, isi `h-full rounded-full` dengan warna dari `usageTone` (`bg-ok` / `bg-warn` / `bg-danger` / `bg-muted/40`), lebar `${percent}%`. Tidak dirender bila persen `null`.
   - Tabel **Proses PM2** di kartu `overflow-hidden`:
     - Header kartu: "Proses PM2" + jumlah proses.
     - `pm2.available === false` → paragraf `{pm2.error ?? 'PM2 tidak terdeteksi'}`.
     - `available` dan `services.length === 0` → "Tidak ada proses PM2."
     - Selain itu tabel dengan kolom Nama (font-mono), Status (dot + label), Restart, Memori, CPU, Umur. Bungkus dengan `overflow-x-auto`.
     - Status map: `online` → `bg-ok`/"online", `launching` → `bg-warn`/"start", `stopping` → `bg-warn`/"stop", `stopped` → `bg-muted`/"berhenti", `errored` → `bg-danger`/"error"; status lain → `bg-muted` + teks status mentah (fallback "tidak diketahui").
     - Memori `formatBytes(service.memoryBytes)`, CPU `{Math.round(service.cpu)}%`, Umur `service.uptimeMs === null ? '—' : formatUptime(service.uptimeMs / 1000)`.
     - `key` baris memakai `${service.name}-${index}`.
4. Angka selalu `tabular-nums`; kartu memakai kelas `card` yang sudah ada.

- [ ] **Step 3: Susun ulang `DashboardPage.tsx`**

Target urutan render di dalam `<div className="space-y-4">`:

1. Header halaman (tidak berubah).
2. `nothingLoaded ? <Skeleton /> : allFailed ? <SectionError ... /> : <> grid KPI + attention </>`.
3. `<ServerSection />` — **selalu**, di luar kondisional platform.
4. Grid dua grafik platform hanya bila `!nothingLoaded && !allFailed`.

Pindahkan blok grid grafik keluar dari fragmen sukses agar section Server berada di antara panel "Perlu perhatian" dan grafik platform. Jangan mengubah isi KPI, donut, atau bar list. Tambahkan `import { ServerSection } from './ServerSection.js';`.

- [ ] **Step 4: Verifikasi web**

Run: `pnpm --filter @skydeck/web test`
Expected: seluruh test web lulus.

Run: `pnpm --filter @skydeck/web typecheck`
Expected: exit 0.

Run: `pnpm --filter @skydeck/web build`
Expected: build sukses, tidak ada error TypeScript/Vite.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/api/queries.ts apps/web/src/sections/ServerSection.tsx apps/web/src/sections/DashboardPage.tsx
git commit -m "feat(web): show live server metrics on dashboard"
```

---

### Task 8: README dan verifikasi akhir

**Files:**
- Modify: `README.md`

- [ ] **Step 1: Dokumentasikan monitoring**

Tambahkan subsection "Monitoring server" (di bawah "Perilaku penting" atau sesudahnya) yang menjelaskan:

- Section Server di Dashboard memperbarui data tiap 5 detik selama Dashboard terbuka; tidak ada cache dan tidak ada riwayat di server.
- `/api/system` butuh sesi; sumbernya `os.cpus()` (delta antar-polling), `os.totalmem()`/`os.freemem()`, `statfs`, dan `pm2 jlist`.
- PM2 harus ada di `PATH` user yang menjalankan Skydeck; bila tidak, panel menulis "PM2 tidak terdeteksi" dan metrik lain tetap tampil.
- Sparkline CPU 5 menit hanya hidup di browser dan hilang saat reload.
- RAM dihitung `total - free`, jadi cache Linux ikut terhitung terpakai.

- [ ] **Step 2: Verifikasi seluruh repo**

Run: `pnpm test`
Expected: semua paket lulus.

Run: `pnpm typecheck`
Expected: exit 0.

Run: `pnpm build`
Expected: shared, web, dan server selesai tanpa error.

- [ ] **Step 3: Smoke test live tanpa PM2**

Dari root repo:

```bash
node apps/server/dist/index.js
```

Di terminal lain, login memakai kredensial dev lokal lalu minta snapshot:

```bash
curl -s -i -c /tmp/skydeck-cookies -X POST http://127.0.0.1:3000/api/auth/login \
  -H 'content-type: application/json' \
  -d '{"username":"<AUTH_USERNAME>","password":"<password dev>"}'

curl -s -b /tmp/skydeck-cookies http://127.0.0.1:3000/api/system
```

Expected di mesin ini (PM2 tidak terpasang):

- Login 200 dan cookie `sd_session` HttpOnly.
- `/api/system` 200, `cache-control: no-store`, `ok: true`.
- `data.cpu.cores > 0`, `data.memory.totalBytes > 0`, `data.uptimeSeconds > 0`.
- `data.cpu.usagePercent` bernilai `null` pada panggilan pertama.
- `data.pm2.available === false` dengan pesan "PM2 tidak terdeteksi".
- Panggilan kedua (setelah beberapa detik) memberi `cpu.usagePercent` angka 0–100.

Hentikan server setelah selesai. Di VPS dengan PM2, ulangi dan pastikan `pm2.available === true` serta daftar proses terisi.

- [ ] **Step 4: Commit**

```bash
git add README.md
git commit -m "docs: document server monitoring"
```

---

## Catatan eksekusi

- Jangan menambah test komponen React; proyek belum punya DOM test environment. Logika yang bisa salah sudah dipindah ke helper murni (Task 1–6).
- Bila `Intl.NumberFormat('id-ID')` menghasilkan spasi non-breaking pada mesin tertentu, sesuaikan assertion test dan helper secara bersamaan; jangan mengubah format ke titik desimal.
- `pm2 jlist` nyata tidak bisa diuji di mesin ini karena PM2 tidak terpasang. Perilaku sebenarnya diverifikasi lewat fixture dan smoke test di VPS.
