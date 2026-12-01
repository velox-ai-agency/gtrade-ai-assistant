import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  AgentTaskRunRecord,
  AiPromptPolicySettings,
  AutomationWorkflowRecord,
  CustomPlaybookSkill,
  ErpDomainEventType,
  Phase07StatePayload,
  SpecialistAgentId,
  SpecialistAgentProfile,
  WorkflowChannel,
  WorkflowExecutionLogRecord,
} from '../src/types/phase07';
import { DataClassificationMode } from '../src/types/hermes';
import { callHermesBackend } from './hermesClient';
import {
  getSystemRuntimeSettingsPayload,
  validateExternalAiBaseUrl,
} from './systemSettingsStore';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_PATH = path.join(DATA_DIR, 'phase07-intelligence.json');

interface PersistedPhase07Data {
  agents: SpecialistAgentProfile[];
  agentRuns: AgentTaskRunRecord[];
  customSkills: CustomPlaybookSkill[];
  promptPolicy: AiPromptPolicySettings;
  workflows: AutomationWorkflowRecord[];
  workflowLogs: WorkflowExecutionLogRecord[];
}

function createSeedData(): PersistedPhase07Data {
  const now = new Date().toISOString();
  return {
    agents: [
      {
        id: 'lead_researcher',
        name: 'Lead & Corridor Researcher',
        nameAr: 'باحث العملاء والممرات التصديرية',
        roleTitle: 'Importer Discovery & Seasonal Corridor Fit',
        roleTitleAr: 'اكتشاف المستوردين ومواءمة المواسم',
        erpBoundary: 'POST /api/v1/commercial/leads/draft-batch',
        allowedDataScope: 'test_data',
        enabled: true,
        defaultSkillId: 'buyer-product-fit',
        description:
          'Synthesizes international produce importer profiles and corridor demand windows into reviewable lead drafts.',
        descriptionAr:
          'يحلل ملفات مستوردي الحاصلات الزراعية ونوافذ الطلب الموسمية ويقترح مسودات عملاء للمراجعة.',
      },
      {
        id: 'due_diligence_analyst',
        name: 'Due Diligence & Risk Analyst',
        nameAr: 'محلل الفحص النافي للجهالة والمخاطر',
        roleTitle: 'KYC, Registry & Cold-Chain Risk Review',
        roleTitleAr: 'التحقق القانوني ومخاطر سلسلة التبريد',
        erpBoundary: 'POST /api/v1/commercial/due-diligence/cases',
        allowedDataScope: 'test_data',
        enabled: true,
        defaultSkillId: 'buyer-risk-assessment',
        description:
          'Compiles structured risk checklists and flags missing verification evidence without lowering human sign-off gates.',
        descriptionAr:
          'يُعد قوائم التحقق من المخاطر ويبرز الأدلة الناقصة دون تجاوز بوابات الاعتماد البشري.',
      },
      {
        id: 'market_analyst',
        name: 'Market Intelligence Analyst',
        nameAr: 'محلل ذكاء الأسواق والتسعير',
        roleTitle: 'Tariff, Competitor Window & Destination Rules',
        roleTitleAr: 'الرسوم الجمركية والمنافسين واللوائح',
        erpBoundary: 'POST /api/intelligence/market-analyze',
        allowedDataScope: 'test_data',
        enabled: true,
        defaultSkillId: 'international-market-research',
        description:
          'Prepares destination market briefs, counter-seasonal windows, and compliance verification reminders.',
        descriptionAr:
          'يُعد تقارير الأسواق المستهدفة والنوافذ الموسمية وتنبيهات التحقق التنظيمي.',
      },
      {
        id: 'quotation_drafter',
        name: 'Quotation & Inquiry Drafter',
        nameAr: 'محرر الاستفسارات وعروض الأسعار',
        roleTitle: 'Inquiry Extraction Check & Non-Binding Quotation Draft',
        roleTitleAr: 'فحص الاستفسارات وصياغة مسودات التسعير',
        erpBoundary: 'POST /api/inquiries',
        allowedDataScope: 'test_data',
        enabled: true,
        defaultSkillId: 'export-packaging-knowledge',
        description:
          'Checks missing Incoterms/pack specs and drafts commercial summaries strictly from server-computed inputs.',
        descriptionAr:
          'يفحص نقص شروط التسليم أو التعبئة ويصيغ مسودات تجارية اعتماداً على حسابات الخادم فقط.',
      },
      {
        id: 'ops_coordinator',
        name: 'Export Ops Coordinator',
        nameAr: 'منسق عمليات التصدير وسلسلة التبريد',
        roleTitle: 'Cold-Chain Readiness & Shipment Milestone Advisor',
        roleTitleAr: 'جاهزية التبريد ومتابعة الشحنات',
        erpBoundary: 'POST /api/v1/export/ops-advisories',
        allowedDataScope: 'test_data',
        enabled: true,
        defaultSkillId: 'citrus-eu-mrl-check',
        description:
          'Reviews pre-shipment QC certificates, transit sensitivity, and documentation completeness prior to dispatch.',
        descriptionAr:
          'يراجع شهادات الجودة قبل الشحن وحساسية التبريد واكتمال مستندات التصدير.',
      },
    ],
    agentRuns: [],
    customSkills: [
      {
        id: 'skill-sop-mrl',
        code: 'citrus-eu-mrl-check',
        title: 'Citrus EU MRL & Phytosanitary Gate',
        titleAr: 'فحص متبقيات المبيدات والحجر الزراعي للاتحاد الأوروبي',
        category: 'compliance',
        status: 'active',
        currentVersion: 1,
        erpBoundary: 'POST /api/v1/compliance/mrl-review-draft',
        summary:
          'Validates grower GGN, lab residue certificate dates, and cold-treatment clauses before releasing EU/UK citrus shipments.',
        systemGuidance:
          'Inspect open citrus order or specification facts ONLY. Flag missing MRL lab date, phytosanitary authority check, or cold-treatment temperature. Never invent lab clearances.',
        versions: [
          {
            version: 1,
            summary:
              'Validates grower GGN, lab residue certificate dates, and cold-treatment clauses before releasing EU/UK citrus shipments.',
            systemGuidance:
              'Inspect open citrus order or specification facts ONLY. Flag missing MRL lab date, phytosanitary authority check, or cold-treatment temperature. Never invent lab clearances.',
            erpBoundary: 'POST /api/v1/compliance/mrl-review-draft',
            createdAt: now,
          },
        ],
        updatedAt: now,
      },
      {
        id: 'skill-sop-reefer',
        code: 'cold-chain-container-brief',
        title: '40ft HC Reefer Setpoint & Pallet Playbook',
        titleAr: 'دليل ضبط حاويات التبريد 40 قدم ورص البالتات',
        category: 'cold_chain',
        status: 'active',
        currentVersion: 1,
        erpBoundary: 'POST /api/v1/export/logistics/reefer-proposal',
        summary:
          'Advises ventilation CMH, pulp temperature setpoints, and carton pallet tie-highs without overriding confirmed spec sheets.',
        systemGuidance:
          'Evaluate product perishability, packaging configuration, and route transit days. Provide advisory temperature and humidity checks marked for logistics sign-off.',
        versions: [
          {
            version: 1,
            summary:
              'Advises ventilation CMH, pulp temperature setpoints, and carton pallet tie-highs without overriding confirmed spec sheets.',
            systemGuidance:
              'Evaluate product perishability, packaging configuration, and route transit days. Provide advisory temperature and humidity checks marked for logistics sign-off.',
            erpBoundary: 'POST /api/v1/export/logistics/reefer-proposal',
            createdAt: now,
          },
        ],
        updatedAt: now,
      },
    ],
    promptPolicy: {
      requireHumanApprovalForAllDrafts: true,
      forbidDirectDatabaseWrites: true,
      blockUnverifiedPriceAssumptions: true,
      enforceScopedRecordContext: true,
      updatedAt: now,
    },
    workflows: [
      {
        id: 'wf-inquiry-intake',
        name: 'New Buyer Inquiry Pre-Screening',
        nameAr: 'الفحص المبدئي لاستفسارات المشترين الجديدة',
        eventType: 'inquiry.saved',
        channel: 'n8n_webhook',
        triggerMode: 'event_driven',
        webhookUrl: '',
        enabled: true,
        runCount: 0,
        lastTriggeredAt: null,
        lastStatus: 'never',
        description:
          'Emits signed inquiry metadata to n8n when an exporter saves a buyer inquiry so sales directors receive an immediate commercial alert.',
        descriptionAr:
          'يرسل إشعاراً موقعاً إلى n8n عند حفظ استفسار مشتري جديد لتنبيه فريق المبيعات فوراً.',
      },
      {
        id: 'wf-proposal-approved',
        name: 'AI Draft Approval Audit Dispatch',
        nameAr: 'إرسال إشعار اعتماد مسودة الذكاء الاصطناعي',
        eventType: 'ai_proposal.approved',
        channel: 'approval_escalation',
        triggerMode: 'event_driven',
        webhookUrl: '',
        enabled: true,
        runCount: 0,
        lastTriggeredAt: null,
        lastStatus: 'never',
        description:
          'Records human sign-off events whenever an AI Workforce draft is approved, forwarding optional notifications to external channels.',
        descriptionAr:
          'يسجل قرارات الاعتماد البشري لمخرجات وكلاء الذكاء الاصطناعي ويرسل تنبيهات للقنوات الخارجية.',
      },
      {
        id: 'wf-morning-digest',
        name: 'Daily Cold-Chain & Approval Digest',
        nameAr: 'الملخص اليومي لحالة الشحنات والاعتمادات',
        eventType: 'profile.confirmed',
        channel: 'internal_digest',
        triggerMode: 'scheduled',
        scheduleLabel: 'Daily 08:00 Cairo (EET)',
        webhookUrl: '',
        enabled: false,
        runCount: 0,
        lastTriggeredAt: null,
        lastStatus: 'never',
        description:
          'Generates a scheduled morning operational digest summarizing open approvals, QC clearances, and active export corridors.',
        descriptionAr:
          'يُنشئ ملخصاً صباحياً مجدولاً بالاعتمادات المعلقة ونتائج فحص الجودة والممرات النشطة.',
      },
    ],
    workflowLogs: [],
  };
}

async function readStore(): Promise<PersistedPhase07Data> {
  try {
    const raw = await fs.readFile(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PersistedPhase07Data>;
    const seed = createSeedData();
    return {
      agents: Array.isArray(parsed.agents) && parsed.agents.length > 0 ? parsed.agents : seed.agents,
      agentRuns: Array.isArray(parsed.agentRuns) ? parsed.agentRuns : [],
      customSkills:
        Array.isArray(parsed.customSkills) && parsed.customSkills.length > 0
          ? parsed.customSkills
          : seed.customSkills,
      promptPolicy: parsed.promptPolicy ?? seed.promptPolicy,
      workflows:
        Array.isArray(parsed.workflows) && parsed.workflows.length > 0
          ? parsed.workflows
          : seed.workflows,
      workflowLogs: Array.isArray(parsed.workflowLogs) ? parsed.workflowLogs : [],
    };
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      const seed = createSeedData();
      await writeStore(seed);
      return seed;
    }
    throw err;
  }
}

async function writeStore(data: PersistedPhase07Data): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tempPath = `${STORE_PATH}.${crypto.randomUUID()}.tmp`;
  await fs.writeFile(tempPath, JSON.stringify(data, null, 2), 'utf8');
  await fs.rename(tempPath, STORE_PATH);
}

function hasWebhookSigningSecret(): boolean {
  const s = (process.env.N8N_WEBHOOK_SIGNING_SECRET || '').trim();
  return Boolean(s && s !== 'MY_N8N_WEBHOOK_SIGNING_SECRET');
}

export async function getPhase07State(): Promise<Phase07StatePayload> {
  const data = await readStore();
  return {
    ...data,
    secretsReadiness: {
      hasWebhookSigningSecret: hasWebhookSigningSecret(),
    },
  };
}

export async function updateSpecialistAgent(
  agentId: SpecialistAgentId,
  patch: { enabled?: boolean; allowedDataScope?: DataClassificationMode }
): Promise<Phase07StatePayload> {
  const data = await readStore();
  const idx = data.agents.findIndex((a) => a.id === agentId);
  if (idx < 0) {
    const err = new Error(`Specialist agent "${agentId}" not found.`);
    (err as Error & { statusCode?: number; code?: string }).statusCode = 404;
    (err as Error & { code?: string }).code = 'AGENT_NOT_FOUND';
    throw err;
  }

  const current = data.agents[idx];
  data.agents[idx] = {
    ...current,
    enabled: typeof patch.enabled === 'boolean' ? patch.enabled : current.enabled,
    allowedDataScope:
      patch.allowedDataScope === 'real_data' || patch.allowedDataScope === 'test_data'
        ? patch.allowedDataScope
        : current.allowedDataScope,
  };

  await writeStore(data);
  return getPhase07State();
}

export async function runSpecialistAgentTask(input: {
  agentId: SpecialistAgentId;
  skillId?: string;
  skillTitle?: string;
  targetContext: string;
  prompt: string;
  dataScope?: DataClassificationMode;
}): Promise<{ run: AgentTaskRunRecord; state: Phase07StatePayload }> {
  const data = await readStore();
  const agent = data.agents.find((a) => a.id === input.agentId);
  if (!agent) {
    const err = new Error(`Specialist agent "${input.agentId}" not found.`);
    (err as Error & { statusCode?: number; code?: string }).statusCode = 404;
    (err as Error & { code?: string }).code = 'AGENT_NOT_FOUND';
    throw err;
  }
  if (!agent.enabled) {
    const err = new Error(`${agent.name} is currently paused. Enable the agent before running tasks.`);
    (err as Error & { statusCode?: number; code?: string }).statusCode = 409;
    (err as Error & { code?: string }).code = 'AGENT_PAUSED';
    throw err;
  }

  const prompt = (input.prompt || '').trim();
  if (!prompt) {
    const err = new Error('Please enter a task prompt or question for the agent.');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 400;
    (err as Error & { code?: string }).code = 'VALIDATION_ERROR';
    throw err;
  }

  const runtime = await getSystemRuntimeSettingsPayload();
  const resolvedSkillId = (input.skillId || agent.defaultSkillId).trim();
  const customSkill = data.customSkills.find(
    (s) => s.id === resolvedSkillId || s.code === resolvedSkillId
  );
  const resolvedSkillTitle =
    (input.skillTitle || customSkill?.title || resolvedSkillId).trim();
  const dataScope: DataClassificationMode =
    input.dataScope === 'real_data' || input.dataScope === 'test_data'
      ? input.dataScope
      : agent.allowedDataScope;

  const systemPrompt = [
    `You are "${agent.name}" (${agent.roleTitle}) inside Smart AI Trader.`,
    `ERP API Boundary: ${agent.erpBoundary}. Direct database writes are strictly FORBIDDEN.`,
    `Active Skill: ${resolvedSkillTitle}.`,
    customSkill ? `Skill SOP Guidance: ${customSkill.systemGuidance}` : '',
    `Active Guardrails: humanApprovalRequired=${data.promptPolicy.requireHumanApprovalForAllDrafts}, blockUnverifiedPriceAssumptions=${data.promptPolicy.blockUnverifiedPriceAssumptions}, scopedContextOnly=${data.promptPolicy.enforceScopedRecordContext}.`,
    'Reply ONLY with JSON containing keys: proposedActionTitle (string), outputSummary (string), riskNotes (string[]).',
  ]
    .filter(Boolean)
    .join(' ');

  const userPrompt = [
    `Target Record / Context: ${(input.targetContext || 'General Export Workspace').trim()}`,
    `Task Request: ${prompt}`,
  ].join('\n\n');

  const aiRes = await callHermesBackend({
    feature: 'run_submission',
    dataScope,
    systemPrompt,
    userPrompt,
    sessionId: `workforce:${agent.id}:${resolvedSkillId}`,
    responseFormatJson: true,
  });

  let parsed: {
    proposedActionTitle?: string;
    outputSummary?: string;
    riskNotes?: unknown;
  } = {};
  try {
    parsed = JSON.parse(aiRes.text || '{}') as typeof parsed;
  } catch {
    parsed = {
      proposedActionTitle: `${agent.name} Draft Recommendation`,
      outputSummary: aiRes.text || 'Draft generated for human review.',
      riskNotes: ['Response returned as plain advisory text; verify details manually.'],
    };
  }

  const run: AgentTaskRunRecord = {
    id: `wfrun-${crypto.randomUUID().slice(0, 10)}`,
    agentId: agent.id,
    agentName: agent.name,
    skillId: resolvedSkillId,
    skillTitle: resolvedSkillTitle,
    prompt,
    targetContext: (input.targetContext || 'General Export Workspace').trim(),
    dataScope,
    runtimeMode: runtime.effective.mode,
    providerLabel: runtime.effective.activeAiLabel,
    operationId: aiRes.operationId,
    directDbWriteBlocked: true,
    erpBoundary: customSkill?.erpBoundary || agent.erpBoundary,
    outputSummary:
      typeof parsed.outputSummary === 'string' && parsed.outputSummary.trim()
        ? parsed.outputSummary.trim()
        : 'AI draft prepared for human sign-off.',
    proposedActionTitle:
      typeof parsed.proposedActionTitle === 'string' &&
      parsed.proposedActionTitle.trim()
        ? parsed.proposedActionTitle.trim()
        : `Draft via ${agent.name}`,
    riskNotes: Array.isArray(parsed.riskNotes)
      ? parsed.riskNotes.map((r) => String(r).trim()).filter(Boolean).slice(0, 6)
      : [],
    approvalStatus: 'pending_approval',
    createdAt: new Date().toISOString(),
  };

  data.agentRuns = [run, ...data.agentRuns].slice(0, 50);
  await writeStore(data);
  const state = await getPhase07State();
  return { run, state };
}

export async function decideAgentTaskRun(
  runId: string,
  decision: 'approved' | 'rejected',
  reviewerNote?: string
): Promise<Phase07StatePayload> {
  const data = await readStore();
  const idx = data.agentRuns.findIndex((r) => r.id === runId);
  if (idx < 0) {
    const err = new Error('Agent task run not found.');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 404;
    (err as Error & { code?: string }).code = 'RUN_NOT_FOUND';
    throw err;
  }

  const current = data.agentRuns[idx];
  if (current.approvalStatus !== 'pending_approval') {
    const err = new Error(`This draft has already been ${current.approvalStatus}.`);
    (err as Error & { statusCode?: number; code?: string }).statusCode = 409;
    (err as Error & { code?: string }).code = 'ALREADY_DECIDED';
    throw err;
  }

  data.agentRuns[idx] = {
    ...current,
    approvalStatus: decision,
    reviewerNote: reviewerNote?.trim() || undefined,
    reviewedAt: new Date().toISOString(),
  };

  await writeStore(data);

  if (decision === 'approved') {
    const matchingWf = data.workflows.find(
      (w) => w.enabled && w.eventType === 'ai_proposal.approved'
    );
    if (matchingWf) {
      await triggerAutomationWorkflow(matchingWf.id, {
        runId: current.id,
        agentId: current.agentId,
        proposedActionTitle: current.proposedActionTitle,
        erpBoundary: current.erpBoundary,
      }).catch(() => undefined);
    }
  }

  return getPhase07State();
}

export async function createCustomPlaybookSkill(input: {
  title: string;
  titleAr?: string;
  category?: CustomPlaybookSkill['category'];
  erpBoundary?: string;
  summary: string;
  systemGuidance: string;
}): Promise<Phase07StatePayload> {
  const title = (input.title || '').trim();
  const summary = (input.summary || '').trim();
  const systemGuidance = (input.systemGuidance || '').trim();

  if (!title || !summary || !systemGuidance) {
    const err = new Error('Title, summary, and system guidance are required.');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 400;
    (err as Error & { code?: string }).code = 'VALIDATION_ERROR';
    throw err;
  }

  const code = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || `skill-${Date.now()}`;

  const now = new Date().toISOString();
  const data = await readStore();
  const erpBoundary =
    (input.erpBoundary || '').trim() || `POST /api/v1/intelligence/skills/${code}`;

  const created: CustomPlaybookSkill = {
    id: `skill-${crypto.randomUUID().slice(0, 8)}`,
    code,
    title,
    titleAr: (input.titleAr || '').trim() || title,
    category:
      input.category === 'commercial' ||
      input.category === 'cold_chain' ||
      input.category === 'sourcing'
        ? input.category
        : 'compliance',
    status: 'active',
    currentVersion: 1,
    erpBoundary,
    summary,
    systemGuidance,
    versions: [
      {
        version: 1,
        summary,
        systemGuidance,
        erpBoundary,
        createdAt: now,
      },
    ],
    updatedAt: now,
  };

  data.customSkills = [created, ...data.customSkills];
  await writeStore(data);
  return getPhase07State();
}

export async function updateCustomPlaybookSkillVersion(
  skillId: string,
  input: {
    summary?: string;
    systemGuidance?: string;
    erpBoundary?: string;
    status?: 'active' | 'archived';
  }
): Promise<Phase07StatePayload> {
  const data = await readStore();
  const idx = data.customSkills.findIndex((s) => s.id === skillId);
  if (idx < 0) {
    const err = new Error('Skill playbook not found.');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 404;
    (err as Error & { code?: string }).code = 'SKILL_NOT_FOUND';
    throw err;
  }

  const existing = data.customSkills[idx];
  const now = new Date().toISOString();
  const nextStatus =
    input.status === 'active' || input.status === 'archived'
      ? input.status
      : existing.status;

  const contentChanged =
    (input.summary !== undefined && input.summary.trim() !== existing.summary) ||
    (input.systemGuidance !== undefined &&
      input.systemGuidance.trim() !== existing.systemGuidance) ||
    (input.erpBoundary !== undefined &&
      input.erpBoundary.trim() !== existing.erpBoundary);

  const nextSummary = input.summary?.trim() || existing.summary;
  const nextGuidance = input.systemGuidance?.trim() || existing.systemGuidance;
  const nextBoundary = input.erpBoundary?.trim() || existing.erpBoundary;

  if (contentChanged) {
    const nextVersion = existing.currentVersion + 1;
    data.customSkills[idx] = {
      ...existing,
      status: nextStatus,
      currentVersion: nextVersion,
      summary: nextSummary,
      systemGuidance: nextGuidance,
      erpBoundary: nextBoundary,
      versions: [
        {
          version: nextVersion,
          summary: nextSummary,
          systemGuidance: nextGuidance,
          erpBoundary: nextBoundary,
          createdAt: now,
        },
        ...existing.versions,
      ],
      updatedAt: now,
    };
  } else {
    data.customSkills[idx] = {
      ...existing,
      status: nextStatus,
      updatedAt: now,
    };
  }

  await writeStore(data);
  return getPhase07State();
}

export async function updatePromptPolicySettings(
  patch: Partial<Omit<AiPromptPolicySettings, 'updatedAt'>>
): Promise<Phase07StatePayload> {
  const data = await readStore();
  data.promptPolicy = {
    requireHumanApprovalForAllDrafts:
      typeof patch.requireHumanApprovalForAllDrafts === 'boolean'
        ? patch.requireHumanApprovalForAllDrafts
        : data.promptPolicy.requireHumanApprovalForAllDrafts,
    forbidDirectDatabaseWrites:
      typeof patch.forbidDirectDatabaseWrites === 'boolean'
        ? patch.forbidDirectDatabaseWrites
        : data.promptPolicy.forbidDirectDatabaseWrites,
    blockUnverifiedPriceAssumptions:
      typeof patch.blockUnverifiedPriceAssumptions === 'boolean'
        ? patch.blockUnverifiedPriceAssumptions
        : data.promptPolicy.blockUnverifiedPriceAssumptions,
    enforceScopedRecordContext:
      typeof patch.enforceScopedRecordContext === 'boolean'
        ? patch.enforceScopedRecordContext
        : data.promptPolicy.enforceScopedRecordContext,
    updatedAt: new Date().toISOString(),
  };

  await writeStore(data);
  return getPhase07State();
}

export async function testCustomSkillExecution(
  skillId: string,
  sampleInput: string
): Promise<{ outputText: string; runtimeMode: string; providerLabel: string }> {
  const data = await readStore();
  const skill = data.customSkills.find(
    (s) => s.id === skillId || s.code === skillId
  );
  if (!skill) {
    const err = new Error('Skill playbook not found.');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 404;
    (err as Error & { code?: string }).code = 'SKILL_NOT_FOUND';
    throw err;
  }

  const runtime = await getSystemRuntimeSettingsPayload();
  const res = await callHermesBackend({
    feature: 'run_submission',
    dataScope: 'test_data',
    systemPrompt: `You are running SOP skill "${skill.title}" (v${skill.currentVersion}) for Smart AI Trader. Guidance: ${skill.systemGuidance}. Keep recommendations concise and explicitly marked as non-binding draft guidance.`,
    userPrompt:
      sampleInput.trim() ||
      'Sample test: 1,000 cartons Valencia Oranges destined for Rotterdam, MRL lab report pending.',
    sessionId: `skill-test:${skill.code}:v${skill.currentVersion}`,
  });

  return {
    outputText: res.text || 'Completed without text output.',
    runtimeMode: runtime.effective.mode,
    providerLabel: runtime.effective.activeAiLabel,
  };
}

export async function createAutomationWorkflow(input: {
  name: string;
  nameAr?: string;
  eventType: ErpDomainEventType;
  channel: WorkflowChannel;
  triggerMode?: 'event_driven' | 'scheduled';
  scheduleLabel?: string;
  webhookUrl?: string;
  description?: string;
}): Promise<Phase07StatePayload> {
  const name = (input.name || '').trim();
  if (!name) {
    const err = new Error('Workflow name is required.');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 400;
    (err as Error & { code?: string }).code = 'VALIDATION_ERROR';
    throw err;
  }

  const validatedUrl = input.webhookUrl
    ? validateExternalAiBaseUrl(input.webhookUrl, 'Workflow Webhook URL')
    : '';

  const data = await readStore();
  const created: AutomationWorkflowRecord = {
    id: `wf-${crypto.randomUUID().slice(0, 8)}`,
    name,
    nameAr: (input.nameAr || '').trim() || name,
    eventType: input.eventType,
    channel: input.channel,
    triggerMode: input.triggerMode === 'scheduled' ? 'scheduled' : 'event_driven',
    scheduleLabel: input.scheduleLabel?.trim() || undefined,
    webhookUrl: validatedUrl,
    enabled: true,
    runCount: 0,
    lastTriggeredAt: null,
    lastStatus: 'never',
    description:
      (input.description || '').trim() ||
      'Signed ERP domain event workflow configured for Phase 07 automation.',
    descriptionAr:
      (input.description || '').trim() ||
      'تدفق أتمتة لإرسال أحداث النظام الموقعة.',
  };

  data.workflows = [created, ...data.workflows];
  await writeStore(data);
  return getPhase07State();
}

export async function updateAutomationWorkflow(
  workflowId: string,
  patch: {
    enabled?: boolean;
    webhookUrl?: string;
  }
): Promise<Phase07StatePayload> {
  const data = await readStore();
  const idx = data.workflows.findIndex((w) => w.id === workflowId);
  if (idx < 0) {
    const err = new Error('Automation workflow not found.');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 404;
    (err as Error & { code?: string }).code = 'WORKFLOW_NOT_FOUND';
    throw err;
  }

  const current = data.workflows[idx];
  const nextUrl =
    patch.webhookUrl !== undefined
      ? validateExternalAiBaseUrl(patch.webhookUrl, 'Workflow Webhook URL')
      : current.webhookUrl;

  data.workflows[idx] = {
    ...current,
    enabled: typeof patch.enabled === 'boolean' ? patch.enabled : current.enabled,
    webhookUrl: nextUrl,
  };

  await writeStore(data);
  return getPhase07State();
}

export async function triggerAutomationWorkflow(
  workflowId: string,
  sampleContext?: Record<string, unknown>
): Promise<{ log: WorkflowExecutionLogRecord; state: Phase07StatePayload }> {
  const data = await readStore();
  const idx = data.workflows.findIndex((w) => w.id === workflowId);
  if (idx < 0) {
    const err = new Error('Automation workflow not found.');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 404;
    (err as Error & { code?: string }).code = 'WORKFLOW_NOT_FOUND';
    throw err;
  }

  const workflow = data.workflows[idx];
  const runtime = await getSystemRuntimeSettingsPayload();
  const executedAt = new Date().toISOString();
  const deliveryId = `evt-${crypto.randomUUID().slice(0, 12)}`;

  const envelope = {
    deliveryId,
    eventType: workflow.eventType,
    workflowId: workflow.id,
    runtimeMode: runtime.effective.mode,
    emittedAt: executedAt,
    payload: sampleContext ?? {
      sampleRecord: 'TEST-EXP-2026',
      status: 'triggered_for_review',
    },
  };
  const payloadJson = JSON.stringify(envelope);

  const signingSecret = (process.env.N8N_WEBHOOK_SIGNING_SECRET || '').trim();
  const hasHmac = Boolean(
    signingSecret && signingSecret !== 'MY_N8N_WEBHOOK_SIGNING_SECRET'
  );
  const signedDigest = hasHmac
    ? crypto
        .createHmac('sha256', signingSecret)
        .update(payloadJson)
        .digest('hex')
    : crypto.createHash('sha256').update(payloadJson).digest('hex');

  const shouldDeliverLive =
    runtime.effective.mode === 'live' && Boolean(workflow.webhookUrl);

  let status: WorkflowExecutionLogRecord['status'] = 'simulated_ok';
  let httpStatus: number | null = 200;
  let message =
    'Executed cleanly in Built-in Demo Automation Sandbox (local signed receipt recorded).';

  if (shouldDeliverLive) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const safeTargetUrl = validateExternalAiBaseUrl(
        workflow.webhookUrl,
        'Workflow Webhook URL'
      );
      const res = await fetch(safeTargetUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-SmartTrader-Event': workflow.eventType,
          'X-SmartTrader-Delivery': deliveryId,
          'X-SmartTrader-Signature-256': `sha256=${signedDigest}`,
        },
        body: payloadJson,
        signal: controller.signal,
      });
      httpStatus = res.status;
      if (res.ok) {
        status = 'dispatched_ok';
        message = `Dispatched signed event to external webhook (HTTP ${res.status}).`;
      } else {
        status = 'dispatch_failed';
        message = `External webhook returned HTTP ${res.status}.`;
      }
    } catch (err) {
      status = 'dispatch_failed';
      httpStatus = null;
      message =
        err instanceof Error
          ? `Webhook dispatch failed: ${err.message}`
          : 'Webhook dispatch failed.';
    } finally {
      clearTimeout(timer);
    }
  }

  const log: WorkflowExecutionLogRecord = {
    id: deliveryId,
    workflowId: workflow.id,
    workflowName: workflow.name,
    eventType: workflow.eventType,
    deliveryMode: shouldDeliverLive ? 'live_webhook' : 'demo_sandbox',
    signedPayloadDigest: signedDigest.slice(0, 24),
    hasHmacSignature: hasHmac,
    httpStatus,
    status,
    message,
    payloadPreviewJson: payloadJson,
    executedAt,
  };

  data.workflows[idx] = {
    ...workflow,
    runCount: workflow.runCount + 1,
    lastTriggeredAt: executedAt,
    lastStatus: status,
  };
  data.workflowLogs = [log, ...data.workflowLogs].slice(0, 50);
  await writeStore(data);

  const state = await getPhase07State();
  return { log, state };
}
