import crypto from 'node:crypto';
import {
  DEFAULT_COMPANY_ID,
  getActiveServerCompanyId,
  readScopedStoreFile,
  writeScopedStoreFile,
} from './companyScope';
import {
  GgnComplianceStatus,
  LotReleaseStatus,
  MrlLabStatus,
  ProcurementModel,
  PurchaseOrderStatus,
  QcInspectionRecord,
  SupplierKind,
  SupplierPaymentTerm,
  SupplierStatus,
  SupplyChainActivity,
  SupplyChainAiAdvisory,
  SupplyChainPurchaseOrder,
  SupplyChainSnapshot,
  SupplyChainSupplier,
} from '../src/types/supplyChain';
import { DataClassificationMode } from '../src/types/hermes';
import { callHermesBackend } from './hermesClient';
import { readInquiriesStore } from './inquiriesStore';
import { getSystemRuntimeSettingsPayload } from './systemSettingsStore';
import { createCustomApprovalRequest } from './workflowEngineStore';

const STORE_FILE = 'supply-chain.json';

interface PersistedSupplyChainStore {
  suppliers: SupplyChainSupplier[];
  purchaseOrders: SupplyChainPurchaseOrder[];
  qcInspections: QcInspectionRecord[];
  activities: SupplyChainActivity[];
}

const VALID_SUPPLIER_KINDS: SupplierKind[] = [
  'farm_grower',
  'raw_aggregator',
  'outsource_packhouse',
];

const VALID_SUPPLIER_STATUSES: SupplierStatus[] = [
  'approved',
  'probation',
  'suspended',
];

const VALID_PAYMENT_TERMS: SupplierPaymentTerm[] = [
  'CASH_GATE',
  'TT_7_DAYS',
  'TT_14_DAYS',
  'LC_DOMESTIC',
];

const VALID_PROCUREMENT_MODELS: ProcurementModel[] = [
  'raw_harvest',
  'finished_packed',
];

const VALID_MRL_STATUSES: MrlLabStatus[] = [
  'pending_lab',
  'passed',
  'failed_mrl',
];

const PO_EXECUTIVE_APPROVAL_THRESHOLD_USD = 25000;

function createHttpError(
  message: string,
  statusCode: number,
  code: string
): Error & { statusCode: number; code: string } {
  const err = new Error(message) as Error & {
    statusCode: number;
    code: string;
  };
  err.statusCode = statusCode;
  err.code = code;
  return err;
}

export function computeGgnComplianceStatus(
  expiryDateIso: string,
  ggnNumber: string
): GgnComplianceStatus {
  const trimmedGgn = (ggnNumber || '').trim();
  const trimmedExpiry = (expiryDateIso || '').trim();
  if (!trimmedGgn || !trimmedExpiry) {
    return 'pending_audit';
  }
  const expiryMs = Date.parse(`${trimmedExpiry}T23:59:59Z`);
  if (!Number.isFinite(expiryMs)) {
    return 'pending_audit';
  }
  const diffDays = (expiryMs - Date.now()) / 86400_000;
  if (diffDays < 0) return 'expired';
  if (diffDays <= 45) return 'expiring_soon';
  return 'valid';
}

function addDaysIsoDate(days: number): string {
  return new Date(Date.now() + days * 86400_000).toISOString().slice(0, 10);
}

function createNileTradingSeedData(): PersistedSupplyChainStore {
  const now = new Date().toISOString();
  const expiryValid = addDaysIsoDate(180);
  return {
    suppliers: [
      {
        id: 'sup-nvft-assiut-301',
        supplierCode: 'NVFT-SUP-301',
        legalName: 'Assiut Pomegranate Growers Cooperative (Sample)',
        tradingName: 'Assiut Growers Co-op',
        kind: 'outsource_packhouse',
        governorateOrRegion: 'Assiut / Upper Egypt',
        country: 'Egypt',
        status: 'approved',
        ggnNumber: 'GGN-4063061882101',
        ggnExpiryDate: expiryValid,
        ggnStatus: computeGgnComplianceStatus(expiryValid, 'GGN-4063061882101'),
        certifications: ['GLOBALG.A.P.', 'GRASP', 'ISO 22000'],
        cropsSupplied: ['Pomegranates', 'Medjool Dates'],
        harvestMonths: [8, 9, 10, 11],
        defaultPaymentTerm: 'TT_7_DAYS',
        capacityMtPerWeek: 120,
        primaryContactName: 'Eng. Gamal Mansour (Sample)',
        primaryContactPhone: '+20 10 0000 7731',
        blocks: [],
        notes: 'NVFT Trading contract packhouse supplying finished packed cartons.',
        isDemoData: true,
        createdAt: '2026-11-10T09:00:00Z',
        updatedAt: now,
      },
    ],
    purchaseOrders: [
      {
        id: 'po-nvft-508',
        poCode: 'PO-2026-508',
        supplierId: 'sup-nvft-assiut-301',
        supplierCode: 'NVFT-SUP-301',
        supplierName: 'Assiut Growers Co-op',
        procurementModel: 'finished_packed',
        linkedInquiryCode: 'NVFT-ORD-201',
        productName: 'Pomegranates',
        variety: 'Wonderful',
        grade: 'Class I Export',
        packagingSpec: '5kg Open-Top Carton',
        orderedQuantityMt: 50,
        receivedQuantityMt: 0,
        unitPriceUsdPerMt: 720,
        totalAmountUsd: 36000,
        expectedDeliveryDate: addDaysIsoDate(5),
        receivingFacility: '10th of Ramadan Consolidation Hub',
        status: 'pending_approval',
        requiresExecutiveApproval: true,
        approvalWorkflowRef: 'WF-RULE-PROC-03',
        notes: '50 MT packed pomegranates for Marseille Fos shipment.',
        createdBy: 'NVFT Procurement Desk',
        isDemoData: true,
        createdAt: now,
        updatedAt: now,
      },
    ],
    qcInspections: [],
    activities: [
      {
        id: 'sc-act-nvft-01',
        timestampIso: now,
        actor: 'NVFT Procurement Desk',
        moduleId: 'procurement_sourcing',
        referenceCode: 'PO-2026-508',
        summary: 'Issued finished-packed purchase order PO-2026-508 to Assiut Growers Co-op.',
        eventType: 'po_staged_workflow',
      },
    ],
  };
}

function createSeedData(
  companyId = getActiveServerCompanyId()
): PersistedSupplyChainStore {
  if (companyId === DEFAULT_COMPANY_ID) {
    return createDeltaHorizonSeedData();
  }
  if (companyId === 'cmp-nile-trading') {
    return createNileTradingSeedData();
  }
  return { suppliers: [], purchaseOrders: [], qcInspections: [], activities: [] };
}

function createDeltaHorizonSeedData(): PersistedSupplyChainStore {
  const now = new Date().toISOString();
  const expiryValidLong = addDaysIsoDate(210);
  const expirySoon = addDaysIsoDate(22);
  const expiryValidPack = addDaysIsoDate(165);

  const suppliers: SupplyChainSupplier[] = [
    {
      id: 'sup-nile-citrus-2041',
      supplierCode: 'SUP-FRM-2041',
      legalName: 'Nile Oasis Agricultural Farms LLC (Demo Record)',
      tradingName: 'Nile Oasis Citrus',
      kind: 'farm_grower',
      governorateOrRegion: 'Beheira / Nubariya',
      country: 'Egypt',
      status: 'approved',
      ggnNumber: '4059883412011',
      ggnExpiryDate: expiryValidLong,
      ggnStatus: computeGgnComplianceStatus(expiryValidLong, '4059883412011'),
      certifications: ['GlobalG.A.P. IFA v6', 'GRASP', 'LEAF Marque'],
      cropsSupplied: ['Valencia Oranges', 'Navel Oranges', 'Table Grapes'],
      harvestMonths: [1, 2, 3, 4, 5, 6, 12],
      defaultPaymentTerm: 'TT_7_DAYS',
      capacityMtPerWeek: 240,
      primaryContactName: 'Eng. Hesham El-Fiky (Demo)',
      primaryContactPhone: '+20 10 0000 4110',
      blocks: [
        {
          id: 'blk-nub-01',
          blockCode: 'BLK-NUB-A1',
          region: 'Nubariya Km 71',
          cropFocus: 'Valencia Oranges (Olinda)',
          acreageFeddans: 145,
          ggnPlotRef: 'GGN-4059883412011-01',
        },
        {
          id: 'blk-nub-02',
          blockCode: 'BLK-NUB-B3',
          region: 'Nubariya South',
          cropFocus: 'Early Sweet Grapes',
          acreageFeddans: 82,
          ggnPlotRef: 'GGN-4059883412011-02',
        },
      ],
      notes: 'Primary drip-irrigated desert farm for EU/UK supermarket citrus and spring table grapes.',
      isDemoData: true,
      createdAt: '2026-11-10T08:00:00Z',
      updatedAt: now,
    },
    {
      id: 'sup-delta-sun-2042',
      supplierCode: 'SUP-PCK-2042',
      legalName: 'Delta Sun Outsourced Grading & Packing Co. (Demo Record)',
      tradingName: 'Delta Sun Packhouse',
      kind: 'outsource_packhouse',
      governorateOrRegion: 'Qalyubia / Sadat Corridor',
      country: 'Egypt',
      status: 'approved',
      ggnNumber: '4063061984220',
      ggnExpiryDate: expiryValidPack,
      ggnStatus: computeGgnComplianceStatus(expiryValidPack, '4063061984220'),
      certifications: ['BRCGS Food Safety', 'GlobalG.A.P. CoC', 'SEDEX/SMETA'],
      cropsSupplied: ['Fresh Strawberries', 'Valencia Oranges'],
      harvestMonths: [1, 2, 3, 11, 12],
      defaultPaymentTerm: 'TT_14_DAYS',
      capacityMtPerWeek: 165,
      primaryContactName: 'Mona El-Shenawy (Demo)',
      primaryContactPhone: '+20 12 0000 7230',
      blocks: [
        {
          id: 'blk-pck-line1',
          blockCode: 'LINE-BERRY-01',
          region: 'Sadat Industrial Packhouse',
          cropFocus: 'Fortuna Strawberries (8x250g clamshell)',
          acreageFeddans: 0,
          ggnPlotRef: 'COC-4063061984220',
        },
      ],
      notes: 'Used for finished-packed air cargo strawberry programs and peak citrus overflow.',
      isDemoData: true,
      createdAt: '2026-11-14T10:30:00Z',
      updatedAt: now,
    },
    {
      id: 'sup-oasis-onions-2043',
      supplierCode: 'SUP-AGG-2043',
      legalName: 'Fayoum & Minya Field Aggregators Cooperative (Demo Record)',
      tradingName: 'Oasis Onion & Potato Co-op',
      kind: 'raw_aggregator',
      governorateOrRegion: 'Minya / Fayoum',
      country: 'Egypt',
      status: 'probation',
      ggnNumber: '4056186330905',
      ggnExpiryDate: expirySoon,
      ggnStatus: computeGgnComplianceStatus(expirySoon, '4056186330905'),
      certifications: ['GlobalG.A.P.', 'CAPQ Registered Collection Center'],
      cropsSupplied: ['Dry Onions', 'Table Potatoes'],
      harvestMonths: [3, 4, 5, 6, 7],
      defaultPaymentTerm: 'CASH_GATE',
      capacityMtPerWeek: 310,
      primaryContactName: 'Sayed Abdel-Moneim (Demo)',
      primaryContactPhone: '+20 11 0000 9055',
      blocks: [
        {
          id: 'blk-min-04',
          blockCode: 'MIN-ONION-04',
          region: 'Beni Mazar, Minya',
          cropFocus: 'Golden Yellow Dry Onions',
          acreageFeddans: 210,
          ggnPlotRef: 'GGN-4056186330905-04',
        },
      ],
      notes: 'GGN renewal audit scheduled within 22 days; all inbound potato/onion lots require strict MRL pre-check.',
      isDemoData: true,
      createdAt: '2026-11-18T11:15:00Z',
      updatedAt: now,
    },
  ];

  const purchaseOrders: SupplyChainPurchaseOrder[] = [
    {
      id: 'po-seed-401',
      poCode: 'PO-2026-401',
      supplierId: 'sup-nile-citrus-2041',
      supplierCode: 'SUP-FRM-2041',
      supplierName: 'Nile Oasis Citrus',
      procurementModel: 'raw_harvest',
      linkedInquiryCode: null,
      productName: 'Valencia Oranges',
      variety: 'Olinda Valencia',
      grade: 'Class I Export',
      packagingSpec: 'Loose field harvest bins (400kg macrobin)',
      orderedQuantityMt: 52,
      receivedQuantityMt: 26,
      unitPriceUsdPerMt: 415,
      totalAmountUsd: 21580,
      expectedDeliveryDate: addDaysIsoDate(1),
      receivingFacility: 'Nubariya Packhouse Gate 1',
      status: 'partially_received',
      requiresExecutiveApproval: false,
      approvalWorkflowRef: null,
      notes: 'Internal sorting & telescoping 15kg carton packing run for Rotterdam reefer allocation.',
      createdBy: 'Tarek El-Masry',
      isDemoData: true,
      createdAt: '2026-11-28T09:00:00Z',
      updatedAt: now,
    },
    {
      id: 'po-seed-402',
      poCode: 'PO-2026-402',
      supplierId: 'sup-delta-sun-2042',
      supplierCode: 'SUP-PCK-2042',
      supplierName: 'Delta Sun Packhouse',
      procurementModel: 'finished_packed',
      linkedInquiryCode: null,
      productName: 'Fresh Strawberries',
      variety: 'Fortuna',
      grade: 'Extra Class',
      packagingSpec: '10x250g ventilated PET clamshell carton (2.5kg net)',
      orderedQuantityMt: 12,
      receivedQuantityMt: 0,
      unitPriceUsdPerMt: 2450,
      totalAmountUsd: 29400,
      expectedDeliveryDate: addDaysIsoDate(3),
      receivingFacility: 'Cairo Airport Cold Vault',
      status: 'pending_approval',
      requiresExecutiveApproval: true,
      approvalWorkflowRef: 'PO-2026-402',
      notes: 'Purchased pre-packed finished export cartons; staged for two-stage QA & Finance release.',
      createdBy: 'Karim Abdelrahman',
      isDemoData: true,
      createdAt: '2026-11-29T13:10:00Z',
      updatedAt: now,
    },
    {
      id: 'po-seed-403',
      poCode: 'PO-2026-403',
      supplierId: 'sup-oasis-onions-2043',
      supplierCode: 'SUP-AGG-2043',
      supplierName: 'Oasis Onion & Potato Co-op',
      procurementModel: 'raw_harvest',
      linkedInquiryCode: null,
      productName: 'Dry Onions',
      variety: 'Giza 20 Golden',
      grade: 'Class I',
      packagingSpec: '25kg breathable red mesh jumbo sacks',
      orderedQuantityMt: 35,
      receivedQuantityMt: 18,
      unitPriceUsdPerMt: 320,
      totalAmountUsd: 11200,
      expectedDeliveryDate: addDaysIsoDate(2),
      receivingFacility: 'Sokhna Consolidation Dock',
      status: 'partially_received',
      requiresExecutiveApproval: false,
      approvalWorkflowRef: null,
      notes: 'Pre-shipment fungicide residue verification mandatory prior to packhouse release.',
      createdBy: 'Youssef Mansour',
      isDemoData: true,
      createdAt: '2026-11-30T08:40:00Z',
      updatedAt: now,
    },
  ];

  const qcInspections: QcInspectionRecord[] = [
    {
      id: 'qc-seed-801',
      receiptCode: 'GRN-2026-801',
      lotCode: 'LOT-2026-1101',
      poId: 'po-seed-401',
      poCode: 'PO-2026-401',
      supplierId: 'sup-nile-citrus-2041',
      supplierCode: 'SUP-FRM-2041',
      supplierName: 'Nile Oasis Citrus',
      farmBlockCode: 'BLK-NUB-A1',
      productName: 'Valencia Oranges',
      variety: 'Olinda Valencia',
      receivedDate: addDaysIsoDate(-1),
      grossWeightKg: 26600,
      tareWeightKg: 600,
      netWeightKg: 26000,
      pulpTempC: 6.4,
      brixPercent: 11.8,
      defectPercent: 1.8,
      maxAllowedDefectPercent: 4.0,
      mrlLabRef: 'CAPQ-LAB-88412',
      mrlStatus: 'passed',
      lotReleaseStatus: 'released',
      quarantineReason: null,
      inspectorName: 'Dr. Hala Mansour',
      approvalWorkflowRef: null,
      notes: 'Clean rind, firm albedo, zero Alternaria or oleocellosis spots; released to line.',
      isDemoData: true,
      createdAt: '2026-11-30T15:20:00Z',
      updatedAt: now,
    },
    {
      id: 'qc-seed-802',
      receiptCode: 'GRN-2026-802',
      lotCode: 'LOT-2026-1102',
      poId: 'po-seed-403',
      poCode: 'PO-2026-403',
      supplierId: 'sup-oasis-onions-2043',
      supplierCode: 'SUP-AGG-2043',
      supplierName: 'Oasis Onion & Potato Co-op',
      farmBlockCode: 'MIN-ONION-04',
      productName: 'Dry Onions',
      variety: 'Giza 20 Golden',
      receivedDate: addDaysIsoDate(0),
      grossWeightKg: 18450,
      tareWeightKg: 450,
      netWeightKg: 18000,
      pulpTempC: 18.2,
      brixPercent: null,
      defectPercent: 6.5,
      maxAllowedDefectPercent: 4.5,
      mrlLabRef: 'SGS-EG-99201',
      mrlStatus: 'failed_mrl',
      lotReleaseStatus: 'quarantined_mrl_hold',
      quarantineReason:
        'EU MRL screening flagged carbendazim trace above 0.1 mg/kg limit and defect rate (6.5%) exceeded tolerance (4.5%).',
      inspectorName: 'Dr. Hala Mansour',
      approvalWorkflowRef: 'LOT-2026-1102',
      notes: 'Segregated in Quarantine Bay Q2; supplier return/disposal review required.',
      isDemoData: true,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const activities: SupplyChainActivity[] = [
    {
      id: 'sc-act-seed-01',
      timestampIso: now,
      actor: 'Receiving & QC Desk',
      moduleId: 'receiving_qc',
      referenceCode: 'LOT-2026-1102',
      summary:
        'Automatic quarantine hold applied on GRN-2026-802 (Onion lot from Oasis Co-op) after MRL screen & 6.5% defect exceedance.',
      eventType: 'mrl_hold_triggered',
    },
    {
      id: 'sc-act-seed-02',
      timestampIso: now,
      actor: 'Commercial Procurement',
      moduleId: 'procurement_sourcing',
      referenceCode: 'PO-2026-402',
      summary:
        'PO-2026-402 ($29,400 USD finished-packed Fortuna strawberries) staged for multi-stage approval.',
      eventType: 'po_staged_workflow',
    },
  ];

  return { suppliers, purchaseOrders, qcInspections, activities };
}

async function readStore(): Promise<PersistedSupplyChainStore> {
  const companyId = getActiveServerCompanyId();
  try {
    const raw = await readScopedStoreFile(STORE_FILE, companyId);
    const parsed = JSON.parse(raw) as Partial<PersistedSupplyChainStore>;
    const seed = createSeedData(companyId);
    const suppliers = (
      Array.isArray(parsed.suppliers) ? parsed.suppliers : seed.suppliers
    ).map((sup) => ({
      ...sup,
      ggnStatus: computeGgnComplianceStatus(sup.ggnExpiryDate, sup.ggnNumber),
    }));
    return {
      suppliers,
      purchaseOrders: Array.isArray(parsed.purchaseOrders)
        ? parsed.purchaseOrders
        : seed.purchaseOrders,
      qcInspections: Array.isArray(parsed.qcInspections)
        ? parsed.qcInspections
        : seed.qcInspections,
      activities: Array.isArray(parsed.activities)
        ? parsed.activities
        : seed.activities,
    };
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      const seed = createSeedData(companyId);
      await writeStore(seed, companyId);
      return seed;
    }
    throw err;
  }
}

async function writeStore(
  data: PersistedSupplyChainStore,
  companyId = getActiveServerCompanyId()
): Promise<void> {
  await writeScopedStoreFile(STORE_FILE, JSON.stringify(data, null, 2), companyId);
}

function appendActivity(
  store: PersistedSupplyChainStore,
  entry: Omit<SupplyChainActivity, 'id' | 'timestampIso'>
): void {
  store.activities = [
    {
      id: `sc-act-${crypto.randomUUID().slice(0, 8)}`,
      timestampIso: new Date().toISOString(),
      ...entry,
    },
    ...store.activities,
  ].slice(0, 150);
}

function nextSupplierCode(
  existing: SupplyChainSupplier[],
  kind: SupplierKind
): string {
  const prefix =
    kind === 'outsource_packhouse'
      ? 'SUP-PCK'
      : kind === 'raw_aggregator'
        ? 'SUP-AGG'
        : 'SUP-FRM';
  const maxNum = existing.reduce((max, s) => {
    const m = /SUP-[A-Z]+-(\d+)/i.exec(s.supplierCode);
    if (!m) return max;
    const n = Number(m[1]);
    return Number.isFinite(n) && n > max ? n : max;
  }, 2043);
  return `${prefix}-${maxNum + 1}`;
}

function nextPoCode(existing: SupplyChainPurchaseOrder[]): string {
  const maxNum = existing.reduce((max, p) => {
    const m = /PO-\d{4}-(\d+)/i.exec(p.poCode);
    if (!m) return max;
    const n = Number(m[1]);
    return Number.isFinite(n) && n > max ? n : max;
  }, 403);
  return `PO-${new Date().getUTCFullYear()}-${maxNum + 1}`;
}

function nextReceiptAndLotCodes(existing: QcInspectionRecord[]): {
  receiptCode: string;
  lotCode: string;
} {
  const yr = new Date().getUTCFullYear();
  const maxGrn = existing.reduce((max, q) => {
    const m = /GRN-\d{4}-(\d+)/i.exec(q.receiptCode);
    if (!m) return max;
    const n = Number(m[1]);
    return Number.isFinite(n) && n > max ? n : max;
  }, 802);
  const maxLot = existing.reduce((max, q) => {
    const m = /LOT-\d{4}-(\d+)/i.exec(q.lotCode);
    if (!m) return max;
    const n = Number(m[1]);
    return Number.isFinite(n) && n > max ? n : max;
  }, 1102);
  return {
    receiptCode: `GRN-${yr}-${maxGrn + 1}`,
    lotCode: `LOT-${yr}-${maxLot + 1}`,
  };
}

export async function getSupplyChainSnapshot(): Promise<SupplyChainSnapshot> {
  const [store, inquiries] = await Promise.all([
    readStore(),
    readInquiriesStore().catch(() => []),
  ]);

  const expiringGgnCount = store.suppliers.filter(
    (s) => s.ggnStatus === 'expiring_soon' || s.ggnStatus === 'expired'
  ).length;
  const approvedSuppliersCount = store.suppliers.filter(
    (s) => s.status === 'approved'
  ).length;
  const suspendedSuppliersCount = store.suppliers.filter(
    (s) => s.status === 'suspended'
  ).length;

  const activePosCount = store.purchaseOrders.filter(
    (p) => p.status !== 'cancelled' && p.status !== 'received'
  ).length;
  const pendingApprovalPosCount = store.purchaseOrders.filter(
    (p) => p.status === 'pending_approval' || p.status === 'draft'
  ).length;
  const totalCommittedUsd = Math.round(
    store.purchaseOrders
      .filter((p) => p.status !== 'cancelled')
      .reduce((sum, p) => sum + p.totalAmountUsd, 0) * 100
  ) / 100;

  const quarantinedLotsCount = store.qcInspections.filter(
    (q) =>
      q.lotReleaseStatus === 'quarantined_mrl_hold' ||
      q.lotReleaseStatus === 'rejected_return'
  ).length;
  const releasedLotsCount = store.qcInspections.filter(
    (q) => q.lotReleaseStatus === 'released'
  ).length;
  const averageDefectPercent =
    store.qcInspections.length > 0
      ? Math.round(
          (store.qcInspections.reduce((s, q) => s + q.defectPercent, 0) /
            store.qcInspections.length) *
            100
        ) / 100
      : 0;

  return {
    suppliers: store.suppliers,
    purchaseOrders: store.purchaseOrders,
    qcInspections: store.qcInspections,
    activities: store.activities,
    availableInquiryRefs: inquiries.slice(0, 25).map((inq) => ({
      inquiryCode: inq.inquiryCode,
      buyerCompany: inq.buyerCompany || inq.buyerName || 'Buyer',
      productName: inq.productName || 'Produce',
    })),
    summary: {
      totalSuppliers: store.suppliers.length,
      approvedSuppliersCount,
      expiringGgnCount,
      suspendedSuppliersCount,
      activePosCount,
      pendingApprovalPosCount,
      totalCommittedUsd,
      totalReceiptsCount: store.qcInspections.length,
      quarantinedLotsCount,
      releasedLotsCount,
      averageDefectPercent,
    },
  };
}

export async function createSupplyChainSupplier(input: {
  legalName: string;
  tradingName?: string;
  kind?: SupplierKind;
  governorateOrRegion: string;
  country?: string;
  ggnNumber?: string;
  ggnExpiryDate?: string;
  certifications?: string[];
  cropsSupplied?: string[];
  defaultPaymentTerm?: SupplierPaymentTerm;
  capacityMtPerWeek?: number;
  primaryContactName?: string;
  primaryContactPhone?: string;
  initialBlockCode?: string;
  notes?: string;
}): Promise<{ supplier: SupplyChainSupplier; snapshot: SupplyChainSnapshot }> {
  const legalName = (input.legalName || '').trim();
  const region = (input.governorateOrRegion || '').trim();
  if (!legalName || !region) {
    throw createHttpError(
      'Supplier legal name and governorate/region are required.',
      400,
      'VALIDATION_ERROR'
    );
  }

  const capacityMtPerWeek =
    typeof input.capacityMtPerWeek === 'number' &&
    Number.isFinite(input.capacityMtPerWeek)
      ? input.capacityMtPerWeek
      : 50;
  if (capacityMtPerWeek < 0) {
    throw createHttpError(
      'Weekly capacity (MT) cannot be negative.',
      400,
      'VALIDATION_ERROR'
    );
  }

  const kind: SupplierKind =
    input.kind && VALID_SUPPLIER_KINDS.includes(input.kind)
      ? input.kind
      : 'farm_grower';
  const defaultPaymentTerm: SupplierPaymentTerm =
    input.defaultPaymentTerm &&
    VALID_PAYMENT_TERMS.includes(input.defaultPaymentTerm)
      ? input.defaultPaymentTerm
      : 'TT_7_DAYS';

  const ggnNumber = (input.ggnNumber || '').trim();
  const ggnExpiryDate = (input.ggnExpiryDate || '').trim();
  const ggnStatus = computeGgnComplianceStatus(ggnExpiryDate, ggnNumber);

  const store = await readStore();
  const now = new Date().toISOString();
  const supplierCode = nextSupplierCode(store.suppliers, kind);

  const blocks = (input.initialBlockCode || '').trim()
    ? [
        {
          id: `blk-${crypto.randomUUID().slice(0, 8)}`,
          blockCode: (input.initialBlockCode || '').trim().toUpperCase(),
          region,
          cropFocus:
            Array.isArray(input.cropsSupplied) && input.cropsSupplied[0]
              ? String(input.cropsSupplied[0]).trim()
              : 'Produce Block',
          acreageFeddans: 40,
          ggnPlotRef: ggnNumber ? `GGN-${ggnNumber}-01` : 'PENDING',
        },
      ]
    : [];

  const supplier: SupplyChainSupplier = {
    id: `sup-${crypto.randomUUID().slice(0, 8)}`,
    supplierCode,
    legalName,
    tradingName: (input.tradingName || '').trim() || legalName,
    kind,
    governorateOrRegion: region,
    country: (input.country || '').trim() || 'Egypt',
    status: ggnStatus === 'expired' ? 'probation' : 'approved',
    ggnNumber,
    ggnExpiryDate,
    ggnStatus,
    certifications: Array.isArray(input.certifications)
      ? input.certifications.map((s) => String(s).trim()).filter(Boolean)
      : ggnNumber
        ? ['GlobalG.A.P.']
        : [],
    cropsSupplied: Array.isArray(input.cropsSupplied)
      ? input.cropsSupplied.map((s) => String(s).trim()).filter(Boolean)
      : [],
    harvestMonths: [1, 2, 3, 4, 5, 11, 12],
    defaultPaymentTerm,
    capacityMtPerWeek,
    primaryContactName: (input.primaryContactName || '').trim(),
    primaryContactPhone: (input.primaryContactPhone || '').trim(),
    blocks,
    notes: (input.notes || '').trim(),
    isDemoData: false,
    createdAt: now,
    updatedAt: now,
  };

  store.suppliers = [supplier, ...store.suppliers];
  appendActivity(store, {
    actor: 'Supply Chain Operations',
    moduleId: 'farms_suppliers',
    referenceCode: supplierCode,
    summary: `Registered ${kind} supplier "${legalName}" (${region}, GGN status: ${ggnStatus}).`,
    eventType: 'supplier_created',
  });

  await writeStore(store);
  return { supplier, snapshot: await getSupplyChainSnapshot() };
}

export async function updateSupplyChainSupplier(
  supplierId: string,
  patch: {
    status?: SupplierStatus;
    ggnNumber?: string;
    ggnExpiryDate?: string;
    capacityMtPerWeek?: number;
    defaultPaymentTerm?: SupplierPaymentTerm;
    notes?: string;
  }
): Promise<SupplyChainSnapshot> {
  const store = await readStore();
  const idx = store.suppliers.findIndex((s) => s.id === supplierId);
  if (idx < 0) {
    throw createHttpError('Supplier record not found.', 404, 'NOT_FOUND');
  }

  if (
    patch.capacityMtPerWeek !== undefined &&
    (!Number.isFinite(patch.capacityMtPerWeek) || patch.capacityMtPerWeek < 0)
  ) {
    throw createHttpError(
      'Weekly capacity (MT) cannot be negative.',
      400,
      'VALIDATION_ERROR'
    );
  }

  const current = store.suppliers[idx];
  const ggnNumber =
    typeof patch.ggnNumber === 'string'
      ? patch.ggnNumber.trim()
      : current.ggnNumber;
  const ggnExpiryDate =
    typeof patch.ggnExpiryDate === 'string'
      ? patch.ggnExpiryDate.trim()
      : current.ggnExpiryDate;
  const ggnStatus = computeGgnComplianceStatus(ggnExpiryDate, ggnNumber);

  const nextStatus: SupplierStatus =
    patch.status && VALID_SUPPLIER_STATUSES.includes(patch.status)
      ? patch.status
      : current.status;

  const updated: SupplyChainSupplier = {
    ...current,
    status: nextStatus,
    ggnNumber,
    ggnExpiryDate,
    ggnStatus,
    capacityMtPerWeek:
      patch.capacityMtPerWeek !== undefined
        ? patch.capacityMtPerWeek
        : current.capacityMtPerWeek,
    defaultPaymentTerm:
      patch.defaultPaymentTerm &&
      VALID_PAYMENT_TERMS.includes(patch.defaultPaymentTerm)
        ? patch.defaultPaymentTerm
        : current.defaultPaymentTerm,
    notes: typeof patch.notes === 'string' ? patch.notes.trim() : current.notes,
    updatedAt: new Date().toISOString(),
  };

  store.suppliers[idx] = updated;
  appendActivity(store, {
    actor: 'Supply Chain Operations',
    moduleId: 'farms_suppliers',
    referenceCode: updated.supplierCode,
    summary: `Updated ${updated.supplierCode}: status=${updated.status}, GGN=${updated.ggnStatus}.`,
    eventType: 'supplier_updated',
  });

  await writeStore(store);
  return getSupplyChainSnapshot();
}

export async function addSupplierFarmBlock(
  supplierId: string,
  input: {
    blockCode: string;
    region?: string;
    cropFocus: string;
    acreageFeddans?: number;
    ggnPlotRef?: string;
  }
): Promise<SupplyChainSnapshot> {
  const blockCode = (input.blockCode || '').trim().toUpperCase();
  const cropFocus = (input.cropFocus || '').trim();
  if (!blockCode || !cropFocus) {
    throw createHttpError(
      'Farm block code and crop focus are required.',
      400,
      'VALIDATION_ERROR'
    );
  }

  const acreage =
    typeof input.acreageFeddans === 'number' && Number.isFinite(input.acreageFeddans)
      ? input.acreageFeddans
      : 0;
  if (acreage < 0) {
    throw createHttpError('Acreage cannot be negative.', 400, 'VALIDATION_ERROR');
  }

  const store = await readStore();
  const idx = store.suppliers.findIndex((s) => s.id === supplierId);
  if (idx < 0) {
    throw createHttpError('Supplier record not found.', 404, 'NOT_FOUND');
  }

  const current = store.suppliers[idx];
  const block = {
    id: `blk-${crypto.randomUUID().slice(0, 8)}`,
    blockCode,
    region: (input.region || '').trim() || current.governorateOrRegion,
    cropFocus,
    acreageFeddans: acreage,
    ggnPlotRef:
      (input.ggnPlotRef || '').trim() ||
      (current.ggnNumber ? `GGN-${current.ggnNumber}-${current.blocks.length + 1}` : 'PENDING'),
  };

  store.suppliers[idx] = {
    ...current,
    blocks: [block, ...current.blocks],
    updatedAt: new Date().toISOString(),
  };

  appendActivity(store, {
    actor: 'Agronomy & Sourcing',
    moduleId: 'farms_suppliers',
    referenceCode: current.supplierCode,
    summary: `Added traceable farm block ${blockCode} (${cropFocus}) under ${current.supplierCode}.`,
    eventType: 'block_added',
  });

  await writeStore(store);
  return getSupplyChainSnapshot();
}

export async function createSupplyChainPurchaseOrder(input: {
  supplierId: string;
  procurementModel?: ProcurementModel;
  linkedInquiryCode?: string | null;
  productName: string;
  variety?: string;
  grade?: string;
  packagingSpec?: string;
  orderedQuantityMt: number;
  unitPriceUsdPerMt: number;
  expectedDeliveryDate?: string;
  receivingFacility?: string;
  notes?: string;
  createdBy?: string;
}): Promise<{ purchaseOrder: SupplyChainPurchaseOrder; snapshot: SupplyChainSnapshot }> {
  const productName = (input.productName || '').trim();
  if (!input.supplierId || !productName) {
    throw createHttpError(
      'Supplier selection and product name are required.',
      400,
      'VALIDATION_ERROR'
    );
  }

  if (
    !Number.isFinite(input.orderedQuantityMt) ||
    input.orderedQuantityMt <= 0 ||
    !Number.isFinite(input.unitPriceUsdPerMt) ||
    input.unitPriceUsdPerMt < 0
  ) {
    throw createHttpError(
      'Ordered quantity (MT) must be positive and unit price cannot be negative.',
      400,
      'VALIDATION_ERROR'
    );
  }

  const store = await readStore();
  const supplier = store.suppliers.find((s) => s.id === input.supplierId);
  if (!supplier) {
    throw createHttpError('Selected farm/supplier was not found.', 404, 'NOT_FOUND');
  }

  if (supplier.status === 'suspended') {
    throw createHttpError(
      `Supplier ${supplier.supplierCode} is suspended and cannot receive purchase orders.`,
      409,
      'SUPPLIER_SUSPENDED'
    );
  }

  if (supplier.ggnStatus === 'expired') {
    throw createHttpError(
      `Supplier ${supplier.supplierCode} has an expired GlobalG.A.P. / GGN certificate (${supplier.ggnExpiryDate}). Renew GGN before issuing a PO.`,
      409,
      'GGN_EXPIRED'
    );
  }

  const procurementModel: ProcurementModel =
    input.procurementModel &&
    VALID_PROCUREMENT_MODELS.includes(input.procurementModel)
      ? input.procurementModel
      : supplier.kind === 'outsource_packhouse'
        ? 'finished_packed'
        : 'raw_harvest';

  const totalAmountUsd =
    Math.round(input.orderedQuantityMt * input.unitPriceUsdPerMt * 100) / 100;
  const requiresExecutiveApproval =
    totalAmountUsd >= PO_EXECUTIVE_APPROVAL_THRESHOLD_USD ||
    supplier.status === 'probation';

  const poCode = nextPoCode(store.purchaseOrders);
  const now = new Date().toISOString();
  const initialStatus: PurchaseOrderStatus = requiresExecutiveApproval
    ? 'pending_approval'
    : 'approved';

  const po: SupplyChainPurchaseOrder = {
    id: `po-${crypto.randomUUID().slice(0, 8)}`,
    poCode,
    supplierId: supplier.id,
    supplierCode: supplier.supplierCode,
    supplierName: supplier.tradingName,
    procurementModel,
    linkedInquiryCode: (input.linkedInquiryCode || '').trim() || null,
    productName,
    variety: (input.variety || '').trim() || 'Export Standard',
    grade: (input.grade || '').trim() || 'Class I',
    packagingSpec:
      (input.packagingSpec || '').trim() ||
      (procurementModel === 'finished_packed'
        ? 'Pre-packed Export Cartons'
        : 'Bulk Farm Field Crates / Bins'),
    orderedQuantityMt: input.orderedQuantityMt,
    receivedQuantityMt: 0,
    unitPriceUsdPerMt: input.unitPriceUsdPerMt,
    totalAmountUsd,
    expectedDeliveryDate:
      (input.expectedDeliveryDate || '').trim() || addDaysIsoDate(3),
    receivingFacility:
      (input.receivingFacility || '').trim() || 'Main Packhouse Intake Dock',
    status: initialStatus,
    requiresExecutiveApproval,
    approvalWorkflowRef: null,
    notes: (input.notes || '').trim(),
    createdBy: (input.createdBy || '').trim() || 'Procurement Desk',
    isDemoData: false,
    createdAt: now,
    updatedAt: now,
  };

  if (requiresExecutiveApproval) {
    await createCustomApprovalRequest({
      title: `Purchase Order Approval: ${po.poCode} (${supplier.tradingName})`,
      workflowRuleId: 'rule-po-procurement',
      priority: supplier.status === 'probation' ? 'urgent' : 'high',
      requestedBy: po.createdBy,
      summary: `${procurementModel === 'finished_packed' ? 'Finished-Packed' : 'Raw Harvest'} PO for ${po.orderedQuantityMt} MT ${po.productName} at $${po.unitPriceUsdPerMt}/MT (Total $${po.totalAmountUsd.toLocaleString('en-US')} USD). Supplier status: ${supplier.status}, GGN: ${supplier.ggnStatus}.`,
      amountDisplay: `$${po.totalAmountUsd.toLocaleString('en-US')} USD`,
      linkedModuleId: 'procurement_sourcing',
      referenceCode: po.poCode,
    });
    po.approvalWorkflowRef = po.poCode;
  }

  store.purchaseOrders = [po, ...store.purchaseOrders];
  appendActivity(store, {
    actor: po.createdBy,
    moduleId: 'procurement_sourcing',
    referenceCode: poCode,
    summary: `Issued ${procurementModel} ${poCode} to ${supplier.tradingName} ($${totalAmountUsd.toLocaleString('en-US')} USD, status=${initialStatus}).`,
    eventType: requiresExecutiveApproval ? 'po_staged_workflow' : 'po_created',
  });

  await writeStore(store);
  return { purchaseOrder: po, snapshot: await getSupplyChainSnapshot() };
}

export async function approveSupplyChainPurchaseOrder(
  poId: string,
  actorName?: string
): Promise<SupplyChainSnapshot> {
  const store = await readStore();
  const idx = store.purchaseOrders.findIndex((p) => p.id === poId);
  if (idx < 0) {
    throw createHttpError('Purchase order not found.', 404, 'NOT_FOUND');
  }

  const po = store.purchaseOrders[idx];
  if (po.status === 'cancelled') {
    throw createHttpError(
      'Cancelled purchase orders cannot be approved.',
      409,
      'INVALID_STATE'
    );
  }
  if (
    po.status === 'approved' ||
    po.status === 'partially_received' ||
    po.status === 'received'
  ) {
    return getSupplyChainSnapshot();
  }

  const supplier = store.suppliers.find((s) => s.id === po.supplierId);
  if (!supplier || supplier.status === 'suspended' || supplier.ggnStatus === 'expired') {
    throw createHttpError(
      'Cannot approve PO: supplier is suspended or holds an expired GGN certificate.',
      409,
      'SUPPLIER_COMPLIANCE_BLOCKED'
    );
  }

  const actor = (actorName || '').trim() || 'Procurement & QA Manager';
  store.purchaseOrders[idx] = {
    ...po,
    status: 'approved',
    updatedAt: new Date().toISOString(),
  };

  appendActivity(store, {
    actor,
    moduleId: 'procurement_sourcing',
    referenceCode: po.poCode,
    summary: `Approved purchase order ${po.poCode} ($${po.totalAmountUsd.toLocaleString('en-US')} USD) for receiving intake.`,
    eventType: 'po_approved',
  });

  await writeStore(store);
  return getSupplyChainSnapshot();
}

export async function cancelSupplyChainPurchaseOrder(
  poId: string,
  reason?: string
): Promise<SupplyChainSnapshot> {
  const store = await readStore();
  const idx = store.purchaseOrders.findIndex((p) => p.id === poId);
  if (idx < 0) {
    throw createHttpError('Purchase order not found.', 404, 'NOT_FOUND');
  }
  const po = store.purchaseOrders[idx];
  if (po.receivedQuantityMt > 0) {
    throw createHttpError(
      'Cannot cancel a purchase order that already has logged goods receipts.',
      409,
      'INVALID_STATE'
    );
  }
  store.purchaseOrders[idx] = {
    ...po,
    status: 'cancelled',
    notes: reason ? `${po.notes ? po.notes + ' | ' : ''}Cancelled: ${reason}` : po.notes,
    updatedAt: new Date().toISOString(),
  };
  await writeStore(store);
  return getSupplyChainSnapshot();
}

export async function recordGoodsReceiptAndQc(input: {
  poId: string;
  farmBlockCode?: string;
  grossWeightKg: number;
  tareWeightKg?: number;
  pulpTempC: number;
  brixPercent?: number | null;
  defectPercent: number;
  maxAllowedDefectPercent?: number;
  mrlLabRef?: string;
  mrlStatus?: MrlLabStatus;
  inspectorName?: string;
  notes?: string;
}): Promise<{ inspection: QcInspectionRecord; snapshot: SupplyChainSnapshot }> {
  if (
    !input.poId ||
    !Number.isFinite(input.grossWeightKg) ||
    input.grossWeightKg <= 0
  ) {
    throw createHttpError(
      'Purchase order and positive gross arrival weight (kg) are required.',
      400,
      'VALIDATION_ERROR'
    );
  }

  const tareWeightKg =
    typeof input.tareWeightKg === 'number' && Number.isFinite(input.tareWeightKg)
      ? input.tareWeightKg
      : 0;
  if (tareWeightKg < 0 || tareWeightKg >= input.grossWeightKg) {
    throw createHttpError(
      'Tare weight must be non-negative and strictly less than gross weight.',
      400,
      'VALIDATION_ERROR'
    );
  }

  if (
    !Number.isFinite(input.defectPercent) ||
    input.defectPercent < 0 ||
    input.defectPercent > 100
  ) {
    throw createHttpError(
      'Defect percentage must be between 0 and 100.',
      400,
      'VALIDATION_ERROR'
    );
  }

  if (!Number.isFinite(input.pulpTempC)) {
    throw createHttpError(
      'Core pulp temperature (°C) must be a valid number.',
      400,
      'VALIDATION_ERROR'
    );
  }

  const maxAllowedDefectPercent =
    typeof input.maxAllowedDefectPercent === 'number' &&
    Number.isFinite(input.maxAllowedDefectPercent) &&
    input.maxAllowedDefectPercent > 0
      ? input.maxAllowedDefectPercent
      : 4.5;

  const store = await readStore();
  const poIdx = store.purchaseOrders.findIndex((p) => p.id === input.poId);
  if (poIdx < 0) {
    throw createHttpError('Purchase order not found.', 404, 'NOT_FOUND');
  }
  const po = store.purchaseOrders[poIdx];

  if (
    po.status === 'draft' ||
    po.status === 'pending_approval' ||
    po.status === 'cancelled'
  ) {
    throw createHttpError(
      `PO ${po.poCode} is currently "${po.status}". Approve the PO before logging inbound goods receipts.`,
      409,
      'PO_NOT_APPROVED'
    );
  }

  const mrlStatus: MrlLabStatus =
    input.mrlStatus && VALID_MRL_STATUSES.includes(input.mrlStatus)
      ? input.mrlStatus
      : 'pending_lab';
  const netWeightKg = Math.round((input.grossWeightKg - tareWeightKg) * 100) / 100;
  const { receiptCode, lotCode } = nextReceiptAndLotCodes(store.qcInspections);
  const now = new Date().toISOString();
  const inspectorName = (input.inspectorName || '').trim() || 'Dr. Hala Mansour';

  const defectExceeded = input.defectPercent > maxAllowedDefectPercent;
  const mrlFailed = mrlStatus === 'failed_mrl';

  let lotReleaseStatus: LotReleaseStatus = 'pending_qc';
  let quarantineReason: string | null = null;
  let approvalWorkflowRef: string | null = null;

  if (mrlFailed || defectExceeded) {
    lotReleaseStatus = 'quarantined_mrl_hold';
    const reasons: string[] = [];
    if (mrlFailed) {
      reasons.push('MRL laboratory test failed pesticide/contaminant threshold');
    }
    if (defectExceeded) {
      reasons.push(
        `Defect rate ${input.defectPercent}% exceeds ceiling ${maxAllowedDefectPercent}%`
      );
    }
    quarantineReason = reasons.join('; ') + '.';
  } else if (mrlStatus === 'passed') {
    lotReleaseStatus = 'released';
  }

  if (lotReleaseStatus === 'quarantined_mrl_hold') {
    await createCustomApprovalRequest({
      title: `Quarantine Hold Review: ${lotCode} (${po.productName})`,
      workflowRuleId: 'rule-po-procurement',
      priority: 'urgent',
      requestedBy: inspectorName,
      summary: `Automatic QC quarantine applied on ${receiptCode} (${po.poCode}, supplier ${po.supplierName}). ${quarantineReason}`,
      amountDisplay: `${(netWeightKg / 1000).toFixed(2)} MT Held`,
      linkedModuleId: 'receiving_qc',
      referenceCode: lotCode,
    });
    approvalWorkflowRef = lotCode;
  }

  const inspection: QcInspectionRecord = {
    id: `qc-${crypto.randomUUID().slice(0, 8)}`,
    receiptCode,
    lotCode,
    poId: po.id,
    poCode: po.poCode,
    supplierId: po.supplierId,
    supplierCode: po.supplierCode,
    supplierName: po.supplierName,
    farmBlockCode: (input.farmBlockCode || '').trim().toUpperCase() || 'INTAKE-GEN',
    productName: po.productName,
    variety: po.variety,
    receivedDate: now.slice(0, 10),
    grossWeightKg: input.grossWeightKg,
    tareWeightKg,
    netWeightKg,
    pulpTempC: input.pulpTempC,
    brixPercent:
      typeof input.brixPercent === 'number' && Number.isFinite(input.brixPercent)
        ? input.brixPercent
        : null,
    defectPercent: input.defectPercent,
    maxAllowedDefectPercent,
    mrlLabRef: (input.mrlLabRef || '').trim() || 'PENDING-LAB-ID',
    mrlStatus,
    lotReleaseStatus,
    quarantineReason,
    inspectorName,
    approvalWorkflowRef,
    notes: (input.notes || '').trim(),
    isDemoData: false,
    createdAt: now,
    updatedAt: now,
  };

  store.qcInspections = [inspection, ...store.qcInspections];

  const addedMt = Math.round((netWeightKg / 1000) * 1000) / 1000;
  const nextReceivedMt = Math.round((po.receivedQuantityMt + addedMt) * 1000) / 1000;
  store.purchaseOrders[poIdx] = {
    ...po,
    receivedQuantityMt: nextReceivedMt,
    status:
      nextReceivedMt >= po.orderedQuantityMt
        ? 'received'
        : 'partially_received',
    updatedAt: now,
  };

  appendActivity(store, {
    actor: inspectorName,
    moduleId: 'receiving_qc',
    referenceCode: lotCode,
    summary:
      lotReleaseStatus === 'quarantined_mrl_hold'
        ? `Logged ${receiptCode} (${addedMt} MT) — QUARANTINED: ${quarantineReason}`
        : `Logged ${receiptCode} (${addedMt} MT, pulp ${input.pulpTempC}°C, MRL=${mrlStatus}, lot=${lotReleaseStatus}).`,
    eventType:
      lotReleaseStatus === 'quarantined_mrl_hold'
        ? 'mrl_hold_triggered'
        : lotReleaseStatus === 'released'
          ? 'lot_released'
          : 'receipt_logged',
  });

  await writeStore(store);
  return { inspection, snapshot: await getSupplyChainSnapshot() };
}

export async function updateQcInspectionLabAndDecision(
  inspectionId: string,
  input: {
    mrlStatus?: MrlLabStatus;
    mrlLabRef?: string;
    defectPercent?: number;
    decision?: 'released' | 'quarantined_mrl_hold' | 'rejected_return';
    inspectorName?: string;
    notes?: string;
  }
): Promise<SupplyChainSnapshot> {
  const store = await readStore();
  const idx = store.qcInspections.findIndex((q) => q.id === inspectionId);
  if (idx < 0) {
    throw createHttpError('QC inspection record not found.', 404, 'NOT_FOUND');
  }

  const current = store.qcInspections[idx];
  const nextMrlStatus: MrlLabStatus =
    input.mrlStatus && VALID_MRL_STATUSES.includes(input.mrlStatus)
      ? input.mrlStatus
      : current.mrlStatus;
  const nextDefectPercent =
    typeof input.defectPercent === 'number' && Number.isFinite(input.defectPercent)
      ? input.defectPercent
      : current.defectPercent;

  if (nextDefectPercent < 0 || nextDefectPercent > 100) {
    throw createHttpError(
      'Defect percentage must be between 0 and 100.',
      400,
      'VALIDATION_ERROR'
    );
  }

  const defectExceeded = nextDefectPercent > current.maxAllowedDefectPercent;

  // Fail-closed release gate: never allow releasing a lot with failed/pending MRL or defect breach
  if (input.decision === 'released') {
    if (nextMrlStatus !== 'passed') {
      throw createHttpError(
        `Lot ${current.lotCode} cannot be released: MRL lab clearance is "${nextMrlStatus}" (must be passed).`,
        409,
        'MRL_HOLD_BLOCKED'
      );
    }
    if (defectExceeded) {
      throw createHttpError(
        `Lot ${current.lotCode} cannot be released: defect rate (${nextDefectPercent}%) exceeds tolerance (${current.maxAllowedDefectPercent}%).`,
        409,
        'DEFECT_HOLD_BLOCKED'
      );
    }
  }

  let nextReleaseStatus: LotReleaseStatus = current.lotReleaseStatus;
  let nextQuarantineReason = current.quarantineReason;

  if (nextMrlStatus === 'failed_mrl' || defectExceeded) {
    nextReleaseStatus =
      input.decision === 'rejected_return'
        ? 'rejected_return'
        : 'quarantined_mrl_hold';
    nextQuarantineReason =
      nextMrlStatus === 'failed_mrl'
        ? 'MRL lab threshold exceeded.'
        : `Defect rate ${nextDefectPercent}% exceeded ceiling ${current.maxAllowedDefectPercent}%.`;
  } else if (input.decision) {
    nextReleaseStatus = input.decision;
    if (input.decision === 'released') {
      nextQuarantineReason = null;
    }
  }

  const actor = (input.inspectorName || '').trim() || current.inspectorName;
  store.qcInspections[idx] = {
    ...current,
    mrlStatus: nextMrlStatus,
    mrlLabRef:
      typeof input.mrlLabRef === 'string' && input.mrlLabRef.trim()
        ? input.mrlLabRef.trim()
        : current.mrlLabRef,
    defectPercent: nextDefectPercent,
    lotReleaseStatus: nextReleaseStatus,
    quarantineReason: nextQuarantineReason,
    notes: typeof input.notes === 'string' ? input.notes.trim() : current.notes,
    updatedAt: new Date().toISOString(),
  };

  appendActivity(store, {
    actor,
    moduleId: 'receiving_qc',
    referenceCode: current.lotCode,
    summary: `Updated ${current.lotCode}: MRL=${nextMrlStatus}, defect=${nextDefectPercent}%, status=${nextReleaseStatus}.`,
    eventType:
      nextReleaseStatus === 'released'
        ? 'lot_released'
        : nextReleaseStatus === 'quarantined_mrl_hold'
          ? 'mrl_hold_triggered'
          : 'receipt_logged',
  });

  await writeStore(store);
  return getSupplyChainSnapshot();
}

export async function generateSupplyChainAdvisory(
  moduleId: 'farms_suppliers' | 'procurement_sourcing' | 'receiving_qc',
  dataScope: DataClassificationMode = 'test_data'
): Promise<SupplyChainAiAdvisory> {
  const [snapshot, runtime] = await Promise.all([
    getSupplyChainSnapshot(),
    getSystemRuntimeSettingsPayload(),
  ]);

  const contextPayload = {
    moduleId,
    summary: snapshot.summary,
    suppliers: snapshot.suppliers.map((s) => ({
      code: s.supplierCode,
      name: s.tradingName,
      kind: s.kind,
      status: s.status,
      ggnStatus: s.ggnStatus,
      ggnExpiryDate: s.ggnExpiryDate,
      weeklyCapacityMt: s.capacityMtPerWeek,
      crops: s.cropsSupplied,
    })),
    purchaseOrders: snapshot.purchaseOrders.map((p) => ({
      poCode: p.poCode,
      model: p.procurementModel,
      product: p.productName,
      orderedMt: p.orderedQuantityMt,
      receivedMt: p.receivedQuantityMt,
      totalUsd: p.totalAmountUsd,
      status: p.status,
    })),
    qcInspections: snapshot.qcInspections.map((q) => ({
      lotCode: q.lotCode,
      product: q.productName,
      supplierCode: q.supplierCode,
      pulpTempC: q.pulpTempC,
      defectPercent: q.defectPercent,
      mrlStatus: q.mrlStatus,
      releaseStatus: q.lotReleaseStatus,
    })),
  };

  const aiRes = await callHermesBackend({
    feature: 'chat_completions',
    dataScope,
    systemPrompt:
      'You are the Supply Chain, Procurement & Fresh Produce QC Advisor inside Smart AI Trader. Provide strictly read-only operational advice grounded ONLY in the supplied ERP snapshot. Never invent records or approve restricted lots. Return ONLY JSON with keys: summary (string), alerts (string[] max 4), recommendations (string[] max 4).',
    userPrompt: JSON.stringify(contextPayload),
    sessionId: `sc-advisory:${moduleId}`,
    responseFormatJson: true,
  });

  let parsed: {
    summary?: string;
    alerts?: unknown;
    recommendations?: unknown;
  } = {};
  try {
    parsed = JSON.parse(aiRes.text || '{}') as typeof parsed;
  } catch {
    parsed = {
      summary:
        aiRes.text || 'Supply chain operational summary prepared for review.',
      alerts: [],
      recommendations: [],
    };
  }

  const store = await readStore();
  appendActivity(store, {
    actor: `AI Supply Chain Advisor (${runtime.effective.activeAiLabel})`,
    moduleId,
    referenceCode: moduleId.toUpperCase(),
    summary: `Generated read-only supply chain advisory for ${moduleId}.`,
    eventType: 'ai_advisory',
  });
  await writeStore(store);

  return {
    moduleId,
    generatedAt: new Date().toISOString(),
    providerLabel: runtime.effective.activeAiLabel,
    summary:
      typeof parsed.summary === 'string' && parsed.summary.trim()
        ? parsed.summary.trim()
        : `${snapshot.summary.totalSuppliers} suppliers active, ${snapshot.summary.quarantinedLotsCount} quarantined lots, $${snapshot.summary.totalCommittedUsd.toLocaleString('en-US')} USD committed.`,
    alerts: Array.isArray(parsed.alerts)
      ? parsed.alerts.map((x) => String(x).trim()).filter(Boolean).slice(0, 4)
      : [],
    recommendations: Array.isArray(parsed.recommendations)
      ? parsed.recommendations
          .map((x) => String(x).trim())
          .filter(Boolean)
          .slice(0, 4)
      : [],
  };
}
