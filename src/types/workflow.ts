import { ModuleId } from './navigation';

export type WorkflowDomainCategory =
  | 'commercial_quotation'
  | 'ai_workforce'
  | 'company_profile'
  | 'procurement_sourcing'
  | 'due_diligence'
  | 'cold_chain_ops';

export type WorkflowPriority = 'low' | 'medium' | 'high' | 'urgent';

export type TaskAssignmentStatus = 'open' | 'in_progress' | 'blocked' | 'completed';

export type ApprovalQueueSource =
  | 'quotation'
  | 'ai_workforce'
  | 'company_profile'
  | 'custom_workflow';

export type ApprovalQueueStatus =
  | 'pending_approval'
  | 'in_review'
  | 'approved'
  | 'rejected'
  | 'blocked';

export type ApprovalDecisionAction = 'approve' | 'reject' | 'advance_stage';

export interface ApprovalStageStep {
  stepOrder: number;
  roleLabel: string;
  roleLabelAr: string;
  thresholdNote: string;
  slaHours: number;
  completedAt?: string | null;
  decidedBy?: string | null;
  decisionNote?: string | null;
}

export interface ApprovalWorkflowRule {
  id: string;
  code: string;
  name: string;
  nameAr: string;
  category: WorkflowDomainCategory;
  enabled: boolean;
  triggerCondition: string;
  triggerConditionAr: string;
  requiresNoteOnReject: boolean;
  steps: ApprovalStageStep[];
  updatedAt: string;
}

export interface CustomApprovalRequest {
  id: string;
  referenceCode: string;
  title: string;
  category: WorkflowDomainCategory;
  workflowRuleId: string;
  workflowRuleName: string;
  priority: WorkflowPriority;
  requestedBy: string;
  summary: string;
  amountDisplay: string | null;
  linkedModuleId: ModuleId;
  currentStepOrder: number;
  totalSteps: number;
  steps: ApprovalStageStep[];
  status: ApprovalQueueStatus;
  reviewerNote: string | null;
  createdAt: string;
  updatedAt: string;
  decidedAt: string | null;
}

export interface UnifiedApprovalItem {
  id: string;
  source: ApprovalQueueSource;
  referenceCode: string;
  title: string;
  category: WorkflowDomainCategory;
  status: ApprovalQueueStatus;
  priority: WorkflowPriority;
  requestedBy: string;
  summary: string;
  amountDisplay: string | null;
  blockerReasons: string[];
  linkedModuleId: ModuleId;
  currentStepOrder: number;
  totalSteps: number;
  currentStageRole: string;
  slaHoursRemaining: number | null;
  isOverdue: boolean;
  reviewerNote: string | null;
  createdAt: string;
  updatedAt: string;
  steps?: ApprovalStageStep[];
}

export interface TaskAssignmentRecord {
  id: string;
  taskCode: string;
  title: string;
  category: WorkflowDomainCategory;
  assigneeName: string;
  assigneeRole: string;
  priority: WorkflowPriority;
  status: TaskAssignmentStatus;
  dueDate: string;
  isOverdue: boolean;
  escalatedAt: string | null;
  linkedModuleId: ModuleId;
  linkedRecordRef: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export type WorkflowAuditEventType =
  | 'approval_granted'
  | 'approval_rejected'
  | 'stage_advanced'
  | 'approval_staged'
  | 'task_created'
  | 'task_updated'
  | 'sla_escalated'
  | 'rule_updated'
  | 'triage_generated';

export interface WorkflowAuditEvent {
  id: string;
  timestampIso: string;
  actorLabel: string;
  eventType: WorkflowAuditEventType;
  source: ApprovalQueueSource | 'task' | 'rule' | 'system';
  referenceCode: string;
  summary: string;
  decisionNote: string | null;
  prototypeNotice: string;
}

export interface WorkflowTriageAdvisory {
  generatedAt: string;
  runtimeMode: 'demo' | 'live';
  providerLabel: string;
  advisorySummary: string;
  priorityFocus: string[];
  escalationAlerts: string[];
}

export interface WorkflowEngineSnapshot {
  summary: {
    pendingApprovalsCount: number;
    blockedCount: number;
    openTasksCount: number;
    overdueCount: number;
    decidedTotalCount: number;
    activeRulesCount: number;
  };
  rules: ApprovalWorkflowRule[];
  approvals: UnifiedApprovalItem[];
  tasks: TaskAssignmentRecord[];
  auditEvents: WorkflowAuditEvent[];
  lastTriage: WorkflowTriageAdvisory | null;
  prototypeNotice: string;
}
