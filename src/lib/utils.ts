import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { CurrencyCode, Locale } from '../types/domain';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const FX_FROM_USD: Record<CurrencyCode, number> = {
  USD: 1,
  EUR: 0.92,
  EGP: 49.5,
};

export function convertFromUsd(amountUsd: number, currency: CurrencyCode): number {
  return amountUsd * FX_FROM_USD[currency];
}

export function formatCurrencyValue(
  amountUsd: number,
  currency: CurrencyCode,
  compact = false
): string {
  const converted = convertFromUsd(amountUsd, currency);
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    notation: compact ? 'compact' : 'standard',
    maximumFractionDigits: compact ? 1 : 0,
  }).format(converted);
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-US').format(value);
}

export function formatDateLabel(isoDate: string, locale: Locale): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return isoDate;
  }
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(parsed);
}

