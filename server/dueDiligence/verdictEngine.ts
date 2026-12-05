import {
  DueDiligenceReport,
  DueDiligenceVerdict,
  VerdictPenalty,
} from '../../src/types/dueDiligenceVerification';

export interface VerdictCriticalReasons {
  sanctionsCriticalReason: string | null;
  domainCriticalReason: string | null;
  emailCriticalReason: string | null;
}

export function computeDueDiligenceVerdict(
  checks: DueDiligenceReport['checks'],
  criticalReasons: VerdictCriticalReasons
): DueDiligenceVerdict {
  const incompleteReasons: string[] = [];

  if (criticalReasons.sanctionsCriticalReason) {
    incompleteReasons.push(criticalReasons.sanctionsCriticalReason);
  } else if (checks.sanctions.matched.status === 'failed') {
    incompleteReasons.push(
      checks.sanctions.matched.notes || 'Sanctions screening source failed.'
    );
  }

  if (criticalReasons.domainCriticalReason) {
    incompleteReasons.push(criticalReasons.domainCriticalReason);
  } else if (checks.domain.creationDate.status === 'failed') {
    incompleteReasons.push(
      checks.domain.creationDate.notes || 'WHOIS / RDAP domain verification failed.'
    );
  }

  if (criticalReasons.emailCriticalReason) {
    incompleteReasons.push(criticalReasons.emailCriticalReason);
  } else if (checks.email.mxRecords.status === 'failed') {
    incompleteReasons.push(
      checks.email.mxRecords.notes || 'DNS MX record lookup failed.'
    );
  }

  // Sanctioned match triggers instant compliance rejection
  if (checks.sanctions.matched.value === true) {
    const matchCount = checks.sanctions.matches.value?.length ?? 1;
    return {
      decision: 'reject',
      riskLevel: 'critical',
      score: 0,
      baseScore: 100,
      penalties: [
        {
          code: 'sanctions_match',
          label: `Sanctions / restricted list hit (${matchCount} match${matchCount === 1 ? '' : 'es'})`,
          points: 100,
        },
      ],
      incompleteReasons: [],
      summary: `INSTANT REJECT: Counterparty matched ${matchCount} official sanctions or restricted entity list record(s).`,
    };
  }

  // If any critical source failed (sanctions data, WHOIS, DNS), verdict is incomplete with no score
  if (incompleteReasons.length > 0) {
    return {
      decision: 'incomplete',
      riskLevel: 'incomplete',
      score: null,
      baseScore: 100,
      penalties: [],
      incompleteReasons,
      summary: `Verification incomplete because critical source(s) failed: ${incompleteReasons.join('; ')}`,
    };
  }

  const penalties: VerdictPenalty[] = [];
  let score = 100;

  if (
    checks.email.classification.value === 'personal' ||
    checks.email.isFreeOrDisposable.value === true
  ) {
    penalties.push({
      code: 'personal_email',
      label: 'Personal, free webmail, or disposable email provider (-30)',
      points: 30,
    });
    score -= 30;
  }

  if (
    checks.domain.ageInMonths.status === 'verified' &&
    checks.domain.ageInMonths.value !== null &&
    checks.domain.ageInMonths.value < 12
  ) {
    penalties.push({
      code: 'young_domain',
      label: `Domain age (${checks.domain.ageInMonths.value} months) is under 12 months (-20)`,
      points: 20,
    });
    score -= 20;
  }

  if (
    checks.email.mxRecords.status === 'searched_not_found' ||
    (checks.email.mxRecords.status === 'verified' &&
      Array.isArray(checks.email.mxRecords.value) &&
      checks.email.mxRecords.value.length === 0)
  ) {
    penalties.push({
      code: 'no_mx',
      label: 'No MX records configured on checked domain (-15)',
      points: 15,
    });
    score -= 15;
  }

  if (checks.email.emailDomainVsSiteDomain.value === 'differs') {
    penalties.push({
      code: 'email_domain_mismatch',
      label: 'Email domain differs from counterparty website domain (-15)',
      points: 15,
    });
    score -= 15;
  }

  if (checks.registries.registrationNumber.status === 'searched_not_found') {
    penalties.push({
      code: 'no_registry_match',
      label: 'No matching corporate record found in searched registries (-10)',
      points: 10,
    });
    score -= 10;
  }

  const finalScore = Math.max(0, score);

  if (finalScore >= 80) {
    return {
      decision: 'low_risk',
      riskLevel: 'low',
      score: finalScore,
      baseScore: 100,
      penalties,
      incompleteReasons: [],
      summary: `Low Risk (${finalScore}/100): Critical checks succeeded with minimal or no risk deductions.`,
    };
  }

  if (finalScore >= 50) {
    return {
      decision: 'medium_risk',
      riskLevel: 'medium',
      score: finalScore,
      baseScore: 100,
      penalties,
      incompleteReasons: [],
      summary: `Medium Risk (${finalScore}/100): Counterparty cleared sanctions and critical checks but triggered ${penalties.length} risk deduction(s).`,
    };
  }

  return {
    decision: 'high_risk',
    riskLevel: 'high',
    score: finalScore,
    baseScore: 100,
    penalties,
    incompleteReasons: [],
    summary: `High Risk (${finalScore}/100): Multiple risk indicators detected; manual compliance escalation required.`,
  };
}
