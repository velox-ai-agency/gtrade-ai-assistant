import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileText,
  Flag,
  HelpCircle,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  INVESTIGATION_CATEGORIES,
  RISK_CATEGORIES_ORDER,
  WORKFLOW_STEPS_ORDER,
} from '../../data/sampleLeadData';
import { getTranslations } from '../../i18n';
import { cn, formatDateLabel } from '../../lib/utils';
import {
  fetchSanctionsStoreStatus,
  runLiveCounterpartyDueDiligence,
  SanctionsStatusResponse,
  triggerSanctionsRefresh,
} from '../../services/dueDiligenceApiService';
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
import { ScopedRecordRef } from '../../types/hermes';
import {
  DueDiligenceField,
  DueDiligenceReport,
  FieldVerificationStatus,
} from '../../types/dueDiligenceVerification';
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
import { DataTable, DataTableColumn } from '../ui/data-table';
import { ConfirmDialog } from '../ui/dialog';
import { FormField } from '../ui/form-field';
import { Input } from '../ui/input';
import { Select } from '../ui/select';
import { SemanticStatus, StatusBadge } from '../ui/status-badge';
import { TabsBar } from '../ui/tabs';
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
  onScopeChange?: (scope: ScopedRecordRef) => void;
  onTriggerAssistantAction?: (prompt: string) => void;
}

type WorkspaceTab = 'verify' | 'evidence' | 'decision';

interface LiveFieldRowItem {
  id: string;
  label: string;
  field: DueDiligenceField<unknown>;
  formatter?: (val: unknown) => string;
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
  onScopeChange,
  onTriggerAssistantAction,
}: DueDiligenceWorkspacePageProps) {
  const t = getTranslations(locale);
  const ddCase =
    state.cases.find((c) => c.id === selectedCaseId) ?? state.cases[0];

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('verify');
  const [showAllStages, setShowAllStages] = useState(false);
  const [showCategories, setShowCategories] = useState(false);

  // Checklist & Manual Evidence
  const [activeCategory, setActiveCategory] =
    useState<InvestigationCategory>('company_identity');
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
  const [evValidationError, setEvValidationError] = useState<string | null>(null);

  // Risk & Decision
  const [partialReasonInput, setPartialReasonInput] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [overrideLevel, setOverrideLevel] = useState<RiskLevel>('medium');
  const [overrideJustification, setOverrideJustification] = useState('');

  // Optional Legacy Simulator
  const [selectedSkillId, setSelectedSkillId] =
    useState<BuyerIntelligenceSkillId>('company-verification');
  const [skillResult, setSkillResult] = useState<SkillExecutionOutput | null>(null);

  // Live Counterparty Verification
  const [verifyDomain, setVerifyDomain] = useState('');
  const [verifyCompany, setVerifyCompany] = useState('');
  const [verifyEmail, setVerifyEmail] = useState('');
  const [verifyVat, setVerifyVat] = useState('');
  const [verifyInputError, setVerifyInputError] = useState<string | null>(null);
  const [verifyLoading, setVerifyLoading] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [liveReport, setLiveReport] = useState<DueDiligenceReport | null>(null);
  const [sanctionsStatus, setSanctionsStatus] = useState<SanctionsStatusResponse | null>(null);
  const [sanctionsRefreshing, setSanctionsRefreshing] = useState(false);
  const [savedToCaseNotice, setSavedToCaseNotice] = useState(false);

  const ddLead = ddCase ? state.leads.find((l) => l.id === ddCase.leadId) : undefined;
  const ddCompany = ddCase
    ? state.companies.find((c) => c.id === ddCase.buyerCompanyId)
    : undefined;

  useEffect(() => {
    if (!ddCompany || !ddLead) return;
    setVerifyCompany(ddCompany.legalName);
    setVerifyDomain(
      (ddCompany.website || '').replace(/^https?:\/\//i, '').replace(/\/.*$/, '')
    );
    setVerifyEmail(
      ddCompany.corporateEmail || ddCompany.contacts[0]?.businessEmail || ''
    );
    setVerifyVat(ddCompany.taxIdNumber || '');
    setVerifyInputError(null);
    setLiveReport(null);
    setVerifyError(null);
    setSavedToCaseNotice(false);
  }, [ddCase?.id, ddCompany, ddLead]);

  useEffect(() => {
    fetchSanctionsStoreStatus()
      .then(setSanctionsStatus)
      .catch(() => undefined);
  }, []);

  const openChecksCount = ddCase
    ? ddCase.checks.filter(
        (c) =>
          c.status === 'unverified' ||
          c.status === 'discrepancy' ||
          c.status === 'red_flag'
      ).length
    : 0;

  useEffect(() => {
    if (!onScopeChange || !ddCase || !ddCompany) return;
    onScopeChange({
      recordType: 'workspace',
      recordId: ddCase.id,
      taskType: 'workspace_assist',
      screenName: t.modules.lg_due_diligence.title,
      label: `${ddCase.caseNumber} · ${ddCompany.legalName}`,
      openDraftSnapshot: {
        caseNumber: ddCase.caseNumber,
        companyName: ddCompany.legalName,
        country: ddCompany.registrationCountry,
        website: ddCompany.website,
        caseStatus: ddCase.status,
        overallRiskLevel: ddCase.riskAssessment.overallRiskLevel,
        openChecksCount,
      },
    });
  }, [
    ddCase?.id,
    ddCase?.status,
    ddCase?.riskAssessment.overallRiskLevel,
    ddCompany?.legalName,
    openChecksCount,
    onScopeChange,
    t.modules.lg_due_diligence.title,
  ]);

  if (!ddCase || !ddLead || !ddCompany) return null;

  const lead = ddLead;
  const company = ddCompany;
  const categoryChecks = ddCase.checks.filter((c) => c.category === activeCategory);
  const categoryEvidence = ddCase.evidence.filter((e) => e.category === activeCategory);
  const currentStepIndex = WORKFLOW_STEPS_ORDER.indexOf(ddCase.workflowStep);
  const stagePercent = Math.round(((currentStepIndex + 1) / WORKFLOW_STEPS_ORDER.length) * 100);
  const openChecks = ddCase.checks.filter(
    (c) =>
      c.status === 'unverified' ||
      c.status === 'discrepancy' ||
      c.status === 'red_flag'
  );
  const isAiDiscoveredBuyer =
    lead.leadSourceName.toLowerCase().includes('ai') ||
    company.businessActivity.provenance === 'ai_inference';

  const hasPossibleMatch = Boolean(
    ddCase.riskAssessment.sanctionsEscalationRequired ||
      ddCase.checks.some((c) => c.status === 'discrepancy' || c.status === 'red_flag') ||
      (liveReport && liveReport.checks.sanctions.matched.value === true)
  );

  const summaryNextAction =
    openChecks.length > 0 && !liveReport
      ? {
          label:
            locale === 'ar' ? 'تشغيل الفحص الآلي' : 'Run Counterparty Check',
          onClick: () => setActiveTab('verify'),
        }
      : openChecks.length > 0
        ? {
            label:
              locale === 'ar'
                ? 'مراجعة البنود المفتوحة'
                : 'Review Missing Items',
            onClick: () => {
              setActiveTab('evidence');
              setShowCategories(true);
            },
          }
        : {
            label:
              locale === 'ar' ? 'المراجعة والقرار البشري' : 'Review & Decide',
            onClick: () => setActiveTab('decision'),
          };

  const handleSubmitEvidence = () => {
    if (!evTitle.trim() || !evSourceName.trim()) {
      setEvValidationError(
        locale === 'ar'
          ? 'يرجى إدخال عنوان النتيجة واسم المصدر.'
          : 'Finding title and source name are required.'
      );
      return;
    }
    setEvValidationError(null);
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

  const handleRunLiveVerification = async () => {
    if (!verifyCompany.trim() && !verifyDomain.trim() && !verifyEmail.trim()) {
      setVerifyInputError(
        locale === 'ar'
          ? 'أدخل اسم الشركة أو النطاق أو البريد الإلكتروني على الأقل.'
          : 'Enter at least a company name, domain, or email address.'
      );
      return;
    }
    setVerifyInputError(null);
    setVerifyLoading(true);
    setVerifyError(null);
    setSavedToCaseNotice(false);
    try {
      const report = await runLiveCounterpartyDueDiligence({
        domain: verifyDomain.trim() || undefined,
        company: verifyCompany.trim() || undefined,
        email: verifyEmail.trim() || undefined,
        vatNumber: verifyVat.trim() || undefined,
        claimedProducts: lead.productInterests,
      });
      setLiveReport(report);
    } catch (err) {
      setVerifyError(
        err instanceof Error ? err.message : 'Unable to run counterparty verification.'
      );
    } finally {
      setVerifyLoading(false);
    }
  };

  const handleRefreshSanctions = async () => {
    setSanctionsRefreshing(true);
    setVerifyError(null);
    try {
      const updated = await triggerSanctionsRefresh(true);
      setSanctionsStatus(updated);
    } catch (err) {
      setVerifyError(
        err instanceof Error ? err.message : 'Unable to update sanctions lists.'
      );
    } finally {
      setSanctionsRefreshing(false);
    }
  };

  const handleImportLiveFindings = () => {
    if (!liveReport) return;
    const summaryUrl = liveReport.auditLog.find((a) => a.outcome === 'ok')?.url ?? null;
    onAddManualEvidence(ddCase.id, {
      findingTitle: `Verification Result: ${liveReport.verdict.decision.replace(/_/g, ' ')} (${
        liveReport.verdict.score !== null ? `${liveReport.verdict.score}/100` : 'Incomplete'
      })`,
      findingDescription: liveReport.verdict.summary,
      category: 'company_identity',
      sourceName: `Automated Check (${liveReport.runId.slice(0, 14)})`,
      sourceUrl: summaryUrl,
      sourceType: 'regulatory_authority',
      publicationDate: liveReport.checkedAt.slice(0, 10),
      excerptOrRef: `Sources consulted: ${liveReport.auditLog.length}. Deductions: ${
        liveReport.verdict.penalties.map((p) => `${p.code} (-${p.points})`).join(', ') || 'None'
      }.`,
      verificationStatus:
        liveReport.verdict.decision === 'reject'
          ? 'red_flag'
          : liveReport.verdict.decision === 'low_risk'
            ? 'verified'
            : 'unverified',
      confidenceLevel: liveReport.verdict.decision === 'incomplete' ? 'low' : 'high',
      riskClassification:
        liveReport.verdict.riskLevel === 'incomplete'
          ? 'unknown'
          : liveReport.verdict.riskLevel,
      provenance:
        liveReport.verdict.decision === 'incomplete' ? 'unverified_claim' : 'verified_fact',
      analystComments: 'Saved from automated counterparty verification.',
      createdBy: ddCase.assignedAnalyst,
    });
    setSavedToCaseNotice(true);
  };

  const fieldStatusBadge = (status: FieldVerificationStatus) => {
    const config: Record<
      FieldVerificationStatus,
      { label: string; semantic: SemanticStatus }
    > = {
      verified: { label: 'Verified', semantic: 'verified' },
      found_unverified: { label: 'Possible match / Review', semantic: 'review' },
      searched_not_found: { label: 'Not Found', semantic: 'unknown' },
      not_searched: { label: 'Not Checked', semantic: 'unknown' },
      failed: { label: 'Failed', semantic: 'critical' },
      conflicting: { label: 'Conflict', semantic: 'review' },
    };
    const item = config[status];
    return <StatusBadge status={item.semantic} label={item.label} />;
  };

  const formatSourceLabel = (sourceUrl: string) => {
    const clickableUrl = /^https?:\/\//i.test(sourceUrl) ? sourceUrl : null;
    if (clickableUrl) {
      return (
        <a
          href={clickableUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-[var(--primary)] hover:underline"
          title={sourceUrl}
        >
          <span className="truncate">{new URL(clickableUrl).hostname}</span>
          <ExternalLink className="h-3 w-3 shrink-0" />
        </a>
      );
    }
    return (
      <span title={sourceUrl} className="truncate type-caption text-[var(--text-muted)]">
        {sourceUrl.startsWith('storage://')
          ? 'Local sanctions lists'
          : sourceUrl.startsWith('dns://')
            ? 'DNS lookup'
            : sourceUrl.startsWith('whois://')
              ? 'WHOIS registry'
              : 'Not queried'}
      </span>
    );
  };

  const liveRows: LiveFieldRowItem[] = liveReport
    ? [
        {
          id: 'sanctions',
          label: 'Sanctions Screening',
          field: liveReport.checks.sanctions.matched,
          formatter: (v) =>
            v === true
              ? 'Possible match found — escalation required'
              : 'No match found in lists checked (Not clearance)',
        },
        {
          id: 'domain_age',
          label: 'Domain Age',
          field: liveReport.checks.domain.ageInMonths,
          formatter: (v) => `${v} months`,
        },
        {
          id: 'registrar',
          label: 'Domain Registrar',
          field: liveReport.checks.domain.registrar,
        },
        {
          id: 'mx',
          label: 'Email Mail Servers (MX)',
          field: liveReport.checks.email.mxRecords,
          formatter: (v) =>
            Array.isArray(v) && v.length > 0
              ? v.map((m: { exchange?: string }) => m.exchange).join(', ')
              : 'None found',
        },
        {
          id: 'email_type',
          label: 'Email Type',
          field: liveReport.checks.email.classification,
        },
        {
          id: 'email_vs_site',
          label: 'Email vs. Website Domain',
          field: liveReport.checks.email.emailDomainVsSiteDomain,
        },
        {
          id: 'https',
          label: 'Website HTTPS',
          field: liveReport.checks.web.validHttps,
          formatter: (v) => (v === true ? 'Valid HTTPS' : 'Not available'),
        },
        {
          id: 'contact',
          label: 'Contact Page',
          field: liveReport.checks.web.hasContactPage,
          formatter: (v) =>
            v && typeof v === 'object' && 'found' in v
              ? (v as { found: boolean }).found
                ? 'Found on website'
                : 'Not found'
              : String(v),
        },
        {
          id: 'reg_id',
          label: 'Registry ID',
          field: liveReport.checks.registries.registrationNumber,
        },
        {
          id: 'jurisdiction',
          label: 'Jurisdiction',
          field: liveReport.checks.registries.jurisdiction,
        },
        {
          id: 'comp_status',
          label: 'Company Status',
          field: liveReport.checks.registries.companyStatus,
        },
        {
          id: 'risk_news',
          label: 'Risk News (24 months)',
          field: liveReport.checks.riskNews.summaryCounts,
          formatter: (v) =>
            v && typeof v === 'object' && 'total' in v
              ? `${(v as { total: number }).total} mention(s)`
              : String(v),
        },
      ]
    : [];

  const liveColumns: DataTableColumn<LiveFieldRowItem>[] = [
    {
      id: 'check',
      header: locale === 'ar' ? 'الفحص' : 'Check',
      cellClassName: 'font-medium text-[var(--text-primary)]',
      render: (item) => item.label,
    },
    {
      id: 'status',
      header: locale === 'ar' ? 'الحالة' : 'Status',
      render: (item) => fieldStatusBadge(item.field.status),
    },
    {
      id: 'finding',
      header: locale === 'ar' ? 'النتيجة' : 'Finding',
      cellClassName: 'type-caption text-[var(--text-secondary)] max-w-[260px] truncate',
      render: (item) => {
        const displayVal =
          item.field.value === null || item.field.value === undefined
            ? '—'
            : item.formatter
              ? item.formatter(item.field.value)
              : typeof item.field.value === 'object'
                ? JSON.stringify(item.field.value)
                : String(item.field.value);
        return <span title={displayVal}>{displayVal}</span>;
      },
    },
    {
      id: 'source',
      header: locale === 'ar' ? 'المصدر' : 'Source',
      cellClassName: 'type-caption max-w-[200px] truncate',
      render: (item) => formatSourceLabel(item.field.source_url),
    },
  ];

  const verdictStyle =
    liveReport?.verdict.decision === 'low_risk'
      ? 'border-[var(--status-verified-border)] bg-[var(--status-verified-bg)] text-[var(--status-verified-fg)]'
      : liveReport?.verdict.decision === 'medium_risk'
        ? 'border-[var(--status-review-border)] bg-[var(--status-review-bg)] text-[var(--status-review-fg)]'
        : 'border-[var(--status-critical-border)] bg-[var(--status-critical-bg)] text-[var(--status-critical-fg)]';

  const verdictLabel: Record<DueDiligenceReport['verdict']['decision'], string> = {
    low_risk:
      locale === 'ar'
        ? 'مخاطر منخفضة مبدئياً (تتطلب مراجعة بشرية)'
        : 'Indicated Low Risk (Requires Human Sign-Off)',
    medium_risk: locale === 'ar' ? 'مخاطر متوسطة' : 'Medium Risk',
    high_risk: locale === 'ar' ? 'مخاطر مرتفعة' : 'High Risk',
    reject: locale === 'ar' ? 'مرفوض — تطابق عقوبات' : 'Rejected — Sanctions Match',
    incomplete: locale === 'ar' ? 'فحص غير مكتمل' : 'Incomplete Check',
  };

  const workspaceTabs: Array<{ id: WorkspaceTab; label: string; count?: number }> = [
    {
      id: 'verify',
      label: locale === 'ar' ? '١. التحقق الآلي' : '1. Counterparty Check',
    },
    {
      id: 'evidence',
      label: locale === 'ar' ? '٢. قائمة الفحص والأدلة' : '2. Checklist & Evidence',
      count: ddCase.evidence.length,
    },
    {
      id: 'decision',
      label: locale === 'ar' ? '٣. المخاطر والقرار البشري' : '3. Risk & Sign-Off',
    },
  ];

  return (
    <LeadModuleShell
      locale={locale}
      activeSubId="lg_due_diligence"
      title={company.legalName}
      subtitle={`${ddCase.caseNumber} · ${t.leadIntel.caseStatuses[ddCase.status]} · ${t.leadIntel.workflowSteps[ddCase.workflowStep]}`}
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
            variant="ghost"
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
            <span>{locale === 'ar' ? 'تقرير الحالة' : 'Generate Report'}</span>
          </Button>
        </>
      }
    >
      {/* One-Screen Due Diligence Summary (Progressive Disclosure Entry, Generous Decision Whitespace) */}
      <Card data-testid="dd-summary-card">
        <CardContent className="p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="type-section-title text-[var(--text-primary)]">
                {locale === 'ar' ? 'ملخص الفحص' : 'Due Diligence Summary'}
              </span>
              {isAiDiscoveredBuyer && (
                <StatusBadge
                  status="review"
                  label={t.dashboard.decisions.unverifiedTag}
                />
              )}
              {hasPossibleMatch && (
                <StatusBadge
                  status="review"
                  label={locale === 'ar' ? 'تطابق محتمل / يتطلب مراجعة' : 'Possible match'}
                />
              )}
              <span className="type-caption text-[var(--text-muted)]">
                {locale === 'ar'
                  ? 'أدلة فقط — لا تُعد موافقة تلقائية أو تصنيفاً آمناً'
                  : 'Evidence only — never automatic clearance or approval'}
              </span>
            </div>

            {onTriggerAssistantAction && (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    onTriggerAssistantAction(t.hermesAssistant.actionSummarizeBuyer)
                  }
                  data-testid="dd-summarize-buyer-btn"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[var(--primary)]" />
                  <span>{t.hermesAssistant.actionSummarizeBuyer}</span>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    onTriggerAssistantAction(t.hermesAssistant.actionWhatIsMissing)
                  }
                  data-testid="dd-what-is-missing-btn"
                >
                  <HelpCircle className="h-3.5 w-3.5" />
                  <span>{t.hermesAssistant.actionWhatIsMissing}</span>
                </Button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4 items-start">
            <div className="space-y-1">
              <div className="type-caption text-[var(--text-muted)]">
                {locale === 'ar' ? 'حالة الفحص' : 'Screening Status'}
              </div>
              <div className="type-section-title text-[var(--text-primary)]">
                {t.leadIntel.caseStatuses[ddCase.status]}
              </div>
              <div className="type-caption text-[var(--text-muted)]">
                {t.leadIntel.workflowSteps[ddCase.workflowStep]}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="type-caption text-[var(--text-muted)]">
                {locale === 'ar' ? 'فئة المخاطر' : 'Risk Category'}
              </div>
              <div>
                <RiskIndicator
                  level={ddCase.riskAssessment.overallRiskLevel}
                  locale={locale}
                />
              </div>
              <div className="type-caption text-[var(--text-muted)]">
                {locale === 'ar'
                  ? 'غير متوسط الحسابي — يتطلب اعتماداً بشرياً'
                  : 'Non-averaging · requires human decision'}
              </div>
            </div>

            <div className="space-y-1">
              <div className="type-caption text-[var(--text-muted)]">
                {locale === 'ar' ? 'بنود مفتوحة أو ناقصة' : 'Open / Missing Items'}
              </div>
              <div className="font-mono type-section-title font-bold text-[var(--text-primary)] tabular-nums">
                {openChecks.length}
              </div>
              <div className="type-caption text-[var(--text-muted)] truncate">
                {openChecks.length > 0
                  ? openChecks
                      .slice(0, 2)
                      .map((c) => c.checkLabel)
                      .join(' · ')
                  : locale === 'ar'
                    ? 'لا توجد بنود ناقصة مفتوحة'
                    : 'No open missing items'}
              </div>
            </div>

            <div className="flex flex-col items-start lg:items-end justify-center gap-1.5">
              <div className="type-caption text-[var(--text-muted)]">
                {locale === 'ar' ? 'الإجراء التالي' : 'Next Action'}
              </div>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={summaryNextAction.onClick}
                data-testid="dd-summary-next-action-btn"
              >
                <span>{summaryNextAction.label}</span>
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Escalation Alert (only shown when human gate is required) */}
      {(ddCase.riskAssessment.requiresAuthorizedHumanReview ||
        ddCase.riskAssessment.sanctionsEscalationRequired) && (
        <div className="flex flex-wrap items-center gap-3 rounded-[var(--radius-base)] border border-[var(--status-critical-border)] bg-[var(--status-critical-bg)] px-4 py-3 type-caption text-[var(--status-critical-fg)]">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <div className="min-w-0 flex-1">
            <span className="font-semibold">
              {ddCase.riskAssessment.sanctionsEscalationRequired
                ? locale === 'ar'
                  ? 'مراجعة إلزامية للعقوبات: '
                  : 'Compliance Review Required: '
                : locale === 'ar'
                  ? 'بوابة مخاطر مرتفعة: '
                  : 'Human Review Required: '}
            </span>
            <span>{ddCase.riskAssessment.overallRationale}</span>
          </div>
          <Button
            variant="danger"
            size="sm"
            onClick={() => setActiveTab('decision')}
          >
            <span>{locale === 'ar' ? 'اتخاذ القرار' : 'Review & Decide'}</span>
          </Button>
        </div>
      )}

      {/* Compact Workflow Bar (12 Stages collapsed on demand) */}
      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-[220px] flex-1 space-y-1.5">
              <div className="flex items-center gap-2 type-caption">
                <span className="font-semibold text-[var(--text-primary)]">
                  {locale === 'ar'
                    ? `المرحلة ${currentStepIndex + 1} من ${WORKFLOW_STEPS_ORDER.length}:`
                    : `Stage ${currentStepIndex + 1} of ${WORKFLOW_STEPS_ORDER.length}:`}
                </span>
                <span className="text-[var(--text-secondary)]">
                  {t.leadIntel.workflowSteps[ddCase.workflowStep]}
                </span>
                <span className="text-[var(--text-muted)] tabular-nums">({stagePercent}%)</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface-muted)]">
                <div
                  className="h-full rounded-full bg-[var(--primary)] transition-all duration-200"
                  style={{ width: `${stagePercent}%` }}
                />
              </div>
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
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    onUpdateWorkflow(ddCase.id, {
                      status: 'in_progress',
                      activitySummary: `Resumed investigation on ${ddCase.caseNumber}.`,
                    })
                  }
                >
                  <PlayCircle className="h-3.5 w-3.5" />
                  <span>{locale === 'ar' ? 'استئناف' : 'Resume'}</span>
                </Button>
              ) : (
                <Button
                  variant="ghost"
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
                  <span>{locale === 'ar' ? 'إيقاف مؤقت' : 'Pause'}</span>
                </Button>
              )}

              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  onUpdateWorkflow(ddCase.id, {
                    workflowStep: getNextWorkflowStep(ddCase.workflowStep),
                    activitySummary: `Advanced workflow stage for ${ddCase.caseNumber}.`,
                  })
                }
              >
                <span>{locale === 'ar' ? 'المرحلة التالية' : 'Next Stage'}</span>
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setShowAllStages((v) => !v)}
              >
                <span>{locale === 'ar' ? 'كل المراحل' : 'All Stages'}</span>
                {showAllStages ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </Button>
            </div>
          </div>

          {showAllStages && (
            <div className="grid grid-cols-2 gap-2 border-t border-[var(--border-subtle)] pt-3 sm:grid-cols-4 lg:grid-cols-6">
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
                      'rounded-[var(--radius-base)] border px-2.5 py-1.5 text-start type-caption transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]',
                      current
                        ? 'border-[var(--primary)] bg-[var(--primary)] font-semibold text-[var(--primary-foreground)]'
                        : completed
                          ? 'border-[var(--status-verified-border)] bg-[var(--status-verified-bg)] text-[var(--status-verified-fg)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-muted)] hover:bg-[var(--bg-surface-muted)]'
                    )}
                  >
                    {idx + 1}. {t.leadIntel.workflowSteps[step]}
                  </button>
                );
              })}
            </div>
          )}

          {ddCase.partialInvestigationReason && (
            <div className="border-t border-[var(--border-subtle)] pt-2.5 type-caption text-[var(--status-review-fg)]">
              <strong>{locale === 'ar' ? 'ملاحظة الحالة:' : 'Note:'}</strong>{' '}
              {ddCase.partialInvestigationReason}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Focused 3-Tab Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <TabsBar
          items={workspaceTabs}
          activeId={activeTab}
          onChange={setActiveTab}
          ariaLabel="Due diligence workspace sections"
          className="flex-1"
        />

        <div className="flex items-center gap-2 type-caption text-[var(--text-muted)]">
          <span>{locale === 'ar' ? 'المخاطر الكلية:' : 'Current Overall Risk:'}</span>
          <RiskIndicator level={ddCase.riskAssessment.overallRiskLevel} locale={locale} />
        </div>
      </div>

      {/* TAB 1: COUNTERPARTY CHECK */}
      {activeTab === 'verify' && (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-[var(--primary)]" />
                  <span>
                    {locale === 'ar'
                      ? 'فحص أدلة الطرف المقابل'
                      : 'Counterparty Evidence Check'}
                  </span>
                </CardTitle>
                <CardDescription>
                  {locale === 'ar'
                    ? 'أدخل اسم الشركة أو النطاق أو البريد الإلكتروني لتشغيل ٦ فحوصات آلية في آن واحد. النتائج للتحقق ولا تعد موافقة تلقائية.'
                    : 'Checks global sanctions lists, domain age, email MX records, HTTPS website, corporate registries, and risk news in parallel. Evidence only — requires human review.'}
                </CardDescription>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={sanctionsRefreshing}
                onClick={handleRefreshSanctions}
              >
                <RefreshCw className={cn('h-3.5 w-3.5', sanctionsRefreshing && 'animate-spin')} />
                <span>
                  {sanctionsRefreshing
                    ? 'Updating sanctions lists...'
                    : sanctionsStatus?.seeded
                      ? `Update sanctions (${sanctionsStatus.totalEntries.toLocaleString()} records)`
                      : 'Download sanctions lists'}
                </span>
              </Button>
            </div>
          </CardHeader>

          <CardContent className="p-5 pt-0 space-y-5">
            {/* Clean 4-Field Form + Single Primary CTA */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 items-end">
              <div className="lg:col-span-3">
                <FormField
                  id="dd-verify-company"
                  label={locale === 'ar' ? 'اسم الشركة' : 'Company Name'}
                  error={verifyInputError}
                >
                  <Input
                    value={verifyCompany}
                    onChange={(e) => {
                      setVerifyCompany(e.target.value);
                      if (verifyInputError) setVerifyInputError(null);
                    }}
                    placeholder="e.g. Fresh Citrus BV"
                  />
                </FormField>
              </div>
              <div className="lg:col-span-3">
                <FormField
                  id="dd-verify-domain"
                  label={locale === 'ar' ? 'نطاق الموقع' : 'Website Domain'}
                >
                  <Input
                    value={verifyDomain}
                    onChange={(e) => setVerifyDomain(e.target.value)}
                    placeholder="e.g. company.nl"
                  />
                </FormField>
              </div>
              <div className="lg:col-span-3">
                <FormField
                  id="dd-verify-email"
                  label={locale === 'ar' ? 'البريد الإلكتروني' : 'Contact Email'}
                >
                  <Input
                    value={verifyEmail}
                    onChange={(e) => setVerifyEmail(e.target.value)}
                    placeholder="buyer@company.nl"
                  />
                </FormField>
              </div>
              <div className="lg:col-span-3 flex items-end gap-2">
                <div className="flex-1">
                  <FormField
                    id="dd-verify-vat"
                    label={locale === 'ar' ? 'الرقم الضريبي (اختياري)' : 'EU VAT (Optional)'}
                  >
                    <Input
                      value={verifyVat}
                      onChange={(e) => setVerifyVat(e.target.value)}
                      placeholder="NL123456789B01"
                    />
                  </FormField>
                </div>
                <Button
                  variant="primary"
                  size="default"
                  disabled={verifyLoading}
                  onClick={handleRunLiveVerification}
                  className="shrink-0"
                >
                  {verifyLoading
                    ? locale === 'ar'
                      ? 'جاري الفحص...'
                      : 'Checking...'
                    : locale === 'ar'
                      ? 'بدء الفحص'
                      : 'Run Check'}
                </Button>
              </div>
            </div>

            {verifyError && (
              <div
                role="alert"
                className="rounded-[var(--radius-base)] border border-[var(--status-critical-border)] bg-[var(--status-critical-bg)] px-3.5 py-2.5 type-caption text-[var(--status-critical-fg)]"
              >
                {verifyError}
              </div>
            )}

            {!liveReport && !verifyLoading && (
              <div className="border-t border-[var(--border-subtle)] pt-4 type-caption text-[var(--text-muted)]">
                {sanctionsStatus?.seeded
                  ? `Sanctions lists updated ${sanctionsStatus.lastRefreshedAt?.slice(0, 10) ?? '—'} · Click "Run Check" to verify ${verifyCompany || verifyDomain || 'this counterparty'}.`
                  : 'Sanctions lists are not downloaded yet. Click "Download sanctions lists" above first so screening can complete.'}
              </div>
            )}

            {liveReport && (
              <div className="space-y-4 border-t border-[var(--border-subtle)] pt-4">
                {/* Outcome Summary Card */}
                <div className={cn('rounded-[var(--radius-base)] border p-4', verdictStyle)}>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="type-section-title font-bold">
                          {verdictLabel[liveReport.verdict.decision]}
                        </span>
                        {liveReport.checks.sanctions.matched.value === true && (
                          <StatusBadge
                            status="review"
                            label={locale === 'ar' ? 'تطابق محتمل' : 'Possible match'}
                          />
                        )}
                      </div>
                      <p className="type-caption">{liveReport.verdict.summary}</p>
                    </div>
                    <div className="text-end font-mono tabular-nums">
                      <div className="text-[22px] leading-7 font-bold">
                        {liveReport.verdict.score !== null
                          ? `${liveReport.verdict.score} / 100`
                          : 'Incomplete'}
                      </div>
                      <div className="type-caption opacity-85">
                        {liveReport.durationMs} ms · {liveReport.auditLog.length} sources
                      </div>
                    </div>
                  </div>

                  {liveReport.verdict.penalties.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-current/20 pt-2.5 type-caption">
                      {liveReport.verdict.penalties.map((p) => (
                        <span key={p.code}>{p.label}</span>
                      ))}
                    </div>
                  )}

                  {liveReport.verdict.incompleteReasons.length > 0 && (
                    <ul className="mt-2 list-disc ps-4 type-caption space-y-0.5">
                      {liveReport.verdict.incompleteReasons.map((reason) => (
                        <li key={reason}>{reason}</li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Dense Check Matrix (Sticky header desktop + Card collapse mobile) */}
                <div className="overflow-hidden rounded-[var(--radius-base)] border border-[var(--border-subtle)]">
                  <DataTable
                    data={liveRows}
                    columns={liveColumns}
                    getRowKey={(item) => item.id}
                  />
                </div>

                {/* Quiet Footer Actions */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <details className="type-caption text-[var(--text-secondary)]">
                    <summary className="cursor-pointer font-medium hover:text-[var(--text-primary)]">
                      View all {liveReport.auditLog.length} sources consulted
                    </summary>
                    <ul className="mt-2 space-y-1 font-mono type-caption text-[var(--text-muted)]">
                      {liveReport.auditLog.map((entry, idx) => (
                        <li key={`${entry.url}-${idx}`}>
                          {entry.sourceName} · {entry.outcome} · {entry.url}{' '}
                          {entry.cacheHit ? '(cached)' : ''}
                        </li>
                      ))}
                    </ul>
                  </details>

                  <div className="flex items-center gap-2">
                    {savedToCaseNotice && (
                      <StatusBadge status="verified" label="Saved to Evidence tab" />
                    )}
                    <Button variant="secondary" size="sm" onClick={handleImportLiveFindings}>
                      <Plus className="h-3.5 w-3.5" />
                      <span>
                        {locale === 'ar' ? 'حفظ في الأدلة' : 'Save Result to Case'}
                      </span>
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* TAB 2: CHECKLIST & EVIDENCE */}
      {activeTab === 'evidence' && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>
                    {locale === 'ar'
                      ? 'محاور الفحص وسجل الأدلة'
                      : 'Investigation Checklist & Evidence'}
                  </CardTitle>
                  <CardDescription>
                    {locale === 'ar'
                      ? 'اختر المحور لمراجعة بنود التحقق أو إضافة دليل موثق.'
                      : 'Select a category to update verification checks or log supporting evidence.'}
                  </CardDescription>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowAddEvidence((v) => !v)}
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{locale === 'ar' ? 'إضافة دليل' : 'Add Evidence'}</span>
                </Button>
              </div>
            </CardHeader>

            <CardContent className="p-5 pt-0 space-y-5">
              {/* Progressive Disclosure Toggle for 7 Investigation Categories */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3.5 py-2.5">
                <div className="type-caption text-[var(--text-secondary)]">
                  {locale === 'ar'
                    ? `محاور التحقيق الـ 7 (${openChecks.length} بند مفتوح · ${ddCase.evidence.length} دليل مسجل)`
                    : `7 investigation categories (${openChecks.length} open items · ${ddCase.evidence.length} logged evidence records)`}
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowCategories((v) => !v)}
                  data-testid="toggle-dd-categories-btn"
                >
                  {showCategories ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {showCategories
                      ? locale === 'ar'
                        ? 'إخفاء محاور الفحص الـ 7'
                        : 'Hide 7 investigation categories'
                      : locale === 'ar'
                        ? 'فتح محاور الفحص الـ 7'
                        : 'Open 7 investigation categories'}
                  </span>
                </Button>
              </div>

              {showCategories && (
                <>
                  {/* Clean Underline Category Switcher */}
                  <TabsBar
                    items={INVESTIGATION_CATEGORIES.map((cat) => ({
                      id: cat,
                      label: t.leadIntel.investigationCategories[cat],
                    }))}
                    activeId={activeCategory}
                    onChange={setActiveCategory}
                    ariaLabel="Investigation categories"
                  />

                  {showAddEvidence && (
                    <div className="rounded-[var(--radius-base)] border border-[var(--border-strong)] bg-[var(--bg-surface-muted)] p-4 space-y-3">
                      <div className="type-body font-semibold text-[var(--text-primary)]">
                        {locale === 'ar' ? 'تسجيل دليل جديد' : 'Log Supporting Evidence'}
                      </div>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <FormField
                          id="ev-title-input"
                          label={locale === 'ar' ? 'عنوان النتيجة' : 'Finding Title'}
                          required
                          error={evValidationError}
                        >
                          <Input
                            value={evTitle}
                            onChange={(e) => {
                              setEvTitle(e.target.value);
                              if (evValidationError) setEvValidationError(null);
                            }}
                            placeholder="Finding title..."
                          />
                        </FormField>
                        <FormField
                          id="ev-source-input"
                          label={locale === 'ar' ? 'اسم المصدر' : 'Source Name'}
                          required
                        >
                          <Input
                            value={evSourceName}
                            onChange={(e) => {
                              setEvSourceName(e.target.value);
                              if (evValidationError) setEvValidationError(null);
                            }}
                            placeholder="e.g. Chamber Extract, BL Ref..."
                          />
                        </FormField>
                        <FormField
                          id="ev-source-type"
                          label={locale === 'ar' ? 'نوع المصدر' : 'Source Type'}
                        >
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
                        </FormField>
                        <FormField
                          id="ev-source-url"
                          label={locale === 'ar' ? 'الرابط المرجعي' : 'Reference URL'}
                        >
                          <Input
                            value={evSourceUrl}
                            onChange={(e) => setEvSourceUrl(e.target.value)}
                            placeholder="https://... (optional)"
                          />
                        </FormField>
                        <FormField
                          id="ev-ver-status"
                          label={locale === 'ar' ? 'حالة التحقق' : 'Verification Status'}
                        >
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
                        </FormField>
                        <FormField
                          id="ev-risk-level"
                          label={locale === 'ar' ? 'مستوى المخاطر' : 'Risk Classification'}
                        >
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
                        </FormField>
                      </div>
                      <FormField
                        id="ev-excerpt"
                        label={locale === 'ar' ? 'الملخص أو المقتطف' : 'Summary / Excerpt'}
                      >
                        <Input
                          value={evExcerpt}
                          onChange={(e) => setEvExcerpt(e.target.value)}
                          placeholder="Summary or excerpt..."
                        />
                      </FormField>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="flex flex-wrap items-center gap-2">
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
                        <div className="flex gap-2">
                          <Button variant="ghost" size="sm" onClick={() => setShowAddEvidence(false)}>
                            {t.common.cancel}
                          </Button>
                          <Button variant="primary" size="sm" onClick={handleSubmitEvidence}>
                            {t.common.save}
                          </Button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Verification Checks */}
                  <div className="divide-y divide-[var(--border-subtle)]">
                    {categoryChecks.length === 0 ? (
                      <div className="py-4 type-caption text-[var(--text-muted)]">
                        No checklist items in this category yet.
                      </div>
                    ) : (
                      categoryChecks.map((chk) => (
                        <div
                          key={chk.id}
                          className="flex flex-wrap items-center justify-between gap-3 py-3"
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="type-body font-semibold text-[var(--text-primary)]">
                              {chk.checkLabel}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 type-caption text-[var(--text-muted)]">
                              <span>{chk.notes}</span>
                              <ProvenanceTag provenance={chk.provenance} locale={locale} />
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <VerificationIndicator status={chk.status} locale={locale} />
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
                              variant="ghost"
                              size="sm"
                              title="Flag Discrepancy"
                              onClick={() =>
                                onUpdateCheckStatus(
                                  ddCase.id,
                                  chk.id,
                                  'discrepancy',
                                  `${chk.notes} [Discrepancy flagged by analyst]`
                                )
                              }
                            >
                              <Flag className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Documented Evidence List */}
                  <div className="border-t border-[var(--border-subtle)] pt-4">
                    <h4 className="mb-2 type-caption font-semibold text-[var(--text-primary)]">
                      {locale === 'ar' ? 'الأدلة المسجلة' : 'Documented Evidence'} ({categoryEvidence.length})
                    </h4>
                    {categoryEvidence.length === 0 ? (
                      <p className="type-caption text-[var(--text-muted)]">
                        No evidence recorded in this category yet. Click &ldquo;Add Evidence&rdquo; above or save findings from Tab 1.
                      </p>
                    ) : (
                      <div className="divide-y divide-[var(--border-subtle)]">
                        {categoryEvidence.map((ev) => (
                          <div key={ev.id} className="py-3 type-body space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold text-[var(--text-primary)]">{ev.findingTitle}</span>
                              <RiskIndicator level={ev.riskClassification} locale={locale} />
                            </div>
                            <p className="type-caption text-[var(--text-secondary)]">{ev.findingDescription}</p>
                            <div className="flex flex-wrap items-center gap-2 type-caption text-[var(--text-muted)]">
                              <span>{ev.sourceName}</span>
                              <ProvenanceTag provenance={ev.provenance} locale={locale} />
                              <span className="font-mono tabular-nums">{ev.dateAccessed}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          {/* Optional Internal Rule Simulator (collapsed cleanly) */}
          <details className="rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 type-caption">
            <summary className="cursor-pointer font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
              {locale === 'ar'
                ? 'أدوات المحاكاة الداخلية للمنتج والمخاطر'
                : 'Internal Catalog & Rule Simulator (Optional)'}
            </summary>
            <div className="mt-3 space-y-3 border-t border-[var(--border-subtle)] pt-3">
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
                      {sk.title}
                    </option>
                  ))}
                </Select>
                <Button variant="secondary" size="sm" onClick={handleRunSkill}>
                  <span>{locale === 'ar' ? 'تشغيل' : 'Run Rule'}</span>
                </Button>
              </div>
              {skillResult && (
                <div className="space-y-1 type-caption text-[var(--text-secondary)]">
                  <div className="font-semibold text-[var(--text-primary)]">{skillResult.summary}</div>
                  <ul className="list-disc ps-4 space-y-0.5">
                    {skillResult.bulletFindings.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </details>
        </div>
      )}

      {/* TAB 3: RISK & DECISION */}
      {activeTab === 'decision' && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12 items-start">
          {/* 9-Category Non-Averaging Risk Matrix */}
          <Card className="xl:col-span-7">
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>
                    {locale === 'ar'
                      ? 'تقييم المخاطر (بدون حساب متوسط)'
                      : 'Risk Assessment (9 Categories)'}
                  </CardTitle>
                  <CardDescription>
                    {locale === 'ar'
                      ? 'نقص البيانات يُعامل كـ غير معروف؛ المخاطر الحرجة لا يتم تخفيفها.'
                      : 'Missing information is marked Unknown rather than penalized; high/critical risks never average down.'}
                  </CardDescription>
                </div>
                <RiskIndicator level={ddCase.riskAssessment.overallRiskLevel} locale={locale} />
              </div>
            </CardHeader>
            <CardContent className="p-5 pt-0 space-y-3">
              <div className="divide-y divide-[var(--border-subtle)]">
                {RISK_CATEGORIES_ORDER.map((cat) => {
                  const item = ddCase.riskAssessment.categoryRisks[cat];
                  return (
                    <div
                      key={cat}
                      className="flex flex-wrap items-center justify-between gap-3 py-2.5 type-body"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-[var(--text-primary)]">
                          {t.leadIntel.riskCategories[cat]}
                        </div>
                        <div className="type-caption text-[var(--text-muted)]">
                          {item.rationale}
                        </div>
                      </div>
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
                  );
                })}
              </div>

              {ddCase.riskAssessment.overriddenByUser && (
                <div className="border-t border-[var(--border-subtle)] pt-2.5 type-caption text-[var(--text-secondary)]">
                  <strong>Override by {ddCase.riskAssessment.overriddenByUser}:</strong>{' '}
                  {ddCase.riskAssessment.overrideJustification}
                </div>
              )}

              <Button
                variant="ghost"
                size="sm"
                onClick={() => setOverrideOpen(true)}
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                <span>
                  {locale === 'ar'
                    ? 'تعديل التصنيف الكلي مع السبب'
                    : 'Override Overall Risk'}
                </span>
              </Button>
            </CardContent>
          </Card>

          {/* Human Reviewer Approval Gate */}
          <Card className="xl:col-span-5">
            <CardHeader>
              <CardTitle>
                {locale === 'ar' ? 'قرار المراجع البشري' : 'Human Reviewer Sign-Off'}
              </CardTitle>
              <CardDescription>
                {locale === 'ar'
                  ? 'كل حالة تتطلب قراراً بشرياً موثقاً قبل الاعتماد.'
                  : 'Final compliance approval or rejection is always recorded with an audit comment.'}
              </CardDescription>
            </CardHeader>
            <CardContent className="p-5 pt-0 space-y-4">
              <FormField
                id="dd-reviewer-comment"
                label={locale === 'ar' ? 'تعليق المراجع (لسجل التدقيق)' : 'Reviewer Audit Comment'}
              >
                <Input
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder={
                    locale === 'ar'
                      ? 'تعليق المراجع (مطلوب لسجل التدقيق)...'
                      : 'Reviewer comments for audit log...'
                  }
                />
              </FormField>

              <FormField
                id="dd-additional-info-note"
                label={locale === 'ar' ? 'ملاحظة لطلب مستندات إضافية' : 'Additional Documents Note'}
              >
                <Input
                  value={partialReasonInput}
                  onChange={(e) => setPartialReasonInput(e.target.value)}
                  placeholder={
                    locale === 'ar'
                      ? 'ملاحظة إذا كنت تطلب مستندات إضافية...'
                      : 'Note if requesting additional documents...'
                  }
                />
              </FormField>

              <div className="flex flex-wrap gap-2 pt-1">
                <Button
                  variant="primary"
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
                  <span>{locale === 'ar' ? 'اعتماد' : 'Approve'}</span>
                </Button>
                <Button
                  variant="secondary"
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
                  <span>{locale === 'ar' ? 'طلب مستندات' : 'Request Info'}</span>
                </Button>
                <Button
                  variant="danger"
                  size="sm"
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
                  <span>{locale === 'ar' ? 'رفض' : 'Reject'}</span>
                </Button>
              </div>

              {ddCase.reviewerDecisions.length > 0 && (
                <div className="border-t border-[var(--border-subtle)] pt-3 space-y-2">
                  <div className="type-caption font-semibold text-[var(--text-muted)]">
                    {locale === 'ar' ? 'سجل القرارات' : 'Decision History'}
                  </div>
                  <div className="divide-y divide-[var(--border-subtle)]">
                    {ddCase.reviewerDecisions.map((dec) => (
                      <div key={dec.id} className="py-2 type-caption">
                        <div className="flex items-center justify-between font-semibold text-[var(--text-primary)]">
                          <span>
                            {dec.reviewerName} · {dec.decision.replace(/_/g, ' ')}
                          </span>
                          <span className="font-mono text-[var(--text-muted)] tabular-nums">
                            {formatDateLabel(dec.decidedAt, locale)}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[var(--text-secondary)]">{dec.comments}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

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
        <div className="space-y-3">
          <FormField id="dd-override-level" label={locale === 'ar' ? 'مستوى المخاطر الجديد' : 'New Risk Level'}>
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
          </FormField>
          <FormField
            id="dd-override-justification"
            label={locale === 'ar' ? 'المبرر الموثق' : 'Documented Justification'}
            required
          >
            <Input
              value={overrideJustification}
              onChange={(e) => setOverrideJustification(e.target.value)}
              placeholder="Mandatory documented justification..."
            />
          </FormField>
        </div>
      </ConfirmDialog>
    </LeadModuleShell>
  );
}
