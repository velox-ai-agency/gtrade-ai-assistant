import { ProductCatalogState } from './productCatalogService';

export type HermesProductSkillId =
  | 'agricultural-product-knowledge'
  | 'produce-variety-identification'
  | 'produce-grading-standards'
  | 'produce-sizing-classification'
  | 'export-packaging-knowledge'
  | 'product-specification-analysis'
  | 'market-product-requirements'
  | 'produce-seasonality-analysis'
  | 'product-catalog-enrichment'
  | 'buyer-product-matching';

export interface HermesProductSkillDefinition {
  id: HermesProductSkillId;
  title: string;
  titleAr: string;
  erpBoundary: string;
  neverOverwritesApprovedSpecs: true;
  description: string;
}

export const HERMES_PRODUCT_SKILLS: HermesProductSkillDefinition[] = [
  {
    id: 'agricultural-product-knowledge',
    title: 'agricultural-product-knowledge',
    titleAr: 'المعرفة الزراعية وتصنيف الحاصلات',
    erpBoundary: 'POST /api/v1/products/:id/enrichment-proposal',
    neverOverwritesApprovedSpecs: true,
    description: 'Summarizes botanical traits, cold-chain sensitivity, and handling notes with clear inferred tags.',
  },
  {
    id: 'produce-variety-identification',
    title: 'produce-variety-identification',
    titleAr: 'التعرف على الأصناف والسلالات',
    erpBoundary: 'POST /api/v1/products/:id/varieties-proposal',
    neverOverwritesApprovedSpecs: true,
    description: 'Maps export cultivar synonyms and seasonal transitions per commodity.',
  },
  {
    id: 'produce-grading-standards',
    title: 'produce-grading-standards',
    titleAr: 'مقارنة أنظمة الدرجات والتدريج',
    erpBoundary: 'POST /api/v1/products/grading-comparison',
    neverOverwritesApprovedSpecs: true,
    description: 'Evaluates defect tolerances across non-interchangeable commercial/EU grading schemes.',
  },
  {
    id: 'produce-sizing-classification',
    title: 'produce-sizing-classification',
    titleAr: 'تحليل المقاسات والعيارات المرنة',
    erpBoundary: 'POST /api/v1/products/sizing-check',
    neverOverwritesApprovedSpecs: true,
    description: 'Reconciles buyer count sizes vs. mm diameter and weight brackets.',
  },
  {
    id: 'export-packaging-knowledge',
    title: 'export-packaging-knowledge',
    titleAr: 'توصيات التعبئة والبالتات والحاويات',
    erpBoundary: 'POST /api/v1/products/:id/packaging-recommendation',
    neverOverwritesApprovedSpecs: true,
    description: 'Suggests palletization & 40ft HC ventilation cartons matched to transit duration.',
  },
  {
    id: 'product-specification-analysis',
    title: 'product-specification-analysis',
    titleAr: 'فحص فجوات مواصفات التصدير',
    erpBoundary: 'POST /api/v1/specifications/gap-analysis',
    neverOverwritesApprovedSpecs: true,
    description: 'Detects missing Brix/decay/temperature tolerances and compares buyer spec sheets against catalog defaults.',
  },
  {
    id: 'market-product-requirements',
    title: 'market-product-requirements',
    titleAr: 'تحليل متطلبات أسواق التصدير',
    erpBoundary: 'POST /api/v1/market-requirements/draft',
    neverOverwritesApprovedSpecs: true,
    description: 'Flags destination rules lacking source citations or recent compliance verification dates.',
  },
  {
    id: 'produce-seasonality-analysis',
    title: 'produce-seasonality-analysis',
    titleAr: 'تحليل الموسمية ونوافذ التصدير',
    erpBoundary: 'GET /api/v1/products/seasonality-insights',
    neverOverwritesApprovedSpecs: true,
    description: 'Identifies seasonal supply overlaps and alerts sales desks ahead of harvest transitions.',
  },
  {
    id: 'product-catalog-enrichment',
    title: 'product-catalog-enrichment',
    titleAr: 'إثراء وفحص جودة بيانات الكتالوج',
    erpBoundary: 'POST /api/v1/products/data-quality-audit',
    neverOverwritesApprovedSpecs: true,
    description: 'Audits completeness across HS codes, images, varieties, and missing approved specs.',
  },
  {
    id: 'buyer-product-matching',
    title: 'buyer-product-matching',
    titleAr: 'مطابقة المنتجات والأسواق مع المشترين',
    erpBoundary: 'POST /api/v1/products/buyer-corridor-match',
    neverOverwritesApprovedSpecs: true,
    description: 'Links active seasonal export specs and packaging to target import corridors.',
  },
];

export interface ProductSkillExecutionResult {
  skillId: HermesProductSkillId;
  executedAt: string;
  isSimulatedDraft: true;
  governanceNotice: string;
  provenanceBreakdown: Array<{
    provenance: 'Verified Reference' | 'Company-Defined' | 'External Reference' | 'AI Inferred Recommendation';
    finding: string;
  }>;
}

export function runSimulatedHermesProductSkill(
  skillId: HermesProductSkillId,
  state: ProductCatalogState,
  productId: string
): ProductSkillExecutionResult {
  const product = state.products.find((p) => p.id === productId) ?? state.products[0];
  const varieties = state.varieties.filter((v) => v.productId === product.id);
  const specs = state.specifications.filter((s) => s.productId === product.id);
  const approvedSpecs = specs.filter((s) => s.approvalStatus === 'approved');
  const marketRules = state.marketRequirements.filter((m) => m.productId === product.id);
  const seasons = state.seasons.filter((s) => s.productId === product.id);

  const provenanceBreakdown: ProductSkillExecutionResult['provenanceBreakdown'] = [
    {
      provenance: 'Company-Defined',
      finding: `${product.name} (${product.internalCode}, HS ${product.hsCode}) currently defines ${varieties.length} varieties and ${approvedSpecs.length} approved specification(s).`,
    },
  ];

  if (skillId === 'product-specification-analysis' || skillId === 'product-catalog-enrichment') {
    provenanceBreakdown.push({
      provenance: 'AI Inferred Recommendation',
      finding:
        approvedSpecs.length === 0
          ? `Gap Detected: ${product.name} has zero approved Product Specifications. Draft and approve a destination spec before quoting.`
          : `All approved specifications (${approvedSpecs.map((s) => s.specCode).join(', ')}) are locked; AI draft proposals cannot overwrite them.`,
    });
  } else if (skillId === 'market-product-requirements') {
    const unverifiedRules = marketRules.filter((r) => !r.lastVerifiedDate);
    provenanceBreakdown.push({
      provenance: 'External Reference',
      finding:
        marketRules.length === 0
          ? `No destination market requirement profiles recorded for ${product.name} yet.`
          : `${marketRules.length} market rule(s) documented; ${unverifiedRules.length} lack a recent compliance verification date.`,
    });
  } else if (skillId === 'produce-seasonality-analysis') {
    provenanceBreakdown.push({
      provenance: 'Verified Reference',
      finding:
        seasons.length > 0
          ? `Seasonal windows documented (${seasons.map((s) => `${s.productionRegion}: M${s.harvestStartMonth}–M${s.harvestEndMonth}`).join(' | ')}). Distinct from warehouse stock.`
          : `No harvest calendar configured for ${product.name}.`,
    });
  } else {
    provenanceBreakdown.push({
      provenance: 'AI Inferred Recommendation',
      finding: `Suggested cross-module action via ${skillId}: match ${product.name} storage (${product.storageTemperatureRange}) with active corridor packaging configurations.`,
    });
  }

  return {
    skillId,
    executedAt: new Date().toISOString(),
    isSimulatedDraft: true,
    governanceNotice:
      'Governance Enforced: Output is a non-binding draft recommendation. Live Hermes LLM & external regulatory APIs are disconnected; approved specifications cannot be silently overwritten.',
    provenanceBreakdown,
  };
}
