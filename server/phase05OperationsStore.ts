import crypto from 'node:crypto';
import {
  DEFAULT_COMPANY_ID,
  getActiveServerCompanyId,
  readScopedStoreFile,
  writeScopedStoreFile,
} from './companyScope';
import { DataClassificationMode } from '../src/types/hermes';
import {
  ColdInventoryLot,
  ColdRoomUnit,
  ExportDocumentPacket,
  FreightMode,
  PackingLineStage,
  Phase05AiAdvisory,
  Phase05Snapshot,
  PhytoDocStatus,
  ProductionBatchRecord,
  ShipmentBookingRecord,
  ShipmentMilestoneStatus,
  StockMovementRecord,
} from '../src/types/phase05';
import { callHermesBackend } from './hermesClient';
import { getSupplyChainSnapshot } from './supplyChainStore';
import { getSystemRuntimeSettingsPayload } from './systemSettingsStore';
import { createCustomApprovalRequest } from './workflowEngineStore';

const STORE_FILE = 'phase05-operations.json';

interface PersistedPhase05Store {
  batches: ProductionBatchRecord[];
  coldRooms: ColdRoomUnit[];
  inventoryLots: ColdInventoryLot[];
  movements: StockMovementRecord[];
  documentPackets: ExportDocumentPacket[];
  shipments: ShipmentBookingRecord[];
}

const VALID_PACKING_STAGES: PackingLineStage[] = [
  'scheduled',
  'sorting_grading',
  'washing_waxing',
  'carton_packing',
  'palletized_completed',
];

const VALID_FREIGHT_MODES: FreightMode[] = ['sea_reefer_40hc', 'air_cargo'];

const VALID_MILESTONES: ShipmentMilestoneStatus[] = [
  'booked',
  'gate_in',
  'loaded_on_vessel',
  'in_transit',
  'arrived_destination',
];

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

function createNileTradingSeedData(): PersistedPhase05Store {
  const now = new Date().toISOString();
  return {
    batches: [],
    coldRooms: [
      {
        id: 'cr-nvft-suez-01',
        roomCode: 'CR-SUZ-01',
        roomName: '10th of Ramadan Consolidation Chiller',
        facilityName: '10th of Ramadan Hub',
        targetTempC: 5.0,
        currentTempC: 5.1,
        relativeHumidityPct: 86,
        capacityMt: 120,
        status: 'nominal',
        lastReadingIso: now,
      },
    ],
    inventoryLots: [
      {
        id: 'inv-nvft-201',
        inventoryCode: 'NVFT-INV-201',
        category: 'finished_produce',
        coldRoomId: 'cr-nvft-suez-01',
        coldRoomCode: 'CR-SUZ-01',
        sourceBatchCode: 'TRADING-PO-508',
        traceLotCode: 'NVFT-LOT-201',
        productName: 'Pomegranates',
        variety: 'Wonderful',
        packagingSpec: '5kg Open-Top Carton',
        totalQuantityKg: 14000,
        reservedQuantityKg: 0,
        availableQuantityKg: 14000,
        palletCount: 20,
        shelfLifeDaysRemaining: 28,
        reservedForOrderCode: null,
        healthStatus: 'fresh',
        isDemoData: true,
        createdAt: now,
        updatedAt: now,
      },
    ],
    movements: [],
    documentPackets: [
      {
        id: 'pkt-nvft-201',
        packetCode: 'NVFT-DOC-201',
        linkedOrderCode: 'NVFT-ORD-201',
        linkedShipmentCode: 'NVFT-SHP-201',
        buyerName: 'Marseille Primeurs Méditerranée SAS',
        buyerCountry: 'France',
        destinationPort: 'Marseille Fos Terminal (FRMRS)',
        incoterm: 'CIF',
        paymentTerm: 'CAD',
        commercialInvoiceNumber: 'NVFT-CI-201',
        packingListNumber: 'NVFT-PL-201',
        invoiceTotalUsd: 24500,
        commercialInvoiceReady: true,
        packingListReady: true,
        phytoStatus: 'issued',
        originEur1Status: 'stamped',
        lcClauseCheckNote: 'EUR.1 movement certificate stamped for Marseille Fos arrival.',
        status: 'approved_final',
        approvedBy: 'Nadia El-Shazly',
        approvedAt: now,
        isDemoData: true,
        createdAt: now,
        updatedAt: now,
      },
    ],
    shipments: [
      {
        id: 'shp-nvft-201',
        shipmentCode: 'NVFT-SHP-201',
        bookingRef: 'CMA-BKG-2026-7721',
        freightMode: 'sea_reefer_40hc',
        carrierName: 'CMA CGM',
        vesselOrFlight: 'CMA CGM Marco Polo',
        containerOrAwbNumber: 'CMAU 772104-9',
        originPort: 'Alexandria Dekheila (EGALY)',
        destinationPort: 'Marseille Fos Terminal (FRMRS)',
        destinationCountry: 'France',
        buyerName: 'Marseille Primeurs Méditerranée SAS',
        linkedOrderCode: 'NVFT-ORD-201',
        linkedPacketId: 'pkt-nvft-201',
        linkedPacketCode: 'NVFT-DOC-201',
        allocatedInventoryIds: ['inv-nvft-201'],
        totalNetWeightKg: 14000,
        reeferTempSetpointC: 5.0,
        ventilationCbmPerHr: 20,
        etdDate: addDaysIso(4),
        etaDate: addDaysIso(10),
        milestoneStatus: 'booked',
        notes: 'NVFT trading reefer booking (14 MT packed Pomegranates).',
        isDemoData: true,
        createdAt: now,
        updatedAt: now,
      },
    ],
  };
}

function createSeedData(
  companyId = getActiveServerCompanyId()
): PersistedPhase05Store {
  if (companyId === DEFAULT_COMPANY_ID) {
    return createDeltaHorizonSeedData();
  }
  if (companyId === 'cmp-nile-trading') {
    return createNileTradingSeedData();
  }
  return {
    batches: [],
    coldRooms: [],
    inventoryLots: [],
    movements: [],
    documentPackets: [],
    shipments: [],
  };
}

function createDeltaHorizonSeedData(): PersistedPhase05Store {
  const now = new Date().toISOString();

  const coldRooms: ColdRoomUnit[] = [
    {
      id: 'cr-nub-01',
      roomCode: 'CR-NUB-01',
      roomName: 'Nubariya Precooler Bay 1 (Citrus)',
      facilityName: 'Nubariya Packhouse',
      targetTempC: 4.0,
      currentTempC: 4.1,
      relativeHumidityPct: 88,
      capacityMt: 180,
      status: 'nominal',
      lastReadingIso: now,
    },
    {
      id: 'cr-sadat-02',
      roomCode: 'CR-SAD-02',
      roomName: 'Sadat Forced-Air Berry Tunnel',
      facilityName: 'Cairo Airport / Sadat Hub',
      targetTempC: 1.5,
      currentTempC: 1.7,
      relativeHumidityPct: 92,
      capacityMt: 65,
      status: 'nominal',
      lastReadingIso: now,
    },
    {
      id: 'cr-sokhna-03',
      roomCode: 'CR-SKH-03',
      roomName: 'Sokhna Port Consolidation Hold',
      facilityName: 'Sokhna Terminal Cold Annex',
      targetTempC: 5.0,
      currentTempC: 7.4,
      relativeHumidityPct: 82,
      capacityMt: 120,
      status: 'excursion_alert',
      lastReadingIso: now,
    },
  ];

  const batches: ProductionBatchRecord[] = [
    {
      id: 'bat-seed-201',
      batchCode: 'BATCH-2026-201',
      facilityName: 'Nubariya Packhouse Line A',
      lineName: 'Citrus Optical Sizer 01',
      sourceLotCode: 'LOT-2026-1101',
      sourcePoCode: 'PO-2026-401',
      supplierName: 'Nile Oasis Citrus',
      productName: 'Valencia Oranges',
      variety: 'Olinda Valencia',
      grade: 'Class I Export',
      cartonSpec: '15kg Telescoping Carton (Count 56/64/72)',
      rawInputKg: 26000,
      packedOutputKg: 23400,
      cullsWasteKg: 2600,
      yieldPercent: 90,
      cartonCount: 1560,
      palletCount: 20,
      stage: 'palletized_completed',
      targetColdRoomId: 'cr-nub-01',
      transferredToInventory: true,
      supervisorName: 'Eng. Mahmoud Reda',
      notes: 'Packed and palletized (20 Euro/ISO mixed pallets) transferred to CR-NUB-01.',
      isDemoData: true,
      createdAt: '2026-11-30T17:00:00Z',
      updatedAt: now,
    },
  ];

  const inventoryLots: ColdInventoryLot[] = [
    {
      id: 'inv-seed-901',
      inventoryCode: 'INV-2026-901',
      category: 'finished_produce',
      coldRoomId: 'cr-nub-01',
      coldRoomCode: 'CR-NUB-01',
      sourceBatchCode: 'BATCH-2026-201',
      traceLotCode: 'LOT-2026-1101',
      productName: 'Valencia Oranges',
      variety: 'Olinda Valencia',
      packagingSpec: '15kg Telescoping Carton (Count 64)',
      totalQuantityKg: 23400,
      reservedQuantityKg: 21000,
      availableQuantityKg: 2400,
      palletCount: 20,
      shelfLifeDaysRemaining: 36,
      reservedForOrderCode: 'ORD-2026-101',
      healthStatus: 'fresh',
      isDemoData: true,
      createdAt: '2026-11-30T19:30:00Z',
      updatedAt: now,
    },
    {
      id: 'inv-seed-902',
      inventoryCode: 'INV-2026-902',
      category: 'packaging_material',
      coldRoomId: 'cr-nub-01',
      coldRoomCode: 'CR-NUB-01',
      sourceBatchCode: null,
      traceLotCode: 'PKG-CARTON-15KG',
      productName: '15kg Kraft Export Telescoping Cartons',
      variety: 'Printed Smart-Fresh Liner',
      packagingSpec: 'Empty flattened cartons (pallet bundles)',
      totalQuantityKg: 8400,
      reservedQuantityKg: 0,
      availableQuantityKg: 8400,
      palletCount: 14,
      shelfLifeDaysRemaining: 365,
      reservedForOrderCode: null,
      healthStatus: 'fresh',
      isDemoData: true,
      createdAt: '2026-11-25T10:00:00Z',
      updatedAt: now,
    },
  ];

  const movements: StockMovementRecord[] = [
    {
      id: 'mov-seed-01',
      timestampIso: now,
      inventoryCode: 'INV-2026-901',
      movementType: 'intake_from_packing',
      quantityDeltaKg: 23400,
      referenceCode: 'BATCH-2026-201',
      actor: 'Eng. Mahmoud Reda',
      summary: 'Transferred 23,400 kg (1,560 cartons / 20 pallets) of Valencia Oranges into CR-NUB-01.',
    },
    {
      id: 'mov-seed-02',
      timestampIso: now,
      inventoryCode: 'INV-2026-901',
      movementType: 'reserved_for_order',
      quantityDeltaKg: -21000,
      referenceCode: 'SHP-2026-501',
      actor: 'Export Logistics Desk',
      summary: 'Reserved 21,000 kg (40ft HC container load) for Rotterdam reefer booking SHP-2026-501.',
    },
    {
      id: 'mov-seed-03',
      timestampIso: now,
      inventoryCode: 'CR-SKH-03',
      movementType: 'temp_excursion_alert',
      quantityDeltaKg: 0,
      referenceCode: 'CR-SKH-03',
      actor: 'Cold-Room Telemetry Monitor',
      summary: 'Temperature reading 7.4°C exceeded 5.0°C setpoint in CR-SKH-03 (+2.4°C excursion).',
    },
  ];

  const documentPackets: ExportDocumentPacket[] = [
    {
      id: 'pkt-seed-301',
      packetCode: 'DOC-PKT-2026-301',
      linkedOrderCode: 'ORD-2026-101',
      linkedShipmentCode: 'SHP-2026-501',
      buyerName: 'Nordic Citrus & Produce Logistics B.V. (Demo Record)',
      buyerCountry: 'Netherlands',
      destinationPort: 'Port of Rotterdam (NLRTM)',
      incoterm: 'FOB',
      paymentTerm: 'LC_AT_SIGHT',
      commercialInvoiceNumber: 'CI-2026-0301',
      packingListNumber: 'PL-2026-0301',
      invoiceTotalUsd: 16380,
      commercialInvoiceReady: true,
      packingListReady: true,
      phytoStatus: 'issued',
      originEur1Status: 'stamped',
      lcClauseCheckNote: 'EUR.1 and CAPQ Phyto match LC clause 46A for Rotterdam reefer.',
      status: 'approved_final',
      approvedBy: 'Export Compliance Director',
      approvedAt: now,
      isDemoData: true,
      createdAt: '2026-12-01T08:00:00Z',
      updatedAt: now,
    },
    {
      id: 'pkt-seed-302',
      packetCode: 'DOC-PKT-2026-302',
      linkedOrderCode: 'ORD-2026-102',
      linkedShipmentCode: 'SHP-2026-502',
      buyerName: 'Thames Valley Fresh Retail Group Ltd (Demo Record)',
      buyerCountry: 'United Kingdom',
      destinationPort: 'London Heathrow Cargo (GBLHR)',
      incoterm: 'CIP',
      paymentTerm: 'CAD',
      commercialInvoiceNumber: 'CI-2026-0302',
      packingListNumber: 'PL-2026-0302',
      invoiceTotalUsd: 19400,
      commercialInvoiceReady: true,
      packingListReady: true,
      phytoStatus: 'capq_submitted',
      originEur1Status: 'pending',
      lcClauseCheckNote: 'Awaiting final CAPQ Phytosanitary stamp and UK IPAFFS pre-notification ref.',
      status: 'pending_verification',
      approvedBy: null,
      approvedAt: null,
      isDemoData: true,
      createdAt: '2026-12-01T12:15:00Z',
      updatedAt: now,
    },
  ];

  const shipments: ShipmentBookingRecord[] = [
    {
      id: 'shp-seed-501',
      shipmentCode: 'SHP-2026-501',
      bookingRef: 'MAEU-EG-884920',
      freightMode: 'sea_reefer_40hc',
      carrierName: 'Maersk Reefer Line',
      vesselOrFlight: 'MV Maersk Alexandria V.412E',
      containerOrAwbNumber: 'MSKU9044128',
      originPort: 'Port of Alexandria (EGALY)',
      destinationPort: 'Port of Rotterdam (NLRTM)',
      destinationCountry: 'Netherlands',
      buyerName: 'Nordic Citrus & Produce Logistics B.V.',
      linkedOrderCode: 'ORD-2026-101',
      linkedPacketId: 'pkt-seed-301',
      linkedPacketCode: 'DOC-PKT-2026-301',
      allocatedInventoryIds: ['inv-seed-901'],
      totalNetWeightKg: 21000,
      reeferTempSetpointC: 4.5,
      ventilationCbmPerHr: 25,
      etdDate: addDaysIso(2),
      etaDate: addDaysIso(11),
      milestoneStatus: 'gate_in',
      notes: 'Docs DOC-PKT-2026-301 finalized; reefer plugged at Alexandria Container Terminal.',
      isDemoData: true,
      createdAt: '2026-12-01T09:00:00Z',
      updatedAt: now,
    },
    {
      id: 'shp-seed-502',
      shipmentCode: 'SHP-2026-502',
      bookingRef: 'MS-AIR-44109',
      freightMode: 'air_cargo',
      carrierName: 'EgyptAir Cargo',
      vesselOrFlight: 'MS 777 Cairo-Heathrow',
      containerOrAwbNumber: '077-88120934',
      originPort: 'Cairo International Cargo (EGCAI)',
      destinationPort: 'London Heathrow Cargo (GBLHR)',
      destinationCountry: 'United Kingdom',
      buyerName: 'Thames Valley Fresh Retail Group Ltd',
      linkedOrderCode: 'ORD-2026-102',
      linkedPacketId: 'pkt-seed-302',
      linkedPacketCode: 'DOC-PKT-2026-302',
      allocatedInventoryIds: [],
      totalNetWeightKg: 4200,
      reeferTempSetpointC: 2.0,
      ventilationCbmPerHr: 0,
      etdDate: addDaysIso(3),
      etaDate: addDaysIso(3),
      milestoneStatus: 'booked',
      notes: 'Thermal blanket PMC air ULD reserved; blocked from Gate-In until DOC-PKT-2026-302 is approved.',
      isDemoData: true,
      createdAt: '2026-12-01T14:00:00Z',
      updatedAt: now,
    },
  ];

  return {
    batches,
    coldRooms,
    inventoryLots,
    movements,
    documentPackets,
    shipments,
  };
}

async function readStore(): Promise<PersistedPhase05Store> {
  const companyId = getActiveServerCompanyId();
  try {
    const raw = await readScopedStoreFile(STORE_FILE, companyId);
    const parsed = JSON.parse(raw) as Partial<PersistedPhase05Store>;
    const seed = createSeedData(companyId);
    return {
      batches: Array.isArray(parsed.batches) ? parsed.batches : seed.batches,
      coldRooms: Array.isArray(parsed.coldRooms)
        ? parsed.coldRooms
        : seed.coldRooms,
      inventoryLots: Array.isArray(parsed.inventoryLots)
        ? parsed.inventoryLots
        : seed.inventoryLots,
      movements: Array.isArray(parsed.movements)
        ? parsed.movements
        : seed.movements,
      documentPackets: Array.isArray(parsed.documentPackets)
        ? parsed.documentPackets
        : seed.documentPackets,
      shipments: Array.isArray(parsed.shipments)
        ? parsed.shipments
        : seed.shipments,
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
  data: PersistedPhase05Store,
  companyId = getActiveServerCompanyId()
): Promise<void> {
  await writeScopedStoreFile(STORE_FILE, JSON.stringify(data, null, 2), companyId);
}

function appendMovement(
  store: PersistedPhase05Store,
  entry: Omit<StockMovementRecord, 'id' | 'timestampIso'>
): void {
  store.movements = [
    {
      id: `mov-${crypto.randomUUID().slice(0, 8)}`,
      timestampIso: new Date().toISOString(),
      ...entry,
    },
    ...store.movements,
  ].slice(0, 150);
}

function nextCode(items: Array<{ code: string }>, prefix: string, start: number): string {
  const yr = new Date().getUTCFullYear();
  const regex = new RegExp(`${prefix}-${yr}-(\\d+)`, 'i');
  const maxNum = items.reduce((max, x) => {
    const m = regex.exec(x.code);
    if (!m) return max;
    const n = Number(m[1]);
    return Number.isFinite(n) && n > max ? n : max;
  }, start);
  return `${prefix}-${yr}-${maxNum + 1}`;
}

export async function getPhase05Snapshot(): Promise<Phase05Snapshot> {
  const [store, scSnapshot] = await Promise.all([
    readStore(),
    getSupplyChainSnapshot().catch(() => null),
  ]);

  const releasedLots = (scSnapshot?.qcInspections ?? [])
    .filter((q) => q.lotReleaseStatus === 'released')
    .map((q) => ({
      id: q.id,
      lotCode: q.lotCode,
      poCode: q.poCode,
      supplierName: q.supplierName,
      productName: q.productName,
      variety: q.variety,
      netWeightKg: q.netWeightKg,
    }));

  const normalizedInventoryLots = store.inventoryLots.map((lot) => ({
    ...lot,
    availableQuantityKg: Math.max(
      0,
      Math.round((lot.totalQuantityKg - lot.reservedQuantityKg) * 100) / 100
    ),
  }));

  const completedBatches = store.batches.filter(
    (b) => b.stage === 'palletized_completed'
  );
  const averagePackingYieldPct =
    completedBatches.length > 0
      ? Math.round(
          (completedBatches.reduce((sum, b) => sum + b.yieldPercent, 0) /
            completedBatches.length) *
            10
        ) / 10
      : 0;

  return {
    batches: store.batches,
    coldRooms: store.coldRooms,
    inventoryLots: normalizedInventoryLots,
    movements: store.movements,
    documentPackets: store.documentPackets,
    shipments: store.shipments,
    availableReleasedQcLots: releasedLots,
    summary: {
      activeBatchesCount: store.batches.filter(
        (b) => b.stage !== 'palletized_completed'
      ).length,
      completedBatchesCount: completedBatches.length,
      averagePackingYieldPct,
      totalColdStockKg: Math.round(
        normalizedInventoryLots.reduce((s, l) => s + l.totalQuantityKg, 0)
      ),
      reservedStockKg: Math.round(
        normalizedInventoryLots.reduce((s, l) => s + l.reservedQuantityKg, 0)
      ),
      excursionRoomsCount: store.coldRooms.filter(
        (r) => r.status === 'excursion_alert'
      ).length,
      agingLotsCount: normalizedInventoryLots.filter(
        (l) => l.shelfLifeDaysRemaining <= 10 || l.healthStatus !== 'fresh'
      ).length,
      approvedDocPacketsCount: store.documentPackets.filter(
        (d) => d.status === 'approved_final'
      ).length,
      pendingDocPacketsCount: store.documentPackets.filter(
        (d) => d.status !== 'approved_final'
      ).length,
      activeShipmentsCount: store.shipments.filter(
        (s) => s.milestoneStatus !== 'arrived_destination'
      ).length,
      inTransitShipmentsCount: store.shipments.filter(
        (s) =>
          s.milestoneStatus === 'loaded_on_vessel' ||
          s.milestoneStatus === 'in_transit'
      ).length,
    },
  };
}

// 1. Packing-House Production Handlers
export async function createProductionBatch(input: {
  sourceLotCode: string;
  facilityName?: string;
  lineName?: string;
  grade?: string;
  cartonSpec: string;
  rawInputKg: number;
  targetColdRoomId?: string;
  supervisorName?: string;
  notes?: string;
}): Promise<{ batch: ProductionBatchRecord; snapshot: Phase05Snapshot }> {
  const sourceLotCode = (input.sourceLotCode || '').trim().toUpperCase();
  const cartonSpec = (input.cartonSpec || '').trim();
  if (!sourceLotCode || !cartonSpec) {
    throw createHttpError(
      'Source QC lot code and carton packaging spec are required.',
      400,
      'VALIDATION_ERROR'
    );
  }
  if (!Number.isFinite(input.rawInputKg) || input.rawInputKg <= 0) {
    throw createHttpError(
      'Raw input weight (kg) must be positive.',
      400,
      'VALIDATION_ERROR'
    );
  }

  const sc = await getSupplyChainSnapshot();
  const matchedLot = sc.qcInspections.find(
    (q) => q.lotCode.toUpperCase() === sourceLotCode
  );
  if (!matchedLot) {
    throw createHttpError(
      `QC lot "${sourceLotCode}" does not exist in Receiving & QC.`,
      404,
      'QC_LOT_NOT_FOUND'
    );
  }
  if (matchedLot.lotReleaseStatus !== 'released') {
    throw createHttpError(
      `QC lot "${sourceLotCode}" is "${matchedLot.lotReleaseStatus}" and cannot enter production until released by QC.`,
      409,
      'LOT_NOT_RELEASED'
    );
  }

  const store = await readStore();
  const targetRoom =
    store.coldRooms.find((r) => r.id === input.targetColdRoomId) ??
    store.coldRooms[0];
  const now = new Date().toISOString();
  const batchCode = nextCode(
    store.batches.map((b) => ({ code: b.batchCode })),
    'BATCH',
    201
  );

  const batch: ProductionBatchRecord = {
    id: `bat-${crypto.randomUUID().slice(0, 8)}`,
    batchCode,
    facilityName:
      (input.facilityName || '').trim() || targetRoom.facilityName,
    lineName: (input.lineName || '').trim() || 'Sorting & Grading Line 01',
    sourceLotCode: matchedLot.lotCode,
    sourcePoCode: matchedLot.poCode,
    supplierName: matchedLot.supplierName,
    productName: matchedLot.productName,
    variety: matchedLot.variety,
    grade: (input.grade || '').trim() || 'Class I Export',
    cartonSpec,
    rawInputKg: input.rawInputKg,
    packedOutputKg: 0,
    cullsWasteKg: 0,
    yieldPercent: 0,
    cartonCount: 0,
    palletCount: 0,
    stage: 'sorting_grading',
    targetColdRoomId: targetRoom.id,
    transferredToInventory: false,
    supervisorName:
      (input.supervisorName || '').trim() || 'Eng. Mahmoud Reda',
    notes: (input.notes || '').trim(),
    isDemoData: false,
    createdAt: now,
    updatedAt: now,
  };

  store.batches = [batch, ...store.batches];
  await writeStore(store);
  return { batch, snapshot: await getPhase05Snapshot() };
}

export async function advanceOrCompleteProductionBatch(
  batchId: string,
  input: {
    stage?: PackingLineStage;
    packedOutputKg?: number;
    cullsWasteKg?: number;
    cartonCount?: number;
    palletCount?: number;
    transferToColdRoom?: boolean;
  }
): Promise<Phase05Snapshot> {
  const store = await readStore();
  const idx = store.batches.findIndex((b) => b.id === batchId);
  if (idx < 0) {
    throw createHttpError('Production batch not found.', 404, 'NOT_FOUND');
  }

  const current = store.batches[idx];
  const nextPackedKg =
    input.packedOutputKg !== undefined
      ? input.packedOutputKg
      : current.packedOutputKg;
  const nextCullsKg =
    input.cullsWasteKg !== undefined ? input.cullsWasteKg : current.cullsWasteKg;

  if (
    !Number.isFinite(nextPackedKg) ||
    nextPackedKg < 0 ||
    !Number.isFinite(nextCullsKg) ||
    nextCullsKg < 0
  ) {
    throw createHttpError(
      'Packed output weight and cull waste weight must be non-negative numbers.',
      400,
      'VALIDATION_ERROR'
    );
  }

  // Mass-balance conservation guard: packed + culls cannot exceed raw intake
  if (nextPackedKg + nextCullsKg > current.rawInputKg * 1.001) {
    throw createHttpError(
      `Mass-balance error: packed (${nextPackedKg} kg) + culls (${nextCullsKg} kg) exceeds raw lot intake (${current.rawInputKg} kg).`,
      409,
      'MASS_BALANCE_EXCEEDED'
    );
  }

  const nextStage: PackingLineStage =
    input.stage && VALID_PACKING_STAGES.includes(input.stage)
      ? input.stage
      : input.transferToColdRoom
        ? 'palletized_completed'
        : current.stage;

  const yieldPercent =
    current.rawInputKg > 0
      ? Math.round((nextPackedKg / current.rawInputKg) * 1000) / 10
      : 0;

  const cartonCount =
    input.cartonCount !== undefined && Number.isFinite(input.cartonCount)
      ? Math.max(0, Math.round(input.cartonCount))
      : current.cartonCount;
  const palletCount =
    input.palletCount !== undefined && Number.isFinite(input.palletCount)
      ? Math.max(0, Math.round(input.palletCount))
      : current.palletCount;

  const now = new Date().toISOString();
  let transferred = current.transferredToInventory;

  if (input.transferToColdRoom && !current.transferredToInventory) {
    if (nextPackedKg <= 0) {
      throw createHttpError(
        'Cannot transfer batch to cold storage with 0 kg packed output.',
        409,
        'ZERO_PACKED_OUTPUT'
      );
    }

    const room =
      store.coldRooms.find((r) => r.id === current.targetColdRoomId) ??
      store.coldRooms[0];
    const invCode = nextCode(
      store.inventoryLots.map((i) => ({ code: i.inventoryCode })),
      'INV',
      902
    );

    const newLot: ColdInventoryLot = {
      id: `inv-${crypto.randomUUID().slice(0, 8)}`,
      inventoryCode: invCode,
      category: 'finished_produce',
      coldRoomId: room.id,
      coldRoomCode: room.roomCode,
      sourceBatchCode: current.batchCode,
      traceLotCode: current.sourceLotCode,
      productName: current.productName,
      variety: current.variety,
      packagingSpec: current.cartonSpec,
      totalQuantityKg: nextPackedKg,
      reservedQuantityKg: 0,
      availableQuantityKg: nextPackedKg,
      palletCount: palletCount > 0 ? palletCount : 1,
      shelfLifeDaysRemaining: 35,
      reservedForOrderCode: null,
      healthStatus:
        room.status === 'excursion_alert' ? 'hold_excursion' : 'fresh',
      isDemoData: false,
      createdAt: now,
      updatedAt: now,
    };

    store.inventoryLots = [newLot, ...store.inventoryLots];
    appendMovement(store, {
      inventoryCode: invCode,
      movementType: 'intake_from_packing',
      quantityDeltaKg: nextPackedKg,
      referenceCode: current.batchCode,
      actor: current.supervisorName,
      summary: `Transferred ${nextPackedKg.toLocaleString('en-US')} kg (${cartonCount} cartons) from ${current.batchCode} to ${room.roomCode}.`,
    });
    transferred = true;
  }

  store.batches[idx] = {
    ...current,
    stage: nextStage,
    packedOutputKg: nextPackedKg,
    cullsWasteKg: nextCullsKg,
    yieldPercent,
    cartonCount,
    palletCount,
    transferredToInventory: transferred,
    updatedAt: now,
  };

  await writeStore(store);
  return getPhase05Snapshot();
}

// 2. Cold-Storage & Inventory Handlers
export async function recordColdRoomTelemetry(
  roomId: string,
  input: {
    currentTempC: number;
    relativeHumidityPct?: number;
  }
): Promise<Phase05Snapshot> {
  if (!Number.isFinite(input.currentTempC)) {
    throw createHttpError('Temperature (°C) must be numeric.', 400, 'VALIDATION_ERROR');
  }

  const store = await readStore();
  const idx = store.coldRooms.findIndex((r) => r.id === roomId);
  if (idx < 0) {
    throw createHttpError('Cold room unit not found.', 404, 'NOT_FOUND');
  }

  const room = store.coldRooms[idx];
  const excursion = Math.abs(input.currentTempC - room.targetTempC) > 1.8;
  const now = new Date().toISOString();

  store.coldRooms[idx] = {
    ...room,
    currentTempC: Math.round(input.currentTempC * 10) / 10,
    relativeHumidityPct:
      typeof input.relativeHumidityPct === 'number' &&
      Number.isFinite(input.relativeHumidityPct)
        ? Math.max(10, Math.min(100, Math.round(input.relativeHumidityPct)))
        : room.relativeHumidityPct,
    status: excursion ? 'excursion_alert' : 'nominal',
    lastReadingIso: now,
  };

  if (excursion) {
    store.inventoryLots = store.inventoryLots.map((lot) =>
      lot.coldRoomId === room.id
        ? { ...lot, healthStatus: 'hold_excursion', updatedAt: now }
        : lot
    );
    appendMovement(store, {
      inventoryCode: room.roomCode,
      movementType: 'temp_excursion_alert',
      quantityDeltaKg: 0,
      referenceCode: room.roomCode,
      actor: 'Cold-Room Telemetry Monitor',
      summary: `Thermal excursion in ${room.roomCode}: ${input.currentTempC}°C vs. setpoint ${room.targetTempC}°C.`,
    });

    await createCustomApprovalRequest({
      title: `Cold-Room Temperature Excursion: ${room.roomCode}`,
      workflowRuleId: 'rule-po-procurement',
      priority: 'urgent',
      requestedBy: 'Warehouse Cold-Chain Monitor',
      summary: `${room.roomName} measured ${input.currentTempC}°C vs. target ${room.targetTempC}°C (> 1.8°C tolerance). Inspect stored pallets before release.`,
      amountDisplay: `${input.currentTempC}°C Alert`,
      linkedModuleId: 'inventory_warehousing',
      referenceCode: room.roomCode,
    });
  } else {
    store.inventoryLots = store.inventoryLots.map((lot) =>
      lot.coldRoomId === room.id && lot.healthStatus === 'hold_excursion'
        ? { ...lot, healthStatus: 'fresh', updatedAt: now }
        : lot
    );
  }

  await writeStore(store);
  return getPhase05Snapshot();
}

export async function reserveInventoryLotForOrder(
  lotId: string,
  input: {
    quantityKg: number;
    orderCode: string;
    actorName?: string;
  }
): Promise<Phase05Snapshot> {
  const orderCode = (input.orderCode || '').trim().toUpperCase();
  if (!orderCode || !Number.isFinite(input.quantityKg) || input.quantityKg <= 0) {
    throw createHttpError(
      'Valid reservation quantity (kg) and order code are required.',
      400,
      'VALIDATION_ERROR'
    );
  }

  const store = await readStore();
  const idx = store.inventoryLots.findIndex((l) => l.id === lotId);
  if (idx < 0) {
    throw createHttpError('Inventory lot not found.', 404, 'NOT_FOUND');
  }

  const lot = store.inventoryLots[idx];
  if (lot.healthStatus === 'hold_excursion') {
    throw createHttpError(
      `Inventory lot ${lot.inventoryCode} is on thermal excursion hold. Stabilize cold room before reserving.`,
      409,
      'EXCURSION_HOLD_BLOCKED'
    );
  }

  const available = lot.totalQuantityKg - lot.reservedQuantityKg;
  if (input.quantityKg > available) {
    throw createHttpError(
      `Insufficient unreserved stock in ${lot.inventoryCode}: requested ${input.quantityKg} kg, available ${available} kg.`,
      409,
      'INSUFFICIENT_STOCK'
    );
  }

  const nextReserved = lot.reservedQuantityKg + input.quantityKg;
  const now = new Date().toISOString();
  store.inventoryLots[idx] = {
    ...lot,
    reservedQuantityKg: nextReserved,
    availableQuantityKg: Math.max(0, lot.totalQuantityKg - nextReserved),
    reservedForOrderCode: orderCode,
    updatedAt: now,
  };

  appendMovement(store, {
    inventoryCode: lot.inventoryCode,
    movementType: 'reserved_for_order',
    quantityDeltaKg: -input.quantityKg,
    referenceCode: orderCode,
    actor: (input.actorName || '').trim() || 'Inventory Control',
    summary: `Reserved ${input.quantityKg.toLocaleString('en-US')} kg of ${lot.inventoryCode} for export order ${orderCode}.`,
  });

  await writeStore(store);
  return getPhase05Snapshot();
}

// 3. Export Documentation Handlers
export async function createExportDocumentPacket(input: {
  linkedOrderCode: string;
  buyerName: string;
  buyerCountry: string;
  destinationPort: string;
  incoterm?: string;
  paymentTerm?: string;
  invoiceTotalUsd: number;
  lcClauseCheckNote?: string;
}): Promise<{ packet: ExportDocumentPacket; snapshot: Phase05Snapshot }> {
  const linkedOrderCode = (input.linkedOrderCode || '').trim().toUpperCase();
  const buyerName = (input.buyerName || '').trim();
  const destinationPort = (input.destinationPort || '').trim();
  if (!linkedOrderCode || !buyerName || !destinationPort) {
    throw createHttpError(
      'Order code, buyer name, and destination port are required.',
      400,
      'VALIDATION_ERROR'
    );
  }
  if (!Number.isFinite(input.invoiceTotalUsd) || input.invoiceTotalUsd < 0) {
    throw createHttpError(
      'Commercial invoice value cannot be negative.',
      400,
      'VALIDATION_ERROR'
    );
  }

  const store = await readStore();
  const yr = new Date().getUTCFullYear();
  const seq = 301 + store.documentPackets.length;
  const now = new Date().toISOString();

  const packet: ExportDocumentPacket = {
    id: `pkt-${crypto.randomUUID().slice(0, 8)}`,
    packetCode: `DOC-PKT-${yr}-${seq}`,
    linkedOrderCode,
    linkedShipmentCode: null,
    buyerName,
    buyerCountry: (input.buyerCountry || '').trim() || 'Import Market',
    destinationPort,
    incoterm: (input.incoterm || '').trim().toUpperCase() || 'FOB',
    paymentTerm: (input.paymentTerm || '').trim().toUpperCase() || 'LC_AT_SIGHT',
    commercialInvoiceNumber: `CI-${yr}-${String(seq).padStart(4, '0')}`,
    packingListNumber: `PL-${yr}-${String(seq).padStart(4, '0')}`,
    invoiceTotalUsd: Math.round(input.invoiceTotalUsd * 100) / 100,
    commercialInvoiceReady: true,
    packingListReady: true,
    phytoStatus: 'capq_submitted',
    originEur1Status: 'pending',
    lcClauseCheckNote: (input.lcClauseCheckNote || '').trim(),
    status: 'pending_verification',
    approvedBy: null,
    approvedAt: null,
    isDemoData: false,
    createdAt: now,
    updatedAt: now,
  };

  store.documentPackets = [packet, ...store.documentPackets];
  await writeStore(store);
  return { packet, snapshot: await getPhase05Snapshot() };
}

export async function updateOrApproveDocumentPacket(
  packetId: string,
  input: {
    commercialInvoiceReady?: boolean;
    packingListReady?: boolean;
    phytoStatus?: PhytoDocStatus;
    originEur1Status?: ExportDocumentPacket['originEur1Status'];
    lcClauseCheckNote?: string;
    approveFinal?: boolean;
    actorName?: string;
  }
): Promise<Phase05Snapshot> {
  const store = await readStore();
  const idx = store.documentPackets.findIndex((d) => d.id === packetId);
  if (idx < 0) {
    throw createHttpError('Export document packet not found.', 404, 'NOT_FOUND');
  }

  const current = store.documentPackets[idx];
  const ciReady =
    input.commercialInvoiceReady !== undefined
      ? Boolean(input.commercialInvoiceReady)
      : current.commercialInvoiceReady;
  const plReady =
    input.packingListReady !== undefined
      ? Boolean(input.packingListReady)
      : current.packingListReady;
  const phytoStatus: PhytoDocStatus =
    input.phytoStatus === 'not_started' ||
    input.phytoStatus === 'capq_submitted' ||
    input.phytoStatus === 'issued'
      ? input.phytoStatus
      : current.phytoStatus;
  const originEur1Status =
    input.originEur1Status === 'not_required' ||
    input.originEur1Status === 'pending' ||
    input.originEur1Status === 'stamped'
      ? input.originEur1Status
      : current.originEur1Status;

  if (input.approveFinal) {
    if (!ciReady || !plReady) {
      throw createHttpError(
        'Commercial Invoice and Packing List must both be verified before final approval.',
        409,
        'DOCS_INCOMPLETE'
      );
    }
    if (phytoStatus !== 'issued') {
      throw createHttpError(
        'CAPQ Phytosanitary Certificate must be Issued before final export release.',
        409,
        'DOCS_INCOMPLETE'
      );
    }
    if (originEur1Status === 'pending') {
      throw createHttpError(
        'Certificate of Origin / EUR.1 is still Pending stamp.',
        409,
        'DOCS_INCOMPLETE'
      );
    }
  }

  const now = new Date().toISOString();
  store.documentPackets[idx] = {
    ...current,
    commercialInvoiceReady: ciReady,
    packingListReady: plReady,
    phytoStatus,
    originEur1Status,
    lcClauseCheckNote:
      typeof input.lcClauseCheckNote === 'string'
        ? input.lcClauseCheckNote.trim()
        : current.lcClauseCheckNote,
    status: input.approveFinal ? 'approved_final' : current.status,
    approvedBy: input.approveFinal
      ? (input.actorName || '').trim() || 'Export Compliance Officer'
      : current.approvedBy,
    approvedAt: input.approveFinal ? now : current.approvedAt,
    updatedAt: now,
  };

  await writeStore(store);
  return getPhase05Snapshot();
}

// 4. Shipping & Logistics Handlers
export async function createShipmentBooking(input: {
  bookingRef: string;
  freightMode?: FreightMode;
  carrierName: string;
  vesselOrFlight: string;
  containerOrAwbNumber?: string;
  originPort: string;
  destinationPort: string;
  destinationCountry: string;
  buyerName: string;
  linkedOrderCode: string;
  linkedPacketId?: string | null;
  totalNetWeightKg: number;
  reeferTempSetpointC: number;
  ventilationCbmPerHr?: number;
  etdDate?: string;
  etaDate?: string;
  notes?: string;
}): Promise<{ shipment: ShipmentBookingRecord; snapshot: Phase05Snapshot }> {
  const bookingRef = (input.bookingRef || '').trim().toUpperCase();
  const carrierName = (input.carrierName || '').trim();
  const originPort = (input.originPort || '').trim();
  const destinationPort = (input.destinationPort || '').trim();
  if (!bookingRef || !carrierName || !originPort || !destinationPort) {
    throw createHttpError(
      'Carrier booking reference, carrier name, origin port, and destination port are required.',
      400,
      'VALIDATION_ERROR'
    );
  }
  if (!Number.isFinite(input.totalNetWeightKg) || input.totalNetWeightKg <= 0) {
    throw createHttpError(
      'Booked shipment net weight (kg) must be positive.',
      400,
      'VALIDATION_ERROR'
    );
  }
  if (!Number.isFinite(input.reeferTempSetpointC)) {
    throw createHttpError(
      'Reefer setpoint temperature (°C) must be numeric.',
      400,
      'VALIDATION_ERROR'
    );
  }

  const store = await readStore();
  let linkedPacketCode: string | null = null;
  let linkedPacketId: string | null = null;
  if (input.linkedPacketId) {
    const pkt = store.documentPackets.find((p) => p.id === input.linkedPacketId);
    if (!pkt) {
      throw createHttpError(
        'Selected export document packet was not found.',
        404,
        'NOT_FOUND'
      );
    }
    linkedPacketId = pkt.id;
    linkedPacketCode = pkt.packetCode;
  }

  const shipmentCode = nextCode(
    store.shipments.map((s) => ({ code: s.shipmentCode })),
    'SHP',
    502
  );
  const now = new Date().toISOString();
  const freightMode: FreightMode =
    input.freightMode && VALID_FREIGHT_MODES.includes(input.freightMode)
      ? input.freightMode
      : 'sea_reefer_40hc';

  const shipment: ShipmentBookingRecord = {
    id: `shp-${crypto.randomUUID().slice(0, 8)}`,
    shipmentCode,
    bookingRef,
    freightMode,
    carrierName,
    vesselOrFlight: (input.vesselOrFlight || '').trim() || 'Scheduled Service',
    containerOrAwbNumber:
      (input.containerOrAwbNumber || '').trim().toUpperCase() || 'PENDING-UNIT',
    originPort,
    destinationPort,
    destinationCountry: (input.destinationCountry || '').trim() || 'Export Market',
    buyerName: (input.buyerName || '').trim() || 'Verified Buyer',
    linkedOrderCode:
      (input.linkedOrderCode || '').trim().toUpperCase() || 'ORD-NEW',
    linkedPacketId,
    linkedPacketCode,
    allocatedInventoryIds: [],
    totalNetWeightKg: input.totalNetWeightKg,
    reeferTempSetpointC: input.reeferTempSetpointC,
    ventilationCbmPerHr:
      typeof input.ventilationCbmPerHr === 'number' &&
      Number.isFinite(input.ventilationCbmPerHr)
        ? Math.max(0, input.ventilationCbmPerHr)
        : freightMode === 'sea_reefer_40hc'
          ? 25
          : 0,
    etdDate: (input.etdDate || '').trim() || addDaysIso(2),
    etaDate: (input.etaDate || '').trim() || addDaysIso(12),
    milestoneStatus: 'booked',
    notes: (input.notes || '').trim(),
    isDemoData: false,
    createdAt: now,
    updatedAt: now,
  };

  store.shipments = [shipment, ...store.shipments];
  await writeStore(store);
  return { shipment, snapshot: await getPhase05Snapshot() };
}

export async function advanceShipmentMilestone(
  shipmentId: string,
  milestoneStatus: ShipmentMilestoneStatus
): Promise<Phase05Snapshot> {
  if (!VALID_MILESTONES.includes(milestoneStatus)) {
    throw createHttpError('Invalid shipment milestone.', 400, 'VALIDATION_ERROR');
  }

  const store = await readStore();
  const idx = store.shipments.findIndex((s) => s.id === shipmentId);
  if (idx < 0) {
    throw createHttpError('Shipment booking not found.', 404, 'NOT_FOUND');
  }

  const current = store.shipments[idx];
  const requiresClearedDocs =
    milestoneStatus === 'gate_in' ||
    milestoneStatus === 'loaded_on_vessel' ||
    milestoneStatus === 'in_transit' ||
    milestoneStatus === 'arrived_destination';

  if (requiresClearedDocs && current.linkedPacketId) {
    const pkt = store.documentPackets.find(
      (d) => d.id === current.linkedPacketId
    );
    if (pkt && pkt.status !== 'approved_final') {
      throw createHttpError(
        `Port Gate-In blocked: linked document packet ${pkt.packetCode} is "${pkt.status}" (requires approved_final with CAPQ phyto & origin stamp).`,
        409,
        'DOCS_NOT_APPROVED'
      );
    }
  }

  store.shipments[idx] = {
    ...current,
    milestoneStatus,
    updatedAt: new Date().toISOString(),
  };

  await writeStore(store);
  return getPhase05Snapshot();
}

// 5. Read-Only Phase 05 AI Advisor
export async function generatePhase05Advisory(
  moduleId:
    | 'packing_house_production'
    | 'inventory_warehousing'
    | 'export_documentation'
    | 'shipping_logistics',
  dataScope: DataClassificationMode = 'test_data'
): Promise<Phase05AiAdvisory> {
  const [snapshot, runtime] = await Promise.all([
    getPhase05Snapshot(),
    getSystemRuntimeSettingsPayload(),
  ]);

  const aiRes = await callHermesBackend({
    feature: 'chat_completions',
    dataScope,
    systemPrompt:
      'You are the Export Operations, Cold-Chain, Packing & Docs Advisor inside Smart AI Trader. Provide strictly read-only operational guidance based ONLY on supplied Phase 05 records. Return ONLY JSON with keys: summary (string), risks (string[] max 4), recommendations (string[] max 4).',
    userPrompt: JSON.stringify({
      moduleId,
      summary: snapshot.summary,
      coldRooms: snapshot.coldRooms.map((r) => ({
        roomCode: r.roomCode,
        targetC: r.targetTempC,
        currentC: r.currentTempC,
        status: r.status,
      })),
      pendingDocs: snapshot.documentPackets
        .filter((d) => d.status !== 'approved_final')
        .map((d) => ({
          packetCode: d.packetCode,
          phyto: d.phytoStatus,
          eur1: d.originEur1Status,
          port: d.destinationPort,
        })),
      shipments: snapshot.shipments.map((s) => ({
        code: s.shipmentCode,
        mode: s.freightMode,
        setpointC: s.reeferTempSetpointC,
        etd: s.etdDate,
        milestone: s.milestoneStatus,
      })),
    }),
    sessionId: `phase05-advisory:${moduleId}`,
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
      summary: aiRes.text || 'Operations advisory ready for human review.',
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
        : `${snapshot.summary.totalColdStockKg.toLocaleString('en-US')} kg cold stock across ${snapshot.coldRooms.length} cold rooms; ${snapshot.summary.pendingDocPacketsCount} doc packets pending final approval.`,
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
