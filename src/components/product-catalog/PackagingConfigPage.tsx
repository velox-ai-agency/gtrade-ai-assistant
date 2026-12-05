import { Box, Plus, X } from 'lucide-react';
import * as React from 'react';
import { useMemo, useState } from 'react';
import { getTranslations } from '../../i18n';
import { getActiveCompanyId } from '../../services/companyContext';
import { ProductCatalogState } from '../../services/productCatalogService';
import { Locale } from '../../types/domain';
import { ModuleId } from '../../types/navigation';
import { PackagingConfiguration, PackagingFormType } from '../../types/productCatalog';
import {
  ProductModuleShell,
  ProductStatusLabel,
  ProductThumbnail,
} from './ProductModuleShell';

interface PackagingConfigPageProps {
  locale: Locale;
  state: ProductCatalogState;
  onNavigate: (id: ModuleId) => void;
  onAddPackaging: (pack: PackagingConfiguration) => void;
}

export function PackagingConfigPage({
  locale,
  state,
  onNavigate,
  onAddPackaging,
}: PackagingConfigPageProps) {
  const t = getTranslations(locale);
  const [formFilter, setFormFilter] = useState<string>('all');
  const [modalOpen, setModalOpen] = useState(false);

  const [productId, setProductId] = useState<string>(state.products[0]?.id ?? 'prod-orange');
  const [packagingCode, setPackagingCode] = useState('');
  const [name, setName] = useState('');
  const [formType, setFormType] = useState<PackagingFormType>('corrugated_carton');
  const [material, setMaterial] = useState('5-Ply Moisture-Resistant Corrugated Kraft');
  const [netWeightKg, setNetWeightKg] = useState('15');
  const [grossWeightKg, setGrossWeightKg] = useState('16');
  const [dimensionsCm, setDimensionsCm] = useState('40 x 30 x 26');
  const [cartonsPerPallet, setCartonsPerPallet] = useState('75');
  const [palletsPer40HC, setPalletsPer40HC] = useState('20');
  const [palletType, setPalletType] = useState('Euro Pallet (120x80 cm)');
  const [labelingRequirements, setLabelingRequirements] = useState(
    'GS1-128 Barcode, Grower GGN, Origin Egypt'
  );
  const [ventilationRequirements, setVentilationRequirements] = useState(
    '4 side cooling vents aligned for reefer airflow'
  );

  const productMap = useMemo(
    () => new Map(state.products.map((p) => [p.id, p])),
    [state.products]
  );

  const filtered = useMemo(
    () =>
      formFilter === 'all'
        ? state.packagingConfigs
        : state.packagingConfigs.filter((pk) => pk.formType === formFilter),
    [state.packagingConfigs, formFilter]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const now = new Date().toISOString().slice(0, 10);
    onAddPackaging({
      id: `pkg-${Date.now()}`,
      tenantId: 'ten-001',
      erpCompanyId: getActiveCompanyId(),
      packagingCode: packagingCode.trim() || `PKG-${state.packagingConfigs.length + 1}`,
      name: name.trim(),
      productId,
      varietyId: null,
      packagingTypeId: state.packagingTypes[0]?.id ?? 'ptype-carton',
      formType,
      material,
      netWeightKg: Number(netWeightKg) || 10,
      grossWeightKg: Number(grossWeightKg) || 10.8,
      dimensionsCm,
      packagingUnit: formType === 'mesh_bag' ? 'Bag' : 'Carton',
      unitsPerCartonOrPack: 1,
      cartonsPerPallet: Number(cartonsPerPallet) || 75,
      palletType,
      palletsPer40HC: Number(palletsPer40HC) || 20,
      labelingRequirements,
      ventilationRequirements,
      brandingOptions: ['Exporter Brand', 'Private Label'],
      imageUrl: '/src/assets/images/ventilated_export_carton_1795716166285.jpg',
      applicableMarkets: ['European Union', 'United Kingdom', 'UAE'],
      status: 'active',
      createdAt: now,
      updatedAt: now,
    });
    setModalOpen(false);
    setPackagingCode('');
    setName('');
  };

  return (
    <ProductModuleShell
      locale={locale}
      activeSubId="pc_packaging"
      title={t.modules.pc_packaging.title}
      subtitle={t.modules.pc_packaging.shortDesc}
      onNavigate={onNavigate}
      actions={
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-md bg-[#0F2942] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#153657] whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{locale === 'ar' ? 'إضافة نموذج تعبئة' : 'Add Packaging Config'}</span>
        </button>
      }
    >
      <div className="rounded-md border border-[#E2E8F0] bg-white p-3.5 flex flex-wrap items-center justify-between gap-2.5">
        <select
          value={formFilter}
          onChange={(e) => setFormFilter(e.target.value)}
          className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs"
        >
          <option value="all">{locale === 'ar' ? 'كل أنواع العبوات' : 'All Packaging Types'}</option>
          {Object.entries(t.productIntel.packagingTypes).map(([k, lbl]) => (
            <option key={k} value={k}>
              {lbl}
            </option>
          ))}
        </select>
        <div className="text-[11px] text-[#64748B]">
          {locale === 'ar'
            ? 'نماذج التعبئة قابلة لإعادة الاستخدام عبر عروض الأسعار وأوامر التعبئة والمخزون.'
            : 'Reusable configurations shared across Sales Quotations, Packing House batches, and Inventory.'}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {filtered.map((pk) => {
          const prod = productMap.get(pk.productId);
          const total40HC = pk.cartonsPerPallet * pk.palletsPer40HC;
          const totalNetMt = ((total40HC * pk.netWeightKg) / 1000).toFixed(2);
          return (
            <div
              key={pk.id}
              className="rounded-md border border-[#E2E8F0] bg-white p-4 space-y-3 text-xs"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <ProductThumbnail src={pk.imageUrl} alt={pk.name} className="h-12 w-12" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 font-mono text-[11px] text-[#0D9488]">
                      <Box className="h-3.5 w-3.5" />
                      <span>{pk.packagingCode}</span>
                      <span>·</span>
                      <span className="text-[#475569]">
                        {prod ? (locale === 'ar' ? prod.arabicName : prod.name) : pk.productId}
                      </span>
                    </div>
                    <h3 className="font-display text-sm font-bold text-[#0F172A] truncate">
                      {pk.name}
                    </h3>
                  </div>
                </div>
                <ProductStatusLabel status={pk.status} locale={locale} />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-[#F1F5F9] tabular-nums">
                <div>
                  <div className="text-[11px] text-[#64748B]">{locale === 'ar' ? 'الصافي / القائم' : 'Net / Gross'}</div>
                  <div className="font-semibold text-[#0F172A]">
                    {pk.netWeightKg}kg / {pk.grossWeightKg}kg
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#64748B]">{locale === 'ar' ? 'الأبعاد' : 'Dimensions'}</div>
                  <div className="font-semibold text-[#0F172A]">{pk.dimensionsCm} cm</div>
                </div>
                <div>
                  <div className="text-[11px] text-[#64748B]">{locale === 'ar' ? 'بالتة / حاوية' : 'Pallet Load'}</div>
                  <div className="font-semibold text-[#0F172A]">
                    {pk.cartonsPerPallet} × {pk.palletsPer40HC} plts
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#64748B]">{locale === 'ar' ? 'حمولة 40HC' : '40ft HC Est.'}</div>
                  <div className="font-semibold text-[#065F46]">
                    {total40HC} ({totalNetMt} MT)
                  </div>
                </div>
              </div>

              <div className="space-y-1 pt-2 border-t border-[#F1F5F9] text-[11px] text-[#475569]">
                <div>
                  <span className="font-semibold text-[#0F172A]">Material & Pallet:</span>{' '}
                  {pk.material} · {pk.palletType}
                </div>
                <div>
                  <span className="font-semibold text-[#0F172A]">Ventilation:</span>{' '}
                  {pk.ventilationRequirements}
                </div>
                <div>
                  <span className="font-semibold text-[#0F172A]">Labeling:</span>{' '}
                  {pk.labelingRequirements}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-xl rounded-md border border-[#E2E8F0] bg-white shadow-lg">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
              <h2 className="font-display text-sm font-bold text-[#0F172A]">
                {locale === 'ar' ? 'إضافة نموذج تعبئة وتغليف' : 'New Packaging Configuration'}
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
                  <label className="block font-medium mb-1">Form Type</label>
                  <select
                    value={formType}
                    onChange={(e) => setFormType(e.target.value as PackagingFormType)}
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                  >
                    {Object.entries(t.productIntel.packagingTypes).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Packaging Code</label>
                  <input
                    type="text"
                    value={packagingCode}
                    onChange={(e) => setPackagingCode(e.target.value)}
                    placeholder="PKG-CTN-15"
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Configuration Name *</label>
                  <input
                    required
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="15kg Telescopic Export Carton"
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                  />
                </div>
              </div>
              <div className="grid grid-cols-4 gap-2">
                <div>
                  <label className="block font-medium mb-1">Net (kg)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={netWeightKg}
                    onChange={(e) => setNetWeightKg(e.target.value)}
                    className="w-full rounded border border-[#CBD5E1] px-2 py-1.5 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Gross (kg)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={grossWeightKg}
                    onChange={(e) => setGrossWeightKg(e.target.value)}
                    className="w-full rounded border border-[#CBD5E1] px-2 py-1.5 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Ctns / Plt</label>
                  <input
                    type="number"
                    value={cartonsPerPallet}
                    onChange={(e) => setCartonsPerPallet(e.target.value)}
                    className="w-full rounded border border-[#CBD5E1] px-2 py-1.5 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Plts / 40HC</label>
                  <input
                    type="number"
                    value={palletsPer40HC}
                    onChange={(e) => setPalletsPer40HC(e.target.value)}
                    className="w-full rounded border border-[#CBD5E1] px-2 py-1.5 tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Dimensions (cm)</label>
                  <input
                    type="text"
                    value={dimensionsCm}
                    onChange={(e) => setDimensionsCm(e.target.value)}
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Pallet Type</label>
                  <input
                    type="text"
                    value={palletType}
                    onChange={(e) => setPalletType(e.target.value)}
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium mb-1">Material & Ventilation</label>
                <input
                  type="text"
                  value={material}
                  onChange={(e) => setMaterial(e.target.value)}
                  className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Labeling & Barcode Requirements</label>
                <input
                  type="text"
                  value={labelingRequirements}
                  onChange={(e) => setLabelingRequirements(e.target.value)}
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
