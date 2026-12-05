import * as React from 'react';
import { cn } from '../../lib/utils';

interface FormFieldProps {
  id: string;
  label: string;
  required?: boolean;
  hint?: string;
  error?: string | null;
  className?: string;
  children: React.ReactElement<{
    id?: string;
    'aria-invalid'?: boolean;
    'aria-describedby'?: string;
  }>;
}

export function FormField({
  id,
  label,
  required = false,
  hint,
  error,
  className,
  children,
}: FormFieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy =
    [errorId, hintId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={cn('space-y-1.5', className)}>
      <label
        htmlFor={id}
        className="block type-caption font-semibold text-[var(--text-secondary)]"
      >
        <span>{label}</span>
        {required && (
          <span
            aria-hidden="true"
            className="ms-1 text-[var(--status-critical-fg)]"
          >
            *
          </span>
        )}
      </label>

      {React.cloneElement(children, {
        id,
        'aria-invalid': Boolean(error),
        'aria-describedby': describedBy,
      })}

      {error ? (
        <p
          id={errorId}
          role="alert"
          className="text-[12px] leading-4 font-medium text-[var(--status-critical-fg)]"
        >
          {error}
        </p>
      ) : hint ? (
        <p
          id={hintId}
          className="text-[12px] leading-4 text-[var(--text-muted)]"
        >
          {hint}
        </p>
      ) : null}
    </div>
  );
}
