import type { ReactNode } from 'react';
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
        <div className="flex items-center gap-2 px-4 py-5 text-[13px] text-muted">
          <Check size={14} className="text-ok" />
          Tidak ada yang perlu perhatian.
        </div>
      ) : (
        <ul className="divide-y divide-line/60">
          {items.map((item) => (
            <li key={item.key}>
              {item.href ? (
                <a
                  href={item.href}
                  target={item.href.startsWith('http') ? '_blank' : undefined}
                  rel="noreferrer"
                  className="flex items-center gap-2.5 px-4 py-2.5 text-[13px] hover:bg-surface2"
                >
                  <span
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                      item.tone === 'danger' ? 'bg-danger' : 'bg-warn'
                    }`}
                  />
                  <span className="font-mono text-[12.5px]">{item.label}</span>
                  <span className="text-muted">{item.detail}</span>
                  <ArrowUpRight size={12} className="ml-auto shrink-0 text-muted" />
                </a>
              ) : (
                <div className="flex items-center gap-2.5 px-4 py-2.5 text-[13px]">
                  <span
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                      item.tone === 'danger' ? 'bg-danger' : 'bg-warn'
                    }`}
                  />
                  <span className="font-mono text-[12.5px]">{item.label}</span>
                  <span className="text-muted">{item.detail}</span>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
