import type { ReactNode } from 'react';
import type { UsageMetric } from '@skydeck/shared';
import { usageTone } from '../lib/format.js';
import { formatMetricValue } from '../lib/usage.js';

const TONE_BAR: Record<ReturnType<typeof usageTone>, string> = {
  ok: 'bg-ok',
  warn: 'bg-warn',
  danger: 'bg-danger',
  unknown: 'bg-accent',
};

const TONE_TEXT: Record<ReturnType<typeof usageTone>, string> = {
  ok: 'text-muted',
  warn: 'text-warn font-medium',
  danger: 'text-danger font-medium',
  unknown: 'text-muted',
};

export function UsageBar({ metric }: { metric: UsageMetric }): ReactNode {
  const tone = usageTone(metric.percent);
  const usedText = formatMetricValue(metric.used, metric.unit);
  const limitText = metric.limit !== null ? formatMetricValue(metric.limit, metric.unit) : null;
  const percent = metric.percent !== null ? Math.min(Math.max(metric.percent, 0), 100) : null;

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 text-[12.5px]">
        <span className="text-ink">{metric.label}</span>
        <div className="flex items-center gap-2 tabular-nums">
          <span className="text-muted">
            {usedText}
            {limitText ? <span className="text-muted/60"> / {limitText}</span> : null}
          </span>
          {percent !== null ? (
            <span className={`text-[11.5px] ${TONE_TEXT[tone]}`}>
              {percent}%
            </span>
          ) : (
            <span className="text-[11.5px] text-muted/60">tanpa batas</span>
          )}
        </div>
      </div>

      <div className="h-1.5 w-full overflow-hidden rounded-full bg-track">
        {percent !== null ? (
          <div
            className={`h-full rounded-full transition-all duration-300 ${TONE_BAR[tone]}`}
            style={{ width: `${percent}%` }}
          />
        ) : (
          <div className="h-full w-full rounded-full bg-line/60" />
        )}
      </div>
    </div>
  );
}
