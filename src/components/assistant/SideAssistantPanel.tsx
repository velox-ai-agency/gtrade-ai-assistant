import * as React from 'react';
import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  History,
  Loader2,
  Lock,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import { getTranslations } from '../../i18n';
import {
  applyAssistantProposalRequest,
  askHermesAssistantRequest,
  checkHermesOperationStatusRequest,
  confirmPartialProposalRequest,
  dismissAssistantProposalRequest,
  fetchAssistantHistory,
  fetchHermesOperationById,
  fetchOperationsHistory,
  HermesActionError,
  initHermesOperationRequest,
  retryHermesOperationRequest,
  stopHermesOperationRequest,
} from '../../services/hermesStatusService';
import {
  BuyerInquiryRecord,
  CompanyProfilesStoreSnapshot,
} from '../../types/companyOnboarding';
import { Locale } from '../../types/domain';
import { Product } from '../../types/productCatalog';
import { TaskAssignmentRecord } from '../../types/workflow';
import {
  BuyerCompany,
  Lead,
  ResearchActivity,
} from '../../types/leadIntelligence';
import {
  AssistantConversationMessage,
  AssistantProposal,
  DataClassificationMode,
  HermesAssistantAskResponse,
  HermesAttemptStatus,
  HermesOperationRecord,
  HermesRecoveryAction,
  HermesStatusPayload,
  ScopedRecordRef,
} from '../../types/hermes';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Select } from '../ui/select';

export interface ProposalAppliedCallbackPayload {
  proposal: AssistantProposal;
  updatedInquiry?: BuyerInquiryRecord;
  updatedProfileSnapshot?: CompanyProfilesStoreSnapshot;
  createdProduct?: Product;
  createdInquiry?: BuyerInquiryRecord;
  createdTask?: TaskAssignmentRecord;
  createdLead?: Lead;
  createdCompany?: BuyerCompany;
  createdLeadActivity?: ResearchActivity;
}

interface PendingOperationFailure {
  operationId: string;
  attemptStatus?: HermesAttemptStatus;
  recoveryAction?: HermesRecoveryAction;
  code?: string;
  message: string;
  retryAvailableAt?: string;
  retryAfterSeconds?: number;
  rawOutputNote?: string;
  malformedOutput?: boolean;
  newOperationId?: string;
  newIdempotencyKey?: string;
}

interface SideAssistantPanelProps {
  locale: Locale;
  open: boolean;
  screenName: string;
  activeScope: ScopedRecordRef;
  hermesStatus: HermesStatusPayload | null;
  checkingStatus: boolean;
  verifyingControls: boolean;
  dataScope: DataClassificationMode;
  onChangeDataScope: (mode: DataClassificationMode) => void;
  onRefreshStatus: () => Promise<void>;
  onVerifyControls: () => Promise<void>;
  onProposalApplied?: (payload: ProposalAppliedCallbackPayload) => void;
  onClose: () => void;
}

export function SideAssistantPanel({
  locale,
  open,
  screenName,
  activeScope,
  hermesStatus,
  checkingStatus,
  verifyingControls,
  dataScope,
  onChangeDataScope,
  onRefreshStatus,
  onVerifyControls,
  onProposalApplied,
  onClose,
}: SideAssistantPanelProps) {
  const t = getTranslations(locale);
  const copy = t.hermesAssistant;

  const [question, setQuestion] = useState('');
  const [sending, setSending] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [checkingRun, setCheckingRun] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const [activeOperationId, setActiveOperationId] = useState<string | null>(null);
  const [activeProgressSteps, setActiveProgressSteps] = useState<string[]>([]);
  const [pendingFailure, setPendingFailure] =
    useState<PendingOperationFailure | null>(null);
  const [stillRunningInfo, setStillRunningInfo] = useState<string | null>(null);
  const [countdownSeconds, setCountdownSeconds] = useState(0);

  const [turns, setTurns] = useState<AssistantConversationMessage[]>([]);
  const [operationsHistory, setOperationsHistory] = useState<HermesOperationRecord[]>([]);
  const [historyExpanded, setHistoryExpanded] = useState(false);

  const [busyProposalId, setBusyProposalId] = useState<string | null>(null);
  const [proposalErrors, setProposalErrors] = useState<Record<string, string>>({});

  const stoppedOperationIdsRef = useRef<Set<string>>(new Set());

  const refreshOperationsList = async () => {
    try {
      const ops = await fetchOperationsHistory(
        activeScope.recordType,
        activeScope.recordId
      );
      setOperationsHistory(ops);
    } catch {
      // ignore non-fatal history load error
    }
  };

  // Load persisted conversation & operation history strictly scoped to current recordType + recordId
  useEffect(() => {
    let cancelled = false;
    setPendingFailure(null);
    setStillRunningInfo(null);
    setActiveOperationId(null);
    setActiveProgressSteps([]);
    setProposalErrors({});
    setLoadingHistory(true);

    Promise.all([
      fetchAssistantHistory(activeScope.recordType, activeScope.recordId),
      fetchOperationsHistory(activeScope.recordType, activeScope.recordId),
    ])
      .then(([messages, ops]) => {
        if (!cancelled) {
          setTurns(messages);
          setOperationsHistory(ops);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setTurns([]);
          setOperationsHistory([]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingHistory(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeScope.recordType, activeScope.recordId]);

  // Poll active operation progress steps while sending
  useEffect(() => {
    if (!sending || !activeOperationId) return;
    let cancelled = false;
    const timer = window.setInterval(async () => {
      try {
        const op = await fetchHermesOperationById(activeOperationId);
        if (!cancelled && op) {
          const latest = op.attempts[op.attempts.length - 1];
          if (latest && Array.isArray(latest.progressSteps)) {
            setActiveProgressSteps(latest.progressSteps);
          }
        }
      } catch {
        // ignore transient poll failure
      }
    }, 350);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [sending, activeOperationId]);

  // Live Retry-After countdown timer when busy_wait is active
  useEffect(() => {
    if (!pendingFailure?.retryAvailableAt && !pendingFailure?.retryAfterSeconds) {
      setCountdownSeconds(0);
      return;
    }

    const computeRemaining = () => {
      if (pendingFailure.retryAvailableAt) {
        const targetMs = new Date(pendingFailure.retryAvailableAt).getTime();
        const diff = Math.ceil((targetMs - Date.now()) / 1000);
        return Math.max(0, diff);
      }
      return Math.max(0, pendingFailure.retryAfterSeconds ?? 0);
    };

    setCountdownSeconds(computeRemaining());

    const interval = window.setInterval(() => {
      const rem = computeRemaining();
      setCountdownSeconds(rem);
      if (rem <= 0) {
        window.clearInterval(interval);
      }
    }, 1000);

    return () => window.clearInterval(interval);
  }, [pendingFailure?.retryAvailableAt, pendingFailure?.retryAfterSeconds]);

  if (!open) return null;

  const status = hermesStatus?.status ?? 'unreachable';
  const controlsVerified = Boolean(hermesStatus?.controlsVerification?.verified);
  const runCapable = Boolean(
    hermesStatus?.capabilities?.runSubmission &&
      hermesStatus?.capabilities?.runEvents
  );
  const realDataBlocked = dataScope === 'real_data' && !controlsVerified;

  const canSendQuestion =
    status === 'reachable' && runCapable && !realDataBlocked;

  const appendTurnDeduped = (msg: AssistantConversationMessage) => {
    setTurns((prev) => {
      if (prev.some((tItem) => tItem.id === msg.id)) {
        return prev;
      }
      return [...prev, msg];
    });
  };

  const applyActionErrorToFailureState = (
    err: unknown,
    fallbackOpId: string
  ) => {
    if (err instanceof HermesActionError) {
      const resolvedOpId = err.operationId || fallbackOpId;
      const wasManuallyStopped =
        resolvedOpId && stoppedOperationIdsRef.current.has(resolvedOpId);
      setPendingFailure({
        operationId: err.newOperationId || resolvedOpId,
        attemptStatus: wasManuallyStopped ? 'cancelled' : err.attemptStatus,
        recoveryAction: wasManuallyStopped
          ? 'new_attempt'
          : err.recoveryAction ?? 'new_attempt',
        code: err.code,
        message: wasManuallyStopped ? copy.stoppedStatus : err.message,
        retryAvailableAt: err.retryAvailableAt,
        retryAfterSeconds: err.retryAfterSeconds,
        rawOutputNote: err.rawOutputNote,
        malformedOutput: err.malformedOutput,
        newOperationId: err.newOperationId,
        newIdempotencyKey: err.newIdempotencyKey,
      });
      return;
    }

    setPendingFailure({
      operationId: fallbackOpId,
      attemptStatus: 'failed',
      recoveryAction: 'new_attempt',
      message: err instanceof Error ? err.message : copy.statusUnavailable,
    });
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSendQuestion || sending || checkingRun || retrying) return;
    const trimmed = question.trim();
    if (!trimmed) return;

    setSending(true);
    setPendingFailure(null);
    setStillRunningInfo(null);
    setActiveProgressSteps([copy.workingStatus]);

    let preAllocatedOpId = '';
    try {
      const initRes = await initHermesOperationRequest({
        kind: 'assistant_ask',
        actionLabel: 'Ask Side Assistant',
        requestedOperationId:
          pendingFailure?.newOperationId || pendingFailure?.operationId || null,
        screenName: activeScope.screenName || screenName,
        dataScope,
        recordType: activeScope.recordType,
        recordId: activeScope.recordId,
        taskType: activeScope.taskType,
        exporterProfileId: activeScope.exporterProfileId ?? null,
        openDraftSnapshot: activeScope.openDraftSnapshot ?? null,
        message: trimmed,
      });
      preAllocatedOpId = initRes.operationId;
      setActiveOperationId(initRes.operationId);

      const res = await askHermesAssistantRequest({
        operationId: initRes.operationId,
        message: trimmed,
        screenName: activeScope.screenName || screenName,
        dataScope,
        recordType: activeScope.recordType,
        recordId: activeScope.recordId,
        taskType: activeScope.taskType,
        exporterProfileId: activeScope.exporterProfileId ?? null,
        openDraftSnapshot: activeScope.openDraftSnapshot ?? null,
      });

      if (res.message) {
        appendTurnDeduped(res.message);
      }
      setQuestion('');
      setPendingFailure(null);
      setActiveOperationId(null);
      setActiveProgressSteps([]);
      await refreshOperationsList();
    } catch (err) {
      // Preserve question text on every failure!
      applyActionErrorToFailureState(err, preAllocatedOpId);
      await refreshOperationsList();
    } finally {
      setSending(false);
      setStopping(false);
    }
  };

  const handleStopActiveOperation = async () => {
    if (!activeOperationId || stopping) return;
    setStopping(true);
    stoppedOperationIdsRef.current.add(activeOperationId);
    try {
      const res = await stopHermesOperationRequest(activeOperationId);
      setPendingFailure({
        operationId: res.operation.operationId,
        attemptStatus: 'cancelled',
        recoveryAction: 'new_attempt',
        code: 'HERMES_RUN_CANCELLED',
        message: res.message || copy.stoppedStatus,
      });
      await refreshOperationsList();
    } catch {
      // If stop call finishes after ask rejected, ignore
    } finally {
      setStopping(false);
      setSending(false);
    }
  };

  const handleCheckStatus = async () => {
    const targetOpId = pendingFailure?.operationId;
    if (!targetOpId || checkingRun || sending || retrying) return;
    setCheckingRun(true);
    setStillRunningInfo(null);
    try {
      const res =
        await checkHermesOperationStatusRequest<HermesAssistantAskResponse>(
          targetOpId
        );
      if (res.stillRunning) {
        setStillRunningInfo(copy.stillRunningNotice);
        await refreshOperationsList();
        return;
      }
      if (res.message) {
        appendTurnDeduped(res.message);
        setQuestion('');
        setPendingFailure(null);
        setStillRunningInfo(null);
      }
      await refreshOperationsList();
    } catch (err) {
      applyActionErrorToFailureState(err, targetOpId);
      await refreshOperationsList();
    } finally {
      setCheckingRun(false);
    }
  };

  const handleRetryNewAttempt = async (allowUnknownExplicitRetry = false) => {
    const targetOpId = pendingFailure?.newOperationId || pendingFailure?.operationId;
    if (!targetOpId || retrying || sending || checkingRun) return;
    setRetrying(true);
    setStillRunningInfo(null);
    setActiveOperationId(targetOpId);
    setActiveProgressSteps([copy.workingStatus]);
    try {
      const res =
        await retryHermesOperationRequest<HermesAssistantAskResponse>(
          targetOpId,
          { allowUnknownExplicitRetry }
        );
      if (res.message) {
        appendTurnDeduped(res.message);
        setQuestion('');
        setPendingFailure(null);
      }
      setActiveOperationId(null);
      setActiveProgressSteps([]);
      await refreshOperationsList();
    } catch (err) {
      applyActionErrorToFailureState(err, targetOpId);
      await refreshOperationsList();
    } finally {
      setRetrying(false);
    }
  };

  const replaceProposalInTurns = (updated: AssistantProposal) => {
    setTurns((prev) =>
      prev.map((turn) =>
        Array.isArray(turn.proposals)
          ? {
              ...turn,
              proposals: turn.proposals.map((p) =>
                p.id === updated.id ? updated : p
              ),
            }
          : turn
      )
    );
  };

  const handleConfirmPartialProposal = async (proposal: AssistantProposal) => {
    if (busyProposalId) return;
    setBusyProposalId(proposal.id);
    setProposalErrors((prev) => {
      const next = { ...prev };
      delete next[proposal.id];
      return next;
    });
    try {
      const res = await confirmPartialProposalRequest({
        proposalId: proposal.id,
        recordType: proposal.recordType,
        recordId: proposal.recordId,
      });
      replaceProposalInTurns(res.proposal);
    } catch (err) {
      setProposalErrors((prev) => ({
        ...prev,
        [proposal.id]:
          err instanceof Error
            ? err.message
            : 'Unable to confirm partial suggestion.',
      }));
    } finally {
      setBusyProposalId(null);
    }
  };

  const handleApplyProposal = async (proposal: AssistantProposal) => {
    if (busyProposalId) return;
    setBusyProposalId(proposal.id);
    setProposalErrors((prev) => {
      const next = { ...prev };
      delete next[proposal.id];
      return next;
    });

    try {
      const res = await applyAssistantProposalRequest({
        proposalId: proposal.id,
        recordType: proposal.recordType,
        recordId: proposal.recordId,
        createNewVersion: Boolean(proposal.requiresNewVersion),
      });
      replaceProposalInTurns(res.proposal);
      onProposalApplied?.(res);
    } catch (err) {
      setProposalErrors((prev) => ({
        ...prev,
        [proposal.id]:
          err instanceof Error ? err.message : 'Unable to apply proposal.',
      }));
    } finally {
      setBusyProposalId(null);
    }
  };

  const handleDismissProposal = async (proposal: AssistantProposal) => {
    if (busyProposalId) return;
    setBusyProposalId(proposal.id);
    setProposalErrors((prev) => {
      const next = { ...prev };
      delete next[proposal.id];
      return next;
    });

    try {
      const res = await dismissAssistantProposalRequest({
        proposalId: proposal.id,
        recordType: proposal.recordType,
        recordId: proposal.recordId,
      });
      replaceProposalInTurns(res.proposal);
    } catch (err) {
      setProposalErrors((prev) => ({
        ...prev,
        [proposal.id]:
          err instanceof Error ? err.message : 'Unable to dismiss proposal.',
      }));
    } finally {
      setBusyProposalId(null);
    }
  };

  const formatProposalVal = (val: string | number | null) => {
    if (val === null || val === undefined || String(val).trim() === '') {
      return copy.proposalEmpty;
    }
    return String(val);
  };

  const renderFailureAlert = () => {
    if (!pendingFailure) return null;
    const attStatus = pendingFailure.attemptStatus;
    const isAuthErr = attStatus === 'auth_error';
    const isBusyWait = attStatus === 'busy_wait';
    const isUnknown = attStatus === 'unknown';
    const isCheckOnly =
      pendingFailure.recoveryAction === 'check_existing' && !isUnknown;
    const isConflict = attStatus === 'conflict';

    let headline = pendingFailure.message;
    if (isAuthErr) headline = copy.statusAuthError;
    else if (attStatus === 'cancelled') headline = copy.stoppedStatus;
    else if (attStatus === 'interrupted') headline = copy.interruptedStatus;
    else if (isUnknown) headline = copy.unknownStatus;
    else if (attStatus === 'uncertain_timeout') headline = copy.timeoutStatus;
    else if (attStatus === 'uncertain_connection')
      headline = copy.connectionDroppedStatus;
    else if (attStatus === 'malformed_output')
      headline = copy.malformedOutputNotice;

    return (
      <div
        role="alert"
        data-testid="assistant-request-error"
        data-attempt-status={attStatus ?? 'failed'}
        data-operation-id={pendingFailure.operationId}
        className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-2.5 text-xs text-[#991B1B] space-y-2"
      >
        <div className="flex items-start gap-2">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <div className="space-y-1 min-w-0">
            <div className="font-semibold">{headline}</div>
            {pendingFailure.message && pendingFailure.message !== headline && (
              <div className="text-[11px] text-[#7F1D1D] leading-relaxed">
                {pendingFailure.message}
              </div>
            )}
            {isUnknown && (
              <div className="text-[11px] text-[#7F1D1D] leading-relaxed">
                {copy.unknownNote}
              </div>
            )}
            {isConflict && (
              <div className="text-[11px] text-[#7F1D1D] leading-relaxed">
                {copy.conflictMessage}
              </div>
            )}
            {stillRunningInfo && (
              <div
                data-testid="assistant-still-running-note"
                className="text-[11px] font-medium text-[#0F2942]"
              >
                {stillRunningInfo}
              </div>
            )}
            {pendingFailure.rawOutputNote && (
              <div
                data-testid="assistant-malformed-raw-note"
                className="mt-1.5 rounded border border-[#E2E8F0] bg-white px-2 py-1.5 text-[11px] text-[#334155]"
              >
                <div className="text-[10px] font-semibold uppercase tracking-wide text-[#64748B]">
                  {copy.rawOutputNoteLabel}
                </div>
                <p className="mt-0.5 whitespace-pre-wrap">
                  {pendingFailure.rawOutputNote}
                </p>
              </div>
            )}
            {isBusyWait && countdownSeconds > 0 && (
              <div
                data-testid="assistant-retry-countdown"
                className="flex items-center gap-1.5 font-mono text-[11px] font-semibold tabular-nums text-[#7F1D1D]"
              >
                <Clock className="h-3 w-3 shrink-0" />
                <span>
                  {copy.retryAfterWaitPrefix} {countdownSeconds}s
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Recovery Controls — strictly separated between Check Status and New Attempt; none for 401 */}
        {!isAuthErr && (
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            {(isCheckOnly || isUnknown) && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={checkingRun || sending || retrying}
                onClick={() => void handleCheckStatus()}
                data-testid="assistant-check-status-btn"
                className="h-7 px-2.5 text-[11px] whitespace-nowrap shrink-0 bg-white"
              >
                <span>
                  {checkingRun
                    ? copy.checkingRunStatus
                    : copy.checkStatusButton}
                </span>
              </Button>
            )}

            {isUnknown && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={checkingRun || sending || retrying}
                onClick={() => void handleRetryNewAttempt(true)}
                data-testid="assistant-explicit-new-attempt-btn"
                className="h-7 px-2.5 text-[11px] whitespace-nowrap shrink-0 text-[#0F2942]"
              >
                <span>{copy.startNewAttemptButton}</span>
              </Button>
            )}

            {!isCheckOnly && !isUnknown && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={
                  retrying ||
                  sending ||
                  checkingRun ||
                  (isBusyWait && countdownSeconds > 0)
                }
                onClick={() => void handleRetryNewAttempt(false)}
                data-testid="assistant-try-again-btn"
                className="h-7 px-2.5 text-[11px] whitespace-nowrap shrink-0 bg-white"
              >
                <span>{copy.tryAgainButton}</span>
              </Button>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <aside
      data-testid="side-assistant-panel"
      aria-label={copy.panelTitle}
      className="fixed inset-y-0 end-0 z-50 flex w-full max-w-sm flex-col border-s border-[#E2E8F0] bg-white lg:static lg:z-auto lg:w-88 xl:w-96 shrink-0"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="h-4 w-4 shrink-0 text-[#0D9488]" />
          <div className="min-w-0">
            <h2 className="font-display text-sm font-bold text-[#0F172A] truncate">
              {copy.panelTitle}
            </h2>
            <p className="text-[11px] text-[#64748B] truncate">{screenName}</p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => void onRefreshStatus()}
            disabled={checkingStatus}
            aria-label={copy.refreshStatus}
            data-testid="refresh-hermes-status-btn"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${checkingStatus ? 'animate-spin' : ''}`}
            />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClose}
            aria-label={copy.closeButton}
            data-testid="close-assistant-btn"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Prototype Honesty Banner */}
      <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2 text-[11px] text-[#475569]">
        {copy.prototypeNotice}
      </div>

      {/* US-0.2: Visible Scoped Record Indicator */}
      <div
        data-testid="assistant-scope-badge"
        data-scope-record-type={activeScope.recordType}
        data-scope-record-id={activeScope.recordId}
        data-scope-task-type={activeScope.taskType}
        className="border-b border-[#E2E8F0] bg-[#F0FDFA] px-4 py-2 text-[11px] text-[#0F2942]"
      >
        <div className="flex items-start gap-1.5">
          <Eye className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0D9488]" />
          <div className="min-w-0">
            <span className="font-semibold text-[#0D9488]">
              {copy.lookingAtLabel}:{' '}
            </span>
            <span className="font-medium break-words">{activeScope.label}</span>
          </div>
        </div>
      </div>

      {/* Connection & Capability Status Block */}
      <div
        className="border-b border-[#E2E8F0] px-4 py-3 space-y-2.5 text-xs"
        data-testid="assistant-hermes-status"
        data-hermes-status={status}
      >
        {status === 'reachable' && (
          <div className="flex items-center justify-between gap-2 text-[#0D9488]">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span>
                {hermesStatus?.providerLabel
                  ? hermesStatus.providerLabel
                  : hermesStatus?.runtimeKind === 'stub'
                    ? copy.statusStub
                    : copy.statusReachable}
              </span>
            </span>
          </div>
        )}

        {status === 'missing_config' && (
          <div
            data-testid="assistant-missing-config"
            className="rounded-md border border-[#FDE68A] bg-[#FFFBEB] p-2.5 text-[#92400E] space-y-1"
          >
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{copy.statusMissingConfig}</span>
            </div>
            {hermesStatus?.adminMessage && (
              <p className="text-[11px] leading-relaxed">
                {hermesStatus.adminMessage}
              </p>
            )}
            <p className="text-[11px] text-[#78350F]">{copy.manualFallbackNote}</p>
          </div>
        )}

        {status === 'unreachable' && (
          <div
            data-testid="assistant-unavailable"
            className="rounded-md border border-[#FECACA] bg-[#FEF2F2] p-2.5 text-[#991B1B] space-y-1"
          >
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{copy.statusUnavailable}</span>
            </div>
            <p className="text-[11px] text-[#7F1D1D]">{copy.manualFallbackNote}</p>
          </div>
        )}

        {status === 'auth_error' && (
          <div
            data-testid="assistant-auth-error"
            className="rounded-md border border-[#FECACA] bg-[#FEF2F2] p-2.5 text-[#991B1B] space-y-1"
          >
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{copy.statusAuthError}</span>
            </div>
          </div>
        )}

        {status === 'degraded_missing_capability' && (
          <div
            data-testid="assistant-feature-unavailable"
            className="rounded-md border border-[#FDE68A] bg-[#FFFBEB] p-2.5 text-[#92400E] space-y-1"
          >
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{copy.featureUnavailable}</span>
            </div>
            {hermesStatus?.missingRequiredCapabilities &&
              hermesStatus.missingRequiredCapabilities.length > 0 && (
                <p className="font-mono text-[11px]">
                  {hermesStatus.missingRequiredCapabilities.join(', ')}
                </p>
              )}
          </div>
        )}

        {/* Data Scope & Tool/Scope Control Verification */}
        <div className="space-y-2 border-t border-[#E2E8F0] pt-2.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="hermes-data-scope"
              className="text-[11px] font-medium text-[#64748B]"
            >
              {copy.dataScopeLabel}
            </label>
            <Select
              id="hermes-data-scope"
              value={dataScope}
              onChange={(e) =>
                onChangeDataScope(e.target.value as DataClassificationMode)
              }
              data-testid="data-scope-select"
              className="h-7 text-[11px]"
            >
              <option value="test_data">{copy.dataScopeTest}</option>
              <option value="real_data">{copy.dataScopeReal}</option>
            </Select>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-[#64748B]">{copy.controlsLabel}</span>
            <span
              data-testid="controls-verification-state"
              data-verified={controlsVerified ? 'true' : 'false'}
              className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                controlsVerified ? 'text-[#0D9488]' : 'text-[#B45309]'
              }`}
            >
              {controlsVerified ? (
                <ShieldCheck className="h-3.5 w-3.5" />
              ) : (
                <Lock className="h-3.5 w-3.5" />
              )}
              <span>
                {controlsVerified
                  ? copy.controlsVerified
                  : copy.controlsUnverified}
              </span>
            </span>
          </div>

          {hermesStatus?.reachable && !controlsVerified && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={verifyingControls}
              onClick={() => void onVerifyControls()}
              data-testid="verify-hermes-controls-btn"
              className="w-full text-[11px]"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>
                {verifyingControls
                  ? copy.verifyingControls
                  : copy.verifyControlsButton}
              </span>
            </Button>
          )}

          {realDataBlocked && (
            <div
              role="alert"
              data-testid="assistant-real-data-blocked"
              className="rounded-md border border-[#FECACA] bg-[#FEF2F2] p-2 text-[11px] text-[#991B1B]"
            >
              {copy.realDataBlockedAlert}
            </div>
          )}
        </div>
      </div>

      {/* Scoped Per-Record Conversation Transcript & Proposals */}
      <div
        className="flex-1 overflow-y-auto p-4 space-y-3"
        data-testid="assistant-transcript"
      >
        {loadingHistory ? (
          <div className="text-[11px] text-[#64748B]">{copy.loadingHistory}</div>
        ) : turns.length === 0 ? (
          <div className="text-[11px] text-[#64748B] leading-relaxed">
            {copy.emptyHistoryHint}
          </div>
        ) : (
          turns.map((turn) => (
            <div
              key={turn.id}
              data-testid={`assistant-turn-${turn.recordId}`}
              className="space-y-2 text-xs"
            >
              <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[#0F172A]">
                {turn.question}
              </div>

              <div className="rounded-md border border-[#99F6E4] bg-[#F0FDFA] px-3 py-2.5 text-[#0F172A] space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wide text-[#0D9488]">
                  <span>{copy.aiSuggestionLabel}</span>
                  {turn.isPartial && (
                    <span
                      data-testid={`partial-answer-label-${turn.id}`}
                      className="text-[#B45309]"
                    >
                      {copy.partialAnswerBadge}
                    </span>
                  )}
                </div>

                {turn.malformedStructuredOutput && (
                  <div
                    role="alert"
                    data-testid={`malformed-output-banner-${turn.id}`}
                    className="rounded border border-[#FDE68A] bg-[#FFFBEB] px-2 py-1 text-[11px] font-medium text-[#92400E]"
                  >
                    {turn.malformedNotice || copy.malformedOutputNotice}
                  </div>
                )}

                {turn.isPartial && turn.partialNotice && (
                  <div className="text-[11px] font-medium text-[#92400E]">
                    {turn.partialNotice}
                  </div>
                )}

                <p className="whitespace-pre-wrap leading-relaxed">{turn.reply}</p>
              </div>

              {/* US-0.3 & US-0.4 Proposal Cards */}
              {Array.isArray(turn.proposals) &&
                turn.proposals.map((prop) => {
                  const isBusy = busyProposalId === prop.id;
                  const propErr = proposalErrors[prop.id];
                  const needsPartialConfirm =
                    Boolean(prop.blockedByPartial) && !prop.partialConfirmed;

                  if (prop.status === 'rejected') {
                    return (
                      <div
                        key={prop.id}
                        data-testid={`proposal-rejected-${prop.id}`}
                        className="rounded-md border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-[11px] text-[#92400E] space-y-1"
                      >
                        <div className="font-semibold">
                          {copy.proposalIgnoredBadge}
                        </div>
                        <p>{prop.rejectionReason}</p>
                      </div>
                    );
                  }

                  if (prop.status === 'dismissed') {
                    return (
                      <div
                        key={prop.id}
                        data-testid={`proposal-dismissed-${prop.id}`}
                        className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-[11px] text-[#64748B]"
                      >
                        {copy.proposalDismissedBadge} · {prop.fieldLabel}
                      </div>
                    );
                  }

                  if (prop.status === 'applied') {
                    return (
                      <div
                        key={prop.id}
                        data-testid={`proposal-applied-${prop.id}`}
                        className="rounded-md border border-[#99F6E4] bg-[#F0FDFA] px-3 py-2 text-[11px] text-[#0D9488] space-y-0.5"
                      >
                        <div className="font-semibold flex items-center gap-1">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>
                            {copy.proposalAppliedBadge}: {prop.fieldLabel}
                          </span>
                        </div>
                        <div className="text-[#0F2942] font-mono">
                          {formatProposalVal(prop.currentValue)} →{' '}
                          {formatProposalVal(prop.proposedValue)}
                        </div>
                      </div>
                    );
                  }

                  // Pending proposal: Before/After Card with partial-answer guard, Apply & Dismiss
                  return (
                    <div
                      key={prop.id}
                      data-testid={`proposal-card-${prop.id}`}
                      data-proposal-status="pending"
                      data-blocked-by-partial={needsPartialConfirm ? 'true' : 'false'}
                      className="rounded-md border border-[#CBD5E1] bg-white p-3 space-y-2 text-xs shadow-xs"
                    >
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-[#0F2942]">
                        {copy.proposalTitle} · {prop.fieldLabel}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 rounded bg-[#F8FAFC] px-2.5 py-1.5 text-[11px]">
                        <span className="text-[#64748B]">
                          {copy.proposalBefore}:{' '}
                          <span className="font-mono text-[#0F172A]">
                            {formatProposalVal(prop.currentValue)}
                          </span>
                        </span>
                        <ArrowRight className="h-3 w-3 text-[#64748B] rtl:rotate-180" />
                        <span className="text-[#0D9488] font-semibold">
                          {copy.proposalAfter}:{' '}
                          <span className="font-mono">
                            {formatProposalVal(prop.proposedValue)}
                          </span>
                        </span>
                      </div>

                      <p className="text-[11px] text-[#475569] leading-relaxed">
                        {prop.reason}
                      </p>

                      {needsPartialConfirm && (
                        <div
                          data-testid={`proposal-partial-guard-${prop.id}`}
                          className="rounded border border-[#FDE68A] bg-[#FFFBEB] px-2.5 py-1.5 text-[11px] text-[#92400E] space-y-1.5"
                        >
                          <div>{copy.partialBlockedNote}</div>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={Boolean(busyProposalId)}
                            onClick={() => void handleConfirmPartialProposal(prop)}
                            data-testid="proposal-confirm-partial-btn"
                            className="h-7 px-2.5 text-[11px] whitespace-nowrap shrink-0 bg-white"
                          >
                            <span>{copy.confirmPartialButton}</span>
                          </Button>
                        </div>
                      )}

                      {propErr && (
                        <div
                          role="alert"
                          data-testid={`proposal-error-${prop.id}`}
                          className="rounded border border-[#FECACA] bg-[#FEF2F2] px-2 py-1.5 text-[11px] text-[#991B1B]"
                        >
                          {propErr}
                        </div>
                      )}

                      <div className="flex items-center gap-2 pt-1">
                        {!needsPartialConfirm && (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={Boolean(busyProposalId)}
                            onClick={() => void handleApplyProposal(prop)}
                            data-testid="proposal-apply-btn"
                            className="h-7 px-3 text-[11px] whitespace-nowrap shrink-0"
                          >
                            {isBusy
                              ? copy.proposalApplying
                              : prop.requiresNewVersion
                                ? copy.createNewVersionWithChange
                                : copy.proposalApply}
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={Boolean(busyProposalId)}
                          onClick={() => void handleDismissProposal(prop)}
                          data-testid="proposal-dismiss-btn"
                          className="h-7 px-2.5 text-[11px] whitespace-nowrap shrink-0"
                        >
                          {copy.proposalDismiss}
                        </Button>
                      </div>
                    </div>
                  );
                })}
            </div>
          ))
        )}

        {/* Active Request Progress Indicator & Stop Control */}
        {(sending || retrying) && (
          <div
            role="status"
            data-testid="assistant-working-progress"
            className="rounded-md border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2.5 text-xs text-[#0F172A] space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-[#0F2942]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0D9488] shrink-0" />
                <span>{copy.workingStatus}</span>
              </div>
              {activeOperationId && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={stopping}
                  onClick={() => void handleStopActiveOperation()}
                  data-testid="assistant-stop-btn"
                  className="h-7 px-2.5 text-[11px] whitespace-nowrap shrink-0 bg-white"
                >
                  <Square className="h-3 w-3 text-[#B91C1C]" />
                  <span>{stopping ? copy.stoppingLabel : copy.stopButton}</span>
                </Button>
              )}
            </div>
            {activeProgressSteps.length > 0 && (
              <ul
                data-testid="assistant-progress-steps"
                className="space-y-0.5 text-[11px] text-[#475569] ps-5 list-disc"
              >
                {activeProgressSteps.slice(-4).map((step, idx) => (
                  <li key={`${idx}-${step}`}>{step}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        {renderFailureAlert()}
      </div>

      {/* Operation History Drawer Section */}
      {operationsHistory.length > 0 && (
        <div
          data-testid="assistant-operations-history"
          className="border-t border-[#E2E8F0] bg-[#F8FAFC]"
        >
          <button
            type="button"
            onClick={() => setHistoryExpanded((prev) => !prev)}
            data-testid="toggle-operations-history-btn"
            className="flex w-full items-center justify-between px-4 py-2 text-[11px] font-semibold text-[#475569] hover:text-[#0F172A]"
          >
            <span className="inline-flex items-center gap-1.5">
              <History className="h-3.5 w-3.5 text-[#0F2942]" />
              <span>
                {copy.operationHistoryTitle} ({operationsHistory.length})
              </span>
            </span>
            {historyExpanded ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronUp className="h-3.5 w-3.5" />
            )}
          </button>

          {historyExpanded && (
            <div className="max-h-44 overflow-y-auto border-t border-[#E2E8F0] divide-y divide-[#E2E8F0] px-4 py-1 text-[11px]">
              {operationsHistory.slice(0, 8).map((op) => (
                <div
                  key={op.operationId}
                  data-testid={`operation-history-item-${op.operationId}`}
                  className="py-2 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 text-[#0F172A]">
                    <span className="font-semibold truncate">{op.actionLabel}</span>
                    <span className="font-mono text-[10px] tabular-nums text-[#64748B] shrink-0">
                      {op.operationId}
                    </span>
                  </div>
                  <div className="space-y-0.5 text-[10px] text-[#475569]">
                    {op.attempts.map((att, idx) => (
                      <div
                        key={att.attemptId}
                        className="flex flex-wrap items-center gap-1.5 font-mono tabular-nums"
                      >
                        <span>#{idx + 1}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-[#0F2942]">
                          {att.status}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate max-w-[130px]">
                          {att.idempotencyKey}
                        </span>
                        {att.duplicateInHistoryOnly ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-sans text-[#B45309]">
                              {copy.duplicateResultBadge}
                            </span>
                          </>
                        ) : att.savedResultApplied ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-sans text-[#0D9488]">
                              {copy.savedResultBadge}
                            </span>
                          </>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Input Bar */}
      <form
        onSubmit={(e) => void handleSend(e)}
        className="border-t border-[#E2E8F0] p-3 flex items-center gap-2"
      >
        <Input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={copy.askPlaceholder}
          disabled={!canSendQuestion || sending}
          data-testid="assistant-question-input"
          className="h-9 text-xs"
        />
        <Button
          type="submit"
          variant="secondary"
          size="sm"
          disabled={!canSendQuestion || sending || !question.trim()}
          data-testid="assistant-send-btn"
          className="whitespace-nowrap shrink-0"
        >
          <Send className="h-3.5 w-3.5" />
          <span>{sending ? copy.sendingLabel : copy.sendButton}</span>
        </Button>
      </form>
    </aside>
  );
}
