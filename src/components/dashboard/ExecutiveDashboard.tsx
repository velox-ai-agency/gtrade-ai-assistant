import { Bot, FilePlus2 } from 'lucide-react';
import { getTranslations } from '../../i18n';
import { filterShipments } from '../../services/erpService';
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
  onChangeTimeframe: (tf: '30d' | '90d' | 'ytd') => void;
  onChangeFulfillmentFilter: (mode: FulfillmentMode | 'all') => void;
  onResetFilters: () => void;
  onRetry: () => void;
  onNavigateModule: (id: ModuleId) => void;
  onOpenHermesWithPrompt: (prompt?: string) => void;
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
  onChangeTimeframe,
  onChangeFulfillmentFilter,
  onResetFilters,
  onRetry,
  onNavigateModule,
  onOpenHermesWithPrompt,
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
            onClick={() =>
              onOpenHermesWithPrompt(
                'Analyze our pending citrus and strawberry export inquiries for margin and cold-chain readiness.'
              )
            }
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            <span>{t.dashboard.newInquiryAction}</span>
          </Button>

          <Button
            variant="default"
            size="sm"
            onClick={() => onOpenHermesWithPrompt()}
          >
            <Bot className="h-3.5 w-3.5" />
            <span>{t.topBar.askHermes}</span>
          </Button>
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
            onOpenHermesWithPrompt={onOpenHermesWithPrompt}
          />
        </div>
      </div>
    </div>
  );
}
