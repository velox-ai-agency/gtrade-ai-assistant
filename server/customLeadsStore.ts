import crypto from 'node:crypto';
import {
  getActiveServerCompanyId,
  readScopedStoreFile,
  writeScopedStoreFile,
} from './companyScope';
import {
  BUYER_CATEGORIES_ORDER,
  INITIAL_BUYER_COMPANIES,
  INITIAL_LEADS,
} from '../src/data/sampleLeadData';
import {
  BuyerCategory,
  BuyerCompany,
  Lead,
  ResearchActivity,
} from '../src/types/leadIntelligence';

const STORE_FILE = 'custom-leads.json';

export interface CustomLeadsStoreData {
  companies: BuyerCompany[];
  leads: Lead[];
  activities: ResearchActivity[];
}

const VALID_BUYER_TYPES = new Set<BuyerCategory>(BUYER_CATEGORIES_ORDER);
const VALID_SIZES = new Set<BuyerCompany['companySize']>([
  'small',
  'medium',
  'large',
  'enterprise',
]);

function normalizeBuyerType(raw: unknown): BuyerCategory {
  if (typeof raw === 'string') {
    const clean = raw.trim().toLowerCase().replace(/[\s-]+/g, '_') as BuyerCategory;
    if (VALID_BUYER_TYPES.has(clean)) return clean;
    if (/wholesale/.test(clean)) return 'fruit_veg_wholesaler';
    if (/supermarket/.test(clean)) return 'supermarket_chain';
    if (/retail/.test(clean)) return 'retail_group';
    if (/distrib/.test(clean)) return 'food_distributor';
    if (/food_service|horeca/.test(clean)) return 'food_service_supplier';
    if (/trad/.test(clean)) return 'trading_company';
    if (/process/.test(clean)) return 'fresh_produce_processor';
    if (/pack/.test(clean)) return 'packaging_distribution';
  }
  return 'fresh_produce_importer';
}

function normalizeCompanySize(raw: unknown): BuyerCompany['companySize'] {
  if (typeof raw === 'string') {
    const clean = raw.trim().toLowerCase() as BuyerCompany['companySize'];
    if (VALID_SIZES.has(clean)) return clean;
  }
  return 'medium';
}

export async function readCustomLeads(): Promise<CustomLeadsStoreData> {
  try {
    const raw = await readScopedStoreFile(STORE_FILE);
    const parsed = JSON.parse(raw) as Partial<CustomLeadsStoreData>;
    return {
      companies: Array.isArray(parsed.companies) ? parsed.companies : [],
      leads: Array.isArray(parsed.leads) ? parsed.leads : [],
      activities: Array.isArray(parsed.activities) ? parsed.activities : [],
    };
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      return { companies: [], leads: [], activities: [] };
    }
    throw err;
  }
}

async function writeCustomLeads(data: CustomLeadsStoreData): Promise<void> {
  await writeScopedStoreFile(STORE_FILE, JSON.stringify(data, null, 2));
}

export async function listExistingLeadNames(): Promise<string[]> {
  const activeCompanyId = getActiveServerCompanyId();
  const custom = await readCustomLeads();
  const names = [
    ...INITIAL_BUYER_COMPANIES.filter(
      (c) => c.erpCompanyId === activeCompanyId
    ).map((c) => c.legalName),
    ...INITIAL_LEADS.filter((l) => l.erpCompanyId === activeCompanyId).map(
      (l) => l.companyName
    ),
    ...custom.companies.map((c) => c.legalName),
    ...custom.leads.map((l) => l.companyName),
  ];
  return Array.from(new Set(names.map((n) => n.trim()).filter(Boolean)));
}

export interface CreateCustomLeadInput {
  legalName?: unknown;
  companyName?: unknown;
  country?: unknown;
  regionOrCity?: unknown;
  buyerType?: unknown;
  product?: unknown;
  products?: unknown;
  variety?: unknown;
  varieties?: unknown;
  website?: unknown;
  companySize?: unknown;
  estimatedPurchasingPotentialUsd?: unknown;
  certificationsRequired?: unknown;
  notes?: unknown;
  sourceUrl?: unknown;
  sourceKind?: 'ai_discovery' | 'manual_entry';
}

function normalizeText(val: unknown): string {
  return typeof val === 'string' ? val.trim() : '';
}

function normalizeStringList(
  singleVal: unknown,
  listVal: unknown,
  fallback: string[]
): string[] {
  const items: string[] = [];
  if (Array.isArray(listVal)) {
    for (const item of listVal) {
      if (typeof item === 'string' && item.trim()) items.push(item.trim());
    }
  }
  if (typeof singleVal === 'string' && singleVal.trim()) {
    for (const part of singleVal.split(',')) {
      if (part.trim()) items.push(part.trim());
    }
  }
  const unique = Array.from(new Set(items));
  return unique.length > 0 ? unique : fallback;
}

export async function createCustomLead(
  payload: CreateCustomLeadInput
): Promise<{
  company: BuyerCompany;
  lead: Lead;
  activity: ResearchActivity;
}> {
  const legalName =
    normalizeText(payload.legalName) || normalizeText(payload.companyName);
  const country = normalizeText(payload.country) || 'Netherlands';
  const regionOrCity = normalizeText(payload.regionOrCity) || 'Main Port';

  if (!legalName) {
    const err = new Error('Company name is required to add a buyer lead.');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 400;
    (err as Error & { code?: string }).code = 'VALIDATION_ERROR';
    throw err;
  }

  const activeErpCompanyId = getActiveServerCompanyId();
  const store = await readCustomLeads();
  const scopedInitialCompanies = INITIAL_BUYER_COMPANIES.filter(
    (c) => c.erpCompanyId === activeErpCompanyId
  );
  const scopedInitialLeads = INITIAL_LEADS.filter(
    (l) => l.erpCompanyId === activeErpCompanyId
  );
  const allCompanies = [...scopedInitialCompanies, ...store.companies];
  const allLeads = [...scopedInitialLeads, ...store.leads];

  const dup = allCompanies.some(
    (c) =>
      c.legalName.trim().toLowerCase() === legalName.toLowerCase() &&
      c.registrationCountry.trim().toLowerCase() === country.toLowerCase()
  );
  if (dup) {
    const err = new Error(
      `Buyer "${legalName}" (${country}) already exists in the Lead Database.`
    );
    (err as Error & { statusCode?: number; code?: string }).statusCode = 409;
    (err as Error & { code?: string }).code = 'LEAD_ALREADY_EXISTS';
    throw err;
  }

  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const suffix = crypto.randomUUID().slice(0, 8);
  const isAiDiscovery = payload.sourceKind === 'ai_discovery';
  const companyId = `buyer-${isAiDiscovery ? 'ai' : 'manual'}-${suffix}`;
  const leadId = `lead-${isAiDiscovery ? 'ai' : 'manual'}-${suffix}`;
  const leadCode = `LD-2026-${String(allLeads.length + 1).padStart(3, '0')}`;

  const buyerType = normalizeBuyerType(payload.buyerType);
  const companySize = normalizeCompanySize(payload.companySize);
  const products = normalizeStringList(payload.product, payload.products, [
    'Fresh Oranges',
  ]);
  const varieties = normalizeStringList(payload.variety, payload.varieties, [
    'Export Grade',
  ]);
  const certs = normalizeStringList(null, payload.certificationsRequired, [
    'GlobalG.A.P.',
    'Phytosanitary Certificate',
  ]);

  let estimatedPotential: number | null = null;
  if (
    payload.estimatedPurchasingPotentialUsd !== undefined &&
    payload.estimatedPurchasingPotentialUsd !== null &&
    String(payload.estimatedPurchasingPotentialUsd).trim() !== ''
  ) {
    const parsed = Number(
      String(payload.estimatedPurchasingPotentialUsd).replace(/[,$\s]/g, '')
    );
    if (Number.isFinite(parsed) && parsed > 0) {
      estimatedPotential = Math.round(parsed);
    }
  }

  let website: string | null = null;
  const rawWebsite = normalizeText(payload.website);
  if (rawWebsite && /^https?:\/\//i.test(rawWebsite)) {
    website = rawWebsite;
  } else if (rawWebsite && /^[a-z0-9.-]+\.[a-z]{2,}/i.test(rawWebsite)) {
    website = `https://${rawWebsite}`;
  }

  const sourceUrl = normalizeText(payload.sourceUrl) || null;
  const notes = normalizeText(payload.notes);

  const company: BuyerCompany = {
    id: companyId,
    tenantId: 'ten-001',
    erpCompanyId: activeErpCompanyId,
    isDemoData: true,
    legalName,
    tradingName: legalName,
    registrationCountry: country,
    regionOrCity,
    registrationNumber: null,
    taxIdNumber: null,
    website,
    corporateEmail: null,
    phoneNumbers: [],
    yearEstablished: null,
    companySize,
    employeeCountRange: null,
    buyerType,
    targetMarkets: [country],
    importActivityLevel: 'unknown',
    estimatedPurchasingPotentialUsd: estimatedPotential,
    certificationsRequired: certs,
    businessDescription:
      notes ||
      (isAiDiscovery
        ? `Unverified candidate buyer discovered via AI search${sourceUrl ? ` (${sourceUrl})` : ''}; awaiting due diligence verification.`
        : 'Manually entered unverified buyer record awaiting due diligence.'),
    addresses: [],
    businessActivity: {
      id: `ba-${suffix}`,
      buyerCompanyId: companyId,
      businessModel: isAiDiscovery ? 'AI-Discovered Candidate' : 'Manual Entry',
      industryClassification: 'Fresh Produce Trade',
      productsHandled: products,
      freshProduceCategories: products,
      importingActivities:
        notes || 'Candidate profile pending import-history and trade verification.',
      distributionChannels: ['Pending verification'],
      geographicMarketsServed: [country],
      coldChainCapabilities: 'Unknown',
      warehousingLogisticsCapabilities: 'Unknown',
      provenance: isAiDiscovery ? 'ai_inference' : 'unverified_claim',
    },
    contacts: [],
    tradeRecords: [],
    documents: [],
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const followUpDate = new Date(Date.now() + 3 * 86400_000)
    .toISOString()
    .slice(0, 10);

  const lead: Lead = {
    id: leadId,
    tenantId: 'ten-001',
    erpCompanyId: activeErpCompanyId,
    branchId: null,
    leadCode,
    buyerCompanyId: companyId,
    companyName: legalName,
    country,
    buyerType,
    productInterests: products,
    productVarieties: varieties,
    leadSourceId: isAiDiscovery ? 'src-hermes-skill' : 'src-inbound-rfq',
    leadSourceName: isAiDiscovery
      ? 'AI Buyer Discovery (Unverified Candidate)'
      : 'Direct Export Desk / Inbound RFQs (Manual Entry)',
    assignedSalesperson: 'Tarek El-Masry',
    researchStatus: 'not_started',
    dueDiligenceStatus: 'not_started',
    riskLevel: 'unknown',
    commercialPriority: 'priority_c',
    qualificationStatus: 'new',
    lastContactAt: null,
    nextFollowUpAt: followUpDate,
    lastResearchAt: null,
    markedIrrelevant: false,
    convertedCustomerId: null,
    createdAt: today,
    updatedAt: today,
  };

  const activity: ResearchActivity = {
    id: `act-${suffix}`,
    tenantId: 'ten-001',
    erpCompanyId: activeErpCompanyId,
    leadId,
    buyerCompanyId: companyId,
    actor: isAiDiscovery ? 'AI Buyer Discovery' : 'Export Desk User',
    actorKind: isAiDiscovery ? 'hermes_skill' : 'salesperson',
    activityType: isAiDiscovery
      ? 'AI Candidate Lead Added'
      : 'Manual Buyer Added',
    summary: isAiDiscovery
      ? `Added AI-discovered candidate ${legalName} (${country}) — unverified, awaiting Due Diligence.`
      : `Added manual buyer record ${legalName} (${country}).`,
    timestampIso: nowIso,
  };

  await writeCustomLeads({
    companies: [company, ...store.companies],
    leads: [lead, ...store.leads],
    activities: [activity, ...store.activities],
  });

  return { company, lead, activity };
}
