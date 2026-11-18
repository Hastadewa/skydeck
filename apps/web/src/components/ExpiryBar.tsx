import type { ReactNode } from 'react';
import { expiryTone } from '../lib/format.js';

const TONE_BAR: Record<ReturnType<typeof expiryTone>, string> = {
  ok: 'bg-ok',
  warn: 'bg-warn',
  danger: 'bg-danger',
  unknown: 'bg-muted/40',
};

export function ExpiryBar({ daysLeft }: { daysLeft: number | null }): ReactNode {
  const width = daysLeft === null ? 0 : Math.min(Math.max(daysLeft, 0) / 90, 1);

  return (
    <div className="h-1.5 w-[84px] overflow-hidden rounded-full bg-track">
      <div
        className={`h-full rounded-full ${TONE_BAR[expiryTone(daysLeft)]}`}
        style={{ width: `${width * 100}%` }}
      />
    </div>
  );
}
