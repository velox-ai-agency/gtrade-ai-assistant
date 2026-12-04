import {
  AssistantConversationMessage,
  HermesAttemptStatus,
  HermesOperationRecord,
  HermesOperationRequestSnapshot,
  HermesRecoveryAction,
  ScopedContextPacket,
} from '../src/types/hermes';
import {
  appendConversationTurn,
  readConversationForRecord,
} from './assistantConversationStore';
import {
  buildScopedContextPacket,
  formatContextPacketForPrompt,
} from './contextPacketBuilder';
import {
  callHermesBackend,
  checkExistingHermesRun,
  HermesCallResult,
  stopHermesRun,
} from './hermesClient';
import {
  abortInFlightOperation,
  appendAttemptProgressStep,
  clearInFlightOperation,
  commitOperationResultOnce,
  createFreshOperationFromConflict,
  getOperationById,
  prepareOperationForAction,
  registerInFlightOperation,
  setAttemptRunId,
  startNewAttemptForOperation,
  updateOperationAttempt,
} from './hermesOperationsStore';
import {
  extractBuyerInquiryFromEmail,
  parseExtractedInquiryFromHermesResult,
} from './inquiryExtractor';
import { parseHermesReplyAndProposals } from './proposalValidator';
import {
  generateQuotationDraftViaHermes,
  parseDraftQuotationResult,
} from './pricingQuotationEngine';

export interface HermesErrorDetails {
  statusCode: number;
  code: string;
  message: string;
  attemptStatus: HermesAttemptStatus;
  recoveryAction: HermesRecoveryAction;
  runId?: string;
  retryAfterSeconds?: number;
  retryAvailableAt?: string;
  malformedOutput?: boolean;
  rawOutputNote?: string;
}

export function extractErrorDetails(err: unknown): HermesErrorDetails {
  const e = err as Error & {
    statusCode?: number;
    code?: string;
    attemptStatus?: HermesAttemptStatus;
    recoveryAction?: HermesRecoveryAction;
    runId?: string;
    retryAfterSeconds?: number;
    retryAvailableAt?: string;
    malformedOutput?: boolean;
    rawOutputNote?: string;
  };
  const code = e?.code || 'HERMES_ASSISTANT_ERROR';
  const statusCode = e?.statusCode ?? 503;
  const message = e?.message || 'AI is unavailable right now';

  let attemptStatus: HermesAttemptStatus = e?.attemptStatus ?? 'failed';
  let recoveryAction: HermesRecoveryAction = e?.recoveryAction ?? 'new_attempt';

  if (!e?.attemptStatus) {
    if (code === 'HERMES_TIMEOUT') {
      attemptStatus = 'uncertain_timeout';
      recoveryAction = 'check_existing';
    } else if (code === 'CONNECTION_DROPPED' || code === 'HERMES_UNREACHABLE') {
      attemptStatus = 'uncertain_connection';
      recoveryAction = 'check_existing';
    } else if (code === 'HERMES_AUTH_ERROR') {
      attemptStatus = 'auth_error';
      recoveryAction = 'none';
    } else if (code === 'HERMES_BUSY') {
      attemptStatus = 'busy_wait';
      recoveryAction = 'new_attempt';
    } else if (code === 'IDEMPOTENCY_CONFLICT') {
      attemptStatus = 'conflict';
      recoveryAction = 'new_attempt';
    } else if (code === 'HERMES_RUN_CANCELLED') {
      attemptStatus = 'cancelled';
      recoveryAction = 'new_attempt';
    } else if (code === 'HERMES_RUN_INTERRUPTED') {
      attemptStatus = 'interrupted';
      recoveryAction = 'new_attempt';
    } else if (code === 'HERMES_RUN_UNKNOWN') {
      attemptStatus = 'unknown';
      recoveryAction = 'check_existing';
    } else if (code === 'HERMES_INVALID_JSON') {
      attemptStatus = 'malformed_output';
      recoveryAction = 'new_attempt';
    } else if (code === 'COMPANY_PROFILE_NOT_CONFIRMED') {
      attemptStatus = 'failed';
      recoveryAction = 'none';
    }
  }

  return {
    statusCode,
    code,
    message,
    attemptStatus,
    recoveryAction,
    runId: e?.runId,
    retryAfterSeconds: e?.retryAfterSeconds,
    retryAvailableAt: e?.retryAvailableAt,
    malformedOutput: e?.malformedOutput,
    rawOutputNote: e?.rawOutputNote,
  };
}

async function buildAssistantPromptAndPacket(
  snapshot: HermesOperationRequestSnapshot
): Promise<{
  packet: ScopedContextPacket;
  systemPrompt: string;
  userPrompt: string;
}> {
  const message = snapshot.message?.trim() ?? '';
  const packet = await buildScopedContextPacket({
    screenName: snapshot.screenName,
    recordType: snapshot.recordType,
    recordId: snapshot.recordId,
    taskType: snapshot.taskType,
    exporterProfileId: snapshot.exporterProfileId,
    userMessage: message,
    openDraftSnapshot: snapshot.openDraftSnapshot ?? null,
  });

  const priorTurns = await readConversationForRecord(
    packet.openRecord?.recordType ?? snapshot.recordType,
    packet.openRecord?.recordId ?? snapshot.recordId
  );
  const recentTurns = priorTurns.slice(-6);
  const historyBlock =
    recentTurns.length > 0
      ? [
          '',
          'PRIOR_RECORD_CONVERSATION (this record only):',
          ...recentTurns.map(
            (t) => `User: ${t.question}\nAssistant: ${t.reply}`
          ),
        ].join('\n')
      : '';

  const systemPrompt = [
    'You are the global AI side assistant inside Smart AI Trader (single-user agricultural export ERP), available across every screen in the application.',
    'Answer strictly using the SCOPED_CONTEXT_PACKET provided by the backend (including openRecord, companyProfileContext, and workspaceCatalogSummary). Never invent private records, prices, or unconfirmed data. Your output is always an AI suggestion requiring user confirmation.',
    'You can help the user in any screen in two ways:',
    '1) Suggest editing an editable field on an open inquiry or unconfirmed draft profile by returning JSON: {"answer": "...", "proposals": [{"action": "field_edit", "field": "<fieldName>", "proposedValue": <value>, "reason": "<short reason>"}]}.',
    '2) Propose cross-app record creation from ANY screen when the user asks to add a product, find/add buyer leads, log a buyer inquiry, or create an operational task, using these exact proposal shapes in JSON:',
    '- Add product to Product Master Catalog (pick a matching categoryId from workspaceCatalogSummary.categories such as cat-alliums for Garlic/Onions, cat-citrus, cat-grapes-berries, cat-tropical, or cat-roots): {"answer": "...", "proposals": [{"action": "create_product", "field": "productCatalog", "proposedValue": "<Product Name>", "reason": "<short reason>", "payload": {"name": "<Product Name>", "arabicName": "<Arabic Name>", "commercialName": "...", "botanicalName": "...", "categoryId": "<categoryId>", "hsCode": "...", "productType": "fresh", "commercialUnit": "...", "exportMarkets": ["European Union"], "storageTemperatureRange": "...", "shelfLifeInfo": "..."}}]}.',
    '- Discover or add new candidate buyer leads (exclude names already in workspaceCatalogSummary.existingLeadNames; ALWAYS mark them as unverified candidates requiring Due Diligence, never fabricate registration numbers): {"answer": "...", "proposals": [{"action": "create_lead", "field": "leadIntelligence", "proposedValue": "<Company Name> (<Country>)", "reason": "<short fit note + requires Due Diligence>", "payload": {"legalName": "<Company Name>", "country": "<Country>", "regionOrCity": "<City/Port>", "buyerType": "fresh_produce_importer|fruit_veg_wholesaler|food_distributor|supermarket_chain|retail_group|food_service_supplier|trading_company|fresh_produce_processor|packaging_distribution", "product": "<Product>", "variety": "<Variety>", "website": "https://... or null", "estimatedPurchasingPotentialUsd": 450000, "notes": "<brief AI discovery note>"}}]}. You may include 1 to 3 proposals when the user asks to search for or find buyers.',
    '- Create a draft buyer inquiry (requires companyProfileContext.isConfirmed === true): {"answer": "...", "proposals": [{"action": "create_inquiry", "field": "buyerInquiries", "proposedValue": "<Product · Buyer>", "reason": "<short reason>", "payload": {"buyerName": "...", "buyerCompany": "...", "buyerCountry": "...", "destinationCountry": "...", "productName": "...", "quantityValue": 20, "quantityUnit": "MT", "incoterm": "FOB", "notes": "..."}}]}.',
    '- Create an operational task: {"answer": "...", "proposals": [{"action": "create_task", "field": "operationalTasks", "proposedValue": "<Task Title>", "reason": "<short reason>", "payload": {"title": "...", "assigneeName": "...", "assigneeRole": "...", "priority": "medium", "dueDate": "YYYY-MM-DD", "category": "commercial_quotation", "notes": "..."}}]}.',
    'Otherwise reply concisely in plain text (in the same language as the user when appropriate).',
    'Never propose setting prices, approving quotations, confirming profiles, editing confirmed/approved records directly, or deleting records.',
  ].join(' ');

  return {
    packet,
    systemPrompt,
    userPrompt: `${formatContextPacketForPrompt(packet)}${historyBlock}\n\nUser question: ${message}`,
  };
}

async function finalizeAssistantSuccess(input: {
  operationId: string;
  attemptId: string;
  idempotencyKey: string;
  snapshot: HermesOperationRequestSnapshot;
  packet: ScopedContextPacket;
  hermesRes: HermesCallResult;
}) {
  const isPartial = Boolean(input.hermesRes.isPartial);
  const parsed = parseHermesReplyAndProposals(
    input.hermesRes.text || 'No response text returned from Hermes.',
    input.packet,
    { isPartial }
  );

  const savedMessage: AssistantConversationMessage = {
    id: `${input.operationId}-${input.attemptId}`,
    recordType: input.packet.openRecord?.recordType ?? input.snapshot.recordType,
    recordId: input.packet.openRecord?.recordId ?? input.snapshot.recordId,
    taskType: input.packet.taskType,
    sessionId: input.packet.sessionId,
    scopeLabel: input.packet.scopeLabel,
    question: input.snapshot.message?.trim() ?? '',
    reply: parsed.replyText,
    label: 'AI suggestion',
    proposals: parsed.proposals,
    isPartial,
    partialNotice: input.hermesRes.partialNotice,
    finishReason: input.hermesRes.finishReason,
    malformedStructuredOutput: parsed.malformedStructuredOutput,
    malformedNotice: parsed.malformedNotice,
    operationId: input.operationId,
    attemptId: input.attemptId,
    idempotencyKey: input.idempotencyKey,
    createdAt: new Date().toISOString(),
  };

  const payload = {
    ok: true,
    label: 'AI suggestion' as const,
    reply: savedMessage.reply,
    operationId: input.operationId,
    attemptId: input.attemptId,
    idempotencyKey: input.idempotencyKey,
    runId: input.hermesRes.runId,
    runtimeKind: input.hermesRes.runtimeKind,
    dataScope: input.snapshot.dataScope,
    scopeLabel: input.packet.scopeLabel,
    sessionId: input.packet.sessionId,
    isPartial,
    partialNotice: input.hermesRes.partialNotice,
    finishReason: input.hermesRes.finishReason,
    malformedStructuredOutput: parsed.malformedStructuredOutput,
    malformedNotice: parsed.malformedNotice,
    proposals: parsed.proposals,
    message: savedMessage,
  };

  const committed = await commitOperationResultOnce({
    operationId: input.operationId,
    attemptId: input.attemptId,
    status: isPartial ? 'partial_completed' : 'completed',
    userMessage: isPartial
      ? input.hermesRes.partialNotice || 'Partial answer received.'
      : 'Completed',
    runId: input.hermesRes.runId,
    finishReason: input.hermesRes.finishReason,
    isPartial,
    resultData: payload as unknown as Record<string, unknown>,
  });

  if (committed.shouldSaveResult) {
    await appendConversationTurn(savedMessage);
  }

  return {
    ...payload,
    duplicateInHistoryOnly: committed.duplicateInHistoryOnly,
    operation: committed.operation ?? undefined,
  };
}

async function finalizeScreenHintSuccess(input: {
  operationId: string;
  attemptId: string;
  idempotencyKey: string;
  snapshot: HermesOperationRequestSnapshot;
  packet: ScopedContextPacket;
  hermesRes: HermesCallResult;
}) {
  const isPartial = Boolean(input.hermesRes.isPartial);
  const payload = {
    ok: true,
    label: 'AI suggestion' as const,
    hint: input.hermesRes.text || 'No suggestion returned from Hermes.',
    operationId: input.operationId,
    attemptId: input.attemptId,
    idempotencyKey: input.idempotencyKey,
    runId: input.hermesRes.runId,
    runtimeKind: input.hermesRes.runtimeKind,
    dataScope: input.snapshot.dataScope,
    scopeLabel: input.packet.scopeLabel,
    sessionId: input.packet.sessionId,
    isPartial,
    partialNotice: input.hermesRes.partialNotice,
  };

  const committed = await commitOperationResultOnce({
    operationId: input.operationId,
    attemptId: input.attemptId,
    status: isPartial ? 'partial_completed' : 'completed',
    userMessage: isPartial
      ? input.hermesRes.partialNotice || 'Partial answer received.'
      : 'Completed',
    runId: input.hermesRes.runId,
    finishReason: input.hermesRes.finishReason,
    isPartial,
    resultData: payload as unknown as Record<string, unknown>,
  });

  return {
    ...payload,
    duplicateInHistoryOnly: committed.duplicateInHistoryOnly,
    operation: committed.operation ?? undefined,
  };
}

async function handleOperationFailure(input: {
  operationId: string;
  attemptId: string;
  snapshot: HermesOperationRequestSnapshot;
  err: unknown;
}): Promise<never> {
  const details = extractErrorDetails(input.err);

  if (details.code === 'IDEMPOTENCY_CONFLICT') {
    const conflictCreated = await createFreshOperationFromConflict({
      oldOperationId: input.operationId,
      oldAttemptId: input.attemptId,
      updatedSnapshot: input.snapshot,
    });
    const op = await getOperationById(input.operationId);
    const conflictErr = new Error(details.message);
    Object.assign(conflictErr, {
      statusCode: 409,
      code: 'IDEMPOTENCY_CONFLICT',
      operationId: input.operationId,
      attemptId: input.attemptId,
      newOperationId: conflictCreated.newOperation.operationId,
      newAttemptId: conflictCreated.newAttempt.attemptId,
      newIdempotencyKey: conflictCreated.newAttempt.idempotencyKey,
      attemptStatus: 'conflict',
      recoveryAction: 'new_attempt',
      operation: op,
    });
    throw conflictErr;
  }

  const updatedOp = await updateOperationAttempt(
    input.operationId,
    input.attemptId,
    (prev) => ({
      ...prev,
      runId: details.runId ?? prev.runId,
      status: details.attemptStatus,
      recoveryAction: details.recoveryAction,
      errorCode: details.code,
      userMessage: details.message,
      retryAfterSeconds: details.retryAfterSeconds,
      retryAvailableAt: details.retryAvailableAt,
      malformedOutput: details.malformedOutput,
      rawOutputNote: details.rawOutputNote,
      finishedAt: new Date().toISOString(),
    })
  );

  const wrapped = new Error(details.message);
  Object.assign(wrapped, {
    statusCode: details.statusCode,
    code: details.code,
    operationId: input.operationId,
    attemptId: input.attemptId,
    runId: details.runId,
    attemptStatus: details.attemptStatus,
    recoveryAction: details.recoveryAction,
    retryAfterSeconds: details.retryAfterSeconds,
    retryAvailableAt: details.retryAvailableAt,
    malformedOutput: details.malformedOutput,
    rawOutputNote: details.rawOutputNote,
    operation: updatedOp,
  });
  throw wrapped;
}

export async function executeOperationAttempt(input: {
  operationId: string;
  attemptId: string;
  idempotencyKey: string;
  snapshot: HermesOperationRequestSnapshot;
}): Promise<Record<string, unknown>> {
  const controller = new AbortController();
  registerInFlightOperation(input.operationId, input.attemptId, controller);

  try {
    if (input.snapshot.kind === 'assistant_ask') {
      const { packet, systemPrompt, userPrompt } =
        await buildAssistantPromptAndPacket(input.snapshot);

      const msgLower = (input.snapshot.message ?? '').toLowerCase();
      const wantsLeadSearch =
        input.snapshot.recordId === 'lg_discover' ||
        /buyer|importer|lead|wholesaler|supermarket|distributor|مشتر|مستورد|عملاء/i.test(
          msgLower
        );

      const hermesRes = await callHermesBackend({
        feature: 'run_submission',
        dataScope: input.snapshot.dataScope,
        systemPrompt,
        userPrompt,
        useGoogleSearch: wantsLeadSearch,
        sessionId: packet.sessionId,
        operationId: input.operationId,
        idempotencyKey: input.idempotencyKey,
        abortSignal: controller.signal,
        onRunStarted: async (runId) => {
          await setAttemptRunId(input.operationId, input.attemptId, runId);
        },
        onProgress: async (step) => {
          await appendAttemptProgressStep(input.operationId, input.attemptId, step);
        },
      });

      return (await finalizeAssistantSuccess({
        operationId: input.operationId,
        attemptId: input.attemptId,
        idempotencyKey: input.idempotencyKey,
        snapshot: input.snapshot,
        packet,
        hermesRes,
      })) as unknown as Record<string, unknown>;
    }

    if (input.snapshot.kind === 'inquiry_extract') {
      const result = await extractBuyerInquiryFromEmail({
        rawText: input.snapshot.rawText ?? '',
        exporterProfileId: input.snapshot.exporterProfileId ?? undefined,
        inquiryId: input.snapshot.recordId,
        openDraftSnapshot: input.snapshot.openDraftSnapshot ?? null,
        dataScope: input.snapshot.dataScope,
        operationId: input.operationId,
        idempotencyKey: input.idempotencyKey,
        abortSignal: controller.signal,
        onRunStarted: async (runId) => {
          await setAttemptRunId(input.operationId, input.attemptId, runId);
        },
        onProgress: async (step) => {
          await appendAttemptProgressStep(input.operationId, input.attemptId, step);
        },
      });

      const isPartial = Boolean(result.isPartial);
      const committed = await commitOperationResultOnce({
        operationId: input.operationId,
        attemptId: input.attemptId,
        status: isPartial ? 'partial_completed' : 'completed',
        userMessage: isPartial
          ? result.partialNotice || 'Partial answer received.'
          : 'Extraction completed',
        runId: result.runId,
        isPartial,
        resultData: result as unknown as Record<string, unknown>,
      });

      return {
        ...result,
        attemptId: input.attemptId,
        duplicateInHistoryOnly: committed.duplicateInHistoryOnly,
        operation: committed.operation,
      };
    }

    if (input.snapshot.kind === 'quote_draft') {
      const draftResult = await generateQuotationDraftViaHermes({
        inquiryId: input.snapshot.recordId,
        dataScope: input.snapshot.dataScope,
        operationId: input.operationId,
        idempotencyKey: input.idempotencyKey,
        abortSignal: controller.signal,
        onRunStarted: async (runId) => {
          await setAttemptRunId(input.operationId, input.attemptId, runId);
        },
        onProgress: async (step) => {
          await appendAttemptProgressStep(input.operationId, input.attemptId, step);
        },
      });

      const isPartial = Boolean(draftResult.isPartial);
      const committed = await commitOperationResultOnce({
        operationId: input.operationId,
        attemptId: input.attemptId,
        status: isPartial ? 'partial_completed' : 'completed',
        userMessage: isPartial
          ? draftResult.partialNotice || 'Partial answer received.'
          : 'Quotation draft generated',
        runId: draftResult.runId,
        isPartial,
        resultData: draftResult as unknown as Record<string, unknown>,
      });

      return {
        ...draftResult,
        ok: true,
        operationId: input.operationId,
        attemptId: input.attemptId,
        idempotencyKey: input.idempotencyKey,
        duplicateInHistoryOnly: committed.duplicateInHistoryOnly,
        operation: committed.operation,
      };
    }

    // screen_hint
    const prompt =
      input.snapshot.prompt?.trim() ||
      (input.snapshot.taskType === 'profile_start'
        ? 'Give a short, helpful hint for the current company onboarding step using only the draft answers so far (explicitly marked unconfirmed).'
        : 'Review this single open record and highlight any missing or incomplete fields as an advisory AI suggestion.');

    const packet = await buildScopedContextPacket({
      screenName: input.snapshot.screenName,
      recordType: input.snapshot.recordType,
      recordId: input.snapshot.recordId,
      taskType: input.snapshot.taskType,
      exporterProfileId: input.snapshot.exporterProfileId,
      userMessage: prompt,
      openDraftSnapshot: input.snapshot.openDraftSnapshot ?? null,
    });

    const hermesRes = await callHermesBackend({
      feature: 'run_submission',
      dataScope: input.snapshot.dataScope,
      systemPrompt:
        'You provide concise in-screen guidance inside Smart AI Trader (single-user export prototype). Rely ONLY on SCOPED_CONTEXT_PACKET. Never invent values or confirm unconfirmed drafts. Your output is always an AI suggestion.',
      userPrompt: `${formatContextPacketForPrompt(packet)}\n\nTask: ${prompt}`,
      sessionId: packet.sessionId,
      operationId: input.operationId,
      idempotencyKey: input.idempotencyKey,
      abortSignal: controller.signal,
      onRunStarted: async (runId) => {
        await setAttemptRunId(input.operationId, input.attemptId, runId);
      },
      onProgress: async (step) => {
        await appendAttemptProgressStep(input.operationId, input.attemptId, step);
      },
    });

    return (await finalizeScreenHintSuccess({
      operationId: input.operationId,
      attemptId: input.attemptId,
      idempotencyKey: input.idempotencyKey,
      snapshot: input.snapshot,
      packet,
      hermesRes,
    })) as unknown as Record<string, unknown>;
  } catch (err) {
    return await handleOperationFailure({
      operationId: input.operationId,
      attemptId: input.attemptId,
      snapshot: input.snapshot,
      err,
    });
  } finally {
    clearInFlightOperation(input.operationId, input.attemptId);
  }
}

export async function runNewTrackedOperation(input: {
  requestedOperationId?: string | null;
  actionLabel?: string;
  requestSnapshot: HermesOperationRequestSnapshot;
}): Promise<Record<string, unknown>> {
  const prep = await prepareOperationForAction(input);
  return executeOperationAttempt({
    operationId: prep.operation.operationId,
    attemptId: prep.attempt.attemptId,
    idempotencyKey: prep.attempt.idempotencyKey,
    snapshot: prep.operation.requestSnapshot,
  });
}

export async function checkStatusOnExistingOperation(
  operationId: string
): Promise<Record<string, unknown>> {
  const op = await getOperationById(operationId);
  if (!op) {
    const err = new Error(`Hermes operation "${operationId}" not found.`);
    (err as Error & { statusCode?: number; code?: string }).statusCode = 404;
    (err as Error & { code?: string }).code = 'OPERATION_NOT_FOUND';
    throw err;
  }

  const latest = op.attempts[op.attempts.length - 1];
  if (!latest) {
    const err = new Error('No attempt recorded for this operation.');
    (err as Error & { statusCode?: number; code?: string }).statusCode = 404;
    (err as Error & { code?: string }).code = 'ATTEMPT_NOT_FOUND';
    throw err;
  }

  // If this operation already has a saved result, return it cleanly without sending anything new
  if (op.hasSavedResult && op.savedResult) {
    return {
      ok: true,
      recovered: true,
      alreadyCompleted: true,
      operation: op,
      ...op.savedResult,
    };
  }

  await appendAttemptProgressStep(
    op.operationId,
    latest.attemptId,
    'Checking existing Hermes request status...'
  );

  // 1) If Hermes gave a runId, check GET /v1/runs/{id} FIRST
  if (latest.runId) {
    try {
      const check = await checkExistingHermesRun({
        runId: latest.runId,
        operationId: op.operationId,
        idempotencyKey: latest.idempotencyKey,
      });

      if (check.state === 'running') {
        const refreshed = await updateOperationAttempt(
          op.operationId,
          latest.attemptId,
          (prev) => ({
            ...prev,
            status: 'running',
            recoveryAction: 'check_existing',
            userMessage: check.message,
            progressSteps: [...prev.progressSteps, check.message],
          })
        );
        return {
          ok: true,
          stillRunning: true,
          state: 'running',
          runId: check.runId,
          message: check.message,
          operation: refreshed,
        };
      }

      // Completed! Process and commit once on that SAME single attempt
      if (op.kind === 'assistant_ask') {
        const { packet } = await buildAssistantPromptAndPacket(op.requestSnapshot);
        return (await finalizeAssistantSuccess({
          operationId: op.operationId,
          attemptId: latest.attemptId,
          idempotencyKey: latest.idempotencyKey,
          snapshot: op.requestSnapshot,
          packet,
          hermesRes: check.result,
        })) as unknown as Record<string, unknown>;
      }

      if (op.kind === 'inquiry_extract') {
        const extracted = parseExtractedInquiryFromHermesResult({
          ...check.result,
          attemptId: latest.attemptId,
        });
        const committed = await commitOperationResultOnce({
          operationId: op.operationId,
          attemptId: latest.attemptId,
          status: extracted.isPartial ? 'partial_completed' : 'completed',
          userMessage: extracted.isPartial
            ? extracted.partialNotice || 'Partial answer received.'
            : 'Extraction completed',
          runId: check.result.runId,
          isPartial: extracted.isPartial,
          resultData: extracted as unknown as Record<string, unknown>,
        });
        return {
          ...extracted,
          operation: committed.operation,
          duplicateInHistoryOnly: committed.duplicateInHistoryOnly,
        };
      }

      if (op.kind === 'quote_draft') {
        const draftParsed = await parseDraftQuotationResult({
          inquiryId: op.requestSnapshot.recordId,
          draftText: (check.result.text || '').trim(),
          hermesRes: check.result,
        });
        const committed = await commitOperationResultOnce({
          operationId: op.operationId,
          attemptId: latest.attemptId,
          status: draftParsed.isPartial ? 'partial_completed' : 'completed',
          userMessage: draftParsed.isPartial
            ? draftParsed.partialNotice || 'Partial answer received.'
            : 'Quotation draft generated',
          runId: check.result.runId,
          isPartial: draftParsed.isPartial,
          resultData: draftParsed as unknown as Record<string, unknown>,
        });
        return {
          ...draftParsed,
          ok: true,
          operationId: op.operationId,
          attemptId: latest.attemptId,
          idempotencyKey: latest.idempotencyKey,
          operation: committed.operation,
          duplicateInHistoryOnly: committed.duplicateInHistoryOnly,
        };
      }

      const packet = await buildScopedContextPacket({
        screenName: op.requestSnapshot.screenName,
        recordType: op.requestSnapshot.recordType,
        recordId: op.requestSnapshot.recordId,
        taskType: op.requestSnapshot.taskType,
        exporterProfileId: op.requestSnapshot.exporterProfileId,
        openDraftSnapshot: op.requestSnapshot.openDraftSnapshot ?? null,
      });
      return (await finalizeScreenHintSuccess({
        operationId: op.operationId,
        attemptId: latest.attemptId,
        idempotencyKey: latest.idempotencyKey,
        snapshot: op.requestSnapshot,
        packet,
        hermesRes: check.result,
      })) as unknown as Record<string, unknown>;
    } catch (err) {
      return await handleOperationFailure({
        operationId: op.operationId,
        attemptId: latest.attemptId,
        snapshot: op.requestSnapshot,
        err,
      });
    }
  }

  // 2) No runId yet (dropped before runId was received): replay identical request with the SAME Idempotency-Key
  return executeOperationAttempt({
    operationId: op.operationId,
    attemptId: latest.attemptId,
    idempotencyKey: latest.idempotencyKey,
    snapshot: op.requestSnapshot,
  });
}

export async function startRetryNewAttemptOnOperation(input: {
  operationId: string;
  allowUnknownExplicitRetry?: boolean;
}): Promise<Record<string, unknown>> {
  const { operation, attempt } = await startNewAttemptForOperation(input);
  return executeOperationAttempt({
    operationId: operation.operationId,
    attemptId: attempt.attemptId,
    idempotencyKey: attempt.idempotencyKey,
    snapshot: operation.requestSnapshot,
  });
}

export async function stopOperationById(
  operationId: string
): Promise<HermesOperationRecord | null> {
  const op = await getOperationById(operationId);
  if (!op) return null;

  abortInFlightOperation(operationId);

  const latest = op.attempts[op.attempts.length - 1];
  if (latest?.runId) {
    await stopHermesRun(latest.runId);
  }

  if (!latest) return op;

  return updateOperationAttempt(operationId, latest.attemptId, (prev) => {
    if (prev.status === 'completed' || prev.status === 'partial_completed') {
      return prev;
    }
    return {
      ...prev,
      status: 'cancelled',
      recoveryAction: 'new_attempt',
      errorCode: 'HERMES_RUN_CANCELLED',
      userMessage: 'stopped',
      progressSteps: [...prev.progressSteps, 'Stopped by user'],
      finishedAt: new Date().toISOString(),
    };
  });
}
