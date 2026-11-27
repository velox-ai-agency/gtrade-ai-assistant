import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  FileText,
  Flag,
  PauseCircle,
  PlayCircle,
  Plus,
  ShieldAlert,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import {
  INVESTIGATION_CATEGORIES,
  RISK_CATEGORIES_ORDER,
  WORKFLOW_STEPS_ORDER,
} from '../../data/sampleLeadData';
import { getTranslations } from '../../i18n';
import { cn, formatDateLabel } from '../../lib/utils';
import {
  BuyerIntelligenceSkillId,
  HERMES_BUYER_INTELLIGENCE_SKILLS,
  runSimulatedHermesBuyerSkill,
  SkillExecutionOutput,
} from '../../services/hermesBuyerSkills';
import {
  getNextWorkflowStep,
  LeadIntelligenceState,
} from '../../services/leadIntelligenceService';
import { Locale } from '../../types/domain';
import {
  ConfidenceLevel,
  DataProvenance,
  DueDiligenceCaseStatus,
  EvidenceSourceType,
  InvestigationCategory,
  RiskCategory,
  RiskLevel,
  VerificationStatus,
} from '../../types/leadIntelligence';
import { ModuleId } from '../../types/navigation';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { ConfirmDialog } from '../ui/dialog';
import { Input } from '../ui/input';
import { Select } from '../ui/select';
import {
  LeadModuleShell,
  ProvenanceTag,
  RiskIndicator,
  VerificationIndicator,
} from './LeadModuleShell';

interface DueDiligenceWorkspacePageProps {
  locale: Locale;
  state: LeadIntelligenceState;
  selectedCaseId: string;
  onSelectCaseId: (caseId: string) => void;
  onNavigate: (moduleId: ModuleId) => void;
  onViewBuyerProfile: (leadId: string) => void;
  onUpdateWorkflow: (
    caseId: string,
    updates: {
      status?: DueDiligenceCaseStatus;
      workflowStep?: (typeof WORKFLOW_STEPS_ORDER)[number];
      assignedAnalyst?: string;
      partialInvestigationReason?: string | null;
      activitySummary?: string;
    }
  ) => void;
  onUpdateCheckStatus: (
    caseId: string,
    checkId: string,
    status: VerificationStatus,
    notes: string
  ) => void;
  onAddManualEvidence: (
    caseId: string,
    input: {
      findingTitle: string;
      findingDescription: string;
      category: InvestigationCategory;
      sourceName: string;
      sourceUrl: string | null;
      sourceType: EvidenceSourceType;
      publicationDate: string | null;
      excerptOrRef: string;
      verificationStatus: VerificationStatus;
      confidenceLevel: ConfidenceLevel;
      riskClassification: RiskLevel;
      provenance: DataProvenance;
      analystComments: string;
      createdBy: string;
    }
  ) => void;
  onUpdateRiskCategory: (
    caseId: string,
    riskCategory: RiskCategory,
    level: RiskLevel,
    rationale: string,
    missingInfoOnly: boolean
  ) => void;
  onOverrideRisk: (
    caseId: string,
    newLevel: RiskLevel,
    justification: string
  ) => void;
  onReviewerDecision: (
    caseId: string,
    decision: 'approved' | 'rejected' | 'request_more_info',
    comments: string
  ) => void;
  onGenerateReport: (caseId: string) => void;
}

const EVIDENCE_SOURCE_TYPES: EvidenceSourceType[] = [
  'official_government_registry',
  'corporate_website',
  'official_company_document',
  'customs_trade_database',
  'financial_report',
  'credit_report',
  'regulatory_authority',
  'court_legal_database',
  'news_publication',
  'professional_network',
  'third_party_business_database',
  'other',
];

const ANALYSTS = ['Salma Hegazy', 'Omar Zaki', 'Mostafa Mansour'];

export function DueDiligenceWorkspacePage({
  locale,
  state,
  selectedCaseId,
  onSelectCaseId,
  onNavigate,
  onViewBuyerProfile,
  onUpdateWorkflow,
  onUpdateCheckStatus,
  onAddManualEvidence,
  onUpdateRiskCategory,
  onOverrideRisk,
  onReviewerDecision,
  onGenerateReport,
}: DueDiligenceWorkspacePageProps) {
  const t = getTranslations(locale);
  const ddCase =
    state.cases.find((c) => c.id === selectedCaseId) ?? state.cases[0];

  const [activeCategory, setActiveCategory] =
    useState<InvestigationCategory>('company_identity');
  const [partialReasonInput, setPartialReasonInput] = useState('');
  const [reviewComment, setReviewComment] = useState('');

  // Manual Evidence Form
  const [showAddEvidence, setShowAddEvidence] = useState(false);
  const [evTitle, setEvTitle] = useState('');
  const [evSourceName, setEvSourceName] = useState('');
  const [evSourceUrl, setEvSourceUrl] = useState('');
  const [evSourceType, setEvSourceType] = useState<EvidenceSourceType>(
    'official_government_registry'
  );
  const [evVerStatus, setEvVerStatus] = useState<VerificationStatus>('verified');
  const [evConfidence, setEvConfidence] = useState<ConfidenceLevel>('medium');
  const [evRisk, setEvRisk] = useState<RiskLevel>('low');
  const [evProvenance, setEvProvenance] = useState<DataProvenance>('verified_fact');
  const [evExcerpt, setEvExcerpt] = useState('');

  // Risk Override Dialog
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [overrideLevel, setOverrideLevel] = useState<RiskLevel>('medium');
  const [overrideJustification, setOverrideJustification] = useState('');

  // Hermes Skill Simulation
  const [selectedSkillId, setSelectedSkillId] =
    useState<BuyerIntelligenceSkillId>('company-verification');
  const [skillResult, setSkillResult] = useState<SkillExecutionOutput | null>(null);

  if (!ddCase) return null;

  const lead = state.leads.find((l) => l.id === ddCase.leadId);
  const company = state.companies.find((c) => c.id === ddCase.buyerCompanyId);
  if (!lead || !company) return null;

  const categoryChecks = ddCase.checks.filter((c) => c.category === activeCategory);
  const categoryEvidence = ddCase.evidence.filter((e) => e.category === activeCategory);
  const currentStepIndex = WORKFLOW_STEPS_ORDER.indexOf(ddCase.workflowStep);

  const handleSubmitEvidence = () => {
    if (!evTitle.trim() || !evSourceName.trim()) return;
    onAddManualEvidence(ddCase.id, {
      findingTitle: evTitle.trim(),
      findingDescription: evExcerpt.trim() || evTitle.trim(),
      category: activeCategory,
      sourceName: evSourceName.trim(),
      sourceUrl: evSourceUrl.trim() || null,
      sourceType: evSourceType,
      publicationDate: new Date().toISOString().slice(0, 10),
      excerptOrRef: evExcerpt.trim() || 'Manual analyst entry recorded in workspace.',
      verificationStatus: evVerStatus,
      confidenceLevel: evConfidence,
      riskClassification: evRisk,
      provenance: evProvenance,
      analystComments: 'Logged manually by analyst in Due Diligence workspace.',
      createdBy: ddCase.assignedAnalyst,
    });
    setEvTitle('');
    setEvSourceName('');
    setEvSourceUrl('');
    setEvExcerpt('');
    setShowAddEvidence(false);
  };

  const handleRunSkill = () => {
    const out = runSimulatedHermesBuyerSkill(
      selectedSkillId,
      lead,
      company,
      ddCase,
      state.settings.productCatalog
    );
    setSkillResult(out);
  };

  return (
    <LeadModuleShell
      locale={locale}
      activeSubId="lg_due_diligence"
      title={`${ddCase.caseNumber} · ${company.legalName}`}
      subtitle={`${t.leadIntel.caseStatuses[ddCase.status]} · ${t.leadIntel.workflowSteps[ddCase.workflowStep]}`}
      onNavigate={onNavigate}
      actions={
        <>
          <Select
            value={ddCase.id}
            onChange={(e) => {
              onSelectCaseId(e.target.value);
              setSkillResult(null);
            }}
            aria-label="Select Due Diligence Case"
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
            variant="outline"
            size="sm"
            onClick={() => onViewBuyerProfile(lead.id)}
          >
            <span>{locale === 'ar' ? 'ملف المشتري' : 'Buyer Profile'}</span>
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onGenerateReport(ddCase.id)}
          >
            <FileText className="h-3.5 w-3.5" />
            <span>{locale === 'ar' ? 'إنشاء التقرير النهائي' : 'Generate Final Report'}</span>
          </Button>
        </>
      }
    >
      {/* Escalation Alert Banner when Sanctions / High / Critical */}
      {(ddCase.riskAssessment.requiresAuthorizedHumanReview ||
        ddCase.riskAssessment.sanctionsEscalationRequired) && (
        <div className="flex items-start gap-2.5 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs text-[#991B1B]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <div className="font-bold">
              {ddCase.riskAssessment.sanctionsEscalationRequired
                ? locale === 'ar'
                  ? 'تصعيد إلزامي: فحص العقوبات والمخاطر الحرجة يتطلب مراجعة مسؤول معتمد'
                  : 'MANDATORY HUMAN COMPLIANCE REVIEW: Sanctions / Critical Risk Escalation Active'
                : locale === 'ar'
                  ? 'مخاطر مرتفعة: يتطلب اعتماداً بشرياً موثقاً ولا يمكن تأهيله تلقائياً'
                  : 'HIGH RISK GATE: Authorized Human Review Required — Auto-Qualification Blocked'}
            </div>
            <p className="mt-0.5 text-[11px] leading-relaxed">
              {ddCase.riskAssessment.overallRationale}
            </p>
          </div>
        </div>
      )}

      {/* 12-Step Workflow Stepper & Case Controls */}
      <Card>
        <CardHeader className="py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>
                {locale === 'ar'
                  ? 'مسار عمل الفحص النافي للجهالة (١٢ مرحلة)'
                  : '12-Stage Due Diligence Workflow'}
              </CardTitle>
              <CardDescription>
                {locale === 'ar'
                  ? 'يمكن إيقاف الفحص مؤقتاً أو طلب تحقق إضافي مع توثيق السبب.'
                  : 'Supports Start, Pause, Resume, Analyst Assignment, Additional Investigation, and Human Sign-Off.'}
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Select
                value={ddCase.assignedAnalyst}
                onChange={(e) =>
                  onUpdateWorkflow(ddCase.id, {
                    assignedAnalyst: e.target.value,
                    activitySummary: `Assigned ${ddCase.caseNumber} analyst to ${e.target.value}.`,
                  })
                }
                aria-label="Assign Analyst"
              >
                {ANALYSTS.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </Select>
              {ddCase.status === 'paused' ||
              ddCase.status === 'additional_investigation_requested' ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    onUpdateWorkflow(ddCase.id, {
                      status: 'in_progress',
                      activitySummary: `Resumed investigation on ${ddCase.caseNumber}.`,
                    })
                  }
                >
                  <PlayCircle className="h-3.5 w-3.5" />
                  <span>{locale === 'ar' ? 'استئناف الفحص' : 'Resume Case'}</span>
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    onUpdateWorkflow(ddCase.id, {
                      status: 'paused',
                      partialInvestigationReason:
                        partialReasonInput.trim() ||
                        'Paused by analyst awaiting external documentation.',
                      activitySummary: `Paused ${ddCase.caseNumber} with partial evidence preserved.`,
                    })
                  }
                >
                  <PauseCircle className="h-3.5 w-3.5" />
                  <span>{locale === 'ar' ? 'إيقاف مؤقت' : 'Pause Case'}</span>
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  onUpdateWorkflow(ddCase.id, {
                    workflowStep: getNextWorkflowStep(ddCase.workflowStep),
                    activitySummary: `Advanced workflow stage for ${ddCase.caseNumber}.`,
                  })
                }
              >
                <span>{locale === 'ar' ? 'المرحلة التالية' : 'Advance Stage'}</span>
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-4 space-y-3">
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-6">
            {WORKFLOW_STEPS_ORDER.map((step, idx) => {
              const completed = idx < currentStepIndex;
              const current = idx === currentStepIndex;
              return (
                <button
                  key={step}
                  type="button"
                  onClick={() =>
                    onUpdateWorkflow(ddCase.id, {
                      workflowStep: step,
                      activitySummary: `Moved ${ddCase.caseNumber} to ${step}.`,
                    })
                  }
                  className={cn(
                    'rounded border px-2.5 py-1.5 text-start text-[11px] transition-colors',
                    current
                      ? 'border-[#0F2942] bg-[#0F2942] font-semibold text-white'
                      : completed
                        ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]'
                        : 'border-[#E2E8F0] bg-white text-[#64748B] hover:bg-[#F8FAFC]'
                  )}
                >
                  {t.leadIntel.workflowSteps[step]}
                </button>
              );
            })}
          </div>

          {ddCase.partialInvestigationReason && (
            <div className="rounded border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-xs text-[#92400E]">
              <strong>{locale === 'ar' ? 'سبب التوقف / النقص:' : 'Partial Investigation Note:'}</strong>{' '}
              {ddCase.partialInvestigationReason}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Main Split: 7 Investigation Categories + Evidence vs Risk Assessment & Human Review */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Left 7 Columns: 7 Investigation Categories + Checks + Evidence */}
        <div className="space-y-4 xl:col-span-7">
          <Card>
            <CardHeader className="py-3.5">
              <CardTitle>
                {locale === 'ar'
                  ? 'محاور الفحص السبعة (A–G) وسجل الأدلة الموثقة'
                  : '7 Investigation Categories (A–G) & Evidence Log'}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 space-y-4">
              {/* Category Switcher */}
              <div className="flex flex-wrap gap-1.5">
                {INVESTIGATION_CATEGORIES.map((cat) => {
                  const active = cat === activeCategory;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setActiveCategory(cat)}
                      className={cn(
                        'rounded border px-2.5 py-1.5 text-[11px] font-medium transition-colors',
                        active
                          ? 'border-[#0D9488] bg-[#ECFDF5] font-semibold text-[#065F46]'
                          : 'border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC]'
                      )}
                    >
                      {t.leadIntel.investigationCategories[cat]}
                    </button>
                  );
                })}
              </div>

              {/* Category Verification Checks */}
              <div className="divide-y divide-[#E2E8F0] rounded border border-[#E2E8F0]">
                {categoryChecks.length === 0 ? (
                  <div className="p-3 text-xs text-[#64748B]">
                    No checklist items in this category yet.
                  </div>
                ) : (
                  categoryChecks.map((chk) => (
                    <div key={chk.id} className="p-3 space-y-2">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-semibold text-[#0F172A]">
                            {chk.checkLabel}
                          </div>
                          <div className="mt-0.5 text-[11px] text-[#64748B]">
                            {chk.notes} · <ProvenanceTag provenance={chk.provenance} locale={locale} />
                          </div>
                        </div>
                        <VerificationIndicator status={chk.status} locale={locale} />
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Select
                          value={chk.status}
                          onChange={(e) =>
                            onUpdateCheckStatus(
                              ddCase.id,
                              chk.id,
                              e.target.value as VerificationStatus,
                              chk.notes
                            )
                          }
                        >
                          {(['verified', 'unverified', 'discrepancy', 'red_flag', 'not_applicable'] as VerificationStatus[]).map(
                            (st) => (
                              <option key={st} value={st}>
                                {t.leadIntel.verificationStatuses[st]}
                              </option>
                            )
                          )}
                        </Select>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            onUpdateCheckStatus(
                              ddCase.id,
                              chk.id,
                              'discrepancy',
                              `${chk.notes} [Discrepancy flagged by analyst]`
                            )
                          }
                        >
                          <Flag className="h-3 w-3" />
                          <span>{locale === 'ar' ? 'الإبلاغ عن تضارب' : 'Flag Discrepancy'}</span>
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Evidence List + Manual Evidence Form */}
              <div className="flex items-center justify-between pt-1">
                <h4 className="text-xs font-semibold text-[#0F172A]">
                  {locale === 'ar' ? 'الأدلة الموثقة لهذا المحور' : 'Documented Evidence for Category'} ({categoryEvidence.length})
                </h4>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowAddEvidence((v) => !v)}
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{locale === 'ar' ? 'إضافة دليل يدوياً' : 'Add Evidence Manually'}</span>
                </Button>
              </div>

              {showAddEvidence && (
                <div className="rounded border border-[#CBD5E1] bg-[#F8FAFC] p-3.5 space-y-2.5 text-xs">
                  <div className="font-semibold text-[#0F2942]">
                    {locale === 'ar' ? 'تسجيل دليل جديد مع المصدر' : 'Record Traceable Evidence Entry'}
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <Input
                      value={evTitle}
                      onChange={(e) => setEvTitle(e.target.value)}
                      placeholder="Finding title..."
                    />
                    <Input
                      value={evSourceName}
                      onChange={(e) => setEvSourceName(e.target.value)}
                      placeholder="Source name (e.g. Chamber Extract, BL Ref)..."
                    />
                    <Select
                      value={evSourceType}
                      onChange={(e) => setEvSourceType(e.target.value as EvidenceSourceType)}
                    >
                      {EVIDENCE_SOURCE_TYPES.map((st) => (
                        <option key={st} value={st}>
                          {t.leadIntel.evidenceSourceTypes[st]}
                        </option>
                      ))}
                    </Select>
                    <Input
                      value={evSourceUrl}
                      onChange={(e) => setEvSourceUrl(e.target.value)}
                      placeholder="Reference URL (optional — do not fabricate)"
                    />
                    <Select
                      value={evVerStatus}
                      onChange={(e) => setEvVerStatus(e.target.value as VerificationStatus)}
                    >
                      {(['verified', 'unverified', 'discrepancy', 'red_flag', 'not_applicable'] as VerificationStatus[]).map(
                        (st) => (
                          <option key={st} value={st}>
                            {t.leadIntel.verificationStatuses[st]}
                          </option>
                        )
                      )}
                    </Select>
                    <Select
                      value={evConfidence}
                      onChange={(e) => setEvConfidence(e.target.value as ConfidenceLevel)}
                    >
                      {(['high', 'medium', 'low', 'unknown'] as ConfidenceLevel[]).map((c) => (
                        <option key={c} value={c}>
                          {t.leadIntel.confidenceLevels[c]}
                        </option>
                      ))}
                    </Select>
                    <Select
                      value={evRisk}
                      onChange={(e) => setEvRisk(e.target.value as RiskLevel)}
                    >
                      {(['low', 'medium', 'high', 'critical', 'unknown'] as RiskLevel[]).map((r) => (
                        <option key={r} value={r}>
                          {t.leadIntel.riskLevels[r]}
                        </option>
                      ))}
                    </Select>
                    <Select
                      value={evProvenance}
                      onChange={(e) => setEvProvenance(e.target.value as DataProvenance)}
                    >
                      {(['verified_fact', 'third_party_estimate', 'unverified_claim', 'ai_inference'] as DataProvenance[]).map(
                        (p) => (
                          <option key={p} value={p}>
                            {t.leadIntel.provenance[p]}
                          </option>
                        )
                      )}
                    </Select>
                  </div>
                  <Input
                    value={evExcerpt}
                    onChange={(e) => setEvExcerpt(e.target.value)}
                    placeholder="Evidence excerpt or analytical summary..."
                  />
                  <div className="flex justify-end gap-2">
                    <Button variant="ghost" size="sm" onClick={() => setShowAddEvidence(false)}>
                      {t.common.cancel}
                    </Button>
                    <Button variant="secondary" size="sm" onClick={handleSubmitEvidence}>
                      {t.common.save}
                    </Button>
                  </div>
                </div>
              )}

              <div className="divide-y divide-[#E2E8F0] rounded border border-[#E2E8F0]">
                {categoryEvidence.length === 0 ? (
                  <div className="p-3 text-xs text-[#64748B]">
                    No evidence attached in this category yet. Use “Add Evidence Manually” or run an analysis rule below.
                  </div>
                ) : (
                  categoryEvidence.map((ev) => (
                    <div key={ev.id} className="p-3 text-xs space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-[#0F172A]">{ev.findingTitle}</span>
                        <RiskIndicator level={ev.riskClassification} locale={locale} />
                      </div>
                      <p className="text-[#334155] leading-relaxed">{ev.findingDescription}</p>
                      <div className="text-[11px] text-[#64748B]">
                        <span>{t.leadIntel.evidenceSourceTypes[ev.sourceType]}</span> ·{' '}
                        <span>{ev.sourceName}</span> ·{' '}
                        <ProvenanceTag provenance={ev.provenance} locale={locale} /> ·{' '}
                        <span className="tabular-nums">{ev.dateAccessed}</span>
                      </div>
                      <div className="text-[11px] text-[#475569] italic">
                        {ev.excerptOrRef}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>

          {/* 11 Buyer Intelligence Verification Checks (API-Mediated) */}
          <Card>
            <CardHeader className="py-3.5">
              <CardTitle className="flex items-center gap-2">
                <Bot className="h-4 w-4 text-[#0D9488]" />
                <span>{t.leadIntel.hermesSkillsTitle}</span>
              </CardTitle>
              <CardDescription>
                {locale === 'ar'
                  ? 'تعمل جميع مهارات التحقق عبر حدود REST API فقط دون وصول مباشر لقاعدة البيانات.'
                  : 'Strictly API-mediated verification skills. External web/registry/sanctions feeds are currently disconnected.'}
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Select
                  className="flex-1 min-w-[220px]"
                  value={selectedSkillId}
                  onChange={(e) =>
                    setSelectedSkillId(e.target.value as BuyerIntelligenceSkillId)
                  }
                >
                  {HERMES_BUYER_INTELLIGENCE_SKILLS.map((sk) => (
                    <option key={sk.id} value={sk.id}>
                      {sk.title} ({sk.isLiveConnected ? 'Catalog Rules Ready' : 'Demo Simulation'})
                    </option>
                  ))}
                </Select>
                <Button variant="default" size="sm" onClick={handleRunSkill}>
                  <span>{locale === 'ar' ? 'تشغيل المهارة (محاكاة)' : 'Run Skill Simulation'}</span>
                </Button>
              </div>

              {skillResult && (
                <div className="rounded border border-[#CBD5E1] bg-[#F8FAFC] p-3 text-xs space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                    <span className="font-mono font-semibold text-[#0F2942]">
                      {skillResult.skillId}
                    </span>
                    <span className="tabular-nums">
                      {formatDateLabel(skillResult.executedAt, locale)}
                    </span>
                  </div>
                  <div className="text-[11px] font-medium text-[#B45309]">
                    {skillResult.externalSourceWarning}
                  </div>
                  <div className="font-semibold text-[#0F172A]">{skillResult.summary}</div>
                  <ul className="list-disc ps-4 space-y-0.5 text-[#334155]">
                    {skillResult.bulletFindings.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right 5 Columns: 9-Category Non-Averaging Risk Matrix & Reviewer Decision */}
        <div className="space-y-4 xl:col-span-5">
          <Card>
            <CardHeader className="py-3.5">
              <div className="flex items-center justify-between gap-2">
                <CardTitle>
                  {locale === 'ar'
                    ? 'تقييم المخاطر (٩ فئات — بدون حساب متوسط)'
                    : '9-Category Non-Averaging Risk Matrix'}
                </CardTitle>
                <RiskIndicator level={ddCase.riskAssessment.overallRiskLevel} locale={locale} />
              </div>
              <CardDescription>
                {locale === 'ar'
                  ? 'نقص البيانات يُعامل كـ غير معروف وليس مخاطرة سلبية؛ المخاطر الحرجة لا يتم تخفيفها.'
                  : 'Missing info = Unknown (not negative). Critical/High risks are never averaged down.'}
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4 space-y-3">
              <div className="divide-y divide-[#E2E8F0] rounded border border-[#E2E8F0]">
                {RISK_CATEGORIES_ORDER.map((cat) => {
                  const item = ddCase.riskAssessment.categoryRisks[cat];
                  return (
                    <div key={cat} className="p-2.5 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#0F172A]">
                          {t.leadIntel.riskCategories[cat]}
                        </span>
                        <Select
                          value={item.level}
                          onChange={(e) => {
                            const nextLvl = e.target.value as RiskLevel;
                            onUpdateRiskCategory(
                              ddCase.id,
                              cat,
                              nextLvl,
                              item.rationale,
                              nextLvl === 'unknown'
                            );
                          }}
                        >
                          {(['low', 'medium', 'high', 'critical', 'unknown'] as RiskLevel[]).map(
                            (lvl) => (
                              <option key={lvl} value={lvl}>
                                {t.leadIntel.riskLevels[lvl]}
                              </option>
                            )
                          )}
                        </Select>
                      </div>
                      <div className="text-[11px] text-[#64748B]">
                        {item.rationale}
                        {item.missingInfoOnly && (
                          <span className="ms-1 font-medium text-[#0369A1]">
                            (Missing info ≠ negative risk)
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {ddCase.riskAssessment.overriddenByUser && (
                <div className="rounded border border-[#CBD5E1] bg-[#F8FAFC] p-2.5 text-[11px] text-[#334155]">
                  <strong>Override recorded by {ddCase.riskAssessment.overriddenByUser}:</strong>{' '}
                  {ddCase.riskAssessment.overrideJustification}
                </div>
              )}

              <Button
                variant="outline"
                size="sm"
                className="w-full"
                onClick={() => setOverrideOpen(true)}
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                <span>
                  {locale === 'ar'
                    ? 'تجاوز مستوى المخاطر مع توثيق السبب'
                    : 'Override Overall Risk (Requires Justification)'}
                </span>
              </Button>
            </CardContent>
          </Card>

          {/* Human Reviewer Approval Gate */}
          <Card>
            <CardHeader className="py-3.5">
              <CardTitle>
                {locale === 'ar' ? 'قرار المراجع البشري واعتماد الفحص' : 'Human Reviewer Sign-Off & Decisions'}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 space-y-3 text-xs">
              <Input
                value={partialReasonInput}
                onChange={(e) => setPartialReasonInput(e.target.value)}
                placeholder={
                  locale === 'ar'
                    ? 'ملاحظة طلب تحقق إضافي أو تعليق المراجع...'
                    : 'Reviewer rationale or additional investigation note...'
                }
              />
              <Input
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder={
                  locale === 'ar'
                    ? 'تعليق القرار النهائي (الاعتماد / الرفض)...'
                    : 'Decision comments (required for audit log)...'
                }
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    onReviewerDecision(
                      ddCase.id,
                      'approved',
                      reviewComment.trim() || 'Approved after analyst review.'
                    );
                    setReviewComment('');
                  }}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{locale === 'ar' ? 'اعتماد الفحص' : 'Approve Case'}</span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    onUpdateWorkflow(ddCase.id, {
                      status: 'additional_investigation_requested',
                      partialInvestigationReason:
                        partialReasonInput.trim() ||
                        'Additional corporate/financial investigation requested.',
                      activitySummary: `Requested additional investigation for ${ddCase.caseNumber}.`,
                    });
                  }}
                >
                  <UserCheck className="h-3.5 w-3.5" />
                  <span>{locale === 'ar' ? 'طلب تحقق إضافي' : 'Request More Info'}</span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="text-[#DC2626] hover:bg-[#FEF2F2]"
                  onClick={() => {
                    onReviewerDecision(
                      ddCase.id,
                      'rejected',
                      reviewComment.trim() || 'Rejected due to unresolved compliance/risk flags.'
                    );
                    setReviewComment('');
                  }}
                >
                  <XCircle className="h-3.5 w-3.5" />
                  <span>{locale === 'ar' ? 'رفض الحالة' : 'Reject Case'}</span>
                </Button>
              </div>

              {ddCase.reviewerDecisions.length > 0 && (
                <div className="border-t border-[#E2E8F0] pt-3 space-y-2">
                  <div className="text-[11px] font-semibold text-[#64748B]">
                    {locale === 'ar' ? 'سجل قرارات المراجعة' : 'Approval History'}
                  </div>
                  {ddCase.reviewerDecisions.map((dec) => (
                    <div key={dec.id} className="rounded border border-[#E2E8F0] p-2.5 text-[11px]">
                      <div className="flex items-center justify-between font-semibold text-[#0F172A]">
                        <span>
                          {dec.reviewerName} · {dec.decision.toUpperCase()}
                        </span>
                        <span className="font-mono text-[#64748B] tabular-nums">
                          {formatDateLabel(dec.decidedAt, locale)}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[#475569]">{dec.comments}</div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Override Risk Dialog */}
      <ConfirmDialog
        open={overrideOpen}
        title={locale === 'ar' ? 'تجاوز تصنيف المخاطر الكلي' : 'Override Overall Risk Classification'}
        description={
          locale === 'ar'
            ? 'يتطلب هذا الإجراء تدوين مبرر مراجع معتمد في سجل التدقيق.'
            : 'Documented justification is mandatory before overriding non-averaged risk.'
        }
        confirmLabel={t.common.save}
        cancelLabel={t.common.cancel}
        onConfirm={() => {
          if (!overrideJustification.trim()) return;
          onOverrideRisk(ddCase.id, overrideLevel, overrideJustification.trim());
          setOverrideJustification('');
          setOverrideOpen(false);
        }}
        onCancel={() => setOverrideOpen(false)}
      >
        <div className="space-y-2.5">
          <Select
            className="w-full"
            value={overrideLevel}
            onChange={(e) => setOverrideLevel(e.target.value as RiskLevel)}
          >
            {(['low', 'medium', 'high', 'critical', 'unknown'] as RiskLevel[]).map((lvl) => (
              <option key={lvl} value={lvl}>
                {t.leadIntel.riskLevels[lvl]}
              </option>
            ))}
          </Select>
          <Input
            value={overrideJustification}
            onChange={(e) => setOverrideJustification(e.target.value)}
            placeholder="Mandatory documented justification..."
          />
        </div>
      </ConfirmDialog>
    </LeadModuleShell>
  );
}
