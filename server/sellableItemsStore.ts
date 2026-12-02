import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  BuyerInquiryRecord,
  CostComponentKey,
  IncotermPricingInputs,
  ItemSpecMismatch,
  SellableItemRecord,
} from '../src/types/companyOnboarding';
import { DataClassificationMode } from '../src/types/hermes';
import { callHermesBackend } from './hermesClient';
import { buildScopedContextPacket } from './contextPacketBuilder';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const SELLABLE_ITEMS_PATH = path.join(DATA_DIR, 'sellable-items.json');

export function createDefaultPricingInputs(
  incoterm?: string,
  quantityUnit?: string
): IncotermPricingInputs {
  const normTerm = (incoterm || '').trim().toUpperCase();
  const baseFob: CostComponentKey[] = [
    'productCostPerUnit',
    'packagingCostPerUnit',
    'inlandTransportFixed',
    'exportDocsFixed',
  ];
  const coveredComponents: CostComponentKey[] =
    normTerm === 'CIF' || normTerm === 'CFR' || normTerm === 'CIP'
      ? [...baseFob, 'freightFixed', 'insuranceFixed']
      : baseFob;

  const rawUnit = (quantityUnit || '').trim().toLowerCase();
  const unitBasis = rawUnit.includes('mt')
    ? 'per MT'
    : rawUnit.includes('kg')
      ? 'per kg'
      : 'per carton';

  return {
    costCurrency: 'USD',
    quoteCurrency: 'USD',
    unitBasis,
    exchangeRate: null,
    pricingMode: 'markup',
    pricingPercent: null,
    coveredComponents,
    productCostPerUnit: null,
    packagingCostPerUnit: null,
    inlandTransportFixed: null,
    exportDocsFixed: null,
    freightFixed: null,
    insuranceFixed: null,
  };
}

export function normalizePricingInputs(
  raw: Partial<IncotermPricingInputs> | undefined,
  incoterm?: string,
  quantityUnit?: string
): IncotermPricingInputs {
  const fallback = createDefaultPricingInputs(incoterm, quantityUnit);
  if (!raw || typeof raw !== 'object') return fallback;

  const allowedKeys = new Set<CostComponentKey>([
    'productCostPerUnit',
    'packagingCostPerUnit',
    'inlandTransportFixed',
    'exportDocsFixed',
    'freightFixed',
    'insuranceFixed',
  ]);

  const coveredComponents = Array.isArray(raw.coveredComponents)
    ? raw.coveredComponents.filter((k): k is CostComponentKey =>
        allowedKeys.has(k as CostComponentKey)
      )
    : fallback.coveredComponents;

  const parseNullableNumber = (val: unknown): number | null => {
    if (val === undefined || val === null || String(val).trim() === '') {
      return null;
    }
    const n = Number(val);
    return Number.isFinite(n) ? n : null;
  };

  return {
    costCurrency:
      typeof raw.costCurrency === 'string' && raw.costCurrency.trim()
        ? raw.costCurrency.trim().toUpperCase()
        : fallback.costCurrency,
    quoteCurrency:
      typeof raw.quoteCurrency === 'string' && raw.quoteCurrency.trim()
        ? raw.quoteCurrency.trim().toUpperCase()
        : fallback.quoteCurrency,
    unitBasis:
      typeof raw.unitBasis === 'string' && raw.unitBasis.trim()
        ? raw.unitBasis.trim()
        : fallback.unitBasis,
    exchangeRate: parseNullableNumber(raw.exchangeRate),
    pricingMode: raw.pricingMode === 'margin' ? 'margin' : 'markup',
    pricingPercent: parseNullableNumber(raw.pricingPercent),
    coveredComponents,
    productCostPerUnit: parseNullableNumber(raw.productCostPerUnit),
    packagingCostPerUnit: parseNullableNumber(raw.packagingCostPerUnit),
    inlandTransportFixed: parseNullableNumber(raw.inlandTransportFixed),
    exportDocsFixed: parseNullableNumber(raw.exportDocsFixed),
    freightFixed: parseNullableNumber(raw.freightFixed),
    insuranceFixed: parseNullableNumber(raw.insuranceFixed),
  };
}

function normalizeSellableItem(raw: Partial<SellableItemRecord>): SellableItemRecord {
  const now = new Date().toISOString();
  return {
    id: raw.id || `item-${crypto.randomUUID().slice(0, 8)}`,
    product: typeof raw.product === 'string' ? raw.product.trim() : '',
    variety: typeof raw.variety === 'string' ? raw.variety.trim() : '',
    grade: typeof raw.grade === 'string' ? raw.grade.trim() : '',
    size: typeof raw.size === 'string' ? raw.size.trim() : '',
    packaging: typeof raw.packaging === 'string' ? raw.packaging.trim() : '',
    isTestData: Boolean(raw.isTestData),
    createdAt: raw.createdAt || now,
    updatedAt: raw.updatedAt || raw.createdAt || now,
  };
}

export async function readSellableItemsStore(): Promise<SellableItemRecord[]> {
  try {
    const raw = await fs.readFile(SELLABLE_ITEMS_PATH, 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.map((row) =>
      normalizeSellableItem((row ?? {}) as Partial<SellableItemRecord>)
    );
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      // Strictly empty until exporter defines an item or requests TEST DATA fixtures
      return [];
    }
    throw err;
  }
}

async function writeSellableItemsStore(items: SellableItemRecord[]): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tempPath = `${SELLABLE_ITEMS_PATH}.${crypto.randomUUID()}.tmp`;
  await fs.writeFile(tempPath, JSON.stringify(items, null, 2), 'utf8');
  await fs.rename(tempPath, SELLABLE_ITEMS_PATH);
}

export interface CreateSellableItemInput {
  product?: string;
  variety?: string;
  grade?: string;
  size?: string;
  packaging?: string;
}

export async function createSellableItem(
  input: CreateSellableItemInput
): Promise<{ item: SellableItemRecord; items: SellableItemRecord[] }> {
  const product = typeof input.product === 'string' ? input.product.trim() : '';
  if (!product) {
    const err = new Error('Product name is required to define a sellable item.');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 400;
    (err as Error & { code?: string }).code = 'VALIDATION_ERROR';
    throw err;
  }

  const now = new Date().toISOString();
  const item: SellableItemRecord = {
    id: `item-${crypto.randomUUID().slice(0, 8)}`,
    product,
    variety: typeof input.variety === 'string' ? input.variety.trim() : '',
    grade: typeof input.grade === 'string' ? input.grade.trim() : '',
    size: typeof input.size === 'string' ? input.size.trim() : '',
    packaging: typeof input.packaging === 'string' ? input.packaging.trim() : '',
    isTestData: false,
    createdAt: now,
    updatedAt: now,
  };

  const existing = await readSellableItemsStore();
  const next = [item, ...existing];
  await writeSellableItemsStore(next);
  return { item, items: next };
}

const LABELED_TEST_FIXTURES: Array<Omit<SellableItemRecord, 'createdAt' | 'updatedAt'>> = [
  {
    id: 'test-item-p1-orange-15kg',
    product: 'Orange',
    variety: 'Valencia',
    grade: 'Class 1',
    size: '72-count',
    packaging: '15kg carton',
    isTestData: true,
  },
  {
    id: 'test-item-orange-10kg',
    product: 'Orange',
    variety: 'Valencia',
    grade: 'Class 1',
    size: '72-count',
    packaging: '10kg carton',
    isTestData: true,
  },
  {
    id: 'test-item-orange-navel-15kg',
    product: 'Orange',
    variety: 'Navel',
    grade: 'Class 1',
    size: '64-count',
    packaging: '15kg carton',
    isTestData: true,
  },
  {
    id: 'test-item-grape-crimson-5kg',
    product: 'Table Grape',
    variety: 'Crimson Seedless',
    grade: 'Class 1',
    size: '18mm+',
    packaging: '5kg carton (10x500g punnets)',
    isTestData: true,
  },
  {
    id: 'test-item-strawberry-fortuna-2kg',
    product: 'Strawberry',
    variety: 'Fortuna',
    grade: 'Class 1',
    size: '25mm-35mm',
    packaging: '2kg carton (8x250g punnets)',
    isTestData: true,
  },
  {
    id: 'test-item-pomegranate-wonderful-4kg',
    product: 'Pomegranate',
    variety: 'Wonderful',
    grade: 'Class 1',
    size: '8-count',
    packaging: '4kg open-top carton',
    isTestData: true,
  },
  {
    id: 'test-item-potato-spunta-25kg',
    product: 'Potato',
    variety: 'Spunta',
    grade: 'Grade A',
    size: '45mm+',
    packaging: '25kg jumbo bag',
    isTestData: true,
  },
];

export async function loadLabeledTestSellableItems(): Promise<{
  addedCount: number;
  items: SellableItemRecord[];
}> {
  const existing = await readSellableItemsStore();
  const existingIds = new Set(existing.map((i) => i.id));
  const now = new Date().toISOString();

  const toAdd: SellableItemRecord[] = LABELED_TEST_FIXTURES.filter(
    (fix) => !existingIds.has(fix.id)
  ).map((fix) => ({
    ...fix,
    createdAt: now,
    updatedAt: now,
  }));

  const next = [...existing, ...toAdd];
  if (toAdd.length > 0) {
    await writeSellableItemsStore(next);
  }
  return { addedCount: toAdd.length, items: next };
}

export async function deleteSellableItem(id: string): Promise<SellableItemRecord[]> {
  const existing = await readSellableItemsStore();
  const next = existing.filter((i) => i.id !== id);
  await writeSellableItemsStore(next);
  return next;
}

function normalizeToken(val: string): string {
  return val
    .trim()
    .toLowerCase()
    .replace(/\bcartons\b/g, 'carton')
    .replace(/\bbags\b/g, 'bag')
    .replace(/\bpunnets\b/g, 'punnet')
    .replace(/\s+/g, ' ');
}

export function detectInquiryItemMismatches(
  inquiry: BuyerInquiryRecord,
  item: SellableItemRecord | null
): ItemSpecMismatch[] {
  if (!item) return [];
  const mismatches: ItemSpecMismatch[] = [];

  const pairs: Array<{
    field: ItemSpecMismatch['field'];
    inqVal: string;
    itemVal: string;
  }> = [
    { field: 'product', inqVal: inquiry.productName, itemVal: item.product },
    { field: 'variety', inqVal: inquiry.variety, itemVal: item.variety },
    { field: 'grade', inqVal: inquiry.grade, itemVal: item.grade },
    { field: 'size', inqVal: inquiry.size, itemVal: item.size },
    { field: 'packaging', inqVal: inquiry.packaging, itemVal: item.packaging },
  ];

  for (const p of pairs) {
    if (!p.inqVal.trim() || !p.itemVal.trim()) continue;
    const normInq = normalizeToken(p.inqVal);
    const normItem = normalizeToken(p.itemVal);
    if (normInq !== normItem && !normItem.includes(normInq) && !normInq.includes(normItem)) {
      mismatches.push({
        field: p.field,
        inquiryValue: p.inqVal.trim(),
        itemValue: p.itemVal.trim(),
      });
    }
  }
  return mismatches;
}

export function evaluatePricingReadiness(inquiry: BuyerInquiryRecord): {
  blocked: boolean;
  missingInputs: string[];
} {
  const missingInputs: string[] = [];
  if (!inquiry.offeredItem) {
    missingInputs.push('Offered sellable item');
  }
  if (!inquiry.incoterm.trim()) {
    missingInputs.push('Incoterm (e.g. FOB, CIF)');
  }
  if (inquiry.quantityValue === null || inquiry.quantityValue <= 0) {
    missingInputs.push('Quantity');
  }

  const p = inquiry.pricingInputs;
  if (!p.costCurrency.trim()) {
    missingInputs.push('Cost currency');
  }
  if (!p.unitBasis.trim()) {
    missingInputs.push('Unit basis');
  }
  if (
    p.costCurrency.trim() &&
    p.quoteCurrency.trim() &&
    p.costCurrency.trim().toUpperCase() !== p.quoteCurrency.trim().toUpperCase() &&
    (p.exchangeRate === null || p.exchangeRate <= 0)
  ) {
    missingInputs.push(`Exchange rate (${p.costCurrency} -> ${p.quoteCurrency})`);
  }

  const labelMap: Record<CostComponentKey, string> = {
    productCostPerUnit: 'Product cost per unit',
    packagingCostPerUnit: 'Packaging cost per unit',
    inlandTransportFixed: 'Inland transport (fixed)',
    exportDocsFixed: 'Export docs (fixed)',
    freightFixed: 'Freight (fixed)',
    insuranceFixed: 'Insurance (fixed)',
  };

  const term = inquiry.incoterm.trim().toUpperCase();
  const requiredKeys = new Set<CostComponentKey>(p.coveredComponents);
  if (term === 'CIF' || term === 'CIP') {
    requiredKeys.add('freightFixed');
    requiredKeys.add('insuranceFixed');
  } else if (term === 'CFR' || term === 'CPT') {
    requiredKeys.add('freightFixed');
  }

  for (const key of requiredKeys) {
    const val = p[key];
    if (val === null || val < 0) {
      missingInputs.push(labelMap[key]);
    }
  }

  return {
    blocked: missingInputs.length > 0,
    missingInputs,
  };
}

function collectAllowedNumericTokens(inquiry: BuyerInquiryRecord): Set<string> {
  const allowed = new Set<string>();
  const addNum = (n: number | null | undefined) => {
    if (typeof n === 'number' && Number.isFinite(n)) {
      allowed.add(String(Number(n.toFixed(4))));
      allowed.add(String(Number(n.toFixed(2))));
      allowed.add(String(n));
    }
  };
  const extractDigitsFromText = (text: string) => {
    const matches = text.match(/\d+(?:,\d{3})*(?:\.\d+)?/g) ?? [];
    for (const m of matches) {
      const cleaned = m.replace(/,/g, '');
      const num = Number(cleaned);
      if (Number.isFinite(num)) addNum(num);
    }
  };

  addNum(inquiry.quantityValue);
  addNum(inquiry.quantityMt);
  addNum(inquiry.pricingInputs.exchangeRate);
  addNum(inquiry.pricingInputs.pricingPercent);
  addNum(inquiry.pricingInputs.productCostPerUnit);
  addNum(inquiry.pricingInputs.packagingCostPerUnit);
  addNum(inquiry.pricingInputs.inlandTransportFixed);
  addNum(inquiry.pricingInputs.exportDocsFixed);
  addNum(inquiry.pricingInputs.freightFixed);
  addNum(inquiry.pricingInputs.insuranceFixed);

  if (inquiry.quotationCalculation) {
    addNum(inquiry.quotationCalculation.perUnitCostSumCostCurr);
    addNum(inquiry.quotationCalculation.perUnitCostTotalCostCurr);
    addNum(inquiry.quotationCalculation.fixedCostTotalCostCurr);
    addNum(inquiry.quotationCalculation.totalCostCostCurr);
    addNum(inquiry.quotationCalculation.perUnitCostTotalQuoteCurr);
    addNum(inquiry.quotationCalculation.fixedCostTotalQuoteCurr);
    addNum(inquiry.quotationCalculation.totalCostQuoteCurr);
    addNum(inquiry.quotationCalculation.unroundedTotalPrice);
    addNum(inquiry.quotationCalculation.authoritativeUnitPrice);
    addNum(inquiry.quotationCalculation.displayedUnitPrice);
    addNum(inquiry.quotationCalculation.reconciledTotalPrice);
    addNum(inquiry.quotationCalculation.roundingAdjustment);
    addNum(inquiry.quotationCalculation.pricingPercent);
  }

  extractDigitsFromText(inquiry.packaging);
  extractDigitsFromText(inquiry.size);
  extractDigitsFromText(inquiry.grade);
  if (inquiry.offeredItem) {
    extractDigitsFromText(inquiry.offeredItem.packaging);
    extractDigitsFromText(inquiry.offeredItem.size);
    extractDigitsFromText(inquiry.offeredItem.grade);
  }
  return allowed;
}

export async function explainInquiryItemPricingWithVerification(input: {
  inquiry: BuyerInquiryRecord;
  dataScope?: DataClassificationMode;
}): Promise<{
  verified: boolean;
  explanationText: string;
  unverifiedNumbers: string[];
  mismatches: ItemSpecMismatch[];
  readiness: { blocked: boolean; missingInputs: string[] };
  runtimeKind: string;
}> {
  const { inquiry } = input;
  const mismatches = detectInquiryItemMismatches(inquiry, inquiry.offeredItem);
  const readiness = evaluatePricingReadiness(inquiry);

  await buildScopedContextPacket({
    screenName: 'Offered Item & Pricing Intelligence',
    recordType: 'buyer_inquiry',
    recordId: inquiry.id,
    taskType: 'quote_assist',
    exporterProfileId: inquiry.exporterProfileId,
    openDraftSnapshot: {
      inquiryCode: inquiry.inquiryCode,
      productName: inquiry.productName,
      packaging: inquiry.packaging,
      quantityValue: inquiry.quantityValue,
      quantityUnit: inquiry.quantityUnit,
      incoterm: inquiry.incoterm,
      offeredItem: inquiry.offeredItem,
      pricingInputs: inquiry.pricingInputs,
      mismatches,
      readiness,
    },
  });

  const systemPrompt = [
    'You are the ERP Item & Pricing Screen Assistant for Smart AI Trader.',
    'STRICT RULES:',
    '1. Summarize ONLY the provided inquiry numbers, chosen sellable item, mismatches, and missing Incoterm cost inputs.',
    '2. NEVER invent freight rates, exchange rates, unit prices, or totals. Any numeric value you mention MUST appear verbatim in the provided record inputs.',
    '3. Keep your response concise (2-4 sentences). Output plain prose without numbered lists.',
  ].join(' ');

  const userPrompt = JSON.stringify(
    {
      inquiryCode: inquiry.inquiryCode,
      inquiry: {
        product: inquiry.productName,
        variety: inquiry.variety,
        grade: inquiry.grade,
        size: inquiry.size,
        packaging: inquiry.packaging,
        quantityValue: inquiry.quantityValue,
        quantityUnit: inquiry.quantityUnit,
        incoterm: inquiry.incoterm,
      },
      offeredItem: inquiry.offeredItem,
      mismatches,
      readiness,
      enteredPricingInputs: inquiry.pricingInputs,
    },
    null,
    2
  );

  const aiRes = await callHermesBackend({
    feature: 'run_submission',
    dataScope: input.dataScope === 'real_data' ? 'real_data' : 'test_data',
    systemPrompt,
    userPrompt,
    sessionId: `quote_assist:${inquiry.id}`,
  });

  const rawText = (aiRes.text || '').trim();
  const allowedTokens = collectAllowedNumericTokens(inquiry);
  const foundNumbers = rawText.match(/\d+(?:,\d{3})*(?:\.\d+)?/g) ?? [];
  const unverifiedNumbers: string[] = [];

  for (const numStr of foundNumbers) {
    const normalized = String(Number(numStr.replace(/,/g, '')));
    if (!allowedTokens.has(normalized)) {
      unverifiedNumbers.push(numStr);
    }
  }

  if (unverifiedNumbers.length > 0) {
    return {
      verified: false,
      explanationText:
        'The AI explanation could not be verified because it referenced numbers not entered in this record, so it was hidden.',
      unverifiedNumbers,
      mismatches,
      readiness,
      runtimeKind: aiRes.runtimeKind,
    };
  }

  return {
    verified: true,
    explanationText:
      rawText ||
      (readiness.blocked
        ? `Pricing remains blocked until required inputs are entered: ${readiness.missingInputs.join(', ')}.`
        : 'All required Incoterm inputs are present for code calculation.'),
    unverifiedNumbers: [],
    mismatches,
    readiness,
    runtimeKind: aiRes.runtimeKind,
  };
}
