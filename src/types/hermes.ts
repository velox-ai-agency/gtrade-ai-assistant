export type HermesConnectionState =
  | 'reachable'
  | 'unreachable'
  | 'missing_config'
  | 'auth_error'
  | 'degraded_missing_capability';

export type HermesRuntimeKind = 'live' | 'stub' | 'unconfigured';

export type DataClassificationMode = 'test_data' | 'real_data';

export type ScopedRecordType =
  | 'company_profile'
  | 'buyer_inquiry'
  | 'quotation'
  | 'workspace';

export type ScopedTaskType =
  | 'profile_start'
  | 'profile_review'
  | 'inquiry_extract'
  | 'inquiry_assist'
  | 'quote_assist'
  | 'workspace_assist';

export interface ScopedRecordRef {
  recordType: ScopedRecordType;
  recordId: string;
  taskType: ScopedTaskType;
  screenName: string;
  label: string;
  exporterProfileId?: string | null;
  openDraftSnapshot?: Record<string, unknown> | null;
}

export interface ScopedContextPacket {
  packetVersion: 'v2';
  screenName: string;
  taskType: ScopedTaskType;
  sessionId: string;
  scopeLabel: string;
  companyProfileContext: {
    profileStatus: 'confirmed' | 'unconfirmed_draft' | 'none';
    isConfirmed: boolean;
    exporterCompanyName?: string | null;
    country?: string | null;
    businessActivity?: string | null;
    mainProducts?: Array<{ name: string; description: string }>;
    targetMarkets?: string[];
    unconfirmedWarning?: string;
  };
  openRecord: {
    recordType: ScopedRecordType;
    recordId: string;
    data: Record<string, unknown>;
  } | null;
  userMessage?: string;
}

export interface AssistantConversationMessage {
  id: string;
  recordType: ScopedRecordType;
  recordId: string;
  taskType: ScopedTaskType;
  sessionId: string;
  scopeLabel: string;
  question: string;
  reply: string;
  label: 'AI suggestion';
  createdAt: string;
}

export interface HermesCapabilities {
  runSubmission: boolean;
  runEvents: boolean;
  chatCompletions: boolean;
  responses: boolean;
  idempotencyKey: boolean;
  streaming: boolean;
}

export interface HermesControlsVerification {
  verified: boolean;
  checkedAt: string | null;
  terminalToolBlocked: boolean;
  fileToolBlocked: boolean;
  webToolBlocked: boolean;
  summary: string;
}

export interface HermesStatusPayload {
  status: HermesConnectionState;
  configured: boolean;
  reachable: boolean;
  runtimeKind: HermesRuntimeKind;
  capabilities: HermesCapabilities;
  missingRequiredCapabilities: string[];
  controlsVerification: HermesControlsVerification;
  userMessage: string;
  adminMessage: string | null;
  checkedAt: string;
}

export interface HermesAssistantAskResponse {
  ok: boolean;
  label: 'AI suggestion';
  reply: string;
  operationId: string;
  idempotencyKey: string;
  runId?: string;
  runtimeKind: HermesRuntimeKind;
  dataScope: DataClassificationMode;
  scopeLabel: string;
  sessionId: string;
  message: AssistantConversationMessage;
}

export interface HermesScreenHintResponse {
  ok: boolean;
  label: 'AI suggestion';
  hint: string;
  operationId: string;
  idempotencyKey: string;
  runId?: string;
  runtimeKind: HermesRuntimeKind;
  dataScope: DataClassificationMode;
  scopeLabel: string;
  sessionId: string;
}
