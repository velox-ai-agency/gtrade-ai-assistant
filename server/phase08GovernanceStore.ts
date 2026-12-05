import crypto from 'node:crypto';
import {
  DEFAULT_COMPANY_ID,
  getActiveServerCompanyId,
  readScopedStoreFile,
  writeScopedStoreFile,
} from './companyScope';
import { MODULE_REGISTRY } from '../src/config/modules';
import { DataClassificationMode } from '../src/types/hermes';
import { ModuleId } from '../src/types/navigation';
import {
  AiExecutionCeiling,
  AuditChainVerificationResult,
  ErpUserAccount,
  ErpUserStatus,
  GovernanceAuditCategory,
  GovernanceAuditEvent,
  GovernanceAuditSeverity,
  Phase08AiAdvisory,
  Phase08Snapshot,
  RbacRoleDefinition,
} from '../src/types/phase08';
import { callHermesBackend } from './hermesClient';
import { getSystemRuntimeSettingsPayload } from './systemSettingsStore';
import {
  createCustomApprovalRequest,
  getWorkflowEngineSnapshot,
} from './workflowEngineStore';

const STORE_FILE = 'phase08-governance.json';
const GENESIS_HASH = '0'.repeat(64);

const AVAILABLE_PERMISSIONS: string[] = Array.from(
  new Set([
    ...MODULE_REGISTRY.map((m) => m.requiredPermission),
    'admin.rbac.manage',
    'admin.audit.read',
    'admin.system.manage',
    'overview.tasks.approve',
  ])
).sort();

const AVAILABLE_BRANCHES: string[] = [
  'Cairo Head Office',
  'Alexandria Port Branch',
  'Nubaria Packhouse',
  'Sadat Cold-Storage Hub',
];

const CORE_SUPER_ADMIN_PERMISSIONS = [
  'admin.rbac.manage',
  'admin.audit.read',
  'admin.system.manage',
  'overview.tasks.approve',
];

interface PersistedPhase08Store {
  roles: RbacRoleDefinition[];
  users: ErpUserAccount[];
  auditChain: GovernanceAuditEvent[];
}

function createHttpError(
  message: string,
  statusCode: number,
  code: string
): Error & { statusCode: number; code: string } {
  const err = new Error(message) as Error & {
    statusCode: number;
    code: string;
  };
  err.statusCode = statusCode;
  err.code = code;
  return err;
}

function computeAuditHash(fields: {
  seqNumber: number;
  eventCode: string;
  timestamp: string;
  actorName: string;
  category: GovernanceAuditCategory;
  action: string;
  targetEntity: string;
  summary: string;
  prevHash: string;
}): string {
  const canonical = [
    fields.seqNumber,
    fields.eventCode,
    fields.timestamp,
    fields.actorName,
    fields.category,
    fields.action,
    fields.targetEntity,
    fields.summary,
    fields.prevHash,
  ].join('|');
  return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
}

function appendChainedAuditEvent(
  chain: GovernanceAuditEvent[],
  input: {
    timestamp?: string;
    actorName: string;
    actorRole: string;
    category: GovernanceAuditCategory;
    severity: GovernanceAuditSeverity;
    moduleId: ModuleId;
    action: string;
    targetEntity: string;
    summary: string;
    ipOrChannel?: string;
  }
): GovernanceAuditEvent[] {
  const sortedAsc = [...chain].sort((a, b) => a.seqNumber - b.seqNumber);
  const last = sortedAsc[sortedAsc.length - 1];
  const seqNumber = last ? last.seqNumber + 1 : 1;
  const prevHash = last ? last.entryHash : GENESIS_HASH;
  const yr = new Date().getUTCFullYear();
  const eventCode = `AUD-${yr}-${String(seqNumber).padStart(4, '0')}`;
  const timestamp = input.timestamp || new Date().toISOString();
  const entryHash = computeAuditHash({
    seqNumber,
    eventCode,
    timestamp,
    actorName: input.actorName,
    category: input.category,
    action: input.action,
    targetEntity: input.targetEntity,
    summary: input.summary,
    prevHash,
  });

  const evt: GovernanceAuditEvent = {
    id: `aud-${crypto.randomUUID().slice(0, 8)}`,
    seqNumber,
    eventCode,
    timestamp,
    actorName: input.actorName,
    actorRole: input.actorRole,
    category: input.category,
    severity: input.severity,
    moduleId: input.moduleId,
    action: input.action,
    targetEntity: input.targetEntity,
    summary: input.summary,
    ipOrChannel: input.ipOrChannel || 'ERP Governance Console (Server)',
    prevHash,
    entryHash,
    sourceStream: 'governance_chain',
  };

  return [...sortedAsc, evt];
}

function verifyChainIntegrity(
  chain: GovernanceAuditEvent[]
): AuditChainVerificationResult {
  const sortedAsc = [...chain].sort((a, b) => a.seqNumber - b.seqNumber);
  let expectedPrev = GENESIS_HASH;
  let verifiedCount = 0;
  let brokenAtSeq: number | null = null;

  for (const evt of sortedAsc) {
    const recomputed = computeAuditHash({
      seqNumber: evt.seqNumber,
      eventCode: evt.eventCode,
      timestamp: evt.timestamp,
      actorName: evt.actorName,
      category: evt.category,
      action: evt.action,
      targetEntity: evt.targetEntity,
      summary: evt.summary,
      prevHash: evt.prevHash,
    });
    if (evt.prevHash !== expectedPrev || evt.entryHash !== recomputed) {
      brokenAtSeq = evt.seqNumber;
      break;
    }
    expectedPrev = evt.entryHash;
    verifiedCount += 1;
  }

  return {
    checkedAt: new Date().toISOString(),
    totalChainedEvents: sortedAsc.length,
    verifiedCount,
    chainIntact: brokenAtSeq === null,
    brokenAtSeq,
    headHash:
      sortedAsc.length > 0
        ? sortedAsc[sortedAsc.length - 1].entryHash
        : GENESIS_HASH,
  };
}

function createSeedData(
  companyId = getActiveServerCompanyId()
): PersistedPhase08Store {
  const base = createDeltaHorizonSeedData();
  if (companyId === DEFAULT_COMPANY_ID) {
    return base;
  }
  if (companyId === 'cmp-nile-trading') {
    const nvftUsers: ErpUserAccount[] = [
      {
        id: 'usr-nvft-01',
        userCode: 'NVFT-USR-001',
        fullName: 'Sherif Abdelrahman (Sample)',
        email: 's.abdelrahman@nvft-trading.example',
        title: 'Trading Managing Director',
        department: 'Trading Desk',
        roleId: 'super_admin',
        roleName: base.roles[0].name,
        assignedBranches: ['Cairo International Trading Desk'],
        approvalLimitUsd: null,
        aiExecutionCeiling: 'requires_human_approval',
        mfaEnabled: true,
        status: 'active',
        lastActiveAt: new Date().toISOString(),
        createdAt: '2026-11-05T09:00:00Z',
        isDemoData: true,
      },
    ];
    let nvftChain: GovernanceAuditEvent[] = [];
    nvftChain = appendChainedAuditEvent(nvftChain, {
      timestamp: '2026-11-05T09:05:00Z',
      actorName: 'Sherif Abdelrahman',
      actorRole: 'Trading Managing Director',
      category: 'system_security',
      severity: 'info',
      moduleId: 'users_permissions',
      action: 'NVFT_TENANT_ISOLATED',
      targetEntity: 'cmp-nile-trading',
      summary:
        'Initialized isolated governance workspace and audit hash chain for Nile Valley Fresh Trading Co.',
    });
    return { roles: base.roles, users: nvftUsers, auditChain: nvftChain };
  }
  return {
    roles: base.roles,
    users: [],
    auditChain: [],
  };
}

function createDeltaHorizonSeedData(): PersistedPhase08Store {
  const now = new Date().toISOString();

  const roles: RbacRoleDefinition[] = [
    {
      id: 'super_admin',
      code: 'ROLE-SUPER-ADMIN',
      name: 'Managing Director / Super Admin',
      nameAr: 'المدير التنفيذي / مدير النظام',
      description:
        'Unrestricted governance oversight across export operations, approvals, treasury settlements, RBAC administration, and system runtime.',
      approvalLimitUsd: null,
      isSystemProtected: true,
      permissions: [...AVAILABLE_PERMISSIONS],
      updatedAt: now,
    },
    {
      id: 'commercial_manager',
      code: 'ROLE-COMMERCIAL',
      name: 'Commercial & Export Sales Manager',
      nameAr: 'مدير المبيعات والتصدير التجاري',
      description:
        'Manages buyer due diligence, CRM accounts, quotations, confirmed export orders, and catalog specifications up to $250,000.',
      approvalLimitUsd: 250000,
      isSystemProtected: false,
      permissions: AVAILABLE_PERMISSIONS.filter(
        (p) =>
          p.startsWith('overview.') ||
          p.startsWith('commercial.') ||
          p.startsWith('export.docs.read') ||
          p.startsWith('business.reports.')
      ),
      updatedAt: now,
    },
    {
      id: 'qc_compliance_lead',
      code: 'ROLE-QC-COMPLIANCE',
      name: 'QA, MRL & GlobalG.A.P. Compliance Officer',
      nameAr: 'مسؤول الجودة والامتثال وسلامة الغذاء',
      description:
        'Owns receiving QC release gates, MRL residue holds, EU/UK phytosanitary verification, traceability chains, and mock recall drills.',
      approvalLimitUsd: 0,
      isSystemProtected: false,
      permissions: AVAILABLE_PERMISSIONS.filter(
        (p) =>
          p.startsWith('overview.dashboard') ||
          p.startsWith('supply.qc.') ||
          p.startsWith('supply.suppliers.') ||
          p.startsWith('export.compliance.') ||
          p.startsWith('export.docs.') ||
          p === 'admin.audit.read'
      ),
      updatedAt: now,
    },
    {
      id: 'packhouse_ops_lead',
      code: 'ROLE-PACKHOUSE-OPS',
      name: 'Packhouse & Cold-Chain Operations Lead',
      nameAr: 'مدير محطة التعبئة واللوجستيات المبردة',
      description:
        'Oversees raw farm procurement, sorting & carton packing lines, cold-room inventory, and sea reefer / air ULD port gate-in milestones.',
      approvalLimitUsd: 50000,
      isSystemProtected: false,
      permissions: AVAILABLE_PERMISSIONS.filter(
        (p) =>
          p.startsWith('overview.dashboard') ||
          p.startsWith('supply.') ||
          p.startsWith('export.logistics.') ||
          p.startsWith('export.docs.')
      ),
      updatedAt: now,
    },
    {
      id: 'export_finance_controller',
      code: 'ROLE-FINANCE',
      name: 'Export Finance & Costing Controller',
      nameAr: 'المراقب المالي ومحاسبة التصدير',
      description:
        'Controls multi-currency AR/AP ledgers, LC settlements, export rebate claims, double-entry journals, and landed container costing.',
      approvalLimitUsd: 500000,
      isSystemProtected: false,
      permissions: AVAILABLE_PERMISSIONS.filter(
        (p) =>
          p.startsWith('overview.') ||
          p.startsWith('finance.') ||
          p.startsWith('business.') ||
          p === 'admin.audit.read'
      ),
      updatedAt: now,
    },
    {
      id: 'auditor_readonly',
      code: 'ROLE-AUDITOR-RO',
      name: 'Compliance & Financial Auditor (Read-Only)',
      nameAr: 'مراجع امتثال ومالي (قراءة فقط)',
      description:
        'Strictly read-only verification view over compliance traceability, financial journals, reports, and immutable audit trails.',
      approvalLimitUsd: 0,
      isSystemProtected: false,
      permissions: AVAILABLE_PERMISSIONS.filter(
        (p) => p.endsWith('.read') || p === 'admin.audit.read'
      ),
      updatedAt: now,
    },
  ];

  const users: ErpUserAccount[] = [
    {
      id: 'usr-seed-01',
      userCode: 'USR-001',
      fullName: 'H. AbulNaga',
      email: 'h.abulnaga@nilevalley-exports.example',
      title: 'Managing Director',
      department: 'Executive Management',
      roleId: 'super_admin',
      roleName: roles[0].name,
      assignedBranches: [...AVAILABLE_BRANCHES],
      approvalLimitUsd: null,
      aiExecutionCeiling: 'requires_human_approval',
      mfaEnabled: true,
      status: 'active',
      lastActiveAt: now,
      createdAt: '2026-11-01T08:00:00Z',
      isDemoData: true,
    },
    {
      id: 'usr-seed-02',
      userCode: 'USR-002',
      fullName: 'Karim El-Masry (Demo Record)',
      email: 'k.elmasry@nilevalley-exports.example',
      title: 'Head of Export Sales',
      department: 'Commercial & Markets',
      roleId: 'commercial_manager',
      roleName: roles[1].name,
      assignedBranches: ['Cairo Head Office', 'Alexandria Port Branch'],
      approvalLimitUsd: 250000,
      aiExecutionCeiling: 'draft_proposals',
      mfaEnabled: true,
      status: 'active',
      lastActiveAt: '2026-12-02T14:20:00Z',
      createdAt: '2026-11-05T09:30:00Z',
      isDemoData: true,
    },
    {
      id: 'usr-seed-03',
      userCode: 'USR-003',
      fullName: 'Salma Hassan (Demo Record)',
      email: 's.hassan@nilevalley-exports.example',
      title: 'Lead QA & GlobalG.A.P. Officer',
      department: 'Quality & Phytosanitary Compliance',
      roleId: 'qc_compliance_lead',
      roleName: roles[2].name,
      assignedBranches: ['Nubaria Packhouse', 'Sadat Cold-Storage Hub'],
      approvalLimitUsd: 0,
      aiExecutionCeiling: 'draft_proposals',
      mfaEnabled: true,
      status: 'active',
      lastActiveAt: '2026-12-02T16:45:00Z',
      createdAt: '2026-11-06T10:00:00Z',
      isDemoData: true,
    },
    {
      id: 'usr-seed-04',
      userCode: 'USR-004',
      fullName: 'Tarek Mansour (Demo Record)',
      email: 't.mansour@nilevalley-exports.example',
      title: 'Export Finance Controller',
      department: 'Finance & Costing',
      roleId: 'export_finance_controller',
      roleName: roles[4].name,
      assignedBranches: ['Cairo Head Office'],
      approvalLimitUsd: 500000,
      aiExecutionCeiling: 'requires_human_approval',
      mfaEnabled: true,
      status: 'active',
      lastActiveAt: '2026-12-02T17:10:00Z',
      createdAt: '2026-11-08T11:15:00Z',
      isDemoData: true,
    },
    {
      id: 'usr-seed-05',
      userCode: 'USR-005',
      fullName: 'Nadia Youssef (Demo Record)',
      email: 'n.youssef@nilevalley-exports.example',
      title: 'Packhouse & Cold-Chain Supervisor',
      department: 'Packing & Logistics',
      roleId: 'packhouse_ops_lead',
      roleName: roles[3].name,
      assignedBranches: ['Nubaria Packhouse', 'Alexandria Port Branch'],
      approvalLimitUsd: 50000,
      aiExecutionCeiling: 'read_only',
      mfaEnabled: false,
      status: 'invited',
      lastActiveAt: '2026-12-01T12:00:00Z',
      createdAt: '2026-12-01T12:00:00Z',
      isDemoData: true,
    },
  ];

  let auditChain: GovernanceAuditEvent[] = [];
  auditChain = appendChainedAuditEvent(auditChain, {
    timestamp: '2026-11-01T08:05:00Z',
    actorName: 'H. AbulNaga',
    actorRole: 'Managing Director / Super Admin',
    category: 'system_security',
    severity: 'info',
    moduleId: 'users_permissions',
    action: 'RBAC_BASELINE_INITIALIZED',
    targetEntity: 'ROLE-SUPER-ADMIN..ROLE-AUDITOR-RO',
    summary:
      'Initialized 6-role export governance matrix and human-approval ceilings across Cairo, Alexandria, Nubaria, and Sadat branches.',
  });
  auditChain = appendChainedAuditEvent(auditChain, {
    timestamp: '2026-12-01T10:15:00Z',
    actorName: 'Salma Hassan (Demo Record)',
    actorRole: 'QA, MRL & GlobalG.A.P. Compliance Officer',
    category: 'compliance_trace',
    severity: 'warning',
    moduleId: 'compliance_traceability',
    action: 'MRL_LOT_QUARANTINE_ENFORCED',
    targetEntity: 'LOT-2026-1102',
    summary:
      'Enforced quarantine hold on strawberry lot LOT-2026-1102 pending clean re-sampling before air ULD port gate-in.',
  });
  auditChain = appendChainedAuditEvent(auditChain, {
    timestamp: '2026-12-02T11:40:00Z',
    actorName: 'Tarek Mansour (Demo Record)',
    actorRole: 'Export Finance & Costing Controller',
    category: 'finance_control',
    severity: 'info',
    moduleId: 'finance_accounting',
    action: 'DOUBLE_ENTRY_JOURNAL_POSTED',
    targetEntity: 'JV-2026-1001',
    summary:
      'Posted balanced receivable recognition ($16,380 USD) linked to CI-2026-0301 / SHP-2026-501.',
  });
  auditChain = appendChainedAuditEvent(auditChain, {
    timestamp: '2026-12-02T15:30:00Z',
    actorName: 'Hermes Workforce Agent',
    actorRole: 'Backend AI Proposal Service',
    category: 'ai_proposal',
    severity: 'info',
    moduleId: 'ai_workforce',
    action: 'QUOTATION_DRAFT_STAGED',
    targetEntity: 'INQ-2026-101',
    summary:
      'Submitted read-only commercial quotation draft for buyer review inside Tasks & Approvals (zero direct database writes).',
    ipOrChannel: 'Server Hermes Proxy (/api/proposals)',
  });

  return { roles, users, auditChain };
}

async function readStore(): Promise<PersistedPhase08Store> {
  const companyId = getActiveServerCompanyId();
  try {
    const raw = await readScopedStoreFile(STORE_FILE, companyId);
    const parsed = JSON.parse(raw) as Partial<PersistedPhase08Store>;
    const seed = createSeedData(companyId);
    return {
      roles:
        Array.isArray(parsed.roles) && parsed.roles.length > 0
          ? parsed.roles
          : seed.roles,
      users: Array.isArray(parsed.users) ? parsed.users : seed.users,
      auditChain: Array.isArray(parsed.auditChain)
        ? parsed.auditChain
        : seed.auditChain,
    };
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      const seed = createSeedData(companyId);
      await writeStore(seed, companyId);
      return seed;
    }
    throw err;
  }
}

async function writeStore(
  data: PersistedPhase08Store,
  companyId = getActiveServerCompanyId()
): Promise<void> {
  await writeScopedStoreFile(STORE_FILE, JSON.stringify(data, null, 2), companyId);
}

export async function getPhase08Snapshot(): Promise<Phase08Snapshot> {
  const [store, wf] = await Promise.all([
    readStore(),
    getWorkflowEngineSnapshot().catch(() => null),
  ]);

  const chainVerification = verifyChainIntegrity(store.auditChain);

  const workflowMapped: GovernanceAuditEvent[] = (wf?.auditEvents ?? []).map(
    (evt, i) => ({
      id: `wf-${evt.id}`,
      seqNumber: 0,
      eventCode: `WF-AUD-${String(i + 1).padStart(3, '0')}`,
      timestamp: evt.timestampIso,
      actorName: evt.actorLabel,
      actorRole: `Workflow Engine (${evt.source})`,
      category:
        evt.source === 'ai_workforce' ? 'ai_proposal' : 'approval_decision',
      severity:
        evt.eventType === 'approval_rejected' ||
        evt.eventType === 'sla_escalated'
          ? 'warning'
          : 'info',
      moduleId: 'tasks_approvals',
      action: evt.eventType.toUpperCase(),
      targetEntity: evt.referenceCode,
      summary: evt.decisionNote
        ? `${evt.summary} (${evt.decisionNote})`
        : evt.summary,
      ipOrChannel: 'Workflow Engine',
      prevHash: '',
      entryHash: '',
      sourceStream: 'workflow_engine',
    })
  );

  const unifiedAudit = [...store.auditChain, ...workflowMapped].sort((a, b) =>
    b.timestamp.localeCompare(a.timestamp)
  );

  const activeUsers = store.users.filter((u) => u.status === 'active');
  const mfaCount = store.users.filter((u) => u.mfaEnabled).length;

  return {
    roles: store.roles,
    users: store.users,
    auditEvents: unifiedAudit,
    availablePermissions: AVAILABLE_PERMISSIONS,
    availableBranches: AVAILABLE_BRANCHES,
    chainVerification,
    summary: {
      activeUsersCount: activeUsers.length,
      invitedUsersCount: store.users.filter((u) => u.status === 'invited').length,
      suspendedUsersCount: store.users.filter((u) => u.status === 'suspended')
        .length,
      mfaCoveragePct:
        store.users.length > 0
          ? Math.round((mfaCount / store.users.length) * 100)
          : 0,
      rolesCount: store.roles.length,
      totalAuditEventsCount: unifiedAudit.length,
      criticalSecurityEventsCount: unifiedAudit.filter(
        (e) => e.severity === 'critical' || e.severity === 'warning'
      ).length,
      aiProposedActionsCount: unifiedAudit.filter(
        (e) => e.category === 'ai_proposal'
      ).length,
    },
  };
}

export async function inviteErpUser(input: {
  fullName: string;
  email: string;
  title: string;
  department: string;
  roleId: string;
  assignedBranches: string[];
  aiExecutionCeiling: AiExecutionCeiling;
  mfaEnabled: boolean;
  actorName?: string;
}): Promise<{ user: ErpUserAccount; snapshot: Phase08Snapshot }> {
  const fullName = (input.fullName || '').trim();
  const email = (input.email || '').trim().toLowerCase();
  const title = (input.title || '').trim() || 'Operations Specialist';
  const department = (input.department || '').trim() || 'Export Operations';

  if (!fullName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw createHttpError(
      'Full name and a valid corporate email address are required.',
      400,
      'VALIDATION_ERROR'
    );
  }

  const store = await readStore();
  if (store.users.some((u) => u.email.toLowerCase() === email)) {
    throw createHttpError(
      `An ERP user account with email "${email}" already exists.`,
      409,
      'DUPLICATE_EMAIL'
    );
  }

  const role = store.roles.find((r) => r.id === input.roleId);
  if (!role) {
    throw createHttpError(
      `Role "${input.roleId}" was not found.`,
      404,
      'ROLE_NOT_FOUND'
    );
  }

  const validBranches = (
    Array.isArray(input.assignedBranches) ? input.assignedBranches : []
  )
    .map((b) => String(b).trim())
    .filter((b) => AVAILABLE_BRANCHES.includes(b));
  const assignedBranches =
    validBranches.length > 0 ? validBranches : [AVAILABLE_BRANCHES[0]];

  const validCeilings: AiExecutionCeiling[] = [
    'read_only',
    'draft_proposals',
    'requires_human_approval',
  ];
  const aiExecutionCeiling: AiExecutionCeiling = validCeilings.includes(
    input.aiExecutionCeiling
  )
    ? input.aiExecutionCeiling
    : 'draft_proposals';

  const maxNum = store.users.reduce((max, u) => {
    const m = /^USR-(\d+)$/.exec(u.userCode);
    if (!m) return max;
    const val = Number(m[1]);
    return Number.isFinite(val) && val > max ? val : max;
  }, 5);
  const userCode = `USR-${String(maxNum + 1).padStart(3, '0')}`;
  const now = new Date().toISOString();

  const newUser: ErpUserAccount = {
    id: `usr-${crypto.randomUUID().slice(0, 8)}`,
    userCode,
    fullName,
    email,
    title,
    department,
    roleId: role.id,
    roleName: role.name,
    assignedBranches,
    approvalLimitUsd: role.approvalLimitUsd,
    aiExecutionCeiling,
    mfaEnabled: Boolean(input.mfaEnabled),
    status: 'invited',
    lastActiveAt: now,
    createdAt: now,
    isDemoData: false,
  };

  store.users = [newUser, ...store.users];
  const isHighPrivilege =
    role.id === 'super_admin' || role.id === 'export_finance_controller';

  store.auditChain = appendChainedAuditEvent(store.auditChain, {
    actorName: (input.actorName || '').trim() || 'H. AbulNaga',
    actorRole: 'Managing Director / Super Admin',
    category: 'user_lifecycle',
    severity: isHighPrivilege ? 'warning' : 'info',
    moduleId: 'users_permissions',
    action: 'ERP_USER_INVITED',
    targetEntity: `${userCode} (${email})`,
    summary: `Invited ${fullName} with role ${role.name} across ${assignedBranches.join(', ')} (AI ceiling: ${aiExecutionCeiling}).`,
  });

  if (isHighPrivilege) {
    await createCustomApprovalRequest({
      title: `Privileged Role Assignment Review: ${fullName}`,
      workflowRuleId: 'rule-quote-release',
      priority: 'high',
      requestedBy: (input.actorName || '').trim() || 'RBAC Administrator',
      summary: `Invited ${fullName} (${email}) with privileged role "${role.name}". Secondary executive verification required.`,
      amountDisplay:
        role.approvalLimitUsd === null
          ? 'Unlimited Ceiling'
          : `$${role.approvalLimitUsd.toLocaleString('en-US')}`,
      linkedModuleId: 'users_permissions',
      referenceCode: userCode,
    });
  }

  await writeStore(store);
  return { user: newUser, snapshot: await getPhase08Snapshot() };
}

export async function updateErpUser(
  userId: string,
  input: {
    roleId?: string;
    status?: ErpUserStatus;
    assignedBranches?: string[];
    aiExecutionCeiling?: AiExecutionCeiling;
    mfaEnabled?: boolean;
    actorName?: string;
  }
): Promise<{ user: ErpUserAccount; snapshot: Phase08Snapshot }> {
  const store = await readStore();
  const idx = store.users.findIndex((u) => u.id === userId);
  if (idx < 0) {
    throw createHttpError('ERP user account not found.', 404, 'USER_NOT_FOUND');
  }

  const existing = store.users[idx];
  const nextRoleId = input.roleId ?? existing.roleId;
  const nextRole = store.roles.find((r) => r.id === nextRoleId);
  if (!nextRole) {
    throw createHttpError(
      `Role "${nextRoleId}" was not found.`,
      404,
      'ROLE_NOT_FOUND'
    );
  }

  const validStatuses: ErpUserStatus[] = ['active', 'invited', 'suspended'];
  const nextStatus: ErpUserStatus =
    input.status && validStatuses.includes(input.status)
      ? input.status
      : existing.status;

  // Enforce last-active Super Admin lockout protection
  if (existing.roleId === 'super_admin' && existing.status === 'active') {
    const demotingOrDisabling =
      nextRole.id !== 'super_admin' || nextStatus !== 'active';
    if (demotingOrDisabling) {
      const otherActiveSuperAdmins = store.users.filter(
        (u) =>
          u.id !== existing.id &&
          u.roleId === 'super_admin' &&
          u.status === 'active'
      );
      if (otherActiveSuperAdmins.length === 0) {
        throw createHttpError(
          'Lockout guard: cannot suspend or demote the last active Super Admin.',
          409,
          'LAST_ADMIN_PROTECTED'
        );
      }
    }
  }

  const nextBranches = Array.isArray(input.assignedBranches)
    ? input.assignedBranches
        .map((b) => String(b).trim())
        .filter((b) => AVAILABLE_BRANCHES.includes(b))
    : existing.assignedBranches;

  const validCeilings: AiExecutionCeiling[] = [
    'read_only',
    'draft_proposals',
    'requires_human_approval',
  ];
  const nextCeiling: AiExecutionCeiling =
    input.aiExecutionCeiling && validCeilings.includes(input.aiExecutionCeiling)
      ? input.aiExecutionCeiling
      : existing.aiExecutionCeiling;

  const updated: ErpUserAccount = {
    ...existing,
    roleId: nextRole.id,
    roleName: nextRole.name,
    approvalLimitUsd: nextRole.approvalLimitUsd,
    status: nextStatus,
    assignedBranches:
      nextBranches.length > 0 ? nextBranches : existing.assignedBranches,
    aiExecutionCeiling: nextCeiling,
    mfaEnabled:
      typeof input.mfaEnabled === 'boolean'
        ? input.mfaEnabled
        : existing.mfaEnabled,
    lastActiveAt: new Date().toISOString(),
  };

  store.users[idx] = updated;

  const elevatedToAdmin =
    existing.roleId !== nextRole.id &&
    (nextRole.id === 'super_admin' ||
      nextRole.id === 'export_finance_controller');

  store.auditChain = appendChainedAuditEvent(store.auditChain, {
    actorName: (input.actorName || '').trim() || 'H. AbulNaga',
    actorRole: 'Managing Director / Super Admin',
    category:
      existing.roleId !== nextRole.id ? 'rbac_change' : 'user_lifecycle',
    severity:
      nextStatus === 'suspended' || elevatedToAdmin ? 'warning' : 'info',
    moduleId: 'users_permissions',
    action: 'ERP_USER_UPDATED',
    targetEntity: `${updated.userCode} (${updated.email})`,
    summary: `Updated ${updated.fullName}: role=${nextRole.code}, status=${nextStatus}, MFA=${updated.mfaEnabled ? 'ON' : 'OFF'}, AI=${nextCeiling}.`,
  });

  if (elevatedToAdmin) {
    await createCustomApprovalRequest({
      title: `Privilege Escalation Review: ${updated.fullName}`,
      workflowRuleId: 'rule-quote-release',
      priority: 'high',
      requestedBy: (input.actorName || '').trim() || 'RBAC Administrator',
      summary: `Role escalated from ${existing.roleName} to ${nextRole.name} for ${updated.userCode}.`,
      amountDisplay:
        nextRole.approvalLimitUsd === null
          ? 'Unlimited Ceiling'
          : `$${nextRole.approvalLimitUsd.toLocaleString('en-US')}`,
      linkedModuleId: 'users_permissions',
      referenceCode: updated.userCode,
    });
  }

  await writeStore(store);
  return { user: updated, snapshot: await getPhase08Snapshot() };
}

export async function updateRoleDefinition(
  roleId: string,
  input: {
    permissions?: string[];
    approvalLimitUsd?: number | null;
    actorName?: string;
  }
): Promise<{ role: RbacRoleDefinition; snapshot: Phase08Snapshot }> {
  const store = await readStore();
  const idx = store.roles.findIndex((r) => r.id === roleId);
  if (idx < 0) {
    throw createHttpError(`Role "${roleId}" not found.`, 404, 'ROLE_NOT_FOUND');
  }

  const current = store.roles[idx];
  let nextPermissions = current.permissions;
  if (Array.isArray(input.permissions)) {
    const cleaned = Array.from(
      new Set(input.permissions.map((p) => String(p).trim()).filter(Boolean))
    );
    const invalid = cleaned.filter((p) => !AVAILABLE_PERMISSIONS.includes(p));
    if (invalid.length > 0) {
      throw createHttpError(
        `Unknown permission keys: ${invalid.join(', ')}`,
        400,
        'VALIDATION_ERROR'
      );
    }
    if (current.isSystemProtected) {
      const missingCore = CORE_SUPER_ADMIN_PERMISSIONS.filter(
        (reqPerm) => !cleaned.includes(reqPerm)
      );
      if (missingCore.length > 0) {
        throw createHttpError(
          `Super Admin role must retain core governance permissions: ${missingCore.join(', ')}`,
          409,
          'IMMUTABLE_SUPER_ADMIN_GUARD'
        );
      }
    }
    nextPermissions = cleaned.sort();
  }

  let nextLimit = current.approvalLimitUsd;
  if (input.approvalLimitUsd !== undefined) {
    if (input.approvalLimitUsd === null) {
      nextLimit = null;
    } else if (
      typeof input.approvalLimitUsd === 'number' &&
      Number.isFinite(input.approvalLimitUsd) &&
      input.approvalLimitUsd >= 0
    ) {
      nextLimit = Math.round(input.approvalLimitUsd);
    } else {
      throw createHttpError(
        'Approval limit must be null (unlimited) or a non-negative USD number.',
        400,
        'VALIDATION_ERROR'
      );
    }
  }

  const updatedRole: RbacRoleDefinition = {
    ...current,
    permissions: nextPermissions,
    approvalLimitUsd: nextLimit,
    updatedAt: new Date().toISOString(),
  };
  store.roles[idx] = updatedRole;

  // Sync updated ceiling onto assigned users
  store.users = store.users.map((u) =>
    u.roleId === updatedRole.id
      ? {
          ...u,
          roleName: updatedRole.name,
          approvalLimitUsd: updatedRole.approvalLimitUsd,
        }
      : u
  );

  store.auditChain = appendChainedAuditEvent(store.auditChain, {
    actorName: (input.actorName || '').trim() || 'H. AbulNaga',
    actorRole: 'Managing Director / Super Admin',
    category: 'rbac_change',
    severity: 'warning',
    moduleId: 'users_permissions',
    action: 'ROLE_POLICY_UPDATED',
    targetEntity: updatedRole.code,
    summary: `Updated ${updatedRole.name}: ${updatedRole.permissions.length} permission scopes, approval ceiling ${updatedRole.approvalLimitUsd === null ? 'Unlimited' : `$${updatedRole.approvalLimitUsd.toLocaleString('en-US')}`}.`,
  });

  await writeStore(store);
  return { role: updatedRole, snapshot: await getPhase08Snapshot() };
}

export async function recordComplianceAttestation(input: {
  actorName: string;
  summary: string;
  moduleId?: ModuleId;
}): Promise<Phase08Snapshot> {
  const actorName = (input.actorName || '').trim() || 'Compliance Auditor';
  const summary = (input.summary || '').trim();
  if (!summary) {
    throw createHttpError(
      'Attestation note summary is required.',
      400,
      'VALIDATION_ERROR'
    );
  }

  const store = await readStore();
  store.auditChain = appendChainedAuditEvent(store.auditChain, {
    actorName,
    actorRole: 'Governance & Audit Sign-Off',
    category: 'system_security',
    severity: 'info',
    moduleId: input.moduleId || 'audit_logs',
    action: 'COMPLIANCE_SNAPSHOT_ATTESTED',
    targetEntity: `CHAIN-SEQ-${store.auditChain.length + 1}`,
    summary,
  });

  await writeStore(store);
  return getPhase08Snapshot();
}

export async function verifyGovernanceAuditChain(): Promise<AuditChainVerificationResult> {
  const store = await readStore();
  return verifyChainIntegrity(store.auditChain);
}

export async function generatePhase08Advisory(
  moduleId: 'users_permissions' | 'audit_logs',
  dataScope: DataClassificationMode = 'test_data'
): Promise<Phase08AiAdvisory> {
  const [snapshot, runtime] = await Promise.all([
    getPhase08Snapshot(),
    getSystemRuntimeSettingsPayload(),
  ]);

  const aiRes = await callHermesBackend({
    feature: 'chat_completions',
    dataScope,
    systemPrompt:
      'You are the Enterprise RBAC Governance & Security Audit Advisor inside Smart AI Trader. Provide strictly read-only analytical guidance based ONLY on supplied Phase 08 user roles, MFA coverage, AI execution ceilings, and hash-chained audit logs. Return ONLY JSON with keys: summary (string), risks (string[] max 4), recommendations (string[] max 4).',
    userPrompt: JSON.stringify({
      moduleId,
      summary: snapshot.summary,
      chainIntact: snapshot.chainVerification.chainIntact,
      usersWithoutMfa: snapshot.users
        .filter((u) => !u.mfaEnabled && u.status !== 'suspended')
        .map((u) => ({ userCode: u.userCode, role: u.roleId, status: u.status })),
      recentCriticalOrWarningEvents: snapshot.auditEvents
        .filter((e) => e.severity !== 'info')
        .slice(0, 5)
        .map((e) => ({
          eventCode: e.eventCode,
          action: e.action,
          target: e.targetEntity,
        })),
    }),
    sessionId: `phase08-advisory:${moduleId}`,
    responseFormatJson: true,
  });

  let parsed: {
    summary?: string;
    risks?: unknown;
    recommendations?: unknown;
  } = {};
  try {
    parsed = JSON.parse(aiRes.text || '{}') as typeof parsed;
  } catch {
    parsed = {
      summary:
        aiRes.text ||
        'Governance posture analyzed across active RBAC roles and audit log chains.',
      risks: [],
      recommendations: [],
    };
  }

  return {
    moduleId,
    generatedAt: new Date().toISOString(),
    providerLabel: runtime.effective.activeAiLabel,
    summary:
      typeof parsed.summary === 'string' && parsed.summary.trim()
        ? parsed.summary.trim()
        : `${snapshot.summary.activeUsersCount} active users (${snapshot.summary.mfaCoveragePct}% MFA); audit chain intact across ${snapshot.chainVerification.verifiedCount} sealed entries.`,
    risks: Array.isArray(parsed.risks)
      ? parsed.risks.map((x) => String(x).trim()).filter(Boolean).slice(0, 4)
      : [],
    recommendations: Array.isArray(parsed.recommendations)
      ? parsed.recommendations
          .map((x) => String(x).trim())
          .filter(Boolean)
          .slice(0, 4)
      : [],
  };
}
