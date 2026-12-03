import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  KeyRound,
  RefreshCw,
  ScrollText,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { getTranslations } from '../../i18n';
import {
  fetchPhase08Snapshot,
  generatePhase08AdvisoryRequest,
  inviteErpUserRequest,
  updateErpUserRequest,
  updateRoleDefinitionRequest,
} from '../../services/phase08Service';
import { Locale } from '../../types/domain';
import { DataClassificationMode, ScopedRecordRef } from '../../types/hermes';
import { ModuleId } from '../../types/navigation';
import {
  AiExecutionCeiling,
  ErpUserAccount,
  ErpUserStatus,
  Phase08AiAdvisory,
  Phase08Snapshot,
} from '../../types/phase08';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { EmptyState } from '../ui/states';

interface UsersPermissionsPageProps {
  locale: Locale;
  dataScope: DataClassificationMode;
  onNavigateModule: (moduleId: ModuleId) => void;
  onScopeChange?: (scope: ScopedRecordRef) => void;
}

type UserFilter = 'all' | ErpUserStatus;

export function UsersPermissionsPage({
  locale,
  dataScope,
  onNavigateModule,
  onScopeChange,
}: UsersPermissionsPageProps) {
  const t = getTranslations(locale);
  const p = t.phase08;
  const dismissLabel = t.supplyChain.dismissBtn;

  const [snapshot, setSnapshot] = useState<Phase08Snapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [advisory, setAdvisory] = useState<Phase08AiAdvisory | null>(null);

  const [filterMode, setFilterMode] = useState<UserFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showInviteForm, setShowInviteForm] = useState(false);

  // Selected user & role editor states
  const [selectedUserId, setSelectedUserId] = useState('');
  const [selectedRoleId, setSelectedRoleId] = useState('super_admin');
  const [editRoleLimit, setEditRoleLimit] = useState<string>('');
  const [editRolePerms, setEditRolePerms] = useState<string[]>([]);

  // Invite form state
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [title, setTitle] = useState('Export Logistics Coordinator');
  const [department, setDepartment] = useState('Export Operations');
  const [inviteRoleId, setInviteRoleId] = useState('packhouse_ops_lead');
  const [inviteBranches, setInviteBranches] = useState<string[]>([
    'Cairo Head Office',
  ]);
  const [inviteAiCeiling, setInviteAiCeiling] =
    useState<AiExecutionCeiling>('draft_proposals');
  const [inviteMfa, setInviteMfa] = useState(true);

  const hydrateRoleEditor = (next: Phase08Snapshot, roleIdToLoad: string) => {
    const role = next.roles.find((r) => r.id === roleIdToLoad) ?? next.roles[0];
    if (role) {
      setSelectedRoleId(role.id);
      setEditRoleLimit(
        role.approvalLimitUsd === null ? '' : String(role.approvalLimitUsd)
      );
      setEditRolePerms([...role.permissions]);
    }
  };

  const loadSnapshot = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const next = await fetchPhase08Snapshot();
      setSnapshot(next);
      if (
        next.users.length > 0 &&
        !next.users.some((u) => u.id === selectedUserId)
      ) {
        setSelectedUserId(next.users[0].id);
      }
      hydrateRoleEditor(next, selectedRoleId);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to load users and permissions governance.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSnapshot();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredUsers = useMemo(() => {
    if (!snapshot) return [];
    const q = searchQuery.trim().toLowerCase();
    return snapshot.users.filter((u) => {
      if (filterMode !== 'all' && u.status !== filterMode) return false;
      if (!q) return true;
      return (
        u.userCode.toLowerCase().includes(q) ||
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.roleName.toLowerCase().includes(q) ||
        u.department.toLowerCase().includes(q)
      );
    });
  }, [snapshot, filterMode, searchQuery]);

  const activeUser = useMemo<ErpUserAccount | null>(() => {
    if (!snapshot || snapshot.users.length === 0) return null;
    return (
      snapshot.users.find((u) => u.id === selectedUserId) ??
      filteredUsers[0] ??
      snapshot.users[0]
    );
  }, [snapshot, selectedUserId, filteredUsers]);

  const activeRole = useMemo(() => {
    if (!snapshot) return null;
    return (
      snapshot.roles.find((r) => r.id === selectedRoleId) ??
      snapshot.roles[0] ??
      null
    );
  }, [snapshot, selectedRoleId]);

  useEffect(() => {
    if (!onScopeChange || !activeUser) return;
    onScopeChange({
      recordType: 'workspace',
      recordId: `rbac:${activeUser.userCode}`,
      taskType: 'workspace_assist',
      screenName: p.usersTitle,
      label: `${activeUser.userCode} · ${activeUser.fullName}`,
      openDraftSnapshot: {
        userCode: activeUser.userCode,
        roleId: activeUser.roleId,
        status: activeUser.status,
        mfaEnabled: activeUser.mfaEnabled,
        aiExecutionCeiling: activeUser.aiExecutionCeiling,
      },
    });
  }, [onScopeChange, activeUser, p.usersTitle]);

  const ceilingLabel = (ceiling: AiExecutionCeiling) => {
    if (ceiling === 'read_only') return p.ceilingReadOnly;
    if (ceiling === 'requires_human_approval') return p.ceilingHumanApproval;
    return p.ceilingDraftOnly;
  };

  const statusLabel = (st: ErpUserStatus) => {
    if (st === 'active') return p.statusActive;
    if (st === 'invited') return p.statusInvited;
    return p.statusSuspended;
  };

  const statusTone = (st: ErpUserStatus) => {
    if (st === 'active') return 'text-[#059669]';
    if (st === 'suspended') return 'text-[#DC2626]';
    return 'text-[#D97706]';
  };

  const handleToggleInviteBranch = (branch: string) => {
    setInviteBranches((prev) =>
      prev.includes(branch)
        ? prev.length > 1
          ? prev.filter((b) => b !== branch)
          : prev
        : [...prev, branch]
    );
  };

  const handleInviteSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusyAction('invite');
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const res = await inviteErpUserRequest({
        fullName,
        email,
        title,
        department,
        roleId: inviteRoleId,
        assignedBranches: inviteBranches,
        aiExecutionCeiling: inviteAiCeiling,
        mfaEnabled: inviteMfa,
      });
      setSnapshot(res.snapshot);
      setSelectedUserId(res.user.id);
      setShowInviteForm(false);
      setFullName('');
      setEmail('');
      setStatusNotice(`${res.user.userCode} · ${res.user.email}`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to invite user.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleUpdateUser = async (
    userId: string,
    patch: {
      roleId?: string;
      status?: ErpUserStatus;
      aiExecutionCeiling?: AiExecutionCeiling;
      mfaEnabled?: boolean;
    }
  ) => {
    setBusyAction(`user:${userId}`);
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const res = await updateErpUserRequest(userId, patch);
      setSnapshot(res.snapshot);
      setStatusNotice(`${res.user.userCode} · ${statusLabel(res.user.status)}`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to update user.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleSelectRole = (roleId: string) => {
    if (!snapshot) return;
    hydrateRoleEditor(snapshot, roleId);
  };

  const handleTogglePermission = (perm: string) => {
    setEditRolePerms((prev) =>
      prev.includes(perm) ? prev.filter((x) => x !== perm) : [...prev, perm]
    );
  };

  const handleSaveRolePolicy = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeRole) return;
    setBusyAction('role_save');
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const parsedLimit =
        editRoleLimit.trim() === '' ? null : Number(editRoleLimit);
      const res = await updateRoleDefinitionRequest(activeRole.id, {
        permissions: editRolePerms,
        approvalLimitUsd: parsedLimit,
      });
      setSnapshot(res.snapshot);
      hydrateRoleEditor(res.snapshot, res.role.id);
      setStatusNotice(`${res.role.code} · ${res.role.permissions.length}`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to update role policy.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunAdvisor = async () => {
    setBusyAction('advisor');
    setErrorMsg(null);
    try {
      const res = await generatePhase08AdvisoryRequest(
        'users_permissions',
        dataScope
      );
      setAdvisory(res);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to run RBAC governance advisor.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1 max-w-3xl">
          <h1 className="text-xl font-bold tracking-tight text-[#0F172A]">
            {p.usersTitle}
          </h1>
          <p className="text-xs leading-relaxed text-[#475569]">
            {p.usersSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="default"
            size="sm"
            className="whitespace-nowrap shrink-0"
            onClick={() => setShowInviteForm((v) => !v)}
          >
            <UserPlus className="h-3.5 w-3.5 me-1.5" />
            {p.inviteUserBtn}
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
            variant="outline"
            size="sm"
            className="whitespace-nowrap shrink-0"
            onClick={() => onNavigateModule('audit_logs')}
          >
            <ScrollText className="h-3.5 w-3.5 me-1.5" />
            {p.openAuditBtn}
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

      {/* Safeguard Notice */}
      <div className="flex items-start gap-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-xs text-[#334155]">
        <ShieldCheck className="h-4 w-4 text-[#0D9488] shrink-0 mt-0.5" />
        <span>{p.rbacGuardNotice}</span>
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
              label: p.kpiActiveUsers,
              value: String(snapshot.summary.activeUsersCount),
              tone: 'text-[#059669]',
            },
            {
              label: p.kpiRolesConfigured,
              value: String(snapshot.summary.rolesCount),
              tone: 'text-[#0F2942]',
            },
            {
              label: p.kpiMfaCoverage,
              value: `${snapshot.summary.mfaCoveragePct}%`,
              tone:
                snapshot.summary.mfaCoveragePct >= 80
                  ? 'text-[#0D9488]'
                  : 'text-[#D97706]',
            },
            {
              label: p.kpiInvitedPending,
              value: String(snapshot.summary.invitedUsersCount),
              tone: 'text-[#0F172A]',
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
              <div>
                <div className="font-semibold text-[#991B1B] mb-1">
                  {p.advisorRisks}
                </div>
                <ul className="list-disc ps-4 space-y-0.5 text-[#991B1B]">
                  {advisory.risks.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            )}
            {advisory.recommendations.length > 0 && (
              <div>
                <div className="font-semibold text-[#0F2942] mb-1">
                  {p.advisorActions}
                </div>
                <ul className="list-disc ps-4 space-y-0.5 text-[#334155]">
                  {advisory.recommendations.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Invite User Form */}
      {showInviteForm && snapshot && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{p.inviteFormTitle}</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleInviteSubmit}
              className="grid grid-cols-1 gap-3 md:grid-cols-3"
            >
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.fullNameLabel}
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.emailLabel}
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.example"
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.titleLabel}
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.departmentLabel}
                </label>
                <input
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.roleLabel}
                </label>
                <select
                  value={inviteRoleId}
                  onChange={(e) => setInviteRoleId(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                >
                  {snapshot.roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {locale === 'ar' ? r.nameAr : r.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.aiCeilingLabel}
                </label>
                <select
                  value={inviteAiCeiling}
                  onChange={(e) =>
                    setInviteAiCeiling(e.target.value as AiExecutionCeiling)
                  }
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                >
                  <option value="read_only">{p.ceilingReadOnly}</option>
                  <option value="draft_proposals">{p.ceilingDraftOnly}</option>
                  <option value="requires_human_approval">
                    {p.ceilingHumanApproval}
                  </option>
                </select>
              </div>

              <div className="md:col-span-3 space-y-1.5">
                <div className="text-xs font-medium text-[#334155]">
                  {p.branchesLabel}
                </div>
                <div className="flex flex-wrap gap-2">
                  {snapshot.availableBranches.map((branch) => {
                    const selected = inviteBranches.includes(branch);
                    return (
                      <button
                        key={branch}
                        type="button"
                        onClick={() => handleToggleInviteBranch(branch)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          selected
                            ? 'border-[#0F2942] bg-[#0F2942] text-white'
                            : 'border-[#CBD5E1] bg-white text-[#334155] hover:bg-[#F8FAFC]'
                        }`}
                      >
                        {branch}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="md:col-span-3 flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="inline-flex items-center gap-2 text-xs text-[#334155]">
                  <input
                    type="checkbox"
                    checked={inviteMfa}
                    onChange={(e) => setInviteMfa(e.target.checked)}
                    className="h-4 w-4 rounded border-[#CBD5E1]"
                  />
                  <span>{p.mfaRequiredLabel}</span>
                </label>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowInviteForm(false)}
                  >
                    {p.cancelBtn}
                  </Button>
                  <Button
                    type="submit"
                    variant="default"
                    size="sm"
                    disabled={busyAction === 'invite'}
                  >
                    {p.submitInviteBtn}
                  </Button>
                </div>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Main Split Grid */}
      {loading && !snapshot ? (
        <Card>
          <CardContent className="p-6 space-y-3">
            <div className="h-5 w-1/3 animate-pulse rounded bg-[#E2E8F0]" />
            <div className="h-10 w-full animate-pulse rounded bg-[#F1F5F9]" />
            <div className="h-10 w-full animate-pulse rounded bg-[#F1F5F9]" />
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left Column: ERP Users Roster */}
          <div className="lg:col-span-7 space-y-3">
            <Card>
              <CardContent className="p-3.5 space-y-3">
                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-1 rounded-lg bg-[#F1F5F9] p-1">
                    {(
                      [
                        ['all', p.filterAllUsers],
                        ['active', p.filterActiveUsers],
                        ['invited', p.filterInvitedUsers],
                        ['suspended', p.filterSuspendedUsers],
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
                    className="w-full sm:w-64 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs text-[#0F172A]"
                  />
                </div>

                {filteredUsers.length === 0 ? (
                  <EmptyState
                    title={p.usersTitle}
                    description={p.emptyUsers}
                    actionLabel={p.inviteUserBtn}
                    onAction={() => setShowInviteForm(true)}
                  />
                ) : (
                  <div className="divide-y divide-[#E2E8F0]">
                    {filteredUsers.map((user) => {
                      const selected = activeUser?.id === user.id;
                      return (
                        <div
                          key={user.id}
                          onClick={() => {
                            setSelectedUserId(user.id);
                            if (snapshot) hydrateRoleEditor(snapshot, user.roleId);
                          }}
                          className={`cursor-pointer px-3 py-3 transition-colors ${
                            selected ? 'bg-[#F8FAFC]' : 'hover:bg-[#F8FAFC]/70'
                          }`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="font-mono font-semibold text-[#0F2942] tabular-nums">
                                  {user.userCode}
                                </span>
                                <span aria-hidden="true" className="text-[#94A3B8]">
                                  ·
                                </span>
                                <span className="font-semibold text-[#0F172A]">
                                  {user.fullName}
                                </span>
                                <span aria-hidden="true" className="text-[#94A3B8]">
                                  ·
                                </span>
                                <span className="font-mono text-[11px] text-[#64748B]">
                                  {user.email}
                                </span>
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[#64748B]">
                                <span>{user.roleName}</span>
                                <span aria-hidden="true">·</span>
                                <span className="tabular-nums">
                                  {user.approvalLimitUsd === null
                                    ? p.unlimitedLimit
                                    : `$${user.approvalLimitUsd.toLocaleString('en-US')}`}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>
                                  MFA {user.mfaEnabled ? 'ON' : 'OFF'}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{ceilingLabel(user.aiExecutionCeiling)}</span>
                              </div>
                            </div>

                            <span
                              className={`text-xs font-semibold whitespace-nowrap shrink-0 ${statusTone(user.status)}`}
                            >
                              {statusLabel(user.status)}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Right Column: User Actions + Editable Role Policy Matrix */}
          <div className="lg:col-span-5 space-y-4">
            {activeUser && snapshot && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm flex items-center justify-between gap-2">
                    <span>
                      {activeUser.userCode} · {activeUser.fullName}
                    </span>
                    <span className={`text-xs ${statusTone(activeUser.status)}`}>
                      {statusLabel(activeUser.status)}
                    </span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-2 text-[#475569]">
                    <div>
                      <div className="text-[11px] text-[#64748B]">
                        {p.titleLabel}
                      </div>
                      <div className="font-medium text-[#0F172A]">
                        {activeUser.title}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#64748B]">
                        {p.departmentLabel}
                      </div>
                      <div className="font-medium text-[#0F172A]">
                        {activeUser.department}
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#64748B]">
                      {p.roleLabel}
                    </label>
                    <select
                      value={activeUser.roleId}
                      disabled={busyAction === `user:${activeUser.id}`}
                      onChange={(e) =>
                        handleUpdateUser(activeUser.id, { roleId: e.target.value })
                      }
                      className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs text-[#0F172A]"
                    >
                      {snapshot.roles.map((r) => (
                        <option key={r.id} value={r.id}>
                          {locale === 'ar' ? r.nameAr : r.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#64748B]">
                      {p.aiCeilingLabel}
                    </label>
                    <select
                      value={activeUser.aiExecutionCeiling}
                      disabled={busyAction === `user:${activeUser.id}`}
                      onChange={(e) =>
                        handleUpdateUser(activeUser.id, {
                          aiExecutionCeiling: e.target.value as AiExecutionCeiling,
                        })
                      }
                      className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs text-[#0F172A]"
                    >
                      <option value="read_only">{p.ceilingReadOnly}</option>
                      <option value="draft_proposals">{p.ceilingDraftOnly}</option>
                      <option value="requires_human_approval">
                        {p.ceilingHumanApproval}
                      </option>
                    </select>
                  </div>

                  <div className="text-[11px] text-[#475569]">
                    <span className="font-medium text-[#64748B]">
                      {p.branchesLabel}:{' '}
                    </span>
                    <span>{activeUser.assignedBranches.join(' · ')}</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={busyAction === `user:${activeUser.id}`}
                      onClick={() =>
                        handleUpdateUser(activeUser.id, {
                          mfaEnabled: !activeUser.mfaEnabled,
                        })
                      }
                    >
                      <KeyRound className="h-3.5 w-3.5 me-1.5" />
                      {p.toggleMfaBtn} ({activeUser.mfaEnabled ? 'ON' : 'OFF'})
                    </Button>
                    {activeUser.status === 'active' ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={busyAction === `user:${activeUser.id}`}
                        onClick={() =>
                          handleUpdateUser(activeUser.id, {
                            status: 'suspended',
                          })
                        }
                      >
                        {p.suspendBtn}
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="default"
                        size="sm"
                        disabled={busyAction === `user:${activeUser.id}`}
                        onClick={() =>
                          handleUpdateUser(activeUser.id, { status: 'active' })
                        }
                      >
                        {p.activateBtn}
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Role Matrix & Limits */}
            {snapshot && activeRole && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">{p.roleMatrixTitle}</CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleSaveRolePolicy} className="space-y-3 text-xs">
                    <div className="flex flex-wrap gap-1.5">
                      {snapshot.roles.map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => handleSelectRole(r.id)}
                          className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                            activeRole.id === r.id
                              ? 'bg-[#0F2942] text-white'
                              : 'bg-[#F1F5F9] text-[#475569] hover:text-[#0F172A]'
                          }`}
                        >
                          {locale === 'ar' ? r.nameAr : r.name}
                        </button>
                      ))}
                    </div>

                    <p className="text-[11px] leading-relaxed text-[#475569]">
                      {activeRole.description}
                    </p>

                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[#334155]">
                        {p.roleLimitUsdLabel}
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={editRoleLimit}
                        onChange={(e) => setEditRoleLimit(e.target.value)}
                        placeholder={p.unlimitedLimit}
                        className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-mono tabular-nums text-[#0F172A]"
                      />
                    </div>

                    <div className="max-h-48 overflow-y-auto rounded-lg border border-[#E2E8F0] p-2.5 space-y-1.5 bg-[#F8FAFC]">
                      {snapshot.availablePermissions.map((perm) => (
                        <label
                          key={perm}
                          className="flex items-center gap-2 text-[11px] font-mono text-[#0F172A]"
                        >
                          <input
                            type="checkbox"
                            checked={editRolePerms.includes(perm)}
                            onChange={() => handleTogglePermission(perm)}
                            className="h-3.5 w-3.5 rounded border-[#CBD5E1]"
                          />
                          <span className="truncate">{perm}</span>
                        </label>
                      ))}
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                        {editRolePerms.length} / {snapshot.availablePermissions.length}
                      </span>
                      <Button
                        type="submit"
                        variant="default"
                        size="sm"
                        disabled={busyAction === 'role_save'}
                      >
                        {p.saveRolePolicyBtn}
                      </Button>
                    </div>
                  </form>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
