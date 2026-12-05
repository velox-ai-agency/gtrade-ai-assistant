import { DueDiligenceReport } from '../../../src/types/dueDiligenceVerification';
import {
  cachedDnsMxLookup,
  ExecutionContext,
  extractApexDomain,
  makeField,
  normalizeDomainInput,
} from '../cacheAndTransport';

export const FREE_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'yahoo.com',
  'yahoo.co.uk',
  'yahoo.fr',
  'yahoo.de',
  'outlook.com',
  'hotmail.com',
  'hotmail.co.uk',
  'live.com',
  'msn.com',
  'icloud.com',
  'me.com',
  'mac.com',
  'aol.com',
  'proton.me',
  'protonmail.com',
  'pm.me',
  'zoho.com',
  'zohomail.com',
  'gmx.com',
  'gmx.de',
  'gmx.net',
  'web.de',
  'mail.com',
  'yandex.com',
  'yandex.ru',
  'mail.ru',
  'bk.ru',
  'inbox.ru',
  'list.ru',
  'qq.com',
  '163.com',
  '126.com',
  'sina.com',
  'fastmail.com',
  'tutanota.com',
  'tuta.io',
]);

export const DISPOSABLE_EMAIL_DOMAINS = new Set([
  'mailinator.com',
  'guerrillamail.com',
  'guerrillamail.org',
  'sharklasers.com',
  'tempmail.com',
  'temp-mail.org',
  '10minutemail.com',
  '10minutemail.net',
  'yopmail.com',
  'yopmail.fr',
  'throwawaymail.com',
  'trashmail.com',
  'dispostable.com',
  'getnada.com',
  'mohmal.com',
  'maildrop.cc',
  'mintemail.com',
  'fakeinbox.com',
  'tempinbox.com',
]);

export function parseEmailDomain(email: string | null | undefined): string | null {
  if (!email || typeof email !== 'string') return null;
  const trimmed = email.trim().toLowerCase();
  const atIdx = trimmed.lastIndexOf('@');
  if (atIdx <= 0 || atIdx === trimmed.length - 1) return null;
  const local = trimmed.slice(0, atIdx);
  if (!local || /\s/.test(local)) return null;
  return normalizeDomainInput(trimmed.slice(atIdx + 1));
}

export function isFreeOrDisposableDomain(domain: string): {
  isFree: boolean;
  isDisposable: boolean;
} {
  const apex = extractApexDomain(domain);
  return {
    isFree: FREE_EMAIL_DOMAINS.has(domain) || FREE_EMAIL_DOMAINS.has(apex),
    isDisposable:
      DISPOSABLE_EMAIL_DOMAINS.has(domain) || DISPOSABLE_EMAIL_DOMAINS.has(apex),
  };
}

export type EmailCheckResult = DueDiligenceReport['checks']['email'] & {
  criticalFailureReason: string | null;
};

export async function runEmailCheck(
  ctx: ExecutionContext,
  input: {
    email: string | null;
    explicitSiteDomain: string | null;
    resolvedSiteDomain: string | null;
  }
): Promise<EmailCheckResult> {
  const checkedAt = ctx.now().toISOString();
  const emailDomain = parseEmailDomain(input.email);
  const mxTargetDomain = emailDomain ?? input.resolvedSiteDomain;

  if (!mxTargetDomain) {
    const src = 'internal:no-email-or-domain';
    return {
      mxRecords: makeField('not_searched', null, src, checkedAt, 'No email or domain supplied for MX verification.'),
      isFreeOrDisposable: makeField('not_searched', null, src, checkedAt),
      classification: makeField('not_searched', null, src, checkedAt),
      emailDomainVsSiteDomain: makeField('not_searched', 'not_applicable', src, checkedAt),
      criticalFailureReason: null,
    };
  }

  const providerCheckSource = 'internal:email-provider-registry';
  const freeDisp = emailDomain
    ? isFreeOrDisposableDomain(emailDomain)
    : { isFree: false, isDisposable: false };
  const isPersonal = emailDomain ? freeDisp.isFree || freeDisp.isDisposable : null;

  // Email domain vs site domain comparison
  let comparisonStatus: 'verified' | 'not_searched' = 'not_searched';
  let comparisonValue: 'matches' | 'differs' | 'not_applicable' = 'not_applicable';
  let comparisonNotes: string | undefined;
  const comparisonSource =
    emailDomain && input.explicitSiteDomain
      ? `dns://compare/${emailDomain}-vs-${input.explicitSiteDomain}`
      : 'internal:email-site-comparison';

  if (emailDomain && input.explicitSiteDomain) {
    comparisonStatus = 'verified';
    const emailApex = extractApexDomain(emailDomain);
    const siteApex = extractApexDomain(input.explicitSiteDomain);
    comparisonValue = emailApex === siteApex ? 'matches' : 'differs';
    comparisonNotes =
      comparisonValue === 'matches'
        ? `Email apex domain (${emailApex}) matches site domain (${siteApex}).`
        : `Email apex domain (${emailApex}) differs from site domain (${siteApex}).`;
  }

  const dnsSourceUrl = `dns://mx/${mxTargetDomain}`;
  try {
    const records = await cachedDnsMxLookup(ctx, mxTargetDomain);
    return {
      mxRecords: makeField(
        records.length > 0 ? 'verified' : 'searched_not_found',
        records,
        dnsSourceUrl,
        checkedAt,
        records.length > 0
          ? `Found ${records.length} MX record(s) for ${mxTargetDomain}.`
          : `No MX records published for ${mxTargetDomain}.`
      ),
      isFreeOrDisposable: emailDomain
        ? makeField(
            'verified',
            Boolean(isPersonal),
            providerCheckSource,
            checkedAt,
            freeDisp.isDisposable
              ? `Disposable email domain detected (${emailDomain}).`
              : freeDisp.isFree
                ? `Free webmail provider detected (${emailDomain}).`
                : `Not on free/disposable consumer mail lists (${emailDomain}).`
          )
        : makeField('not_searched', null, providerCheckSource, checkedAt, 'No email address supplied.'),
      classification: emailDomain
        ? makeField(
            'verified',
            isPersonal ? 'personal' : 'corporate',
            providerCheckSource,
            checkedAt
          )
        : makeField('not_searched', null, providerCheckSource, checkedAt, 'No email address supplied.'),
      emailDomainVsSiteDomain: makeField(
        comparisonStatus,
        comparisonValue,
        comparisonSource,
        checkedAt,
        comparisonNotes
      ),
      criticalFailureReason: null,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : `DNS MX lookup failed for ${mxTargetDomain}`;
    return {
      mxRecords: makeField('failed', null, dnsSourceUrl, checkedAt, msg),
      isFreeOrDisposable: emailDomain
        ? makeField('verified', Boolean(isPersonal), providerCheckSource, checkedAt)
        : makeField('not_searched', null, providerCheckSource, checkedAt),
      classification: emailDomain
        ? makeField('verified', isPersonal ? 'personal' : 'corporate', providerCheckSource, checkedAt)
        : makeField('not_searched', null, providerCheckSource, checkedAt),
      emailDomainVsSiteDomain: makeField(
        comparisonStatus,
        comparisonValue,
        comparisonSource,
        checkedAt,
        comparisonNotes
      ),
      criticalFailureReason: msg,
    };
  }
}
