import { companyFetch } from './companyContext';
import { DataClassificationMode } from '../types/hermes';
import {
  MrlLabStatus,
  ProcurementModel,
  SupplierKind,
  SupplierPaymentTerm,
  SupplierStatus,
  SupplyChainAiAdvisory,
  SupplyChainPurchaseOrder,
  SupplyChainSnapshot,
  SupplyChainSupplier,
  QcInspectionRecord,
} from '../types/supplyChain';

async function readErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const body = (await res.json()) as { message?: string; error?: string };
    return body.message || body.error || fallback;
  } catch {
    return fallback;
  }
}

export async function fetchSupplyChainSnapshot(): Promise<SupplyChainSnapshot> {
  const res = await companyFetch('/api/supply-chain/snapshot');
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'Unable to load supply chain workspace.'));
  }
  return (await res.json()) as SupplyChainSnapshot;
}

export async function createSupplyChainSupplierRequest(payload: {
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
  const res = await companyFetch('/api/supply-chain/suppliers', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'Unable to register farm or supplier.'));
  }
  return (await res.json()) as { supplier: SupplyChainSupplier; snapshot: SupplyChainSnapshot };
}

export async function updateSupplyChainSupplierRequest(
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
  const res = await companyFetch(
    `/api/supply-chain/suppliers/${encodeURIComponent(supplierId)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    }
  );
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'Unable to update supplier status.'));
  }
  return (await res.json()) as SupplyChainSnapshot;
}

export async function addSupplierBlockRequest(
  supplierId: string,
  payload: {
    blockCode: string;
    region?: string;
    cropFocus: string;
    acreageFeddans?: number;
    ggnPlotRef?: string;
  }
): Promise<SupplyChainSnapshot> {
  const res = await companyFetch(
    `/api/supply-chain/suppliers/${encodeURIComponent(supplierId)}/blocks`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'Unable to add farm block.'));
  }
  return (await res.json()) as SupplyChainSnapshot;
}

export async function createSupplyChainPoRequest(payload: {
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
}): Promise<{ purchaseOrder: SupplyChainPurchaseOrder; snapshot: SupplyChainSnapshot }> {
  const res = await companyFetch('/api/supply-chain/purchase-orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'Unable to issue purchase order.'));
  }
  return (await res.json()) as {
    purchaseOrder: SupplyChainPurchaseOrder;
    snapshot: SupplyChainSnapshot;
  };
}

export async function approveSupplyChainPoRequest(
  poId: string
): Promise<SupplyChainSnapshot> {
  const res = await companyFetch(
    `/api/supply-chain/purchase-orders/${encodeURIComponent(poId)}/approve`,
    { method: 'POST' }
  );
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'Unable to approve purchase order.'));
  }
  return (await res.json()) as SupplyChainSnapshot;
}

export async function cancelSupplyChainPoRequest(
  poId: string,
  reason?: string
): Promise<SupplyChainSnapshot> {
  const res = await companyFetch(
    `/api/supply-chain/purchase-orders/${encodeURIComponent(poId)}/cancel`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason }),
    }
  );
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'Unable to cancel purchase order.'));
  }
  return (await res.json()) as SupplyChainSnapshot;
}

export async function recordGoodsReceiptRequest(payload: {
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
  const res = await companyFetch('/api/supply-chain/qc-receipts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'Unable to log inbound receipt and QC.'));
  }
  return (await res.json()) as {
    inspection: QcInspectionRecord;
    snapshot: SupplyChainSnapshot;
  };
}

export async function decideQcInspectionRequest(
  inspectionId: string,
  payload: {
    mrlStatus?: MrlLabStatus;
    mrlLabRef?: string;
    defectPercent?: number;
    decision?: 'released' | 'quarantined_mrl_hold' | 'rejected_return';
    inspectorName?: string;
    notes?: string;
  }
): Promise<SupplyChainSnapshot> {
  const res = await companyFetch(
    `/api/supply-chain/qc-receipts/${encodeURIComponent(inspectionId)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'Unable to update QC inspection decision.'));
  }
  return (await res.json()) as SupplyChainSnapshot;
}

export async function fetchSupplyChainAdvisoryRequest(
  moduleId: 'farms_suppliers' | 'procurement_sourcing' | 'receiving_qc',
  dataScope: DataClassificationMode
): Promise<SupplyChainAiAdvisory> {
  const res = await companyFetch('/api/supply-chain/advisory', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ moduleId, dataScope }),
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'Unable to generate supply chain advisory.'));
  }
  return (await res.json()) as SupplyChainAiAdvisory;
}
