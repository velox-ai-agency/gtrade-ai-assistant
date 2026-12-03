import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Download,
  FileCheck2,
  RefreshCw,
  ShieldCheck,
  UserCog,
} from 'lucide-react';
import { getTranslations } from '../../i18n';
import {
  attestAuditSnapshotRequest,
  fetchPhase08Snapshot,
  generatePhase08AdvisoryRequest,
  verifyAuditChainRequest,
} from '../../services/phase08Service';
import { Locale } from '../../types/domain';
import { DataClassificationMode, ScopedRecordRef } from '../../types/hermes';
import { ModuleId } from '../../types/navigation';
import {
  AuditChainVerificationResult,
  GovernanceAuditEvent,
  Phase08AiAdvisory,
  Phase08Snapshot,
} from '../../types/phase08';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { EmptyState } from '../ui/states';

interface AuditLogsPageProps {
  locale: Locale;
  dataScope: DataClassificationMode;
  onNavigateModule: (moduleId: ModuleId) => void;
  onScopeChange?: (scope: ScopedRecordRef) => void;
}

type AuditFilter = 'all' | 'rbac_security' | 'ai_approvals' | 'ops_finance';

function safeCsvCell(value: string | number): string {
  const str = String(value);
  const formulaSafe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${formulaSafe.replace(/"/g, '""')}"`;
}

export function AuditLogsPage({
  locale,
  dataScope,
  onNavigateModule,
  onScopeChange,
}: AuditLogsPageProps) {
  const t = getTranslations(locale);
  const p = t.phase08;
  const dismissLabel = t.supplyChain.dismissBtn;

  const [snapshot, setSnapshot] = useState<Phase08Snapshot | null>(null);
  const [chainCheck, setChainCheck] =
    useState<AuditChainVerificationResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [advisory, setAdvisory] = useState<Phase08AiAdvisory | null>(null);

  const [filterMode, setFilterMode] = useState<AuditFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAttestForm, setShowAttestForm] = useState(false);

  const [attestActor, setAttestActor] = useState('H. AbulNaga');
  const [attestSummary, setAttestSummary] = useState('');

  const loadSnapshot = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const next = await fetchPhase08Snapshot();
      setSnapshot(next);
      setChainCheck(next.chainVerification);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to load audit logs.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSnapshot();
  }, []);

  const filteredEvents = useMemo<GovernanceAuditEvent[]>(() => {
    if (!snapshot) return [];
    const q = searchQuery.trim().toLowerCase();
    return snapshot.auditEvents.filter((evt) => {
      if (
        filterMode === 'rbac_security' &&
        evt.category !== 'rbac_change' &&
        evt.category !== 'user_lifecycle' &&
        evt.category !== 'system_security'
      ) {
        return false;
      }
      if (
        filterMode === 'ai_approvals' &&
        evt.category !== 'ai_proposal' &&
        evt.category !== 'approval_decision'
      ) {
        return false;
      }
      if (
        filterMode === 'ops_finance' &&
        evt.category !== 'finance_control' &&
        evt.category !== 'compliance_trace'
      ) {
        return false;
      }
      if (!q) return true;
      return (
        evt.eventCode.toLowerCase().includes(q) ||
        evt.actorName.toLowerCase().includes(q) ||
        evt.action.toLowerCase().includes(q) ||
        evt.targetEntity.toLowerCase().includes(q) ||
        evt.summary.toLowerCase().includes(q)
      );
    });
  }, [snapshot, filterMode, searchQuery]);

  useEffect(() => {
    if (!onScopeChange || !snapshot) return;
    onScopeChange({
      recordType: 'workspace',
      recordId: `audit:seq-${snapshot.chainVerification.totalChainedEvents}`,
      taskType: 'workspace_assist',
      screenName: p.auditTitle,
      label: `${p.auditTitle} (${snapshot.summary.totalAuditEventsCount})`,
      openDraftSnapshot: {
        chainIntact: snapshot.chainVerification.chainIntact,
        verifiedCount: snapshot.chainVerification.verifiedCount,
        totalAuditEvents: snapshot.summary.totalAuditEventsCount,
      },
    });
  }, [onScopeChange, snapshot, p.auditTitle]);

  const handleVerifyChain = async () => {
    setBusyAction('verify');
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const res = await verifyAuditChainRequest();
      setChainCheck(res);
      setStatusNotice(
        `${res.chainIntact ? p.chainIntactLabel : p.chainBrokenLabel} · ${res.verifiedCount}/${res.totalChainedEvents}`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to verify cryptographic audit chain.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleAttestSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusyAction('attest');
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const next = await attestAuditSnapshotRequest({
        actorName: attestActor,
        summary: attestSummary,
        moduleId: 'audit_logs',
      });
      setSnapshot(next);
      setChainCheck(next.chainVerification);
      setAttestSummary('');
      setShowAttestForm(false);
      setStatusNotice(
        `${next.chainVerification.verifiedCount} · ${next.chainVerification.headHash.slice(0, 16)}`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to append audit attestation.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportCsv = () => {
    if (filteredEvents.length === 0) return;
    const header = [
      'Event Code',
      'Timestamp',
      'Actor',
      'Actor Role',
      'Category',
      'Severity',
      'Module',
      'Action',
      'Target',
      'Summary',
      'Stream',
      'SHA256 Entry Hash',
    ]
      .map(safeCsvCell)
      .join(',');

    const rows = filteredEvents.map((e) =>
      [
        e.eventCode,
        e.timestamp,
        e.actorName,
        e.actorRole,
        e.category,
        e.severity,
        e.moduleId,
        e.action,
        e.targetEntity,
        e.summary,
        e.sourceStream,
        e.entryHash || 'workflow-stream',
      ]
        .map(safeCsvCell)
        .join(',')
    );

    const blob = new Blob([[header, ...rows].join('\n')], {
      type: 'text/csv;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `smart-ai-trader-audit-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleRunAdvisor = async () => {
    setBusyAction('advisor');
    setErrorMsg(null);
    try {
      const res = await generatePhase08AdvisoryRequest('audit_logs', dataScope);
      setAdvisory(res);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to run audit advisor.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1 max-w-3xl">
          <h1 className="text-xl font-bold tracking-tight text-[#0F172A]">
            {p.auditTitle}
          </h1>
          <p className="text-xs leading-relaxed text-[#475569]">
            {p.auditSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="default"
            size="sm"
            className="whitespace-nowrap shrink-0"
            disabled={busyAction === 'verify'}
            onClick={handleVerifyChain}
          >
            <ShieldCheck className="h-3.5 w-3.5 me-1.5" />
            {p.verifyChainBtn}
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="whitespace-nowrap shrink-0"
            onClick={() => setShowAttestForm((v) => !v)}
          >
            <FileCheck2 className="h-3.5 w-3.5 me-1.5" />
            {p.attestSnapshotBtn}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="whitespace-nowrap shrink-0"
            disabled={filteredEvents.length === 0}
            onClick={handleExportCsv}
          >
            <Download className="h-3.5 w-3.5 me-1.5" />
            {p.exportAuditCsvBtn}
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="whitespace-nowrap shrink-0"
            disabled={busyAction === 'advisor'}
            onClick={handleRunAdvisor}
          >
            <Bot className="h-3.5 w-3.5 me-1.5" />
            {busyAction === 'advisor' ? p.advisorRunning : p.runAdvisorBtn}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="whitespace-nowrap shrink-0"
            onClick={() => onNavigateModule('users_permissions')}
          >
            <UserCog className="h-3.5 w-3.5 me-1.5" />
            {p.usersTitle.split(',')[0]}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="whitespace-nowrap shrink-0"
            disabled={loading}
            onClick={loadSnapshot}
          >
            <RefreshCw className="h-3.5 w-3.5 me-1.5" />
            {p.refreshBtn}
          </Button>
        </div>
      </div>

      {/* Feedback banners */}
      {errorMsg && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#991B1B]">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-[11px] font-semibold underline shrink-0"
          >
            {dismissLabel}
          </button>
        </div>
      )}

      {statusNotice && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2.5 text-xs text-[#065F46]">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span className="font-mono">{statusNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            className="text-[11px] font-semibold underline shrink-0"
          >
            {dismissLabel}
          </button>
        </div>
      )}

      {/* KPI Strip */}
      {snapshot && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            {
              label: p.kpiTotalEvents,
              value: String(snapshot.summary.totalAuditEventsCount),
              tone: 'text-[#0F2942]',
            },
            {
              label: p.kpiChainedVerified,
              value: String(snapshot.chainVerification.verifiedCount),
              tone: snapshot.chainVerification.chainIntact
                ? 'text-[#059669]'
                : 'text-[#DC2626]',
            },
            {
              label: p.kpiSecurityWarnings,
              value: String(snapshot.summary.criticalSecurityEventsCount),
              tone:
                snapshot.summary.criticalSecurityEventsCount > 0
                  ? 'text-[#D97706]'
                  : 'text-[#0F172A]',
            },
            {
              label: p.kpiAiReceipts,
              value: String(snapshot.summary.aiProposedActionsCount),
              tone: 'text-[#0D9488]',
            },
          ].map((k) => (
            <Card key={k.label}>
              <CardContent className="px-4 py-3.5">
                <div className="text-[11px] font-medium text-[#64748B]">
                  {k.label}
                </div>
                <div
                  className={`mt-1 text-2xl font-bold tabular-nums tracking-tight ${k.tone}`}
                >
                  {k.value}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Cryptographic Seal Status Bar */}
      {chainCheck && (
        <Card>
          <CardContent className="px-4 py-3 flex flex-col gap-2 md:flex-row md:items-center md:justify-between text-xs">
            <div className="flex items-center gap-2.5">
              <ShieldCheck
                className={`h-4 w-4 shrink-0 ${
                  chainCheck.chainIntact ? 'text-[#059669]' : 'text-[#DC2626]'
                }`}
              />
              <span
                className={`font-semibold ${
                  chainCheck.chainIntact ? 'text-[#059669]' : 'text-[#DC2626]'
                }`}
              >
                {chainCheck.chainIntact
                  ? p.chainIntactLabel
                  : p.chainBrokenLabel}
              </span>
              <span aria-hidden="true" className="text-[#94A3B8]">
                ·
              </span>
              <span className="font-mono tabular-nums text-[#475569]">
                {chainCheck.verifiedCount} / {chainCheck.totalChainedEvents}
              </span>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-[#64748B] font-mono">
              <span>{p.headHashLabel}:</span>
              <span className="text-[#0F172A] tabular-nums">
                {chainCheck.headHash.slice(0, 28)}...
              </span>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Read-Only Governance Advisory */}
      {advisory && (
        <Card>
          <CardContent className="p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-[#0F2942]">
                <Bot className="h-4 w-4 text-[#0D9488]" />
                <span>{p.runAdvisorBtn}</span>
              </div>
              <span className="font-mono text-[11px] text-[#64748B]">
                {advisory.providerLabel}
              </span>
            </div>
            <p className="text-[#0F172A] leading-relaxed">{advisory.summary}</p>
            {advisory.risks.length > 0 && (
              <ul className="list-disc ps-4 space-y-0.5 text-[#991B1B]">
                {advisory.risks.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            )}
            {advisory.recommendations.length > 0 && (
              <ul className="list-disc ps-4 space-y-0.5 text-[#334155]">
                {advisory.recommendations.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      {/* Signed Attestation Form */}
      {showAttestForm && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{p.attestTitle}</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleAttestSubmit}
              className="grid grid-cols-1 gap-3 md:grid-cols-3"
            >
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.attestActorLabel}
                </label>
                <input
                  type="text"
                  required
                  value={attestActor}
                  onChange={(e) => setAttestActor(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div className="md:col-span-2">
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.attestSummaryLabel}
                </label>
                <input
                  type="text"
                  required
                  value={attestSummary}
                  onChange={(e) => setAttestSummary(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div className="md:col-span-3 flex items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowAttestForm(false)}
                >
                  {p.cancelBtn}
                </Button>
                <Button
                  type="submit"
                  variant="default"
                  size="sm"
                  disabled={busyAction === 'attest'}
                >
                  {p.submitAttestBtn}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Audit Stream Table */}
      <Card>
        <CardContent className="p-3.5 space-y-3">
          <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#F1F5F9] p-1">
              {(
                [
                  ['all', p.filterAllEvents],
                  ['rbac_security', p.filterRbacSecurity],
                  ['ai_approvals', p.filterAiProposals],
                  ['ops_finance', p.filterOpsFinance],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFilterMode(id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    filterMode === id
                      ? 'bg-white text-[#0F172A] shadow-sm'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={p.searchPlaceholder}
              className="w-full lg:w-72 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs text-[#0F172A]"
            />
          </div>

          {loading && !snapshot ? (
            <div className="space-y-2 py-4">
              <div className="h-9 w-full animate-pulse rounded bg-[#F1F5F9]" />
              <div className="h-9 w-full animate-pulse rounded bg-[#F1F5F9]" />
            </div>
          ) : filteredEvents.length === 0 ? (
            <EmptyState title={p.auditTitle} description={p.emptyAudit} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-start text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] text-[11px] font-semibold text-[#64748B]">
                    <th className="py-2 px-2.5 text-start whitespace-nowrap">
                      {p.colEventCode}
                    </th>
                    <th className="py-2 px-2.5 text-start whitespace-nowrap">
                      {p.colTimestamp}
                    </th>
                    <th className="py-2 px-2.5 text-start whitespace-nowrap">
                      {p.colActor}
                    </th>
                    <th className="py-2 px-2.5 text-start whitespace-nowrap">
                      {p.colAction}
                    </th>
                    <th className="py-2 px-2.5 text-start whitespace-nowrap">
                      {p.colHashSeal}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {filteredEvents.map((evt) => (
                    <tr
                      key={evt.id}
                      className="align-top transition-colors hover:bg-[#F8FAFC]"
                    >
                      <td className="py-2.5 px-2.5 font-mono font-semibold text-[#0F2942] whitespace-nowrap tabular-nums">
                        {evt.eventCode}
                      </td>
                      <td className="py-2.5 px-2.5 font-mono text-[11px] text-[#64748B] whitespace-nowrap tabular-nums">
                        {evt.timestamp.replace('T', ' ').slice(0, 19)}
                      </td>
                      <td className="py-2.5 px-2.5">
                        <div className="font-medium text-[#0F172A]">
                          {evt.actorName}
                        </div>
                        <div className="text-[11px] text-[#64748B]">
                          {evt.actorRole}
                        </div>
                      </td>
                      <td className="py-2.5 px-2.5 max-w-md">
                        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                          <span
                            className={`font-semibold ${
                              evt.severity === 'critical'
                                ? 'text-[#DC2626]'
                                : evt.severity === 'warning'
                                  ? 'text-[#D97706]'
                                  : 'text-[#0F2942]'
                            }`}
                          >
                            {evt.action}
                          </span>
                          <span aria-hidden="true" className="text-[#94A3B8]">
                            ·
                          </span>
                          <span className="text-[#334155]">
                            {evt.targetEntity}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-[#475569]">
                          {evt.summary}
                        </p>
                      </td>
                      <td className="py-2.5 px-2.5 font-mono text-[11px] text-[#64748B] whitespace-nowrap tabular-nums">
                        {evt.sourceStream === 'governance_chain' && evt.entryHash
                          ? `SHA256:${evt.entryHash.slice(0, 12)}`
                          : 'Workflow Stream'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
