import { FileBadge, Plus, X } from 'lucide-react';
import * as React from 'react';
import { useMemo, useState } from 'react';
import { getTranslations } from '../../i18n';
import { getActiveCompanyId } from '../../services/companyContext';
import { formatDateLabel } from '../../lib/utils';
import { ProductCatalogState } from '../../services/productCatalogService';
import { Locale } from '../../types/domain';
import { ModuleId } from '../../types/navigation';
import { CertificationRecord, CertificationScope } from '../../types/productCatalog';
import {
  CertVerificationTag,
  ProductModuleShell,
  RecordProvenanceTag,
} from './ProductModuleShell';

interface CertificationsPageProps {
  locale: Locale;
  state: ProductCatalogState;
  onNavigate: (id: ModuleId) => void;
  onAddCertification: (cert: CertificationRecord) => void;
}

export function CertificationsPage({
  locale,
  state,
  onNavigate,
  onAddCertification,
}: CertificationsPageProps) {
  const t = getTranslations(locale);
  const [scopeFilter, setScopeFilter] = useState<string>('all');
  const [modalOpen, setModalOpen] = useState(false);

  const [certTypeId, setCertTypeId] = useState(
    state.certificationTypes[0]?.id ?? 'ct-globalgap'
  );
  const [applicableEntityName, setApplicableEntityName] = useState('');
  const [certificateNumber, setCertificateNumber] = useState('');
  const [issueDate, setIssueDate] = useState('2026-01-15');
  const [expiryDate, setExpiryDate] = useState('2027-01-14');
  const [marketsText, setMarketsText] = useState('European Union, United Kingdom');

  const productMap = useMemo(
    () => new Map(state.products.map((p) => [p.id, p])),
    [state.products]
  );

  const filtered = useMemo(
    () =>
      scopeFilter === 'all'
        ? state.certificationRecords
        : state.certificationRecords.filter((c) => c.scope === scopeFilter),
    [state.certificationRecords, scopeFilter]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!applicableEntityName.trim() || !certificateNumber.trim()) return;
    const cType =
      state.certificationTypes.find((ct) => ct.id === certTypeId) ??
      state.certificationTypes[0];

    onAddCertification({
      id: `cert-${Date.now()}`,
      tenantId: 'ten-001',
      erpCompanyId: getActiveCompanyId(),
      certificationTypeId: cType.id,
      certificationName: cType.name,
      issuingOrganization: cType.issuingOrganization,
      scope: cType.scopeCategory,
      applicableEntityName: applicableEntityName.trim(),
      certificateNumber: certificateNumber.trim(),
      issueDate,
      expiryDate,
      verificationStatus: 'pending_verification',
      documentRef: null,
      applicableProductIds: [state.products[0]?.id ?? 'prod-orange'],
      applicableMarkets: marketsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      provenance: 'company_defined',
    });
    setModalOpen(false);
    setApplicableEntityName('');
    setCertificateNumber('');
  };

  return (
    <ProductModuleShell
      locale={locale}
      activeSubId="pc_certifications"
      title={t.modules.pc_certifications.title}
      subtitle={t.modules.pc_certifications.shortDesc}
      onNavigate={onNavigate}
      actions={
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-md bg-[#0F2942] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#153657] whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{locale === 'ar' ? 'تسجيل شهادة' : 'Register Certificate'}</span>
        </button>
      }
    >
      <div className="rounded-md border border-[#E2E8F0] bg-white p-3.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setScopeFilter('all')}
            className={
              scopeFilter === 'all'
                ? 'rounded bg-[#0F2942] px-2.5 py-1 text-xs font-medium text-white'
                : 'rounded border border-[#CBD5E1] px-2.5 py-1 text-xs text-[#475569] hover:bg-[#F8FAFC]'
            }
          >
            {locale === 'ar' ? 'كل النطاقات' : 'All Scopes'}
          </button>
          {(
            Object.keys(t.productIntel.certificationScopes) as CertificationScope[]
          ).map((scope) => (
            <button
              key={scope}
              type="button"
              onClick={() => setScopeFilter(scope)}
              className={
                scopeFilter === scope
                  ? 'rounded bg-[#0F2942] px-2.5 py-1 text-xs font-medium text-white'
                  : 'rounded border border-[#CBD5E1] px-2.5 py-1 text-xs text-[#475569] hover:bg-[#F8FAFC]'
              }
            >
              {t.productIntel.certificationScopes[scope]}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto rounded-md border border-[#E2E8F0] bg-white">
        <table className="w-full text-start text-xs">
          <thead>
            <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold text-[#475569]">
              <th className="px-3.5 py-2.5 text-start">{locale === 'ar' ? 'الشهادة والجهة' : 'Certificate & Issuer'}</th>
              <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'النطاق' : 'Scope Category'}</th>
              <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'الكيان الحامل للشهادة' : 'Certified Entity'}</th>
              <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'رقم الشهادة' : 'Certificate #'}</th>
              <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'تاريخ الانتهاء' : 'Expiry Date'}</th>
              <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'المنتجات المغطاة' : 'Products'}</th>
              <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'حالة التحقق' : 'Verification'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9]">
            {filtered.map((cert) => (
              <tr key={cert.id} className="hover:bg-[#F8FAFC]">
                <td className="px-3.5 py-2.5">
                  <div className="flex items-center gap-1.5 font-semibold text-[#0F172A]">
                    <FileBadge className="h-3.5 w-3.5 text-[#0D9488]" />
                    <span>{cert.certificationName}</span>
                  </div>
                  <div className="text-[11px] text-[#64748B] flex items-center gap-2">
                    <span>{cert.issuingOrganization}</span>
                    <RecordProvenanceTag provenance={cert.provenance} locale={locale} />
                  </div>
                </td>
                <td className="px-3 py-2.5 text-[#334155]">
                  {t.productIntel.certificationScopes[cert.scope]}
                </td>
                <td className="px-3 py-2.5 font-medium text-[#0F172A]">
                  {cert.applicableEntityName}
                </td>
                <td className="px-3 py-2.5 font-mono text-[11px]">{cert.certificateNumber}</td>
                <td className="px-3 py-2.5 tabular-nums">
                  {formatDateLabel(cert.expiryDate, locale)}
                </td>
                <td className="px-3 py-2.5 text-[11px] text-[#475569]">
                  {cert.applicableProductIds
                    .map((pid) => productMap.get(pid)?.name ?? pid)
                    .join(', ')}
                </td>
                <td className="px-3 py-2.5">
                  <CertVerificationTag status={cert.verificationStatus} locale={locale} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-lg rounded-md border border-[#E2E8F0] bg-white shadow-lg">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
              <h2 className="font-display text-sm font-bold text-[#0F172A]">
                {locale === 'ar' ? 'تسجيل شهادة جهة أو محطة' : 'Register Entity Certificate'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 text-[#64748B]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-4 space-y-3 text-xs">
              <div>
                <label className="block font-medium mb-1">Certification Type</label>
                <select
                  value={certTypeId}
                  onChange={(e) => setCertTypeId(e.target.value)}
                  className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                >
                  {state.certificationTypes.map((ct) => (
                    <option key={ct.id} value={ct.id}>
                      {ct.name} ({t.productIntel.certificationScopes[ct.scopeCategory]})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Certified Farm / Packhouse *</label>
                  <input
                    required
                    type="text"
                    value={applicableEntityName}
                    onChange={(e) => setApplicableEntityName(e.target.value)}
                    placeholder="Nubaria Packhouse #2"
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Certificate Number *</label>
                  <input
                    required
                    type="text"
                    value={certificateNumber}
                    onChange={(e) => setCertificateNumber(e.target.value)}
                    placeholder="BRC-EG-2026-991"
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Issue Date</label>
                  <input
                    type="date"
                    value={issueDate}
                    onChange={(e) => setIssueDate(e.target.value)}
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Expiry Date</label>
                  <input
                    type="date"
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium mb-1">Applicable Markets</label>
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
