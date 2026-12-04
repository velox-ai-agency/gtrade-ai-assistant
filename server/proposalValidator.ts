import crypto from 'node:crypto';
import {
  AssistantProposal,
  ScopedContextPacket,
  ScopedRecordType,
} from '../src/types/hermes';
import {
  WorkflowDomainCategory,
  WorkflowPriority,
} from '../src/types/workflow';
import { ModuleId } from '../src/types/navigation';
import {
  findProposalInConversation,
  updateProposalStatusInConversation,
} from './assistantConversationStore';
import {
  readCompanyProfilesStore,
  updateCompanyProfileDraft,
} from './companyProfilesStore';
import {
  createBuyerInquiry,
  CreateBuyerInquiryInput,
  readInquiriesStore,
  updateBuyerInquiry,
} from './inquiriesStore';
import { createNewQuotationVersion } from './pricingQuotationEngine';
import {
  createCustomProduct,
  listAllCatalogSummary,
} from './productCatalogExtrasStore';
import {
  createCustomLead,
  CreateCustomLeadInput,
  listExistingLeadNames,
} from './customLeadsStore';
import { createTaskAssignment } from './workflowEngineStore';

const FORBIDDEN_FIELD_TOKENS = new Set([
  'price',
  'unitprice',
  'unit_price',
  'totalprice',
  'total_price',
  'cost',
  'freight',
  'freightfixed',
  'freight_fixed',
  'insurance',
  'insurancefixed',
  'insurance_fixed',
  'exchangerate',
  'exchange_rate',
  'pricinginputs',
  'pricing_inputs',
  'margin',
  'markup',
  'approve',
  'approved',
  'confirm',
  'confirmed',
  'approvalstatus',
  'approval_status',
  'status',
  'delete',
  'remove',
  'exporterconfirmedat',
]);

const FORBIDDEN_ACTION_REGEX =
  /price|unit_?price|total_?price|freight|insurance|exchange_?rate|approve|confirm|delete|remove|edit_approved|direct_edit/i;

interface RawProposalCandidate {
  field?: unknown;
  action?: unknown;
  proposedValue?: unknown;
  proposed_value?: unknown;
  value?: unknown;
  reason?: unknown;
  payload?: unknown;
  actionPayload?: unknown;
}

const INQUIRY_FIELD_MAP: Record<
  string,
  {
    canonicalField: string;
    packetKey: string;
    label: string;
    kind: 'string' | 'positive_number' | 'incoterm';
  }
> = {
  buyername: { canonicalField: 'buyerName', packetKey: 'buyerName', label: 'Buyer Name', kind: 'string' },
  buyer_name: { canonicalField: 'buyerName', packetKey: 'buyerName', label: 'Buyer Name', kind: 'string' },
  buyercompany: { canonicalField: 'buyerCompany', packetKey: 'buyerCompany', label: 'Buyer Company', kind: 'string' },
  buyer_company: { canonicalField: 'buyerCompany', packetKey: 'buyerCompany', label: 'Buyer Company', kind: 'string' },
  buyercountry: { canonicalField: 'buyerCountry', packetKey: 'buyerCountry', label: 'Buyer Country', kind: 'string' },
  buyer_country: { canonicalField: 'buyerCountry', packetKey: 'buyerCountry', label: 'Buyer Country', kind: 'string' },
  destination: { canonicalField: 'destinationCountry', packetKey: 'destination', label: 'Destination', kind: 'string' },
  destinationcountry: { canonicalField: 'destinationCountry', packetKey: 'destination', label: 'Destination', kind: 'string' },
  destination_country: { canonicalField: 'destinationCountry', packetKey: 'destination', label: 'Destination', kind: 'string' },
  product: { canonicalField: 'productName', packetKey: 'product', label: 'Product', kind: 'string' },
  productname: { canonicalField: 'productName', packetKey: 'product', label: 'Product', kind: 'string' },
  product_name: { canonicalField: 'productName', packetKey: 'product', label: 'Product', kind: 'string' },
  variety: { canonicalField: 'variety', packetKey: 'variety', label: 'Variety', kind: 'string' },
  grade: { canonicalField: 'grade', packetKey: 'grade', label: 'Grade', kind: 'string' },
  size: { canonicalField: 'size', packetKey: 'size', label: 'Size', kind: 'string' },
  packaging: { canonicalField: 'packaging', packetKey: 'packaging', label: 'Packaging', kind: 'string' },
  quantity: { canonicalField: 'quantityValue', packetKey: 'quantityValue', label: 'Quantity', kind: 'positive_number' },
  quantityvalue: { canonicalField: 'quantityValue', packetKey: 'quantityValue', label: 'Quantity', kind: 'positive_number' },
  quantity_value: { canonicalField: 'quantityValue', packetKey: 'quantityValue', label: 'Quantity', kind: 'positive_number' },
  quantityunit: { canonicalField: 'quantityUnit', packetKey: 'quantityUnit', label: 'Unit', kind: 'string' },
  quantity_unit: { canonicalField: 'quantityUnit', packetKey: 'quantityUnit', label: 'Unit', kind: 'string' },
  incoterm: { canonicalField: 'incoterm', packetKey: 'incoterm', label: 'Incoterm', kind: 'incoterm' },
  specialrequirements: { canonicalField: 'specialRequirements', packetKey: 'specialRequirements', label: 'Special Requirements', kind: 'string' },
  special_requirements: { canonicalField: 'specialRequirements', packetKey: 'specialRequirements', label: 'Special Requirements', kind: 'string' },
  notes: { canonicalField: 'notes', packetKey: 'notes', label: 'Notes', kind: 'string' },
};

const DRAFT_PROFILE_FIELD_MAP: Record<
  string,
  { canonicalField: string; label: string; allowBlank: boolean }
> = {
  companyname: { canonicalField: 'companyName', label: 'Company Name', allowBlank: false },
  company_name: { canonicalField: 'companyName', label: 'Company Name', allowBlank: false },
  country: { canonicalField: 'country', label: 'Country', allowBlank: false },
  businessactivity: { canonicalField: 'businessActivity', label: 'Business Activity', allowBlank: false },
  business_activity: { canonicalField: 'businessActivity', label: 'Business Activity', allowBlank: false },
  notes: { canonicalField: 'notes', label: 'Notes', allowBlank: true },
};

function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (match) return match[1].trim();
  const embeddedMatch = trimmed.match(/```(?:json)?\s*(\{[\s\S]*?\})\s*```/i);
  if (embeddedMatch) return embeddedMatch[1].trim();
  return trimmed;
}

export function parseHermesReplyAndProposals(
  rawText: string,
  packet: ScopedContextPacket,
  options?: { isPartial?: boolean }
): {
  replyText: string;
  proposals: AssistantProposal[];
  malformedStructuredOutput: boolean;
  malformedNotice?: string;
} {
  const cleaned = stripCodeFences(rawText);
  if (!cleaned) {
    return {
      replyText: 'No response text returned from Hermes.',
      proposals: [],
      malformedStructuredOutput: false,
    };
  }

  let parsed: unknown = null;
  const looksStructured = cleaned.startsWith('{') || cleaned.startsWith('[');
  if (looksStructured) {
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      return {
        replyText: rawText.trim(),
        proposals: [],
        malformedStructuredOutput: true,
        malformedNotice:
          'The AI suggestion could not be read cleanly as structured output. Shown only as a plain AI note; nothing was applied.',
      };
    }
  } else {
    return {
      replyText: rawText.trim(),
      proposals: [],
      malformedStructuredOutput: false,
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      replyText: rawText.trim(),
      proposals: [],
      malformedStructuredOutput: true,
      malformedNotice:
        'The AI suggestion did not match the expected structure. Shown only as a plain AI note; nothing was applied.',
    };
  }

  const obj = parsed as Record<string, unknown>;
  const rawCandidates: RawProposalCandidate[] = [];
  if (obj.proposals !== undefined) {
    if (!Array.isArray(obj.proposals)) {
      return {
        replyText: rawText.trim(),
        proposals: [],
        malformedStructuredOutput: true,
        malformedNotice:
          'The AI suggestion proposals list could not be read cleanly. Shown only as a plain AI note; nothing was applied.',
      };
    }
    for (const p of obj.proposals) {
      if (!p || typeof p !== 'object' || Array.isArray(p)) {
        return {
          replyText: rawText.trim(),
          proposals: [],
          malformedStructuredOutput: true,
          malformedNotice:
            'The AI suggestion contained a malformed proposal item. Shown only as a plain AI note; nothing was applied.',
        };
      }
      const cand = p as RawProposalCandidate;
      if (typeof cand.field !== 'string' && typeof cand.action !== 'string') {
        return {
          replyText: rawText.trim(),
          proposals: [],
          malformedStructuredOutput: true,
          malformedNotice:
            'The AI suggestion was missing required proposal fields. Shown only as a plain AI note; nothing was applied.',
        };
      }
      rawCandidates.push(cand);
    }
  } else if (obj.proposal !== undefined) {
    if (!obj.proposal || typeof obj.proposal !== 'object' || Array.isArray(obj.proposal)) {
      return {
        replyText: rawText.trim(),
        proposals: [],
        malformedStructuredOutput: true,
        malformedNotice:
          'The AI suggestion contained a malformed proposal object. Shown only as a plain AI note; nothing was applied.',
      };
    }
    rawCandidates.push(obj.proposal as RawProposalCandidate);
  } else if (obj.field !== undefined || obj.action !== undefined) {
    rawCandidates.push(obj as RawProposalCandidate);
  } else if (
    typeof obj.answer !== 'string' &&
    typeof obj.reply !== 'string' &&
    typeof obj.message !== 'string'
  ) {
    return {
      replyText: rawText.trim(),
      proposals: [],
      malformedStructuredOutput: true,
      malformedNotice:
        'The AI suggestion did not match the expected structure. Shown only as a plain AI note; nothing was applied.',
    };
  }

  const replyText =
    typeof obj.answer === 'string' && obj.answer.trim()
      ? obj.answer.trim()
      : typeof obj.reply === 'string' && obj.reply.trim()
        ? obj.reply.trim()
        : typeof obj.message === 'string' && obj.message.trim()
          ? obj.message.trim()
          : rawCandidates.length > 0
            ? 'Review the suggested change below.'
            : rawText.trim();

  const isPartial = Boolean(options?.isPartial);
  const proposals = rawCandidates.map((cand) => {
    const validated = validateProposalCandidate(cand, packet);
    if (isPartial && validated.status === 'pending') {
      return {
        ...validated,
        blockedByPartial: true,
        partialConfirmed: false,
      };
    }
    return validated;
  });

  return {
    replyText,
    proposals,
    malformedStructuredOutput: false,
  };
}

export function validateProposalCandidate(
  candidate: RawProposalCandidate,
  packet: ScopedContextPacket
): AssistantProposal {
  const nowIso = new Date().toISOString();
  const sessionParts = (packet.sessionId || '').split(':');
  const sessionRecordType: ScopedRecordType =
    sessionParts[1] === 'company_profile' ||
    sessionParts[1] === 'buyer_inquiry' ||
    sessionParts[1] === 'quotation' ||
    sessionParts[1] === 'workspace'
      ? (sessionParts[1] as ScopedRecordType)
      : 'workspace';
  const sessionRecordId = sessionParts.slice(2).join(':') || 'default';

  const recordType = packet.openRecord?.recordType ?? sessionRecordType;
  const recordId = packet.openRecord?.recordId ?? sessionRecordId;
  const rawField = typeof candidate.field === 'string' ? candidate.field.trim() : '';
  const rawAction = typeof candidate.action === 'string' ? candidate.action.trim() : '';
  const normalizedFieldKey = rawField.toLowerCase().replace(/\s+/g, '');
  const rawProposed =
    candidate.proposedValue !== undefined
      ? candidate.proposedValue
      : candidate.proposed_value !== undefined
        ? candidate.proposed_value
        : candidate.value;
  const reason =
    typeof candidate.reason === 'string' && candidate.reason.trim()
      ? candidate.reason.trim()
      : 'Suggested by Hermes based on the open record.';

  const baseRejected = (
    rejectionKind: AssistantProposal['rejectionKind'],
    rejectionReason: string,
    fieldLabel = rawField || rawAction || 'Proposal'
  ): AssistantProposal => ({
    id: `prop-${crypto.randomUUID().slice(0, 8)}`,
    recordType,
    recordId,
    field: rawField || rawAction || 'unknown',
    fieldLabel,
    ...(rawAction ? { action: rawAction } : {}),
    currentValue: null,
    proposedValue:
      typeof rawProposed === 'number' || typeof rawProposed === 'string'
        ? rawProposed
        : rawProposed === null || rawProposed === undefined
          ? null
          : String(rawProposed),
    reason,
    status: 'rejected',
    rejectionKind,
    rejectionReason,
    createdAt: nowIso,
  });

  // 1. Forbidden actions check (prices, approvals, confirmations, deletions)
  if (
    FORBIDDEN_FIELD_TOKENS.has(normalizedFieldKey) ||
    (rawAction && FORBIDDEN_ACTION_REGEX.test(rawAction)) ||
    (rawField && FORBIDDEN_ACTION_REGEX.test(rawField))
  ) {
    return baseRejected(
      'forbidden_action',
      'Invalid suggestion ignored: proposals can never set prices, approve quotations, confirm profiles, edit confirmed/approved records directly, or delete records.'
    );
  }

  // 1b. Cross-App Creation Proposals (valid on ANY screen: workspace, buyer_inquiry, company_profile)
  const normalizedAction = rawAction.toLowerCase().replace(/[\s-]+/g, '_');
  const rawPayloadObj =
    candidate.payload &&
    typeof candidate.payload === 'object' &&
    !Array.isArray(candidate.payload)
      ? (candidate.payload as Record<string, unknown>)
      : candidate.actionPayload &&
          typeof candidate.actionPayload === 'object' &&
          !Array.isArray(candidate.actionPayload)
        ? (candidate.actionPayload as Record<string, unknown>)
        : {};

  // Reject any attempt to sneak forbidden price/approval/status keys inside action payload
  for (const k of Object.keys(rawPayloadObj)) {
    const cleanKey = k.toLowerCase().replace(/[\s_-]+/g, '');
    if (
      FORBIDDEN_FIELD_TOKENS.has(cleanKey) ||
      FORBIDDEN_FIELD_TOKENS.has(k.toLowerCase())
    ) {
      return baseRejected(
        'forbidden_action',
        'Invalid suggestion ignored: cross-app proposals can never set prices, margins, or approval statuses.'
      );
    }
  }

  if (normalizedAction === 'create_product') {
    const productName =
      (typeof rawPayloadObj.name === 'string' && rawPayloadObj.name.trim()) ||
      (typeof rawProposed === 'string' ? rawProposed.trim() : '');
    if (!productName) {
      return baseRejected(
        'invalid_value',
        'Invalid suggestion ignored: Product name is required to add a catalog item.',
        'Add Catalog Product'
      );
    }

    const existingNames =
      packet.workspaceCatalogSummary?.existingProductNames ?? [];
    if (
      existingNames.some(
        (existing) => existing.trim().toLowerCase() === productName.toLowerCase()
      )
    ) {
      return baseRejected(
        'non_editable_state',
        `Product "${productName}" already exists in the Product Master Catalog.`,
        'Add Catalog Product'
      );
    }

    const allowedKeys = [
      'name',
      'arabicName',
      'commercialName',
      'botanicalName',
      'categoryId',
      'subcategory',
      'description',
      'originCountry',
      'productType',
      'salesDescription',
      'exportMarkets',
      'commercialUnit',
      'minimumOrderQuantity',
      'hsCode',
      'growingSeason',
      'harvestPeriod',
      'harvestRegions',
      'storageTemperatureRange',
      'relativeHumidityRange',
      'shelfLifeInfo',
    ];
    const cleanPayload: Record<string, unknown> = { name: productName };
    for (const k of allowedKeys) {
      if (k !== 'name' && rawPayloadObj[k] !== undefined) {
        cleanPayload[k] = rawPayloadObj[k];
      }
    }

    return {
      id: `prop-${crypto.randomUUID().slice(0, 8)}`,
      recordType,
      recordId,
      proposalKind: 'create_product',
      action: 'create_product',
      field: 'productCatalog',
      fieldLabel: 'Add Catalog Product',
      actionPayload: cleanPayload,
      currentValue: 'Not in catalog',
      proposedValue: productName,
      reason,
      status: 'pending',
      createdAt: nowIso,
    };
  }

  if (normalizedAction === 'create_inquiry') {
    if (!packet.companyProfileContext.isConfirmed) {
      return baseRejected(
        'non_editable_state',
        'Confirm the company profile first before creating a buyer inquiry.',
        'Create Buyer Inquiry'
      );
    }

    const cleanStr = (v: unknown): string =>
      typeof v === 'string' ? v.trim() : '';
    const productName =
      cleanStr(rawPayloadObj.productName) ||
      cleanStr(rawPayloadObj.product) ||
      (typeof rawProposed === 'string' ? rawProposed.trim() : '');
    const buyerName = cleanStr(rawPayloadObj.buyerName);
    const buyerCompany = cleanStr(rawPayloadObj.buyerCompany);
    const buyerCountry = cleanStr(rawPayloadObj.buyerCountry);
    const destinationCountry =
      cleanStr(rawPayloadObj.destinationCountry) ||
      cleanStr(rawPayloadObj.destination);
    const variety = cleanStr(rawPayloadObj.variety);
    const grade = cleanStr(rawPayloadObj.grade);
    const size = cleanStr(rawPayloadObj.size);
    const packaging = cleanStr(rawPayloadObj.packaging);
    const incoterm = cleanStr(rawPayloadObj.incoterm).toUpperCase();
    const specialRequirements = cleanStr(rawPayloadObj.specialRequirements);
    const notes = cleanStr(rawPayloadObj.notes);
    const quantityUnit = cleanStr(rawPayloadObj.quantityUnit);

    let quantityValue: number | null = null;
    if (
      rawPayloadObj.quantityValue !== undefined &&
      rawPayloadObj.quantityValue !== null &&
      String(rawPayloadObj.quantityValue).trim() !== ''
    ) {
      const parsedNum = Number(
        String(rawPayloadObj.quantityValue).replace(/,/g, '').trim()
      );
      if (!Number.isFinite(parsedNum) || parsedNum <= 0) {
        return baseRejected(
          'invalid_value',
          'Invalid suggestion ignored: Inquiry quantity must be a positive number.',
          'Create Buyer Inquiry'
        );
      }
      quantityValue = parsedNum;
    }

    if (!buyerName && !buyerCompany && !productName) {
      return baseRejected(
        'invalid_value',
        'Invalid suggestion ignored: Buyer inquiry needs a buyer name, company, or product.',
        'Create Buyer Inquiry'
      );
    }

    const cleanPayload: Record<string, unknown> = {
      ...(buyerName ? { buyerName } : {}),
      ...(buyerCompany ? { buyerCompany } : {}),
      ...(buyerCountry ? { buyerCountry } : {}),
      ...(destinationCountry ? { destinationCountry } : {}),
      ...(productName ? { productName } : {}),
      ...(variety ? { variety } : {}),
      ...(grade ? { grade } : {}),
      ...(size ? { size } : {}),
      ...(packaging ? { packaging } : {}),
      ...(quantityValue !== null ? { quantityValue } : {}),
      ...(quantityUnit ? { quantityUnit } : {}),
      ...(incoterm ? { incoterm } : {}),
      ...(specialRequirements ? { specialRequirements } : {}),
      ...(notes ? { notes } : {}),
    };

    const summaryValue =
      [
        productName,
        buyerCompany || buyerName,
        quantityValue !== null
          ? `${quantityValue}${quantityUnit ? ` ${quantityUnit}` : ''}`
          : '',
        incoterm,
      ]
        .filter(Boolean)
        .join(' · ') || 'New Buyer Inquiry';

    return {
      id: `prop-${crypto.randomUUID().slice(0, 8)}`,
      recordType,
      recordId,
      proposalKind: 'create_inquiry',
      action: 'create_inquiry',
      field: 'buyerInquiries',
      fieldLabel: 'Create Buyer Inquiry',
      actionPayload: cleanPayload,
      currentValue: 'New draft',
      proposedValue: summaryValue,
      reason,
      status: 'pending',
      createdAt: nowIso,
    };
  }

  if (normalizedAction === 'create_task') {
    const title =
      (typeof rawPayloadObj.title === 'string' && rawPayloadObj.title.trim()) ||
      (typeof rawProposed === 'string' ? rawProposed.trim() : '');
    if (!title) {
      return baseRejected(
        'invalid_value',
        'Invalid suggestion ignored: Operational task needs a title.',
        'Create Operational Task'
      );
    }

    const assigneeName =
      (typeof rawPayloadObj.assigneeName === 'string' &&
        rawPayloadObj.assigneeName.trim()) ||
      'Export Desk Coordinator';
    const assigneeRole =
      (typeof rawPayloadObj.assigneeRole === 'string' &&
        rawPayloadObj.assigneeRole.trim()) ||
      'Export Coordinator';
    const rawDue =
      typeof rawPayloadObj.dueDate === 'string'
        ? rawPayloadObj.dueDate.trim()
        : '';
    const dueDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDue)
      ? rawDue
      : new Date(Date.now() + 3 * 86400_000).toISOString().slice(0, 10);

    const validPriorities = new Set(['low', 'medium', 'high', 'urgent']);
    const rawPrio =
      typeof rawPayloadObj.priority === 'string'
        ? rawPayloadObj.priority.trim().toLowerCase()
        : 'medium';
    const priority = validPriorities.has(rawPrio) ? rawPrio : 'medium';

    const validCategories = new Set([
      'commercial_quotation',
      'ai_workforce',
      'company_profile',
      'procurement_sourcing',
      'due_diligence',
      'cold_chain_ops',
    ]);
    const rawCat =
      typeof rawPayloadObj.category === 'string'
        ? rawPayloadObj.category.trim()
        : 'commercial_quotation';
    const category = validCategories.has(rawCat)
      ? rawCat
      : 'commercial_quotation';

    const cleanPayload: Record<string, unknown> = {
      title,
      assigneeName,
      assigneeRole,
      dueDate,
      priority,
      category,
      ...(typeof rawPayloadObj.linkedModuleId === 'string' &&
      rawPayloadObj.linkedModuleId.trim()
        ? { linkedModuleId: rawPayloadObj.linkedModuleId.trim() }
        : {}),
      ...(typeof rawPayloadObj.linkedRecordRef === 'string' &&
      rawPayloadObj.linkedRecordRef.trim()
        ? { linkedRecordRef: rawPayloadObj.linkedRecordRef.trim() }
        : {}),
      ...(typeof rawPayloadObj.notes === 'string' && rawPayloadObj.notes.trim()
        ? { notes: rawPayloadObj.notes.trim() }
        : {}),
    };

    return {
      id: `prop-${crypto.randomUUID().slice(0, 8)}`,
      recordType,
      recordId,
      proposalKind: 'create_task',
      action: 'create_task',
      field: 'operationalTasks',
      fieldLabel: 'Create Operational Task',
      actionPayload: cleanPayload,
      currentValue: 'New task',
      proposedValue: title,
      reason,
      status: 'pending',
      createdAt: nowIso,
    };
  }

  if (normalizedAction === 'create_lead') {
    const cleanStr = (v: unknown): string =>
      typeof v === 'string' ? v.trim() : '';
    const explicitLegal =
      cleanStr(rawPayloadObj.legalName) || cleanStr(rawPayloadObj.companyName);
    const fallbackProposed =
      typeof rawProposed === 'string'
        ? rawProposed.trim().replace(/\s*\([^)]*\)\s*$/, '').trim() ||
          rawProposed.trim()
        : '';
    const legalName = explicitLegal || fallbackProposed;

    if (!legalName) {
      return baseRejected(
        'invalid_value',
        'Invalid suggestion ignored: Buyer company name is required to add a lead.',
        'Add Candidate Buyer Lead'
      );
    }

    const existingLeadNames =
      packet.workspaceCatalogSummary?.existingLeadNames ?? [];
    if (
      existingLeadNames.some(
        (existing) => existing.trim().toLowerCase() === legalName.toLowerCase()
      )
    ) {
      return baseRejected(
        'non_editable_state',
        `Buyer "${legalName}" already exists in the Lead Database.`,
        'Add Candidate Buyer Lead'
      );
    }

    const country = cleanStr(rawPayloadObj.country) || 'Netherlands';
    const regionOrCity = cleanStr(rawPayloadObj.regionOrCity) || 'Main Port';
    const buyerType =
      cleanStr(rawPayloadObj.buyerType) || 'fresh_produce_importer';
    const product = cleanStr(rawPayloadObj.product) || 'Fresh Oranges';
    const variety = cleanStr(rawPayloadObj.variety) || 'Export Grade';

    const allowedKeys = [
      'country',
      'regionOrCity',
      'buyerType',
      'product',
      'products',
      'variety',
      'varieties',
      'website',
      'companySize',
      'estimatedPurchasingPotentialUsd',
      'certificationsRequired',
      'notes',
      'sourceUrl',
    ];
    const cleanPayload: Record<string, unknown> = {
      legalName,
      country,
      regionOrCity,
      buyerType,
      product,
      variety,
    };
    for (const k of allowedKeys) {
      if (rawPayloadObj[k] !== undefined && cleanPayload[k] === undefined) {
        cleanPayload[k] = rawPayloadObj[k];
      }
    }

    return {
      id: `prop-${crypto.randomUUID().slice(0, 8)}`,
      recordType,
      recordId,
      proposalKind: 'create_lead',
      action: 'create_lead',
      field: 'leadIntelligence',
      fieldLabel: 'Add Candidate Buyer Lead',
      actionPayload: cleanPayload,
      currentValue: 'Not in Lead Database',
      proposedValue: `${legalName} (${country})`,
      reason,
      status: 'pending',
      createdAt: nowIso,
    };
  }

  // 2. Record must exist and be editable in its current state for field_edit proposals
  if (!packet.openRecord || recordType === 'workspace') {
    return baseRejected(
      'non_editable_state',
      'Invalid suggestion ignored: no editable open record is selected.'
    );
  }

  if (recordType === 'quotation') {
    return baseRejected(
      'forbidden_action',
      'Invalid suggestion ignored: approved quotations cannot be edited directly by proposals.'
    );
  }

  if (recordType === 'company_profile') {
    const isConfirmed =
      packet.openRecord.data.status === 'confirmed' ||
      packet.openRecord.data.isConfirmed === true;
    if (isConfirmed) {
      return baseRejected(
        'forbidden_action',
        'Invalid suggestion ignored: confirmed company profiles cannot be edited directly. Use staged edits instead.'
      );
    }

    const spec = DRAFT_PROFILE_FIELD_MAP[normalizedFieldKey];
    if (!spec) {
      return baseRejected(
        'unknown_field',
        `Invalid suggestion ignored: field "${rawField}" does not exist or is not editable on a profile draft.`
      );
    }

    if (typeof rawProposed !== 'string' || (!spec.allowBlank && !rawProposed.trim())) {
      return baseRejected(
        'invalid_value',
        `Invalid suggestion ignored: ${spec.label} cannot be blank.`,
        spec.label
      );
    }

    const rawCurrent = packet.openRecord.data[spec.canonicalField];
    const currentValue =
      typeof rawCurrent === 'string' &&
      rawCurrent !== 'unanswered' &&
      rawCurrent !== 'unknown'
        ? rawCurrent
        : null;

    return {
      id: `prop-${crypto.randomUUID().slice(0, 8)}`,
      recordType,
      recordId,
      field: spec.canonicalField,
      fieldLabel: spec.label,
      currentValue,
      proposedValue: rawProposed.trim(),
      reason,
      status: 'pending',
      createdAt: nowIso,
    };
  }

  // 3. Buyer inquiry field validation (matching manual entry rules strictly)
  if (recordType === 'buyer_inquiry') {
    if (recordId === 'new-inquiry' || recordId === 'draft-new') {
      return baseRejected(
        'non_editable_state',
        'Invalid suggestion ignored: save or open an inquiry record before applying proposals.'
      );
    }

    const spec = INQUIRY_FIELD_MAP[normalizedFieldKey];
    if (!spec) {
      return baseRejected(
        'unknown_field',
        `Invalid suggestion ignored: field "${rawField}" does not exist on buyer inquiries.`
      );
    }

    const rawCurrent = packet.openRecord.data[spec.packetKey];
    const currentValue =
      typeof rawCurrent === 'number' || typeof rawCurrent === 'string'
        ? rawCurrent
        : null;

    const isApprovedRecord =
      packet.openRecord.data.status === 'approved' ||
      packet.openRecord.data.isApprovedQuotation === true;

    if (spec.kind === 'positive_number') {
      const cleanedNum =
        typeof rawProposed === 'number'
          ? rawProposed
          : typeof rawProposed === 'string'
            ? Number(rawProposed.replace(/,/g, '').trim())
            : NaN;
      if (!Number.isFinite(cleanedNum) || cleanedNum <= 0) {
        return {
          ...baseRejected(
            'invalid_value',
            'Invalid suggestion ignored: Quantity must be a positive number.',
            spec.label
          ),
          field: spec.canonicalField,
          currentValue,
        };
      }
      return {
        id: `prop-${crypto.randomUUID().slice(0, 8)}`,
        recordType,
        recordId,
        field: spec.canonicalField,
        fieldLabel: spec.label,
        currentValue,
        proposedValue: cleanedNum,
        reason,
        status: 'pending',
        ...(isApprovedRecord ? { requiresNewVersion: true } : {}),
        createdAt: nowIso,
      };
    }

    if (typeof rawProposed !== 'string') {
      return {
        ...baseRejected(
          'invalid_value',
          `Invalid suggestion ignored: ${spec.label} must be text.`,
          spec.label
        ),
        field: spec.canonicalField,
        currentValue,
      };
    }

    const trimmed =
      spec.kind === 'incoterm'
        ? rawProposed.trim().toUpperCase()
        : rawProposed.trim();

    if (spec.kind === 'incoterm' && (!trimmed || trimmed.length > 16)) {
      return {
        ...baseRejected(
          'invalid_value',
          'Invalid suggestion ignored: Incoterm must be a valid short trade term (e.g. FOB, CIF).',
          spec.label
        ),
        field: spec.canonicalField,
        currentValue,
      };
    }

    return {
      id: `prop-${crypto.randomUUID().slice(0, 8)}`,
      recordType,
      recordId,
      field: spec.canonicalField,
      fieldLabel: spec.label,
      currentValue,
      proposedValue: trimmed,
      reason,
      status: 'pending',
      ...(isApprovedRecord ? { requiresNewVersion: true } : {}),
      createdAt: nowIso,
    };
  }

  return baseRejected(
    'non_editable_state',
    'Invalid suggestion ignored: record type does not support proposals.'
  );
}

function valuesMatch(
  liveVal: string | number | null | undefined,
  baselineVal: string | number | null | undefined
): boolean {
  const norm = (v: string | number | null | undefined): string => {
    if (v === null || v === undefined) return '';
    return String(v).trim();
  };
  return norm(liveVal) === norm(baselineVal);
}

export async function applyStoredProposal(input: {
  recordType: ScopedRecordType;
  recordId: string;
  proposalId: string;
  createNewVersion?: boolean;
}): Promise<{
  proposal: AssistantProposal;
  updatedInquiry?: unknown;
  updatedProfileSnapshot?: unknown;
  createdProduct?: unknown;
  createdInquiry?: unknown;
  createdTask?: unknown;
  createdLead?: unknown;
  createdCompany?: unknown;
  createdLeadActivity?: unknown;
  createdNewVersion?: boolean;
  newVersionNumber?: number;
}> {
  const found = await findProposalInConversation(
    input.recordType,
    input.recordId,
    input.proposalId
  );
  if (!found) {
    const err = new Error('Assistant proposal not found.');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 404;
    (err as Error & { code?: string }).code = 'PROPOSAL_NOT_FOUND';
    throw err;
  }

  const { proposal } = found;

  if (proposal.status === 'applied') {
    const err = new Error('This proposal was already applied.');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 409;
    (err as Error & { code?: string }).code = 'PROPOSAL_ALREADY_APPLIED';
    throw err;
  }

  if (proposal.status !== 'pending') {
    const err = new Error(
      proposal.rejectionReason || 'This proposal cannot be applied.'
    );
    (err as Error & { statusCode?: number; code?: string }).statusCode = 409;
    (err as Error & { code?: string }).code = 'PROPOSAL_NOT_APPLICABLE';
    throw err;
  }

  if (proposal.blockedByPartial && !proposal.partialConfirmed) {
    const err = new Error(
      'This suggestion came from a partial answer. Confirm you reviewed the incomplete context before applying.'
    );
    (err as Error & { statusCode?: number; code?: string }).statusCode = 409;
    (err as Error & { code?: string }).code = 'PARTIAL_ANSWER_UNCONFIRMED';
    throw err;
  }

  const nowIso = new Date().toISOString();

  // Cross-App Proposals Execution
  if (
    proposal.proposalKind === 'create_product' ||
    proposal.action === 'create_product'
  ) {
    const payload = proposal.actionPayload ?? {
      name:
        typeof proposal.proposedValue === 'string'
          ? proposal.proposedValue
          : '',
    };
    const summary = await listAllCatalogSummary();
    const candidateName =
      typeof payload.name === 'string' ? payload.name.trim() : '';
    if (
      candidateName &&
      summary.existingProductNames.some(
        (n) => n.trim().toLowerCase() === candidateName.toLowerCase()
      )
    ) {
      const err = new Error(
        `Product "${candidateName}" already exists in the Product Master Catalog.`
      );
      (err as Error & { statusCode?: number; code?: string }).statusCode = 409;
      (err as Error & { code?: string }).code = 'PRODUCT_ALREADY_EXISTS';
      throw err;
    }

    const createdProduct = await createCustomProduct(payload);
    const appliedProposal =
      (await updateProposalStatusInConversation(
        input.recordType,
        input.recordId,
        input.proposalId,
        (prev) => ({
          ...prev,
          status: 'applied',
          appliedAt: nowIso,
        })
      )) ?? { ...proposal, status: 'applied', appliedAt: nowIso };

    return {
      proposal: appliedProposal,
      createdProduct,
    };
  }

  if (
    proposal.proposalKind === 'create_inquiry' ||
    proposal.action === 'create_inquiry'
  ) {
    const payload = (proposal.actionPayload ?? {}) as CreateBuyerInquiryInput;
    const created = await createBuyerInquiry(payload);
    const appliedProposal =
      (await updateProposalStatusInConversation(
        input.recordType,
        input.recordId,
        input.proposalId,
        (prev) => ({
          ...prev,
          status: 'applied',
          appliedAt: nowIso,
        })
      )) ?? { ...proposal, status: 'applied', appliedAt: nowIso };

    return {
      proposal: appliedProposal,
      createdInquiry: created.inquiry,
    };
  }

  if (
    proposal.proposalKind === 'create_task' ||
    proposal.action === 'create_task'
  ) {
    const payload = proposal.actionPayload ?? {};
    const snapshot = await createTaskAssignment({
      title:
        typeof payload.title === 'string' && payload.title.trim()
          ? payload.title.trim()
          : String(proposal.proposedValue ?? 'Operational Task'),
      assigneeName:
        typeof payload.assigneeName === 'string' && payload.assigneeName.trim()
          ? payload.assigneeName.trim()
          : 'Export Desk Coordinator',
      assigneeRole:
        typeof payload.assigneeRole === 'string' && payload.assigneeRole.trim()
          ? payload.assigneeRole.trim()
          : 'Export Coordinator',
      dueDate:
        typeof payload.dueDate === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(payload.dueDate.trim())
          ? payload.dueDate.trim()
          : new Date(Date.now() + 3 * 86400_000).toISOString().slice(0, 10),
      priority:
        typeof payload.priority === 'string'
          ? (payload.priority as WorkflowPriority)
          : 'medium',
      category:
        typeof payload.category === 'string'
          ? (payload.category as WorkflowDomainCategory)
          : 'commercial_quotation',
      linkedModuleId:
        typeof payload.linkedModuleId === 'string'
          ? (payload.linkedModuleId as ModuleId)
          : 'tasks_approvals',
      linkedRecordRef:
        typeof payload.linkedRecordRef === 'string'
          ? payload.linkedRecordRef
          : 'ASSISTANT',
      notes: typeof payload.notes === 'string' ? payload.notes : '',
    });
    const createdTask = snapshot.tasks[0];
    const appliedProposal =
      (await updateProposalStatusInConversation(
        input.recordType,
        input.recordId,
        input.proposalId,
        (prev) => ({
          ...prev,
          status: 'applied',
          appliedAt: nowIso,
        })
      )) ?? { ...proposal, status: 'applied', appliedAt: nowIso };

    return {
      proposal: appliedProposal,
      createdTask,
    };
  }

  if (
    proposal.proposalKind === 'create_lead' ||
    proposal.action === 'create_lead'
  ) {
    const payload = (proposal.actionPayload ?? {}) as CreateCustomLeadInput;
    const candidateName =
      typeof payload.legalName === 'string' && payload.legalName.trim()
        ? payload.legalName.trim()
        : typeof proposal.proposedValue === 'string'
          ? proposal.proposedValue.trim()
          : '';
    const existingNames = await listExistingLeadNames();
    if (
      candidateName &&
      existingNames.some(
        (n) => n.trim().toLowerCase() === candidateName.toLowerCase()
      )
    ) {
      const err = new Error(
        `Buyer "${candidateName}" already exists in the Lead Database.`
      );
      (err as Error & { statusCode?: number; code?: string }).statusCode = 409;
      (err as Error & { code?: string }).code = 'LEAD_ALREADY_EXISTS';
      throw err;
    }

    const created = await createCustomLead({
      ...payload,
      ...(candidateName ? { legalName: candidateName } : {}),
      sourceKind: 'ai_discovery',
    });

    const appliedProposal =
      (await updateProposalStatusInConversation(
        input.recordType,
        input.recordId,
        input.proposalId,
        (prev) => ({
          ...prev,
          status: 'applied',
          appliedAt: nowIso,
        })
      )) ?? { ...proposal, status: 'applied', appliedAt: nowIso };

    return {
      proposal: appliedProposal,
      createdLead: created.lead,
      createdCompany: created.company,
      createdLeadActivity: created.activity,
    };
  }

  if (proposal.recordType === 'buyer_inquiry') {
    const inquiries = await readInquiriesStore();
    const live = inquiries.find((i) => i.id === proposal.recordId);
    if (!live) {
      const err = new Error('Target buyer inquiry no longer exists.');
      (err as Error & { statusCode?: number; code?: string }).statusCode = 404;
      (err as Error & { code?: string }).code = 'NOT_FOUND';
      throw err;
    }

    const liveValue = (live as unknown as Record<string, unknown>)[
      proposal.field
    ] as string | number | null | undefined;
    if (!valuesMatch(liveValue, proposal.currentValue)) {
      const err = new Error(
        'The record changed since this proposal was created. Refresh the assistant suggestion before applying.'
      );
      (err as Error & { statusCode?: number; code?: string }).statusCode = 409;
      (err as Error & { code?: string }).code = 'STALE_PROPOSAL';
      throw err;
    }

    let createdNewVersion = false;
    let newVersionNumber: number | undefined;
    if (live.status === 'approved') {
      if (!input.createNewVersion) {
        const err = new Error(
          'Approved quotations cannot be edited directly. Use "Create new version with this change" to start a new draft version.'
        );
        (err as Error & { statusCode?: number; code?: string }).statusCode = 409;
        (err as Error & { code?: string }).code = 'REQUIRES_NEW_VERSION';
        throw err;
      }
      const created = await createNewQuotationVersion(live.id);
      createdNewVersion = true;
      newVersionNumber = created.newVersion;
    }

    const updatedResult = await updateBuyerInquiry(live.id, {
      [proposal.field]: proposal.proposedValue,
      changeSource: 'assistant_proposal',
      proposalId: proposal.id,
    });

    const appliedProposal =
      (await updateProposalStatusInConversation(
        input.recordType,
        input.recordId,
        input.proposalId,
        (prev) => ({
          ...prev,
          status: 'applied',
          appliedAt: nowIso,
        })
      )) ?? { ...proposal, status: 'applied', appliedAt: nowIso };

    return {
      proposal: appliedProposal,
      updatedInquiry: updatedResult.inquiry,
      createdNewVersion,
      newVersionNumber,
    };
  }

  if (proposal.recordType === 'company_profile') {
    const store = await readCompanyProfilesStore();
    const live = store.profiles.find((p) => p.id === proposal.recordId);
    if (!live) {
      const err = new Error('Target company profile no longer exists.');
      (err as Error & { statusCode?: number; code?: string }).statusCode = 404;
      (err as Error & { code?: string }).code = 'NOT_FOUND';
      throw err;
    }
    if (live.status === 'confirmed') {
      const err = new Error(
        'Confirmed company profiles cannot be edited directly by assistant proposals.'
      );
      (err as Error & { statusCode?: number; code?: string }).statusCode = 409;
      (err as Error & { code?: string }).code = 'NON_EDITABLE_STATE';
      throw err;
    }

    let liveVal: string | null = null;
    if (proposal.field === 'notes') {
      liveVal = live.notes ?? '';
    } else if (
      proposal.field === 'companyName' ||
      proposal.field === 'country' ||
      proposal.field === 'businessActivity'
    ) {
      const f = live[proposal.field];
      liveVal = f.status === 'answered' ? f.value : null;
    }

    if (!valuesMatch(liveVal, proposal.currentValue)) {
      const err = new Error(
        'The record changed since this proposal was created. Refresh the assistant suggestion before applying.'
      );
      (err as Error & { statusCode?: number; code?: string }).statusCode = 409;
      (err as Error & { code?: string }).code = 'STALE_PROPOSAL';
      throw err;
    }

    const patch =
      proposal.field === 'notes'
        ? { notes: String(proposal.proposedValue ?? '') }
        : {
            [proposal.field]: {
              status: 'answered' as const,
              value: String(proposal.proposedValue ?? ''),
            },
          };

    const updatedProfileRes = await updateCompanyProfileDraft(live.id, patch);

    const appliedProposal =
      (await updateProposalStatusInConversation(
        input.recordType,
        input.recordId,
        input.proposalId,
        (prev) => ({
          ...prev,
          status: 'applied',
          appliedAt: nowIso,
        })
      )) ?? { ...proposal, status: 'applied', appliedAt: nowIso };

    return {
      proposal: appliedProposal,
      updatedProfileSnapshot: updatedProfileRes.snapshot,
    };
  }

  const err = new Error('Unsupported proposal target.');
  (err as Error & { statusCode?: number; code?: string }).statusCode = 400;
  (err as Error & { code?: string }).code = 'UNSUPPORTED_PROPOSAL_TARGET';
  throw err;
}

export async function dismissStoredProposal(input: {
  recordType: ScopedRecordType;
  recordId: string;
  proposalId: string;
}): Promise<AssistantProposal> {
  const found = await findProposalInConversation(
    input.recordType,
    input.recordId,
    input.proposalId
  );
  if (!found) {
    const err = new Error('Assistant proposal not found.');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 404;
    (err as Error & { code?: string }).code = 'PROPOSAL_NOT_FOUND';
    throw err;
  }

  if (found.proposal.status === 'applied') {
    const err = new Error('Applied proposals cannot be dismissed.');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 409;
    (err as Error & { code?: string }).code = 'PROPOSAL_ALREADY_APPLIED';
    throw err;
  }

  const nowIso = new Date().toISOString();
  const dismissed = await updateProposalStatusInConversation(
    input.recordType,
    input.recordId,
    input.proposalId,
    (prev) => ({
      ...prev,
      status: 'dismissed',
      dismissedAt: nowIso,
    })
  );

  return dismissed ?? { ...found.proposal, status: 'dismissed', dismissedAt: nowIso };
}

export async function confirmPartialProposal(input: {
  recordType: ScopedRecordType;
  recordId: string;
  proposalId: string;
}): Promise<AssistantProposal> {
  const found = await findProposalInConversation(
    input.recordType,
    input.recordId,
    input.proposalId
  );
  if (!found) {
    const err = new Error('Assistant proposal not found.');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 404;
    (err as Error & { code?: string }).code = 'PROPOSAL_NOT_FOUND';
    throw err;
  }

  const updated = await updateProposalStatusInConversation(
    input.recordType,
    input.recordId,
    input.proposalId,
    (prev) => ({
      ...prev,
      partialConfirmed: true,
    })
  );
  return updated ?? { ...found.proposal, partialConfirmed: true };
}
