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
  className?: string;
}

export function TabsBar<T extends string>({
  items,
  activeId,
  onChange,
  className,
}: TabsBarProps<T>) {
  return (
    <div
      role="tablist"
      className={cn(
        'flex flex-wrap items-center gap-1 border-b border-[#E2E8F0]',
        className
      )}
    >
      {items.map((item) => {
        const active = item.id === activeId;
        return (
          <button
            key={item.id}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className={cn(
              'inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0',
              active
                ? 'border-[#0F2942] font-semibold text-[#0F172A]'
                : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
            )}
          >
            <span>{item.label}</span>
            {typeof item.count === 'number' && (
              <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                ({item.count})
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
