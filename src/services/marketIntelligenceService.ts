import { companyFetch } from './companyContext';
import {
  INITIAL_AGRI_PROFILES,
  INITIAL_COMPETITOR_COUNTRIES,
  INITIAL_COUNTRIES,
  INITIAL_ECONOMY_PROFILES,
  INITIAL_EXPORT_STATS,
  INITIAL_HS_CODES,
  INITIAL_IMPORT_STATS,
  INITIAL_MARKET_BENCHMARKS,
  INITIAL_MARKET_HISTORY,
  INITIAL_MARKET_REPORTS,
  INITIAL_MARKET_SETTINGS,
  INITIAL_OPPORTUNITIES,
  INITIAL_OPPORTUNITY_SCORES,
  INITIAL_ORIGIN_COMPARISONS,
  INITIAL_PORTS,
  INITIAL_PRICE_COMPARISONS,
  INITIAL_PRICE_OBSERVATIONS,
  INITIAL_PRODUCT_DEMAND,
  INITIAL_REGULATIONS,
  INITIAL_RESEARCH_SOURCES,
  INITIAL_SEASONAL_CALENDARS,
  INITIAL_TARIFF_SCHEDULES,
  INITIAL_TRADE_AGREEMENTS,
  INITIAL_TRADE_ROUTES,
} from '../data/sampleMarketData';
import {
  CompetitorCountry,
  Country,
  CountryAgriculturalProfile,
  CountryEconomyProfile,
  ExportStatistic,
  HSCode,
  ImportRegulation,
  ImportStatistic,
  MarketHistoryEvent,
  MarketOpportunity,
  MarketPriceBenchmark,
  MarketPriceObservation,
  MarketReport,
  MarketReportSection,
  MarketResearchSource,
  MarketSettingsState,
  OpportunityAttractivenessTier,
  OpportunityScore,
  OriginComparison,
  Port,
  PriceComparison,
  ProductDemandRecord,
  SeasonalMarketCalendar,
  TariffSchedule,
  TradeAgreement,
  TradeRoute,
} from '../types/marketIntelligence';

export interface MarketIntelligenceState {
  countries: Country[];
  economyProfiles: CountryEconomyProfile[];
  agriProfiles: CountryAgriculturalProfile[];
  hsCodes: HSCode[];
  productDemand: ProductDemandRecord[];
  importStats: ImportStatistic[];
  exportStats: ExportStatistic[];
  competitors: CompetitorCountry[];
  originComparisons: OriginComparison[];
  prices: MarketPriceObservation[];
  priceComparisons: PriceComparison[];
  benchmarks: MarketPriceBenchmark[];
  seasonalCalendars: SeasonalMarketCalendar[];
  regulations: ImportRegulation[];
  tradeAgreements: TradeAgreement[];
  tariffs: TariffSchedule[];
  ports: Port[];
  tradeRoutes: TradeRoute[];
  opportunities: MarketOpportunity[];
  opportunityScores: OpportunityScore[];
  sources: MarketResearchSource[];
  reports: MarketReport[];
  history: MarketHistoryEvent[];
  settings: MarketSettingsState;
}

export function createInitialMarketIntelligenceState(): MarketIntelligenceState {
  return {
    countries: [...INITIAL_COUNTRIES],
    economyProfiles: [...INITIAL_ECONOMY_PROFILES],
    agriProfiles: [...INITIAL_AGRI_PROFILES],
    hsCodes: [...INITIAL_HS_CODES],
    productDemand: [...INITIAL_PRODUCT_DEMAND],
    importStats: [...INITIAL_IMPORT_STATS],
    exportStats: [...INITIAL_EXPORT_STATS],
    competitors: [...INITIAL_COMPETITOR_COUNTRIES],
    originComparisons: [...INITIAL_ORIGIN_COMPARISONS],
    prices: [...INITIAL_PRICE_OBSERVATIONS],
    priceComparisons: [...INITIAL_PRICE_COMPARISONS],
    benchmarks: [...INITIAL_MARKET_BENCHMARKS],
    seasonalCalendars: [...INITIAL_SEASONAL_CALENDARS],
    regulations: [...INITIAL_REGULATIONS],
    tradeAgreements: [...INITIAL_TRADE_AGREEMENTS],
    tariffs: [...INITIAL_TARIFF_SCHEDULES],
    ports: [...INITIAL_PORTS],
    tradeRoutes: [...INITIAL_TRADE_ROUTES],
    opportunities: [...INITIAL_OPPORTUNITIES],
    opportunityScores: [...INITIAL_OPPORTUNITY_SCORES],
    sources: [...INITIAL_RESEARCH_SOURCES],
    reports: [...INITIAL_MARKET_REPORTS],
    history: [...INITIAL_MARKET_HISTORY],
    settings: { ...INITIAL_MARKET_SETTINGS },
  };
}

const DIMENSION_WEIGHTS: Record<keyof OpportunityScore['dimensions'], number> = {
  importDemandVolume: 0.14,
  importGrowthRate: 0.08,
  importPricesVsCosts: 0.12,
  originExportWindow: 0.12,
  competitorPresenceIntensity: 0.09,
  tariffPreferences: 0.09,
  logisticsFeasibility: 0.09,
  phytosanitaryComplianceDifficulty: 0.08,
  buyerAvailability: 0.08,
  marketStabilityCurrencyRisk: 0.05,
  strategicCompanyFit: 0.06,
};

export function calculateOpportunityAssessment(
  dimensions: OpportunityScore['dimensions'],
  minimumCompletenessForTierAPct = 80
): {
  rawWeightedScore: number;
  completenessRatio: number;
  completenessPct: number;
  adjustedAttractivenessScore: number;
  tier: OpportunityAttractivenessTier;
  guardTriggered: boolean;
} {
  const keys = Object.keys(DIMENSION_WEIGHTS) as Array<keyof OpportunityScore['dimensions']>;
  const populatedKeys = keys.filter((k) => typeof dimensions[k] === 'number' && dimensions[k] !== null);
  const completenessRatio = populatedKeys.length / keys.length;
  const completenessPct = Math.round(completenessRatio * 100);

  if (populatedKeys.length === 0) {
    return {
      rawWeightedScore: 0,
      completenessRatio: 0,
      completenessPct: 0,
      adjustedAttractivenessScore: 0,
      tier: 'blocked_incomplete',
      guardTriggered: true,
    };
  }

  let weightSum = 0;
  let weightedTotal = 0;
  for (const k of populatedKeys) {
    const w = DIMENSION_WEIGHTS[k];
    const val = Math.max(0, Math.min(100, dimensions[k] ?? 0));
    weightSum += w;
    weightedTotal += val * w;
  }

  const rawWeightedScore = Math.round(weightedTotal / weightSum);
  const guardTriggered = completenessPct < minimumCompletenessForTierAPct;
  const adjustedAttractivenessScore = Math.round(rawWeightedScore * completenessRatio);

  let tier: OpportunityAttractivenessTier = 'tier_c';
  if (guardTriggered || completenessPct < 65) {
    tier = 'blocked_incomplete';
  } else if (adjustedAttractivenessScore >= 78) {
    tier = 'tier_a';
  } else if (adjustedAttractivenessScore >= 60) {
    tier = 'tier_b';
  }

  return {
    rawWeightedScore,
    completenessRatio: Number(completenessRatio.toFixed(2)),
    completenessPct,
    adjustedAttractivenessScore,
    tier,
    guardTriggered,
  };
}

export function calculateNormalizedPriceUsdPerKg(input: {
  nativeAmount: number;
  fxRateToUsd: number;
  packageWeightKg: number;
}): number {
  if (input.packageWeightKg <= 0 || input.fxRateToUsd <= 0 || input.nativeAmount < 0) {
    return 0;
  }
  const usdTotal = input.nativeAmount * input.fxRateToUsd;
  return Number((usdTotal / input.packageWeightKg).toFixed(2));
}

export function computeEffectiveTariffRate(
  tariff: TariffSchedule,
  requireFullVerification = true
): {
  effectiveRatePct: number | null;
  rateBasis: 'preferential_verified' | 'mfn_fallback_unverified' | 'mfn_standard' | 'not_reported';
  preferentialBlockedReason: string | null;
} {
  const allThreeVerified =
    tariff.agreementVerified && tariff.hsVerified && tariff.rulesOfOriginVerified;

  if (tariff.preferentialRatePct !== null) {
    if (!requireFullVerification || allThreeVerified) {
      return {
        effectiveRatePct: tariff.preferentialRatePct,
        rateBasis: 'preferential_verified',
        preferentialBlockedReason: null,
      };
    }

    const missing: string[] = [];
    if (!tariff.agreementVerified) missing.push('Agreement status');
    if (!tariff.hsVerified) missing.push('HS schedule classification');
    if (!tariff.rulesOfOriginVerified) missing.push('Rules of Origin certificate eligibility');

    return {
      effectiveRatePct: tariff.mfnRatePct,
      rateBasis: 'mfn_fallback_unverified',
      preferentialBlockedReason: `Preferential rate (${tariff.preferentialRatePct}%) blocked until verified: ${missing.join(', ')}. Using MFN (${tariff.mfnRatePct ?? 'N/A'}%).`,
    };
  }

  if (tariff.mfnRatePct !== null) {
    return {
      effectiveRatePct: tariff.mfnRatePct,
      rateBasis: 'mfn_standard',
      preferentialBlockedReason: null,
    };
  }

  return {
    effectiveRatePct: null,
    rateBasis: 'not_reported',
    preferentialBlockedReason: null,
  };
}

export function findRegulationsDueForReview(
  regulations: ImportRegulation[],
  asOfDateIso = '2026-11-26'
): ImportRegulation[] {
  return regulations.filter(
    (r) =>
      r.isOutdatedAlert ||
      r.verificationState !== 'verified' ||
      r.reviewDueDate <= asOfDateIso
  );
}

export function generateMarketReportVersion(
  state: MarketIntelligenceState,
  input: {
    countryId: string;
    productId: string | 'multi';
    templateType: MarketReport['templateType'];
    preparedBy: string;
    researcherNotes: string;
  }
): MarketReport {
  const country = state.countries.find((c) => c.id === input.countryId) ?? state.countries[0];
  const eco = state.economyProfiles.find((e) => e.countryId === country.id);
  const agri = state.agriProfiles.find((a) => a.countryId === country.id);
  const demandList = state.productDemand.filter(
    (d) =>
      d.countryId === country.id &&
      (input.productId === 'multi' || d.productId === input.productId)
  );
  const impStats = state.importStats.filter(
    (s) =>
      s.countryId === country.id &&
      (input.productId === 'multi' || s.productId === input.productId)
  );
  const comps = state.originComparisons.filter(
    (oc) =>
      oc.targetMarketCountryId === country.id &&
      (input.productId === 'multi' || oc.productId === input.productId)
  );
  const prices = state.prices.filter(
    (p) =>
      p.countryId === country.id &&
      (input.productId === 'multi' || p.productId === input.productId)
  );
  const regs = state.regulations.filter(
    (r) =>
      r.countryId === country.id &&
      (r.productId === 'all' || input.productId === 'multi' || r.productId === input.productId)
  );
  const tariffs = state.tariffs.filter(
    (t) =>
      t.countryId === country.id &&
      (input.productId === 'multi' || t.productId === input.productId)
  );
  const routes = state.tradeRoutes.filter((r) => r.destinationCountryId === country.id);
  const opp = state.opportunities.find(
    (o) =>
      o.countryId === country.id &&
      (input.productId === 'multi' || o.productId === input.productId)
  );

  const existingVersions = state.reports.filter(
    (r) => r.countryId === country.id && r.productId === input.productId
  );
  const nextVersion = existingVersions.length > 0 ? Math.max(...existingVersions.map((r) => r.version)) + 1 : 1;
  const nowDate = new Date().toISOString().slice(0, 10);

  const reportedStatsCount = impStats.filter((s) => s.volumeMt !== null).length;

  const sections: MarketReportSection[] = [
    {
      sectionNumber: 1,
      title: '1. Executive Summary',
      arabicTitle: '١. الملخص التنفيذي',
      content: `${country.name} market research dossier prepared from ${state.settings.defaultExportOriginName} export perspective. Demand tier: ${country.importDemandLevel}; Attractiveness: ${country.attractivenessTier}.`,
      provenanceTag: 'indicative_benchmark',
    },
    {
      sectionNumber: 2,
      title: '2. Country & Macro Economy Overview',
      arabicTitle: '٢. نظرة عامة على الدولة والاقتصاد الكلي',
      content: eco
        ? `GDP $${eco.gdpUsdBillions ?? 'Not Reported'}B, GDP/capita $${eco.gdpPerCapitaUsd ?? 'Not Reported'}, population ${eco.populationMillions ?? 'Not Reported'}M, food inflation ${eco.foodInflationPct ?? 'Not Reported'}%. ${eco.fxStabilityNote}`
        : 'Macroeconomic profile not yet populated.',
      provenanceTag: eco?.provenance ?? 'third_party_estimate',
    },
    {
      sectionNumber: 3,
      title: '3. Agricultural Sector & Import Dependence',
      arabicTitle: '٣. القطاع الزراعي والاعتماد على الاستيراد',
      content: agri
        ? `Import share ${agri.agriImportSharePct ?? 'Not Reported'}%, cold chain: ${agri.coldChainReadiness}. ${agri.freshProduceSelfSufficiencyNote}`
        : 'Agricultural profile pending verification.',
      provenanceTag: agri?.provenance ?? 'third_party_estimate',
    },
    {
      sectionNumber: 4,
      title: '4. Product Demand Analysis & HS Classification',
      arabicTitle: '٤. تحليل طلب المنتجات وتصنيف HS',
      content:
        demandList.length > 0
          ? demandList
              .map(
                (d) =>
                  `${d.productName} (HS ${d.hsCode}): Official ${d.officialImportVolumeMt ?? 'Not Reported'} MT / Est. ${d.estimatedTotalDemandMt ?? 'Not Reported'} MT. ${d.notes}`
              )
              .join(' | ')
          : 'No product demand observations logged yet.',
      provenanceTag: demandList[0]?.demandProvenance ?? 'third_party_estimate',
    },
    {
      sectionNumber: 5,
      title: '5. Import & Export Trade Statistics',
      arabicTitle: '٥. إحصائيات الاستيراد والتصدير',
      content: `${reportedStatsCount} reported bilateral trade rows and ${impStats.length - reportedStatsCount} Not Reported period entries preserved without zero-padding.`,
      provenanceTag: 'official_statistic',
    },
    {
      sectionNumber: 6,
      title: '6. Competitor Origin Analysis',
      arabicTitle: '٦. تحليل الدول المنافسة والمناشئ',
      content:
        comps.length > 0
          ? comps
              .map(
                (c) =>
                  `vs. ${c.competitorCountryName}: ${c.isDirectOverlap ? 'Direct overlap' : 'Limited shoulder overlap'} (Months ${c.overlappingMonths.join(',')}). ${c.competitivenessNote}`
              )
              .join(' | ')
          : 'No competitor comparisons logged for this corridor.',
      provenanceTag: 'third_party_estimate',
    },
    {
      sectionNumber: 7,
      title: '7. Seasonal Market Calendar & Window Fit',
      arabicTitle: '٧. التقويم الموسمي وملاءمة النوافذ',
      content: opp ? `Target seasonal window: ${opp.seasonalPeakMonths}.` : 'Seasonal matrix available in Seasonal Calendar module.',
      provenanceTag: 'indicative_benchmark',
    },
    {
      sectionNumber: 8,
      title: '8. Market Price Intelligence & Margin Spread',
      arabicTitle: '٨. ذكاء أسعار الأسواق وهامش المقارنة',
      content:
        prices.length > 0
          ? prices
              .map(
                (p) =>
                  `${p.priceType} (${p.incoterm}): ${p.nativeAmount} ${p.nativeCurrency}/${p.nativeUnitLabel} = $${p.normalizedUsdPerKg}/kg USD`
              )
              .join(' | ')
          : 'No price observations recorded yet for this country.',
      provenanceTag: prices[0]?.provenance ?? 'indicative_benchmark',
    },
    {
      sectionNumber: 9,
      title: '9. Import Regulations & Phytosanitary Requirements',
      arabicTitle: '٩. لوائح الاستيراد والاشتراطات النباتية',
      content:
        regs.length > 0
          ? regs
              .map(
                (r) => `[${r.regulationKind}] ${r.title} (${r.verificationState})`
              )
              .join(' | ')
          : 'Regulatory registry empty — manual verification required.',
      provenanceTag: 'official_regulation',
    },
    {
      sectionNumber: 10,
      title: '10. Tariffs, Quotas & Rules of Origin',
      arabicTitle: '١٠. التعريفات والحصص وقواعد المنشأ',
      content:
        tariffs.length > 0
          ? tariffs
              .map((t) => {
                const eff = computeEffectiveTariffRate(t, state.settings.requireFullVerificationForPreferentialTariffs);
                return `HS ${t.hsCode}: MFN ${t.mfnRatePct ?? 'N/A'}% / Effective ${eff.effectiveRatePct ?? 'N/A'}% (${eff.rateBasis})`;
              })
              .join(' | ')
          : 'Tariff lines pending lookup.',
      provenanceTag: 'official_regulation',
    },
    {
      sectionNumber: 11,
      title: '11. Ports, Cold Chain & Trade Routes',
      arabicTitle: '١١. الموانئ وسلسلة التبريد وخطوط التجارة',
      content:
        routes.length > 0
          ? routes
              .map(
                (r) =>
                  `${r.originPortName} -> ${r.destinationPortName} (${r.transitDaysMin}-${r.transitDaysMax}d, ${r.indicativeFreightUsdPerContainerOrKg})`
              )
              .join(' | ')
          : 'No logistics routes mapped yet.',
      provenanceTag: 'indicative_benchmark',
    },
    {
      sectionNumber: 12,
      title: '12. Potential Buyer Landscape (Linked to Lead Gen)',
      arabicTitle: '١٢. خريطة المشترين المحتملين',
      content: opp
        ? `Target buyer segment: ${opp.targetBuyerSegment}. Lead Discovery integration active via Opportunity -> Lead Conversion.`
        : 'Search importers directly inside Lead Generation -> Discover Buyers.',
      provenanceTag: 'indicative_benchmark',
    },
    {
      sectionNumber: 13,
      title: '13. 11-Dimension Opportunity Scoring & Completeness',
      arabicTitle: '١٣. تقييم الفرصة عبر ١١ معياراً واكتمال البيانات',
      content: opp
        ? `Completeness ${opp.dataCompletenessPct}%, tier ${opp.attractivenessTier}. Strictly separated from Buyer Credit Risk.`
        : 'Run 11-dimension opportunity scorer in Market Opportunities.',
      provenanceTag: 'indicative_benchmark',
    },
    {
      sectionNumber: 14,
      title: '14. Key Commercial & Operational Risks',
      arabicTitle: '١٤. المخاطر التجارية والتشغيلية الرئيسية',
      content: country.regulatoryReviewAlert
        ? 'Regulatory review alert active on this market; verify phytosanitary & MRL updates before shipment.'
        : 'Monitor FX translation, cold-chain transit delays, and destination port customs hold times.',
      provenanceTag: 'third_party_estimate',
    },
    {
      sectionNumber: 15,
      title: '15. Recommended Go-to-Market Strategy',
      arabicTitle: '١٥. استراتيجية الدخول المقترحة',
      content: input.researcherNotes || country.notes,
      provenanceTag: 'indicative_benchmark',
    },
    {
      sectionNumber: 16,
      title: '16. Data Sources, Confidence & Next Actions',
      arabicTitle: '١٦. مصادر البيانات ومستوى الثقة والخطوات التالية',
      content: `Generated on ${nowDate} by ${input.preparedBy} from workspace demonstration dataset.`,
      provenanceTag: 'official_statistic',
    },
  ];

  return {
    id: `rep-${country.isoCode2.toLowerCase()}-${Date.now()}`,
    reportCode: `MR-${new Date().getFullYear()}-${country.isoCode3}-v${nextVersion}`,
    title: `${country.name} Export Market Research Report (v${nextVersion})`,
    countryId: country.id,
    productId: input.productId,
    templateType: input.templateType,
    version: nextVersion,
    approvalStatus: 'draft',
    preparedBy: input.preparedBy,
    approvedBy: null,
    createdAt: nowDate,
    updatedAt: nowDate,
    researcherNotes: input.researcherNotes,
    sections,
  };
}

export function buildMarketCsv(state: MarketIntelligenceState): string {
  const headers = [
    'Country',
    'Region',
    'Currency',
    'DemandLevel',
    'AttractivenessTier',
    'RegulatoryAlert',
    'LastUpdated',
  ];
  const rows = state.countries.map((c) =>
    [
      c.name,
      c.subRegion,
      c.currencyCode,
      c.importDemandLevel,
      c.attractivenessTier,
      String(c.regulatoryReviewAlert),
      c.lastUpdated,
    ]
      .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
      .join(',')
  );
  return [headers.join(','), ...rows].join('\n');
}

export interface BackendMarketAnalyzeResponse {
  skillId: string;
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

export async function callBackendMarketIntelligence(input: {
  skillId: string;
  originCountry: string;
  destinationCountry: string;
  productName: string;
  hsCode?: string;
  locale: 'en' | 'ar';
  contextSummary: string;
}): Promise<BackendMarketAnalyzeResponse> {
  const response = await companyFetch('/api/intelligence/market-analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      typeof payload?.message === 'string'
        ? payload.message
        : typeof payload?.error === 'string'
          ? payload.error
          : `Backend market intelligence request failed (HTTP ${response.status}).`
    );
  }
  return payload as BackendMarketAnalyzeResponse;
}
