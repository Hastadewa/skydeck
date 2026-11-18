import { z } from 'zod';
import type { CloudflareInventory, DnsRecordRow } from '@skydeck/shared';
import { UpstreamError, type FetchJson } from '../fetcher.js';

const zoneSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    status: z.string().optional(),
    plan: z.object({ name: z.string() }).passthrough().nullable().optional(),
  })
  .passthrough();

const envelopeSchema = z.object({
  success: z.boolean(),
  result: z.unknown(),
});

function unwrap(payload: unknown, message: string): unknown {
  const envelope = envelopeSchema.safeParse(payload);
  if (!envelope.success || envelope.data.success !== true) {
    throw new UpstreamError('bad_payload', message);
  }
  return envelope.data.result;
}

export function normalizeZones(payload: unknown): CloudflareInventory['zones'] {
  const result = unwrap(payload, 'Bentuk data zone Cloudflare tidak dikenali');
  const parsed = z.array(zoneSchema).safeParse(result);
  if (!parsed.success) {
    throw new UpstreamError('bad_payload', 'Bentuk data zone Cloudflare tidak dikenali');
  }

  return parsed.data.map((zone) => ({
    id: zone.id,
    name: zone.name,
    status: zone.status ?? '—',
    plan: zone.plan?.name ?? '—',
  }));
}

const recordSchema = z
  .object({
    id: z.string(),
    type: z.string(),
    name: z.string(),
    content: z.string(),
    proxied: z.boolean().optional(),
  })
  .passthrough();

function normalizeRecords(payload: unknown, zoneName: string): DnsRecordRow[] {
  const result = unwrap(payload, 'Bentuk data record Cloudflare tidak dikenali');
  const parsed = z.array(recordSchema).safeParse(result);
  if (!parsed.success) {
    throw new UpstreamError('bad_payload', 'Bentuk data record Cloudflare tidak dikenali');
  }

  return parsed.data.map((record) => ({
    id: record.id,
    zoneName,
    type: record.type,
    name: record.name,
    content: record.content,
    proxied: record.proxied ?? false,
  }));
}

export async function getCloudflareInventory({
  token,
  fetchJson: fetchJsonFn,
}: {
  token: string;
  fetchJson: FetchJson;
}): Promise<CloudflareInventory> {
  const base = 'https://api.cloudflare.com/client/v4';
  const headers = { authorization: `Bearer ${token}` };

  const zonesPayload = await fetchJsonFn(`${base}/zones?per_page=50`, {
    headers,
    schema: z.unknown(),
  });
  const zones = normalizeZones(zonesPayload);

  const settled = await Promise.allSettled(
    zones.map(async (zone) => {
      const payload = await fetchJsonFn(
        `${base}/zones/${zone.id}/dns_records?per_page=100`,
        { headers, schema: z.unknown() },
      );
      return normalizeRecords(payload, zone.name);
    }),
  );

  const records = settled.flatMap((outcome) =>
    outcome.status === 'fulfilled' ? outcome.value : [],
  );

  return { zones, records };
}
