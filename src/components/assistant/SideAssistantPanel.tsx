import * as React from 'react';
import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  History,
  Loader2,
  Lock,
  RefreshCw,
  Send,
  ShieldCheck,
  SlidersHorizontal,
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
import { Drawer } from '../ui/drawer';
import { Input } from '../ui/input';
import { Select } from '../ui/select';
import { StatusBadge } from '../ui/status-badge';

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
  pendingAssistantAction?: { prompt: string; nonce: number } | null;
  onChangeDataScope: (mode: DataClassificationMode) => void;
  onRefreshStatus: () => Promise<void>;
  onVerifyControls: () => Promise<void>;
  onProposalApplied?: (payload: ProposalAppliedCallbackPayload) => void;
  onApplyEditedProposal?: (
    proposal: AssistantProposal,
    editedValue: string
  ) => Promise<void>;
  onAcceptReplySuggestion?: (
    scope: ScopedRecordRef,
    finalText: string
  ) => Promise<void> | void;
  onOpenSystemSettings?: () => void;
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
  pendingAssistantAction = null,
  onChangeDataScope,
  onRefreshStatus,
  onVerifyControls,
  onProposalApplied,
  onApplyEditedProposal,
  onAcceptReplySuggestion,
  onOpenSystemSettings,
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
  const [controlsOpen, setControlsOpen] = useState(false);

  const [busyProposalId, setBusyProposalId] = useState<string | null>(null);
  const [proposalErrors, setProposalErrors] = useState<Record<string, string>>({});
  const [editingProposalId, setEditingProposalId] = useState<string | null>(null);
  const [editingProposalValue, setEditingProposalValue] = useState('');
  const [replySuggestionState, setReplySuggestionState] = useState<
    Record<
      string,
      {
        status: 'pending' | 'approved' | 'edited_approved' | 'rejected';
        text?: string;
        editing?: boolean;
      }
    >
  >({});

  const stoppedOperationIdsRef = useRef<Set<string>>(new Set());
  const lastActionNonceRef = useRef<number>(0);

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

  const status = hermesStatus?.status ?? 'unreachable';
  const controlsVerified = Boolean(hermesStatus?.controlsVerification?.verified);
  const runCapable = Boolean(
    hermesStatus?.capabilities?.runSubmission &&
      hermesStatus?.capabilities?.runEvents
  );
  const realDataBlocked = dataScope === 'real_data' && !controlsVerified;

  const canSendQuestion =
    status === 'reachable' && runCapable && !realDataBlocked;

  const runPrompt = async (rawPrompt: string) => {
    const trimmed = rawPrompt.trim();
    if (!trimmed || !canSendQuestion || sending || checkingRun || retrying) {
      if (trimmed && !canSendQuestion) {
        setQuestion(trimmed);
      }
      return;
    }

    setSending(true);
    setPendingFailure(null);
    setStillRunningInfo(null);
    setActiveProgressSteps([copy.workingStatus]);

    let preAllocatedOpId = '';
    try {
      const initRes = await initHermesOperationRequest({
        kind: 'assistant_ask',
        actionLabel: trimmed.slice(0, 48),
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
      applyActionErrorToFailureState(err, preAllocatedOpId);
      await refreshOperationsList();
    } finally {
      setSending(false);
      setStopping(false);
    }
  };

  useEffect(() => {
    if (!open || !pendingAssistantAction) return;
    if (pendingAssistantAction.nonce === lastActionNonceRef.current) return;
    lastActionNonceRef.current = pendingAssistantAction.nonce;
    void runPrompt(pendingAssistantAction.prompt);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, pendingAssistantAction?.nonce]);

  if (!open) return null;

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
    await runPrompt(question);
  };

  const quickActions = [
    {
      id: 'draft_reply',
      label: copy.actionDraftReply,
      prompt: `Draft reply for ${activeScope.label}. Propose draft text and reason only — do not send.`,
    },
    {
      id: 'review_quote',
      label: copy.actionReviewQuote,
      prompt: `Review quotation completeness, Incoterm coverage, and missing details for ${activeScope.label}.`,
    },
    {
      id: 'summarize_buyer',
      label: copy.actionSummarizeBuyer,
      prompt: `Summarize buyer profile, evidence status, and open flags for ${activeScope.label}. Keep unverified items marked unverified.`,
    },
    {
      id: 'what_is_missing',
      label: copy.actionWhatIsMissing,
      prompt: `What is missing or unverified in ${activeScope.label} before a human decision can be made?`,
    },
  ];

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

  const handleSaveEditedProposal = async (proposal: AssistantProposal) => {
    if (busyProposalId) return;
    const editedTrimmed = editingProposalValue.trim();
    if (!editedTrimmed) return;
    if (editedTrimmed === String(proposal.proposedValue ?? '')) {
      setEditingProposalId(null);
      await handleApplyProposal(proposal);
      return;
    }
    setBusyProposalId(proposal.id);
    setProposalErrors((prev) => {
      const next = { ...prev };
      delete next[proposal.id];
      return next;
    });
    try {
      if (onApplyEditedProposal) {
        await onApplyEditedProposal(proposal, editedTrimmed);
        const dismissed = await dismissAssistantProposalRequest({
          proposalId: proposal.id,
          recordType: proposal.recordType,
          recordId: proposal.recordId,
        });
        replaceProposalInTurns({
          ...dismissed.proposal,
          status: 'applied',
          proposedValue: editedTrimmed,
        });
        setEditingProposalId(null);
      } else {
        setQuestion(`Apply edited value "${editedTrimmed}" for ${proposal.fieldLabel}`);
        setEditingProposalId(null);
      }
    } catch (err) {
      setProposalErrors((prev) => ({
        ...prev,
        [proposal.id]:
          err instanceof Error ? err.message : 'Unable to save edited suggestion.',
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
        className="rounded-[var(--radius-base)] border border-[var(--status-critical-border)] bg-[var(--status-critical-bg)] px-3 py-2.5 text-[12px] text-[var(--status-critical-fg)] space-y-2"
      >
        <div className="flex items-start gap-2">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <div className="space-y-1 min-w-0">
            <div className="font-semibold">{headline}</div>
            {pendingFailure.message && pendingFailure.message !== headline && (
              <div className="text-[12px] leading-relaxed opacity-90">
                {pendingFailure.message}
              </div>
            )}
            {isUnknown && (
              <div className="text-[12px] leading-relaxed opacity-90">
                {copy.unknownNote}
              </div>
            )}
            {isConflict && (
              <div className="text-[12px] leading-relaxed opacity-90">
                {copy.conflictMessage}
              </div>
            )}
            {stillRunningInfo && (
              <div
                data-testid="assistant-still-running-note"
                className="text-[12px] font-medium text-[var(--primary)]"
              >
                {stillRunningInfo}
              </div>
            )}
            {pendingFailure.rawOutputNote && (
              <div
                data-testid="assistant-malformed-raw-note"
                className="mt-1.5 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 text-[12px] text-[var(--text-secondary)]"
              >
                <div className="text-[12px] font-semibold text-[var(--text-muted)]">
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
                className="flex items-center gap-1.5 font-mono text-[12px] font-semibold tabular-nums"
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
                variant="secondary"
                size="sm"
                disabled={checkingRun || sending || retrying}
                onClick={() => void handleCheckStatus()}
                data-testid="assistant-check-status-btn"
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
              >
                <span>{copy.startNewAttemptButton}</span>
              </Button>
            )}

            {!isCheckOnly && !isUnknown && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={
                  retrying ||
                  sending ||
                  checkingRun ||
                  (isBusyWait && countdownSeconds > 0)
                }
                onClick={() => void handleRetryNewAttempt(false)}
                data-testid="assistant-try-again-btn"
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
    <Drawer
      open={open}
      onClose={onClose}
      dockedOnDesktop
      dataTestId="side-assistant-panel"
      ariaLabel={copy.panelTitle}
      title={
        <span className="inline-flex items-center gap-1.5">
          <Sparkles className="h-4 w-4 shrink-0 text-[var(--primary)]" aria-hidden="true" />
          <span className="truncate">{copy.panelTitle}</span>
        </span>
      }
      subtitle={
        <span
          data-testid="assistant-scope-badge"
          data-scope-record-type={activeScope.recordType}
          data-scope-record-id={activeScope.recordId}
          data-scope-task-type={activeScope.taskType}
        >
          {activeScope.label}
        </span>
      }
      headerActions={
        <Button
          type="button"
          variant={controlsOpen ? 'secondary' : 'ghost'}
          size="icon"
          onClick={() => setControlsOpen((v) => !v)}
          aria-label={copy.controlsLabel}
          data-testid="toggle-assistant-controls-btn"
        >
          <SlidersHorizontal className="h-4 w-4" />
        </Button>
      }
      footer={
        <form
          onSubmit={(e) => void handleSend(e)}
          className="flex items-center gap-2"
        >
          <Input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={copy.askPlaceholder}
            disabled={!canSendQuestion || sending}
            data-testid="assistant-question-input"
            className="h-9 text-[12px]"
          />
          <Button
            type="submit"
            variant="primary"
            size="sm"
            disabled={!canSendQuestion || sending || !question.trim()}
            data-testid="assistant-send-btn"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{sending ? copy.sendingLabel : copy.sendButton}</span>
          </Button>
        </form>
      }
    >
      {/* On-Demand Controls & Connection Diagnostics (auto-expanded only if blocked/error) */}
      {(controlsOpen || status !== 'reachable' || realDataBlocked) && (
        <div
          className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-4 py-3 space-y-2.5 text-[12px]"
          data-testid="assistant-hermes-status"
          data-hermes-status={status}
        >
          {status === 'reachable' && (
            <div className="flex items-center justify-between gap-2 text-[var(--status-verified-fg)]">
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
              <button
                type="button"
                onClick={() => void onRefreshStatus()}
                disabled={checkingStatus}
                aria-label={copy.refreshStatus}
                data-testid="refresh-hermes-status-btn"
                className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <RefreshCw
                  className={`h-3 w-3 ${checkingStatus ? 'animate-spin' : ''}`}
                />
                <span>{locale === 'ar' ? 'تحديث' : 'Refresh'}</span>
              </button>
            </div>
          )}

          {status === 'missing_config' && (
            <div
              data-testid="assistant-missing-config"
              className="rounded-[var(--radius-base)] border border-[var(--status-review-border)] bg-[var(--status-review-bg)] p-2.5 text-[var(--status-review-fg)] space-y-1.5"
            >
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{copy.statusMissingConfig}</span>
              </div>
              {hermesStatus?.adminMessage && (
                <p className="text-[12px] leading-relaxed">
                  {hermesStatus.adminMessage}
                </p>
              )}
              <p className="text-[12px] opacity-90">{copy.manualFallbackNote}</p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void onRefreshStatus()}
                  disabled={checkingStatus}
                >
                  <RefreshCw className={`h-3 w-3 ${checkingStatus ? 'animate-spin' : ''}`} />
                  <span>{checkingStatus ? copy.checkingStatus : copy.refreshStatus}</span>
                </Button>
                {onOpenSystemSettings && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={onOpenSystemSettings}
                  >
                    <SlidersHorizontal className="h-3 w-3" />
                    <span>{copy.openSystemSettings}</span>
                  </Button>
                )}
              </div>
            </div>
          )}

          {status === 'unreachable' && (
            <div
              data-testid="assistant-unavailable"
              className="rounded-[var(--radius-base)] border border-[var(--status-critical-border)] bg-[var(--status-critical-bg)] p-2.5 text-[var(--status-critical-fg)] space-y-1.5"
            >
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{copy.statusUnavailable}</span>
              </div>
              {(hermesStatus?.providerLabel || hermesStatus?.adminMessage) && (
                <p className="text-[12px] leading-relaxed">
                  {hermesStatus?.providerLabel ? `${hermesStatus.providerLabel}: ` : ''}
                  {hermesStatus?.adminMessage || ''}
                </p>
              )}
              <p className="text-[12px] opacity-90">{copy.manualFallbackNote}</p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void onRefreshStatus()}
                  disabled={checkingStatus}
                >
                  <RefreshCw className={`h-3 w-3 ${checkingStatus ? 'animate-spin' : ''}`} />
                  <span>{checkingStatus ? copy.checkingStatus : copy.refreshStatus}</span>
                </Button>
                {onOpenSystemSettings && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={onOpenSystemSettings}
                  >
                    <SlidersHorizontal className="h-3 w-3" />
                    <span>{copy.openSystemSettings}</span>
                  </Button>
                )}
              </div>
            </div>
          )}

          {status === 'auth_error' && (
            <div
              data-testid="assistant-auth-error"
              className="rounded-[var(--radius-base)] border border-[var(--status-critical-border)] bg-[var(--status-critical-bg)] p-2.5 text-[var(--status-critical-fg)] space-y-1.5"
            >
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{copy.statusAuthError}</span>
              </div>
              {hermesStatus?.adminMessage && (
                <p className="text-[12px] leading-relaxed">
                  {hermesStatus.adminMessage}
                </p>
              )}
              {onOpenSystemSettings && (
                <div className="pt-1">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={onOpenSystemSettings}
                  >
                    <SlidersHorizontal className="h-3 w-3" />
                    <span>{copy.openSystemSettings}</span>
                  </Button>
                </div>
              )}
            </div>
          )}

          {status === 'degraded_missing_capability' && (
            <div
              data-testid="assistant-feature-unavailable"
              className="rounded-[var(--radius-base)] border border-[var(--status-review-border)] bg-[var(--status-review-bg)] p-2.5 text-[var(--status-review-fg)] space-y-1"
            >
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{copy.featureUnavailable}</span>
              </div>
              {hermesStatus?.missingRequiredCapabilities &&
                hermesStatus.missingRequiredCapabilities.length > 0 && (
                  <p className="font-mono text-[12px]">
                    {hermesStatus.missingRequiredCapabilities.join(', ')}
                  </p>
                )}
            </div>
          )}

          {controlsOpen && (
            <div className="space-y-2 border-t border-[var(--border-subtle)] pt-2.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="hermes-data-scope"
                  className="type-caption"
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
                  className="h-8 text-[12px]"
                >
                  <option value="test_data">{copy.dataScopeTest}</option>
                  <option value="real_data">{copy.dataScopeReal}</option>
                </Select>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="type-caption">{copy.controlsLabel}</span>
                <span
                  data-testid="controls-verification-state"
                  data-verified={controlsVerified ? 'true' : 'false'}
                  className={`inline-flex items-center gap-1 text-[12px] font-semibold ${
                    controlsVerified
                      ? 'text-[var(--status-verified-fg)]'
                      : 'text-[var(--status-review-fg)]'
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
                  variant="secondary"
                  size="sm"
                  disabled={verifyingControls}
                  onClick={() => void onVerifyControls()}
                  data-testid="verify-hermes-controls-btn"
                  className="w-full"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>
                    {verifyingControls
                      ? copy.verifyingControls
                      : copy.verifyControlsButton}
                  </span>
                </Button>
              )}
            </div>
          )}

          {realDataBlocked && (
            <div
              role="alert"
              data-testid="assistant-real-data-blocked"
              className="rounded-[var(--radius-base)] border border-[var(--status-critical-border)] bg-[var(--status-critical-bg)] p-2 text-[12px] text-[var(--status-critical-fg)]"
            >
              {copy.realDataBlockedAlert}
            </div>
          )}
        </div>
      )}

      {/* One-Click Contextual Workflow Actions */}
      <div
        data-testid="assistant-quick-actions"
        className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-4 py-3 space-y-2 shrink-0"
      >
        <div className="type-caption font-semibold text-[var(--text-muted)]">
          {copy.quickActionsLabel}
        </div>
        <div className="grid grid-cols-2 gap-2">
          {quickActions.map((act) => (
            <Button
              key={act.id}
              type="button"
              variant="secondary"
              size="sm"
              disabled={!canSendQuestion || sending || checkingRun || retrying}
              data-testid={`assistant-quick-${act.id}`}
              onClick={() => void runPrompt(act.prompt)}
              className="justify-start truncate"
            >
              <span className="truncate">{act.label}</span>
            </Button>
          ))}
        </div>
      </div>

      {/* Scoped Per-Record Conversation Transcript & Proposals */}
      <div
        className="flex-1 overflow-y-auto p-4 space-y-4"
        data-testid="assistant-transcript"
      >
        {loadingHistory ? (
          <div className="type-caption">{copy.loadingHistory}</div>
        ) : turns.length === 0 ? (
          <div className="type-caption leading-relaxed">
            {copy.emptyHistoryHint}
          </div>
        ) : (
          turns.map((turn) => {
            const hasProposals = Array.isArray(turn.proposals) && turn.proposals.length > 0;
            const replyCard = replySuggestionState[turn.id] ?? { status: 'pending' };
            const currentReplyText = replyCard.text ?? turn.reply;

            return (
              <div
                key={turn.id}
                data-testid={`assistant-turn-${turn.recordId}`}
                className="space-y-2 text-[13px]"
              >
                <div className="rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 py-2 text-[var(--text-primary)]">
                  {turn.question}
                </div>

                {/* Quiet AI Suggestion Card with light tint and explicit Suggestion badge */}
                <div
                  data-testid={`reply-suggestion-card-${turn.id}`}
                  className="rounded-[var(--radius-base)] border border-[var(--primary-tint-border)] bg-[var(--primary-tint)] p-3 text-[var(--text-primary)] space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <StatusBadge
                      status="suggestion"
                      label={hasProposals ? copy.aiSuggestionLabel : copy.suggestionDraftHeader}
                    />
                    {turn.isPartial && (
                      <StatusBadge
                        status="review"
                        label={copy.partialAnswerBadge}
                      />
                    )}
                  </div>

                  {!hasProposals && (
                    <div className="type-caption text-[var(--text-secondary)]">
                      <span className="font-semibold text-[var(--text-primary)]">
                        {copy.suggestionReasonPrefix}
                      </span>{' '}
                      {activeScope.label}
                    </div>
                  )}

                  {turn.malformedStructuredOutput && (
                    <div
                      role="alert"
                      data-testid={`malformed-output-banner-${turn.id}`}
                      className="rounded-[var(--radius-base)] border border-[var(--status-review-border)] bg-[var(--status-review-bg)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--status-review-fg)]"
                    >
                      {turn.malformedNotice || copy.malformedOutputNotice}
                    </div>
                  )}

                  {turn.isPartial && turn.partialNotice && (
                    <div className="text-[12px] font-medium text-[var(--status-review-fg)]">
                      {turn.partialNotice}
                    </div>
                  )}

                  {replyCard.editing ? (
                    <div className="space-y-2">
                      <textarea
                        rows={4}
                        value={currentReplyText}
                        onChange={(e) =>
                          setReplySuggestionState((prev) => ({
                            ...prev,
                            [turn.id]: {
                              ...replyCard,
                              text: e.target.value,
                              editing: true,
                            },
                          }))
                        }
                        className="w-full rounded-[var(--radius-base)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-[13px] text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          onClick={() => {
                            void onAcceptReplySuggestion?.(activeScope, currentReplyText);
                            setReplySuggestionState((prev) => ({
                              ...prev,
                              [turn.id]: {
                                status: 'edited_approved',
                                text: currentReplyText,
                                editing: false,
                              },
                            }));
                          }}
                        >
                          {copy.suggestionSaveEdit}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            setReplySuggestionState((prev) => ({
                              ...prev,
                              [turn.id]: {
                                ...replyCard,
                                editing: false,
                              },
                            }))
                          }
                        >
                          {t.common.cancel}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <p className="whitespace-pre-wrap leading-relaxed text-[13px]">
                      {currentReplyText}
                    </p>
                  )}

                  {!hasProposals && !replyCard.editing && (
                    <div className="flex flex-wrap items-center gap-2 border-t border-[var(--primary-tint-border)] pt-2.5">
                      {replyCard.status === 'pending' ? (
                        <>
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            data-testid={`reply-approve-btn-${turn.id}`}
                            onClick={() => {
                              void onAcceptReplySuggestion?.(activeScope, currentReplyText);
                              setReplySuggestionState((prev) => ({
                                ...prev,
                                [turn.id]: {
                                  status: 'approved',
                                  text: currentReplyText,
                                },
                              }));
                            }}
                          >
                            {copy.suggestionApprove}
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            data-testid={`reply-edit-btn-${turn.id}`}
                            onClick={() =>
                              setReplySuggestionState((prev) => ({
                                ...prev,
                                [turn.id]: {
                                  status: 'pending',
                                  text: currentReplyText,
                                  editing: true,
                                },
                              }))
                            }
                          >
                            {copy.suggestionEdit}
                          </Button>
                          <Button
                            type="button"
                            variant="danger"
                            size="sm"
                            data-testid={`reply-reject-btn-${turn.id}`}
                            onClick={() =>
                              setReplySuggestionState((prev) => ({
                                ...prev,
                                [turn.id]: { status: 'rejected' },
                              }))
                            }
                          >
                            {copy.suggestionReject}
                          </Button>
                        </>
                      ) : (
                        <StatusBadge
                          status={replyCard.status === 'rejected' ? 'unknown' : 'verified'}
                          label={
                            replyCard.status === 'approved'
                              ? copy.suggestionApprovedBadge
                              : replyCard.status === 'edited_approved'
                                ? copy.suggestionEditedApproved
                                : copy.suggestionRejectedBadge
                          }
                        />
                      )}
                    </div>
                  )}
                </div>

                {/* Proposal Cards */}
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
                          className="rounded-[var(--radius-base)] border border-[var(--status-review-border)] bg-[var(--status-review-bg)] px-3 py-2 text-[12px] text-[var(--status-review-fg)] space-y-1"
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
                          className="rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 py-2 type-caption"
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
                          className="rounded-[var(--radius-base)] border border-[var(--status-verified-border)] bg-[var(--status-verified-bg)] px-3 py-2 text-[12px] text-[var(--status-verified-fg)] space-y-1"
                        >
                          <div className="font-semibold flex items-center gap-1.5">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>
                              {copy.proposalAppliedBadge}: {prop.fieldLabel}
                            </span>
                          </div>
                          <div className="font-mono text-[var(--text-primary)] tabular-nums">
                            {formatProposalVal(prop.currentValue)} →{' '}
                            {formatProposalVal(prop.proposedValue)}
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={prop.id}
                        data-testid={`proposal-card-${prop.id}`}
                        data-proposal-status="pending"
                        data-blocked-by-partial={needsPartialConfirm ? 'true' : 'false'}
                        className="rounded-[var(--radius-base)] border border-[var(--primary-tint-border)] bg-[var(--primary-tint)] p-3 space-y-2.5 text-[12px]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[var(--text-primary)] truncate">
                            {prop.fieldLabel}
                          </span>
                          <StatusBadge status="suggestion" label={copy.aiSuggestionLabel} />
                        </div>

                        <div className="flex flex-wrap items-center gap-2 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 text-[12px]">
                          <span className="text-[var(--text-muted)]">
                            {copy.proposalBefore}:{' '}
                            <span className="font-mono text-[var(--text-primary)] tabular-nums">
                              {formatProposalVal(prop.currentValue)}
                            </span>
                          </span>
                          <ArrowRight className="h-3 w-3 text-[var(--text-muted)] rtl:rotate-180" />
                          <span className="text-[var(--primary)] font-semibold">
                            {copy.proposalAfter}:{' '}
                            <span className="font-mono tabular-nums">
                              {formatProposalVal(prop.proposedValue)}
                            </span>
                          </span>
                        </div>

                        <div className="text-[12px] text-[var(--text-secondary)] leading-relaxed">
                          <span className="font-semibold text-[var(--text-primary)]">
                            {copy.suggestionReasonPrefix}
                          </span>{' '}
                          {prop.reason}
                        </div>

                        {editingProposalId === prop.id && (
                          <div className="space-y-2 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
                            <Input
                              value={editingProposalValue}
                              onChange={(e) => setEditingProposalValue(e.target.value)}
                              data-testid="proposal-edit-input"
                              className="h-8 text-[12px]"
                            />
                            <div className="flex items-center gap-2">
                              <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                disabled={Boolean(busyProposalId) || !editingProposalValue.trim()}
                                onClick={() => void handleSaveEditedProposal(prop)}
                                data-testid="proposal-save-edit-btn"
                              >
                                {copy.suggestionSaveEdit}
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                disabled={Boolean(busyProposalId)}
                                onClick={() => setEditingProposalId(null)}
                              >
                                {t.common.cancel}
                              </Button>
                            </div>
                          </div>
                        )}

                        {needsPartialConfirm && (
                          <div
                            data-testid={`proposal-partial-guard-${prop.id}`}
                            className="rounded-[var(--radius-base)] border border-[var(--status-review-border)] bg-[var(--status-review-bg)] px-2.5 py-2 text-[12px] text-[var(--status-review-fg)] space-y-2"
                          >
                            <div>{copy.partialBlockedNote}</div>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              disabled={Boolean(busyProposalId)}
                              onClick={() => void handleConfirmPartialProposal(prop)}
                              data-testid="proposal-confirm-partial-btn"
                            >
                              <span>{copy.confirmPartialButton}</span>
                            </Button>
                          </div>
                        )}

                        {propErr && (
                          <div
                            role="alert"
                            data-testid={`proposal-error-${prop.id}`}
                            className="rounded-[var(--radius-base)] border border-[var(--status-critical-border)] bg-[var(--status-critical-bg)] px-2.5 py-2 text-[12px] text-[var(--status-critical-fg)]"
                          >
                            {propErr}
                          </div>
                        )}

                        {editingProposalId !== prop.id && (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            {!needsPartialConfirm && (
                              <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                disabled={Boolean(busyProposalId)}
                                onClick={() => void handleApplyProposal(prop)}
                                data-testid="proposal-apply-btn"
                              >
                                {isBusy
                                  ? copy.proposalApplying
                                  : prop.requiresNewVersion
                                    ? copy.createNewVersionWithChange
                                    : copy.proposalApply}
                              </Button>
                            )}
                            {prop.recordType === 'buyer_inquiry' && onApplyEditedProposal && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                disabled={Boolean(busyProposalId)}
                                onClick={() => {
                                  setEditingProposalId(prop.id);
                                  setEditingProposalValue(String(prop.proposedValue ?? ''));
                                }}
                                data-testid="proposal-edit-btn"
                              >
                                {copy.suggestionEdit}
                              </Button>
                            )}
                            <Button
                              type="button"
                              variant="danger"
                              size="sm"
                              disabled={Boolean(busyProposalId)}
                              onClick={() => void handleDismissProposal(prop)}
                              data-testid="proposal-dismiss-btn"
                            >
                              {copy.proposalDismiss}
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            );
          })
        )}

        {/* Active Request Progress Indicator & Stop Control */}
        {(sending || retrying) && (
          <div
            role="status"
            data-testid="assistant-working-progress"
            className="rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 py-2.5 text-[12px] text-[var(--text-primary)] space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--primary)] shrink-0" />
                <span>{copy.workingStatus}</span>
              </div>
              {activeOperationId && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={stopping}
                  onClick={() => void handleStopActiveOperation()}
                  data-testid="assistant-stop-btn"
                >
                  <Square className="h-3 w-3 text-[var(--status-critical-fg)]" />
                  <span>{stopping ? copy.stoppingLabel : copy.stopButton}</span>
                </Button>
              )}
            </div>
            {activeProgressSteps.length > 0 && (
              <ul
                data-testid="assistant-progress-steps"
                className="space-y-0.5 type-caption text-[var(--text-secondary)] ps-5 list-disc"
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

      {/* Operation History Section */}
      {operationsHistory.length > 0 && (
        <div
          data-testid="assistant-operations-history"
          className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] shrink-0"
        >
          <button
            type="button"
            onClick={() => setHistoryExpanded((prev) => !prev)}
            data-testid="toggle-operations-history-btn"
            className="flex w-full items-center justify-between px-4 py-2 text-[12px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <span className="inline-flex items-center gap-1.5">
              <History className="h-3.5 w-3.5 text-[var(--primary)]" />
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
            <div className="max-h-44 overflow-y-auto border-t border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] px-4 py-1 text-[12px]">
              {operationsHistory.slice(0, 8).map((op) => (
                <div
                  key={op.operationId}
                  data-testid={`operation-history-item-${op.operationId}`}
                  className="py-2 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 text-[var(--text-primary)]">
                    <span className="font-semibold truncate">{op.actionLabel}</span>
                    <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)] shrink-0">
                      {op.operationId}
                    </span>
                  </div>
                  <div className="space-y-0.5 text-[11px] text-[var(--text-secondary)]">
                    {op.attempts.map((att, idx) => (
                      <div
                        key={att.attemptId}
                        className="flex flex-wrap items-center gap-1.5 font-mono tabular-nums"
                      >
                        <span>#{idx + 1}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-[var(--text-primary)]">
                          {att.status}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate max-w-[130px]">
                          {att.idempotencyKey}
                        </span>
                        {att.duplicateInHistoryOnly ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-sans text-[var(--status-review-fg)]">
                              {copy.duplicateResultBadge}
                            </span>
                          </>
                        ) : att.savedResultApplied ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-sans text-[var(--status-verified-fg)]">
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
    </Drawer>
  );
}
