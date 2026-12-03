import { ModuleId } from './navigation';

export type ErpUserStatus = 'active' | 'invited' | 'suspended';

export type AiExecutionCeiling =
  | 'read_only'
  | 'draft_proposals'
  | 'requires_human_approval';

export type GovernanceAuditCategory =
  | 'rbac_change'
  | 'user_lifecycle'
  | 'approval_decision'
  | 'ai_proposal'
  | 'finance_control'
  | 'compliance_trace'
  | 'system_security';

export type GovernanceAuditSeverity = 'info' | 'warning' | 'critical';

export interface RbacRoleDefinition {
  id: string;
  code: string;
  name: string;
  nameAr: string;
  description: string;
  approvalLimitUsd: number | null; // null = unlimited (Managing Director / Super Admin)
  isSystemProtected: boolean;
  permissions: string[];
  updatedAt: string;
}

export interface ErpUserAccount {
  id: string;
  userCode: string;
  fullName: string;
  email: string;
  title: string;
  department: string;
  roleId: string;
  roleName: string;
  assignedBranches: string[];
  approvalLimitUsd: number | null;
  aiExecutionCeiling: AiExecutionCeiling;
  mfaEnabled: boolean;
  status: ErpUserStatus;
  lastActiveAt: string;
  createdAt: string;
  isDemoData: boolean;
}

export interface GovernanceAuditEvent {
  id: string;
  seqNumber: number;
  eventCode: string;
  timestamp: string;
  actorName: string;
  actorRole: string;
  category: GovernanceAuditCategory;
  severity: GovernanceAuditSeverity;
  moduleId: ModuleId;
  action: string;
  targetEntity: string;
  summary: string;
  ipOrChannel: string;
  prevHash: string;
  entryHash: string;
  sourceStream: 'governance_chain' | 'workflow_engine';
}

export interface AuditChainVerificationResult {
  checkedAt: string;
  totalChainedEvents: number;
  verifiedCount: number;
  chainIntact: boolean;
  brokenAtSeq: number | null;
  headHash: string;
}

export interface Phase08AiAdvisory {
  moduleId: 'users_permissions' | 'audit_logs';
  generatedAt: string;
  providerLabel: string;
  summary: string;
  risks: string[];
  recommendations: string[];
}

export interface Phase08Snapshot {
  roles: RbacRoleDefinition[];
  users: ErpUserAccount[];
  auditEvents: GovernanceAuditEvent[];
  availablePermissions: string[];
  availableBranches: string[];
  chainVerification: AuditChainVerificationResult;
  summary: {
    activeUsersCount: number;
    invitedUsersCount: number;
    suspendedUsersCount: number;
    mfaCoveragePct: number;
    rolesCount: number;
    totalAuditEventsCount: number;
    criticalSecurityEventsCount: number;
    aiProposedActionsCount: number;
  };
}
