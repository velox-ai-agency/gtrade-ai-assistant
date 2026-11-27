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
          'flex shrink-0 items-center justify-center rounded border border-[#E2E8F0] bg-[#F1F5F9] text-[#64748B]',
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
        'shrink-0 rounded border border-[#E2E8F0] bg-[#F8FAFC] object-cover',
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
    active: 'bg-[#059669]',
    draft: 'bg-[#D97706]',
    seasonal_hold: 'bg-[#0284C7]',
    archived: 'bg-[#94A3B8]',
    inactive: 'bg-[#94A3B8]',
  };
  const textMap: Record<string, string> = {
    active: 'text-[#065F46]',
    draft: 'text-[#92400E]',
    seasonal_hold: 'text-[#0369A1]',
    archived: 'text-[#64748B]',
    inactive: 'text-[#64748B]',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 text-[11px] font-medium whitespace-nowrap',
        textMap[status] ?? 'text-[#475569]'
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', dotMap[status] ?? 'bg-[#94A3B8]')} />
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
    verified_reference: 'text-[#065F46]',
    company_defined: 'text-[#0F2942]',
    external_reference: 'text-[#0369A1]',
    inferred_recommendation: 'text-[#4338CA]',
  };
  return (
    <span className={cn('text-[11px] font-medium whitespace-nowrap', colorMap[provenance])}>
      [{label}]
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
    approved: 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]',
    draft: 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]',
    pending_review: 'border-[#BAE6FD] bg-[#F0F9FF] text-[#0369A1]',
    superseded: 'border-[#CBD5E1] bg-[#F8FAFC] text-[#64748B]',
  };
  const Icon = status === 'approved' ? Lock : status === 'draft' ? Clock : CheckCircle2;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap',
        styleMap[status]
      )}
    >
      <Icon className="h-3 w-3 shrink-0" />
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
    verified: 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]',
    pending_verification: 'border-[#BAE6FD] bg-[#F0F9FF] text-[#0369A1]',
    expiring_soon: 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]',
    expired: 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]',
    unverified: 'border-[#CBD5E1] bg-[#F8FAFC] text-[#475569]',
  };
  const Icon =
    status === 'verified' ? CheckCircle2 : status === 'expiring_soon' || status === 'expired' ? AlertTriangle : Clock;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap',
        styles[status]
      )}
    >
      <Icon className="h-3 w-3 shrink-0" />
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
    <div className="space-y-5">
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-semibold text-[#0D9488]">
            <span>{t.modules.products_catalog.title}</span>
            <span>·</span>
            <span className="text-[#64748B]">
              {locale === 'ar'
                ? 'مرجع المنتجات الزراعية المركزي'
                : 'Centralized Agricultural Product Master'}
            </span>
          </div>
          <h1 className="mt-0.5 font-display text-xl font-bold tracking-tight text-[#0F172A]">
            {title}
          </h1>
          <p className="mt-1 max-w-3xl text-xs text-[#64748B]">{subtitle}</p>
        </div>

        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>

      <div className="no-print overflow-x-auto border-b border-[#E2E8F0]">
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
                  'inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors shrink-0',
                  active
                    ? 'border-[#0F2942] font-semibold text-[#0F172A]'
                    : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
                )}
              >
                <Icon
                  className={cn(
                    'h-3.5 w-3.5 shrink-0',
                    active ? 'text-[#0D9488]' : 'text-[#94A3B8]'
                  )}
                />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="no-print flex items-start gap-2.5 rounded-md border border-[#E2E8F0] bg-[#FFFFFF] px-3.5 py-2.5 text-[11px] text-[#475569]">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0D9488]" />
        <span>{t.productIntel.demoDataBanner}</span>
      </div>

      {children}
    </div>
  );
}
