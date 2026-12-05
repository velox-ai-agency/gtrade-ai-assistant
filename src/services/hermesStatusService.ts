import { companyFetch } from './companyContext';
import {
  AssistantConversationMessage,
  AssistantProposal,
  DataClassificationMode,
  HermesAssistantAskResponse,
  HermesAttemptStatus,
  HermesOperationKind,
  HermesOperationRecord,
  HermesRecoveryAction,
  HermesScreenHintResponse,
  HermesStatusPayload,
  ScopedRecordType,
  ScopedTaskType,
} from '../types/hermes';
import {
  BuyerInquiryRecord,
  CompanyProfilesStoreSnapshot,
} from '../types/companyOnboarding';
import { Product } from '../types/productCatalog';
import { TaskAssignmentRecord } from '../types/workflow';
import {
  BuyerCompany,
  Lead,
  ResearchActivity,
} from '../types/leadIntelligence';

export class HermesActionError extends Error {
  code?: string;
  operationId?: string;
  attemptId?: string;
  runId?: string;
  attemptStatus?: HermesAttemptStatus;
  recoveryAction?: HermesRecoveryAction;
  retryAfterSeconds?: number;
  retryAvailableAt?: string;
  newOperationId?: string;
  newAttemptId?: string;
  newIdempotencyKey?: string;
  malformedOutput?: boolean;
  rawOutputNote?: string;
  operation?: HermesOperationRecord;

  constructor(message: string, details?: Record<string, unknown>) {
    super(message);
    if (details) {
      Object.assign(this, details);
    }
  }
}

export async function parseHermesApiError(
  res: Response,
  fallbackMsg: string
): Promise<HermesActionError> {
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  const msg =
    typeof body.message === 'string' && body.message.trim()
      ? body.message
      : fallbackMsg;
  return new HermesActionError(msg, {
    code: typeof body.error === 'string' ? body.error : undefined,
    operationId: typeof body.operationId === 'string' ? body.operationId : undefined,
    attemptId: typeof body.attemptId === 'string' ? body.attemptId : undefined,
    runId: typeof body.runId === 'string' ? body.runId : undefined,
    attemptStatus:
      typeof body.attemptStatus === 'string'
        ? (body.attemptStatus as HermesAttemptStatus)
        : undefined,
    recoveryAction:
      typeof body.recoveryAction === 'string'
        ? (body.recoveryAction as HermesRecoveryAction)
        : undefined,
    retryAfterSeconds:
      typeof body.retryAfterSeconds === 'number' ? body.retryAfterSeconds : undefined,
    retryAvailableAt:
      typeof body.retryAvailableAt === 'string' ? body.retryAvailableAt : undefined,
    newOperationId:
      typeof body.newOperationId === 'string' ? body.newOperationId : undefined,
    newAttemptId:
      typeof body.newAttemptId === 'string' ? body.newAttemptId : undefined,
    newIdempotencyKey:
      typeof body.newIdempotencyKey === 'string' ? body.newIdempotencyKey : undefined,
    malformedOutput: Boolean(body.malformedOutput),
    rawOutputNote:
      typeof body.rawOutputNote === 'string' ? body.rawOutputNote : undefined,
    operation: body.operation as HermesOperationRecord | undefined,
  });
}

export async function fetchHermesStatus(): Promise<HermesStatusPayload> {
  const res = await companyFetch('/api/hermes/status');
  if (!res.ok) {
    throw new Error('Unable to check backend Hermes status.');
  }
  return (await res.json()) as HermesStatusPayload;
}

export async function verifyHermesControlsRequest(): Promise<HermesStatusPayload> {
  const res = await companyFetch('/api/hermes/verify-controls', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { message?: string };
    throw new Error(body.message || 'Unable to verify Hermes runtime controls.');
  }
  return (await res.json()) as HermesStatusPayload;
}

export async function fetchAssistantHistory(
  recordType: ScopedRecordType,
  recordId: string
): Promise<AssistantConversationMessage[]> {
  const params = new URLSearchParams({ recordType, recordId });
  const res = await companyFetch(`/api/hermes/assistant/history?${params.toString()}`);
  if (!res.ok) {
    return [];
  }
  const data = (await res.json()) as {
    messages?: AssistantConversationMessage[];
  };
  return Array.isArray(data.messages) ? data.messages : [];
}

export async function fetchOperationsHistory(
  recordType: ScopedRecordType,
  recordId: string
): Promise<HermesOperationRecord[]> {
  const params = new URLSearchParams({ recordType, recordId });
  const res = await companyFetch(`/api/hermes/operations?${params.toString()}`);
  if (!res.ok) {
    return [];
  }
  const data = (await res.json()) as {
    operations?: HermesOperationRecord[];
  };
  return Array.isArray(data.operations) ? data.operations : [];
}

export async function initHermesOperationRequest(input: {
  kind: HermesOperationKind;
  actionLabel?: string;
  requestedOperationId?: string | null;
  screenName: string;
  dataScope: DataClassificationMode;
  recordType: ScopedRecordType;
  recordId: string;
  taskType: ScopedTaskType;
  exporterProfileId?: string | null;
  openDraftSnapshot?: Record<string, unknown> | null;
  message?: string;
  rawText?: string;
  prompt?: string;
}): Promise<{
  operation: HermesOperationRecord;
  operationId: string;
  attemptId: string;
  idempotencyKey: string;
}> {
  const res = await companyFetch('/api/hermes/operations/init', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    throw await parseHermesApiError(res, 'Unable to initialize Hermes operation.');
  }
  return (await res.json()) as {
    operation: HermesOperationRecord;
    operationId: string;
    attemptId: string;
    idempotencyKey: string;
  };
}

export async function fetchHermesOperationById(
  operationId: string
): Promise<HermesOperationRecord | null> {
  const res = await companyFetch(`/api/hermes/operations/${encodeURIComponent(operationId)}`);
  if (!res.ok) return null;
  const data = (await res.json()) as { operation?: HermesOperationRecord };
  return data.operation ?? null;
}

export async function stopHermesOperationRequest(
  operationId: string
): Promise<{ ok: boolean; status: string; message: string; operation: HermesOperationRecord }> {
  const res = await companyFetch(
    `/api/hermes/operations/${encodeURIComponent(operationId)}/stop`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    }
  );
  if (!res.ok) {
    throw await parseHermesApiError(res, 'Unable to stop operation.');
  }
  return (await res.json()) as {
    ok: boolean;
    status: string;
    message: string;
    operation: HermesOperationRecord;
  };
}

export async function checkHermesOperationStatusRequest<T = Record<string, unknown>>(
  operationId: string
): Promise<T & { stillRunning?: boolean; operation?: HermesOperationRecord }> {
  const res = await companyFetch(
    `/api/hermes/operations/${encodeURIComponent(operationId)}/check-status`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    }
  );
  if (!res.ok) {
    throw await parseHermesApiError(res, 'AI is unavailable right now');
  }
  return (await res.json()) as T & {
    stillRunning?: boolean;
    operation?: HermesOperationRecord;
  };
}

export async function retryHermesOperationRequest<T = Record<string, unknown>>(
  operationId: string,
  options?: { allowUnknownExplicitRetry?: boolean }
): Promise<T & { operation?: HermesOperationRecord }> {
  const res = await companyFetch(
    `/api/hermes/operations/${encodeURIComponent(operationId)}/retry`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        allowUnknownExplicitRetry: Boolean(options?.allowUnknownExplicitRetry),
      }),
    }
  );
  if (!res.ok) {
    throw await parseHermesApiError(res, 'AI is unavailable right now');
  }
  return (await res.json()) as T & { operation?: HermesOperationRecord };
}

export async function askHermesAssistantRequest(input: {
  operationId?: string | null;
  message: string;
  screenName: string;
  dataScope: DataClassificationMode;
  recordType: ScopedRecordType;
  recordId: string;
  taskType: ScopedTaskType;
  exporterProfileId?: string | null;
  openDraftSnapshot?: Record<string, unknown> | null;
}): Promise<HermesAssistantAskResponse> {
  const res = await companyFetch('/api/hermes/assistant/ask', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    throw await parseHermesApiError(res, 'AI is unavailable right now');
  }
  return (await res.json()) as HermesAssistantAskResponse;
}

export async function confirmPartialProposalRequest(input: {
  proposalId: string;
  recordType: ScopedRecordType;
  recordId: string;
}): Promise<{ ok: boolean; proposal: AssistantProposal }> {
  const res = await companyFetch(
    `/api/hermes/proposals/${encodeURIComponent(input.proposalId)}/confirm-partial`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        recordType: input.recordType,
        recordId: input.recordId,
      }),
    }
  );
  if (!res.ok) {
    throw await parseHermesApiError(res, 'Unable to confirm partial proposal.');
  }
  return (await res.json()) as { ok: boolean; proposal: AssistantProposal };
}

export async function applyAssistantProposalRequest(input: {
  proposalId: string;
  recordType: ScopedRecordType;
  recordId: string;
  createNewVersion?: boolean;
}): Promise<{
  ok: boolean;
  proposal: AssistantProposal;
  updatedInquiry?: BuyerInquiryRecord;
  updatedProfileSnapshot?: CompanyProfilesStoreSnapshot;
  createdProduct?: Product;
  createdInquiry?: BuyerInquiryRecord;
  createdTask?: TaskAssignmentRecord;
  createdLead?: Lead;
  createdCompany?: BuyerCompany;
  createdLeadActivity?: ResearchActivity;
  createdNewVersion?: boolean;
  newVersionNumber?: number;
}> {
  const res = await companyFetch(
    `/api/hermes/proposals/${encodeURIComponent(input.proposalId)}/apply`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        recordType: input.recordType,
        recordId: input.recordId,
        createNewVersion: Boolean(input.createNewVersion),
      }),
    }
  );
  if (!res.ok) {
    throw await parseHermesApiError(res, 'Unable to apply assistant proposal.');
  }
  return (await res.json()) as {
    ok: boolean;
    proposal: AssistantProposal;
    updatedInquiry?: BuyerInquiryRecord;
    updatedProfileSnapshot?: CompanyProfilesStoreSnapshot;
    createdProduct?: Product;
    createdInquiry?: BuyerInquiryRecord;
    createdTask?: TaskAssignmentRecord;
    createdLead?: Lead;
    createdCompany?: BuyerCompany;
    createdLeadActivity?: ResearchActivity;
    createdNewVersion?: boolean;
    newVersionNumber?: number;
  };
}

export async function dismissAssistantProposalRequest(input: {
  proposalId: string;
  recordType: ScopedRecordType;
  recordId: string;
}): Promise<{ ok: boolean; proposal: AssistantProposal }> {
  const res = await companyFetch(
    `/api/hermes/proposals/${encodeURIComponent(input.proposalId)}/dismiss`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        recordType: input.recordType,
        recordId: input.recordId,
      }),
    }
  );
  if (!res.ok) {
    throw await parseHermesApiError(res, 'Unable to dismiss assistant proposal.');
  }
  return (await res.json()) as { ok: boolean; proposal: AssistantProposal };
}

export async function requestScreenHint(input: {
  operationId?: string | null;
  screenName: string;
  dataScope: DataClassificationMode;
  recordType: ScopedRecordType;
  recordId: string;
  taskType: ScopedTaskType;
  exporterProfileId?: string | null;
  openDraftSnapshot?: Record<string, unknown> | null;
  prompt?: string;
}): Promise<HermesScreenHintResponse> {
  const res = await companyFetch('/api/hermes/screen-hint', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    throw await parseHermesApiError(res, 'AI is unavailable right now');
  }
  return (await res.json()) as HermesScreenHintResponse;
}

export interface DiscoveredBuyerCandidateItem {
  legalName: string;
  country: string;
  regionOrCity: string;
  buyerType: Lead['buyerType'];
  products: string[];
  varieties: string[];
  companySize: BuyerCompany['companySize'];
  website: string | null;
  estimatedPurchasingPotentialUsd: number | null;
  certificationsRequired: string[];
  rationale: string;
  sourceUrl: string | null;
  provenance: 'ai_inference';
  alreadyInDatabase: boolean;
}

export interface DiscoverBuyersResponse {
  ok: true;
  searchSummary: string;
  candidates: DiscoveredBuyerCandidateItem[];
  groundingSources: Array<{ title: string; uri: string }>;
  provenanceNote: string;
}

export async function discoverBuyersRequest(input: {
  query?: string;
  country?: string;
  regionOrCity?: string;
  product?: string;
  variety?: string;
  buyerType?: string;
  targetMarket?: string;
  dataScope?: DataClassificationMode;
  limit?: number;
}): Promise<DiscoverBuyersResponse> {
  const res = await companyFetch('/api/leads/discover', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    throw await parseHermesApiError(
      res,
      'AI buyer discovery is unavailable right now.'
    );
  }
  return (await res.json()) as DiscoverBuyersResponse;
}

export async function saveCustomLeadRequest(input: {
  legalName: string;
  country: string;
  regionOrCity: string;
  buyerType: Lead['buyerType'];
  product?: string;
  products?: string[];
  variety?: string;
  varieties?: string[];
  website?: string | null;
  companySize?: BuyerCompany['companySize'];
  estimatedPurchasingPotentialUsd?: number | null;
  certificationsRequired?: string[];
  notes?: string;
  sourceUrl?: string | null;
  sourceKind: 'ai_discovery' | 'manual_entry';
}): Promise<{
  ok: boolean;
  company: BuyerCompany;
  lead: Lead;
  activity: ResearchActivity;
}> {
  const res = await companyFetch('/api/leads/custom', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    throw await parseHermesApiError(res, 'Unable to save buyer lead record.');
  }
  return (await res.json()) as {
    ok: boolean;
    company: BuyerCompany;
    lead: Lead;
    activity: ResearchActivity;
  };
}
