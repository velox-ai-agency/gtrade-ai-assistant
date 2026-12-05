import {
  Download,
  ExternalLink,
  LayoutGrid,
  List,
  Plus,
  Search,
  X,
} from 'lucide-react';
import * as React from 'react';
import { useMemo, useState } from 'react';
import { EmptyState } from '../ui/states';
import { getTranslations } from '../../i18n';
import { getActiveCompanyId } from '../../services/companyContext';
import { formatDateLabel } from '../../lib/utils';
import {
  buildProductsCsv,
  ProductCatalogState,
} from '../../services/productCatalogService';
import { Locale } from '../../types/domain';
import { ModuleId } from '../../types/navigation';
import { Product, ProductFormType, ProductStatus } from '../../types/productCatalog';
import {
  ProductModuleShell,
  ProductStatusLabel,
  ProductThumbnail,
} from './ProductModuleShell';

interface ProductMasterCatalogPageProps {
  locale: Locale;
  state: ProductCatalogState;
  onNavigate: (id: ModuleId) => void;
  onOpenProductDetail: (productId: string) => void;
  onSaveProduct: (product: Product, isNew: boolean) => void;
}

const SAMPLE_IMAGE_CHOICES = [
  {
    label: 'Valencia Oranges Export Crate',
    url: '/src/assets/images/valencia_oranges_crate_1795716164295.jpg',
  },
  {
    label: 'Crimson Seedless Table Grapes',
    url: '/src/assets/images/crimson_seedless_grapes_1795716164955.jpg',
  },
  {
    label: 'Keitt Mangoes & Wonderful Pomegranates',
    url: '/src/assets/images/keitt_mangoes_pomegranates_1795716165737.jpg',
  },
  {
    label: 'Ventilated Export Corrugated Carton',
    url: '/src/assets/images/ventilated_export_carton_1795716166285.jpg',
  },
];

function createEmptyProductDraft(defaultCatId: string): Product {
  const now = new Date().toISOString().slice(0, 10);
  return {
    id: `prod-${Date.now()}`,
    tenantId: 'ten-001',
    erpCompanyId: getActiveCompanyId(),
    internalCode: '',
    name: '',
    commercialName: '',
    arabicName: '',
    botanicalName: '',
    categoryId: defaultCatId,
    subcategory: '',
    description: '',
    originCountry: 'Egypt',
    status: 'draft',
    primaryImageUrl: SAMPLE_IMAGE_CHOICES[0].url,
    imageIds: [],
    productType: 'fresh',
    productFormDetail: 'Fresh Whole',
    defaultQualityClass: 'Class I',
    salesDescription: '',
    exportMarkets: ['United Kingdom', 'European Union', 'UAE'],
    preferredIncoterms: ['FOB', 'CIF'],
    commercialUnit: 'MT / Carton',
    minimumOrderQuantity: '1 x 40ft Reefer HC',
    targetCustomerSegments: ['Fresh Produce Importers', 'Supermarket Chains'],
    hsCode: '',
    commercialStatus: 'open_for_quotes',
    growingSeason: '',
    harvestPeriod: '',
    harvestRegions: ['Nile Delta', 'Nubaria'],
    growingConditions: '',
    typicalAvailabilityWindow: '',
    storageTemperatureRange: '+2°C to +4°C',
    relativeHumidityRange: '85% - 92%',
    shelfLifeInfo: '21 - 45 days depending on corridor',
    postHarvestHandling: '',
    customAttributes: [],
    provenanceNote: 'company_defined',
    isDemoData: true,
    createdAt: now,
    updatedAt: now,
  };
}

export function ProductMasterCatalogPage({
  locale,
  state,
  onNavigate,
  onOpenProductDetail,
  onSaveProduct,
}: ProductMasterCatalogPageProps) {
  const t = getTranslations(locale);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [formFilter, setFormFilter] = useState<string>('all');
  const [marketFilter, setMarketFilter] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');

  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [formStep, setFormStep] = useState<1 | 2 | 3 | 4>(1);
  const [marketsText, setMarketsText] = useState('');
  const [regionsText, setRegionsText] = useState('');

  const categoryMap = useMemo(
    () => new Map(state.categories.map((c) => [c.id, c])),
    [state.categories]
  );

  const allMarkets = useMemo(() => {
    const set = new Set<string>();
    state.products.forEach((p) => p.exportMarkets.forEach((m) => set.add(m)));
    return Array.from(set).sort();
  }, [state.products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.products.filter((p) => {
      if (categoryFilter !== 'all' && p.categoryId !== categoryFilter) return false;
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (formFilter !== 'all' && p.productType !== formFilter) return false;
      if (marketFilter !== 'all' && !p.exportMarkets.includes(marketFilter)) return false;
      if (q) {
        const hay = `${p.internalCode} ${p.name} ${p.commercialName} ${p.arabicName} ${p.hsCode} ${p.botanicalName ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [state.products, search, categoryFilter, statusFilter, formFilter, marketFilter]);

  const handleOpenCreate = () => {
    const draft = createEmptyProductDraft(state.categories[0]?.id ?? 'cat-citrus');
    setEditingProduct(draft);
    setMarketsText(draft.exportMarkets.join(', '));
    setRegionsText(draft.harvestRegions.join(', '));
    setIsCreating(true);
    setFormStep(1);
  };

  const handleOpenEdit = (prod: Product) => {
    setEditingProduct({ ...prod });
    setMarketsText(prod.exportMarkets.join(', '));
    setRegionsText(prod.harvestRegions.join(', '));
    setIsCreating(false);
    setFormStep(1);
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct || !editingProduct.name.trim()) return;
    const finalized: Product = {
      ...editingProduct,
      internalCode:
        editingProduct.internalCode.trim() ||
        `PRD-${String(state.products.length + 1).padStart(3, '0')}`,
      commercialName: editingProduct.commercialName.trim() || editingProduct.name.trim(),
      arabicName: editingProduct.arabicName.trim() || editingProduct.name.trim(),
      exportMarkets: marketsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      harvestRegions: regionsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    onSaveProduct(finalized, isCreating);
    setEditingProduct(null);
  };

  const handleExportCsv = () => {
    const csv = buildProductsCsv(state);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `smart-ai-trader-products-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <ProductModuleShell
      locale={locale}
      activeSubId="pc_master"
      title={t.modules.pc_master.title}
      subtitle={t.modules.pc_master.shortDesc}
      onNavigate={onNavigate}
      actions={
        <>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5 text-[#64748B]" />
            <span>{locale === 'ar' ? 'تصدير CSV' : 'Export CSV'}</span>
          </button>
          <button
            type="button"
            onClick={handleOpenCreate}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#0F2942] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#153657] whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{locale === 'ar' ? 'إضافة منتج جديد' : 'Add Product'}</span>
          </button>
        </>
      }
    >
      {/* Filters & View Bar */}
      <div className="rounded-md border border-[#E2E8F0] bg-white p-3.5 flex flex-wrap items-center gap-2.5 justify-between">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="pointer-events-none absolute start-2.5 top-2 h-3.5 w-3.5 text-[#94A3B8]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                locale === 'ar'
                  ? 'ابحث بالاسم أو الكود أو رمز HS...'
                  : 'Search name, SKU code, HS code...'
              }
              className="w-full rounded-md border border-[#CBD5E1] bg-white py-1.5 ps-8 pe-3 text-xs text-[#0F172A] focus:border-[#0D9488] focus:outline-none"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0F172A]"
          >
            <option value="all">{locale === 'ar' ? 'كل الفئات' : 'All Categories'}</option>
            {state.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {locale === 'ar' ? c.nameAr : c.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0F172A]"
          >
            <option value="all">{locale === 'ar' ? 'كل الحالات' : 'All Statuses'}</option>
            <option value="active">{t.productIntel.statuses.active}</option>
            <option value="draft">{t.productIntel.statuses.draft}</option>
            <option value="seasonal_hold">{t.productIntel.statuses.seasonal_hold}</option>
            <option value="archived">{t.productIntel.statuses.archived}</option>
          </select>

          <select
            value={formFilter}
            onChange={(e) => setFormFilter(e.target.value)}
            className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0F172A]"
          >
            <option value="all">{locale === 'ar' ? 'كل الأشكال' : 'All Forms'}</option>
            <option value="fresh">Fresh</option>
            <option value="frozen">Frozen</option>
            <option value="processed">Processed</option>
            <option value="dried">Dried</option>
          </select>

          <select
            value={marketFilter}
            onChange={(e) => setMarketFilter(e.target.value)}
            className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0F172A]"
          >
            <option value="all">{locale === 'ar' ? 'كل الأسواق' : 'All Markets'}</option>
            {allMarkets.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1 rounded-md border border-[#CBD5E1] p-0.5 bg-[#F8FAFC]">
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={
              viewMode === 'table'
                ? 'inline-flex items-center gap-1 rounded bg-white px-2.5 py-1 text-xs font-medium text-[#0F172A] shadow-xs whitespace-nowrap'
                : 'inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium text-[#64748B] whitespace-nowrap'
            }
          >
            <List className="h-3.5 w-3.5" />
            <span>{locale === 'ar' ? 'جدول' : 'Table'}</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('cards')}
            className={
              viewMode === 'cards'
                ? 'inline-flex items-center gap-1 rounded bg-white px-2.5 py-1 text-xs font-medium text-[#0F172A] shadow-xs whitespace-nowrap'
                : 'inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium text-[#64748B] whitespace-nowrap'
            }
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            <span>{locale === 'ar' ? 'بطاقات' : 'Gallery'}</span>
          </button>
        </div>
      </div>

      {filteredProducts.length === 0 ? (
        <EmptyState
          title={locale === 'ar' ? 'لا توجد منتجات مطابقة' : 'No Matching Products'}
          description={
            locale === 'ar'
              ? 'جرّب تعديل الفلاتر أو إضافة منتج زراعي جديد.'
              : 'Adjust search or category filters, or add a new agricultural product record.'
          }
          actionLabel={locale === 'ar' ? 'إعادة ضبط الفلاتر' : 'Reset Filters'}
          onAction={() => {
            setSearch('');
            setCategoryFilter('all');
            setStatusFilter('all');
            setFormFilter('all');
            setMarketFilter('all');
          }}
        />
      ) : viewMode === 'table' ? (
        <div className="overflow-x-auto rounded-md border border-[#E2E8F0] bg-white">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold text-[#475569]">
                <th className="px-3.5 py-2.5 text-start">{locale === 'ar' ? 'المنتج' : 'Product'}</th>
                <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'الفئة' : 'Category'}</th>
                <th className="px-3 py-2.5 text-start">HS Code</th>
                <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'الأصناف' : 'Varieties'}</th>
                <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'التعبئة' : 'Pack Configs'}</th>
                <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'المواصفات' : 'Specs'}</th>
                <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'الأسواق' : 'Export Markets'}</th>
                <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'الحالة' : 'Status'}</th>
                <th className="px-3 py-2.5 text-end">{locale === 'ar' ? 'إجراء' : 'Action'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {filteredProducts.map((prod) => {
                const cat = categoryMap.get(prod.categoryId);
                const varsCount = state.varieties.filter((v) => v.productId === prod.id).length;
                const packCount = state.packagingConfigs.filter((pk) => pk.productId === prod.id).length;
                const specs = state.specifications.filter((sp) => sp.productId === prod.id);
                const approvedCount = specs.filter((sp) => sp.approvalStatus === 'approved').length;

                return (
                  <tr key={prod.id} className="hover:bg-[#F8FAFC]">
                    <td className="px-3.5 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <ProductThumbnail
                          src={prod.primaryImageUrl}
                          alt={prod.name}
                          className="h-9 w-9"
                        />
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => onOpenProductDetail(prod.id)}
                            className="font-semibold text-[#0F172A] hover:text-[#0D9488] text-start block"
                          >
                            {locale === 'ar' ? prod.arabicName : prod.name}
                          </button>
                          <div className="text-[11px] text-[#64748B] font-mono">
                            {prod.internalCode} · {prod.originCountry}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-[#334155]">
                      <div>{locale === 'ar' ? cat?.nameAr : cat?.name}</div>
                      <div className="text-[11px] text-[#64748B]">{prod.subcategory}</div>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-[#0F172A] tabular-nums">
                      {prod.hsCode || '—'}
                    </td>
                    <td className="px-3 py-2.5 tabular-nums text-[#0F172A]">{varsCount}</td>
                    <td className="px-3 py-2.5 tabular-nums text-[#0F172A]">{packCount}</td>
                    <td className="px-3 py-2.5 tabular-nums">
                      <span
                        className={
                          approvedCount > 0 ? 'text-[#065F46] font-medium' : 'text-[#B45309] font-medium'
                        }
                      >
                        {approvedCount} {locale === 'ar' ? 'معتمدة' : 'approved'} / {specs.length}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 max-w-[200px] text-[11px] text-[#475569]">
                      {prod.exportMarkets.slice(0, 3).join(' · ')}
                      {prod.exportMarkets.length > 3 ? ` +${prod.exportMarkets.length - 3}` : ''}
                    </td>
                    <td className="px-3 py-2.5">
                      <ProductStatusLabel status={prod.status} locale={locale} />
                    </td>
                    <td className="px-3 py-2.5 text-end">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(prod)}
                          className="rounded border border-[#CBD5E1] px-2 py-1 text-[11px] font-medium text-[#334155] hover:bg-[#F1F5F9] whitespace-nowrap"
                        >
                          {locale === 'ar' ? 'تعديل' : 'Edit'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenProductDetail(prod.id)}
                          className="inline-flex items-center gap-1 rounded bg-[#0F2942] px-2 py-1 text-[11px] font-medium text-white hover:bg-[#153657] whitespace-nowrap"
                        >
                          <span>{locale === 'ar' ? 'ملف المنتج' : '12-Tab Profile'}</span>
                          <ExternalLink className="h-3 w-3" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredProducts.map((prod) => {
            const cat = categoryMap.get(prod.categoryId);
            const varsCount = state.varieties.filter((v) => v.productId === prod.id).length;
            return (
              <div
                key={prod.id}
                className="flex flex-col justify-between rounded-md border border-[#E2E8F0] bg-white overflow-hidden"
              >
                <div className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <ProductThumbnail
                        src={prod.primaryImageUrl}
                        alt={prod.name}
                        className="h-14 w-14"
                      />
                      <div className="min-w-0">
                        <div className="text-[11px] font-mono text-[#64748B]">
                          {prod.internalCode} · HS {prod.hsCode}
                        </div>
                        <h3 className="font-display text-sm font-bold text-[#0F172A] truncate">
                          {locale === 'ar' ? prod.arabicName : prod.name}
                        </h3>
                        <div className="text-[11px] text-[#64748B]">
                          {locale === 'ar' ? cat?.nameAr : cat?.name}
                        </div>
                      </div>
                    </div>
                    <ProductStatusLabel status={prod.status} locale={locale} />
                  </div>
                  <p className="text-xs text-[#475569] line-clamp-2">{prod.description}</p>
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#F1F5F9] text-[11px]">
                    <div>
                      <span className="text-[#64748B]">{locale === 'ar' ? 'الأصناف:' : 'Varieties:'}</span>{' '}
                      <span className="font-semibold text-[#0F172A] tabular-nums">{varsCount}</span>
                    </div>
                    <div>
                      <span className="text-[#64748B]">{locale === 'ar' ? 'التبريد:' : 'Temp:'}</span>{' '}
                      <span className="font-semibold text-[#0F172A]">{prod.storageTemperatureRange}</span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between border-t border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-[11px]">
                  <span className="text-[#64748B] tabular-nums">
                    {formatDateLabel(prod.updatedAt, locale)}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(prod)}
                      className="font-medium text-[#334155] hover:underline"
                    >
                      {locale === 'ar' ? 'تعديل' : 'Edit'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenProductDetail(prod.id)}
                      className="font-semibold text-[#0D9488] hover:underline"
                    >
                      {locale === 'ar' ? 'فتح التفاصيل' : 'Open Profile'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Multi-Section Progressive Add / Edit Product Modal */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-md border border-[#E2E8F0] bg-white shadow-lg">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5">
              <div>
                <h2 className="font-display text-base font-bold text-[#0F172A]">
                  {isCreating
                    ? locale === 'ar'
                      ? 'إضافة منتج تصديري جديد'
                      : 'Create New Export Product'
                    : locale === 'ar'
                      ? `تعديل: ${editingProduct.arabicName}`
                      : `Edit Product: ${editingProduct.name}`}
                </h2>
                <p className="text-[11px] text-[#64748B]">
                  {locale === 'ar'
                    ? 'بيانات مركزية تستخدم في العملاء المحتملين والمبيعات والتعبئة والجودة.'
                    : 'Central master data synced directly to Lead Discovery, Quotations, QC, and Packaging.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                aria-label={t.common.close}
                className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* 4-Step Tab Switcher */}
            <div className="flex overflow-x-auto border-b border-[#E2E8F0] bg-[#F8FAFC] px-5">
              {[
                { step: 1 as const, en: '1. General Info', ar: '1. البيانات العامة' },
                { step: 2 as const, en: '2. Classification', ar: '2. التصنيف' },
                { step: 3 as const, en: '3. Commercial', ar: '3. البيانات التجارية' },
                { step: 4 as const, en: '4. Agricultural & Cold Chain', ar: '4. الزراعة والتبريد' },
              ].map((s) => (
                <button
                  key={s.step}
                  type="button"
                  onClick={() => setFormStep(s.step)}
                  className={
                    formStep === s.step
                      ? 'border-b-2 border-[#0F2942] px-3.5 py-2.5 text-xs font-semibold text-[#0F172A] whitespace-nowrap'
                      : 'border-b-2 border-transparent px-3.5 py-2.5 text-xs font-medium text-[#64748B] hover:text-[#0F172A] whitespace-nowrap'
                  }
                >
                  {locale === 'ar' ? s.ar : s.en}
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmitForm} className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              {formStep === 1 && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block font-medium text-[#334155] mb-1">
                      {locale === 'ar' ? 'اسم المنتج (EN) *' : 'Product Name (EN) *'}
                    </label>
                    <input
                      required
                      type="text"
                      value={editingProduct.name}
                      onChange={(e) =>
                        setEditingProduct({ ...editingProduct, name: e.target.value })
                      }
                      placeholder="e.g., Fresh Lemons"
                      className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-[#334155] mb-1">
                      {locale === 'ar' ? 'الاسم التجاري' : 'Commercial / Trade Name'}
                    </label>
                    <input
                      type="text"
                      value={editingProduct.commercialName}
                      onChange={(e) =>
                        setEditingProduct({ ...editingProduct, commercialName: e.target.value })
                      }
                      placeholder="e.g., Egyptian Eureka Lemons"
                      className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-[#334155] mb-1">
                      {locale === 'ar' ? 'الاسم العربي' : 'Arabic Name'}
                    </label>
                    <input
                      type="text"
                      value={editingProduct.arabicName}
                      onChange={(e) =>
                        setEditingProduct({ ...editingProduct, arabicName: e.target.value })
                      }
                      placeholder="ليمون طازج"
                      className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-[#334155] mb-1">
                      {locale === 'ar' ? 'الكود الداخلي' : 'Internal SKU Code'}
                    </label>
                    <input
                      type="text"
                      value={editingProduct.internalCode}
                      onChange={(e) =>
                        setEditingProduct({ ...editingProduct, internalCode: e.target.value })
                      }
                      placeholder="PRD-009"
                      className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-[#334155] mb-1">
                      {locale === 'ar' ? 'الاسم العلمي' : 'Botanical Name'}
                    </label>
                    <input
                      type="text"
                      value={editingProduct.botanicalName ?? ''}
                      onChange={(e) =>
                        setEditingProduct({ ...editingProduct, botanicalName: e.target.value })
                      }
                      placeholder="Citrus limon"
                      className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 italic"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-[#334155] mb-1">
                      {locale === 'ar' ? 'بلد المنشأ' : 'Origin Country'}
                    </label>
                    <input
                      type="text"
                      value={editingProduct.originCountry}
                      onChange={(e) =>
                        setEditingProduct({ ...editingProduct, originCountry: e.target.value })
                      }
                      className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-medium text-[#334155] mb-1">
                      {locale === 'ar' ? 'صورة المنتج المرجعية' : 'Primary Product Image Asset'}
                    </label>
                    <select
                      value={editingProduct.primaryImageUrl ?? ''}
                      onChange={(e) =>
                        setEditingProduct({ ...editingProduct, primaryImageUrl: e.target.value })
                      }
                      className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                    >
                      {SAMPLE_IMAGE_CHOICES.map((img) => (
                        <option key={img.url} value={img.url}>
                          {img.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-medium text-[#334155] mb-1">
                      {locale === 'ar' ? 'الوصف العام' : 'Product Description'}
                    </label>
                    <textarea
                      rows={3}
                      value={editingProduct.description}
                      onChange={(e) =>
                        setEditingProduct({ ...editingProduct, description: e.target.value })
                      }
                      className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                    />
                  </div>
                </div>
              )}

              {formStep === 2 && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block font-medium text-[#334155] mb-1">
                      {locale === 'ar' ? 'الفئة الرئيسية' : 'Product Category'}
                    </label>
                    <select
                      value={editingProduct.categoryId}
                      onChange={(e) =>
                        setEditingProduct({ ...editingProduct, categoryId: e.target.value })
                      }
                      className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                    >
                      {state.categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {locale === 'ar' ? c.nameAr : c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-[#334155] mb-1">
                      {locale === 'ar' ? 'الفئة الفرعية' : 'Subcategory'}
                    </label>
                    <input
                      type="text"
                      value={editingProduct.subcategory}
                      onChange={(e) =>
                        setEditingProduct({ ...editingProduct, subcategory: e.target.value })
                      }
                      className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-[#334155] mb-1">
                      {locale === 'ar' ? 'شكل المنتج' : 'Product Form Type'}
                    </label>
                    <select
                      value={editingProduct.productType}
                      onChange={(e) =>
                        setEditingProduct({
                          ...editingProduct,
                          productType: e.target.value as ProductFormType,
                        })
                      }
                      className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                    >
                      <option value="fresh">Fresh</option>
                      <option value="frozen">Frozen / IQF</option>
                      <option value="processed">Processed / Cut</option>
                      <option value="dried">Dried / Cured</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-[#334155] mb-1">
                      {locale === 'ar' ? 'درجة الجودة الافتراضية' : 'Default Quality Class'}
                    </label>
                    <input
                      type="text"
                      value={editingProduct.defaultQualityClass}
                      onChange={(e) =>
                        setEditingProduct({
                          ...editingProduct,
                          defaultQualityClass: e.target.value,
                        })
                      }
                      className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-[#334155] mb-1">
                      {locale === 'ar' ? 'الحالة' : 'Catalog Status'}
                    </label>
                    <select
                      value={editingProduct.status}
                      onChange={(e) =>
                        setEditingProduct({
                          ...editingProduct,
                          status: e.target.value as ProductStatus,
                        })
                      }
                      className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                    >
                      <option value="active">{t.productIntel.statuses.active}</option>
                      <option value="draft">{t.productIntel.statuses.draft}</option>
                      <option value="seasonal_hold">{t.productIntel.statuses.seasonal_hold}</option>
                      <option value="archived">{t.productIntel.statuses.archived}</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-[#334155] mb-1">
                      {locale === 'ar' ? 'تفصيل الشكل' : 'Form Detail'}
                    </label>
                    <input
                      type="text"
                      value={editingProduct.productFormDetail}
                      onChange={(e) =>
                        setEditingProduct({
                          ...editingProduct,
                          productFormDetail: e.target.value,
                        })
                      }
                      className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                    />
                  </div>
                </div>
              )}

              {formStep === 3 && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block font-medium text-[#334155] mb-1">HS Code</label>
                    <input
                      type="text"
                      value={editingProduct.hsCode}
                      onChange={(e) =>
                        setEditingProduct({ ...editingProduct, hsCode: e.target.value })
                      }
                      placeholder="0805.50"
                      className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-[#334155] mb-1">
                      {locale === 'ar' ? 'وحدة البيع التجارية' : 'Commercial Unit'}
                    </label>
                    <input
                      type="text"
                      value={editingProduct.commercialUnit}
                      onChange={(e) =>
                        setEditingProduct({ ...editingProduct, commercialUnit: e.target.value })
                      }
                      className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-[#334155] mb-1">
                      {locale === 'ar' ? 'الحد الأدنى للطلب (MOQ)' : 'Minimum Order Quantity'}
                    </label>
                    <input
                      type="text"
                      value={editingProduct.minimumOrderQuantity}
                      onChange={(e) =>
                        setEditingProduct({
                          ...editingProduct,
                          minimumOrderQuantity: e.target.value,
                        })
                      }
                      className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-[#334155] mb-1">
                      {locale === 'ar' ? 'الحالة التجارية' : 'Commercial Status'}
                    </label>
                    <select
                      value={editingProduct.commercialStatus}
                      onChange={(e) =>
                        setEditingProduct({
                          ...editingProduct,
                          commercialStatus: e.target.value as Product['commercialStatus'],
                        })
                      }
                      className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                    >
                      <option value="open_for_quotes">Open for Quotes</option>
                      <option value="contract_only">Contract Only</option>
                      <option value="limited_allocation">Limited Allocation</option>
                      <option value="inactive">Inactive</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-medium text-[#334155] mb-1">
                      {locale === 'ar'
                        ? 'أسواق التصدير المستهدفة (مفصولة بفاصلة)'
                        : 'Export Markets (comma-separated)'}
                    </label>
                    <input
                      type="text"
                      value={marketsText}
                      onChange={(e) => setMarketsText(e.target.value)}
                      className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-medium text-[#334155] mb-1">
                      {locale === 'ar' ? 'الوصف التجاري للمبيعات' : 'Sales / Offer Description'}
                    </label>
                    <textarea
                      rows={2}
                      value={editingProduct.salesDescription}
                      onChange={(e) =>
                        setEditingProduct({ ...editingProduct, salesDescription: e.target.value })
                      }
                      className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                    />
                  </div>
                </div>
              )}

              {formStep === 4 && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block font-medium text-[#334155] mb-1">
                      {locale === 'ar' ? 'موسم الحصاد' : 'Harvest Period'}
                    </label>
                    <input
                      type="text"
                      value={editingProduct.harvestPeriod}
                      onChange={(e) =>
                        setEditingProduct({ ...editingProduct, harvestPeriod: e.target.value })
                      }
                      className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-[#334155] mb-1">
                      {locale === 'ar' ? 'نطاق الإتاحة التصديرية' : 'Typical Availability Window'}
                    </label>
                    <input
                      type="text"
                      value={editingProduct.typicalAvailabilityWindow}
                      onChange={(e) =>
                        setEditingProduct({
                          ...editingProduct,
                          typicalAvailabilityWindow: e.target.value,
                        })
                      }
                      className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-[#334155] mb-1">
                      {locale === 'ar' ? 'درجة حرارة التخزين' : 'Storage Temperature Range'}
                    </label>
                    <input
                      type="text"
                      value={editingProduct.storageTemperatureRange}
                      onChange={(e) =>
                        setEditingProduct({
                          ...editingProduct,
                          storageTemperatureRange: e.target.value,
                        })
                      }
                      className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-[#334155] mb-1">
                      {locale === 'ar' ? 'الرطوبة النسبية' : 'Relative Humidity Range'}
                    </label>
                    <input
                      type="text"
                      value={editingProduct.relativeHumidityRange}
                      onChange={(e) =>
                        setEditingProduct({
                          ...editingProduct,
                          relativeHumidityRange: e.target.value,
                        })
                      }
                      className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-[#334155] mb-1">
                      {locale === 'ar' ? 'فترة الصلاحية' : 'Shelf-Life Info'}
                    </label>
                    <input
                      type="text"
                      value={editingProduct.shelfLifeInfo}
                      onChange={(e) =>
                        setEditingProduct({ ...editingProduct, shelfLifeInfo: e.target.value })
                      }
                      className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-[#334155] mb-1">
                      {locale === 'ar' ? 'مناطق الإنتاج (مفصولة بفاصلة)' : 'Harvest Regions (comma-separated)'}
                    </label>
                    <input
                      type="text"
                      value={regionsText}
                      onChange={(e) => setRegionsText(e.target.value)}
                      className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-medium text-[#334155] mb-1">
                      {locale === 'ar' ? 'إرشادات ما بعد الحصاد' : 'Post-Harvest Handling'}
                    </label>
                    <textarea
                      rows={2}
                      value={editingProduct.postHarvestHandling}
                      onChange={(e) =>
                        setEditingProduct({ ...editingProduct, postHarvestHandling: e.target.value })
                      }
                      className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between border-t border-[#E2E8F0] pt-4">
                <div className="flex items-center gap-2">
                  {formStep > 1 && (
                    <button
                      type="button"
                      onClick={() => setFormStep((formStep - 1) as 1 | 2 | 3 | 4)}
                      className="rounded border border-[#CBD5E1] px-3 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#F8FAFC]"
                    >
                      {locale === 'ar' ? 'السابق' : 'Previous'}
                    </button>
                  )}
                  {formStep < 4 && (
                    <button
                      type="button"
                      onClick={() => setFormStep((formStep + 1) as 1 | 2 | 3 | 4)}
                      className="rounded border border-[#CBD5E1] px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
                    >
                      {locale === 'ar' ? 'القسم التالي' : 'Next Section'}
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingProduct(null)}
                    className="rounded border border-[#CBD5E1] px-3 py-1.5 text-xs font-medium text-[#475569] hover:bg-[#F8FAFC]"
                  >
                    {t.common.cancel}
                  </button>
                  <button
                    type="submit"
                    className="rounded bg-[#0F2942] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#153657]"
                  >
                    {isCreating
                      ? locale === 'ar'
                        ? 'حفظ وإضافة للكتالوج'
                        : 'Save Product'
                      : t.common.save}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </ProductModuleShell>
  );
}
