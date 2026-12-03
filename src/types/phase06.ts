export type TraceChainStatus = 'verified_complete' | 'action_required' | 'recalled_sim';

export interface TraceabilityChainRecord {
  id: string;
  traceCode: string;
  ggnNumber: string;
  farmName: string;
  farmBlockCode: string;
  poCode: string;
  qcLotCode: string;
  batchCode: string | null;
  inventoryCode: string | null;
  packetCode: string | null;
  shipmentCode: string | null;
  containerOrAwb: string | null;
  buyerName: string;
  destinationCountry: string;
  productName: string;
  variety: string;
  mrlLabRef: string;
  mrlCompliant: boolean;
  euUkRuleStatus: 'passed' | 'review_needed';
  qrPayloadUri: string;
  status: TraceChainStatus;
  lastAuditedAt: string;
  notes: string;
  isDemoData: boolean;
}

export interface RecallSimulationRecord {
  id: string;
  simulationCode: string;
  direction: 'backward_from_container' | 'forward_from_block';
  triggerQuery: string;
  affectedTraceCodes: string[];
  affectedShipments: string[];
  affectedBuyers: string[];
  totalExposureKg: number;
  executedBy: string;
  executedAt: string;
  summary: string;
}

export type InvoiceDirection = 'receivable_ar' | 'payable_ap';
export type LedgerEntryStatus =
  | 'open'
  | 'partially_settled'
  | 'settled'
  | 'overdue';

export interface FinanceLedgerItem {
  id: string;
  entryCode: string;
  direction: InvoiceDirection;
  counterpartyName: string;
  referenceCode: string;
  linkedShipmentCode: string | null;
  currency: 'USD' | 'EUR' | 'GBP' | 'EGP';
  originalAmount: number;
  fxRateToUsd: number;
  usdEquivalent: number;
  settledUsd: number;
  outstandingUsd: number;
  dueDate: string;
  paymentInstrument: 'LC_AT_SIGHT' | 'CAD' | 'TT' | 'LOCAL_SUPPLIER_SETTLEMENT';
  status: LedgerEntryStatus;
  notes: string;
  isDemoData: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ExportRebateClaim {
  id: string;
  claimCode: string;
  shipmentCode: string;
  invoiceNumber: string;
  fobValueUsd: number;
  rebateRatePct: number;
  estimatedRebateEgp: number;
  status: 'eligible' | 'submitted' | 'disbursed';
  updatedAt: string;
}

export interface JournalEntryLine {
  accountCode: string;
  accountName: string;
  debitUsd: number;
  creditUsd: number;
}

export interface JournalEntryRecord {
  id: string;
  journalNumber: string;
  postingDate: string;
  referenceCode: string;
  memo: string;
  lines: JournalEntryLine[];
  totalDebitUsd: number;
  totalCreditUsd: number;
  postedBy: string;
  createdAt: string;
}

export interface ShipmentCostSheet {
  id: string;
  costSheetCode: string;
  shipmentCode: string;
  linkedOrderCode: string;
  buyerName: string;
  destinationPort: string;
  productName: string;
  netWeightKg: number;
  quotedMarginPct: number;
  revenueUsd: number;
  rawProcurementCostUsd: number;
  packingLaborOverheadUsd: number;
  packagingMaterialsUsd: number;
  coldStorageLocalTransportUsd: number;
  freightInsuranceFeesUsd: number;
  totalLandedCostUsd: number;
  grossProfitUsd: number;
  actualMarginPct: number;
  marginVariancePct: number;
  costPerKgUsd: number;
  marginAlert: boolean;
  notes: string;
  isDemoData: boolean;
  updatedAt: string;
}

export interface CorridorAnalyticsRow {
  corridor: string;
  destinationCountry: string;
  shipmentsCount: number;
  volumeMt: number;
  revenueUsd: number;
  grossProfitUsd: number;
  avgMarginPct: number;
}

export interface SupplierPerformanceRow {
  supplierName: string;
  ggnNumber: string;
  lotsCount: number;
  avgDefectPct: number;
  mrlPassRatePct: number;
  avgPackingYieldPct: number;
}

export interface Phase06AiAdvisory {
  moduleId:
    | 'compliance_traceability'
    | 'finance_accounting'
    | 'costing_profitability'
    | 'reports_analytics';
  generatedAt: string;
  providerLabel: string;
  summary: string;
  risks: string[];
  recommendations: string[];
}

export interface Phase06Snapshot {
  traceChains: TraceabilityChainRecord[];
  recallSimulations: RecallSimulationRecord[];
  financeItems: FinanceLedgerItem[];
  rebateClaims: ExportRebateClaim[];
  journalEntries: JournalEntryRecord[];
  costSheets: ShipmentCostSheet[];
  corridorAnalytics: CorridorAnalyticsRow[];
  supplierPerformance: SupplierPerformanceRow[];
  summary: {
    verifiedChainsCount: number;
    actionRequiredChainsCount: number;
    recallSimulationsCount: number;
    arOpenUsd: number;
    apOpenUsd: number;
    overdueEntriesCount: number;
    rebatePoolEgp: number;
    totalRevenueUsd: number;
    totalGrossProfitUsd: number;
    avgActualMarginPct: number;
    marginAlertCount: number;
    totalExportedMt: number;
  };
}
