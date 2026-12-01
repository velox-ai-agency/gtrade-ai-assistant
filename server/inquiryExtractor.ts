import {
  ExtractedInquiryFields,
  ExtractInquiryResponse,
} from '../src/types/companyOnboarding';
import { DataClassificationMode } from '../src/types/hermes';
import {
  buildScopedContextPacket,
  formatContextPacketForPrompt,
} from './contextPacketBuilder';
import { callHermesBackend, HermesCallResult } from './hermesClient';

const PLACEHOLDER_EMPTY_VALUES = new Set([
  '',
  'null',
  'none',
  'n/a',
  'na',
  'unknown',
  'not specified',
  'not mentioned',
  'unspecified',
  'missing',
  '-',
  '—',
]);

function cleanNullableString(val: unknown): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (PLACEHOLDER_EMPTY_VALUES.has(trimmed.toLowerCase())) {
    return '';
  }
  return trimmed;
}

function cleanQuantityNumber(val: unknown): number | null {
  if (typeof val === 'number') {
    return Number.isFinite(val) && val > 0 ? val : null;
  }
  if (typeof val === 'string') {
    const normalized = val.replace(/,/g, '').trim();
    if (!normalized) return null;
    const parsed = Number(normalized);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }
  return null;
}

export const INQUIRY_EXTRACTION_SYSTEM_PROMPT = [
  'You are an agricultural export trade intake parser.',
  'Extract structured buyer inquiry fields from the pasted buyer email into strict JSON.',
  'STRICT ANTI-HALLUCINATION RULES:',
  '1. Extract ONLY information explicitly stated in the buyer message.',
  '2. NEVER guess, assume, or fill defaults for any unmentioned field (never default Incoterm to FOB, never default Grade to Class 1).',
  '3. Return null for any field NOT mentioned in the text.',
  '4. Output JSON keys: isBuyerInquiry (boolean), rejectionReason (string|null), buyerName, buyerCompany, buyerCountry, product, variety, grade, size, packaging, quantityValue (number|null), quantityUnit, destination, incoterm, specialRequirements.',
  '5. Set isBuyerInquiry to false ONLY if the text is completely unrelated to a trade/product inquiry.',
].join(' ');

export function parseExtractedInquiryFromHermesResult(
  hermesRes: Pick<HermesCallResult, 'text' | 'runtimeKind' | 'isPartial' | 'partialNotice' | 'operationId' | 'idempotencyKey'> & { attemptId?: string }
): ExtractInquiryResponse {
  const rawTextOutput = (hermesRes.text || '').trim();
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawTextOutput || '{}') as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Expected JSON object');
    }
  } catch {
    const err = new Error(
      'The suggestion could not be read as valid structured JSON. Your pasted text has been preserved — review the plain note or enter fields manually.'
    );
    (err as Error & { statusCode?: number; code?: string; attemptStatus?: string; recoveryAction?: string; malformedOutput?: boolean; rawOutputNote?: string }).statusCode = 502;
    (err as Error & { code?: string }).code = 'HERMES_INVALID_JSON';
    (err as Error & { attemptStatus?: string }).attemptStatus = 'malformed_output';
    (err as Error & { recoveryAction?: string }).recoveryAction = 'new_attempt';
    (err as Error & { malformedOutput?: boolean }).malformedOutput = true;
    (err as Error & { rawOutputNote?: string }).rawOutputNote = rawTextOutput;
    throw err;
  }

  if (parsed.isBuyerInquiry === false) {
    const err = new Error(
      cleanNullableString(parsed.rejectionReason) ||
        'The pasted text does not appear to be an export buyer inquiry. Please paste a buyer request mentioning a product or order requirement.'
    );
    (err as Error & { statusCode?: number; code?: string }).statusCode = 422;
    (err as Error & { code?: string }).code = 'UNRELATED_TEXT';
    throw err;
  }

  const extracted: ExtractedInquiryFields = {
    buyerName: cleanNullableString(parsed.buyerName),
    buyerCompany: cleanNullableString(parsed.buyerCompany),
    buyerCountry: cleanNullableString(parsed.buyerCountry),
    product: cleanNullableString(parsed.product),
    variety: cleanNullableString(parsed.variety),
    grade: cleanNullableString(parsed.grade),
    size: cleanNullableString(parsed.size),
    packaging: cleanNullableString(parsed.packaging),
    quantityValue: cleanQuantityNumber(parsed.quantityValue),
    quantityUnit: cleanNullableString(parsed.quantityUnit),
    destination: cleanNullableString(parsed.destination),
    incoterm: cleanNullableString(parsed.incoterm).toUpperCase(),
    specialRequirements: cleanNullableString(parsed.specialRequirements),
  };

  const hasAnyTradeSignal = Boolean(
    extracted.product ||
      extracted.buyerName ||
      extracted.buyerCompany ||
      extracted.destination ||
      extracted.quantityValue !== null
  );

  if (!hasAnyTradeSignal) {
    const err = new Error(
      'No buyer inquiry details could be found in the pasted text. Please paste a valid export buyer inquiry.'
    );
    (err as Error & { statusCode?: number; code?: string }).statusCode = 422;
    (err as Error & { code?: string }).code = 'UNRELATED_TEXT';
    throw err;
  }

  const missingFields = (
    Object.keys(extracted) as Array<keyof ExtractedInquiryFields>
  ).filter((key) => {
    const val = extracted[key];
    return val === null || val === '';
  });

  return {
    extracted,
    modelUsed: `hermes (${hermesRes.runtimeKind})`,
    missingFields,
    operationId: hermesRes.operationId,
    attemptId: hermesRes.attemptId,
    idempotencyKey: hermesRes.idempotencyKey,
    isPartial: hermesRes.isPartial,
    partialNotice: hermesRes.partialNotice,
  };
}

export async function extractBuyerInquiryFromEmail(input: {
  rawText: string;
  exporterProfileId?: string;
  inquiryId?: string;
  openDraftSnapshot?: Record<string, unknown> | null;
  dataScope?: DataClassificationMode;
  operationId?: string;
  idempotencyKey?: string;
  abortSignal?: AbortSignal;
  onRunStarted?: (runId: string) => void | Promise<void>;
  onProgress?: (step: string) => void | Promise<void>;
}): Promise<ExtractInquiryResponse & { runId?: string }> {
  const rawText = typeof input.rawText === 'string' ? input.rawText.trim() : '';

  const packet = await buildScopedContextPacket({
    screenName: 'Buyer Inquiries & Quotations',
    recordType: 'buyer_inquiry',
    recordId: input.inquiryId?.trim() || 'draft-new',
    taskType: 'inquiry_extract',
    exporterProfileId: input.exporterProfileId,
    openDraftSnapshot: {
      ...(input.openDraftSnapshot ?? {}),
      rawEmailText: rawText,
    },
  });

  if (!rawText) {
    const err = new Error('Please paste a buyer inquiry email before extracting.');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 400;
    (err as Error & { code?: string }).code = 'EMPTY_INQUIRY_TEXT';
    throw err;
  }

  const userPrompt = [
    formatContextPacketForPrompt(packet),
    '',
    'Extract the export inquiry requirements from the pasted buyer message in the scoped packet:',
    '--- BUYER MESSAGE START ---',
    rawText,
    '--- BUYER MESSAGE END ---',
  ].join('\n');

  const hermesRes = await callHermesBackend({
    feature: 'run_submission',
    dataScope: input.dataScope ?? 'test_data',
    systemPrompt: INQUIRY_EXTRACTION_SYSTEM_PROMPT,
    userPrompt,
    sessionId: packet.sessionId,
    operationId: input.operationId,
    idempotencyKey: input.idempotencyKey,
    responseFormatJson: true,
    abortSignal: input.abortSignal,
    onRunStarted: input.onRunStarted,
    onProgress: input.onProgress,
  });

  const parsed = parseExtractedInquiryFromHermesResult(hermesRes);
  return {
    ...parsed,
    runId: hermesRes.runId,
  };
}
