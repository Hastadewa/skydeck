import { randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { CustomPlatformEntry } from '@skydeck/shared';

const entrySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  url: z.string().optional(),
  domains: z.array(z.string()).default([]),
  keywords: z.array(z.string()).default([]),
  status: z.enum(['active', 'inactive']).default('active'),
  note: z.string().optional(),
  vercelProjectId: z.string().optional(),
  supabaseProjectId: z.string().optional(),
});

const fileSchema = z.array(entrySchema);

const upsertSchema = z.object({
  name: z.string().trim().min(1, 'Nama platform wajib diisi').max(80),
  url: z
    .string()
    .trim()
    .refine(
      (v) => v === '' || v.startsWith('http://') || v.startsWith('https://'),
      'URL harus diawali http:// atau https://',
    )
    .optional(),
  domains: z.array(z.string().trim().min(1)).default([]),
  keywords: z.array(z.string().trim().min(1)).default([]),
  status: z.enum(['active', 'inactive']).default('active'),
  note: z.string().trim().max(200).optional(),
  vercelProjectId: z.string().trim().max(120).optional(),
  supabaseProjectId: z.string().trim().max(120).optional(),
});

function buildEntry(id: string, data: z.infer<typeof upsertSchema>): CustomPlatformEntry {
  return {
    id,
    name: data.name,
    ...(data.url ? { url: data.url } : {}),
    domains: data.domains.map((d) => d.toLowerCase()),
    keywords: data.keywords.map((k) => k.toLowerCase()),
    status: data.status,
    ...(data.note ? { note: data.note } : {}),
    ...(data.vercelProjectId ? { vercelProjectId: data.vercelProjectId } : {}),
    ...(data.supabaseProjectId ? { supabaseProjectId: data.supabaseProjectId } : {}),
  };
}

async function readPlatforms(file: string): Promise<CustomPlatformEntry[]> {
  try {
    const raw = await readFile(file, 'utf8');
    const parsed = fileSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

async function writePlatforms(file: string, items: CustomPlatformEntry[]): Promise<void> {
  await writeFile(file, `${JSON.stringify(items, null, 2)}\n`, 'utf8');
}

function makeId(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 20);
  const suffix = randomBytes(3).toString('hex');
  return slug ? `${slug}-${suffix}` : `plt-${suffix}`;
}

export function registerCustomPlatforms(
  app: FastifyInstance,
  { file }: { file: string },
): void {
  app.get('/api/platforms/custom', async (_request, reply) => {
    reply.header('cache-control', 'no-store');
    const data = await readPlatforms(file);
    return { ok: true, data, fetchedAt: new Date().toISOString() };
  });

  app.post('/api/platforms/custom', async (request, reply) => {
    reply.header('cache-control', 'no-store');
    const parsed = upsertSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        ok: false,
        error: {
          code: 'bad_request',
          message: parsed.error.issues[0]?.message ?? 'Data platform tidak valid',
        },
      });
    }

    const items = await readPlatforms(file);
    const created = buildEntry(makeId(parsed.data.name), parsed.data);

    items.push(created);
    await writePlatforms(file, items);
    return reply.status(201).send({ ok: true, data: created, fetchedAt: new Date().toISOString() });
  });

  app.put('/api/platforms/custom/:id', async (request, reply) => {
    reply.header('cache-control', 'no-store');
    const id = ((request.params as { id?: string }).id ?? '').trim();
    const parsed = upsertSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        ok: false,
        error: {
          code: 'bad_request',
          message: parsed.error.issues[0]?.message ?? 'Data platform tidak valid',
        },
      });
    }

    const items = await readPlatforms(file);
    const index = items.findIndex((item) => item.id === id);
    if (index < 0) {
      return reply.status(404).send({
        ok: false,
        error: { code: 'not_found', message: 'Platform tidak ditemukan' },
      });
    }

    const updated = buildEntry(id, parsed.data);
    items[index] = updated;
    await writePlatforms(file, items);
    return { ok: true, data: updated, fetchedAt: new Date().toISOString() };
  });

  app.delete('/api/platforms/custom/:id', async (request, reply) => {
    reply.header('cache-control', 'no-store');
    const id = ((request.params as { id?: string }).id ?? '').trim();
    const items = await readPlatforms(file);
    const next = items.filter((item) => item.id !== id);
    if (next.length === items.length) {
      return reply.status(404).send({
        ok: false,
        error: { code: 'not_found', message: 'Platform tidak ditemukan' },
      });
    }

    await writePlatforms(file, next);
    return { ok: true, data: { deleted: true }, fetchedAt: new Date().toISOString() };
  });
}
