import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { resolveCompanyStorePath } from '../companyScope';
import {
  DueDiligenceField,
  DueDiligenceReport,
  DueDiligenceRequest,
} from '../../src/types/dueDiligenceVerification';
import {
  DEFAULT_DD_DATA_DIR,
  defaultExternalTransport,
  ExecutionContext,
  ExternalTransport,
  makeField,
  normalizeDomainInput,
  runWithTimeout,
} from './cacheAndTransport';
import { DomainCheckResult, runDomainWhoisCheck } from './checks/domainWhoisCheck';
import {
  EmailCheckResult,
  isFreeOrDisposableDomain,
  parseEmailDomain,
  runEmailCheck,
} from './checks/emailCheck';
import { RegistriesCheckResult, runRegistriesCheck } from './checks/registriesCheck';
import { RiskNewsCheckResult, runRiskNewsCheck } from './checks/riskNewsCheck';
import { runSanctionsCheck, SanctionsCheckResult } from './checks/sanctionsCheck';
import { runWebCheck, WebCheckResult } from './checks/webCheck';
import { computeDueDiligenceVerdict } from './verdictEngine';

export const DEFAULT_TOTAL_BUDGET_MS = 150_000;
export const DEFAULT_PER_CHECK_BUDGET_MS = 30_000;

export interface RunDueDiligenceOptions {
  dataDir?: string;
  transport?: ExternalTransport;
  totalBudgetMs?: number;
  perCheckBudgetMs?: number;
  perCallTimeoutMs?: number;
  retryDelayMs?: number;
  now?: () => Date;
  persistRun?: boolean;
}

const VALID_FIELD_STATUSES = new Set([
  'verified',
  'found_unverified',
  'searched_not_found',
  'not_searched',
  'failed',
  'conflicting',
]);

export function assertReportOutputContract(report: DueDiligenceReport): void {
  const fields: Array<[string, DueDiligenceField<unknown>]> = [
    ['sanctions.matched', report.checks.sanctions.matched],
    ['sanctions.matches', report.checks.sanctions.matches],
    ['domain.creationDate', report.checks.domain.creationDate],
    ['domain.registrar', report.checks.domain.registrar],
    ['domain.expiryDate', report.checks.domain.expiryDate],
    ['domain.ageInMonths', report.checks.domain.ageInMonths],
    ['domain.protocolUsed', report.checks.domain.protocolUsed],
    ['email.mxRecords', report.checks.email.mxRecords],
    ['email.isFreeOrDisposable', report.checks.email.isFreeOrDisposable],
    ['email.classification', report.checks.email.classification],
    ['email.emailDomainVsSiteDomain', report.checks.email.emailDomainVsSiteDomain],
    ['web.resolves', report.checks.web.resolves],
    ['web.validHttps', report.checks.web.validHttps],
    ['web.mentionsClaimedProducts', report.checks.web.mentionsClaimedProducts],
    ['web.hasContactPage', report.checks.web.hasContactPage],
    ['web.techStack', report.checks.web.techStack],
    ['registries.registrationNumber', report.checks.registries.registrationNumber],
    ['registries.jurisdiction', report.checks.registries.jurisdiction],
    ['registries.companyStatus', report.checks.registries.companyStatus],
    ['registries.gleif', report.checks.registries.gleif],
    ['registries.euVies', report.checks.registries.euVies],
    ['registries.openCorporates', report.checks.registries.openCorporates],
    ['riskNews.mentions', report.checks.riskNews.mentions],
    ['riskNews.summaryCounts', report.checks.riskNews.summaryCounts],
  ];

  for (const [fieldPath, field] of fields) {
    if (!field || !VALID_FIELD_STATUSES.has(field.status)) {
      throw new Error(`Invalid output contract status on field ${fieldPath}`);
    }
    if (!field.source_url || !field.source_url.trim()) {
      throw new Error(`Missing source_url on field ${fieldPath}`);
    }
    if (!field.checked_at || !field.checked_at.trim()) {
      throw new Error(`Missing checked_at on field ${fieldPath}`);
    }
  }
}

async function runIsolatedCheck<T>(
  name: string,
  budgetMs: number,
  fn: () => Promise<T>,
  fallbackOnError: (errorMessage: string) => T
): Promise<T> {
  try {
    return await runWithTimeout(name, budgetMs, () => fn());
  } catch (err) {
    const message = err instanceof Error ? err.message : `${name} check failed`;
    return fallbackOnError(message);
  }
}

export interface PersistedRunSummary {
  runId: string;
  checkedAt: string;
  company: string | null;
  domain: string | null;
  email: string | null;
  decision: DueDiligenceReport['verdict']['decision'];
  score: number | null;
  durationMs: number;
  sourcesCount: number;
}

async function persistReportSnapshot(
  dataDir: string,
  report: DueDiligenceReport
): Promise<void> {
  const runsDir = path.join(dataDir, 'runs');
  await fs.mkdir(runsDir, { recursive: true });
  const runPath = path.join(runsDir, `${report.runId}.json`);
  const tmpRun = `${runPath}.${crypto.randomUUID()}.tmp`;
  await fs.writeFile(tmpRun, JSON.stringify(report, null, 2), 'utf8');
  await fs.rename(tmpRun, runPath);

  const indexPath = path.join(dataDir, 'runs-index.json');
  let existing: PersistedRunSummary[] = [];
  try {
    const raw = await fs.readFile(indexPath, 'utf8');
    const parsed = JSON.parse(raw) as PersistedRunSummary[];
    if (Array.isArray(parsed)) existing = parsed;
  } catch {
    existing = [];
  }

  const summary: PersistedRunSummary = {
    runId: report.runId,
    checkedAt: report.checkedAt,
    company: report.input.company,
    domain: report.input.resolvedDomain ?? report.input.domain,
    email: report.input.email,
    decision: report.verdict.decision,
    score: report.verdict.score,
    durationMs: report.durationMs,
    sourcesCount: report.auditLog.length,
  };

  const nextIndex = [summary, ...existing].slice(0, 50);
  const tmpIdx = `${indexPath}.${crypto.randomUUID()}.tmp`;
  await fs.writeFile(tmpIdx, JSON.stringify(nextIndex, null, 2), 'utf8');
  await fs.rename(tmpIdx, indexPath);
}

export async function listDueDiligenceRuns(
  runsDirOverride?: string
): Promise<PersistedRunSummary[]> {
  const targetDir = runsDirOverride ?? resolveCompanyStorePath('due-diligence');
  try {
    const raw = await fs.readFile(path.join(targetDir, 'runs-index.json'), 'utf8');
    const parsed = JSON.parse(raw) as PersistedRunSummary[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function runCounterpartyDueDiligence(
  request: DueDiligenceRequest,
  options?: RunDueDiligenceOptions
): Promise<DueDiligenceReport> {
  const rawDomain = typeof request.domain === 'string' ? request.domain.trim() : '';
  const rawCompany = typeof request.company === 'string' ? request.company.trim() : '';
  const rawEmail = typeof request.email === 'string' ? request.email.trim() : '';

  if (!rawDomain && !rawCompany && !rawEmail) {
    const err = new Error(
      'Provide at least one of: domain, company, or email.'
    ) as Error & { statusCode?: number; code?: string };
    err.statusCode = 400;
    err.code = 'VALIDATION_ERROR';
    throw err;
  }

  if (rawDomain && !normalizeDomainInput(rawDomain)) {
    const err = new Error(
      'Invalid domain format. Provide a public domain name such as example.com.'
    ) as Error & { statusCode?: number; code?: string };
    err.statusCode = 400;
    err.code = 'INVALID_DOMAIN';
    throw err;
  }

  if (rawEmail && !parseEmailDomain(rawEmail)) {
    const err = new Error(
      'Invalid email address format.'
    ) as Error & { statusCode?: number; code?: string };
    err.statusCode = 400;
    err.code = 'INVALID_EMAIL';
    throw err;
  }

  const nowFn = options?.now ?? (() => new Date());
  const startedAt = Date.now();
  const checkedAt = nowFn().toISOString();
  const totalBudgetMs = options?.totalBudgetMs ?? DEFAULT_TOTAL_BUDGET_MS;
  const perCheckBudgetMs = options?.perCheckBudgetMs ?? DEFAULT_PER_CHECK_BUDGET_MS;
  const perCallTimeoutMs =
    options?.perCallTimeoutMs ?? Math.min(12_000, Math.floor(perCheckBudgetMs * 0.45));
  const dataDir = options?.dataDir ?? DEFAULT_DD_DATA_DIR;

  const ctx: ExecutionContext = {
    dataDir,
    cacheDir: path.join(dataDir, 'cache'),
    perCallTimeoutMs,
    retryDelayMs: options?.retryDelayMs ?? 200,
    bypassCache: Boolean(request.bypassCache),
    transport: options?.transport ?? defaultExternalTransport,
    auditLog: [],
    now: nowFn,
  };

  const explicitDomain = normalizeDomainInput(rawDomain);
  const email = rawEmail || null;
  const emailDomain = parseEmailDomain(email);
  const isEmailConsumer = emailDomain
    ? isFreeOrDisposableDomain(emailDomain)
    : { isFree: false, isDisposable: false };

  // Derive site domain from corporate email only when explicit domain was omitted and email is not consumer webmail
  const resolvedDomain =
    explicitDomain ??
    (emailDomain && !isEmailConsumer.isFree && !isEmailConsumer.isDisposable
      ? emailDomain
      : null);

  const company = rawCompany || null;
  const claimedProducts = Array.isArray(request.claimedProducts)
    ? request.claimedProducts.map((p) => String(p).trim()).filter(Boolean)
    : [];
  const vatNumber =
    typeof request.vatNumber === 'string' && request.vatNumber.trim()
      ? request.vatNumber.trim()
      : null;

  const remainingBudget = () => Math.max(250, totalBudgetMs - (Date.now() - startedAt));
  const checkBudget = () => Math.min(perCheckBudgetMs, remainingBudget());

  const [
    sanctionsResult,
    domainResult,
    emailResult,
    webResult,
    registriesInitialResult,
    riskNewsResult,
  ] = await Promise.all([
    runIsolatedCheck<SanctionsCheckResult>(
      'sanctions',
      checkBudget(),
      () => runSanctionsCheck(ctx, { company, domain: resolvedDomain }),
      (msg) => ({
        matched: makeField(
          'failed',
          null,
          'storage://due-diligence/sanctions/sanctions-store.json',
          checkedAt,
          msg
        ),
        matches: makeField(
          'failed',
          null,
          'storage://due-diligence/sanctions/sanctions-store.json',
          checkedAt,
          msg
        ),
        listsConsulted: [],
        criticalFailureReason: msg,
      })
    ),
    runIsolatedCheck<DomainCheckResult>(
      'domain',
      checkBudget(),
      () => runDomainWhoisCheck(ctx, resolvedDomain),
      (msg) => ({
        creationDate: makeField('failed', null, `whois://${resolvedDomain ?? 'unknown'}`, checkedAt, msg),
        registrar: makeField('failed', null, `whois://${resolvedDomain ?? 'unknown'}`, checkedAt, msg),
        expiryDate: makeField('failed', null, `whois://${resolvedDomain ?? 'unknown'}`, checkedAt, msg),
        ageInMonths: makeField('failed', null, `whois://${resolvedDomain ?? 'unknown'}`, checkedAt, msg),
        protocolUsed: makeField('failed', 'none', `whois://${resolvedDomain ?? 'unknown'}`, checkedAt, msg),
        criticalFailureReason: msg,
      })
    ),
    runIsolatedCheck<EmailCheckResult>(
      'email',
      checkBudget(),
      () =>
        runEmailCheck(ctx, {
          email,
          explicitSiteDomain: explicitDomain,
          resolvedSiteDomain: resolvedDomain,
        }),
      (msg) => ({
        mxRecords: makeField('failed', null, `dns://mx/${emailDomain ?? resolvedDomain ?? 'unknown'}`, checkedAt, msg),
        isFreeOrDisposable: makeField('failed', null, 'internal:email-provider-registry', checkedAt, msg),
        classification: makeField('failed', null, 'internal:email-provider-registry', checkedAt, msg),
        emailDomainVsSiteDomain: makeField('failed', null, 'internal:email-site-comparison', checkedAt, msg),
        criticalFailureReason: msg,
      })
    ),
    runIsolatedCheck<WebCheckResult>(
      'web',
      checkBudget(),
      () => runWebCheck(ctx, { resolvedDomain, claimedProducts }),
      (msg) => ({
        resolves: makeField('failed', false, `https://${resolvedDomain ?? 'unknown'}/`, checkedAt, msg),
        validHttps: makeField('failed', false, `https://${resolvedDomain ?? 'unknown'}/`, checkedAt, msg),
        mentionsClaimedProducts: makeField('failed', null, `https://${resolvedDomain ?? 'unknown'}/`, checkedAt, msg),
        hasContactPage: makeField('failed', null, `https://${resolvedDomain ?? 'unknown'}/`, checkedAt, msg),
        techStack: makeField('failed', null, `https://${resolvedDomain ?? 'unknown'}/`, checkedAt, msg),
        detectedEuVatCandidate: null,
      })
    ),
    runIsolatedCheck<RegistriesCheckResult>(
      'registries',
      checkBudget(),
      () => runRegistriesCheck(ctx, { company, vatNumber }),
      (msg) => ({
        registrationNumber: makeField('failed', null, 'https://api.gleif.org/api/v1/lei-records', checkedAt, msg),
        jurisdiction: makeField('failed', null, 'https://api.gleif.org/api/v1/lei-records', checkedAt, msg),
        companyStatus: makeField('failed', null, 'https://api.gleif.org/api/v1/lei-records', checkedAt, msg),
        gleif: makeField('failed', null, 'https://api.gleif.org/api/v1/lei-records', checkedAt, msg),
        euVies: makeField('failed', null, 'https://ec.europa.eu/taxation_customs/vies/rest-api/check-vat-number', checkedAt, msg),
        openCorporates: makeField('failed', null, 'https://api.opencorporates.com/v0.4/companies/search', checkedAt, msg),
      })
    ),
    runIsolatedCheck<RiskNewsCheckResult>(
      'risk_news',
      checkBudget(),
      () => runRiskNewsCheck(ctx, { company, domain: resolvedDomain }),
      (msg) => ({
        mentions: makeField('failed', null, 'https://api.gdeltproject.org/api/v2/doc/doc', checkedAt, msg),
        summaryCounts: makeField('failed', null, 'https://api.gdeltproject.org/api/v2/doc/doc', checkedAt, msg),
      })
    ),
  ]);

  // If website revealed an EU VAT candidate and caller did not provide one, run VIES verification within remaining budget
  let registriesResult = registriesInitialResult;
  if (
    !vatNumber &&
    webResult.detectedEuVatCandidate &&
    registriesResult.euVies.status === 'not_searched' &&
    remainingBudget() > 2000
  ) {
    registriesResult = await runIsolatedCheck<RegistriesCheckResult>(
      'registries_vies_followup',
      Math.min(perCheckBudgetMs, remainingBudget()),
      () =>
        runRegistriesCheck(ctx, {
          company,
          vatNumber: webResult.detectedEuVatCandidate,
        }),
      () => registriesResult
    );
  }

  const checks: DueDiligenceReport['checks'] = {
    sanctions: {
      matched: sanctionsResult.matched,
      matches: sanctionsResult.matches,
      listsConsulted: sanctionsResult.listsConsulted,
    },
    domain: {
      creationDate: domainResult.creationDate,
      registrar: domainResult.registrar,
      expiryDate: domainResult.expiryDate,
      ageInMonths: domainResult.ageInMonths,
      protocolUsed: domainResult.protocolUsed,
    },
    email: {
      mxRecords: emailResult.mxRecords,
      isFreeOrDisposable: emailResult.isFreeOrDisposable,
      classification: emailResult.classification,
      emailDomainVsSiteDomain: emailResult.emailDomainVsSiteDomain,
    },
    web: {
      resolves: webResult.resolves,
      validHttps: webResult.validHttps,
      mentionsClaimedProducts: webResult.mentionsClaimedProducts,
      hasContactPage: webResult.hasContactPage,
      techStack: webResult.techStack,
    },
    registries: registriesResult,
    riskNews: riskNewsResult,
  };

  const verdict = computeDueDiligenceVerdict(checks, {
    sanctionsCriticalReason: sanctionsResult.criticalFailureReason,
    domainCriticalReason: domainResult.criticalFailureReason,
    emailCriticalReason: emailResult.criticalFailureReason,
  });

  const report: DueDiligenceReport = {
    runId: `ddrun-${crypto.randomUUID()}`,
    checkedAt,
    durationMs: Date.now() - startedAt,
    budgetMs: {
      totalBudgetMs,
      perCheckBudgetMs,
    },
    input: {
      domain: rawDomain || null,
      resolvedDomain,
      company,
      email,
      claimedProducts,
      vatNumber,
    },
    checks,
    verdict,
    auditLog: ctx.auditLog,
  };

  assertReportOutputContract(report);

  if (options?.persistRun !== false) {
    const runsBaseDir = options?.dataDir ?? resolveCompanyStorePath('due-diligence');
    await persistReportSnapshot(runsBaseDir, report);
  }

  return report;
}
