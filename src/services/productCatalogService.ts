import {
  INITIAL_CERT_RECORDS,
  INITIAL_CERT_TYPES,
  INITIAL_GRADES,
  INITIAL_GRADING_SCHEMES,
  INITIAL_MARKET_REQUIREMENTS,
  INITIAL_MEASUREMENT_UNITS,
  INITIAL_PACKAGING_CONFIGS,
  INITIAL_PACKAGING_TYPES,
  INITIAL_PRODUCT_CATEGORIES,
  INITIAL_PRODUCT_DOCS,
  INITIAL_PRODUCT_HISTORY,
  INITIAL_PRODUCT_IMAGES,
  INITIAL_PRODUCT_SETTINGS,
  INITIAL_PRODUCTS,
  INITIAL_QUALITY_STANDARDS,
  INITIAL_SEASONS,
  INITIAL_SIZES,
  INITIAL_SPEC_VERSIONS,
  INITIAL_SPECIFICATIONS,
  INITIAL_VARIETIES,
} from '../data/sampleProductData';
import { ProductCatalogEntry } from '../types/leadIntelligence';
import {
  CertificationRecord,
  CertificationType,
  GradingScheme,
  MarketRequirement,
  MeasurementUnit,
  PackagingConfiguration,
  PackagingType,
  Product,
  ProductCategory,
  ProductDocument,
  ProductGrade,
  ProductHistory,
  ProductImage,
  ProductSeason,
  ProductSettingsState,
  ProductSize,
  ProductSpecification,
  ProductVariety,
  QualityStandard,
  SpecificationVersion,
  ValidProductLineCombination,
} from '../types/productCatalog';

export interface ProductCatalogState {
  categories: ProductCategory[];
  products: Product[];
  varieties: ProductVariety[];
  gradingSchemes: GradingScheme[];
  grades: ProductGrade[];
  measurementUnits: MeasurementUnit[];
  sizes: ProductSize[];
  packagingTypes: PackagingType[];
  packagingConfigs: PackagingConfiguration[];
  specifications: ProductSpecification[];
  specificationVersions: SpecificationVersion[];
  qualityStandards: QualityStandard[];
  certificationTypes: CertificationType[];
  certificationRecords: CertificationRecord[];
  marketRequirements: MarketRequirement[];
  seasons: ProductSeason[];
  documents: ProductDocument[];
  images: ProductImage[];
  history: ProductHistory[];
  settings: ProductSettingsState;
}

export function createInitialProductCatalogState(
  companyId = 'cmp-delta-horizon'
): ProductCatalogState {
  const scopedProducts = INITIAL_PRODUCTS.filter(
    (p) => p.erpCompanyId === companyId
  );
  const scopedProductIds = new Set(scopedProducts.map((p) => p.id));
  const scopedVarieties = INITIAL_VARIETIES.filter(
    (v) => v.erpCompanyId === companyId
  );
  const scopedSpecs = INITIAL_SPECIFICATIONS.filter(
    (s) => s.erpCompanyId === companyId
  );
  const scopedSpecIds = new Set(scopedSpecs.map((s) => s.id));
  const scopedPackagingConfigs = INITIAL_PACKAGING_CONFIGS.filter(
    (pk) => pk.erpCompanyId === companyId
  );
  const scopedCertRecords = INITIAL_CERT_RECORDS.filter(
    (c) => c.erpCompanyId === companyId
  );
  const scopedMarketRequirements = INITIAL_MARKET_REQUIREMENTS.filter(
    (mr) => mr.erpCompanyId === companyId
  );
  const scopedSeasons = INITIAL_SEASONS.filter(
    (s) => scopedProductIds.has(s.productId)
  );
  const scopedDocs = INITIAL_PRODUCT_DOCS.filter(
    (d) => !d.productId || scopedProductIds.has(d.productId)
  );
  const scopedImages = INITIAL_PRODUCT_IMAGES.filter(
    (img) => scopedProductIds.has(img.productId)
  );
  const scopedHistory = INITIAL_PRODUCT_HISTORY.filter(
    (h) => !h.productId || scopedProductIds.has(h.productId)
  );

  return {
    categories: INITIAL_PRODUCT_CATEGORIES,
    products: scopedProducts,
    varieties: scopedVarieties,
    gradingSchemes: INITIAL_GRADING_SCHEMES,
    grades: INITIAL_GRADES,
    measurementUnits: INITIAL_MEASUREMENT_UNITS,
    sizes: INITIAL_SIZES,
    packagingTypes: INITIAL_PACKAGING_TYPES,
    packagingConfigs: scopedPackagingConfigs,
    specifications: scopedSpecs,
    specificationVersions: INITIAL_SPEC_VERSIONS.filter((sv) =>
      scopedSpecIds.has(sv.specificationId)
    ),
    qualityStandards: INITIAL_QUALITY_STANDARDS,
    certificationTypes: INITIAL_CERT_TYPES,
    certificationRecords: scopedCertRecords,
    marketRequirements: scopedMarketRequirements,
    seasons: scopedSeasons,
    documents: scopedDocs,
    images: scopedImages,
    history: scopedHistory,
    settings: INITIAL_PRODUCT_SETTINGS,
  };
}

/**
 * Single Source of Truth Adapter:
 * Feeds Lead Generation Discover Buyers & Buyer Product Fit skills directly from active Product Catalog.
 */
export function getCatalogEntriesForLeadIntelligence(
  state: ProductCatalogState
): ProductCatalogEntry[] {
  return state.products
    .filter((p) => p.status !== 'archived')
    .map((p) => ({
      id: p.id,
      name: p.name,
      varieties: state.varieties
        .filter((v) => v.productId === p.id && v.status !== 'archived')
        .map((v) => v.name),
      hsPrefix: p.hsCode,
      active: p.status === 'active' || p.status === 'draft',
    }));
}

/**
 * Cross-module combination resolver for Sales Quotations, Orders, Procurement, QC & Packing House.
 * Ensures users pick valid hierarchy links and preserves frozen specification version snapshots.
 */
export function resolveValidProductConfigurations(
  state: ProductCatalogState,
  productId: string
): {
  product: Product | undefined;
  varieties: ProductVariety[];
  grades: ProductGrade[];
  sizes: ProductSize[];
  packaging: PackagingConfiguration[];
  specifications: ProductSpecification[];
} {
  const product = state.products.find((p) => p.id === productId);
  if (!product) {
    return {
      product: undefined,
      varieties: [],
      grades: [],
      sizes: [],
      packaging: [],
      specifications: [],
    };
  }

  const varieties = state.varieties.filter((v) => v.productId === productId);
  const matchingSchemes = state.gradingSchemes
    .filter((s) => s.applicableCategoryIds.includes(product.categoryId))
    .map((s) => s.id);
  const grades = state.grades.filter((g) => matchingSchemes.includes(g.schemeId));
  const sizes = state.sizes.filter((sz) => sz.productId === productId);
  const packaging = state.packagingConfigs.filter((pk) => pk.productId === productId);
  const specifications = state.specifications.filter((sp) => sp.productId === productId);

  return { product, varieties, grades, sizes, packaging, specifications };
}

export function buildQuotationLineSnapshot(
  state: ProductCatalogState,
  selection: {
    productId: string;
    varietyId?: string | null;
    gradeId?: string | null;
    sizeId?: string | null;
    packagingId?: string | null;
    specificationId?: string | null;
  }
): ValidProductLineCombination | null {
  const product = state.products.find((p) => p.id === selection.productId);
  if (!product) return null;
  const spec = selection.specificationId
    ? state.specifications.find((s) => s.id === selection.specificationId) ?? null
    : null;
  return {
    product,
    variety: selection.varietyId
      ? state.varieties.find((v) => v.id === selection.varietyId) ?? null
      : null,
    grade: selection.gradeId
      ? state.grades.find((g) => g.id === selection.gradeId) ?? null
      : null,
    size: selection.sizeId
      ? state.sizes.find((s) => s.id === selection.sizeId) ?? null
      : null,
    packaging: selection.packagingId
      ? state.packagingConfigs.find((pk) => pk.id === selection.packagingId) ?? null
      : null,
    specification: spec ? { ...spec } : null, // frozen snapshot copy preserves historical quotation values
    specSnapshotVersion: spec ? spec.currentVersionNumber : null,
  };
}

export function findIncompleteSpecificationProducts(
  state: ProductCatalogState
): Product[] {
  return state.products.filter((prod) => {
    if (prod.status === 'archived') return false;
    const approvedSpecs = state.specifications.filter(
      (s) => s.productId === prod.id && s.approvalStatus === 'approved'
    );
    return approvedSpecs.length === 0;
  });
}

export function cloneSpecificationToNewVersion(
  state: ProductCatalogState,
  specId: string,
  actor = 'Salma Hegazy',
  changeSummary = 'Cloned to new draft version for review.'
): { nextState: ProductCatalogState; newSpecId: string } {
  const source = state.specifications.find((s) => s.id === specId);
  if (!source) return { nextState: state, newSpecId: specId };

  const nowIso = new Date().toISOString();
  const nextVersionNumber = source.currentVersionNumber + 1;

  // Never silently overwrite approved specification — clone to draft or bump draft version cleanly
  if (source.approvalStatus === 'approved') {
    const newId = `spec-${Date.now()}`;
    const clonedSpec: ProductSpecification = {
      ...source,
      id: newId,
      specCode: `${source.specCode}-V${nextVersionNumber}`,
      title: `${source.title} (v${nextVersionNumber} Draft)`,
      currentVersionNumber: nextVersionNumber,
      approvalStatus: 'draft',
      createdAt: nowIso.slice(0, 10),
      updatedAt: nowIso.slice(0, 10),
    };
    const versionEntry: SpecificationVersion = {
      id: `sver-${Date.now()}`,
      specificationId: newId,
      versionNumber: nextVersionNumber,
      changeSummary,
      changedBy: actor,
      approvalStatus: 'draft',
      snapshotJson: JSON.stringify({
        copiedFrom: source.specCode,
        sizeId: source.sizeId,
        gradeId: source.gradeId,
      }),
      createdAt: nowIso,
    };
    const hist: ProductHistory = {
      id: `phist-${Date.now()}`,
      tenantId: source.tenantId,
      productId: source.productId,
      entityType: 'specification',
      entityId: newId,
      action: 'SPECIFICATION_CLONED_AS_DRAFT',
      actor,
      summary: `Cloned approved spec ${source.specCode} into protected draft ${clonedSpec.specCode}.`,
      timestampIso: nowIso,
    };
    return {
      newSpecId: newId,
      nextState: {
        ...state,
        specifications: [clonedSpec, ...state.specifications],
        specificationVersions: [versionEntry, ...state.specificationVersions],
        history: [hist, ...state.history],
      },
    };
  }

  // If currently draft, increment version safely
  const updated: ProductSpecification = {
    ...source,
    currentVersionNumber: nextVersionNumber,
    updatedAt: nowIso.slice(0, 10),
  };
  const versionEntry: SpecificationVersion = {
    id: `sver-${Date.now()}`,
    specificationId: source.id,
    versionNumber: nextVersionNumber,
    changeSummary,
    changedBy: actor,
    approvalStatus: 'draft',
    snapshotJson: JSON.stringify({ sizeId: source.sizeId, gradeId: source.gradeId }),
    createdAt: nowIso,
  };
  return {
    newSpecId: source.id,
    nextState: {
      ...state,
      specifications: state.specifications.map((s) => (s.id === specId ? updated : s)),
      specificationVersions: [versionEntry, ...state.specificationVersions],
    },
  };
}

export function approveSpecification(
  state: ProductCatalogState,
  specId: string,
  actor = 'Mostafa Mansour'
): ProductCatalogState {
  const target = state.specifications.find((s) => s.id === specId);
  if (!target) return state;
  const nowIso = new Date().toISOString();

  return {
    ...state,
    specifications: state.specifications.map((s) =>
      s.id === specId
        ? { ...s, approvalStatus: 'approved', updatedAt: nowIso.slice(0, 10) }
        : s
    ),
    specificationVersions: [
      {
        id: `sver-app-${Date.now()}`,
        specificationId: specId,
        versionNumber: target.currentVersionNumber,
        changeSummary: 'Approved and locked against silent AI or unreviewed overwrites.',
        changedBy: actor,
        approvalStatus: 'approved',
        snapshotJson: JSON.stringify({ specCode: target.specCode, version: target.currentVersionNumber }),
        createdAt: nowIso,
      },
      ...state.specificationVersions,
    ],
    history: [
      {
        id: `phist-${Date.now()}`,
        tenantId: target.tenantId,
        productId: target.productId,
        entityType: 'specification',
        entityId: specId,
        action: 'SPECIFICATION_APPROVED',
        actor,
        summary: `Approved specification ${target.specCode} v${target.currentVersionNumber}.`,
        timestampIso: nowIso,
      },
      ...state.history,
    ],
  };
}

export function buildProductsCsv(state: ProductCatalogState): string {
  const catMap = new Map(state.categories.map((c) => [c.id, c.name]));
  const escape = (v: string | number | null | undefined) => {
    const s = String(v ?? '');
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const headers = [
    'Code',
    'Product Name',
    'Arabic Name',
    'Botanical Name',
    'Category',
    'HS Code',
    'Varieties',
    'Origin',
    'Export Markets',
    'Status',
  ];
  const rows = state.products.map((p) => {
    const vars = state.varieties
      .filter((v) => v.productId === p.id)
      .map((v) => v.name)
      .join('; ');
    return [
      p.internalCode,
      p.name,
      p.arabicName,
      p.botanicalName ?? '',
      catMap.get(p.categoryId) ?? p.categoryId,
      p.hsCode,
      vars,
      p.originCountry,
      p.exportMarkets.join('; '),
      p.status,
    ]
      .map(escape)
      .join(',');
  });
  return [headers.map(escape).join(','), ...rows].join('\n');
}
