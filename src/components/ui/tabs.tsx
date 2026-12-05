import * as React from 'react';
import { cn } from '../../lib/utils';

export interface TabItem<T extends string> {
  id: T;
  label: string;
  count?: number;
}

interface TabsBarProps<T extends string> {
  items: TabItem<T>[];
  activeId: T;
  onChange: (id: T) => void;
  ariaLabel?: string;
  className?: string;
}

export function TabsBar<T extends string>({
  items,
  activeId,
  onChange,
  ariaLabel = 'Section tabs',
  className,
}: TabsBarProps<T>) {
  const handleKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    idx: number
  ) => {
    const isRtl =
      typeof document !== 'undefined' && document.documentElement.dir === 'rtl';
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') {
      nextIdx = isRtl
        ? (idx - 1 + items.length) % items.length
        : (idx + 1) % items.length;
    } else if (e.key === 'ArrowLeft') {
      nextIdx = isRtl
        ? (idx + 1) % items.length
        : (idx - 1 + items.length) % items.length;
    } else if (e.key === 'Home') {
      nextIdx = 0;
    } else if (e.key === 'End') {
      nextIdx = items.length - 1;
    }
    if (nextIdx !== null && items[nextIdx]) {
      e.preventDefault();
      onChange(items[nextIdx].id);
    }
  };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        'flex flex-wrap items-center gap-2 border-b border-[var(--border-subtle)]',
        className
      )}
    >
      {items.map((item, idx) => {
        const active = item.id === activeId;
        return (
          <button
            key={item.id}
            role="tab"
            type="button"
            tabIndex={active ? 0 : -1}
            aria-selected={active}
            onClick={() => onChange(item.id)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={cn(
              'inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-[14px] leading-5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded-t-[4px]',
              active
                ? 'border-[var(--primary)] font-semibold text-[var(--text-primary)]'
                : 'border-transparent font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            )}
          >
            <span>{item.label}</span>
            {typeof item.count === 'number' && (
              <span className="font-mono text-[12px] text-[var(--text-muted)] tabular-nums">
                ({item.count})
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
