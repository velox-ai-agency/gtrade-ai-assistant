import crypto from 'node:crypto';
import {
  AssistantProposal,
  ScopedContextPacket,
  ScopedRecordType,
} from '../src/types/hermes';
import {
  findProposalInConversation,
  updateProposalStatusInConversation,
} from './assistantConversationStore';
import {
  readCompanyProfilesStore,
  updateCompanyProfileDraft,
} from './companyProfilesStore';
import { readInquiriesStore, updateBuyerInquiry } from './inquiriesStore';
import { createNewQuotationVersion } from './pricingQuotationEngine';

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
  return match ? match[1].trim() : trimmed;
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
  const recordType = packet.openRecord?.recordType ?? 'workspace';
  const recordId = packet.openRecord?.recordId ?? 'default';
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

  // 2. Record must exist and be editable in its current state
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
