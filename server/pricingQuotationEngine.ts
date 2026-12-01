import crypto from 'node:crypto';
import {
  BuyerInquiryRecord,
  CostComponentKey,
  QuotationApprovalSnapshot,
  QuotationCalculationBreakdown,
  QuotationConsistencyIssue,
  QuotationVersionRecord,
} from '../src/types/companyOnboarding';
import { DataClassificationMode } from '../src/types/hermes';
import { callHermesBackend } from './hermesClient';
import { buildScopedContextPacket, formatContextPacketForPrompt } from './contextPacketBuilder';
import { readInquiriesStore, saveInquiryRecordDirect } from './inquiriesStore';
import { evaluatePricingReadiness } from './sellableItemsStore';

/**
 * Decimal-safe half-up rounding using scaled rational string conversion
 * to eliminate IEEE-754 half-up drift (e.g., 1.005 rounding down).
 */
export function roundHalfUp(value: number, decimals: number): number {
  if (!Number.isFinite(value)) return 0;
  const sign = value < 0 ? -1 : 1;
  const abs = Math.abs(value);
  const fixedStr = abs.toFixed(decimals + 6);
  const [intPart, fracPart = ''] = fixedStr.split('.');
  const paddedFrac = fracPart.padEnd(decimals + 6, '0');
  const kept = paddedFrac.slice(0, decimals);
  const nextDigit = Number(paddedFrac[decimals] ?? '0');

  let scaled = BigInt(intPart + kept);
  if (nextDigit >= 5) {
    scaled += 1n;
  }

  const divisor = 10 ** decimals;
  const roundedAbs = Number(scaled) / divisor;
  return sign < 0 ? -roundedAbs : roundedAbs;
}

export function validatePricingInputsOrThrow(
  inquiry: BuyerInquiryRecord
): {
  quantityValue: number;
  exchangeRate: number;
  pricingMode: 'markup' | 'margin';
  pricingPercent: number;
  missingInputs: string[];
} {
  const p = inquiry.pricingInputs;

  // Reject invalid numeric values first (US-2.3 Scenario Outline: Invalid numbers)
  const costEntries: Array<[string, number | null]> = [
    ['Product cost', p.productCostPerUnit],
    ['Packaging cost', p.packagingCostPerUnit],
    ['Inland transport cost', p.inlandTransportFixed],
    ['Export docs cost', p.exportDocsFixed],
    ['Freight cost', p.freightFixed],
    ['Insurance cost', p.insuranceFixed],
  ];
  for (const [label, val] of costEntries) {
    if (val !== null && (!Number.isFinite(val) || val < 0)) {
      const err = new Error(`${label} cannot be negative.`);
      (err as Error & { statusCode?: number; code?: string }).statusCode = 400;
      (err as Error & { code?: string }).code = 'VALIDATION_ERROR';
      throw err;
    }
  }

  if (
    inquiry.quantityValue !== null &&
    (!Number.isFinite(inquiry.quantityValue) || inquiry.quantityValue <= 0)
  ) {
    const err = new Error('Quantity must be greater than zero.');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 400;
    (err as Error & { code?: string }).code = 'VALIDATION_ERROR';
    throw err;
  }

  if (p.exchangeRate !== null && (!Number.isFinite(p.exchangeRate) || p.exchangeRate <= 0)) {
    const err = new Error('Exchange rate must be greater than zero.');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 400;
    (err as Error & { code?: string }).code = 'VALIDATION_ERROR';
    throw err;
  }

  const mode = p.pricingMode === 'margin' ? 'margin' : 'markup';
  if (p.pricingPercent !== null) {
    if (!Number.isFinite(p.pricingPercent) || p.pricingPercent < 0) {
      const err = new Error(
        `${mode === 'margin' ? 'Margin' : 'Markup'} percentage cannot be negative.`
      );
      (err as Error & { statusCode?: number; code?: string }).statusCode = 400;
      (err as Error & { code?: string }).code = 'VALIDATION_ERROR';
      throw err;
    }
    if (mode === 'margin' && p.pricingPercent >= 100) {
      const err = new Error('Margin percentage must be strictly less than 100%.');
      (err as Error & { statusCode?: number; code?: string }).statusCode = 400;
      (err as Error & { code?: string }).code = 'VALIDATION_ERROR';
      throw err;
    }
  }

  const readiness = evaluatePricingReadiness(inquiry);
  const missingInputs = [...readiness.missingInputs];
  if (p.pricingPercent === null) {
    missingInputs.push(`${mode === 'margin' ? 'Margin' : 'Markup'} %`);
  }

  if (missingInputs.length > 0 || inquiry.quantityValue === null) {
    const err = new Error(
      `Pricing is blocked until required inputs are supplied: ${missingInputs.join(', ')}.`
    );
    (err as Error & { statusCode?: number; code?: string; missingInputs?: string[] }).statusCode = 409;
    (err as Error & { code?: string }).code = 'PRICE_BLOCKED_MISSING_INPUTS';
    (err as Error & { missingInputs?: string[] }).missingInputs = missingInputs;
    throw err;
  }

  const sameCurrency =
    p.costCurrency.trim().toUpperCase() === p.quoteCurrency.trim().toUpperCase();
  const exchangeRate = sameCurrency ? 1 : (p.exchangeRate as number);

  return {
    quantityValue: inquiry.quantityValue,
    exchangeRate,
    pricingMode: mode,
    pricingPercent: p.pricingPercent as number,
    missingInputs: [],
  };
}

/**
 * Pure server-side price computation (US-2.3).
 * Never calls Hermes or any LLM for arithmetic.
 */
export function calculatePriceBreakdownPure(
  inquiry: BuyerInquiryRecord
): QuotationCalculationBreakdown {
  const { quantityValue, exchangeRate, pricingMode, pricingPercent } =
    validatePricingInputsOrThrow(inquiry);
  const p = inquiry.pricingInputs;
  const covered = new Set<CostComponentKey>(p.coveredComponents);

  const componentAmounts: Partial<Record<CostComponentKey, number>> = {};
  let perUnitSumCostCurr = 0;
  let fixedCostTotalCostCurr = 0;

  if (covered.has('productCostPerUnit') && p.productCostPerUnit !== null) {
    componentAmounts.productCostPerUnit = p.productCostPerUnit;
    perUnitSumCostCurr += p.productCostPerUnit;
  }
  if (covered.has('packagingCostPerUnit') && p.packagingCostPerUnit !== null) {
    componentAmounts.packagingCostPerUnit = p.packagingCostPerUnit;
    perUnitSumCostCurr += p.packagingCostPerUnit;
  }
  if (covered.has('inlandTransportFixed') && p.inlandTransportFixed !== null) {
    componentAmounts.inlandTransportFixed = p.inlandTransportFixed;
    fixedCostTotalCostCurr += p.inlandTransportFixed;
  }
  if (covered.has('exportDocsFixed') && p.exportDocsFixed !== null) {
    componentAmounts.exportDocsFixed = p.exportDocsFixed;
    fixedCostTotalCostCurr += p.exportDocsFixed;
  }
  if (covered.has('freightFixed') && p.freightFixed !== null) {
    componentAmounts.freightFixed = p.freightFixed;
    fixedCostTotalCostCurr += p.freightFixed;
  }
  if (covered.has('insuranceFixed') && p.insuranceFixed !== null) {
    componentAmounts.insuranceFixed = p.insuranceFixed;
    fixedCostTotalCostCurr += p.insuranceFixed;
  }

  const perUnitCostTotalCostCurr = roundHalfUp(
    perUnitSumCostCurr * quantityValue,
    2
  );
  const fixedCostTotalCostCurrRounded = roundHalfUp(fixedCostTotalCostCurr, 2);
  const totalCostCostCurr = roundHalfUp(
    perUnitCostTotalCostCurr + fixedCostTotalCostCurrRounded,
    2
  );

  const perUnitCostTotalQuoteCurr = roundHalfUp(
    perUnitCostTotalCostCurr * exchangeRate,
    2
  );
  const fixedCostTotalQuoteCurr = roundHalfUp(
    fixedCostTotalCostCurrRounded * exchangeRate,
    2
  );
  const totalCostQuoteCurr = roundHalfUp(
    totalCostCostCurr * exchangeRate,
    2
  );

  // Exact unrounded price in quote currency before line reconciliation
  const exactTotalPriceQuote =
    pricingMode === 'margin'
      ? (totalCostCostCurr * exchangeRate) / (1 - pricingPercent / 100)
      : (totalCostCostCurr * exchangeRate) * (1 + pricingPercent / 100);

  const unroundedTotalPrice = roundHalfUp(exactTotalPriceQuote, 2);
  const authoritativeUnitPrice = roundHalfUp(
    exactTotalPriceQuote / quantityValue,
    4
  );
  const displayedUnitPrice = roundHalfUp(authoritativeUnitPrice, 2);
  const reconciledTotalPrice = roundHalfUp(
    authoritativeUnitPrice * quantityValue,
    2
  );
  const roundingAdjustment = roundHalfUp(
    reconciledTotalPrice - unroundedTotalPrice,
    2
  );

  const pctStr = Number.isInteger(pricingPercent)
    ? String(pricingPercent)
    : String(roundHalfUp(pricingPercent, 2));
  const modeLabel =
    pricingMode === 'margin'
      ? `margin ${pctStr}% on price`
      : `markup ${pctStr}% on cost`;

  return {
    incoterm: inquiry.incoterm.trim().toUpperCase(),
    quantityValue,
    quantityUnit: inquiry.quantityUnit.trim() || 'units',
    costCurrency: p.costCurrency.trim().toUpperCase(),
    quoteCurrency: p.quoteCurrency.trim().toUpperCase(),
    unitBasis: p.unitBasis.trim(),
    exchangeRate,
    pricingMode,
    pricingPercent,
    modeLabel,
    perUnitCostSumCostCurr: roundHalfUp(perUnitSumCostCurr, 4),
    perUnitCostTotalCostCurr,
    fixedCostTotalCostCurr: fixedCostTotalCostCurrRounded,
    totalCostCostCurr,
    perUnitCostTotalQuoteCurr,
    fixedCostTotalQuoteCurr,
    totalCostQuoteCurr,
    unroundedTotalPrice,
    authoritativeUnitPrice,
    displayedUnitPrice,
    reconciledTotalPrice,
    roundingAdjustment,
    coveredComponents: Array.from(covered),
    componentAmounts,
    computedAt: new Date().toISOString(),
  };
}

function syncActiveVersion(
  inquiry: BuyerInquiryRecord,
  patch: Partial<QuotationVersionRecord>
): QuotationVersionRecord[] {
  const now = new Date().toISOString();
  const versions = Array.isArray(inquiry.quotationVersions)
    ? [...inquiry.quotationVersions]
    : [];
  const activeVer = inquiry.activeQuotationVersion || 1;
  const idx = versions.findIndex((v) => v.version === activeVer);

  const base: QuotationVersionRecord =
    idx >= 0
      ? versions[idx]
      : {
          version: activeVer,
          status: inquiry.status === 'approved' ? 'approved' : 'draft',
          quantityValue: inquiry.quantityValue,
          quantityUnit: inquiry.quantityUnit,
          incoterm: inquiry.incoterm,
          offeredItem: inquiry.offeredItem,
          pricingInputs: inquiry.pricingInputs,
          calculation: inquiry.quotationCalculation,
          draftText: inquiry.quotationDraftText,
          aiGeneratedDraft: inquiry.quotationAiGenerated,
          consistencyIssues: inquiry.quotationConsistencyIssues,
          snapshot: inquiry.approvedSnapshot,
          approvedAt: inquiry.approvedAt,
          createdAt: inquiry.createdAt,
          updatedAt: now,
        };

  const merged: QuotationVersionRecord = {
    ...base,
    ...patch,
    updatedAt: now,
  };

  if (idx >= 0) {
    versions[idx] = merged;
  } else {
    versions.unshift(merged);
  }
  return versions;
}

export async function computeInquiryPriceInCode(
  inquiryId: string
): Promise<{ inquiry: BuyerInquiryRecord; calculation: QuotationCalculationBreakdown }> {
  const list = await readInquiriesStore();
  const inquiry = list.find((i) => i.id === inquiryId);
  if (!inquiry) {
    const err = new Error('Buyer inquiry not found.');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 404;
    (err as Error & { code?: string }).code = 'NOT_FOUND';
    throw err;
  }
  if (inquiry.status === 'approved') {
    const err = new Error(
      'This quotation version is approved and locked. Create a new version before recomputing.'
    );
    (err as Error & { statusCode?: number; code?: string }).statusCode = 409;
    (err as Error & { code?: string }).code = 'APPROVED_QUOTATION_LOCKED';
    throw err;
  }

  const calculation = calculatePriceBreakdownPure(inquiry);
  const now = new Date().toISOString();
  const nextStatus = inquiry.quotationDraftText.trim() ? 'draft' : inquiry.status;
  const updatedBase: BuyerInquiryRecord = {
    ...inquiry,
    status: nextStatus,
    quotationCalculation: calculation,
    updatedAt: now,
  };

  const consistencyIssues = inquiry.quotationDraftText.trim()
    ? checkQuotationDraftConsistency(updatedBase, inquiry.quotationDraftText)
    : inquiry.quotationConsistencyIssues;

  const updated: BuyerInquiryRecord = {
    ...updatedBase,
    quotationConsistencyIssues: consistencyIssues,
    quotationVersions: syncActiveVersion(updatedBase, {
      quantityValue: updatedBase.quantityValue,
      quantityUnit: updatedBase.quantityUnit,
      incoterm: updatedBase.incoterm,
      offeredItem: updatedBase.offeredItem,
      pricingInputs: updatedBase.pricingInputs,
      calculation,
      consistencyIssues,
    }),
    history: [
      {
        id: `hist-${crypto.randomUUID().slice(0, 8)}`,
        timestampIso: now,
        source: 'manual_edit',
        field: 'quotationCalculation',
        summary: `Computed ${calculation.incoterm} price in code: ${calculation.authoritativeUnitPrice.toFixed(4)} ${calculation.quoteCurrency} ${calculation.unitBasis} (total ${calculation.reconciledTotalPrice.toFixed(2)} ${calculation.quoteCurrency}, ${calculation.modeLabel}).`,
      },
      ...(inquiry.history ?? []),
    ],
  };

  await saveInquiryRecordDirect(updated);
  return { inquiry: updated, calculation };
}

/**
 * Advisory consistency check (US-2.4):
 * Never alters draftText itself; surfaces discrepancies & optional before/after proposals.
 */
export function checkQuotationDraftConsistency(
  inquiry: BuyerInquiryRecord,
  draftText: string
): QuotationConsistencyIssue[] {
  const issues: QuotationConsistencyIssue[] = [];
  const text = (draftText || '').trim();
  if (!text) return issues;

  const calc = inquiry.quotationCalculation;
  if (calc) {
    const allowedNumbers = new Set<number>([
      roundHalfUp(calc.reconciledTotalPrice, 2),
      roundHalfUp(calc.unroundedTotalPrice, 2),
      roundHalfUp(calc.authoritativeUnitPrice, 4),
      roundHalfUp(calc.displayedUnitPrice, 2),
      roundHalfUp(calc.totalCostQuoteCurr, 2),
      roundHalfUp(calc.totalCostCostCurr, 2),
      roundHalfUp(calc.fixedCostTotalQuoteCurr, 2),
      roundHalfUp(calc.perUnitCostTotalQuoteCurr, 2),
      roundHalfUp(calc.roundingAdjustment, 2),
      roundHalfUp(calc.pricingPercent, 2),
      roundHalfUp(calc.quantityValue, 4),
      roundHalfUp(calc.exchangeRate, 4),
    ]);

    // Extract digits mentioned in product specs (e.g. Class 1, 72-count, 15kg carton)
    const specText = [
      inquiry.grade,
      inquiry.size,
      inquiry.packaging,
      inquiry.offeredItem?.grade ?? '',
      inquiry.offeredItem?.size ?? '',
      inquiry.offeredItem?.packaging ?? '',
      inquiry.inquiryCode,
    ].join(' ');
    for (const m of specText.match(/\d+(?:,\d{3})*(?:\.\d+)?/g) ?? []) {
      const n = Number(m.replace(/,/g, ''));
      if (Number.isFinite(n)) allowedNumbers.add(n);
    }

    // Look specifically for monetary/quantity/percentage numbers in draft text
    const moneyOrQtyMatches = Array.from(
      text.matchAll(
        /(?:USD|EUR|GBP|EGP|\$|€|£)?\s*(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(?:USD|EUR|GBP|EGP|%|cartons?|MT|kg)?/gi
      )
    );

    const seenMismatch = new Set<string>();
    for (const match of moneyOrQtyMatches) {
      const rawToken = match[1];
      const numVal = Number(rawToken.replace(/,/g, ''));
      if (!Number.isFinite(numVal)) continue;

      // Skip common non-monetary small integers unless adjacent to currency
      const surrounding = match[0];
      const hasCurrencyOrDecimal =
        /USD|EUR|GBP|EGP|\$|€|£|\.\d{2,4}/i.test(surrounding);
      if (!hasCurrencyOrDecimal && numVal <= 31) continue;

      const isAllowed = Array.from(allowedNumbers).some(
        (allowed) => Math.abs(allowed - numVal) < 0.00005
      );
      if (!isAllowed && !seenMismatch.has(rawToken)) {
        seenMismatch.add(rawToken);
        const expectedTotal = calc.reconciledTotalPrice.toFixed(2);
        const expectedUnit = calc.authoritativeUnitPrice.toFixed(4);
        const likelyUnit = numVal < 100 && Math.abs(numVal - calc.authoritativeUnitPrice) < Math.abs(numVal - calc.reconciledTotalPrice);
        const targetReplacement = likelyUnit ? expectedUnit : expectedTotal;

        issues.push({
          id: `chk-num-${crypto.randomUUID().slice(0, 6)}`,
          kind: 'number_mismatch',
          severity: 'warning',
          message: `Draft mentions "${surrounding.trim()}", which differs from computed total ${expectedTotal} ${calc.quoteCurrency} and unit price ${expectedUnit} ${calc.quoteCurrency}.`,
          foundText: rawToken,
          expectedValue: `${targetReplacement} ${calc.quoteCurrency}`,
          proposal: {
            field: 'draftText',
            currentValue: draftText,
            proposedValue: draftText.replace(rawToken, targetReplacement),
            reason: `Align draft number "${rawToken}" with computed ${likelyUnit ? 'unit price' : 'total price'} (${targetReplacement} ${calc.quoteCurrency}).`,
          },
        });
      }
    }

    // Check Incoterm presence
    if (
      calc.incoterm &&
      !new RegExp(`\\b${calc.incoterm}\\b`, 'i').test(text)
    ) {
      issues.push({
        id: `chk-term-${crypto.randomUUID().slice(0, 6)}`,
        kind: 'missing_fact',
        severity: 'warning',
        message: `Draft text does not state the computed Incoterm "${calc.incoterm}".`,
      });
    }
  }

  // Unsupported promises check (delivery lead time, payment terms, unentered discounts)
  const inquiryContext = `${inquiry.specialRequirements} ${inquiry.notes} ${inquiry.rawEmailText}`.toLowerCase();
  const promiseChecks: Array<{
    regex: RegExp;
    contextWord: RegExp;
    label: string;
  }> = [
    {
      regex: /\b(deliver(?:y|ed)?\s+(?:within|in)\s+\d+\s+(?:days?|weeks?)|guaranteed arrival)\b/i,
      contextWord: /deliver|shipment within|lead time/i,
      label: 'delivery timeframe',
    },
    {
      regex: /\b(\d+%\s*discount|special discount)\b/i,
      contextWord: /discount/i,
      label: 'discount offer',
    },
    {
      regex: /\b(net\s*\d+|payment\s+(?:within|terms)|letter of credit|\bLC\b|\bCAD\b)\b/i,
      contextWord: /net\s*\d+|letter of credit|\bLC\b|\bCAD\b|payment/i,
      label: 'payment terms',
    },
  ];

  for (const check of promiseChecks) {
    const found = text.match(check.regex);
    if (found && !check.contextWord.test(inquiryContext)) {
      issues.push({
        id: `chk-promise-${crypto.randomUUID().slice(0, 6)}`,
        kind: 'unsupported_promise',
        severity: 'warning',
        message: `Draft includes an unsupported ${check.label} ("${found[0]}") not recorded in the inquiry data.`,
        foundText: found[0],
      });
    }
  }

  return issues;
}

export async function generateQuotationDraftViaHermes(input: {
  inquiryId: string;
  dataScope?: DataClassificationMode;
  operationId?: string;
  idempotencyKey?: string;
  abortSignal?: AbortSignal;
  onRunStarted?: (runId: string) => Promise<void>;
  onProgress?: (step: string) => Promise<void>;
}) {
  const list = await readInquiriesStore();
  const inquiry = list.find((i) => i.id === input.inquiryId);
  if (!inquiry) {
    const err = new Error('Buyer inquiry not found.');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 404;
    (err as Error & { code?: string }).code = 'NOT_FOUND';
    throw err;
  }
  if (inquiry.status === 'approved') {
    const err = new Error(
      'Approved quotations are locked. Create a new version to draft changes.'
    );
    (err as Error & { statusCode?: number; code?: string }).statusCode = 409;
    (err as Error & { code?: string }).code = 'APPROVED_QUOTATION_LOCKED';
    throw err;
  }
  if (!inquiry.quotationCalculation) {
    const err = new Error(
      'Compute a complete price in code first before drafting a quotation.'
    );
    (err as Error & { statusCode?: number; code?: string }).statusCode = 409;
    (err as Error & { code?: string }).code = 'PRICE_INCOMPLETE';
    throw err;
  }
  // Ensure price inputs are still unblocked
  validatePricingInputsOrThrow(inquiry);

  const calc = inquiry.quotationCalculation;
  const packet = await buildScopedContextPacket({
    screenName: 'Quotation Draft',
    recordType: 'buyer_inquiry',
    recordId: inquiry.id,
    taskType: 'quote_assist',
    exporterProfileId: inquiry.exporterProfileId,
    openDraftSnapshot: {
      computedPriceBreakdown: calc,
      unitPriceUsd: calc.authoritativeUnitPrice,
      totalPriceUsd: calc.reconciledTotalPrice,
      currency: calc.quoteCurrency,
    },
  });

  const systemPrompt = [
    'You draft concise, professional fresh-produce export quotation emails for Smart AI Trader.',
    'STRICT RULES:',
    `1. State ONLY these authoritative computed numbers: unit price ${calc.authoritativeUnitPrice.toFixed(4)} ${calc.quoteCurrency} ${calc.unitBasis}, total price ${calc.reconciledTotalPrice.toFixed(2)} ${calc.quoteCurrency}, quantity ${calc.quantityValue} ${calc.quantityUnit}, Incoterm ${calc.incoterm}.`,
    '2. NEVER invent delivery dates, lead times, payment terms, discounts, product availability, or any other prices.',
    '3. Keep the quotation clear, polite, and concise. Output only the quotation email text.',
  ].join(' ');

  const userPrompt = [
    formatContextPacketForPrompt(packet),
    '',
    'Draft the buyer quotation email using strictly the inquiry fields, offered item, and computed price breakdown above.',
  ].join('\n');

  const hermesRes = await callHermesBackend({
    feature: 'run_submission',
    dataScope: input.dataScope === 'real_data' ? 'real_data' : 'test_data',
    systemPrompt,
    userPrompt,
    sessionId: packet.sessionId,
    operationId: input.operationId,
    idempotencyKey: input.idempotencyKey,
    abortSignal: input.abortSignal,
    onRunStarted: input.onRunStarted,
    onProgress: input.onProgress,
  });

  const draftText = (hermesRes.text || '').trim();
  if (!draftText) {
    const err = new Error('Hermes returned an empty quotation draft.');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 502;
    (err as Error & { code?: string }).code = 'EMPTY_QUOTATION_DRAFT';
    throw err;
  }

  return parseDraftQuotationResult({
    inquiryId: inquiry.id,
    draftText,
    hermesRes,
  });
}

export async function parseDraftQuotationResult(input: {
  inquiryId: string;
  draftText: string;
  hermesRes: {
    runId?: string;
    finishReason?: string;
    isPartial?: boolean;
    partialNotice?: string;
    runtimeKind: string;
  };
}): Promise<{
  inquiry: BuyerInquiryRecord;
  draftText: string;
  consistencyIssues: QuotationConsistencyIssue[];
  isPartial: boolean;
  partialNotice?: string;
  runId?: string;
  runtimeKind: string;
}> {
  const list = await readInquiriesStore();
  const inquiry = list.find((i) => i.id === input.inquiryId);
  if (!inquiry) {
    const err = new Error('Buyer inquiry not found.');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 404;
    throw err;
  }

  const now = new Date().toISOString();
  const issues = checkQuotationDraftConsistency(inquiry, input.draftText);
  const updatedBase: BuyerInquiryRecord = {
    ...inquiry,
    status: 'draft',
    quotationDraftText: input.draftText,
    quotationAiGenerated: true,
    quotationConsistencyIssues: issues,
    updatedAt: now,
  };

  const updated: BuyerInquiryRecord = {
    ...updatedBase,
    quotationVersions: syncActiveVersion(updatedBase, {
      draftText: input.draftText,
      aiGeneratedDraft: true,
      consistencyIssues: issues,
      calculation: inquiry.quotationCalculation,
    }),
    history: [
      {
        id: `hist-${crypto.randomUUID().slice(0, 8)}`,
        timestampIso: now,
        source: 'manual_edit',
        field: 'quotationDraftText',
        summary: `Generated AI quotation draft (v${inquiry.activeQuotationVersion || 1}).`,
      },
      ...(inquiry.history ?? []),
    ],
  };

  await saveInquiryRecordDirect(updated);
  return {
    inquiry: updated,
    draftText: input.draftText,
    consistencyIssues: issues,
    isPartial: Boolean(input.hermesRes.isPartial),
    partialNotice: input.hermesRes.partialNotice,
    runId: input.hermesRes.runId,
    runtimeKind: input.hermesRes.runtimeKind,
  };
}

export async function saveQuotationDraftEdit(
  inquiryId: string,
  draftText: string,
  options?: { source?: 'manual_edit' | 'assistant_proposal'; proposalId?: string }
): Promise<{ inquiry: BuyerInquiryRecord; consistencyIssues: QuotationConsistencyIssue[] }> {
  const list = await readInquiriesStore();
  const inquiry = list.find((i) => i.id === inquiryId);
  if (!inquiry) {
    const err = new Error('Buyer inquiry not found.');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 404;
    (err as Error & { code?: string }).code = 'NOT_FOUND';
    throw err;
  }
  if (inquiry.status === 'approved') {
    const err = new Error(
      'Approved quotations are locked. Create a new version to edit the quotation text.'
    );
    (err as Error & { statusCode?: number; code?: string }).statusCode = 409;
    (err as Error & { code?: string }).code = 'APPROVED_QUOTATION_LOCKED';
    throw err;
  }

  const now = new Date().toISOString();
  const cleanDraft = draftText.trim();
  const consistencyIssues = checkQuotationDraftConsistency(inquiry, cleanDraft);
  const nextStatus = cleanDraft ? 'draft' : inquiry.status;

  const updatedBase: BuyerInquiryRecord = {
    ...inquiry,
    status: nextStatus,
    quotationDraftText: cleanDraft,
    // Keep originally AI-generated label intact per US-2.4
    quotationAiGenerated: inquiry.quotationAiGenerated,
    quotationConsistencyIssues: consistencyIssues,
    updatedAt: now,
  };

  const updated: BuyerInquiryRecord = {
    ...updatedBase,
    quotationVersions: syncActiveVersion(updatedBase, {
      draftText: cleanDraft,
      consistencyIssues,
    }),
    history: [
      {
        id: `hist-${crypto.randomUUID().slice(0, 8)}`,
        timestampIso: now,
        source: options?.source ?? 'manual_edit',
        field: 'quotationDraftText',
        proposalId: options?.proposalId,
        summary:
          options?.source === 'assistant_proposal'
            ? 'Updated quotation draft from consistency proposal.'
            : `Edited quotation draft text (v${inquiry.activeQuotationVersion || 1}).`,
      },
      ...(inquiry.history ?? []),
    ],
  };

  await saveInquiryRecordDirect(updated);
  return { inquiry: updated, consistencyIssues };
}

export async function runQuotationConsistencyCheck(
  inquiryId: string
): Promise<{ inquiry: BuyerInquiryRecord; consistencyIssues: QuotationConsistencyIssue[] }> {
  const list = await readInquiriesStore();
  const inquiry = list.find((i) => i.id === inquiryId);
  if (!inquiry) {
    const err = new Error('Buyer inquiry not found.');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 404;
    throw err;
  }

  const consistencyIssues = checkQuotationDraftConsistency(
    inquiry,
    inquiry.quotationDraftText
  );
  const now = new Date().toISOString();
  const updated: BuyerInquiryRecord = {
    ...inquiry,
    quotationConsistencyIssues: consistencyIssues,
    quotationVersions: syncActiveVersion(inquiry, {
      consistencyIssues,
    }),
    updatedAt: now,
  };
  await saveInquiryRecordDirect(updated);
  return { inquiry: updated, consistencyIssues };
}

export async function approveInquiryQuotation(
  inquiryId: string
): Promise<{ inquiry: BuyerInquiryRecord; snapshot: QuotationApprovalSnapshot }> {
  const list = await readInquiriesStore();
  const inquiry = list.find((i) => i.id === inquiryId);
  if (!inquiry) {
    const err = new Error('Buyer inquiry not found.');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 404;
    (err as Error & { code?: string }).code = 'NOT_FOUND';
    throw err;
  }

  if (inquiry.status === 'approved') {
    const err = new Error('This quotation version is already approved.');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 409;
    (err as Error & { code?: string }).code = 'ALREADY_APPROVED';
    throw err;
  }

  if (!inquiry.offeredItem) {
    const err = new Error('Choose an offered sellable item before approving.');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 409;
    (err as Error & { code?: string }).code = 'MISSING_OFFERED_ITEM';
    throw err;
  }

  if (!inquiry.quotationCalculation) {
    const err = new Error('Compute a complete price before approving.');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 409;
    (err as Error & { code?: string }).code = 'PRICE_BLOCKED_MISSING_INPUTS';
    throw err;
  }

  validatePricingInputsOrThrow(inquiry);

  if (!inquiry.quotationDraftText.trim()) {
    const err = new Error('Quotation text cannot be empty before approving.');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 409;
    (err as Error & { code?: string }).code = 'EMPTY_QUOTATION_DRAFT';
    throw err;
  }

  const now = new Date().toISOString();
  const versionNum = inquiry.activeQuotationVersion || 1;

  // Deep-clone all inputs so later catalog/inquiry edits never mutate this snapshot
  const snapshot: QuotationApprovalSnapshot = JSON.parse(
    JSON.stringify({
      version: versionNum,
      approvedAt: now,
      prototypeNotice:
        'Workflow approval marker stored in single-user test prototype (no user authentication or role restriction).',
      inquiryCode: inquiry.inquiryCode,
      exporterCompanyName: inquiry.exporterCompanyName,
      buyerName: inquiry.buyerName,
      buyerCompany: inquiry.buyerCompany,
      buyerCountry: inquiry.buyerCountry,
      destinationCountry: inquiry.destinationCountry,
      productName: inquiry.productName,
      variety: inquiry.variety,
      grade: inquiry.grade,
      size: inquiry.size,
      packaging: inquiry.packaging,
      quantityValue: inquiry.quotationCalculation.quantityValue,
      quantityUnit: inquiry.quotationCalculation.quantityUnit,
      incoterm: inquiry.quotationCalculation.incoterm,
      offeredItem: inquiry.offeredItem,
      pricingInputs: inquiry.pricingInputs,
      calculation: inquiry.quotationCalculation,
      draftText: inquiry.quotationDraftText,
      aiGeneratedDraft: inquiry.quotationAiGenerated,
    })
  ) as QuotationApprovalSnapshot;

  const updatedBase: BuyerInquiryRecord = {
    ...inquiry,
    status: 'approved',
    approvedSnapshot: snapshot,
    approvedAt: now,
    updatedAt: now,
  };

  const updated: BuyerInquiryRecord = {
    ...updatedBase,
    quotationVersions: syncActiveVersion(updatedBase, {
      status: 'approved',
      snapshot,
      approvedAt: now,
      calculation: snapshot.calculation,
      draftText: snapshot.draftText,
      pricingInputs: snapshot.pricingInputs,
      offeredItem: snapshot.offeredItem,
    }),
    history: [
      {
        id: `hist-${crypto.randomUUID().slice(0, 8)}`,
        timestampIso: now,
        source: 'manual_edit',
        field: 'status',
        previousValue: inquiry.status,
        newValue: 'approved',
        summary: `Approved quotation v${versionNum} (${snapshot.calculation.reconciledTotalPrice.toFixed(2)} ${snapshot.calculation.quoteCurrency} ${snapshot.calculation.incoterm}) with immutable snapshot.`,
      },
      ...(inquiry.history ?? []),
    ],
  };

  await saveInquiryRecordDirect(updated);
  return { inquiry: updated, snapshot };
}

export async function createNewQuotationVersion(
  inquiryId: string
): Promise<{ inquiry: BuyerInquiryRecord; newVersion: number }> {
  const list = await readInquiriesStore();
  const inquiry = list.find((i) => i.id === inquiryId);
  if (!inquiry) {
    const err = new Error('Buyer inquiry not found.');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 404;
    (err as Error & { code?: string }).code = 'NOT_FOUND';
    throw err;
  }

  const maxVer = Math.max(
    inquiry.activeQuotationVersion || 1,
    ...(inquiry.quotationVersions ?? []).map((v) => v.version)
  );
  const newVersion = maxVer + 1;
  const now = new Date().toISOString();

  // Preserve any prior approved version snapshot in quotationVersions
  const existingVersions = syncActiveVersion(inquiry, {});

  const newDraftVersion: QuotationVersionRecord = {
    version: newVersion,
    status: 'draft',
    quantityValue: inquiry.quantityValue,
    quantityUnit: inquiry.quantityUnit,
    incoterm: inquiry.incoterm,
    offeredItem: inquiry.offeredItem
      ? (JSON.parse(JSON.stringify(inquiry.offeredItem)) as typeof inquiry.offeredItem)
      : null,
    pricingInputs: JSON.parse(
      JSON.stringify(inquiry.pricingInputs)
    ) as typeof inquiry.pricingInputs,
    calculation: inquiry.quotationCalculation
      ? (JSON.parse(
          JSON.stringify(inquiry.quotationCalculation)
        ) as typeof inquiry.quotationCalculation)
      : null,
    draftText: inquiry.quotationDraftText,
    aiGeneratedDraft: inquiry.quotationAiGenerated,
    consistencyIssues: [...(inquiry.quotationConsistencyIssues ?? [])],
    snapshot: null,
    approvedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  const updated: BuyerInquiryRecord = {
    ...inquiry,
    status: 'draft',
    activeQuotationVersion: newVersion,
    quotationVersions: [newDraftVersion, ...existingVersions],
    approvedSnapshot: null,
    approvedAt: null,
    updatedAt: now,
    history: [
      {
        id: `hist-${crypto.randomUUID().slice(0, 8)}`,
        timestampIso: now,
        source: 'manual_edit',
        field: 'activeQuotationVersion',
        previousValue: inquiry.activeQuotationVersion || 1,
        newValue: newVersion,
        summary: `Created new draft quotation version v${newVersion} (prior approved versions preserved read-only).`,
      },
      ...(inquiry.history ?? []),
    ],
  };

  await saveInquiryRecordDirect(updated);
  return { inquiry: updated, newVersion };
}
