import { AlertTriangle, Award, CheckCircle2, UserCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getTranslations } from '../../i18n';
import { LeadIntelligenceState } from '../../services/leadIntelligenceService';
import { Locale } from '../../types/domain';
import { QualificationStatus } from '../../types/leadIntelligence';
import { ModuleId } from '../../types/navigation';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { ConfirmDialog } from '../ui/dialog';
import { FormField } from '../ui/form-field';
import { Input } from '../ui/input';
import { Select } from '../ui/select';
import { LeadModuleShell, RiskIndicator } from './LeadModuleShell';

interface LeadQualificationPageProps {
  locale: Locale;
  state: LeadIntelligenceState;
  selectedLeadId: string;
  onSelectLeadId: (leadId: string) => void;
  onNavigate: (moduleId: ModuleId) => void;
  onSaveQualification: (input: {
    leadId: string;
    productFitScore: number;
    marketFitScore: number;
    importActivityEvidence: string;
    purchasingPotentialNotes: string;
    credibilityAssessment: string;
    contactAccessibility: string;
    paymentReliabilityEvidence: string;
    assessedBy: string;
    desiredStatus?: QualificationStatus;
  }) => void;
  onConvertToCrm: (leadId: string) => void;
}

export function LeadQualificationPage({
  locale,
  state,
  selectedLeadId,
  onSelectLeadId,
  onNavigate,
  onSaveQualification,
  onConvertToCrm,
}: LeadQualificationPageProps) {
  const t = getTranslations(locale);
  const lead =
    state.leads.find((l) => l.id === selectedLeadId) ?? state.leads[0];
  const ddCase = state.cases.find((c) => c.leadId === lead.id);
  const company = state.companies.find((c) => c.id === lead.buyerCompanyId);
  const existingQa = ddCase?.qualificationAssessment ?? null;

  const [productFit, setProductFit] = useState<string>(
    String(existingQa?.productFitScore ?? 80)
  );
  const [marketFit, setMarketFit] = useState<string>(
    String(existingQa?.marketFitScore ?? 82)
  );
  const [importNotes, setImportNotes] = useState(
    existingQa?.importActivityEvidence ?? ''
  );
  const [potentialNotes, setPotentialNotes] = useState(
    existingQa?.purchasingPotentialNotes ?? ''
  );
  const [credibilityNotes, setCredibilityNotes] = useState(
    existingQa?.credibilityAssessment ?? ''
  );
  const [contactNotes, setContactNotes] = useState(
    existingQa?.contactAccessibility ?? ''
  );
  const [paymentNotes, setPaymentNotes] = useState(
    existingQa?.paymentReliabilityEvidence ?? ''
  );
  const [desiredStatus, setDesiredStatus] = useState<QualificationStatus>(
    lead.qualificationStatus
  );
  const [convertConfirmOpen, setConvertConfirmOpen] = useState(false);

  useEffect(() => {
    setProductFit(String(existingQa?.productFitScore ?? 80));
    setMarketFit(String(existingQa?.marketFitScore ?? 82));
    setImportNotes(existingQa?.importActivityEvidence ?? '');
    setPotentialNotes(existingQa?.purchasingPotentialNotes ?? '');
    setCredibilityNotes(existingQa?.credibilityAssessment ?? '');
    setContactNotes(existingQa?.contactAccessibility ?? '');
    setPaymentNotes(existingQa?.paymentReliabilityEvidence ?? '');
    setDesiredStatus(lead.qualificationStatus);
  }, [lead.id, existingQa, lead.qualificationStatus]);

  const isRiskBlocked =
    lead.riskLevel === 'high' ||
    lead.riskLevel === 'critical' ||
    Boolean(ddCase?.riskAssessment.sanctionsEscalationRequired);

  const canConvert =
    !isRiskBlocked &&
    lead.qualificationStatus !== 'converted_to_crm' &&
    lead.dueDiligenceStatus === 'approved';

  const handleSave = () => {
    onSaveQualification({
      leadId: lead.id,
      productFitScore: Math.min(100, Math.max(0, Number(productFit) || 0)),
      marketFitScore: Math.min(100, Math.max(0, Number(marketFit) || 0)),
      importActivityEvidence:
        importNotes.trim() || 'Reviewed against seasonal corridor volume.',
      purchasingPotentialNotes:
        potentialNotes.trim() || 'Commercial purchasing potential documented.',
      credibilityAssessment:
        credibilityNotes.trim() || 'Evaluated from available demonstration dossier.',
      contactAccessibility:
        contactNotes.trim() || 'Buyer procurement contact status logged.',
      paymentReliabilityEvidence:
        paymentNotes.trim() || 'Pending bank/LC terms confirmation.',
      assessedBy: ddCase?.assignedAnalyst ?? 'Salma Hegazy',
      desiredStatus,
    });
  };

  return (
    <LeadModuleShell
      locale={locale}
      activeSubId="lg_qualification"
      title={t.modules.lg_qualification.title}
      subtitle={t.modules.lg_qualification.shortDesc}
      onNavigate={onNavigate}
      actions={
        <>
          <Select
            value={lead.id}
            onChange={(e) => onSelectLeadId(e.target.value)}
            aria-label="Select Lead to Qualify"
          >
            {state.leads.map((l) => (
              <option key={l.id} value={l.id}>
                {l.leadCode} · {l.companyName}
              </option>
            ))}
          </Select>
          <Button
            variant="secondary"
            size="sm"
            disabled={!canConvert}
            onClick={() => setConvertConfirmOpen(true)}
          >
            <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {lead.convertedCustomerId
                ? `Converted (${lead.convertedCustomerId})`
                : locale === 'ar'
                  ? 'تحويل إلى عميل CRM'
                  : 'Convert to CRM Customer'}
            </span>
          </Button>
        </>
      }
    >
      {/* Risk Blocking Notice */}
      {isRiskBlocked && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-[var(--radius-base)] border border-[var(--status-critical-border)] bg-[var(--status-critical-bg)] px-4 py-3 type-caption text-[var(--status-critical-fg)]"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <div className="font-semibold">
              {locale === 'ar'
                ? 'التأهيل التلقائي محظور: مستوى المخاطر مرتفع أو حرج'
                : 'Auto-Qualification & CRM Conversion Blocked by Risk Policy'}
            </div>
            <p className="mt-0.5">
              {locale === 'ar'
                ? 'لا يمكن تأهيل العميل تلقائياً استناداً إلى القوة الشرائية فقط ما دامت المخاطر مرتفعة أو هناك تصعيد عقوبات.'
                : 'High commercial potential never overrides High/Critical risk or sanctions escalation. Priority tier stays Restricted until authorized human sign-off.'}
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Commercial Fit Assessment Form */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>
              {locale === 'ar'
                ? 'تقييم الملاءمة التجارية (منفصل عن المخاطر)'
                : 'Commercial Fit Evaluation (Independent of Risk Rating)'}
            </CardTitle>
            <CardDescription>
              {company?.legalName} · {company?.registrationCountry}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <FormField id="qa-product-fit" label="Product Fit Score (0–100)">
                <Input
                  type="number"
                  min={0}
                  max={100}
                  value={productFit}
                  onChange={(e) => setProductFit(e.target.value)}
                  className="tabular-nums"
                />
              </FormField>
              <FormField id="qa-market-fit" label="Market Corridor Fit (0–100)">
                <Input
                  type="number"
                  min={0}
                  max={100}
                  value={marketFit}
                  onChange={(e) => setMarketFit(e.target.value)}
                  className="tabular-nums"
                />
              </FormField>
              <FormField id="qa-status" label="Target Qualification Status">
                <Select
                  className="w-full"
                  value={desiredStatus}
                  onChange={(e) =>
                    setDesiredStatus(e.target.value as QualificationStatus)
                  }
                >
                  {(Object.keys(t.leadIntel.qualificationStatuses) as QualificationStatus[])
                    .filter((s) => s !== 'converted_to_crm')
                    .map((st) => (
                      <option key={st} value={st}>
                        {t.leadIntel.qualificationStatuses[st]}
                      </option>
                    ))}
                </Select>
              </FormField>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField id="qa-import-notes" label="Import Activity Evidence">
                <Input
                  value={importNotes}
                  onChange={(e) => setImportNotes(e.target.value)}
                  placeholder="Seasonal import frequency & ports..."
                />
              </FormField>
              <FormField id="qa-potential-notes" label="Purchasing Potential Notes">
                <Input
                  value={potentialNotes}
                  onChange={(e) => setPotentialNotes(e.target.value)}
                  placeholder="Annual volume & container estimate..."
                />
              </FormField>
              <FormField id="qa-credibility-notes" label="Business Credibility">
                <Input
                  value={credibilityNotes}
                  onChange={(e) => setCredibilityNotes(e.target.value)}
                  placeholder="Years active, cold warehouse evidence..."
                />
              </FormField>
              <FormField id="qa-payment-notes" label="Payment Reliability Evidence">
                <Input
                  value={paymentNotes}
                  onChange={(e) => setPaymentNotes(e.target.value)}
                  placeholder="Confirmed LC / CAD / advance terms..."
                />
              </FormField>
            </div>

            <FormField id="qa-contact-notes" label="Contact Accessibility">
              <Input
                value={contactNotes}
                onChange={(e) => setContactNotes(e.target.value)}
                placeholder="Direct decision-maker reachability..."
              />
            </FormField>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="primary" size="sm" onClick={handleSave}>
                <Award className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {locale === 'ar'
                    ? 'حساب وحفظ التوصية'
                    : 'Evaluate & Save Qualification'}
                </span>
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Result & Priority Output */}
        <Card>
          <CardHeader>
            <CardTitle>
              {locale === 'ar' ? 'قرار الأولوية والتحويل' : 'Priority Tier & CRM Gate'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 type-caption">
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-muted)]">Overall Risk Level</span>
              <RiskIndicator level={lead.riskLevel} locale={locale} />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-muted)]">Commercial Priority</span>
              <span className="font-semibold text-[var(--primary)]">
                {t.leadIntel.priorityTiers[lead.commercialPriority]}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-muted)]">Qualification Status</span>
              <span className="font-semibold text-[var(--text-primary)]">
                {t.leadIntel.qualificationStatuses[lead.qualificationStatus]}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-muted)]">DD Approval Gate</span>
              <span className="font-semibold text-[var(--text-primary)]">
                {t.leadIntel.caseStatuses[lead.dueDiligenceStatus]}
              </span>
            </div>

            <div className="rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-3 leading-relaxed text-[var(--text-secondary)]">
              {existingQa?.rationale ??
                'Save commercial evaluation to recalculate Priority A / B / C / Restricted recommendation.'}
            </div>

            {lead.convertedCustomerId && (
              <div className="flex items-center gap-2 rounded-[var(--radius-base)] border border-[var(--status-verified-border)] bg-[var(--status-verified-bg)] p-3 text-[var(--status-verified-fg)]">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  Converted to CRM Record:{' '}
                  <strong className="font-mono">{lead.convertedCustomerId}</strong>
                </span>
              </div>
            )}

            {!ddCase && (
              <Button
                variant="secondary"
                size="sm"
                className="w-full"
                onClick={() => onNavigate('lg_due_diligence')}
              >
                {locale === 'ar'
                  ? 'ابدأ الفحص النافي للجهالة أولاً'
                  : 'Initiate Due Diligence First'}
              </Button>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Confirmation Dialog */}
      <ConfirmDialog
        open={convertConfirmOpen}
        title={locale === 'ar' ? 'تأكيد التحويل إلى عميل CRM' : 'Confirm CRM Customer Conversion'}
        description={
          locale === 'ar'
            ? `سيتم تحويل ${lead.companyName} إلى حساب عميل نشط في CRM بناءً على الفحص المعتمد ${ddCase?.caseNumber}.`
            : `Convert ${lead.companyName} into an approved CRM customer account backed by Due Diligence case ${ddCase?.caseNumber ?? ''}.`
        }
        confirmLabel={locale === 'ar' ? 'تأكيد التحويل' : 'Confirm Conversion'}
        cancelLabel={t.common.cancel}
        onConfirm={() => {
          onConvertToCrm(lead.id);
          setConvertConfirmOpen(false);
        }}
        onCancel={() => setConvertConfirmOpen(false)}
      />
    </LeadModuleShell>
  );
}
