import { CompanyOnboardingProfile, BuyerInquiryRecord } from '../src/types/companyOnboarding';
import {
  ScopedContextPacket,
  ScopedRecordType,
  ScopedTaskType,
} from '../src/types/hermes';
import { readCompanyProfilesStore } from './companyProfilesStore';
import { listExistingLeadNames } from './customLeadsStore';
import { readInquiriesStore } from './inquiriesStore';
import { listAllCatalogSummary } from './productCatalogExtrasStore';

const FORBIDDEN_SECRET_KEYS = new Set([
  'apikey',
  'api_key',
  'api_server_key',
  'hermes_api_key',
  'hermes_base_url',
  'hermes_api_url',
  'authorization',
  'bearer',
  'secret',
  'token',
  'password',
  'gemini_api_key',
]);

const ALLOWED_INQUIRY_SNAPSHOT_KEYS = new Set([
  'buyerName',
  'buyerCompany',
  'buyerCountry',
  'destination',
  'destinationCountry',
  'product',
  'productName',
  'variety',
  'grade',
  'size',
  'packaging',
  'quantityValue',
  'quantityUnit',
  'incoterm',
  'specialRequirements',
  'rawEmailText',
  'notes',
  'computedPriceBreakdown',
  'quotationCalculation',
  'quotationDraftText',
  'approvedSnapshot',
  'offeredItem',
  'pricingInputs',
  'unitPriceUsd',
  'totalPriceUsd',
  'currency',
]);

function scrubSecretsFromValue(value: unknown, depth = 0): unknown {
  if (depth > 5 || value === null || value === undefined) return value;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.slice(0, 25).map((item) => scrubSecretsFromValue(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (FORBIDDEN_SECRET_KEYS.has(k.toLowerCase())) continue;
      out[k] = scrubSecretsFromValue(v, depth + 1);
    }
    return out;
  }
  return undefined;
}

function sanitizeInquirySnapshot(
  raw: Record<string, unknown> | null | undefined
): Record<string, unknown> {
  if (!raw || typeof raw !== 'object') return {};
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!ALLOWED_INQUIRY_SNAPSHOT_KEYS.has(k)) continue;
    clean[k] = scrubSecretsFromValue(v);
  }
  return clean;
}

function buildMinimalConfirmedCompanyContext(
  profile: CompanyOnboardingProfile
): ScopedContextPacket['companyProfileContext'] {
  return {
    profileStatus: 'confirmed',
    isConfirmed: true,
    exporterCompanyName:
      profile.companyName.status === 'answered' ? profile.companyName.value : null,
    country: profile.country.status === 'answered' ? profile.country.value : null,
    businessActivity:
      profile.businessActivity.status === 'answered'
        ? profile.businessActivity.value
        : null,
    mainProducts:
      profile.mainProducts.status === 'answered'
        ? profile.mainProducts.items.map((item) => ({
            name: item.name,
            description: item.description,
          }))
        : [],
  };
}

function buildProfileRecordData(profile: CompanyOnboardingProfile): Record<string, unknown> {
  return {
    id: profile.id,
    status: profile.status,
    isConfirmed: profile.status === 'confirmed',
    currentStep: profile.currentStep,
    version: profile.version,
    companyName:
      profile.companyName.status === 'answered'
        ? profile.companyName.value
        : profile.companyName.status,
    country:
      profile.country.status === 'answered'
        ? profile.country.value
        : profile.country.status,
    businessActivity:
      profile.businessActivity.status === 'answered'
        ? profile.businessActivity.value
        : profile.businessActivity.status,
    mainProducts:
      profile.mainProducts.status === 'answered'
        ? profile.mainProducts.items.map((p) => ({
            name: p.name,
            description: p.description,
          }))
        : profile.mainProducts.status,
    targetMarkets:
      profile.targetMarkets.status === 'answered'
        ? profile.targetMarkets.items
        : profile.targetMarkets.status,
  };
}

function formatInquiryScopeLabel(
  inquiry: BuyerInquiryRecord | null,
  draftSnapshot: Record<string, unknown>
): string {
  if (inquiry) {
    const qtyPart =
      inquiry.quantityValue !== null
        ? `${inquiry.quantityValue}${inquiry.quantityUnit ? ` ${inquiry.quantityUnit}` : ''}`
        : 'Qty missing';
    const incotermPart = inquiry.incoterm || 'Incoterm missing';
    const productPart = inquiry.productName ? ` · ${inquiry.productName}` : '';
    return `${inquiry.inquiryCode}${productPart} · ${qtyPart} · ${incotermPart}`;
  }

  const draftProduct =
    typeof draftSnapshot.product === 'string' && draftSnapshot.product.trim()
      ? draftSnapshot.product.trim()
      : typeof draftSnapshot.productName === 'string' && draftSnapshot.productName.trim()
        ? draftSnapshot.productName.trim()
        : '';
  const draftQty =
    typeof draftSnapshot.quantityValue === 'number'
      ? `${draftSnapshot.quantityValue}${typeof draftSnapshot.quantityUnit === 'string' && draftSnapshot.quantityUnit ? ` ${draftSnapshot.quantityUnit}` : ''}`
      : '';
  const draftIncoterm =
    typeof draftSnapshot.incoterm === 'string' && draftSnapshot.incoterm.trim()
      ? draftSnapshot.incoterm.trim()
      : '';

  const parts = ['New Inquiry Draft', draftProduct, draftQty, draftIncoterm].filter(Boolean);
  return parts.join(' · ');
}

export interface BuildScopedContextPacketInput {
  screenName: string;
  recordType: ScopedRecordType;
  recordId: string;
  taskType: ScopedTaskType;
  exporterProfileId?: string | null;
  userMessage?: string;
  openDraftSnapshot?: Record<string, unknown> | null;
}

export async function buildScopedContextPacket(
  input: BuildScopedContextPacketInput
): Promise<ScopedContextPacket> {
  const screenName = input.screenName.trim() || 'Workspace';
  const recordType: ScopedRecordType = input.recordType;
  const recordId = input.recordId.trim() || 'default';
  const taskType: ScopedTaskType = input.taskType;
  const sessionId = `${taskType}:${recordType}:${recordId}`;

  const [profilesStore, catalogSummary, existingLeadNames] = await Promise.all([
    readCompanyProfilesStore(),
    listAllCatalogSummary(),
    listExistingLeadNames(),
  ]);
  const workspaceCatalogSummary = {
    ...catalogSummary,
    existingLeadNames,
    supportedCrossAppActions: [
      'create_product',
      'create_inquiry',
      'create_task',
      'create_lead',
    ],
  };
  const isQuoteOrInquiryTask =
    taskType === 'inquiry_extract' ||
    taskType === 'inquiry_assist' ||
    taskType === 'quote_assist' ||
    recordType === 'buyer_inquiry' ||
    recordType === 'quotation';

  if (isQuoteOrInquiryTask) {
    // Strictly NEVER read an unconfirmed draft profile for inquiry or quotation tasks
    const confirmedProfile = input.exporterProfileId
      ? profilesStore.profiles.find(
          (p) => p.id === input.exporterProfileId && p.status === 'confirmed'
        )
      : profilesStore.profiles.find((p) => p.status === 'confirmed');

    if (!confirmedProfile || !confirmedProfile.confirmedAt) {
      const err = new Error(
        'Confirm the company profile first before running inquiry or quotation tasks. Draft profiles are never read.'
      );
      (err as Error & { statusCode?: number; code?: string }).statusCode = 409;
      (err as Error & { code?: string }).code = 'COMPANY_PROFILE_NOT_CONFIRMED';
      throw err;
    }

    const inquiries = await readInquiriesStore();
    const matchedInquiry =
      recordId !== 'draft-new' && recordId !== 'new-inquiry'
        ? inquiries.find((inq) => inq.id === recordId) ?? null
        : null;

    if (
      recordId !== 'draft-new' &&
      recordId !== 'new-inquiry' &&
      !matchedInquiry
    ) {
      const err = new Error(`Scoped inquiry record "${recordId}" was not found.`);
      (err as Error & { statusCode?: number; code?: string }).statusCode = 404;
      (err as Error & { code?: string }).code = 'SCOPED_RECORD_NOT_FOUND';
      throw err;
    }

    // Build open record containing ONLY the single requested inquiry (never other inquiries/buyers)
    const sanitizedDraft = sanitizeInquirySnapshot(input.openDraftSnapshot);
    const openRecordData: Record<string, unknown> = matchedInquiry
      ? {
          id: matchedInquiry.id,
          inquiryCode: matchedInquiry.inquiryCode,
          status: matchedInquiry.status,
          buyerName: matchedInquiry.buyerName || null,
          buyerCompany: matchedInquiry.buyerCompany || null,
          buyerCountry: matchedInquiry.buyerCountry || null,
          destination: matchedInquiry.destinationCountry || null,
          product: matchedInquiry.productName || null,
          variety: matchedInquiry.variety || null,
          grade: matchedInquiry.grade || null,
          size: matchedInquiry.size || null,
          packaging: matchedInquiry.packaging || null,
          quantityValue: matchedInquiry.quantityValue,
          quantityUnit: matchedInquiry.quantityUnit || null,
          incoterm: matchedInquiry.incoterm || null,
          specialRequirements: matchedInquiry.specialRequirements || null,
          notes: matchedInquiry.notes || null,
          rawEmailText: matchedInquiry.rawEmailText || null,
          offeredItemId: matchedInquiry.offeredItemId,
          offeredItem: matchedInquiry.offeredItem,
          pricingInputs: matchedInquiry.pricingInputs,
          computedPriceBreakdown:
            sanitizedDraft.computedPriceBreakdown ??
            matchedInquiry.quotationCalculation ??
            null,
          quotationDraftText: matchedInquiry.quotationDraftText || null,
          activeQuotationVersion: matchedInquiry.activeQuotationVersion,
          isApprovedQuotation: matchedInquiry.status === 'approved',
          approvedAt: matchedInquiry.approvedAt,
          approvedSnapshot: matchedInquiry.approvedSnapshot,
          ...(sanitizedDraft.unitPriceUsd !== undefined
            ? { unitPriceUsd: sanitizedDraft.unitPriceUsd }
            : matchedInquiry.quotationCalculation
              ? { unitPriceUsd: matchedInquiry.quotationCalculation.authoritativeUnitPrice }
              : {}),
          ...(sanitizedDraft.totalPriceUsd !== undefined
            ? { totalPriceUsd: sanitizedDraft.totalPriceUsd }
            : matchedInquiry.quotationCalculation
              ? { totalPriceUsd: matchedInquiry.quotationCalculation.reconciledTotalPrice }
              : {}),
          ...(sanitizedDraft.currency
            ? { currency: sanitizedDraft.currency }
            : matchedInquiry.quotationCalculation
              ? { currency: matchedInquiry.quotationCalculation.quoteCurrency }
              : {}),
        }
      : {
          mode: 'unsaved_inquiry_draft',
          ...sanitizedDraft,
        };

    const packet: ScopedContextPacket = {
      packetVersion: 'v2',
      screenName,
      taskType,
      sessionId,
      scopeLabel: formatInquiryScopeLabel(matchedInquiry, sanitizedDraft),
      companyProfileContext: buildMinimalConfirmedCompanyContext(confirmedProfile),
      openRecord: {
        recordType,
        recordId: matchedInquiry ? matchedInquiry.id : recordId,
        data: openRecordData,
      },
      workspaceCatalogSummary,
      ...(input.userMessage ? { userMessage: input.userMessage } : {}),
    };

    return packet;
  }

  // Profile Start / Review scope: reads ONLY the single requested profile
  if (recordType === 'company_profile') {
    const targetProfile =
      profilesStore.profiles.find((p) => p.id === recordId) ??
      (recordId === 'no-profile' ? null : profilesStore.profiles[0] ?? null);

    if (!targetProfile) {
      return {
        packetVersion: 'v2',
        screenName,
        taskType,
        sessionId,
        scopeLabel: 'Company Profile (Not started)',
        companyProfileContext: {
          profileStatus: 'none',
          isConfirmed: false,
        },
        openRecord: null,
        workspaceCatalogSummary,
        ...(input.userMessage ? { userMessage: input.userMessage } : {}),
      };
    }

    const isDraft = targetProfile.status === 'draft';
    const title =
      targetProfile.companyName.status === 'answered' && targetProfile.companyName.value
        ? targetProfile.companyName.value
        : 'Untitled Company Draft';

    // During profile_start, draft answers are explicitly allowed AND explicitly marked unconfirmed
    const allowDraftAnswers = taskType === 'profile_start' || isDraft;

    return {
      packetVersion: 'v2',
      screenName,
      taskType,
      sessionId,
      scopeLabel: isDraft
        ? `${title} (unconfirmed draft · step: ${targetProfile.currentStep})`
        : `${title} (confirmed v${targetProfile.version})`,
      companyProfileContext: isDraft
        ? allowDraftAnswers
          ? {
              profileStatus: 'unconfirmed_draft',
              isConfirmed: false,
              exporterCompanyName:
                targetProfile.companyName.status === 'answered'
                  ? targetProfile.companyName.value
                  : null,
              country:
                targetProfile.country.status === 'answered'
                  ? targetProfile.country.value
                  : null,
              businessActivity:
                targetProfile.businessActivity.status === 'answered'
                  ? targetProfile.businessActivity.value
                  : null,
              mainProducts:
                targetProfile.mainProducts.status === 'answered'
                  ? targetProfile.mainProducts.items.map((item) => ({
                      name: item.name,
                      description: item.description,
                    }))
                  : [],
              targetMarkets:
                targetProfile.targetMarkets.status === 'answered'
                  ? targetProfile.targetMarkets.items
                  : [],
              unconfirmedWarning:
                'UNCONFIRMED DRAFT: These profile answers are still a draft and have not been confirmed yet.',
            }
          : {
              profileStatus: 'none',
              isConfirmed: false,
            }
        : buildMinimalConfirmedCompanyContext(targetProfile),
      openRecord: {
        recordType: 'company_profile',
        recordId: targetProfile.id,
        data: buildProfileRecordData(targetProfile),
      },
      workspaceCatalogSummary,
      ...(input.userMessage ? { userMessage: input.userMessage } : {}),
    };
  }

  // Generic workspace screen: only minimum confirmed company context (never draft profile, never other records)
  const confirmed = profilesStore.profiles.find((p) => p.status === 'confirmed') ?? null;
  const sanitizedDraft = scrubSecretsFromValue(
    input.openDraftSnapshot ?? null
  ) as Record<string, unknown> | null;

  return {
    packetVersion: 'v2',
    screenName,
    taskType,
    sessionId,
    scopeLabel: screenName,
    companyProfileContext: confirmed
      ? buildMinimalConfirmedCompanyContext(confirmed)
      : {
          profileStatus: 'none',
          isConfirmed: false,
        },
    openRecord: sanitizedDraft
      ? {
          recordType,
          recordId,
          data: sanitizedDraft,
        }
      : null,
    workspaceCatalogSummary,
    ...(input.userMessage ? { userMessage: input.userMessage } : {}),
  };
}

export function formatContextPacketForPrompt(packet: ScopedContextPacket): string {
  return [
    'SCOPED_CONTEXT_PACKET (authoritative backend view — do not invent missing values or assume unconfirmed data):',
    JSON.stringify(packet, null, 2),
  ].join('\n');
}
