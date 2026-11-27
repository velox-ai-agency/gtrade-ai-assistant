import * as React from 'react';
import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Lock,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { getTranslations } from '../../i18n';
import {
  askHermesAssistantRequest,
  fetchAssistantHistory,
} from '../../services/hermesStatusService';
import { Locale } from '../../types/domain';
import {
  AssistantConversationMessage,
  DataClassificationMode,
  HermesStatusPayload,
  ScopedRecordRef,
} from '../../types/hermes';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Select } from '../ui/select';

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
  onClose,
}: SideAssistantPanelProps) {
  const t = getTranslations(locale);
  const copy = t.hermesAssistant;

  const [question, setQuestion] = useState('');
  const [sending, setSending] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [turns, setTurns] = useState<AssistantConversationMessage[]>([]);

  // Load persisted conversation strictly scoped to the current recordType + recordId
  useEffect(() => {
    let cancelled = false;
    setErrorMsg(null);
    setLoadingHistory(true);
    fetchAssistantHistory(activeScope.recordType, activeScope.recordId)
      .then((messages) => {
        if (!cancelled) {
          setTurns(messages);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setTurns([]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingHistory(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeScope.recordType, activeScope.recordId]);

  if (!open) return null;

  const status = hermesStatus?.status ?? 'unreachable';
  const controlsVerified = Boolean(hermesStatus?.controlsVerification?.verified);
  const runCapable = Boolean(
    hermesStatus?.capabilities?.runSubmission &&
      hermesStatus?.capabilities?.runEvents
  );
  const realDataBlocked =
    dataScope === 'real_data' && !controlsVerified;

  const canSendQuestion =
    status === 'reachable' && runCapable && !realDataBlocked;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSendQuestion || sending) return;
    const trimmed = question.trim();
    if (!trimmed) return;

    setSending(true);
    setErrorMsg(null);
    try {
      const res = await askHermesAssistantRequest({
        message: trimmed,
        screenName: activeScope.screenName || screenName,
        dataScope,
        recordType: activeScope.recordType,
        recordId: activeScope.recordId,
        taskType: activeScope.taskType,
        exporterProfileId: activeScope.exporterProfileId ?? null,
        openDraftSnapshot: activeScope.openDraftSnapshot ?? null,
      });
      setTurns((prev) => [...prev, res.message]);
      setQuestion('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : copy.statusUnavailable
      );
    } finally {
      setSending(false);
    }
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
                {hermesStatus?.runtimeKind === 'stub'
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

      {/* Scoped Per-Record Conversation Transcript */}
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
              <div className="rounded-md border border-[#99F6E4] bg-[#F0FDFA] px-3 py-2.5 text-[#0F172A] space-y-1">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-[#0D9488]">
                  {copy.aiSuggestionLabel}
                </div>
                <p className="whitespace-pre-wrap leading-relaxed">{turn.reply}</p>
              </div>
            </div>
          ))
        )}

        {errorMsg && (
          <div
            role="alert"
            data-testid="assistant-request-error"
            className="flex items-start gap-2 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B]"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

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
        >
          <Send className="h-3.5 w-3.5" />
          <span>{sending ? copy.sendingLabel : copy.sendButton}</span>
        </Button>
      </form>
    </aside>
  );
}
