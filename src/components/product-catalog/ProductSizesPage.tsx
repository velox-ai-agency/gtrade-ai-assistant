import { Plus, Ruler, X } from 'lucide-react';
import * as React from 'react';
import { useMemo, useState } from 'react';
import { getTranslations } from '../../i18n';
import { getActiveCompanyId } from '../../services/companyContext';
import { ProductCatalogState } from '../../services/productCatalogService';
import { Locale } from '../../types/domain';
import { ModuleId } from '../../types/navigation';
import { ProductSize, SizingMeasurementMethod } from '../../types/productCatalog';
import { ProductModuleShell, ProductStatusLabel } from './ProductModuleShell';

interface ProductSizesPageProps {
  locale: Locale;
  state: ProductCatalogState;
  onNavigate: (id: ModuleId) => void;
  onAddSize: (size: ProductSize) => void;
}

export function ProductSizesPage({
  locale,
  state,
  onNavigate,
  onAddSize,
}: ProductSizesPageProps) {
  const t = getTranslations(locale);
  const [productFilter, setProductFilter] = useState<string>('all');
  const [methodFilter, setMethodFilter] = useState<string>('all');
  const [modalOpen, setModalOpen] = useState(false);

  const [productId, setProductId] = useState<string>(state.products[0]?.id ?? 'prod-orange');
  const [sizeCode, setSizeCode] = useState('');
  const [measurementMethod, setMeasurementMethod] =
    useState<SizingMeasurementMethod>('count_per_carton');
  const [minValue, setMinValue] = useState('48');
  const [maxValue, setMaxValue] = useState('56');
  const [unitLabel, setUnitLabel] = useState('fruits / 15kg carton');
  const [commercialDescription, setCommercialDescription] = useState('');
  const [marketsText, setMarketsText] = useState('European Union, GCC');

  const productMap = useMemo(
    () => new Map(state.products.map((p) => [p.id, p])),
    [state.products]
  );

  const filtered = useMemo(() => {
    return state.sizes.filter((sz) => {
      if (productFilter !== 'all' && sz.productId !== productFilter) return false;
      if (methodFilter !== 'all' && sz.measurementMethod !== methodFilter) return false;
      return true;
    });
  }, [state.sizes, productFilter, methodFilter]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sizeCode.trim()) return;
    onAddSize({
      id: `sz-${Date.now()}`,
      tenantId: 'ten-001',
      erpCompanyId: getActiveCompanyId(),
      sizeCode: sizeCode.trim(),
      productId,
      varietyId: null,
      measurementMethod,
      minValue: Number(minValue) || 0,
      maxValue: Number(maxValue) || 0,
      unitId: state.measurementUnits[0]?.id ?? 'uom-count',
      unitLabel: unitLabel.trim(),
      commercialDescription: commercialDescription.trim() || 'Configured sizing caliber.',
      applicableGradeIds: [],
      destinationMarkets: marketsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      status: 'active',
    });
    setModalOpen(false);
    setSizeCode('');
  };

  return (
    <ProductModuleShell
      locale={locale}
      activeSubId="pc_sizes"
      title={t.modules.pc_sizes.title}
      subtitle={t.modules.pc_sizes.shortDesc}
      onNavigate={onNavigate}
      actions={
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-md bg-[#0F2942] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#153657] whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{locale === 'ar' ? 'إضافة مقاس / عيار' : 'Add Size / Caliber'}</span>
        </button>
      }
    >
      <div className="rounded-md border border-[#E2E8F0] bg-white p-3.5 flex flex-wrap items-center gap-2.5">
        <select
          value={productFilter}
          onChange={(e) => setProductFilter(e.target.value)}
          className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs"
        >
          <option value="all">{locale === 'ar' ? 'كل المنتجات' : 'All Products'}</option>
          {state.products.map((p) => (
            <option key={p.id} value={p.id}>
              {locale === 'ar' ? p.arabicName : p.name}
            </option>
          ))}
        </select>

        <select
          value={methodFilter}
          onChange={(e) => setMethodFilter(e.target.value)}
          className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs"
        >
          <option value="all">{locale === 'ar' ? 'كل طرق القياس' : 'All Measurement Methods'}</option>
          {Object.entries(t.productIntel.sizingMethods).map(([k, lbl]) => (
            <option key={k} value={k}>
              {lbl}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-x-auto rounded-md border border-[#E2E8F0] bg-white">
        <table className="w-full text-start text-xs">
          <thead>
            <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold text-[#475569]">
              <th className="px-3.5 py-2.5 text-start">{locale === 'ar' ? 'الكود' : 'Size Code'}</th>
              <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'المنتج' : 'Product'}</th>
              <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'طريقة القياس' : 'Measurement Method'}</th>
              <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'النطاق' : 'Min – Max Range'}</th>
              <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'الوصف التجاري' : 'Commercial Description'}</th>
              <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'الأسواق' : 'Markets'}</th>
              <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'الحالة' : 'Status'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9]">
            {filtered.map((sz) => {
              const prod = productMap.get(sz.productId);
              return (
                <tr key={sz.id} className="hover:bg-[#F8FAFC]">
                  <td className="px-3.5 py-2.5 font-mono font-semibold text-[#0F2942] flex items-center gap-1.5">
                    <Ruler className="h-3.5 w-3.5 text-[#0D9488]" />
                    <span>{sz.sizeCode}</span>
                  </td>
                  <td className="px-3 py-2.5 font-medium text-[#0F172A]">
                    {prod ? (locale === 'ar' ? prod.arabicName : prod.name) : sz.productId}
                  </td>
                  <td className="px-3 py-2.5 text-[#334155]">
                    {t.productIntel.sizingMethods[sz.measurementMethod]}
                  </td>
                  <td className="px-3 py-2.5 tabular-nums font-semibold text-[#0F172A]">
                    {sz.minValue} – {sz.maxValue} {sz.unitLabel}
                  </td>
                  <td className="px-3 py-2.5 text-[#475569]">{sz.commercialDescription}</td>
                  <td className="px-3 py-2.5 text-[11px] text-[#475569]">
                    {sz.destinationMarkets.join(', ')}
                  </td>
                  <td className="px-3 py-2.5">
                    <ProductStatusLabel status={sz.status} locale={locale} />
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
                {locale === 'ar' ? 'إضافة مقاس أو عيار تصديري' : 'Add Size / Caliber Definition'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 text-[#64748B]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Product</label>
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
                  <label className="block font-medium mb-1">Size Code *</label>
                  <input
                    required
                    type="text"
                    value={sizeCode}
                    onChange={(e) => setSizeCode(e.target.value)}
                    placeholder="CNT-48/56"
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Measurement Method</label>
                  <select
                    value={measurementMethod}
                    onChange={(e) =>
                      setMeasurementMethod(e.target.value as SizingMeasurementMethod)
                    }
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                  >
                    {Object.entries(t.productIntel.sizingMethods).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1">Unit Label</label>
                  <input
                    type="text"
                    value={unitLabel}
                    onChange={(e) => setUnitLabel(e.target.value)}
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Min Value</label>
                  <input
                    type="number"
                    step="any"
                    value={minValue}
                    onChange={(e) => setMinValue(e.target.value)}
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Max Value</label>
                  <input
                    type="number"
                    step="any"
                    value={maxValue}
                    onChange={(e) => setMaxValue(e.target.value)}
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium mb-1">Commercial Description</label>
                <input
                  type="text"
                  value={commercialDescription}
                  onChange={(e) => setCommercialDescription(e.target.value)}
                  className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Destination Markets</label>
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
