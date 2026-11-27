import { Lock, Plus, SlidersHorizontal } from 'lucide-react';
import * as React from 'react';
import { useState } from 'react';
import { getTranslations } from '../../i18n';
import { ProductCatalogState } from '../../services/productCatalogService';
import { Locale } from '../../types/domain';
import { ModuleId } from '../../types/navigation';
import {
  MeasurementUnit,
  ProductSettingsState,
} from '../../types/productCatalog';
import { ProductModuleShell } from './ProductModuleShell';

interface ProductSettingsPageProps {
  locale: Locale;
  state: ProductCatalogState;
  onNavigate: (id: ModuleId) => void;
  onAddMeasurementUnit: (unit: MeasurementUnit) => void;
  onUpdateSettings: (patch: Partial<ProductSettingsState>) => void;
}

export function ProductSettingsPage({
  locale,
  state,
  onNavigate,
  onAddMeasurementUnit,
  onUpdateSettings,
}: ProductSettingsPageProps) {
  const t = getTranslations(locale);
  const [unitCode, setUnitCode] = useState('');
  const [unitName, setUnitName] = useState('');
  const [unitDimension, setUnitDimension] =
    useState<MeasurementUnit['dimension']>('weight');

  const handleAddUnit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!unitCode.trim() || !unitName.trim()) return;
    onAddMeasurementUnit({
      id: `uom-${Date.now()}`,
      code: unitCode.trim().toUpperCase(),
      name: unitName.trim(),
      dimension: unitDimension,
    });
    setUnitCode('');
    setUnitName('');
  };

  return (
    <ProductModuleShell
      locale={locale}
      activeSubId="pc_settings"
      title={t.modules.pc_settings.title}
      subtitle={t.modules.pc_settings.shortDesc}
      onNavigate={onNavigate}
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 text-xs">
        {/* Governance & Lock Controls */}
        <div className="lg:col-span-6 rounded-md border border-[#E2E8F0] bg-white p-4 space-y-3">
          <div className="flex items-center gap-2 border-b border-[#F1F5F9] pb-2">
            <Lock className="h-4 w-4 text-[#0D9488]" />
            <h2 className="font-display text-sm font-semibold text-[#0F172A]">
              {locale === 'ar'
                ? 'حوكمة المواصفات ومنع الكتابة التلقائية'
                : 'Specification Governance & AI Write-Protection'}
            </h2>
          </div>

          <div className="divide-y divide-[#F1F5F9]">
            <div className="py-2.5 flex items-center justify-between gap-3">
              <div>
                <div className="font-semibold text-[#0F172A]">
                  Require Human Approval for Spec Release
                </div>
                <div className="text-[11px] text-[#64748B]">
                  Draft specifications remain non-binding until signed off by QA / Commercial Lead.
                </div>
              </div>
              <span className="rounded border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-semibold text-[#065F46]">
                Enforced
              </span>
            </div>

            <div className="py-2.5 flex items-center justify-between gap-3">
              <div>
                <div className="font-semibold text-[#0F172A]">
                  Prevent AI Overwrite of Approved Specifications
                </div>
                <div className="text-[11px] text-[#64748B]">
                  Hermes 10 Product Intelligence skills submit draft enrichment proposals only.
                </div>
              </div>
              <span className="rounded border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-semibold text-[#065F46]">
                Locked
              </span>
            </div>

            <div className="py-2.5 flex items-center justify-between gap-3">
              <div>
                <div className="font-semibold text-[#0F172A]">
                  Dynamic Category Attributes
                </div>
                <div className="text-[11px] text-[#64748B]">
                  Allow custom category fields (Brix, dry matter %, pungency, curing hours).
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({
                    enableDynamicCategoryAttributes:
                      !state.settings.enableDynamicCategoryAttributes,
                  })
                }
                className={
                  state.settings.enableDynamicCategoryAttributes
                    ? 'rounded bg-[#0F2942] px-2.5 py-1 text-[11px] font-medium text-white'
                    : 'rounded border border-[#CBD5E1] px-2.5 py-1 text-[11px] font-medium text-[#475569]'
                }
              >
                {state.settings.enableDynamicCategoryAttributes ? 'Enabled' : 'Disabled'}
              </button>
            </div>

            <div className="py-2.5 flex items-center justify-between gap-3">
              <div>
                <div className="font-semibold text-[#0F172A]">
                  Certificate Expiry Warning Window (Days)
                </div>
                <div className="text-[11px] text-[#64748B]">
                  Trigger expiring-soon flags ahead of GlobalG.A.P. / BRCGS renewal dates.
                </div>
              </div>
              <input
                type="number"
                min={15}
                max={180}
                value={state.settings.expiryWarningDays}
                onChange={(e) =>
                  onUpdateSettings({ expiryWarningDays: Number(e.target.value) || 60 })
                }
                className="w-20 rounded border border-[#CBD5E1] px-2 py-1 text-end tabular-nums font-semibold"
              />
            </div>

            <div className="py-2.5 flex items-center justify-between gap-3">
              <div>
                <div className="font-semibold text-[#0F172A]">
                  External Standards & MRL Regulatory Sync
                </div>
                <div className="text-[11px] text-[#64748B]">
                  EU Pesticide Database / UNECE regulatory feed integration status.
                </div>
              </div>
              <span className="rounded border border-[#CBD5E1] bg-[#F8FAFC] px-2 py-0.5 text-[11px] font-medium text-[#475569]">
                Not Connected
              </span>
            </div>
          </div>
        </div>

        {/* Measurement Units Registry */}
        <div className="lg:col-span-6 rounded-md border border-[#E2E8F0] bg-white p-4 space-y-3">
          <div className="flex items-center gap-2 border-b border-[#F1F5F9] pb-2">
            <SlidersHorizontal className="h-4 w-4 text-[#0D9488]" />
            <h2 className="font-display text-sm font-semibold text-[#0F172A]">
              {locale === 'ar'
                ? 'وحدات القياس والأوزان والعبوات'
                : 'Measurement Units & Packaging Types Registry'}
            </h2>
          </div>

          <div className="divide-y divide-[#F1F5F9]">
            {state.measurementUnits.map((u) => (
              <div key={u.id} className="py-2 flex items-center justify-between">
                <div>
                  <span className="font-mono font-semibold text-[#0F2942] me-2">{u.code}</span>
                  <span className="text-[#0F172A]">{u.name}</span>
                </div>
                <span className="text-[11px] text-[#64748B] capitalize">{u.dimension}</span>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddUnit} className="pt-2 border-t border-[#E2E8F0] flex flex-wrap gap-2">
            <input
              type="text"
              value={unitCode}
              onChange={(e) => setUnitCode(e.target.value)}
              placeholder="Code (e.g. LB)"
              className="w-24 rounded border border-[#CBD5E1] px-2 py-1.5 font-mono"
            />
            <input
              type="text"
              value={unitName}
              onChange={(e) => setUnitName(e.target.value)}
              placeholder="Unit Name"
              className="flex-1 min-w-[120px] rounded border border-[#CBD5E1] px-2 py-1.5"
            />
            <select
              value={unitDimension}
              onChange={(e) =>
                setUnitDimension(e.target.value as MeasurementUnit['dimension'])
              }
              className="rounded border border-[#CBD5E1] px-2 py-1.5"
            >
              <option value="weight">weight</option>
              <option value="count">count</option>
              <option value="diameter">diameter</option>
              <option value="length">length</option>
              <option value="volume">volume</option>
            </select>
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded bg-[#0F2942] px-3 py-1.5 text-white whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{locale === 'ar' ? 'إضافة وحدة' : 'Add Unit'}</span>
            </button>
          </form>

          <div className="pt-3 border-t border-[#E2E8F0]">
            <div className="font-semibold text-[#0F172A] mb-1.5">
              {locale === 'ar' ? 'أنواع العبوات المسجلة' : 'Configured Packaging Types'}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
              {state.packagingTypes.map((pt) => (
                <div key={pt.id} className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5">
                  <div className="font-semibold text-[#0F172A]">{pt.name}</div>
                  <div className="text-[#64748B]">{pt.defaultMaterial}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </ProductModuleShell>
  );
}
