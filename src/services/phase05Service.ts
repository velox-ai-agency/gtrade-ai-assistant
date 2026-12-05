import { companyFetch } from './companyContext';
import { DataClassificationMode } from '../types/hermes';
import {
  ExportDocumentPacket,
  FreightMode,
  PackingLineStage,
  Phase05AiAdvisory,
  Phase05Snapshot,
  PhytoDocStatus,
  ProductionBatchRecord,
  ShipmentBookingRecord,
  ShipmentMilestoneStatus,
} from '../types/phase05';

async function readErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const body = (await res.json()) as { message?: string; error?: string };
    return body.message || body.error || fallback;
  } catch {
    return fallback;
  }
}

export async function fetchPhase05Snapshot(): Promise<Phase05Snapshot> {
  const res = await companyFetch('/api/phase05/snapshot');
  if (!res.ok) {
    throw new Error(
      await readErrorMessage(res, 'Unable to load Phase 05 export operations workspace.')
    );
  }
  return (await res.json()) as Phase05Snapshot;
}

export async function createProductionBatchRequest(payload: {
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
  const res = await companyFetch('/api/phase05/packing-batches', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(
      await readErrorMessage(res, 'Unable to schedule packing-house production batch.')
    );
  }
  return (await res.json()) as {
    batch: ProductionBatchRecord;
    snapshot: Phase05Snapshot;
  };
}

export async function advanceProductionBatchRequest(
  batchId: string,
  payload: {
    stage?: PackingLineStage;
    packedOutputKg?: number;
    cullsWasteKg?: number;
    cartonCount?: number;
    palletCount?: number;
    transferToColdRoom?: boolean;
  }
): Promise<Phase05Snapshot> {
  const res = await companyFetch(
    `/api/phase05/packing-batches/${encodeURIComponent(batchId)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  if (!res.ok) {
    throw new Error(
      await readErrorMessage(res, 'Unable to update packing-house production batch.')
    );
  }
  return (await res.json()) as Phase05Snapshot;
}

export async function recordColdRoomTelemetryRequest(
  roomId: string,
  payload: {
    currentTempC: number;
    relativeHumidityPct?: number;
  }
): Promise<Phase05Snapshot> {
  const res = await companyFetch(
    `/api/phase05/cold-rooms/${encodeURIComponent(roomId)}/telemetry`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  if (!res.ok) {
    throw new Error(
      await readErrorMessage(res, 'Unable to record cold-room telemetry reading.')
    );
  }
  return (await res.json()) as Phase05Snapshot;
}

export async function reserveInventoryLotRequest(
  lotId: string,
  payload: {
    quantityKg: number;
    orderCode: string;
    actorName?: string;
  }
): Promise<Phase05Snapshot> {
  const res = await companyFetch(
    `/api/phase05/inventory/${encodeURIComponent(lotId)}/reserve`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  if (!res.ok) {
    throw new Error(
      await readErrorMessage(res, 'Unable to reserve inventory lot for order.')
    );
  }
  return (await res.json()) as Phase05Snapshot;
}

export async function createExportDocumentPacketRequest(payload: {
  linkedOrderCode: string;
  buyerName: string;
  buyerCountry: string;
  destinationPort: string;
  incoterm?: string;
  paymentTerm?: string;
  invoiceTotalUsd: number;
  lcClauseCheckNote?: string;
}): Promise<{ packet: ExportDocumentPacket; snapshot: Phase05Snapshot }> {
  const res = await companyFetch('/api/phase05/document-packets', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(
      await readErrorMessage(res, 'Unable to create export document packet.')
    );
  }
  return (await res.json()) as {
    packet: ExportDocumentPacket;
    snapshot: Phase05Snapshot;
  };
}

export async function updateExportDocumentPacketRequest(
  packetId: string,
  payload: {
    commercialInvoiceReady?: boolean;
    packingListReady?: boolean;
    phytoStatus?: PhytoDocStatus;
    originEur1Status?: ExportDocumentPacket['originEur1Status'];
    lcClauseCheckNote?: string;
    approveFinal?: boolean;
    actorName?: string;
  }
): Promise<Phase05Snapshot> {
  const res = await companyFetch(
    `/api/phase05/document-packets/${encodeURIComponent(packetId)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  if (!res.ok) {
    throw new Error(
      await readErrorMessage(res, 'Unable to update export document packet.')
    );
  }
  return (await res.json()) as Phase05Snapshot;
}

export async function createShipmentBookingRequest(payload: {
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
  const res = await companyFetch('/api/phase05/shipments', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(
      await readErrorMessage(res, 'Unable to create freight booking.')
    );
  }
  return (await res.json()) as {
    shipment: ShipmentBookingRecord;
    snapshot: Phase05Snapshot;
  };
}

export async function advanceShipmentMilestoneRequest(
  shipmentId: string,
  milestoneStatus: ShipmentMilestoneStatus
): Promise<Phase05Snapshot> {
  const res = await companyFetch(
    `/api/phase05/shipments/${encodeURIComponent(shipmentId)}/milestone`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ milestoneStatus }),
    }
  );
  if (!res.ok) {
    throw new Error(
      await readErrorMessage(res, 'Unable to advance shipment milestone.')
    );
  }
  return (await res.json()) as Phase05Snapshot;
}

export async function fetchPhase05AdvisoryRequest(
  moduleId:
    | 'packing_house_production'
    | 'inventory_warehousing'
    | 'export_documentation'
    | 'shipping_logistics',
  dataScope: DataClassificationMode
): Promise<Phase05AiAdvisory> {
  const res = await companyFetch('/api/phase05/advisory', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ moduleId, dataScope }),
  });
  if (!res.ok) {
    throw new Error(
      await readErrorMessage(res, 'Unable to generate operations advisory.')
    );
  }
  return (await res.json()) as Phase05AiAdvisory;
}
