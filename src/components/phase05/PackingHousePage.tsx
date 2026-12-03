import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Bot,
  CheckCircle2,
  Factory,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { getTranslations } from '../../i18n';
import {
  advanceProductionBatchRequest,
  createProductionBatchRequest,
  fetchPhase05AdvisoryRequest,
  fetchPhase05Snapshot,
} from '../../services/phase05Service';
import { Locale } from '../../types/domain';
import { DataClassificationMode, ScopedRecordRef } from '../../types/hermes';
import { ModuleId } from '../../types/navigation';
import {
  PackingLineStage,
  Phase05AiAdvisory,
  Phase05Snapshot,
} from '../../types/phase05';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { EmptyState } from '../ui/states';

interface PackingHousePageProps {
  locale: Locale;
  dataScope: DataClassificationMode;
  onNavigateModule: (moduleId: ModuleId) => void;
  onScopeChange?: (scope: ScopedRecordRef) => void;
}

type BatchFilter = 'all' | 'active' | 'completed';

export function PackingHousePage({
  locale,
  dataScope,
  onNavigateModule,
  onScopeChange,
}: PackingHousePageProps) {
  const t = getTranslations(locale);
  const p = t.phase05;
  const dismissLabel = t.supplyChain.dismissBtn;

  const [snapshot, setSnapshot] = useState<Phase05Snapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [advisory, setAdvisory] = useState<Phase05AiAdvisory | null>(null);

  const [selectedId, setSelectedId] = useState<string>('');
  const [filterMode, setFilterMode] = useState<BatchFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);

  // Schedule batch form state
  const [sourceLotCode, setSourceLotCode] = useState('');
  const [facilityName, setFacilityName] = useState('Nubariya Packhouse Line B');
  const [lineName, setLineName] = useState('Optical Sizer Line 02');
  const [grade, setGrade] = useState('Class I Export');
  const [cartonSpec, setCartonSpec] = useState(
    '15kg Telescoping Carton (Count 56/64)'
  );
  const [rawInputKg, setRawInputKg] = useState('14000');
  const [targetColdRoomId, setTargetColdRoomId] = useState('');
  const [supervisorName, setSupervisorName] = useState('Eng. Mahmoud Reda');
  const [notes, setNotes] = useState('');

  // Edit active batch buffer
  const [editStage, setEditStage] = useState<PackingLineStage>('sorting_grading');
  const [editPackedKg, setEditPackedKg] = useState('0');
  const [editCullsKg, setEditCullsKg] = useState('0');
  const [editCartons, setEditCartons] = useState('0');
  const [editPallets, setEditPallets] = useState('0');

  const loadSnapshot = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const next = await fetchPhase05Snapshot();
      setSnapshot(next);
      if (
        next.batches.length > 0 &&
        !next.batches.some((item) => item.id === selectedId)
      ) {
        setSelectedId(next.batches[0].id);
      }
      if (!sourceLotCode && next.availableReleasedQcLots.length > 0) {
        setSourceLotCode(next.availableReleasedQcLots[0].lotCode);
      }
      if (!targetColdRoomId && next.coldRooms.length > 0) {
        setTargetColdRoomId(next.coldRooms[0].id);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to load packing batches.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSnapshot();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredBatches = useMemo(() => {
    if (!snapshot) return [];
    const q = searchQuery.trim().toLowerCase();
    return snapshot.batches.filter((b) => {
      if (filterMode === 'active' && b.stage === 'palletized_completed') {
        return false;
      }
      if (filterMode === 'completed' && b.stage !== 'palletized_completed') {
        return false;
      }
      if (!q) return true;
      return (
        b.batchCode.toLowerCase().includes(q) ||
        b.sourceLotCode.toLowerCase().includes(q) ||
        b.productName.toLowerCase().includes(q) ||
        b.supplierName.toLowerCase().includes(q) ||
        b.facilityName.toLowerCase().includes(q)
      );
    });
  }, [snapshot, filterMode, searchQuery]);

  const activeBatch = useMemo(() => {
    if (!snapshot || snapshot.batches.length === 0) return null;
    return (
      snapshot.batches.find((b) => b.id === selectedId) ??
      filteredBatches[0] ??
      snapshot.batches[0]
    );
  }, [snapshot, selectedId, filteredBatches]);

  useEffect(() => {
    if (!activeBatch) return;
    setEditStage(activeBatch.stage);
    setEditPackedKg(String(activeBatch.packedOutputKg));
    setEditCullsKg(String(activeBatch.cullsWasteKg));
    setEditCartons(String(activeBatch.cartonCount));
    setEditPallets(String(activeBatch.palletCount));
  }, [activeBatch]);

  useEffect(() => {
    if (!onScopeChange || !activeBatch) return;
    onScopeChange({
      recordType: 'workspace',
      recordId: `packing:${activeBatch.batchCode}`,
      taskType: 'workspace_assist',
      screenName: p.packingTitle,
      label: `${activeBatch.batchCode} · ${activeBatch.productName}`,
      openDraftSnapshot: {
        batchCode: activeBatch.batchCode,
        sourceLotCode: activeBatch.sourceLotCode,
        stage: activeBatch.stage,
        rawInputKg: activeBatch.rawInputKg,
        packedOutputKg: activeBatch.packedOutputKg,
        cullsWasteKg: activeBatch.cullsWasteKg,
        yieldPercent: activeBatch.yieldPercent,
        transferredToInventory: activeBatch.transferredToInventory,
      },
    });
  }, [onScopeChange, activeBatch, p.packingTitle]);

  const stageLabel = (st: PackingLineStage) => {
    if (st === 'scheduled') return p.stageScheduled;
    if (st === 'sorting_grading') return p.stageSorting;
    if (st === 'washing_waxing') return p.stageWashing;
    if (st === 'carton_packing') return p.stagePacking;
    return p.stageCompleted;
  };

  const handleScheduleBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('create-batch');
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const res = await createProductionBatchRequest({
        sourceLotCode,
        facilityName,
        lineName,
        grade,
        cartonSpec,
        rawInputKg: Number(rawInputKg),
        targetColdRoomId: targetColdRoomId || undefined,
        supervisorName,
        notes: notes || undefined,
      });
      setSnapshot(res.snapshot);
      setSelectedId(res.batch.id);
      setShowCreateForm(false);
      setNotes('');
      setStatusNotice(`${res.batch.batchCode} (${res.batch.sourceLotCode})`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to schedule production batch.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleUpdateBatch = async (transferToColdRoom: boolean) => {
    if (!activeBatch) return;
    setBusyAction(transferToColdRoom ? 'transfer-cold' : 'update-batch');
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const next = await advanceProductionBatchRequest(activeBatch.id, {
        stage: transferToColdRoom ? 'palletized_completed' : editStage,
        packedOutputKg: Number(editPackedKg),
        cullsWasteKg: Number(editCullsKg),
        cartonCount: Number(editCartons),
        palletCount: Number(editPallets),
        transferToColdRoom,
      });
      setSnapshot(next);
      setStatusNotice(
        transferToColdRoom
          ? `${activeBatch.batchCode}: ${p.transferredLabel}`
          : `${activeBatch.batchCode}: ${stageLabel(editStage)}`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to update packing batch.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleAdvisory = async () => {
    setBusyAction('advisory');
    setErrorMsg(null);
    try {
      const res = await fetchPhase05AdvisoryRequest(
        'packing_house_production',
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
            {p.packingTitle}
          </h1>
          <p className="mt-1 text-sm text-[#475569]">{p.packingSubtitle}</p>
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
            onClick={() => onNavigateModule('inventory_warehousing')}
            className="whitespace-nowrap shrink-0"
          >
            <span>{p.openInventoryBtn}</span>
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
            <span>{p.scheduleBatchBtn}</span>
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
              label: p.kpiActiveBatches,
              value: String(snapshot.summary.activeBatchesCount),
              tone: 'text-[#0F2942]',
            },
            {
              label: p.kpiCompletedBatches,
              value: String(snapshot.summary.completedBatchesCount),
              tone: 'text-[#059669]',
            },
            {
              label: p.kpiAvgYield,
              value: `${snapshot.summary.averagePackingYieldPct}%`,
              tone: 'text-[#0D9488]',
            },
            {
              label: p.kpiReleasedQcPool,
              value: String(snapshot.availableReleasedQcLots.length),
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

      {/* AI Advisory Card */}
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
                <div className="font-semibold text-[#991B1B]">
                  {p.advisorRisks}
                </div>
                <ul className="mt-1 list-disc ps-4 space-y-0.5 text-[#991B1B]">
                  {advisory.risks.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            )}
            {advisory.recommendations.length > 0 && (
              <div>
                <div className="font-semibold text-[#0F766E]">
                  {p.advisorActions}
                </div>
                <ul className="mt-1 list-disc ps-4 space-y-0.5 text-[#334155]">
                  {advisory.recommendations.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Create Batch Form */}
      {showCreateForm && snapshot && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{p.createBatchTitle}</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleScheduleBatch}
              className="grid grid-cols-1 gap-3 md:grid-cols-3"
            >
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.sourceLotLabel}
                </label>
                <select
                  required
                  value={sourceLotCode}
                  onChange={(e) => setSourceLotCode(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                >
                  {snapshot.availableReleasedQcLots.map((lot) => (
                    <option key={lot.id} value={lot.lotCode}>
                      {lot.lotCode} · {lot.productName} ({lot.netWeightKg.toLocaleString('en-US')} kg)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.facilityLabel}
                </label>
                <input
                  type="text"
                  required
                  value={facilityName}
                  onChange={(e) => setFacilityName(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.lineLabel}
                </label>
                <input
                  type="text"
                  value={lineName}
                  onChange={(e) => setLineName(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div className="md:col-span-2">
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.cartonSpecLabel}
                </label>
                <input
                  type="text"
                  required
                  value={cartonSpec}
                  onChange={(e) => setCartonSpec(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.rawInputKgLabel}
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={rawInputKg}
                  onChange={(e) => setRawInputKg(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono tabular-nums text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.targetColdRoomLabel}
                </label>
                <select
                  value={targetColdRoomId}
                  onChange={(e) => setTargetColdRoomId(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                >
                  {snapshot.coldRooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.roomCode} · {r.roomName} ({r.targetTempC}°C)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.gradeLabel}
                </label>
                <input
                  type="text"
                  value={grade}
                  onChange={(e) => setGrade(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.supervisorLabel}
                </label>
                <input
                  type="text"
                  value={supervisorName}
                  onChange={(e) => setSupervisorName(e.target.value)}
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
                  disabled={busyAction === 'create-batch' || !sourceLotCode}
                  className="whitespace-nowrap shrink-0"
                >
                  <Factory className="h-3.5 w-3.5" />
                  <span>{p.submitBatchBtn}</span>
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Rule Banner */}
      <div className="flex items-start gap-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-xs text-[#475569]">
        <ShieldAlert className="h-4 w-4 text-[#0D9488] shrink-0 mt-0.5" />
        <span>{p.massBalanceRuleNotice}</span>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-white p-1">
          {(
            [
              { id: 'all', label: p.filterAllBatches },
              { id: 'active', label: p.filterActiveBatches },
              { id: 'completed', label: p.filterCompletedBatches },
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
          {filteredBatches.length === 0 ? (
            <Card>
              <CardContent className="p-6">
                <EmptyState
                  title={p.emptyBatches}
                  description={p.massBalanceRuleNotice}
                />
              </CardContent>
            </Card>
          ) : (
            filteredBatches.map((b) => {
              const selected = activeBatch?.id === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setSelectedId(b.id)}
                  className={`w-full rounded-xl border p-4 text-start transition-colors ${
                    selected
                      ? 'border-[#0D9488] bg-[#F0FDFA]/50'
                      : 'border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono text-[11px] font-semibold text-[#0F2942]">
                        {b.batchCode} · {b.sourceLotCode}
                      </div>
                      <div className="mt-0.5 text-sm font-semibold text-[#0F172A] truncate">
                        {b.productName} ({b.variety})
                      </div>
                      <div className="mt-0.5 text-xs text-[#64748B] truncate">
                        {b.facilityName} · {b.cartonSpec}
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                        b.stage === 'palletized_completed'
                          ? 'text-[#059669]'
                          : 'text-[#0284C7]'
                      }`}
                    >
                      {stageLabel(b.stage)}
                    </span>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-[#F1F5F9] pt-2 text-[11px] text-[#475569] tabular-nums">
                    <span>
                      {b.rawInputKg.toLocaleString('en-US')} kg &rarr;{' '}
                      {b.packedOutputKg.toLocaleString('en-US')} kg
                    </span>
                    <span className="font-semibold text-[#0F172A]">
                      {b.yieldPercent}% · {b.palletCount} plt
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Batch Execution Workbench */}
        <div className="lg:col-span-7">
          {activeBatch ? (
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-xs font-semibold text-[#0D9488]">
                      {activeBatch.batchCode} · {activeBatch.sourceLotCode} ({activeBatch.sourcePoCode})
                    </div>
                    <CardTitle className="mt-1 text-base">
                      {activeBatch.productName} — {activeBatch.variety}
                    </CardTitle>
                    <p className="mt-0.5 text-xs text-[#64748B]">
                      {activeBatch.facilityName} · {activeBatch.lineName} · {activeBatch.supervisorName}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-semibold ${
                      activeBatch.transferredToInventory
                        ? 'text-[#059669]'
                        : 'text-[#0284C7]'
                    }`}
                  >
                    {activeBatch.transferredToInventory
                      ? p.transferredLabel
                      : stageLabel(activeBatch.stage)}
                  </span>
                </div>
              </CardHeader>
              <CardContent className="space-y-4 text-xs">
                {/* Summary KPI cells */}
                <div className="grid grid-cols-2 gap-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 sm:grid-cols-4">
                  <div>
                    <div className="text-[#64748B]">{p.rawInputKgLabel}</div>
                    <div className="mt-0.5 font-mono font-bold text-[#0F172A] tabular-nums">
                      {activeBatch.rawInputKg.toLocaleString('en-US')} kg
                    </div>
                  </div>
                  <div>
                    <div className="text-[#64748B]">{p.packedOutputKgLabel}</div>
                    <div className="mt-0.5 font-mono font-bold text-[#059669] tabular-nums">
                      {activeBatch.packedOutputKg.toLocaleString('en-US')} kg
                    </div>
                  </div>
                  <div>
                    <div className="text-[#64748B]">{p.cullsWasteKgLabel}</div>
                    <div className="mt-0.5 font-mono font-bold text-[#B45309] tabular-nums">
                      {activeBatch.cullsWasteKg.toLocaleString('en-US')} kg
                    </div>
                  </div>
                  <div>
                    <div className="text-[#64748B]">{p.yieldLabel}</div>
                    <div className="mt-0.5 font-mono font-bold text-[#0D9488] tabular-nums">
                      {activeBatch.yieldPercent}%
                    </div>
                  </div>
                </div>

                {/* Line Execution Form */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block font-medium text-[#334155]">
                      {p.lineStageLabel}
                    </label>
                    <select
                      value={editStage}
                      onChange={(e) =>
                        setEditStage(e.target.value as PackingLineStage)
                      }
                      className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                    >
                      <option value="scheduled">{p.stageScheduled}</option>
                      <option value="sorting_grading">{p.stageSorting}</option>
                      <option value="washing_waxing">{p.stageWashing}</option>
                      <option value="carton_packing">{p.stagePacking}</option>
                      <option value="palletized_completed">{p.stageCompleted}</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block font-medium text-[#334155]">
                      {p.packedOutputKgLabel}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={editPackedKg}
                      onChange={(e) => setEditPackedKg(e.target.value)}
                      className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono tabular-nums text-[#0F172A]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-medium text-[#334155]">
                      {p.cullsWasteKgLabel}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={editCullsKg}
                      onChange={(e) => setEditCullsKg(e.target.value)}
                      className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono tabular-nums text-[#0F172A]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-medium text-[#334155]">
                      {p.cartonCountLabel}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={editCartons}
                      onChange={(e) => setEditCartons(e.target.value)}
                      className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono tabular-nums text-[#0F172A]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-medium text-[#334155]">
                      {p.palletCountLabel}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={editPallets}
                      onChange={(e) => setEditPallets(e.target.value)}
                      className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono tabular-nums text-[#0F172A]"
                    />
                  </div>
                </div>

                {activeBatch.notes && (
                  <p className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[#475569]">
                    {activeBatch.notes}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#F1F5F9] pt-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busyAction !== null}
                    onClick={() => handleUpdateBatch(false)}
                    className="whitespace-nowrap shrink-0"
                  >
                    <span>{p.updateBatchBtn}</span>
                  </Button>
                  {!activeBatch.transferredToInventory && (
                    <Button
                      type="button"
                      size="sm"
                      disabled={busyAction !== null}
                      onClick={() => handleUpdateBatch(true)}
                      className="whitespace-nowrap shrink-0"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>{p.transferColdRoomBtn}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="p-8">
                <EmptyState
                  title={p.emptyBatches}
                  description={p.massBalanceRuleNotice}
                />
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
