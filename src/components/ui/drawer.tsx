import * as React from 'react';
import { useEffect } from 'react';
import { X } from 'lucide-react';
import { cn } from '../../lib/utils';

interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  headerActions?: React.ReactNode;
  footer?: React.ReactNode;
  dockedOnDesktop?: boolean;
  ariaLabel?: string;
  dataTestId?: string;
  className?: string;
  children: React.ReactNode;
}

export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  headerActions,
  footer,
  dockedOnDesktop = true,
  ariaLabel = 'Side panel',
  dataTestId,
  className,
  children,
}: DrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !dockedOnDesktop) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, dockedOnDesktop]);

  if (!open) return null;

  return (
    <aside
      aria-label={ariaLabel}
      data-testid={dataTestId}
      className={cn(
        'fixed inset-y-0 end-0 z-50 flex w-full max-w-sm flex-col border-s border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-popover)]',
        dockedOnDesktop &&
          'lg:static lg:z-auto lg:w-[360px] xl:w-[384px] lg:shadow-none shrink-0',
        className
      )}
    >
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3 shrink-0">
        <div className="min-w-0 flex-1">
          <div className="type-section-title truncate">{title}</div>
          {subtitle && (
            <div className="type-caption truncate text-[var(--text-muted)]">
              {subtitle}
            </div>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {headerActions}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-base)] text-[var(--text-muted)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        {children}
      </div>

      {footer && (
        <div className="border-t border-[var(--border-subtle)] px-4 py-3 shrink-0 bg-[var(--bg-surface)]">
          {footer}
        </div>
      )}
    </aside>
  );
}
