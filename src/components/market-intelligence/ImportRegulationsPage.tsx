import { AlertTriangle, CheckCircle2, PlusCircle, Scale } from 'lucide-react';
import { useState } from 'react';
import { getTranslations } from '../../i18n';
import {
  findRegulationsDueForReview,
  MarketIntelligenceState,
} from '../../services/marketIntelligenceService';
import { Locale } from '../../types/domain';
import { ImportRegulation } from '../../types/marketIntelligence';
import { ModuleId } from '../../types/navigation';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Input } from '../ui/input';
import { Select } from '../ui/select';
import {
  MarketModuleShell,
  MarketProvenanceTag,
  VerificationTag,
} from './MarketModuleShell';

interface ImportRegulationsPageProps {
  locale: Locale;
  state: MarketIntelligenceState;
  onNavigate: (moduleId: ModuleId) => void;
  onVerifyRegulation: (regId: string) => void;
  onAddRegulation: (reg: ImportRegulation) => void;
}

export function ImportRegulationsPage({
  locale,
  state,
  onNavigate,
  onVerifyRegulation,
  onAddRegulation,
}: ImportRegulationsPageProps) {
  const t = getTranslations(locale);
  const [kindFilter, setKindFilter] = useState<'all' | ImportRegulation['regulationKind']>('all');
  const [showAdd, setShowAdd] = useState(false);
  const [countryId, setCountryId] = useState('cty-nl');
  const [regKind, setRegKind] = useState<ImportRegulation['regulationKind']>('official_regulation');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [issuingBody, setIssuingBody] = useState('');

  const dueAlerts = findRegulationsDueForReview(state.regulations);
  const filtered = state.regulations.filter(
    (r) => kindFilter === 'all' || r.regulationKind === kindFilter
  );

  const handleAdd = () => {
    if (!title.trim()) return;
    const today = new Date().toISOString().slice(0, 10);
    onAddRegulation({
      id: `reg-${Date.now()}`,
      countryId,
      productId: 'all',
      regulationKind: regKind,
      category: 'documentation',
      title: title.trim(),
      arabicTitle: title.trim(),
      summary: summary.trim() || 'Added manually pending compliance verification.',
      issuingBody: issuingBody.trim() || 'Trade Compliance Desk',
      sourceReferenceUrlOrDoc: 'Internal Compliance Record',
      effectiveDate: today,
      lastVerifiedDate: null,
      reviewDueDate: today,
      verificationState: 'unverified',
      isOutdatedAlert: true,
    });
    setTitle('');
    setSummary('');
    setIssuingBody('');
    setShowAdd(false);
  };

  return (
    <MarketModuleShell
      locale={locale}
      activeSubId="mi_regulations"
      title={t.modules.mi_regulations.title}
      subtitle={t.modules.mi_regulations.shortDesc}
      originName={state.settings.defaultExportOriginName}
      onNavigate={onNavigate}
      actions={
        <Button variant="default" size="sm" onClick={() => setShowAdd((v) => !v)}>
          <PlusCircle className="h-3.5 w-3.5" />
          <span>{locale === 'ar' ? 'إضافة متطلب أو لائحة' : 'Add Regulation / Buyer Rule'}</span>
        </Button>
      }
    >
      {dueAlerts.length > 0 && (
        <div className="flex items-start gap-2.5 rounded-md border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-2.5 text-xs text-[#92400E]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            {locale === 'ar'
              ? `يوجد ${dueAlerts.length} لوائح أو اشتراطات غير موثقة أو تجاوزت تاريخ المراجعة الدوري (${state.settings.regulationReviewCycleDays} يوماً).`
              : `${dueAlerts.length} regulatory or buyer rules are unverified or past their ${state.settings.regulationReviewCycleDays}-day review cycle and require verification before shipment sign-off.`}
          </span>
        </div>
      )}

      {showAdd && (
        <Card>
          <CardHeader className="py-3">
            <CardTitle>Register Official Regulation or Commercial Buyer Rule</CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <Select value={countryId} onChange={(e) => setCountryId(e.target.value)}>
              {state.countries
                .filter((c) => c.role === 'target_market')
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </Select>
            <Select
              value={regKind}
              onChange={(e) =>
                setRegKind(e.target.value as ImportRegulation['regulationKind'])
              }
            >
              <option value="official_regulation">Official Government Regulation</option>
              <option value="commercial_buyer_requirement">Commercial Buyer Requirement</option>
            </Select>
            <Input
              value={issuingBody}
              onChange={(e) => setIssuingBody(e.target.value)}
              placeholder="Issuing Authority / Buyer"
            />
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Rule Title"
            />
            <Input
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Summary & Compliance Scope"
              className="sm:col-span-2 lg:col-span-3"
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setShowAdd(false)}>
                <span>{t.common.cancel}</span>
              </Button>
              <Button variant="default" size="sm" onClick={handleAdd}>
                <span>{t.common.save}</span>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="py-3.5 flex flex-row flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Scale className="h-4 w-4 text-[#0D9488]" />
              <span>Official Laws vs. Commercial Buyer Requirements</span>
            </CardTitle>
            <CardDescription>
              Statutory country import regulations remain strictly separated from private retail or buyer QA preferences.
            </CardDescription>
          </div>
          <Select
            value={kindFilter}
            onChange={(e) =>
              setKindFilter(e.target.value as 'all' | ImportRegulation['regulationKind'])
            }
          >
            <option value="all">All Rule Types</option>
            <option value="official_regulation">Official Regulations Only</option>
            <option value="commercial_buyer_requirement">Commercial Buyer Rules Only</option>
          </Select>
        </CardHeader>
        <CardContent className="p-4 pt-0 space-y-2.5 text-xs">
          {filtered.map((reg) => {
            const country = state.countries.find((c) => c.id === reg.countryId);
            return (
              <div
                key={reg.id}
                className="rounded border border-[#E2E8F0] p-3.5 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold text-[#0F172A]">
                      {locale === 'ar' ? reg.arabicTitle : reg.title}
                    </span>
                    <div className="text-[11px] text-[#64748B]">
                      {locale === 'ar' ? country?.arabicName : country?.name} · Issuing Body:{' '}
                      {reg.issuingBody}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <VerificationTag state={reg.verificationState} locale={locale} />
                    {reg.verificationState !== 'verified' && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => onVerifyRegulation(reg.id)}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#0D9488]" />
                        <span>{locale === 'ar' ? 'تأكيد التحقق' : 'Mark Verified'}</span>
                      </Button>
                    )}
                  </div>
                </div>
                <p className="text-[#334155] leading-relaxed">{reg.summary}</p>
                <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#64748B]">
                  <MarketProvenanceTag provenance={reg.regulationKind} locale={locale} />
                  <span>Ref: {reg.sourceReferenceUrlOrDoc}</span>
                  <span className="tabular-nums">
                    Last Verified: {reg.lastVerifiedDate ?? t.marketIntel.notReported} · Review Due:{' '}
                    {reg.reviewDueDate}
                  </span>
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </MarketModuleShell>
  );
}
