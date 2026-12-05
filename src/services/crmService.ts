import { companyFetch } from './companyContext';
import { DataClassificationMode } from '../types/hermes';
import {
  CrmAccountBrief,
  CrmCustomerAccount,
  CrmCustomerContact,
  CrmCustomersSnapshot,
  CrmDestinationPort,
  CustomerAccountStatus,
  IncotermCode,
  PaymentTermCode,
} from '../types/crm';

async function handleJsonResponse<T>(res: Response): Promise<T> {
  const payload = (await res.json().catch(() => ({}))) as {
    message?: string;
    error?: string;
  } & T;
  if (!res.ok) {
    throw new Error(payload.message || `CRM request failed (${res.status})`);
  }
  return payload;
}

export async function fetchCrmCustomersSnapshot(): Promise<CrmCustomersSnapshot> {
  const res = await companyFetch('/api/crm/customers');
  return handleJsonResponse<CrmCustomersSnapshot>(res);
}

export async function createCrmCustomerRequest(input: {
  legalName: string;
  tradingName?: string;
  country: string;
  city?: string;
  buyerType?: string;
  accountManager?: string;
  paymentTerm: PaymentTermCode;
  preferredIncoterm: IncotermCode;
  preferredCurrency: CrmCustomerAccount['preferredCurrency'];
  creditLimitUsd: number;
  productFocus?: string[];
  primaryContactName?: string;
  primaryContactEmail?: string;
  portName?: string;
  unLocode?: string;
  notes?: string;
}): Promise<{ customer: CrmCustomerAccount; snapshot: CrmCustomersSnapshot }> {
  const res = await companyFetch('/api/crm/customers', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return handleJsonResponse<{
    customer: CrmCustomerAccount;
    snapshot: CrmCustomersSnapshot;
  }>(res);
}

export async function convertLeadToCrmCustomerRequest(input: {
  sourceLeadId: string;
  sourceLeadCode?: string;
  legalName: string;
  country: string;
  city?: string;
  buyerType?: string;
  accountManager?: string;
  riskTier?: 'low' | 'medium' | 'high';
  dueDiligenceApproved?: boolean;
  productFocus?: string[];
  requiredCertifications?: string[];
  primaryContact?: {
    fullName?: string;
    roleTitle?: string;
    email?: string;
    phone?: string;
  };
  portName?: string;
}): Promise<{ customer: CrmCustomerAccount; snapshot: CrmCustomersSnapshot }> {
  const res = await companyFetch('/api/crm/customers/convert-lead', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return handleJsonResponse<{
    customer: CrmCustomerAccount;
    snapshot: CrmCustomersSnapshot;
  }>(res);
}

export async function updateCrmCustomerRequest(
  customerId: string,
  patch: {
    status?: CustomerAccountStatus;
    paymentTerm?: PaymentTermCode;
    preferredIncoterm?: IncotermCode;
    preferredCurrency?: CrmCustomerAccount['preferredCurrency'];
    creditLimitUsd?: number;
    openExposureUsd?: number;
    accountManager?: string;
    notes?: string;
  }
): Promise<CrmCustomersSnapshot> {
  const res = await companyFetch(`/api/crm/customers/${encodeURIComponent(customerId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return handleJsonResponse<CrmCustomersSnapshot>(res);
}

export async function addCustomerContactRequest(
  customerId: string,
  input: {
    fullName: string;
    roleTitle?: string;
    email?: string;
    phone?: string;
    receivingRole?: CrmCustomerContact['receivingRole'];
    isPrimary?: boolean;
  }
): Promise<CrmCustomersSnapshot> {
  const res = await companyFetch(
    `/api/crm/customers/${encodeURIComponent(customerId)}/contacts`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    }
  );
  return handleJsonResponse<CrmCustomersSnapshot>(res);
}

export async function addCustomerPortRequest(
  customerId: string,
  input: {
    portName: string;
    unLocode?: string;
    country?: string;
    preferredTransport?: CrmDestinationPort['preferredTransport'];
    customsBrokerNote?: string;
  }
): Promise<CrmCustomersSnapshot> {
  const res = await companyFetch(
    `/api/crm/customers/${encodeURIComponent(customerId)}/ports`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    }
  );
  return handleJsonResponse<CrmCustomersSnapshot>(res);
}

export async function stageCustomerCreditReviewRequest(
  customerId: string,
  input: {
    proposedCreditLimitUsd: number;
    proposedPaymentTerm?: PaymentTermCode;
    justification: string;
  }
): Promise<CrmCustomersSnapshot> {
  const res = await companyFetch(
    `/api/crm/customers/${encodeURIComponent(customerId)}/stage-credit-review`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    }
  );
  return handleJsonResponse<CrmCustomersSnapshot>(res);
}

export async function generateCrmCustomerBriefRequest(
  customerId: string,
  dataScope: DataClassificationMode
): Promise<CrmAccountBrief> {
  const res = await companyFetch(
    `/api/crm/customers/${encodeURIComponent(customerId)}/brief`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dataScope }),
    }
  );
  return handleJsonResponse<CrmAccountBrief>(res);
}
