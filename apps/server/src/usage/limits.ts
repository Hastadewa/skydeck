import { existsSync, readFileSync } from 'node:fs';

export interface UsageLimits {
  vercel: {
    bandwidthBytes: number | null;
    requests: number | null;
    functionInvocations: number | null;
  };
}

export const DEFAULT_LIMITS: UsageLimits = {
  vercel: {
    bandwidthBytes: 100_000_000_000,
    requests: 1_000_000,
    functionInvocations: 1_000_000,
  },
};

function positiveOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

export function mergeLimits(override: unknown): UsageLimits {
  const raw = (override ?? {}) as { vercel?: Record<string, unknown> };
  const vercel = raw.vercel ?? {};

  return {
    vercel: {
      bandwidthBytes:
        positiveOrNull(vercel.bandwidthBytes) ?? DEFAULT_LIMITS.vercel.bandwidthBytes,
      requests: positiveOrNull(vercel.requests) ?? DEFAULT_LIMITS.vercel.requests,
      functionInvocations:
        positiveOrNull(vercel.functionInvocations) ?? DEFAULT_LIMITS.vercel.functionInvocations,
    },
  };
}

export function loadUsageLimits(file: string): UsageLimits {
  try {
    if (!existsSync(file)) return DEFAULT_LIMITS;
    return mergeLimits(JSON.parse(readFileSync(file, 'utf8')));
  } catch {
    return DEFAULT_LIMITS;
  }
}
