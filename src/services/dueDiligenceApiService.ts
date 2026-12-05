import { companyFetch } from './companyContext';
import {
  DueDiligenceReport,
  DueDiligenceRequest,
  SanctionsListMetadata,
} from '../types/dueDiligenceVerification';

export interface SanctionsStatusResponse {
  seeded: boolean;
  lastRefreshedAt: string | null;
  nextScheduledRefreshAt: string | null;
  totalEntries: number;
  lists: SanctionsListMetadata[];
}

export async function runLiveCounterpartyDueDiligence(
  payload: DueDiligenceRequest
): Promise<DueDiligenceReport> {
  const res = await companyFetch('/due-diligence', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as DueDiligenceReport & {
    message?: string;
  };
  if (!res.ok) {
    throw new Error(data.message || `Due diligence failed (${res.status})`);
  }
  return data;
}

export async function fetchSanctionsStoreStatus(): Promise<SanctionsStatusResponse> {
  const res = await companyFetch('/due-diligence/sanctions/status');
  const data = (await res.json().catch(() => ({}))) as SanctionsStatusResponse & {
    message?: string;
  };
  if (!res.ok) {
    throw new Error(data.message || `Failed to load sanctions status (${res.status})`);
  }
  return data;
}

export async function triggerSanctionsRefresh(
  force = true
): Promise<SanctionsStatusResponse & { ok: boolean; refreshed: boolean }> {
  const res = await companyFetch('/due-diligence/sanctions/refresh', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ force }),
  });
  const data = (await res.json().catch(() => ({}))) as SanctionsStatusResponse & {
    ok: boolean;
    refreshed: boolean;
    message?: string;
  };
  if (!res.ok) {
    throw new Error(data.message || `Failed to refresh sanctions lists (${res.status})`);
  }
  return data;
}
