import { HermesQueryRequest, HermesQueryResponse } from '../types/api';

const DEMO_RESPONSES: Record<HermesQueryRequest['intent'], Omit<HermesQueryResponse, 'id' | 'timestamp'>> = {
  general_query: {
    agentName: 'Hermes Executive Coordinator',
    skillInvoked: 'erp-read-only-summary',
    isSimulatedDemo: true,
    directDbWriteAllowed: false,
    summary:
      'Simulated Demo Response: Based on the active sample dataset, blended estimated margin stands at ~18.9% across 34 active orders, with two high-priority commercial/QC approvals pending human sign-off.',
    proposedErpActions: [
      {
        actionLabel: 'Open Tasks & Approvals Queue',
        targetEndpoint: 'GET /api/v1/approvals/pending',
        requiresHumanApproval: true,
      },
    ],
  },
  lead_research: {
    agentName: 'Hermes Lead Researcher',
    skillInvoked: 'produce-importer-discovery',
    isSimulatedDemo: true,
    directDbWriteAllowed: false,
    summary:
      'Simulated Demo Response: Prepared blueprint for Phase 02 Lead Discovery across Rotterdam, Hamburg, and Jebel Ali cold-chain produce wholesalers. No real importers are queried in this frontend foundation.',
    proposedErpActions: [
      {
        actionLabel: 'Stage Candidate Leads into Commercial / Leads',
        targetEndpoint: 'POST /api/v1/commercial/leads/draft-batch',
        requiresHumanApproval: true,
      },
    ],
  },
  buyer_due_diligence: {
    agentName: 'Hermes Risk & KYC Analyst',
    skillInvoked: 'importer-credit-sanctions-check',
    isSimulatedDemo: true,
    directDbWriteAllowed: false,
    summary:
      'Simulated Demo Response: Due-diligence dossier checklist compiled (corporate registry verification, sanctions watchlist screening, cold-chain port history, and LC/CAD limit review).',
    proposedErpActions: [
      {
        actionLabel: 'Submit Due Diligence Dossier for Risk Approval',
        targetEndpoint: 'POST /api/v1/commercial/due-diligence/cases',
        requiresHumanApproval: true,
      },
    ],
  },
  inquiry_analysis: {
    agentName: 'Hermes Commercial Analyst',
    skillInvoked: 'inquiry-spec-and-capacity-match',
    isSimulatedDemo: true,
    directDbWriteAllowed: false,
    summary:
      'Simulated Demo Response: Evaluated sample inquiry feasibility across Internal Packing vs. Outsourced Packing lines, checking raw harvest window availability and 40ft HC reefer allocation.',
    proposedErpActions: [
      {
        actionLabel: 'Create Draft Sales Inquiry Record',
        targetEndpoint: 'POST /api/v1/commercial/inquiries',
        requiresHumanApproval: true,
      },
    ],
  },
  quotation_prep: {
    agentName: 'Hermes Quotation Builder',
    skillInvoked: 'fob-cif-landed-margin-calculator',
    isSimulatedDemo: true,
    directDbWriteAllowed: false,
    summary:
      'Simulated Demo Response: Calculated sample FOB/CIF cost build-up factoring raw fruit cost, carton BOM, pre-cooling, port clearance, and reefer freight. All final pricing commits require Sales Director approval.',
    proposedErpActions: [
      {
        actionLabel: 'Stage Draft Quotation in ERP Orders',
        targetEndpoint: 'POST /api/v1/commercial/quotations/draft',
        requiresHumanApproval: true,
      },
    ],
  },
  performance_analysis: {
    agentName: 'Hermes BI Analyst',
    skillInvoked: 'corridor-margin-variance-audit',
    isSimulatedDemo: true,
    directDbWriteAllowed: false,
    summary:
      'Simulated Demo Response: EU sea-reefer shipments show stronger net margin on internal packing lines (+4.3% vs outsourced), while air-freighted strawberries require tight cold-room dwell control (<3 days).',
    proposedErpActions: [
      {
        actionLabel: 'Export Costing Variance Report Draft',
        targetEndpoint: 'POST /api/v1/reports/costing-variance/export',
        requiresHumanApproval: true,
      },
    ],
  },
};

export async function runHermesDemoQuery(
  request: HermesQueryRequest
): Promise<HermesQueryResponse> {
  // Architectural boundary: Hermes does NOT access database directly.
  // In production, this calls an authenticated Hermes orchestration endpoint which uses controlled ERP tools.
  await new Promise((resolve) => setTimeout(resolve, 260));
  const template = DEMO_RESPONSES[request.intent] ?? DEMO_RESPONSES.general_query;
  return {
    ...template,
    id: `hrm-demo-${Date.now()}`,
    summary: `${template.summary}\n\n[Prompt Scoped to Company: ${request.companyId}${request.branchId ? ` / Unit: ${request.branchId}` : ''}] "${request.prompt}"`,
    timestamp: new Date().toISOString(),
  };
}
