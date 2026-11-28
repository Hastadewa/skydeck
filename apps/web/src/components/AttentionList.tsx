import type { ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { ArrowUpRight, Check, TriangleAlert } from 'lucide-react';
import type { AttentionItem } from '../lib/aggregate.js';

export function AttentionList({ items }: { items: AttentionItem[] }): ReactNode {
  return (
    <section className="card overflow-hidden">
      <header className="flex items-center gap-2 border-b border-line px-4 py-2.5">
        <TriangleAlert size={13} className="text-warn" />
        <h2 className="text-[12px] font-medium uppercase tracking-[0.04em] text-muted">
          Perlu perhatian
        </h2>
      </header>

      {items.length === 0 ? (
        <div className="flex items-center gap-2 px-4 py-3.5 text-[12.5px] text-muted">
          <Check size={14} className="text-ok" />
          Semua platform, domain, kuota, dan monitor terpantau aman.
        </div>
      ) : (
        <ul className="divide-y divide-line/60">
          {items.map((item) => {
            const content = (
              <>
                <span
                  className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${
                    item.tone === 'danger' ? 'bg-danger' : 'bg-warn'
                  }`}
                />
                <div className="min-w-0 flex-1 break-words leading-snug">
                  <span className="mr-2 font-mono text-[12.5px] text-ink">{item.label}</span>
                  <span className="text-muted">{item.detail}</span>
                </div>
                {item.href ? (
                  <ArrowUpRight size={12} className="mt-0.5 ml-auto shrink-0 text-muted" />
                ) : null}
              </>
            );

            return (
              <li key={item.key}>
                {item.href ? (
                  item.href.startsWith('/') ? (
                    <Link
                      to={item.href}
                      className="flex items-start gap-2.5 px-4 py-2.5 text-[13px] transition-colors hover:bg-surface2"
                    >
                      {content}
                    </Link>
                  ) : (
                    <a
                      href={item.href}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-start gap-2.5 px-4 py-2.5 text-[13px] transition-colors hover:bg-surface2"
                    >
                      {content}
                    </a>
                  )
                ) : (
                  <div className="flex items-start gap-2.5 px-4 py-2.5 text-[13px]">{content}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
