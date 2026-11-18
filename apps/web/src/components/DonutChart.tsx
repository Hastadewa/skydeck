import type { ReactNode } from 'react';

export interface DonutSegment {
  value: number;
  color: string;
  label: string;
}

const RADIUS = 54;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function DonutChart({
  segments,
  centerLabel,
  centerValue,
}: {
  segments: DonutSegment[];
  centerLabel: string;
  centerValue: ReactNode;
}): ReactNode {
  const total = segments.reduce((sum, segment) => sum + segment.value, 0);
  let offset = 0;

  return (
    <div className="flex flex-wrap items-center gap-5">
      <div className="relative h-[148px] w-[148px] shrink-0">
        <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
          <circle
            cx="70"
            cy="70"
            r={RADIUS}
            fill="none"
            stroke="var(--color-track)"
            strokeWidth="14"
          />
          {total > 0
            ? segments
                .filter((segment) => segment.value > 0)
                .map((segment) => {
                  const length = (segment.value / total) * CIRCUMFERENCE;
                  const element = (
                    <circle
                      key={segment.label}
                      cx="70"
                      cy="70"
                      r={RADIUS}
                      fill="none"
                      stroke={segment.color}
                      strokeWidth="14"
                      strokeDasharray={`${length} ${CIRCUMFERENCE - length}`}
                      strokeDashoffset={-offset}
                    />
                  );
                  offset += length;
                  return element;
                })
            : null}
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <div className="text-[22px] font-semibold leading-none tabular-nums">{centerValue}</div>
            <div className="mt-1 text-[11px] text-muted">{centerLabel}</div>
          </div>
        </div>
      </div>

      <ul className="space-y-1.5 text-[12.5px]">
        {segments.map((segment) => (
          <li key={segment.label} className="flex items-center gap-2">
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: segment.color }}
            />
            <span className="text-muted">{segment.label}</span>
            <span className="ml-auto pl-3 tabular-nums">{segment.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
