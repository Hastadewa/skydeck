import type { ReactNode } from 'react';
import type { UsageSeries } from '@skydeck/shared';
import { formatDate } from '../lib/format.js';
import { formatMetricValue } from '../lib/usage.js';

export function UsageChart({ series }: { series: UsageSeries }): ReactNode {
  if (!series.points || series.points.length === 0) return null;

  const max = Math.max(...series.points.map((point) => point.value), 1);
  const firstDate = series.points[0]?.date ? formatDate(series.points[0].date) : '';
  const lastDate = series.points.at(-1)?.date ? formatDate(series.points.at(-1)!.date) : '';

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between text-[12px]">
        <span className="font-medium text-ink">{series.label}</span>
        <span className="text-[11.5px] text-muted">
          Puncak: {formatMetricValue(max, series.unit)}
        </span>
      </div>

      <div className="flex h-16 items-end gap-1 rounded-lg border border-line/60 bg-surface2/40 px-2 py-2">
        {series.points.map((point, index) => {
          const heightPercent = Math.max(Math.round((point.value / max) * 100), point.value > 0 ? 8 : 2);
          const tooltip = `${formatDate(point.date)}: ${formatMetricValue(point.value, series.unit)}`;

          return (
            <div
              key={point.date || index}
              className="group relative flex flex-1 items-end h-full justify-center"
            >
              <div
                className="w-full rounded-t-sm bg-accent/70 transition-all hover:bg-accent group-hover:scale-y-105"
                style={{ height: `${heightPercent}%` }}
                title={tooltip}
              />
            </div>
          );
        })}
      </div>

      <div className="flex justify-between text-[11px] text-muted">
        <span>{firstDate}</span>
        <span>{lastDate}</span>
      </div>
    </div>
  );
}
