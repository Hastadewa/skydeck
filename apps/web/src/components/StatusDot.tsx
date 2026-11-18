import type { DeploymentState } from '@skydeck/shared';
import type { ReactNode } from 'react';

export type DeploymentStatus = DeploymentState | 'unknown';

const TONE: Record<DeploymentStatus, { dot: string; label: string }> = {
  READY: { dot: 'bg-ok', label: 'siap' },
  BUILDING: { dot: 'bg-warn motion-safe:animate-pulse', label: 'membangun' },
  QUEUED: { dot: 'bg-warn', label: 'antre' },
  INITIALIZING: { dot: 'bg-warn motion-safe:animate-pulse', label: 'menyiapkan' },
  ERROR: { dot: 'bg-danger', label: 'gagal' },
  CANCELED: { dot: 'bg-muted', label: 'dibatalkan' },
  unknown: { dot: 'bg-muted', label: 'tidak diketahui' },
};

export function StatusDot({ state }: { state: DeploymentStatus }): ReactNode {
  const tone = TONE[state] ?? TONE.unknown;
  return (
    <span className="inline-flex items-center gap-1.5 text-[12.5px]">
      <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />
      {tone.label}
    </span>
  );
}
