import { AlertTriangle, Layers, Plus, X } from 'lucide-react';
import * as React from 'react';
import { useState } from 'react';
import { getTranslations } from '../../i18n';
import { ProductCatalogState } from '../../services/productCatalogService';
import { Locale } from '../../types/domain';
import { ModuleId } from '../../types/navigation';
import { GradeSchemeStandardType, ProductGrade } from '../../types/productCatalog';
import {
  ProductModuleShell,
  ProductStatusLabel,
  RecordProvenanceTag,
} from './ProductModuleShell';

interface ProductGradesPageProps {
  locale: Locale;
  state: ProductCatalogState;
  onNavigate: (id: ModuleId) => void;
  onAddGrade: (grade: ProductGrade) => void;
}

export function ProductGradesPage({
  locale,
  state,
  onNavigate,
  onAddGrade,
}: ProductGradesPageProps) {
  const t = getTranslations(locale);
  const [selectedSchemeId, setSelectedSchemeId] = useState<string>('all');
  const [modalOpen, setModalOpen] = useState(false);

  const [schemeId, setSchemeId] = useState<string>(state.gradingSchemes[0]?.id ?? 'gs-eu-citrus');
  const [gradeCode, setGradeCode] = useState('');
  const [gradeName, setGradeName] = useState('');
  const [standardType, setStandardType] = useState<GradeSchemeStandardType>('class_i');
  const [visualCharacteristics, setVisualCharacteristics] = useState('');
  const [defectTolerances, setDefectTolerances] = useState('');
  const [marketsText, setMarketsText] = useState('European Union, United Kingdom');

  const schemeMap = new Map(state.gradingSchemes.map((s) => [s.id, s]));
  const filteredGrades =
    selectedSchemeId === 'all'
      ? state.grades
      : state.grades.filter((g) => g.schemeId === selectedSchemeId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!gradeName.trim()) return;
    onAddGrade({
      id: `grd-${Date.now()}`,
      tenantId: 'tenant-nile-delta',
      schemeId,
      gradeCode: gradeCode.trim() || `GRD-${state.grades.length + 1}`,
      gradeName: gradeName.trim(),
      standardType,
      description: `${gradeName.trim()} configured under company grading scheme.`,
      visualCharacteristics:
        visualCharacteristics.trim() || 'Uniform shape and cultivar-typical coloration.',
      defectTolerances: defectTolerances.trim() || 'Max 5% minor skin blemishes by count.',
      sizeRequirementsNote: 'Matched to product size brackets.',
      destinationMarkets: marketsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      status: 'active',
    });
    setModalOpen(false);
    setGradeCode('');
    setGradeName('');
  };

  return (
    <ProductModuleShell
      locale={locale}
      activeSubId="pc_grades"
      title={t.modules.pc_grades.title}
      subtitle={t.modules.pc_grades.shortDesc}
      onNavigate={onNavigate}
      actions={
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-md bg-[#0F2942] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#153657] whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{locale === 'ar' ? 'إضافة درجة جودة' : 'Add Grade Definition'}</span>
        </button>
      }
    >
      {/* Explicit Non-Interchangeability Governance Callout */}
      <div className="flex items-start gap-2.5 rounded-md border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-2.5 text-xs text-[#92400E]">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" />
        <div>
          <span className="font-semibold">
            {locale === 'ar' ? 'تنبيه عدم التكافؤ التلقائي:' : 'Non-Interchangeability Rule:'}
          </span>{' '}
          {locale === 'ar'
            ? 'الدرجات مثل Class I و Grade A و Premium تنتمي لأنظمة تدريج مختلفة ولا يجوز افتراض تساويها تلقائياً عند تسعير الأسواق المختلفة.'
            : 'Grades such as Class I, Extra Class, Grade A, and Commercial Premium belong to distinct schemes with differing defect tolerances and effective dates. Never assume automatic equivalence across schemes.'}
        </div>
      </div>

      {/* Grading Schemes Overview */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {state.gradingSchemes.map((sch) => {
          const active = selectedSchemeId === sch.id;
          return (
            <button
              key={sch.id}
              type="button"
              onClick={() => setSelectedSchemeId(active ? 'all' : sch.id)}
              className={
                active
                  ? 'rounded-md border border-[#0D9488] bg-[#F0FDFA] p-3.5 text-start'
                  : 'rounded-md border border-[#E2E8F0] bg-white p-3.5 text-start hover:border-[#94A3B8]'
              }
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-xs font-bold text-[#0F172A] flex items-center gap-1.5">
                  <Layers className="h-3.5 w-3.5 text-[#0D9488]" />
                  <span>{sch.name}</span>
                </span>
                <RecordProvenanceTag provenance={sch.provenance} locale={locale} />
              </div>
              <div className="mt-1 text-[11px] text-[#475569]">{sch.regulatoryOrCommercialRef}</div>
              <div className="mt-1 text-[11px] text-[#64748B]">
                Effective: {sch.effectiveFrom} · {sch.destinationApplicability.join(', ')}
              </div>
            </button>
          );
        })}
      </div>

      {/* Grades Table */}
      <div className="overflow-x-auto rounded-md border border-[#E2E8F0] bg-white">
        <table className="w-full text-start text-xs">
          <thead>
            <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold text-[#475569]">
              <th className="px-3.5 py-2.5 text-start">Code</th>
              <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'الدرجة والنوع' : 'Grade & Standard Type'}</th>
              <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'نظام التدريج' : 'Grading Scheme'}</th>
              <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'الصفات الظاهرية' : 'Visual Traits'}</th>
              <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'حدود العيوب المسموحة' : 'Defect Tolerances'}</th>
              <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'الأسواق' : 'Markets'}</th>
              <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'الحالة' : 'Status'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9]">
            {filteredGrades.map((grd) => {
              const sch = schemeMap.get(grd.schemeId);
              return (
                <tr key={grd.id} className="hover:bg-[#F8FAFC]">
                  <td className="px-3.5 py-2.5 font-mono text-[11px] font-semibold text-[#0F2942]">
                    {grd.gradeCode}
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="font-semibold text-[#0F172A]">{grd.gradeName}</div>
                    <div className="text-[11px] text-[#64748B]">
                      {t.productIntel.gradingTypes[grd.standardType]}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-[#334155]">{sch?.name}</td>
                  <td className="px-3 py-2.5 max-w-xs text-[#475569]">{grd.visualCharacteristics}</td>
                  <td className="px-3 py-2.5 max-w-xs text-[#475569]">{grd.defectTolerances}</td>
                  <td className="px-3 py-2.5 text-[11px] text-[#475569]">
                    {grd.destinationMarkets.join(', ')}
                  </td>
                  <td className="px-3 py-2.5">
                    <ProductStatusLabel status={grd.status} locale={locale} />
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
                {locale === 'ar' ? 'إضافة تعريف درجة جودة' : 'Add Grade Definition'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 text-[#64748B]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-4 space-y-3 text-xs">
              <div>
                <label className="block font-medium mb-1">Grading Scheme</label>
                <select
                  value={schemeId}
                  onChange={(e) => setSchemeId(e.target.value)}
                  className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                >
                  {state.gradingSchemes.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Grade Code</label>
                  <input
                    type="text"
                    value={gradeCode}
                    onChange={(e) => setGradeCode(e.target.value)}
                    placeholder="PREM-A"
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Standard Type</label>
                  <select
                    value={standardType}
                    onChange={(e) => setStandardType(e.target.value as GradeSchemeStandardType)}
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                  >
                    {Object.entries(t.productIntel.gradingTypes).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-medium mb-1">Grade Name *</label>
                <input
                  required
                  type="text"
                  value={gradeName}
                  onChange={(e) => setGradeName(e.target.value)}
                  placeholder="Premium Retail Grade A"
                  className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Visual Characteristics</label>
                <input
                  type="text"
                  value={visualCharacteristics}
                  onChange={(e) => setVisualCharacteristics(e.target.value)}
                  className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Defect Tolerances</label>
                <input
                  type="text"
                  value={defectTolerances}
                  onChange={(e) => setDefectTolerances(e.target.value)}
                  className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Destination Markets (comma-separated)</label>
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
