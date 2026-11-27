import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  FileText,
  History,
  Layers,
  Lock,
  PackageCheck,
} from 'lucide-react';
import { useState } from 'react';
import { getTranslations } from '../../i18n';
import { formatDateLabel } from '../../lib/utils';
import {
  buildQuotationLineSnapshot,
  ProductCatalogState,
  resolveValidProductConfigurations,
} from '../../services/productCatalogService';
import { Locale } from '../../types/domain';
import { ModuleId } from '../../types/navigation';
import {
  ApprovalStatusTag,
  CertVerificationTag,
  ProductModuleShell,
  ProductStatusLabel,
  ProductThumbnail,
  RecordProvenanceTag,
} from './ProductModuleShell';

export type ProductDetailTabId =
  | 'overview'
  | 'varieties'
  | 'grades'
  | 'sizes'
  | 'packaging'
  | 'specifications'
  | 'quality_standards'
  | 'certifications'
  | 'market_requirements'
  | 'seasonality'
  | 'documents'
  | 'history';

const DETAIL_TABS: Array<{ id: ProductDetailTabId; en: string; ar: string }> = [
  { id: 'overview', en: 'Overview', ar: 'نظرة عامة' },
  { id: 'varieties', en: 'Varieties', ar: 'الأصناف' },
  { id: 'grades', en: 'Grades', ar: 'الدرجات' },
  { id: 'sizes', en: 'Sizes', ar: 'المقاسات' },
  { id: 'packaging', en: 'Packaging', ar: 'التعبئة' },
  { id: 'specifications', en: 'Specifications', ar: 'المواصفات' },
  { id: 'quality_standards', en: 'Quality Standards', ar: 'معايير الجودة' },
  { id: 'certifications', en: 'Certifications', ar: 'الشهادات' },
  { id: 'market_requirements', en: 'Market Requirements', ar: 'متطلبات الأسواق' },
  { id: 'seasonality', en: 'Seasonality', ar: 'الموسمية' },
  { id: 'documents', en: 'Documents', ar: 'المستندات والصور' },
  { id: 'history', en: 'History & Audit', ar: 'السجل والتدقيق' },
];

interface ProductDetailPageProps {
  locale: Locale;
  state: ProductCatalogState;
  selectedProductId: string;
  onSelectProductId: (id: string) => void;
  onNavigate: (id: ModuleId) => void;
  onCloneSpec: (specId: string) => void;
  onApproveSpec: (specId: string) => void;
}

export function ProductDetailPage({
  locale,
  state,
  selectedProductId,
  onSelectProductId,
  onNavigate,
  onCloneSpec,
  onApproveSpec,
}: ProductDetailPageProps) {
  const t = getTranslations(locale);
  const [activeTab, setActiveTab] = useState<ProductDetailTabId>('overview');

  const resolved = resolveValidProductConfigurations(state, selectedProductId);
  const product = resolved.product ?? state.products[0];
  const category = state.categories.find((c) => c.id === product.categoryId);

  const [builderVarietyId, setBuilderVarietyId] = useState<string>(
    resolved.varieties[0]?.id ?? ''
  );
  const [builderGradeId, setBuilderGradeId] = useState<string>(
    resolved.grades[0]?.id ?? ''
  );
  const [builderSizeId, setBuilderSizeId] = useState<string>(
    resolved.sizes[0]?.id ?? ''
  );
  const [builderPackId, setBuilderPackId] = useState<string>(
    resolved.packaging[0]?.id ?? ''
  );
  const [builderSpecId, setBuilderSpecId] = useState<string>(
    resolved.specifications[0]?.id ?? ''
  );

  const effectiveVarietyId = resolved.varieties.some((v) => v.id === builderVarietyId)
    ? builderVarietyId
    : resolved.varieties[0]?.id ?? '';
  const effectiveGradeId = resolved.grades.some((g) => g.id === builderGradeId)
    ? builderGradeId
    : resolved.grades[0]?.id ?? '';
  const effectiveSizeId = resolved.sizes.some((s) => s.id === builderSizeId)
    ? builderSizeId
    : resolved.sizes[0]?.id ?? '';
  const effectivePackId = resolved.packaging.some((p) => p.id === builderPackId)
    ? builderPackId
    : resolved.packaging[0]?.id ?? '';
  const effectiveSpecId = resolved.specifications.some((sp) => sp.id === builderSpecId)
    ? builderSpecId
    : resolved.specifications[0]?.id ?? '';

  const lineSnapshot = buildQuotationLineSnapshot(state, {
    productId: product.id,
    varietyId: effectiveVarietyId || null,
    gradeId: effectiveGradeId || null,
    sizeId: effectiveSizeId || null,
    packagingId: effectivePackId || null,
    specificationId: effectiveSpecId || null,
  });

  const matchingStandards = state.qualityStandards.filter((qs) =>
    qs.applicableCategoryIds.includes(product.categoryId)
  );
  const matchingCerts = state.certificationRecords.filter((c) =>
    c.applicableProductIds.includes(product.id)
  );
  const matchingMarkets = state.marketRequirements.filter(
    (m) => m.productId === product.id
  );
  const matchingSeasons = state.seasons.filter((s) => s.productId === product.id);
  const matchingDocs = state.documents.filter((d) => d.productId === product.id);
  const matchingImages = state.images.filter((i) => i.productId === product.id);
  const matchingHistory = state.history.filter((h) => h.productId === product.id);

  return (
    <ProductModuleShell
      locale={locale}
      activeSubId="pc_product_detail"
      title={locale === 'ar' ? product.arabicName : product.name}
      subtitle={`${product.internalCode} · ${product.commercialName} · HS ${product.hsCode}`}
      onNavigate={onNavigate}
      actions={
        <>
          <select
            value={product.id}
            onChange={(e) => onSelectProductId(e.target.value)}
            aria-label="Switch Product"
            className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0F172A]"
          >
            {state.products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.internalCode} — {locale === 'ar' ? p.arabicName : p.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => onNavigate('pc_master')}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
            <span>{locale === 'ar' ? 'العودة للكتالوج' : 'Back to Catalog'}</span>
          </button>
        </>
      }
    >
      {/* Top Product Identity Strip */}
      <div className="rounded-md border border-[#E2E8F0] bg-white p-4">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-3.5">
            <ProductThumbnail
              src={product.primaryImageUrl}
              alt={product.name}
              className="h-16 w-16"
            />
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-semibold text-[#0F2942]">
                  {product.internalCode}
                </span>
                <span className="text-[#CBD5E1]">|</span>
                <span className="text-xs font-medium text-[#475569]">
                  {locale === 'ar' ? category?.nameAr : category?.name} · {product.subcategory}
                </span>
                <span className="text-[#CBD5E1]">|</span>
                <ProductStatusLabel status={product.status} locale={locale} />
                <RecordProvenanceTag provenance={product.provenanceNote} locale={locale} />
              </div>
              <div className="text-xs text-[#475569]">
                <span className="italic">{product.botanicalName || 'Botanical name unset'}</span> ·{' '}
                {locale === 'ar' ? 'المنشأ:' : 'Origin:'} {product.originCountry} ·{' '}
                HS <span className="font-mono font-semibold text-[#0F172A]">{product.hsCode}</span>
              </div>
              <p className="text-xs text-[#64748B] max-w-3xl">{product.description}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-t md:border-t-0 md:border-s border-[#E2E8F0] pt-3 md:pt-0 md:ps-4 text-xs shrink-0">
            <div>
              <div className="text-[11px] text-[#64748B]">{locale === 'ar' ? 'الأصناف' : 'Varieties'}</div>
              <div className="font-display text-base font-bold text-[#0F172A] tabular-nums">
                {resolved.varieties.length}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#64748B]">{locale === 'ar' ? 'المقاسات' : 'Sizes'}</div>
              <div className="font-display text-base font-bold text-[#0F172A] tabular-nums">
                {resolved.sizes.length}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#64748B]">{locale === 'ar' ? 'التعبئة' : 'Pack Configs'}</div>
              <div className="font-display text-base font-bold text-[#0F172A] tabular-nums">
                {resolved.packaging.length}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#64748B]">{locale === 'ar' ? 'المواصفات' : 'Specs'}</div>
              <div className="font-display text-base font-bold text-[#0F172A] tabular-nums">
                {resolved.specifications.length}
              </div>
            </div>
          </div>
        </div>

        {/* 12-Tab Strip */}
        <div className="mt-4 -mb-4 overflow-x-auto border-t border-[#E2E8F0]">
          <div className="flex min-w-max items-center gap-1 pt-1">
            {DETAIL_TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={
                    active
                      ? 'border-b-2 border-[#0D9488] px-3 py-2.5 text-xs font-semibold text-[#0F172A] whitespace-nowrap'
                      : 'border-b-2 border-transparent px-3 py-2.5 text-xs font-medium text-[#64748B] hover:text-[#0F172A] whitespace-nowrap'
                  }
                >
                  {locale === 'ar' ? tab.ar : tab.en}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Tab Content */}
      {activeTab === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-md border border-[#E2E8F0] bg-white p-4 space-y-3">
              <h2 className="font-display text-sm font-semibold text-[#0F172A] border-b border-[#F1F5F9] pb-2">
                {locale === 'ar' ? 'المعلومات التجارية والتصديرية' : 'Commercial & Export Profile'}
              </h2>
              <dl className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <dt className="text-[11px] text-[#64748B]">{locale === 'ar' ? 'الوحدة التجارية' : 'Commercial Unit'}</dt>
                  <dd className="font-medium text-[#0F172A]">{product.commercialUnit}</dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#64748B]">{locale === 'ar' ? 'الحد الأدنى للطلب' : 'MOQ'}</dt>
                  <dd className="font-medium text-[#0F172A]">{product.minimumOrderQuantity}</dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#64748B]">{locale === 'ar' ? 'شروط التسليم' : 'Preferred Incoterms'}</dt>
                  <dd className="font-medium text-[#0F172A]">{product.preferredIncoterms.join(' · ')}</dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#64748B]">{locale === 'ar' ? 'الفئة الافتراضية' : 'Default Quality Class'}</dt>
                  <dd className="font-medium text-[#0F172A]">{product.defaultQualityClass}</dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-[11px] text-[#64748B]">{locale === 'ar' ? 'الأسواق المستهدفة' : 'Export Markets'}</dt>
                  <dd className="font-medium text-[#0F172A]">{product.exportMarkets.join(' · ')}</dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-[11px] text-[#64748B]">{locale === 'ar' ? 'وصف العرض التجاري' : 'Sales Description'}</dt>
                  <dd className="text-[#334155]">{product.salesDescription}</dd>
                </div>
              </dl>
            </div>

            <div className="rounded-md border border-[#E2E8F0] bg-white p-4 space-y-3">
              <h2 className="font-display text-sm font-semibold text-[#0F172A] border-b border-[#F1F5F9] pb-2">
                {locale === 'ar' ? 'الزراعة وسلسلة التبريد' : 'Agricultural & Cold-Chain Profile'}
              </h2>
              <dl className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <dt className="text-[11px] text-[#64748B]">{locale === 'ar' ? 'موسم الحصاد' : 'Harvest Period'}</dt>
                  <dd className="font-medium text-[#0F172A]">{product.harvestPeriod}</dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#64748B]">{locale === 'ar' ? 'مناطق الإنتاج' : 'Harvest Regions'}</dt>
                  <dd className="font-medium text-[#0F172A]">{product.harvestRegions.join(' · ')}</dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#64748B]">{locale === 'ar' ? 'درجة حرارة التبريد' : 'Storage Temperature'}</dt>
                  <dd className="font-medium text-[#0F172A]">{product.storageTemperatureRange}</dd>
                </div>
                <div>
                  <dt className="text-[11px] text-[#64748B]">{locale === 'ar' ? 'الرطوبة النسبية' : 'Relative Humidity'}</dt>
                  <dd className="font-medium text-[#0F172A]">{product.relativeHumidityRange}</dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-[11px] text-[#64748B]">{locale === 'ar' ? 'الصلاحية والتداول' : 'Shelf Life & Post-Harvest'}</dt>
                  <dd className="text-[#334155]">
                    {product.shelfLifeInfo} — {product.postHarvestHandling}
                  </dd>
                </div>
              </dl>
              {product.customAttributes.length > 0 && (
                <div className="pt-2 border-t border-[#F1F5F9]">
                  <div className="text-[11px] font-semibold text-[#475569] mb-1.5">
                    {locale === 'ar' ? 'سمات الفئة الديناميكية' : 'Dynamic Category Attributes'}
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    {product.customAttributes.map((attr) => (
                      <div key={attr.id} className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5">
                        <div className="text-[11px] text-[#64748B]">{attr.label}</div>
                        <div className="font-semibold text-[#0F172A]">
                          {attr.value} {attr.unit ?? ''}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Cross-Module Quotation / Order Line Combination Builder */}
          <div className="rounded-md border border-[#E2E8F0] bg-white p-4 space-y-3">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between border-b border-[#F1F5F9] pb-2.5">
              <div className="flex items-center gap-2">
                <PackageCheck className="h-4 w-4 text-[#0D9488]" />
                <div>
                  <h2 className="font-display text-sm font-semibold text-[#0F172A]">
                    {locale === 'ar'
                      ? 'منشئ تركيبة سطر عرض السعر / أمر التصدير (تكامل عابر للوحدات)'
                      : 'Cross-Module Quotation & Export Order Line Resolver'}
                  </h2>
                  <p className="text-[11px] text-[#64748B]">
                    {locale === 'ar'
                      ? 'يضمن اختيار توليفة صالحة ويجمّد نسخة المواصفة داخل عرض السعر دون تأثرها بالتعديلات اللاحقة.'
                      : 'Resolves valid Product -> Variety -> Grade -> Size -> Packaging -> Spec combinations and freezes a historical spec snapshot.'}
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-mono text-[#065F46] font-medium">
                resolveValidProductConfigurations + buildQuotationLineSnapshot
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-5 text-xs">
              <div>
                <label className="block text-[11px] font-medium text-[#475569] mb-1">
                  {locale === 'ar' ? 'الصنف' : 'Variety'}
                </label>
                <select
                  value={effectiveVarietyId}
                  onChange={(e) => setBuilderVarietyId(e.target.value)}
                  className="w-full rounded border border-[#CBD5E1] px-2 py-1.5"
                >
                  <option value="">{locale === 'ar' ? '— غير محدد —' : '— Any / None —'}</option>
                  {resolved.varieties.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.varietyCode} · {locale === 'ar' ? v.arabicName : v.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#475569] mb-1">
                  {locale === 'ar' ? 'الدرجة' : 'Grade'}
                </label>
                <select
                  value={effectiveGradeId}
                  onChange={(e) => setBuilderGradeId(e.target.value)}
                  className="w-full rounded border border-[#CBD5E1] px-2 py-1.5"
                >
                  <option value="">{locale === 'ar' ? '— غير محدد —' : '— Any / None —'}</option>
                  {resolved.grades.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.gradeCode} · {g.gradeName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#475569] mb-1">
                  {locale === 'ar' ? 'المقاس / العيار' : 'Size / Caliber'}
                </label>
                <select
                  value={effectiveSizeId}
                  onChange={(e) => setBuilderSizeId(e.target.value)}
                  className="w-full rounded border border-[#CBD5E1] px-2 py-1.5"
                >
                  <option value="">{locale === 'ar' ? '— غير محدد —' : '— Any / None —'}</option>
                  {resolved.sizes.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.sizeCode} ({s.unitLabel})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#475569] mb-1">
                  {locale === 'ar' ? 'التعبئة' : 'Packaging'}
                </label>
                <select
                  value={effectivePackId}
                  onChange={(e) => setBuilderPackId(e.target.value)}
                  className="w-full rounded border border-[#CBD5E1] px-2 py-1.5"
                >
                  <option value="">{locale === 'ar' ? '— غير محدد —' : '— Any / None —'}</option>
                  {resolved.packaging.map((pk) => (
                    <option key={pk.id} value={pk.id}>
                      {pk.packagingCode} · {pk.netWeightKg}kg
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#475569] mb-1">
                  {locale === 'ar' ? 'المواصفة المجمدة' : 'Frozen Specification'}
                </label>
                <select
                  value={effectiveSpecId}
                  onChange={(e) => setBuilderSpecId(e.target.value)}
                  className="w-full rounded border border-[#CBD5E1] px-2 py-1.5"
                >
                  <option value="">{locale === 'ar' ? '— غير محدد —' : '— None Selected —'}</option>
                  {resolved.specifications.map((sp) => (
                    <option key={sp.id} value={sp.id}>
                      {sp.specCode} v{sp.currentVersionNumber} ({sp.approvalStatus})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {lineSnapshot && (
              <div className="rounded border border-[#CBD5E1] bg-[#F8FAFC] p-3 text-xs space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[#0F172A]">
                    {locale === 'ar' ? 'لقطة سطر التصدير المحفوظة:' : 'Frozen Export Line Snapshot:'}{' '}
                    {lineSnapshot.product.internalCode}
                    {lineSnapshot.variety ? ` / ${lineSnapshot.variety.name}` : ''}
                    {lineSnapshot.grade ? ` / ${lineSnapshot.grade.gradeName}` : ''}
                    {lineSnapshot.size ? ` / ${lineSnapshot.size.sizeCode}` : ''}
                    {lineSnapshot.packaging ? ` / ${lineSnapshot.packaging.name}` : ''}
                  </span>
                  <span className="font-mono text-[11px] text-[#0D9488]">
                    Spec v{lineSnapshot.specSnapshotVersion ?? 'N/A'} ·{' '}
                    {lineSnapshot.packaging
                      ? `${lineSnapshot.packaging.cartonsPerPallet} ctns/plt · ${lineSnapshot.packaging.palletsPer40HC} plt/40HC`
                      : 'Packaging not bound'}
                  </span>
                </div>
                {lineSnapshot.specification && (
                  <p className="text-[11px] text-[#475569]">
                    Locked Tolerances: Decay max {lineSnapshot.specification.maxDecayPct} · Temp{' '}
                    {lineSnapshot.specification.temperatureRequirements} · Destination:{' '}
                    {lineSnapshot.specification.destinationCountry}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'varieties' && (
        <div className="rounded-md border border-[#E2E8F0] bg-white overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold text-[#475569]">
                <th className="px-3.5 py-2.5 text-start">Code</th>
                <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'الصنف' : 'Variety'}</th>
                <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'موسم الحصاد' : 'Harvest Window'}</th>
                <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'الخصائص التجارية' : 'Commercial Characteristics'}</th>
                <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'الأسواق' : 'Target Markets'}</th>
                <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'الحالة' : 'Status'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {resolved.varieties.map((v) => (
                <tr key={v.id}>
                  <td className="px-3.5 py-2.5 font-mono text-[11px]">{v.varietyCode}</td>
                  <td className="px-3 py-2.5 font-semibold text-[#0F172A]">
                    {locale === 'ar' ? v.arabicName : v.name}
                    <div className="text-[11px] font-normal text-[#64748B]">
                      {v.alternativeNames.join(' · ')}
                    </div>
                  </td>
                  <td className="px-3 py-2.5">{v.harvestSeason}</td>
                  <td className="px-3 py-2.5 text-[#334155]">{v.commercialCharacteristics}</td>
                  <td className="px-3 py-2.5">{v.typicalTargetMarkets.join(', ')}</td>
                  <td className="px-3 py-2.5">
                    <ProductStatusLabel status={v.status} locale={locale} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'grades' && (
        <div className="rounded-md border border-[#E2E8F0] bg-white p-4 space-y-3">
          <p className="text-xs text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] rounded px-3 py-2">
            {locale === 'ar'
              ? 'ملاحظة: أنظمة الدرجات غير متكافئة تلقائياً عبر المعايير (مثل Class I مقابل Grade A).'
              : 'Governance Note: Grading schemes are explicitly separated and not assumed interchangeable across commercial or EU standards.'}
          </p>
          <div className="divide-y divide-[#F1F5F9]">
            {resolved.grades.map((g) => (
              <div key={g.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-mono font-semibold text-[#0F2942] me-2">{g.gradeCode}</span>
                  <span className="font-semibold text-[#0F172A]">{g.gradeName}</span>
                  <p className="text-[11px] text-[#475569] mt-0.5">
                    {g.visualCharacteristics} · Tolerances: {g.defectTolerances}
                  </p>
                </div>
                <span className="text-[11px] text-[#64748B] whitespace-nowrap">
                  {g.destinationMarkets.join(' · ')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'sizes' && (
        <div className="rounded-md border border-[#E2E8F0] bg-white overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold text-[#475569]">
                <th className="px-3.5 py-2.5 text-start">Code</th>
                <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'طريقة القياس' : 'Measurement Method'}</th>
                <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'النطاق' : 'Range'}</th>
                <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'الوصف التجاري' : 'Commercial Note'}</th>
                <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'الأسواق' : 'Markets'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {resolved.sizes.map((sz) => (
                <tr key={sz.id}>
                  <td className="px-3.5 py-2.5 font-mono font-semibold">{sz.sizeCode}</td>
                  <td className="px-3 py-2.5">{t.productIntel.sizingMethods[sz.measurementMethod]}</td>
                  <td className="px-3 py-2.5 tabular-nums font-medium">
                    {sz.minValue}–{sz.maxValue} {sz.unitLabel}
                  </td>
                  <td className="px-3 py-2.5 text-[#334155]">{sz.commercialDescription}</td>
                  <td className="px-3 py-2.5">{sz.destinationMarkets.join(', ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'packaging' && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {resolved.packaging.map((pk) => (
            <div key={pk.id} className="rounded-md border border-[#E2E8F0] bg-white p-4 space-y-2 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-mono text-[11px] text-[#0D9488]">{pk.packagingCode}</div>
                  <div className="font-display text-sm font-bold text-[#0F172A]">{pk.name}</div>
                </div>
                <span className="rounded border border-[#CBD5E1] px-2 py-0.5 text-[11px] text-[#334155]">
                  {t.productIntel.packagingTypes[pk.formType]}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#F1F5F9] tabular-nums">
                <div>
                  <div className="text-[11px] text-[#64748B]">Net / Gross</div>
                  <div className="font-semibold">{pk.netWeightKg}kg / {pk.grossWeightKg}kg</div>
                </div>
                <div>
                  <div className="text-[11px] text-[#64748B]">Dimensions</div>
                  <div className="font-semibold">{pk.dimensionsCm} cm</div>
                </div>
                <div>
                  <div className="text-[11px] text-[#64748B]">40ft HC Load</div>
                  <div className="font-semibold">{pk.cartonsPerPallet}×{pk.palletsPer40HC} plts</div>
                </div>
              </div>
              <div className="text-[11px] text-[#475569]">
                {pk.material} · {pk.labelingRequirements}
              </div>
            </div>
          ))}
        </div>
      )}

      {activeTab === 'specifications' && (
        <div className="space-y-3">
          {resolved.specifications.length === 0 ? (
            <div className="rounded-md border border-[#FDE68A] bg-[#FFFBEB] p-4 text-xs text-[#92400E]">
              {locale === 'ar'
                ? 'لا توجد مواصفات معتمدة لهذا المنتج حتى الآن. توجه لصفحة المواصفات لإنشاء مسودة مواصفة.'
                : 'No Product Specifications configured for this SKU yet. Open Product Specifications workspace to author a versioned spec.'}
            </div>
          ) : (
            resolved.specifications.map((sp) => (
              <div key={sp.id} className="rounded-md border border-[#E2E8F0] bg-white p-4 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F1F5F9] pb-2">
                  <div>
                    <div className="font-mono text-[11px] text-[#64748B]">
                      {sp.specCode} · Version {sp.currentVersionNumber} · {sp.destinationCountry}
                    </div>
                    <div className="font-display text-sm font-bold text-[#0F172A]">{sp.title}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <ApprovalStatusTag status={sp.approvalStatus} locale={locale} />
                    <button
                      type="button"
                      onClick={() => onCloneSpec(sp.id)}
                      className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] px-2.5 py-1 text-[11px] font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
                    >
                      <Copy className="h-3 w-3" />
                      <span>{locale === 'ar' ? 'نسخ كإصدار جديد' : 'Clone Draft Version'}</span>
                    </button>
                    {sp.approvalStatus !== 'approved' && (
                      <button
                        type="button"
                        onClick={() => onApproveSpec(sp.id)}
                        className="inline-flex items-center gap-1 rounded bg-[#059669] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#047857]"
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        <span>{t.common.approve}</span>
                      </button>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[11px]">
                  <div>
                    <span className="font-semibold text-[#0F172A]">Maturity & Taste:</span>{' '}
                    <span className="text-[#475569]">{sp.maturity} · {sp.tasteCharacteristics}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-[#0F172A]">Tolerances:</span>{' '}
                    <span className="text-[#475569]">
                      Bruising {sp.maxBruisingPct} · Decay {sp.maxDecayPct} · {sp.defectTolerances}
                    </span>
                  </div>
                  <div>
                    <span className="font-semibold text-[#0F172A]">Cold Chain & MRL:</span>{' '}
                    <span className="text-[#475569]">
                      {sp.temperatureRequirements} · {sp.residueRequirements}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'quality_standards' && (
        <div className="rounded-md border border-[#E2E8F0] bg-white p-4 space-y-3 text-xs">
          <div className="rounded border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-[11px] text-[#475569]">
            {locale === 'ar'
              ? 'معايير الجودة المرجعية أدناه لا تعني حيازة المورد أو المحطة للشهادة تلقائياً.'
              : 'Reference Quality Standards define technical benchmarks only; possession is tracked separately in Certifications.'}
          </div>
          <div className="divide-y divide-[#F1F5F9]">
            {matchingStandards.map((qs) => (
              <div key={qs.id} className="py-2.5">
                <div className="font-semibold text-[#0F172A]">
                  {qs.code} — {qs.name}
                </div>
                <div className="text-[11px] text-[#64748B]">{qs.issuingBody}</div>
                <p className="text-[#475569] mt-1">{qs.scopeDescription}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'certifications' && (
        <div className="rounded-md border border-[#E2E8F0] bg-white divide-y divide-[#F1F5F9] text-xs">
          {matchingCerts.length === 0 ? (
            <div className="p-4 text-[#64748B]">
              {locale === 'ar' ? 'لا توجد شهادات مسجلة مرتبطة بهذا المنتج.' : 'No certification records linked to this product yet.'}
            </div>
          ) : (
            matchingCerts.map((cert) => (
              <div key={cert.id} className="p-3.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-[#0F172A]">
                    {cert.certificationName} — {cert.applicableEntityName}
                  </div>
                  <div className="text-[11px] text-[#64748B] tabular-nums">
                    {t.productIntel.certificationScopes[cert.scope]} · {cert.certificateNumber} · Exp:{' '}
                    {formatDateLabel(cert.expiryDate, locale)}
                  </div>
                </div>
                <CertVerificationTag status={cert.verificationStatus} locale={locale} />
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'market_requirements' && (
        <div className="space-y-3 text-xs">
          {matchingMarkets.length === 0 ? (
            <div className="rounded-md border border-[#E2E8F0] bg-white p-4 text-[#64748B]">
              {locale === 'ar' ? 'لا توجد قواعد سوق مسجلة بعد لهذا المنتج.' : 'No destination market profiles documented for this product yet.'}
            </div>
          ) : (
            matchingMarkets.map((mr) => (
              <div key={mr.id} className="rounded-md border border-[#E2E8F0] bg-white p-4 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-display text-sm font-bold text-[#0F172A]">
                    {mr.destinationCountry} · {t.productIntel.marketRuleTypes[mr.classification]}
                  </div>
                  <RecordProvenanceTag provenance={mr.provenance} locale={locale} />
                </div>
                <div className="text-[11px] text-[#475569]">
                  <strong>Source:</strong> {mr.sourceReference} ·{' '}
                  <strong>Verified:</strong> {mr.lastVerifiedDate ? formatDateLabel(mr.lastVerifiedDate, locale) : 'Unverified / Review Required'}
                </div>
                <p className="text-[#334155]">
                  {mr.residueLimitsNote} · {mr.phytosanitaryRequirements}
                </p>
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'seasonality' && (
        <div className="rounded-md border border-[#E2E8F0] bg-white p-4 space-y-3 text-xs">
          <div className="rounded border border-[#BAE6FD] bg-[#F0F9FF] px-3 py-2 text-[11px] text-[#0369A1]">
            {locale === 'ar'
              ? 'هذه الجداول تمثل نوافذ الإتاحة الزراعية التقديرية ولا تمثل المخزون الفعلي في الثلاجات.'
              : 'Seasonal windows reflect agricultural harvest & export periods only — never confused with live warehouse stock.'}
          </div>
          {matchingSeasons.map((sn) => (
            <div key={sn.id} className="border-t border-[#F1F5F9] pt-2.5 space-y-1">
              <div className="font-semibold text-[#0F172A]">
                {sn.productionRegion} · Harvest M{sn.harvestStartMonth}–M{sn.harvestEndMonth} · Peak: M{sn.peakMonths.join(', M')}
              </div>
              <p className="text-[11px] text-[#475569]">{sn.notes}</p>
            </div>
          ))}
        </div>
      )}

      {activeTab === 'documents' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 text-xs">
          <div className="rounded-md border border-[#E2E8F0] bg-white p-4 space-y-2.5">
            <h3 className="font-display text-sm font-semibold text-[#0F172A]">
              {locale === 'ar' ? 'المستندات الفنية والتعبئة' : 'Technical Documents & Spec Sheets'}
            </h3>
            {matchingDocs.length === 0 ? (
              <p className="text-[#64748B]">No documents attached.</p>
            ) : (
              matchingDocs.map((doc) => (
                <div key={doc.id} className="flex items-center justify-between border-t border-[#F1F5F9] pt-2">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-[#0D9488]" />
                    <div>
                      <div className="font-medium text-[#0F172A]">{doc.title}</div>
                      <div className="text-[11px] text-[#64748B] font-mono">
                        {doc.fileName} · {doc.versionLabel}
                      </div>
                    </div>
                  </div>
                  <RecordProvenanceTag provenance={doc.provenance} locale={locale} />
                </div>
              ))
            )}
          </div>
          <div className="rounded-md border border-[#E2E8F0] bg-white p-4 space-y-2.5">
            <h3 className="font-display text-sm font-semibold text-[#0F172A]">
              {locale === 'ar' ? 'الصور المرجعية للمنتج' : 'Visual Reference Assets'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {matchingImages.map((img) => (
                <div key={img.id} className="rounded border border-[#E2E8F0] p-2 space-y-1.5">
                  <ProductThumbnail src={img.imageUrl} alt={img.title} className="h-28 w-full" />
                  <div className="font-medium text-[#0F172A]">{img.title}</div>
                  <div className="text-[11px] text-[#64748B]">{img.caption}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'history' && (
        <div className="rounded-md border border-[#E2E8F0] bg-white p-4 space-y-2.5 text-xs">
          <div className="flex items-center gap-2 border-b border-[#F1F5F9] pb-2">
            <History className="h-4 w-4 text-[#0D9488]" />
            <h3 className="font-display text-sm font-semibold text-[#0F172A]">
              {locale === 'ar' ? 'سجل التغييرات والاعتمادات' : 'Product Lifecycle & Governance Audit Trail'}
            </h3>
          </div>
          <div className="divide-y divide-[#F1F5F9]">
            {matchingHistory.length === 0 ? (
              <p className="py-2 text-[#64748B]">No recent events recorded for this SKU.</p>
            ) : (
              matchingHistory.map((h) => (
                <div key={h.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <Lock className="h-3 w-3 text-[#64748B]" />
                      <span className="font-mono text-[11px] font-semibold text-[#0F2942]">
                        {h.action}
                      </span>
                      <span className="text-[#64748B]">by {h.actor}</span>
                    </div>
                    <p className="text-[#334155] mt-0.5">{h.summary}</p>
                  </div>
                  <span className="text-[11px] text-[#64748B] tabular-nums">
                    {formatDateLabel(h.timestampIso.slice(0, 10), locale)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </ProductModuleShell>
  );
}
