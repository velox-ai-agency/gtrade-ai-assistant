import { companyFetch } from './companyContext';
import { DataClassificationMode } from '../types/hermes';
import {
  AgentTaskRunRecord,
  AiPromptPolicySettings,
  CustomPlaybookSkill,
  ErpDomainEventType,
  Phase07StatePayload,
  SpecialistAgentId,
  WorkflowChannel,
  WorkflowExecutionLogRecord,
} from '../types/phase07';

export interface MarketSkillCatalogEntry {
  id: string;
  title: string;
  titleAr: string;
  erpBoundary: string;
  description: string;
}

export const MARKET_INTELLIGENCE_SKILL_CATALOG: MarketSkillCatalogEntry[] = [
  {
    id: 'international-market-research',
    title: 'International Market Research',
    titleAr: 'أبحاث الأسواق الدولية',
    erpBoundary: 'POST /api/intelligence/market-analyze',
    description: 'Assesses destination demand structure, import dependency, and commercial entry barriers.',
  },
  {
    id: 'agricultural-import-analysis',
    title: 'Agricultural Import Analysis',
    titleAr: 'تحليل الواردات الزراعية',
    erpBoundary: 'POST /api/intelligence/market-analyze',
    description: 'Reviews seasonal import spikes and retail/wholesale absorption for fresh commodities.',
  },
  {
    id: 'hs-code-research',
    title: 'HS Code & Classification Research',
    titleAr: 'أبحاث رموز النظام المنسق HS',
    erpBoundary: 'POST /api/intelligence/market-analyze',
    description: 'Maps fresh citrus, grape, onion, and berry headings for customs documentation accuracy.',
  },
  {
    id: 'trade-statistics-analysis',
    title: 'Trade Statistics Analysis',
    titleAr: 'تحليل الإحصاءات التجارية',
    erpBoundary: 'POST /api/intelligence/market-analyze',
    description: 'Interprets bilateral trade volume trends and distinguishes official data from estimates.',
  },
  {
    id: 'competitor-origin-analysis',
    title: 'Competitor Origin Comparison',
    titleAr: 'مقارنة الدول المنافسة',
    erpBoundary: 'POST /api/intelligence/market-analyze',
    description: 'Benchmarks competing export origins across harvest overlaps and landed price bands.',
  },
  {
    id: 'export-price-intelligence',
    title: 'Export Price Intelligence',
    titleAr: 'ذكاء أسعار التصدير',
    erpBoundary: 'POST /api/intelligence/market-analyze',
    description: 'Summarizes historical wholesale benchmark observations without inventing live quotes.',
  },
  {
    id: 'seasonal-market-analysis',
    title: 'Seasonal Market Timing',
    titleAr: 'تحليل التوقيت والمواسم',
    erpBoundary: 'POST /api/intelligence/market-analyze',
    description: 'Highlights peak scarcity windows and transition weeks for northern/southern hemisphere trade.',
  },
  {
    id: 'destination-regulation-research',
    title: 'Destination Regulation Research',
    titleAr: 'أبحاث اللوائح والمتطلبات الرقابية',
    erpBoundary: 'POST /api/intelligence/market-analyze',
    description: 'Flags phytosanitary, MRL, and labeling checkpoints requiring human compliance sign-off.',
  },
  {
    id: 'tariff-and-trade-agreement-analysis',
    title: 'Tariff & Trade Agreement Check',
    titleAr: 'فحص التعريفات والاتفاقيات التجارية',
    erpBoundary: 'POST /api/intelligence/market-analyze',
    description: 'Identifies EUR.1, PAFTA, and bilateral preference schedules needing certificate verification.',
  },
  {
    id: 'port-and-route-research',
    title: 'Port & Reefer Route Research',
    titleAr: 'أبحاث الموانئ وخطوط التبريد',
    erpBoundary: 'POST /api/intelligence/market-analyze',
    description: 'Compares transit days, container ports, and cold-chain bottleneck risk along key corridors.',
  },
  {
    id: 'market-opportunity-scoring',
    title: 'Market Opportunity Scoring',
    titleAr: 'تقييم فرص التصدير',
    erpBoundary: 'POST /api/intelligence/market-analyze',
    description: 'Explains multi-factor corridor attractiveness scores and surface data completeness gaps.',
  },
  {
    id: 'market-report-generation',
    title: 'Market Report Generation',
    titleAr: 'إعداد تقارير الأسواق',
    erpBoundary: 'POST /api/intelligence/market-analyze',
    description: 'Compiles executive commercial briefs strictly tagged as non-binding advisory drafts.',
  },
];

async function handleApiResponse<T>(res: Response, fallbackMessage: string): Promise<T> {
  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: fallbackMessage }));
    throw new Error(err.message || fallbackMessage);
  }
  return (await res.json()) as T;
}

export async function fetchPhase07State(): Promise<Phase07StatePayload> {
  const res = await companyFetch('/api/intelligence/workforce/state');
  return handleApiResponse<Phase07StatePayload>(
    res,
    'Unable to load Phase 07 Intelligence state.'
  );
}

export async function updateSpecialistAgentRequest(
  agentId: SpecialistAgentId,
  patch: { enabled?: boolean; allowedDataScope?: DataClassificationMode }
): Promise<Phase07StatePayload> {
  const res = await companyFetch(`/api/intelligence/workforce/agents/${encodeURIComponent(agentId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return handleApiResponse<Phase07StatePayload>(
    res,
    'Unable to update specialist agent configuration.'
  );
}

export async function runSpecialistAgentTaskRequest(input: {
  agentId: SpecialistAgentId;
  skillId?: string;
  skillTitle?: string;
  targetContext: string;
  prompt: string;
  dataScope?: DataClassificationMode;
}): Promise<{ run: AgentTaskRunRecord; state: Phase07StatePayload }> {
  const res = await companyFetch('/api/intelligence/workforce/run', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return handleApiResponse<{ run: AgentTaskRunRecord; state: Phase07StatePayload }>(
    res,
    'Unable to execute specialist AI task.'
  );
}

export async function decideAgentTaskRunRequest(
  runId: string,
  decision: 'approved' | 'rejected',
  reviewerNote?: string
): Promise<Phase07StatePayload> {
  const res = await companyFetch(`/api/intelligence/workforce/runs/${encodeURIComponent(runId)}/decision`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ decision, reviewerNote }),
  });
  return handleApiResponse<Phase07StatePayload>(
    res,
    'Unable to record human approval decision.'
  );
}

export async function createCustomSkillRequest(input: {
  title: string;
  titleAr?: string;
  category?: CustomPlaybookSkill['category'];
  erpBoundary?: string;
  summary: string;
  systemGuidance: string;
}): Promise<Phase07StatePayload> {
  const res = await companyFetch('/api/intelligence/skills', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return handleApiResponse<Phase07StatePayload>(
    res,
    'Unable to create custom SOP skill.'
  );
}

export async function updateCustomSkillVersionRequest(
  skillId: string,
  input: {
    summary?: string;
    systemGuidance?: string;
    erpBoundary?: string;
    status?: 'active' | 'archived';
  }
): Promise<Phase07StatePayload> {
  const res = await companyFetch(`/api/intelligence/skills/${encodeURIComponent(skillId)}/version`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return handleApiResponse<Phase07StatePayload>(
    res,
    'Unable to save new SOP skill version.'
  );
}

export async function updatePromptPolicyRequest(
  patch: Partial<Omit<AiPromptPolicySettings, 'updatedAt'>>
): Promise<Phase07StatePayload> {
  const res = await companyFetch('/api/intelligence/skills/policy', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return handleApiResponse<Phase07StatePayload>(
    res,
    'Unable to update prompt policy guardrails.'
  );
}

export async function testCustomSkillRequest(
  skillId: string,
  sampleInput: string
): Promise<{ outputText: string; runtimeMode: string; providerLabel: string }> {
  const res = await companyFetch(`/api/intelligence/skills/${encodeURIComponent(skillId)}/test`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sampleInput }),
  });
  return handleApiResponse<{ outputText: string; runtimeMode: string; providerLabel: string }>(
    res,
    'Unable to run skill test.'
  );
}

export async function createWorkflowRequest(input: {
  name: string;
  nameAr?: string;
  eventType: ErpDomainEventType;
  channel: WorkflowChannel;
  triggerMode?: 'event_driven' | 'scheduled';
  scheduleLabel?: string;
  webhookUrl?: string;
  description?: string;
}): Promise<Phase07StatePayload> {
  const res = await companyFetch('/api/intelligence/workflows', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return handleApiResponse<Phase07StatePayload>(
    res,
    'Unable to create automation workflow.'
  );
}

export async function updateWorkflowRequest(
  workflowId: string,
  patch: { enabled?: boolean; webhookUrl?: string }
): Promise<Phase07StatePayload> {
  const res = await companyFetch(`/api/intelligence/workflows/${encodeURIComponent(workflowId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return handleApiResponse<Phase07StatePayload>(
    res,
    'Unable to update automation workflow.'
  );
}

export async function triggerWorkflowRequest(
  workflowId: string,
  sampleContext?: Record<string, unknown>
): Promise<{ log: WorkflowExecutionLogRecord; state: Phase07StatePayload }> {
  const res = await companyFetch(`/api/intelligence/workflows/${encodeURIComponent(workflowId)}/trigger`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sampleContext }),
  });
  return handleApiResponse<{ log: WorkflowExecutionLogRecord; state: Phase07StatePayload }>(
    res,
    'Unable to trigger automation workflow.'
  );
}
