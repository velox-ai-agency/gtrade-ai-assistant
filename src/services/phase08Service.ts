import { companyFetch } from './companyContext';
import { DataClassificationMode } from '../types/hermes';
import { ModuleId } from '../types/navigation';
import {
  AiExecutionCeiling,
  AuditChainVerificationResult,
  ErpUserAccount,
  ErpUserStatus,
  Phase08AiAdvisory,
  Phase08Snapshot,
  RbacRoleDefinition,
} from '../types/phase08';

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as T & {
    message?: string;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(
      data?.message || data?.error || `Request failed (${res.status})`
    );
  }
  return data;
}

export async function fetchPhase08Snapshot(): Promise<Phase08Snapshot> {
  const res = await companyFetch('/api/phase08/snapshot');
  return parseJsonOrThrow<Phase08Snapshot>(res);
}

export async function inviteErpUserRequest(payload: {
  fullName: string;
  email: string;
  title: string;
  department: string;
  roleId: string;
  assignedBranches: string[];
  aiExecutionCeiling: AiExecutionCeiling;
  mfaEnabled: boolean;
}): Promise<{ user: ErpUserAccount; snapshot: Phase08Snapshot }> {
  const res = await companyFetch('/api/phase08/users', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res);
}

export async function updateErpUserRequest(
  userId: string,
  payload: {
    roleId?: string;
    status?: ErpUserStatus;
    assignedBranches?: string[];
    aiExecutionCeiling?: AiExecutionCeiling;
    mfaEnabled?: boolean;
  }
): Promise<{ user: ErpUserAccount; snapshot: Phase08Snapshot }> {
  const res = await companyFetch(`/api/phase08/users/${encodeURIComponent(userId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res);
}

export async function updateRoleDefinitionRequest(
  roleId: string,
  payload: {
    permissions?: string[];
    approvalLimitUsd?: number | null;
  }
): Promise<{ role: RbacRoleDefinition; snapshot: Phase08Snapshot }> {
  const res = await companyFetch(`/api/phase08/roles/${encodeURIComponent(roleId)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res);
}

export async function verifyAuditChainRequest(): Promise<AuditChainVerificationResult> {
  const res = await companyFetch('/api/phase08/audit/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });
  return parseJsonOrThrow(res);
}

export async function attestAuditSnapshotRequest(payload: {
  actorName: string;
  summary: string;
  moduleId?: ModuleId;
}): Promise<Phase08Snapshot> {
  const res = await companyFetch('/api/phase08/audit/attest', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res);
}

export async function generatePhase08AdvisoryRequest(
  moduleId: 'users_permissions' | 'audit_logs',
  dataScope: DataClassificationMode
): Promise<Phase08AiAdvisory> {
  const res = await companyFetch('/api/phase08/advisory', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ moduleId, dataScope }),
  });
  return parseJsonOrThrow(res);
}
