import { AlertCircle, Inbox } from 'lucide-react';
import { Button } from './button';

export function LoadingDashboardSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {Array.from({ length: 10 }).map((_, idx) => (
          <div
            key={idx}
            className="h-24 rounded-lg border border-[#E2E8F0] bg-white p-4 space-y-3"
          >
            <div className="h-3 w-2/3 rounded bg-[#E2E8F0]" />
            <div className="h-6 w-1/2 rounded bg-[#E2E8F0]" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 h-72 rounded-lg border border-[#E2E8F0] bg-white" />
        <div className="lg:col-span-5 h-72 rounded-lg border border-[#E2E8F0] bg-white" />
      </div>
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
    <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
      <Inbox className="h-6 w-6 text-[#94A3B8]" />
      <p className="text-xs font-semibold text-[#0F172A] max-w-sm">{title}</p>
      {description && (
        <p className="text-xs text-[#64748B] max-w-sm">{description}</p>
      )}
      {actionLabel && onAction && (
        <Button variant="outline" size="sm" onClick={onAction} className="mt-1">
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
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#DC2626]/30 bg-red-50 px-4 py-3 text-xs text-[#B91C1C]">
      <div className="flex items-center gap-2">
        <AlertCircle className="h-4 w-4 shrink-0" />
        <span>{message}</span>
      </div>
      {retryLabel && onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          {retryLabel}
        </Button>
      )}
    </div>
  );
}
