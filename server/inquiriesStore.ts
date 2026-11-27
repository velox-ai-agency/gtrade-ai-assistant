import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { BuyerInquiryRecord } from '../src/types/companyOnboarding';
import { readCompanyProfilesStore } from './companyProfilesStore';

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
    incoterm: typeof raw.incoterm === 'string' ? raw.incoterm : '',
    specialRequirements:
      typeof raw.specialRequirements === 'string' ? raw.specialRequirements : '',
    notes: typeof raw.notes === 'string' ? raw.notes : '',
    extractionUsedAi: Boolean(raw.extractionUsedAi),
    extractionModel: typeof raw.extractionModel === 'string' ? raw.extractionModel : null,
    status: raw.status === 'quoted' ? 'quoted' : 'inquiry',
    createdAt: raw.createdAt || new Date().toISOString(),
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
  extractionUsedAi?: boolean;
  extractionModel?: string | null;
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

  let quantityValue: number | null = null;
  if (
    input.quantityValue !== undefined &&
    input.quantityValue !== null &&
    String(input.quantityValue).trim() !== ''
  ) {
    const num = Number(String(input.quantityValue).replace(/,/g, '').trim());
    if (!Number.isFinite(num) || num <= 0) {
      const err = new Error('Quantity must be a positive number.');
      (err as Error & { statusCode?: number; code?: string }).statusCode = 400;
      (err as Error & { statusCode?: number; code?: string }).code =
        'VALIDATION_ERROR';
      throw err;
    }
    quantityValue = num;
  } else if (
    input.quantityMt !== undefined &&
    input.quantityMt !== null &&
    String(input.quantityMt).trim() !== ''
  ) {
    const num = Number(input.quantityMt);
    if (!Number.isFinite(num) || num <= 0) {
      const err = new Error('Quantity must be a positive number.');
      (err as Error & { statusCode?: number; code?: string }).statusCode = 400;
      (err as Error & { statusCode?: number; code?: string }).code =
        'VALIDATION_ERROR';
      throw err;
    }
    quantityValue = num;
  }

  let quantityUnit = trimStr(input.quantityUnit);
  if (!quantityUnit && quantityValue !== null && input.quantityMt !== undefined) {
    quantityUnit = 'MT';
  }

  // Require at least one buyer/product identifier so empty submissions aren't saved silently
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
  const inquiry: BuyerInquiryRecord = {
    id: `inq-${crypto.randomUUID().slice(0, 8)}`,
    inquiryCode: `INQ-${new Date().getUTCFullYear()}-${String(existing.length + 1).padStart(3, '0')}`,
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
    extractionUsedAi: Boolean(input.extractionUsedAi),
    extractionModel: input.extractionModel ?? null,
    status: 'inquiry',
    createdAt: nowIso,
  };

  const next = [inquiry, ...existing];
  await writeInquiriesStore(next);
  return { inquiry, inquiries: next };
}

export async function deleteBuyerInquiry(
  id: string
): Promise<BuyerInquiryRecord[]> {
  const existing = await readInquiriesStore();
  const next = existing.filter((item) => item.id !== id);
  await writeInquiriesStore(next);
  return next;
}
