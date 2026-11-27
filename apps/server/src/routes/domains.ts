import { readFile, writeFile } from 'node:fs/promises';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { DomainEntry, DomainHealthCheck } from '@skydeck/shared';
import { cached, isForce } from './helpers.js';
import type { Config } from '../env.js';
import type { Providers } from '../providers/index.js';
import type { TtlCache } from '../cache.js';
import { getDomains, type DomainLookup } from '../providers/domains/index.js';
import {
  createDomainHealthChecker,
  type DomainHealthChecker,
} from '../providers/domains/health.js';

const DOMAIN_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;
const HEALTH_TTL_MS = 10 * 60_000;

const healthBodySchema = z.object({
  hosts: z.array(z.string().trim().toLowerCase()).max(30),
  force: z.boolean().optional(),
});

const domainBodySchema = z.object({
  domain: z
    .string()
    .trim()
    .toLowerCase()
    .refine((value) => DOMAIN_REGEX.test(value), 'Format nama domain tidak valid (contoh: contoh.id)'),
  registrar: z.string().trim().max(120).optional(),
  expiresAt: z
    .string()
    .trim()
    .refine(
      (value) => value === '' || !Number.isNaN(Date.parse(value)),
      'Format tanggal kedaluwarsa tidak valid',
    )
    .optional(),
  note: z.string().trim().max(200).optional(),
});

function normalizeEntry(data: z.infer<typeof domainBodySchema>): DomainEntry {
  const expiresAt = data.expiresAt?.trim()
    ? new Date(data.expiresAt.trim()).toISOString()
    : undefined;

  return {
    domain: data.domain,
    ...(data.registrar?.trim() ? { registrar: data.registrar.trim() } : {}),
    ...(expiresAt ? { expiresAt } : {}),
    ...(data.note?.trim() ? { note: data.note.trim() } : {}),
  };
}

export async function readDomainEntries(file: string): Promise<DomainEntry[]> {
  try {
    const text = await readFile(file, 'utf8');
    const parsed: unknown = JSON.parse(text);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is DomainEntry =>
        Boolean(entry) && typeof entry === 'object' && typeof (entry as DomainEntry).domain === 'string',
    );
  } catch {
    return [];
  }
}

async function writeDomainEntries(file: string, entries: DomainEntry[]): Promise<void> {
  await writeFile(file, `${JSON.stringify(entries, null, 2)}\n`, 'utf8');
}

function invalidateDomainCache(cache: TtlCache, domain?: string): void {
  cache.delete?.('domains');
  if (domain) cache.delete?.(`domain:${domain.toLowerCase()}`);
}

export function registerDomains(
  app: FastifyInstance,
  options: {
    config: Config;
    cache: TtlCache;
    providers: Providers;
    lookup: DomainLookup;
    healthChecker?: DomainHealthChecker;
  },
): void {
  const { config, cache, providers, lookup, healthChecker = createDomainHealthChecker() } = options;

  app.get('/api/domains', async (request) => {
    const force = isForce(app, request.query);
    if (force) {
      cache.deletePrefix?.('domain:');
    }

    return cached({
      cache,
      key: 'domains',
      ttlMs: config.domainsCacheTtlMs,
      force,
      load: async () => {
        const entries = await readDomainEntries(config.domainsFile);

        let zoneNames: string[] = [];
        try {
          const cloudflare = await providers.cloudflare();
          zoneNames = cloudflare.zones.map((zone) => zone.name);
        } catch (error) {
          // Teruskan error Cloudflare hanya bila domains.json kosong DAN token Cloudflare memang diisi
          if (entries.length === 0 && config.cloudflareToken.trim()) {
            throw error;
          }
        }

        return getDomains({
          entries,
          zoneNames,
          cache,
          ttlMs: config.domainsCacheTtlMs,
          lookup,
        });
      },
    });
  });

  app.post('/api/domains', async (request, reply) => {
    reply.header('cache-control', 'no-store');
    const parsed = domainBodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        ok: false,
        error: {
          code: 'bad_request',
          message: parsed.error.issues[0]?.message ?? 'Data domain tidak valid',
        },
      });
    }

    const entry = normalizeEntry(parsed.data);
    const entries = await readDomainEntries(config.domainsFile);
    const index = entries.findIndex((item) => item.domain.toLowerCase() === entry.domain);

    if (index >= 0) entries[index] = entry;
    else entries.push(entry);

    await writeDomainEntries(config.domainsFile, entries);
    invalidateDomainCache(cache, entry.domain);

    return reply.status(201).send({ ok: true, data: entry, fetchedAt: new Date().toISOString() });
  });

  app.put('/api/domains/:domain', async (request, reply) => {
    reply.header('cache-control', 'no-store');
    const target = ((request.params as { domain?: string }).domain ?? '').trim().toLowerCase();
    const body =
      request.body && typeof request.body === 'object'
        ? { ...(request.body as Record<string, unknown>), domain: (request.body as { domain?: string }).domain || target }
        : { domain: target };

    const parsed = domainBodySchema.safeParse(body);
    if (!parsed.success) {
      return reply.status(400).send({
        ok: false,
        error: {
          code: 'bad_request',
          message: parsed.error.issues[0]?.message ?? 'Data domain tidak valid',
        },
      });
    }

    const entry = normalizeEntry(parsed.data);
    const entries = await readDomainEntries(config.domainsFile);
    const filtered = entries.filter(
      (item) => item.domain.toLowerCase() !== target && item.domain.toLowerCase() !== entry.domain,
    );
    filtered.push(entry);

    await writeDomainEntries(config.domainsFile, filtered);
    invalidateDomainCache(cache, target);
    invalidateDomainCache(cache, entry.domain);

    return { ok: true, data: entry, fetchedAt: new Date().toISOString() };
  });

  app.delete('/api/domains/:domain', async (request, reply) => {
    reply.header('cache-control', 'no-store');
    const target = ((request.params as { domain?: string }).domain ?? '').trim().toLowerCase();
    const entries = await readDomainEntries(config.domainsFile);
    const next = entries.filter((item) => item.domain.toLowerCase() !== target);

    if (next.length === entries.length) {
      return reply.status(404).send({
        ok: false,
        error: { code: 'not_found', message: 'Domain tidak ditemukan di domains.json' },
      });
    }

    await writeDomainEntries(config.domainsFile, next);
    invalidateDomainCache(cache, target);

    return { ok: true, data: { deleted: true }, fetchedAt: new Date().toISOString() };
  });

  app.post('/api/domains/health', async (request, reply) => {
    reply.header('cache-control', 'no-store');
    const parsed = healthBodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        ok: false,
        error: { code: 'bad_request', message: 'Daftar host tidak valid' },
      });
    }

    const force = Boolean(parsed.data.force) || isForce(app, request.query);
    const validHosts = [
      ...new Set(parsed.data.hosts.filter((host) => DOMAIN_REGEX.test(host))),
    ];

    const results: DomainHealthCheck[] = await Promise.all(
      validHosts.map(async (host) => {
        const entry = await cache.run(`domain-health:${host}`, HEALTH_TTL_MS, force, () =>
          healthChecker(host),
        );
        return entry.value;
      }),
    );

    return { ok: true, data: results, fetchedAt: new Date().toISOString() };
  });
}
