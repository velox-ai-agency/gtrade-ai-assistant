import { AlertCircle, Inbox } from 'lucide-react';
import { Button } from './button';

export function LoadingDashboardSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="h-24 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3"
          >
            <div className="h-3 w-2/3 rounded bg-[var(--border-subtle)]" />
            <div className="h-6 w-1/2 rounded bg-[var(--border-subtle)]" />
          </div>
        ))}
      </div>
      <div className="h-64 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]" />
    </div>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
      <Inbox className="h-6 w-6 text-[var(--text-muted)]" aria-hidden="true" />
      <p className="type-body font-semibold text-[var(--text-primary)] max-w-md">
        {title}
      </p>
      {description && (
        <p className="type-caption text-[var(--text-muted)] max-w-md">
          {description}
        </p>
      )}
      {actionLabel && onAction && (
        <Button variant="secondary" size="sm" onClick={onAction} className="mt-2">
          {actionLabel}
        </Button>
      )}
    </div>
  );
}

export function ErrorBanner({
  message,
  retryLabel,
  onRetry,
}: {
  message: string;
  retryLabel?: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-base)] border border-[var(--status-critical-border)] bg-[var(--status-critical-bg)] px-4 py-3 text-[12px] text-[var(--status-critical-fg)]"
    >
      <div className="flex items-center gap-2">
        <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{message}</span>
      </div>
      {retryLabel && onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          {retryLabel}
        </Button>
      )}
    </div>
  );
}
