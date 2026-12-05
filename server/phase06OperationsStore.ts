import crypto from 'node:crypto';
import {
  DEFAULT_COMPANY_ID,
  getActiveServerCompanyId,
  readScopedStoreFile,
  writeScopedStoreFile,
} from './companyScope';
import { DataClassificationMode } from '../src/types/hermes';
import {
  CorridorAnalyticsRow,
  ExportRebateClaim,
  FinanceLedgerItem,
  JournalEntryLine,
  JournalEntryRecord,
  Phase06AiAdvisory,
  Phase06Snapshot,
  RecallSimulationRecord,
  ShipmentCostSheet,
  SupplierPerformanceRow,
  TraceabilityChainRecord,
} from '../src/types/phase06';
import { callHermesBackend } from './hermesClient';
import { getPhase05Snapshot } from './phase05OperationsStore';
import { getSupplyChainSnapshot } from './supplyChainStore';
import { getSystemRuntimeSettingsPayload } from './systemSettingsStore';
import { createCustomApprovalRequest } from './workflowEngineStore';

const STORE_FILE = 'phase06-operations.json';

interface PersistedPhase06Store {
  traceChains: TraceabilityChainRecord[];
  recallSimulations: RecallSimulationRecord[];
  financeItems: FinanceLedgerItem[];
  rebateClaims: ExportRebateClaim[];
  journalEntries: JournalEntryRecord[];
  costSheets: ShipmentCostSheet[];
}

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

function addDaysIso(days: number): string {
  return new Date(Date.now() + days * 86400_000).toISOString().slice(0, 10);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function computeCostMetrics(sheet: {
  netWeightKg: number;
  quotedMarginPct: number;
  revenueUsd: number;
  rawProcurementCostUsd: number;
  packingLaborOverheadUsd: number;
  packagingMaterialsUsd: number;
  coldStorageLocalTransportUsd: number;
  freightInsuranceFeesUsd: number;
}) {
  const totalLandedCostUsd = round2(
    sheet.rawProcurementCostUsd +
      sheet.packingLaborOverheadUsd +
      sheet.packagingMaterialsUsd +
      sheet.coldStorageLocalTransportUsd +
      sheet.freightInsuranceFeesUsd
  );
  const grossProfitUsd = round2(sheet.revenueUsd - totalLandedCostUsd);
  const actualMarginPct =
    sheet.revenueUsd > 0
      ? round2((grossProfitUsd / sheet.revenueUsd) * 100)
      : 0;
  const marginVariancePct = round2(actualMarginPct - sheet.quotedMarginPct);
  const costPerKgUsd =
    sheet.netWeightKg > 0
      ? Math.round((totalLandedCostUsd / sheet.netWeightKg) * 1000) / 1000
      : 0;
  const marginAlert =
    actualMarginPct < 12 || marginVariancePct <= -3.5 || grossProfitUsd < 0;

  return {
    totalLandedCostUsd,
    grossProfitUsd,
    actualMarginPct,
    marginVariancePct,
    costPerKgUsd,
    marginAlert,
  };
}

function createNileTradingSeedData(): PersistedPhase06Store {
  const now = new Date().toISOString();
  const cBase = {
    netWeightKg: 14000,
    quotedMarginPct: 16.5,
    revenueUsd: 24500,
    rawProcurementCostUsd: 14200,
    packingLaborOverheadUsd: 0,
    packagingMaterialsUsd: 0,
    coldStorageLocalTransportUsd: 1650,
    freightInsuranceFeesUsd: 3800,
  };
  return {
    traceChains: [
      {
        id: 'trc-nvft-201',
        traceCode: 'NVFT-TRC-201',
        ggnNumber: 'GGN-4063061882101',
        farmName: 'Assiut Growers Co-op',
        farmBlockCode: 'ASSIUT-BLK-A',
        poCode: 'PO-2026-508',
        qcLotCode: 'NVFT-LOT-201',
        batchCode: 'TRADING-PO-508',
        inventoryCode: 'NVFT-INV-201',
        packetCode: 'NVFT-DOC-201',
        shipmentCode: 'NVFT-SHP-201',
        containerOrAwb: 'CMAU 772104-9',
        buyerName: 'Marseille Primeurs Méditerranée SAS',
        destinationCountry: 'France',
        productName: 'Pomegranates',
        variety: 'Wonderful',
        mrlLabRef: 'MRL-NVFT-2026-091',
        mrlCompliant: true,
        euUkRuleStatus: 'passed',
        qrPayloadUri: 'https://trace.nilevalleyfood.example.invalid/lot/NVFT-TRC-201',
        status: 'verified_complete',
        lastAuditedAt: now,
        notes: 'NVFT trading lot verified from Assiut contract packhouse to Marseille Fos.',
        isDemoData: true,
      },
    ],
    recallSimulations: [],
    financeItems: [
      {
        id: 'fin-nvft-201',
        entryCode: 'NVFT-AR-201',
        direction: 'receivable_ar',
        counterpartyName: 'Marseille Primeurs Méditerranée SAS',
        referenceCode: 'NVFT-CI-201',
        linkedShipmentCode: 'NVFT-SHP-201',
        currency: 'EUR',
        originalAmount: 22685,
        fxRateToUsd: 1.08,
        usdEquivalent: 24500,
        settledUsd: 0,
        outstandingUsd: 24500,
        dueDate: addDaysIso(14),
        paymentInstrument: 'CAD',
        status: 'open',
        notes: 'NVFT CAD invoice against Marseille Fos reefer dispatch.',
        isDemoData: true,
        createdAt: now,
        updatedAt: now,
      },
    ],
    rebateClaims: [],
    journalEntries: [],
    costSheets: [
      {
        id: 'cst-nvft-201',
        costSheetCode: 'NVFT-COST-201',
        shipmentCode: 'NVFT-SHP-201',
        linkedOrderCode: 'NVFT-ORD-201',
        buyerName: 'Marseille Primeurs Méditerranée SAS',
        destinationPort: 'Marseille Fos Terminal (FRMRS)',
        productName: 'Pomegranates (Wonderful)',
        ...cBase,
        ...computeCostMetrics(cBase),
        notes: 'Finished-packed trading purchase + ocean reefer freight.',
        isDemoData: true,
        updatedAt: now,
      },
    ],
  };
}

function createSeedData(
  companyId = getActiveServerCompanyId()
): PersistedPhase06Store {
  if (companyId === DEFAULT_COMPANY_ID) {
    return createDeltaHorizonSeedData();
  }
  if (companyId === 'cmp-nile-trading') {
    return createNileTradingSeedData();
  }
  return {
    traceChains: [],
    recallSimulations: [],
    financeItems: [],
    rebateClaims: [],
    journalEntries: [],
    costSheets: [],
  };
}

function createDeltaHorizonSeedData(): PersistedPhase06Store {
  const now = new Date().toISOString();

  const traceChains: TraceabilityChainRecord[] = [
    {
      id: 'trc-seed-01',
      traceCode: 'TRC-2026-801',
      ggnNumber: '4063061884210',
      farmName: 'Nile Oasis Citrus',
      farmBlockCode: 'BLK-NUB-C04',
      poCode: 'PO-2026-401',
      qcLotCode: 'LOT-2026-1101',
      batchCode: 'BATCH-2026-201',
      inventoryCode: 'INV-2026-901',
      packetCode: 'DOC-PKT-2026-301',
      shipmentCode: 'SHP-2026-501',
      containerOrAwb: 'MSKU9044128',
      buyerName: 'Nordic Citrus & Produce Logistics B.V.',
      destinationCountry: 'Netherlands',
      productName: 'Valencia Oranges',
      variety: 'Olinda Valencia',
      mrlLabRef: 'QCAP-2026-9914',
      mrlCompliant: true,
      euUkRuleStatus: 'passed',
      qrPayloadUri:
        'https://trace.smartaitrader.local/qr/TRC-2026-801?ggn=4063061884210&lot=LOT-2026-1101',
      status: 'verified_complete',
      lastAuditedAt: now,
      notes:
        'Full farm-block to 40ft HC container traceability verified for EU Rotterdam corridor.',
      isDemoData: true,
    },
    {
      id: 'trc-seed-02',
      traceCode: 'TRC-2026-802',
      ggnNumber: '4059883109422',
      farmName: 'Delta Berry Growers Cooperative',
      farmBlockCode: 'BLK-SAD-B12',
      poCode: 'PO-2026-402',
      qcLotCode: 'LOT-2026-1102',
      batchCode: null,
      inventoryCode: null,
      packetCode: 'DOC-PKT-2026-302',
      shipmentCode: 'SHP-2026-502',
      containerOrAwb: '077-88120934',
      buyerName: 'Thames Valley Fresh Retail Group Ltd',
      destinationCountry: 'United Kingdom',
      productName: 'Fresh Strawberries',
      variety: 'Fortuna',
      mrlLabRef: 'QCAP-2026-9940',
      mrlCompliant: false,
      euUkRuleStatus: 'review_needed',
      qrPayloadUri:
        'https://trace.smartaitrader.local/qr/TRC-2026-802?ggn=4059883109422&lot=LOT-2026-1102',
      status: 'action_required',
      lastAuditedAt: now,
      notes:
        'Lot LOT-2026-1102 held in QC quarantine; alternate clean farm block BLK-SAD-B14 required before air ULD dispatch.',
      isDemoData: true,
    },
  ];

  const recallSimulations: RecallSimulationRecord[] = [
    {
      id: 'sim-seed-01',
      simulationCode: 'SIM-2026-01',
      direction: 'backward_from_container',
      triggerQuery: 'MSKU9044128',
      affectedTraceCodes: ['TRC-2026-801'],
      affectedShipments: ['SHP-2026-501'],
      affectedBuyers: ['Nordic Citrus & Produce Logistics B.V.'],
      totalExposureKg: 21000,
      executedBy: 'QA Compliance Officer',
      executedAt: now,
      summary:
        'Backward container trace resolved 1 container (21,000 kg) to BLK-NUB-C04 / LOT-2026-1101 within 1.2s.',
    },
  ];

  const financeItems: FinanceLedgerItem[] = [
    {
      id: 'fin-seed-ar-1',
      entryCode: 'AR-2026-701',
      direction: 'receivable_ar',
      counterpartyName: 'Nordic Citrus & Produce Logistics B.V. (Demo Record)',
      referenceCode: 'CI-2026-0301',
      linkedShipmentCode: 'SHP-2026-501',
      currency: 'USD',
      originalAmount: 16380,
      fxRateToUsd: 1,
      usdEquivalent: 16380,
      settledUsd: 4914,
      outstandingUsd: 11466,
      dueDate: addDaysIso(14),
      paymentInstrument: 'LC_AT_SIGHT',
      status: 'partially_settled',
      notes: '30% advance received; 70% LC at sight against clean B/L.',
      isDemoData: true,
      createdAt: '2026-12-01T10:00:00Z',
      updatedAt: now,
    },
    {
      id: 'fin-seed-ar-2',
      entryCode: 'AR-2026-702',
      direction: 'receivable_ar',
      counterpartyName: 'Thames Valley Fresh Retail Group Ltd (Demo Record)',
      referenceCode: 'CI-2026-0302',
      linkedShipmentCode: 'SHP-2026-502',
      currency: 'GBP',
      originalAmount: 15275,
      fxRateToUsd: 1.27,
      usdEquivalent: 19399.25,
      settledUsd: 0,
      outstandingUsd: 19399.25,
      dueDate: addDaysIso(-3),
      paymentInstrument: 'CAD',
      status: 'overdue',
      notes: 'CAD collection pending doc approval release.',
      isDemoData: true,
      createdAt: '2026-11-26T10:00:00Z',
      updatedAt: now,
    },
    {
      id: 'fin-seed-ap-1',
      entryCode: 'AP-2026-401',
      direction: 'payable_ap',
      counterpartyName: 'Nile Oasis Citrus (Grower Account)',
      referenceCode: 'PO-2026-401',
      linkedShipmentCode: 'SHP-2026-501',
      currency: 'USD',
      originalAmount: 9880,
      fxRateToUsd: 1,
      usdEquivalent: 9880,
      settledUsd: 4000,
      outstandingUsd: 5880,
      dueDate: addDaysIso(7),
      paymentInstrument: 'LOCAL_SUPPLIER_SETTLEMENT',
      status: 'partially_settled',
      notes: '26 MT raw Valencia intake balance after packhouse scale-out.',
      isDemoData: true,
      createdAt: '2026-11-30T11:00:00Z',
      updatedAt: now,
    },
  ];

  const rebateClaims: ExportRebateClaim[] = [
    {
      id: 'reb-seed-01',
      claimCode: 'EXP-REB-2026-01',
      shipmentCode: 'SHP-2026-501',
      invoiceNumber: 'CI-2026-0301',
      fobValueUsd: 16380,
      rebateRatePct: 8.0,
      estimatedRebateEgp: 65520,
      status: 'submitted',
      updatedAt: now,
    },
  ];

  const journalEntries: JournalEntryRecord[] = [
    {
      id: 'jrn-seed-01',
      journalNumber: 'JV-2026-1001',
      postingDate: '2026-12-01',
      referenceCode: 'CI-2026-0301',
      memo: 'Recognize export sales receivable & advance receipt for SHP-2026-501',
      lines: [
        {
          accountCode: '1200',
          accountName: 'Accounts Receivable - Export Buyers',
          debitUsd: 16380,
          creditUsd: 0,
        },
        {
          accountCode: '4100',
          accountName: 'Fresh Produce Export Revenue',
          debitUsd: 0,
          creditUsd: 16380,
        },
      ],
      totalDebitUsd: 16380,
      totalCreditUsd: 16380,
      postedBy: 'Export Finance Controller',
      createdAt: now,
    },
  ];

  const c1Base = {
    netWeightKg: 21000,
    quotedMarginPct: 19.5,
    revenueUsd: 16380,
    rawProcurementCostUsd: 8900,
    packingLaborOverheadUsd: 1350,
    packagingMaterialsUsd: 1480,
    coldStorageLocalTransportUsd: 540,
    freightInsuranceFeesUsd: 1090,
  };
  const c2Base = {
    netWeightKg: 4200,
    quotedMarginPct: 18.0,
    revenueUsd: 19400,
    rawProcurementCostUsd: 6950,
    packingLaborOverheadUsd: 1120,
    packagingMaterialsUsd: 1240,
    coldStorageLocalTransportUsd: 490,
    freightInsuranceFeesUsd: 7180,
  };

  const costSheets: ShipmentCostSheet[] = [
    {
      id: 'cst-seed-01',
      costSheetCode: 'COST-2026-501',
      shipmentCode: 'SHP-2026-501',
      linkedOrderCode: 'ORD-2026-101',
      buyerName: 'Nordic Citrus & Produce Logistics B.V.',
      destinationPort: 'Port of Rotterdam (NLRTM)',
      productName: 'Valencia Oranges (40ft HC)',
      ...c1Base,
      ...computeCostMetrics(c1Base),
      notes: 'Packing yield 90% aligned with target quote margin.',
      isDemoData: true,
      updatedAt: now,
    },
    {
      id: 'cst-seed-02',
      costSheetCode: 'COST-2026-502',
      shipmentCode: 'SHP-2026-502',
      linkedOrderCode: 'ORD-2026-102',
      buyerName: 'Thames Valley Fresh Retail Group Ltd',
      destinationPort: 'London Heathrow Cargo (GBLHR)',
      productName: 'Fresh Strawberries (Air ULD)',
      ...c2Base,
      ...computeCostMetrics(c2Base),
      notes: 'Elevated air-freight spot tariff narrowed gross margin vs. quote.',
      isDemoData: true,
      updatedAt: now,
    },
  ];

  return {
    traceChains,
    recallSimulations,
    financeItems,
    rebateClaims,
    journalEntries,
    costSheets,
  };
}

async function readStore(): Promise<PersistedPhase06Store> {
  const companyId = getActiveServerCompanyId();
  try {
    const raw = await readScopedStoreFile(STORE_FILE, companyId);
    const parsed = JSON.parse(raw) as Partial<PersistedPhase06Store>;
    const seed = createSeedData(companyId);
    return {
      traceChains: Array.isArray(parsed.traceChains)
        ? parsed.traceChains
        : seed.traceChains,
      recallSimulations: Array.isArray(parsed.recallSimulations)
        ? parsed.recallSimulations
        : seed.recallSimulations,
      financeItems: Array.isArray(parsed.financeItems)
        ? parsed.financeItems
        : seed.financeItems,
      rebateClaims: Array.isArray(parsed.rebateClaims)
        ? parsed.rebateClaims
        : seed.rebateClaims,
      journalEntries: Array.isArray(parsed.journalEntries)
        ? parsed.journalEntries
        : seed.journalEntries,
      costSheets: Array.isArray(parsed.costSheets)
        ? parsed.costSheets
        : seed.costSheets,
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
  data: PersistedPhase06Store,
  companyId = getActiveServerCompanyId()
): Promise<void> {
  await writeScopedStoreFile(STORE_FILE, JSON.stringify(data, null, 2), companyId);
}

function nextSeqCode(
  codes: string[],
  prefix: string,
  startNum: number
): string {
  const yr = new Date().getUTCFullYear();
  const re = new RegExp(`${prefix}-${yr}-(\\d+)`, 'i');
  const max = codes.reduce((m, c) => {
    const match = re.exec(c);
    if (!match) return m;
    const val = Number(match[1]);
    return Number.isFinite(val) && val > m ? val : m;
  }, startNum);
  return `${prefix}-${yr}-${max + 1}`;
}

export async function getPhase06Snapshot(): Promise<Phase06Snapshot> {
  const [store, p5, sc] = await Promise.all([
    readStore(),
    getPhase05Snapshot().catch(() => null),
    getSupplyChainSnapshot().catch(() => null),
  ]);

  // Compute live BI rollups across costSheets + Phase 05 shipments + Supply Chain
  const corridorMap = new Map<string, CorridorAnalyticsRow>();
  for (const cs of store.costSheets) {
    const matchedShipment = p5?.shipments.find(
      (s) => s.shipmentCode === cs.shipmentCode
    );
    const country = matchedShipment?.destinationCountry || 'Export Market';
    const key = `${country} — ${cs.destinationPort}`;
    const existing = corridorMap.get(key) ?? {
      corridor: cs.destinationPort,
      destinationCountry: country,
      shipmentsCount: 0,
      volumeMt: 0,
      revenueUsd: 0,
      grossProfitUsd: 0,
      avgMarginPct: 0,
    };
    existing.shipmentsCount += 1;
    existing.volumeMt = round2(existing.volumeMt + cs.netWeightKg / 1000);
    existing.revenueUsd = round2(existing.revenueUsd + cs.revenueUsd);
    existing.grossProfitUsd = round2(existing.grossProfitUsd + cs.grossProfitUsd);
    existing.avgMarginPct =
      existing.revenueUsd > 0
        ? round2((existing.grossProfitUsd / existing.revenueUsd) * 100)
        : 0;
    corridorMap.set(key, existing);
  }

  const supplierPerformance: SupplierPerformanceRow[] = (sc?.suppliers ?? []).map(
    (sup) => {
      const lots = (sc?.qcInspections ?? []).filter(
        (q) => q.supplierName === sup.legalName || q.supplierId === sup.id
      );
      const avgDefectPct =
        lots.length > 0
          ? round2(
              lots.reduce((sum, l) => sum + l.defectPercent, 0) / lots.length
            )
          : 0;
      const passedCount = lots.filter((l) => l.mrlStatus === 'passed').length;
      const mrlPassRatePct =
        lots.length > 0 ? round2((passedCount / lots.length) * 100) : 100;
      const batches = (p5?.batches ?? []).filter(
        (b) => b.supplierName === sup.legalName
      );
      const avgPackingYieldPct =
        batches.length > 0
          ? round2(
              batches.reduce((sum, b) => sum + b.yieldPercent, 0) /
                batches.length
            )
          : 0;
      return {
        supplierName: sup.legalName,
        ggnNumber: sup.ggnNumber || 'Pending GGN',
        lotsCount: lots.length,
        avgDefectPct,
        mrlPassRatePct,
        avgPackingYieldPct,
      };
    }
  );

  const arOpenUsd = round2(
    store.financeItems
      .filter((f) => f.direction === 'receivable_ar')
      .reduce((s, f) => s + f.outstandingUsd, 0)
  );
  const apOpenUsd = round2(
    store.financeItems
      .filter((f) => f.direction === 'payable_ap')
      .reduce((s, f) => s + f.outstandingUsd, 0)
  );
  const totalRevenueUsd = round2(
    store.costSheets.reduce((s, c) => s + c.revenueUsd, 0)
  );
  const totalGrossProfitUsd = round2(
    store.costSheets.reduce((s, c) => s + c.grossProfitUsd, 0)
  );
  const avgActualMarginPct =
    totalRevenueUsd > 0
      ? round2((totalGrossProfitUsd / totalRevenueUsd) * 100)
      : 0;

  return {
    traceChains: store.traceChains,
    recallSimulations: store.recallSimulations,
    financeItems: store.financeItems,
    rebateClaims: store.rebateClaims,
    journalEntries: store.journalEntries,
    costSheets: store.costSheets,
    corridorAnalytics: Array.from(corridorMap.values()),
    supplierPerformance,
    summary: {
      verifiedChainsCount: store.traceChains.filter(
        (t) => t.status === 'verified_complete'
      ).length,
      actionRequiredChainsCount: store.traceChains.filter(
        (t) => t.status === 'action_required'
      ).length,
      recallSimulationsCount: store.recallSimulations.length,
      arOpenUsd,
      apOpenUsd,
      overdueEntriesCount: store.financeItems.filter(
        (f) => f.status === 'overdue'
      ).length,
      rebatePoolEgp: round2(
        store.rebateClaims.reduce((s, r) => s + r.estimatedRebateEgp, 0)
      ),
      totalRevenueUsd,
      totalGrossProfitUsd,
      avgActualMarginPct,
      marginAlertCount: store.costSheets.filter((c) => c.marginAlert).length,
      totalExportedMt: round2(
        store.costSheets.reduce((s, c) => s + c.netWeightKg / 1000, 0)
      ),
    },
  };
}

// 1. Compliance & Traceability Handlers
export async function createOrSyncTraceabilityChain(input: {
  farmBlockCode: string;
  qcLotCode: string;
  batchCode?: string | null;
  inventoryCode?: string | null;
  packetCode?: string | null;
  shipmentCode?: string | null;
  containerOrAwb?: string | null;
  buyerName: string;
  destinationCountry: string;
  notes?: string;
}): Promise<{ chain: TraceabilityChainRecord; snapshot: Phase06Snapshot }> {
  const farmBlockCode = (input.farmBlockCode || '').trim().toUpperCase();
  const qcLotCode = (input.qcLotCode || '').trim().toUpperCase();
  const buyerName = (input.buyerName || '').trim();
  if (!farmBlockCode || !qcLotCode || !buyerName) {
    throw createHttpError(
      'Farm block code, QC lot code, and buyer name are required.',
      400,
      'VALIDATION_ERROR'
    );
  }

  const sc = await getSupplyChainSnapshot();
  const qc = sc.qcInspections.find(
    (q) => q.lotCode.toUpperCase() === qcLotCode
  );
  if (!qc) {
    throw createHttpError(
      `QC lot "${qcLotCode}" not found in Receiving & QC records.`,
      404,
      'QC_LOT_NOT_FOUND'
    );
  }
  const supplier = sc.suppliers.find((s) => s.id === qc.supplierId);
  const store = await readStore();
  const traceCode = nextSeqCode(
    store.traceChains.map((t) => t.traceCode),
    'TRC',
    802
  );
  const ggnNumber = supplier?.ggnNumber || '4063061000000';
  const mrlCompliant = qc.mrlStatus === 'passed' && qc.lotReleaseStatus === 'released';
  const status = mrlCompliant ? 'verified_complete' : 'action_required';

  const chain: TraceabilityChainRecord = {
    id: `trc-${crypto.randomUUID().slice(0, 8)}`,
    traceCode,
    ggnNumber,
    farmName: qc.supplierName,
    farmBlockCode,
    poCode: qc.poCode,
    qcLotCode: qc.lotCode,
    batchCode: input.batchCode ? input.batchCode.trim().toUpperCase() : null,
    inventoryCode: input.inventoryCode
      ? input.inventoryCode.trim().toUpperCase()
      : null,
    packetCode: input.packetCode ? input.packetCode.trim().toUpperCase() : null,
    shipmentCode: input.shipmentCode
      ? input.shipmentCode.trim().toUpperCase()
      : null,
    containerOrAwb: input.containerOrAwb
      ? input.containerOrAwb.trim().toUpperCase()
      : null,
    buyerName,
    destinationCountry:
      (input.destinationCountry || '').trim() || 'European Union',
    productName: qc.productName,
    variety: qc.variety,
    mrlLabRef: qc.mrlLabRef || 'PENDING-LAB',
    mrlCompliant,
    euUkRuleStatus: mrlCompliant ? 'passed' : 'review_needed',
    qrPayloadUri: `https://trace.smartaitrader.local/qr/${encodeURIComponent(traceCode)}?ggn=${encodeURIComponent(ggnNumber)}&lot=${encodeURIComponent(qc.lotCode)}`,
    status,
    lastAuditedAt: new Date().toISOString(),
    notes: (input.notes || '').trim(),
    isDemoData: false,
  };

  store.traceChains = [chain, ...store.traceChains];
  await writeStore(store);
  return { chain, snapshot: await getPhase06Snapshot() };
}

export async function runRecallSimulation(input: {
  direction: 'backward_from_container' | 'forward_from_block';
  triggerQuery: string;
  executedBy?: string;
}): Promise<{ simulation: RecallSimulationRecord; snapshot: Phase06Snapshot }> {
  const query = (input.triggerQuery || '').trim().toUpperCase();
  if (!query) {
    throw createHttpError(
      'Enter a container #, shipment code, QC lot, or farm block code to trace.',
      400,
      'VALIDATION_ERROR'
    );
  }

  const [store, p5] = await Promise.all([
    readStore(),
    getPhase05Snapshot().catch(() => null),
  ]);

  const matches = store.traceChains.filter((t) =>
    input.direction === 'backward_from_container'
      ? (t.containerOrAwb || '').toUpperCase().includes(query) ||
        (t.shipmentCode || '').toUpperCase().includes(query) ||
        t.traceCode.toUpperCase().includes(query)
      : t.farmBlockCode.toUpperCase().includes(query) ||
        t.qcLotCode.toUpperCase().includes(query) ||
        t.ggnNumber.toUpperCase().includes(query)
  );

  if (matches.length === 0) {
    throw createHttpError(
      `No traceability chains matched "${query}".`,
      404,
      'TRACE_MATCH_NOT_FOUND'
    );
  }

  const affectedShipments = Array.from(
    new Set(matches.map((m) => m.shipmentCode).filter((x): x is string => Boolean(x)))
  );
  const affectedBuyers = Array.from(new Set(matches.map((m) => m.buyerName)));
  const totalExposureKg = matches.reduce((sum, m) => {
    const shp = p5?.shipments.find((s) => s.shipmentCode === m.shipmentCode);
    return sum + (shp?.totalNetWeightKg ?? 14000);
  }, 0);

  const simCode = `SIM-${new Date().getUTCFullYear()}-${String(
    store.recallSimulations.length + 1
  ).padStart(2, '0')}`;
  const simulation: RecallSimulationRecord = {
    id: `sim-${crypto.randomUUID().slice(0, 8)}`,
    simulationCode: simCode,
    direction: input.direction,
    triggerQuery: query,
    affectedTraceCodes: matches.map((m) => m.traceCode),
    affectedShipments,
    affectedBuyers,
    totalExposureKg,
    executedBy: (input.executedBy || '').trim() || 'QA Compliance Officer',
    executedAt: new Date().toISOString(),
    summary: `${matches.length} chain(s) linked (${totalExposureKg.toLocaleString('en-US')} kg exposure across ${affectedBuyers.length} buyer(s)).`,
  };

  store.recallSimulations = [simulation, ...store.recallSimulations].slice(0, 50);
  await writeStore(store);
  return { simulation, snapshot: await getPhase06Snapshot() };
}

// 2. Finance & Accounting Handlers
export async function createFinanceLedgerItem(input: {
  direction: 'receivable_ar' | 'payable_ap';
  counterpartyName: string;
  referenceCode: string;
  linkedShipmentCode?: string | null;
  currency?: 'USD' | 'EUR' | 'GBP' | 'EGP';
  originalAmount: number;
  fxRateToUsd?: number;
  dueDate?: string;
  paymentInstrument?: FinanceLedgerItem['paymentInstrument'];
  notes?: string;
}): Promise<{ item: FinanceLedgerItem; snapshot: Phase06Snapshot }> {
  const counterpartyName = (input.counterpartyName || '').trim();
  const referenceCode = (input.referenceCode || '').trim().toUpperCase();
  if (!counterpartyName || !referenceCode) {
    throw createHttpError(
      'Counterparty name and reference code are required.',
      400,
      'VALIDATION_ERROR'
    );
  }
  if (!Number.isFinite(input.originalAmount) || input.originalAmount <= 0) {
    throw createHttpError(
      'Ledger amount must be greater than zero.',
      400,
      'VALIDATION_ERROR'
    );
  }
  const fxRate =
    typeof input.fxRateToUsd === 'number' &&
    Number.isFinite(input.fxRateToUsd) &&
    input.fxRateToUsd > 0
      ? input.fxRateToUsd
      : 1;

  const usdEquivalent = round2(input.originalAmount * fxRate);
  const store = await readStore();
  const prefix = input.direction === 'receivable_ar' ? 'AR' : 'AP';
  const entryCode = nextSeqCode(
    store.financeItems.map((f) => f.entryCode),
    prefix,
    702
  );
  const now = new Date().toISOString();

  const item: FinanceLedgerItem = {
    id: `fin-${crypto.randomUUID().slice(0, 8)}`,
    entryCode,
    direction: input.direction,
    counterpartyName,
    referenceCode,
    linkedShipmentCode: input.linkedShipmentCode
      ? input.linkedShipmentCode.trim().toUpperCase()
      : null,
    currency: input.currency || 'USD',
    originalAmount: round2(input.originalAmount),
    fxRateToUsd: fxRate,
    usdEquivalent,
    settledUsd: 0,
    outstandingUsd: usdEquivalent,
    dueDate: (input.dueDate || '').trim() || addDaysIso(14),
    paymentInstrument: input.paymentInstrument || 'LC_AT_SIGHT',
    status: 'open',
    notes: (input.notes || '').trim(),
    isDemoData: false,
    createdAt: now,
    updatedAt: now,
  };

  store.financeItems = [item, ...store.financeItems];
  await writeStore(store);
  return { item, snapshot: await getPhase06Snapshot() };
}

export async function recordFinanceSettlement(
  itemId: string,
  input: {
    settlementUsd: number;
    actorName?: string;
    memo?: string;
  }
): Promise<Phase06Snapshot> {
  if (!Number.isFinite(input.settlementUsd) || input.settlementUsd <= 0) {
    throw createHttpError(
      'Settlement amount (USD) must be positive.',
      400,
      'VALIDATION_ERROR'
    );
  }

  const store = await readStore();
  const idx = store.financeItems.findIndex((f) => f.id === itemId);
  if (idx < 0) {
    throw createHttpError('Finance ledger entry not found.', 404, 'NOT_FOUND');
  }

  const current = store.financeItems[idx];
  if (input.settlementUsd > current.outstandingUsd + 0.01) {
    throw createHttpError(
      `Settlement of $${input.settlementUsd.toLocaleString('en-US')} exceeds remaining open balance ($${current.outstandingUsd.toLocaleString('en-US')}) on ${current.entryCode}.`,
      409,
      'OVERPAYMENT_BLOCKED'
    );
  }

  const nextSettled = round2(current.settledUsd + input.settlementUsd);
  const nextOutstanding = Math.max(
    0,
    round2(current.usdEquivalent - nextSettled)
  );
  const nextStatus: FinanceLedgerItem['status'] =
    nextOutstanding <= 0.01 ? 'settled' : 'partially_settled';
  const now = new Date().toISOString();

  store.financeItems[idx] = {
    ...current,
    settledUsd: nextSettled,
    outstandingUsd: nextOutstanding,
    status: nextStatus,
    updatedAt: now,
  };

  // Post paired double-entry journal
  const jvNum = nextSeqCode(
    store.journalEntries.map((j) => j.journalNumber),
    'JV',
    1001
  );
  const amt = round2(input.settlementUsd);
  const isAr = current.direction === 'receivable_ar';
  const journal: JournalEntryRecord = {
    id: `jrn-${crypto.randomUUID().slice(0, 8)}`,
    journalNumber: jvNum,
    postingDate: now.slice(0, 10),
    referenceCode: current.entryCode,
    memo:
      (input.memo || '').trim() ||
      `${isAr ? 'AR Collection' : 'AP Disbursement'} for ${current.referenceCode} (${current.counterpartyName})`,
    lines: isAr
      ? [
          {
            accountCode: '1010',
            accountName: 'Export Bank Nostro USD Account',
            debitUsd: amt,
            creditUsd: 0,
          },
          {
            accountCode: '1200',
            accountName: 'Accounts Receivable - Export Buyers',
            debitUsd: 0,
            creditUsd: amt,
          },
        ]
      : [
          {
            accountCode: '2100',
            accountName: 'Accounts Payable - Farms & Freight',
            debitUsd: amt,
            creditUsd: 0,
          },
          {
            accountCode: '1010',
            accountName: 'Export Bank Nostro USD Account',
            debitUsd: 0,
            creditUsd: amt,
          },
        ],
    totalDebitUsd: amt,
    totalCreditUsd: amt,
    postedBy: (input.actorName || '').trim() || 'Export Finance Controller',
    createdAt: now,
  };
  store.journalEntries = [journal, ...store.journalEntries];

  // Stage approval alert on high-value settlements >= $15,000
  if (amt >= 15000) {
    await createCustomApprovalRequest({
      title: `High-Value FX Settlement Review: ${current.entryCode}`,
      workflowRuleId: 'rule-quote-release',
      priority: 'high',
      requestedBy: journal.postedBy,
      summary: `Recorded $${amt.toLocaleString('en-US')} settlement on ${current.entryCode} (${current.counterpartyName}).`,
      amountDisplay: `$${amt.toLocaleString('en-US')}`,
      linkedModuleId: 'finance_accounting',
      referenceCode: jvNum,
    });
  }

  await writeStore(store);
  return getPhase06Snapshot();
}

export async function postBalancedJournalEntry(input: {
  referenceCode: string;
  memo: string;
  lines: JournalEntryLine[];
  postedBy?: string;
}): Promise<{ journal: JournalEntryRecord; snapshot: Phase06Snapshot }> {
  const referenceCode = (input.referenceCode || '').trim().toUpperCase();
  const memo = (input.memo || '').trim();
  if (!referenceCode || !memo || !Array.isArray(input.lines) || input.lines.length < 2) {
    throw createHttpError(
      'Reference code, memo, and at least two debit/credit lines are required.',
      400,
      'VALIDATION_ERROR'
    );
  }

  let totalDebit = 0;
  let totalCredit = 0;
  for (const line of input.lines) {
    if (
      !Number.isFinite(line.debitUsd) ||
      line.debitUsd < 0 ||
      !Number.isFinite(line.creditUsd) ||
      line.creditUsd < 0
    ) {
      throw createHttpError(
        'Journal line debits and credits must be non-negative.',
        400,
        'VALIDATION_ERROR'
      );
    }
    totalDebit += line.debitUsd;
    totalCredit += line.creditUsd;
  }
  totalDebit = round2(totalDebit);
  totalCredit = round2(totalCredit);

  if (totalDebit <= 0 || Math.abs(totalDebit - totalCredit) > 0.01) {
    throw createHttpError(
      `Double-entry imbalance: Debits ($${totalDebit}) do not equal Credits ($${totalCredit}).`,
      409,
      'UNBALANCED_JOURNAL'
    );
  }

  const store = await readStore();
  const journalNumber = nextSeqCode(
    store.journalEntries.map((j) => j.journalNumber),
    'JV',
    1001
  );
  const now = new Date().toISOString();

  const journal: JournalEntryRecord = {
    id: `jrn-${crypto.randomUUID().slice(0, 8)}`,
    journalNumber,
    postingDate: now.slice(0, 10),
    referenceCode,
    memo,
    lines: input.lines.map((l) => ({
      accountCode: l.accountCode.trim() || '9999',
      accountName: l.accountName.trim() || 'General Ledger Account',
      debitUsd: round2(l.debitUsd),
      creditUsd: round2(l.creditUsd),
    })),
    totalDebitUsd: totalDebit,
    totalCreditUsd: totalCredit,
    postedBy: (input.postedBy || '').trim() || 'Finance Controller',
    createdAt: now,
  };

  store.journalEntries = [journal, ...store.journalEntries];
  await writeStore(store);
  return { journal, snapshot: await getPhase06Snapshot() };
}

// 3. Costing & Profitability Handlers
export async function upsertShipmentCostSheet(input: {
  id?: string;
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
  notes?: string;
}): Promise<{ sheet: ShipmentCostSheet; snapshot: Phase06Snapshot }> {
  const shipmentCode = (input.shipmentCode || '').trim().toUpperCase();
  if (!shipmentCode || !Number.isFinite(input.netWeightKg) || input.netWeightKg <= 0) {
    throw createHttpError(
      'Shipment code and positive net weight (kg) are required.',
      400,
      'VALIDATION_ERROR'
    );
  }
  const numericFields = [
    input.revenueUsd,
    input.rawProcurementCostUsd,
    input.packingLaborOverheadUsd,
    input.packagingMaterialsUsd,
    input.coldStorageLocalTransportUsd,
    input.freightInsuranceFeesUsd,
  ];
  if (numericFields.some((n) => !Number.isFinite(n) || n < 0)) {
    throw createHttpError(
      'Cost components and revenue cannot be negative.',
      400,
      'VALIDATION_ERROR'
    );
  }

  const store = await readStore();
  const now = new Date().toISOString();
  const baseFields = {
    netWeightKg: input.netWeightKg,
    quotedMarginPct: Number.isFinite(input.quotedMarginPct)
      ? input.quotedMarginPct
      : 15,
    revenueUsd: round2(input.revenueUsd),
    rawProcurementCostUsd: round2(input.rawProcurementCostUsd),
    packingLaborOverheadUsd: round2(input.packingLaborOverheadUsd),
    packagingMaterialsUsd: round2(input.packagingMaterialsUsd),
    coldStorageLocalTransportUsd: round2(input.coldStorageLocalTransportUsd),
    freightInsuranceFeesUsd: round2(input.freightInsuranceFeesUsd),
  };
  const computed = computeCostMetrics(baseFields);

  const existingIdx = input.id
    ? store.costSheets.findIndex((c) => c.id === input.id)
    : -1;

  let savedSheet: ShipmentCostSheet;
  if (existingIdx >= 0) {
    const prev = store.costSheets[existingIdx];
    savedSheet = {
      ...prev,
      shipmentCode,
      linkedOrderCode:
        (input.linkedOrderCode || '').trim().toUpperCase() || prev.linkedOrderCode,
      buyerName: (input.buyerName || '').trim() || prev.buyerName,
      destinationPort:
        (input.destinationPort || '').trim() || prev.destinationPort,
      productName: (input.productName || '').trim() || prev.productName,
      ...baseFields,
      ...computed,
      notes:
        typeof input.notes === 'string' ? input.notes.trim() : prev.notes,
      updatedAt: now,
    };
    store.costSheets[existingIdx] = savedSheet;
  } else {
    const costSheetCode = nextSeqCode(
      store.costSheets.map((c) => c.costSheetCode),
      'COST',
      502
    );
    savedSheet = {
      id: `cst-${crypto.randomUUID().slice(0, 8)}`,
      costSheetCode,
      shipmentCode,
      linkedOrderCode:
        (input.linkedOrderCode || '').trim().toUpperCase() || 'ORD-NEW',
      buyerName: (input.buyerName || '').trim() || 'Export Buyer',
      destinationPort:
        (input.destinationPort || '').trim() || 'Destination Port',
      productName: (input.productName || '').trim() || 'Fresh Produce',
      ...baseFields,
      ...computed,
      notes: (input.notes || '').trim(),
      isDemoData: false,
      updatedAt: now,
    };
    store.costSheets = [savedSheet, ...store.costSheets];
  }

  if (computed.marginAlert) {
    await createCustomApprovalRequest({
      title: `Container Margin Variance Alert: ${savedSheet.shipmentCode}`,
      workflowRuleId: 'rule-quote-release',
      priority: 'high',
      requestedBy: 'Costing & Profitability Monitor',
      summary: `Actual margin ${computed.actualMarginPct}% vs. quoted ${savedSheet.quotedMarginPct}% (Variance ${computed.marginVariancePct}%) on ${savedSheet.shipmentCode}.`,
      amountDisplay: `$${computed.grossProfitUsd.toLocaleString('en-US')} GP`,
      linkedModuleId: 'costing_profitability',
      referenceCode: savedSheet.costSheetCode,
    });
  }

  await writeStore(store);
  return { sheet: savedSheet, snapshot: await getPhase06Snapshot() };
}

// 4. Read-Only Phase 06 AI Advisor (Compliance Copilot, Receivables Agent, Margin Analyst, BI Narrator)
export async function generatePhase06Advisory(
  moduleId:
    | 'compliance_traceability'
    | 'finance_accounting'
    | 'costing_profitability'
    | 'reports_analytics',
  dataScope: DataClassificationMode = 'test_data'
): Promise<Phase06AiAdvisory> {
  const [snapshot, runtime] = await Promise.all([
    getPhase06Snapshot(),
    getSystemRuntimeSettingsPayload(),
  ]);

  const aiRes = await callHermesBackend({
    feature: 'chat_completions',
    dataScope,
    systemPrompt:
      'You are the Export Compliance, Finance, Landed Costing & BI Advisor inside Smart AI Trader. Provide strictly read-only analytical guidance based ONLY on supplied Phase 06 records. Return ONLY JSON with keys: summary (string), risks (string[] max 4), recommendations (string[] max 4).',
    userPrompt: JSON.stringify({
      moduleId,
      summary: snapshot.summary,
      traceIssues: snapshot.traceChains
        .filter((t) => t.status !== 'verified_complete')
        .map((t) => ({
          traceCode: t.traceCode,
          lot: t.qcLotCode,
          country: t.destinationCountry,
          mrlCompliant: t.mrlCompliant,
        })),
      overdueFinance: snapshot.financeItems
        .filter((f) => f.status === 'overdue' || f.outstandingUsd > 0)
        .map((f) => ({
          code: f.entryCode,
          dir: f.direction,
          outstandingUsd: f.outstandingUsd,
          status: f.status,
        })),
      marginAlerts: snapshot.costSheets.map((c) => ({
        shipment: c.shipmentCode,
        actualPct: c.actualMarginPct,
        quotedPct: c.quotedMarginPct,
        alert: c.marginAlert,
      })),
    }),
    sessionId: `phase06-advisory:${moduleId}`,
    responseFormatJson: true,
  });

  let parsed: {
    summary?: string;
    risks?: unknown;
    recommendations?: unknown;
  } = {};
  try {
    parsed = JSON.parse(aiRes.text || '{}') as typeof parsed;
  } catch {
    parsed = {
      summary: aiRes.text || 'Phase 06 advisory ready for management review.',
      risks: [],
      recommendations: [],
    };
  }

  return {
    moduleId,
    generatedAt: new Date().toISOString(),
    providerLabel: runtime.effective.activeAiLabel,
    summary:
      typeof parsed.summary === 'string' && parsed.summary.trim()
        ? parsed.summary.trim()
        : `Portfolio revenue $${snapshot.summary.totalRevenueUsd.toLocaleString('en-US')} (${snapshot.summary.avgActualMarginPct}% avg margin); $${snapshot.summary.arOpenUsd.toLocaleString('en-US')} AR open.`,
    risks: Array.isArray(parsed.risks)
      ? parsed.risks.map((x) => String(x).trim()).filter(Boolean).slice(0, 4)
      : [],
    recommendations: Array.isArray(parsed.recommendations)
      ? parsed.recommendations
          .map((x) => String(x).trim())
          .filter(Boolean)
          .slice(0, 4)
      : [],
  };
}
