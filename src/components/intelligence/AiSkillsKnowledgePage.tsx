import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  FlaskConical,
  History,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import { getTranslations } from '../../i18n';
import { HERMES_BUYER_INTELLIGENCE_SKILLS } from '../../services/hermesBuyerSkills';
import { HERMES_PRODUCT_SKILLS } from '../../services/hermesProductSkills';
import {
  createCustomSkillRequest,
  fetchPhase07State,
  MARKET_INTELLIGENCE_SKILL_CATALOG,
  testCustomSkillRequest,
  updateCustomSkillVersionRequest,
  updatePromptPolicyRequest,
} from '../../services/phase07Service';
import { Locale } from '../../types/domain';
import {
  AiPromptPolicySettings,
  CustomPlaybookSkill,
  Phase07StatePayload,
} from '../../types/phase07';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Select } from '../ui/select';

interface AiSkillsKnowledgePageProps {
  locale: Locale;
}

type BuiltinTab = 'all' | 'market' | 'buyer' | 'product';

export function AiSkillsKnowledgePage({ locale }: AiSkillsKnowledgePageProps) {
  const t = getTranslations(locale);
  const copy = t.phase07.skills;

  const [state, setState] = useState<Phase07StatePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [creatingSkill, setCreatingSkill] = useState(false);

  // Create Skill Form
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] =
    useState<CustomPlaybookSkill['category']>('compliance');
  const [newBoundary, setNewBoundary] = useState('');
  const [newSummary, setNewSummary] = useState('');
  const [newGuidance, setNewGuidance] = useState('');

  // Versioning Edit State
  const [editingSkillId, setEditingSkillId] = useState<string | null>(null);
  const [editSummary, setEditSummary] = useState('');
  const [editGuidance, setEditGuidance] = useState('');
  const [editBoundary, setEditBoundary] = useState('');
  const [savingVersion, setSavingVersion] = useState(false);
  const [expandedHistoryIds, setExpandedHistoryIds] = useState<Record<string, boolean>>({});

  // Test Runner State
  const [testingSkillId, setTestingSkillId] = useState<string | null>(null);
  const [testInput, setTestInput] = useState(
    'Valencia Oranges 15kg cartons for Rotterdam, grower GGN verified, MRL certificate dated 10 days ago.'
  );
  const [runningTest, setRunningTest] = useState(false);
  const [testResult, setTestResult] = useState<{
    skillId: string;
    outputText: string;
    providerLabel: string;
  } | null>(null);

  // Builtin Skills Registry Filter
  const [builtinTab, setBuiltinTab] = useState<BuiltinTab>('all');
  const [builtinSearch, setBuiltinSearch] = useState('');

  useEffect(() => {
    let cancelled = false;
    fetchPhase07State()
      .then((res) => {
        if (!cancelled) {
          setState(res);
          setErrorMsg(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error ? err.message : 'Unable to load skills & knowledge base.'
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

  const handleTogglePolicy = async (
    key: keyof Omit<AiPromptPolicySettings, 'updatedAt'>
  ) => {
    if (!state) return;
    setSavingPolicy(true);
    setErrorMsg(null);
    try {
      const next = await updatePromptPolicyRequest({
        [key]: !state.promptPolicy[key],
      });
      setState(next);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to update prompt policy guardrail.'
      );
    } finally {
      setSavingPolicy(false);
    }
  };

  const handleCreateSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newSummary.trim() || !newGuidance.trim()) return;
    setCreatingSkill(true);
    setErrorMsg(null);
    try {
      const next = await createCustomSkillRequest({
        title: newTitle.trim(),
        category: newCategory,
        erpBoundary: newBoundary.trim() || undefined,
        summary: newSummary.trim(),
        systemGuidance: newGuidance.trim(),
      });
      setState(next);
      setNewTitle('');
      setNewBoundary('');
      setNewSummary('');
      setNewGuidance('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to create custom SOP skill.'
      );
    } finally {
      setCreatingSkill(false);
    }
  };

  const startEditingVersion = (skill: CustomPlaybookSkill) => {
    setEditingSkillId(skill.id);
    setEditSummary(skill.summary);
    setEditGuidance(skill.systemGuidance);
    setEditBoundary(skill.erpBoundary);
  };

  const handleSaveNextVersion = async (skillId: string) => {
    setSavingVersion(true);
    setErrorMsg(null);
    try {
      const next = await updateCustomSkillVersionRequest(skillId, {
        summary: editSummary,
        systemGuidance: editGuidance,
        erpBoundary: editBoundary,
      });
      setState(next);
      setEditingSkillId(null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to publish new skill version.'
      );
    } finally {
      setSavingVersion(false);
    }
  };

  const handleToggleSkillArchive = async (skill: CustomPlaybookSkill) => {
    setSavingVersion(true);
    setErrorMsg(null);
    try {
      const next = await updateCustomSkillVersionRequest(skill.id, {
        status: skill.status === 'active' ? 'archived' : 'active',
      });
      setState(next);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to update skill archive status.'
      );
    } finally {
      setSavingVersion(false);
    }
  };

  const handleRunSkillTest = async (skillId: string) => {
    setRunningTest(true);
    setErrorMsg(null);
    try {
      const res = await testCustomSkillRequest(skillId, testInput);
      setTestResult({
        skillId,
        outputText: res.outputText,
        providerLabel: res.providerLabel,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to execute skill test.');
    } finally {
      setRunningTest(false);
    }
  };

  const consolidatedBuiltinSkills = useMemo(() => {
    const items = [
      ...MARKET_INTELLIGENCE_SKILL_CATALOG.map((s) => ({
        group: 'market' as const,
        id: s.id,
        title: locale === 'ar' ? s.titleAr : s.title,
        erpBoundary: s.erpBoundary,
        description: s.description,
        connected: true,
      })),
      ...HERMES_BUYER_INTELLIGENCE_SKILLS.map((s) => ({
        group: 'buyer' as const,
        id: s.id,
        title: locale === 'ar' ? s.titleAr : s.title,
        erpBoundary: s.erpBoundary,
        description: s.description,
        connected: s.isLiveConnected,
      })),
      ...HERMES_PRODUCT_SKILLS.map((s) => ({
        group: 'product' as const,
        id: s.id,
        title: locale === 'ar' ? s.titleAr : s.title,
        erpBoundary: s.erpBoundary,
        description: s.description,
        connected: true,
      })),
    ];

    const q = builtinSearch.trim().toLowerCase();
    return items.filter((item) => {
      if (builtinTab !== 'all' && item.group !== builtinTab) return false;
      if (!q) return true;
      return (
        item.id.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    });
  }, [builtinSearch, builtinTab, locale]);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <div className="rounded-lg border border-[#E2E8F0] bg-white p-6 shadow-xs">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[#0F2942] text-white">
            <BookOpen className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#0F172A]">{copy.title}</h1>
            <p className="mt-1 max-w-3xl text-xs text-[#475569]">{copy.subtitle}</p>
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
          {/* AI Prompt Policy Guardrails */}
          {state?.promptPolicy && (
            <section className="rounded-lg border border-[#E2E8F0] bg-white p-5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-[#0D9488]" />
                  <h2 className="text-sm font-bold text-[#0F172A]">
                    {copy.policyTitle}
                  </h2>
                </div>
                <span className="text-[11px] text-[#64748B]">
                  {new Date(state.promptPolicy.updatedAt).toLocaleString()}
                </span>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                {(
                  [
                    ['requireHumanApprovalForAllDrafts', copy.policyHumanApproval],
                    ['forbidDirectDatabaseWrites', copy.policyNoDbWrite],
                    ['blockUnverifiedPriceAssumptions', copy.policyNoPriceGuess],
                    ['enforceScopedRecordContext', copy.policyScopedContext],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex cursor-pointer items-center justify-between gap-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5 text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9]"
                  >
                    <span>{label}</span>
                    <input
                      type="checkbox"
                      checked={state.promptPolicy[key]}
                      disabled={savingPolicy}
                      onChange={() => handleTogglePolicy(key)}
                      className="h-4 w-4 accent-[#0D9488]"
                    />
                  </label>
                ))}
              </div>
            </section>
          )}

          {/* Create Custom SOP Playbook */}
          <section className="rounded-lg border border-[#E2E8F0] bg-white p-5 shadow-xs">
            <h2 className="text-sm font-bold text-[#0F172A]">
              {copy.newSkillTitle}
            </h2>
            <form onSubmit={handleCreateSkill} className="mt-4 space-y-3">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#334155]">
                    {copy.skillTitleLabel}
                  </label>
                  <Input
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder={copy.skillTitlePlaceholder}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#334155]">
                    {copy.skillCategoryLabel}
                  </label>
                  <Select
                    aria-label={copy.skillCategoryLabel}
                    value={newCategory}
                    onChange={(e) =>
                      setNewCategory(e.target.value as CustomPlaybookSkill['category'])
                    }
                    className="w-full"
                  >
                    <option value="compliance">{copy.catCompliance}</option>
                    <option value="commercial">{copy.catCommercial}</option>
                    <option value="cold_chain">{copy.catColdChain}</option>
                    <option value="sourcing">{copy.catSourcing}</option>
                  </Select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#334155]">
                    {copy.skillBoundaryLabel}
                  </label>
                  <Input
                    value={newBoundary}
                    onChange={(e) => setNewBoundary(e.target.value)}
                    placeholder="POST /api/v1/compliance/..."
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#334155]">
                  {copy.skillSummaryLabel}
                </label>
                <Input
                  value={newSummary}
                  onChange={(e) => setNewSummary(e.target.value)}
                  placeholder={copy.skillSummaryPlaceholder}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#334155]">
                  {copy.skillGuidanceLabel}
                </label>
                <textarea
                  rows={2}
                  value={newGuidance}
                  onChange={(e) => setNewGuidance(e.target.value)}
                  placeholder={copy.skillGuidancePlaceholder}
                  className="w-full rounded-md border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F2942]"
                />
              </div>

              <div className="flex justify-end">
                <Button
                  type="submit"
                  variant="default"
                  disabled={
                    creatingSkill ||
                    !newTitle.trim() ||
                    !newSummary.trim() ||
                    !newGuidance.trim()
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{creatingSkill ? copy.creatingSkillBtn : copy.createSkillBtn}</span>
                </Button>
              </div>
            </form>
          </section>

          {/* Company Custom Playbooks (Versioned) */}
          <section className="space-y-3">
            <h2 className="text-sm font-bold text-[#0F172A]">
              {copy.customSkillsTitle}
            </h2>

            <div className="space-y-3">
              {(state?.customSkills ?? []).map((skill) => {
                const isEditing = editingSkillId === skill.id;
                const isTesting = testingSkillId === skill.id;
                const showHistory = Boolean(expandedHistoryIds[skill.id]);

                return (
                  <div
                    key={skill.id}
                    className="rounded-lg border border-[#E2E8F0] bg-white p-4 shadow-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-bold text-[#0F172A]">
                            {locale === 'ar' ? skill.titleAr : skill.title}
                          </h3>
                          <span className="rounded border border-[#CBD5E1] bg-[#F8FAFC] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#0F2942]">
                            {copy.versionBadgePrefix}
                            {skill.currentVersion}
                          </span>
                          <span
                            className={
                              skill.status === 'active'
                                ? 'rounded border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-semibold text-[#065F46]'
                                : 'rounded border border-[#E2E8F0] bg-[#F1F5F9] px-2 py-0.5 text-[10px] font-semibold text-[#475569]'
                            }
                          >
                            {skill.status === 'active'
                              ? copy.activeStatus
                              : copy.archivedStatus}
                          </span>
                        </div>
                        <code className="mt-1 block font-mono text-[11px] text-[#64748B]">
                          {skill.code} • {skill.erpBoundary}
                        </code>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setTestingSkillId(isTesting ? null : skill.id)
                          }
                        >
                          <FlaskConical className="h-3.5 w-3.5 text-[#0D9488]" />
                          <span>{copy.testSkillBtn}</span>
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setExpandedHistoryIds((prev) => ({
                              ...prev,
                              [skill.id]: !prev[skill.id],
                            }))
                          }
                        >
                          <History className="h-3.5 w-3.5" />
                          <span>
                            {copy.versionHistoryTitle} ({skill.versions.length})
                          </span>
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            isEditing
                              ? setEditingSkillId(null)
                              : startEditingVersion(skill)
                          }
                        >
                          <span>
                            {isEditing ? copy.cancelBtn : copy.editVersionBtn}
                          </span>
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={savingVersion}
                          onClick={() => handleToggleSkillArchive(skill)}
                        >
                          <span>
                            {skill.status === 'active'
                              ? copy.archiveBtn
                              : copy.activateBtn}
                          </span>
                        </Button>
                      </div>
                    </div>

                    {isEditing ? (
                      <div className="mt-3 space-y-2.5 rounded-md border border-[#CBD5E1] bg-[#F8FAFC] p-3">
                        <Input
                          value={editBoundary}
                          onChange={(e) => setEditBoundary(e.target.value)}
                          placeholder={copy.skillBoundaryLabel}
                        />
                        <Input
                          value={editSummary}
                          onChange={(e) => setEditSummary(e.target.value)}
                          placeholder={copy.skillSummaryLabel}
                        />
                        <textarea
                          rows={3}
                          value={editGuidance}
                          onChange={(e) => setEditGuidance(e.target.value)}
                          className="w-full rounded-md border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#0F172A]"
                        />
                        <div className="flex justify-end gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setEditingSkillId(null)}
                          >
                            {copy.cancelBtn}
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={savingVersion}
                            onClick={() => handleSaveNextVersion(skill.id)}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>{copy.saveVersionBtn}</span>
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                        <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs text-[#334155]">
                          <div className="text-[10px] font-semibold uppercase text-[#64748B]">
                            {copy.skillSummaryLabel}
                          </div>
                          <p className="mt-1 leading-relaxed">{skill.summary}</p>
                        </div>
                        <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs text-[#334155]">
                          <div className="text-[10px] font-semibold uppercase text-[#64748B]">
                            {copy.skillGuidanceLabel}
                          </div>
                          <p className="mt-1 leading-relaxed">{skill.systemGuidance}</p>
                        </div>
                      </div>
                    )}

                    {/* Sandbox Skill Test Drawer */}
                    {isTesting && (
                      <div className="mt-3 space-y-2.5 rounded-md border border-[#99F6E4] bg-[#F0FDFA] p-3">
                        <div className="text-xs font-bold text-[#0F2942]">
                          {copy.testDrawerTitle}
                        </div>
                        <textarea
                          rows={2}
                          value={testInput}
                          onChange={(e) => setTestInput(e.target.value)}
                          placeholder={copy.testInputPlaceholder}
                          className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                        />
                        <div className="flex justify-end">
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={runningTest}
                            onClick={() => handleRunSkillTest(skill.id)}
                          >
                            <FlaskConical className="h-3.5 w-3.5" />
                            <span>
                              {runningTest ? copy.runningTestBtn : copy.runTestBtn}
                            </span>
                          </Button>
                        </div>

                        {testResult && testResult.skillId === skill.id && (
                          <div className="rounded-md border border-[#CBD5E1] bg-white p-3">
                            <div className="flex items-center justify-between text-[11px] font-semibold text-[#0F2942]">
                              <span>{copy.testOutputLabel}</span>
                              <span>{testResult.providerLabel}</span>
                            </div>
                            <p className="mt-1.5 whitespace-pre-wrap text-xs text-[#1E293B]">
                              {testResult.outputText}
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Version History */}
                    {showHistory && (
                      <div className="mt-3 space-y-2 border-t border-[#E2E8F0] pt-3">
                        <div className="text-xs font-bold text-[#0F172A]">
                          {copy.versionHistoryTitle}
                        </div>
                        {skill.versions.map((ver) => (
                          <div
                            key={ver.version}
                            className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 text-[11px]"
                          >
                            <div className="flex items-center justify-between font-semibold text-[#0F2942]">
                              <span>
                                {copy.versionBadgePrefix}
                                {ver.version}
                              </span>
                              <span className="text-[#64748B]">
                                {new Date(ver.createdAt).toLocaleString()}
                              </span>
                            </div>
                            <p className="mt-1 text-[#475569]">{ver.systemGuidance}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Consolidated Built-in Domain Skill Registry */}
          <section className="rounded-lg border border-[#E2E8F0] bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-bold text-[#0F172A]">
                {copy.builtinLibraryTitle}
              </h2>
              <Input
                value={builtinSearch}
                onChange={(e) => setBuiltinSearch(e.target.value)}
                placeholder={
                  locale === 'ar'
                    ? 'ابحث في سجل المهارات المدمجة...'
                    : 'Filter built-in skills...'
                }
                className="w-full sm:w-64"
              />
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              {(
                [
                  ['all', copy.tabAll],
                  ['market', copy.tabMarket],
                  ['buyer', copy.tabBuyer],
                  ['product', copy.tabProduct],
                ] as const
              ).map(([tabId, label]) => (
                <Button
                  key={tabId}
                  size="sm"
                  variant={builtinTab === tabId ? 'default' : 'outline'}
                  onClick={() => setBuiltinTab(tabId)}
                >
                  {label}
                </Button>
              ))}
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
              {consolidatedBuiltinSkills.map((item) => (
                <div
                  key={`${item.group}:${item.id}`}
                  className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-xs font-bold text-[#0F172A]">{item.title}</div>
                    <span
                      className={
                        item.connected
                          ? 'shrink-0 rounded border border-[#A7F3D0] bg-[#ECFDF5] px-1.5 py-0.5 text-[10px] font-semibold text-[#065F46]'
                          : 'shrink-0 rounded border border-[#CBD5E1] bg-white px-1.5 py-0.5 text-[10px] font-semibold text-[#475569]'
                      }
                    >
                      {item.connected ? copy.connectedLabel : copy.advisoryLabel}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-[#475569]">
                    {item.description}
                  </p>
                  <code className="mt-2 block truncate font-mono text-[10px] text-[#0F2942]">
                    {item.erpBoundary}
                  </code>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
