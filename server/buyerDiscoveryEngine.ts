import { DataClassificationMode } from '../src/types/hermes';
import { BuyerCategory, BuyerCompany } from '../src/types/leadIntelligence';
import { BUYER_CATEGORIES_ORDER } from '../src/data/sampleLeadData';
import { listExistingLeadNames } from './customLeadsStore';
import { callHermesBackend } from './hermesClient';
import { GroundingSourceLink } from './demoGeminiClient';

export interface BuyerDiscoveryRequest {
  query?: string;
  country?: string;
  regionOrCity?: string;
  product?: string;
  variety?: string;
  buyerType?: string;
  targetMarket?: string;
  dataScope?: DataClassificationMode;
  limit?: number;
}

export interface DiscoveredBuyerCandidate {
  legalName: string;
  country: string;
  regionOrCity: string;
  buyerType: BuyerCategory;
  products: string[];
  varieties: string[];
  companySize: BuyerCompany['companySize'];
  website: string | null;
  estimatedPurchasingPotentialUsd: number | null;
  certificationsRequired: string[];
  rationale: string;
  sourceUrl: string | null;
  provenance: 'ai_inference';
  alreadyInDatabase: boolean;
}

export interface BuyerDiscoveryResponsePayload {
  ok: true;
  searchSummary: string;
  candidates: DiscoveredBuyerCandidate[];
  groundingSources: GroundingSourceLink[];
  provenanceNote: string;
}

const VALID_BUYER_TYPES = new Set<BuyerCategory>(BUYER_CATEGORIES_ORDER);

function normalizeBuyerCategory(raw: unknown): BuyerCategory {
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
    const clean = raw.trim().toLowerCase();
    if (
      clean === 'small' ||
      clean === 'medium' ||
      clean === 'large' ||
      clean === 'enterprise'
    ) {
      return clean;
    }
  }
  return 'medium';
}

function extractJsonObject(rawText: string): Record<string, unknown> | null {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    const parsed = JSON.parse(candidate);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    const objMatch = candidate.match(/\{[\s\S]*\}/);
    if (objMatch) {
      try {
        const parsed = JSON.parse(objMatch[0]);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed as Record<string, unknown>;
        }
      } catch {
        return null;
      }
    }
  }
  return null;
}

export async function discoverBuyerCandidates(
  input: BuyerDiscoveryRequest
): Promise<BuyerDiscoveryResponsePayload> {
  const existingNames = await listExistingLeadNames();
  const existingSet = new Set(existingNames.map((n) => n.trim().toLowerCase()));

  const criteriaLines = [
    input.query?.trim() ? `Search query: ${input.query.trim()}` : null,
    input.country && input.country !== 'all'
      ? `Target importer country: ${input.country}`
      : null,
    input.regionOrCity?.trim() ? `Region/City: ${input.regionOrCity.trim()}` : null,
    input.product && input.product !== 'all'
      ? `Product/Commodity: ${input.product}`
      : null,
    input.variety && input.variety !== 'all'
      ? `Variety preference: ${input.variety}`
      : null,
    input.buyerType && input.buyerType !== 'all'
      ? `Buyer category: ${input.buyerType}`
      : null,
    input.targetMarket && input.targetMarket !== 'all'
      ? `Destination/Target Market: ${input.targetMarket}`
      : null,
  ].filter(Boolean);

  const count = Math.min(Math.max(Number(input.limit) || 5, 1), 8);

  const systemPrompt = [
    'You are an international agricultural B2B buyer-sourcing researcher for Smart AI Trader (Egyptian fresh produce export ERP).',
    'Find real-world or plausible candidate fresh produce importers, wholesalers, food distributors, or supermarket buyers matching the search criteria.',
    'Exclude any company already listed under EXISTING_LEADS.',
    'STRICT HONESTY RULES:',
    '- NEVER fabricate registration numbers, tax IDs, financial credit scores, or claim these buyers are verified.',
    '- Only include a website URL if you have high confidence it is the actual company domain (from search results if available); otherwise set website and sourceUrl to null.',
    '- Return strictly a valid JSON object matching this exact schema (no commentary outside JSON):',
    '{"searchSummary": "...", "candidates": [{"legalName": "...", "country": "...", "regionOrCity": "...", "buyerType": "fresh_produce_importer|fruit_veg_wholesaler|food_distributor|supermarket_chain|retail_group|food_service_supplier|trading_company|fresh_produce_processor|packaging_distribution", "products": ["..."], "varieties": ["..."], "companySize": "small|medium|large|enterprise", "website": "https://... or null", "estimatedPurchasingPotentialUsd": 450000, "certificationsRequired": ["GlobalG.A.P."], "rationale": "1-2 sentences on produce & market fit; note requires Due Diligence.", "sourceUrl": "https://... or null"}]}',
  ].join('\n');

  const userPrompt = [
    criteriaLines.length > 0
      ? `Search Criteria:\n${criteriaLines.join('\n')}`
      : 'Search Criteria: Fresh produce importers in Europe, Gulf, or UK sourcing Egyptian citrus, garlic, onions, grapes, strawberries, or pomegranates.',
    `Requested candidate count: ${count}`,
    `EXISTING_LEADS (exclude these names): ${JSON.stringify(existingNames)}`,
  ].join('\n\n');

  const res = await callHermesBackend({
    feature: 'run_submission',
    dataScope: input.dataScope === 'real_data' ? 'real_data' : 'test_data',
    systemPrompt,
    userPrompt,
    useGoogleSearch: true,
    responseFormatJson: false,
  });

  const groundingSources = res.groundingSources ?? [];
  const parsed = extractJsonObject(res.text || '');

  if (!parsed || !Array.isArray(parsed.candidates)) {
    const err = new Error(
      'AI buyer discovery returned an unreadable structure. Please try again with clearer criteria.'
    );
    (err as Error & { statusCode?: number; code?: string }).statusCode = 502;
    (err as Error & { code?: string }).code = 'DISCOVERY_PARSE_ERROR';
    throw err;
  }

  const fallbackProduct =
    input.product && input.product !== 'all' ? input.product : 'Fresh Oranges';
  const fallbackVariety =
    input.variety && input.variety !== 'all' ? input.variety : 'Export Grade';
  const fallbackCountry =
    input.country && input.country !== 'all' ? input.country : 'Netherlands';

  const candidates: DiscoveredBuyerCandidate[] = parsed.candidates
    .map((item): DiscoveredBuyerCandidate | null => {
      if (!item || typeof item !== 'object') return null;
      const obj = item as Record<string, unknown>;
      const legalName =
        typeof obj.legalName === 'string' && obj.legalName.trim()
          ? obj.legalName.trim()
          : typeof obj.companyName === 'string' && obj.companyName.trim()
            ? obj.companyName.trim()
            : '';
      if (!legalName) return null;

      const country =
        typeof obj.country === 'string' && obj.country.trim()
          ? obj.country.trim()
          : fallbackCountry;
      const regionOrCity =
        typeof obj.regionOrCity === 'string' && obj.regionOrCity.trim()
          ? obj.regionOrCity.trim()
          : 'Main Hub';

      const products = Array.isArray(obj.products)
        ? obj.products.map((x) => String(x).trim()).filter(Boolean)
        : [fallbackProduct];
      const varieties = Array.isArray(obj.varieties)
        ? obj.varieties.map((x) => String(x).trim()).filter(Boolean)
        : [fallbackVariety];
      const certs = Array.isArray(obj.certificationsRequired)
        ? obj.certificationsRequired.map((x) => String(x).trim()).filter(Boolean)
        : ['GlobalG.A.P.', 'Phytosanitary Certificate'];

      let website: string | null = null;
      if (typeof obj.website === 'string' && /^https?:\/\//i.test(obj.website.trim())) {
        website = obj.website.trim();
      }
      let sourceUrl: string | null = null;
      if (typeof obj.sourceUrl === 'string' && /^https?:\/\//i.test(obj.sourceUrl.trim())) {
        sourceUrl = obj.sourceUrl.trim();
      } else if (groundingSources[0]?.uri) {
        sourceUrl = groundingSources[0].uri;
      }

      const rawPot = obj.estimatedPurchasingPotentialUsd;
      const numPot =
        typeof rawPot === 'number'
          ? rawPot
          : typeof rawPot === 'string'
            ? Number(rawPot.replace(/[,$\s]/g, ''))
            : NaN;

      return {
        legalName,
        country,
        regionOrCity,
        buyerType: normalizeBuyerCategory(obj.buyerType),
        products: products.length > 0 ? products : [fallbackProduct],
        varieties: varieties.length > 0 ? varieties : [fallbackVariety],
        companySize: normalizeCompanySize(obj.companySize),
        website,
        estimatedPurchasingPotentialUsd:
          Number.isFinite(numPot) && numPot > 0 ? Math.round(numPot) : null,
        certificationsRequired:
          certs.length > 0 ? certs : ['GlobalG.A.P.', 'Phytosanitary Certificate'],
        rationale:
          typeof obj.rationale === 'string' && obj.rationale.trim()
            ? obj.rationale.trim()
            : `Unverified candidate ${country} produce buyer aligned with ${fallbackProduct}.`,
        sourceUrl,
        provenance: 'ai_inference',
        alreadyInDatabase: existingSet.has(legalName.toLowerCase()),
      };
    })
    .filter((c): c is DiscoveredBuyerCandidate => Boolean(c));

  const searchSummary =
    typeof parsed.searchSummary === 'string' && parsed.searchSummary.trim()
      ? parsed.searchSummary.trim()
      : `Found ${candidates.length} unverified candidate buyer(s) matching your criteria.`;

  return {
    ok: true,
    searchSummary,
    candidates,
    groundingSources,
    provenanceNote:
      groundingSources.length > 0
        ? 'All AI-discovered buyers from live web search are unverified candidates awaiting formal Due Diligence before commercial engagement.'
        : 'AI-discovered buyer suggestions are generated without live web search verification; treat company details as unverified candidates awaiting Due Diligence.',
  };
}
