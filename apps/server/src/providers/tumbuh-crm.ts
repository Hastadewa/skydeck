import { readFile, writeFile } from 'node:fs/promises';
import { z } from 'zod';
import type { TumbuhCrmMap, TumbuhCrmRecord, TumbuhCrmStatus } from '@skydeck/shared';

export const TUMBUH_CRM_STATUSES = [
  'none',
  'to_contact',
  'contacted',
  'power_user',
  'needs_help',
] as const satisfies readonly TumbuhCrmStatus[];

export const tumbuhCrmUpsertSchema = z.object({
  status: z.enum(TUMBUH_CRM_STATUSES).default('none'),
  note: z.string().trim().max(400, 'Catatan maksimal 400 karakter').default(''),
});

const storedRecordSchema = z.object({
  userId: z.string().min(1),
  status: z.enum(TUMBUH_CRM_STATUSES),
  note: z.string(),
  updatedAt: z.string(),
});

const storedMapSchema = z.record(z.string(), storedRecordSchema);

export function sanitizeTumbuhCrmMap(raw: unknown): TumbuhCrmMap {
  const parsed = storedMapSchema.safeParse(raw);
  return parsed.success ? parsed.data : {};
}

export function applyTumbuhCrmUpdate(
  current: TumbuhCrmMap,
  userId: string,
  input: { status: TumbuhCrmStatus; note: string },
  now: Date = new Date(),
): { next: TumbuhCrmMap; record: TumbuhCrmRecord | null } {
  const cleanNote = input.note.trim();
  const next: TumbuhCrmMap = { ...current };

  if (input.status === 'none' && cleanNote === '') {
    delete next[userId];
    return { next, record: null };
  }

  const record: TumbuhCrmRecord = {
    userId,
    status: input.status,
    note: cleanNote,
    updatedAt: now.toISOString(),
  };
  next[userId] = record;
  return { next, record };
}

export interface TumbuhCrmStore {
  list(): Promise<TumbuhCrmMap>;
  upsert(
    userId: string,
    input: { status: TumbuhCrmStatus; note: string },
  ): Promise<TumbuhCrmRecord | null>;
}

export function createTumbuhCrmStore(file: string): TumbuhCrmStore {
  async function list(): Promise<TumbuhCrmMap> {
    try {
      const raw = await readFile(file, 'utf8');
      return sanitizeTumbuhCrmMap(JSON.parse(raw));
    } catch {
      return {};
    }
  }

  async function upsert(
    userId: string,
    input: { status: TumbuhCrmStatus; note: string },
  ): Promise<TumbuhCrmRecord | null> {
    const current = await list();
    const { next, record } = applyTumbuhCrmUpdate(current, userId, input);
    await writeFile(file, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
    return record;
  }

  return { list, upsert };
}
