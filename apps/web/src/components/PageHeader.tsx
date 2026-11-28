import type { ReactNode } from 'react';
import { ArrowUpRight, RefreshCw } from 'lucide-react';
import { timeAgo } from '../lib/format.js';

export function PageHeader({
  title,
  subtitle,
  url,
  onRefresh,
  isFetching,
  fetchedAt,
}: {
  title: string;
  subtitle?: string;
  url: string;
  onRefresh: () => void;
  isFetching: boolean;
  fetchedAt: string | null;
}): ReactNode {
  return (
    <div className="flex flex-wrap items-end justify-between gap-2.5 sm:gap-3">
      <div className="min-w-0">
        <h1 className="text-[20px] font-semibold leading-tight tracking-[-0.01em] sm:text-[21px]">
          {title}
        </h1>
        {subtitle ? <p className="mt-1 text-[12.5px] text-muted">{subtitle}</p> : null}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {fetchedAt ? (
          <span className="hidden text-[12px] tabular-nums text-muted sm:inline">
            Diperbarui {timeAgo(fetchedAt)}
          </span>
        ) : null}

        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-line bg-surface px-3 py-1.5 text-[12.5px] text-muted hover:text-ink"
        >
          Buka dashboard
          <ArrowUpRight size={13} />
        </a>

        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-line bg-surface px-3 py-1.5 text-[12.5px] text-muted hover:text-ink"
        >
          <RefreshCw size={13} className={isFetching ? 'motion-safe:animate-spin' : undefined} />
          Muat ulang
        </button>
      </div>
    </div>
  );
}
