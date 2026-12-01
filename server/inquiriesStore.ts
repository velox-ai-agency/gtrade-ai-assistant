import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  BuyerInquiryRecord,
  IncotermPricingInputs,
  InquiryAuditEntry,
  SellableItemRecord,
} from '../src/types/companyOnboarding';
import { readCompanyProfilesStore } from './companyProfilesStore';
import {
  createDefaultPricingInputs,
  normalizePricingInputs,
  readSellableItemsStore,
} from './sellableItemsStore';
import { calculatePriceBreakdownPure } from './pricingQuotationEngine';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const INQUIRIES_PATH = path.join(DATA_DIR, 'buyer-inquiries.json');

function normalizeStoredInquiry(raw: Partial<BuyerInquiryRecord>): BuyerInquiryRecord {
  const quantityValue =
    typeof raw.quantityValue === 'number' && Number.isFinite(raw.quantityValue)
      ? raw.quantityValue
      : typeof raw.quantityMt === 'number' && Number.isFinite(raw.quantityMt)
        ? raw.quantityMt
        : null;
  const quantityUnit =
    typeof raw.quantityUnit === 'string' && raw.quantityUnit.trim()
      ? raw.quantityUnit.trim()
      : quantityValue !== null && typeof raw.quantityMt === 'number'
        ? 'MT'
        : '';

  const incoterm = typeof raw.incoterm === 'string' ? raw.incoterm : '';
  const createdAt = raw.createdAt || new Date().toISOString();

  return {
    id: raw.id || `inq-${crypto.randomUUID().slice(0, 8)}`,
    inquiryCode: raw.inquiryCode || 'INQ-000',
    exporterProfileId: raw.exporterProfileId || '',
    exporterCompanyName: raw.exporterCompanyName || '',
    exporterCountry: raw.exporterCountry ?? null,
    exporterConfirmedAt: raw.exporterConfirmedAt || '',
    rawEmailText: typeof raw.rawEmailText === 'string' ? raw.rawEmailText : '',
    buyerName: typeof raw.buyerName === 'string' ? raw.buyerName : '',
    buyerCompany: typeof raw.buyerCompany === 'string' ? raw.buyerCompany : '',
    buyerCountry: typeof raw.buyerCountry === 'string' ? raw.buyerCountry : '',
    destinationCountry:
      typeof raw.destinationCountry === 'string' ? raw.destinationCountry : '',
    productName: typeof raw.productName === 'string' ? raw.productName : '',
    variety: typeof raw.variety === 'string' ? raw.variety : '',
    grade: typeof raw.grade === 'string' ? raw.grade : '',
    size: typeof raw.size === 'string' ? raw.size : '',
    packaging: typeof raw.packaging === 'string' ? raw.packaging : '',
    quantityValue,
    quantityUnit,
    quantityMt: typeof raw.quantityMt === 'number' ? raw.quantityMt : null,
    incoterm,
    specialRequirements:
      typeof raw.specialRequirements === 'string' ? raw.specialRequirements : '',
    notes: typeof raw.notes === 'string' ? raw.notes : '',
    offeredItemId:
      typeof raw.offeredItemId === 'string' && raw.offeredItemId.trim()
        ? raw.offeredItemId.trim()
        : null,
    offeredItem:
      raw.offeredItem && typeof raw.offeredItem === 'object'
        ? raw.offeredItem
        : null,
    pricingInputs: normalizePricingInputs(raw.pricingInputs, incoterm, quantityUnit),
    quotationCalculation:
      raw.quotationCalculation && typeof raw.quotationCalculation === 'object'
        ? raw.quotationCalculation
        : null,
    quotationDraftText:
      typeof raw.quotationDraftText === 'string' ? raw.quotationDraftText : '',
    quotationAiGenerated: Boolean(raw.quotationAiGenerated),
    quotationConsistencyIssues: Array.isArray(raw.quotationConsistencyIssues)
      ? raw.quotationConsistencyIssues
      : [],
    activeQuotationVersion:
      typeof raw.activeQuotationVersion === 'number' && raw.activeQuotationVersion >= 1
        ? raw.activeQuotationVersion
        : 1,
    quotationVersions: Array.isArray(raw.quotationVersions) ? raw.quotationVersions : [],
    approvedSnapshot:
      raw.approvedSnapshot && typeof raw.approvedSnapshot === 'object'
        ? raw.approvedSnapshot
        : null,
    approvedAt: typeof raw.approvedAt === 'string' ? raw.approvedAt : null,
    extractionUsedAi: Boolean(raw.extractionUsedAi),
    extractionModel: typeof raw.extractionModel === 'string' ? raw.extractionModel : null,
    status:
      raw.status === 'approved' || raw.status === 'draft' || raw.status === 'quoted'
        ? raw.status
        : 'inquiry',
    createdAt,
    updatedAt: raw.updatedAt || createdAt,
    history: Array.isArray(raw.history) ? raw.history : [],
  };
}

export async function readInquiriesStore(): Promise<BuyerInquiryRecord[]> {
  try {
    const raw = await fs.readFile(INQUIRIES_PATH, 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) =>
      normalizeStoredInquiry((item ?? {}) as Partial<BuyerInquiryRecord>)
    );
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === 'ENOENT') {
      return [];
    }
    throw err;
  }
}

async function writeInquiriesStore(items: BuyerInquiryRecord[]): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tempPath = `${INQUIRIES_PATH}.${crypto.randomUUID()}.tmp`;
  await fs.writeFile(tempPath, JSON.stringify(items, null, 2), 'utf8');
  await fs.rename(tempPath, INQUIRIES_PATH);
}

export async function saveInquiryRecordDirect(
  updated: BuyerInquiryRecord
): Promise<BuyerInquiryRecord[]> {
  const existingList = await readInquiriesStore();
  const idx = existingList.findIndex((i) => i.id === updated.id);
  const next =
    idx >= 0
      ? existingList.map((i, pos) => (pos === idx ? updated : i))
      : [updated, ...existingList];
  await writeInquiriesStore(next);
  return next;
}

export interface CreateBuyerInquiryInput {
  exporterProfileId?: string;
  rawEmailText?: string;
  buyerName?: string;
  buyerCompany?: string;
  buyerCountry?: string;
  destination?: string;
  destinationCountry?: string;
  product?: string;
  productName?: string;
  variety?: string;
  grade?: string;
  size?: string;
  packaging?: string;
  quantityValue?: number | string | null;
  quantityUnit?: string;
  quantityMt?: number | null;
  incoterm?: string;
  specialRequirements?: string;
  notes?: string;
  offeredItemId?: string | null;
  pricingInputs?: Partial<IncotermPricingInputs>;
  extractionUsedAi?: boolean;
  extractionModel?: string | null;
}

export interface UpdateBuyerInquiryInput {
  buyerName?: string;
  buyerCompany?: string;
  buyerCountry?: string;
  destination?: string;
  destinationCountry?: string;
  product?: string;
  productName?: string;
  variety?: string;
  grade?: string;
  size?: string;
  packaging?: string;
  quantityValue?: number | string | null;
  quantityUnit?: string;
  incoterm?: string;
  specialRequirements?: string;
  notes?: string;
  offeredItemId?: string | null;
  pricingInputs?: Partial<IncotermPricingInputs>;
  changeSource?: 'manual_edit' | 'assistant_proposal';
  proposalId?: string;
}

function parsePositiveQuantity(raw: unknown): number | null {
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return null;
  }
  const num = Number(String(raw).replace(/,/g, '').trim());
  if (!Number.isFinite(num) || num <= 0) {
    const err = new Error('Quantity must be a positive number.');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 400;
    (err as Error & { statusCode?: number; code?: string }).code =
      'VALIDATION_ERROR';
    throw err;
  }
  return num;
}

export async function createBuyerInquiry(
  input: CreateBuyerInquiryInput
): Promise<{ inquiry: BuyerInquiryRecord; inquiries: BuyerInquiryRecord[] }> {
  const store = await readCompanyProfilesStore();
  const confirmedProfile = input.exporterProfileId
    ? store.profiles.find(
        (p) => p.id === input.exporterProfileId && p.status === 'confirmed'
      )
    : store.profiles.find((p) => p.status === 'confirmed');

  if (!confirmedProfile || !confirmedProfile.confirmedAt) {
    const err = new Error(
      'Company profile must be confirmed before starting a buyer inquiry. Draft profiles are not read by quotations.'
    );
    (err as Error & { statusCode?: number; code?: string }).statusCode = 409;
    (err as Error & { statusCode?: number; code?: string }).code =
      'COMPANY_PROFILE_NOT_CONFIRMED';
    throw err;
  }

  const trimStr = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

  const buyerName = trimStr(input.buyerName);
  const buyerCompany = trimStr(input.buyerCompany);
  const buyerCountry = trimStr(input.buyerCountry);
  const destinationCountry =
    trimStr(input.destination) || trimStr(input.destinationCountry);
  const productName = trimStr(input.product) || trimStr(input.productName);
  const variety = trimStr(input.variety);
  const grade = trimStr(input.grade);
  const size = trimStr(input.size);
  const packaging = trimStr(input.packaging);
  const incoterm = trimStr(input.incoterm).toUpperCase();
  const specialRequirements = trimStr(input.specialRequirements);
  const notes = trimStr(input.notes);
  const rawEmailText = trimStr(input.rawEmailText);

  let quantityValue = parsePositiveQuantity(input.quantityValue);
  if (quantityValue === null && input.quantityMt !== undefined && input.quantityMt !== null) {
    quantityValue = parsePositiveQuantity(input.quantityMt);
  }

  let quantityUnit = trimStr(input.quantityUnit);
  if (!quantityUnit && quantityValue !== null && input.quantityMt !== undefined) {
    quantityUnit = 'MT';
  }

  if (!buyerName && !buyerCompany && !productName) {
    const err = new Error(
      'Enter or extract at least a buyer name or a product before saving the inquiry.'
    );
    (err as Error & { statusCode?: number; code?: string }).statusCode = 400;
    (err as Error & { statusCode?: number; code?: string }).code = 'VALIDATION_ERROR';
    throw err;
  }

  const existing = await readInquiriesStore();
  const nowIso = new Date().toISOString();
  const inquiryCode = `INQ-${new Date().getUTCFullYear()}-${String(existing.length + 1).padStart(3, '0')}`;
  const inquiry: BuyerInquiryRecord = {
    id: `inq-${crypto.randomUUID().slice(0, 8)}`,
    inquiryCode,
    exporterProfileId: confirmedProfile.id,
    exporterCompanyName:
      confirmedProfile.companyName.status === 'answered' &&
      confirmedProfile.companyName.value
        ? confirmedProfile.companyName.value
        : 'Confirmed Exporter (Name Pending)',
    exporterCountry:
      confirmedProfile.country.status === 'answered'
        ? confirmedProfile.country.value
        : null,
    exporterConfirmedAt: confirmedProfile.confirmedAt,
    rawEmailText,
    buyerName,
    buyerCompany,
    buyerCountry,
    destinationCountry,
    productName,
    variety,
    grade,
    size,
    packaging,
    quantityValue,
    quantityUnit,
    quantityMt:
      quantityValue !== null && quantityUnit.toUpperCase() === 'MT'
        ? quantityValue
        : null,
    incoterm,
    specialRequirements,
    notes,
    offeredItemId: null,
    offeredItem: null,
    pricingInputs: createDefaultPricingInputs(incoterm, quantityUnit),
    quotationCalculation: null,
    quotationDraftText: '',
    quotationAiGenerated: false,
    quotationConsistencyIssues: [],
    activeQuotationVersion: 1,
    quotationVersions: [],
    approvedSnapshot: null,
    approvedAt: null,
    extractionUsedAi: Boolean(input.extractionUsedAi),
    extractionModel: input.extractionModel ?? null,
    status: 'inquiry',
    createdAt: nowIso,
    updatedAt: nowIso,
    history: [
      {
        id: `hist-${crypto.randomUUID().slice(0, 8)}`,
        timestampIso: nowIso,
        source: 'created',
        summary: `Inquiry ${inquiryCode} created.`,
      },
    ],
  };

  const next = [inquiry, ...existing];
  await writeInquiriesStore(next);
  return { inquiry, inquiries: next };
}

export async function updateBuyerInquiry(
  id: string,
  patch: UpdateBuyerInquiryInput
): Promise<{ inquiry: BuyerInquiryRecord; inquiries: BuyerInquiryRecord[] }> {
  const existingList = await readInquiriesStore();
  const idx = existingList.findIndex((item) => item.id === id);
  if (idx === -1) {
    const err = new Error(`Buyer inquiry "${id}" not found.`);
    (err as Error & { statusCode?: number; code?: string }).statusCode = 404;
    (err as Error & { code?: string }).code = 'NOT_FOUND';
    throw err;
  }

  const prev = existingList[idx];
  if (prev.status === 'approved') {
    const err = new Error(
      'Approved quotations are locked and cannot be edited directly. Create a new version to make changes.'
    );
    (err as Error & { statusCode?: number; code?: string }).statusCode = 409;
    (err as Error & { code?: string }).code = 'APPROVED_QUOTATION_LOCKED';
    throw err;
  }
  const trimStr = (v: unknown, fallback: string): string =>
    typeof v === 'string' ? v.trim() : fallback;

  const buyerName = trimStr(patch.buyerName, prev.buyerName);
  const buyerCompany = trimStr(patch.buyerCompany, prev.buyerCompany);
  const buyerCountry = trimStr(patch.buyerCountry, prev.buyerCountry);
  const destinationCountry =
    patch.destination !== undefined
      ? trimStr(patch.destination, prev.destinationCountry)
      : trimStr(patch.destinationCountry, prev.destinationCountry);
  const productName =
    patch.product !== undefined
      ? trimStr(patch.product, prev.productName)
      : trimStr(patch.productName, prev.productName);
  const variety = trimStr(patch.variety, prev.variety);
  const grade = trimStr(patch.grade, prev.grade);
  const size = trimStr(patch.size, prev.size);
  const packaging = trimStr(patch.packaging, prev.packaging);
  const incoterm =
    typeof patch.incoterm === 'string'
      ? patch.incoterm.trim().toUpperCase()
      : prev.incoterm;
  const quantityUnit = trimStr(patch.quantityUnit, prev.quantityUnit);
  const specialRequirements = trimStr(
    patch.specialRequirements,
    prev.specialRequirements
  );
  const notes = trimStr(patch.notes, prev.notes);

  const quantityValue =
    patch.quantityValue !== undefined
      ? parsePositiveQuantity(patch.quantityValue)
      : prev.quantityValue;

  if (!buyerName && !buyerCompany && !productName) {
    const err = new Error(
      'Enter or extract at least a buyer name or a product before saving the inquiry.'
    );
    (err as Error & { statusCode?: number; code?: string }).statusCode = 400;
    (err as Error & { code?: string }).code = 'VALIDATION_ERROR';
    throw err;
  }

  // Handle Offered Sellable Item link (US-2.2)
  let nextOfferedItemId = prev.offeredItemId;
  let nextOfferedItem: SellableItemRecord | null = prev.offeredItem;
  if (patch.offeredItemId !== undefined) {
    if (patch.offeredItemId === null || patch.offeredItemId === '') {
      nextOfferedItemId = null;
      nextOfferedItem = null;
    } else {
      const catalog = await readSellableItemsStore();
      const foundItem = catalog.find((item) => item.id === patch.offeredItemId);
      if (!foundItem) {
        const err = new Error('Selected sellable item was not found in the catalog.');
        (err as Error & { statusCode?: number; code?: string }).statusCode = 404;
        (err as Error & { code?: string }).code = 'SELLABLE_ITEM_NOT_FOUND';
        throw err;
      }
      nextOfferedItemId = foundItem.id;
      nextOfferedItem = foundItem;
    }
  }

  // Handle Incoterm Cost Inputs & Coverage validation (US-2.2b / US-2.3 readiness)
  const mergedPricingRaw: Partial<IncotermPricingInputs> = {
    ...prev.pricingInputs,
    ...(patch.pricingInputs ?? {}),
  };
  if (
    patch.incoterm !== undefined &&
    patch.pricingInputs?.coveredComponents === undefined &&
    incoterm !== prev.incoterm
  ) {
    mergedPricingRaw.coveredComponents = createDefaultPricingInputs(
      incoterm,
      quantityUnit
    ).coveredComponents;
  }
  const nextPricingInputs = normalizePricingInputs(
    mergedPricingRaw,
    incoterm,
    quantityUnit
  );

  const nonNegativeCostFields: Array<[string, number | null]> = [
    ['Product cost', nextPricingInputs.productCostPerUnit],
    ['Packaging cost', nextPricingInputs.packagingCostPerUnit],
    ['Inland transport cost', nextPricingInputs.inlandTransportFixed],
    ['Export docs cost', nextPricingInputs.exportDocsFixed],
    ['Freight cost', nextPricingInputs.freightFixed],
    ['Insurance cost', nextPricingInputs.insuranceFixed],
  ];
  for (const [label, val] of nonNegativeCostFields) {
    if (val !== null && val < 0) {
      const err = new Error(`${label} cannot be negative.`);
      (err as Error & { statusCode?: number; code?: string }).statusCode = 400;
      (err as Error & { code?: string }).code = 'VALIDATION_ERROR';
      throw err;
    }
  }
  if (nextPricingInputs.exchangeRate !== null && nextPricingInputs.exchangeRate <= 0) {
    const err = new Error('Exchange rate must be greater than zero.');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 400;
    (err as Error & { code?: string }).code = 'VALIDATION_ERROR';
    throw err;
  }
  if (nextPricingInputs.pricingPercent !== null) {
    if (!Number.isFinite(nextPricingInputs.pricingPercent) || nextPricingInputs.pricingPercent < 0) {
      const err = new Error(
        `${nextPricingInputs.pricingMode === 'margin' ? 'Margin' : 'Markup'} percentage cannot be negative.`
      );
      (err as Error & { statusCode?: number; code?: string }).statusCode = 400;
      (err as Error & { code?: string }).code = 'VALIDATION_ERROR';
      throw err;
    }
    if (nextPricingInputs.pricingMode === 'margin' && nextPricingInputs.pricingPercent >= 100) {
      const err = new Error('Margin percentage must be strictly less than 100%.');
      (err as Error & { statusCode?: number; code?: string }).statusCode = 400;
      (err as Error & { code?: string }).code = 'VALIDATION_ERROR';
      throw err;
    }
  }

  const nowIso = new Date().toISOString();
  const source: InquiryAuditEntry['source'] =
    patch.changeSource === 'assistant_proposal' ? 'assistant_proposal' : 'manual_edit';

  const trackedFields: Array<keyof BuyerInquiryRecord> = [
    'buyerName',
    'buyerCompany',
    'buyerCountry',
    'destinationCountry',
    'productName',
    'variety',
    'grade',
    'size',
    'packaging',
    'quantityValue',
    'quantityUnit',
    'incoterm',
    'specialRequirements',
    'notes',
  ];

  const candidateBase: BuyerInquiryRecord = {
    ...prev,
    buyerName,
    buyerCompany,
    buyerCountry,
    destinationCountry,
    productName,
    variety,
    grade,
    size,
    packaging,
    quantityValue,
    quantityUnit,
    quantityMt:
      quantityValue !== null && quantityUnit.toUpperCase() === 'MT'
        ? quantityValue
        : null,
    incoterm,
    specialRequirements,
    notes,
    offeredItemId: nextOfferedItemId,
    offeredItem: nextOfferedItem,
    pricingInputs: nextPricingInputs,
    updatedAt: nowIso,
  };

  // Recompute existing price automatically in code if pricingInputs/quantity/incoterm/item changed,
  // or clear & block if switching Incoterm made required inputs missing (US-2.3).
  let nextCalculation = prev.quotationCalculation;
  if (
    prev.quotationCalculation !== null &&
    (patch.quantityValue !== undefined ||
      patch.incoterm !== undefined ||
      patch.offeredItemId !== undefined ||
      patch.pricingInputs !== undefined)
  ) {
    try {
      nextCalculation = calculatePriceBreakdownPure(candidateBase);
    } catch {
      nextCalculation = null;
    }
  }

  const candidate: BuyerInquiryRecord = {
    ...candidateBase,
    quotationCalculation: nextCalculation,
  };

  const newEntries: InquiryAuditEntry[] = [];
  for (const key of trackedFields) {
    const beforeVal = prev[key] as string | number | null;
    const afterVal = candidate[key] as string | number | null;
    if ((beforeVal ?? '') !== (afterVal ?? '')) {
      const beforeDisplay =
        beforeVal === null || beforeVal === '' ? 'empty' : String(beforeVal);
      const afterDisplay =
        afterVal === null || afterVal === '' ? 'empty' : String(afterVal);
      newEntries.push({
        id: `hist-${crypto.randomUUID().slice(0, 8)}`,
        timestampIso: nowIso,
        source,
        field: String(key),
        previousValue: beforeVal,
        newValue: afterVal,
        proposalId: patch.proposalId,
        summary:
          source === 'assistant_proposal'
            ? `Applied from assistant proposal (${String(key)}): ${beforeDisplay} -> ${afterDisplay}`
            : `Manual edit (${String(key)}): ${beforeDisplay} -> ${afterDisplay}`,
      });
    }
  }

  if ((prev.offeredItemId ?? '') !== (nextOfferedItemId ?? '')) {
    const itemDesc = nextOfferedItem
      ? [
          nextOfferedItem.product,
          nextOfferedItem.variety,
          nextOfferedItem.grade,
          nextOfferedItem.size,
          nextOfferedItem.packaging,
        ]
          .filter(Boolean)
          .join(' / ')
      : 'empty';
    newEntries.push({
      id: `hist-${crypto.randomUUID().slice(0, 8)}`,
      timestampIso: nowIso,
      source: 'manual_edit',
      field: 'offeredItemId',
      previousValue: prev.offeredItemId ?? null,
      newValue: nextOfferedItemId,
      summary: `Selected offered sellable item: ${itemDesc}`,
    });
  }

  const updated: BuyerInquiryRecord = {
    ...candidate,
    history: [...newEntries, ...(prev.history ?? [])],
  };

  const next = [...existingList];
  next[idx] = updated;
  await writeInquiriesStore(next);
  return { inquiry: updated, inquiries: next };
}

export async function deleteBuyerInquiry(
  id: string
): Promise<BuyerInquiryRecord[]> {
  const existing = await readInquiriesStore();
  const next = existing.filter((item) => item.id !== id);
  await writeInquiriesStore(next);
  return next;
}
