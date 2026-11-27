import { callHermesBackend } from './hermesClient';
import { DataClassificationMode } from '../src/types/hermes';

export type BackendMarketSkillId =
  | 'international-market-research'
  | 'agricultural-import-analysis'
  | 'hs-code-research'
  | 'trade-statistics-analysis'
  | 'competitor-origin-analysis'
  | 'export-price-intelligence'
  | 'seasonal-market-analysis'
  | 'destination-regulation-research'
  | 'tariff-and-trade-agreement-analysis'
  | 'port-and-route-research'
  | 'market-opportunity-scoring'
  | 'market-report-generation';

export interface BackendHermesSkillSpec {
  id: BackendMarketSkillId;
  title: string;
  erpBoundary: string;
}

export const BACKEND_MARKET_INTELLIGENCE_SKILLS: BackendHermesSkillSpec[] = [
  { id: 'international-market-research', title: 'International Market Research', erpBoundary: 'POST /api/intelligence/market-analyze' },
  { id: 'agricultural-import-analysis', title: 'Agricultural Import Analysis', erpBoundary: 'POST /api/intelligence/market-analyze' },
  { id: 'hs-code-research', title: 'HS Code & Classification Research', erpBoundary: 'POST /api/intelligence/market-analyze' },
  { id: 'trade-statistics-analysis', title: 'Trade Statistics Analysis', erpBoundary: 'POST /api/intelligence/market-analyze' },
  { id: 'competitor-origin-analysis', title: 'Competitor Origin Comparison', erpBoundary: 'POST /api/intelligence/market-analyze' },
  { id: 'export-price-intelligence', title: 'Export Price Intelligence', erpBoundary: 'POST /api/intelligence/market-analyze' },
  { id: 'seasonal-market-analysis', title: 'Seasonal Market Timing', erpBoundary: 'POST /api/intelligence/market-analyze' },
  { id: 'destination-regulation-research', title: 'Destination Regulation Research', erpBoundary: 'POST /api/intelligence/market-analyze' },
  { id: 'tariff-and-trade-agreement-analysis', title: 'Tariff & Trade Agreement Check', erpBoundary: 'POST /api/intelligence/market-analyze' },
  { id: 'port-and-route-research', title: 'Port & Reefer Route Research', erpBoundary: 'POST /api/intelligence/market-analyze' },
  { id: 'market-opportunity-scoring', title: 'Market Opportunity Scoring', erpBoundary: 'POST /api/intelligence/market-analyze' },
  { id: 'market-report-generation', title: 'Market Report Generation', erpBoundary: 'POST /api/intelligence/market-analyze' },
];

export interface MarketIntelligenceRunRequest {
  skillId: BackendMarketSkillId;
  locale: 'en' | 'ar';
  originCountry: string;
  destinationCountry: string;
  productName: string;
  hsCode?: string;
  contextSummary: string;
  dataScope?: DataClassificationMode;
}

export interface MarketIntelligenceRunResult {
  skillId: BackendMarketSkillId;
  modelUsed: string;
  executedAt: string;
  nonBindingDraft: true;
  provenance: 'ai_generated_estimate';
  executiveFinding: string;
  evidencePoints: string[];
  risksAndGaps: string[];
  uncertaintyDisclosure: string;
  recommendedNextStep: string;
}

export async function runBackendHermesMarketAgent(
  req: MarketIntelligenceRunRequest
): Promise<MarketIntelligenceRunResult> {
  const systemPrompt = [
    'You are the backend Hermes Market Intelligence Agent inside an enterprise Agricultural Export ERP.',
    'Rules you MUST strictly obey:',
    '1. Never invent customs statistics, live port freight rates, tariff percentages, or regulatory approvals.',
    '2. Explicitly separate facts present in the provided ERP context from AI-generated analytical recommendations.',
    '3. Disclose uncertainty and missing verification sources clearly.',
    '4. Output strictly JSON with keys: executiveFinding (string), evidencePoints (string[]), risksAndGaps (string[]), uncertaintyDisclosure (string), recommendedNextStep (string).',
    req.locale === 'ar'
      ? 'Respond in clear professional Arabic business terminology.'
      : 'Respond in clear professional English trade analyst terminology.',
  ].join(' ');

  const userPrompt = [
    `Skill: ${req.skillId}`,
    `Origin Country: ${req.originCountry}`,
    `Destination Country: ${req.destinationCountry}`,
    `Commodity: ${req.productName}${req.hsCode ? ` (HS ${req.hsCode})` : ''}`,
    `Verified ERP & Reference Context:\n${req.contextSummary}`,
    'Produce a structured trade intelligence brief highlighting commercial fit, seasonal/competitor context, missing verification requirements, and recommended next ERP action.',
  ].join('\n\n');

  const hermesRes = await callHermesBackend({
    feature: 'run_submission',
    dataScope: req.dataScope ?? 'test_data',
    systemPrompt,
    userPrompt,
    sessionId: `market:${req.skillId}:${req.destinationCountry}:${req.productName}`,
    responseFormatJson: true,
  });

  let parsed: {
    executiveFinding?: string;
    evidencePoints?: string[];
    risksAndGaps?: string[];
    uncertaintyDisclosure?: string;
    recommendedNextStep?: string;
  } = {};

  try {
    parsed = JSON.parse(hermesRes.text || '{}');
  } catch {
    parsed = {
      executiveFinding: hermesRes.text || 'AI analysis could not be parsed as structured JSON.',
    };
  }

  return {
    skillId: req.skillId,
    modelUsed: `hermes (${hermesRes.runtimeKind})`,
    executedAt: new Date().toISOString(),
    nonBindingDraft: true,
    provenance: 'ai_generated_estimate',
    executiveFinding:
      parsed.executiveFinding ??
      'Analysis completed without structured summary text.',
    evidencePoints: Array.isArray(parsed.evidencePoints)
      ? parsed.evidencePoints
      : [],
    risksAndGaps: Array.isArray(parsed.risksAndGaps) ? parsed.risksAndGaps : [],
    uncertaintyDisclosure:
      parsed.uncertaintyDisclosure ??
      'All AI-synthesized market guidance requires human verification against official customs and quarantine authorities.',
    recommendedNextStep:
      parsed.recommendedNextStep ??
      'Verify official destination regulations and save target market opportunity.',
  };
}
