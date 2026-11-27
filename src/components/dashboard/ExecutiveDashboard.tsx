import { Building2, FilePlus2, Globe } from 'lucide-react';
import { getTranslations } from '../../i18n';
import { countCompletedSteps } from '../../services/companyOnboardingService';
import { filterShipments } from '../../services/erpService';
import { CompanyOnboardingProfile } from '../../types/companyOnboarding';
import {
  CurrencyCode,
  ExecutiveDashboardPayload,
  FulfillmentMode,
  Locale,
} from '../../types/domain';
import { ModuleId } from '../../types/navigation';
import { Button } from '../ui/button';
import { ErrorBanner, LoadingDashboardSkeleton } from '../ui/states';
import { HermesInsightsPanel } from './HermesInsightsPanel';
import { KpiGrid } from './KpiGrid';
import { OrderStatusBreakdown } from './OrderStatusBreakdown';
import { RecentActivitiesPanel } from './RecentActivitiesPanel';
import { SalesPerformanceChart } from './SalesPerformanceChart';
import { ShipmentsTable } from './ShipmentsTable';
import { TasksAttentionPanel } from './TasksAttentionPanel';

interface ExecutiveDashboardProps {
  locale: Locale;
  currency: CurrencyCode;
  timeframe: '30d' | '90d' | 'ytd';
  globalSearch: string;
  fulfillmentFilter: FulfillmentMode | 'all';
  payload: ExecutiveDashboardPayload | null;
  loading: boolean;
  error: string | null;
  activeCompanyProfile?: CompanyOnboardingProfile | null;
  onStartCompanyProfile?: () => Promise<void> | void;
  onChangeTimeframe: (tf: '30d' | '90d' | 'ytd') => void;
  onChangeFulfillmentFilter: (mode: FulfillmentMode | 'all') => void;
  onResetFilters: () => void;
  onRetry: () => void;
  onNavigateModule: (id: ModuleId) => void;
}

export function ExecutiveDashboard({
  locale,
  currency,
  timeframe,
  globalSearch,
  fulfillmentFilter,
  payload,
  loading,
  error,
  activeCompanyProfile = null,
  onStartCompanyProfile,
  onChangeTimeframe,
  onChangeFulfillmentFilter,
  onResetFilters,
  onRetry,
  onNavigateModule,
}: ExecutiveDashboardProps) {
  const t = getTranslations(locale);

  if (loading && !payload) {
    return <LoadingDashboardSkeleton />;
  }

  if (error && !payload) {
    return (
      <ErrorBanner
        message={error}
        retryLabel={t.common.retry}
        onRetry={onRetry}
      />
    );
  }

  if (!payload) return null;

  const filteredShipments = filterShipments(
    payload.upcomingShipments,
    globalSearch,
    fulfillmentFilter
  );

  return (
    <div className="space-y-6">
      {/* Page Header & Actions */}
      <div className="flex flex-col gap-4 border-b border-[#E2E8F0] pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
            <span className="font-semibold text-[#0D9488]">
              {t.dashboard.sampleDataTag}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {t.dashboard.operatingModelLabel}:{' '}
              <strong className="text-[#0F172A]">
                {t.dashboard.operatingModels[payload.company.operatingModel]}
              </strong>
            </span>
            {payload.activeBranch && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-[#0F2942]">
                  {payload.activeBranch.code} ({payload.activeBranch.unitType})
                </span>
              </>
            )}
          </div>
          <h1 className="mt-1 font-display text-xl font-bold tracking-tight text-[#0F172A] sm:text-2xl">
            {t.dashboard.title}
          </h1>
          <p className="mt-0.5 text-xs text-[#64748B]">
            {t.dashboard.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Timeframe Segmented Control */}
          <div className="inline-flex items-center rounded-md border border-[#E2E8F0] bg-[#F1F5F9] p-0.5">
            {(['30d', '90d', 'ytd'] as const).map((tf) => {
              const active = timeframe === tf;
              return (
                <button
                  key={tf}
                  type="button"
                  onClick={() => onChangeTimeframe(tf)}
                  className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-white text-[#0F172A] shadow-xs'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  {t.dashboard.timeframeLabels[tf]}
                </button>
              );
            })}
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => onNavigateModule('mi_dashboard')}
          >
            <Globe className="h-3.5 w-3.5" />
            <span>{t.modules.markets_pricing.title}</span>
          </Button>

          <Button
            variant="default"
            size="sm"
            onClick={() => onNavigateModule('sales_export_orders')}
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            <span>{t.dashboard.newInquiryAction}</span>
          </Button>
        </div>
      </div>

      {/* Company Profile Onboarding Strip */}
      <div className="flex flex-col gap-3 rounded-lg border border-[#E2E8F0] bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#E2E8F0] bg-[#F8FAFC] text-[#0F2942]">
            <Building2 className="h-4 w-4" />
          </div>
          <div className="min-w-0 text-xs">
            {!activeCompanyProfile ? (
              <div className="font-semibold text-[#0F172A]">
                {t.companyOnboarding.dashboardBannerEmpty}
              </div>
            ) : activeCompanyProfile.status === 'draft' ? (
              <div className="font-semibold text-[#0F172A]">
                {t.companyOnboarding.dashboardBannerDraft
                  .replace(
                    '{answered}',
                    String(countCompletedSteps(activeCompanyProfile))
                  )
                  .replace(
                    '{step}',
                    activeCompanyProfile.currentStep === 'review'
                      ? t.companyOnboarding.questions.review.prompt
                      : t.companyOnboarding.fields[activeCompanyProfile.currentStep]
                  )}
              </div>
            ) : (
              <div className="font-semibold text-[#0F172A]">
                {t.companyOnboarding.dashboardBannerConfirmed.replace(
                  '{name}',
                  activeCompanyProfile.companyName.value ||
                    t.companyOnboarding.untitledCompany
                )}
              </div>
            )}
          </div>
        </div>
        <div className="shrink-0">
          {!activeCompanyProfile ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                onStartCompanyProfile
                  ? void onStartCompanyProfile()
                  : onNavigateModule('company_settings')
              }
            >
              <span>{t.companyOnboarding.startButton}</span>
            </Button>
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={() => onNavigateModule('company_settings')}
            >
              <span>
                {activeCompanyProfile.status === 'draft'
                  ? t.companyOnboarding.resumeDraftButton
                  : t.companyOnboarding.viewProfileButton}
              </span>
            </Button>
          )}
        </div>
      </div>

      {/* 10 Executive KPIs */}
      <KpiGrid locale={locale} currency={currency} kpis={payload.kpis} />

      {/* Charts Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-7">
          <SalesPerformanceChart
            locale={locale}
            currency={currency}
            data={payload.salesPerformance}
          />
        </div>
        <div className="lg:col-span-5">
          <OrderStatusBreakdown
            locale={locale}
            currency={currency}
            data={payload.ordersByStatus}
          />
        </div>
      </div>

      {/* Upcoming Shipments Table */}
      <ShipmentsTable
        locale={locale}
        currency={currency}
        shipments={filteredShipments}
        fulfillmentFilter={fulfillmentFilter}
        onChangeFulfillmentFilter={onChangeFulfillmentFilter}
        onResetFilters={onResetFilters}
      />

      {/* Attention Tasks, Recent Activities, and Hermes Demo Insights */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-4">
          <TasksAttentionPanel
            locale={locale}
            tasks={payload.tasksRequiringAttention}
            onNavigateModule={onNavigateModule}
          />
        </div>
        <div className="lg:col-span-4">
          <RecentActivitiesPanel
            locale={locale}
            activities={payload.recentActivities}
          />
        </div>
        <div className="lg:col-span-4">
          <HermesInsightsPanel
            locale={locale}
            insights={payload.aiInsights}
            onNavigateModule={onNavigateModule}
          />
        </div>
      </div>
    </div>
  );
}
