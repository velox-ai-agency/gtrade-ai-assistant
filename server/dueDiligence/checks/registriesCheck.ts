import {
  DueDiligenceField,
  DueDiligenceReport,
} from '../../../src/types/dueDiligenceVerification';
import {
  cachedHttpFetch,
  ExecutionContext,
  makeField,
} from '../cacheAndTransport';

export type RegistriesCheckResult = DueDiligenceReport['checks']['registries'];

interface GleifResponse {
  data?: Array<{
    id?: string;
    attributes?: {
      lei?: string;
      entity?: {
        legalName?: { name?: string };
        jurisdiction?: string;
        status?: string;
        registeredAs?: string;
      };
      registration?: {
        registrationStatus?: string;
      };
    };
  }>;
}

interface EuViesResponse {
  valid?: boolean;
  countryCode?: string;
  vatNumber?: string;
  name?: string;
  address?: string;
}

interface OpenCorporatesResponse {
  results?: {
    companies?: Array<{
      company?: {
        name?: string;
        company_number?: string;
        jurisdiction_code?: string;
        current_status?: string;
        opencorporates_url?: string;
      };
    }>;
  };
}

function normalizeStatusWord(status: string): string {
  const s = status.trim().toLowerCase();
  if (/active|good\s*standing|valid|issued|open/.test(s)) return 'active';
  if (/dissolved|inactive|revoked|cancelled|liquidat|struck/.test(s)) return 'inactive';
  return s;
}

export async function runRegistriesCheck(
  ctx: ExecutionContext,
  input: {
    company: string | null;
    vatNumber: string | null;
  }
): Promise<RegistriesCheckResult> {
  const checkedAt = ctx.now().toISOString();
  const gleifBaseUrl = 'https://api.gleif.org/api/v1/lei-records';
  const viesUrl = 'https://ec.europa.eu/taxation_customs/vies/rest-api/check-vat-number';
  const ocBaseUrl = 'https://api.opencorporates.com/v0.4/companies/search';

  const companyQuery = input.company?.trim() || null;
  const cleanVat = input.vatNumber?.replace(/[^a-zA-Z0-9]/g, '').toUpperCase() || null;

  // 1. GLEIF LEI
  let gleifField: RegistriesCheckResult['gleif'];
  if (!companyQuery) {
    gleifField = makeField('not_searched', null, gleifBaseUrl, checkedAt, 'No company name provided.');
  } else {
    const queryUrl = `${gleifBaseUrl}?filter[entity.legalName]=${encodeURIComponent(companyQuery)}&page[size]=3`;
    try {
      let res = await cachedHttpFetch(ctx, 'registries', 'GLEIF LEI API', queryUrl);
      let parsed = JSON.parse(res.body) as GleifResponse;

      if (!parsed.data?.length) {
        const fulltextUrl = `${gleifBaseUrl}?filter[fulltext]=${encodeURIComponent(companyQuery)}&page[size]=3`;
        res = await cachedHttpFetch(ctx, 'registries', 'GLEIF LEI Fulltext API', fulltextUrl);
        parsed = JSON.parse(res.body) as GleifResponse;
      }

      const first = parsed.data?.[0];
      const lei = first?.attributes?.lei || first?.id;
      const legalName = first?.attributes?.entity?.legalName?.name;
      if (lei && legalName) {
        gleifField = makeField(
          'verified',
          {
            lei,
            legalName,
            jurisdiction: first.attributes?.entity?.jurisdiction || 'Unknown',
            status:
              first.attributes?.entity?.status ||
              first.attributes?.registration?.registrationStatus ||
              'ACTIVE',
          },
          queryUrl,
          checkedAt
        );
      } else {
        gleifField = makeField('searched_not_found', null, queryUrl, checkedAt);
      }
    } catch (err) {
      gleifField = makeField(
        'failed',
        null,
        queryUrl,
        checkedAt,
        err instanceof Error ? err.message : 'GLEIF API failed'
      );
    }
  }

  // 2. EU VIES VAT
  let euViesField: RegistriesCheckResult['euVies'];
  if (!cleanVat || !/^[A-Z]{2}[A-Z0-9]{2,14}$/.test(cleanVat)) {
    euViesField = makeField(
      'not_searched',
      null,
      viesUrl,
      checkedAt,
      'No EU VAT number supplied or found on corporate website.'
    );
  } else {
    const countryCode = cleanVat.slice(0, 2);
    const vatNumber = cleanVat.slice(2);
    try {
      const res = await cachedHttpFetch(ctx, 'registries', 'EU VIES VAT API', viesUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ countryCode, vatNumber }),
      });
      const parsed = JSON.parse(res.body) as EuViesResponse;
      if (parsed.valid) {
        euViesField = makeField(
          'verified',
          {
            vatNumber: cleanVat,
            valid: true,
            name: parsed.name?.trim() || null,
            address: parsed.address?.trim() || null,
          },
          viesUrl,
          checkedAt
        );
      } else {
        euViesField = makeField(
          'searched_not_found',
          {
            vatNumber: cleanVat,
            valid: false,
            name: null,
            address: null,
          },
          viesUrl,
          checkedAt,
          'VIES reported VAT number as invalid or inactive.'
        );
      }
    } catch (err) {
      euViesField = makeField(
        'failed',
        null,
        viesUrl,
        checkedAt,
        err instanceof Error ? err.message : 'EU VIES API failed'
      );
    }
  }

  // 3. OpenCorporates
  let ocField: RegistriesCheckResult['openCorporates'];
  if (!companyQuery) {
    ocField = makeField('not_searched', null, ocBaseUrl, checkedAt, 'No company name provided.');
  } else {
    const apiToken = (process.env.OPENCORPORATES_API_KEY || '').trim();
    const requestUrl = `${ocBaseUrl}?q=${encodeURIComponent(companyQuery)}&per_page=3${
      apiToken ? `&api_token=${encodeURIComponent(apiToken)}` : ''
    }`;
    const safeAuditUrl = `${ocBaseUrl}?q=${encodeURIComponent(companyQuery)}&per_page=3`;
    try {
      const res = await cachedHttpFetch(
        ctx,
        'registries',
        'OpenCorporates API',
        requestUrl,
        { cacheKeyExtra: safeAuditUrl, auditUrl: safeAuditUrl }
      );
      const parsed = JSON.parse(res.body) as OpenCorporatesResponse;
      const first = parsed.results?.companies?.[0]?.company;
      if (first?.company_number && first?.name) {
        ocField = makeField(
          'found_unverified',
          {
            companyNumber: first.company_number,
            jurisdictionCode: first.jurisdiction_code || 'unknown',
            name: first.name,
            status: first.current_status || 'Unknown',
            opencorporatesUrl:
              first.opencorporates_url || safeAuditUrl,
          },
          first.opencorporates_url || safeAuditUrl,
          checkedAt,
          'Matched via OpenCorporates aggregator; cross-check against official national registry.'
        );
      } else {
        ocField = makeField('searched_not_found', null, safeAuditUrl, checkedAt);
      }
    } catch (err) {
      ocField = makeField(
        'failed',
        null,
        safeAuditUrl,
        checkedAt,
        err instanceof Error ? err.message : 'OpenCorporates API failed'
      );
    }
  }

  // Consolidate registrationNumber, jurisdiction, and companyStatus
  const regNumbers: Array<{ value: string; source: string; verified: boolean }> = [];
  const jurisdictions: Array<{ value: string; source: string }> = [];
  const statuses: Array<{ raw: string; norm: string; source: string }> = [];

  if (gleifField.value) {
    regNumbers.push({
      value: `LEI:${gleifField.value.lei}`,
      source: gleifField.source_url,
      verified: true,
    });
    if (gleifField.value.jurisdiction) {
      jurisdictions.push({
        value: gleifField.value.jurisdiction.toUpperCase(),
        source: gleifField.source_url,
      });
    }
    if (gleifField.value.status) {
      statuses.push({
        raw: gleifField.value.status,
        norm: normalizeStatusWord(gleifField.value.status),
        source: gleifField.source_url,
      });
    }
  }

  if (euViesField.value?.valid) {
    regNumbers.push({
      value: `VAT:${euViesField.value.vatNumber}`,
      source: euViesField.source_url,
      verified: true,
    });
    jurisdictions.push({
      value: euViesField.value.vatNumber.slice(0, 2).toUpperCase(),
      source: euViesField.source_url,
    });
    statuses.push({
      raw: 'VALID_VAT',
      norm: 'active',
      source: euViesField.source_url,
    });
  }

  if (ocField.value) {
    regNumbers.push({
      value: ocField.value.companyNumber,
      source: ocField.source_url,
      verified: false,
    });
    if (ocField.value.jurisdictionCode) {
      jurisdictions.push({
        value: ocField.value.jurisdictionCode.toUpperCase(),
        source: ocField.source_url,
      });
    }
    if (ocField.value.status) {
      statuses.push({
        raw: ocField.value.status,
        norm: normalizeStatusWord(ocField.value.status),
        source: ocField.source_url,
      });
    }
  }

  const anySearched =
    gleifField.status !== 'not_searched' ||
    euViesField.status !== 'not_searched' ||
    ocField.status !== 'not_searched';
  const allFailed =
    anySearched &&
    [gleifField, euViesField, ocField]
      .filter((f) => f.status !== 'not_searched')
      .every((f) => f.status === 'failed');

  let registrationNumber: DueDiligenceField<string>;
  let jurisdiction: DueDiligenceField<string>;
  let companyStatus: DueDiligenceField<string>;

  if (!anySearched) {
    registrationNumber = makeField('not_searched', null, gleifBaseUrl, checkedAt);
    jurisdiction = makeField('not_searched', null, gleifBaseUrl, checkedAt);
    companyStatus = makeField('not_searched', null, gleifBaseUrl, checkedAt);
  } else if (regNumbers.length === 0) {
    const emptyStatus = allFailed ? 'failed' : 'searched_not_found';
    const emptySource =
      gleifField.status !== 'not_searched' ? gleifField.source_url : ocField.source_url;
    registrationNumber = makeField(emptyStatus, null, emptySource, checkedAt);
    jurisdiction = makeField(emptyStatus, null, emptySource, checkedAt);
    companyStatus = makeField(emptyStatus, null, emptySource, checkedAt);
  } else {
    const primary = regNumbers[0];
    registrationNumber = makeField(
      primary.verified ? 'verified' : 'found_unverified',
      primary.value,
      primary.source,
      checkedAt
    );

    const uniqueJurisdictions = Array.from(
      new Set(jurisdictions.map((j) => j.value.slice(0, 2)))
    );
    if (uniqueJurisdictions.length > 1) {
      jurisdiction = makeField(
        'conflicting',
        jurisdictions.map((j) => j.value).join(' | '),
        jurisdictions[0].source,
        checkedAt,
        'Registries returned different jurisdictions.'
      );
    } else if (jurisdictions.length > 0) {
      jurisdiction = makeField(
        primary.verified ? 'verified' : 'found_unverified',
        jurisdictions[0].value,
        jurisdictions[0].source,
        checkedAt
      );
    } else {
      jurisdiction = makeField('searched_not_found', null, primary.source, checkedAt);
    }

    const uniqueStatusNorms = Array.from(new Set(statuses.map((s) => s.norm)));
    if (uniqueStatusNorms.length > 1) {
      companyStatus = makeField(
        'conflicting',
        statuses.map((s) => s.raw).join(' | '),
        statuses[0].source,
        checkedAt,
        'Registries returned conflicting company active/dissolved statuses.'
      );
    } else if (statuses.length > 0) {
      companyStatus = makeField(
        primary.verified ? 'verified' : 'found_unverified',
        statuses[0].raw,
        statuses[0].source,
        checkedAt
      );
    } else {
      companyStatus = makeField('searched_not_found', null, primary.source, checkedAt);
    }
  }

  return {
    registrationNumber,
    jurisdiction,
    companyStatus,
    gleif: gleifField,
    euVies: euViesField,
    openCorporates: ocField,
  };
}
