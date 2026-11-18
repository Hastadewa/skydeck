import { useState, type ReactNode } from 'react';
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from '@tanstack/react-table';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { useUi } from '../lib/ui.js';
import { EmptyState, SectionError } from './States.js';

interface DataTableProps<T> {
  columns: ColumnDef<T, unknown>[];
  rows: T[];
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  emptyText: string;
  initialSorting?: SortingState;
}

function matches<T>(row: T, query: string): boolean {
  if (!query) return true;
  return JSON.stringify(row).toLowerCase().includes(query.toLowerCase());
}

export function DataTable<T>({
  columns,
  rows,
  isLoading,
  error,
  onRetry,
  emptyText,
  initialSorting = [],
}: DataTableProps<T>): ReactNode {
  const { search } = useUi();
  const [sorting, setSorting] = useState<SortingState>(initialSorting);

  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  if (error) return <SectionError message={error} onRetry={onRetry} />;

  if (isLoading && rows.length === 0) {
    return (
      <div className="card divide-y divide-line">
        {[0, 1, 2].map((index) => (
          <div key={index} className="h-[46px] motion-safe:animate-pulse bg-track/40" />
        ))}
      </div>
    );
  }

  const visible = table.getRowModel().rows.filter((row) => matches(row.original, search));

  if (rows.length === 0) return <EmptyState text={emptyText} />;
  if (visible.length === 0) return <EmptyState text="Tidak ada yang cocok dengan pencarian." />;

  return (
    <div className="card overflow-hidden">
      <table className="w-full border-collapse text-left">
        <thead>
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id}>
              {group.headers.map((header) => (
                <th
                  key={header.id}
                  className="border-b border-line px-4 py-2.5 text-[11px] font-medium uppercase tracking-[0.04em] text-muted"
                >
                  <button
                    type="button"
                    className="flex items-center gap-1"
                    onClick={header.column.getToggleSortingHandler()}
                  >
                    {flexRender(header.column.columnDef.header, header.getContext())}
                    {header.column.getIsSorted() === 'asc' && <ArrowUp size={11} />}
                    {header.column.getIsSorted() === 'desc' && <ArrowDown size={11} />}
                  </button>
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody>
          {visible.map((row) => (
            <tr
              key={row.id}
              className="border-b border-line/60 last:border-0 hover:bg-surface2 motion-safe:transition-transform motion-safe:hover:-translate-y-0.5"
            >
              {row.getVisibleCells().map((cell) => (
                <td key={cell.id} className="px-4 py-3 tabular-nums">
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
