import type { ReactNode } from 'react';

export interface BarListItem {
  label: string;
  value: number;
  tone: 'ok' | 'warn' | 'danger' | 'unknown';
}

const TONE_BAR: Record<BarListItem['tone'], string> = {
  ok: 'bg-ok',
  warn: 'bg-warn',
  danger: 'bg-danger',
  unknown: 'bg-muted/40',
};

export function BarList({ items }: { items: BarListItem[] }): ReactNode {
  const max = Math.max(...items.map((item) => item.value), 1);

  return (
    <ul className="space-y-3">
      {items.map((item) => (
        <li key={item.label}>
          <div className="flex items-baseline justify-between text-[12.5px]">
            <span className="text-muted">{item.label}</span>
            <span className="tabular-nums">{item.value}</span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-track">
            <div
              className={`h-full rounded-full ${TONE_BAR[item.tone]}`}
              style={{ width: `${(item.value / max) * 100}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
