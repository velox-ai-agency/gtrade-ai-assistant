import {
  DueDiligenceReport,
  SanctionsListMetadata,
} from '../../../src/types/dueDiligenceVerification';
import {
  ExecutionContext,
  makeField,
} from '../cacheAndTransport';
import {
  getSanctionsStorePath,
  loadSanctionsStore,
  matchQueriesAgainstSanctionsStore,
  SANCTIONS_FEEDS,
} from '../sanctionsStore';

export type SanctionsCheckResult = DueDiligenceReport['checks']['sanctions'] & {
  criticalFailureReason: string | null;
};

export async function runSanctionsCheck(
  ctx: ExecutionContext,
  input: {
    company: string | null;
    domain: string | null;
  }
): Promise<SanctionsCheckResult> {
  const checkedAt = ctx.now().toISOString();
  const storePath = getSanctionsStorePath(ctx.dataDir);
  const storeSourceUrl = `storage://due-diligence/sanctions/sanctions-store.json`;
  const started = Date.now();

  const queries: string[] = [];
  if (input.company?.trim()) queries.push(input.company.trim());
  if (input.domain?.trim()) {
    const stem = input.domain.trim().split('.')[0];
    if (stem && stem.length >= 4 && !queries.some((q) => q.toLowerCase() === stem.toLowerCase())) {
      queries.push(stem);
    }
  }

  if (queries.length === 0) {
    return {
      matched: makeField(
        'not_searched',
        null,
        storeSourceUrl,
        checkedAt,
        'No company name or domain supplied to screen against sanctions lists.'
      ),
      matches: makeField('not_searched', [], storeSourceUrl, checkedAt),
      listsConsulted: [],
      criticalFailureReason: null,
    };
  }

  const store = await loadSanctionsStore(ctx.dataDir);
  if (!store || store.lists.length === 0) {
    ctx.auditLog.push({
      check: 'sanctions',
      sourceName: 'Local Sanctions Storage',
      url: storeSourceUrl,
      method: 'LOCAL_STORE',
      timestamp: checkedAt,
      cacheHit: false,
      attemptCount: 1,
      outcome: 'failed',
      durationMs: Date.now() - started,
      error: `Sanctions dataset missing at ${storePath}. Run seed:sanctions first.`,
    });

    const missingLists: SanctionsListMetadata[] = SANCTIONS_FEEDS.map((f) => ({
      listId: f.listId,
      name: f.name,
      sourceUrl: f.defaultUrl,
      status: 'missing',
      recordCount: 0,
      listVersion: 'unavailable',
      listDate: checkedAt.slice(0, 10),
      downloadedAt: null,
      error: 'Sanctions list has not been seeded into storage yet.',
    }));

    return {
      matched: makeField(
        'failed',
        null,
        storeSourceUrl,
        checkedAt,
        'Sanctions dataset has not been seeded or could not be loaded.'
      ),
      matches: makeField(
        'failed',
        null,
        storeSourceUrl,
        checkedAt,
        'Sanctions dataset unavailable.'
      ),
      listsConsulted: missingLists,
      criticalFailureReason:
        'Sanctions data unavailable (seed sanctions lists before running verification).',
    };
  }

  const matches = matchQueriesAgainstSanctionsStore(queries, store);
  const failedLists = store.lists.filter((l) => l.status !== 'loaded');
  const versionsSummary = store.lists
    .filter((l) => l.status === 'loaded')
    .map((l) => `${l.listId}:${l.listVersion}(${l.listDate})`)
    .join(', ');

  ctx.auditLog.push({
    check: 'sanctions',
    sourceName: 'Local Sanctions Storage (7 lists)',
    url: storeSourceUrl,
    method: 'LOCAL_STORE',
    timestamp: checkedAt,
    cacheHit: true,
    attemptCount: 1,
    outcome: matches.length > 0 ? 'ok' : failedLists.length > 0 ? 'failed' : 'ok',
    durationMs: Date.now() - started,
    ...(failedLists.length > 0 && matches.length === 0
      ? {
          error: `Sanctions lists unavailable: ${failedLists.map((f) => f.listId).join(', ')}`,
        }
      : {}),
  });

  if (matches.length > 0) {
    return {
      matched: makeField(
        'verified',
        true,
        matches[0].sourceUrl || storeSourceUrl,
        checkedAt,
        `Matched ${matches.length} sanctions record(s) [${matches.map((m) => `${m.sourceId}:${m.matchType}:${m.similarityScore}`).join('; ')}]. Lists: ${versionsSummary}`
      ),
      matches: makeField(
        'verified',
        matches,
        matches[0].sourceUrl || storeSourceUrl,
        checkedAt
      ),
      listsConsulted: store.lists,
      criticalFailureReason: null,
    };
  }

  if (failedLists.length > 0) {
    const failedNames = failedLists.map((f) => f.name).join(', ');
    return {
      matched: makeField(
        'failed',
        null,
        storeSourceUrl,
        checkedAt,
        `One or more required sanctions lists failed to load: ${failedNames}`
      ),
      matches: makeField(
        'failed',
        null,
        storeSourceUrl,
        checkedAt,
        `Cannot certify clean sanctions status while feeds are failed: ${failedNames}`
      ),
      listsConsulted: store.lists,
      criticalFailureReason: `Sanctions feed(s) failed or missing: ${failedNames}`,
    };
  }

  return {
    matched: makeField(
      'searched_not_found',
      false,
      storeSourceUrl,
      checkedAt,
      `Screened against ${store.entries.length} entries across ${store.lists.length} lists [${versionsSummary}].`
    ),
    matches: makeField('searched_not_found', [], storeSourceUrl, checkedAt),
    listsConsulted: store.lists,
    criticalFailureReason: null,
  };
}
