import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bot,
  CheckCircle2,
  Lock,
  PauseCircle,
  Play,
  PlayCircle,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { getTranslations } from '../../i18n';
import { HERMES_BUYER_INTELLIGENCE_SKILLS } from '../../services/hermesBuyerSkills';
import { HERMES_PRODUCT_SKILLS } from '../../services/hermesProductSkills';
import {
  decideAgentTaskRunRequest,
  fetchPhase07State,
  MARKET_INTELLIGENCE_SKILL_CATALOG,
  runSpecialistAgentTaskRequest,
  updateSpecialistAgentRequest,
} from '../../services/phase07Service';
import { fetchSystemRuntimeSettings } from '../../services/systemSettingsService';
import { Locale } from '../../types/domain';
import { DataClassificationMode, HermesStatusPayload } from '../../types/hermes';
import { Phase07StatePayload, SpecialistAgentId } from '../../types/phase07';
import { SystemRuntimeSettingsPayload } from '../../types/systemSettings';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Select } from '../ui/select';

interface AiWorkforcePageProps {
  locale: Locale;
  hermesStatus: HermesStatusPayload | null;
  dataScope: DataClassificationMode;
}

export function AiWorkforcePage({
  locale,
  hermesStatus,
  dataScope,
}: AiWorkforcePageProps) {
  const t = getTranslations(locale);
  const copy = t.phase07.workforce;

  const [state, setState] = useState<Phase07StatePayload | null>(null);
  const [runtime, setRuntime] = useState<SystemRuntimeSettingsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [togglingAgentId, setTogglingAgentId] = useState<SpecialistAgentId | null>(null);
  const [runningTask, setRunningTask] = useState(false);
  const [decidingRunId, setDecidingRunId] = useState<string | null>(null);

  const [selectedAgentId, setSelectedAgentId] =
    useState<SpecialistAgentId>('quotation_drafter');
  const [selectedSkillId, setSelectedSkillId] = useState<string>('citrus-eu-mrl-check');
  const [targetContext, setTargetContext] = useState(
    'Valencia Oranges - 1,000 cartons (Class I, 72-count) CIF Rotterdam'
  );
  const [promptText, setPromptText] = useState('');
  const [reviewerNotes, setReviewerNotes] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;
    Promise.all([fetchPhase07State(), fetchSystemRuntimeSettings()])
      .then(([p7, rt]) => {
        if (cancelled) return;
        setState(p7);
        setRuntime(rt);
        if (p7.agents.length > 0) {
          setSelectedAgentId(p7.agents[0].id);
          setSelectedSkillId(p7.agents[0].defaultSkillId);
        }
        setErrorMsg(null);
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'Unable to load AI Workforce orchestration state.'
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

  const skillOptions = useMemo(() => {
    const custom = (state?.customSkills ?? [])
      .filter((s) => s.status === 'active')
      .map((s) => ({
        id: s.code,
        label: `[SOP v${s.currentVersion}] ${locale === 'ar' ? s.titleAr : s.title}`,
      }));

    const market = MARKET_INTELLIGENCE_SKILL_CATALOG.map((s) => ({
      id: s.id,
      label: `[Market] ${locale === 'ar' ? s.titleAr : s.title}`,
    }));

    const buyer = HERMES_BUYER_INTELLIGENCE_SKILLS.map((s) => ({
      id: s.id,
      label: `[Buyer] ${locale === 'ar' ? s.titleAr : s.title}`,
    }));

    const product = HERMES_PRODUCT_SKILLS.map((s) => ({
      id: s.id,
      label: `[Product] ${locale === 'ar' ? s.titleAr : s.title}`,
    }));

    return [...custom, ...market, ...buyer, ...product];
  }, [locale, state?.customSkills]);

  const handleAgentSelectionChange = (agentId: SpecialistAgentId) => {
    setSelectedAgentId(agentId);
    const matched = state?.agents.find((a) => a.id === agentId);
    if (matched?.defaultSkillId) {
      setSelectedSkillId(matched.defaultSkillId);
    }
  };

  const handleToggleAgent = async (agentId: SpecialistAgentId, enabled: boolean) => {
    setTogglingAgentId(agentId);
    setErrorMsg(null);
    try {
      const nextState = await updateSpecialistAgentRequest(agentId, { enabled });
      setState(nextState);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to update specialist agent status.'
      );
    } finally {
      setTogglingAgentId(null);
    }
  };

  const handleChangeAgentScope = async (
    agentId: SpecialistAgentId,
    allowedDataScope: DataClassificationMode
  ) => {
    setTogglingAgentId(agentId);
    setErrorMsg(null);
    try {
      const nextState = await updateSpecialistAgentRequest(agentId, { allowedDataScope });
      setState(nextState);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to update allowed data scope.'
      );
    } finally {
      setTogglingAgentId(null);
    }
  };

  const handleRunTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promptText.trim()) return;
    setRunningTask(true);
    setErrorMsg(null);
    try {
      const selectedOption = skillOptions.find((o) => o.id === selectedSkillId);
      const res = await runSpecialistAgentTaskRequest({
        agentId: selectedAgentId,
        skillId: selectedSkillId,
        skillTitle: selectedOption?.label ?? selectedSkillId,
        targetContext: targetContext.trim(),
        prompt: promptText.trim(),
        dataScope,
      });
      setState(res.state);
      setPromptText('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to run specialist agent task.'
      );
    } finally {
      setRunningTask(false);
    }
  };

  const handleDecision = async (
    runId: string,
    decision: 'approved' | 'rejected'
  ) => {
    setDecidingRunId(runId);
    setErrorMsg(null);
    try {
      const nextState = await decideAgentTaskRunRequest(
        runId,
        decision,
        reviewerNotes[runId] ?? ''
      );
      setState(nextState);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to record approval decision.'
      );
    } finally {
      setDecidingRunId(null);
    }
  };

  const pendingApprovalsCount =
    state?.agentRuns.filter((r) => r.approvalStatus === 'pending_approval').length ?? 0;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header & Strict Boundary Notice */}
      <div className="rounded-lg border border-[#E2E8F0] bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[#0F2942] text-white">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-[#0F172A]">{copy.title}</h1>
              <p className="mt-1 max-w-3xl text-xs text-[#475569]">{copy.subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-md border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F2942]">
            <Lock className="h-4 w-4 text-[#0D9488]" />
            <span>{copy.boundaryBanner}</span>
          </div>
        </div>

        {/* Summary Strip */}
        <div className="mt-5 grid grid-cols-1 gap-3 border-t border-[#E2E8F0] pt-4 sm:grid-cols-3">
          <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <div className="text-[11px] font-medium text-[#64748B]">
              {copy.activeEngineLabel}
            </div>
            <div className="mt-1 flex items-center gap-2 text-sm font-bold text-[#0F172A]">
              <Sparkles className="h-4 w-4 text-[#0D9488]" />
              <span>
                {runtime?.effective.activeAiLabel ||
                  hermesStatus?.runtimeKind ||
                  'Demo Built-in LLM'}
              </span>
            </div>
          </div>

          <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <div className="text-[11px] font-medium text-[#64748B]">
              {copy.pendingApprovalsLabel}
            </div>
            <div className="mt-1 text-sm font-bold text-[#B45309]">
              {pendingApprovalsCount}
            </div>
          </div>

          <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <div className="text-[11px] font-medium text-[#64748B]">
              {copy.totalRunsLabel}
            </div>
            <div className="mt-1 text-sm font-bold text-[#0F172A]">
              {state?.agentRuns.length ?? 0}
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
          {/* Specialist Backend Agents Grid */}
          <section className="space-y-3">
            <h2 className="text-sm font-bold text-[#0F172A]">
              {copy.agentsSectionTitle}
            </h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {(state?.agents ?? []).map((agent) => {
                const isBusy = togglingAgentId === agent.id;
                return (
                  <div
                    key={agent.id}
                    className="flex flex-col justify-between rounded-lg border border-[#E2E8F0] bg-white p-4 shadow-xs"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-bold text-[#0F172A]">
                            {locale === 'ar' ? agent.nameAr : agent.name}
                          </h3>
                          <div className="text-[11px] font-medium text-[#0D9488]">
                            {locale === 'ar' ? agent.roleTitleAr : agent.roleTitle}
                          </div>
                        </div>
                        <span
                          className={
                            agent.enabled
                              ? 'rounded border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-semibold text-[#065F46]'
                              : 'rounded border border-[#E2E8F0] bg-[#F1F5F9] px-2 py-0.5 text-[10px] font-semibold text-[#475569]'
                          }
                        >
                          {agent.enabled ? copy.statusEnabled : copy.statusPaused}
                        </span>
                      </div>

                      <p className="mt-2.5 text-xs leading-relaxed text-[#475569]">
                        {locale === 'ar' ? agent.descriptionAr : agent.description}
                      </p>

                      <div className="mt-3 rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5">
                        <div className="text-[10px] font-semibold text-[#64748B]">
                          {copy.erpBoundaryLabel}
                        </div>
                        <code className="block truncate font-mono text-[11px] text-[#0F2942]">
                          {agent.erpBoundary}
                        </code>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-3">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-medium text-[#64748B]">
                          {copy.dataScopeLabel}:
                        </span>
                        <Select
                          aria-label={`${agent.name} data scope`}
                          value={agent.allowedDataScope}
                          disabled={isBusy}
                          onChange={(e) =>
                            handleChangeAgentScope(
                              agent.id,
                              e.target.value as DataClassificationMode
                            )
                          }
                          className="h-7 px-2 text-[11px]"
                        >
                          <option value="test_data">{copy.scopeTestData}</option>
                          <option value="real_data">{copy.scopeRealData}</option>
                        </Select>
                      </div>

                      <Button
                        size="sm"
                        variant={agent.enabled ? 'outline' : 'secondary'}
                        disabled={isBusy}
                        onClick={() => handleToggleAgent(agent.id, !agent.enabled)}
                        className="h-7 px-2.5 text-[11px]"
                      >
                        {agent.enabled ? (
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
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Assign Specialist Task Brief */}
          <section className="rounded-lg border border-[#E2E8F0] bg-white p-5 shadow-xs">
            <h2 className="text-sm font-bold text-[#0F172A]">{copy.runTaskTitle}</h2>
            <form onSubmit={handleRunTask} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#334155]">
                    {copy.selectAgentLabel}
                  </label>
                  <Select
                    aria-label={copy.selectAgentLabel}
                    value={selectedAgentId}
                    onChange={(e) =>
                      handleAgentSelectionChange(e.target.value as SpecialistAgentId)
                    }
                    className="w-full"
                  >
                    {(state?.agents ?? []).map((agent) => (
                      <option key={agent.id} value={agent.id}>
                        {locale === 'ar' ? agent.nameAr : agent.name}
                        {!agent.enabled ? ` (${copy.statusPaused})` : ''}
                      </option>
                    ))}
                  </Select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#334155]">
                    {copy.selectSkillLabel}
                  </label>
                  <Select
                    aria-label={copy.selectSkillLabel}
                    value={selectedSkillId}
                    onChange={(e) => setSelectedSkillId(e.target.value)}
                    className="w-full"
                  >
                    {skillOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </Select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#334155]">
                    {copy.targetContextLabel}
                  </label>
                  <Input
                    value={targetContext}
                    onChange={(e) => setTargetContext(e.target.value)}
                    placeholder={copy.targetContextPlaceholder}
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#334155]">
                  {copy.promptLabel}
                </label>
                <textarea
                  rows={3}
                  value={promptText}
                  onChange={(e) => setPromptText(e.target.value)}
                  placeholder={copy.promptPlaceholder}
                  className="w-full rounded-md border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F2942]"
                />
              </div>

              <div className="flex items-center justify-end">
                <Button
                  type="submit"
                  variant="default"
                  disabled={runningTask || !promptText.trim()}
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>{runningTask ? copy.runningButton : copy.runButton}</span>
                </Button>
              </div>
            </form>
          </section>

          {/* Human Approval Queue */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#0F172A]">
                {copy.approvalQueueTitle}
              </h2>
              <span className="text-xs font-semibold text-[#64748B]">
                {state?.agentRuns.length ?? 0}
              </span>
            </div>

            {(state?.agentRuns ?? []).length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#CBD5E1] bg-white p-8 text-center">
                <ShieldCheck className="mx-auto h-7 w-7 text-[#94A3B8]" />
                <div className="mt-2 text-xs font-semibold text-[#0F172A]">
                  {copy.noRunsTitle}
                </div>
                <p className="mt-1 text-xs text-[#64748B]">{copy.noRunsBody}</p>
              </div>
            ) : (
              <div className="space-y-3">
                {(state?.agentRuns ?? []).map((run) => {
                  const statusColor =
                    run.approvalStatus === 'approved'
                      ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]'
                      : run.approvalStatus === 'rejected'
                        ? 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
                        : 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]';

                  const statusLabel =
                    run.approvalStatus === 'approved'
                      ? copy.statusApproved
                      : run.approvalStatus === 'rejected'
                        ? copy.statusRejected
                        : copy.statusPending;

                  const isDeciding = decidingRunId === run.id;

                  return (
                    <div
                      key={run.id}
                      className="rounded-lg border border-[#E2E8F0] bg-white p-4 shadow-xs"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-bold text-[#0F172A]">
                              {run.proposedActionTitle}
                            </h3>
                            <span
                              className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${statusColor}`}
                            >
                              {statusLabel}
                            </span>
                            <span className="rounded border border-[#CBD5E1] bg-[#F8FAFC] px-2 py-0.5 text-[10px] font-semibold text-[#0F2942]">
                              {copy.directWriteBlockedTag}
                            </span>
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#64748B]">
                            <span>{run.agentName}</span>
                            <span>•</span>
                            <span>{run.skillTitle}</span>
                            <span>•</span>
                            <span>{run.providerLabel}</span>
                            <span>•</span>
                            <span>
                              {copy.operationIdLabel}: {run.operationId}
                            </span>
                          </div>
                        </div>

                        <div className="text-[11px] text-[#64748B]">
                          {new Date(run.createdAt).toLocaleString()}
                        </div>
                      </div>

                      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-3">
                        <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 lg:col-span-2">
                          <div className="text-[11px] font-semibold text-[#475569]">
                            {run.targetContext}
                          </div>
                          <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-[#0F172A]">
                            {run.outputSummary}
                          </p>
                          <div className="mt-2 font-mono text-[10px] text-[#64748B]">
                            {copy.erpBoundaryLabel}: {run.erpBoundary}
                          </div>
                        </div>

                        <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#0F2942]">
                            <ShieldAlert className="h-3.5 w-3.5 text-[#D97706]" />
                            <span>{copy.riskNotesLabel}</span>
                          </div>
                          {run.riskNotes.length > 0 ? (
                            <ul className="mt-1.5 list-disc space-y-1 ps-4 text-[11px] text-[#475569]">
                              {run.riskNotes.map((note, idx) => (
                                <li key={idx}>{note}</li>
                              ))}
                            </ul>
                          ) : (
                            <p className="mt-1.5 text-[11px] text-[#64748B]">
                              Human verification required before applying any commercial or compliance commitment.
                            </p>
                          )}
                        </div>
                      </div>

                      {run.approvalStatus === 'pending_approval' ? (
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-3">
                          <Input
                            value={reviewerNotes[run.id] ?? ''}
                            onChange={(e) =>
                              setReviewerNotes((prev) => ({
                                ...prev,
                                [run.id]: e.target.value,
                              }))
                            }
                            placeholder={copy.reviewerNotePlaceholder}
                            className="max-w-md"
                          />
                          <div className="flex items-center gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={isDeciding}
                              onClick={() => handleDecision(run.id, 'rejected')}
                            >
                              <XCircle className="h-3.5 w-3.5 text-[#DC2626]" />
                              <span>{copy.rejectBtn}</span>
                            </Button>
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={isDeciding}
                              onClick={() => handleDecision(run.id, 'approved')}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>{copy.approveBtn}</span>
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#E2E8F0] pt-2 text-[11px] text-[#475569]">
                          <span className="font-semibold">{statusLabel}</span>
                          {run.reviewedAt && (
                            <span>• {new Date(run.reviewedAt).toLocaleString()}</span>
                          )}
                          {run.reviewerNote && <span>— {run.reviewerNote}</span>}
                        </div>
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
