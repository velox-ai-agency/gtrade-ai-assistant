export type OnboardingAnswerStatus = 'unanswered' | 'answered' | 'unknown';

export type OnboardingStepId =
  | 'companyName'
  | 'country'
  | 'businessActivity'
  | 'mainProducts'
  | 'targetMarkets'
  | 'review';

export type OnboardingFieldKey = Exclude<OnboardingStepId, 'review'>;

export type CompanyProfileStatus = 'draft' | 'confirmed';

export interface StringAnswerField {
  status: OnboardingAnswerStatus;
  value: string | null;
}

export interface ProductDraftEntry {
  id: string;
  name: string;
  description: string;
}

export interface ProductsAnswerField {
  status: OnboardingAnswerStatus;
  items: ProductDraftEntry[];
}

export interface MarketsAnswerField {
  status: OnboardingAnswerStatus;
  items: string[];
}

export interface CompanyProfileValuesSnapshot {
  companyName: StringAnswerField;
  country: StringAnswerField;
  businessActivity: StringAnswerField;
  mainProducts: ProductsAnswerField;
  targetMarkets: MarketsAnswerField;
  notes: string;
}

export interface CompanyProfileVersionSnapshot extends CompanyProfileValuesSnapshot {
  version: number;
  confirmedAt: string;
}

export interface StagedCompanyProfileEdit {
  id: string;
  baseVersion: number;
  draftValues: CompanyProfileValuesSnapshot;
  activeField: OnboardingFieldKey | null;
  startedAt: string;
  updatedAt: string;
}

export interface CompanyOnboardingProfile {
  id: string;
  status: CompanyProfileStatus;
  currentStep: OnboardingStepId;
  version: number;
  versions: CompanyProfileVersionSnapshot[];
  stagedEdit: StagedCompanyProfileEdit | null;
  companyName: StringAnswerField;
  country: StringAnswerField;
  businessActivity: StringAnswerField;
  mainProducts: ProductsAnswerField;
  targetMarkets: MarketsAnswerField;
  notes?: string;
  createdAt: string;
  updatedAt: string;
  confirmedAt: string | null;
}

export interface CompanyProfilesStoreSnapshot {
  profiles: CompanyOnboardingProfile[];
  activeProfileId: string | null;
}

export interface ExtractedInquiryFields {
  buyerName: string;
  buyerCompany: string;
  buyerCountry: string;
  product: string;
  variety: string;
  grade: string;
  size: string;
  packaging: string;
  quantityValue: number | null;
  quantityUnit: string;
  destination: string;
  incoterm: string;
  specialRequirements: string;
}

export interface ExtractInquiryResponse {
  extracted: ExtractedInquiryFields;
  modelUsed: string;
  missingFields: Array<keyof ExtractedInquiryFields>;
  operationId?: string;
  attemptId?: string;
  idempotencyKey?: string;
  isPartial?: boolean;
  partialNotice?: string;
  duplicateInHistoryOnly?: boolean;
}

export interface SellableItemRecord {
  id: string;
  product: string;
  variety: string;
  grade: string;
  size: string;
  packaging: string;
  isTestData: boolean;
  createdAt: string;
  updatedAt: string;
}

export type CostComponentKey =
  | 'productCostPerUnit'
  | 'packagingCostPerUnit'
  | 'inlandTransportFixed'
  | 'exportDocsFixed'
  | 'freightFixed'
  | 'insuranceFixed';

export type PricingMode = 'markup' | 'margin';

export interface IncotermPricingInputs {
  costCurrency: string;
  quoteCurrency: string;
  unitBasis: string;
  exchangeRate: number | null;
  pricingMode: PricingMode;
  pricingPercent: number | null;
  coveredComponents: CostComponentKey[];
  productCostPerUnit: number | null;
  packagingCostPerUnit: number | null;
  inlandTransportFixed: number | null;
  exportDocsFixed: number | null;
  freightFixed: number | null;
  insuranceFixed: number | null;
}

export interface ItemSpecMismatch {
  field: 'product' | 'variety' | 'grade' | 'size' | 'packaging';
  inquiryValue: string;
  itemValue: string;
}

export interface QuotationCalculationBreakdown {
  incoterm: string;
  quantityValue: number;
  quantityUnit: string;
  costCurrency: string;
  quoteCurrency: string;
  unitBasis: string;
  exchangeRate: number;
  pricingMode: PricingMode;
  pricingPercent: number;
  modeLabel: string;
  perUnitCostSumCostCurr: number;
  perUnitCostTotalCostCurr: number;
  fixedCostTotalCostCurr: number;
  totalCostCostCurr: number;
  perUnitCostTotalQuoteCurr: number;
  fixedCostTotalQuoteCurr: number;
  totalCostQuoteCurr: number;
  unroundedTotalPrice: number;
  authoritativeUnitPrice: number;
  displayedUnitPrice: number;
  reconciledTotalPrice: number;
  roundingAdjustment: number;
  coveredComponents: CostComponentKey[];
  componentAmounts: Partial<Record<CostComponentKey, number>>;
  computedAt: string;
}

export interface QuotationConsistencyProposal {
  field: 'draftText';
  currentValue: string;
  proposedValue: string;
  reason: string;
}

export interface QuotationConsistencyIssue {
  id: string;
  kind: 'number_mismatch' | 'unsupported_promise' | 'missing_fact';
  severity: 'warning';
  message: string;
  foundText?: string;
  expectedValue?: string;
  proposal?: QuotationConsistencyProposal;
  dismissed?: boolean;
}

export interface QuotationApprovalSnapshot {
  version: number;
  approvedAt: string;
  prototypeNotice: string;
  inquiryCode: string;
  exporterCompanyName: string;
  buyerName: string;
  buyerCompany: string;
  buyerCountry: string;
  destinationCountry: string;
  productName: string;
  variety: string;
  grade: string;
  size: string;
  packaging: string;
  quantityValue: number;
  quantityUnit: string;
  incoterm: string;
  offeredItem: SellableItemRecord;
  pricingInputs: IncotermPricingInputs;
  calculation: QuotationCalculationBreakdown;
  draftText: string;
  aiGeneratedDraft: boolean;
}

export interface QuotationVersionRecord {
  version: number;
  status: 'draft' | 'approved';
  quantityValue: number | null;
  quantityUnit: string;
  incoterm: string;
  offeredItem: SellableItemRecord | null;
  pricingInputs: IncotermPricingInputs;
  calculation: QuotationCalculationBreakdown | null;
  draftText: string;
  aiGeneratedDraft: boolean;
  consistencyIssues: QuotationConsistencyIssue[];
  snapshot: QuotationApprovalSnapshot | null;
  approvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface InquiryAuditEntry {
  id: string;
  timestampIso: string;
  source: 'created' | 'manual_edit' | 'assistant_proposal';
  field?: string;
  previousValue?: string | number | null;
  newValue?: string | number | null;
  summary: string;
  proposalId?: string;
}

export interface BuyerInquiryRecord {
  id: string;
  inquiryCode: string;
  exporterProfileId: string;
  exporterCompanyName: string;
  exporterCountry: string | null;
  exporterConfirmedAt: string;
  rawEmailText: string;
  buyerName: string;
  buyerCompany: string;
  buyerCountry: string;
  destinationCountry: string;
  productName: string;
  variety: string;
  grade: string;
  size: string;
  packaging: string;
  quantityValue: number | null;
  quantityUnit: string;
  quantityMt: number | null;
  incoterm: string;
  specialRequirements: string;
  notes: string;
  offeredItemId: string | null;
  offeredItem: SellableItemRecord | null;
  pricingInputs: IncotermPricingInputs;
  quotationCalculation: QuotationCalculationBreakdown | null;
  quotationDraftText: string;
  quotationAiGenerated: boolean;
  quotationConsistencyIssues: QuotationConsistencyIssue[];
  activeQuotationVersion: number;
  quotationVersions: QuotationVersionRecord[];
  approvedSnapshot: QuotationApprovalSnapshot | null;
  approvedAt: string | null;
  extractionUsedAi: boolean;
  extractionModel: string | null;
  status: 'inquiry' | 'draft' | 'approved' | 'quoted';
  createdAt: string;
  updatedAt: string;
  history: InquiryAuditEntry[];
}
