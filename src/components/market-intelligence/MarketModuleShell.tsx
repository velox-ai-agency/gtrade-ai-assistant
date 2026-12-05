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
    official_statistic: 'text-[var(--status-verified-fg)]',
    actual_transaction: 'text-[var(--primary)]',
    published_market_price: 'text-[var(--text-secondary)]',
    official_regulation: 'text-[var(--status-verified-fg)]',
    commercial_buyer_requirement: 'text-[var(--status-review-fg)]',
    third_party_estimate: 'text-[var(--status-review-fg)]',
    indicative_benchmark: 'text-[var(--text-muted)]',
    ai_generated_estimate: 'text-[var(--primary)]',
  };
  return (
    <span className={cn('type-caption font-medium whitespace-nowrap', colorMap[provenance])}>
      {label}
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
    verified: 'text-[var(--status-verified-fg)]',
    unverified: 'text-[var(--status-unknown-fg)]',
    outdated_review_due: 'text-[var(--status-review-fg)]',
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
        'inline-flex items-center gap-1 type-caption font-medium whitespace-nowrap',
        styleMap[state]
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" />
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
    tier_a: 'text-[var(--status-verified-fg)]',
    tier_b: 'text-[var(--primary)]',
    tier_c: 'text-[var(--text-muted)]',
    blocked_incomplete: 'text-[var(--status-review-fg)]',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 type-caption font-semibold whitespace-nowrap',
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
    <div className="space-y-4">
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 type-caption">
            <span className="font-medium text-[var(--primary)]">
              {t.modules.markets_pricing.title}
            </span>
            <span aria-hidden="true">·</span>
            <span title={t.marketIntel.demoDataBanner} className="inline-flex items-center gap-1">
              <Info className="h-3 w-3 text-[var(--text-muted)]" />
              <span>
                {locale === 'ar'
                  ? `منشأ التصدير الأساسي: ${originName}`
                  : `Export Origin: ${originName}`}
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
