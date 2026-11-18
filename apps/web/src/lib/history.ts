export const HISTORY_LIMIT = 60;

export function appendSample(
  samples: number[],
  value: number | null,
  limit: number = HISTORY_LIMIT,
): number[] {
  if (value === null || !Number.isFinite(value)) return samples;

  const next = [...samples, value];
  return next.length > limit ? next.slice(next.length - limit) : next;
}

export function sparklinePoints(
  values: number[],
  width: number,
  height: number,
  max = 100,
): string {
  if (values.length < 2 || max <= 0) return '';

  const step = width / (values.length - 1);
  return values
    .map((value, index) => {
      const clamped = Math.min(max, Math.max(0, value));
      const x = index * step;
      const y = height - (clamped / max) * height;
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(' ');
}
