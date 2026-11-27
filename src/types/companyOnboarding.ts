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
  extractionUsedAi: boolean;
  extractionModel: string | null;
  status: 'inquiry' | 'quoted';
  createdAt: string;
}
