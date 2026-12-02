import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Bot,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FlaskConical,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  Thermometer,
} from 'lucide-react';
import { getTranslations } from '../../i18n';
import {
  decideQcInspectionRequest,
  fetchSupplyChainAdvisoryRequest,
  fetchSupplyChainSnapshot,
  recordGoodsReceiptRequest,
} from '../../services/supplyChainService';
import { Locale } from '../../types/domain';
import { DataClassificationMode, ScopedRecordRef } from '../../types/hermes';
import { ModuleId } from '../../types/navigation';
import {
  LotReleaseStatus,
  MrlLabStatus,
  SupplyChainAiAdvisory,
  SupplyChainSnapshot,
} from '../../types/supplyChain';
import { Button } from '../ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../ui/card';
import { EmptyState } from '../ui/states';

interface ReceivingQcPageProps {
  locale: Locale;
  dataScope: DataClassificationMode;
  onNavigateModule: (moduleId: ModuleId) => void;
  onScopeChange?: (scope: ScopedRecordRef) => void;
}

type QcFilter =
  | 'all'
  | 'quarantined_mrl_hold'
  | 'pending_qc'
  | 'released';

export function ReceivingQcPage({
  locale,
  dataScope,
  onNavigateModule,
  onScopeChange,
}: ReceivingQcPageProps) {
  const t = getTranslations(locale);
  const s = t.supplyChain;

  const [snapshot, setSnapshot] = useState<SupplyChainSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [advisory, setAdvisory] = useState<SupplyChainAiAdvisory | null>(null);

  const [selectedId, setSelectedId] = useState<string>('');
  const [filterStatus, setFilterStatus] = useState<QcFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);

  // Create inbound receipt & QC form
  const [recPoId, setRecPoId] = useState('');
  const [recBlockCode, setRecBlockCode] = useState('BLK-NUB-A1');
  const [recGrossKg, setRecGrossKg] = useState('14400');
  const [recTareKg, setRecTareKg] = useState('400');
  const [recPulpTemp, setRecPulpTemp] = useState('6.8');
  const [recBrix, setRecBrix] = useState('11.4');
  const [recDefectPct, setRecDefectPct] = useState('2.1');
  const [recMaxDefectPct, setRecMaxDefectPct] = useState('4.5');
  const [recMrlLabRef, setRecMrlLabRef] = useState('');
  const [recMrlStatus, setRecMrlStatus] =
    useState<MrlLabStatus>('pending_lab');
  const [recInspector, setRecInspector] = useState('Dr. Hala Mansour');
  const [recNotes, setRecNotes] = useState('');

  // Disposition / Lab update buffer
  const [editMrlStatus, setEditMrlStatus] =
    useState<MrlLabStatus>('pending_lab');
  const [editLabRef, setEditLabRef] = useState('');
  const [editDefectPct, setEditDefectPct] = useState('0');
  const [editNotes, setEditNotes] = useState('');

  const loadSnapshot = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const next = await fetchSupplyChainSnapshot();
      setSnapshot(next);
      if (
        next.qcInspections.length > 0 &&
        !next.qcInspections.some((item) => item.id === selectedId)
      ) {
        setSelectedId(next.qcInspections[0].id);
      }
      if (!recPoId && next.purchaseOrders.length > 0) {
        const eligible =
          next.purchaseOrders.find(
            (p) =>
              p.status === 'approved' || p.status === 'partially_received'
          ) ?? next.purchaseOrders[0];
        setRecPoId(eligible.id);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to load QC inspection logs.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSnapshot();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredInspections = useMemo(() => {
    if (!snapshot) return [];
    const q = searchQuery.trim().toLowerCase();
    return snapshot.qcInspections.filter((rec) => {
      if (filterStatus !== 'all' && rec.lotReleaseStatus !== filterStatus) {
        return false;
      }
      if (!q) return true;
      return (
        rec.receiptCode.toLowerCase().includes(q) ||
        rec.lotCode.toLowerCase().includes(q) ||
        rec.poCode.toLowerCase().includes(q) ||
        rec.supplierName.toLowerCase().includes(q) ||
        rec.productName.toLowerCase().includes(q) ||
        rec.mrlLabRef.toLowerCase().includes(q)
      );
    });
  }, [snapshot, filterStatus, searchQuery]);

  const activeRecord = useMemo(() => {
    if (!snapshot || snapshot.qcInspections.length === 0) return null;
    return (
      snapshot.qcInspections.find((item) => item.id === selectedId) ??
      filteredInspections[0] ??
      snapshot.qcInspections[0]
    );
  }, [snapshot, selectedId, filteredInspections]);

  useEffect(() => {
    if (!activeRecord) return;
    setEditMrlStatus(activeRecord.mrlStatus);
    setEditLabRef(activeRecord.mrlLabRef);
    setEditDefectPct(String(activeRecord.defectPercent));
    setEditNotes(activeRecord.notes);
  }, [activeRecord]);

  useEffect(() => {
    if (!onScopeChange || !activeRecord) return;
    onScopeChange({
      recordType: 'workspace',
      recordId: `qc:${activeRecord.lotCode}`,
      taskType: 'workspace_assist',
      screenName: s.qcTitle,
      label: `${activeRecord.lotCode} · ${activeRecord.productName}`,
      openDraftSnapshot: {
        receiptCode: activeRecord.receiptCode,
        lotCode: activeRecord.lotCode,
        poCode: activeRecord.poCode,
        supplierName: activeRecord.supplierName,
        pulpTempC: activeRecord.pulpTempC,
        defectPercent: activeRecord.defectPercent,
        mrlStatus: activeRecord.mrlStatus,
        lotReleaseStatus: activeRecord.lotReleaseStatus,
      },
    });
  }, [onScopeChange, activeRecord, s.qcTitle]);

  const mrlLabel = (st: MrlLabStatus) => {
    if (st === 'passed') return s.mrlPassed;
    if (st === 'failed_mrl') return s.mrlFailed;
    return s.mrlPending;
  };

  const releaseLabel = (st: LotReleaseStatus) => {
    if (st === 'released') return s.lotReleased;
    if (st === 'quarantined_mrl_hold') return s.lotQuarantined;
    if (st === 'rejected_return') return s.lotRejected;
    return s.lotPending;
  };

  const handleLogReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('create-qc');
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const brixVal = recBrix.trim() ? Number(recBrix) : null;
      const res = await recordGoodsReceiptRequest({
        poId: recPoId,
        farmBlockCode: recBlockCode,
        grossWeightKg: Number(recGrossKg),
        tareWeightKg: Number(recTareKg),
        pulpTempC: Number(recPulpTemp),
        brixPercent:
          brixVal !== null && Number.isFinite(brixVal) ? brixVal : null,
        defectPercent: Number(recDefectPct),
        maxAllowedDefectPercent: Number(recMaxDefectPct),
        mrlLabRef: recMrlLabRef || undefined,
        mrlStatus: recMrlStatus,
        inspectorName: recInspector,
        notes: recNotes || undefined,
      });
      setSnapshot(res.snapshot);
      setSelectedId(res.inspection.id);
      setShowCreateForm(false);
      setRecNotes('');
      setStatusNotice(
        `${res.inspection.lotCode} (${releaseLabel(res.inspection.lotReleaseStatus)})`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to record receipt.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleLotDecision = async (
    decision: 'released' | 'quarantined_mrl_hold' | 'rejected_return'
  ) => {
    if (!activeRecord) return;
    setBusyAction(`decision:${decision}`);
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const next = await decideQcInspectionRequest(activeRecord.id, {
        mrlStatus: editMrlStatus,
        mrlLabRef: editLabRef,
        defectPercent: Number(editDefectPct),
        decision,
        notes: editNotes,
      });
      setSnapshot(next);
      setStatusNotice(`${activeRecord.lotCode}: ${releaseLabel(decision)}`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to update lot disposition.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleAdvisory = async () => {
    setBusyAction('advisory');
    setErrorMsg(null);
    try {
      const res = await fetchSupplyChainAdvisoryRequest(
        'receiving_qc',
        dataScope
      );
      setAdvisory(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to generate advisory.');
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

  const eligiblePos =
    snapshot?.purchaseOrders.filter(
      (p) =>
        p.status === 'approved' ||
        p.status === 'partially_received' ||
        p.status === 'received'
    ) ?? [];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#0F172A]">
            {s.qcTitle}
          </h1>
          <p className="mt-1 text-sm text-[#475569]">{s.qcSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onNavigateModule('farms_suppliers')}
            className="whitespace-nowrap shrink-0"
          >
            <span>{s.openSuppliersBtn}</span>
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
              {busyAction === 'advisory' ? s.generatingAdvisoryBtn : s.advisoryBtn}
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
            <span>{s.refreshBtn}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => setShowCreateForm((v) => !v)}
            className="whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{s.logReceiptBtn}</span>
          </Button>
        </div>
      </div>

      {/* Feedback */}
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
            {s.dismissBtn}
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
            {s.dismissBtn}
          </button>
        </div>
      )}

      {/* KPI Strip */}
      {snapshot && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            {
              label: s.kpiTotalReceipts,
              value: String(snapshot.summary.totalReceiptsCount),
              tone: 'text-[#0F2942]',
            },
            {
              label: s.kpiQuarantinedLots,
              value: String(snapshot.summary.quarantinedLotsCount),
              tone:
                snapshot.summary.quarantinedLotsCount > 0
                  ? 'text-[#B91C1C]'
                  : 'text-[#0F172A]',
            },
            {
              label: s.kpiReleasedLots,
              value: String(snapshot.summary.releasedLotsCount),
              tone: 'text-[#059669]',
            },
            {
              label: s.kpiAvgDefect,
              value: `${snapshot.summary.averageDefectPercent}%`,
              tone: 'text-[#0F2942]',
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

      {/* Read-Only Advisory */}
      {advisory && (
        <Card>
          <CardContent className="p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-[#0F2942]">
                <Bot className="h-4 w-4 text-[#0D9488]" />
                <span>{s.advisoryTitle}</span>
              </div>
              <span className="font-mono text-[11px] text-[#64748B]">
                {advisory.providerLabel}
              </span>
            </div>
            <p className="text-[#0F172A] leading-relaxed">{advisory.summary}</p>
            {advisory.alerts.length > 0 && (
              <ul className="list-disc ps-4 space-y-0.5 text-[#991B1B]">
                {advisory.alerts.map((a, i) => (
                  <li key={i}>{a}</li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      {/* Log Inbound Receipt & QC Form */}
      {showCreateForm && snapshot && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{s.logReceiptTitle}</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleLogReceipt}
              className="grid grid-cols-1 gap-3 md:grid-cols-3"
            >
              <div className="md:col-span-2">
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {s.selectPoLabel}
                </label>
                <select
                  required
                  value={recPoId}
                  onChange={(e) => setRecPoId(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                >
                  {eligiblePos.map((po) => (
                    <option key={po.id} value={po.id}>
                      {po.poCode} · {po.supplierName} — {po.productName} ({po.orderedQuantityMt} MT)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {s.farmBlockLabel}
                </label>
                <input
                  type="text"
                  value={recBlockCode}
                  onChange={(e) => setRecBlockCode(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {s.grossKgLabel}
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={recGrossKg}
                  onChange={(e) => setRecGrossKg(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono tabular-nums text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {s.tareKgLabel}
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={recTareKg}
                  onChange={(e) => setRecTareKg(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono tabular-nums text-[#0F172A]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#334155]">
                    {s.pulpTempLabel}
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    value={recPulpTemp}
                    onChange={(e) => setRecPulpTemp(e.target.value)}
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono tabular-nums text-[#0F172A]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#334155]">
                    {s.brixLabel}
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={recBrix}
                    onChange={(e) => setRecBrix(e.target.value)}
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono tabular-nums text-[#0F172A]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#334155]">
                    {s.defectPctLabel}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.1"
                    required
                    value={recDefectPct}
                    onChange={(e) => setRecDefectPct(e.target.value)}
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono tabular-nums text-[#0F172A]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#334155]">
                    {s.maxDefectPctLabel}
                  </label>
                  <input
                    type="number"
                    min={0.1}
                    max={50}
                    step="0.1"
                    value={recMaxDefectPct}
                    onChange={(e) => setRecMaxDefectPct(e.target.value)}
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono tabular-nums text-[#0F172A]"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {s.mrlStatusLabel}
                </label>
                <select
                  value={recMrlStatus}
                  onChange={(e) =>
                    setRecMrlStatus(e.target.value as MrlLabStatus)
                  }
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                >
                  <option value="pending_lab">{s.mrlPending}</option>
                  <option value="passed">{s.mrlPassed}</option>
                  <option value="failed_mrl">{s.mrlFailed}</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {s.mrlLabRefLabel}
                </label>
                <input
                  type="text"
                  value={recMrlLabRef}
                  onChange={(e) => setRecMrlLabRef(e.target.value)}
                  placeholder="CAPQ-2026-..."
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {s.inspectorLabel}
                </label>
                <input
                  type="text"
                  value={recInspector}
                  onChange={(e) => setRecInspector(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div className="md:col-span-2">
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {s.notesLabel}
                </label>
                <input
                  type="text"
                  value={recNotes}
                  onChange={(e) => setRecNotes(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div className="md:col-span-3 flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowCreateForm(false)}
                >
                  {s.cancelBtn}
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={busyAction === 'create-qc' || eligiblePos.length === 0}
                >
                  {busyAction === 'create-qc' ? s.savingBtn : s.saveReceiptBtn}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Filters + Search */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F1F5F9] p-1">
          {(
            [
              { id: 'all', label: s.qcFilterAll },
              { id: 'quarantined_mrl_hold', label: s.qcFilterQuarantined },
              { id: 'pending_qc', label: s.qcFilterPending },
              { id: 'released', label: s.qcFilterReleased },
            ] as Array<{ id: QcFilter; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterStatus(tab.id)}
              className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                filterStatus === tab.id
                  ? 'bg-white text-[#0F2942] shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-80">
          <Search className="pointer-events-none absolute top-1/2 start-3 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={s.qcSearchPlaceholder}
            className="w-full rounded-lg border border-[#CBD5E1] bg-white py-1.5 ps-8 pe-3 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F2942] focus:outline-none"
          />
        </div>
      </div>

      {/* Master-Detail QC */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <Card>
            <CardContent className="p-0">
              {filteredInspections.length === 0 ? (
                <EmptyState title={s.emptyReceipts} />
              ) : (
                <div className="divide-y divide-[#E2E8F0]">
                  {filteredInspections.map((rec) => {
                    const selected = activeRecord?.id === rec.id;
                    const quarantined =
                      rec.lotReleaseStatus === 'quarantined_mrl_hold' ||
                      rec.lotReleaseStatus === 'rejected_return';
                    return (
                      <button
                        key={rec.id}
                        type="button"
                        onClick={() => setSelectedId(rec.id)}
                        className={`w-full text-start p-4 space-y-2 transition-colors ${
                          selected ? 'bg-[#F8FAFC]' : 'hover:bg-[#F8FAFC]/60'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-mono font-semibold text-[#0F2942] tabular-nums">
                            {rec.lotCode} · {rec.receiptCode}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 font-semibold ${
                              quarantined
                                ? 'text-[#B91C1C]'
                                : rec.lotReleaseStatus === 'released'
                                  ? 'text-[#059669]'
                                  : 'text-[#B45309]'
                            }`}
                          >
                            {quarantined ? (
                              <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                            ) : rec.lotReleaseStatus === 'released' ? (
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            ) : (
                              <Clock className="h-3.5 w-3.5 shrink-0" />
                            )}
                            <span>{releaseLabel(rec.lotReleaseStatus)}</span>
                          </span>
                        </div>

                        <div className="text-sm font-semibold text-[#0F172A]">
                          {rec.productName} ({rec.variety}) — {rec.supplierName}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#475569] font-mono tabular-nums">
                          <span>
                            {(rec.netWeightKg / 1000).toFixed(2)} MT net
                          </span>
                          <span>·</span>
                          <span>{rec.pulpTempC}°C pulp</span>
                          <span>·</span>
                          <span>{rec.defectPercent}% defects</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-7">
          {!activeRecord ? (
            <Card>
              <CardContent className="p-8">
                <EmptyState title={s.emptyReceipts} />
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                  <span className="font-mono font-semibold text-[#0F2942]">
                    {activeRecord.lotCode}
                  </span>
                  <span>·</span>
                  <span className="font-mono">{activeRecord.poCode}</span>
                  <span>·</span>
                  <span className="font-mono">{activeRecord.farmBlockCode}</span>
                  {activeRecord.isDemoData && (
                    <>
                      <span>·</span>
                      <span className="font-medium text-[#B45309]">
                        {s.demoRecordNotice}
                      </span>
                    </>
                  )}
                </div>
                <CardTitle>
                  {activeRecord.productName} · {activeRecord.supplierName}
                </CardTitle>
                <CardDescription>
                  {activeRecord.receivedDate} · {s.inspectorLabel}:{' '}
                  {activeRecord.inspectorName}
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-3 border-y border-[#E2E8F0] py-3 text-xs sm:grid-cols-4 font-mono tabular-nums">
                  <div>
                    <div className="text-[#64748B]">Net Weight</div>
                    <div className="mt-0.5 font-semibold text-[#0F172A]">
                      {activeRecord.netWeightKg.toLocaleString('en-US')} kg
                    </div>
                  </div>
                  <div>
                    <div className="text-[#64748B] inline-flex items-center gap-1">
                      <Thermometer className="h-3 w-3" />
                      <span>Pulp Temp</span>
                    </div>
                    <div className="mt-0.5 font-semibold text-[#0F172A]">
                      {activeRecord.pulpTempC} °C
                    </div>
                  </div>
                  <div>
                    <div className="text-[#64748B]">Defect %</div>
                    <div
                      className={`mt-0.5 font-semibold ${
                        activeRecord.defectPercent >
                        activeRecord.maxAllowedDefectPercent
                          ? 'text-[#B91C1C]'
                          : 'text-[#059669]'
                      }`}
                    >
                      {activeRecord.defectPercent}% (max{' '}
                      {activeRecord.maxAllowedDefectPercent}%)
                    </div>
                  </div>
                  <div>
                    <div className="text-[#64748B] inline-flex items-center gap-1">
                      <FlaskConical className="h-3 w-3" />
                      <span>MRL</span>
                    </div>
                    <div className="mt-0.5 font-semibold text-[#0F2942]">
                      {mrlLabel(activeRecord.mrlStatus)}
                    </div>
                  </div>
                </div>

                {activeRecord.quarantineReason && (
                  <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs text-[#991B1B]">
                    {activeRecord.quarantineReason}
                  </div>
                )}

                <div className="space-y-3 border-t border-[#E2E8F0] pt-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#0F2942]">
                      <ClipboardCheck className="h-4 w-4 text-[#0D9488]" />
                      <span>{s.updateLabDecisionTitle}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigateModule('tasks_approvals')}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D9488] hover:underline whitespace-nowrap shrink-0"
                    >
                      <span>{s.openTasksBtn}</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <p className="text-[11px] text-[#64748B]">
                    {s.quarantineRuleNotice}
                  </p>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#334155]">
                        {s.mrlStatusLabel}
                      </label>
                      <select
                        value={editMrlStatus}
                        onChange={(e) =>
                          setEditMrlStatus(e.target.value as MrlLabStatus)
                        }
                        className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                      >
                        <option value="pending_lab">{s.mrlPending}</option>
                        <option value="passed">{s.mrlPassed}</option>
                        <option value="failed_mrl">{s.mrlFailed}</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#334155]">
                        {s.mrlLabRefLabel}
                      </label>
                      <input
                        type="text"
                        value={editLabRef}
                        onChange={(e) => setEditLabRef(e.target.value)}
                        className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono text-[#0F172A]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#334155]">
                        {s.defectPctLabel}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="0.1"
                        value={editDefectPct}
                        onChange={(e) => setEditDefectPct(e.target.value)}
                        className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono tabular-nums text-[#0F172A]"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="mb-1 block text-xs font-medium text-[#334155]">
                        {s.notesLabel}
                      </label>
                      <input
                        type="text"
                        value={editNotes}
                        onChange={(e) => setEditNotes(e.target.value)}
                        className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => handleLotDecision('released')}
                      disabled={busyAction !== null}
                      className="whitespace-nowrap shrink-0"
                    >
                      {s.releaseLotBtn}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => handleLotDecision('quarantined_mrl_hold')}
                      disabled={busyAction !== null}
                      className="whitespace-nowrap shrink-0"
                    >
                      {s.holdLotBtn}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => handleLotDecision('rejected_return')}
                      disabled={busyAction !== null}
                      className="whitespace-nowrap shrink-0 text-[#B91C1C]"
                    >
                      {s.rejectLotBtn}
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
