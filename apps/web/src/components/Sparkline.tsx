import type { ReactNode } from 'react';
import { sparklinePoints } from '../lib/history.js';

export function Sparkline({ values, label }: { values: number[]; label: string }): ReactNode {
  const points = sparklinePoints(values, 100, 28);

  if (!points) {
    return <div className="mt-2 h-7 text-[11px] text-muted">Mengumpulkan tren…</div>;
  }

  return (
    <svg
      viewBox="0 0 100 28"
      preserveAspectRatio="none"
      role="img"
      aria-label={label}
      className="mt-2 h-7 w-full text-accent"
    >
      <polyline
        points={points}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
