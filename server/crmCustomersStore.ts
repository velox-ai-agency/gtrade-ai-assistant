import crypto from 'node:crypto';
import {
  DEFAULT_COMPANY_ID,
  getActiveServerCompanyId,
  readScopedStoreFile,
  writeScopedStoreFile,
} from './companyScope';
import {
  CrmAccountBrief,
  CrmCustomerAccount,
  CrmCustomerActivity,
  CrmCustomerContact,
  CrmCustomersSnapshot,
  CrmDestinationPort,
  CrmLinkedInquiriesSummary,
  CustomerAccountStatus,
  IncotermCode,
  PaymentTermCode,
} from '../src/types/crm';
import { DataClassificationMode } from '../src/types/hermes';
import { callHermesBackend } from './hermesClient';
import { readInquiriesStore } from './inquiriesStore';
import { getSystemRuntimeSettingsPayload } from './systemSettingsStore';
import { createCustomApprovalRequest } from './workflowEngineStore';

const STORE_FILE = 'crm-customers.json';

interface PersistedCrmStore {
  customers: CrmCustomerAccount[];
  activities: CrmCustomerActivity[];
}

const VALID_PAYMENT_TERMS: PaymentTermCode[] = [
  'CAD',
  'LC_AT_SIGHT',
  'LC_USANCE_30',
  'TT_ADVANCE',
  'TT_30',
  'DP',
];

const VALID_INCOTERMS: IncotermCode[] = ['EXW', 'FOB', 'CIF', 'CFR', 'CIP', 'DAP'];

const VALID_STATUSES: CustomerAccountStatus[] = [
  'active',
  'credit_hold',
  'seasonal_pause',
  'archived',
];

const VALID_CURRENCIES: Array<CrmCustomerAccount['preferredCurrency']> = [
  'USD',
  'EUR',
  'GBP',
  'SAR',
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

function createNileTradingSeedData(): PersistedCrmStore {
  const now = new Date().toISOString();
  return {
    customers: [
      {
        id: 'crm-nvft-marseille-201',
        customerCode: 'NVFT-CUST-201',
        legalName: 'Marseille Primeurs Méditerranée SAS (Sample)',
        tradingName: 'Marseille Primeurs',
        country: 'France',
        city: 'Marseille',
        buyerType: 'Regional Wholesale Distributor',
        accountManager: 'S. Abdelrahman',
        status: 'active',
        paymentTerm: 'CAD',
        preferredIncoterm: 'CIF',
        preferredCurrency: 'EUR',
        creditLimitUsd: 220000,
        openExposureUsd: 54000,
        riskTier: 'low',
        dueDiligenceVerified: true,
        sourceLeadId: 'lead-006',
        sourceLeadCode: 'NV-2026-006',
        productFocus: ['Pomegranates', 'Iceberg Lettuce', 'Medjool Dates'],
        requiredCertifications: ['GlobalG.A.P.', 'Phytosanitary Certificate', 'EUR.1'],
        contacts: [
          {
            id: 'cnt-nvft-1',
            fullName: 'Luc Moreau (Sample)',
            roleTitle: 'Direct Import Buyer',
            email: 'l.moreau@marseille-primeurs.example.invalid',
            phone: '+33 4 91 00 2210',
            isPrimary: true,
            receivingRole: 'commercial',
          },
        ],
        destinationPorts: [
          {
            id: 'prt-mrs',
            portName: 'Marseille Fos Terminal',
            unLocode: 'FRMRS',
            country: 'France',
            preferredTransport: 'sea_reefer',
            customsBrokerNote: 'EUR.1 preferential origin and TRACES NT phyto pre-clearance.',
          },
        ],
        notes: 'Nile Valley Fresh Trading direct trading corridor — Alexandria to Marseille Fos.',
        isDemoData: true,
        createdAt: '2026-11-15T10:00:00Z',
        updatedAt: now,
      },
    ],
    activities: [
      {
        id: 'crm-act-nvft-01',
        timestampIso: now,
        customerCode: 'NVFT-CUST-201',
        actor: 'NVFT Trading Desk',
        summary: 'Initialized isolated trading account Marseille Primeurs Méditerranée SAS (NVFT-CUST-201).',
        eventType: 'converted_from_lead',
      },
    ],
  };
}

function createSeedData(
  companyId = getActiveServerCompanyId()
): PersistedCrmStore {
  if (companyId === DEFAULT_COMPANY_ID) {
    return createDeltaHorizonSeedData();
  }
  if (companyId === 'cmp-nile-trading') {
    return createNileTradingSeedData();
  }
  return { customers: [], activities: [] };
}

function createDeltaHorizonSeedData(): PersistedCrmStore {
  const now = new Date().toISOString();
  return {
    customers: [
      {
        id: 'crm-thames-1042',
        customerCode: 'CRM-CUST-1042',
        legalName: 'Thames Valley Fresh Retail Group Ltd (Demo Record)',
        tradingName: 'Thames Fresh Markets',
        country: 'United Kingdom',
        city: 'London',
        buyerType: 'Supermarket Chain',
        accountManager: 'Karim Abdelrahman',
        status: 'active',
        paymentTerm: 'CAD',
        preferredIncoterm: 'CIP',
        preferredCurrency: 'GBP',
        creditLimitUsd: 350000,
        openExposureUsd: 92400,
        riskTier: 'low',
        dueDiligenceVerified: true,
        sourceLeadId: 'lead-004',
        sourceLeadCode: 'LD-2026-004',
        productFocus: ['Fresh Strawberries', 'Table Grapes', 'Dry Onions'],
        requiredCertifications: ['BRCGS', 'GlobalG.A.P.', 'SEDEX/SMETA', 'LEAF Marque'],
        contacts: [
          {
            id: 'cnt-401',
            fullName: 'Claire Bennett (Demo)',
            roleTitle: 'Category Technical & Produce Buyer',
            email: 'c.bennett@thames-fresh-demo.example.invalid',
            phone: '+44 20 0000 8840',
            isPrimary: true,
            receivingRole: 'commercial',
          },
          {
            id: 'cnt-402',
            fullName: 'Oliver Grant (Demo)',
            roleTitle: 'Perishable Imports & Customs Coordinator',
            email: 'logistics@thames-fresh-demo.example.invalid',
            phone: '+44 20 0000 8852',
            isPrimary: false,
            receivingRole: 'logistics',
          },
        ],
        destinationPorts: [
          {
            id: 'prt-lhr',
            portName: 'London Heathrow Cargo',
            unLocode: 'GBLHR',
            country: 'United Kingdom',
            preferredTransport: 'air_cargo',
            customsBrokerNote: 'IPAFFS pre-notification 24h prior to flight arrival.',
          },
          {
            id: 'prt-lpg',
            portName: 'London Gateway Reefer Terminal',
            unLocode: 'GBLGP',
            country: 'United Kingdom',
            preferredTransport: 'sea_reefer',
            customsBrokerNote: 'EUR.1 & CAPQ phytosanitary original required.',
          },
        ],
        notes:
          'Converted from LD-2026-004 after low-risk approval. Early Nov-Jan air strawberry program plus spring grape reefer containers.',
        isDemoData: true,
        createdAt: '2026-11-20T10:00:00Z',
        updatedAt: now,
      },
      {
        id: 'crm-nordic-1041',
        customerCode: 'CRM-CUST-1041',
        legalName: 'Nordic Citrus & Produce Logistics B.V. (Demo Record)',
        tradingName: 'Nordic Citrus Rotterdam',
        country: 'Netherlands',
        city: 'Rotterdam',
        buyerType: 'Fresh Produce Importer',
        accountManager: 'Tarek El-Masry',
        status: 'active',
        paymentTerm: 'LC_AT_SIGHT',
        preferredIncoterm: 'FOB',
        preferredCurrency: 'USD',
        creditLimitUsd: 420000,
        openExposureUsd: 118000,
        riskTier: 'low',
        dueDiligenceVerified: true,
        sourceLeadId: 'lead-001',
        sourceLeadCode: 'LD-2026-001',
        productFocus: ['Valencia Oranges', 'Table Grapes', 'Navel Oranges'],
        requiredCertifications: ['GlobalG.A.P.', 'BRCGS', 'SMETA', 'EU MRL'],
        contacts: [
          {
            id: 'cnt-101',
            fullName: 'Hendrik Van Der Berg (Demo)',
            roleTitle: 'Head of Citrus Sourcing',
            email: 'sourcing@nordic-citrus-demo.example.invalid',
            phone: '+31 10 000 4120',
            isPrimary: true,
            receivingRole: 'commercial',
          },
        ],
        destinationPorts: [
          {
            id: 'prt-rtm',
            portName: 'Port of Rotterdam (Maasvlakte Reefer)',
            unLocode: 'NLRTM',
            country: 'Netherlands',
            preferredTransport: 'sea_reefer',
            customsBrokerNote: 'Multi-residue lab clearance uploaded before vessel loading.',
          },
        ],
        notes:
          'Key EU gateway distributor serving Netherlands and Scandinavia winter citrus season.',
        isDemoData: true,
        createdAt: '2026-11-12T09:30:00Z',
        updatedAt: now,
      },
      {
        id: 'crm-aljazeera-1039',
        customerCode: 'CRM-CUST-1039',
        legalName: 'Al-Jazeera Fresh Produce Trading LLC (Demo Record)',
        tradingName: 'Al-Jazeera Fresh Jeddah',
        country: 'Saudi Arabia',
        city: 'Jeddah',
        buyerType: 'Regional Wholesale Distributor',
        accountManager: 'Youssef Mansour',
        status: 'active',
        paymentTerm: 'TT_ADVANCE',
        preferredIncoterm: 'CIF',
        preferredCurrency: 'USD',
        creditLimitUsd: 180000,
        openExposureUsd: 46500,
        riskTier: 'medium',
        dueDiligenceVerified: true,
        sourceLeadId: 'lead-003',
        sourceLeadCode: 'LD-2026-003',
        productFocus: ['Valencia Oranges', 'Table Potatoes', 'Dry Onions'],
        requiredCertifications: ['SFDA Phytosanitary', 'Certificate of Origin'],
        contacts: [
          {
            id: 'cnt-301',
            fullName: 'Faisal Al-Qahtani (Demo)',
            roleTitle: 'Import Procurement Director',
            email: 'imports@aljazeera-fresh-demo.example.invalid',
            phone: '+966 12 000 5510',
            isPrimary: true,
            receivingRole: 'commercial',
          },
        ],
        destinationPorts: [
          {
            id: 'prt-jed',
            portName: 'Jeddah Islamic Port',
            unLocode: 'SAJED',
            country: 'Saudi Arabia',
            preferredTransport: 'sea_reefer',
            customsBrokerNote: 'FASAH / SFDA prior consignment declaration required.',
          },
        ],
        notes: 'Fast Red Sea transit corridor (Safaga/Sokhna to Jeddah). Peak demand before Ramadan.',
        isDemoData: true,
        createdAt: '2026-11-04T09:00:00Z',
        updatedAt: now,
      },
    ],
    activities: [
      {
        id: 'crm-act-seed-01',
        timestampIso: now,
        customerCode: 'CRM-CUST-1042',
        actor: 'Commercial Desk',
        summary: 'Initialized verified CRM account Thames Valley Fresh Retail Group Ltd from LD-2026-004.',
        eventType: 'converted_from_lead',
      },
    ],
  };
}

async function readStore(): Promise<PersistedCrmStore> {
  const companyId = getActiveServerCompanyId();
  try {
    const raw = await readScopedStoreFile(STORE_FILE, companyId);
    const parsed = JSON.parse(raw) as Partial<PersistedCrmStore>;
    const seed = createSeedData(companyId);
    return {
      customers: Array.isArray(parsed.customers)
        ? parsed.customers
        : seed.customers,
      activities: Array.isArray(parsed.activities)
        ? parsed.activities
        : seed.activities,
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
  data: PersistedCrmStore,
  companyId = getActiveServerCompanyId()
): Promise<void> {
  await writeScopedStoreFile(STORE_FILE, JSON.stringify(data, null, 2), companyId);
}

function appendActivity(
  store: PersistedCrmStore,
  entry: Omit<CrmCustomerActivity, 'id' | 'timestampIso'>
): void {
  store.activities = [
    {
      id: `crm-act-${crypto.randomUUID().slice(0, 8)}`,
      timestampIso: new Date().toISOString(),
      ...entry,
    },
    ...store.activities,
  ].slice(0, 120);
}

function nextCustomerCode(existing: CrmCustomerAccount[]): string {
  const maxNum = existing.reduce((max, c) => {
    const m = /CRM-CUST-(\d+)/i.exec(c.customerCode);
    if (!m) return max;
    const n = Number(m[1]);
    return Number.isFinite(n) && n > max ? n : max;
  }, 1042);
  return `CRM-CUST-${maxNum + 1}`;
}

export async function getCrmCustomersSnapshot(): Promise<CrmCustomersSnapshot> {
  const [store, inquiries] = await Promise.all([
    readStore(),
    readInquiriesStore(),
  ]);

  const linkedInquiriesSummary: Record<string, CrmLinkedInquiriesSummary> = {};
  for (const cust of store.customers) {
    const legalLower = cust.legalName.replace(/\s*\(Demo Record\)\s*/i, '').trim().toLowerCase();
    const tradingLower = cust.tradingName.trim().toLowerCase();
    const matched = inquiries.filter((inq) => {
      const bComp = (inq.buyerCompany || '').trim().toLowerCase();
      const bName = (inq.buyerName || '').trim().toLowerCase();
      if (!bComp && !bName) return false;
      return (
        (legalLower && (bComp.includes(legalLower) || legalLower.includes(bComp))) ||
        (tradingLower && bComp.includes(tradingLower)) ||
        cust.contacts.some(
          (cnt) =>
            cnt.fullName &&
            bName &&
            cnt.fullName.toLowerCase().includes(bName)
        )
      );
    });

    const approved = matched.filter((i) => i.status === 'approved' && i.approvedSnapshot);
    const totalApprovedUsd = approved.reduce(
      (sum, i) => sum + (i.approvedSnapshot?.calculation.reconciledTotalPrice ?? 0),
      0
    );

    linkedInquiriesSummary[cust.id] = {
      inquiryCount: matched.length,
      approvedQuotationCount: approved.length,
      totalApprovedUsd: Math.round(totalApprovedUsd * 100) / 100,
      latestInquiryCode: matched[0]?.inquiryCode ?? null,
    };
  }

  const activeCount = store.customers.filter((c) => c.status === 'active').length;
  const onHoldCount = store.customers.filter(
    (c) => c.status === 'credit_hold'
  ).length;
  const totalCreditExposureUsd = store.customers.reduce(
    (sum, c) => sum + c.openExposureUsd,
    0
  );
  const totalCreditCapacityUsd = store.customers.reduce(
    (sum, c) => sum + c.creditLimitUsd,
    0
  );
  const unverifiedRiskCount = store.customers.filter(
    (c) => !c.dueDiligenceVerified || c.riskTier === 'high'
  ).length;

  return {
    customers: store.customers,
    activities: store.activities,
    linkedInquiriesSummary,
    summary: {
      totalCustomers: store.customers.length,
      activeCount,
      onHoldCount,
      totalCreditExposureUsd,
      totalCreditCapacityUsd,
      unverifiedRiskCount,
    },
  };
}

export async function createCrmCustomer(input: {
  legalName: string;
  tradingName?: string;
  country: string;
  city?: string;
  buyerType?: string;
  accountManager?: string;
  paymentTerm?: PaymentTermCode;
  preferredIncoterm?: IncotermCode;
  preferredCurrency?: CrmCustomerAccount['preferredCurrency'];
  creditLimitUsd?: number;
  productFocus?: string[];
  requiredCertifications?: string[];
  primaryContactName?: string;
  primaryContactEmail?: string;
  primaryContactPhone?: string;
  portName?: string;
  unLocode?: string;
  notes?: string;
}): Promise<{ customer: CrmCustomerAccount; snapshot: CrmCustomersSnapshot }> {
  const legalName = (input.legalName || '').trim();
  const country = (input.country || '').trim();
  if (!legalName || !country) {
    throw createHttpError(
      'Legal buyer name and registration country are required.',
      400,
      'VALIDATION_ERROR'
    );
  }

  const creditLimitUsd =
    typeof input.creditLimitUsd === 'number' && Number.isFinite(input.creditLimitUsd)
      ? input.creditLimitUsd
      : 100000;
  if (creditLimitUsd < 0) {
    throw createHttpError(
      'Credit limit cannot be negative.',
      400,
      'VALIDATION_ERROR'
    );
  }

  const paymentTerm: PaymentTermCode =
    input.paymentTerm && VALID_PAYMENT_TERMS.includes(input.paymentTerm)
      ? input.paymentTerm
      : 'LC_AT_SIGHT';
  const preferredIncoterm: IncotermCode =
    input.preferredIncoterm && VALID_INCOTERMS.includes(input.preferredIncoterm)
      ? input.preferredIncoterm
      : 'FOB';
  const preferredCurrency =
    input.preferredCurrency && VALID_CURRENCIES.includes(input.preferredCurrency)
      ? input.preferredCurrency
      : 'USD';

  const store = await readStore();
  const now = new Date().toISOString();
  const customerCode = nextCustomerCode(store.customers);

  const contacts: CrmCustomerContact[] = [];
  if ((input.primaryContactName || '').trim()) {
    contacts.push({
      id: `cnt-${crypto.randomUUID().slice(0, 8)}`,
      fullName: (input.primaryContactName || '').trim(),
      roleTitle: 'Import Buyer',
      email: (input.primaryContactEmail || '').trim(),
      phone: (input.primaryContactPhone || '').trim(),
      isPrimary: true,
      receivingRole: 'commercial',
    });
  }

  const destinationPorts: CrmDestinationPort[] = [];
  if ((input.portName || '').trim()) {
    destinationPorts.push({
      id: `prt-${crypto.randomUUID().slice(0, 8)}`,
      portName: (input.portName || '').trim(),
      unLocode: (input.unLocode || '').trim().toUpperCase() || 'PENDING',
      country,
      preferredTransport: 'sea_reefer',
      customsBrokerNote: '',
    });
  }

  const customer: CrmCustomerAccount = {
    id: `crm-${crypto.randomUUID().slice(0, 8)}`,
    customerCode,
    legalName,
    tradingName: (input.tradingName || '').trim() || legalName,
    country,
    city: (input.city || '').trim() || country,
    buyerType: (input.buyerType || '').trim() || 'Fresh Produce Importer',
    accountManager: (input.accountManager || '').trim() || 'Tarek El-Masry',
    status: 'active',
    paymentTerm,
    preferredIncoterm,
    preferredCurrency,
    creditLimitUsd,
    openExposureUsd: 0,
    riskTier: 'low',
    dueDiligenceVerified: true,
    sourceLeadId: null,
    sourceLeadCode: null,
    productFocus: Array.isArray(input.productFocus)
      ? input.productFocus.map((s) => String(s).trim()).filter(Boolean)
      : [],
    requiredCertifications: Array.isArray(input.requiredCertifications)
      ? input.requiredCertifications.map((s) => String(s).trim()).filter(Boolean)
      : ['Phytosanitary Certificate', 'Certificate of Origin'],
    contacts,
    destinationPorts,
    notes: (input.notes || '').trim(),
    isDemoData: false,
    createdAt: now,
    updatedAt: now,
  };

  store.customers = [customer, ...store.customers];
  appendActivity(store, {
    customerCode,
    actor: customer.accountManager,
    summary: `Created verified CRM customer account ${legalName} (${country}, ${preferredIncoterm} / ${paymentTerm}).`,
    eventType: 'created',
  });

  await writeStore(store);
  return { customer, snapshot: await getCrmCustomersSnapshot() };
}

export async function convertLeadToCrmCustomer(input: {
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
  const sourceLeadId = (input.sourceLeadId || '').trim();
  const legalName = (input.legalName || '').trim();
  const country = (input.country || '').trim();
  if (!sourceLeadId || !legalName || !country) {
    throw createHttpError(
      'Lead ID, buyer legal name, and country are required for CRM conversion.',
      400,
      'VALIDATION_ERROR'
    );
  }

  if (input.riskTier === 'high' || input.dueDiligenceApproved === false) {
    throw createHttpError(
      'Due diligence must be approved and risk cannot be High/Critical prior to direct CRM conversion.',
      409,
      'DILIGENCE_GATE_BLOCKED'
    );
  }

  const store = await readStore();
  const existing = store.customers.find(
    (c) =>
      c.sourceLeadId === sourceLeadId ||
      c.legalName.toLowerCase() === legalName.toLowerCase()
  );
  if (existing) {
    return { customer: existing, snapshot: await getCrmCustomersSnapshot() };
  }

  const now = new Date().toISOString();
  const customerCode = nextCustomerCode(store.customers);
  const contacts: CrmCustomerContact[] = [];
  if (input.primaryContact?.fullName?.trim()) {
    contacts.push({
      id: `cnt-${crypto.randomUUID().slice(0, 8)}`,
      fullName: input.primaryContact.fullName.trim(),
      roleTitle: (input.primaryContact.roleTitle || 'Produce Buyer').trim(),
      email: (input.primaryContact.email || '').trim(),
      phone: (input.primaryContact.phone || '').trim(),
      isPrimary: true,
      receivingRole: 'commercial',
    });
  }

  const destinationPorts: CrmDestinationPort[] = [];
  if ((input.portName || '').trim()) {
    destinationPorts.push({
      id: `prt-${crypto.randomUUID().slice(0, 8)}`,
      portName: (input.portName || '').trim(),
      unLocode: 'VERIFY',
      country,
      preferredTransport: 'sea_reefer',
      customsBrokerNote: 'Verify destination customs clearance docs.',
    });
  }

  const customer: CrmCustomerAccount = {
    id: `crm-${crypto.randomUUID().slice(0, 8)}`,
    customerCode,
    legalName,
    tradingName: legalName,
    country,
    city: (input.city || '').trim() || country,
    buyerType: (input.buyerType || '').trim() || 'Fresh Produce Importer',
    accountManager: (input.accountManager || '').trim() || 'Tarek El-Masry',
    status: 'active',
    paymentTerm: 'LC_AT_SIGHT',
    preferredIncoterm: 'FOB',
    preferredCurrency: 'USD',
    creditLimitUsd: 150000,
    openExposureUsd: 0,
    riskTier: input.riskTier === 'medium' ? 'medium' : 'low',
    dueDiligenceVerified: true,
    sourceLeadId,
    sourceLeadCode: (input.sourceLeadCode || '').trim() || null,
    productFocus: Array.isArray(input.productFocus) ? input.productFocus : [],
    requiredCertifications: Array.isArray(input.requiredCertifications)
      ? input.requiredCertifications
      : ['GlobalG.A.P.', 'Phytosanitary Certificate'],
    contacts,
    destinationPorts,
    notes: `Converted from qualified Lead ${input.sourceLeadCode || sourceLeadId}.`,
    isDemoData: false,
    createdAt: now,
    updatedAt: now,
  };

  store.customers = [customer, ...store.customers];
  appendActivity(store, {
    customerCode,
    actor: customer.accountManager,
    summary: `Converted qualified lead ${customer.sourceLeadCode || sourceLeadId} into CRM account ${customerCode}.`,
    eventType: 'converted_from_lead',
  });

  await writeStore(store);
  return { customer, snapshot: await getCrmCustomersSnapshot() };
}

export async function updateCrmCustomer(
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
  const store = await readStore();
  const idx = store.customers.findIndex((c) => c.id === customerId);
  if (idx < 0) {
    throw createHttpError('CRM customer account not found.', 404, 'NOT_FOUND');
  }

  const current = store.customers[idx];
  if (
    patch.creditLimitUsd !== undefined &&
    (!Number.isFinite(patch.creditLimitUsd) || patch.creditLimitUsd < 0)
  ) {
    throw createHttpError(
      'Credit limit must be a non-negative number.',
      400,
      'VALIDATION_ERROR'
    );
  }
  if (
    patch.openExposureUsd !== undefined &&
    (!Number.isFinite(patch.openExposureUsd) || patch.openExposureUsd < 0)
  ) {
    throw createHttpError(
      'Open credit exposure cannot be negative.',
      400,
      'VALIDATION_ERROR'
    );
  }

  const updated: CrmCustomerAccount = {
    ...current,
    status:
      patch.status && VALID_STATUSES.includes(patch.status)
        ? patch.status
        : current.status,
    paymentTerm:
      patch.paymentTerm && VALID_PAYMENT_TERMS.includes(patch.paymentTerm)
        ? patch.paymentTerm
        : current.paymentTerm,
    preferredIncoterm:
      patch.preferredIncoterm && VALID_INCOTERMS.includes(patch.preferredIncoterm)
        ? patch.preferredIncoterm
        : current.preferredIncoterm,
    preferredCurrency:
      patch.preferredCurrency && VALID_CURRENCIES.includes(patch.preferredCurrency)
        ? patch.preferredCurrency
        : current.preferredCurrency,
    creditLimitUsd:
      patch.creditLimitUsd !== undefined
        ? patch.creditLimitUsd
        : current.creditLimitUsd,
    openExposureUsd:
      patch.openExposureUsd !== undefined
        ? patch.openExposureUsd
        : current.openExposureUsd,
    accountManager:
      typeof patch.accountManager === 'string' && patch.accountManager.trim()
        ? patch.accountManager.trim()
        : current.accountManager,
    notes:
      typeof patch.notes === 'string' ? patch.notes.trim() : current.notes,
    updatedAt: new Date().toISOString(),
  };

  store.customers[idx] = updated;
  appendActivity(store, {
    customerCode: updated.customerCode,
    actor: updated.accountManager,
    summary: `Updated account terms: ${updated.status}, ${updated.preferredIncoterm}, ${updated.paymentTerm}, credit cap $${updated.creditLimitUsd.toLocaleString('en-US')} USD.`,
    eventType: 'updated',
  });

  await writeStore(store);
  return getCrmCustomersSnapshot();
}

export async function addCustomerContact(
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
  const fullName = (input.fullName || '').trim();
  if (!fullName) {
    throw createHttpError(
      'Contact full name is required.',
      400,
      'VALIDATION_ERROR'
    );
  }

  const store = await readStore();
  const idx = store.customers.findIndex((c) => c.id === customerId);
  if (idx < 0) {
    throw createHttpError('CRM customer account not found.', 404, 'NOT_FOUND');
  }

  const current = store.customers[idx];
  const receivingRole: CrmCustomerContact['receivingRole'] =
    input.receivingRole === 'logistics' ||
    input.receivingRole === 'finance' ||
    input.receivingRole === 'qc'
      ? input.receivingRole
      : 'commercial';

  const newContact: CrmCustomerContact = {
    id: `cnt-${crypto.randomUUID().slice(0, 8)}`,
    fullName,
    roleTitle: (input.roleTitle || '').trim() || 'Buyer Contact',
    email: (input.email || '').trim(),
    phone: (input.phone || '').trim(),
    isPrimary: Boolean(input.isPrimary),
    receivingRole,
  };

  const prevContacts = newContact.isPrimary
    ? current.contacts.map((c) => ({ ...c, isPrimary: false }))
    : current.contacts;

  store.customers[idx] = {
    ...current,
    contacts: [newContact, ...prevContacts],
    updatedAt: new Date().toISOString(),
  };

  appendActivity(store, {
    customerCode: current.customerCode,
    actor: current.accountManager,
    summary: `Added ${receivingRole} contact "${fullName}" to ${current.customerCode}.`,
    eventType: 'contact_added',
  });

  await writeStore(store);
  return getCrmCustomersSnapshot();
}

export async function addCustomerDestinationPort(
  customerId: string,
  input: {
    portName: string;
    unLocode?: string;
    country?: string;
    preferredTransport?: CrmDestinationPort['preferredTransport'];
    customsBrokerNote?: string;
  }
): Promise<CrmCustomersSnapshot> {
  const portName = (input.portName || '').trim();
  if (!portName) {
    throw createHttpError('Destination port name is required.', 400, 'VALIDATION_ERROR');
  }

  const store = await readStore();
  const idx = store.customers.findIndex((c) => c.id === customerId);
  if (idx < 0) {
    throw createHttpError('CRM customer account not found.', 404, 'NOT_FOUND');
  }

  const current = store.customers[idx];
  const preferredTransport: CrmDestinationPort['preferredTransport'] =
    input.preferredTransport === 'air_cargo' ||
    input.preferredTransport === 'land_truck'
      ? input.preferredTransport
      : 'sea_reefer';

  const port: CrmDestinationPort = {
    id: `prt-${crypto.randomUUID().slice(0, 8)}`,
    portName,
    unLocode: (input.unLocode || '').trim().toUpperCase() || 'TBD',
    country: (input.country || '').trim() || current.country,
    preferredTransport,
    customsBrokerNote: (input.customsBrokerNote || '').trim(),
  };

  store.customers[idx] = {
    ...current,
    destinationPorts: [port, ...current.destinationPorts],
    updatedAt: new Date().toISOString(),
  };

  appendActivity(store, {
    customerCode: current.customerCode,
    actor: current.accountManager,
    summary: `Added destination port ${portName} (${port.unLocode}) for ${current.customerCode}.`,
    eventType: 'port_added',
  });

  await writeStore(store);
  return getCrmCustomersSnapshot();
}

export async function stageCreditLimitReviewInWorkflow(
  customerId: string,
  input: {
    proposedCreditLimitUsd: number;
    proposedPaymentTerm?: PaymentTermCode;
    justification: string;
  }
): Promise<CrmCustomersSnapshot> {
  const justification = (input.justification || '').trim();
  if (
    !Number.isFinite(input.proposedCreditLimitUsd) ||
    input.proposedCreditLimitUsd < 0 ||
    !justification
  ) {
    throw createHttpError(
      'Valid proposed credit limit and written justification are required.',
      400,
      'VALIDATION_ERROR'
    );
  }

  const store = await readStore();
  const cust = store.customers.find((c) => c.id === customerId);
  if (!cust) {
    throw createHttpError('CRM customer account not found.', 404, 'NOT_FOUND');
  }

  const nextTerm =
    input.proposedPaymentTerm && VALID_PAYMENT_TERMS.includes(input.proposedPaymentTerm)
      ? input.proposedPaymentTerm
      : cust.paymentTerm;

  await createCustomApprovalRequest({
    title: `Credit & Term Review: ${cust.tradingName} (${cust.customerCode})`,
    workflowRuleId: 'rule-dd-waiver',
    priority: 'high',
    requestedBy: cust.accountManager,
    summary: `Proposed credit ceiling change $${cust.creditLimitUsd.toLocaleString('en-US')} -> $${input.proposedCreditLimitUsd.toLocaleString('en-US')} USD (${cust.paymentTerm} -> ${nextTerm}). Justification: ${justification}`,
    amountDisplay: `$${input.proposedCreditLimitUsd.toLocaleString('en-US')} USD`,
    linkedModuleId: 'crm_customers',
    referenceCode: `${cust.customerCode}-CR`,
  });

  appendActivity(store, {
    customerCode: cust.customerCode,
    actor: cust.accountManager,
    summary: `Staged multi-stage credit review in Tasks & Approvals ($${cust.creditLimitUsd.toLocaleString('en-US')} -> $${input.proposedCreditLimitUsd.toLocaleString('en-US')} USD).`,
    eventType: 'credit_review_staged',
  });
  await writeStore(store);

  return getCrmCustomersSnapshot();
}

export async function generateCrmCustomerBrief(
  customerId: string,
  dataScope: DataClassificationMode = 'test_data'
): Promise<CrmAccountBrief> {
  const snapshot = await getCrmCustomersSnapshot();
  const cust = snapshot.customers.find((c) => c.id === customerId);
  if (!cust) {
    throw createHttpError('CRM customer account not found.', 404, 'NOT_FOUND');
  }

  const runtime = await getSystemRuntimeSettingsPayload();
  const linked = snapshot.linkedInquiriesSummary[cust.id] ?? {
    inquiryCount: 0,
    approvedQuotationCount: 0,
    totalApprovedUsd: 0,
    latestInquiryCode: null,
  };

  const aiRes = await callHermesBackend({
    feature: 'chat_completions',
    dataScope,
    systemPrompt:
      'You are the Commercial Export Account Advisor for Smart AI Trader. Provide strictly read-only operational guidance based ONLY on supplied CRM account data. Return JSON with keys: summary (string), paymentGuidance (string), nextActions (string[] max 4).',
    userPrompt: JSON.stringify({
      customerCode: cust.customerCode,
      legalName: cust.legalName,
      country: cust.country,
      status: cust.status,
      paymentTerm: cust.paymentTerm,
      preferredIncoterm: cust.preferredIncoterm,
      creditLimitUsd: cust.creditLimitUsd,
      openExposureUsd: cust.openExposureUsd,
      productFocus: cust.productFocus,
      certifications: cust.requiredCertifications,
      ports: cust.destinationPorts.map((p) => `${p.portName} (${p.unLocode})`),
      linkedInquiries: linked,
    }),
    sessionId: `crm-brief:${cust.customerCode}`,
    responseFormatJson: true,
  });

  let parsed: {
    summary?: string;
    paymentGuidance?: string;
    nextActions?: unknown;
  } = {};
  try {
    parsed = JSON.parse(aiRes.text || '{}') as typeof parsed;
  } catch {
    parsed = {
      summary: aiRes.text || 'Account summary ready for commercial review.',
      paymentGuidance: `${cust.paymentTerm} / ${cust.preferredIncoterm}`,
      nextActions: [],
    };
  }

  const store = await readStore();
  appendActivity(store, {
    customerCode: cust.customerCode,
    actor: `AI Account Advisor (${runtime.effective.activeAiLabel})`,
    summary: `Generated read-only seasonal account brief for ${cust.customerCode}.`,
    eventType: 'brief_generated',
  });
  await writeStore(store);

  return {
    customerId: cust.id,
    generatedAt: new Date().toISOString(),
    providerLabel: runtime.effective.activeAiLabel,
    summary:
      typeof parsed.summary === 'string' && parsed.summary.trim()
        ? parsed.summary.trim()
        : `Account ${cust.customerCode} configured on ${cust.paymentTerm} (${cust.preferredIncoterm}).`,
    paymentGuidance:
      typeof parsed.paymentGuidance === 'string' && parsed.paymentGuidance.trim()
        ? parsed.paymentGuidance.trim()
        : `Enforce ${cust.paymentTerm} against $${cust.creditLimitUsd.toLocaleString('en-US')} USD ceiling.`,
    nextActions: Array.isArray(parsed.nextActions)
      ? parsed.nextActions.map((x) => String(x).trim()).filter(Boolean).slice(0, 4)
      : [],
  };
}
