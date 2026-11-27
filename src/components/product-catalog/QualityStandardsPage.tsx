import { BadgeCheck, Info } from 'lucide-react';
import { getTranslations } from '../../i18n';
import { ProductCatalogState } from '../../services/productCatalogService';
import { Locale } from '../../types/domain';
import { ModuleId } from '../../types/navigation';
import { ProductModuleShell, RecordProvenanceTag } from './ProductModuleShell';

interface QualityStandardsPageProps {
  locale: Locale;
  state: ProductCatalogState;
  onNavigate: (id: ModuleId) => void;
}

export function QualityStandardsPage({
  locale,
  state,
  onNavigate,
}: QualityStandardsPageProps) {
  const t = getTranslations(locale);
  const catMap = new Map(state.categories.map((c) => [c.id, c]));

  return (
    <ProductModuleShell
      locale={locale}
      activeSubId="pc_quality_standards"
      title={t.modules.pc_quality_standards.title}
      subtitle={t.modules.pc_quality_standards.shortDesc}
      onNavigate={onNavigate}
      actions={
        <button
          type="button"
          onClick={() => onNavigate('pc_certifications')}
          className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] whitespace-nowrap shrink-0"
        >
          <span>{locale === 'ar' ? 'عرض الشهادات الفعلية' : 'View Active Certifications'}</span>
        </button>
      }
    >
      <div className="flex items-start gap-2.5 rounded-md border border-[#BAE6FD] bg-[#F0F9FF] px-3.5 py-2.5 text-xs text-[#0369A1]">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          {locale === 'ar'
            ? 'فصل الحوكمة: هذه القائمة مرجع لمعايير الجودة المعتمدة ولا تعني امتلاك أي مزرعة أو محطة تعبئة للشهادة تلقائياً.'
            : 'Separation Rule: Quality Standards listed here are technical reference benchmarks only. Actual farm, packhouse, and shipment certificate holdings are verified separately under Certifications.'}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {state.qualityStandards.map((qs) => (
          <div
            key={qs.id}
            className="rounded-md border border-[#E2E8F0] bg-white p-4 space-y-2.5 text-xs"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <BadgeCheck className="h-4 w-4 shrink-0 text-[#0D9488]" />
                <div>
                  <div className="font-mono text-[11px] font-semibold text-[#0F2942]">
                    {qs.code}
                  </div>
                  <h3 className="font-display text-sm font-bold text-[#0F172A]">{qs.name}</h3>
                </div>
              </div>
              <RecordProvenanceTag provenance={qs.provenance} locale={locale} />
            </div>
            <div className="text-[11px] font-medium text-[#475569]">
              {locale === 'ar' ? 'الجهة المصدرة:' : 'Issuing Body:'} {qs.issuingBody}
            </div>
            <p className="text-[#334155]">{qs.scopeDescription}</p>
            <div className="pt-2 border-t border-[#F1F5F9] text-[11px] text-[#64748B]">
              <div>
                <strong>{locale === 'ar' ? 'الفئات المطبقة:' : 'Applicable Categories:'}</strong>{' '}
                {qs.applicableCategoryIds
                  .map((cid) => catMap.get(cid)?.name ?? cid)
                  .join(' · ')}
              </div>
              <div className="mt-0.5">{qs.referenceNote}</div>
            </div>
          </div>
        ))}
      </div>
    </ProductModuleShell>
  );
}
