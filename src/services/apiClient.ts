import { ApiClientError, ApiHealthStatus } from '../types/api';

export interface RequestContextHeaders {
  tenantId: string;
  companyId: string;
  branchId?: string | null;
}

export class ErpApiClient {
  private baseUrl: string;

  constructor(baseUrl = '') {
    this.baseUrl = baseUrl;
  }

  async getHealth(): Promise<ApiHealthStatus> {
    const res = await fetch(`${this.baseUrl}/api/health`);
    if (!res.ok) {
      throw new ApiClientError('Backend health check failed.', res.status);
    }
    return (await res.json()) as ApiHealthStatus;
  }

  async get<T>(path: string, ctx: RequestContextHeaders): Promise<T> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Tenant-Id': ctx.tenantId,
      'X-Company-Id': ctx.companyId,
    };
    if (ctx.branchId) {
      headers['X-Branch-Id'] = ctx.branchId;
    }

    const res = await fetch(`${this.baseUrl}${path}`, { headers });
    if (!res.ok) {
      let message = `Request failed (${res.status})`;
      let code = 'API_ERROR';
      try {
        const body = (await res.json()) as { message?: string; error?: string };
        if (body.message) message = body.message;
        if (body.error) code = body.error;
      } catch {
        // non-JSON response
      }
      throw new ApiClientError(message, res.status, code);
    }
    return (await res.json()) as T;
  }
}

export const erpApiClient = new ErpApiClient();
