import crypto from 'node:crypto';
import {
  DEFAULT_COMPANY_ID,
  getActiveServerCompanyId,
  readScopedStoreFile,
  writeScopedStoreFile,
} from './companyScope';
import {
  ApprovalDecisionAction,
  ApprovalStageStep,
  ApprovalWorkflowRule,
  CustomApprovalRequest,
  TaskAssignmentRecord,
  TaskAssignmentStatus,
  UnifiedApprovalItem,
  WorkflowAuditEvent,
  WorkflowDomainCategory,
  WorkflowEngineSnapshot,
  WorkflowPriority,
  WorkflowTriageAdvisory,
} from '../src/types/workflow';
import { ModuleId } from '../src/types/navigation';
import { DataClassificationMode } from '../src/types/hermes';
import {
  approveStagedEdit,
  cancelStagedEdit,
  readCompanyProfilesStore,
} from './companyProfilesStore';
import { readInquiriesStore, saveInquiryRecordDirect } from './inquiriesStore';
import {
  decideAgentTaskRun,
  getPhase07State,
  triggerAutomationWorkflow,
} from './phase07Store';
import { approveInquiryQuotation } from './pricingQuotationEngine';
import { evaluatePricingReadiness } from './sellableItemsStore';
import { callHermesBackend } from './hermesClient';
import { getSystemRuntimeSettingsPayload } from './systemSettingsStore';

const STORE_FILE = 'workflow-engine.json';

const PROTOTYPE_NOTICE =
  'Approval stamps and operational tasks are persisted in the single-user prototype workspace (role-based multi-user SSO auth is not enforced yet).';

interface PersistedWorkflowStore {
  rules: ApprovalWorkflowRule[];
  customApprovals: CustomApprovalRequest[];
  tasks: TaskAssignmentRecord[];
  auditEvents: WorkflowAuditEvent[];
  lastTriage: WorkflowTriageAdvisory | null;
}

const VALID_CATEGORIES: WorkflowDomainCategory[] = [
  'commercial_quotation',
  'ai_workforce',
  'company_profile',
  'procurement_sourcing',
  'due_diligence',
  'cold_chain_ops',
];

const VALID_PRIORITIES: WorkflowPriority[] = ['low', 'medium', 'high', 'urgent'];

const VALID_TASK_STATUSES: TaskAssignmentStatus[] = [
  'open',
  'in_progress',
  'blocked',
  'completed',
];

const VALID_MODULE_IDS: ModuleId[] = [
  'executive_dashboard',
  'tasks_approvals',
  'crm_customers',
  'sales_export_orders',
  'products_catalog',
  'markets_pricing',
  'lg_due_diligence',
  'farms_suppliers',
  'procurement_sourcing',
  'receiving_qc',
  'packing_house_production',
  'inventory_warehousing',
  'export_documentation',
  'shipping_logistics',
  'compliance_traceability',
  'finance_accounting',
  'costing_profitability',
  'reports_analytics',
  'ai_workforce',
  'company_settings',
  'users_permissions',
  'audit_logs',
];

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

function addDaysIsoDate(offsetDays: number): string {
  const d = new Date(Date.now() + offsetDays * 86400_000);
  return d.toISOString().slice(0, 10);
}

function createSeedData(
  companyId = getActiveServerCompanyId()
): PersistedWorkflowStore {
  const base = createDeltaHorizonSeedData();
  if (companyId === DEFAULT_COMPANY_ID) {
    return base;
  }
  if (companyId === 'cmp-nile-trading') {
    const now = new Date().toISOString();
    return {
      rules: base.rules,
      customApprovals: [],
      tasks: [
        {
          id: 'tsk-nvft-201',
          taskCode: 'NVFT-TSK-201',
          title: 'Confirm Assiut Co-op Finished-Packed Inspection for PO-2026-508',
          category: 'procurement_sourcing',
          assigneeName: 'Sherif Abdelrahman',
          assigneeRole: 'Trading Desk Lead',
          priority: 'high',
          status: 'open',
          dueDate: addDaysIsoDate(2),
          isOverdue: false,
          escalatedAt: null,
          linkedModuleId: 'procurement_sourcing',
          linkedRecordRef: 'PO-2026-508',
          notes: 'Verify 50 MT packed pomegranates lot readiness prior to Dekheila gate-in.',
          createdAt: now,
          updatedAt: now,
        },
      ],
      auditEvents: [],
      lastTriage: null,
    };
  }
  return {
    rules: base.rules,
    customApprovals: [],
    tasks: [],
    auditEvents: [],
    lastTriage: null,
  };
}

function createDeltaHorizonSeedData(): PersistedWorkflowStore {
  const now = new Date().toISOString();
  return {
    rules: [
      {
        id: 'rule-quote-release',
        code: 'WF-RULE-QUOTE-01',
        name: 'Commercial Quotation Release Gate',
        nameAr: 'بوابة اعتماد وإصدار عروض الأسعار التجارية',
        category: 'commercial_quotation',
        enabled: true,
        triggerCondition:
          'Requires complete Incoterm cost inputs, calculated pricing in code, and non-empty commercial text before locking v1/v2 snapshots.',
        triggerConditionAr:
          'يشترط اكتمال مدخلات شروط التسليم وحساب السعر برمجياً ونص العرض قبل قفل النسخة المعتمدة.',
        requiresNoteOnReject: true,
        steps: [
          {
            stepOrder: 1,
            roleLabel: 'Export Commercial Manager',
            roleLabelAr: 'مدير المبيعات التصديرية',
            thresholdNote: 'All buyer quotations & proforma offers',
            slaHours: 12,
          },
        ],
        updatedAt: now,
      },
      {
        id: 'rule-ai-draft',
        code: 'WF-RULE-AI-02',
        name: 'AI Workforce Action Sign-Off Gate',
        nameAr: 'بوابة المراجعة البشرية لمخرجات وكلاء الذكاء الاصطناعي',
        category: 'ai_workforce',
        enabled: true,
        triggerCondition:
          'Mandatory single-step human approval before any AI specialist draft transitions to ERP operational channels.',
        triggerConditionAr:
          'اعتماد بشري إلزامي قبل تحويل أي مسودة من وكلاء الذكاء الاصطناعي إلى قنوات التنفيذ.',
        requiresNoteOnReject: true,
        steps: [
          {
            stepOrder: 1,
            roleLabel: 'Export Desk Supervisor',
            roleLabelAr: 'مشرف مكتب التصدير',
            thresholdNote: 'All AI Workforce runs & proposals',
            slaHours: 8,
          },
        ],
        updatedAt: now,
      },
      {
        id: 'rule-po-procurement',
        code: 'WF-RULE-PROC-03',
        name: 'Grower & Packhouse PO Multi-Stage Gate',
        nameAr: 'الاعتماد متعدد المراحل لأوامر شراء المزارع ومحطات التعبئة',
        category: 'procurement_sourcing',
        enabled: true,
        triggerCondition:
          'Multi-stage review covering QA GGN/MRL clearance first, followed by Finance Director commitment sign-off.',
        triggerConditionAr:
          'مراجعة على مرحلتين: تحقق الجودة من شهادة GGN ومتبقيات المبيدات أولاً، ثم اعتماد المدير المالي.',
        requiresNoteOnReject: true,
        steps: [
          {
            stepOrder: 1,
            roleLabel: 'QA & Phytosanitary Compliance Lead',
            roleLabelAr: 'مسؤول الجودة والحجر الزراعي',
            thresholdNote: 'Verify active GlobalG.A.P. & pre-harvest MRL clearance',
            slaHours: 24,
          },
          {
            stepOrder: 2,
            roleLabel: 'Finance & Treasury Director',
            roleLabelAr: 'المدير المالي والخزانة',
            thresholdNote: 'Authorize advance grower deposit & FX exposure',
            slaHours: 24,
          },
        ],
        updatedAt: now,
      },
      {
        id: 'rule-dd-waiver',
        code: 'WF-RULE-DD-04',
        name: 'High-Risk Buyer Credit & Due Diligence Gate',
        nameAr: 'بوابة المخاطر والائتمان للمشترين مرتفعي المخاطر',
        category: 'due_diligence',
        enabled: true,
        triggerCondition:
          'Two-stage executive approval when onboarding a buyer on CAD/open-account terms without full registry verification.',
        triggerConditionAr:
          'اعتماد تنفيذي من مرحلتين عند فتح حد ائتماني لمستورد بسجل غير مكتمل.',
        requiresNoteOnReject: true,
        steps: [
          {
            stepOrder: 1,
            roleLabel: 'Due Diligence Analyst',
            roleLabelAr: 'محلل الفحص النافي للجهالة',
            thresholdNote: 'Verify trade registry & beneficial ownership evidence',
            slaHours: 24,
          },
          {
            stepOrder: 2,
            roleLabel: 'General Export Director',
            roleLabelAr: 'المدير العام للتصدير',
            thresholdNote: 'Sign off payment term & credit exposure ceiling',
            slaHours: 48,
          },
        ],
        updatedAt: now,
      },
    ],
    customApprovals: [
      {
        id: 'apr-cust-seed-01',
        referenceCode: 'PO-2026-041',
        title: 'Nile Delta Valencia Lot Commitment — Packhouse Advance (120 MT)',
        category: 'procurement_sourcing',
        workflowRuleId: 'rule-po-procurement',
        workflowRuleName: 'Grower & Packhouse PO Multi-Stage Gate',
        priority: 'high',
        requestedBy: 'Sourcing Operations',
        summary:
          'Reserve Class I Valencia lots (GGN 4063061890124) with 25% grower advance for EU Rotterdam & Hamburg weekly sailings.',
        amountDisplay: '$54,600 USD',
        linkedModuleId: 'procurement_sourcing',
        currentStepOrder: 1,
        totalSteps: 2,
        steps: [
          {
            stepOrder: 1,
            roleLabel: 'QA & Phytosanitary Compliance Lead',
            roleLabelAr: 'مسؤول الجودة والحجر الزراعي',
            thresholdNote: 'Verify active GlobalG.A.P. & pre-harvest MRL clearance',
            slaHours: 24,
            completedAt: null,
            decidedBy: null,
            decisionNote: null,
          },
          {
            stepOrder: 2,
            roleLabel: 'Finance & Treasury Director',
            roleLabelAr: 'المدير المالي والخزانة',
            thresholdNote: 'Authorize advance grower deposit & FX exposure',
            slaHours: 24,
            completedAt: null,
            decidedBy: null,
            decisionNote: null,
          },
        ],
        status: 'pending_approval',
        reviewerNote: null,
        createdAt: new Date(Date.now() - 6 * 3600_000).toISOString(),
        updatedAt: new Date(Date.now() - 6 * 3600_000).toISOString(),
        decidedAt: null,
      },
    ],
    tasks: [
      {
        id: 'tsk-seed-01',
        taskCode: 'TSK-2026-101',
        title: 'Attach EU MRL Multi-Residue Lab Clearance for Citrus Lot V-18',
        category: 'cold_chain_ops',
        assigneeName: 'Salma El-Sherif',
        assigneeRole: 'QA & Lab Coordinator',
        priority: 'urgent',
        status: 'open',
        dueDate: addDaysIsoDate(-1),
        isOverdue: true,
        escalatedAt: null,
        linkedModuleId: 'receiving_qc',
        linkedRecordRef: 'LOT-VAL-2026-18',
        notes: 'Lab accredited certificate required prior to phytosanitary inspection booking.',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'tsk-seed-02',
        taskCode: 'TSK-2026-102',
        title: 'Verify Confirmed Freight Quote for 40ft HC Reefer Alexandria -> Rotterdam',
        category: 'commercial_quotation',
        assigneeName: 'Karim Nabil',
        assigneeRole: 'Export Logistics Lead',
        priority: 'high',
        status: 'in_progress',
        dueDate: addDaysIsoDate(1),
        isOverdue: false,
        escalatedAt: null,
        linkedModuleId: 'sales_export_orders',
        linkedRecordRef: 'CORRIDOR-EG-NL',
        notes: 'Ensure carrier BAF surcharge validity matches 14-day quotation window.',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'tsk-seed-03',
        taskCode: 'TSK-2026-103',
        title: 'Complete Port Destination Documentary Checklist for UK Citrus',
        category: 'due_diligence',
        assigneeName: 'Tarek El-Masry',
        assigneeRole: 'Commercial Account Lead',
        priority: 'medium',
        status: 'open',
        dueDate: addDaysIsoDate(3),
        isOverdue: false,
        escalatedAt: null,
        linkedModuleId: 'buyer_due_diligence',
        linkedRecordRef: 'EU-UK-DOC-SET',
        notes: 'Confirm IPAFFS pre-notification and EUR.1 movement certificate fields.',
        createdAt: now,
        updatedAt: now,
      },
    ],
    auditEvents: [],
    lastTriage: null,
  };
}

async function readStore(): Promise<PersistedWorkflowStore> {
  const companyId = getActiveServerCompanyId();
  try {
    const raw = await readScopedStoreFile(STORE_FILE, companyId);
    const parsed = JSON.parse(raw) as Partial<PersistedWorkflowStore>;
    const seed = createSeedData(companyId);
    return {
      rules:
        Array.isArray(parsed.rules) && parsed.rules.length > 0
          ? parsed.rules
          : seed.rules,
      customApprovals: Array.isArray(parsed.customApprovals)
        ? parsed.customApprovals
        : seed.customApprovals,
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : seed.tasks,
      auditEvents: Array.isArray(parsed.auditEvents) ? parsed.auditEvents : [],
      lastTriage: parsed.lastTriage ?? null,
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
  data: PersistedWorkflowStore,
  companyId = getActiveServerCompanyId()
): Promise<void> {
  await writeScopedStoreFile(STORE_FILE, JSON.stringify(data, null, 2), companyId);
}

function appendAuditEvent(
  data: PersistedWorkflowStore,
  event: Omit<WorkflowAuditEvent, 'id' | 'timestampIso' | 'prototypeNotice'>
): void {
  const entry: WorkflowAuditEvent = {
    id: `aud-${crypto.randomUUID().slice(0, 10)}`,
    timestampIso: new Date().toISOString(),
    prototypeNotice: PROTOTYPE_NOTICE,
    ...event,
  };
  data.auditEvents = [entry, ...data.auditEvents].slice(0, 120);
}

function computeIsDateOverdue(dueDate: string, status: TaskAssignmentStatus): boolean {
  if (status === 'completed') return false;
  const today = new Date().toISOString().slice(0, 10);
  return Boolean(dueDate && dueDate < today);
}

function computeSlaRemainingHours(
  createdAtIso: string,
  slaHours: number | undefined,
  terminal: boolean
): { slaHoursRemaining: number | null; isOverdue: boolean } {
  if (terminal || !slaHours || !Number.isFinite(slaHours)) {
    return { slaHoursRemaining: null, isOverdue: false };
  }
  const createdMs = Date.parse(createdAtIso);
  if (!Number.isFinite(createdMs)) {
    return { slaHoursRemaining: null, isOverdue: false };
  }
  const elapsedHours = (Date.now() - createdMs) / 3600_000;
  const remaining = Math.round((slaHours - elapsedHours) * 10) / 10;
  return {
    slaHoursRemaining: remaining,
    isOverdue: remaining < 0,
  };
}

export async function getWorkflowEngineSnapshot(): Promise<WorkflowEngineSnapshot> {
  const [store, inquiries, profilesSnapshot, phase07] = await Promise.all([
    readStore(),
    readInquiriesStore(),
    readCompanyProfilesStore(),
    getPhase07State(),
  ]);

  const quoteRule = store.rules.find((r) => r.category === 'commercial_quotation');
  const aiRule = store.rules.find((r) => r.category === 'ai_workforce');
  const unifiedApprovals: UnifiedApprovalItem[] = [];

  // 1. Live Buyer Inquiries / Quotations from Phase 1 engine
  for (const inq of inquiries) {
    const readiness = evaluatePricingReadiness(inq);
    const blockers: string[] = [];
    if (!inq.offeredItem) {
      blockers.push('Missing offered sellable catalog item');
    }
    if (readiness.missingInputs.length > 0) {
      blockers.push(`Missing pricing inputs: ${readiness.missingInputs.join(', ')}`);
    }
    if (!inq.quotationCalculation) {
      blockers.push('Complete price calculation not computed in code');
    }
    if (!inq.quotationDraftText.trim()) {
      blockers.push('Commercial quotation text is empty');
    }

    const isApproved = inq.status === 'approved';
    const isBlocked = !isApproved && blockers.length > 0;
    const status = isApproved
      ? 'approved'
      : isBlocked
        ? 'blocked'
        : 'pending_approval';

    const amountDisplay = inq.quotationCalculation
      ? `${inq.quotationCalculation.reconciledTotalPrice.toLocaleString('en-US', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })} ${inq.quotationCalculation.quoteCurrency} (${inq.quotationCalculation.incoterm})`
      : inq.incoterm
        ? `Pending pricing (${inq.incoterm})`
        : null;

    const slaInfo = computeSlaRemainingHours(
      inq.updatedAt || inq.createdAt,
      quoteRule?.steps[0]?.slaHours ?? 12,
      isApproved
    );

    const buyerLabel = inq.buyerCompany || inq.buyerName || 'Unspecified Buyer';
    const productLabel = inq.productName || inq.offeredItem?.product || 'Produce Lot';

    unifiedApprovals.push({
      id: inq.id,
      source: 'quotation',
      referenceCode: `${inq.inquiryCode} (v${inq.activeQuotationVersion || 1})`,
      title: `${buyerLabel} — ${productLabel}`,
      category: 'commercial_quotation',
      status,
      priority: isBlocked ? 'medium' : 'high',
      requestedBy: inq.exporterCompanyName || 'Export Commercial Desk',
      summary: isApproved
        ? `Approved immutable quotation snapshot (${amountDisplay ?? 'Locked'}).`
        : blockers.length > 0
          ? `Quotation blocked prior to approval: ${blockers[0]}.`
          : `Calculated quotation ready for commercial release approval (${amountDisplay ?? ''}).`,
      amountDisplay,
      blockerReasons: blockers,
      linkedModuleId: 'sales_export_orders',
      currentStepOrder: 1,
      totalSteps: quoteRule?.steps.length ?? 1,
      currentStageRole:
        quoteRule?.steps[0]?.roleLabel ?? 'Export Commercial Manager',
      slaHoursRemaining: slaInfo.slaHoursRemaining,
      isOverdue: slaInfo.isOverdue,
      reviewerNote: null,
      createdAt: inq.createdAt,
      updatedAt: inq.updatedAt,
    });
  }

  // 2. Live AI Workforce Agent Runs from Phase 07 store
  for (const run of phase07.agentRuns) {
    const terminal = run.approvalStatus !== 'pending_approval';
    const slaInfo = computeSlaRemainingHours(
      run.createdAt,
      aiRule?.steps[0]?.slaHours ?? 8,
      terminal
    );

    unifiedApprovals.push({
      id: run.id,
      source: 'ai_workforce',
      referenceCode: run.id.toUpperCase(),
      title: run.proposedActionTitle,
      category: 'ai_workforce',
      status:
        run.approvalStatus === 'approved'
          ? 'approved'
          : run.approvalStatus === 'rejected'
            ? 'rejected'
            : 'pending_approval',
      priority: run.riskNotes.length > 0 ? 'high' : 'medium',
      requestedBy: `${run.agentName} (${run.providerLabel})`,
      summary: `${run.targetContext} — ${run.outputSummary}`.slice(0, 260),
      amountDisplay: run.erpBoundary,
      blockerReasons: [],
      linkedModuleId: 'ai_workforce',
      currentStepOrder: 1,
      totalSteps: aiRule?.steps.length ?? 1,
      currentStageRole: aiRule?.steps[0]?.roleLabel ?? 'Export Desk Supervisor',
      slaHoursRemaining: slaInfo.slaHoursRemaining,
      isOverdue: slaInfo.isOverdue,
      reviewerNote: run.reviewerNote ?? null,
      createdAt: run.createdAt,
      updatedAt: run.reviewedAt ?? run.createdAt,
    });
  }

  // 3. Pending Staged Edits on Confirmed Exporter Profiles
  for (const prof of profilesSnapshot.profiles) {
    if (prof.status === 'confirmed' && prof.stagedEdit) {
      const companyName =
        prof.companyName.status === 'answered' && prof.companyName.value
          ? prof.companyName.value
          : prof.id;
      const slaInfo = computeSlaRemainingHours(prof.stagedEdit.updatedAt, 24, false);
      unifiedApprovals.push({
        id: prof.id,
        source: 'company_profile',
        referenceCode: `PROF-v${prof.version + 1}`,
        title: `Exporter Profile Revision: ${companyName}`,
        category: 'company_profile',
        status: 'pending_approval',
        priority: 'medium',
        requestedBy: 'Company Administration',
        summary: `Staged edit on confirmed company profile (base v${prof.stagedEdit.baseVersion} -> proposed v${prof.version + 1}).`,
        amountDisplay: prof.country.value ? `Origin: ${prof.country.value}` : null,
        blockerReasons: [],
        linkedModuleId: 'company_settings',
        currentStepOrder: 1,
        totalSteps: 1,
        currentStageRole: 'Company Administrator',
        slaHoursRemaining: slaInfo.slaHoursRemaining,
        isOverdue: slaInfo.isOverdue,
        reviewerNote: null,
        createdAt: prof.stagedEdit.startedAt,
        updatedAt: prof.stagedEdit.updatedAt,
      });
    }
  }

  // 4. Custom Multi-Stage Workflow Requests
  for (const cust of store.customApprovals) {
    const terminal = cust.status === 'approved' || cust.status === 'rejected';
    const currentStep =
      cust.steps.find((s) => s.stepOrder === cust.currentStepOrder) ??
      cust.steps[cust.steps.length - 1];
    const slaInfo = computeSlaRemainingHours(
      cust.updatedAt || cust.createdAt,
      currentStep?.slaHours ?? 24,
      terminal
    );

    unifiedApprovals.push({
      id: cust.id,
      source: 'custom_workflow',
      referenceCode: cust.referenceCode,
      title: cust.title,
      category: cust.category,
      status: cust.status,
      priority: cust.priority,
      requestedBy: cust.requestedBy,
      summary: cust.summary,
      amountDisplay: cust.amountDisplay,
      blockerReasons: [],
      linkedModuleId: cust.linkedModuleId,
      currentStepOrder: cust.currentStepOrder,
      totalSteps: cust.totalSteps,
      currentStageRole: currentStep?.roleLabel ?? 'Export Director',
      slaHoursRemaining: slaInfo.slaHoursRemaining,
      isOverdue: slaInfo.isOverdue,
      reviewerNote: cust.reviewerNote,
      createdAt: cust.createdAt,
      updatedAt: cust.updatedAt,
      steps: cust.steps,
    });
  }

  // Sort pending/in_review first, then blocked, then decided by newest updatedAt
  const statusRank = (s: UnifiedApprovalItem['status']): number => {
    if (s === 'in_review') return 0;
    if (s === 'pending_approval') return 1;
    if (s === 'blocked') return 2;
    return 3;
  };
  unifiedApprovals.sort((a, b) => {
    const rankDiff = statusRank(a.status) - statusRank(b.status);
    if (rankDiff !== 0) return rankDiff;
    return b.updatedAt.localeCompare(a.updatedAt);
  });

  const normalizedTasks: TaskAssignmentRecord[] = store.tasks.map((t) => ({
    ...t,
    isOverdue: computeIsDateOverdue(t.dueDate, t.status),
  }));

  const pendingApprovalsCount = unifiedApprovals.filter(
    (a) => a.status === 'pending_approval' || a.status === 'in_review'
  ).length;
  const blockedCount = unifiedApprovals.filter(
    (a) => a.status === 'blocked'
  ).length;
  const decidedTotalCount = unifiedApprovals.filter(
    (a) => a.status === 'approved' || a.status === 'rejected'
  ).length;
  const openTasksCount = normalizedTasks.filter(
    (t) => t.status !== 'completed'
  ).length;
  const overdueCount =
    normalizedTasks.filter((t) => t.isOverdue).length +
    unifiedApprovals.filter(
      (a) =>
        a.isOverdue &&
        (a.status === 'pending_approval' || a.status === 'in_review')
    ).length;
  const activeRulesCount = store.rules.filter((r) => r.enabled).length;

  return {
    summary: {
      pendingApprovalsCount,
      blockedCount,
      openTasksCount,
      overdueCount,
      decidedTotalCount,
      activeRulesCount,
    },
    rules: store.rules,
    approvals: unifiedApprovals,
    tasks: normalizedTasks,
    auditEvents: store.auditEvents,
    lastTriage: store.lastTriage,
    prototypeNotice: PROTOTYPE_NOTICE,
  };
}

export async function createWorkflowRule(input: {
  name: string;
  nameAr?: string;
  category: WorkflowDomainCategory;
  triggerCondition: string;
  firstRoleLabel: string;
  secondRoleLabel?: string;
  slaHours?: number;
}): Promise<WorkflowEngineSnapshot> {
  const name = (input.name || '').trim();
  const triggerCondition = (input.triggerCondition || '').trim();
  const firstRole = (input.firstRoleLabel || '').trim();
  const secondRole = (input.secondRoleLabel || '').trim();

  if (!name || !triggerCondition || !firstRole) {
    throw createHttpError(
      'Rule name, trigger condition, and primary approver role are required.',
      400,
      'VALIDATION_ERROR'
    );
  }

  const category = VALID_CATEGORIES.includes(input.category)
    ? input.category
    : 'commercial_quotation';
  const slaHours =
    typeof input.slaHours === 'number' &&
    Number.isFinite(input.slaHours) &&
    input.slaHours >= 1 &&
    input.slaHours <= 720
      ? Math.round(input.slaHours)
      : 24;

  const steps: ApprovalStageStep[] = [
    {
      stepOrder: 1,
      roleLabel: firstRole,
      roleLabelAr: firstRole,
      thresholdNote: 'Stage 1 Mandatory Verification',
      slaHours,
    },
  ];
  if (secondRole) {
    steps.push({
      stepOrder: 2,
      roleLabel: secondRole,
      roleLabelAr: secondRole,
      thresholdNote: 'Stage 2 Final Authorization',
      slaHours,
    });
  }

  const data = await readStore();
  const code = `WF-RULE-${String(data.rules.length + 1).padStart(2, '0')}`;
  const created: ApprovalWorkflowRule = {
    id: `rule-${crypto.randomUUID().slice(0, 8)}`,
    code,
    name,
    nameAr: (input.nameAr || '').trim() || name,
    category,
    enabled: true,
    triggerCondition,
    triggerConditionAr: triggerCondition,
    requiresNoteOnReject: true,
    steps,
    updatedAt: new Date().toISOString(),
  };

  data.rules = [created, ...data.rules];
  appendAuditEvent(data, {
    actorLabel: 'Export Operations Admin',
    eventType: 'rule_updated',
    source: 'rule',
    referenceCode: code,
    summary: `Created ${steps.length}-stage approval rule "${name}".`,
    decisionNote: null,
  });

  await writeStore(data);
  return getWorkflowEngineSnapshot();
}

export async function updateWorkflowRule(
  ruleId: string,
  patch: { enabled?: boolean; slaHours?: number }
): Promise<WorkflowEngineSnapshot> {
  const data = await readStore();
  const idx = data.rules.findIndex((r) => r.id === ruleId);
  if (idx < 0) {
    throw createHttpError('Approval workflow rule not found.', 404, 'RULE_NOT_FOUND');
  }

  const current = data.rules[idx];
  let nextSteps = current.steps;
  if (
    typeof patch.slaHours === 'number' &&
    Number.isFinite(patch.slaHours) &&
    patch.slaHours >= 1 &&
    patch.slaHours <= 720
  ) {
    const cleanSla = Math.round(patch.slaHours);
    nextSteps = current.steps.map((s) => ({ ...s, slaHours: cleanSla }));
  }

  const nextEnabled =
    typeof patch.enabled === 'boolean' ? patch.enabled : current.enabled;

  data.rules[idx] = {
    ...current,
    enabled: nextEnabled,
    steps: nextSteps,
    updatedAt: new Date().toISOString(),
  };

  appendAuditEvent(data, {
    actorLabel: 'Export Operations Admin',
    eventType: 'rule_updated',
    source: 'rule',
    referenceCode: current.code,
    summary: `Updated rule "${current.name}" (enabled=${nextEnabled}).`,
    decisionNote: null,
  });

  await writeStore(data);
  return getWorkflowEngineSnapshot();
}

export async function createCustomApprovalRequest(input: {
  title: string;
  workflowRuleId: string;
  priority?: WorkflowPriority;
  requestedBy?: string;
  summary: string;
  amountDisplay?: string;
  linkedModuleId?: ModuleId;
  referenceCode?: string;
}): Promise<WorkflowEngineSnapshot> {
  const title = (input.title || '').trim();
  const summary = (input.summary || '').trim();
  if (!title || !summary) {
    throw createHttpError(
      'Approval title and operational summary are required.',
      400,
      'VALIDATION_ERROR'
    );
  }

  const data = await readStore();
  const rule = data.rules.find((r) => r.id === input.workflowRuleId);
  if (!rule) {
    throw createHttpError('Selected workflow rule not found.', 404, 'RULE_NOT_FOUND');
  }
  if (!rule.enabled) {
    throw createHttpError(
      `Workflow rule "${rule.name}" is paused. Enable it before staging approvals.`,
      409,
      'RULE_PAUSED'
    );
  }

  const now = new Date().toISOString();
  const referenceCode =
    (input.referenceCode || '').trim().toUpperCase() ||
    `APR-${new Date().getUTCFullYear()}-${String(data.customApprovals.length + 11).padStart(3, '0')}`;
  const priority: WorkflowPriority =
    input.priority && VALID_PRIORITIES.includes(input.priority)
      ? input.priority
      : 'medium';
  const linkedModuleId: ModuleId =
    input.linkedModuleId && VALID_MODULE_IDS.includes(input.linkedModuleId)
      ? input.linkedModuleId
      : 'tasks_approvals';

  const clonedSteps: ApprovalStageStep[] = rule.steps.map((s) => ({
    ...s,
    completedAt: null,
    decidedBy: null,
    decisionNote: null,
  }));

  const created: CustomApprovalRequest = {
    id: `apr-${crypto.randomUUID().slice(0, 8)}`,
    referenceCode,
    title,
    category: rule.category,
    workflowRuleId: rule.id,
    workflowRuleName: rule.name,
    priority,
    requestedBy: (input.requestedBy || '').trim() || 'Export Desk User',
    summary,
    amountDisplay: (input.amountDisplay || '').trim() || null,
    linkedModuleId,
    currentStepOrder: 1,
    totalSteps: clonedSteps.length,
    steps: clonedSteps,
    status: 'pending_approval',
    reviewerNote: null,
    createdAt: now,
    updatedAt: now,
    decidedAt: null,
  };

  data.customApprovals = [created, ...data.customApprovals];
  appendAuditEvent(data, {
    actorLabel: created.requestedBy,
    eventType: 'approval_staged',
    source: 'custom_workflow',
    referenceCode,
    summary: `Staged ${created.totalSteps}-stage approval "${title}" under rule ${rule.code}.`,
    decisionNote: null,
  });

  await writeStore(data);
  return getWorkflowEngineSnapshot();
}

export async function decideUnifiedApprovalItem(input: {
  source: string;
  id: string;
  action: ApprovalDecisionAction;
  reviewerNote?: string;
  actorLabel?: string;
}): Promise<WorkflowEngineSnapshot> {
  const action = input.action;
  if (action !== 'approve' && action !== 'reject' && action !== 'advance_stage') {
    throw createHttpError(
      'Decision action must be "approve", "reject", or "advance_stage".',
      400,
      'VALIDATION_ERROR'
    );
  }

  const note = (input.reviewerNote || '').trim();
  if (action === 'reject' && !note) {
    throw createHttpError(
      'A written reviewer reason is required when rejecting an approval item.',
      400,
      'REJECTION_NOTE_REQUIRED'
    );
  }

  const actor = (input.actorLabel || '').trim() || 'Export Approver';
  const data = await readStore();
  const now = new Date().toISOString();

  if (input.source === 'quotation') {
    if (action === 'advance_stage') {
      throw createHttpError(
        'Quotations use single-stage release approval. Choose Approve or Return for Revision.',
        400,
        'UNSUPPORTED_STAGE_ACTION'
      );
    }

    if (action === 'approve') {
      const res = await approveInquiryQuotation(input.id);
      appendAuditEvent(data, {
        actorLabel: actor,
        eventType: 'approval_granted',
        source: 'quotation',
        referenceCode: `${res.inquiry.inquiryCode} (v${res.snapshot.version})`,
        summary: `Approved quotation snapshot for ${res.inquiry.buyerCompany || res.inquiry.buyerName} (${res.snapshot.calculation.reconciledTotalPrice.toFixed(2)} ${res.snapshot.calculation.quoteCurrency}).`,
        decisionNote: note || null,
      });
      await writeStore(data);
      return getWorkflowEngineSnapshot();
    }

    // Reject / Return for Revision on quotation
    const list = await readInquiriesStore();
    const inquiry = list.find((i) => i.id === input.id);
    if (!inquiry) {
      throw createHttpError('Buyer inquiry quotation not found.', 404, 'NOT_FOUND');
    }
    if (inquiry.status === 'approved') {
      throw createHttpError(
        'Approved quotation snapshots are immutable and cannot be rejected. Create a new quotation version instead.',
        409,
        'APPROVED_QUOTATION_LOCKED'
      );
    }
    const updatedInquiry = {
      ...inquiry,
      status: 'draft' as const,
      updatedAt: now,
      history: [
        {
          id: `hist-${crypto.randomUUID().slice(0, 8)}`,
          timestampIso: now,
          source: 'manual_edit' as const,
          field: 'approvalReview',
          summary: `Returned for revision from Tasks & Approvals: ${note}`,
        },
        ...(inquiry.history ?? []),
      ],
    };
    await saveInquiryRecordDirect(updatedInquiry);
    appendAuditEvent(data, {
      actorLabel: actor,
      eventType: 'approval_rejected',
      source: 'quotation',
      referenceCode: `${inquiry.inquiryCode} (v${inquiry.activeQuotationVersion || 1})`,
      summary: `Returned quotation to draft for commercial revision.`,
      decisionNote: note,
    });
    await writeStore(data);
    return getWorkflowEngineSnapshot();
  }

  if (input.source === 'ai_workforce') {
    if (action === 'advance_stage') {
      throw createHttpError(
        'AI Workforce proposals require direct Approve or Reject human sign-off.',
        400,
        'UNSUPPORTED_STAGE_ACTION'
      );
    }
    await decideAgentTaskRun(
      input.id,
      action === 'approve' ? 'approved' : 'rejected',
      note || undefined
    );
    appendAuditEvent(data, {
      actorLabel: actor,
      eventType: action === 'approve' ? 'approval_granted' : 'approval_rejected',
      source: 'ai_workforce',
      referenceCode: input.id.toUpperCase(),
      summary:
        action === 'approve'
          ? `Approved AI Workforce proposal draft ${input.id}.`
          : `Rejected AI Workforce proposal draft ${input.id}.`,
      decisionNote: note || null,
    });
    await writeStore(data);
    return getWorkflowEngineSnapshot();
  }

  if (input.source === 'company_profile') {
    if (action === 'advance_stage') {
      throw createHttpError(
        'Company profile staged edits use single-step Approve or Reject.',
        400,
        'UNSUPPORTED_STAGE_ACTION'
      );
    }
    if (action === 'approve') {
      const res = await approveStagedEdit(input.id);
      appendAuditEvent(data, {
        actorLabel: actor,
        eventType: 'approval_granted',
        source: 'company_profile',
        referenceCode: `PROF-v${res.profile.version}`,
        summary: `Approved staged company profile edit (promoted to confirmed v${res.profile.version}).`,
        decisionNote: note || null,
      });
    } else {
      const res = await cancelStagedEdit(input.id);
      appendAuditEvent(data, {
        actorLabel: actor,
        eventType: 'approval_rejected',
        source: 'company_profile',
        referenceCode: `PROF-v${res.profile.version}`,
        summary: `Rejected & discarded staged company profile edit (confirmed profile v${res.profile.version} preserved).`,
        decisionNote: note,
      });
    }
    await writeStore(data);
    return getWorkflowEngineSnapshot();
  }

  if (input.source === 'custom_workflow') {
    const idx = data.customApprovals.findIndex((c) => c.id === input.id);
    if (idx < 0) {
      throw createHttpError('Approval request not found.', 404, 'NOT_FOUND');
    }
    const item = data.customApprovals[idx];
    if (item.status === 'approved' || item.status === 'rejected') {
      throw createHttpError(
        `This approval request has already been ${item.status}.`,
        409,
        'ALREADY_DECIDED'
      );
    }

    if (action === 'reject') {
      const updatedSteps = item.steps.map((s) =>
        s.stepOrder === item.currentStepOrder
          ? { ...s, completedAt: now, decidedBy: actor, decisionNote: note }
          : s
      );
      data.customApprovals[idx] = {
        ...item,
        status: 'rejected',
        steps: updatedSteps,
        reviewerNote: note,
        updatedAt: now,
        decidedAt: now,
      };
      appendAuditEvent(data, {
        actorLabel: actor,
        eventType: 'approval_rejected',
        source: 'custom_workflow',
        referenceCode: item.referenceCode,
        summary: `Rejected ${item.referenceCode} at Stage ${item.currentStepOrder}/${item.totalSteps}.`,
        decisionNote: note,
      });
      await writeStore(data);
      return getWorkflowEngineSnapshot();
    }

    const updatedSteps = item.steps.map((s) =>
      s.stepOrder === item.currentStepOrder
        ? {
            ...s,
            completedAt: now,
            decidedBy: actor,
            decisionNote: note || 'Stage approved',
          }
        : s
    );

    const hasMoreStages = item.currentStepOrder < item.totalSteps;
    if (action === 'advance_stage' && !hasMoreStages) {
      // Advancing past final stage completes approval
      data.customApprovals[idx] = {
        ...item,
        status: 'approved',
        steps: updatedSteps,
        reviewerNote: note || item.reviewerNote,
        updatedAt: now,
        decidedAt: now,
      };
      appendAuditEvent(data, {
        actorLabel: actor,
        eventType: 'approval_granted',
        source: 'custom_workflow',
        referenceCode: item.referenceCode,
        summary: `Final Stage ${item.currentStepOrder}/${item.totalSteps} approved for ${item.referenceCode}.`,
        decisionNote: note || null,
      });
    } else if (action === 'advance_stage' && hasMoreStages) {
      const nextStep = item.currentStepOrder + 1;
      data.customApprovals[idx] = {
        ...item,
        status: 'in_review',
        currentStepOrder: nextStep,
        steps: updatedSteps,
        reviewerNote: note || item.reviewerNote,
        updatedAt: now,
      };
      appendAuditEvent(data, {
        actorLabel: actor,
        eventType: 'stage_advanced',
        source: 'custom_workflow',
        referenceCode: item.referenceCode,
        summary: `Stage ${item.currentStepOrder}/${item.totalSteps} signed off; advanced ${item.referenceCode} to Stage ${nextStep}.`,
        decisionNote: note || null,
      });
    } else {
      // Direct final approve must also satisfy multi-stage rule unless single-stage or final stage
      if (hasMoreStages) {
        const nextStep = item.currentStepOrder + 1;
        data.customApprovals[idx] = {
          ...item,
          status: 'in_review',
          currentStepOrder: nextStep,
          steps: updatedSteps,
          reviewerNote: note || item.reviewerNote,
          updatedAt: now,
        };
        appendAuditEvent(data, {
          actorLabel: actor,
          eventType: 'stage_advanced',
          source: 'custom_workflow',
          referenceCode: item.referenceCode,
          summary: `Stage ${item.currentStepOrder}/${item.totalSteps} approved; escalated to Stage ${nextStep} (${item.steps[nextStep - 1]?.roleLabel ?? 'Next Approver'}).`,
          decisionNote: note || null,
        });
      } else {
        data.customApprovals[idx] = {
          ...item,
          status: 'approved',
          steps: updatedSteps,
          reviewerNote: note || item.reviewerNote,
          updatedAt: now,
          decidedAt: now,
        };
        appendAuditEvent(data, {
          actorLabel: actor,
          eventType: 'approval_granted',
          source: 'custom_workflow',
          referenceCode: item.referenceCode,
          summary: `Completed final approval for ${item.referenceCode} (${item.title}).`,
          decisionNote: note || null,
        });
      }
    }

    await writeStore(data);
    return getWorkflowEngineSnapshot();
  }

  throw createHttpError(
    `Unknown approval source "${input.source}".`,
    400,
    'INVALID_SOURCE'
  );
}

export async function createTaskAssignment(input: {
  title: string;
  category?: WorkflowDomainCategory;
  assigneeName: string;
  assigneeRole?: string;
  priority?: WorkflowPriority;
  dueDate: string;
  linkedModuleId?: ModuleId;
  linkedRecordRef?: string;
  notes?: string;
}): Promise<WorkflowEngineSnapshot> {
  const title = (input.title || '').trim();
  const assigneeName = (input.assigneeName || '').trim();
  const dueDate = (input.dueDate || '').trim();

  if (!title || !assigneeName || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
    throw createHttpError(
      'Task title, assignee name, and valid YYYY-MM-DD due date are required.',
      400,
      'VALIDATION_ERROR'
    );
  }

  const data = await readStore();
  const now = new Date().toISOString();
  const taskCode = `TSK-${new Date().getUTCFullYear()}-${String(101 + data.tasks.length).padStart(3, '0')}`;
  const priority: WorkflowPriority =
    input.priority && VALID_PRIORITIES.includes(input.priority)
      ? input.priority
      : 'medium';
  const category: WorkflowDomainCategory =
    input.category && VALID_CATEGORIES.includes(input.category)
      ? input.category
      : 'commercial_quotation';
  const linkedModuleId: ModuleId =
    input.linkedModuleId && VALID_MODULE_IDS.includes(input.linkedModuleId)
      ? input.linkedModuleId
      : 'tasks_approvals';

  const task: TaskAssignmentRecord = {
    id: `tsk-${crypto.randomUUID().slice(0, 8)}`,
    taskCode,
    title,
    category,
    assigneeName,
    assigneeRole: (input.assigneeRole || '').trim() || 'Export Coordinator',
    priority,
    status: 'open',
    dueDate,
    isOverdue: computeIsDateOverdue(dueDate, 'open'),
    escalatedAt: null,
    linkedModuleId,
    linkedRecordRef: (input.linkedRecordRef || '').trim() || 'WORKSPACE',
    notes: (input.notes || '').trim(),
    createdAt: now,
    updatedAt: now,
  };

  data.tasks = [task, ...data.tasks];
  appendAuditEvent(data, {
    actorLabel: 'Export Operations Coordinator',
    eventType: 'task_created',
    source: 'task',
    referenceCode: taskCode,
    summary: `Assigned "${title}" to ${assigneeName} (due ${dueDate}).`,
    decisionNote: task.notes || null,
  });

  await writeStore(data);
  return getWorkflowEngineSnapshot();
}

export async function updateTaskAssignment(
  taskId: string,
  patch: {
    status?: TaskAssignmentStatus;
    priority?: WorkflowPriority;
    assigneeName?: string;
    notes?: string;
  }
): Promise<WorkflowEngineSnapshot> {
  const data = await readStore();
  const idx = data.tasks.findIndex((t) => t.id === taskId);
  if (idx < 0) {
    throw createHttpError('Task assignment not found.', 404, 'TASK_NOT_FOUND');
  }

  const current = data.tasks[idx];
  const nextStatus =
    patch.status && VALID_TASK_STATUSES.includes(patch.status)
      ? patch.status
      : current.status;
  const nextPriority =
    patch.priority && VALID_PRIORITIES.includes(patch.priority)
      ? patch.priority
      : current.priority;
  const nextAssignee =
    typeof patch.assigneeName === 'string' && patch.assigneeName.trim()
      ? patch.assigneeName.trim()
      : current.assigneeName;
  const nextNotes =
    typeof patch.notes === 'string' ? patch.notes.trim() : current.notes;

  const updated: TaskAssignmentRecord = {
    ...current,
    status: nextStatus,
    priority: nextPriority,
    assigneeName: nextAssignee,
    notes: nextNotes,
    isOverdue: computeIsDateOverdue(current.dueDate, nextStatus),
    updatedAt: new Date().toISOString(),
  };

  data.tasks[idx] = updated;
  appendAuditEvent(data, {
    actorLabel: 'Export Operations Coordinator',
    eventType: 'task_updated',
    source: 'task',
    referenceCode: updated.taskCode,
    summary: `Updated task ${updated.taskCode} -> status: ${updated.status}, priority: ${updated.priority}, assignee: ${updated.assigneeName}.`,
    decisionNote: null,
  });

  await writeStore(data);
  return getWorkflowEngineSnapshot();
}

export async function escalateOverdueWorkflowItems(): Promise<{
  escalatedCount: number;
  snapshot: WorkflowEngineSnapshot;
}> {
  const data = await readStore();
  const snapshotBefore = await getWorkflowEngineSnapshot();
  const now = new Date().toISOString();

  let escalatedCount = 0;
  const nextTasks: TaskAssignmentRecord[] = data.tasks.map((t) => {
    const overdue = computeIsDateOverdue(t.dueDate, t.status);
    if (overdue) {
      escalatedCount += 1;
      const bumpedPriority: WorkflowPriority =
        t.priority === 'low' || t.priority === 'medium' ? 'high' : 'urgent';
      return {
        ...t,
        isOverdue: true,
        priority: bumpedPriority,
        escalatedAt: now,
        updatedAt: now,
      };
    }
    return t;
  });

  const overdueApprovals = snapshotBefore.approvals.filter(
    (a) =>
      a.isOverdue &&
      (a.status === 'pending_approval' || a.status === 'in_review')
  );
  escalatedCount += overdueApprovals.length;

  data.tasks = nextTasks;
  appendAuditEvent(data, {
    actorLabel: 'SLA Escalation Engine',
    eventType: 'sla_escalated',
    source: 'system',
    referenceCode: `ESC-${now.slice(0, 10)}`,
    summary:
      escalatedCount > 0
        ? `Escalated ${escalatedCount} overdue task/approval item(s) and notified automation dispatch.`
        : 'Ran SLA escalation sweep: zero overdue approvals or tasks detected.',
    decisionNote: null,
  });
  await writeStore(data);

  if (escalatedCount > 0) {
    const phase07 = await getPhase07State();
    const escWf = phase07.workflows.find(
      (w) => w.enabled && w.channel === 'approval_escalation'
    );
    if (escWf) {
      await triggerAutomationWorkflow(escWf.id, {
        escalatedCount,
        overdueTaskCodes: nextTasks
          .filter((t) => t.escalatedAt === now)
          .map((t) => t.taskCode),
        overdueApprovalRefs: overdueApprovals.map((a) => a.referenceCode),
        triggeredAt: now,
      }).catch(() => undefined);
    }
  }

  return {
    escalatedCount,
    snapshot: await getWorkflowEngineSnapshot(),
  };
}

export async function generateWorkflowAdvisoryTriage(
  dataScope: DataClassificationMode = 'test_data'
): Promise<WorkflowEngineSnapshot> {
  const snapshot = await getWorkflowEngineSnapshot();
  const runtime = await getSystemRuntimeSettingsPayload();

  const openItems = snapshot.approvals
    .filter((a) => a.status !== 'approved' && a.status !== 'rejected')
    .slice(0, 12)
    .map((a) => ({
      ref: a.referenceCode,
      source: a.source,
      status: a.status,
      priority: a.priority,
      overdue: a.isOverdue,
      stage: `${a.currentStepOrder}/${a.totalSteps} (${a.currentStageRole})`,
      blockers: a.blockerReasons,
      title: a.title,
    }));

  const openTasks = snapshot.tasks
    .filter((t) => t.status !== 'completed')
    .slice(0, 12)
    .map((t) => ({
      code: t.taskCode,
      priority: t.priority,
      status: t.status,
      overdue: t.isOverdue,
      dueDate: t.dueDate,
      assignee: t.assigneeName,
      title: t.title,
    }));

  const aiRes = await callHermesBackend({
    feature: 'run_submission',
    dataScope,
    systemPrompt:
      'You are the Workflow & Approval Triage Advisor inside Smart AI Trader. You are STRICTLY READ-ONLY and advisory. Never auto-approve or invent commitments. Return ONLY JSON with keys: advisorySummary (string), priorityFocus (string[] max 4), escalationAlerts (string[] max 4).',
    userPrompt: JSON.stringify({
      summary: snapshot.summary,
      openApprovals: openItems,
      openTasks,
    }),
    sessionId: 'workflow-engine:advisory-triage',
    responseFormatJson: true,
  });

  let parsed: {
    advisorySummary?: string;
    priorityFocus?: unknown;
    escalationAlerts?: unknown;
  } = {};
  try {
    parsed = JSON.parse(aiRes.text || '{}') as typeof parsed;
  } catch {
    parsed = {
      advisorySummary:
        aiRes.text ||
        'Review blocked quotations and overdue SLA items before confirming new export shipments.',
      priorityFocus: [],
      escalationAlerts: [],
    };
  }

  const triage: WorkflowTriageAdvisory = {
    generatedAt: new Date().toISOString(),
    runtimeMode: runtime.effective.mode,
    providerLabel: runtime.effective.activeAiLabel,
    advisorySummary:
      typeof parsed.advisorySummary === 'string' && parsed.advisorySummary.trim()
        ? parsed.advisorySummary.trim()
        : 'Advisory triage generated from current approval queue and task deadlines.',
    priorityFocus: Array.isArray(parsed.priorityFocus)
      ? parsed.priorityFocus.map((x) => String(x).trim()).filter(Boolean).slice(0, 4)
      : [],
    escalationAlerts: Array.isArray(parsed.escalationAlerts)
      ? parsed.escalationAlerts
          .map((x) => String(x).trim())
          .filter(Boolean)
          .slice(0, 4)
      : [],
  };

  const data = await readStore();
  data.lastTriage = triage;
  appendAuditEvent(data, {
    actorLabel: `AI Triage (${runtime.effective.activeAiLabel})`,
    eventType: 'triage_generated',
    source: 'system',
    referenceCode: 'TRIAGE-ADVISORY',
    summary: 'Generated read-only AI priority & SLA triage note for open approvals and tasks.',
    decisionNote: null,
  });
  await writeStore(data);

  return getWorkflowEngineSnapshot();
}
