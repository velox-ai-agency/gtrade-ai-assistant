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
  workspaceCatalogSummary?: {
    categories: Array<{ id: string; name: string; nameAr: string }>;
    existingProductNames: string[];
    existingLeadNames?: string[];
    supportedCrossAppActions: string[];
  };
  userMessage?: string;
}

export type ProposalStatus = 'pending' | 'applied' | 'dismissed' | 'rejected';

export type ProposalRejectionKind =
  | 'unknown_field'
  | 'invalid_value'
  | 'forbidden_action'
  | 'non_editable_state';

export type AssistantProposalKind =
  | 'field_edit'
  | 'create_product'
  | 'create_inquiry'
  | 'create_task'
  | 'create_lead';

export interface AssistantProposal {
  id: string;
  recordType: ScopedRecordType;
  recordId: string;
  proposalKind?: AssistantProposalKind;
  field: string;
  fieldLabel: string;
  action?: string;
  actionPayload?: Record<string, unknown>;
  currentValue: string | number | null;
  proposedValue: string | number | null;
  reason: string;
  status: ProposalStatus;
  rejectionKind?: ProposalRejectionKind;
  rejectionReason?: string;
  requiresNewVersion?: boolean;
  blockedByPartial?: boolean;
  partialConfirmed?: boolean;
  createdAt: string;
  appliedAt?: string;
  dismissedAt?: string;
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
  proposals?: AssistantProposal[];
  isPartial?: boolean;
  partialNotice?: string;
  finishReason?: string;
  malformedStructuredOutput?: boolean;
  malformedNotice?: string;
  operationId?: string;
  attemptId?: string;
  idempotencyKey?: string;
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
  appMode?: 'demo' | 'live';
  activeProvider?: 'demo_gemini' | 'hermes' | 'custom_llm' | 'gemini';
  providerLabel?: string;
  databaseLabel?: string;
}

export type HermesOperationKind =
  | 'assistant_ask'
  | 'inquiry_extract'
  | 'screen_hint'
  | 'quote_draft'
  | 'market_analyze';

export type HermesAttemptStatus =
  | 'running'
  | 'completed'
  | 'partial_completed'
  | 'uncertain_timeout'
  | 'uncertain_connection'
  | 'unknown'
  | 'failed'
  | 'cancelled'
  | 'interrupted'
  | 'busy_wait'
  | 'auth_error'
  | 'conflict'
  | 'malformed_output';

export type HermesRecoveryAction = 'check_existing' | 'new_attempt' | 'none';

export interface HermesAttemptRecord {
  attemptId: string;
  idempotencyKey: string;
  runId?: string;
  status: HermesAttemptStatus;
  recoveryAction: HermesRecoveryAction;
  errorCode?: string;
  userMessage: string;
  progressSteps: string[];
  retryAfterSeconds?: number;
  retryAvailableAt?: string;
  finishReason?: string;
  isPartial?: boolean;
  malformedOutput?: boolean;
  rawOutputNote?: string;
  savedResultApplied: boolean;
  duplicateInHistoryOnly: boolean;
  resultData?: Record<string, unknown>;
  startedAt: string;
  finishedAt?: string;
}

export interface HermesOperationRequestSnapshot {
  kind: HermesOperationKind;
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
}

export interface HermesOperationRecord {
  operationId: string;
  kind: HermesOperationKind;
  actionLabel: string;
  recordType: ScopedRecordType;
  recordId: string;
  inputHash: string;
  requestSnapshot: HermesOperationRequestSnapshot;
  attempts: HermesAttemptRecord[];
  hasSavedResult: boolean;
  savedAttemptId: string | null;
  savedResult?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface HermesAssistantAskResponse {
  ok: boolean;
  label: 'AI suggestion';
  reply: string;
  operationId: string;
  attemptId?: string;
  idempotencyKey: string;
  runId?: string;
  runtimeKind: HermesRuntimeKind;
  dataScope: DataClassificationMode;
  scopeLabel: string;
  sessionId: string;
  isPartial?: boolean;
  partialNotice?: string;
  finishReason?: string;
  malformedStructuredOutput?: boolean;
  malformedNotice?: string;
  duplicateInHistoryOnly?: boolean;
  proposals: AssistantProposal[];
  message: AssistantConversationMessage;
  operation?: HermesOperationRecord;
}

export interface HermesScreenHintResponse {
  ok: boolean;
  label: 'AI suggestion';
  hint: string;
  operationId: string;
  attemptId?: string;
  idempotencyKey: string;
  runId?: string;
  runtimeKind: HermesRuntimeKind;
  dataScope: DataClassificationMode;
  scopeLabel: string;
  sessionId: string;
  isPartial?: boolean;
  partialNotice?: string;
  operation?: HermesOperationRecord;
}
