import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from './Button';
import { EmptyState } from './States';

export interface Column<T> {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  width?: string;
  align?: 'left' | 'right';
}

export interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  caption?: string;
  empty?: ReactNode;
  pagination?: { page: number; limit: number; total: number; onPage: (page: number) => void };
}

export function DataTable<T>({ columns, rows, rowKey, caption, empty, pagination }: DataTableProps<T>) {
  if (!rows.length) return <>{empty ?? <EmptyState title="Zatím žádné záznamy" />}</>;
  const pages = pagination ? Math.max(1, Math.ceil(pagination.total / pagination.limit)) : 1;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="nd-table-wrap" tabIndex={0} role="group" aria-label="Tabulka">
        <table className="nd-table">
          {caption && <caption className="nd-visually-hidden">{caption}</caption>}
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c.key} style={{ width: c.width, textAlign: c.align }} scope="col">
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={rowKey(row)}>
                {columns.map((c) => (
                  <td key={c.key} data-label={c.header} style={{ textAlign: c.align }}>
                    {c.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pagination && pages > 1 && (
        <div className="nd-table__pager">
          <span>
            Strana {pagination.page} z {pages} · {pagination.total} záznamů
          </span>
          <span style={{ display: 'flex', gap: 8 }}>
            <Button icon={<ChevronLeft size={16} />} disabled={pagination.page <= 1} onClick={() => pagination.onPage(pagination.page - 1)}>
              Předchozí
            </Button>
            <Button disabled={pagination.page >= pages} onClick={() => pagination.onPage(pagination.page + 1)}>
              Další <ChevronRight size={16} />
            </Button>
          </span>
        </div>
      )}
    </div>
  );
}
