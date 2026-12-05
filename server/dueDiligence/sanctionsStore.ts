import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  SanctionsListId,
  SanctionsListMetadata,
  SanctionsMatchRecord,
} from '../../src/types/dueDiligenceVerification';
import {
  cachedHttpFetch,
  DEFAULT_DD_DATA_DIR,
  defaultExternalTransport,
  ExecutionContext,
  ExternalTransport,
} from './cacheAndTransport';

export interface SanctionsFeedConfig {
  listId: SanctionsListId;
  name: string;
  defaultUrl: string;
  envOverrideKey: string;
}

export const SANCTIONS_FEEDS: SanctionsFeedConfig[] = [
  {
    listId: 'ofac_sdn',
    name: 'US OFAC SDN List',
    defaultUrl: 'https://www.treasury.gov/ofac/downloads/sdn.csv',
    envOverrideKey: 'DD_SANCTIONS_OFAC_SDN_URL',
  },
  {
    listId: 'ofac_nonsdn',
    name: 'US OFAC Consolidated Non-SDN List',
    defaultUrl: 'https://www.treasury.gov/ofac/downloads/consolidated/cons_prim.csv',
    envOverrideKey: 'DD_SANCTIONS_OFAC_NONSDN_URL',
  },
  {
    listId: 'us_csl',
    name: 'US Consolidated Screening List (ITA)',
    defaultUrl:
      'https://data.trade.gov/downloadable_consolidated_screening_list/v1/consolidated.csv',
    envOverrideKey: 'DD_SANCTIONS_US_CSL_URL',
  },
  {
    listId: 'un',
    name: 'UN Security Council Consolidated Sanctions List',
    defaultUrl: 'https://scsanctions.un.org/resources/xml/en/consolidated.xml',
    envOverrideKey: 'DD_SANCTIONS_UN_URL',
  },
  {
    listId: 'eu',
    name: 'EU Financial Sanctions List (FSF)',
    defaultUrl:
      'https://webgate.ec.europa.eu/fsd/fsf/public/files/xmlFullSanctionsList_1_1/content?token=dG9rZW4tMjAxNw',
    envOverrideKey: 'DD_SANCTIONS_EU_URL',
  },
  {
    listId: 'uk_ofsi',
    name: 'UK OFSI Consolidated Sanctions List',
    defaultUrl:
      'https://ofsistorage.blob.core.windows.net/publishlive/2022format/ConList.csv',
    envOverrideKey: 'DD_SANCTIONS_UK_OFSI_URL',
  },
  {
    listId: 'us_uflpa',
    name: 'US DHS UFLPA Entity List',
    defaultUrl: 'https://www.dhs.gov/uflpa-entity-list',
    envOverrideKey: 'DD_SANCTIONS_US_UFLPA_URL',
  },
];

export interface StoredSanctionsEntry {
  sourceId: SanctionsListId;
  sourceName: string;
  entityName: string;
  aliases: string[];
  entityType: string;
  program: string;
  listVersion: string;
  listDate: string;
  sourceUrl: string;
}

export interface PersistedSanctionsStore {
  schemaVersion: 1;
  lastRefreshedAt: string;
  nextScheduledRefreshAt: string;
  lists: SanctionsListMetadata[];
  entries: StoredSanctionsEntry[];
}

export function getSanctionsStorePath(dataDir = DEFAULT_DD_DATA_DIR): string {
  return path.join(dataDir, 'sanctions', 'sanctions-store.json');
}

export function getFeedUrl(feed: SanctionsFeedConfig): string {
  const override = process.env[feed.envOverrideKey]?.trim();
  return override || feed.defaultUrl;
}

export function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') {
        i++;
      }
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) {
        rows.push(row);
      }
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  row.push(field.trim());
  if (row.some((c) => c.length > 0)) {
    rows.push(row);
  }
  return rows;
}

function decodeHtmlAndXmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanOfacValue(val: string | undefined): string {
  if (!val) return '';
  const cleaned = val.trim();
  return cleaned === '-0-' ? '' : cleaned;
}

function extractOfacAliases(remarks: string): string[] {
  const aliases: string[] = [];
  const akaMatches = remarks.matchAll(/(?:a\.k\.a\.|f\.k\.a\.)\s*'([^']+)'/gi);
  for (const m of akaMatches) {
    if (m[1]?.trim()) aliases.push(m[1].trim());
  }
  return aliases;
}

function parseOfacCsv(
  feed: SanctionsFeedConfig,
  body: string,
  listVersion: string,
  listDate: string,
  sourceUrl: string
): StoredSanctionsEntry[] {
  const rows = parseCsvRows(body);
  const entries: StoredSanctionsEntry[] = [];
  for (const cols of rows) {
    if (cols.length < 2) continue;
    const firstCol = cols[0].toLowerCase();
    if (firstCol === 'ent_num' || firstCol.includes('publish_date')) continue;
    const name = cleanOfacValue(cols[1]);
    if (!name) continue;
    const entityType = cleanOfacValue(cols[2]) || 'Entity';
    const program = cleanOfacValue(cols[3]) || feed.listId.toUpperCase();
    const remarks = cleanOfacValue(cols[11]);
    entries.push({
      sourceId: feed.listId,
      sourceName: feed.name,
      entityName: name,
      aliases: remarks ? extractOfacAliases(remarks) : [],
      entityType,
      program,
      listVersion,
      listDate,
      sourceUrl,
    });
  }
  return entries;
}

function parseUsCslCsv(
  feed: SanctionsFeedConfig,
  body: string,
  listVersion: string,
  listDate: string,
  sourceUrl: string
): StoredSanctionsEntry[] {
  const rows = parseCsvRows(body);
  if (rows.length === 0) return [];
  const header = rows[0].map((h) => h.toLowerCase());
  const nameIdx = header.indexOf('name');
  const altIdx = header.indexOf('alt_names');
  const typeIdx = header.indexOf('type');
  const progIdx = header.indexOf('programs');
  const srcIdx = header.indexOf('source');

  const startIdx = nameIdx >= 0 ? 1 : 0;
  const entries: StoredSanctionsEntry[] = [];
  for (let i = startIdx; i < rows.length; i++) {
    const cols = rows[i];
    const entityName = (nameIdx >= 0 ? cols[nameIdx] : cols[2])?.trim();
    if (!entityName) continue;
    const altRaw = (altIdx >= 0 ? cols[altIdx] : '') || '';
    const aliases = altRaw
      .split(/[;|]/)
      .map((s) => s.trim())
      .filter(Boolean);
    const entityType = (typeIdx >= 0 ? cols[typeIdx] : '')?.trim() || 'Entity';
    const program =
      (progIdx >= 0 ? cols[progIdx] : '')?.trim() ||
      (srcIdx >= 0 ? cols[srcIdx] : '')?.trim() ||
      'US CSL';
    entries.push({
      sourceId: feed.listId,
      sourceName: feed.name,
      entityName,
      aliases,
      entityType,
      program,
      listVersion,
      listDate,
      sourceUrl,
    });
  }
  return entries;
}

function extractXmlTag(block: string, tag: string): string {
  const match = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i'));
  return match ? decodeHtmlAndXmlEntities(match[1]) : '';
}

function extractAllXmlTags(block: string, tag: string): string[] {
  const matches = block.matchAll(
    new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'gi')
  );
  const out: string[] = [];
  for (const m of matches) {
    const val = decodeHtmlAndXmlEntities(m[1]);
    if (val) out.push(val);
  }
  return out;
}

function parseUnXml(
  feed: SanctionsFeedConfig,
  body: string,
  fallbackVersion: string,
  fallbackDate: string,
  sourceUrl: string
): { entries: StoredSanctionsEntry[]; listVersion: string; listDate: string } {
  const dateAttrMatch = body.match(/dateGenerated="([^"]+)"/i);
  const listDate = dateAttrMatch
    ? dateAttrMatch[1].slice(0, 10)
    : fallbackDate;
  const listVersion = dateAttrMatch
    ? `un-${dateAttrMatch[1]}`
    : fallbackVersion;

  const entries: StoredSanctionsEntry[] = [];
  const entityBlocks = body.matchAll(/<(INDIVIDUAL|ENTITY)>([\s\S]*?)<\/\1>/gi);

  for (const match of entityBlocks) {
    const entityType = match[1].toUpperCase() === 'INDIVIDUAL' ? 'Individual' : 'Entity';
    const block = match[2];
    const parts = [
      extractXmlTag(block, 'FIRST_NAME'),
      extractXmlTag(block, 'SECOND_NAME'),
      extractXmlTag(block, 'THIRD_NAME'),
      extractXmlTag(block, 'FOURTH_NAME'),
    ].filter(Boolean);
    const entityName = parts.join(' ').trim();
    if (!entityName) continue;

    const aliases = extractAllXmlTags(block, 'ALIAS_NAME');
    const program = extractXmlTag(block, 'UN_LIST_TYPE') || 'UN Sanctions';
    entries.push({
      sourceId: feed.listId,
      sourceName: feed.name,
      entityName,
      aliases,
      entityType,
      program,
      listVersion,
      listDate,
      sourceUrl,
    });
  }

  return { entries, listVersion, listDate };
}

function parseEuFeed(
  feed: SanctionsFeedConfig,
  body: string,
  fallbackVersion: string,
  fallbackDate: string,
  sourceUrl: string
): { entries: StoredSanctionsEntry[]; listVersion: string; listDate: string } {
  const trimmed = body.trim();
  if (trimmed.startsWith('<')) {
    const genMatch = body.match(/generationDate="([^"]+)"/i);
    const listDate = genMatch ? genMatch[1].slice(0, 10) : fallbackDate;
    const listVersion = genMatch ? `eu-${genMatch[1]}` : fallbackVersion;

    const entries: StoredSanctionsEntry[] = [];
    const blocks = body.matchAll(/<sanctionEntity\b([^>]*)>([\s\S]*?)<\/sanctionEntity>/gi);
    for (const m of blocks) {
      const block = m[2];
      const names: string[] = [];
      const aliasMatches = block.matchAll(/<nameAlias\b[^>]*wholeName="([^"]+)"/gi);
      for (const a of aliasMatches) {
        const clean = decodeHtmlAndXmlEntities(a[1]);
        if (clean) names.push(clean);
      }
      if (names.length === 0) continue;
      const programMatch = block.match(/programme="([^"]+)"/i);
      const typeMatch = block.match(/<subjectType\b[^>]*code="([^"]+)"/i);
      entries.push({
        sourceId: feed.listId,
        sourceName: feed.name,
        entityName: names[0],
        aliases: names.slice(1),
        entityType: typeMatch?.[1] || 'Entity',
        program: programMatch?.[1] || 'EU FSF',
        listVersion,
        listDate,
        sourceUrl,
      });
    }
    return { entries, listVersion, listDate };
  }

  // Fallback CSV format for EU FSF
  const rows = parseCsvRows(body);
  const entries: StoredSanctionsEntry[] = [];
  if (rows.length > 0) {
    const header = rows[0].map((h) => h.toLowerCase());
    const wholeIdx = header.indexOf('namealias_wholename');
    const progIdx = header.indexOf('programme');
    const startIdx = wholeIdx >= 0 ? 1 : 0;
    for (let i = startIdx; i < rows.length; i++) {
      const cols = rows[i];
      const name = (wholeIdx >= 0 ? cols[wholeIdx] : cols[0])?.trim();
      if (!name) continue;
      entries.push({
        sourceId: feed.listId,
        sourceName: feed.name,
        entityName: name,
        aliases: [],
        entityType: 'Entity',
        program: (progIdx >= 0 ? cols[progIdx] : '')?.trim() || 'EU FSF',
        listVersion: fallbackVersion,
        listDate: fallbackDate,
        sourceUrl,
      });
    }
  }
  return { entries, listVersion: fallbackVersion, listDate: fallbackDate };
}

function parseUkOfsiCsv(
  feed: SanctionsFeedConfig,
  body: string,
  fallbackVersion: string,
  fallbackDate: string,
  sourceUrl: string
): { entries: StoredSanctionsEntry[]; listVersion: string; listDate: string } {
  const rows = parseCsvRows(body);
  if (rows.length === 0) {
    return { entries: [], listVersion: fallbackVersion, listDate: fallbackDate };
  }

  let listDate = fallbackDate;
  let listVersion = fallbackVersion;
  let headerRowIdx = 0;

  if (rows[0][0]?.toLowerCase().includes('last updated')) {
    const updatedCell = rows[0][1] || rows[0][0];
    if (updatedCell) {
      listVersion = `uk-ofsi-${updatedCell.replace(/\s+/g, '_')}`;
    }
    headerRowIdx = 1;
  }

  const header = (rows[headerRowIdx] || []).map((h) => h.toLowerCase());
  const n6 = header.indexOf('name 6');
  const n1 = header.indexOf('name 1');
  const n2 = header.indexOf('name 2');
  const n3 = header.indexOf('name 3');
  const regimeIdx = header.indexOf('regime');
  const typeIdx = header.indexOf('group type');
  const startIdx = n6 >= 0 || n1 >= 0 ? headerRowIdx + 1 : headerRowIdx;

  const entries: StoredSanctionsEntry[] = [];
  for (let i = startIdx; i < rows.length; i++) {
    const cols = rows[i];
    const parts = [
      n6 >= 0 ? cols[n6] : cols[0],
      n1 >= 0 ? cols[n1] : cols[1],
      n2 >= 0 ? cols[n2] : '',
      n3 >= 0 ? cols[n3] : '',
    ]
      .map((s) => (s || '').trim())
      .filter(Boolean);
    const entityName = parts.join(' ').trim();
    if (!entityName) continue;
    entries.push({
      sourceId: feed.listId,
      sourceName: feed.name,
      entityName,
      aliases: [],
      entityType: (typeIdx >= 0 ? cols[typeIdx] : '')?.trim() || 'Entity',
      program: (regimeIdx >= 0 ? cols[regimeIdx] : '')?.trim() || 'UK OFSI',
      listVersion,
      listDate,
      sourceUrl,
    });
  }
  return { entries, listVersion, listDate };
}

function parseUflpaHtmlOrCsv(
  feed: SanctionsFeedConfig,
  body: string,
  listVersion: string,
  listDate: string,
  sourceUrl: string
): StoredSanctionsEntry[] {
  const trimmed = body.trim();
  const entries: StoredSanctionsEntry[] = [];

  if (trimmed.includes('<tr')) {
    const trMatches = body.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi);
    for (const tr of trMatches) {
      const cells = Array.from(tr[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)).map(
        (m) => decodeHtmlAndXmlEntities(m[1].replace(/<[^>]+>/g, ' '))
      );
      if (cells.length === 0) continue;
      const entityName = cells[0];
      if (!entityName || /^entity\s*name$/i.test(entityName)) continue;
      const aliases: string[] = [];
      if (cells[1] && cells[1].toLowerCase() !== 'none') {
        aliases.push(
          ...cells[1]
            .split(/[;\n]/)
            .map((s) => s.trim())
            .filter(Boolean)
        );
      }
      entries.push({
        sourceId: feed.listId,
        sourceName: feed.name,
        entityName,
        aliases,
        entityType: 'Entity',
        program: 'US UFLPA Entity List',
        listVersion,
        listDate,
        sourceUrl,
      });
    }
    return entries;
  }

  // Fallback CSV format
  const rows = parseCsvRows(body);
  for (let i = 0; i < rows.length; i++) {
    const cols = rows[i];
    if (i === 0 && cols[0]?.toLowerCase().includes('entity')) continue;
    const entityName = cols[0]?.trim();
    if (!entityName) continue;
    entries.push({
      sourceId: feed.listId,
      sourceName: feed.name,
      entityName,
      aliases: cols[1]
        ? cols[1]
            .split(/[;|]/)
            .map((s) => s.trim())
            .filter(Boolean)
        : [],
      entityType: 'Entity',
      program: 'US UFLPA Entity List',
      listVersion,
      listDate,
      sourceUrl,
    });
  }
  return entries;
}

export function parseSanctionsFeedBody(
  feed: SanctionsFeedConfig,
  body: string,
  headers: Record<string, string>,
  sourceUrl: string,
  downloadedAt: string
): { entries: StoredSanctionsEntry[]; listVersion: string; listDate: string } {
  const hashDigest = crypto.createHash('sha256').update(body).digest('hex').slice(0, 10);
  const lastModHeader = headers['last-modified'];
  const parsedHeaderDate = lastModHeader ? new Date(lastModHeader) : null;
  const fallbackDate =
    parsedHeaderDate && !Number.isNaN(parsedHeaderDate.getTime())
      ? parsedHeaderDate.toISOString().slice(0, 10)
      : downloadedAt.slice(0, 10);
  const etag = headers.etag?.replace(/"/g, '').trim();
  const fallbackVersion = etag ? `${etag}-${hashDigest}` : `sha256-${hashDigest}`;

  switch (feed.listId) {
    case 'ofac_sdn':
    case 'ofac_nonsdn':
      return {
        entries: parseOfacCsv(feed, body, fallbackVersion, fallbackDate, sourceUrl),
        listVersion: fallbackVersion,
        listDate: fallbackDate,
      };
    case 'us_csl':
      return {
        entries: parseUsCslCsv(feed, body, fallbackVersion, fallbackDate, sourceUrl),
        listVersion: fallbackVersion,
        listDate: fallbackDate,
      };
    case 'un':
      return parseUnXml(feed, body, fallbackVersion, fallbackDate, sourceUrl);
    case 'eu':
      return parseEuFeed(feed, body, fallbackVersion, fallbackDate, sourceUrl);
    case 'uk_ofsi':
      return parseUkOfsiCsv(feed, body, fallbackVersion, fallbackDate, sourceUrl);
    case 'us_uflpa':
      return {
        entries: parseUflpaHtmlOrCsv(feed, body, fallbackVersion, fallbackDate, sourceUrl),
        listVersion: fallbackVersion,
        listDate: fallbackDate,
      };
  }
}

export async function loadSanctionsStore(
  dataDir = DEFAULT_DD_DATA_DIR
): Promise<PersistedSanctionsStore | null> {
  try {
    const raw = await fs.readFile(getSanctionsStorePath(dataDir), 'utf8');
    const parsed = JSON.parse(raw) as PersistedSanctionsStore;
    if (
      !parsed ||
      !Array.isArray(parsed.lists) ||
      !Array.isArray(parsed.entries)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function saveSanctionsStore(
  store: PersistedSanctionsStore,
  dataDir = DEFAULT_DD_DATA_DIR
): Promise<void> {
  const target = getSanctionsStorePath(dataDir);
  await fs.mkdir(path.dirname(target), { recursive: true });
  const tmp = `${target}.${crypto.randomUUID()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(store), 'utf8');
  await fs.rename(tmp, target);
}

export async function downloadAndPersistAllSanctions(options?: {
  dataDir?: string;
  transport?: ExternalTransport;
  perCallTimeoutMs?: number;
  now?: () => Date;
}): Promise<PersistedSanctionsStore> {
  const dataDir = options?.dataDir ?? DEFAULT_DD_DATA_DIR;
  const cacheDir = path.join(dataDir, 'cache');
  const nowFn = options?.now ?? (() => new Date());
  const downloadedAt = nowFn().toISOString();

  const ctx: ExecutionContext = {
    dataDir,
    cacheDir,
    perCallTimeoutMs: options?.perCallTimeoutMs ?? 30000,
    retryDelayMs: 250,
    bypassCache: true, // Seeding / daily refresh always fetches fresh authoritative lists and writes them to 30-day cache + storage
    transport: options?.transport ?? defaultExternalTransport,
    auditLog: [],
    now: nowFn,
  };

  const results = await Promise.allSettled(
    SANCTIONS_FEEDS.map(async (feed) => {
      const sourceUrl = getFeedUrl(feed);
      try {
        const res = await cachedHttpFetch(ctx, 'sanctions', feed.name, sourceUrl, {
          validateTargetSafety: true,
          timeoutMs: ctx.perCallTimeoutMs,
        });
        const parsed = parseSanctionsFeedBody(
          feed,
          res.body,
          res.headers,
          sourceUrl,
          downloadedAt
        );
        const meta: SanctionsListMetadata = {
          listId: feed.listId,
          name: feed.name,
          sourceUrl,
          status: 'loaded',
          recordCount: parsed.entries.length,
          listVersion: parsed.listVersion,
          listDate: parsed.listDate,
          downloadedAt,
        };
        return { meta, entries: parsed.entries };
      } catch (err) {
        const meta: SanctionsListMetadata = {
          listId: feed.listId,
          name: feed.name,
          sourceUrl,
          status: 'failed',
          recordCount: 0,
          listVersion: 'unavailable',
          listDate: downloadedAt.slice(0, 10),
          downloadedAt: null,
          error: err instanceof Error ? err.message : 'Download failed',
        };
        return { meta, entries: [] as StoredSanctionsEntry[] };
      }
    })
  );

  const lists: SanctionsListMetadata[] = [];
  const entries: StoredSanctionsEntry[] = [];

  results.forEach((res, idx) => {
    if (res.status === 'fulfilled') {
      lists.push(res.value.meta);
      entries.push(...res.value.entries);
    } else {
      const feed = SANCTIONS_FEEDS[idx];
      lists.push({
        listId: feed.listId,
        name: feed.name,
        sourceUrl: getFeedUrl(feed),
        status: 'failed',
        recordCount: 0,
        listVersion: 'unavailable',
        listDate: downloadedAt.slice(0, 10),
        downloadedAt: null,
        error:
          res.reason instanceof Error ? res.reason.message : 'Unexpected failure',
      });
    }
  });

  const nextScheduledRefreshAt = new Date(
    nowFn().getTime() + 24 * 60 * 60 * 1000
  ).toISOString();

  const store: PersistedSanctionsStore = {
    schemaVersion: 1,
    lastRefreshedAt: downloadedAt,
    nextScheduledRefreshAt,
    lists,
    entries,
  };

  await saveSanctionsStore(store, dataDir);
  return store;
}

const LEGAL_SUFFIX_TOKENS = new Set([
  'ltd',
  'limited',
  'llc',
  'llp',
  'inc',
  'incorporated',
  'corp',
  'corporation',
  'co',
  'company',
  'gmbh',
  'ag',
  'bv',
  'nv',
  'sa',
  'sas',
  'sarl',
  'srl',
  'spa',
  'plc',
  'pty',
  'pte',
  'fzco',
  'fze',
  'wll',
  'jsc',
  'pjsc',
  'bhd',
  'sdn',
  'the',
]);

function cleanExactComparable(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function normalizeSanctionsName(value: string): string {
  const ascii = value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const tokens = ascii.split(' ').filter(Boolean);
  const filtered = tokens.filter((t) => !LEGAL_SUFFIX_TOKENS.has(t));
  // Preserve tokens if removing legal words would leave empty string
  const effective = filtered.length > 0 ? filtered : tokens;
  return effective.join(' ');
}

export function isShortEntityName(value: string): boolean {
  const punctuationStripped = value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const compactLen = punctuationStripped.replace(/\s+/g, '').length;
  const tokens = punctuationStripped.split(' ').filter(Boolean);
  const norm = normalizeSanctionsName(value);
  const normCompactLen = norm.replace(/\s+/g, '').length;
  const normTokens = norm.split(' ').filter(Boolean);

  if (compactLen <= 5 || normCompactLen <= 5) return true;
  if (tokens.length === 1 && compactLen <= 6) return true;
  if (normTokens.length === 1 && normCompactLen <= 6) return true;
  return false;
}

export function computeTokenSimilarity(aNormalized: string, bNormalized: string): number {
  const tokensA = new Set(aNormalized.split(' ').filter(Boolean));
  const tokensB = new Set(bNormalized.split(' ').filter(Boolean));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;

  let intersection = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) intersection++;
  }
  const union = tokensA.size + tokensB.size - intersection;
  if (union === 0) return 0;
  return Number((intersection / union).toFixed(4));
}

export function evaluateNameMatch(
  queryRaw: string,
  candidateRaw: string
): {
  matched: boolean;
  matchType?: 'exact' | 'normalized' | 'token_similarity';
  similarityScore?: number;
} {
  const qExact = cleanExactComparable(queryRaw);
  const cExact = cleanExactComparable(candidateRaw);
  if (!qExact || !cExact) return { matched: false };

  // 1. Exact match (applies to ALL names including short names)
  if (qExact === cExact) {
    return { matched: true, matchType: 'exact', similarityScore: 1 };
  }

  // Short names match EXACTLY only (no normalized stripping or token similarity)
  if (isShortEntityName(queryRaw) || isShortEntityName(candidateRaw)) {
    return { matched: false };
  }

  // 2. Normalized match
  const qNorm = normalizeSanctionsName(queryRaw);
  const cNorm = normalizeSanctionsName(candidateRaw);
  if (!qNorm || !cNorm) return { matched: false };

  if (qNorm === cNorm) {
    return { matched: true, matchType: 'normalized', similarityScore: 1 };
  }

  // 3. Token similarity >= 0.8
  const sim = computeTokenSimilarity(qNorm, cNorm);
  if (sim >= 0.8) {
    return { matched: true, matchType: 'token_similarity', similarityScore: sim };
  }

  return { matched: false };
}

export function matchQueriesAgainstSanctionsStore(
  queries: string[],
  store: PersistedSanctionsStore
): SanctionsMatchRecord[] {
  const cleanQueries = Array.from(
    new Set(queries.map((q) => q.trim()).filter(Boolean))
  );
  if (cleanQueries.length === 0) return [];

  const matches: SanctionsMatchRecord[] = [];
  const seenKeys = new Set<string>();

  for (const entry of store.entries) {
    const candidateStrings = [entry.entityName, ...entry.aliases];
    let bestMatch: {
      query: string;
      matchType: 'exact' | 'normalized' | 'token_similarity';
      similarityScore: number;
    } | null = null;

    for (const q of cleanQueries) {
      for (const candidate of candidateStrings) {
        const res = evaluateNameMatch(q, candidate);
        if (!res.matched || !res.matchType || res.similarityScore === undefined) {
          continue;
        }
        const rank =
          res.matchType === 'exact'
            ? 3
            : res.matchType === 'normalized'
              ? 2
              : 1;
        const bestRank = !bestMatch
          ? 0
          : bestMatch.matchType === 'exact'
            ? 3
            : bestMatch.matchType === 'normalized'
              ? 2
              : 1;
        if (
          !bestMatch ||
          rank > bestRank ||
          (rank === bestRank && res.similarityScore > bestMatch.similarityScore)
        ) {
          bestMatch = {
            query: q,
            matchType: res.matchType,
            similarityScore: res.similarityScore,
          };
        }
      }
    }

    if (bestMatch) {
      const dedupeKey = `${entry.sourceId}|${entry.entityName.toLowerCase()}`;
      if (!seenKeys.has(dedupeKey)) {
        seenKeys.add(dedupeKey);
        matches.push({
          sourceId: entry.sourceId,
          sourceName: entry.sourceName,
          entityName: entry.entityName,
          matchedQuery: bestMatch.query,
          entityType: entry.entityType,
          program: entry.program,
          matchType: bestMatch.matchType,
          similarityScore: bestMatch.similarityScore,
          listVersion: entry.listVersion,
          listDate: entry.listDate,
          sourceUrl: entry.sourceUrl,
        });
      }
    }
  }

  return matches;
}
