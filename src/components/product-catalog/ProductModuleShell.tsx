import {
  AlertTriangle,
  BadgeCheck,
  Box,
  CalendarRange,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileBadge,
  FileText,
  FolderTree,
  Globe,
  Info,
  Layers,
  LayoutDashboard,
  Lock,
  Package,
  Ruler,
  SlidersHorizontal,
  Sprout,
} from 'lucide-react';
import * as React from 'react';
import { getTranslations } from '../../i18n';
import { cn } from '../../lib/utils';
import { Locale } from '../../types/domain';
import { ModuleId, ProductModuleSubId } from '../../types/navigation';
import {
  CertificationVerificationStatus,
  ProductStatus,
  RecordProvenance,
} from '../../types/productCatalog';

export const PRODUCT_SUBMENU_TABS: Array<{
  id: ProductModuleSubId;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'pc_dashboard', icon: LayoutDashboard },
  { id: 'pc_master', icon: Package },
  { id: 'pc_categories', icon: FolderTree },
  { id: 'pc_varieties', icon: Sprout },
  { id: 'pc_grades', icon: Layers },
  { id: 'pc_sizes', icon: Ruler },
  { id: 'pc_packaging', icon: Box },
  { id: 'pc_specifications', icon: ClipboardList },
  { id: 'pc_quality_standards', icon: BadgeCheck },
  { id: 'pc_certifications', icon: FileBadge },
  { id: 'pc_market_requirements', icon: Globe },
  { id: 'pc_seasonality', icon: CalendarRange },
  { id: 'pc_documents', icon: FileText },
  { id: 'pc_settings', icon: SlidersHorizontal },
];

export function ProductThumbnail({
  src,
  alt,
  className = 'h-10 w-10',
}: {
  src: string | null | undefined;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = React.useState(false);

  if (!src || failed) {
    return (
      <div
        className={cn(
          'flex shrink-0 items-center justify-center rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-[var(--text-muted)]',
          className
        )}
        aria-label={alt}
      >
        <Package className="h-4 w-4" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={cn(
        'shrink-0 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] object-cover',
        className
      )}
    />
  );
}

export function ProductStatusLabel({
  status,
  locale,
}: {
  status: ProductStatus | 'inactive';
  locale: Locale;
}) {
  const t = getTranslations(locale);
  const label =
    status === 'inactive'
      ? locale === 'ar'
        ? 'غير نشط'
        : 'Inactive'
      : t.productIntel.statuses[status];

  const dotMap: Record<string, string> = {
    active: 'bg-[var(--status-verified-fg)]',
    draft: 'bg-[var(--status-review-fg)]',
    seasonal_hold: 'bg-[var(--status-review-fg)]',
    archived: 'bg-[var(--status-unknown-fg)]',
    inactive: 'bg-[var(--status-unknown-fg)]',
  };
  const textMap: Record<string, string> = {
    active: 'text-[var(--status-verified-fg)]',
    draft: 'text-[var(--status-review-fg)]',
    seasonal_hold: 'text-[var(--status-review-fg)]',
    archived: 'text-[var(--status-unknown-fg)]',
    inactive: 'text-[var(--status-unknown-fg)]',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 type-caption font-medium whitespace-nowrap',
        textMap[status] ?? 'text-[var(--text-secondary)]'
      )}
    >
      <span
        className={cn(
          'h-1.5 w-1.5 rounded-full',
          dotMap[status] ?? 'bg-[var(--status-unknown-fg)]'
        )}
      />
      <span>{label}</span>
    </span>
  );
}

export function RecordProvenanceTag({
  provenance,
  locale,
}: {
  provenance: RecordProvenance;
  locale: Locale;
}) {
  const t = getTranslations(locale);
  const label = t.productIntel.provenance[provenance];
  const colorMap: Record<RecordProvenance, string> = {
    verified_reference: 'text-[var(--status-verified-fg)]',
    company_defined: 'text-[var(--text-primary)]',
    external_reference: 'text-[var(--primary)]',
    inferred_recommendation: 'text-[var(--primary)]',
  };
  return (
    <span className={cn('type-caption font-medium whitespace-nowrap', colorMap[provenance])}>
      {label}
    </span>
  );
}

export function ApprovalStatusTag({
  status,
  locale,
}: {
  status: 'draft' | 'pending_review' | 'approved' | 'superseded';
  locale: Locale;
}) {
  const labels = {
    approved: locale === 'ar' ? 'معتمد ومؤمّن' : 'Approved (Locked)',
    draft: locale === 'ar' ? 'مسودة' : 'Draft',
    pending_review: locale === 'ar' ? 'قيد المراجعة' : 'Pending Review',
    superseded: locale === 'ar' ? 'مستبدل' : 'Superseded',
  };
  const styleMap = {
    approved: 'text-[var(--status-verified-fg)]',
    draft: 'text-[var(--status-review-fg)]',
    pending_review: 'text-[var(--status-review-fg)]',
    superseded: 'text-[var(--status-unknown-fg)]',
  };
  const Icon = status === 'approved' ? Lock : status === 'draft' ? Clock : CheckCircle2;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 type-caption font-medium whitespace-nowrap',
        styleMap[status]
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span>{labels[status]}</span>
    </span>
  );
}

export function CertVerificationTag({
  status,
  locale,
}: {
  status: CertificationVerificationStatus;
  locale: Locale;
}) {
  const labels: Record<CertificationVerificationStatus, { en: string; ar: string }> = {
    verified: { en: 'Verified Active', ar: 'سارية وموثقة' },
    pending_verification: { en: 'Pending Verification', ar: 'بانتظار التحقق' },
    expiring_soon: { en: 'Expiring Soon', ar: 'تنتهي قريباً' },
    expired: { en: 'Expired', ar: 'منتهية الصلاحية' },
    unverified: { en: 'Unverified', ar: 'غير موثقة' },
  };
  const styles: Record<CertificationVerificationStatus, string> = {
    verified: 'text-[var(--status-verified-fg)]',
    pending_verification: 'text-[var(--status-review-fg)]',
    expiring_soon: 'text-[var(--status-review-fg)]',
    expired: 'text-[var(--status-critical-fg)] font-semibold',
    unverified: 'text-[var(--status-unknown-fg)]',
  };
  const Icon =
    status === 'verified'
      ? CheckCircle2
      : status === 'expiring_soon' || status === 'expired'
        ? AlertTriangle
        : Clock;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 type-caption font-medium whitespace-nowrap',
        styles[status]
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span>{locale === 'ar' ? labels[status].ar : labels[status].en}</span>
    </span>
  );
}

interface ProductModuleShellProps {
  locale: Locale;
  activeSubId: ProductModuleSubId;
  title: string;
  subtitle: string;
  actions?: React.ReactNode;
  onNavigate: (moduleId: ModuleId) => void;
  children: React.ReactNode;
}

export function ProductModuleShell({
  locale,
  activeSubId,
  title,
  subtitle,
  actions,
  onNavigate,
  children,
}: ProductModuleShellProps) {
  const t = getTranslations(locale);

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 type-caption">
            <span className="font-medium text-[var(--primary)]">
              {t.modules.products_catalog.title}
            </span>
            <span aria-hidden="true">·</span>
            <span title={t.productIntel.demoDataBanner} className="inline-flex items-center gap-1">
              <Info className="h-3 w-3 text-[var(--text-muted)]" />
              <span>
                {locale === 'ar'
                  ? 'مرجع المنتجات الزراعية المركزي'
                  : 'Agricultural Product Master'}
              </span>
            </span>
          </div>
          <h1 className="mt-1 type-page-title truncate">{title}</h1>
          <p className="mt-0.5 max-w-3xl type-caption">{subtitle}</p>
        </div>

        {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
      </div>

      <div className="no-print overflow-x-auto border-b border-[var(--border-subtle)]">
        <div className="flex min-w-max items-center gap-1">
          {PRODUCT_SUBMENU_TABS.map((tab) => {
            const Icon = tab.icon;
            const active =
              activeSubId === tab.id ||
              (tab.id === 'pc_master' && activeSubId === 'pc_product_detail');
            const label = t.modules[tab.id].title;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onNavigate(tab.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 border-b-2 px-3 py-2 type-caption whitespace-nowrap transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]',
                  active
                    ? 'border-[var(--primary)] font-semibold text-[var(--text-primary)]'
                    : 'border-transparent font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                )}
              >
                <Icon
                  className={cn(
                    'h-3.5 w-3.5 shrink-0',
                    active ? 'text-[var(--primary)]' : 'text-[var(--text-muted)]'
                  )}
                />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {children}
    </div>
  );
}
