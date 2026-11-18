import { z } from 'zod';
import type { SupabaseProjectRow } from '@skydeck/shared';
import { UpstreamError, type FetchJson } from '../fetcher.js';

const projectSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    region: z.string().nullable().optional(),
    status: z.string().nullable().optional(),
    created_at: z.string(),
  })
  .passthrough();

export function normalizeSupabaseProjects(payload: unknown): SupabaseProjectRow[] {
  const parsed = z.array(z.unknown()).safeParse(payload);
  if (!parsed.success) {
    throw new UpstreamError('bad_payload', 'Bentuk data Supabase tidak dikenali');
  }

  return parsed.data.map((raw) => {
    const project = projectSchema.safeParse(raw);
    if (!project.success) {
      throw new UpstreamError('bad_payload', 'Bentuk data project Supabase tidak dikenali');
    }

    const value = project.data;
    return {
      id: value.id,
      name: value.name,
      region: value.region?.trim() ? value.region : '—',
      status: value.status?.trim() ? value.status : '—',
      createdAt: value.created_at,
      dashboardUrl: `https://supabase.com/dashboard/project/${encodeURIComponent(value.id)}`,
    };
  });
}

export async function getSupabaseProjects({
  token,
  fetchJson: fetchJsonFn,
}: {
  token: string;
  fetchJson: FetchJson;
}): Promise<SupabaseProjectRow[]> {
  const payload = await fetchJsonFn('https://api.supabase.com/v1/projects', {
    headers: { authorization: `Bearer ${token}` },
    schema: z.unknown(),
  });

  return normalizeSupabaseProjects(payload);
}
