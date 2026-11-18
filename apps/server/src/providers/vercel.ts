import { z } from 'zod';
import type { DeploymentState, VercelProjectRow } from '@skydeck/shared';
import { UpstreamError, type FetchJson } from '../fetcher.js';

const alias = z.array(z.object({ domain: z.string() }).passthrough()).optional();

const projectSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    framework: z.string().nullable().optional(),
    latestDeployments: z
      .array(z.object({ state: z.string(), createdAt: z.string() }).passthrough())
      .optional(),
    alias,
    targets: z
      .object({ production: z.object({ alias }).passthrough().optional() })
      .passthrough()
      .optional(),
  })
  .passthrough();

const payloadSchema = z.object({ projects: z.array(z.unknown()) }).passthrough();

function domainsOf(project: z.infer<typeof projectSchema>): string[] {
  const values = [
    ...(project.alias ?? []).map((entry) => entry.domain),
    ...(project.targets?.production?.alias ?? []).map((entry) => entry.domain),
  ];
  return [...new Set(values)];
}

export function normalizeVercelProjects(payload: unknown): VercelProjectRow[] {
  const outer = payloadSchema.safeParse(payload);
  if (!outer.success) {
    throw new UpstreamError('bad_payload', 'Bentuk data Vercel tidak dikenali');
  }

  return outer.data.projects.map((raw) => {
    const parsed = projectSchema.safeParse(raw);
    if (!parsed.success) {
      throw new UpstreamError('bad_payload', 'Bentuk data project Vercel tidak dikenali');
    }

    const project = parsed.data;
    const deployment = project.latestDeployments?.[0];

    return {
      id: project.id,
      name: project.name,
      framework: project.framework ?? null,
      latestDeployment: deployment
        ? {
            state: deployment.state as DeploymentState,
            createdAt: deployment.createdAt,
          }
        : null,
      domains: domainsOf(project),
      dashboardUrl: `https://vercel.com/dashboard/${encodeURIComponent(project.name)}`,
    };
  });
}

export async function getVercelProjects({
  token,
  teamId,
  fetchJson: fetchJsonFn,
}: {
  token: string;
  teamId?: string;
  fetchJson: FetchJson;
}): Promise<VercelProjectRow[]> {
  const params = new URLSearchParams({ limit: '100' });
  if (teamId) params.set('teamId', teamId);

  const payload = await fetchJsonFn(`https://api.vercel.com/v9/projects?${params}`, {
    headers: { authorization: `Bearer ${token}` },
    schema: z.unknown(),
  });

  return normalizeVercelProjects(payload);
}
