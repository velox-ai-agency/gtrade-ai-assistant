import * as React from 'react';
import { cn } from '../../lib/utils';
import { EmptyState } from './states';

export interface DataTableColumn<T> {
  id: string;
  header: React.ReactNode;
  align?: 'start' | 'end';
  headerClassName?: string;
  cellClassName?: string;
  render: (row: T) => React.ReactNode;
  mobileLabel?: string;
  hideOnMobile?: boolean;
}

interface DataTableProps<T> {
  data: T[];
  columns: DataTableColumn<T>[];
  getRowKey: (row: T) => string;
  renderRowActions?: (row: T) => React.ReactNode;
  actionsHeader?: React.ReactNode;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
  rowClassName?: (row: T) => string | undefined;
  stickyMaxHeightClass?: string;
  className?: string;
}

export function DataTable<T>({
  data,
  columns,
  getRowKey,
  renderRowActions,
  actionsHeader = 'Actions',
  emptyTitle = 'No records available',
  emptyDescription,
  emptyActionLabel,
  onEmptyAction,
  rowClassName,
  stickyMaxHeightClass = 'max-h-[560px]',
  className,
}: DataTableProps<T>) {
  if (data.length === 0) {
    return (
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
        actionLabel={emptyActionLabel}
        onAction={onEmptyAction}
      />
    );
  }

  return (
    <div className={cn('w-full', className)}>
      {/* Desktop Sticky-Header Dense Table */}
      <div className={cn('hidden md:block w-full overflow-auto', stickyMaxHeightClass)}>
        <table className="w-full border-collapse text-[14px] leading-5">
          <thead className="sticky top-0 z-10 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]">
            <tr>
              {columns.map((col) => (
                <th
                  key={col.id}
                  scope="col"
                  className={cn(
                    'h-10 px-4 align-middle text-[12px] font-semibold text-[var(--text-secondary)] whitespace-nowrap',
                    col.align === 'end' ? 'text-end' : 'text-start',
                    col.headerClassName
                  )}
                >
                  {col.header}
                </th>
              ))}
              {renderRowActions && (
                <th
                  scope="col"
                  className="h-10 px-4 text-end align-middle text-[12px] font-semibold text-[var(--text-secondary)] whitespace-nowrap"
                >
                  {actionsHeader}
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)] bg-[var(--bg-surface)]">
            {data.map((row) => (
              <tr
                key={getRowKey(row)}
                className={cn(
                  'transition-colors hover:bg-[var(--bg-surface-subtle)]',
                  rowClassName?.(row)
                )}
              >
                {columns.map((col) => (
                  <td
                    key={col.id}
                    className={cn(
                      'px-4 py-2.5 align-middle text-[var(--text-primary)]',
                      col.align === 'end' ? 'text-end tabular-nums' : 'text-start',
                      col.cellClassName
                    )}
                  >
                    {col.render(row)}
                  </td>
                ))}
                {renderRowActions && (
                  <td className="px-4 py-2.5 text-end align-middle whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      {renderRowActions(row)}
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile Collapsed Card List */}
      <div className="divide-y divide-[var(--border-subtle)] md:hidden">
        {data.map((row) => (
          <div
            key={getRowKey(row)}
            className={cn(
              'space-y-2.5 bg-[var(--bg-surface)] p-4',
              rowClassName?.(row)
            )}
          >
            <div className="space-y-2">
              {columns
                .filter((col) => !col.hideOnMobile)
                .map((col, idx) => (
                  <div
                    key={col.id}
                    className={cn(
                      'flex items-start justify-between gap-3',
                      idx === 0 && 'pb-1.5 border-b border-[var(--border-subtle)]'
                    )}
                  >
                    <span className="type-caption shrink-0 text-[var(--text-muted)]">
                      {col.mobileLabel ?? col.header}
                    </span>
                    <div
                      className={cn(
                        'min-w-0 text-end text-[13px] text-[var(--text-primary)]',
                        col.align === 'end' && 'tabular-nums'
                      )}
                    >
                      {col.render(row)}
                    </div>
                  </div>
                ))}
            </div>
            {renderRowActions && (
              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-subtle)] pt-2.5">
                {renderRowActions(row)}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
