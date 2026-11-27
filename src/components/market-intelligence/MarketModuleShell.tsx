import {
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  CalendarRange,
  CheckCircle2,
  Clock,
  Database,
  DollarSign,
  FileText,
  Globe,
  Info,
  LayoutDashboard,
  Percent,
  Radar,
  Scale,
  Ship,
  SlidersHorizontal,
  TrendingUp,
} from 'lucide-react';
import * as React from 'react';
import { getTranslations } from '../../i18n';
import { cn } from '../../lib/utils';
import { Locale } from '../../types/domain';
import {
  MarketDataProvenance,
  OpportunityAttractivenessTier,
  VerificationState,
} from '../../types/marketIntelligence';
import { MarketModuleSubId, ModuleId } from '../../types/navigation';

export const MARKET_SUBMENU_TABS: Array<{
  id: MarketModuleSubId;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'mi_dashboard', icon: LayoutDashboard },
  { id: 'mi_countries', icon: Globe },
  { id: 'mi_opportunities', icon: TrendingUp },
  { id: 'mi_demand', icon: BarChart3 },
  { id: 'mi_trade_stats', icon: ArrowLeftRight },
  { id: 'mi_competitors', icon: Radar },
  { id: 'mi_prices', icon: DollarSign },
  { id: 'mi_seasonality', icon: CalendarRange },
  { id: 'mi_regulations', icon: Scale },
  { id: 'mi_tariffs', icon: Percent },
  { id: 'mi_ports_routes', icon: Ship },
  { id: 'mi_reports', icon: FileText },
  { id: 'mi_sources', icon: Database },
  { id: 'mi_settings', icon: SlidersHorizontal },
];

export function MarketProvenanceTag({
  provenance,
  locale,
}: {
  provenance: MarketDataProvenance;
  locale: Locale;
}) {
  const t = getTranslations(locale);
  const label = t.marketIntel.provenance[provenance];
  const colorMap: Record<MarketDataProvenance, string> = {
    official_statistic: 'text-[#065F46]',
    actual_transaction: 'text-[#0F2942]',
    published_market_price: 'text-[#0369A1]',
    official_regulation: 'text-[#065F46]',
    commercial_buyer_requirement: 'text-[#92400E]',
    third_party_estimate: 'text-[#B45309]',
    indicative_benchmark: 'text-[#475569]',
    ai_generated_estimate: 'text-[#4338CA]',
  };
  return (
    <span className={cn('text-[11px] font-medium whitespace-nowrap', colorMap[provenance])}>
      [{label}]
    </span>
  );
}

export function VerificationTag({
  state,
  locale,
}: {
  state: VerificationState;
  locale: Locale;
}) {
  const t = getTranslations(locale);
  const label = t.marketIntel.verification[state];
  const styleMap: Record<VerificationState, string> = {
    verified: 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]',
    unverified: 'border-[#CBD5E1] bg-[#F8FAFC] text-[#475569]',
    outdated_review_due: 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]',
  };
  const Icon =
    state === 'verified'
      ? CheckCircle2
      : state === 'outdated_review_due'
        ? AlertTriangle
        : Clock;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap',
        styleMap[state]
      )}
    >
      <Icon className="h-3 w-3 shrink-0" />
      <span>{label}</span>
    </span>
  );
}

export function AttractivenessTierTag({
  tier,
  locale,
}: {
  tier: OpportunityAttractivenessTier;
  locale: Locale;
}) {
  const t = getTranslations(locale);
  const label = t.marketIntel.attractiveness[tier];
  const styleMap: Record<OpportunityAttractivenessTier, string> = {
    tier_a: 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]',
    tier_b: 'border-[#BAE6FD] bg-[#F0F9FF] text-[#0369A1]',
    tier_c: 'border-[#CBD5E1] bg-[#F8FAFC] text-[#475569]',
    blocked_incomplete: 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap',
        styleMap[tier]
      )}
    >
      <span>{label}</span>
    </span>
  );
}

interface MarketModuleShellProps {
  locale: Locale;
  activeSubId: MarketModuleSubId;
  title: string;
  subtitle: string;
  originName?: string;
  actions?: React.ReactNode;
  onNavigate: (moduleId: ModuleId) => void;
  children: React.ReactNode;
}

export function MarketModuleShell({
  locale,
  activeSubId,
  title,
  subtitle,
  originName = 'Egypt',
  actions,
  onNavigate,
  children,
}: MarketModuleShellProps) {
  const t = getTranslations(locale);

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-[#0D9488]">
            <span>{t.modules.markets_pricing.title}</span>
            <span>·</span>
            <span className="text-[#64748B]">
              {locale === 'ar'
                ? `منشأ التصدير الأساسي: ${originName}`
                : `Configured Export Origin: ${originName}`}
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
          {MARKET_SUBMENU_TABS.map((tab) => {
            const Icon = tab.icon;
            const active =
              activeSubId === tab.id ||
              (tab.id === 'mi_countries' && activeSubId === 'mi_country_profile');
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
        <span>{t.marketIntel.demoDataBanner}</span>
      </div>

      {children}
    </div>
  );
}
