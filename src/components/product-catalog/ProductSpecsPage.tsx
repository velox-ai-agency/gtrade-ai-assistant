import {
  CheckCircle2,
  ClipboardList,
  Copy,
  History,
  Lock,
  Plus,
  ShieldAlert,
  X,
} from 'lucide-react';
import * as React from 'react';
import { useMemo, useState } from 'react';
import { getTranslations } from '../../i18n';
import { formatDateLabel } from '../../lib/utils';
import { ProductCatalogState } from '../../services/productCatalogService';
import { getActiveCompanyId } from '../../services/companyContext';
import { Locale } from '../../types/domain';
import { ModuleId } from '../../types/navigation';
import { ProductSpecification } from '../../types/productCatalog';
import {
  ApprovalStatusTag,
  ProductModuleShell,
  RecordProvenanceTag,
} from './ProductModuleShell';

interface ProductSpecsPageProps {
  locale: Locale;
  state: ProductCatalogState;
  selectedSpecId: string;
  onSelectSpecId: (id: string) => void;
  onNavigate: (id: ModuleId) => void;
  onCloneSpecToNewVersion: (specId: string) => void;
  onApproveSpec: (specId: string) => void;
  onCreateDraftSpec: (spec: ProductSpecification) => void;
  onUpdateDraftSpec: (specId: string, patch: Partial<ProductSpecification>) => void;
}

export function ProductSpecsPage({
  locale,
  state,
  selectedSpecId,
  onSelectSpecId,
  onNavigate,
  onCloneSpecToNewVersion,
  onApproveSpec,
  onCreateDraftSpec,
  onUpdateDraftSpec,
}: ProductSpecsPageProps) {
  const t = getTranslations(locale);
  const [modalOpen, setModalOpen] = useState(false);

  const [newProdId, setNewProdId] = useState(state.products[7]?.id ?? state.products[0]?.id ?? 'prod-strawberry');
  const [newTitle, setNewTitle] = useState('');
  const [newCountry, setNewCountry] = useState('United Kingdom');
  const [newTemp, setNewTemp] = useState('+1.0°C to +2.0°C');
  const [newDecayMax, setNewDecayMax] = useState('0.5%');
  const [newMaturity, setNewMaturity] = useState('Min 8.5° Brix · Uniform export color');

  const productMap = useMemo(
    () => new Map(state.products.map((p) => [p.id, p])),
    [state.products]
  );

  const activeSpec =
    state.specifications.find((s) => s.id === selectedSpecId) ?? state.specifications[0];
  const specVersions = state.specificationVersions.filter(
    (v) => v.specificationId === activeSpec?.id
  );

  const isLocked = activeSpec?.approvalStatus === 'approved';

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const now = new Date().toISOString().slice(0, 10);
    const matchedGrade = state.grades[0]?.id ?? 'grd-class-i';
    const matchedSize =
      state.sizes.find((s) => s.productId === newProdId)?.id ?? state.sizes[0]?.id ?? '';
    const matchedPack =
      state.packagingConfigs.find((p) => p.productId === newProdId)?.id ??
      state.packagingConfigs[0]?.id ??
      '';

    onCreateDraftSpec({
      id: `spec-${Date.now()}`,
      tenantId: 'ten-001',
      erpCompanyId: getActiveCompanyId(),
      specCode: `SPEC-${String(state.specifications.length + 1).padStart(3, '0')}`,
      title: newTitle.trim(),
      productId: newProdId,
      varietyId: state.varieties.find((v) => v.productId === newProdId)?.id ?? null,
      gradeId: matchedGrade,
      sizeId: matchedSize,
      packagingId: matchedPack,
      destinationCountry: newCountry,
      buyerName: null,
      effectiveDate: now,
      expirationDate: null,
      currentVersionNumber: 1,
      approvalStatus: 'draft',
      lockedAgainstSilentOverwrite: true,
      appearance: 'Clean, sound, free from visible soil or disease.',
      color: 'Cultivar typical export color.',
      shape: 'Well-formed without severe deformation.',
      maturity: newMaturity,
      firmness: 'Firm and transport-resilient.',
      tasteCharacteristics: 'Balanced Brix/acid ratio.',
      sizeRangeLabel: 'Matched to catalog size bracket',
      weightRangeLabel: 'Within pack net weight tolerance',
      defectTolerances: 'Minor surface defects <5% by count',
      maxBruisingPct: '2.0%',
      maxDecayPct: newDecayMax,
      foreignMaterialTolerance: '0% (Zero Tolerance)',
      residueRequirements: 'EU/UK MRL compliant (<100% EU MRL, <5 actives)',
      temperatureRequirements: newTemp,
      shelfLife: '14–30 days cold chain dependent',
      packagingRequirements: 'Export ventilated carton with traceability label.',
      labelingRequirements: 'Lot #, GGN, Origin, Packer ID.',
      attachedDocumentIds: [],
      provenance: 'company_defined',
      createdAt: now,
      updatedAt: now,
    });
    setModalOpen(false);
    setNewTitle('');
  };

  return (
    <ProductModuleShell
      locale={locale}
      activeSubId="pc_specifications"
      title={t.modules.pc_specifications.title}
      subtitle={t.modules.pc_specifications.shortDesc}
      onNavigate={onNavigate}
      actions={
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-md bg-[#0F2942] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#153657] whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{locale === 'ar' ? 'إنشاء مسودة مواصفة' : 'New Draft Spec'}</span>
        </button>
      }
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left List of Specifications */}
        <div className="lg:col-span-4 rounded-md border border-[#E2E8F0] bg-white divide-y divide-[#F1F5F9]">
          <div className="px-3.5 py-2.5 bg-[#F8FAFC] text-[11px] font-semibold text-[#475569] flex items-center justify-between">
            <span>{locale === 'ar' ? 'قائمة المواصفات' : 'Specification Registry'}</span>
            <span className="tabular-nums">{state.specifications.length}</span>
          </div>
          {state.specifications.map((sp) => {
            const prod = productMap.get(sp.productId);
            const active = sp.id === activeSpec?.id;
            return (
              <button
                key={sp.id}
                type="button"
                onClick={() => onSelectSpecId(sp.id)}
                className={
                  active
                    ? 'w-full p-3.5 text-start bg-[#F0FDFA]'
                    : 'w-full p-3.5 text-start hover:bg-[#F8FAFC]'
                }
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold text-[#0F2942]">
                    {sp.specCode} · v{sp.currentVersionNumber}
                  </span>
                  <ApprovalStatusTag status={sp.approvalStatus} locale={locale} />
                </div>
                <div className="mt-1 text-xs font-semibold text-[#0F172A]">{sp.title}</div>
                <div className="mt-0.5 text-[11px] text-[#64748B]">
                  {prod ? (locale === 'ar' ? prod.arabicName : prod.name) : sp.productId} ·{' '}
                  {sp.destinationCountry}
                </div>
              </button>
            );
          })}
        </div>

        {/* Right Detailed Specification Sheet + Version Control */}
        {activeSpec && (
          <div className="lg:col-span-8 space-y-4">
            <div className="rounded-md border border-[#E2E8F0] bg-white p-4 space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between border-b border-[#F1F5F9] pb-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="font-mono font-semibold text-[#0F2942]">
                      {activeSpec.specCode} (v{activeSpec.currentVersionNumber})
                    </span>
                    <ApprovalStatusTag status={activeSpec.approvalStatus} locale={locale} />
                    <RecordProvenanceTag provenance={activeSpec.provenance} locale={locale} />
                  </div>
                  <h2 className="mt-1 font-display text-base font-bold text-[#0F172A]">
                    {activeSpec.title}
                  </h2>
                  <p className="text-[11px] text-[#64748B]">
                    Destination: {activeSpec.destinationCountry}
                    {activeSpec.buyerName ? ` · Buyer: ${activeSpec.buyerName}` : ''} · Effective:{' '}
                    {formatDateLabel(activeSpec.effectiveDate, locale)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onCloneSpecToNewVersion(activeSpec.id)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] whitespace-nowrap"
                  >
                    <Copy className="h-3.5 w-3.5 text-[#0D9488]" />
                    <span>{locale === 'ar' ? 'استنساخ لإصدار جديد' : 'Clone to New Version'}</span>
                  </button>
                  {activeSpec.approvalStatus !== 'approved' && (
                    <button
                      type="button"
                      onClick={() => onApproveSpec(activeSpec.id)}
                      className="inline-flex items-center gap-1.5 rounded-md bg-[#059669] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#047857] whitespace-nowrap"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>{locale === 'ar' ? 'اعتماد وتأمين المواصفة' : 'Approve & Lock Spec'}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Lock Notice */}
              {isLocked ? (
                <div className="flex items-start gap-2 rounded border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-2 text-[11px] text-[#065F46]">
                  <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    {locale === 'ar'
                      ? 'هذه المواصفة معتمدة ومؤمنة ضد التعديل الصامت أو الكتابة التلقائية من الذكاء الاصطناعي. لإنشاء تعديل جديد، استخدم "استنساخ لإصدار جديد".'
                      : 'Approved Specification Lock Active: Existing fields are read-only and protected against silent AI or user overwrites. Click "Clone to New Version" to create an editable draft revision.'}
                  </span>
                </div>
              ) : (
                <div className="flex items-start gap-2 rounded border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-[11px] text-[#92400E]">
                  <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    {locale === 'ar'
                      ? 'مسودة مواصفة قابلة للتعديل قبل الاعتماد النهائي.'
                      : 'Draft Revision Editable: You can refine temperature or decay tolerances below before approving.'}
                  </span>
                </div>
              )}

              {/* Structured Tolerance Sections */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
                <div className="space-y-2">
                  <div className="font-semibold text-[#0F172A] flex items-center gap-1.5">
                    <ClipboardList className="h-3.5 w-3.5 text-[#0D9488]" />
                    <span>{locale === 'ar' ? 'الجودة والنضج والمظهر' : 'Quality, Maturity & Appearance'}</span>
                  </div>
                  <div className="space-y-1.5 text-[11px]">
                    <div>
                      <span className="text-[#64748B]">Appearance:</span>{' '}
                      <span className="text-[#0F172A]">{activeSpec.appearance}</span>
                    </div>
                    <div>
                      <span className="text-[#64748B]">Color & Shape:</span>{' '}
                      <span className="text-[#0F172A]">{activeSpec.color} · {activeSpec.shape}</span>
                    </div>
                    <div>
                      <span className="text-[#64748B]">Maturity:</span>{' '}
                      <span className="text-[#0F172A]">{activeSpec.maturity}</span>
                    </div>
                    <div>
                      <span className="text-[#64748B]">Taste & Firmness:</span>{' '}
                      <span className="text-[#0F172A]">{activeSpec.tasteCharacteristics} · {activeSpec.firmness}</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="font-semibold text-[#0F172A]">
                    {locale === 'ar' ? 'حدود العيوب وسلسلة التبريد' : 'Defect Tolerances, MRL & Cold Chain'}
                  </div>
                  <div className="space-y-1.5 text-[11px]">
                    <div>
                      <span className="text-[#64748B]">Bruising / Decay Max:</span>{' '}
                      <span className="font-semibold text-[#0F172A]">
                        {activeSpec.maxBruisingPct} bruising · {activeSpec.maxDecayPct} decay
                      </span>
                    </div>
                    <div>
                      <span className="text-[#64748B]">Foreign Material:</span>{' '}
                      <span className="text-[#0F172A]">{activeSpec.foreignMaterialTolerance}</span>
                    </div>
                    <div>
                      <span className="text-[#64748B]">Residue / MRL:</span>{' '}
                      <span className="text-[#0F172A]">{activeSpec.residueRequirements}</span>
                    </div>
                    <div>
                      <span className="text-[#64748B]">Temperature & Shelf Life:</span>{' '}
                      {isLocked ? (
                        <span className="font-semibold text-[#0F172A]">
                          {activeSpec.temperatureRequirements} · {activeSpec.shelfLife}
                        </span>
                      ) : (
                        <input
                          type="text"
                          value={activeSpec.temperatureRequirements}
                          onChange={(e) =>
                            onUpdateDraftSpec(activeSpec.id, {
                              temperatureRequirements: e.target.value,
                            })
                          }
                          className="mt-1 w-full rounded border border-[#CBD5E1] px-2 py-1 text-xs"
                        />
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="border-t border-[#F1F5F9] pt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px]">
                <div>
                  <span className="font-semibold text-[#0F172A]">Packaging Requirement:</span>{' '}
                  <span className="text-[#475569]">{activeSpec.packagingRequirements}</span>
                </div>
                <div>
                  <span className="font-semibold text-[#0F172A]">Labeling Requirement:</span>{' '}
                  <span className="text-[#475569]">{activeSpec.labelingRequirements}</span>
                </div>
              </div>
            </div>

            {/* Version History */}
            <div className="rounded-md border border-[#E2E8F0] bg-white p-4 space-y-2.5 text-xs">
              <div className="flex items-center gap-2 border-b border-[#F1F5F9] pb-2">
                <History className="h-4 w-4 text-[#0D9488]" />
                <h3 className="font-display text-sm font-semibold text-[#0F172A]">
                  {locale === 'ar' ? 'سجل إصدارات المواصفة' : 'Specification Version History'}
                </h3>
              </div>
              <div className="divide-y divide-[#F1F5F9]">
                {specVersions.length === 0 ? (
                  <p className="py-2 text-[#64748B]">Version 1 initial snapshot.</p>
                ) : (
                  specVersions.map((ver) => (
                    <div key={ver.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-semibold text-[#0F2942] me-2">
                          v{ver.versionNumber}
                        </span>
                        <span className="text-[#0F172A]">{ver.changeSummary}</span>
                        <span className="text-[11px] text-[#64748B] ms-2">by {ver.changedBy}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <ApprovalStatusTag status={ver.approvalStatus} locale={locale} />
                        <span className="text-[11px] text-[#64748B] tabular-nums">
                          {formatDateLabel(ver.createdAt.slice(0, 10), locale)}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-lg rounded-md border border-[#E2E8F0] bg-white shadow-lg">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
              <h2 className="font-display text-sm font-bold text-[#0F172A]">
                {locale === 'ar' ? 'إنشاء مسودة مواصفة تصدير' : 'Create Draft Product Specification'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 text-[#64748B]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateSubmit} className="p-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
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
                  <label className="block font-medium mb-1">Destination Country</label>
                  <input
                    type="text"
                    value={newCountry}
                    onChange={(e) => setNewCountry(e.target.value)}
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium mb-1">Specification Title *</label>
                <input
                  required
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Fresh Strawberries UK Air-Freight Class I Spec"
                  className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Temperature Range</label>
                  <input
                    type="text"
                    value={newTemp}
                    onChange={(e) => setNewTemp(e.target.value)}
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Max Decay Tolerance</label>
                  <input
                    type="text"
                    value={newDecayMax}
                    onChange={(e) => setNewDecayMax(e.target.value)}
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium mb-1">Maturity / Brix Spec</label>
                <input
                  type="text"
                  value={newMaturity}
                  onChange={(e) => setNewMaturity(e.target.value)}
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
                  {locale === 'ar' ? 'إنشاء كمسودة' : 'Save Draft'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </ProductModuleShell>
  );
}
