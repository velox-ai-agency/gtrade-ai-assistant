import { AlertTriangle, CheckCircle2, Globe, Plus, X } from 'lucide-react';
import * as React from 'react';
import { useMemo, useState } from 'react';
import { getTranslations } from '../../i18n';
import { getActiveCompanyId } from '../../services/companyContext';
import { formatDateLabel } from '../../lib/utils';
import { ProductCatalogState } from '../../services/productCatalogService';
import { Locale } from '../../types/domain';
import { ModuleId } from '../../types/navigation';
import {
  MarketRequirement,
  MarketRequirementClassification,
} from '../../types/productCatalog';
import {
  ProductModuleShell,
  RecordProvenanceTag,
} from './ProductModuleShell';

interface MarketRequirementsPageProps {
  locale: Locale;
  state: ProductCatalogState;
  onNavigate: (id: ModuleId) => void;
  onAddMarketRequirement: (req: MarketRequirement) => void;
  onVerifyMarketRequirement: (reqId: string) => void;
}

export function MarketRequirementsPage({
  locale,
  state,
  onNavigate,
  onAddMarketRequirement,
  onVerifyMarketRequirement,
}: MarketRequirementsPageProps) {
  const t = getTranslations(locale);
  const [classFilter, setClassFilter] = useState<string>('all');
  const [countryFilter, setCountryFilter] = useState<string>('all');
  const [modalOpen, setModalOpen] = useState(false);

  const [destinationCountry, setDestinationCountry] = useState('Saudi Arabia');
  const [productId, setProductId] = useState(state.products[0]?.id ?? 'prod-orange');
  const [classification, setClassification] =
    useState<MarketRequirementClassification>('official_regulatory');
  const [sizeSummary, setSizeSummary] = useState('Counts 48 / 56 / 64 / 72 preferred');
  const [packagingSummary, setPackagingSummary] = useState('15kg ventilated telescopic carton');
  const [residueLimitsNote, setResidueLimitsNote] = useState('SFDA pesticide residue limits');
  const [phytosanitaryRequirements, setPhytosanitaryRequirements] = useState(
    'Phytosanitary Certificate + Cold treatment if mandated'
  );
  const [sourceReference, setSourceReference] = useState(
    'SFDA / Egyptian Agricultural Quarantine Export Protocol'
  );

  const productMap = useMemo(
    () => new Map(state.products.map((p) => [p.id, p])),
    [state.products]
  );

  const countries = useMemo(
    () => Array.from(new Set(state.marketRequirements.map((m) => m.destinationCountry))),
    [state.marketRequirements]
  );

  const filtered = useMemo(() => {
    return state.marketRequirements.filter((mr) => {
      if (classFilter !== 'all' && mr.classification !== classFilter) return false;
      if (countryFilter !== 'all' && mr.destinationCountry !== countryFilter) return false;
      return true;
    });
  }, [state.marketRequirements, classFilter, countryFilter]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!destinationCountry.trim()) return;
    const now = new Date().toISOString().slice(0, 10);
    onAddMarketRequirement({
      id: `mr-${Date.now()}`,
      tenantId: 'ten-001',
      erpCompanyId: getActiveCompanyId(),
      destinationCountry: destinationCountry.trim(),
      productId,
      varietyId: null,
      gradeId: null,
      sizeSummary,
      packagingSummary,
      qualityStandardsRequired: ['Phytosanitary Compliance'],
      residueLimitsNote,
      labelingRequirements: 'Arabic & English origin, lot number, pack date',
      phytosanitaryRequirements,
      requiredDocuments: ['Phytosanitary Certificate', 'Certificate of Origin', 'Invoice'],
      temperatureConditions: '+2°C to +4°C',
      classification,
      sourceReference,
      lastVerifiedDate: null,
      effectiveDate: now,
      versionNumber: 1,
      provenance:
        classification === 'official_regulatory' ? 'external_reference' : 'company_defined',
    });
    setModalOpen(false);
  };

  return (
    <ProductModuleShell
      locale={locale}
      activeSubId="pc_market_requirements"
      title={t.modules.pc_market_requirements.title}
      subtitle={t.modules.pc_market_requirements.shortDesc}
      onNavigate={onNavigate}
      actions={
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-md bg-[#0F2942] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#153657] whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{locale === 'ar' ? 'إضافة متطلب سوق' : 'Add Market Rule'}</span>
        </button>
      }
    >
      <div className="rounded-md border border-[#E2E8F0] bg-white p-3.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={countryFilter}
            onChange={(e) => setCountryFilter(e.target.value)}
            className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="all">{locale === 'ar' ? 'كل الأسواق' : 'All Destinations'}</option>
            {countries.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="all">{locale === 'ar' ? 'كل التصنيفات' : 'All Classifications'}</option>
            <option value="official_regulatory">
              {t.productIntel.marketRuleTypes.official_regulatory}
            </option>
            <option value="buyer_specific">
              {t.productIntel.marketRuleTypes.buyer_specific}
            </option>
            <option value="company_preference">
              {t.productIntel.marketRuleTypes.company_preference}
            </option>
          </select>
        </div>
        <span className="text-[11px] text-[#64748B]">
          {locale === 'ar'
            ? 'يتم التمييز صراحةً بين اللوائح الرسمية ومتطلبات المشترين وتفضيلات الشركة.'
            : 'Explicitly separates Official Regulatory rules, Buyer-Specific mandates, and Company Preferences.'}
        </span>
      </div>

      <div className="space-y-3">
        {filtered.map((mr) => {
          const prod = productMap.get(mr.productId);
          return (
            <div
              key={mr.id}
              className="rounded-md border border-[#E2E8F0] bg-white p-4 space-y-3 text-xs"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between border-b border-[#F1F5F9] pb-2.5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Globe className="h-4 w-4 text-[#0D9488]" />
                    <span className="font-display text-sm font-bold text-[#0F172A]">
                      {mr.destinationCountry}
                    </span>
                    <span className="text-[#CBD5E1]">·</span>
                    <span className="font-semibold text-[#0F2942]">
                      {prod ? (locale === 'ar' ? prod.arabicName : prod.name) : mr.productId}
                    </span>
                    <span className="rounded border border-[#CBD5E1] bg-[#F8FAFC] px-2 py-0.5 text-[11px] font-medium text-[#334155]">
                      {t.productIntel.marketRuleTypes[mr.classification]}
                    </span>
                    <RecordProvenanceTag provenance={mr.provenance} locale={locale} />
                  </div>
                  <div className="mt-1 text-[11px] text-[#64748B]">
                    <strong>Source Reference:</strong> {mr.sourceReference} ·{' '}
                    <strong>Effective:</strong> {formatDateLabel(mr.effectiveDate, locale)} ·{' '}
                    <strong>Version:</strong> v{mr.versionNumber}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {mr.lastVerifiedDate ? (
                    <span className="inline-flex items-center gap-1 rounded border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-1 text-[11px] font-medium text-[#065F46] tabular-nums">
                      <CheckCircle2 className="h-3 w-3" />
                      <span>Verified {formatDateLabel(mr.lastVerifiedDate, locale)}</span>
                    </span>
                  ) : (
                    <>
                      <span className="inline-flex items-center gap-1 rounded border border-[#FDE68A] bg-[#FFFBEB] px-2 py-1 text-[11px] font-medium text-[#92400E]">
                        <AlertTriangle className="h-3 w-3" />
                        <span>Unverified Date</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => onVerifyMarketRequirement(mr.id)}
                        className="rounded bg-[#0F2942] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#153657] whitespace-nowrap"
                      >
                        {locale === 'ar' ? 'تأكيد التحقق اليوم' : 'Mark Verified Today'}
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-[11px]">
                <div>
                  <div className="font-semibold text-[#0F172A]">Sizing & Packaging</div>
                  <div className="text-[#475569] mt-0.5">
                    {mr.sizeSummary} · {mr.packagingSummary}
                  </div>
                </div>
                <div>
                  <div className="font-semibold text-[#0F172A]">MRL & Phytosanitary</div>
                  <div className="text-[#475569] mt-0.5">
                    {mr.residueLimitsNote} · {mr.phytosanitaryRequirements}
                  </div>
                </div>
                <div>
                  <div className="font-semibold text-[#0F172A]">Documents & Cold Chain</div>
                  <div className="text-[#475569] mt-0.5">
                    {mr.requiredDocuments.join(', ')} · {mr.temperatureConditions}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-lg rounded-md border border-[#E2E8F0] bg-white shadow-lg">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
              <h2 className="font-display text-sm font-bold text-[#0F172A]">
                {locale === 'ar' ? 'إضافة متطلبات سوق تصديري' : 'Add Destination Market Requirement'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 text-[#64748B]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Destination Country *</label>
                  <input
                    required
                    type="text"
                    value={destinationCountry}
                    onChange={(e) => setDestinationCountry(e.target.value)}
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                  />
                </div>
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
              </div>
              <div>
                <label className="block font-medium mb-1">Requirement Classification</label>
                <select
                  value={classification}
                  onChange={(e) =>
                    setClassification(e.target.value as MarketRequirementClassification)
                  }
                  className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                >
                  <option value="official_regulatory">
                    {t.productIntel.marketRuleTypes.official_regulatory}
                  </option>
                  <option value="buyer_specific">
                    {t.productIntel.marketRuleTypes.buyer_specific}
                  </option>
                  <option value="company_preference">
                    {t.productIntel.marketRuleTypes.company_preference}
                  </option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Size Summary</label>
                  <input
                    type="text"
                    value={sizeSummary}
                    onChange={(e) => setSizeSummary(e.target.value)}
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Packaging Summary</label>
                  <input
                    type="text"
                    value={packagingSummary}
                    onChange={(e) => setPackagingSummary(e.target.value)}
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium mb-1">MRL / Residue Notes</label>
                <input
                  type="text"
                  value={residueLimitsNote}
                  onChange={(e) => setResidueLimitsNote(e.target.value)}
                  className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Phytosanitary Requirements</label>
                <input
                  type="text"
                  value={phytosanitaryRequirements}
                  onChange={(e) => setPhytosanitaryRequirements(e.target.value)}
                  className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Source Citation / Reference</label>
                <input
                  type="text"
                  value={sourceReference}
                  onChange={(e) => setSourceReference(e.target.value)}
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
