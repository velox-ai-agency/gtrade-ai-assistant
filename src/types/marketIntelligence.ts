export type MarketDataProvenance =
  | 'official_statistic'
  | 'published_market_price'
  | 'third_party_estimate'
  | 'ai_generated_estimate'
  | 'actual_transaction'
  | 'indicative_benchmark'
  | 'official_regulation'
  | 'commercial_buyer_requirement';

export type VerificationState = 'verified' | 'unverified' | 'outdated_review_due';

export type ConfidenceLevel = 'high' | 'medium' | 'low' | 'unknown';

export type CountryRole = 'target_market' | 'competitor_origin' | 'origin_base' | 'dual';

export type MarketPriceType =
  | 'farm_gate'
  | 'supplier_price'
  | 'packing_house_price'
  | 'wholesale_market'
  | 'import_price'
  | 'distributor_price'
  | 'retail_price'
  | 'freight_cost'
  | 'indicative_export';

export type PortType = 'seaport' | 'airport' | 'inland_terminal' | 'border_crossing';

export type OpportunityAttractivenessTier =
  | 'tier_a'
  | 'tier_b'
  | 'tier_c'
  | 'blocked_incomplete';

// 1. Country
export interface Country {
  id: string;
  isoCode2: string;
  isoCode3: string;
  name: string;
  arabicName: string;
  continent: string;
  subRegion: string;
  currencyCode: string;
  officialLanguages: string[];
  role: CountryRole;
  monitored: boolean;
  importDemandLevel: 'high' | 'medium' | 'low' | 'not_evaluated';
  attractivenessTier: OpportunityAttractivenessTier;
  regulatoryReviewAlert: boolean;
  keyProductIds: string[];
  notes: string;
  lastUpdated: string;
}

// 2. CountryEconomyProfile
export interface CountryEconomyProfile {
  id: string;
  countryId: string;
  gdpUsdBillions: number | null;
  gdpPerCapitaUsd: number | null;
  populationMillions: number | null;
  foodInflationPct: number | null;
  fxStabilityNote: string;
  purchasingPowerNote: string;
  retailModernizationPct: number | null;
  provenance: MarketDataProvenance;
  referenceYear: string;
}

// 3. CountryAgriculturalProfile
export interface CountryAgriculturalProfile {
  id: string;
  countryId: string;
  agriImportSharePct: number | null;
  freshProduceSelfSufficiencyNote: string;
  mainDomesticProductionWindows: string;
  coldChainReadiness: 'advanced' | 'developing' | 'basic';
  keyImportChannels: string[];
  phytosanitaryAuthorityName: string;
  provenance: MarketDataProvenance;
  lastVerifiedDate: string | null;
}

// 4. HSCode
export interface HSCode {
  id: string;
  code: string;
  scheduleVersion: string; // e.g., HS 2022, EU CN 2026
  productId: string;
  productName: string;
  description: string;
  multiVarietyCaveat: string;
  configurableByOrigin: boolean;
}

// 5. ProductDemandRecord
export interface ProductDemandRecord {
  id: string;
  countryId: string;
  productId: string;
  productName: string;
  hsCodeId: string;
  hsCode: string;
  periodLabel: string;
  officialImportVolumeMt: number | null;
  estimatedTotalDemandMt: number | null;
  estimatedGrowthPct: number | null;
  preferredVarieties: string[];
  preferredSizesAndPackaging: string;
  demandProvenance: 'official_statistic' | 'third_party_estimate' | 'ai_generated_estimate';
  confidence: ConfidenceLevel;
  notes: string;
}

// 6. ImportStatistic
export interface ImportStatistic {
  id: string;
  countryId: string;
  productId: string;
  productName: string;
  hsCode: string;
  year: number;
  quarterOrMonth: string; // 'Annual' | 'Q1'..'Q4'
  partnerOriginCountryName: string;
  volumeMt: number | null; // null => Not Reported (never 0)
  valueUsd: number | null;
  derivedUnitValueUsdPerKg: number | null;
  unitValueFormulaNote: string;
  yoyVolumeChangePct: number | null;
  sourceName: string;
  provenance: 'official_statistic' | 'third_party_estimate';
}

// 7. ExportStatistic
export interface ExportStatistic {
  id: string;
  originCountryId: string;
  destinationCountryId: string;
  destinationCountryName: string;
  productId: string;
  productName: string;
  hsCode: string;
  year: number;
  periodLabel: string;
  volumeMt: number | null;
  fobValueUsd: number | null;
  derivedUnitFobUsdPerKg: number | null;
  marketSharePct: number | null;
  sourceName: string;
  provenance: 'official_statistic' | 'third_party_estimate';
}

// 8. CompetitorCountry
export interface CompetitorCountry {
  id: string;
  countryId: string;
  countryName: string;
  arabicName: string;
  flagCode: string;
  keyCompetingProducts: string[];
  activeExportMonths: number[]; // 1..12
  strengths: string;
  weaknesses: string;
  typicalPositioning: string;
  logisticsAdvantageSummary: string;
}

// 9. OriginComparison
export interface OriginComparison {
  id: string;
  targetMarketCountryId: string;
  productId: string;
  productName: string;
  baseOriginCountryName: string;
  competitorCountryId: string;
  competitorCountryName: string;
  baseOriginMonths: number[];
  competitorMonths: number[];
  overlappingMonths: number[];
  isDirectOverlap: boolean;
  priceGapUsdPerKg: number | null;
  transitDaysBaseOrigin: number | null;
  transitDaysCompetitor: number | null;
  tariffAdvantageSummary: string;
  competitivenessNote: string;
}

// 10. MarketPriceObservation
export interface MarketPriceObservation {
  id: string;
  countryId: string;
  productId: string;
  productName: string;
  variety: string;
  gradeAndSize: string;
  priceType: MarketPriceType;
  nativeAmount: number;
  nativeCurrency: string;
  nativeUnitLabel: string; // e.g., '15 kg carton', 'MT', 'kg'
  packageWeightKg: number;
  fxRateToUsd: number;
  normalizedUsdPerKg: number;
  incoterm: string; // EXW | FOB | CIF | DDP | Wholesale
  packagingMatchWarning: string | null;
  observedDate: string;
  sourceName: string;
  provenance:
    | 'actual_transaction'
    | 'published_market_price'
    | 'third_party_estimate'
    | 'ai_generated_estimate'
    | 'indicative_benchmark';
}

// 11. PriceComparison
export interface PriceComparison {
  id: string;
  countryId: string;
  productId: string;
  baseOriginExportFobUsdKg: number | null;
  estimatedFreightUsdKg: number | null;
  estimatedTariffUsdKg: number | null;
  targetWholesaleUsdKg: number | null;
  indicativeGrossSpreadUsdKg: number | null;
  incotermBasis: string;
  comparabilityWarning: string;
  isIndicativeOnly: boolean;
}

// 12. SeasonalMarketCalendar
export interface SeasonalMarketCalendar {
  id: string;
  countryId: string;
  productId: string;
  productName: string;
  baseOriginName: string;
  monthlyStates: Array<{
    month: number; // 1..12
    originHarvest: 'peak' | 'shoulder' | 'off';
    destinationDemand: 'peak' | 'moderate' | 'low';
    competitorPresence: 'heavy' | 'moderate' | 'minimal';
    dataBasis: 'historical' | 'current_reported' | 'forecast';
    windowScore: number; // 0-100
  }>;
  summaryWindowNote: string;
}

// 13. ImportRegulation
export interface ImportRegulation {
  id: string;
  countryId: string;
  productId: string | 'all';
  regulationKind: 'official_regulation' | 'commercial_buyer_requirement';
  category:
    | 'phytosanitary'
    | 'mrl_pesticide'
    | 'labeling_packaging'
    | 'certification'
    | 'customs_inspection'
    | 'documentation';
  title: string;
  arabicTitle: string;
  summary: string;
  issuingBody: string;
  sourceReferenceUrlOrDoc: string;
  effectiveDate: string;
  lastVerifiedDate: string | null;
  reviewDueDate: string;
  verificationState: VerificationState;
  isOutdatedAlert: boolean;
}

// 14. TariffSchedule
export interface TariffSchedule {
  id: string;
  countryId: string;
  originCountryName: string;
  productId: string;
  hsCode: string;
  mfnRatePct: number | null;
  preferentialRatePct: number | null;
  specificOrSeasonalDutyNote: string;
  quotaLimitMt: number | null;
  tradeAgreementId: string | null;
  agreementVerified: boolean;
  hsVerified: boolean;
  rulesOfOriginVerified: boolean;
  sourceReference: string;
  lastVerifiedDate: string | null;
}

// 15. TradeAgreement
export interface TradeAgreement {
  id: string;
  name: string;
  arabicName: string;
  signatoryOrigin: string;
  partnerRegionOrCountry: string;
  agreementType: 'bilateral_fta' | 'association_agreement' | 'regional_bloc' | 'quota_protocol';
  certificateRequired: string; // e.g., EUR.1, Arab Origin, Form A
  rulesOfOriginSummary: string;
  status: 'active' | 'under_review' | 'suspended';
  verified: boolean;
}

// 16. Port
export interface Port {
  id: string;
  countryId: string;
  name: string;
  arabicName: string;
  portType: PortType;
  unLocode: string;
  reeferPlugsCount: number | null;
  coldStorageCapacityNote: string;
  customsPhytoInspectionFacility: boolean;
  primaryProduceRole: string;
}

// 17. TradeRoute
export interface TradeRoute {
  id: string;
  originPortId: string;
  originPortName: string;
  destinationPortId: string;
  destinationPortName: string;
  destinationCountryId: string;
  mode: 'sea_reefer' | 'air_freight' | 'multimodal_land_sea';
  transitDaysMin: number;
  transitDaysMax: number;
  sailingFrequency: string;
  carrierExamples: string;
  transshipmentRequired: boolean;
  indicativeFreightUsdPerContainerOrKg: string;
  normalizedFreightUsdPerKg: number;
  freightProvenance: 'indicative_benchmark' | 'third_party_estimate' | 'actual_transaction';
  lastUpdated: string;
}

// 18. MarketOpportunity
export interface MarketOpportunity {
  id: string;
  countryId: string;
  productId: string;
  productName: string;
  title: string;
  arabicTitle: string;
  assignedAnalyst: string;
  targetBuyerSegment: string;
  seasonalPeakMonths: string;
  estimatedAnnualDemandMt: number | null;
  dataCompletenessPct: number; // 0..100
  attractivenessTier: OpportunityAttractivenessTier;
  saved: boolean;
  convertedLeadTaskId: string | null;
  analystNotes: string;
  createdAt: string;
  updatedAt: string;
}

// 19. OpportunityScore (11 dimensions, strictly separated from Buyer Credit Risk)
export interface OpportunityScore {
  id: string;
  opportunityId: string;
  dimensions: {
    importDemandVolume: number | null; // 0-100 or null if missing
    importGrowthRate: number | null;
    importPricesVsCosts: number | null;
    originExportWindow: number | null;
    competitorPresenceIntensity: number | null;
    tariffPreferences: number | null;
    logisticsFeasibility: number | null;
    phytosanitaryComplianceDifficulty: number | null;
    buyerAvailability: number | null;
    marketStabilityCurrencyRisk: number | null;
    strategicCompanyFit: number | null;
  };
  rawWeightedScore: number;
  completenessRatio: number; // 0..1
  adjustedAttractivenessScore: number; // completeness-guarded
  tier: OpportunityAttractivenessTier;
  buyerCreditRiskSeparationNote: string;
  scoringFormulaNote: string;
}

// 20. MarketResearchSource
export interface MarketResearchSource {
  id: string;
  name: string;
  category:
    | 'official_trade_stats'
    | 'wholesale_market_bulletin'
    | 'customs_tariff_portal'
    | 'phytosanitary_authority'
    | 'logistics_freight_index'
    | 'private_analyst';
  coverageRegion: string;
  updateFrequency: string;
  integrationConnected: boolean;
  reliabilityRating: 'high' | 'medium' | 'indicative';
  urlOrNote: string;
  lastSyncedAt: string | null;
}

// 21. MarketReport (16 Required Sections)
export interface MarketReportSection {
  sectionNumber: number; // 1..16
  title: string;
  arabicTitle: string;
  content: string;
  provenanceTag: MarketDataProvenance;
}

export interface MarketReport {
  id: string;
  reportCode: string;
  title: string;
  countryId: string;
  productId: string | 'multi';
  templateType: 'country_entry_dossier' | 'product_corridor_brief' | 'quarterly_season_review';
  version: number;
  approvalStatus: 'draft' | 'in_review' | 'approved' | 'archived';
  preparedBy: string;
  approvedBy: string | null;
  createdAt: string;
  updatedAt: string;
  researcherNotes: string;
  sections: MarketReportSection[]; // Must contain all 16 sections
}

// 22. MarketPriceBenchmark (summary rollups linking Pricing & Costing inputs)
export interface MarketPriceBenchmark {
  id: string;
  countryId: string;
  productId: string;
  seasonLabel: string;
  indicativeFobRangeUsdKg: string;
  targetWholesaleRangeUsdKg: string;
  estimatedMarginBandPct: string;
  benchmarkConfidence: ConfidenceLevel;
  provenance: MarketDataProvenance;
}

export interface MarketHistoryEvent {
  id: string;
  countryId: string;
  actor: string;
  eventType:
    | 'opportunity_scored'
    | 'opportunity_converted_to_lead'
    | 'regulation_verified'
    | 'price_recorded'
    | 'report_generated'
    | 'backend_llm_brief';
  summary: string;
  timestampIso: string;
}

export interface MarketSettingsState {
  defaultExportOriginCountryId: string; // Configurable beyond Egypt
  defaultExportOriginName: string;
  defaultHsScheduleVersion: string;
  priceNormalizationUnit: 'USD/kg' | 'USD/MT';
  requireFullVerificationForPreferentialTariffs: boolean;
  minimumCompletenessForTierAPct: number;
  regulationReviewCycleDays: number;
  allowAiGeneratedEstimatesInReports: boolean;
}
