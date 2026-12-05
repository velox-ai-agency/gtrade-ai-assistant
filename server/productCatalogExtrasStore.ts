import crypto from 'node:crypto';
import {
  getActiveServerCompanyId,
  readScopedStoreFile,
  writeScopedStoreFile,
} from './companyScope';
import {
  INITIAL_PRODUCT_CATEGORIES,
  INITIAL_PRODUCTS,
} from '../src/data/sampleProductData';
import { Product, ProductFormType } from '../src/types/productCatalog';

const STORE_FILE = 'catalog-custom-products.json';

const VALID_CATEGORY_IDS = new Set(INITIAL_PRODUCT_CATEGORIES.map((c) => c.id));
const VALID_FORMS = new Set<ProductFormType>([
  'fresh',
  'frozen',
  'processed',
  'dried',
]);

function inferCategoryId(rawCategory: unknown, name: string): string {
  const catStr = typeof rawCategory === 'string' ? rawCategory.trim() : '';
  if (VALID_CATEGORY_IDS.has(catStr)) return catStr;
  const lower = `${catStr} ${name}`.toLowerCase();
  if (/garlic|onion|shallot|leek|allium/.test(lower)) return 'cat-alliums';
  if (/orange|lemon|lime|mandarin|grapefruit|citrus/.test(lower))
    return 'cat-citrus';
  if (/grape|strawberry|berry|blueberry/.test(lower))
    return 'cat-grapes-berries';
  if (/mango|pomegranate|date|guava|tropical/.test(lower))
    return 'cat-tropical';
  if (/potato|sweet potato|carrot|beet|root/.test(lower)) return 'cat-roots';
  return 'cat-alliums';
}

export async function readCustomProducts(): Promise<Product[]> {
  try {
    const raw = await readScopedStoreFile(STORE_FILE);
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as Product[]) : [];
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      return [];
    }
    throw err;
  }
}

async function writeCustomProducts(items: Product[]): Promise<void> {
  await writeScopedStoreFile(STORE_FILE, JSON.stringify(items, null, 2));
}

export async function listAllCatalogSummary(): Promise<{
  categories: Array<{ id: string; name: string; nameAr: string }>;
  existingProductNames: string[];
}> {
  const activeCompanyId = getActiveServerCompanyId();
  const custom = await readCustomProducts();
  const names = Array.from(
    new Set([
      ...INITIAL_PRODUCTS.filter((p) => p.erpCompanyId === activeCompanyId).map(
        (p) => p.name
      ),
      ...custom.map((p) => p.name),
    ])
  );
  return {
    categories: INITIAL_PRODUCT_CATEGORIES.map((c) => ({
      id: c.id,
      name: c.name,
      nameAr: c.nameAr,
    })),
    existingProductNames: names,
  };
}

export async function createCustomProduct(
  payload: Record<string, unknown>
): Promise<Product> {
  const activeErpCompanyId = getActiveServerCompanyId();
  const rawName = typeof payload.name === 'string' ? payload.name.trim() : '';
  if (!rawName) {
    const err = new Error('Product name is required to add a catalog item.');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 400;
    (err as Error & { code?: string }).code = 'VALIDATION_ERROR';
    throw err;
  }

  const existingCustom = await readCustomProducts();
  const scopedInitialProducts = INITIAL_PRODUCTS.filter(
    (p) => p.erpCompanyId === activeErpCompanyId
  );
  const allProducts = [...scopedInitialProducts, ...existingCustom];
  if (
    allProducts.some(
      (p) => p.name.trim().toLowerCase() === rawName.toLowerCase()
    )
  ) {
    const err = new Error(
      `Product "${rawName}" already exists in the Product Master Catalog.`
    );
    (err as Error & { statusCode?: number; code?: string }).statusCode = 409;
    (err as Error & { code?: string }).code = 'PRODUCT_ALREADY_EXISTS';
    throw err;
  }

  const today = new Date().toISOString().slice(0, 10);
  const nextSeq = allProducts.length + 1;
  const internalCode = `PRD-${String(nextSeq).padStart(3, '0')}`;
  const categoryId = inferCategoryId(payload.categoryId, rawName);
  const rawType =
    typeof payload.productType === 'string'
      ? (payload.productType.trim().toLowerCase() as ProductFormType)
      : 'fresh';
  const productType: ProductFormType = VALID_FORMS.has(rawType)
    ? rawType
    : 'fresh';

  const toStringArr = (val: unknown, fallback: string[]): string[] =>
    Array.isArray(val)
      ? val.map((x) => String(x).trim()).filter(Boolean)
      : typeof val === 'string' && val.trim()
        ? val
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : fallback;

  const newProduct: Product = {
    id: `prod-${crypto.randomUUID().slice(0, 8)}`,
    tenantId: 'ten-001',
    erpCompanyId: activeErpCompanyId,
    internalCode,
    name: rawName,
    commercialName:
      (typeof payload.commercialName === 'string' &&
        payload.commercialName.trim()) ||
      `Egyptian Export ${rawName}`,
    arabicName:
      (typeof payload.arabicName === 'string' && payload.arabicName.trim()) ||
      rawName,
    botanicalName:
      typeof payload.botanicalName === 'string' && payload.botanicalName.trim()
        ? payload.botanicalName.trim()
        : null,
    categoryId,
    subcategory:
      (typeof payload.subcategory === 'string' && payload.subcategory.trim()) ||
      'Export Line',
    description:
      (typeof payload.description === 'string' && payload.description.trim()) ||
      `${rawName} added via AI Assistant proposal and confirmed by user.`,
    originCountry:
      (typeof payload.originCountry === 'string' &&
        payload.originCountry.trim()) ||
      'Egypt',
    status: 'active',
    primaryImageUrl: null,
    imageIds: [],
    productType,
    productFormDetail: `Export ${productType} produce`,
    defaultQualityClass: 'Class I',
    salesDescription:
      (typeof payload.salesDescription === 'string' &&
        payload.salesDescription.trim()) ||
      `Graded and export-packed ${rawName} prepared to destination MRL and phytosanitary rules.`,
    exportMarkets: toStringArr(payload.exportMarkets, [
      'European Union',
      'United Kingdom',
    ]),
    preferredIncoterms: ['FOB', 'CIF'],
    commercialUnit:
      (typeof payload.commercialUnit === 'string' &&
        payload.commercialUnit.trim()) ||
      '10kg Carton / Mesh Bag',
    minimumOrderQuantity:
      (typeof payload.minimumOrderQuantity === 'string' &&
        payload.minimumOrderQuantity.trim()) ||
      '1 x 40ft Reefer Container',
    targetCustomerSegments: ['Wholesale Importers', 'Retail Packers'],
    hsCode:
      typeof payload.hsCode === 'string' && payload.hsCode.trim()
        ? payload.hsCode.trim()
        : '070320',
    commercialStatus: 'open_for_quotes',
    growingSeason:
      (typeof payload.growingSeason === 'string' &&
        payload.growingSeason.trim()) ||
      'Seasonal Window',
    harvestPeriod:
      (typeof payload.harvestPeriod === 'string' &&
        payload.harvestPeriod.trim()) ||
      'Spring / Early Summer',
    harvestRegions: toStringArr(payload.harvestRegions, ['Minya', 'Beni Suef', 'Nubaria']),
    growingConditions: 'Nile Delta & Desert Reclaimed Irrigated Estates',
    typicalAvailabilityWindow: 'Seasonal Export Window',
    storageTemperatureRange:
      (typeof payload.storageTemperatureRange === 'string' &&
        payload.storageTemperatureRange.trim()) ||
      '0°C to +2°C',
    relativeHumidityRange:
      (typeof payload.relativeHumidityRange === 'string' &&
        payload.relativeHumidityRange.trim()) ||
      '65% – 75%',
    shelfLifeInfo:
      (typeof payload.shelfLifeInfo === 'string' &&
        payload.shelfLifeInfo.trim()) ||
      '60 – 120 days in controlled cold storage',
    postHarvestHandling: 'Sorting, curing, sizing, and ventilated export packing',
    customAttributes: [],
    provenanceNote: 'company_defined',
    isDemoData: true,
    createdAt: today,
    updatedAt: today,
  };

  const nextList = [newProduct, ...existingCustom];
  await writeCustomProducts(nextList);
  return newProduct;
}
