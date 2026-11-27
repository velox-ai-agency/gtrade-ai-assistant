import {
  SAMPLE_ACTIVITIES,
  SAMPLE_ATTENTION_TASKS,
  SAMPLE_COMPANIES,
  SAMPLE_HERMES_INSIGHTS,
  SAMPLE_KPIS_BY_COMPANY,
  SAMPLE_ORDER_STATUS_METRICS,
  SAMPLE_ORG_UNITS,
  SAMPLE_SALES_SERIES,
  SAMPLE_SHIPMENTS,
} from '../data/sampleErpData';
import { ApiHealthStatus, ApiResponseEnvelope } from '../types/api';
import {
  ExecutiveDashboardPayload,
  FulfillmentMode,
  OrgBranchUnit,
  TenantCompany,
  UpcomingShipmentRow,
} from '../types/domain';
import { erpApiClient } from './apiClient';

const TIMEFRAME_SCALE: Record<'30d' | '90d' | 'ytd', number> = {
  '30d': 0.34,
  '90d': 1,
  ytd: 2.85,
};

export function listCompanies(): TenantCompany[] {
  return SAMPLE_COMPANIES;
}

export function listOrgUnitsForCompany(companyId: string): OrgBranchUnit[] {
  return SAMPLE_ORG_UNITS.filter((u) => u.companyId === companyId);
}

export async function fetchBackendHealth(): Promise<ApiHealthStatus | null> {
  try {
    return await erpApiClient.getHealth();
  } catch {
    return null;
  }
}

export async function fetchExecutiveDashboard(params: {
  companyId: string;
  branchId: string | null;
  timeframe: '30d' | '90d' | 'ytd';
}): Promise<ApiResponseEnvelope<ExecutiveDashboardPayload>> {
  const company =
    SAMPLE_COMPANIES.find((c) => c.id === params.companyId) ?? SAMPLE_COMPANIES[0];
  const activeBranch = params.branchId
    ? SAMPLE_ORG_UNITS.find(
        (b) => b.id === params.branchId && b.companyId === company.id
      ) ?? null
    : null;

  const scale = TIMEFRAME_SCALE[params.timeframe];
  const branchFactor = activeBranch ? 0.58 : 1;

  const rawKpis =
    SAMPLE_KPIS_BY_COMPANY[company.id] ??
    SAMPLE_KPIS_BY_COMPANY['cmp-delta-horizon'];

  const kpis = rawKpis.map((kpi) => {
    if (kpi.valueType === 'currency' && typeof kpi.numericValueUsd === 'number') {
      const scaled =
        kpi.id === 'inventory_value' || kpi.id === 'outstanding_receivables'
          ? Math.round(kpi.numericValueUsd * branchFactor)
          : Math.round(kpi.numericValueUsd * scale * branchFactor);
      return { ...kpi, numericValueUsd: scaled };
    }
    if (kpi.valueType === 'count' && typeof kpi.countValue === 'number') {
      const scaledCount =
        kpi.id === 'shipments_in_transit' || kpi.id === 'active_orders'
          ? Math.max(1, Math.round(kpi.countValue * branchFactor))
          : Math.max(1, Math.round(kpi.countValue * (params.timeframe === 'ytd' ? 1.8 : 1) * branchFactor));
      return { ...kpi, countValue: scaledCount };
    }
    return kpi;
  });

  const companyMultiplier = company.id === 'cmp-nile-trading' ? 0.48 : 1;
  const salesPerformance = SAMPLE_SALES_SERIES.map((pt) => ({
    ...pt,
    exportSalesUsd: Math.round(pt.exportSalesUsd * companyMultiplier * branchFactor),
    procurementCostUsd: Math.round(pt.procurementCostUsd * companyMultiplier * branchFactor),
    grossProfitUsd: Math.round(pt.grossProfitUsd * companyMultiplier * branchFactor),
    shipmentsCount: Math.max(1, Math.round(pt.shipmentsCount * companyMultiplier * branchFactor)),
  }));

  const ordersByStatus = SAMPLE_ORDER_STATUS_METRICS.map((item) => ({
    ...item,
    count: Math.max(1, Math.round(item.count * companyMultiplier * branchFactor)),
    valueUsd: Math.round(item.valueUsd * companyMultiplier * branchFactor),
  }));

  const upcomingShipments = SAMPLE_SHIPMENTS.filter(
    (s) =>
      s.companyId === company.id &&
      (!activeBranch || s.branchId === activeBranch.id)
  );

  const tasksRequiringAttention = SAMPLE_ATTENTION_TASKS.filter(
    (t) =>
      t.companyId === company.id &&
      (!activeBranch || t.branchId === activeBranch.id)
  );

  const recentActivities = SAMPLE_ACTIVITIES.filter(
    (a) =>
      a.companyId === company.id &&
      (!activeBranch || a.branchId === activeBranch.id)
  );

  return {
    source: 'sample_data_fallback',
    requestId: `req-demo-${Date.now()}`,
    timestamp: new Date().toISOString(),
    data: {
      isSampleData: true,
      timeframe: params.timeframe,
      company,
      activeBranch,
      kpis,
      salesPerformance,
      ordersByStatus,
      upcomingShipments,
      tasksRequiringAttention,
      recentActivities,
      aiInsights: SAMPLE_HERMES_INSIGHTS,
    },
  };
}

export function filterShipments(
  shipments: UpcomingShipmentRow[],
  searchQuery: string,
  fulfillmentFilter: FulfillmentMode | 'all'
): UpcomingShipmentRow[] {
  const q = searchQuery.trim().toLowerCase();
  return shipments.filter((row) => {
    const matchesFulfillment =
      fulfillmentFilter === 'all' || row.fulfillmentMode === fulfillmentFilter;
    if (!matchesFulfillment) return false;
    if (!q) return true;
    return (
      row.orderNumber.toLowerCase().includes(q) ||
      row.documentNumber.toLowerCase().includes(q) ||
      row.buyerName.toLowerCase().includes(q) ||
      row.destinationCountry.toLowerCase().includes(q) ||
      row.destinationPort.toLowerCase().includes(q) ||
      row.productSummary.toLowerCase().includes(q) ||
      row.traceabilityLotCode.toLowerCase().includes(q)
    );
  });
}
