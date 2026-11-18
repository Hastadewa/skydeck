import type { ReactNode } from 'react';
import { AlertTriangle, Inbox } from 'lucide-react';

export function SectionError({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}): ReactNode {
  return (
    <div className="card flex items-center gap-3 px-4 py-5 text-[13px]">
      <AlertTriangle size={16} className="shrink-0 text-danger" />
      <span className="text-ink">{message}</span>
      <button
        type="button"
        onClick={onRetry}
        className="ml-auto rounded-lg border border-line px-3 py-1 text-[12.5px] text-muted hover:text-ink"
      >
        Coba lagi
      </button>
    </div>
  );
}

export function EmptyState({ text }: { text: string }): ReactNode {
  return (
    <div className="card flex items-center gap-3 px-4 py-10 text-[13px] text-muted">
      <Inbox size={16} />
      {text}
    </div>
  );
}
