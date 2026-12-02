export type PaymentTermCode =
  | 'CAD'
  | 'LC_AT_SIGHT'
  | 'LC_USANCE_30'
  | 'TT_ADVANCE'
  | 'TT_30'
  | 'DP';

export type IncotermCode = 'EXW' | 'FOB' | 'CIF' | 'CFR' | 'CIP' | 'DAP';

export type CustomerAccountStatus =
  | 'active'
  | 'credit_hold'
  | 'seasonal_pause'
  | 'archived';

export interface CrmCustomerContact {
  id: string;
  fullName: string;
  roleTitle: string;
  email: string;
  phone: string;
  isPrimary: boolean;
  receivingRole: 'commercial' | 'logistics' | 'finance' | 'qc';
}

export interface CrmDestinationPort {
  id: string;
  portName: string;
  unLocode: string;
  country: string;
  preferredTransport: 'sea_reefer' | 'air_cargo' | 'land_truck';
  customsBrokerNote: string;
}

export interface CrmCustomerAccount {
  id: string;
  customerCode: string;
  legalName: string;
  tradingName: string;
  country: string;
  city: string;
  buyerType: string;
  accountManager: string;
  status: CustomerAccountStatus;
  paymentTerm: PaymentTermCode;
  preferredIncoterm: IncotermCode;
  preferredCurrency: 'USD' | 'EUR' | 'GBP' | 'SAR';
  creditLimitUsd: number;
  openExposureUsd: number;
  riskTier: 'low' | 'medium' | 'high';
  dueDiligenceVerified: boolean;
  sourceLeadId: string | null;
  sourceLeadCode: string | null;
  productFocus: string[];
  requiredCertifications: string[];
  contacts: CrmCustomerContact[];
  destinationPorts: CrmDestinationPort[];
  notes: string;
  isDemoData: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CrmCustomerActivity {
  id: string;
  timestampIso: string;
  customerCode: string;
  actor: string;
  summary: string;
  eventType:
    | 'created'
    | 'converted_from_lead'
    | 'updated'
    | 'credit_review_staged'
    | 'contact_added'
    | 'port_added'
    | 'brief_generated';
}

export interface CrmLinkedInquiriesSummary {
  inquiryCount: number;
  approvedQuotationCount: number;
  totalApprovedUsd: number;
  latestInquiryCode: string | null;
}

export interface CrmAccountBrief {
  customerId: string;
  generatedAt: string;
  providerLabel: string;
  summary: string;
  paymentGuidance: string;
  nextActions: string[];
}

export interface CrmCustomersSnapshot {
  customers: CrmCustomerAccount[];
  activities: CrmCustomerActivity[];
  linkedInquiriesSummary: Record<string, CrmLinkedInquiriesSummary>;
  summary: {
    totalCustomers: number;
    activeCount: number;
    onHoldCount: number;
    totalCreditExposureUsd: number;
    totalCreditCapacityUsd: number;
    unverifiedRiskCount: number;
  };
}
