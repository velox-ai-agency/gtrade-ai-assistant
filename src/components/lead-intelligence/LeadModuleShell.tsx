import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Database,
  FileCheck2,
  HelpCircle,
  Info,
  LayoutDashboard,
  Mail,
  Search,
  Settings2,
  ShieldAlert,
  Waypoints,
} from 'lucide-react';
import * as React from 'react';
import { getTranslations } from '../../i18n';
import { cn } from '../../lib/utils';
import { Locale } from '../../types/domain';
import {
  CommercialPriorityTier,
  DataProvenance,
  DueDiligenceCaseStatus,
  QualificationStatus,
  RiskLevel,
  VerificationStatus,
} from '../../types/leadIntelligence';
import { LeadModuleSubId, ModuleId } from '../../types/navigation';

export const LEAD_SUBMENU_TABS: Array<{
  id: LeadModuleSubId;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'lg_dashboard', icon: LayoutDashboard },
  { id: 'lg_discover', icon: Search },
  { id: 'lg_leads', icon: Database },
  { id: 'lg_due_diligence', icon: ShieldAlert },
  { id: 'lg_reports', icon: FileCheck2 },
  { id: 'lg_qualification', icon: Award },
  { id: 'lg_outreach', icon: Mail },
  { id: 'lg_sources', icon: Waypoints },
  { id: 'lg_settings', icon: Settings2 },
];

export function RiskIndicator({
  level,
  locale,
}: {
  level: RiskLevel;
  locale: Locale;
}) {
  const t = getTranslations(locale);
  const label = t.leadIntel.riskLevels[level];

  const styleMap: Record<RiskLevel, string> = {
    low: 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]',
    medium: 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]',
    high: 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]',
    critical: 'border-[#EF4444] bg-[#FEF2F2] text-[#991B1B] font-bold',
    unknown: 'border-[#CBD5E1] bg-[#F8FAFC] text-[#475569]',
  };

  const Icon =
    level === 'low'
      ? CheckCircle2
      : level === 'unknown'
        ? HelpCircle
        : AlertTriangle;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap',
        styleMap[level]
      )}
    >
      <Icon className="h-3 w-3 shrink-0" />
      <span>{label}</span>
    </span>
  );
}

export function VerificationIndicator({
  status,
  locale,
}: {
  status: VerificationStatus;
  locale: Locale;
}) {
  const t = getTranslations(locale);
  const label = t.leadIntel.verificationStatuses[status];
  const colorMap: Record<VerificationStatus, string> = {
    verified: 'text-[#059669]',
    unverified: 'text-[#64748B]',
    discrepancy: 'text-[#D97706]',
    red_flag: 'text-[#DC2626] font-semibold',
    not_applicable: 'text-[#94A3B8]',
  };
  const dotMap: Record<VerificationStatus, string> = {
    verified: 'bg-[#059669]',
    unverified: 'bg-[#94A3B8]',
    discrepancy: 'bg-[#D97706]',
    red_flag: 'bg-[#DC2626]',
    not_applicable: 'bg-[#CBD5E1]',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 text-[11px] font-medium whitespace-nowrap',
        colorMap[status]
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', dotMap[status])} />
      <span>{label}</span>
    </span>
  );
}

export function ProvenanceTag({
  provenance,
  locale,
}: {
  provenance: DataProvenance;
  locale: Locale;
}) {
  const t = getTranslations(locale);
  const label = t.leadIntel.provenance[provenance];
  const styles: Record<DataProvenance, string> = {
    verified_fact: 'text-[#065F46]',
    third_party_estimate: 'text-[#0369A1]',
    unverified_claim: 'text-[#B45309]',
    ai_inference: 'text-[#4338CA]',
  };
  return (
    <span className={cn('text-[11px] font-medium', styles[provenance])}>
      [{label}]
    </span>
  );
}

export function formatCaseStatusLabel(
  status: DueDiligenceCaseStatus,
  locale: Locale
): string {
  return getTranslations(locale).leadIntel.caseStatuses[status];
}

export function formatQualificationLabel(
  status: QualificationStatus,
  locale: Locale
): string {
  return getTranslations(locale).leadIntel.qualificationStatuses[status];
}

export function formatPriorityTierLabel(
  tier: CommercialPriorityTier,
  locale: Locale
): string {
  return getTranslations(locale).leadIntel.priorityTiers[tier];
}

interface LeadModuleShellProps {
  locale: Locale;
  activeSubId: LeadModuleSubId;
  title: string;
  subtitle: string;
  actions?: React.ReactNode;
  onNavigate: (moduleId: ModuleId) => void;
  children: React.ReactNode;
}

export function LeadModuleShell({
  locale,
  activeSubId,
  title,
  subtitle,
  actions,
  onNavigate,
  children,
}: LeadModuleShellProps) {
  const t = getTranslations(locale);

  return (
    <div className="space-y-5">
      {/* Module Header */}
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-semibold text-[#0D9488]">
            <span>{t.modules.lead_generation.title}</span>
            <span>·</span>
            <span className="text-[#64748B]">
              {locale === 'ar' ? 'بيانات عرض تجريبية' : 'Demonstration Dataset'}
            </span>
          </div>
          <h1 className="mt-0.5 font-display text-xl font-bold tracking-tight text-[#0F172A]">
            {title}
          </h1>
          <p className="mt-1 text-xs text-[#64748B] max-w-3xl">{subtitle}</p>
        </div>

        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>

      {/* Submenu Strip (All 9 Core Pages Quick Switch) */}
      <div className="no-print overflow-x-auto border-b border-[#E2E8F0]">
        <div className="flex min-w-max items-center gap-1">
          {LEAD_SUBMENU_TABS.map((tab) => {
            const Icon = tab.icon;
            const active =
              activeSubId === tab.id ||
              (tab.id === 'lg_leads' && activeSubId === 'lg_buyer_profile');
            const label = t.modules[tab.id].title;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onNavigate(tab.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors',
                  active
                    ? 'border-[#0F2942] font-semibold text-[#0F172A]'
                    : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
                )}
              >
                <Icon
                  className={cn(
                    'h-3.5 w-3.5',
                    active ? 'text-[#0D9488]' : 'text-[#94A3B8]'
                  )}
                />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Honest Integration & Demo Disclaimer */}
      <div className="no-print flex items-start gap-2.5 rounded-md border border-[#E2E8F0] bg-[#FFFFFF] px-3.5 py-2.5 text-[11px] text-[#475569]">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0D9488]" />
        <span>{t.leadIntel.demoDataBanner}</span>
      </div>

      {children}
    </div>
  );
}
