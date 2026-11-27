import { randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { z } from 'zod';
import type { MonitorStatus, MonitorTarget } from '@skydeck/shared';

const targetSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  url: z.string().url(),
});

const fileSchema = z.array(targetSchema);

export interface MonitorService {
  list(): Promise<MonitorTarget[]>;
  checkAll(): Promise<MonitorStatus[]>;
  add(input: { name: string; url: string }): Promise<MonitorTarget>;
  remove(id: string): Promise<boolean>;
}

export type ProbeFn = (
  url: string,
  timeoutMs: number,
) => Promise<{ ok: boolean; statusCode: number | null; latencyMs: number; error: string | null }>;

export async function defaultProbe(
  url: string,
  timeoutMs: number,
): Promise<{ ok: boolean; statusCode: number | null; latencyMs: number; error: string | null }> {
  const started = Date.now();
  try {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
    });
    const latencyMs = Math.max(1, Date.now() - started);
    const ok = res.status >= 200 && res.status < 400;
    return {
      ok,
      statusCode: res.status,
      latencyMs,
      error: ok ? null : `HTTP ${res.status}`,
    };
  } catch (err) {
    const latencyMs = Math.max(1, Date.now() - started);
    const isTimeout =
      err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
    return {
      ok: false,
      statusCode: null,
      latencyMs,
      error: isTimeout ? `Timeout (${timeoutMs} ms)` : 'Tidak dapat dihubungi',
    };
  }
}

async function readMonitors(file: string): Promise<MonitorTarget[]> {
  try {
    const text = await readFile(file, 'utf8');
    const parsed = fileSchema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

async function writeMonitors(file: string, items: MonitorTarget[]): Promise<void> {
  await writeFile(file, `${JSON.stringify(items, null, 2)}\n`, 'utf8');
}

function makeId(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 20);
  const suffix = randomBytes(3).toString('hex');
  return slug ? `${slug}-${suffix}` : `mon-${suffix}`;
}

export function createMonitorService(
  file: string,
  {
    probe = defaultProbe,
    timeoutMs = 8000,
    now = () => new Date(),
  }: { probe?: ProbeFn; timeoutMs?: number; now?: () => Date } = {},
): MonitorService {
  return {
    list: () => readMonitors(file),
    async checkAll(): Promise<MonitorStatus[]> {
      const targets = await readMonitors(file);
      return Promise.all(
        targets.map(async (target) => {
          const result = await probe(target.url, timeoutMs);
          return {
            ...target,
            ...result,
            checkedAt: now().toISOString(),
          };
        }),
      );
    },
    async add({ name, url }: { name: string; url: string }): Promise<MonitorTarget> {
      const items = await readMonitors(file);
      const entry: MonitorTarget = {
        id: makeId(name),
        name: name.trim(),
        url: url.trim(),
      };
      items.push(entry);
      await writeMonitors(file, items);
      return entry;
    },
    async remove(id: string): Promise<boolean> {
      const items = await readMonitors(file);
      const next = items.filter((item) => item.id !== id);
      if (next.length === items.length) return false;
      await writeMonitors(file, next);
      return true;
    },
  };
}
