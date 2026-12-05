import { Plus, Search, Sprout, X } from 'lucide-react';
import * as React from 'react';
import { useMemo, useState } from 'react';
import { getTranslations } from '../../i18n';
import { getActiveCompanyId } from '../../services/companyContext';
import { ProductCatalogState } from '../../services/productCatalogService';
import { Locale } from '../../types/domain';
import { ModuleId } from '../../types/navigation';
import { ProductVariety } from '../../types/productCatalog';
import {
  ProductModuleShell,
  ProductStatusLabel,
  ProductThumbnail,
} from './ProductModuleShell';

interface VarietiesCultivarsPageProps {
  locale: Locale;
  state: ProductCatalogState;
  onNavigate: (id: ModuleId) => void;
  onOpenProductDetail: (productId: string) => void;
  onAddVariety: (variety: ProductVariety) => void;
}

export function VarietiesCultivarsPage({
  locale,
  state,
  onNavigate,
  onOpenProductDetail,
  onAddVariety,
}: VarietiesCultivarsPageProps) {
  const t = getTranslations(locale);
  const [productFilter, setProductFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const [productId, setProductId] = useState<string>(state.products[0]?.id ?? 'prod-orange');
  const [varietyCode, setVarietyCode] = useState('');
  const [name, setName] = useState('');
  const [arabicName, setArabicName] = useState('');
  const [harvestSeason, setHarvestSeason] = useState('Nov – Feb');
  const [colorCharacteristics, setColorCharacteristics] = useState('');
  const [commercialCharacteristics, setCommercialCharacteristics] = useState('');
  const [marketsText, setMarketsText] = useState('United Kingdom, European Union, UAE');

  const productMap = useMemo(
    () => new Map(state.products.map((p) => [p.id, p])),
    [state.products]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.varieties.filter((v) => {
      if (productFilter !== 'all' && v.productId !== productFilter) return false;
      if (q) {
        const hay = `${v.varietyCode} ${v.name} ${v.arabicName} ${v.alternativeNames.join(' ')} ${v.commercialCharacteristics}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [state.varieties, productFilter, search]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const now = new Date().toISOString().slice(0, 10);
    const parentProd = productMap.get(productId);
    onAddVariety({
      id: `var-${Date.now()}`,
      tenantId: 'ten-001',
      erpCompanyId: getActiveCompanyId(),
      productId,
      varietyCode: varietyCode.trim() || `VAR-${state.varieties.length + 1}`,
      name: name.trim(),
      arabicName: arabicName.trim() || name.trim(),
      alternativeNames: [],
      scientificClassification: parentProd?.botanicalName ?? null,
      originDevelopmentInfo: 'Company catalog registration',
      harvestSeason,
      maturityPeriod: 'Standard commercial maturity',
      colorCharacteristics: colorCharacteristics.trim() || 'Uniform export color',
      commercialCharacteristics:
        commercialCharacteristics.trim() || 'Export-grade cultivar added via PIM.',
      availableSizeIds: [],
      typicalTargetMarkets: marketsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      storageRequirements: parentProd?.storageTemperatureRange ?? '+2°C to +4°C',
      imageUrl: parentProd?.primaryImageUrl ?? null,
      status: 'active',
      provenance: 'company_defined',
      createdAt: now,
      updatedAt: now,
    });
    setModalOpen(false);
    setName('');
    setArabicName('');
    setVarietyCode('');
  };

  return (
    <ProductModuleShell
      locale={locale}
      activeSubId="pc_varieties"
      title={t.modules.pc_varieties.title}
      subtitle={t.modules.pc_varieties.shortDesc}
      onNavigate={onNavigate}
      actions={
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-md bg-[#0F2942] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#153657] whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{locale === 'ar' ? 'إضافة صنف جديد' : 'Add Variety'}</span>
        </button>
      }
    >
      <div className="rounded-md border border-[#E2E8F0] bg-white p-3.5 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <Search className="pointer-events-none absolute start-2.5 top-2 h-3.5 w-3.5 text-[#94A3B8]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={locale === 'ar' ? 'بحث بالصنف أو المرادفات...' : 'Search variety name or synonyms...'}
            className="w-full rounded-md border border-[#CBD5E1] py-1.5 ps-8 pe-3 text-xs"
          />
        </div>
        <select
          value={productFilter}
          onChange={(e) => setProductFilter(e.target.value)}
          className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs"
        >
          <option value="all">{locale === 'ar' ? 'كل المنتجات' : 'All Parent Products'}</option>
          {state.products.map((p) => (
            <option key={p.id} value={p.id}>
              {locale === 'ar' ? p.arabicName : p.name}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-x-auto rounded-md border border-[#E2E8F0] bg-white">
        <table className="w-full text-start text-xs">
          <thead>
            <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold text-[#475569]">
              <th className="px-3.5 py-2.5 text-start">{locale === 'ar' ? 'الصنف' : 'Variety / Cultivar'}</th>
              <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'المنتج الأب' : 'Parent Product'}</th>
              <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'موسم الحصاد' : 'Harvest Season'}</th>
              <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'السمات واللون' : 'Color & Commercial Traits'}</th>
              <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'التبريد' : 'Storage'}</th>
              <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'الأسواق' : 'Target Markets'}</th>
              <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'الحالة' : 'Status'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9]">
            {filtered.map((v) => {
              const parent = productMap.get(v.productId);
              return (
                <tr key={v.id} className="hover:bg-[#F8FAFC]">
                  <td className="px-3.5 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <ProductThumbnail src={v.imageUrl} alt={v.name} className="h-8 w-8" />
                      <div>
                        <div className="font-semibold text-[#0F172A] flex items-center gap-1.5">
                          <Sprout className="h-3.5 w-3.5 text-[#0D9488]" />
                          <span>{locale === 'ar' ? v.arabicName : v.name}</span>
                        </div>
                        <div className="text-[11px] text-[#64748B] font-mono">{v.varietyCode}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-2.5">
                    {parent ? (
                      <button
                        type="button"
                        onClick={() => onOpenProductDetail(parent.id)}
                        className="font-medium text-[#0D9488] hover:underline"
                      >
                        {locale === 'ar' ? parent.arabicName : parent.name}
                      </button>
                    ) : (
                      v.productId
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-[#334155] whitespace-nowrap">{v.harvestSeason}</td>
                  <td className="px-3 py-2.5 max-w-xs text-[#475569]">
                    <div className="font-medium text-[#0F172A]">{v.colorCharacteristics}</div>
                    <div className="text-[11px]">{v.commercialCharacteristics}</div>
                  </td>
                  <td className="px-3 py-2.5 text-[11px] text-[#475569]">{v.storageRequirements}</td>
                  <td className="px-3 py-2.5 text-[11px] text-[#475569]">
                    {v.typicalTargetMarkets.join(', ')}
                  </td>
                  <td className="px-3 py-2.5">
                    <ProductStatusLabel status={v.status} locale={locale} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-lg rounded-md border border-[#E2E8F0] bg-white shadow-lg">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
              <h2 className="font-display text-sm font-bold text-[#0F172A]">
                {locale === 'ar' ? 'إضافة صنف زراعي جديد' : 'Add Product Variety / Cultivar'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 text-[#64748B]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Parent Product</label>
                  <select
                    value={productId}
                    onChange={(e) => setProductId(e.target.value)}
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                  >
                    {state.products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1">Variety Code</label>
                  <input
                    type="text"
                    value={varietyCode}
                    onChange={(e) => setVarietyCode(e.target.value)}
                    placeholder="ORG-BAL"
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Variety Name (EN) *</label>
                  <input
                    required
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Baladi Orange"
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Variety Name (AR)</label>
                  <input
                    type="text"
                    value={arabicName}
                    onChange={(e) => setArabicName(e.target.value)}
                    placeholder="برتقال بلدي"
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Harvest Season</label>
                  <input
                    type="text"
                    value={harvestSeason}
                    onChange={(e) => setHarvestSeason(e.target.value)}
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Color Characteristics</label>
                  <input
                    type="text"
                    value={colorCharacteristics}
                    onChange={(e) => setColorCharacteristics(e.target.value)}
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium mb-1">Commercial Characteristics</label>
                <input
                  type="text"
                  value={commercialCharacteristics}
                  onChange={(e) => setCommercialCharacteristics(e.target.value)}
                  className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Target Markets (comma-separated)</label>
                <input
                  type="text"
                  value={marketsText}
                  onChange={(e) => setMarketsText(e.target.value)}
                  className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded border border-[#CBD5E1] px-3 py-1.5 text-[#475569]"
                >
                  {t.common.cancel}
                </button>
                <button type="submit" className="rounded bg-[#0F2942] px-4 py-1.5 text-white">
                  {t.common.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </ProductModuleShell>
  );
}
