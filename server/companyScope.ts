import { AsyncLocalStorage } from 'node:async_hooks';
import { NextFunction, Request, Response } from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';

export const DEFAULT_COMPANY_ID = 'cmp-delta-horizon';
const SAFE_COMPANY_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;

const DATA_ROOT = path.resolve(process.cwd(), '.data');
const COMPANIES_ROOT = path.resolve(DATA_ROOT, 'companies');

const companyContextStorage = new AsyncLocalStorage<{ companyId: string }>();

function createCompanyScopeError(message: string): Error & {
  statusCode: number;
  code: string;
} {
  const err = new Error(message) as Error & {
    statusCode: number;
    code: string;
  };
  err.statusCode = 400;
  err.code = 'INVALID_COMPANY_ID';
  return err;
}

export function normalizeAndValidateCompanyId(raw: unknown): string {
  if (raw === undefined || raw === null) {
    return DEFAULT_COMPANY_ID;
  }
  const str = String(raw).trim();
  if (!str) {
    return DEFAULT_COMPANY_ID;
  }
  if (!SAFE_COMPANY_ID_PATTERN.test(str) || str === '.' || str === '..') {
    throw createCompanyScopeError(
      'Invalid company identifier. Only alphanumeric characters, hyphens, and underscores are allowed.'
    );
  }
  return str;
}

export function extractCompanyIdFromRequest(req: Request): string {
  const headerVal = req.header('x-company-id');
  if (headerVal !== undefined && headerVal.trim() !== '') {
    return normalizeAndValidateCompanyId(headerVal);
  }
  const queryVal = req.query?.companyId;
  if (typeof queryVal === 'string' && queryVal.trim() !== '') {
    return normalizeAndValidateCompanyId(queryVal);
  }
  const bodyObj =
    req.body && typeof req.body === 'object' && !Array.isArray(req.body)
      ? (req.body as Record<string, unknown>)
      : null;
  if (
    bodyObj &&
    typeof bodyObj.companyId === 'string' &&
    bodyObj.companyId.trim() !== ''
  ) {
    return normalizeAndValidateCompanyId(bodyObj.companyId);
  }
  return DEFAULT_COMPANY_ID;
}

export function getActiveServerCompanyId(explicitCompanyId?: string): string {
  if (explicitCompanyId && explicitCompanyId.trim()) {
    return normalizeAndValidateCompanyId(explicitCompanyId);
  }
  const store = companyContextStorage.getStore();
  if (store?.companyId) {
    return normalizeAndValidateCompanyId(store.companyId);
  }
  return DEFAULT_COMPANY_ID;
}

export function runWithCompanyContext<T>(companyId: string, fn: () => T): T {
  const validated = normalizeAndValidateCompanyId(companyId);
  return companyContextStorage.run({ companyId: validated }, fn);
}

export function companyScopeMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  try {
    const companyId = extractCompanyIdFromRequest(req);
    res.locals.companyId = companyId;
    res.setHeader('X-Company-Id', companyId);
    runWithCompanyContext(companyId, () => {
      next();
    });
  } catch (err) {
    const errObj = err as Error & { statusCode?: number; code?: string };
    res.status(errObj.statusCode ?? 400).json({
      error: errObj.code ?? 'INVALID_COMPANY_ID',
      message: errObj.message || 'Invalid company scope.',
    });
  }
}

export function resolveCompanyDataDir(explicitCompanyId?: string): string {
  const companyId = getActiveServerCompanyId(explicitCompanyId);
  const resolved = path.resolve(COMPANIES_ROOT, companyId);
  if (!resolved.startsWith(COMPANIES_ROOT + path.sep)) {
    throw createCompanyScopeError('Company directory resolution outside data root.');
  }
  return resolved;
}

export function resolveCompanyStorePath(
  fileName: string,
  explicitCompanyId?: string
): string {
  const dir = resolveCompanyDataDir(explicitCompanyId);
  const target = path.resolve(dir, fileName);
  if (!target.startsWith(dir + path.sep)) {
    throw createCompanyScopeError('Store file resolution outside company directory.');
  }
  return target;
}

export function resolveLegacyStorePath(fileName: string): string {
  const target = path.resolve(DATA_ROOT, fileName);
  if (!target.startsWith(DATA_ROOT + path.sep)) {
    throw createCompanyScopeError('Legacy store resolution outside data root.');
  }
  return target;
}

/**
 * One-time safe migration: only the legacy default company ('cmp-delta-horizon')
 * inherits pre-existing root `.data/<fileName>` data when its isolated file
 * does not exist yet. Other companies always start with strictly isolated data.
 */
export async function readScopedStoreFile(
  fileName: string,
  explicitCompanyId?: string
): Promise<string> {
  const companyId = getActiveServerCompanyId(explicitCompanyId);
  const scopedPath = resolveCompanyStorePath(fileName, companyId);
  try {
    return await fs.readFile(scopedPath, 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw err;
    }
    if (companyId === DEFAULT_COMPANY_ID) {
      const legacyPath = resolveLegacyStorePath(fileName);
      try {
        const legacyContent = await fs.readFile(legacyPath, 'utf8');
        await fs.mkdir(path.dirname(scopedPath), { recursive: true });
        await fs.writeFile(scopedPath, legacyContent, 'utf8');
        return legacyContent;
      } catch (legacyErr) {
        if ((legacyErr as NodeJS.ErrnoException).code !== 'ENOENT') {
          throw legacyErr;
        }
      }
    }
    throw err;
  }
}

export async function writeScopedStoreFile(
  fileName: string,
  content: string,
  explicitCompanyId?: string
): Promise<void> {
  const cryptoMod = await import('node:crypto');
  const scopedPath = resolveCompanyStorePath(fileName, explicitCompanyId);
  await fs.mkdir(path.dirname(scopedPath), { recursive: true });
  const tempPath = `${scopedPath}.${cryptoMod.randomUUID()}.tmp`;
  await fs.writeFile(tempPath, content, 'utf8');
  await fs.rename(tempPath, scopedPath);
}

