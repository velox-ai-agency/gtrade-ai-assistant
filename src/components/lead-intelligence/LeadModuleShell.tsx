import {
  Award,
  Database,
  FileCheck2,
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
import { SemanticStatus, StatusBadge } from '../ui/status-badge';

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

  const statusMap: Record<RiskLevel, SemanticStatus> = {
    low: 'verified',
    medium: 'review',
    high: 'critical',
    critical: 'critical',
    unknown: 'unknown',
  };

  return <StatusBadge status={statusMap[level]} label={label} />;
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
  const statusMap: Record<VerificationStatus, SemanticStatus> = {
    verified: 'verified',
    unverified: 'review',
    discrepancy: 'review',
    red_flag: 'critical',
    not_applicable: 'unknown',
  };

  return <StatusBadge status={statusMap[status]} label={label} showIcon={false} />;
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
  const statusMap: Record<DataProvenance, SemanticStatus> = {
    verified_fact: 'verified',
    third_party_estimate: 'unknown',
    unverified_claim: 'review',
    ai_inference: 'review',
  };
  return <StatusBadge status={statusMap[provenance]} label={label} showIcon={false} />;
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
    <div className="space-y-4">
      {/* Compact Header */}
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2 type-caption text-[var(--text-muted)]">
            <span className="font-medium text-[var(--primary)]">{t.modules.lead_generation.title}</span>
            <span aria-hidden="true">·</span>
            <span title={t.leadIntel.demoDataBanner} className="inline-flex items-center gap-1">
              <Info className="h-3 w-3 text-[var(--text-muted)]" />
              <span>{locale === 'ar' ? 'بيئة تجريبية + تحقق فعلي' : 'Sample Records + Live Verification'}</span>
            </span>
          </div>
          <h1 className="type-page-title text-[var(--text-primary)] truncate">
            {title}
          </h1>
          <p className="type-body text-[var(--text-muted)] truncate">{subtitle}</p>
        </div>

        {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
      </div>

      {/* Submenu Navigation */}
      <div className="no-print overflow-x-auto border-b border-[var(--border-subtle)]">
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
                  'inline-flex items-center gap-1.5 border-b-2 px-3 py-2 type-caption font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]',
                  active
                    ? 'border-[var(--primary)] font-semibold text-[var(--text-primary)]'
                    : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                )}
              >
                <Icon
                  className={cn(
                    'h-3.5 w-3.5',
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
