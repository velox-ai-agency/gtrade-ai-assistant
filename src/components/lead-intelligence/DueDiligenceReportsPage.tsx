import { FilePlus2, Printer } from 'lucide-react';
import { getTranslations } from '../../i18n';
import { formatCurrencyValue, formatDateLabel } from '../../lib/utils';
import { LeadIntelligenceState } from '../../services/leadIntelligenceService';
import { CurrencyCode, Locale } from '../../types/domain';
import { ModuleId } from '../../types/navigation';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { Select } from '../ui/select';
import { LeadModuleShell, ProvenanceTag, RiskIndicator } from './LeadModuleShell';

interface DueDiligenceReportsPageProps {
  locale: Locale;
  currency: CurrencyCode;
  state: LeadIntelligenceState;
  selectedCaseId: string;
  onSelectCaseId: (caseId: string) => void;
  onNavigate: (moduleId: ModuleId) => void;
  onGenerateNewVersion: (caseId: string) => void;
}

export function DueDiligenceReportsPage({
  locale,
  currency,
  state,
  selectedCaseId,
  onSelectCaseId,
  onNavigate,
  onGenerateNewVersion,
}: DueDiligenceReportsPageProps) {
  const t = getTranslations(locale);
  const ddCase =
    state.cases.find((c) => c.id === selectedCaseId) ?? state.cases[0];

  if (!ddCase) return null;

  const lead = state.leads.find((l) => l.id === ddCase.leadId);
  const company = state.companies.find((c) => c.id === ddCase.buyerCompanyId);
  if (!lead || !company) return null;

  const latestReport = ddCase.reportVersions[0];

  const reportSections: Array<{
    num: string;
    title: string;
    provenanceNote: string;
    body: string;
  }> = [
    {
      num: '01',
      title: 'Executive Summary',
      provenanceNote: 'Structured Dossier Synthesis',
      body:
        latestReport?.executiveSummary ??
        `${company.legalName} (${company.registrationCountry}) — Case ${ddCase.caseNumber} status is ${ddCase.status.replace(/_/g, ' ')} with non-averaged overall risk ${ddCase.riskAssessment.overallRiskLevel.toUpperCase()}.`,
    },
    {
      num: '02',
      title: 'Company Identity & Registration',
      provenanceNote: 'Verified Fact vs Missing Fields',
      body: `Legal Name: ${company.legalName} · Trading Name: ${company.tradingName} · Registration #: ${company.registrationNumber ?? 'MISSING'} · Tax ID: ${company.taxIdNumber ?? 'MISSING'} · Incorporated: ${company.yearEstablished ?? 'Unknown'}.`,
    },
    {
      num: '03',
      title: 'Ownership & Organizational Background',
      provenanceNote: 'Corporate Governance Scope',
      body: `Company Size: ${company.companySize} (${company.employeeCountRange ?? 'Unknown'}). Addresses on file: ${company.addresses.map((a) => `${a.addressType}: ${a.street}, ${a.city} (${a.verified ? 'Verified' : 'Unverified'})`).join(' | ') || 'None verified'}.`,
    },
    {
      num: '04',
      title: 'Business Activity & Produce Profile',
      provenanceNote: t.leadIntel.provenance[company.businessActivity.provenance],
      body: `${company.businessActivity.businessModel}. Products handled: ${company.businessActivity.productsHandled.join(', ')}. Cold-chain: ${company.businessActivity.coldChainCapabilities}.`,
    },
    {
      num: '05',
      title: 'Import History & Trade Intelligence',
      provenanceNote: 'Strictly Tagged Estimates vs Verified Records',
      body:
        company.tradeRecords.length > 0
          ? company.tradeRecords
              .map(
                (tr) =>
                  `${tr.hsCode} ${tr.productDescription}: ${tr.estimatedQuantity} ${tr.uom} (${tr.periodLabel}) [${t.leadIntel.provenance[tr.provenance]} · ${tr.sourceName}]`
              )
              .join(' | ')
          : 'No customs import logs attached yet (customs bill-of-lading connector not active).',
    },
    {
      num: '06',
      title: 'Financial & Credit Assessment',
      provenanceNote: 'Missing Information Separated from Negative Evidence',
      body: `Financial Risk: ${ddCase.riskAssessment.categoryRisks.financial_risk.level.toUpperCase()} (${ddCase.riskAssessment.categoryRisks.financial_risk.rationale}). Credit Risk: ${ddCase.riskAssessment.categoryRisks.credit_risk.level.toUpperCase()} (${ddCase.riskAssessment.categoryRisks.credit_risk.rationale}).`,
    },
    {
      num: '07',
      title: 'Legal, Sanctions & Adverse Media Screening',
      provenanceNote: 'Escalation Policy Enforced',
      body: `Sanctions Risk: ${ddCase.riskAssessment.categoryRisks.sanctions_risk.level.toUpperCase()} · Escalation Required: ${ddCase.riskAssessment.sanctionsEscalationRequired ? 'YES (Mandatory Compliance Officer Review)' : 'No'}. Legal/Reputation note: ${ddCase.riskAssessment.categoryRisks.legal_risk.rationale}`,
    },
    {
      num: '08',
      title: 'Contact & Communication Verification',
      provenanceNote: 'Verification Method Recorded',
      body:
        company.contacts.length > 0
          ? company.contacts
              .map(
                (c) =>
                  `${c.fullName} (${c.position}, Authority: ${c.decisionAuthority}) — Status: ${c.verificationStatus} (${c.verificationMethodNote})`
              )
              .join(' | ')
          : 'No verified contacts recorded.',
    },
    {
      num: '09',
      title: 'Commercial Opportunity & Product Fit',
      provenanceNote: 'Produce Catalog Alignment',
      body: `Estimated Purchasing Potential: ${company.estimatedPurchasingPotentialUsd ? formatCurrencyValue(company.estimatedPurchasingPotentialUsd, currency) : 'Unknown'}. Required Certifications: ${company.certificationsRequired.join(', ') || 'None specified'}. ${ddCase.qualificationAssessment?.rationale ?? 'Formal qualification scoring pending.'}`,
    },
    {
      num: '10',
      title: 'Risk Matrix & Analysis (Non-Averaging)',
      provenanceNote: 'High/Critical Preserved',
      body: `Overall Risk: ${ddCase.riskAssessment.overallRiskLevel.toUpperCase()}. ${ddCase.riskAssessment.overallRationale}`,
    },
    {
      num: '11',
      title: 'Evidence & Source Log',
      provenanceNote: `${ddCase.evidence.length} Traceable Entries`,
      body:
        ddCase.evidence.length > 0
          ? ddCase.evidence
              .map(
                (e) =>
                  `[${t.leadIntel.provenance[e.provenance]}] ${e.findingTitle} — Source: ${e.sourceName} (${e.dateAccessed})`
              )
              .join(' | ')
          : 'No evidence records uploaded.',
    },
    {
      num: '12',
      title: 'Missing / Unverified Information',
      provenanceNote: 'Open Gaps Checklist',
      body:
        ddCase.checks.filter((c) => c.status !== 'verified').length > 0
          ? ddCase.checks
              .filter((c) => c.status !== 'verified')
              .map((c) => `${c.checkLabel} (${c.status})`)
              .join(' | ')
          : 'No unresolved checklist items in this demonstration case.',
    },
    {
      num: '13',
      title: 'AI Recommendation vs Human Decision',
      provenanceNote: 'API-Mediated Governance Boundary',
      body: `AI Recommendation: ${latestReport?.aiRecommendation ?? (ddCase.qualificationAssessment?.blockedByRiskEscalation ? 'Blocked from auto-qualification pending human compliance adjudication.' : 'Proceed per approved risk/payment rules.')} | Human Decision: ${ddCase.reviewerDecisions[0] ? `${ddCase.reviewerDecisions[0].decision.toUpperCase()} by ${ddCase.reviewerDecisions[0].reviewerName} (${ddCase.reviewerDecisions[0].comments})` : 'Pending authorized human sign-off.'}`,
    },
    {
      num: '14',
      title: 'Audit Trail & Approval History',
      provenanceNote: 'Report Version Registry',
      body: `Report Versions Generated: ${ddCase.reportVersions.length}. Case Created: ${ddCase.createdAt.slice(0, 10)}. Last Updated: ${ddCase.updatedAt.slice(0, 10)}.`,
    },
  ];

  return (
    <LeadModuleShell
      locale={locale}
      activeSubId="lg_reports"
      title={t.modules.lg_reports.title}
      subtitle={
        locale === 'ar'
          ? 'تقرير من ١٤ قسماً يفصل الحقائق الموثقة عن التقديرات والادعاءات وتحليل الذكاء الاصطناعي — مع دعم الطباعة وحفظ PDF عبر المتصفح.'
          : '14-section structured dossier separating Verified Facts, Third-Party Estimates, Unverified Claims, and AI Analysis. Supports browser Print / Print-to-PDF.'
      }
      onNavigate={onNavigate}
      actions={
        <>
          <Select
            value={ddCase.id}
            onChange={(e) => onSelectCaseId(e.target.value)}
            aria-label="Select Case Report"
          >
            {state.cases.map((c) => {
              const l = state.leads.find((item) => item.id === c.leadId);
              return (
                <option key={c.id} value={c.id}>
                  {c.caseNumber} · {l?.companyName ?? c.buyerCompanyId}
                </option>
              );
            })}
          </Select>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onGenerateNewVersion(ddCase.id)}
          >
            <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{locale === 'ar' ? 'إصدار نسخة تقرير جديدة' : 'Snapshot New Version'}</span>
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => window.print()}
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{locale === 'ar' ? 'طباعة / حفظ PDF' : 'Print / Save PDF'}</span>
          </Button>
        </>
      }
    >
      {/* Version & Approval Metadata */}
      <div className="no-print grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="py-3">
            <CardTitle>
              {locale === 'ar' ? 'سجل إصدارات التقرير' : 'Report Version History'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 p-4 type-caption">
            {ddCase.reportVersions.length === 0 ? (
              <div className="text-[var(--text-muted)]">
                No frozen snapshots yet — click “Snapshot New Version” to archive v1.
              </div>
            ) : (
              ddCase.reportVersions.map((ver) => (
                <div
                  key={ver.id}
                  className="flex items-center justify-between rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 py-2"
                >
                  <div>
                    <span className="font-mono font-semibold text-[var(--primary)] tabular-nums">
                      v{ver.versionNumber}
                    </span>{' '}
                    · {ver.generatedBy}
                  </div>
                  <span className="font-mono text-[var(--text-muted)] tabular-nums">
                    {formatDateLabel(ver.generatedAt, locale)}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="py-3">
            <CardTitle>
              {locale === 'ar' ? 'سجل المراجعة والاعتماد' : 'Reviewer Comments & Approval History'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 p-4 type-caption">
            {ddCase.reviewerDecisions.length === 0 ? (
              <div className="text-[var(--text-muted)]">
                No human reviewer sign-off recorded on {ddCase.caseNumber} yet.
              </div>
            ) : (
              ddCase.reviewerDecisions.map((rd) => (
                <div
                  key={rd.id}
                  className="rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 py-2"
                >
                  <div className="flex items-center justify-between font-semibold text-[var(--text-primary)]">
                    <span>
                      {rd.reviewerName} ({rd.reviewerRole}) · {rd.decision.toUpperCase()}
                    </span>
                    <span className="font-mono text-[var(--text-muted)] tabular-nums">
                      {formatDateLabel(rd.decidedAt, locale)}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[var(--text-secondary)]">{rd.comments}</div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Printable 14-Section Structured Report */}
      <Card className="print-sheet">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-mono type-caption font-semibold text-[var(--primary)]">
                SMART AI TRADER · BUYER DUE DILIGENCE REPORT ({ddCase.caseNumber})
              </div>
              <CardTitle className="mt-1 type-page-title">{company.legalName}</CardTitle>
              <div className="mt-1 type-caption text-[var(--text-muted)]">
                Demonstration Dossier · Status: {t.leadIntel.caseStatuses[ddCase.status]} · Analyst:{' '}
                {ddCase.assignedAnalyst}
              </div>
            </div>
            <RiskIndicator level={ddCase.riskAssessment.overallRiskLevel} locale={locale} />
          </div>
        </CardHeader>
        <CardContent className="divide-y divide-[var(--border-subtle)] p-0">
          {reportSections.map((sec) => (
            <div key={sec.num} className="space-y-1.5 px-6 py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="type-section-title text-[var(--text-primary)] tabular-nums">
                  {sec.num}. {sec.title}
                </h4>
                <span className="type-caption font-medium text-[var(--primary)]">
                  {sec.provenanceNote}
                </span>
              </div>
              <p className="type-body leading-relaxed text-[var(--text-secondary)]">{sec.body}</p>
            </div>
          ))}

          {ddCase.evidence.length > 0 && (
            <div className="space-y-2 px-6 py-4">
              <div className="type-caption font-semibold text-[var(--text-primary)]">
                Appendix · Provenance Tags Applied Across Evidence
              </div>
              <div className="space-y-1.5">
                {ddCase.evidence.map((ev) => (
                  <div key={ev.id} className="flex flex-wrap items-center gap-2 type-caption text-[var(--text-secondary)]">
                    <ProvenanceTag provenance={ev.provenance} locale={locale} />
                    <span className="font-semibold text-[var(--text-primary)]">{ev.findingTitle}</span>
                    <span>— {ev.sourceName}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </LeadModuleShell>
  );
}
