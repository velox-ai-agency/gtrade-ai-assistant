import { companyFetch } from './companyContext';
import { DataClassificationMode } from '../types/hermes';
import {
  FinanceLedgerItem,
  JournalEntryLine,
  JournalEntryRecord,
  Phase06AiAdvisory,
  Phase06Snapshot,
  RecallSimulationRecord,
  ShipmentCostSheet,
  TraceabilityChainRecord,
} from '../types/phase06';

async function readErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const body = (await res.json()) as { message?: string; error?: string };
    return body.message || body.error || fallback;
  } catch {
    return fallback;
  }
}

export async function fetchPhase06Snapshot(): Promise<Phase06Snapshot> {
  const res = await companyFetch('/api/phase06/snapshot');
  if (!res.ok) {
    throw new Error(
      await readErrorMessage(
        res,
        'Unable to load compliance, finance, costing, and analytics workspace.'
      )
    );
  }
  return (await res.json()) as Phase06Snapshot;
}

export async function createTraceabilityChainRequest(payload: {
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
  const res = await companyFetch('/api/phase06/traceability', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(
      await readErrorMessage(res, 'Unable to record traceability chain.')
    );
  }
  return (await res.json()) as {
    chain: TraceabilityChainRecord;
    snapshot: Phase06Snapshot;
  };
}

export async function runRecallSimulationRequest(payload: {
  direction: 'backward_from_container' | 'forward_from_block';
  triggerQuery: string;
  executedBy?: string;
}): Promise<{ simulation: RecallSimulationRecord; snapshot: Phase06Snapshot }> {
  const res = await companyFetch('/api/phase06/recall-simulations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(
      await readErrorMessage(res, 'Unable to execute recall trace simulation.')
    );
  }
  return (await res.json()) as {
    simulation: RecallSimulationRecord;
    snapshot: Phase06Snapshot;
  };
}

export async function createFinanceEntryRequest(payload: {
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
  const res = await companyFetch('/api/phase06/finance/entries', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(
      await readErrorMessage(res, 'Unable to create ledger invoice or bill.')
    );
  }
  return (await res.json()) as {
    item: FinanceLedgerItem;
    snapshot: Phase06Snapshot;
  };
}

export async function recordFinanceSettlementRequest(
  itemId: string,
  payload: {
    settlementUsd: number;
    actorName?: string;
    memo?: string;
  }
): Promise<Phase06Snapshot> {
  const res = await companyFetch(
    `/api/phase06/finance/entries/${encodeURIComponent(itemId)}/settle`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  if (!res.ok) {
    throw new Error(
      await readErrorMessage(res, 'Unable to post financial settlement.')
    );
  }
  return (await res.json()) as Phase06Snapshot;
}

export async function postJournalEntryRequest(payload: {
  referenceCode: string;
  memo: string;
  lines: JournalEntryLine[];
  postedBy?: string;
}): Promise<{ journal: JournalEntryRecord; snapshot: Phase06Snapshot }> {
  const res = await companyFetch('/api/phase06/finance/journals', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(
      await readErrorMessage(res, 'Unable to post balanced journal entry.')
    );
  }
  return (await res.json()) as {
    journal: JournalEntryRecord;
    snapshot: Phase06Snapshot;
  };
}

export async function upsertShipmentCostSheetRequest(payload: {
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
  const res = await companyFetch('/api/phase06/cost-sheets', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(
      await readErrorMessage(res, 'Unable to save landed cost sheet.')
    );
  }
  return (await res.json()) as {
    sheet: ShipmentCostSheet;
    snapshot: Phase06Snapshot;
  };
}

export async function fetchPhase06AdvisoryRequest(
  moduleId:
    | 'compliance_traceability'
    | 'finance_accounting'
    | 'costing_profitability'
    | 'reports_analytics',
  dataScope: DataClassificationMode
): Promise<Phase06AiAdvisory> {
  const res = await companyFetch('/api/phase06/advisory', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ moduleId, dataScope }),
  });
  if (!res.ok) {
    throw new Error(
      await readErrorMessage(res, 'Unable to generate Phase 06 advisory.')
    );
  }
  return (await res.json()) as Phase06AiAdvisory;
}
