import { CurrencyCode } from './domain';

export type ProductStatus = 'active' | 'draft' | 'seasonal_hold' | 'archived';

export type ProductFormType = 'fresh' | 'frozen' | 'processed' | 'dried';

export type RecordProvenance =
  | 'verified_reference'
  | 'company_defined'
  | 'external_reference'
  | 'inferred_recommendation';

export type GradeSchemeStandardType =
  | 'grade_a'
  | 'grade_b'
  | 'class_i'
  | 'class_ii'
  | 'extra_class'
  | 'premium'
  | 'processing_grade'
  | 'custom';

export type SizingMeasurementMethod =
  | 'count_per_carton'
  | 'diameter_mm'
  | 'weight_per_fruit_g'
  | 'weight_per_unit_g'
  | 'size_range'
  | 'length_cm'
  | 'custom';

export type PackagingFormType =
  | 'corrugated_carton'
  | 'plastic_crate'
  | 'wooden_crate'
  | 'mesh_bag'
  | 'net_bag'
  | 'punnet_tray'
  | 'clamshell'
  | 'consumer_retail_pack'
  | 'bulk_bin';

export type CertificationScope =
  | 'product_quality_standard'
  | 'farm_supplier'
  | 'packing_house'
  | 'shipment_specific'
  | 'destination_regulatory';

export type CertificationVerificationStatus =
  | 'verified'
  | 'pending_verification'
  | 'expiring_soon'
  | 'expired'
  | 'unverified';

export type MarketRequirementClassification =
  | 'official_regulatory'
  | 'buyer_specific'
  | 'company_preference';

export interface ProductAttribute {
  id: string;
  key: string;
  label: string;
  value: string;
  unit?: string;
  applicableCategoryId?: string;
  provenance: RecordProvenance;
}

export interface ProductCategory {
  id: string;
  tenantId: string;
  erpCompanyId: string;
  code: string;
  name: string;
  nameAr: string;
  parentCategoryId: string | null;
  defaultGradingMethod: string;
  defaultSizingMethod: SizingMeasurementMethod;
  configurableAttributeKeys: string[];
  description: string;
  status: 'active' | 'inactive';
  createdAt: string;
  updatedAt: string;
}

export interface Product {
  id: string;
  tenantId: string;
  erpCompanyId: string;
  internalCode: string;
  name: string;
  commercialName: string;
  arabicName: string;
  botanicalName: string | null;
  categoryId: string;
  subcategory: string;
  description: string;
  originCountry: string;
  status: ProductStatus;
  primaryImageUrl: string | null;
  imageIds: string[];
  productType: ProductFormType;
  productFormDetail: string;
  defaultQualityClass: string;
  // Commercial Info
  salesDescription: string;
  exportMarkets: string[];
  preferredIncoterms: string[];
  commercialUnit: string;
  minimumOrderQuantity: string;
  targetCustomerSegments: string[];
  hsCode: string;
  commercialStatus: 'open_for_quotes' | 'contract_only' | 'limited_allocation' | 'inactive';
  // Agricultural & Storage Info
  growingSeason: string;
  harvestPeriod: string;
  harvestRegions: string[];
  growingConditions: string;
  typicalAvailabilityWindow: string;
  storageTemperatureRange: string;
  relativeHumidityRange: string;
  shelfLifeInfo: string;
  postHarvestHandling: string;
  // Dynamic Attributes & Provenance
  customAttributes: ProductAttribute[];
  provenanceNote: RecordProvenance;
  isDemoData: true;
  createdAt: string;
  updatedAt: string;
}

export interface ProductVariety {
  id: string;
  tenantId: string;
  erpCompanyId: string;
  productId: string;
  varietyCode: string;
  name: string;
  arabicName: string;
  alternativeNames: string[];
  scientificClassification: string | null;
  originDevelopmentInfo: string;
  harvestSeason: string;
  maturityPeriod: string;
  colorCharacteristics: string;
  commercialCharacteristics: string;
  availableSizeIds: string[];
  typicalTargetMarkets: string[];
  storageRequirements: string;
  imageUrl: string | null;
  status: 'active' | 'seasonal_hold' | 'archived';
  provenance: RecordProvenance;
  createdAt: string;
  updatedAt: string;
}

export interface GradingScheme {
  id: string;
  tenantId: string;
  erpCompanyId: string;
  name: string;
  applicableCategoryIds: string[];
  regulatoryOrCommercialRef: string;
  destinationApplicability: string[];
  effectiveFrom: string;
  effectiveTo: string | null;
  notInterchangeableNote: string;
  provenance: RecordProvenance;
  createdAt: string;
  updatedAt: string;
}

export interface ProductGrade {
  id: string;
  tenantId: string;
  schemeId: string;
  gradeCode: string;
  gradeName: string;
  standardType: GradeSchemeStandardType;
  description: string;
  visualCharacteristics: string;
  defectTolerances: string;
  sizeRequirementsNote: string;
  destinationMarkets: string[];
  status: 'active' | 'inactive';
}

export interface MeasurementUnit {
  id: string;
  code: string;
  name: string;
  dimension: 'count' | 'diameter' | 'weight' | 'length' | 'volume';
}

export interface ProductSize {
  id: string;
  tenantId: string;
  erpCompanyId: string;
  sizeCode: string;
  productId: string;
  varietyId: string | null;
  measurementMethod: SizingMeasurementMethod;
  minValue: number;
  maxValue: number;
  unitId: string;
  unitLabel: string;
  commercialDescription: string;
  applicableGradeIds: string[];
  destinationMarkets: string[];
  status: 'active' | 'inactive';
}

export interface PackagingType {
  id: string;
  code: string;
  name: string;
  formType: PackagingFormType;
  defaultMaterial: string;
}

export interface PackagingConfiguration {
  id: string;
  tenantId: string;
  erpCompanyId: string;
  packagingCode: string;
  name: string;
  productId: string;
  varietyId: string | null;
  packagingTypeId: string;
  formType: PackagingFormType;
  material: string;
  netWeightKg: number;
  grossWeightKg: number;
  dimensionsCm: string;
  packagingUnit: string;
  unitsPerCartonOrPack: number;
  cartonsPerPallet: number;
  palletType: string;
  palletsPer40HC: number;
  labelingRequirements: string;
  ventilationRequirements: string;
  brandingOptions: string[];
  imageUrl: string | null;
  applicableMarkets: string[];
  status: 'active' | 'draft' | 'archived';
  createdAt: string;
  updatedAt: string;
}

export interface ProductSpecification {
  id: string;
  tenantId: string;
  erpCompanyId: string;
  specCode: string;
  title: string;
  productId: string;
  varietyId: string | null;
  gradeId: string;
  sizeId: string;
  packagingId: string;
  destinationCountry: string;
  buyerName: string | null;
  effectiveDate: string;
  expirationDate: string | null;
  currentVersionNumber: number;
  approvalStatus: 'draft' | 'pending_review' | 'approved' | 'superseded';
  lockedAgainstSilentOverwrite: true;
  // Detailed tolerances
  appearance: string;
  color: string;
  shape: string;
  maturity: string;
  firmness: string;
  tasteCharacteristics: string;
  sizeRangeLabel: string;
  weightRangeLabel: string;
  defectTolerances: string;
  maxBruisingPct: string;
  maxDecayPct: string;
  foreignMaterialTolerance: string;
  residueRequirements: string;
  temperatureRequirements: string;
  shelfLife: string;
  packagingRequirements: string;
  labelingRequirements: string;
  attachedDocumentIds: string[];
  provenance: RecordProvenance;
  createdAt: string;
  updatedAt: string;
}

export interface SpecificationVersion {
  id: string;
  specificationId: string;
  versionNumber: number;
  changeSummary: string;
  changedBy: string;
  approvalStatus: 'draft' | 'pending_review' | 'approved' | 'superseded';
  snapshotJson: string;
  createdAt: string;
}

export interface QualityStandard {
  id: string;
  tenantId: string;
  code: string;
  name: string;
  issuingBody: string;
  scopeDescription: string;
  applicableCategoryIds: string[];
  referenceNote: string;
  provenance: RecordProvenance;
}

export interface CertificationType {
  id: string;
  code: string;
  name: string;
  issuingOrganization: string;
  scopeCategory: CertificationScope;
  description: string;
}

export interface CertificationRecord {
  id: string;
  tenantId: string;
  erpCompanyId: string;
  certificationTypeId: string;
  certificationName: string;
  issuingOrganization: string;
  scope: CertificationScope;
  applicableEntityName: string;
  certificateNumber: string;
  issueDate: string;
  expiryDate: string;
  verificationStatus: CertificationVerificationStatus;
  documentRef: string | null;
  applicableProductIds: string[];
  applicableMarkets: string[];
  provenance: RecordProvenance;
}

export interface MarketRequirement {
  id: string;
  tenantId: string;
  erpCompanyId: string;
  destinationCountry: string;
  productId: string;
  varietyId: string | null;
  gradeId: string | null;
  sizeSummary: string;
  packagingSummary: string;
  qualityStandardsRequired: string[];
  residueLimitsNote: string;
  labelingRequirements: string;
  phytosanitaryRequirements: string;
  requiredDocuments: string[];
  temperatureConditions: string;
  classification: MarketRequirementClassification;
  sourceReference: string;
  lastVerifiedDate: string | null;
  effectiveDate: string;
  versionNumber: number;
  provenance: RecordProvenance;
}

export interface ProductSeason {
  id: string;
  tenantId: string;
  erpCompanyId: string;
  productId: string;
  varietyId: string | null;
  productionRegion: string;
  harvestStartMonth: number;
  harvestEndMonth: number;
  peakMonths: number[];
  exportMonths: number[];
  availabilityType: 'estimated_seasonal' | 'historical_record' | 'forecast';
  distinctionNote: string;
  supportingEvidence: string;
  notes: string;
}

export interface ProductDocument {
  id: string;
  tenantId: string;
  productId: string;
  title: string;
  documentType: 'spec_sheet' | 'quality_manual' | 'mrl_protocol' | 'packaging_artwork' | 'phytosanitary_guide';
  versionLabel: string;
  fileName: string;
  uploadedBy: string;
  uploadedAt: string;
  provenance: RecordProvenance;
}

export interface ProductImage {
  id: string;
  productId: string;
  varietyId?: string | null;
  packagingId?: string | null;
  title: string;
  imageUrl: string;
  caption: string;
}

export interface ProductHistory {
  id: string;
  tenantId: string;
  productId: string;
  entityType: 'product' | 'variety' | 'grade' | 'size' | 'packaging' | 'specification' | 'market_requirement' | 'ai_proposal';
  entityId: string;
  action: string;
  actor: string;
  summary: string;
  timestampIso: string;
}

export interface ProductSettingsState {
  requireApprovalForSpecRelease: true;
  preventAiOverwriteApprovedSpecs: true;
  defaultCurrency: CurrencyCode;
  enableDynamicCategoryAttributes: boolean;
  expiryWarningDays: number;
  externalStandardsSyncConnected: false;
}

export interface ValidProductLineCombination {
  product: Product;
  variety: ProductVariety | null;
  grade: ProductGrade | null;
  size: ProductSize | null;
  packaging: PackagingConfiguration | null;
  specification: ProductSpecification | null;
  specSnapshotVersion: number | null;
}
