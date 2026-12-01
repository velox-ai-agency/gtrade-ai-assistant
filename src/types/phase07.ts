import { DataClassificationMode } from './hermes';
import { AppEnvironmentMode } from './systemSettings';

export type SpecialistAgentId =
  | 'lead_researcher'
  | 'due_diligence_analyst'
  | 'market_analyst'
  | 'quotation_drafter'
  | 'ops_coordinator';

export interface SpecialistAgentProfile {
  id: SpecialistAgentId;
  name: string;
  nameAr: string;
  roleTitle: string;
  roleTitleAr: string;
  erpBoundary: string;
  allowedDataScope: DataClassificationMode;
  enabled: boolean;
  defaultSkillId: string;
  description: string;
  descriptionAr: string;
}

export type AgentRunApprovalStatus =
  | 'pending_approval'
  | 'approved'
  | 'rejected';

export interface AgentTaskRunRecord {
  id: string;
  agentId: SpecialistAgentId;
  agentName: string;
  skillId: string;
  skillTitle: string;
  prompt: string;
  targetContext: string;
  dataScope: DataClassificationMode;
  runtimeMode: AppEnvironmentMode;
  providerLabel: string;
  operationId: string;
  directDbWriteBlocked: true;
  erpBoundary: string;
  outputSummary: string;
  proposedActionTitle: string;
  riskNotes: string[];
  approvalStatus: AgentRunApprovalStatus;
  reviewerNote?: string;
  reviewedAt?: string;
  createdAt: string;
}

export interface CustomSkillVersion {
  version: number;
  summary: string;
  systemGuidance: string;
  erpBoundary: string;
  createdAt: string;
}

export interface CustomPlaybookSkill {
  id: string;
  code: string;
  title: string;
  titleAr: string;
  category: 'compliance' | 'commercial' | 'cold_chain' | 'sourcing';
  status: 'active' | 'archived';
  currentVersion: number;
  erpBoundary: string;
  summary: string;
  systemGuidance: string;
  versions: CustomSkillVersion[];
  updatedAt: string;
}

export interface AiPromptPolicySettings {
  requireHumanApprovalForAllDrafts: boolean;
  forbidDirectDatabaseWrites: boolean;
  blockUnverifiedPriceAssumptions: boolean;
  enforceScopedRecordContext: boolean;
  updatedAt: string;
}

export type ErpDomainEventType =
  | 'profile.confirmed'
  | 'inquiry.saved'
  | 'ai_proposal.approved'
  | 'order.confirmed'
  | 'qc.failed'
  | 'shipment.departed';

export type WorkflowChannel =
  | 'n8n_webhook'
  | 'internal_digest'
  | 'approval_escalation';

export interface AutomationWorkflowRecord {
  id: string;
  name: string;
  nameAr: string;
  eventType: ErpDomainEventType;
  channel: WorkflowChannel;
  triggerMode: 'event_driven' | 'scheduled';
  scheduleLabel?: string;
  webhookUrl: string;
  enabled: boolean;
  runCount: number;
  lastTriggeredAt: string | null;
  lastStatus: 'never' | 'simulated_ok' | 'dispatched_ok' | 'dispatch_failed';
  description: string;
  descriptionAr: string;
}

export interface WorkflowExecutionLogRecord {
  id: string;
  workflowId: string;
  workflowName: string;
  eventType: ErpDomainEventType;
  deliveryMode: 'demo_sandbox' | 'live_webhook';
  signedPayloadDigest: string;
  hasHmacSignature: boolean;
  httpStatus: number | null;
  status: 'simulated_ok' | 'dispatched_ok' | 'dispatch_failed';
  message: string;
  payloadPreviewJson: string;
  executedAt: string;
}

export interface Phase07StatePayload {
  agents: SpecialistAgentProfile[];
  agentRuns: AgentTaskRunRecord[];
  customSkills: CustomPlaybookSkill[];
  promptPolicy: AiPromptPolicySettings;
  workflows: AutomationWorkflowRecord[];
  workflowLogs: WorkflowExecutionLogRecord[];
  secretsReadiness: {
    hasWebhookSigningSecret: boolean;
  };
}
