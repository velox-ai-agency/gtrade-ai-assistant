import {
  BuyerCompany,
  CommercialPriorityTier,
  DuplicateCandidatePair,
  DuplicateMatchingRuleConfig,
  Lead,
  QualificationAssessment,
  QualificationStatus,
  RiskAssessment,
  RiskCategory,
  RiskLevel,
} from '../types/leadIntelligence';

const RISK_CATEGORIES: RiskCategory[] = [
  'identity_risk',
  'business_legitimacy_risk',
  'financial_risk',
  'credit_risk',
  'legal_risk',
  'sanctions_risk',
  'reputation_risk',
  'commercial_risk',
  'operational_risk',
];

/**
 * Critical non-averaging risk rule:
 * - Any `critical` domain risk forces overall = `critical`.
 * - Any `high` domain risk forces overall >= `high` (never averaged down to medium/low).
 * - `unknown` due to missing info (`missingInfoOnly: true`) MUST NOT be treated as negative risk evidence.
 * - If core domains are `unknown` and no high/critical negative evidence exists, overall stays `unknown` or `medium` with explicit missing-info note.
 */
export function calculateNonAveragingRisk(assessment: RiskAssessment): RiskAssessment {
  const entries = RISK_CATEGORIES.map((cat) => ({
    cat,
    entry: assessment.categoryRisks[cat],
  }));

  const criticalDomains = entries.filter((e) => e.entry.level === 'critical');
  const highDomains = entries.filter((e) => e.entry.level === 'high');
  const mediumDomains = entries.filter((e) => e.entry.level === 'medium');
  const unknownMissingOnly = entries.filter(
    (e) => e.entry.level === 'unknown' && !e.entry.hasNegativeEvidence
  );

  const sanctionsLevel = assessment.categoryRisks.sanctions_risk.level;
  const sanctionsEscalationRequired =
    sanctionsLevel === 'high' ||
    sanctionsLevel === 'critical' ||
    assessment.sanctionsEscalationRequired;

  let overallRiskLevel: RiskLevel = 'low';
  let overallRationale = 'All evaluated risk categories remain Low based on currently documented evidence.';

  if (criticalDomains.length > 0) {
    overallRiskLevel = 'critical';
    overallRationale = `Non-averaged Critical Risk driven by: ${criticalDomains
      .map((d) => d.cat.replace(/_/g, ' '))
      .join(', ')}.`;
  } else if (highDomains.length > 0) {
    overallRiskLevel = 'high';
    overallRationale = `Non-averaged High Risk driven by: ${highDomains
      .map((d) => d.cat.replace(/_/g, ' '))
      .join(', ')}.`;
  } else if (unknownMissingOnly.length >= 2 && mediumDomains.length === 0) {
    overallRiskLevel = 'unknown';
    overallRationale =
      'Insufficient information across one or more domains — missing data is treated as Unknown rather than negative risk.';
  } else if (mediumDomains.length > 0) {
    overallRiskLevel = 'medium';
    overallRationale = `Medium Risk due to flagged clarifications in: ${mediumDomains
      .map((d) => d.cat.replace(/_/g, ' '))
      .join(', ')}.`;
  }

  const requiresAuthorizedHumanReview =
    overallRiskLevel === 'high' ||
    overallRiskLevel === 'critical' ||
    sanctionsEscalationRequired;

  return {
    ...assessment,
    overallRiskLevel,
    overallRationale,
    requiresAuthorizedHumanReview,
    sanctionsEscalationRequired,
    updatedAt: new Date().toISOString(),
  };
}

export function evaluateQualificationRecommendation(params: {
  lead: Lead;
  riskAssessment: RiskAssessment;
  productFitScore: number;
  marketFitScore: number;
  importActivityEvidence: string;
  purchasingPotentialNotes: string;
  credibilityAssessment: string;
  contactAccessibility: string;
  paymentReliabilityEvidence: string;
  assessedBy: string;
  desiredStatus?: QualificationStatus;
}): QualificationAssessment {
  const {
    lead,
    riskAssessment,
    productFitScore,
    marketFitScore,
    importActivityEvidence,
    purchasingPotentialNotes,
    credibilityAssessment,
    contactAccessibility,
    paymentReliabilityEvidence,
    assessedBy,
    desiredStatus,
  } = params;

  const isEscalated =
    riskAssessment.overallRiskLevel === 'critical' ||
    riskAssessment.overallRiskLevel === 'high' ||
    riskAssessment.sanctionsEscalationRequired;

  const avgCommercial = Math.round((productFitScore + marketFitScore) / 2);

  let recommendedTier: CommercialPriorityTier = 'priority_c';
  let qualificationStatus: QualificationStatus = desiredStatus ?? lead.qualificationStatus;
  let rationale = '';

  if (isEscalated) {
    recommendedTier = 'restricted';
    // Never auto-qualify solely on high commercial potential when risk is High/Critical or sanctions escalated
    if (qualificationStatus === 'qualified' || qualificationStatus === 'converted_to_crm') {
      qualificationStatus = 'under_review';
    }
    rationale =
      'Auto-qualification blocked by Risk Policy: High/Critical risk or sanctions escalation restricts commercial priority until authorized human sign-off or documented risk mitigation.';
  } else if (avgCommercial >= 85 && riskAssessment.overallRiskLevel === 'low') {
    recommendedTier = 'priority_a';
    if (!desiredStatus) qualificationStatus = 'qualified';
    rationale =
      'Strong commercial product/market fit supported by Low overall risk profile; eligible for Priority A onboarding.';
  } else if (avgCommercial >= 70) {
    recommendedTier = 'priority_b';
    if (!desiredStatus) {
      qualificationStatus =
        riskAssessment.overallRiskLevel === 'unknown' ? 'potential' : 'qualified';
    }
    rationale =
      riskAssessment.overallRiskLevel === 'unknown'
        ? 'Commercial fit is promising, but credit/financial info remains incomplete — classified as Potential until missing checks clear.'
        : 'Solid commercial fit with manageable medium/low risk profile; assigned Priority B.';
  } else {
    recommendedTier = 'priority_c';
    if (!desiredStatus) qualificationStatus = 'potential';
    rationale = 'Lower seasonal/corridor fit score; retain in Priority C monitoring queue.';
  }

  return {
    id: `qa-${lead.id}-${Date.now()}`,
    leadId: lead.id,
    caseId: riskAssessment.caseId,
    productFitScore,
    marketFitScore,
    importActivityEvidence,
    purchasingPotentialNotes,
    credibilityAssessment,
    contactAccessibility,
    paymentReliabilityEvidence,
    recommendedTier,
    qualificationStatus,
    blockedByRiskEscalation: isEscalated,
    rationale,
    assessedBy,
    assessedAt: new Date().toISOString(),
  };
}

function normalizeCompanyToken(value: string): string {
  return value
    .toLowerCase()
    .replace(/\(demo.*?\)/g, '')
    .replace(/\b(ltd|llc|b\.v\.|bv|gmbh|s\.l\.|sl|oü|ou|inc|corp|group|sdn bhd)\b/g, '')
    .replace(/[^a-z0-9\u0600-\u06FF]/g, '')
    .trim();
}

function extractDomain(url: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url.startsWith('http') ? url : `https://${url}`);
    return parsed.hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return null;
  }
}

export function detectDuplicateLeads(
  leads: Lead[],
  companies: BuyerCompany[],
  rules: DuplicateMatchingRuleConfig
): DuplicateCandidatePair[] {
  const pairs: DuplicateCandidatePair[] = [];
  const companyMap = new Map(companies.map((c) => [c.id, c]));

  for (let i = 0; i < leads.length; i += 1) {
    for (let j = i + 1; j < leads.length; j += 1) {
      const a = leads[i];
      const b = leads[j];
      const compA = companyMap.get(a.buyerCompanyId);
      const compB = companyMap.get(b.buyerCompanyId);
      if (!compA || !compB) continue;

      const matchedFields: string[] = [];

      if (
        rules.matchRegistrationNumber &&
        compA.registrationNumber &&
        compB.registrationNumber &&
        compA.registrationNumber.trim().toLowerCase() ===
          compB.registrationNumber.trim().toLowerCase()
      ) {
        matchedFields.push('Registration Number');
      }

      if (rules.matchWebsiteDomain) {
        const domA = extractDomain(compA.website);
        const domB = extractDomain(compB.website);
        if (domA && domB && domA === domB) {
          matchedFields.push('Website Domain');
        }
      }

      if (rules.matchLegalName) {
        const nameA = normalizeCompanyToken(compA.legalName);
        const nameB = normalizeCompanyToken(compB.legalName);
        const sameCountry =
          compA.registrationCountry.toLowerCase() ===
          compB.registrationCountry.toLowerCase();
        if (
          nameA &&
          nameB &&
          nameA === nameB &&
          (!rules.requireSameCountryForNameMatch || sameCountry)
        ) {
          matchedFields.push('Legal Name');
        }
      }

      if (matchedFields.length > 0) {
        pairs.push({
          primaryLead: a,
          duplicateLead: b,
          matchedFields,
        });
      }
    }
  }

  return pairs;
}

function escapeCsvCell(val: string | number | null | undefined): string {
  const str = String(val ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildLeadsCsv(leads: Lead[], companies: BuyerCompany[]): string {
  const companyMap = new Map(companies.map((c) => [c.id, c]));
  const headers = [
    'Lead ID',
    'Company Name',
    'Country',
    'Registration Number',
    'Buyer Type',
    'Product Interests',
    'Lead Source',
    'Assigned Salesperson',
    'Research Status',
    'Due Diligence Status',
    'Risk Level',
    'Commercial Priority',
    'Qualification Status',
    'Converted CRM ID',
    'Last Contact',
    'Next Follow-Up',
    'Created Date',
  ];

  const rows = leads.map((lead) => {
    const company = companyMap.get(lead.buyerCompanyId);
    return [
      lead.leadCode,
      lead.companyName,
      lead.country,
      company?.registrationNumber ?? '',
      lead.buyerType,
      lead.productInterests.join('; '),
      lead.leadSourceName,
      lead.assignedSalesperson,
      lead.researchStatus,
      lead.dueDiligenceStatus,
      lead.riskLevel,
      lead.commercialPriority,
      lead.qualificationStatus,
      lead.convertedCustomerId ?? '',
      lead.lastContactAt ?? '',
      lead.nextFollowUpAt ?? '',
      lead.createdAt,
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  return [headers.map(escapeCsvCell).join(','), ...rows].join('\n');
}
