import {
  INITIAL_BUYER_COMPANIES,
  INITIAL_DD_CASES,
  INITIAL_FOLLOW_UPS,
  INITIAL_LEAD_SOURCES,
  INITIAL_LEADS,
  INITIAL_RESEARCH_ACTIVITIES,
  INITIAL_RESEARCH_SETTINGS,
  INITIAL_SAVED_FILTERS,
  INVESTIGATION_CATEGORIES,
  WORKFLOW_STEPS_ORDER,
} from '../data/sampleLeadData';
import {
  BuyerCompany,
  CommercialPriorityTier,
  ConfidenceLevel,
  DataProvenance,
  DiscoverySearchFilters,
  DueDiligenceCase,
  DueDiligenceCaseStatus,
  DueDiligenceWorkflowStep,
  Evidence,
  EvidenceSourceType,
  FollowUp,
  InvestigationCategory,
  Lead,
  LeadSource,
  QualificationAssessment,
  QualificationStatus,
  ReportVersion,
  ResearchActivity,
  ResearchSettingsState,
  RiskCategory,
  RiskLevel,
  SavedLeadFilter,
  VerificationStatus,
} from '../types/leadIntelligence';
import {
  calculateNonAveragingRisk,
  evaluateQualificationRecommendation,
} from './riskAndQualificationEngine';

export interface LeadIntelligenceState {
  leads: Lead[];
  companies: BuyerCompany[];
  cases: DueDiligenceCase[];
  sources: LeadSource[];
  activities: ResearchActivity[];
  followUps: FollowUp[];
  settings: ResearchSettingsState;
  savedFilters: SavedLeadFilter[];
}

export function createInitialLeadIntelligenceState(
  companyId = 'cmp-delta-horizon'
): LeadIntelligenceState {
  const scopedCompanies = INITIAL_BUYER_COMPANIES.filter(
    (c) => c.erpCompanyId === companyId
  );
  const scopedLeads = INITIAL_LEADS.filter(
    (l) => l.erpCompanyId === companyId
  );
  const scopedCases = INITIAL_DD_CASES.filter(
    (c) => c.erpCompanyId === companyId
  );
  const scopedActivities = INITIAL_RESEARCH_ACTIVITIES.filter(
    (a) => a.erpCompanyId === companyId
  );
  const scopedFollowUps = INITIAL_FOLLOW_UPS.filter(
    (f) => f.erpCompanyId === companyId
  );

  return {
    leads: scopedLeads,
    companies: scopedCompanies,
    cases: scopedCases,
    sources: INITIAL_LEAD_SOURCES,
    activities: scopedActivities,
    followUps: scopedFollowUps,
    settings: INITIAL_RESEARCH_SETTINGS,
    savedFilters: [...INITIAL_SAVED_FILTERS],
  };
}

export function filterDiscoveryLeads(
  leads: Lead[],
  companies: BuyerCompany[],
  filters: DiscoverySearchFilters
): Array<{ lead: Lead; company: BuyerCompany }> {
  const companyMap = new Map(companies.map((c) => [c.id, c]));
  const query = filters.query.trim().toLowerCase();
  const minPot = Number(filters.minPurchasingPotentialUsd || 0);

  return leads
    .map((lead) => ({ lead, company: companyMap.get(lead.buyerCompanyId) }))
    .filter((item): item is { lead: Lead; company: BuyerCompany } => Boolean(item.company))
    .filter(({ lead, company }) => {
      if (query) {
        const hay = [
          lead.companyName,
          company.tradingName,
          company.registrationCountry,
          company.regionOrCity,
          lead.productInterests.join(' '),
          lead.productVarieties.join(' '),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(query)) return false;
      }

      if (
        filters.country &&
        filters.country !== 'all' &&
        company.registrationCountry.toLowerCase() !== filters.country.toLowerCase()
      ) {
        return false;
      }

      if (
        filters.regionOrCity.trim() &&
        !company.regionOrCity
          .toLowerCase()
          .includes(filters.regionOrCity.trim().toLowerCase())
      ) {
        return false;
      }

      if (
        filters.product &&
        filters.product !== 'all' &&
        !lead.productInterests.some(
          (p) => p.toLowerCase() === filters.product.toLowerCase()
        )
      ) {
        return false;
      }

      if (
        filters.variety &&
        filters.variety !== 'all' &&
        !lead.productVarieties.some(
          (v) => v.toLowerCase() === filters.variety.toLowerCase()
        )
      ) {
        return false;
      }

      if (filters.buyerType !== 'all' && company.buyerType !== filters.buyerType) {
        return false;
      }

      if (
        filters.targetMarket &&
        filters.targetMarket !== 'all' &&
        !company.targetMarkets.some((m) =>
          m.toLowerCase().includes(filters.targetMarket.toLowerCase())
        )
      ) {
        return false;
      }

      if (
        filters.companySize !== 'all' &&
        company.companySize !== filters.companySize
      ) {
        return false;
      }

      if (
        filters.importActivity !== 'all' &&
        company.importActivityLevel !== filters.importActivity
      ) {
        return false;
      }

      if (
        minPot > 0 &&
        (company.estimatedPurchasingPotentialUsd ?? 0) < minPot
      ) {
        return false;
      }

      if (
        filters.certification &&
        filters.certification !== 'all' &&
        !company.certificationsRequired.some((cert) =>
          cert.toLowerCase().includes(filters.certification.toLowerCase())
        )
      ) {
        return false;
      }

      return true;
    });
}

export function startOrEnsureDueDiligenceCase(
  state: LeadIntelligenceState,
  leadId: string,
  analystName = 'Salma Hegazy'
): { nextState: LeadIntelligenceState; caseId: string } {
  const existing = state.cases.find((c) => c.leadId === leadId);
  if (existing) {
    if (existing.status === 'not_started' || existing.status === 'paused') {
      const updatedCase: DueDiligenceCase = {
        ...existing,
        status: 'in_progress',
        workflowStep:
          existing.workflowStep === 'lead_discovered'
            ? 'initial_company_research'
            : existing.workflowStep,
        updatedAt: new Date().toISOString(),
      };
      return {
        caseId: existing.id,
        nextState: {
          ...state,
          cases: state.cases.map((c) => (c.id === existing.id ? updatedCase : c)),
          leads: state.leads.map((l) =>
            l.id === leadId
              ? {
                  ...l,
                  researchStatus: 'in_progress',
                  dueDiligenceStatus: 'in_progress',
                  qualificationStatus: 'due_diligence_in_progress',
                }
              : l
          ),
        },
      };
    }
    return { nextState: state, caseId: existing.id };
  }

  const lead = state.leads.find((l) => l.id === leadId);
  if (!lead) {
    return { nextState: state, caseId: state.cases[0]?.id ?? '' };
  }

  const newCaseId = `dd-${Date.now()}`;
  const nowIso = new Date().toISOString();
  const checks = INVESTIGATION_CATEGORIES.map((category, idx) => ({
    id: `${newCaseId}-chk-${idx + 1}`,
    caseId: newCaseId,
    category,
    checkLabel: `Core verification review for ${category.replace(/_/g, ' ')}`,
    status: 'unverified' as VerificationStatus,
    notes: 'Initialized for analyst verification.',
    provenance: 'unverified_claim' as DataProvenance,
    updatedAt: nowIso,
  }));

  const newCase: DueDiligenceCase = {
    id: newCaseId,
    tenantId: lead.tenantId,
    erpCompanyId: lead.erpCompanyId,
    caseNumber: `DD-2026-${String(state.cases.length + 10).padStart(3, '0')}`,
    leadId: lead.id,
    buyerCompanyId: lead.buyerCompanyId,
    workflowStep: 'initial_company_research',
    status: 'in_progress',
    assignedAnalyst: analystName,
    partialInvestigationReason: null,
    checks,
    findings: [],
    evidence: [],
    riskAssessment: {
      id: `ra-${newCaseId}`,
      caseId: newCaseId,
      categoryRisks: {
        identity_risk: { level: 'unknown', rationale: 'Pending registry check.', hasNegativeEvidence: false, missingInfoOnly: true },
        business_legitimacy_risk: { level: 'unknown', rationale: 'Pending business profile check.', hasNegativeEvidence: false, missingInfoOnly: true },
        financial_risk: { level: 'unknown', rationale: 'Pending financial check.', hasNegativeEvidence: false, missingInfoOnly: true },
        credit_risk: { level: 'unknown', rationale: 'Pending credit check.', hasNegativeEvidence: false, missingInfoOnly: true },
        legal_risk: { level: 'unknown', rationale: 'Pending legal check.', hasNegativeEvidence: false, missingInfoOnly: true },
        sanctions_risk: { level: 'unknown', rationale: 'Pending watchlist check.', hasNegativeEvidence: false, missingInfoOnly: true },
        reputation_risk: { level: 'unknown', rationale: 'Pending media check.', hasNegativeEvidence: false, missingInfoOnly: true },
        commercial_risk: { level: 'unknown', rationale: 'Pending product fit check.', hasNegativeEvidence: false, missingInfoOnly: true },
        operational_risk: { level: 'unknown', rationale: 'Pending logistics check.', hasNegativeEvidence: false, missingInfoOnly: true },
      },
      overallRiskLevel: 'unknown',
      overallRationale: 'Investigation initiated — missing fields remain Unknown until checked.',
      requiresAuthorizedHumanReview: false,
      sanctionsEscalationRequired: false,
      overriddenByUser: null,
      overrideJustification: null,
      updatedAt: nowIso,
    },
    qualificationAssessment: null,
    reviewerDecisions: [],
    reportVersions: [],
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const activity: ResearchActivity = {
    id: `act-${Date.now()}`,
    tenantId: lead.tenantId,
    erpCompanyId: lead.erpCompanyId,
    leadId: lead.id,
    caseId: newCaseId,
    buyerCompanyId: lead.buyerCompanyId,
    actor: analystName,
    actorKind: 'analyst',
    activityType: 'Due Diligence Started',
    summary: `Initiated case ${newCase.caseNumber} for ${lead.companyName}.`,
    timestampIso: nowIso,
  };

  return {
    caseId: newCaseId,
    nextState: {
      ...state,
      cases: [newCase, ...state.cases],
      leads: state.leads.map((l) =>
        l.id === leadId
          ? {
              ...l,
              researchStatus: 'in_progress',
              dueDiligenceStatus: 'in_progress',
              qualificationStatus: 'due_diligence_in_progress',
              lastResearchAt: nowIso.slice(0, 10),
            }
          : l
      ),
      activities: [activity, ...state.activities],
    },
  };
}

export function transitionCaseWorkflow(
  state: LeadIntelligenceState,
  caseId: string,
  updates: {
    status?: DueDiligenceCaseStatus;
    workflowStep?: DueDiligenceWorkflowStep;
    assignedAnalyst?: string;
    partialInvestigationReason?: string | null;
    activitySummary?: string;
    actor?: string;
  }
): LeadIntelligenceState {
  const target = state.cases.find((c) => c.id === caseId);
  if (!target) return state;

  const nowIso = new Date().toISOString();
  const nextStatus = updates.status ?? target.status;
  const nextCase: DueDiligenceCase = {
    ...target,
    status: nextStatus,
    workflowStep: updates.workflowStep ?? target.workflowStep,
    assignedAnalyst: updates.assignedAnalyst ?? target.assignedAnalyst,
    partialInvestigationReason:
      updates.partialInvestigationReason !== undefined
        ? updates.partialInvestigationReason
        : target.partialInvestigationReason,
    updatedAt: nowIso,
  };

  const nextActivity: ResearchActivity | null = updates.activitySummary
    ? {
        id: `act-${Date.now()}`,
        tenantId: target.tenantId,
        erpCompanyId: target.erpCompanyId,
        leadId: target.leadId,
        caseId: target.id,
        buyerCompanyId: target.buyerCompanyId,
        actor: updates.actor ?? target.assignedAnalyst,
        actorKind: 'analyst',
        activityType: 'Case Workflow Updated',
        summary: updates.activitySummary,
        timestampIso: nowIso,
      }
    : null;

  return {
    ...state,
    cases: state.cases.map((c) => (c.id === caseId ? nextCase : c)),
    leads: state.leads.map((l) =>
      l.id === target.leadId
        ? {
            ...l,
            dueDiligenceStatus: nextStatus,
            researchStatus:
              nextStatus === 'paused' || nextStatus === 'additional_investigation_requested'
                ? 'partial'
                : nextStatus === 'approved' || nextStatus === 'rejected'
                  ? 'completed'
                  : 'in_progress',
            updatedAt: nowIso.slice(0, 10),
          }
        : l
    ),
    activities: nextActivity ? [nextActivity, ...state.activities] : state.activities,
  };
}

export function addManualEvidenceToCase(
  state: LeadIntelligenceState,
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
): LeadIntelligenceState {
  const target = state.cases.find((c) => c.id === caseId);
  if (!target) return state;

  const nowIso = new Date().toISOString();
  const newEvidence: Evidence = {
    id: `${caseId}-ev-${Date.now()}`,
    tenantId: target.tenantId,
    caseId,
    buyerCompanyId: target.buyerCompanyId,
    findingTitle: input.findingTitle,
    findingDescription: input.findingDescription,
    category: input.category,
    sourceName: input.sourceName,
    sourceUrl: input.sourceUrl || null,
    sourceType: input.sourceType,
    publicationDate: input.publicationDate || null,
    dateAccessed: nowIso.slice(0, 10),
    excerptOrRef: input.excerptOrRef,
    verificationStatus: input.verificationStatus,
    confidenceLevel: input.confidenceLevel,
    riskClassification: input.riskClassification,
    provenance: input.provenance,
    analystComments: input.analystComments,
    createdBy: input.createdBy,
    createdAt: nowIso,
  };

  const nextCase: DueDiligenceCase = {
    ...target,
    evidence: [newEvidence, ...target.evidence],
    updatedAt: nowIso,
  };

  const activity: ResearchActivity = {
    id: `act-${Date.now()}`,
    tenantId: target.tenantId,
    erpCompanyId: target.erpCompanyId,
    leadId: target.leadId,
    caseId,
    buyerCompanyId: target.buyerCompanyId,
    actor: input.createdBy,
    actorKind: 'analyst',
    activityType: 'Evidence Added',
    summary: `Added ${input.sourceType.replace(/_/g, ' ')} evidence "${input.findingTitle}" to ${target.caseNumber}.`,
    timestampIso: nowIso,
  };

  return {
    ...state,
    cases: state.cases.map((c) => (c.id === caseId ? nextCase : c)),
    activities: [activity, ...state.activities],
  };
}

export function updateRiskCategoryAndRecalculate(
  state: LeadIntelligenceState,
  caseId: string,
  riskCategory: RiskCategory,
  level: RiskLevel,
  rationale: string,
  missingInfoOnly: boolean
): LeadIntelligenceState {
  const target = state.cases.find((c) => c.id === caseId);
  if (!target) return state;

  const updatedAssessment = calculateNonAveragingRisk({
    ...target.riskAssessment,
    categoryRisks: {
      ...target.riskAssessment.categoryRisks,
      [riskCategory]: {
        level,
        rationale,
        hasNegativeEvidence:
          !missingInfoOnly && (level === 'high' || level === 'critical' || level === 'medium'),
        missingInfoOnly,
      },
    },
  });

  return {
    ...state,
    cases: state.cases.map((c) =>
      c.id === caseId ? { ...c, riskAssessment: updatedAssessment, updatedAt: new Date().toISOString() } : c
    ),
    leads: state.leads.map((l) =>
      l.id === target.leadId
        ? {
            ...l,
            riskLevel: updatedAssessment.overallRiskLevel,
            commercialPriority:
              updatedAssessment.overallRiskLevel === 'high' ||
              updatedAssessment.overallRiskLevel === 'critical' ||
              updatedAssessment.sanctionsEscalationRequired
                ? 'restricted'
                : l.commercialPriority,
          }
        : l
    ),
  };
}

export function overrideOverallRiskWithJustification(
  state: LeadIntelligenceState,
  caseId: string,
  newLevel: RiskLevel,
  justification: string,
  userName: string
): LeadIntelligenceState {
  const target = state.cases.find((c) => c.id === caseId);
  if (!target || !justification.trim()) return state;

  const nowIso = new Date().toISOString();
  const nextRisk = {
    ...target.riskAssessment,
    overallRiskLevel: newLevel,
    overriddenByUser: userName,
    overrideJustification: justification.trim(),
    requiresAuthorizedHumanReview:
      newLevel === 'high' || newLevel === 'critical' || target.riskAssessment.sanctionsEscalationRequired,
    updatedAt: nowIso,
  };

  const act: ResearchActivity = {
    id: `act-${Date.now()}`,
    tenantId: target.tenantId,
    erpCompanyId: target.erpCompanyId,
    leadId: target.leadId,
    caseId,
    buyerCompanyId: target.buyerCompanyId,
    actor: userName,
    actorKind: 'reviewer',
    activityType: 'Risk Level Overridden',
    summary: `Overrode ${target.caseNumber} overall risk to ${newLevel.toUpperCase()} — Justification: ${justification.trim()}`,
    timestampIso: nowIso,
  };

  return {
    ...state,
    cases: state.cases.map((c) =>
      c.id === caseId ? { ...c, riskAssessment: nextRisk, updatedAt: nowIso } : c
    ),
    leads: state.leads.map((l) =>
      l.id === target.leadId
        ? {
            ...l,
            riskLevel: newLevel,
            commercialPriority:
              newLevel === 'high' || newLevel === 'critical' ? 'restricted' : l.commercialPriority,
          }
        : l
    ),
    activities: [act, ...state.activities],
  };
}

export function recordReviewerDecision(
  state: LeadIntelligenceState,
  caseId: string,
  decision: 'approved' | 'rejected' | 'request_more_info',
  comments: string,
  reviewerName = 'Mostafa Mansour',
  reviewerRole = 'Head of Export Compliance & Risk'
): LeadIntelligenceState {
  const target = state.cases.find((c) => c.id === caseId);
  if (!target) return state;

  const nowIso = new Date().toISOString();
  const nextCaseStatus: DueDiligenceCaseStatus =
    decision === 'approved'
      ? 'approved'
      : decision === 'rejected'
        ? 'rejected'
        : 'additional_investigation_requested';

  const nextStep: DueDiligenceWorkflowStep =
    decision === 'approved'
      ? 'lead_qualification'
      : decision === 'rejected'
        ? 'due_diligence_approval'
        : 'human_review';

  const nextCase: DueDiligenceCase = {
    ...target,
    status: nextCaseStatus,
    workflowStep: nextStep,
    reviewerDecisions: [
      {
        id: `rd-${Date.now()}`,
        caseId,
        reviewerName,
        reviewerRole,
        decision,
        comments,
        decidedAt: nowIso,
      },
      ...target.reviewerDecisions,
    ],
    updatedAt: nowIso,
  };

  const act: ResearchActivity = {
    id: `act-${Date.now()}`,
    tenantId: target.tenantId,
    erpCompanyId: target.erpCompanyId,
    leadId: target.leadId,
    caseId,
    buyerCompanyId: target.buyerCompanyId,
    actor: reviewerName,
    actorKind: 'reviewer',
    activityType: `Case ${decision.replace(/_/g, ' ').toUpperCase()}`,
    summary: `${target.caseNumber}: ${comments || decision}`,
    timestampIso: nowIso,
  };

  return {
    ...state,
    cases: state.cases.map((c) => (c.id === caseId ? nextCase : c)),
    leads: state.leads.map((l) =>
      l.id === target.leadId
        ? {
            ...l,
            dueDiligenceStatus: nextCaseStatus,
            researchStatus: decision === 'request_more_info' ? 'partial' : 'completed',
            qualificationStatus:
              decision === 'rejected' ? 'disqualified' : l.qualificationStatus,
          }
        : l
    ),
    activities: [act, ...state.activities],
  };
}

export function generateDueDiligenceReportVersion(
  state: LeadIntelligenceState,
  caseId: string,
  generatedBy = 'Salma Hegazy'
): { nextState: LeadIntelligenceState; reportVersionId: string } {
  const target = state.cases.find((c) => c.id === caseId);
  if (!target) return { nextState: state, reportVersionId: '' };

  const company = state.companies.find((c) => c.id === target.buyerCompanyId);
  const versionNumber = target.reportVersions.length + 1;
  const nowIso = new Date().toISOString();
  const reportId = `rep-${caseId}-v${versionNumber}-${Date.now()}`;

  const missingItems = target.checks
    .filter((chk) => chk.status === 'unverified' || chk.status === 'discrepancy' || chk.status === 'red_flag')
    .map((chk) => `${chk.checkLabel} (${chk.status})`);

  const newReport: ReportVersion = {
    id: reportId,
    caseId,
    versionNumber,
    generatedBy,
    generatedAt: nowIso,
    executiveSummary: `${company?.legalName ?? 'Buyer'} (${company?.registrationCountry ?? ''}) currently carries overall risk ${target.riskAssessment.overallRiskLevel.toUpperCase()} with ${target.evidence.length} documented evidence entries.`,
    aiRecommendation: target.riskAssessment.sanctionsEscalationRequired
      ? 'Restrict commercial progression pending Compliance Officer resolution of sanctions/UBO escalation.'
      : target.riskAssessment.overallRiskLevel === 'low'
        ? 'Eligible for standard CAD/LC commercial progression subject to normal document checks.'
        : 'Proceed cautiously with secured payment terms until open verification checks are closed.',
    humanDecisionSummary:
      target.reviewerDecisions[0]
        ? `${target.reviewerDecisions[0].decision.toUpperCase()} by ${target.reviewerDecisions[0].reviewerName}: ${target.reviewerDecisions[0].comments}`
        : 'No final human reviewer decision recorded yet.',
    outstandingInformation:
      missingItems.length > 0
        ? missingItems
        : ['No open verification gaps recorded in demonstration dataset.'],
    snapshotJson: JSON.stringify({
      caseNumber: target.caseNumber,
      overallRiskLevel: target.riskAssessment.overallRiskLevel,
      evidenceCount: target.evidence.length,
    }),
  };

  return {
    reportVersionId: reportId,
    nextState: {
      ...state,
      cases: state.cases.map((c) =>
        c.id === caseId
          ? {
              ...c,
              reportVersions: [newReport, ...c.reportVersions],
              updatedAt: nowIso,
            }
          : c
      ),
    },
  };
}

export function saveQualificationAndEvaluate(
  state: LeadIntelligenceState,
  input: {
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
  }
): { nextState: LeadIntelligenceState; assessment: QualificationAssessment | null } {
  const lead = state.leads.find((l) => l.id === input.leadId);
  const ddCase = state.cases.find((c) => c.leadId === input.leadId);
  if (!lead || !ddCase) return { nextState: state, assessment: null };

  const assessment = evaluateQualificationRecommendation({
    lead,
    riskAssessment: ddCase.riskAssessment,
    productFitScore: input.productFitScore,
    marketFitScore: input.marketFitScore,
    importActivityEvidence: input.importActivityEvidence,
    purchasingPotentialNotes: input.purchasingPotentialNotes,
    credibilityAssessment: input.credibilityAssessment,
    contactAccessibility: input.contactAccessibility,
    paymentReliabilityEvidence: input.paymentReliabilityEvidence,
    assessedBy: input.assessedBy,
    desiredStatus: input.desiredStatus,
  });

  const nextPriority: CommercialPriorityTier = assessment.recommendedTier;

  return {
    assessment,
    nextState: {
      ...state,
      cases: state.cases.map((c) =>
        c.id === ddCase.id
          ? { ...c, qualificationAssessment: assessment, updatedAt: new Date().toISOString() }
          : c
      ),
      leads: state.leads.map((l) =>
        l.id === lead.id
          ? {
              ...l,
              commercialPriority: nextPriority,
              qualificationStatus: assessment.qualificationStatus,
            }
          : l
      ),
    },
  };
}

export function mergeDuplicateLeadPair(
  state: LeadIntelligenceState,
  primaryLeadId: string,
  duplicateLeadId: string,
  actor = 'Tarek El-Masry'
): LeadIntelligenceState {
  const primary = state.leads.find((l) => l.id === primaryLeadId);
  const dup = state.leads.find((l) => l.id === duplicateLeadId);
  if (!primary || !dup) return state;

  const mergedProducts = Array.from(
    new Set([...primary.productInterests, ...dup.productInterests])
  );
  const mergedVarieties = Array.from(
    new Set([...primary.productVarieties, ...dup.productVarieties])
  );

  const act: ResearchActivity = {
    id: `act-${Date.now()}`,
    tenantId: primary.tenantId,
    erpCompanyId: primary.erpCompanyId,
    leadId: primary.id,
    buyerCompanyId: primary.buyerCompanyId,
    actor,
    actorKind: 'salesperson',
    activityType: 'Duplicate Lead Merged',
    summary: `Merged duplicate ${dup.leadCode} (${dup.companyName}) into ${primary.leadCode}.`,
    timestampIso: new Date().toISOString(),
  };

  return {
    ...state,
    leads: state.leads
      .filter((l) => l.id !== duplicateLeadId)
      .map((l) =>
        l.id === primaryLeadId
          ? {
              ...l,
              productInterests: mergedProducts,
              productVarieties: mergedVarieties,
              updatedAt: new Date().toISOString().slice(0, 10),
            }
          : l
      ),
    activities: [act, ...state.activities],
  };
}

export function getNextWorkflowStep(
  current: DueDiligenceWorkflowStep
): DueDiligenceWorkflowStep {
  const idx = WORKFLOW_STEPS_ORDER.indexOf(current);
  if (idx === -1 || idx >= WORKFLOW_STEPS_ORDER.length - 1) return current;
  return WORKFLOW_STEPS_ORDER[idx + 1];
}
