import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import {
  DueDiligenceAuditEntry,
  DueDiligenceField,
  FieldVerificationStatus,
  MxRecordInfo,
} from '../../src/types/dueDiligenceVerification';

export const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
export const DEFAULT_DD_DATA_DIR = path.resolve(
  process.cwd(),
  '.data',
  'due-diligence'
);

export interface RawHttpResponse {
  ok: boolean;
  status: number;
  url: string;
  headers: Record<string, string>;
  body: string;
}

export interface RawCacheRecord<T = unknown> {
  cacheKey: string;
  url: string;
  fetchedAt: string;
  expiresAt: string;
  ttlDays: 30;
  payload: T;
}

export interface ExternalTransport {
  httpRequest: (
    url: string,
    init: {
      method?: 'GET' | 'POST';
      headers?: Record<string, string>;
      body?: string;
      signal: AbortSignal;
    }
  ) => Promise<RawHttpResponse>;
  whoisTcpQuery: (
    host: string,
    query: string,
    timeoutMs: number
  ) => Promise<string>;
  resolveMx: (domain: string) => Promise<MxRecordInfo[]>;
  lookupPublicIps: (hostname: string) => Promise<string[]>;
}

export interface ExecutionContext {
  dataDir: string;
  cacheDir: string;
  perCallTimeoutMs: number;
  retryDelayMs: number;
  bypassCache: boolean;
  transport: ExternalTransport;
  auditLog: DueDiligenceAuditEntry[];
  now: () => Date;
}

export function makeField<T>(
  status: FieldVerificationStatus,
  value: NoInfer<T> | null,
  source_url: string,
  checked_at: string,
  notes?: string
): DueDiligenceField<T> {
  const safeSource = source_url.trim() || 'internal:unspecified-source';
  return {
    status,
    value,
    source_url: safeSource,
    checked_at,
    ...(notes ? { notes } : {}),
  };
}

export function isPrivateOrRestrictedIp(ip: string): boolean {
  const clean = ip.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!clean) return true;
  if (clean.startsWith('::ffff:')) {
    return isPrivateOrRestrictedIp(clean.slice(7));
  }
  const version = net.isIP(clean);
  if (version === 4) {
    const parts = clean.split('.').map((n) => Number(n));
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT / Alibaba metadata
    if (a === 169 && b === 254) return true; // link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a >= 224) return true; // multicast / reserved
    return false;
  }
  if (version === 6) {
    if (
      clean === '::' ||
      clean === '::1' ||
      clean.startsWith('fe80:') ||
      clean.startsWith('fc') ||
      clean.startsWith('fd')
    ) {
      return true;
    }
    return false;
  }
  return true;
}

export function normalizeDomainInput(raw: string | undefined | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  let cleaned = raw.trim().toLowerCase();
  if (!cleaned) return null;

  if (cleaned.includes('://')) {
    try {
      const parsed = new URL(cleaned);
      cleaned = parsed.hostname.toLowerCase();
    } catch {
      return null;
    }
  } else {
    cleaned = cleaned.split('/')[0].split('?')[0].split('#')[0].split(':')[0];
  }

  cleaned = cleaned.replace(/^\.+|\.+$/g, '');
  if (cleaned.startsWith('www.')) {
    cleaned = cleaned.slice(4);
  }
  if (!cleaned || cleaned.length > 253) return null;
  if (net.isIP(cleaned) !== 0) return null;
  // Valid DNS hostname with at least one dot
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(cleaned)) {
    return null;
  }
  if (
    cleaned === 'localhost' ||
    cleaned.endsWith('.localhost') ||
    cleaned.endsWith('.local') ||
    cleaned.endsWith('.internal')
  ) {
    return null;
  }
  return cleaned;
}

export function extractApexDomain(domain: string): string {
  const parts = domain.toLowerCase().split('.').filter(Boolean);
  if (parts.length <= 2) return domain.toLowerCase();
  const multiPartTlds = new Set([
    'co.uk',
    'org.uk',
    'com.au',
    'co.jp',
    'com.eg',
    'com.sa',
    'com.tr',
    'co.za',
    'com.br',
    'co.in',
  ]);
  const lastTwo = parts.slice(-2).join('.');
  if (multiPartTlds.has(lastTwo) && parts.length >= 3) {
    return parts.slice(-3).join('.');
  }
  return parts.slice(-2).join('.');
}

export async function assertSafeOutboundUrl(
  rawUrl: string,
  transport: ExternalTransport
): Promise<URL> {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Blocked non-HTTP protocol: ${parsed.protocol}`);
  }
  if (parsed.username || parsed.password) {
    throw new Error('URLs with embedded credentials are not allowed.');
  }
  const hostname = parsed.hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !hostname ||
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.internal') ||
    hostname.endsWith('.local') ||
    hostname === 'metadata.google.internal'
  ) {
    throw new Error(`Blocked restricted host: ${hostname}`);
  }
  if (net.isIP(hostname) !== 0) {
    if (isPrivateOrRestrictedIp(hostname)) {
      throw new Error(`Blocked restricted IP host: ${hostname}`);
    }
    return parsed;
  }

  const ips = await transport.lookupPublicIps(hostname);
  if (ips.length === 0) {
    throw new Error(`Host did not resolve to any IP address: ${hostname}`);
  }
  for (const ip of ips) {
    if (isPrivateOrRestrictedIp(ip)) {
      throw new Error(`Blocked private/restricted resolved IP (${ip}) for host ${hostname}`);
    }
  }
  return parsed;
}

export const defaultExternalTransport: ExternalTransport = {
  async httpRequest(url, init) {
    const res = await fetch(url, {
      method: init.method ?? 'GET',
      headers: {
        'User-Agent': 'SmartAITrader-DueDiligence/1.0 (+verification)',
        Accept: 'application/json, text/html, application/xml, text/csv, */*',
        ...(init.headers ?? {}),
      },
      body: init.body,
      redirect: 'follow',
      signal: init.signal,
    });
    const headers: Record<string, string> = {};
    res.headers.forEach((value, key) => {
      headers[key.toLowerCase()] = value;
    });
    const body = await res.text();
    return {
      ok: res.ok,
      status: res.status,
      url: res.url || url,
      headers,
      body,
    };
  },

  async whoisTcpQuery(host, query, timeoutMs) {
    if (isPrivateOrRestrictedIp(host) && net.isIP(host) !== 0) {
      throw new Error(`Blocked restricted WHOIS host: ${host}`);
    }
    return new Promise<string>((resolve, reject) => {
      const socket = new net.Socket();
      let settled = false;
      let output = '';
      const maxBytes = 1024 * 1024;

      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          socket.destroy();
          reject(new Error(`WHOIS socket timed out after ${timeoutMs}ms (${host})`));
        }
      }, timeoutMs);

      const finish = (err?: Error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        socket.destroy();
        if (err) reject(err);
        else resolve(output);
      };

      socket.connect(43, host, () => {
        socket.write(`${query}\r\n`);
      });

      socket.on('data', (chunk) => {
        output += chunk.toString('utf8');
        if (Buffer.byteLength(output, 'utf8') > maxBytes) {
          finish(new Error('WHOIS response exceeded 1MB safety limit.'));
        }
      });

      socket.on('error', (err) => finish(err));
      socket.on('end', () => finish());
      socket.on('close', (hadError) => {
        if (!settled && !hadError) finish();
      });
    });
  },

  async resolveMx(domain) {
    const rows = await dns.resolveMx(domain);
    return rows
      .map((r) => ({ exchange: r.exchange, priority: r.priority }))
      .sort((a, b) => a.priority - b.priority);
  },

  async lookupPublicIps(hostname) {
    const records = await dns.lookup(hostname, { all: true });
    return records.map((r) => r.address);
  },
};

function cacheFilePath(cacheDir: string, cacheKey: string): string {
  const hash = crypto.createHash('sha256').update(cacheKey).digest('hex');
  return path.join(cacheDir, `${hash}.json`);
}

export async function readCachedRawResponse<T>(
  cacheDir: string,
  cacheKey: string,
  now: Date
): Promise<RawCacheRecord<T> | null> {
  const filePath = cacheFilePath(cacheDir, cacheKey);
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    const parsed = JSON.parse(raw) as RawCacheRecord<T>;
    if (!parsed || !parsed.expiresAt || !parsed.fetchedAt || !parsed.url) {
      return null;
    }
    if (now.getTime() >= Date.parse(parsed.expiresAt)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function writeCachedRawResponse<T>(
  cacheDir: string,
  cacheKey: string,
  url: string,
  payload: T,
  now: Date
): Promise<void> {
  await fs.mkdir(cacheDir, { recursive: true });
  const fetchedAt = now.toISOString();
  const expiresAt = new Date(now.getTime() + THIRTY_DAYS_MS).toISOString();
  const record: RawCacheRecord<T> = {
    cacheKey,
    url,
    fetchedAt,
    expiresAt,
    ttlDays: 30,
    payload,
  };
  const target = cacheFilePath(cacheDir, cacheKey);
  const tmp = `${target}.${crypto.randomUUID()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(record, null, 2), 'utf8');
  await fs.rename(tmp, target);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function runWithTimeout<T>(
  label: string,
  timeoutMs: number,
  fn: (signal: AbortSignal) => Promise<T>
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race<T>([
      fn(controller.signal),
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new Error(`${label} timed out after ${timeoutMs}ms`));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function sanitizeAuditUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    for (const key of ['api_token', 'api_key', 'apikey', 'access_token', 'secret']) {
      if (parsed.searchParams.has(key)) {
        parsed.searchParams.set(key, '[REDACTED]');
      }
    }
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

export async function cachedHttpFetch(
  ctx: ExecutionContext,
  check: DueDiligenceAuditEntry['check'],
  sourceName: string,
  url: string,
  options?: {
    method?: 'GET' | 'POST';
    headers?: Record<string, string>;
    body?: string;
    cacheKeyExtra?: string;
    auditUrl?: string;
    validateTargetSafety?: boolean;
    treat404AsValid?: boolean;
    timeoutMs?: number;
  }
): Promise<RawHttpResponse> {
  const method = options?.method ?? 'GET';
  const displayUrl = options?.auditUrl ?? sanitizeAuditUrl(url);
  const cacheKey = `${method}|${displayUrl}|${options?.body ?? ''}|${options?.cacheKeyExtra ?? ''}`;
  const start = Date.now();
  const ts = ctx.now().toISOString();

  if (!ctx.bypassCache) {
    const cached = await readCachedRawResponse<RawHttpResponse>(
      ctx.cacheDir,
      cacheKey,
      ctx.now()
    );
    if (cached) {
      ctx.auditLog.push({
        check,
        sourceName,
        url: cached.url,
        method,
        timestamp: ts,
        cacheHit: true,
        attemptCount: 0,
        outcome: cached.payload.status === 404 ? 'not_found' : 'ok',
        durationMs: Date.now() - start,
      });
      return cached.payload;
    }
  }

  if (options?.validateTargetSafety !== false) {
    try {
      await assertSafeOutboundUrl(url, ctx.transport);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Blocked outbound target';
      ctx.auditLog.push({
        check,
        sourceName,
        url: displayUrl,
        method,
        timestamp: ts,
        cacheHit: false,
        attemptCount: 0,
        outcome: 'blocked',
        durationMs: Date.now() - start,
        error: msg,
      });
      throw err;
    }
  }

  const maxAttempts = 2; // Initial call + 1 retry
  let lastError: Error | null = null;
  let attempts = 0;

  for (let i = 0; i < maxAttempts; i++) {
    attempts = i + 1;
    try {
      const callTimeout = options?.timeoutMs ?? ctx.perCallTimeoutMs;
      const response = await runWithTimeout(
        sourceName,
        callTimeout,
        (signal) =>
          ctx.transport.httpRequest(url, {
            method,
            headers: options?.headers,
            body: options?.body,
            signal,
          })
      );

      const isTransientStatus =
        response.status >= 500 || response.status === 429;
      if (isTransientStatus && i < maxAttempts - 1) {
        lastError = new Error(`HTTP ${response.status} from ${sourceName}`);
        await sleep(ctx.retryDelayMs);
        continue;
      }

      if (!response.ok && !(options?.treat404AsValid && response.status === 404)) {
        throw new Error(`HTTP ${response.status} from ${sourceName}`);
      }

      await writeCachedRawResponse(ctx.cacheDir, cacheKey, displayUrl, response, ctx.now());
      ctx.auditLog.push({
        check,
        sourceName,
        url: displayUrl,
        method,
        timestamp: ctx.now().toISOString(),
        cacheHit: false,
        attemptCount: attempts,
        outcome: response.status === 404 ? 'not_found' : 'ok',
        durationMs: Date.now() - start,
      });
      return response;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      if (i < maxAttempts - 1) {
        await sleep(ctx.retryDelayMs);
      }
    }
  }

  const errorMessage = lastError?.message ?? `Failed fetching ${sourceName}`;
  ctx.auditLog.push({
    check,
    sourceName,
    url: displayUrl,
    method,
    timestamp: ctx.now().toISOString(),
    cacheHit: false,
    attemptCount: attempts,
    outcome: /timed out/i.test(errorMessage) ? 'timeout' : 'failed',
    durationMs: Date.now() - start,
    error: errorMessage,
  });
  throw lastError ?? new Error(errorMessage);
}

export async function cachedWhoisQuery(
  ctx: ExecutionContext,
  host: string,
  domain: string
): Promise<string> {
  const sourceUrl = `whois://${host}/${domain}`;
  const cacheKey = `WHOIS_TCP|${sourceUrl}`;
  const start = Date.now();
  const ts = ctx.now().toISOString();

  if (!ctx.bypassCache) {
    const cached = await readCachedRawResponse<string>(
      ctx.cacheDir,
      cacheKey,
      ctx.now()
    );
    if (cached) {
      ctx.auditLog.push({
        check: 'domain',
        sourceName: `WHOIS (${host})`,
        url: cached.url,
        method: 'WHOIS_TCP',
        timestamp: ts,
        cacheHit: true,
        attemptCount: 0,
        outcome: 'ok',
        durationMs: Date.now() - start,
      });
      return cached.payload;
    }
  }

  let lastError: Error | null = null;
  let attempts = 0;

  for (let i = 0; i < 2; i++) {
    attempts = i + 1;
    try {
      const raw = await runWithTimeout(`WHOIS ${host}`, ctx.perCallTimeoutMs, () =>
        ctx.transport.whoisTcpQuery(host, domain, ctx.perCallTimeoutMs)
      );
      if (!raw || !raw.trim()) {
        throw new Error(`Empty WHOIS response from ${host}`);
      }
      await writeCachedRawResponse(ctx.cacheDir, cacheKey, sourceUrl, raw, ctx.now());
      ctx.auditLog.push({
        check: 'domain',
        sourceName: `WHOIS (${host})`,
        url: sourceUrl,
        method: 'WHOIS_TCP',
        timestamp: ctx.now().toISOString(),
        cacheHit: false,
        attemptCount: attempts,
        outcome: 'ok',
        durationMs: Date.now() - start,
      });
      return raw;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      if (i === 0) await sleep(ctx.retryDelayMs);
    }
  }

  const msg = lastError?.message ?? `WHOIS lookup failed on ${host}`;
  ctx.auditLog.push({
    check: 'domain',
    sourceName: `WHOIS (${host})`,
    url: sourceUrl,
    method: 'WHOIS_TCP',
    timestamp: ctx.now().toISOString(),
    cacheHit: false,
    attemptCount: attempts,
    outcome: /timed out/i.test(msg) ? 'timeout' : 'failed',
    durationMs: Date.now() - start,
    error: msg,
  });
  throw lastError ?? new Error(msg);
}

export async function cachedDnsMxLookup(
  ctx: ExecutionContext,
  domain: string
): Promise<MxRecordInfo[]> {
  const sourceUrl = `dns://mx/${domain}`;
  const cacheKey = `DNS_MX|${sourceUrl}`;
  const start = Date.now();
  const ts = ctx.now().toISOString();

  if (!ctx.bypassCache) {
    const cached = await readCachedRawResponse<MxRecordInfo[]>(
      ctx.cacheDir,
      cacheKey,
      ctx.now()
    );
    if (cached) {
      ctx.auditLog.push({
        check: 'email',
        sourceName: `DNS MX (${domain})`,
        url: cached.url,
        method: 'DNS_MX',
        timestamp: ts,
        cacheHit: true,
        attemptCount: 0,
        outcome: cached.payload.length > 0 ? 'ok' : 'not_found',
        durationMs: Date.now() - start,
      });
      return cached.payload;
    }
  }

  let lastError: Error | null = null;
  let attempts = 0;

  for (let i = 0; i < 2; i++) {
    attempts = i + 1;
    try {
      const records = await runWithTimeout(
        `DNS MX ${domain}`,
        ctx.perCallTimeoutMs,
        () => ctx.transport.resolveMx(domain)
      );
      await writeCachedRawResponse(ctx.cacheDir, cacheKey, sourceUrl, records, ctx.now());
      ctx.auditLog.push({
        check: 'email',
        sourceName: `DNS MX (${domain})`,
        url: sourceUrl,
        method: 'DNS_MX',
        timestamp: ctx.now().toISOString(),
        cacheHit: false,
        attemptCount: attempts,
        outcome: records.length > 0 ? 'ok' : 'not_found',
        durationMs: Date.now() - start,
      });
      return records;
    } catch (err) {
      const errObj = err as NodeJS.ErrnoException;
      // ENODATA / ENOTFOUND / NXDOMAIN cleanly indicate no MX records rather than network outage
      if (
        errObj.code === 'ENODATA' ||
        errObj.code === 'ENOTFOUND' ||
        errObj.code === 'ENONAME'
      ) {
        await writeCachedRawResponse(ctx.cacheDir, cacheKey, sourceUrl, [], ctx.now());
        ctx.auditLog.push({
          check: 'email',
          sourceName: `DNS MX (${domain})`,
          url: sourceUrl,
          method: 'DNS_MX',
          timestamp: ctx.now().toISOString(),
          cacheHit: false,
          attemptCount: attempts,
          outcome: 'not_found',
          durationMs: Date.now() - start,
        });
        return [];
      }
      lastError = err instanceof Error ? err : new Error(String(err));
      if (i === 0) await sleep(ctx.retryDelayMs);
    }
  }

  const msg = lastError?.message ?? `DNS MX failed for ${domain}`;
  ctx.auditLog.push({
    check: 'email',
    sourceName: `DNS MX (${domain})`,
    url: sourceUrl,
    method: 'DNS_MX',
    timestamp: ctx.now().toISOString(),
    cacheHit: false,
    attemptCount: attempts,
    outcome: /timed out/i.test(msg) ? 'timeout' : 'failed',
    durationMs: Date.now() - start,
    error: msg,
  });
  throw lastError ?? new Error(msg);
}
