export type Locale = 'en' | 'ar';

export const DEFAULT_COMPANY_ID = 'cmp-delta-horizon';

export type CurrencyCode = 'USD' | 'EUR' | 'EGP';

export type UnitOfMeasure = 'MT' | 'KG' | 'Carton' | 'Pallet' | 'Container_40HC';

export type ExportOperatingModel = 'trading' | 'packing_house' | 'hybrid';

export type FulfillmentMode =
  | 'purchased_packed'
  | 'internal_packing'
  | 'outsourced_packing'
  | 'inventory_fulfillment';

export type OrgUnitType =
  | 'company'
  | 'branch'
  | 'packing_facility'
  | 'warehouse'
  | 'farm'
  | 'department';

export type OrderLifecycleStatus =
  | 'inquiry'
  | 'quoted'
  | 'confirmed'
  | 'sourcing_packing'
  | 'docs_customs'
  | 'in_transit'
  | 'delivered';

export interface TenantCompany {
  id: string;
  tenantId: string;
  code: string;
  name: string;
  nameAr: string;
  country: string;
  baseCurrency: CurrencyCode;
  operatingModel: ExportOperatingModel;
  supportedFulfillmentModes: FulfillmentMode[];
}

export interface OrgBranchUnit {
  id: string;
  companyId: string;
  code: string;
  name: string;
  nameAr: string;
  unitType: OrgUnitType;
  location: string;
}

export interface ExecutiveKpi {
  id:
    | 'total_sales'
    | 'active_orders'
    | 'new_leads'
    | 'qualified_buyers'
    | 'pending_quotations'
    | 'procurement_value'
    | 'inventory_value'
    | 'shipments_in_transit'
    | 'outstanding_receivables'
    | 'estimated_gross_profit';
  labelKey: string;
  valueType: 'currency' | 'count';
  numericValueUsd?: number;
  countValue?: number;
  deltaLabel: string;
  deltaDirection: 'up' | 'down' | 'neutral';
  contextNote: string;
}

export interface SalesPerformancePoint {
  month: string;
  exportSalesUsd: number;
  procurementCostUsd: number;
  grossProfitUsd: number;
  shipmentsCount: number;
}

export interface OrderStatusMetric {
  status: OrderLifecycleStatus;
  count: number;
  valueUsd: number;
}

export interface UpcomingShipmentRow {
  id: string;
  tenantId: string;
  companyId: string;
  branchId: string;
  documentNumber: string;
  orderNumber: string;
  buyerName: string;
  destinationCountry: string;
  destinationPort: string;
  productSummary: string;
  quantityValue: number;
  uom: UnitOfMeasure;
  fulfillmentMode: FulfillmentMode;
  facilityOrSupplier: string;
  etdDate: string;
  carrierOrVessel: string;
  incoterm: 'FOB' | 'CIF' | 'CFR' | 'DDP';
  orderValueUsd: number;
  status: OrderLifecycleStatus;
  traceabilityLotCode: string;
}

export interface AttentionTaskItem {
  id: string;
  tenantId: string;
  companyId: string;
  branchId: string;
  referenceNumber: string;
  title: string;
  titleAr: string;
  moduleRef: string;
  priority: 'high' | 'medium' | 'low';
  dueLabel: string;
  assignedRole: string;
  fulfillmentMode?: FulfillmentMode;
  status: 'pending_approval' | 'action_required' | 'review';
}

export interface ActivityAuditEntry {
  id: string;
  tenantId: string;
  companyId: string;
  branchId: string;
  documentNumber: string;
  actorName: string;
  actorType: 'erp_user' | 'hermes_draft' | 'n8n_trigger';
  actionText: string;
  actionTextAr: string;
  moduleLabel: string;
  timestampIso: string;
}

export interface HermesInsightItem {
  id: string;
  agentName: string;
  skillUsed: string;
  severity: 'advisory' | 'opportunity' | 'risk';
  title: string;
  summary: string;
  proposedActionLabel: string;
  targetModuleId: string;
  requiresApproval: boolean;
  isDemoSimulation: true;
}

export interface NotificationItem {
  id: string;
  title: string;
  detail: string;
  timeAgo: string;
  read: boolean;
  moduleId: string;
}

export interface ExecutiveDashboardPayload {
  isSampleData: true;
  timeframe: '30d' | '90d' | 'ytd';
  company: TenantCompany;
  activeBranch: OrgBranchUnit | null;
  kpis: ExecutiveKpi[];
  salesPerformance: SalesPerformancePoint[];
  ordersByStatus: OrderStatusMetric[];
  upcomingShipments: UpcomingShipmentRow[];
  tasksRequiringAttention: AttentionTaskItem[];
  recentActivities: ActivityAuditEntry[];
  aiInsights: HermesInsightItem[];
}
