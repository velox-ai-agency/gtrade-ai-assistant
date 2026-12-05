import * as React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { cn } from '../../lib/utils';

export type SemanticStatus =
  | 'verified'
  | 'review'
  | 'critical'
  | 'unknown'
  | 'suggestion';

interface StatusBadgeProps {
  status: SemanticStatus;
  label: string;
  showIcon?: boolean;
  className?: string;
}

const STATUS_STYLES: Record<SemanticStatus, string> = {
  verified:
    'border-[var(--status-verified-border)] bg-[var(--status-verified-bg)] text-[var(--status-verified-fg)]',
  review:
    'border-[var(--status-review-border)] bg-[var(--status-review-bg)] text-[var(--status-review-fg)]',
  critical:
    'border-[var(--status-critical-border)] bg-[var(--status-critical-bg)] text-[var(--status-critical-fg)]',
  unknown:
    'border-[var(--status-unknown-border)] bg-[var(--status-unknown-bg)] text-[var(--status-unknown-fg)]',
  suggestion:
    'border-[var(--primary-tint-border)] bg-[var(--primary-tint)] text-[var(--primary)]',
};

const STATUS_ICONS: Record<
  SemanticStatus,
  React.ComponentType<{ className?: string }>
> = {
  verified: CheckCircle2,
  review: AlertTriangle,
  critical: ShieldAlert,
  unknown: HelpCircle,
  suggestion: Sparkles,
};

export function StatusBadge({
  status,
  label,
  showIcon = true,
  className,
}: StatusBadgeProps) {
  const Icon = STATUS_ICONS[status];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-[6px] border px-2 py-0.5 text-[12px] leading-4 font-medium whitespace-nowrap shrink-0',
        STATUS_STYLES[status],
        className
      )}
    >
      {showIcon && <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
      <span>{label}</span>
    </span>
  );
}
