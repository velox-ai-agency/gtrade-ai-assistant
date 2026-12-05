import { DEFAULT_COMPANY_ID } from '../types/domain';

let currentCompanyId = DEFAULT_COMPANY_ID;
let currentBranchId: string | null = null;

export function setActiveCompanyContext(
  companyId: string,
  branchId?: string | null
): void {
  const cleaned = companyId.trim();
  if (cleaned) {
    currentCompanyId = cleaned;
  }
  currentBranchId = branchId ?? null;
}

export function getActiveCompanyId(): string {
  return currentCompanyId || DEFAULT_COMPANY_ID;
}

export function getActiveBranchId(): string | null {
  return currentBranchId;
}

export async function companyFetch(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> {
  const headers = new Headers(init?.headers ?? undefined);
  if (!headers.has('X-Company-Id')) {
    headers.set('X-Company-Id', getActiveCompanyId());
  }
  if (currentBranchId && !headers.has('X-Branch-Id')) {
    headers.set('X-Branch-Id', currentBranchId);
  }
  return fetch(input, {
    ...init,
    headers,
  });
}
