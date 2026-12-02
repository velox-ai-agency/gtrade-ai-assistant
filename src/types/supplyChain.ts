export type SupplierKind =
  | 'farm_grower'
  | 'raw_aggregator'
  | 'outsource_packhouse';

export type SupplierStatus = 'approved' | 'probation' | 'suspended';

export type GgnComplianceStatus =
  | 'valid'
  | 'expiring_soon'
  | 'expired'
  | 'pending_audit';

export type SupplierPaymentTerm =
  | 'CASH_GATE'
  | 'TT_7_DAYS'
  | 'TT_14_DAYS'
  | 'LC_DOMESTIC';

export interface SupplierFarmBlock {
  id: string;
  blockCode: string;
  region: string;
  cropFocus: string;
  acreageFeddans: number;
  ggnPlotRef: string;
}

export interface SupplyChainSupplier {
  id: string;
  supplierCode: string;
  legalName: string;
  tradingName: string;
  kind: SupplierKind;
  governorateOrRegion: string;
  country: string;
  status: SupplierStatus;
  ggnNumber: string;
  ggnExpiryDate: string;
  ggnStatus: GgnComplianceStatus;
  certifications: string[];
  cropsSupplied: string[];
  harvestMonths: number[];
  defaultPaymentTerm: SupplierPaymentTerm;
  capacityMtPerWeek: number;
  primaryContactName: string;
  primaryContactPhone: string;
  blocks: SupplierFarmBlock[];
  notes: string;
  isDemoData: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ProcurementModel = 'raw_harvest' | 'finished_packed';

export type PurchaseOrderStatus =
  | 'draft'
  | 'pending_approval'
  | 'approved'
  | 'partially_received'
  | 'received'
  | 'cancelled';

export interface SupplyChainPurchaseOrder {
  id: string;
  poCode: string;
  supplierId: string;
  supplierCode: string;
  supplierName: string;
  procurementModel: ProcurementModel;
  linkedInquiryCode: string | null;
  productName: string;
  variety: string;
  grade: string;
  packagingSpec: string;
  orderedQuantityMt: number;
  receivedQuantityMt: number;
  unitPriceUsdPerMt: number;
  totalAmountUsd: number;
  expectedDeliveryDate: string;
  receivingFacility: string;
  status: PurchaseOrderStatus;
  requiresExecutiveApproval: boolean;
  approvalWorkflowRef: string | null;
  notes: string;
  createdBy: string;
  isDemoData: boolean;
  createdAt: string;
  updatedAt: string;
}

export type MrlLabStatus = 'pending_lab' | 'passed' | 'failed_mrl';

export type LotReleaseStatus =
  | 'pending_qc'
  | 'released'
  | 'quarantined_mrl_hold'
  | 'rejected_return';

export interface QcInspectionRecord {
  id: string;
  receiptCode: string;
  lotCode: string;
  poId: string;
  poCode: string;
  supplierId: string;
  supplierCode: string;
  supplierName: string;
  farmBlockCode: string;
  productName: string;
  variety: string;
  receivedDate: string;
  grossWeightKg: number;
  tareWeightKg: number;
  netWeightKg: number;
  pulpTempC: number;
  brixPercent: number | null;
  defectPercent: number;
  maxAllowedDefectPercent: number;
  mrlLabRef: string;
  mrlStatus: MrlLabStatus;
  lotReleaseStatus: LotReleaseStatus;
  quarantineReason: string | null;
  inspectorName: string;
  approvalWorkflowRef: string | null;
  notes: string;
  isDemoData: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SupplyChainActivity {
  id: string;
  timestampIso: string;
  actor: string;
  moduleId: 'farms_suppliers' | 'procurement_sourcing' | 'receiving_qc';
  referenceCode: string;
  summary: string;
  eventType:
    | 'supplier_created'
    | 'supplier_updated'
    | 'block_added'
    | 'po_created'
    | 'po_approved'
    | 'po_staged_workflow'
    | 'receipt_logged'
    | 'mrl_hold_triggered'
    | 'lot_released'
    | 'ai_advisory';
}

export interface SupplyChainAiAdvisory {
  moduleId: 'farms_suppliers' | 'procurement_sourcing' | 'receiving_qc';
  generatedAt: string;
  providerLabel: string;
  summary: string;
  alerts: string[];
  recommendations: string[];
}

export interface SupplyChainInquiryRef {
  inquiryCode: string;
  buyerCompany: string;
  productName: string;
}

export interface SupplyChainSnapshot {
  suppliers: SupplyChainSupplier[];
  purchaseOrders: SupplyChainPurchaseOrder[];
  qcInspections: QcInspectionRecord[];
  activities: SupplyChainActivity[];
  availableInquiryRefs: SupplyChainInquiryRef[];
  summary: {
    totalSuppliers: number;
    approvedSuppliersCount: number;
    expiringGgnCount: number;
    suspendedSuppliersCount: number;
    activePosCount: number;
    pendingApprovalPosCount: number;
    totalCommittedUsd: number;
    totalReceiptsCount: number;
    quarantinedLotsCount: number;
    releasedLotsCount: number;
    averageDefectPercent: number;
  };
}
