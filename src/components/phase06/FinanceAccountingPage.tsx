import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Bot,
  CheckCircle2,
  Landmark,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { getTranslations } from '../../i18n';
import {
  createFinanceEntryRequest,
  fetchPhase06AdvisoryRequest,
  fetchPhase06Snapshot,
  postJournalEntryRequest,
  recordFinanceSettlementRequest,
} from '../../services/phase06Service';
import { Locale } from '../../types/domain';
import { DataClassificationMode, ScopedRecordRef } from '../../types/hermes';
import { ModuleId } from '../../types/navigation';
import {
  FinanceLedgerItem,
  LedgerEntryStatus,
  Phase06AiAdvisory,
  Phase06Snapshot,
} from '../../types/phase06';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { EmptyState } from '../ui/states';

interface FinanceAccountingPageProps {
  locale: Locale;
  dataScope: DataClassificationMode;
  onNavigateModule: (moduleId: ModuleId) => void;
  onScopeChange?: (scope: ScopedRecordRef) => void;
}

type FinanceFilter = 'all' | 'receivable_ar' | 'payable_ap' | 'overdue';

export function FinanceAccountingPage({
  locale,
  dataScope,
  onNavigateModule,
  onScopeChange,
}: FinanceAccountingPageProps) {
  const t = getTranslations(locale);
  const p = t.phase06;
  const dismissLabel = t.supplyChain.dismissBtn;

  const [snapshot, setSnapshot] = useState<Phase06Snapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [advisory, setAdvisory] = useState<Phase06AiAdvisory | null>(null);

  const [selectedId, setSelectedId] = useState<string>('');
  const [filterMode, setFilterMode] = useState<FinanceFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [showJournalForm, setShowJournalForm] = useState(false);

  // Create AR/AP form
  const [direction, setDirection] = useState<'receivable_ar' | 'payable_ap'>(
    'receivable_ar'
  );
  const [counterpartyName, setCounterpartyName] = useState(
    'Hanseatic Fresh Import GmbH'
  );
  const [referenceCode, setReferenceCode] = useState('CI-2026-0303');
  const [currency, setCurrency] = useState<'USD' | 'EUR' | 'GBP' | 'EGP'>('EUR');
  const [originalAmount, setOriginalAmount] = useState('15000');
  const [fxRateToUsd, setFxRateToUsd] = useState('1.08');
  const [instrument, setInstrument] =
    useState<FinanceLedgerItem['paymentInstrument']>('LC_AT_SIGHT');

  // Settlement input
  const [settlementUsd, setSettlementUsd] = useState('1000');
  const [settlementMemo, setSettlementMemo] = useState('');

  // Manual journal form
  const [jvRefCode, setJvRefCode] = useState('ADJ-2026-01');
  const [jvMemo, setJvMemo] = useState('Accrue Alexandria cold port handling fee');
  const [jvDebitAccount, setJvDebitAccount] = useState('5200 Port Handling Expense');
  const [jvCreditAccount, setJvCreditAccount] = useState('2150 Accrued Freight Payables');
  const [jvAmountUsd, setJvAmountUsd] = useState('450');

  const loadSnapshot = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const next = await fetchPhase06Snapshot();
      setSnapshot(next);
      if (
        next.financeItems.length > 0 &&
        !next.financeItems.some((f) => f.id === selectedId)
      ) {
        setSelectedId(next.financeItems[0].id);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to load export finance ledger.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSnapshot();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredItems = useMemo(() => {
    if (!snapshot) return [];
    const q = searchQuery.trim().toLowerCase();
    return snapshot.financeItems.filter((f) => {
      if (filterMode === 'receivable_ar' && f.direction !== 'receivable_ar') {
        return false;
      }
      if (filterMode === 'payable_ap' && f.direction !== 'payable_ap') {
        return false;
      }
      if (filterMode === 'overdue' && f.status !== 'overdue') {
        return false;
      }
      if (!q) return true;
      return (
        f.entryCode.toLowerCase().includes(q) ||
        f.counterpartyName.toLowerCase().includes(q) ||
        f.referenceCode.toLowerCase().includes(q) ||
        (f.linkedShipmentCode || '').toLowerCase().includes(q)
      );
    });
  }, [snapshot, filterMode, searchQuery]);

  const activeItem = useMemo(() => {
    if (!snapshot || snapshot.financeItems.length === 0) return null;
    return (
      snapshot.financeItems.find((f) => f.id === selectedId) ??
      filteredItems[0] ??
      snapshot.financeItems[0]
    );
  }, [snapshot, selectedId, filteredItems]);

  useEffect(() => {
    if (!activeItem) return;
    setSettlementUsd(
      String(activeItem.outstandingUsd > 0 ? activeItem.outstandingUsd : 0)
    );
  }, [activeItem]);

  useEffect(() => {
    if (!onScopeChange || !activeItem) return;
    onScopeChange({
      recordType: 'workspace',
      recordId: `finance:${activeItem.entryCode}`,
      taskType: 'workspace_assist',
      screenName: p.financeTitle,
      label: `${activeItem.entryCode} · ${activeItem.counterpartyName}`,
      openDraftSnapshot: {
        entryCode: activeItem.entryCode,
        direction: activeItem.direction,
        usdEquivalent: activeItem.usdEquivalent,
        outstandingUsd: activeItem.outstandingUsd,
        status: activeItem.status,
      },
    });
  }, [onScopeChange, activeItem, p.financeTitle]);

  const statusLabel = (st: LedgerEntryStatus) => {
    if (st === 'settled') return p.statusSettled;
    if (st === 'partially_settled') return p.statusPartial;
    if (st === 'overdue') return p.statusOverdue;
    return p.statusOpen;
  };

  const handleCreateEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('create-ledger');
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const res = await createFinanceEntryRequest({
        direction,
        counterpartyName,
        referenceCode,
        currency,
        originalAmount: Number(originalAmount),
        fxRateToUsd: Number(fxRateToUsd),
        paymentInstrument: instrument,
      });
      setSnapshot(res.snapshot);
      setSelectedId(res.item.id);
      setShowCreateForm(false);
      setStatusNotice(
        `${res.item.entryCode} ($${res.item.usdEquivalent.toLocaleString('en-US')})`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to create ledger entry.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleSettle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeItem) return;
    setBusyAction('settle');
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const next = await recordFinanceSettlementRequest(activeItem.id, {
        settlementUsd: Number(settlementUsd),
        memo: settlementMemo || undefined,
      });
      setSnapshot(next);
      setSettlementMemo('');
      setStatusNotice(
        `${activeItem.entryCode}: $${Number(settlementUsd).toLocaleString('en-US')}`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to record settlement.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handlePostJournal = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('post-jv');
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const amt = Number(jvAmountUsd);
      const [debitCode, ...debitRest] = jvDebitAccount.trim().split(/\s+/);
      const [creditCode, ...creditRest] = jvCreditAccount.trim().split(/\s+/);
      const res = await postJournalEntryRequest({
        referenceCode: jvRefCode,
        memo: jvMemo,
        lines: [
          {
            accountCode: debitCode || '5000',
            accountName: debitRest.join(' ') || jvDebitAccount,
            debitUsd: amt,
            creditUsd: 0,
          },
          {
            accountCode: creditCode || '2000',
            accountName: creditRest.join(' ') || jvCreditAccount,
            debitUsd: 0,
            creditUsd: amt,
          },
        ],
      });
      setSnapshot(res.snapshot);
      setShowJournalForm(false);
      setStatusNotice(`${res.journal.journalNumber} ($${amt.toLocaleString('en-US')})`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to post journal entry.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleAdvisory = async () => {
    setBusyAction('advisory');
    setErrorMsg(null);
    try {
      const res = await fetchPhase06AdvisoryRequest(
        'finance_accounting',
        dataScope
      );
      setAdvisory(res);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to generate advisory.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  if (loading && !snapshot) {
    return (
      <div className="rounded-xl border border-[#E2E8F0] bg-white px-6 py-12 text-center text-sm text-[#475569]">
        Loading...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#0F172A]">
            {p.financeTitle}
          </h1>
          <p className="mt-1 text-sm text-[#475569]">{p.financeSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onNavigateModule('costing_profitability')}
            className="whitespace-nowrap shrink-0"
          >
            <span>{p.openCostingBtn}</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleAdvisory}
            disabled={busyAction === 'advisory'}
            className="whitespace-nowrap shrink-0"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#0D9488]" />
            <span>
              {busyAction === 'advisory' ? p.advisorRunning : p.runAdvisorBtn}
            </span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={loadSnapshot}
            disabled={loading || busyAction !== null}
            className="whitespace-nowrap shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{p.refreshBtn}</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowJournalForm((v) => !v)}
            className="whitespace-nowrap shrink-0"
          >
            <Landmark className="h-3.5 w-3.5" />
            <span>{p.postJournalBtn}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => setShowCreateForm((v) => !v)}
            className="whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{p.newLedgerEntryBtn}</span>
          </Button>
        </div>
      </div>

      {/* Notices */}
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
            {dismissLabel}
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
            {dismissLabel}
          </button>
        </div>
      )}

      {/* KPI Strip */}
      {snapshot && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            {
              label: p.kpiArOpen,
              value: `$${snapshot.summary.arOpenUsd.toLocaleString('en-US')}`,
              tone: 'text-[#059669]',
            },
            {
              label: p.kpiApOpen,
              value: `$${snapshot.summary.apOpenUsd.toLocaleString('en-US')}`,
              tone: 'text-[#B45309]',
            },
            {
              label: p.kpiOverdueCount,
              value: String(snapshot.summary.overdueEntriesCount),
              tone:
                snapshot.summary.overdueEntriesCount > 0
                  ? 'text-[#B91C1C]'
                  : 'text-[#0F172A]',
            },
            {
              label: p.kpiRebatePool,
              value: `${snapshot.summary.rebatePoolEgp.toLocaleString('en-US')} EGP`,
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

      {/* AI Advisory */}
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

      {/* Create AR/AP Form */}
      {showCreateForm && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{p.createLedgerTitle}</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleCreateEntry}
              className="grid grid-cols-1 gap-3 md:grid-cols-3"
            >
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.directionLabel}
                </label>
                <select
                  value={direction}
                  onChange={(e) =>
                    setDirection(e.target.value as 'receivable_ar' | 'payable_ap')
                  }
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                >
                  <option value="receivable_ar">{p.dirAr}</option>
                  <option value="payable_ap">{p.dirAp}</option>
                </select>
              </div>
              <div className="md:col-span-2">
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.counterpartyLabel}
                </label>
                <input
                  type="text"
                  required
                  value={counterpartyName}
                  onChange={(e) => setCounterpartyName(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.refCodeLabel}
                </label>
                <input
                  type="text"
                  required
                  value={referenceCode}
                  onChange={(e) => setReferenceCode(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono text-[#0F172A]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#334155]">
                    {p.currencyLabel}
                  </label>
                  <select
                    value={currency}
                    onChange={(e) =>
                      setCurrency(
                        e.target.value as 'USD' | 'EUR' | 'GBP' | 'EGP'
                      )
                    }
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono text-[#0F172A]"
                  >
                    <option value="USD">USD</option>
                    <option value="EUR">EUR</option>
                    <option value="GBP">GBP</option>
                    <option value="EGP">EGP</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#334155]">
                    {p.fxRateLabel}
                  </label>
                  <input
                    type="number"
                    step="0.001"
                    min="0.001"
                    required
                    value={fxRateToUsd}
                    onChange={(e) => setFxRateToUsd(e.target.value)}
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono tabular-nums text-[#0F172A]"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.origAmountLabel}
                </label>
                <input
                  type="number"
                  min={1}
                  step="0.01"
                  required
                  value={originalAmount}
                  onChange={(e) => setOriginalAmount(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono tabular-nums text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.instrumentLabel}
                </label>
                <select
                  value={instrument}
                  onChange={(e) =>
                    setInstrument(
                      e.target.value as FinanceLedgerItem['paymentInstrument']
                    )
                  }
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                >
                  <option value="LC_AT_SIGHT">LC_AT_SIGHT</option>
                  <option value="CAD">CAD</option>
                  <option value="TT">TT</option>
                  <option value="LOCAL_SUPPLIER_SETTLEMENT">
                    LOCAL_SUPPLIER_SETTLEMENT
                  </option>
                </select>
              </div>
              <div className="md:col-span-2 flex items-end justify-end gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowCreateForm(false)}
                >
                  {p.cancelBtn}
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={busyAction === 'create-ledger'}
                  className="whitespace-nowrap shrink-0"
                >
                  {p.submitLedgerBtn}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Manual Journal Form */}
      {showJournalForm && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{p.journalModalTitle}</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handlePostJournal}
              className="grid grid-cols-1 gap-3 md:grid-cols-3"
            >
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.jvRefLabel}
                </label>
                <input
                  type="text"
                  required
                  value={jvRefCode}
                  onChange={(e) => setJvRefCode(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono text-[#0F172A]"
                />
              </div>
              <div className="md:col-span-2">
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.jvMemoLabel}
                </label>
                <input
                  type="text"
                  required
                  value={jvMemo}
                  onChange={(e) => setJvMemo(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.jvDebitAcctLabel}
                </label>
                <input
                  type="text"
                  required
                  value={jvDebitAccount}
                  onChange={(e) => setJvDebitAccount(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.jvCreditAcctLabel}
                </label>
                <input
                  type="text"
                  required
                  value={jvCreditAccount}
                  onChange={(e) => setJvCreditAccount(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.jvAmountLabel}
                </label>
                <input
                  type="number"
                  min={1}
                  step="0.01"
                  required
                  value={jvAmountUsd}
                  onChange={(e) => setJvAmountUsd(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono tabular-nums text-[#0F172A]"
                />
              </div>
              <div className="md:col-span-3 flex items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowJournalForm(false)}
                >
                  {p.cancelBtn}
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={busyAction === 'post-jv'}
                  className="whitespace-nowrap shrink-0"
                >
                  {p.submitJournalBtn}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Rule Banner */}
      <div className="flex items-start gap-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-xs text-[#475569]">
        <ShieldAlert className="h-4 w-4 text-[#0D9488] shrink-0 mt-0.5" />
        <span>{p.financeRuleNotice}</span>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-white p-1">
          {(
            [
              { id: 'all', label: p.filterAllLedger },
              { id: 'receivable_ar', label: p.filterAr },
              { id: 'payable_ap', label: p.filterAp },
              { id: 'overdue', label: p.filterOverdue },
            ] as const
          ).map((tab) => {
            const active = filterMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterMode(tab.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#0F2942] text-white'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-80">
          <Search className="pointer-events-none absolute start-3 top-2.5 h-3.5 w-3.5 text-[#94A3B8]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={p.searchPlaceholder}
            className="w-full rounded-lg border border-[#CBD5E1] bg-white ps-9 pe-3 py-2 text-xs text-[#0F172A] placeholder:text-[#94A3B8]"
          />
        </div>
      </div>

      {/* Master-Detail Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-2.5 lg:col-span-6">
          {filteredItems.length === 0 ? (
            <Card>
              <CardContent className="p-6">
                <EmptyState title={p.emptyLedger} description={p.financeRuleNotice} />
              </CardContent>
            </Card>
          ) : (
            filteredItems.map((item) => {
              const selected = activeItem?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={`w-full rounded-xl border p-4 text-start transition-colors ${
                    selected
                      ? 'border-[#0D9488] bg-[#F0FDFA]/50'
                      : 'border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono text-[11px] font-semibold text-[#0F2942]">
                        {item.entryCode} · {item.referenceCode} · {item.paymentInstrument}
                      </div>
                      <div className="mt-0.5 text-sm font-semibold text-[#0F172A] truncate">
                        {item.counterpartyName}
                      </div>
                      <div className="mt-0.5 text-xs text-[#64748B]">
                        {item.originalAmount.toLocaleString('en-US')} {item.currency} (@{item.fxRateToUsd}) · Due {item.dueDate}
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                        item.status === 'settled'
                          ? 'text-[#059669]'
                          : item.status === 'overdue'
                            ? 'text-[#B91C1C]'
                            : 'text-[#B45309]'
                      }`}
                    >
                      {statusLabel(item.status)}
                    </span>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-[#F1F5F9] pt-2 text-[11px] text-[#475569] tabular-nums">
                    <span>
                      Total: ${item.usdEquivalent.toLocaleString('en-US')}
                    </span>
                    <span className="font-semibold text-[#0F172A]">
                      Open: ${item.outstandingUsd.toLocaleString('en-US')}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Settlement + Journals + Rebates */}
        <div className="space-y-4 lg:col-span-6">
          {activeItem && (
            <Card>
              <CardHeader>
                <div className="font-mono text-xs font-semibold text-[#0D9488]">
                  {activeItem.entryCode} · {activeItem.referenceCode}
                </div>
                <CardTitle className="text-base">{p.settleTitle}</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSettle} className="space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                    <div>
                      <div className="text-[#64748B]">Settled (USD)</div>
                      <div className="mt-0.5 font-mono font-bold text-[#059669] tabular-nums">
                        ${activeItem.settledUsd.toLocaleString('en-US')}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#64748B]">Outstanding (USD)</div>
                      <div className="mt-0.5 font-mono font-bold text-[#0F172A] tabular-nums">
                        ${activeItem.outstandingUsd.toLocaleString('en-US')}
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block font-medium text-[#334155]">
                        {p.settleAmountUsdLabel}
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        required
                        value={settlementUsd}
                        onChange={(e) => setSettlementUsd(e.target.value)}
                        className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono tabular-nums text-[#0F172A]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-medium text-[#334155]">
                        {p.jvMemoLabel}
                      </label>
                      <input
                        type="text"
                        value={settlementMemo}
                        onChange={(e) => setSettlementMemo(e.target.value)}
                        className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <Button
                      type="submit"
                      size="sm"
                      disabled={
                        busyAction === 'settle' || activeItem.outstandingUsd <= 0
                      }
                      className="whitespace-nowrap shrink-0"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>{p.settleBtn}</span>
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          {snapshot && (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">{p.journalLedgerHeading}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {snapshot.journalEntries.slice(0, 5).map((j) => (
                  <div
                    key={j.id}
                    className="flex items-start justify-between gap-2 border-b border-[#F1F5F9] pb-2 last:border-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <div className="font-mono text-[11px] font-semibold text-[#0F2942]">
                        {j.journalNumber} · {j.referenceCode} ({j.postingDate})
                      </div>
                      <div className="mt-0.5 text-[#334155] truncate">{j.memo}</div>
                    </div>
                    <span className="font-mono text-[11px] font-semibold text-[#059669] tabular-nums whitespace-nowrap shrink-0">
                      ${j.totalDebitUsd.toLocaleString('en-US')}
                    </span>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
