import { DueDiligenceReport } from '../../../src/types/dueDiligenceVerification';
import {
  cachedHttpFetch,
  cachedWhoisQuery,
  extractApexDomain,
  ExecutionContext,
  makeField,
} from '../cacheAndTransport';

export type DomainCheckResult = DueDiligenceReport['checks']['domain'] & {
  criticalFailureReason: string | null;
};

const TLD_WHOIS_FALLBACK: Record<string, string> = {
  com: 'whois.verisign-grs.com',
  net: 'whois.verisign-grs.com',
  org: 'whois.pir.org',
  info: 'whois.afilias.net',
  io: 'whois.nic.io',
  co: 'whois.nic.co',
  uk: 'whois.nic.uk',
  de: 'whois.denic.de',
  nl: 'whois.domain-registry.nl',
  eu: 'whois.eu',
  fr: 'whois.nic.fr',
  es: 'whois.nic.es',
  it: 'whois.nic.it',
  ae: 'whois.aeda.net.ae',
  sa: 'whois.nic.net.sa',
  eg: 'whois.ripe.net',
};

interface ParsedWhoisFields {
  creationDate: string | null;
  expiryDate: string | null;
  registrar: string | null;
  notRegistered: boolean;
}

function parseIsoDateSafe(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const cleaned = raw
    .trim()
    .replace(/^(creation date|created|registered on|registration time|registry expiry date|expiry date|registrar registration expiration date|paid-till|expires on):\s*/i, '')
    .trim();
  if (!cleaned) return null;

  // Handle YYYY.MM.DD or DD-MMM-YYYY formats common in WHOIS
  const dotDate = cleaned.match(/^(\d{4})\.(\d{2})\.(\d{2})/);
  if (dotDate) {
    const d = new Date(`${dotDate[1]}-${dotDate[2]}-${dotDate[3]}T00:00:00Z`);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }

  const parsed = new Date(cleaned);
  if (!Number.isNaN(parsed.getTime()) && parsed.getUTCFullYear() >= 1985) {
    return parsed.toISOString();
  }
  return null;
}

export function parseWhoisText(raw: string): ParsedWhoisFields {
  const lower = raw.toLowerCase();
  const notRegistered =
    lower.includes('no match for ') ||
    lower.includes('not found') ||
    lower.includes('no entries found') ||
    lower.includes('status: free') ||
    lower.includes('domain not found');

  let creationDate: string | null = null;
  let expiryDate: string | null = null;
  let registrar: string | null = null;

  const lines = raw.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('%') || trimmed.startsWith('#') || trimmed.startsWith('>>>')) {
      continue;
    }

    if (
      !creationDate &&
      /^(creation date|created on|created|registered on|domain registration date|registration time)\s*:/i.test(
        trimmed
      )
    ) {
      const idx = trimmed.indexOf(':');
      creationDate = parseIsoDateSafe(trimmed.slice(idx + 1));
    }

    if (
      !expiryDate &&
      /^(registry expiry date|registrar registration expiration date|expiry date|expires on|expiration date|paid-till|renewal date)\s*:/i.test(
        trimmed
      )
    ) {
      const idx = trimmed.indexOf(':');
      expiryDate = parseIsoDateSafe(trimmed.slice(idx + 1));
    }

    if (
      !registrar &&
      /^(registrar|sponsoring registrar|registrar name)\s*:/i.test(trimmed)
    ) {
      const idx = trimmed.indexOf(':');
      const val = trimmed.slice(idx + 1).trim();
      if (val && val.toLowerCase() !== 'not disclosed') {
        registrar = val;
      }
    }
  }

  return { creationDate, expiryDate, registrar, notRegistered };
}

interface RdapEvent {
  eventAction?: string;
  eventDate?: string;
}

interface RdapEntity {
  roles?: string[];
  vcardArray?: unknown[];
}

export function parseRdapJson(rawJson: string): ParsedWhoisFields {
  const parsed = JSON.parse(rawJson) as {
    events?: RdapEvent[];
    entities?: RdapEntity[];
  };
  let creationDate: string | null = null;
  let expiryDate: string | null = null;
  let registrar: string | null = null;

  for (const ev of parsed.events ?? []) {
    const action = (ev.eventAction || '').toLowerCase();
    if (!creationDate && (action === 'registration' || action === 'created')) {
      creationDate = parseIsoDateSafe(ev.eventDate);
    }
    if (!expiryDate && (action === 'expiration' || action === 'expiry')) {
      expiryDate = parseIsoDateSafe(ev.eventDate);
    }
  }

  for (const entity of parsed.entities ?? []) {
    if (!entity.roles?.some((r) => r.toLowerCase() === 'registrar')) continue;
    if (Array.isArray(entity.vcardArray) && Array.isArray(entity.vcardArray[1])) {
      for (const prop of entity.vcardArray[1]) {
        if (Array.isArray(prop) && prop[0] === 'fn' && typeof prop[3] === 'string') {
          registrar = prop[3].trim();
          break;
        }
      }
    }
    if (registrar) break;
  }

  return { creationDate, expiryDate, registrar, notRegistered: false };
}

function computeAgeInMonths(creationIso: string, now: Date): number {
  const createdMs = Date.parse(creationIso);
  if (Number.isNaN(createdMs)) return 0;
  const diffDays = Math.max(0, (now.getTime() - createdMs) / (1000 * 60 * 60 * 24));
  return Number((diffDays / 30.4375).toFixed(1));
}

export async function runDomainWhoisCheck(
  ctx: ExecutionContext,
  resolvedDomain: string | null
): Promise<DomainCheckResult> {
  const checkedAt = ctx.now().toISOString();

  if (!resolvedDomain) {
    const src = 'internal:no-domain-provided';
    return {
      creationDate: makeField('not_searched', null, src, checkedAt, 'No corporate domain provided.'),
      registrar: makeField('not_searched', null, src, checkedAt, 'No corporate domain provided.'),
      expiryDate: makeField('not_searched', null, src, checkedAt, 'No corporate domain provided.'),
      ageInMonths: makeField('not_searched', null, src, checkedAt, 'No corporate domain provided.'),
      protocolUsed: makeField('not_searched', 'none', src, checkedAt),
      criticalFailureReason: null,
    };
  }

  const apexDomain = extractApexDomain(resolvedDomain);
  const tld = apexDomain.split('.').pop() || '';
  let whoisSourceUrl = `whois://whois.iana.org/${apexDomain}`;
  let whoisData: ParsedWhoisFields | null = null;
  let whoisError: string | null = null;

  try {
    let whoisHost = TLD_WHOIS_FALLBACK[tld];
    if (!whoisHost) {
      const ianaRaw = await cachedWhoisQuery(ctx, 'whois.iana.org', apexDomain);
      const referMatch = ianaRaw.match(/^(?:refer|whois):\s*([a-z0-9.-]+)/im);
      whoisHost = referMatch ? referMatch[1].trim() : 'whois.iana.org';
    }

    whoisSourceUrl = `whois://${whoisHost}/${apexDomain}`;
    const whoisRaw = await cachedWhoisQuery(ctx, whoisHost, apexDomain);
    whoisData = parseWhoisText(whoisRaw);
  } catch (err) {
    whoisError = err instanceof Error ? err.message : 'WHOIS query failed';
  }

  // Use RDAP fallback if WHOIS errored or did not yield structured creationDate & registrar
  const needsRdapFallback =
    !whoisData ||
    (!whoisData.notRegistered && !whoisData.creationDate && !whoisData.registrar);

  if (!needsRdapFallback && whoisData) {
    if (whoisData.notRegistered) {
      return {
        creationDate: makeField('searched_not_found', null, whoisSourceUrl, checkedAt, 'Domain not registered in WHOIS.'),
        registrar: makeField('searched_not_found', null, whoisSourceUrl, checkedAt),
        expiryDate: makeField('searched_not_found', null, whoisSourceUrl, checkedAt),
        ageInMonths: makeField('searched_not_found', null, whoisSourceUrl, checkedAt),
        protocolUsed: makeField('verified', 'whois', whoisSourceUrl, checkedAt),
        criticalFailureReason: null,
      };
    }

    const age = whoisData.creationDate
      ? computeAgeInMonths(whoisData.creationDate, ctx.now())
      : null;

    return {
      creationDate: makeField(
        whoisData.creationDate ? 'verified' : 'searched_not_found',
        whoisData.creationDate,
        whoisSourceUrl,
        checkedAt
      ),
      registrar: makeField(
        whoisData.registrar ? 'verified' : 'searched_not_found',
        whoisData.registrar,
        whoisSourceUrl,
        checkedAt
      ),
      expiryDate: makeField(
        whoisData.expiryDate ? 'verified' : 'searched_not_found',
        whoisData.expiryDate,
        whoisSourceUrl,
        checkedAt
      ),
      ageInMonths: makeField(
        age !== null ? 'verified' : 'searched_not_found',
        age,
        whoisSourceUrl,
        checkedAt
      ),
      protocolUsed: makeField('verified', 'whois', whoisSourceUrl, checkedAt),
      criticalFailureReason: null,
    };
  }

  // RDAP fallback
  const rdapUrl = `https://rdap.org/domain/${encodeURIComponent(apexDomain)}`;
  try {
    const rdapRes = await cachedHttpFetch(ctx, 'domain', `RDAP (${apexDomain})`, rdapUrl, {
      treat404AsValid: true,
    });

    if (rdapRes.status === 404) {
      return {
        creationDate: makeField('searched_not_found', null, rdapUrl, checkedAt, 'Domain not found in RDAP.'),
        registrar: makeField('searched_not_found', null, rdapUrl, checkedAt),
        expiryDate: makeField('searched_not_found', null, rdapUrl, checkedAt),
        ageInMonths: makeField('searched_not_found', null, rdapUrl, checkedAt),
        protocolUsed: makeField('verified', 'rdap', rdapUrl, checkedAt),
        criticalFailureReason: null,
      };
    }

    const rdapData = parseRdapJson(rdapRes.body);
    const age = rdapData.creationDate
      ? computeAgeInMonths(rdapData.creationDate, ctx.now())
      : null;

    return {
      creationDate: makeField(
        rdapData.creationDate ? 'verified' : 'searched_not_found',
        rdapData.creationDate,
        rdapUrl,
        checkedAt,
        whoisError ? `RDAP fallback used after WHOIS issue: ${whoisError}` : undefined
      ),
      registrar: makeField(
        rdapData.registrar ? 'verified' : 'searched_not_found',
        rdapData.registrar,
        rdapUrl,
        checkedAt
      ),
      expiryDate: makeField(
        rdapData.expiryDate ? 'verified' : 'searched_not_found',
        rdapData.expiryDate,
        rdapUrl,
        checkedAt
      ),
      ageInMonths: makeField(
        age !== null ? 'verified' : 'searched_not_found',
        age,
        rdapUrl,
        checkedAt
      ),
      protocolUsed: makeField('verified', 'rdap', rdapUrl, checkedAt),
      criticalFailureReason: null,
    };
  } catch (rdapErr) {
    const rdapMsg = rdapErr instanceof Error ? rdapErr.message : 'RDAP lookup failed';
    const combinedReason = `WHOIS (${whoisError || 'no structured result'}) and RDAP fallback (${rdapMsg}) both failed for ${apexDomain}.`;
    return {
      creationDate: makeField('failed', null, rdapUrl, checkedAt, combinedReason),
      registrar: makeField('failed', null, rdapUrl, checkedAt, combinedReason),
      expiryDate: makeField('failed', null, rdapUrl, checkedAt, combinedReason),
      ageInMonths: makeField('failed', null, rdapUrl, checkedAt, combinedReason),
      protocolUsed: makeField('failed', 'none', rdapUrl, checkedAt, combinedReason),
      criticalFailureReason: combinedReason,
    };
  }
}
