import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Bot,
  Plus,
  QrCode,
  RefreshCw,
  ScanBarcode,
  Search,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { getTranslations } from '../../i18n';
import {
  createTraceabilityChainRequest,
  fetchPhase06AdvisoryRequest,
  fetchPhase06Snapshot,
  runRecallSimulationRequest,
} from '../../services/phase06Service';
import { Locale } from '../../types/domain';
import { DataClassificationMode, ScopedRecordRef } from '../../types/hermes';
import { ModuleId } from '../../types/navigation';
import {
  Phase06AiAdvisory,
  Phase06Snapshot,
  TraceChainStatus,
} from '../../types/phase06';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { EmptyState } from '../ui/states';

interface ComplianceTraceabilityPageProps {
  locale: Locale;
  dataScope: DataClassificationMode;
  onNavigateModule: (moduleId: ModuleId) => void;
  onScopeChange?: (scope: ScopedRecordRef) => void;
}

type ChainFilter = 'all' | 'verified_complete' | 'action_required';

export function ComplianceTraceabilityPage({
  locale,
  dataScope,
  onNavigateModule,
  onScopeChange,
}: ComplianceTraceabilityPageProps) {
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
  const [filterMode, setFilterMode] = useState<ChainFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);

  // Create Trace Chain State
  const [farmBlockCode, setFarmBlockCode] = useState('BLK-NUB-C04');
  const [qcLotCode, setQcLotCode] = useState('LOT-2026-1101');
  const [batchCode, setBatchCode] = useState('BATCH-2026-201');
  const [inventoryCode, setInventoryCode] = useState('INV-2026-901');
  const [packetCode, setPacketCode] = useState('DOC-PKT-2026-301');
  const [shipmentCode, setShipmentCode] = useState('SHP-2026-501');
  const [containerOrAwb, setContainerOrAwb] = useState('MSKU9044128');
  const [buyerName, setBuyerName] = useState('EuroFresh Citrus GmbH');
  const [destinationCountry, setDestinationCountry] = useState('Germany');
  const [notes, setNotes] = useState('');

  // Recall Simulation State
  const [recallDirection, setRecallDirection] = useState<
    'backward_from_container' | 'forward_from_block'
  >('backward_from_container');
  const [recallQuery, setRecallQuery] = useState('MSKU9044128');

  const loadSnapshot = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const next = await fetchPhase06Snapshot();
      setSnapshot(next);
      if (
        next.traceChains.length > 0 &&
        !next.traceChains.some((c) => c.id === selectedId)
      ) {
        setSelectedId(next.traceChains[0].id);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to load traceability chains.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSnapshot();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredChains = useMemo(() => {
    if (!snapshot) return [];
    const q = searchQuery.trim().toLowerCase();
    return snapshot.traceChains.filter((c) => {
      if (filterMode === 'verified_complete' && c.status !== 'verified_complete') {
        return false;
      }
      if (filterMode === 'action_required' && c.status !== 'action_required') {
        return false;
      }
      if (!q) return true;
      return (
        c.traceCode.toLowerCase().includes(q) ||
        c.ggnNumber.toLowerCase().includes(q) ||
        c.farmBlockCode.toLowerCase().includes(q) ||
        c.qcLotCode.toLowerCase().includes(q) ||
        (c.containerOrAwb || '').toLowerCase().includes(q) ||
        c.buyerName.toLowerCase().includes(q)
      );
    });
  }, [snapshot, filterMode, searchQuery]);

  const activeChain = useMemo(() => {
    if (!snapshot || snapshot.traceChains.length === 0) return null;
    return (
      snapshot.traceChains.find((c) => c.id === selectedId) ??
      filteredChains[0] ??
      snapshot.traceChains[0]
    );
  }, [snapshot, selectedId, filteredChains]);

  useEffect(() => {
    if (!onScopeChange || !activeChain) return;
    onScopeChange({
      recordType: 'workspace',
      recordId: `trace:${activeChain.traceCode}`,
      taskType: 'workspace_assist',
      screenName: p.complianceTitle,
      label: `${activeChain.traceCode} · ${activeChain.qcLotCode}`,
      openDraftSnapshot: {
        traceCode: activeChain.traceCode,
        ggnNumber: activeChain.ggnNumber,
        farmBlockCode: activeChain.farmBlockCode,
        qcLotCode: activeChain.qcLotCode,
        shipmentCode: activeChain.shipmentCode,
        mrlCompliant: activeChain.mrlCompliant,
        status: activeChain.status,
      },
    });
  }, [onScopeChange, activeChain, p.complianceTitle]);

  const statusLabel = (st: TraceChainStatus) =>
    st === 'verified_complete' ? p.chainVerified : p.chainActionRequired;

  const handleCreateChain = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('create-chain');
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const res = await createTraceabilityChainRequest({
        farmBlockCode,
        qcLotCode,
        batchCode: batchCode || null,
        inventoryCode: inventoryCode || null,
        packetCode: packetCode || null,
        shipmentCode: shipmentCode || null,
        containerOrAwb: containerOrAwb || null,
        buyerName,
        destinationCountry,
        notes: notes || undefined,
      });
      setSnapshot(res.snapshot);
      setSelectedId(res.chain.id);
      setShowCreateForm(false);
      setNotes('');
      setStatusNotice(`${res.chain.traceCode} (${res.chain.qcLotCode})`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to register trace chain.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunRecall = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('recall-sim');
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const res = await runRecallSimulationRequest({
        direction: recallDirection,
        triggerQuery: recallQuery,
      });
      setSnapshot(res.snapshot);
      setStatusNotice(
        `${res.simulation.simulationCode}: ${res.simulation.summary}`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to execute recall trace.'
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
        'compliance_traceability',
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

  const mrlCoveragePct =
    snapshot && snapshot.traceChains.length > 0
      ? Math.round(
          (snapshot.traceChains.filter((t) => t.mrlCompliant).length /
            snapshot.traceChains.length) *
            100
        )
      : 100;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#0F172A]">
            {p.complianceTitle}
          </h1>
          <p className="mt-1 text-sm text-[#475569]">{p.complianceSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onNavigateModule('receiving_qc')}
            className="whitespace-nowrap shrink-0"
          >
            <span>{p.openQcBtn}</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onNavigateModule('export_documentation')}
            className="whitespace-nowrap shrink-0"
          >
            <span>{p.openDocsBtn}</span>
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
            size="sm"
            onClick={() => setShowCreateForm((v) => !v)}
            className="whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{p.addChainBtn}</span>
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
              label: p.kpiVerifiedChains,
              value: String(snapshot.summary.verifiedChainsCount),
              tone: 'text-[#059669]',
            },
            {
              label: p.kpiActionRequiredChains,
              value: String(snapshot.summary.actionRequiredChainsCount),
              tone:
                snapshot.summary.actionRequiredChainsCount > 0
                  ? 'text-[#B91C1C]'
                  : 'text-[#0F172A]',
            },
            {
              label: p.kpiRecallSims,
              value: String(snapshot.summary.recallSimulationsCount),
              tone: 'text-[#0F2942]',
            },
            {
              label: p.kpiComplianceScore,
              value: `${mrlCoveragePct}%`,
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

      {/* Register Trace Chain Form */}
      {showCreateForm && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{p.createChainTitle}</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleCreateChain}
              className="grid grid-cols-1 gap-3 md:grid-cols-3"
            >
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.farmBlockLabel}
                </label>
                <input
                  type="text"
                  required
                  value={farmBlockCode}
                  onChange={(e) => setFarmBlockCode(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.qcLotCodeLabel}
                </label>
                <input
                  type="text"
                  required
                  value={qcLotCode}
                  onChange={(e) => setQcLotCode(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.batchCodeLabel}
                </label>
                <input
                  type="text"
                  value={batchCode}
                  onChange={(e) => setBatchCode(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.inventoryCodeLabel}
                </label>
                <input
                  type="text"
                  value={inventoryCode}
                  onChange={(e) => setInventoryCode(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.packetCodeLabel}
                </label>
                <input
                  type="text"
                  value={packetCode}
                  onChange={(e) => setPacketCode(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.shipmentCodeLabel}
                </label>
                <input
                  type="text"
                  value={shipmentCode}
                  onChange={(e) => setShipmentCode(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.containerAwbLabel}
                </label>
                <input
                  type="text"
                  value={containerOrAwb}
                  onChange={(e) => setContainerOrAwb(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.buyerNameLabel}
                </label>
                <input
                  type="text"
                  required
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.destCountryLabel}
                </label>
                <input
                  type="text"
                  value={destinationCountry}
                  onChange={(e) => setDestinationCountry(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div className="md:col-span-3">
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.notesLabel}
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div className="md:col-span-3 flex items-center justify-end gap-2">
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
                  disabled={busyAction === 'create-chain'}
                  className="whitespace-nowrap shrink-0"
                >
                  <ScanBarcode className="h-3.5 w-3.5" />
                  <span>{p.submitChainBtn}</span>
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Rapid Recall Simulation Bar */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <ShieldAlert className="h-4 w-4 text-[#0D9488]" />
            <span>{p.recallSimTitle}</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleRunRecall}
            className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end"
          >
            <div className="md:col-span-5">
              <select
                value={recallDirection}
                onChange={(e) =>
                  setRecallDirection(
                    e.target.value as
                      | 'backward_from_container'
                      | 'forward_from_block'
                  )
                }
                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
              >
                <option value="backward_from_container">
                  {p.recallDirectionBackward}
                </option>
                <option value="forward_from_block">
                  {p.recallDirectionForward}
                </option>
              </select>
            </div>
            <div className="md:col-span-5">
              <label className="mb-1 block text-[11px] font-medium text-[#475569]">
                {p.recallQueryLabel}
              </label>
              <input
                type="text"
                required
                value={recallQuery}
                onChange={(e) => setRecallQuery(e.target.value)}
                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono text-[#0F172A]"
              />
            </div>
            <div className="md:col-span-2">
              <Button
                type="submit"
                size="sm"
                disabled={busyAction === 'recall-sim'}
                className="w-full whitespace-nowrap shrink-0"
              >
                {p.runRecallBtn}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Filters & Search */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-white p-1">
          {(
            [
              { id: 'all', label: p.filterAllChains },
              { id: 'verified_complete', label: p.filterVerifiedChains },
              { id: 'action_required', label: p.filterActionChains },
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
        <div className="space-y-2.5 lg:col-span-5">
          {filteredChains.length === 0 ? (
            <Card>
              <CardContent className="p-6">
                <EmptyState title={p.emptyChains} description={p.complianceSubtitle} />
              </CardContent>
            </Card>
          ) : (
            filteredChains.map((c) => {
              const selected = activeChain?.id === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedId(c.id)}
                  className={`w-full rounded-xl border p-4 text-start transition-colors ${
                    selected
                      ? 'border-[#0D9488] bg-[#F0FDFA]/50'
                      : 'border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono text-[11px] font-semibold text-[#0F2942]">
                        {c.traceCode} · GGN {c.ggnNumber}
                      </div>
                      <div className="mt-0.5 text-sm font-semibold text-[#0F172A] truncate">
                        {c.productName} — {c.farmName}
                      </div>
                      <div className="mt-0.5 text-xs text-[#64748B] truncate">
                        {c.farmBlockCode} &rarr; {c.qcLotCode} &rarr;{' '}
                        {c.containerOrAwb ?? 'Pending Container'}
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                        c.status === 'verified_complete'
                          ? 'text-[#059669]'
                          : 'text-[#B91C1C]'
                      }`}
                    >
                      {statusLabel(c.status)}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Chain Detail & Recall History */}
        <div className="space-y-4 lg:col-span-7">
          {activeChain && (
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-xs font-semibold text-[#0D9488]">
                      {activeChain.traceCode} · {activeChain.qcLotCode} ·{' '}
                      {activeChain.mrlLabRef}
                    </div>
                    <CardTitle className="mt-1 text-base">
                      {activeChain.farmName} ({activeChain.farmBlockCode})
                    </CardTitle>
                    <p className="mt-0.5 text-xs text-[#64748B]">
                      {activeChain.buyerName} · {activeChain.destinationCountry}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-semibold ${
                      activeChain.status === 'verified_complete'
                        ? 'text-[#059669]'
                        : 'text-[#B91C1C]'
                    }`}
                  >
                    {statusLabel(activeChain.status)}
                  </span>
                </div>
              </CardHeader>
              <CardContent className="space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 sm:grid-cols-3">
                  <div>
                    <div className="text-[#64748B]">PO / QC Lot</div>
                    <div className="mt-0.5 font-mono font-bold text-[#0F172A]">
                      {activeChain.poCode} / {activeChain.qcLotCode}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#64748B]">Batch / Cold Lot</div>
                    <div className="mt-0.5 font-mono font-bold text-[#0F172A]">
                      {activeChain.batchCode ?? '—'} / {activeChain.inventoryCode ?? '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#64748B]">Shipment / Unit</div>
                    <div className="mt-0.5 font-mono font-bold text-[#0D9488]">
                      {activeChain.shipmentCode ?? '—'} ·{' '}
                      {activeChain.containerOrAwb ?? '—'}
                    </div>
                  </div>
                </div>

                <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <div className="flex items-center gap-1.5 font-semibold text-[#0F2942]">
                    <QrCode className="h-3.5 w-3.5 text-[#0D9488]" />
                    <span>{p.qrPayloadLabel}</span>
                  </div>
                  <div className="mt-1 font-mono text-[11px] break-all text-[#334155]">
                    {activeChain.qrPayloadUri}
                  </div>
                </div>

                {activeChain.notes && (
                  <p className="text-[#475569]">{activeChain.notes}</p>
                )}
              </CardContent>
            </Card>
          )}

          {snapshot && snapshot.recallSimulations.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">{p.recallSimTitle}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {snapshot.recallSimulations.slice(0, 4).map((sim) => (
                  <div
                    key={sim.id}
                    className="flex items-start justify-between gap-3 border-b border-[#F1F5F9] pb-2 last:border-0 last:pb-0"
                  >
                    <div>
                      <div className="font-mono text-[11px] font-semibold text-[#0F2942]">
                        {sim.simulationCode} · {sim.triggerQuery}
                      </div>
                      <div className="mt-0.5 text-[#334155]">{sim.summary}</div>
                    </div>
                    <span className="font-mono text-[11px] font-semibold text-[#0D9488] tabular-nums whitespace-nowrap shrink-0">
                      {sim.totalExposureKg.toLocaleString('en-US')} kg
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
