import { DueDiligenceReport } from '../../../src/types/dueDiligenceVerification';
import {
  cachedHttpFetch,
  ExecutionContext,
  makeField,
} from '../cacheAndTransport';

export type WebCheckResult = DueDiligenceReport['checks']['web'] & {
  detectedEuVatCandidate: string | null;
};

function stripHtmlToText(html: string): string {
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function detectTechStack(headers: Record<string, string>, html: string): string[] {
  const stack = new Set<string>();
  const serverHeader = headers['server']?.toLowerCase() ?? '';
  const poweredBy = headers['x-powered-by']?.toLowerCase() ?? '';
  const lowerHtml = html.toLowerCase();

  if (serverHeader.includes('cloudflare') || headers['cf-ray']) stack.add('Cloudflare');
  if (serverHeader.includes('nginx')) stack.add('Nginx');
  if (serverHeader.includes('apache')) stack.add('Apache HTTP Server');
  if (serverHeader.includes('vercel') || headers['x-vercel-id']) stack.add('Vercel');
  if (serverHeader.includes('netlify') || headers['x-nf-request-id']) stack.add('Netlify');
  if (poweredBy.includes('express')) stack.add('Express');
  if (poweredBy.includes('next.js') || lowerHtml.includes('/_next/static/')) stack.add('Next.js');
  if (poweredBy.includes('php')) stack.add('PHP');
  if (poweredBy.includes('asp.net')) stack.add('ASP.NET');

  if (lowerHtml.includes('wp-content/') || /<meta[^>]*name=["']generator["'][^>]*wordpress/i.test(html)) {
    stack.add('WordPress');
  }
  if (lowerHtml.includes('cdn.shopify.com') || lowerHtml.includes('shopify.theme')) {
    stack.add('Shopify');
  }
  if (lowerHtml.includes('wixstatic.com') || /wix\.com/i.test(headers['x-wix-request-id'] || '')) {
    stack.add('Wix');
  }
  if (lowerHtml.includes('website-files.com') || /webflow/i.test(html)) {
    stack.add('Webflow');
  }
  if (lowerHtml.includes('data-reactroot') || lowerHtml.includes('__next_data__')) {
    stack.add('React');
  }
  if (lowerHtml.includes('bootstrap')) {
    stack.add('Bootstrap');
  }
  if (lowerHtml.includes('googletagmanager.com') || lowerHtml.includes('gtag(')) {
    stack.add('Google Analytics / GTM');
  }

  return Array.from(stack);
}

function detectContactLinks(html: string, baseUrl: string): string[] {
  const links = new Set<string>();
  const anchorMatches = html.matchAll(
    /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi
  );
  for (const m of anchorMatches) {
    const href = (m[1] || '').trim();
    const label = stripHtmlToText(m[2] || '').toLowerCase();
    const lowerHref = href.toLowerCase();

    const looksLikeContact =
      lowerHref.startsWith('mailto:') ||
      lowerHref.startsWith('tel:') ||
      /\/(contact|contact-us|contactus|kontakt|contacto|contact-nous|about\/contact|reach-us|get-in-touch)/i.test(
        lowerHref
      ) ||
      /(contact\s*us|get\s*in\s*touch|اتصل\s*بنا|تواصل\s*معنا|^contact$)/i.test(label);

    if (looksLikeContact) {
      if (lowerHref.startsWith('mailto:') || lowerHref.startsWith('tel:')) {
        links.add(href);
      } else {
        try {
          links.add(new URL(href, baseUrl).toString());
        } catch {
          links.add(href);
        }
      }
    }
  }
  return Array.from(links);
}

function extractEuVatCandidate(text: string): string | null {
  const patterns = [
    /\bNL\s?\d{9}B\d{2}\b/i,
    /\bDE\s?\d{9}\b/i,
    /\bFR\s?[A-Z0-9]{2}\s?\d{9}\b/i,
    /\bIT\s?\d{11}\b/i,
    /\bES\s?[A-Z0-9]\d{7}[A-Z0-9]\b/i,
    /\bBE\s?0?\d{9}\b/i,
    /\bPL\s?\d{10}\b/i,
    /\bGR\s?\d{9}\b/i,
  ];
  for (const pat of patterns) {
    const m = text.match(pat);
    if (m) return m[0].replace(/\s+/g, '').toUpperCase();
  }
  return null;
}

export async function runWebCheck(
  ctx: ExecutionContext,
  input: {
    resolvedDomain: string | null;
    claimedProducts: string[];
  }
): Promise<WebCheckResult> {
  const checkedAt = ctx.now().toISOString();
  if (!input.resolvedDomain) {
    const src = 'internal:no-domain-provided';
    return {
      resolves: makeField('not_searched', null, src, checkedAt, 'No site domain supplied.'),
      validHttps: makeField('not_searched', null, src, checkedAt),
      mentionsClaimedProducts: makeField('not_searched', null, src, checkedAt),
      hasContactPage: makeField('not_searched', null, src, checkedAt),
      techStack: makeField('not_searched', null, src, checkedAt),
      detectedEuVatCandidate: null,
    };
  }

  const httpsUrl = `https://${input.resolvedDomain}/`;
  const httpUrl = `http://${input.resolvedDomain}/`;
  let activeUrl = httpsUrl;
  let validHttps = false;
  let resolves = false;
  let html = '';
  let headers: Record<string, string> = {};
  let httpsError: string | null = null;

  try {
    const httpsRes = await cachedHttpFetch(
      ctx,
      'web',
      `Website HTTPS (${input.resolvedDomain})`,
      httpsUrl,
      { treat404AsValid: false }
    );
    resolves = true;
    validHttps = true;
    activeUrl = httpsRes.url || httpsUrl;
    html = httpsRes.body;
    headers = httpsRes.headers;
  } catch (err) {
    httpsError = err instanceof Error ? err.message : 'HTTPS connection failed';
    // Distinguish DNS/network failure from invalid HTTPS by checking HTTP if not SSRF-blocked
    if (!/blocked/i.test(httpsError)) {
      try {
        const httpRes = await cachedHttpFetch(
          ctx,
          'web',
          `Website HTTP fallback (${input.resolvedDomain})`,
          httpUrl
        );
        resolves = true;
        validHttps = false;
        activeUrl = httpRes.url || httpUrl;
        html = httpRes.body;
        headers = httpRes.headers;
      } catch {
        resolves = false;
        validHttps = false;
      }
    }
  }

  if (!resolves) {
    return {
      resolves: makeField(
        'failed',
        false,
        httpsUrl,
        checkedAt,
        httpsError || `Website did not resolve for ${input.resolvedDomain}.`
      ),
      validHttps: makeField('failed', false, httpsUrl, checkedAt, httpsError || undefined),
      mentionsClaimedProducts: makeField('not_searched', null, httpsUrl, checkedAt, 'Website unreachable.'),
      hasContactPage: makeField('not_searched', null, httpsUrl, checkedAt, 'Website unreachable.'),
      techStack: makeField('not_searched', null, httpsUrl, checkedAt, 'Website unreachable.'),
      detectedEuVatCandidate: null,
    };
  }

  const visibleText = stripHtmlToText(html);
  const lowerText = visibleText.toLowerCase();
  const techStack = detectTechStack(headers, html);
  const contactUrls = detectContactLinks(html, activeUrl);

  // Claimed product mention check
  let productField: WebCheckResult['mentionsClaimedProducts'];
  if (input.claimedProducts.length === 0) {
    productField = makeField(
      'not_searched',
      null,
      activeUrl,
      checkedAt,
      'No claimedProducts array supplied in request.'
    );
  } else {
    const matchedProducts: string[] = [];
    const unmatchedProducts: string[] = [];
    for (const p of input.claimedProducts) {
      const clean = p.trim();
      if (!clean) continue;
      if (lowerText.includes(clean.toLowerCase())) {
        matchedProducts.push(clean);
      } else {
        unmatchedProducts.push(clean);
      }
    }
    productField = makeField(
      matchedProducts.length > 0 ? 'verified' : 'searched_not_found',
      {
        matchedProducts,
        unmatchedProducts,
        snippet: visibleText.slice(0, 240) || null,
      },
      activeUrl,
      checkedAt
    );
  }

  return {
    resolves: makeField('verified', true, activeUrl, checkedAt),
    validHttps: makeField(
      validHttps ? 'verified' : 'found_unverified',
      validHttps,
      activeUrl,
      checkedAt,
      validHttps ? undefined : httpsError || 'Site responded over HTTP only; HTTPS unavailable.'
    ),
    mentionsClaimedProducts: productField,
    hasContactPage: makeField(
      contactUrls.length > 0 ? 'verified' : 'searched_not_found',
      {
        found: contactUrls.length > 0,
        contactUrls,
      },
      activeUrl,
      checkedAt
    ),
    techStack: makeField(
      techStack.length > 0 ? 'verified' : 'searched_not_found',
      techStack,
      activeUrl,
      checkedAt
    ),
    detectedEuVatCandidate: extractEuVatCandidate(visibleText),
  };
}
