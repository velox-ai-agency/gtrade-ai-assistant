import { companyFetch } from './companyContext';
import { DataClassificationMode } from '../types/hermes';
import { ModuleId } from '../types/navigation';
import {
  ApprovalDecisionAction,
  TaskAssignmentStatus,
  WorkflowDomainCategory,
  WorkflowEngineSnapshot,
  WorkflowPriority,
} from '../types/workflow';

async function handleJsonResponse<T>(res: Response): Promise<T> {
  const payload = (await res.json().catch(() => ({}))) as {
    message?: string;
    error?: string;
  } & T;
  if (!res.ok) {
    throw new Error(payload.message || `Workflow request failed (${res.status})`);
  }
  return payload;
}

export async function fetchWorkflowEngineSnapshot(): Promise<WorkflowEngineSnapshot> {
  const res = await companyFetch('/api/workflow/state');
  return handleJsonResponse<WorkflowEngineSnapshot>(res);
}

export async function createWorkflowRuleRequest(input: {
  name: string;
  nameAr?: string;
  category: WorkflowDomainCategory;
  triggerCondition: string;
  firstRoleLabel: string;
  secondRoleLabel?: string;
  slaHours?: number;
}): Promise<WorkflowEngineSnapshot> {
  const res = await companyFetch('/api/workflow/rules', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return handleJsonResponse<WorkflowEngineSnapshot>(res);
}

export async function updateWorkflowRuleRequest(
  ruleId: string,
  patch: { enabled?: boolean; slaHours?: number }
): Promise<WorkflowEngineSnapshot> {
  const res = await companyFetch(`/api/workflow/rules/${encodeURIComponent(ruleId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return handleJsonResponse<WorkflowEngineSnapshot>(res);
}

export async function createCustomApprovalRequestCall(input: {
  title: string;
  workflowRuleId: string;
  priority: WorkflowPriority;
  requestedBy: string;
  summary: string;
  amountDisplay?: string;
  linkedModuleId?: ModuleId;
  referenceCode?: string;
}): Promise<WorkflowEngineSnapshot> {
  const res = await companyFetch('/api/workflow/approvals', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return handleJsonResponse<WorkflowEngineSnapshot>(res);
}

export async function decideApprovalItemRequest(input: {
  source: string;
  id: string;
  action: ApprovalDecisionAction;
  reviewerNote?: string;
  actorLabel?: string;
}): Promise<WorkflowEngineSnapshot> {
  const res = await companyFetch(
    `/api/workflow/approvals/${encodeURIComponent(input.source)}/${encodeURIComponent(
      input.id
    )}/decision`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: input.action,
        reviewerNote: input.reviewerNote,
        actorLabel: input.actorLabel,
      }),
    }
  );
  return handleJsonResponse<WorkflowEngineSnapshot>(res);
}

export async function createTaskAssignmentRequest(input: {
  title: string;
  category: WorkflowDomainCategory;
  assigneeName: string;
  assigneeRole?: string;
  priority: WorkflowPriority;
  dueDate: string;
  linkedModuleId?: ModuleId;
  linkedRecordRef?: string;
  notes?: string;
}): Promise<WorkflowEngineSnapshot> {
  const res = await companyFetch('/api/workflow/tasks', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return handleJsonResponse<WorkflowEngineSnapshot>(res);
}

export async function updateTaskAssignmentRequest(
  taskId: string,
  patch: {
    status?: TaskAssignmentStatus;
    priority?: WorkflowPriority;
    assigneeName?: string;
    notes?: string;
  }
): Promise<WorkflowEngineSnapshot> {
  const res = await companyFetch(`/api/workflow/tasks/${encodeURIComponent(taskId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return handleJsonResponse<WorkflowEngineSnapshot>(res);
}

export async function escalateOverdueWorkflowsRequest(): Promise<{
  escalatedCount: number;
  snapshot: WorkflowEngineSnapshot;
}> {
  const res = await companyFetch('/api/workflow/tasks/escalate-overdue', {
    method: 'POST',
  });
  return handleJsonResponse<{
    escalatedCount: number;
    snapshot: WorkflowEngineSnapshot;
  }>(res);
}

export async function generateWorkflowTriageRequest(
  dataScope: DataClassificationMode
): Promise<WorkflowEngineSnapshot> {
  const res = await companyFetch('/api/workflow/triage', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ dataScope }),
  });
  return handleJsonResponse<WorkflowEngineSnapshot>(res);
}
