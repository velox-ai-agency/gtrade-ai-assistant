import { CurrencyCode, UnitOfMeasure } from './domain';

export type BuyerCategory =
  | 'fresh_produce_importer'
  | 'fruit_veg_wholesaler'
  | 'food_distributor'
  | 'supermarket_chain'
  | 'retail_group'
  | 'food_service_supplier'
  | 'trading_company'
  | 'fresh_produce_processor'
  | 'packaging_distribution';

export type ResearchStatus =
  | 'not_started'
  | 'in_progress'
  | 'partial'
  | 'completed'
  | 'irrelevant';

export type DueDiligenceWorkflowStep =
  | 'lead_discovered'
  | 'initial_company_research'
  | 'company_identity_verification'
  | 'business_activity_verification'
  | 'trade_history_investigation'
  | 'financial_credit_screening'
  | 'legal_reputation_screening'
  | 'commercial_opportunity_assessment'
  | 'risk_assessment'
  | 'human_review'
  | 'due_diligence_approval'
  | 'lead_qualification';

export type DueDiligenceCaseStatus =
  | 'not_started'
  | 'in_progress'
  | 'paused'
  | 'additional_investigation_requested'
  | 'pending_human_review'
  | 'approved'
  | 'rejected';

export type InvestigationCategory =
  | 'company_identity'
  | 'business_activity'
  | 'import_trade_history'
  | 'financial_credit'
  | 'legal_sanctions_reputation'
  | 'commercial_opportunity'
  | 'contact_verification';

export type VerificationStatus =
  | 'verified'
  | 'unverified'
  | 'discrepancy'
  | 'red_flag'
  | 'not_applicable';

export type EvidenceSourceType =
  | 'official_government_registry'
  | 'corporate_website'
  | 'official_company_document'
  | 'customs_trade_database'
  | 'financial_report'
  | 'credit_report'
  | 'regulatory_authority'
  | 'court_legal_database'
  | 'news_publication'
  | 'professional_network'
  | 'third_party_business_database'
  | 'other';

export type ConfidenceLevel = 'high' | 'medium' | 'low' | 'unknown';

export type RiskCategory =
  | 'identity_risk'
  | 'business_legitimacy_risk'
  | 'financial_risk'
  | 'credit_risk'
  | 'legal_risk'
  | 'sanctions_risk'
  | 'reputation_risk'
  | 'commercial_risk'
  | 'operational_risk';

export type RiskLevel = 'low' | 'medium' | 'high' | 'critical' | 'unknown';

export type QualificationStatus =
  | 'new'
  | 'research_pending'
  | 'due_diligence_in_progress'
  | 'under_review'
  | 'qualified'
  | 'potential'
  | 'disqualified'
  | 'on_hold'
  | 'converted_to_crm';

export type CommercialPriorityTier =
  | 'priority_a'
  | 'priority_b'
  | 'priority_c'
  | 'restricted';

export type DataProvenance =
  | 'verified_fact'
  | 'third_party_estimate'
  | 'unverified_claim'
  | 'ai_inference';

export interface CompanyAddress {
  id: string;
  companyRecordId: string;
  addressType: 'registered' | 'warehouse' | 'cold_storage' | 'branch';
  street: string;
  city: string;
  region: string;
  country: string;
  postalCode?: string;
  verified: boolean;
}

export interface CompanyContact {
  id: string;
  tenantId: string;
  buyerCompanyId: string;
  fullName: string;
  position: string;
  department: string;
  businessEmail: string | null;
  phone: string | null;
  linkedinUrl: string | null;
  decisionAuthority: 'decision_maker' | 'influencer' | 'operational' | 'unknown';
  verificationStatus: 'unverified' | 'domain_consistent' | 'method_verified';
  verificationMethodNote: string;
  createdAt: string;
  updatedAt: string;
}

export interface BusinessActivity {
  id: string;
  buyerCompanyId: string;
  businessModel: string;
  industryClassification: string;
  productsHandled: string[];
  freshProduceCategories: string[];
  importingActivities: string;
  distributionChannels: string[];
  geographicMarketsServed: string[];
  coldChainCapabilities: string;
  warehousingLogisticsCapabilities: string;
  provenance: DataProvenance;
}

export interface TradeRecord {
  id: string;
  tenantId: string;
  buyerCompanyId: string;
  hsCode: string;
  productDescription: string;
  direction: 'import' | 'export';
  originCountry: string;
  destinationCountry: string;
  portOfEntry: string;
  periodLabel: string;
  estimatedQuantity: number;
  uom: UnitOfMeasure;
  importFrequency: string;
  seasonalPattern: string;
  knownSupplier: string | null;
  provenance: DataProvenance;
  sourceName: string;
}

export interface CompanyDocument {
  id: string;
  buyerCompanyId: string;
  category:
    | 'registration'
    | 'certification'
    | 'credit_report'
    | 'trade_record'
    | 'contract'
    | 'research_document';
  title: string;
  referenceCode: string;
  issuedDate?: string;
  verificationStatus: VerificationStatus;
  provenance: DataProvenance;
}

export interface BuyerCompany {
  id: string;
  tenantId: string;
  erpCompanyId: string;
  isDemoData: true;
  legalName: string;
  tradingName: string;
  registrationCountry: string;
  regionOrCity: string;
  registrationNumber: string | null;
  taxIdNumber: string | null;
  website: string | null;
  corporateEmail: string | null;
  phoneNumbers: string[];
  yearEstablished: number | null;
  companySize: 'small' | 'medium' | 'large' | 'enterprise';
  employeeCountRange: string | null;
  buyerType: BuyerCategory;
  targetMarkets: string[];
  importActivityLevel: 'high' | 'moderate' | 'occasional' | 'unknown';
  estimatedPurchasingPotentialUsd: number | null;
  certificationsRequired: string[];
  businessDescription: string;
  addresses: CompanyAddress[];
  businessActivity: BusinessActivity;
  contacts: CompanyContact[];
  tradeRecords: TradeRecord[];
  documents: CompanyDocument[];
  createdAt: string;
  updatedAt: string;
}

export interface LeadSource {
  id: string;
  tenantId: string;
  name: string;
  sourceType:
    | 'manual_entry'
    | 'trade_directory'
    | 'customs_feed'
    | 'exhibition'
    | 'hermes_discovery'
    | 'inbound_inquiry';
  integrationConnected: boolean;
  statusNote: string;
  leadsCount: number;
  lastSyncAt: string | null;
}

export interface Lead {
  id: string;
  tenantId: string;
  erpCompanyId: string;
  branchId: string | null;
  leadCode: string;
  buyerCompanyId: string;
  companyName: string;
  country: string;
  buyerType: BuyerCategory;
  productInterests: string[];
  productVarieties: string[];
  leadSourceId: string;
  leadSourceName: string;
  assignedSalesperson: string;
  researchStatus: ResearchStatus;
  dueDiligenceStatus: DueDiligenceCaseStatus;
  riskLevel: RiskLevel;
  commercialPriority: CommercialPriorityTier;
  qualificationStatus: QualificationStatus;
  lastContactAt: string | null;
  nextFollowUpAt: string | null;
  lastResearchAt: string | null;
  markedIrrelevant: boolean;
  convertedCustomerId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Evidence {
  id: string;
  tenantId: string;
  caseId: string;
  buyerCompanyId: string;
  findingTitle: string;
  findingDescription: string;
  category: InvestigationCategory;
  sourceName: string;
  sourceUrl: string | null;
  sourceType: EvidenceSourceType;
  publicationDate: string | null;
  dateAccessed: string;
  excerptOrRef: string;
  verificationStatus: VerificationStatus;
  confidenceLevel: ConfidenceLevel;
  riskClassification: RiskLevel;
  provenance: DataProvenance;
  analystComments: string;
  createdBy: string;
  createdAt: string;
}

export interface DueDiligenceCheck {
  id: string;
  caseId: string;
  category: InvestigationCategory;
  checkLabel: string;
  status: VerificationStatus;
  notes: string;
  provenance: DataProvenance;
  updatedAt: string;
}

export interface DueDiligenceFinding {
  id: string;
  caseId: string;
  category: InvestigationCategory;
  title: string;
  summary: string;
  isAllegationOnly: boolean;
  verificationStatus: VerificationStatus;
  riskImpact: RiskLevel;
  evidenceIds: string[];
  createdAt: string;
}

export interface RiskAssessment {
  id: string;
  caseId: string;
  categoryRisks: Record<
    RiskCategory,
    {
      level: RiskLevel;
      rationale: string;
      hasNegativeEvidence: boolean;
      missingInfoOnly: boolean;
    }
  >;
  overallRiskLevel: RiskLevel;
  overallRationale: string;
  requiresAuthorizedHumanReview: boolean;
  sanctionsEscalationRequired: boolean;
  overriddenByUser: string | null;
  overrideJustification: string | null;
  updatedAt: string;
}

export interface QualificationAssessment {
  id: string;
  leadId: string;
  caseId: string;
  productFitScore: number;
  marketFitScore: number;
  importActivityEvidence: string;
  purchasingPotentialNotes: string;
  credibilityAssessment: string;
  contactAccessibility: string;
  paymentReliabilityEvidence: string;
  recommendedTier: CommercialPriorityTier;
  qualificationStatus: QualificationStatus;
  blockedByRiskEscalation: boolean;
  rationale: string;
  assessedBy: string;
  assessedAt: string;
}

export interface ReviewerDecision {
  id: string;
  caseId: string;
  reviewerName: string;
  reviewerRole: string;
  decision: 'approved' | 'rejected' | 'request_more_info';
  comments: string;
  decidedAt: string;
}

export interface ReportVersion {
  id: string;
  caseId: string;
  versionNumber: number;
  generatedBy: string;
  generatedAt: string;
  executiveSummary: string;
  aiRecommendation: string;
  humanDecisionSummary: string;
  outstandingInformation: string[];
  snapshotJson: string;
}

export interface DueDiligenceCase {
  id: string;
  tenantId: string;
  erpCompanyId: string;
  caseNumber: string;
  leadId: string;
  buyerCompanyId: string;
  workflowStep: DueDiligenceWorkflowStep;
  status: DueDiligenceCaseStatus;
  assignedAnalyst: string;
  partialInvestigationReason: string | null;
  checks: DueDiligenceCheck[];
  findings: DueDiligenceFinding[];
  evidence: Evidence[];
  riskAssessment: RiskAssessment;
  qualificationAssessment: QualificationAssessment | null;
  reviewerDecisions: ReviewerDecision[];
  reportVersions: ReportVersion[];
  createdAt: string;
  updatedAt: string;
}

export interface ResearchActivity {
  id: string;
  tenantId: string;
  erpCompanyId: string;
  leadId?: string;
  caseId?: string;
  buyerCompanyId?: string;
  actor: string;
  actorKind: 'analyst' | 'salesperson' | 'hermes_skill' | 'reviewer';
  activityType: string;
  summary: string;
  timestampIso: string;
}

export interface FollowUp {
  id: string;
  tenantId: string;
  erpCompanyId: string;
  leadId: string;
  buyerCompanyId: string;
  companyName: string;
  channel: 'email_draft' | 'phone_note' | 'meeting_followup';
  subject: string;
  draftBody: string;
  templateName: string;
  assignedSalesperson: string;
  status: 'draft_pending_approval' | 'approved_ready_to_send' | 'logged_attempt' | 'replied';
  requiresExplicitApproval: true;
  externalSendEnabled: false;
  contactAttemptCount: number;
  nextActionDate: string;
  lastResponseSummary: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProductCatalogEntry {
  id: string;
  name: string;
  varieties: string[];
  hsPrefix: string;
  active: boolean;
}

export interface DuplicateMatchingRuleConfig {
  matchLegalName: boolean;
  matchRegistrationNumber: boolean;
  matchWebsiteDomain: boolean;
  requireSameCountryForNameMatch: boolean;
}

export interface ResearchSettingsState {
  productCatalog: ProductCatalogEntry[];
  duplicateRules: DuplicateMatchingRuleConfig;
  defaultCurrency: CurrencyCode;
  requireHumanReviewForHighRisk: boolean;
  autoSendOutreachDisabled: true;
  externalConnectors: {
    corporateRegistryApi: boolean;
    customsTradeDb: boolean;
    sanctionsWatchlistApi: boolean;
    emailVerificationApi: boolean;
    liveHermesAgent: boolean;
  };
}

export interface DiscoverySearchFilters {
  query: string;
  country: string;
  regionOrCity: string;
  product: string;
  variety: string;
  buyerType: BuyerCategory | 'all';
  targetMarket: string;
  companySize: 'all' | 'small' | 'medium' | 'large' | 'enterprise';
  importActivity: 'all' | 'high' | 'moderate' | 'occasional' | 'unknown';
  minPurchasingPotentialUsd: string;
  certification: string;
}

export interface SavedLeadFilter {
  id: string;
  name: string;
  search: string;
  country: string;
  qualificationStatus: QualificationStatus | 'all';
  riskLevel: RiskLevel | 'all';
}

export interface DuplicateCandidatePair {
  primaryLead: Lead;
  duplicateLead: Lead;
  matchedFields: string[];
}
