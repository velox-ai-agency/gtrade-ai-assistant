export interface ApiResponseEnvelope<T> {
  data: T;
  source: 'rest_api' | 'sample_data_fallback';
  requestId: string;
  timestamp: string;
}

export interface ApiErrorPayload {
  error: string;
  endpoint?: string;
  message: string;
}

export class ApiClientError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code = 'API_ERROR') {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
  }
}

export interface ApiHealthStatus {
  ok: boolean;
  service: string;
  mode: string;
  capabilities: {
    postgresqlConnected: boolean;
    authenticationConnected: boolean;
    hermesAgentConnected: boolean;
    n8nConnected: boolean;
  };
  message: string;
}

export interface HermesQueryRequest {
  companyId: string;
  branchId: string | null;
  prompt: string;
  intent:
    | 'general_query'
    | 'lead_research'
    | 'buyer_due_diligence'
    | 'inquiry_analysis'
    | 'quotation_prep'
    | 'performance_analysis';
}

export interface HermesQueryResponse {
  id: string;
  agentName: string;
  skillInvoked: string;
  isSimulatedDemo: true;
  directDbWriteAllowed: false;
  summary: string;
  proposedErpActions: Array<{
    actionLabel: string;
    targetEndpoint: string;
    requiresHumanApproval: boolean;
  }>;
  timestamp: string;
}
