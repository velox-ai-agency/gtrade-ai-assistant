import { CalendarRange, Info, Plus, X } from 'lucide-react';
import * as React from 'react';
import { useMemo, useState } from 'react';
import { getTranslations } from '../../i18n';
import { getActiveCompanyId } from '../../services/companyContext';
import { ProductCatalogState } from '../../services/productCatalogService';
import { Locale } from '../../types/domain';
import { ModuleId } from '../../types/navigation';
import { ProductSeason } from '../../types/productCatalog';
import { ProductModuleShell } from './ProductModuleShell';

interface SeasonalityCalendarPageProps {
  locale: Locale;
  state: ProductCatalogState;
  onNavigate: (id: ModuleId) => void;
  onAddSeason: (season: ProductSeason) => void;
}

const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

export function SeasonalityCalendarPage({
  locale,
  state,
  onNavigate,
  onAddSeason,
}: SeasonalityCalendarPageProps) {
  const t = getTranslations(locale);
  const [productFilter, setProductFilter] = useState<string>('all');
  const [compareProductB, setCompareProductB] = useState<string>(
    state.products[2]?.id ?? 'prod-grape'
  );
  const [modalOpen, setModalOpen] = useState(false);

  const [newProdId, setNewProdId] = useState(state.products[0]?.id ?? 'prod-orange');
  const [newRegion, setNewRegion] = useState('Upper Egypt (Minya / Aswan)');
  const [startMonth, setStartMonth] = useState('1');
  const [endMonth, setEndMonth] = useState('4');
  const [notes, setNotes] = useState('');

  const productMap = useMemo(
    () => new Map(state.products.map((p) => [p.id, p])),
    [state.products]
  );
  const varietyMap = useMemo(
    () => new Map(state.varieties.map((v) => [v.id, v])),
    [state.varieties]
  );

  const filtered = useMemo(
    () =>
      productFilter === 'all'
        ? state.seasons
        : state.seasons.filter((s) => s.productId === productFilter),
    [state.seasons, productFilter]
  );

  const monthLabels = locale === 'ar' ? MONTHS_AR : MONTHS_EN;
  const currentMonth = new Date().getMonth() + 1;
  const nextMonth = (currentMonth % 12) + 1;

  const upcomingOpeningSeasons = state.seasons.filter((s) => s.harvestStartMonth === nextMonth);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const sM = Math.min(12, Math.max(1, Number(startMonth) || 1));
    const eM = Math.min(12, Math.max(1, Number(endMonth) || 1));
    const exportMonths: number[] = [];
    for (let m = 1; m <= 12; m += 1) {
      if (sM <= eM ? m >= sM && m <= eM : m >= sM || m <= eM) exportMonths.push(m);
    }
    onAddSeason({
      id: `sn-${Date.now()}`,
      tenantId: 'ten-001',
      erpCompanyId: getActiveCompanyId(),
      productId: newProdId,
      varietyId: null,
      productionRegion: newRegion,
      harvestStartMonth: sM,
      harvestEndMonth: eM,
      peakMonths: exportMonths.slice(0, 2),
      exportMonths,
      availabilityType: 'estimated_seasonal',
      distinctionNote: 'Estimated harvest availability window only — not live warehouse inventory.',
      supportingEvidence: 'Agronomy Desk Seasonal Entry',
      notes: notes.trim() || 'Seasonal planning entry.',
    });
    setModalOpen(false);
    setNotes('');
  };

  return (
    <ProductModuleShell
      locale={locale}
      activeSubId="pc_seasonality"
      title={t.modules.pc_seasonality.title}
      subtitle={t.modules.pc_seasonality.shortDesc}
      onNavigate={onNavigate}
      actions={
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-md bg-[#0F2942] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#153657] whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{locale === 'ar' ? 'إضافة نافذة موسمية' : 'Add Season Window'}</span>
        </button>
      }
    >
      <div className="flex items-start gap-2.5 rounded-md border border-[#BAE6FD] bg-[#F0F9FF] px-3.5 py-2.5 text-xs text-[#0369A1]">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          {locale === 'ar'
            ? 'تنبيه التخطيط: يوضح هذا التقويم فترات الحصاد وذروة التصدير التقديرية حسب المنطقة ولا يمثل أرصدة الثلاجات أو الكميات المتاحة فعلياً في المخزون.'
            : 'Planning Separation: This matrix tracks estimated agricultural harvest & export availability windows only. Live lot quantities reside strictly in Inventory & Warehousing.'}
        </span>
      </div>

      <div className="rounded-md border border-[#E2E8F0] bg-white p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={productFilter}
            onChange={(e) => setProductFilter(e.target.value)}
            className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5"
          >
            <option value="all">{locale === 'ar' ? 'كل المنتجات' : 'All Products'}</option>
            {state.products.map((p) => (
              <option key={p.id} value={p.id}>
                {locale === 'ar' ? p.arabicName : p.name}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1.5 ps-2 border-s border-[#E2E8F0]">
            <span className="text-[#64748B]">{locale === 'ar' ? 'مقارنة مع:' : 'Compare with:'}</span>
            <select
              value={compareProductB}
              onChange={(e) => setCompareProductB(e.target.value)}
              className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5"
            >
              {state.products.map((p) => (
                <option key={p.id} value={p.id}>
                  {locale === 'ar' ? p.arabicName : p.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-4 text-[11px]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-4 rounded-sm bg-[#0F2942]" />
            <span>{locale === 'ar' ? 'ذروة التصدير' : 'Peak Export'}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-4 rounded-sm bg-[#0D9488]/65" />
            <span>{locale === 'ar' ? 'متاح للتصدير' : 'Active Export'}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-4 rounded-sm bg-[#F1F5F9] border border-[#E2E8F0]" />
            <span>{locale === 'ar' ? 'خارج الموسم' : 'Off-Season'}</span>
          </span>
        </div>
      </div>

      {/* 12-Month Calendar Matrix */}
      <div className="overflow-x-auto rounded-md border border-[#E2E8F0] bg-white">
        <table className="w-full text-start text-xs">
          <thead>
            <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold text-[#475569]">
              <th className="px-3.5 py-2.5 text-start">{locale === 'ar' ? 'المنتج / الصنف' : 'Product & Variety'}</th>
              <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'منطقة الإنتاج' : 'Production Region'}</th>
              {monthLabels.map((m) => (
                <th key={m} className="px-1.5 py-2.5 text-center">
                  {m}
                </th>
              ))}
              <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'ملاحظات' : 'Notes'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9]">
            {filtered.map((sn) => {
              const prod = productMap.get(sn.productId);
              const varItem = sn.varietyId ? varietyMap.get(sn.varietyId) : null;
              return (
                <tr key={sn.id} className="hover:bg-[#F8FAFC]">
                  <td className="px-3.5 py-2.5 whitespace-nowrap">
                    <div className="font-semibold text-[#0F172A] flex items-center gap-1.5">
                      <CalendarRange className="h-3.5 w-3.5 text-[#0D9488]" />
                      <span>{prod ? (locale === 'ar' ? prod.arabicName : prod.name) : sn.productId}</span>
                    </div>
                    {varItem && (
                      <div className="text-[11px] text-[#64748B]">
                        {locale === 'ar' ? varItem.arabicName : varItem.name}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-[#334155] whitespace-nowrap">
                    {sn.productionRegion}
                  </td>
                  {monthLabels.map((_, idx) => {
                    const mNum = idx + 1;
                    const isPeak = sn.peakMonths.includes(mNum);
                    const isExport = sn.exportMonths.includes(mNum);
                    return (
                      <td key={mNum} className="px-1 py-2 text-center">
                        <div
                          className={
                            isPeak
                              ? 'mx-auto h-4 w-6 rounded-sm bg-[#0F2942]'
                              : isExport
                                ? 'mx-auto h-4 w-6 rounded-sm bg-[#0D9488]/65'
                                : 'mx-auto h-4 w-6 rounded-sm bg-[#F1F5F9]'
                          }
                          title={`${monthLabels[idx]} (${isPeak ? 'Peak' : isExport ? 'Export' : 'Off-season'})`}
                        />
                      </td>
                    );
                  })}
                  <td className="px-3 py-2.5 text-[11px] text-[#475569] min-w-[200px]">
                    {sn.notes}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Side-by-Side Product Season Comparison & Upcoming Window Alerts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 text-xs">
        <div className="rounded-md border border-[#E2E8F0] bg-white p-4 space-y-2">
          <h3 className="font-display text-sm font-semibold text-[#0F172A]">
            {locale === 'ar' ? 'مقارنة توافق المواسم' : 'Corridor Overlap Comparison'}
          </h3>
          <p className="text-[11px] text-[#64748B]">
            Comparing {productMap.get(productFilter === 'all' ? 'prod-orange' : productFilter)?.name} vs.{' '}
            {productMap.get(compareProductB)?.name}
          </p>
          <div className="text-[#334155]">
            {(() => {
              const pA = productFilter === 'all' ? 'prod-orange' : productFilter;
              const sA = state.seasons.find((s) => s.productId === pA);
              const sB = state.seasons.find((s) => s.productId === compareProductB);
              if (!sA || !sB) return 'Select two commodities with recorded seasonal schedules.';
              const overlap = sA.exportMonths.filter((m) => sB.exportMonths.includes(m));
              return overlap.length > 0
                ? `Shared export container months (${overlap.length}): ${overlap
                    .map((m) => monthLabels[m - 1])
                    .join(' · ')} — suitable for mixed-commodity buyer outreach.`
                : 'Sequential non-overlapping harvest seasons — enables year-round buyer supply continuity.';
            })()}
          </div>
        </div>

        <div className="rounded-md border border-[#E2E8F0] bg-white p-4 space-y-2">
          <h3 className="font-display text-sm font-semibold text-[#0F172A]">
            {locale === 'ar'
              ? `تنبيهات افتتاح الموسم القادم (الشهر ${nextMonth})`
              : `Upcoming Season Transitions (Next Month: ${monthLabels[nextMonth - 1]})`}
          </h3>
          {upcomingOpeningSeasons.length === 0 ? (
            <p className="text-[#64748B]">
              {locale === 'ar'
                ? 'لا توجد بدايات مواسم حصاد جديدة مسجلة للشهر القادم تحديداً.'
                : 'Active seasonal crops remain in steady export phase; no new harvest starts next month.'}
            </p>
          ) : (
            upcomingOpeningSeasons.map((s) => (
              <div key={s.id} className="text-[#065F46] font-medium">
                {productMap.get(s.productId)?.name} ({s.productionRegion}) opens harvest window.
              </div>
            ))
          )}
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-md rounded-md border border-[#E2E8F0] bg-white shadow-lg">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
              <h2 className="font-display text-sm font-bold text-[#0F172A]">
                {locale === 'ar' ? 'إضافة نافذة موسمية تقديرية' : 'Add Estimated Season Window'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 text-[#64748B]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-4 space-y-3 text-xs">
              <div>
                <label className="block font-medium mb-1">Product</label>
                <select
                  value={newProdId}
                  onChange={(e) => setNewProdId(e.target.value)}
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
                <label className="block font-medium mb-1">Production Region</label>
                <input
                  required
                  type="text"
                  value={newRegion}
                  onChange={(e) => setNewRegion(e.target.value)}
                  className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Start Month (1–12)</label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={startMonth}
                    onChange={(e) => setStartMonth(e.target.value)}
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">End Month (1–12)</label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={endMonth}
                    onChange={(e) => setEndMonth(e.target.value)}
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium mb-1">Agronomy / Export Note</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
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
