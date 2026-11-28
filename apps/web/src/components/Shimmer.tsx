import type { ReactNode } from 'react';

export function Shimmer({ className = '' }: { className?: string }): ReactNode {
  return <div aria-hidden="true" className={`shimmer rounded-md ${className}`} />;
}

export function KpiGridShimmer({ count = 4 }: { count?: number }): ReactNode {
  const cols =
    count === 4
      ? 'grid-cols-2 xl:grid-cols-4'
      : count === 3
        ? 'grid-cols-2 sm:grid-cols-3'
        : 'grid-cols-2 xl:grid-cols-4';

  return (
    <div className={`grid gap-2.5 sm:gap-3 ${cols}`} aria-busy="true" aria-label="Memuat ringkasan">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="card space-y-2.5 px-3.5 py-3 sm:px-4 sm:py-3.5">
          <Shimmer className="h-3 w-20 max-w-full sm:w-24" />
          <Shimmer className="h-7 w-16 max-w-full rounded-lg sm:w-20" />
          <Shimmer className="h-3 w-28 max-w-full sm:w-36" />
        </div>
      ))}
    </div>
  );
}

export function RowListShimmer({
  rows = 4,
  withAvatar = false,
}: {
  rows?: number;
  withAvatar?: boolean;
}): ReactNode {
  return (
    <div
      className="card divide-y divide-line overflow-hidden"
      aria-busy="true"
      aria-label="Memuat daftar"
    >
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="flex items-center justify-between gap-4 px-4 py-3.5">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            {withAvatar ? <Shimmer className="h-9 w-9 shrink-0 rounded-[10px]" /> : null}
            <div className="min-w-0 flex-1 space-y-2">
              <Shimmer className="h-3.5 w-40 max-w-[60%]" />
              <Shimmer className="h-3 w-64 max-w-[85%]" />
            </div>
          </div>
          <div className="hidden items-center gap-2 sm:flex">
            <Shimmer className="h-5 w-16 rounded-full" />
            <Shimmer className="h-5 w-14 rounded-md" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function DetailPanelShimmer(): ReactNode {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Memuat detail">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {[0, 1, 2, 3].map((idx) => (
          <div key={idx} className="space-y-2 rounded-lg border border-line/70 bg-surface px-3 py-2.5">
            <Shimmer className="h-2.5 w-16" />
            <Shimmer className="h-4 w-20" />
            <Shimmer className="h-2.5 w-24" />
          </div>
        ))}
      </div>
      <div className="space-y-2 rounded-xl border border-line bg-surface p-3">
        <Shimmer className="h-3 w-36" />
        <Shimmer className="h-8 w-full rounded-lg" />
        <Shimmer className="h-8 w-full rounded-lg" />
      </div>
    </div>
  );
}

export function CardRowsShimmer({ rows = 3 }: { rows?: number }): ReactNode {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Memuat data">
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <Shimmer className="h-3 w-28" />
            <Shimmer className="h-3 w-16" />
          </div>
          <Shimmer className="h-1.5 w-full rounded-full" />
        </div>
      ))}
    </div>
  );
}

export function ProviderUsageShimmer(): ReactNode {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Memuat data kuota">
      {[0, 1].map((sectionIdx) => (
        <div key={sectionIdx} className="space-y-3">
          <Shimmer className="h-4 w-28" />
          <div className="grid gap-4 lg:grid-cols-2">
            {[0, 1].map((cardIdx) => (
              <div key={cardIdx} className="card space-y-4 p-4">
                <div className="flex items-center justify-between">
                  <div className="space-y-1.5">
                    <Shimmer className="h-4 w-32" />
                    <Shimmer className="h-3 w-24" />
                  </div>
                  <Shimmer className="h-5 w-16 rounded-full" />
                </div>
                <CardRowsShimmer rows={4} />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
