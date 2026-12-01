import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  PauseCircle,
  Play,
  PlayCircle,
  Plus,
  Send,
  ShieldCheck,
  Workflow,
} from 'lucide-react';
import { getTranslations } from '../../i18n';
import {
  createWorkflowRequest,
  fetchPhase07State,
  triggerWorkflowRequest,
  updateWorkflowRequest,
} from '../../services/phase07Service';
import { fetchSystemRuntimeSettings } from '../../services/systemSettingsService';
import { Locale } from '../../types/domain';
import {
  ErpDomainEventType,
  Phase07StatePayload,
  WorkflowChannel,
} from '../../types/phase07';
import { SystemRuntimeSettingsPayload } from '../../types/systemSettings';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Select } from '../ui/select';

interface AutomationWorkflowsPageProps {
  locale: Locale;
}

const DOMAIN_EVENTS: ErpDomainEventType[] = [
  'profile.confirmed',
  'inquiry.saved',
  'ai_proposal.approved',
  'order.confirmed',
  'qc.failed',
  'shipment.departed',
];

export function AutomationWorkflowsPage({ locale }: AutomationWorkflowsPageProps) {
  const t = getTranslations(locale);
  const copy = t.phase07.workflows;

  const [state, setState] = useState<Phase07StatePayload | null>(null);
  const [runtime, setRuntime] = useState<SystemRuntimeSettingsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Create form
  const [name, setName] = useState('');
  const [eventType, setEventType] = useState<ErpDomainEventType>('inquiry.saved');
  const [channel, setChannel] = useState<WorkflowChannel>('n8n_webhook');
  const [triggerMode, setTriggerMode] = useState<'event_driven' | 'scheduled'>(
    'event_driven'
  );
  const [scheduleLabel, setScheduleLabel] = useState('Daily 08:00 Cairo');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [description, setDescription] = useState('');
  const [creating, setCreating] = useState(false);

  // Per-workflow inline edits / busy flags
  const [urlDrafts, setUrlDrafts] = useState<Record<string, string>>({});
  const [busyWorkflowId, setBusyWorkflowId] = useState<string | null>(null);
  const [triggeringId, setTriggeringId] = useState<string | null>(null);
  const [expandedLogs, setExpandedLogs] = useState<Record<string, boolean>>({});

  const syncUrlDrafts = (payload: Phase07StatePayload) => {
    const nextMap: Record<string, string> = {};
    for (const wf of payload.workflows) {
      nextMap[wf.id] = wf.webhookUrl;
    }
    setUrlDrafts(nextMap);
  };

  useEffect(() => {
    let cancelled = false;
    Promise.all([fetchPhase07State(), fetchSystemRuntimeSettings()])
      .then(([p7, rt]) => {
        if (cancelled) return;
        setState(p7);
        setRuntime(rt);
        syncUrlDrafts(p7);
        setErrorMsg(null);
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'Unable to load automation workflows.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleCreateWorkflow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    setErrorMsg(null);
    try {
      const next = await createWorkflowRequest({
        name: name.trim(),
        eventType,
        channel,
        triggerMode,
        scheduleLabel: triggerMode === 'scheduled' ? scheduleLabel.trim() : undefined,
        webhookUrl: webhookUrl.trim() || undefined,
        description: description.trim() || undefined,
      });
      setState(next);
      syncUrlDrafts(next);
      setName('');
      setWebhookUrl('');
      setDescription('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to create automation workflow.'
      );
    } finally {
      setCreating(false);
    }
  };

  const handleToggleWorkflow = async (workflowId: string, enabled: boolean) => {
    setBusyWorkflowId(workflowId);
    setErrorMsg(null);
    try {
      const next = await updateWorkflowRequest(workflowId, { enabled });
      setState(next);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to update workflow status.'
      );
    } finally {
      setBusyWorkflowId(null);
    }
  };

  const handleSaveWebhookUrl = async (workflowId: string) => {
    setBusyWorkflowId(workflowId);
    setErrorMsg(null);
    try {
      const next = await updateWorkflowRequest(workflowId, {
        webhookUrl: (urlDrafts[workflowId] ?? '').trim(),
      });
      setState(next);
      syncUrlDrafts(next);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to save webhook URL.'
      );
    } finally {
      setBusyWorkflowId(null);
    }
  };

  const handleTriggerTest = async (workflowId: string) => {
    setTriggeringId(workflowId);
    setErrorMsg(null);
    try {
      const res = await triggerWorkflowRequest(workflowId, {
        triggeredFrom: 'AutomationWorkflowsPage',
        sampleOrderCode: 'EXP-2026-VAL-07',
      });
      setState(res.state);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to trigger test workflow.'
      );
    } finally {
      setTriggeringId(null);
    }
  };

  const isLiveMode = runtime?.effective.mode === 'live';

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header & Runtime Readiness */}
      <div className="rounded-lg border border-[#E2E8F0] bg-white p-6 shadow-xs">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[#0F2942] text-white">
            <Workflow className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#0F172A]">{copy.title}</h1>
            <p className="mt-1 max-w-3xl text-xs text-[#475569]">{copy.subtitle}</p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 border-t border-[#E2E8F0] pt-4 sm:grid-cols-2">
          <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <div className="text-[11px] font-medium text-[#64748B]">
              {copy.runtimeModeLabel}
            </div>
            <div className="mt-1 flex items-center gap-2 text-xs font-bold text-[#0F172A]">
              <Send className="h-4 w-4 text-[#0D9488]" />
              <span>
                {isLiveMode ? copy.modeLiveWebhook : copy.modeDemoSandbox}
              </span>
            </div>
          </div>

          <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <div className="text-[11px] font-medium text-[#64748B]">
              {copy.signingSecretLabel}
            </div>
            <div className="mt-1 flex items-center gap-2 text-xs font-bold text-[#0F172A]">
              <KeyRound className="h-4 w-4 text-[#0F2942]" />
              <span>
                {state?.secretsReadiness.hasWebhookSigningSecret
                  ? copy.secretReady
                  : copy.secretFallback}
              </span>
            </div>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#991B1B]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-8 text-center text-xs text-[#64748B]">
          {t.common.loading}
        </div>
      ) : (
        <>
          {/* Create Automation Workflow */}
          <section className="rounded-lg border border-[#E2E8F0] bg-white p-5 shadow-xs">
            <h2 className="text-sm font-bold text-[#0F172A]">
              {copy.createWorkflowTitle}
            </h2>
            <form onSubmit={handleCreateWorkflow} className="mt-4 space-y-3">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#334155]">
                    {copy.workflowNameLabel}
                  </label>
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={copy.workflowNamePlaceholder}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#334155]">
                    {copy.eventTypeLabel}
                  </label>
                  <Select
                    aria-label={copy.eventTypeLabel}
                    value={eventType}
                    onChange={(e) =>
                      setEventType(e.target.value as ErpDomainEventType)
                    }
                    className="w-full"
                  >
                    {DOMAIN_EVENTS.map((ev) => (
                      <option key={ev} value={ev}>
                        {ev}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#334155]">
                    {copy.channelLabel}
                  </label>
                  <Select
                    aria-label={copy.channelLabel}
                    value={channel}
                    onChange={(e) => setChannel(e.target.value as WorkflowChannel)}
                    className="w-full"
                  >
                    <option value="n8n_webhook">n8n_webhook</option>
                    <option value="approval_escalation">approval_escalation</option>
                    <option value="internal_digest">internal_digest</option>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#334155]">
                    {copy.triggerModeLabel}
                  </label>
                  <Select
                    aria-label={copy.triggerModeLabel}
                    value={triggerMode}
                    onChange={(e) =>
                      setTriggerMode(e.target.value as 'event_driven' | 'scheduled')
                    }
                    className="w-full"
                  >
                    <option value="event_driven">{copy.triggerEventDriven}</option>
                    <option value="scheduled">{copy.triggerScheduled}</option>
                  </Select>
                </div>

                {triggerMode === 'scheduled' ? (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#334155]">
                      {copy.scheduleLabel}
                    </label>
                    <Input
                      value={scheduleLabel}
                      onChange={(e) => setScheduleLabel(e.target.value)}
                      placeholder={copy.schedulePlaceholder}
                    />
                  </div>
                ) : (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#334155]">
                      {copy.descriptionLabel}
                    </label>
                    <Input
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                    />
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#334155]">
                    {copy.webhookUrlLabel}
                  </label>
                  <Input
                    value={webhookUrl}
                    onChange={(e) => setWebhookUrl(e.target.value)}
                    placeholder={copy.webhookUrlPlaceholder}
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <Button type="submit" variant="default" disabled={creating || !name.trim()}>
                  <Plus className="h-3.5 w-3.5" />
                  <span>
                    {creating ? copy.creatingWorkflowBtn : copy.createWorkflowBtn}
                  </span>
                </Button>
              </div>
            </form>
          </section>

          {/* Configured Workflows */}
          <section className="space-y-3">
            <h2 className="text-sm font-bold text-[#0F172A]">
              {copy.workflowsListTitle}
            </h2>
            <div className="space-y-3">
              {(state?.workflows ?? []).map((wf) => {
                const isBusy = busyWorkflowId === wf.id;
                const isTriggering = triggeringId === wf.id;
                const statusBadge =
                  wf.lastStatus === 'dispatched_ok'
                    ? copy.statusDispatchedOk
                    : wf.lastStatus === 'simulated_ok'
                      ? copy.statusSimulatedOk
                      : wf.lastStatus === 'dispatch_failed'
                        ? copy.statusDispatchFailed
                        : copy.statusNever;

                return (
                  <div
                    key={wf.id}
                    className="rounded-lg border border-[#E2E8F0] bg-white p-4 shadow-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-bold text-[#0F172A]">
                            {locale === 'ar' ? wf.nameAr : wf.name}
                          </h3>
                          <span className="rounded border border-[#CBD5E1] bg-[#F8FAFC] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#0F2942]">
                            {wf.eventType}
                          </span>
                          <span className="rounded border border-[#E2E8F0] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#475569]">
                            {wf.channel}
                          </span>
                          <span
                            className={
                              wf.enabled
                                ? 'rounded border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-semibold text-[#065F46]'
                                : 'rounded border border-[#E2E8F0] bg-[#F1F5F9] px-2 py-0.5 text-[10px] font-semibold text-[#475569]'
                            }
                          >
                            {wf.enabled ? copy.enabledLabel : copy.pausedLabel}
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs text-[#475569]">
                          {locale === 'ar' ? wf.descriptionAr : wf.description}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isBusy}
                          onClick={() => handleToggleWorkflow(wf.id, !wf.enabled)}
                        >
                          {wf.enabled ? (
                            <>
                              <PauseCircle className="h-3.5 w-3.5" />
                              <span>{copy.pauseBtn}</span>
                            </>
                          ) : (
                            <>
                              <PlayCircle className="h-3.5 w-3.5" />
                              <span>{copy.enableBtn}</span>
                            </>
                          )}
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={isTriggering}
                          onClick={() => handleTriggerTest(wf.id)}
                        >
                          <Play className="h-3.5 w-3.5" />
                          <span>
                            {isTriggering
                              ? copy.triggeringBtn
                              : copy.triggerTestBtn}
                          </span>
                        </Button>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-3">
                      <div className="flex flex-1 flex-wrap items-center gap-2">
                        <Input
                          value={urlDrafts[wf.id] ?? ''}
                          onChange={(e) =>
                            setUrlDrafts((prev) => ({
                              ...prev,
                              [wf.id]: e.target.value,
                            }))
                          }
                          placeholder={copy.webhookUrlPlaceholder}
                          className="max-w-md"
                        />
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isBusy}
                          onClick={() => handleSaveWebhookUrl(wf.id)}
                        >
                          {copy.updateUrlBtn}
                        </Button>
                      </div>

                      <div className="flex items-center gap-3 text-[11px] text-[#64748B]">
                        <span>
                          {copy.runCountLabel}: <strong className="text-[#0F172A]">{wf.runCount}</strong>
                        </span>
                        <span>•</span>
                        <span>
                          {copy.lastStatusLabel}: <strong className="text-[#0F172A]">{statusBadge}</strong>
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Signed Execution Receipts Log */}
          <section className="rounded-lg border border-[#E2E8F0] bg-white p-5 shadow-xs">
            <h2 className="text-sm font-bold text-[#0F172A]">{copy.logsTitle}</h2>

            {(state?.workflowLogs ?? []).length === 0 ? (
              <p className="mt-3 text-xs text-[#64748B]">{copy.noLogsBody}</p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {(state?.workflowLogs ?? []).map((log) => {
                  const expanded = Boolean(expandedLogs[log.id]);
                  return (
                    <div
                      key={log.id}
                      className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          {log.status === 'dispatch_failed' ? (
                            <AlertCircle className="h-4 w-4 text-[#DC2626]" />
                          ) : (
                            <CheckCircle2 className="h-4 w-4 text-[#0D9488]" />
                          )}
                          <span className="font-bold text-[#0F172A]">
                            {log.workflowName}
                          </span>
                          <span className="rounded border border-[#CBD5E1] bg-white px-1.5 py-0.5 font-mono text-[10px] text-[#0F2942]">
                            {log.eventType}
                          </span>
                          <span className="rounded border border-[#99F6E4] bg-[#F0FDFA] px-1.5 py-0.5 text-[10px] font-semibold text-[#0F766E]">
                            {log.hasHmacSignature
                              ? copy.hmacSignedBadge
                              : copy.hashOnlyBadge}
                          </span>
                        </div>
                        <span className="text-[11px] text-[#64748B]">
                          {new Date(log.executedAt).toLocaleString()}
                        </span>
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#475569]">
                        <span>{log.message}</span>
                        <div className="flex items-center gap-2">
                          <code className="font-mono text-[10px] text-[#64748B]">
                            {copy.digestLabel}: {log.signedPayloadDigest}...
                          </code>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              setExpandedLogs((prev) => ({
                                ...prev,
                                [log.id]: !prev[log.id],
                              }))
                            }
                            className="h-6 px-2 text-[10px]"
                          >
                            <ShieldCheck className="h-3 w-3" />
                            <span>{copy.viewPayloadLabel}</span>
                          </Button>
                        </div>
                      </div>

                      {expanded && (
                        <pre className="mt-2 overflow-x-auto rounded border border-[#E2E8F0] bg-white p-2.5 font-mono text-[10px] text-[#0F172A]">
                          {log.payloadPreviewJson}
                        </pre>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
