import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Bot,
  CheckCircle2,
  Clock,
  History,
  Info,
  Layers,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { getTranslations } from '../../i18n';
import {
  createCustomApprovalRequestCall,
  createTaskAssignmentRequest,
  createWorkflowRuleRequest,
  decideApprovalItemRequest,
  escalateOverdueWorkflowsRequest,
  fetchWorkflowEngineSnapshot,
  generateWorkflowTriageRequest,
  updateTaskAssignmentRequest,
  updateWorkflowRuleRequest,
} from '../../services/workflowService';
import { Locale } from '../../types/domain';
import { DataClassificationMode, ScopedRecordRef } from '../../types/hermes';
import { ModuleId } from '../../types/navigation';
import {
  ApprovalDecisionAction,
  TaskAssignmentStatus,
  UnifiedApprovalItem,
  WorkflowDomainCategory,
  WorkflowEngineSnapshot,
  WorkflowPriority,
} from '../../types/workflow';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { EmptyState } from '../ui/states';

interface TasksApprovalsPageProps {
  locale: Locale;
  dataScope: DataClassificationMode;
  onNavigateModule: (moduleId: ModuleId) => void;
  onCrossModuleSync: () => void;
  onScopeChange?: (scope: ScopedRecordRef) => void;
}

type WorkspaceTab = 'queue' | 'tasks' | 'rules' | 'audit';
type QueueFilter = 'all' | 'pending' | 'blocked' | 'decided';
type TaskFilter = 'all' | 'open' | 'overdue' | 'completed';

const CATEGORIES: WorkflowDomainCategory[] = [
  'commercial_quotation',
  'ai_workforce',
  'company_profile',
  'procurement_sourcing',
  'due_diligence',
  'cold_chain_ops',
];

const PRIORITIES: WorkflowPriority[] = ['low', 'medium', 'high', 'urgent'];

export function TasksApprovalsPage({
  locale,
  dataScope,
  onNavigateModule,
  onCrossModuleSync,
  onScopeChange,
}: TasksApprovalsPageProps) {
  const t = getTranslations(locale);
  const ta = t.tasksApprovals;

  const [snapshot, setSnapshot] = useState<WorkflowEngineSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('queue');
  const [queueFilter, setQueueFilter] = useState<QueueFilter>('all');
  const [taskFilter, setTaskFilter] = useState<TaskFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Composer visibility toggles
  const [showStageForm, setShowStageForm] = useState(false);
  const [showTaskForm, setShowTaskForm] = useState(false);
  const [showRuleForm, setShowRuleForm] = useState(false);

  // Per-item reviewer note buffer
  const [decisionNotes, setDecisionNotes] = useState<Record<string, string>>({});

  // Stage Approval Request Form
  const [stageRuleId, setStageRuleId] = useState('rule-po-procurement');
  const [stageTitle, setStageTitle] = useState('');
  const [stageAmount, setStageAmount] = useState('');
  const [stageRequestedBy, setStageRequestedBy] = useState('Export Operations Desk');
  const [stageSummary, setStageSummary] = useState('');
  const [stagePriority, setStagePriority] = useState<WorkflowPriority>('high');

  // Assign Task Form
  const [taskTitle, setTaskTitle] = useState('');
  const [taskAssignee, setTaskAssignee] = useState('');
  const [taskRole, setTaskRole] = useState('Export Coordinator');
  const [taskDueDate, setTaskDueDate] = useState(() =>
    new Date(Date.now() + 2 * 86400_000).toISOString().slice(0, 10)
  );
  const [taskCategory, setTaskCategory] =
    useState<WorkflowDomainCategory>('cold_chain_ops');
  const [taskPriority, setTaskPriority] = useState<WorkflowPriority>('medium');
  const [taskRef, setTaskRef] = useState('');
  const [taskNotes, setTaskNotes] = useState('');

  // Create Rule Form
  const [ruleName, setRuleName] = useState('');
  const [ruleCategory, setRuleCategory] =
    useState<WorkflowDomainCategory>('procurement_sourcing');
  const [ruleCondition, setRuleCondition] = useState('');
  const [ruleFirstRole, setRuleFirstRole] = useState('QA & Compliance Lead');
  const [ruleSecondRole, setRuleSecondRole] = useState('Finance Director');
  const [ruleSlaHours, setRuleSlaHours] = useState('24');

  const loadState = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const next = await fetchWorkflowEngineSnapshot();
      setSnapshot(next);
      if (
        next.rules.length > 0 &&
        !next.rules.some((r) => r.id === stageRuleId && r.enabled)
      ) {
        const firstEnabled = next.rules.find((r) => r.enabled) ?? next.rules[0];
        setStageRuleId(firstEnabled.id);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to load Tasks & Approvals state.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadState();
    const handleWorkflowUpdated = () => {
      void loadState();
    };
    window.addEventListener('smart-ai-trader:workflow-updated', handleWorkflowUpdated);
    return () => {
      window.removeEventListener('smart-ai-trader:workflow-updated', handleWorkflowUpdated);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!onScopeChange || !snapshot) return;
    onScopeChange({
      recordType: 'workspace',
      recordId: 'tasks_approvals',
      taskType: 'workspace_assist',
      screenName: ta.title,
      label: `${ta.title} (${snapshot.summary.pendingApprovalsCount} pending)`,
      openDraftSnapshot: {
        pendingApprovalsCount: snapshot.summary.pendingApprovalsCount,
        blockedCount: snapshot.summary.blockedCount,
        openTasksCount: snapshot.summary.openTasksCount,
        overdueCount: snapshot.summary.overdueCount,
      },
    });
  }, [onScopeChange, snapshot, ta.title]);

  const filteredApprovals = useMemo(() => {
    if (!snapshot) return [];
    const q = searchQuery.trim().toLowerCase();
    return snapshot.approvals.filter((item) => {
      if (queueFilter === 'pending') {
        if (item.status !== 'pending_approval' && item.status !== 'in_review') {
          return false;
        }
      } else if (queueFilter === 'blocked') {
        if (item.status !== 'blocked') return false;
      } else if (queueFilter === 'decided') {
        if (item.status !== 'approved' && item.status !== 'rejected') return false;
      }

      if (!q) return true;
      return (
        item.referenceCode.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.requestedBy.toLowerCase().includes(q) ||
        item.currentStageRole.toLowerCase().includes(q)
      );
    });
  }, [snapshot, queueFilter, searchQuery]);

  const filteredTasks = useMemo(() => {
    if (!snapshot) return [];
    const q = searchQuery.trim().toLowerCase();
    return snapshot.tasks.filter((task) => {
      if (taskFilter === 'open') {
        if (task.status === 'completed') return false;
      } else if (taskFilter === 'overdue') {
        if (!task.isOverdue || task.status === 'completed') return false;
      } else if (taskFilter === 'completed') {
        if (task.status !== 'completed') return false;
      }

      if (!q) return true;
      return (
        task.taskCode.toLowerCase().includes(q) ||
        task.title.toLowerCase().includes(q) ||
        task.assigneeName.toLowerCase().includes(q) ||
        task.linkedRecordRef.toLowerCase().includes(q)
      );
    });
  }, [snapshot, taskFilter, searchQuery]);

  const handleDecision = async (
    item: UnifiedApprovalItem,
    action: ApprovalDecisionAction
  ) => {
    const noteKey = `${item.source}:${item.id}`;
    const reviewerNote = (decisionNotes[noteKey] || '').trim();
    if (action === 'reject' && !reviewerNote) {
      setErrorMsg(
        locale === 'ar'
          ? 'يرجى كتابة سبب واضح في حقل ملاحظة المراجع قبل رفض أو إعادة الطلب.'
          : 'Enter a clear reviewer reason in the decision note field before rejecting or returning an item.'
      );
      return;
    }

    setBusyAction(`${action}:${noteKey}`);
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const next = await decideApprovalItemRequest({
        source: item.source,
        id: item.id,
        action,
        reviewerNote,
        actorLabel: 'Export Operations Approver',
      });
      setSnapshot(next);
      setDecisionNotes((prev) => ({ ...prev, [noteKey]: '' }));
      setStatusNotice(
        `${item.referenceCode}: ${
          action === 'approve'
            ? ta.statusApproved
            : action === 'advance_stage'
              ? ta.statusInReview
              : ta.statusRejected
        }`
      );
      if (item.source === 'quotation' || item.source === 'company_profile') {
        onCrossModuleSync();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Decision failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleStageCustomApproval = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('stage-approval');
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const next = await createCustomApprovalRequestCall({
        title: stageTitle,
        workflowRuleId: stageRuleId,
        priority: stagePriority,
        requestedBy: stageRequestedBy,
        summary: stageSummary,
        amountDisplay: stageAmount || undefined,
      });
      setSnapshot(next);
      setStageTitle('');
      setStageAmount('');
      setStageSummary('');
      setShowStageForm(false);
      setActiveTab('queue');
      setStatusNotice(`${ta.stageSubmitBtn}: OK`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to stage request.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('create-task');
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const next = await createTaskAssignmentRequest({
        title: taskTitle,
        category: taskCategory,
        assigneeName: taskAssignee,
        assigneeRole: taskRole,
        priority: taskPriority,
        dueDate: taskDueDate,
        linkedRecordRef: taskRef,
        notes: taskNotes,
      });
      setSnapshot(next);
      setTaskTitle('');
      setTaskAssignee('');
      setTaskRef('');
      setTaskNotes('');
      setShowTaskForm(false);
      setActiveTab('tasks');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to assign task.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleUpdateTaskStatus = async (
    taskId: string,
    status: TaskAssignmentStatus
  ) => {
    setBusyAction(`task:${taskId}`);
    setErrorMsg(null);
    try {
      const next = await updateTaskAssignmentRequest(taskId, { status });
      setSnapshot(next);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update task.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('create-rule');
    setErrorMsg(null);
    try {
      const parsedSla = Number(ruleSlaHours);
      const next = await createWorkflowRuleRequest({
        name: ruleName,
        category: ruleCategory,
        triggerCondition: ruleCondition,
        firstRoleLabel: ruleFirstRole,
        secondRoleLabel: ruleSecondRole.trim() || undefined,
        slaHours: Number.isFinite(parsedSla) && parsedSla > 0 ? parsedSla : 24,
      });
      setSnapshot(next);
      setRuleName('');
      setRuleCondition('');
      setShowRuleForm(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save rule.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleRule = async (ruleId: string, currentEnabled: boolean) => {
    setBusyAction(`rule:${ruleId}`);
    setErrorMsg(null);
    try {
      const next = await updateWorkflowRuleRequest(ruleId, {
        enabled: !currentEnabled,
      });
      setSnapshot(next);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update rule.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleEscalateOverdue = async () => {
    setBusyAction('escalate-overdue');
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const res = await escalateOverdueWorkflowsRequest();
      setSnapshot(res.snapshot);
      setStatusNotice(
        locale === 'ar'
          ? `تم فحص مهلات SLA: ${res.escalatedCount} عنصر متأخر.`
          : `SLA escalation completed across ${res.escalatedCount} overdue item(s).`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Escalation failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleGenerateTriage = async () => {
    setBusyAction('ai-triage');
    setErrorMsg(null);
    try {
      const next = await generateWorkflowTriageRequest(dataScope);
      setSnapshot(next);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to run advisory triage.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const sourceLabel = (src: UnifiedApprovalItem['source']) => {
    if (src === 'quotation') return ta.sourceQuotation;
    if (src === 'ai_workforce') return ta.sourceAiWorkforce;
    if (src === 'company_profile') return ta.sourceCompanyProfile;
    return ta.sourceCustomWorkflow;
  };

  const priorityLabel = (p: WorkflowPriority) => {
    if (p === 'urgent') return ta.priorityUrgent;
    if (p === 'high') return ta.priorityHigh;
    if (p === 'low') return ta.priorityLow;
    return ta.priorityMedium;
  };

  const formatTimestamp = (iso: string) => {
    try {
      return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(iso));
    } catch {
      return iso.slice(0, 16);
    }
  };

  if (loading && !snapshot) {
    return (
      <div className="rounded-xl border border-[#E2E8F0] bg-white px-6 py-12 text-center text-sm text-[#475569]">
        {ta.loading}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#0F172A]">
            {ta.title}
          </h1>
          <p className="mt-1 text-sm text-[#475569]">{ta.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={loadState}
            disabled={loading || busyAction !== null}
            className="whitespace-nowrap shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{ta.refreshBtn}</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleEscalateOverdue}
            disabled={busyAction !== null}
            className="whitespace-nowrap shrink-0"
          >
            <AlertTriangle className="h-3.5 w-3.5 text-[#D97706]" />
            <span>
              {busyAction === 'escalate-overdue' ? ta.escalatingBtn : ta.escalateBtn}
            </span>
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleGenerateTriage}
            disabled={busyAction !== null}
            className="whitespace-nowrap shrink-0"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#0D9488]" />
            <span>
              {busyAction === 'ai-triage' ? ta.triagingBtn : ta.triageBtn}
            </span>
          </Button>
        </div>
      </div>

      {/* Prototype & Auth Scope Notice */}
      <div className="flex items-start gap-2.5 rounded-lg border border-[#E2E8F0] bg-white px-4 py-2.5 text-xs text-[#475569]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0F2942]" />
        <span>{ta.prototypeBanner}</span>
      </div>

      {/* Feedback Alerts */}
      {errorMsg && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#991B1B]"
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-[11px] font-semibold underline shrink-0"
          >
            {locale === 'ar' ? 'إغلاق' : 'Dismiss'}
          </button>
        </div>
      )}
      {statusNotice && !errorMsg && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-[#99F6E4] bg-[#F0FDFA] px-4 py-2.5 text-xs font-medium text-[#0F766E]">
          <span>{statusNotice}</span>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            className="text-[11px] font-semibold underline shrink-0"
          >
            {locale === 'ar' ? 'إغلاق' : 'Dismiss'}
          </button>
        </div>
      )}

      {/* KPI Strip */}
      {snapshot && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            {
              label: ta.kpiPending,
              value: snapshot.summary.pendingApprovalsCount,
              tone: 'text-[#0F2942]',
            },
            {
              label: ta.kpiBlocked,
              value: snapshot.summary.blockedCount,
              tone:
                snapshot.summary.blockedCount > 0
                  ? 'text-[#B45309]'
                  : 'text-[#0F172A]',
            },
            {
              label: ta.kpiOpenTasks,
              value: snapshot.summary.openTasksCount,
              tone: 'text-[#0D9488]',
            },
            {
              label: ta.kpiOverdue,
              value: snapshot.summary.overdueCount,
              tone:
                snapshot.summary.overdueCount > 0
                  ? 'text-[#B91C1C]'
                  : 'text-[#0F172A]',
            },
            {
              label: ta.kpiDecided,
              value: snapshot.summary.decidedTotalCount,
              tone: 'text-[#059669]',
            },
            {
              label: ta.kpiRules,
              value: snapshot.summary.activeRulesCount,
              tone: 'text-[#0F172A]',
            },
          ].map((kpi) => (
            <Card key={kpi.label}>
              <CardContent className="px-4 py-3.5">
                <div className="text-[11px] font-medium text-[#64748B]">
                  {kpi.label}
                </div>
                <div
                  className={`mt-1 text-2xl font-bold tabular-nums tracking-tight ${kpi.tone}`}
                >
                  {kpi.value}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Optional Advisory AI Triage Output */}
      {snapshot?.lastTriage && (
        <Card>
          <CardHeader className="py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bot className="h-4 w-4 text-[#0D9488]" />
                <CardTitle className="text-sm">{ta.triageTitle}</CardTitle>
              </div>
              <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                {snapshot.lastTriage.providerLabel} ·{' '}
                {formatTimestamp(snapshot.lastTriage.generatedAt)}
              </span>
            </div>
          </CardHeader>
          <CardContent className="pt-0 pb-4 space-y-3 text-xs text-[#334155]">
            <p className="leading-relaxed text-[#0F172A]">
              {snapshot.lastTriage.advisorySummary}
            </p>
            {(snapshot.lastTriage.priorityFocus.length > 0 ||
              snapshot.lastTriage.escalationAlerts.length > 0) && (
              <div className="grid grid-cols-1 gap-4 pt-2 border-t border-[#E2E8F0] md:grid-cols-2">
                {snapshot.lastTriage.priorityFocus.length > 0 && (
                  <div>
                    <div className="font-semibold text-[#0F2942] mb-1">
                      {ta.triagePriorityLabel}
                    </div>
                    <ul className="space-y-1 text-[#475569] list-disc ps-4">
                      {snapshot.lastTriage.priorityFocus.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {snapshot.lastTriage.escalationAlerts.length > 0 && (
                  <div>
                    <div className="font-semibold text-[#B45309] mb-1">
                      {ta.triageEscalationLabel}
                    </div>
                    <ul className="space-y-1 text-[#475569] list-disc ps-4">
                      {snapshot.lastTriage.escalationAlerts.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Primary Workspace Tabs + Search */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div
          role="tablist"
          className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F1F5F9] p-1"
        >
          {(
            [
              {
                id: 'queue',
                label: ta.tabQueue,
                count: snapshot?.approvals.length ?? 0,
              },
              {
                id: 'tasks',
                label: ta.tabTasks,
                count: snapshot?.tasks.length ?? 0,
              },
              {
                id: 'rules',
                label: ta.tabRules,
                count: snapshot?.rules.length ?? 0,
              },
              {
                id: 'audit',
                label: ta.tabAudit,
                count: snapshot?.auditEvents.length ?? 0,
              },
            ] as Array<{ id: WorkspaceTab; label: string; count: number }>
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-white text-[#0F2942] shadow-xs'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                <span>{tab.label}</span>
                <span className="ms-1.5 font-mono text-[11px] tabular-nums text-[#64748B]">
                  ({tab.count})
                </span>
              </button>
            );
          })}
        </div>

        {(activeTab === 'queue' || activeTab === 'tasks') && (
          <div className="relative w-full md:w-72">
            <Search className="pointer-events-none absolute top-1/2 start-3 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={ta.searchPlaceholder}
              className="w-full rounded-lg border border-[#CBD5E1] bg-white py-1.5 ps-8 pe-3 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F2942] focus:outline-none"
            />
          </div>
        )}
      </div>

      {/* TAB 1: UNIFIED APPROVAL QUEUE */}
      {activeTab === 'queue' && snapshot && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white p-1">
              {(
                [
                  { id: 'all', label: ta.filterAll },
                  { id: 'pending', label: ta.filterPending },
                  { id: 'blocked', label: ta.filterBlocked },
                  { id: 'decided', label: ta.filterDecided },
                ] as Array<{ id: QueueFilter; label: string }>
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setQueueFilter(f.id)}
                  className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-xs font-medium ${
                    queueFilter === f.id
                      ? 'bg-[#0F2942] text-white'
                      : 'text-[#475569] hover:bg-[#F8FAFC]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <Button
              type="button"
              size="sm"
              variant={showStageForm ? 'outline' : 'default'}
              onClick={() => setShowStageForm((v) => !v)}
              className="whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{ta.stageApprovalTitle}</span>
            </Button>
          </div>

          {showStageForm && (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">{ta.stageApprovalTitle}</CardTitle>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={handleStageCustomApproval}
                  className="grid grid-cols-1 gap-3 md:grid-cols-2"
                >
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#334155]">
                      {ta.stageRuleLabel}
                    </label>
                    <select
                      value={stageRuleId}
                      onChange={(e) => setStageRuleId(e.target.value)}
                      className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                    >
                      {snapshot.rules
                        .filter((r) => r.enabled)
                        .map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.code} — {locale === 'ar' ? r.nameAr : r.name} (
                            {r.steps.length} stages)
                          </option>
                        ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#334155]">
                      {ta.stageTitleLabel}
                    </label>
                    <input
                      type="text"
                      required
                      value={stageTitle}
                      onChange={(e) => setStageTitle(e.target.value)}
                      placeholder={ta.stageTitlePlaceholder}
                      className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#334155]">
                      {ta.stageAmountLabel}
                    </label>
                    <input
                      type="text"
                      value={stageAmount}
                      onChange={(e) => setStageAmount(e.target.value)}
                      placeholder={ta.stageAmountPlaceholder}
                      className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#334155]">
                        {ta.stageRequestedByLabel}
                      </label>
                      <input
                        type="text"
                        value={stageRequestedBy}
                        onChange={(e) => setStageRequestedBy(e.target.value)}
                        className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#334155]">
                        {ta.taskPriorityLabel}
                      </label>
                      <select
                        value={stagePriority}
                        onChange={(e) =>
                          setStagePriority(e.target.value as WorkflowPriority)
                        }
                        className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                      >
                        {PRIORITIES.map((p) => (
                          <option key={p} value={p}>
                            {priorityLabel(p)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="md:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-[#334155]">
                      {ta.stageSummaryLabel}
                    </label>
                    <textarea
                      rows={2}
                      required
                      value={stageSummary}
                      onChange={(e) => setStageSummary(e.target.value)}
                      placeholder={ta.stageSummaryPlaceholder}
                      className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                    />
                  </div>

                  <div className="md:col-span-2 flex justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setShowStageForm(false)}
                    >
                      {locale === 'ar' ? 'إلغاء' : 'Cancel'}
                    </Button>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={busyAction === 'stage-approval'}
                    >
                      {busyAction === 'stage-approval'
                        ? ta.submittingBtn
                        : ta.stageSubmitBtn}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardContent className="p-0">
              {filteredApprovals.length === 0 ? (
                <EmptyState
                  title={ta.emptyQueueTitle}
                  description={ta.emptyQueueDesc}
                />
              ) : (
                <div className="divide-y divide-[#E2E8F0]">
                  {filteredApprovals.map((item) => {
                    const noteKey = `${item.source}:${item.id}`;
                    const terminal =
                      item.status === 'approved' || item.status === 'rejected';
                    const hasMoreStages =
                      item.currentStepOrder < item.totalSteps;

                    return (
                      <div key={noteKey} className="p-5 space-y-3">
                        {/* Top metadata row: flat typography with dot separators */}
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex flex-wrap items-center gap-2 text-[#475569]">
                            <span className="font-mono font-semibold text-[#0F2942] tabular-nums">
                              {item.referenceCode}
                            </span>
                            <span>·</span>
                            <span className="font-medium text-[#0F172A]">
                              {sourceLabel(item.source)}
                            </span>
                            <span>·</span>
                            <span>{ta.categoryLabels[item.category]}</span>
                            <span>·</span>
                            <span className="font-medium">
                              {priorityLabel(item.priority)}
                            </span>
                            {item.amountDisplay && (
                              <>
                                <span>·</span>
                                <span className="font-mono font-semibold text-[#0F2942] tabular-nums">
                                  {item.amountDisplay}
                                </span>
                              </>
                            )}
                          </div>

                          <div className="flex items-center gap-3 text-xs font-semibold">
                            {item.status === 'approved' && (
                              <span className="inline-flex items-center gap-1 text-[#059669]">
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                <span>{ta.statusApproved}</span>
                              </span>
                            )}
                            {item.status === 'rejected' && (
                              <span className="inline-flex items-center gap-1 text-[#B91C1C]">
                                <XCircle className="h-3.5 w-3.5 shrink-0" />
                                <span>{ta.statusRejected}</span>
                              </span>
                            )}
                            {item.status === 'blocked' && (
                              <span className="inline-flex items-center gap-1 text-[#B45309]">
                                <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                                <span>{ta.statusBlocked}</span>
                              </span>
                            )}
                            {(item.status === 'pending_approval' ||
                              item.status === 'in_review') && (
                              <span className="inline-flex items-center gap-1 text-[#0F2942]">
                                <Clock className="h-3.5 w-3.5 shrink-0 text-[#0D9488]" />
                                <span>
                                  {item.status === 'in_review'
                                    ? ta.statusInReview
                                    : ta.statusPending}
                                </span>
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Title + Summary */}
                        <div className="flex flex-col gap-1 md:flex-row md:items-start md:justify-between">
                          <div className="space-y-1">
                            <h3 className="text-sm font-semibold text-[#0F172A]">
                              {item.title}
                            </h3>
                            <p className="text-xs text-[#475569] leading-relaxed">
                              {item.summary}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => onNavigateModule(item.linkedModuleId)}
                            className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 text-xs font-semibold text-[#0D9488] hover:underline"
                          >
                            <span>{ta.inspectRecordBtn}</span>
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        {/* Stage & SLA progress metadata */}
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#64748B]">
                          <span className="inline-flex items-center gap-1">
                            <Layers className="h-3 w-3 shrink-0" />
                            <span>
                              {ta.stageProgressPrefix}{' '}
                              <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
                                {item.currentStepOrder}/{item.totalSteps}
                              </span>{' '}
                              — {ta.currentApproverLabel}:{' '}
                              <strong className="font-semibold text-[#0F172A]">
                                {item.currentStageRole}
                              </strong>
                            </span>
                          </span>
                          <span>
                            {locale === 'ar' ? 'بواسطة:' : 'Requested by:'}{' '}
                            {item.requestedBy}
                          </span>
                          {item.slaHoursRemaining !== null && (
                            <span
                              className={`font-mono tabular-nums font-semibold ${
                                item.isOverdue
                                  ? 'text-[#B91C1C]'
                                  : 'text-[#475569]'
                              }`}
                            >
                              {item.isOverdue
                                ? `${ta.slaOverdueLabel} (${Math.abs(item.slaHoursRemaining)}h)`
                                : `${item.slaHoursRemaining}${ta.slaHoursLeft}`}
                            </span>
                          )}
                        </div>

                        {/* Multi-stage step trail for custom workflows */}
                        {item.steps && item.steps.length > 1 && (
                          <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#475569]">
                            {item.steps.map((step, sIdx) => (
                              <div
                                key={step.stepOrder}
                                className="inline-flex items-center gap-1.5"
                              >
                                {step.completedAt ? (
                                  <CheckCircle2 className="h-3.5 w-3.5 text-[#059669]" />
                                ) : (
                                  <Clock className="h-3.5 w-3.5 text-[#94A3B8]" />
                                )}
                                <span
                                  className={
                                    step.stepOrder === item.currentStepOrder &&
                                    !terminal
                                      ? 'font-semibold text-[#0F2942]'
                                      : ''
                                  }
                                >
                                  {step.stepOrder}.{' '}
                                  {locale === 'ar' ? step.roleLabelAr : step.roleLabel}
                                </span>
                                {sIdx < item.steps!.length - 1 && (
                                  <ArrowRight className="h-3 w-3 text-[#CBD5E1] rtl:rotate-180" />
                                )}
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Gate blockers notice */}
                        {item.blockerReasons.length > 0 && (
                          <div className="rounded-lg bg-[#FFFBEB] px-3 py-2 text-xs text-[#92400E]">
                            <span className="font-semibold">
                              {ta.statusBlocked}:{' '}
                            </span>
                            {item.blockerReasons.join(' · ')}
                          </div>
                        )}

                        {item.reviewerNote && (
                          <div className="text-xs text-[#475569]">
                            <strong className="font-semibold text-[#0F172A]">
                              {locale === 'ar' ? 'ملاحظة القرار:' : 'Decision Note:'}
                            </strong>{' '}
                            {item.reviewerNote}
                          </div>
                        )}

                        {/* Interactive Decision Controls */}
                        {!terminal && (
                          <div className="flex flex-col gap-2 pt-2 border-t border-[#F1F5F9] lg:flex-row lg:items-center lg:justify-between">
                            <input
                              type="text"
                              value={decisionNotes[noteKey] ?? ''}
                              onChange={(e) =>
                                setDecisionNotes((prev) => ({
                                  ...prev,
                                  [noteKey]: e.target.value,
                                }))
                              }
                              aria-label={ta.decisionNoteLabel}
                              placeholder={ta.decisionNotePlaceholder}
                              className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs text-[#0F172A] placeholder:text-[#94A3B8] lg:max-w-md"
                            />

                            <div className="flex flex-wrap items-center gap-2">
                              {item.status !== 'blocked' && hasMoreStages && (
                                <Button
                                  type="button"
                                  size="sm"
                                  onClick={() =>
                                    handleDecision(item, 'advance_stage')
                                  }
                                  disabled={busyAction !== null}
                                  className="whitespace-nowrap shrink-0"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  <span>{ta.advanceStageBtn}</span>
                                </Button>
                              )}
                              {item.status !== 'blocked' && !hasMoreStages && (
                                <Button
                                  type="button"
                                  size="sm"
                                  onClick={() => handleDecision(item, 'approve')}
                                  disabled={busyAction !== null}
                                  className="whitespace-nowrap shrink-0 bg-[#0D9488] hover:bg-[#0F766E] text-white"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  <span>{ta.approveBtn}</span>
                                </Button>
                              )}
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => handleDecision(item, 'reject')}
                                disabled={busyAction !== null}
                                className="whitespace-nowrap shrink-0 border-[#FECACA] text-[#B91C1C] hover:bg-[#FEF2F2]"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                <span>{ta.rejectBtn}</span>
                              </Button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 2: OPERATIONAL TASK ASSIGNMENTS */}
      {activeTab === 'tasks' && snapshot && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white p-1">
              {(
                [
                  { id: 'all', label: ta.filterAll },
                  { id: 'open', label: ta.filterTasksOpen },
                  { id: 'overdue', label: ta.filterTasksOverdue },
                  { id: 'completed', label: ta.filterTasksDone },
                ] as Array<{ id: TaskFilter; label: string }>
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setTaskFilter(f.id)}
                  className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-xs font-medium ${
                    taskFilter === f.id
                      ? 'bg-[#0F2942] text-white'
                      : 'text-[#475569] hover:bg-[#F8FAFC]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <Button
              type="button"
              size="sm"
              variant={showTaskForm ? 'outline' : 'default'}
              onClick={() => setShowTaskForm((v) => !v)}
              className="whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{ta.createTaskTitle}</span>
            </Button>
          </div>

          {showTaskForm && (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">{ta.createTaskTitle}</CardTitle>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={handleCreateTask}
                  className="grid grid-cols-1 gap-3 md:grid-cols-3"
                >
                  <div className="md:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-[#334155]">
                      {ta.taskTitleLabel}
                    </label>
                    <input
                      type="text"
                      required
                      value={taskTitle}
                      onChange={(e) => setTaskTitle(e.target.value)}
                      placeholder={ta.taskTitlePlaceholder}
                      className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#334155]">
                      {ta.taskDueDateLabel}
                    </label>
                    <input
                      type="date"
                      required
                      value={taskDueDate}
                      onChange={(e) => setTaskDueDate(e.target.value)}
                      className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#334155]">
                      {ta.taskAssigneeLabel}
                    </label>
                    <input
                      type="text"
                      required
                      value={taskAssignee}
                      onChange={(e) => setTaskAssignee(e.target.value)}
                      placeholder={ta.taskAssigneePlaceholder}
                      className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#334155]">
                      {ta.taskRoleLabel}
                    </label>
                    <input
                      type="text"
                      value={taskRole}
                      onChange={(e) => setTaskRole(e.target.value)}
                      className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#334155]">
                        {ta.taskCategoryLabel}
                      </label>
                      <select
                        value={taskCategory}
                        onChange={(e) =>
                          setTaskCategory(e.target.value as WorkflowDomainCategory)
                        }
                        className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                      >
                        {CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {ta.categoryLabels[c]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#334155]">
                        {ta.taskPriorityLabel}
                      </label>
                      <select
                        value={taskPriority}
                        onChange={(e) =>
                          setTaskPriority(e.target.value as WorkflowPriority)
                        }
                        className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                      >
                        {PRIORITIES.map((p) => (
                          <option key={p} value={p}>
                            {priorityLabel(p)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#334155]">
                      {ta.taskRefLabel}
                    </label>
                    <input
                      type="text"
                      value={taskRef}
                      onChange={(e) => setTaskRef(e.target.value)}
                      placeholder="INQ-2026-001"
                      className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-[#334155]">
                      {ta.taskNotesLabel}
                    </label>
                    <input
                      type="text"
                      value={taskNotes}
                      onChange={(e) => setTaskNotes(e.target.value)}
                      className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                    />
                  </div>

                  <div className="md:col-span-3 flex justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setShowTaskForm(false)}
                    >
                      {locale === 'ar' ? 'إلغاء' : 'Cancel'}
                    </Button>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={busyAction === 'create-task'}
                    >
                      {ta.createTaskBtn}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardContent className="p-0">
              {filteredTasks.length === 0 ? (
                <EmptyState title={ta.emptyQueueTitle} />
              ) : (
                <div className="divide-y divide-[#E2E8F0]">
                  {filteredTasks.map((task) => {
                    const statusLabel =
                      task.status === 'completed'
                        ? ta.taskStatusCompleted
                        : task.status === 'in_progress'
                          ? ta.taskStatusInProgress
                          : task.status === 'blocked'
                            ? ta.taskStatusBlocked
                            : ta.taskStatusOpen;

                    return (
                      <div
                        key={task.id}
                        className="flex flex-col gap-3 p-5 lg:flex-row lg:items-center lg:justify-between"
                      >
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-[#475569]">
                            <span className="font-mono font-semibold text-[#0F2942] tabular-nums">
                              {task.taskCode}
                            </span>
                            <span>·</span>
                            <span className="font-mono text-[#475569]">
                              {task.linkedRecordRef}
                            </span>
                            <span>·</span>
                            <span>{ta.categoryLabels[task.category]}</span>
                            <span>·</span>
                            <span
                              className={`font-semibold ${
                                task.priority === 'urgent' ||
                                task.priority === 'high'
                                  ? 'text-[#B45309]'
                                  : 'text-[#475569]'
                              }`}
                            >
                              {priorityLabel(task.priority)}
                            </span>
                            {task.isOverdue && (
                              <>
                                <span>·</span>
                                <span className="font-semibold text-[#B91C1C]">
                                  {ta.overdueStamp}
                                </span>
                              </>
                            )}
                            {task.escalatedAt && (
                              <>
                                <span>·</span>
                                <span className="font-semibold text-[#B45309]">
                                  {ta.escalatedStamp}
                                </span>
                              </>
                            )}
                          </div>

                          <div className="text-sm font-semibold text-[#0F172A]">
                            {task.title}
                          </div>

                          <div className="flex flex-wrap items-center gap-3 text-xs text-[#64748B]">
                            <span>
                              {task.assigneeName} ({task.assigneeRole})
                            </span>
                            <span>·</span>
                            <span className="font-mono tabular-nums">
                              {ta.taskDueDateLabel}: {task.dueDate}
                            </span>
                            <span>·</span>
                            <span
                              className={`font-semibold ${
                                task.status === 'completed'
                                  ? 'text-[#059669]'
                                  : 'text-[#0F2942]'
                              }`}
                            >
                              {statusLabel}
                            </span>
                          </div>
                          {task.notes && (
                            <p className="text-xs text-[#64748B]">{task.notes}</p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {task.status === 'open' && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                handleUpdateTaskStatus(task.id, 'in_progress')
                              }
                              disabled={busyAction === `task:${task.id}`}
                              className="whitespace-nowrap shrink-0"
                            >
                              {ta.markInProgressBtn}
                            </Button>
                          )}
                          {task.status !== 'completed' ? (
                            <Button
                              type="button"
                              size="sm"
                              onClick={() =>
                                handleUpdateTaskStatus(task.id, 'completed')
                              }
                              disabled={busyAction === `task:${task.id}`}
                              className="whitespace-nowrap shrink-0 bg-[#0D9488] hover:bg-[#0F766E] text-white"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>{ta.markCompleteBtn}</span>
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                handleUpdateTaskStatus(task.id, 'open')
                              }
                              disabled={busyAction === `task:${task.id}`}
                              className="whitespace-nowrap shrink-0"
                            >
                              {ta.reopenBtn}
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 3: CONFIGURABLE MULTI-STAGE WORKFLOW RULES */}
      {activeTab === 'rules' && snapshot && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button
              type="button"
              size="sm"
              variant={showRuleForm ? 'outline' : 'default'}
              onClick={() => setShowRuleForm((v) => !v)}
              className="whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{ta.createRuleTitle}</span>
            </Button>
          </div>

          {showRuleForm && (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">{ta.createRuleTitle}</CardTitle>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={handleCreateRule}
                  className="grid grid-cols-1 gap-3 md:grid-cols-2"
                >
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#334155]">
                      {ta.ruleNameLabel}
                    </label>
                    <input
                      type="text"
                      required
                      value={ruleName}
                      onChange={(e) => setRuleName(e.target.value)}
                      placeholder={ta.ruleNamePlaceholder}
                      className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#334155]">
                      {ta.taskCategoryLabel}
                    </label>
                    <select
                      value={ruleCategory}
                      onChange={(e) =>
                        setRuleCategory(e.target.value as WorkflowDomainCategory)
                      }
                      className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {ta.categoryLabels[c]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="md:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-[#334155]">
                      {ta.ruleConditionLabel}
                    </label>
                    <input
                      type="text"
                      required
                      value={ruleCondition}
                      onChange={(e) => setRuleCondition(e.target.value)}
                      placeholder={ta.ruleConditionPlaceholder}
                      className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#334155]">
                      {ta.ruleFirstRoleLabel}
                    </label>
                    <input
                      type="text"
                      required
                      value={ruleFirstRole}
                      onChange={(e) => setRuleFirstRole(e.target.value)}
                      className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#334155]">
                        {ta.ruleSecondRoleLabel}
                      </label>
                      <input
                        type="text"
                        value={ruleSecondRole}
                        onChange={(e) => setRuleSecondRole(e.target.value)}
                        className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#334155]">
                        {ta.ruleSlaLabel}
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={720}
                        value={ruleSlaHours}
                        onChange={(e) => setRuleSlaHours(e.target.value)}
                        className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                      />
                    </div>
                  </div>
                  <div className="md:col-span-2 flex justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setShowRuleForm(false)}
                    >
                      {locale === 'ar' ? 'إلغاء' : 'Cancel'}
                    </Button>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={busyAction === 'create-rule'}
                    >
                      {ta.createRuleBtn}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardContent className="p-0 divide-y divide-[#E2E8F0]">
              {snapshot.rules.map((rule) => (
                <div key={rule.id} className="p-5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-semibold text-[#0F2942]">
                        {rule.code}
                      </span>
                      <span className="text-[#94A3B8]">·</span>
                      <span className="text-[#475569]">
                        {ta.categoryLabels[rule.category]}
                      </span>
                      <span className="text-[#94A3B8]">·</span>
                      <span
                        className={`font-semibold ${
                          rule.enabled ? 'text-[#059669]' : 'text-[#64748B]'
                        }`}
                      >
                        {rule.enabled ? ta.ruleActive : ta.rulePaused}
                      </span>
                    </div>

                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => handleToggleRule(rule.id, rule.enabled)}
                      disabled={busyAction === `rule:${rule.id}`}
                      className="whitespace-nowrap shrink-0"
                    >
                      {rule.enabled ? (
                        <Pause className="h-3.5 w-3.5" />
                      ) : (
                        <Play className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {rule.enabled ? ta.pauseRuleBtn : ta.enableRuleBtn}
                      </span>
                    </Button>
                  </div>

                  <div className="text-sm font-semibold text-[#0F172A]">
                    {locale === 'ar' ? rule.nameAr : rule.name}
                  </div>
                  <p className="text-xs text-[#475569] leading-relaxed">
                    {locale === 'ar'
                      ? rule.triggerConditionAr
                      : rule.triggerCondition}
                  </p>

                  <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#64748B] pt-1">
                    {rule.steps.map((step) => (
                      <span key={step.stepOrder} className="font-medium">
                        {ta.stageProgressPrefix} {step.stepOrder}:{' '}
                        <strong className="text-[#0F172A]">
                          {locale === 'ar' ? step.roleLabelAr : step.roleLabel}
                        </strong>{' '}
                        <span className="font-mono tabular-nums">
                          ({step.slaHours}h SLA)
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 4: IMMUTABLE DECISION AUDIT LOG */}
      {activeTab === 'audit' && snapshot && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-[#0F2942]" />
              <CardTitle className="text-sm">{ta.auditTitle}</CardTitle>
            </div>
            <CardDescription>{snapshot.prototypeNotice}</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {snapshot.auditEvents.length === 0 ? (
              <EmptyState title={ta.auditEmpty} />
            ) : (
              <div className="divide-y divide-[#E2E8F0]">
                {snapshot.auditEvents.map((ev) => (
                  <div key={ev.id} className="px-5 py-3.5 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-semibold text-[#0F2942]">
                          {ev.referenceCode}
                        </span>
                        <span className="text-[#94A3B8]">·</span>
                        <span className="font-medium text-[#334155]">
                          {ev.actorLabel}
                        </span>
                        <span className="text-[#94A3B8]">·</span>
                        <span className="font-mono text-[11px] text-[#64748B]">
                          {ev.eventType}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                        {formatTimestamp(ev.timestampIso)}
                      </span>
                    </div>
                    <p className="text-xs text-[#0F172A]">{ev.summary}</p>
                    {ev.decisionNote && (
                      <p className="text-[11px] text-[#475569]">
                        Note: {ev.decisionNote}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
