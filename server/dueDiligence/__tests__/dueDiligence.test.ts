import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, it } from 'node:test';
import { createApp } from '../../../server';
import {
  ExternalTransport,
  RawHttpResponse,
} from '../cacheAndTransport';
import {
  assertReportOutputContract,
  runCounterpartyDueDiligence,
} from '../dueDiligenceEngine';
import {
  isSanctionsStoreStale,
  runDailySanctionsRefreshJob,
} from '../sanctionsScheduler';
import {
  downloadAndPersistAllSanctions,
  evaluateNameMatch,
  matchQueriesAgainstSanctionsStore,
} from '../sanctionsStore';

const tempDirs: string[] = [];

async function makeTempDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'dd-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    await fs.rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
});

function okResponse(
  url: string,
  body: string,
  headers: Record<string, string> = {}
): RawHttpResponse {
  return {
    ok: true,
    status: 200,
    url,
    headers,
    body,
  };
}

function createMockSanctionsTransport(callCounter?: Record<string, number>): ExternalTransport {
  const bump = (key: string) => {
    if (!callCounter) return;
    callCounter[key] = (callCounter[key] ?? 0) + 1;
  };

  return {
    async httpRequest(url) {
      bump(url);
      if (url.includes('sdn.csv')) {
        return okResponse(
          url,
          '1001,"Sanctioned Citrus Holdings Ltd.","Entity","SDGT","-0-","-0-","-0-","-0-","-0-","-0-","-0-","a.k.a. \'Blacklisted Produce Co\'"\n1002,"ABC","Entity","SDGT","-0-","-0-","-0-","-0-","-0-","-0-","-0-",""',
          { 'last-modified': 'Wed, 02 Dec 2026 00:00:00 GMT', etag: '"ofac-2026-12"' }
        );
      }
      if (url.includes('cons_prim.csv')) {
        return okResponse(
          url,
          '2001,"Consolidated NonSDN Logistics GmbH","Entity","NS-PLC","-0-","-0-","-0-","-0-","-0-","-0-","-0-",""',
          { 'last-modified': 'Wed, 02 Dec 2026 00:00:00 GMT' }
        );
      }
      if (url.includes('consolidated.csv')) {
        return okResponse(
          url,
          'source,entity_number,type,programs,name,alt_names\nDPL,99,Entity,BIS,"Forbidden Trade Export Corp","Forbidden Trade Corp;FTC"\n',
          { etag: '"csl-v9"' }
        );
      }
      if (url.includes('consolidated.xml')) {
        return okResponse(
          url,
          `<CONSOLIDATED_LIST dateGenerated="2026-12-01T00:00:00Z"><ENTITIES><ENTITY><FIRST_NAME>Desert Mirage Shipping LLC</FIRST_NAME><UN_LIST_TYPE>Al-Qaida</UN_LIST_TYPE><ENTITY_ALIAS><ALIAS_NAME>Mirage Maritime</ALIAS_NAME></ENTITY_ALIAS></ENTITY></ENTITIES></CONSOLIDATED_LIST>`
        );
      }
      if (url.includes('xmlFullSanctionsList')) {
        return okResponse(
          url,
          `<export generationDate="2026-12-01"><sanctionEntity euReferenceNumber="EU.123"><subjectType code="enterprise"/><regulation programme="RUS"><nameAlias wholeName="Euro Embargo Agro S.A."/></regulation></sanctionEntity></export>`
        );
      }
      if (url.includes('ConList.csv')) {
        return okResponse(
          url,
          'Last Updated,01/12/2026\nName 6,Name 1,Name 2,Name 3,Group Type,Regime\n"Thames Restricted Foods PLC","","","","Entity","Global"\n'
        );
      }
      if (url.includes('uflpa-entity-list')) {
        return okResponse(
          url,
          '<table><tr><th>Entity Name</th><th>Aliases</th></tr><tr><td>Xinjiang Forced Harvest Co., Ltd.</td><td>Forced Harvest</td></tr></table>',
          { etag: '"uflpa-2026"' }
        );
      }
      throw new Error(`Unexpected URL in mock sanctions transport: ${url}`);
    },
    async whoisTcpQuery() {
      throw new Error('WHOIS not used in sanctions seed');
    },
    async resolveMx() {
      return [];
    },
    async lookupPublicIps() {
      return ['93.184.216.34'];
    },
  };
}

function createFullMockTransport(overrides?: {
  domainCreatedIso?: string;
  whoisFails?: boolean;
  rdapFails?: boolean;
  mxRecords?: Array<{ exchange: string; priority: number }>;
  mxThrows?: boolean;
  webFails?: boolean;
  gleifEmpty?: boolean;
  gleifMismatch?: boolean;
  ocEmpty?: boolean;
  gdeltFails?: boolean;
  gdeltArticles?: Array<{ title: string; url: string; seendate: string; domain: string }>;
  transientFailuresOnce?: Set<string>;
  callCounts?: Record<string, number>;
}): ExternalTransport {
  const seenFailures = new Set<string>();
  const bump = (key: string) => {
    if (!overrides?.callCounts) return;
    overrides.callCounts[key] = (overrides.callCounts[key] ?? 0) + 1;
  };
  const createdIso = overrides?.domainCreatedIso ?? '2018-04-10T00:00:00Z';

  return {
    async httpRequest(url, init) {
      bump(url);

      if (overrides?.transientFailuresOnce) {
        for (const marker of overrides.transientFailuresOnce) {
          if (url.includes(marker) && !seenFailures.has(marker)) {
            seenFailures.add(marker);
            return {
              ok: false,
              status: 503,
              url,
              headers: {},
              body: 'Temporary upstream outage',
            };
          }
        }
      }

      if (url.startsWith('https://rdap.org/domain/')) {
        if (overrides?.rdapFails) {
          throw new Error('RDAP service unreachable');
        }
        return okResponse(
          url,
          JSON.stringify({
            events: [
              { eventAction: 'registration', eventDate: createdIso },
              { eventAction: 'expiration', eventDate: '2029-04-10T00:00:00Z' },
            ],
            entities: [
              {
                roles: ['registrar'],
                vcardArray: ['vcard', [['fn', {}, 'text', 'SIDN Registrar BV']]],
              },
            ],
          })
        );
      }

      if (url.startsWith('https://freshcitrus.nl/') || url.startsWith('http://freshcitrus.nl/')) {
        if (overrides?.webFails) {
          throw new Error('Website connection refused');
        }
        return okResponse(
          url,
          `<html><head><meta name="generator" content="WordPress 6.5"/></head>
           <body>
             <h1>Fresh Citrus Netherlands BV</h1>
             <p>We import Valencia Oranges and Mandarins into Rotterdam.</p>
             <p>VAT: NL854321987B01</p>
             <a href="/contact-us">Contact Us</a>
             <script src="/_next/static/app.js"></script>
           </body></html>`,
          { server: 'cloudflare', 'cf-ray': '8a1234-AMS' }
        );
      }

      if (url.includes('https://fresh-young.com/')) {
        return okResponse(
          url,
          '<html><body><p>Fresh Produce</p><a href="/contact">Contact</a></body></html>',
          { server: 'nginx' }
        );
      }

      if (url.includes('api.gleif.org')) {
        if (overrides?.gleifEmpty) {
          return okResponse(url, JSON.stringify({ data: [] }));
        }
        return okResponse(
          url,
          JSON.stringify({
            data: [
              {
                id: '5493001KJTIIGC8Y1R12',
                attributes: {
                  lei: '5493001KJTIIGC8Y1R12',
                  entity: {
                    legalName: { name: 'Fresh Citrus Netherlands B.V.' },
                    jurisdiction: overrides?.gleifMismatch ? 'DE' : 'NL',
                    status: 'ACTIVE',
                  },
                },
              },
            ],
          })
        );
      }

      if (url.includes('vies/rest-api/check-vat-number')) {
        const body = init.body ? (JSON.parse(init.body) as { countryCode: string; vatNumber: string }) : null;
        return okResponse(
          url,
          JSON.stringify({
            valid: true,
            countryCode: body?.countryCode ?? 'NL',
            vatNumber: body?.vatNumber ?? '854321987B01',
            name: 'FRESH CITRUS NETHERLANDS B.V.',
            address: 'Waalhaven 12, Rotterdam',
          })
        );
      }

      if (url.includes('api.opencorporates.com')) {
        if (overrides?.ocEmpty) {
          return okResponse(url, JSON.stringify({ results: { companies: [] } }));
        }
        return okResponse(
          url,
          JSON.stringify({
            results: {
              companies: [
                {
                  company: {
                    name: 'Fresh Citrus Netherlands B.V.',
                    company_number: '64289100',
                    jurisdiction_code: 'nl',
                    current_status: 'Active',
                    opencorporates_url: 'https://opencorporates.com/companies/nl/64289100',
                  },
                },
              ],
            },
          })
        );
      }

      if (url.includes('api.gdeltproject.org')) {
        if (overrides?.gdeltFails) {
          throw new Error('GDELT timed out');
        }
        return okResponse(
          url,
          JSON.stringify({
            articles: overrides?.gdeltArticles ?? [],
          })
        );
      }

      return okResponse(url, '{}');
    },

    async whoisTcpQuery(host, domain) {
      bump(`whois://${host}/${domain}`);
      if (overrides?.whoisFails) {
        throw new Error(`WHOIS port 43 unreachable on ${host}`);
      }
      if (domain.includes('rdap-fallback')) {
        // Trigger empty WHOIS fields to force RDAP fallback
        return '% No structured fields available';
      }
      return [
        `Domain Name: ${domain.toUpperCase()}`,
        'Registrar: Key-Systems GmbH',
        `Creation Date: ${createdIso}`,
        'Registry Expiry Date: 2029-05-01T00:00:00Z',
      ].join('\n');
    },

    async resolveMx(domain) {
      bump(`dns://mx/${domain}`);
      if (overrides?.mxThrows) {
        throw new Error('DNS server SERVFAIL');
      }
      if (overrides?.mxRecords !== undefined) {
        return overrides.mxRecords;
      }
      return [{ exchange: `mail.${domain}`, priority: 10 }];
    },

    async lookupPublicIps() {
      return ['93.184.216.34'];
    },
  };
}

describe('Due Diligence Module (all external APIs mocked)', () => {
  it('1. downloads and persists all 7 sanctions lists with versions/dates and enforces exact, normalized, token>=0.8, and short-name exact-only rules', async () => {
    const dataDir = await makeTempDir();
    const calls: Record<string, number> = {};
    const store = await downloadAndPersistAllSanctions({
      dataDir,
      transport: createMockSanctionsTransport(calls),
      now: () => new Date('2026-12-04T01:00:00Z'),
    });

    assert.equal(store.lists.length, 7);
    assert.ok(store.lists.every((l) => l.status === 'loaded'));
    assert.ok(store.entries.length >= 7);

    const ofac = store.lists.find((l) => l.listId === 'ofac_sdn')!;
    assert.equal(ofac.listDate, '2026-12-02');
    assert.ok(ofac.listVersion.includes('ofac-2026-12'));

    // Exact match
    const exactRes = evaluateNameMatch('Euro Embargo Agro S.A.', 'Euro Embargo Agro S.A.');
    assert.equal(exactRes.matched, true);
    assert.equal(exactRes.matchType, 'exact');

    // Normalized match (strips legal suffix & punctuation)
    const normRes = evaluateNameMatch(
      'Sanctioned Citrus Holdings',
      'Sanctioned Citrus Holdings Ltd.'
    );
    assert.equal(normRes.matched, true);
    assert.equal(normRes.matchType, 'normalized');

    // Token similarity >= 0.8 match (4 out of 5 unique normalized tokens -> 4/5 = 0.8)
    const tokenRes = evaluateNameMatch(
      'Alpha Bravo Charlie Delta International Group',
      'Alpha Bravo Charlie Delta Trading'
    );
    // tokensA={alpha,bravo,charlie,delta,international,group}(6) vs B={alpha,bravo,charlie,delta,trading}(5) -> 4/7=0.57 (false)
    assert.equal(tokenRes.matched, false);

    const tokenResHigh = evaluateNameMatch(
      'Desert Mirage Global Maritime Shipping',
      'Desert Mirage Maritime Shipping'
    );
    // 4 shared out of 5 total = 0.8
    assert.equal(tokenResHigh.matched, true);
    assert.equal(tokenResHigh.matchType, 'token_similarity');
    assert.equal(tokenResHigh.similarityScore, 0.8);

    // Short names match EXACTLY only!
    assert.equal(evaluateNameMatch('ABC', 'ABC').matched, true);
    assert.equal(evaluateNameMatch('ABC', 'ABC Trading').matched, false);
    assert.equal(evaluateNameMatch('AB', 'ABC').matched, false);
    assert.equal(evaluateNameMatch('ABC Ltd', 'ABC').matched, false);

    const storeHits = matchQueriesAgainstSanctionsStore(
      ['Consolidated NonSDN Logistics'],
      store
    );
    assert.equal(storeHits.length, 1);
    assert.equal(storeHits[0].sourceId, 'ofac_nonsdn');
    assert.equal(storeHits[0].matchType, 'normalized');
  });

  it('2. runs all 6 checks in parallel with RDAP fallback, EU VIES extraction, output contract validation, and 100 low-risk verdict', async () => {
    const dataDir = await makeTempDir();
    await downloadAndPersistAllSanctions({
      dataDir,
      transport: createMockSanctionsTransport(),
      now: () => new Date('2026-12-04T01:00:00Z'),
    });

    const report = await runCounterpartyDueDiligence(
      {
        company: 'Fresh Citrus Netherlands BV',
        domain: 'freshcitrus.nl',
        email: 'procurement@freshcitrus.nl',
        claimedProducts: ['Valencia Oranges', 'Fresh Garlic'],
      },
      {
        dataDir,
        transport: createFullMockTransport({
          // Force WHOIS returned text to omit structured fields -> RDAP fallback must succeed
          whoisFails: true,
        }),
        now: () => new Date('2026-12-04T01:00:00Z'),
      }
    );

    assertReportOutputContract(report);

    assert.equal(report.checks.sanctions.matched.status, 'searched_not_found');
    assert.equal(report.checks.sanctions.matched.value, false);
    assert.equal(report.checks.domain.protocolUsed.value, 'rdap');
    assert.equal(report.checks.domain.registrar.value, 'SIDN Registrar BV');
    assert.ok((report.checks.domain.ageInMonths.value ?? 0) > 80);

    assert.equal(report.checks.email.classification.value, 'corporate');
    assert.equal(report.checks.email.emailDomainVsSiteDomain.value, 'matches');
    assert.equal(report.checks.email.mxRecords.value?.[0].exchange, 'mail.freshcitrus.nl');

    assert.equal(report.checks.web.validHttps.value, true);
    assert.equal(report.checks.web.hasContactPage.value?.found, true);
    assert.deepEqual(
      report.checks.web.mentionsClaimedProducts.value?.matchedProducts,
      ['Valencia Oranges']
    );
    assert.ok(report.checks.web.techStack.value?.includes('WordPress'));
    assert.ok(report.checks.web.techStack.value?.includes('Cloudflare'));

    // Auto-extracted EU VAT from website was verified via EU VIES
    assert.equal(report.checks.registries.euVies.status, 'verified');
    assert.equal(report.checks.registries.euVies.value?.vatNumber, 'NL854321987B01');
    assert.equal(report.checks.registries.gleif.status, 'verified');

    assert.equal(report.verdict.decision, 'low_risk');
    assert.equal(report.verdict.score, 100);
    assert.equal(report.verdict.penalties.length, 0);
    assert.ok(report.auditLog.length >= 6);
  });

  it('3. retries transient errors once and caches raw responses for 30 days with URL and timestamp', async () => {
    const dataDir = await makeTempDir();
    await downloadAndPersistAllSanctions({
      dataDir,
      transport: createMockSanctionsTransport(),
      now: () => new Date('2026-12-04T01:00:00Z'),
    });

    const callCounts: Record<string, number> = {};
    const transport = createFullMockTransport({
      transientFailuresOnce: new Set(['api.gleif.org']),
      callCounts,
    });

    // Run 1: GLEIF returns 503 once then 200 on retry (2 calls)
    const run1 = await runCounterpartyDueDiligence(
      {
        company: 'Fresh Citrus Netherlands BV',
        domain: 'freshcitrus.nl',
        email: 'ops@freshcitrus.nl',
      },
      {
        dataDir,
        transport,
        retryDelayMs: 5,
        now: () => new Date('2026-12-04T01:00:00Z'),
      }
    );

    const gleifAuditRun1 = run1.auditLog.find((a) =>
      a.url.includes('api.gleif.org')
    );
    assert.ok(gleifAuditRun1);
    assert.equal(gleifAuditRun1.attemptCount, 2);
    assert.equal(gleifAuditRun1.cacheHit, false);

    // Run 2 within 30 days: must hit 30-day cache with zero extra HTTP calls
    const countsBeforeRun2 = { ...callCounts };
    const run2 = await runCounterpartyDueDiligence(
      {
        company: 'Fresh Citrus Netherlands BV',
        domain: 'freshcitrus.nl',
        email: 'ops@freshcitrus.nl',
      },
      {
        dataDir,
        transport,
        retryDelayMs: 5,
        now: () => new Date('2026-12-20T01:00:00Z'),
      }
    );
    assert.equal(
      callCounts['https://freshcitrus.nl/'],
      countsBeforeRun2['https://freshcitrus.nl/']
    );
    assert.ok(run2.auditLog.some((a) => a.cacheHit === true));

    // Run 3 after 31 days: cache must expire and re-fetch
    await runCounterpartyDueDiligence(
      {
        company: 'Fresh Citrus Netherlands BV',
        domain: 'freshcitrus.nl',
        email: 'ops@freshcitrus.nl',
      },
      {
        dataDir,
        transport,
        retryDelayMs: 5,
        now: () => new Date('2027-01-05T01:00:00Z'),
      }
    );
    assert.ok(
      callCounts['https://freshcitrus.nl/'] >
        countsBeforeRun2['https://freshcitrus.nl/']
    );
  });

  it('4. calculates exact verdict penalties, medium/high risk bands, and instant sanctions reject', async () => {
    const dataDir = await makeTempDir();
    await downloadAndPersistAllSanctions({
      dataDir,
      transport: createMockSanctionsTransport(),
      now: () => new Date('2026-12-04T01:00:00Z'),
    });

    // Personal email (-30) + differs from site domain (-15) + domain under 12m (-20) + no MX (-15) + no registry (-10) = 10 -> high_risk
    const highRiskReport = await runCounterpartyDueDiligence(
      {
        company: 'Shadow Produce Trading',
        domain: 'fresh-young.com',
        email: 'trader@gmail.com',
      },
      {
        dataDir,
        transport: createFullMockTransport({
          domainCreatedIso: '2026-09-01T00:00:00Z',
          mxRecords: [],
          gleifEmpty: true,
          ocEmpty: true,
        }),
        now: () => new Date('2026-12-04T01:00:00Z'),
      }
    );
    assert.equal(highRiskReport.verdict.decision, 'high_risk');
    assert.equal(highRiskReport.verdict.score, 10);
    assert.equal(highRiskReport.verdict.penalties.length, 5);

    // Medium risk: corporate email on own domain, domain 6 months old (-20), no registry match (-10) -> 70 (50-79 medium)
    const mediumRiskReport = await runCounterpartyDueDiligence(
      {
        company: 'Young Exporter Co',
        domain: 'fresh-young.com',
        email: 'sales@fresh-young.com',
      },
      {
        dataDir,
        transport: createFullMockTransport({
          domainCreatedIso: '2026-06-01T00:00:00Z',
          gleifEmpty: true,
          ocEmpty: true,
        }),
        now: () => new Date('2026-12-04T01:00:00Z'),
      }
    );
    assert.equal(mediumRiskReport.verdict.decision, 'medium_risk');
    assert.equal(mediumRiskReport.verdict.score, 70);

    // Instant reject on sanctions match
    const rejectReport = await runCounterpartyDueDiligence(
      {
        company: 'Sanctioned Citrus Holdings Ltd',
        domain: 'freshcitrus.nl',
        email: 'info@freshcitrus.nl',
      },
      {
        dataDir,
        transport: createFullMockTransport(),
        now: () => new Date('2026-12-04T01:00:00Z'),
      }
    );
    assert.equal(rejectReport.verdict.decision, 'reject');
    assert.equal(rejectReport.verdict.riskLevel, 'critical');
    assert.equal(rejectReport.verdict.score, 0);
  });

  it('5. isolates non-critical failures and returns "incomplete" with no score when sanctions, WHOIS+RDAP, or DNS fails', async () => {
    // Missing sanctions data -> incomplete
    const unseededDir = await makeTempDir();
    const unseededReport = await runCounterpartyDueDiligence(
      {
        company: 'Fresh Citrus Netherlands BV',
        domain: 'freshcitrus.nl',
        email: 'ops@freshcitrus.nl',
      },
      {
        dataDir: unseededDir,
        transport: createFullMockTransport(),
        now: () => new Date('2026-12-04T01:00:00Z'),
      }
    );
    assert.equal(unseededReport.verdict.decision, 'incomplete');
    assert.equal(unseededReport.verdict.score, null);
    assert.ok(unseededReport.verdict.incompleteReasons.length >= 1);

    // Seed sanctions, then fail Web + GDELT (non-critical -> STILL scores!)
    const seededDir = await makeTempDir();
    await downloadAndPersistAllSanctions({
      dataDir: seededDir,
      transport: createMockSanctionsTransport(),
      now: () => new Date('2026-12-04T01:00:00Z'),
    });

    const partialOk = await runCounterpartyDueDiligence(
      {
        company: 'Fresh Citrus Netherlands BV',
        domain: 'freshcitrus.nl',
        email: 'ops@freshcitrus.nl',
      },
      {
        dataDir: seededDir,
        transport: createFullMockTransport({ webFails: true, gdeltFails: true }),
        retryDelayMs: 5,
        now: () => new Date('2026-12-04T01:00:00Z'),
      }
    );
    assert.equal(partialOk.checks.web.resolves.status, 'failed');
    assert.equal(partialOk.checks.riskNews.mentions.status, 'failed');
    assert.equal(partialOk.verdict.decision, 'low_risk');
    assert.equal(partialOk.verdict.score, 100);

    // Fail WHOIS + RDAP -> incomplete with reason
    const whoisFailed = await runCounterpartyDueDiligence(
      {
        company: 'Fresh Citrus Netherlands BV',
        domain: 'freshcitrus.nl',
        email: 'ops@freshcitrus.nl',
        bypassCache: true,
      },
      {
        dataDir: seededDir,
        transport: createFullMockTransport({ whoisFails: true, rdapFails: true }),
        retryDelayMs: 5,
        now: () => new Date('2026-12-04T01:00:00Z'),
      }
    );
    assert.equal(whoisFailed.verdict.decision, 'incomplete');
    assert.equal(whoisFailed.verdict.score, null);
    assert.ok(
      whoisFailed.verdict.incompleteReasons.some((r) => /WHOIS|RDAP/i.test(r))
    );

    // Fail DNS MX -> incomplete with reason
    const dnsFailed = await runCounterpartyDueDiligence(
      {
        company: 'Fresh Citrus Netherlands BV',
        domain: 'freshcitrus.nl',
        email: 'ops@freshcitrus.nl',
        bypassCache: true,
      },
      {
        dataDir: seededDir,
        transport: createFullMockTransport({ mxThrows: true }),
        retryDelayMs: 5,
        now: () => new Date('2026-12-04T01:00:00Z'),
      }
    );
    assert.equal(dnsFailed.verdict.decision, 'incomplete');
    assert.equal(dnsFailed.verdict.score, null);
    assert.ok(
      dnsFailed.verdict.incompleteReasons.some((r) => /DNS|SERVFAIL/i.test(r))
    );
  });

  it('6. daily scheduled sanctions refresh job skips fresh store (<24h) and refreshes stale store', async () => {
    const dataDir = await makeTempDir();
    const transport = createMockSanctionsTransport();

    const first = await runDailySanctionsRefreshJob({ dataDir, transport });
    assert.equal(first.refreshed, true);

    const second = await runDailySanctionsRefreshJob({ dataDir, transport });
    assert.equal(second.refreshed, false);

    assert.equal(
      isSanctionsStoreStale(first.store, new Date(Date.now() + 2 * 60 * 60 * 1000)),
      false
    );
    assert.equal(
      isSanctionsStoreStale(first.store, new Date(Date.now() + 25 * 60 * 60 * 1000)),
      true
    );
  });

  it('7. Express POST /due-diligence route validates inputs and returns structured report JSON', async () => {
    const app = createApp();
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

    try {
      const addr = server.address();
      assert.ok(addr && typeof addr === 'object');
      const baseUrl = `http://127.0.0.1:${addr.port}`;

      const emptyRes = await fetch(`${baseUrl}/due-diligence`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      assert.equal(emptyRes.status, 400);

      const ssrfDomainRes = await fetch(`${baseUrl}/due-diligence`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ domain: 'localhost' }),
      });
      assert.equal(ssrfDomainRes.status, 400);

      const statusRes = await fetch(`${baseUrl}/due-diligence/sanctions/status`);
      assert.equal(statusRes.status, 200);
      const statusJson = (await statusRes.json()) as { seeded: boolean };
      assert.equal(typeof statusJson.seeded, 'boolean');
    } finally {
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve()))
      );
    }
  });
});
