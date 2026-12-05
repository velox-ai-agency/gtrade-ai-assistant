import {
  DueDiligenceReport,
  RiskNewsArticle,
} from '../../../src/types/dueDiligenceVerification';
import {
  cachedHttpFetch,
  ExecutionContext,
  makeField,
} from '../cacheAndTransport';

export type RiskNewsCheckResult = DueDiligenceReport['checks']['riskNews'];

interface GdeltApiArticle {
  url?: string;
  title?: string;
  seendate?: string;
  domain?: string;
}

interface GdeltApiResponse {
  articles?: GdeltApiArticle[];
}

function classifyArticleCategory(
  title: string
): RiskNewsArticle['category'] {
  const lower = title.toLowerCase();
  if (/sanction|ofac|blacklist|embargo|uflpa/.test(lower)) return 'sanctions';
  if (/bankrupt|insolven|liquidation|chapter\s*11/.test(lower)) return 'bankruptcy';
  if (/lawsuit|sued|litigation|court|indict|prosecut/.test(lower)) return 'lawsuits';
  return 'fraud';
}

export async function runRiskNewsCheck(
  ctx: ExecutionContext,
  input: {
    company: string | null;
    domain: string | null;
  }
): Promise<RiskNewsCheckResult> {
  const checkedAt = ctx.now().toISOString();
  const subject = input.company?.trim() || input.domain?.trim() || null;
  const baseUrl = 'https://api.gdeltproject.org/api/v2/doc/doc';

  if (!subject) {
    return {
      mentions: makeField(
        'not_searched',
        null,
        baseUrl,
        checkedAt,
        'No company name or domain provided for GDELT risk-news search.'
      ),
      summaryCounts: makeField('not_searched', null, baseUrl, checkedAt),
    };
  }

  const safeSubject = subject.replace(/"/g, '').trim();
  const gdeltQuery = `"${safeSubject}" (fraud OR lawsuit OR bankruptcy OR sanctions)`;
  const url = `${baseUrl}?query=${encodeURIComponent(
    gdeltQuery
  )}&mode=ArtList&format=json&timespan=24months&maxrecords=25`;

  try {
    const res = await cachedHttpFetch(ctx, 'risk_news', 'GDELT Doc 2.0 API', url);
    let parsed: GdeltApiResponse = {};
    const trimmed = res.body.trim();
    if (trimmed.startsWith('{')) {
      parsed = JSON.parse(trimmed) as GdeltApiResponse;
    }

    const rawArticles = Array.isArray(parsed.articles) ? parsed.articles : [];
    const mentions: RiskNewsArticle[] = rawArticles
      .filter((a) => a.title && a.url)
      .map((a) => ({
        title: String(a.title).trim(),
        url: String(a.url).trim(),
        seenDate: String(a.seendate || checkedAt).trim(),
        domain: String(a.domain || '').trim(),
        category: classifyArticleCategory(String(a.title)),
      }));

    const counts = {
      fraud: mentions.filter((m) => m.category === 'fraud').length,
      lawsuits: mentions.filter((m) => m.category === 'lawsuits').length,
      bankruptcy: mentions.filter((m) => m.category === 'bankruptcy').length,
      sanctions: mentions.filter((m) => m.category === 'sanctions').length,
      total: mentions.length,
    };

    return {
      mentions: makeField(
        mentions.length > 0 ? 'found_unverified' : 'searched_not_found',
        mentions,
        url,
        checkedAt,
        mentions.length > 0
          ? `Found ${mentions.length} adverse media article(s) in last 24 months (requires human review before treating allegations as confirmed facts).`
          : 'No GDELT fraud/lawsuit/bankruptcy/sanctions mentions found in the last 24 months.'
      ),
      summaryCounts: makeField(
        mentions.length > 0 ? 'found_unverified' : 'searched_not_found',
        counts,
        url,
        checkedAt
      ),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'GDELT API query failed';
    return {
      mentions: makeField('failed', null, url, checkedAt, msg),
      summaryCounts: makeField('failed', null, url, checkedAt, msg),
    };
  }
}
