import crypto from 'node:crypto';
import {
  getActiveServerCompanyId,
  readScopedStoreFile,
  runWithCompanyContext,
  writeScopedStoreFile,
} from './companyScope';
import {
  HermesAttemptRecord,
  HermesAttemptStatus,
  HermesOperationKind,
  HermesOperationRecord,
  HermesOperationRequestSnapshot,
  HermesRecoveryAction,
  ScopedRecordType,
} from '../src/types/hermes';

const STORE_FILE = 'hermes-operations.json';

type OperationsStoreMap = Record<string, HermesOperationRecord>;

// In-memory registry of active AbortControllers for running requests
const inFlightControllers = new Map<
  string,
  { attemptId: string; controller: AbortController }
>();

export function registerInFlightOperation(
  operationId: string,
  attemptId: string,
  controller: AbortController
): void {
  inFlightControllers.set(operationId, { attemptId, controller });
}

export function clearInFlightOperation(
  operationId: string,
  attemptId: string
): void {
  const existing = inFlightControllers.get(operationId);
  if (existing && existing.attemptId === attemptId) {
    inFlightControllers.delete(operationId);
  }
}

export function abortInFlightOperation(operationId: string): boolean {
  const existing = inFlightControllers.get(operationId);
  if (!existing) return false;
  existing.controller.abort();
  inFlightControllers.delete(operationId);
  return true;
}

export function computeOperationInputHash(
  snapshot: HermesOperationRequestSnapshot
): string {
  const canonical = JSON.stringify({
    kind: snapshot.kind,
    dataScope: snapshot.dataScope,
    recordType: snapshot.recordType,
    recordId: snapshot.recordId,
    taskType: snapshot.taskType,
    exporterProfileId: snapshot.exporterProfileId ?? null,
    message: snapshot.message?.trim() ?? '',
    rawText: snapshot.rawText?.trim() ?? '',
    prompt: snapshot.prompt?.trim() ?? '',
  });
  return crypto.createHash('sha256').update(canonical).digest('hex').slice(0, 24);
}

async function readOperationsStoreMap(
  explicitCompanyId?: string
): Promise<OperationsStoreMap> {
  try {
    const raw = await readScopedStoreFile(STORE_FILE, explicitCompanyId);
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    return parsed as OperationsStoreMap;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      return {};
    }
    throw err;
  }
}

// Serialize concurrent store writes in-process while preserving caller companyId context
let storeWriteQueue: Promise<void> = Promise.resolve();

function withStoreWriteLock<T>(fn: () => Promise<T>): Promise<T> {
  const capturedCompanyId = getActiveServerCompanyId();
  const next = storeWriteQueue.then(
    () => runWithCompanyContext(capturedCompanyId, fn),
    () => runWithCompanyContext(capturedCompanyId, fn)
  );
  storeWriteQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

async function writeOperationsStoreMap(
  map: OperationsStoreMap,
  explicitCompanyId?: string
): Promise<void> {
  await writeScopedStoreFile(
    STORE_FILE,
    JSON.stringify(map, null, 2),
    explicitCompanyId
  );
}

export function deriveActionLabel(kind: HermesOperationKind): string {
  switch (kind) {
    case 'assistant_ask':
      return 'Ask side assistant';
    case 'inquiry_extract':
      return 'Extract buyer inquiry';
    case 'screen_hint':
      return 'Screen AI hint';
    case 'quote_draft':
      return 'Draft quotation';
    case 'market_analyze':
      return 'Market intelligence analysis';
  }
}

export async function getOperationById(
  operationId: string
): Promise<HermesOperationRecord | null> {
  const map = await readOperationsStoreMap();
  return map[operationId] ?? null;
}

export async function listOperationsForRecord(
  recordType: ScopedRecordType,
  recordId: string
): Promise<HermesOperationRecord[]> {
  const map = await readOperationsStoreMap();
  const normalizedId = recordId.trim() || 'default';
  return Object.values(map)
    .filter(
      (op) => op.recordType === recordType && op.recordId === normalizedId
    )
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function prepareOperationForAction(input: {
  requestedOperationId?: string | null;
  actionLabel?: string;
  requestSnapshot: HermesOperationRequestSnapshot;
}): Promise<{
  operation: HermesOperationRecord;
  attempt: HermesAttemptRecord;
  createdNewOperationBecauseInputChanged: boolean;
}> {
  return withStoreWriteLock(async () => {
    const map = await readOperationsStoreMap();
    const nowIso = new Date().toISOString();
    const inputHash = computeOperationInputHash(input.requestSnapshot);

    let createdNewOperationBecauseInputChanged = false;
    if (input.requestedOperationId) {
      const existing = map[input.requestedOperationId];
      if (existing) {
        if (existing.inputHash === inputHash) {
          const latest = existing.attempts[existing.attempts.length - 1];
          if (latest && latest.status === 'running') {
            return {
              operation: existing,
              attempt: latest,
              createdNewOperationBecauseInputChanged: false,
            };
          }
          // Same input reusing existing uncertain attempt during explicit check/replay
          if (
            latest &&
            (latest.status === 'uncertain_timeout' ||
              latest.status === 'uncertain_connection' ||
              latest.status === 'unknown')
          ) {
            latest.status = 'running';
            latest.finishedAt = undefined;
            latest.progressSteps = [
              ...latest.progressSteps,
              'Checking existing Hermes request with the same Idempotency-Key...',
            ];
            existing.updatedAt = nowIso;
            map[existing.operationId] = existing;
            await writeOperationsStoreMap(map);
            return {
              operation: existing,
              attempt: latest,
              createdNewOperationBecauseInputChanged: false,
            };
          }
        } else {
          // Changed input MUST create a brand-new operationId + Idempotency-Key
          createdNewOperationBecauseInputChanged = true;
        }
      }
    }

    const operationId = `op-${crypto.randomUUID().slice(0, 12)}`;
    const attemptId = `att-${crypto.randomUUID().slice(0, 8)}`;
    const idempotencyKey = `idem-${crypto.randomUUID()}`;

    const attempt: HermesAttemptRecord = {
      attemptId,
      idempotencyKey,
      status: 'running',
      recoveryAction: 'check_existing',
      userMessage: 'Submitting request to Hermes...',
      progressSteps: ['Request initialized on backend'],
      savedResultApplied: false,
      duplicateInHistoryOnly: false,
      startedAt: nowIso,
    };

    const operation: HermesOperationRecord = {
      operationId,
      kind: input.requestSnapshot.kind,
      actionLabel:
        input.actionLabel || deriveActionLabel(input.requestSnapshot.kind),
      recordType: input.requestSnapshot.recordType,
      recordId: input.requestSnapshot.recordId.trim() || 'default',
      inputHash,
      requestSnapshot: input.requestSnapshot,
      attempts: [attempt],
      hasSavedResult: false,
      savedAttemptId: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    map[operationId] = operation;
    await writeOperationsStoreMap(map);

    return {
      operation,
      attempt,
      createdNewOperationBecauseInputChanged,
    };
  });
}

export async function updateOperationAttempt(
  operationId: string,
  attemptId: string,
  updater: (attempt: HermesAttemptRecord, op: HermesOperationRecord) => HermesAttemptRecord
): Promise<HermesOperationRecord | null> {
  return withStoreWriteLock(async () => {
    const map = await readOperationsStoreMap();
    const op = map[operationId];
    if (!op) return null;

    const idx = op.attempts.findIndex((a) => a.attemptId === attemptId);
    if (idx === -1) return null;

    const updatedAttempt = updater(op.attempts[idx], op);
    const nextAttempts = [...op.attempts];
    nextAttempts[idx] = updatedAttempt;

    const updatedOp: HermesOperationRecord = {
      ...op,
      attempts: nextAttempts,
      updatedAt: new Date().toISOString(),
    };
    map[operationId] = updatedOp;
    await writeOperationsStoreMap(map);
    return updatedOp;
  });
}

export async function appendAttemptProgressStep(
  operationId: string,
  attemptId: string,
  step: string
): Promise<void> {
  const trimmed = step.trim();
  if (!trimmed) return;
  await updateOperationAttempt(operationId, attemptId, (attempt) => {
    if (
      attempt.progressSteps.length > 0 &&
      attempt.progressSteps[attempt.progressSteps.length - 1] === trimmed
    ) {
      return attempt;
    }
    return {
      ...attempt,
      progressSteps: [...attempt.progressSteps.slice(-14), trimmed],
    };
  });
}

export async function setAttemptRunId(
  operationId: string,
  attemptId: string,
  runId: string
): Promise<void> {
  await updateOperationAttempt(operationId, attemptId, (attempt) => ({
    ...attempt,
    runId,
    progressSteps: attempt.progressSteps.includes(`Run started (${runId})`)
      ? attempt.progressSteps
      : [...attempt.progressSteps, `Run started (${runId})`],
  }));
}

export async function commitOperationResultOnce(input: {
  operationId: string;
  attemptId: string;
  status: 'completed' | 'partial_completed';
  userMessage: string;
  runId?: string;
  finishReason?: string;
  isPartial?: boolean;
  resultData: Record<string, unknown>;
}): Promise<{
  shouldSaveResult: boolean;
  duplicateInHistoryOnly: boolean;
  operation: HermesOperationRecord | null;
}> {
  return withStoreWriteLock(async () => {
    const map = await readOperationsStoreMap();
    const op = map[input.operationId];
    if (!op) {
      return {
        shouldSaveResult: true,
        duplicateInHistoryOnly: false,
        operation: null,
      };
    }

    const nowIso = new Date().toISOString();
    const alreadyHasSavedResult = Boolean(op.hasSavedResult);
    const shouldSaveResult = !alreadyHasSavedResult;
    const duplicateInHistoryOnly = alreadyHasSavedResult;

    const nextAttempts = op.attempts.map((a) => {
      if (a.attemptId !== input.attemptId) return a;
      const isSameWinningAttempt =
        alreadyHasSavedResult && op.savedAttemptId === input.attemptId;
      return {
        ...a,
        runId: input.runId ?? a.runId,
        status: input.status,
        recoveryAction: 'none' as HermesRecoveryAction,
        errorCode: undefined,
        userMessage: input.userMessage,
        finishReason: input.finishReason,
        isPartial: Boolean(input.isPartial),
        savedResultApplied: shouldSaveResult || isSameWinningAttempt,
        duplicateInHistoryOnly:
          duplicateInHistoryOnly && !isSameWinningAttempt ? true : a.duplicateInHistoryOnly,
        progressSteps: alreadyHasSavedResult
          ? [
              ...a.progressSteps,
              'Duplicate completion received; stored in operation history only',
            ]
          : a.progressSteps,
        resultData: input.resultData,
        finishedAt: nowIso,
      };
    });

    const updatedOp: HermesOperationRecord = {
      ...op,
      attempts: nextAttempts,
      hasSavedResult: op.hasSavedResult || shouldSaveResult,
      savedAttemptId: op.savedAttemptId ?? (shouldSaveResult ? input.attemptId : null),
      savedResult: op.savedResult ?? (shouldSaveResult ? input.resultData : undefined),
      updatedAt: nowIso,
    };

    map[input.operationId] = updatedOp;
    await writeOperationsStoreMap(map);

    return {
      shouldSaveResult,
      duplicateInHistoryOnly,
      operation: updatedOp,
    };
  });
}

export async function startNewAttemptForOperation(input: {
  operationId: string;
  allowUnknownExplicitRetry?: boolean;
}): Promise<{
  operation: HermesOperationRecord;
  attempt: HermesAttemptRecord;
}> {
  return withStoreWriteLock(async () => {
    const map = await readOperationsStoreMap();
    const op = map[input.operationId];
    if (!op) {
      const err = new Error(`Hermes operation "${input.operationId}" not found.`);
      (err as Error & { statusCode?: number; code?: string }).statusCode = 404;
      (err as Error & { code?: string }).code = 'OPERATION_NOT_FOUND';
      throw err;
    }

    const latest = op.attempts[op.attempts.length - 1];
    if (latest) {
      if (latest.status === 'auth_error') {
        const err = new Error(
          'AI connection is not set up correctly. Fix server configuration instead of retrying.'
        );
        (err as Error & { statusCode?: number; code?: string }).statusCode = 403;
        (err as Error & { code?: string }).code = 'HERMES_AUTH_ERROR';
        throw err;
      }

      if (
        latest.status === 'uncertain_timeout' ||
        latest.status === 'uncertain_connection'
      ) {
        const err = new Error(
          'The previous request outcome is uncertain. Check status on the existing request before starting a new attempt.'
        );
        (err as Error & { statusCode?: number; code?: string }).statusCode = 409;
        (err as Error & { code?: string }).code = 'USE_CHECK_STATUS_FIRST';
        throw err;
      }

      if (latest.status === 'unknown' && !input.allowUnknownExplicitRetry) {
        const err = new Error(
          'The run outcome is unknown. Check existing status first or explicitly confirm starting a new attempt.'
        );
        (err as Error & { statusCode?: number; code?: string }).statusCode = 409;
        (err as Error & { code?: string }).code = 'UNKNOWN_REQUIRES_CONFIRMATION';
        throw err;
      }

      if (latest.status === 'busy_wait' && latest.retryAvailableAt) {
        const waitUntil = Date.parse(latest.retryAvailableAt);
        if (Number.isFinite(waitUntil) && Date.now() < waitUntil) {
          const remainingSec = Math.ceil((waitUntil - Date.now()) / 1000);
          const err = new Error(
            `AI is temporarily busy. Wait ${remainingSec}s before trying again.`
          );
          (err as Error & { statusCode?: number; code?: string; retryAfterSeconds?: number; retryAvailableAt?: string }).statusCode = 429;
          (err as Error & { code?: string }).code = 'RETRY_AFTER_NOT_ELAPSED';
          (err as Error & { retryAfterSeconds?: number }).retryAfterSeconds = remainingSec;
          (err as Error & { retryAvailableAt?: string }).retryAvailableAt = latest.retryAvailableAt;
          throw err;
        }
      }
    }

    const nowIso = new Date().toISOString();
    const attempt: HermesAttemptRecord = {
      attemptId: `att-${crypto.randomUUID().slice(0, 8)}`,
      idempotencyKey: `idem-${crypto.randomUUID()}`,
      status: 'running',
      recoveryAction: 'check_existing',
      userMessage: 'Starting explicit new attempt with fresh Idempotency-Key...',
      progressSteps: ['New attempt created with fresh Idempotency-Key'],
      savedResultApplied: false,
      duplicateInHistoryOnly: false,
      startedAt: nowIso,
    };

    const updatedOp: HermesOperationRecord = {
      ...op,
      attempts: [...op.attempts, attempt],
      updatedAt: nowIso,
    };

    map[op.operationId] = updatedOp;
    await writeOperationsStoreMap(map);

    return { operation: updatedOp, attempt };
  });
}

export async function createFreshOperationFromConflict(input: {
  oldOperationId: string;
  oldAttemptId: string;
  updatedSnapshot?: HermesOperationRequestSnapshot;
}): Promise<{
  newOperation: HermesOperationRecord;
  newAttempt: HermesAttemptRecord;
}> {
  return withStoreWriteLock(async () => {
    const map = await readOperationsStoreMap();
    const oldOp = map[input.oldOperationId];
    const nowIso = new Date().toISOString();

    if (oldOp) {
      oldOp.attempts = oldOp.attempts.map((a) =>
        a.attemptId === input.oldAttemptId
          ? {
              ...a,
              status: 'conflict' as HermesAttemptStatus,
              recoveryAction: 'none' as HermesRecoveryAction,
              errorCode: 'IDEMPOTENCY_CONFLICT',
              userMessage:
                'Idempotency key conflicted with changed content; a fresh operation ID and key were allocated.',
              finishedAt: nowIso,
            }
          : a
      );
      oldOp.updatedAt = nowIso;
      map[oldOp.operationId] = oldOp;
    }

    const snapshot =
      input.updatedSnapshot ??
      oldOp?.requestSnapshot ?? {
        kind: 'assistant_ask',
        screenName: 'Workspace',
        dataScope: 'test_data',
        recordType: 'workspace',
        recordId: 'default',
        taskType: 'workspace_assist',
      };

    const newOperationId = `op-${crypto.randomUUID().slice(0, 12)}`;
    const newAttemptId = `att-${crypto.randomUUID().slice(0, 8)}`;
    const newIdempotencyKey = `idem-${crypto.randomUUID()}`;

    const newAttempt: HermesAttemptRecord = {
      attemptId: newAttemptId,
      idempotencyKey: newIdempotencyKey,
      status: 'running',
      recoveryAction: 'check_existing',
      userMessage: 'New operation allocated for changed content.',
      progressSteps: ['Allocated new operation ID and Idempotency-Key after conflict'],
      savedResultApplied: false,
      duplicateInHistoryOnly: false,
      startedAt: nowIso,
    };

    const newOperation: HermesOperationRecord = {
      operationId: newOperationId,
      kind: snapshot.kind,
      actionLabel: oldOp?.actionLabel ?? deriveActionLabel(snapshot.kind),
      recordType: snapshot.recordType,
      recordId: snapshot.recordId,
      inputHash: computeOperationInputHash(snapshot),
      requestSnapshot: snapshot,
      attempts: [newAttempt],
      hasSavedResult: false,
      savedAttemptId: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    map[newOperationId] = newOperation;
    await writeOperationsStoreMap(map);

    return { newOperation, newAttempt };
  });
}
