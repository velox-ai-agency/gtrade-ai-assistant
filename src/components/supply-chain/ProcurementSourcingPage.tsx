import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Bot,
  CheckCircle2,
  Clock,
  Plus,
  RefreshCw,
  Search,
  ShoppingBag,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { getTranslations } from '../../i18n';
import {
  approveSupplyChainPoRequest,
  cancelSupplyChainPoRequest,
  createSupplyChainPoRequest,
  fetchSupplyChainAdvisoryRequest,
  fetchSupplyChainSnapshot,
} from '../../services/supplyChainService';
import { Locale } from '../../types/domain';
import { DataClassificationMode, ScopedRecordRef } from '../../types/hermes';
import { ModuleId } from '../../types/navigation';
import {
  ProcurementModel,
  PurchaseOrderStatus,
  SupplyChainAiAdvisory,
  SupplyChainSnapshot,
} from '../../types/supplyChain';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { EmptyState } from '../ui/states';

interface ProcurementSourcingPageProps {
  locale: Locale;
  dataScope: DataClassificationMode;
  onNavigateModule: (moduleId: ModuleId) => void;
  onScopeChange?: (scope: ScopedRecordRef) => void;
}

type PoFilter = 'all' | 'raw_harvest' | 'finished_packed' | 'pending_approval';

export function ProcurementSourcingPage({
  locale,
  dataScope,
  onNavigateModule,
  onScopeChange,
}: ProcurementSourcingPageProps) {
  const t = getTranslations(locale);
  const s = t.supplyChain;

  const [snapshot, setSnapshot] = useState<SupplyChainSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [advisory, setAdvisory] = useState<SupplyChainAiAdvisory | null>(null);

  const [filterMode, setFilterMode] = useState<PoFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);

  // Create PO form
  const [poSupplierId, setPoSupplierId] = useState('');
  const [poModel, setPoModel] = useState<ProcurementModel>('raw_harvest');
  const [poInquiryCode, setPoInquiryCode] = useState('');
  const [poProduct, setPoProduct] = useState('Valencia Oranges');
  const [poVariety, setPoVariety] = useState('Olinda Valencia');
  const [poGrade, setPoGrade] = useState('Class I Export');
  const [poPackaging, setPoPackaging] = useState('400kg Field Macrobins');
  const [poQtyMt, setPoQtyMt] = useState('25');
  const [poUnitPrice, setPoUnitPrice] = useState('420');
  const [poExpectedDate, setPoExpectedDate] = useState('');
  const [poFacility, setPoFacility] = useState('Main Packhouse Intake Dock');
  const [poNotes, setPoNotes] = useState('');

  const loadSnapshot = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const next = await fetchSupplyChainSnapshot();
      setSnapshot(next);
      if (!poSupplierId && next.suppliers.length > 0) {
        const eligible =
          next.suppliers.find(
            (sup) => sup.status !== 'suspended' && sup.ggnStatus !== 'expired'
          ) ?? next.suppliers[0];
        setPoSupplierId(eligible.id);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to load purchase orders.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSnapshot();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!onScopeChange || !snapshot) return;
    onScopeChange({
      recordType: 'workspace',
      recordId: 'procurement_sourcing',
      taskType: 'workspace_assist',
      screenName: s.poTitle,
      label: `${snapshot.summary.activePosCount} POs · $${snapshot.summary.totalCommittedUsd.toLocaleString('en-US')}`,
      openDraftSnapshot: {
        activePosCount: snapshot.summary.activePosCount,
        pendingApprovalPosCount: snapshot.summary.pendingApprovalPosCount,
        totalCommittedUsd: snapshot.summary.totalCommittedUsd,
      },
    });
  }, [onScopeChange, snapshot, s.poTitle]);

  const filteredPos = useMemo(() => {
    if (!snapshot) return [];
    const q = searchQuery.trim().toLowerCase();
    return snapshot.purchaseOrders.filter((po) => {
      if (filterMode === 'raw_harvest' && po.procurementModel !== 'raw_harvest') {
        return false;
      }
      if (
        filterMode === 'finished_packed' &&
        po.procurementModel !== 'finished_packed'
      ) {
        return false;
      }
      if (
        filterMode === 'pending_approval' &&
        po.status !== 'pending_approval' &&
        po.status !== 'draft'
      ) {
        return false;
      }
      if (!q) return true;
      return (
        po.poCode.toLowerCase().includes(q) ||
        po.supplierName.toLowerCase().includes(q) ||
        po.productName.toLowerCase().includes(q) ||
        (po.linkedInquiryCode || '').toLowerCase().includes(q)
      );
    });
  }, [snapshot, filterMode, searchQuery]);

  const poStatusLabel = (st: PurchaseOrderStatus) => {
    if (st === 'draft') return s.poStatusDraft;
    if (st === 'pending_approval') return s.poStatusPending;
    if (st === 'partially_received') return s.poStatusPartial;
    if (st === 'received') return s.poStatusReceived;
    if (st === 'cancelled') return s.poStatusCancelled;
    return s.poStatusApproved;
  };

  const handleCreatePo = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('create-po');
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const res = await createSupplyChainPoRequest({
        supplierId: poSupplierId,
        procurementModel: poModel,
        linkedInquiryCode: poInquiryCode || null,
        productName: poProduct,
        variety: poVariety,
        grade: poGrade,
        packagingSpec: poPackaging,
        orderedQuantityMt: Number(poQtyMt),
        unitPriceUsdPerMt: Number(poUnitPrice),
        expectedDeliveryDate: poExpectedDate || undefined,
        receivingFacility: poFacility,
        notes: poNotes || undefined,
      });
      setSnapshot(res.snapshot);
      setShowCreateForm(false);
      setPoNotes('');
      setStatusNotice(
        `${res.purchaseOrder.poCode} (${poStatusLabel(res.purchaseOrder.status)})`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to issue PO.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleApprovePo = async (poId: string) => {
    setBusyAction(`approve:${poId}`);
    setErrorMsg(null);
    try {
      const next = await approveSupplyChainPoRequest(poId);
      setSnapshot(next);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to approve PO.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCancelPo = async (poId: string) => {
    setBusyAction(`cancel:${poId}`);
    setErrorMsg(null);
    try {
      const next = await cancelSupplyChainPoRequest(poId, 'Cancelled from Procurement desk');
      setSnapshot(next);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to cancel PO.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleAdvisory = async () => {
    setBusyAction('advisory');
    setErrorMsg(null);
    try {
      const res = await fetchSupplyChainAdvisoryRequest(
        'procurement_sourcing',
        dataScope
      );
      setAdvisory(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to generate advisory.');
    } finally {
      setBusyAction(null);
    }
  };

  const formatUsd = (val: number) =>
    `$${val.toLocaleString('en-US', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    })}`;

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
            {s.poTitle}
          </h1>
          <p className="mt-1 text-sm text-[#475569]">{s.poSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onNavigateModule('receiving_qc')}
            className="whitespace-nowrap shrink-0"
          >
            <span>{s.openReceivingBtn}</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onNavigateModule('tasks_approvals')}
            className="whitespace-nowrap shrink-0"
          >
            <span>{s.openTasksBtn}</span>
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
            <span>{s.newPoBtn}</span>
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
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {[
            {
              label: s.kpiActivePos,
              value: String(snapshot.summary.activePosCount),
              tone: 'text-[#0F2942]',
            },
            {
              label: s.kpiPendingPos,
              value: String(snapshot.summary.pendingApprovalPosCount),
              tone:
                snapshot.summary.pendingApprovalPosCount > 0
                  ? 'text-[#B45309]'
                  : 'text-[#0F172A]',
            },
            {
              label: s.kpiCommittedUsd,
              value: formatUsd(snapshot.summary.totalCommittedUsd),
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
                <span>{s.advisoryTitle}</span>
              </div>
              <span className="font-mono text-[11px] text-[#64748B]">
                {advisory.providerLabel}
              </span>
            </div>
            <p className="text-[#0F172A] leading-relaxed">{advisory.summary}</p>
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

      {/* Issue PO Form */}
      {showCreateForm && snapshot && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{s.issuePoTitle}</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleCreatePo}
              className="grid grid-cols-1 gap-3 md:grid-cols-3"
            >
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {s.selectSupplierLabel}
                </label>
                <select
                  required
                  value={poSupplierId}
                  onChange={(e) => setPoSupplierId(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                >
                  {snapshot.suppliers.map((sup) => (
                    <option key={sup.id} value={sup.id}>
                      {sup.supplierCode} · {sup.tradingName} ({sup.status})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {s.procurementModelLabel}
                </label>
                <select
                  value={poModel}
                  onChange={(e) =>
                    setPoModel(e.target.value as ProcurementModel)
                  }
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                >
                  <option value="raw_harvest">{s.modelRaw}</option>
                  <option value="finished_packed">{s.modelFinished}</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {s.linkedInquiryLabel}
                </label>
                <select
                  value={poInquiryCode}
                  onChange={(e) => setPoInquiryCode(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                >
                  <option value="">{s.noLinkedInquiry}</option>
                  {snapshot.availableInquiryRefs.map((ref) => (
                    <option key={ref.inquiryCode} value={ref.inquiryCode}>
                      {ref.inquiryCode} · {ref.buyerCompany} ({ref.productName})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {s.productLabel}
                </label>
                <input
                  type="text"
                  required
                  value={poProduct}
                  onChange={(e) => setPoProduct(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {s.varietyLabel}
                </label>
                <input
                  type="text"
                  value={poVariety}
                  onChange={(e) => setPoVariety(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {s.gradeLabel}
                </label>
                <input
                  type="text"
                  value={poGrade}
                  onChange={(e) => setPoGrade(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {s.orderedQtyLabel}
                </label>
                <input
                  type="number"
                  min={0.1}
                  step="0.1"
                  required
                  value={poQtyMt}
                  onChange={(e) => setPoQtyMt(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono tabular-nums text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {s.unitPriceLabel}
                </label>
                <input
                  type="number"
                  min={0}
                  step="1"
                  required
                  value={poUnitPrice}
                  onChange={(e) => setPoUnitPrice(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono tabular-nums text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {s.expectedDateLabel}
                </label>
                <input
                  type="date"
                  value={poExpectedDate}
                  onChange={(e) => setPoExpectedDate(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {s.packagingSpecLabel}
                </label>
                <input
                  type="text"
                  value={poPackaging}
                  onChange={(e) => setPoPackaging(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {s.facilityLabel}
                </label>
                <input
                  type="text"
                  value={poFacility}
                  onChange={(e) => setPoFacility(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {s.notesLabel}
                </label>
                <input
                  type="text"
                  value={poNotes}
                  onChange={(e) => setPoNotes(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div className="md:col-span-3 flex flex-wrap items-center justify-between gap-3 pt-1">
                <span className="text-[11px] text-[#64748B]">
                  {s.poApprovalThresholdNotice}
                </span>
                <div className="flex items-center gap-2">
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
                    disabled={busyAction === 'create-po'}
                  >
                    {busyAction === 'create-po' ? s.savingBtn : s.submitPoBtn}
                  </Button>
                </div>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Filters & Search */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F1F5F9] p-1">
          {(
            [
              { id: 'all', label: s.poFilterAll },
              { id: 'raw_harvest', label: s.poFilterRaw },
              { id: 'finished_packed', label: s.poFilterFinished },
              { id: 'pending_approval', label: s.poFilterPending },
            ] as Array<{ id: PoFilter; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterMode(tab.id)}
              className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                filterMode === tab.id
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
            placeholder={s.poSearchPlaceholder}
            className="w-full rounded-lg border border-[#CBD5E1] bg-white py-1.5 ps-8 pe-3 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F2942] focus:outline-none"
          />
        </div>
      </div>

      {/* Purchase Orders Ledger */}
      <Card>
        <CardContent className="p-0">
          {filteredPos.length === 0 ? (
            <EmptyState title={s.emptyPos} />
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {filteredPos.map((po) => {
                const isPending =
                  po.status === 'pending_approval' || po.status === 'draft';
                return (
                  <div
                    key={po.id}
                    className="p-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between"
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-semibold text-[#0F2942] tabular-nums">
                          {po.poCode}
                        </span>
                        <span className="text-[#64748B]">·</span>
                        <span className="font-medium text-[#0D9488]">
                          {po.procurementModel === 'finished_packed'
                            ? s.modelFinishedShort
                            : s.modelRawShort}
                        </span>
                        {po.linkedInquiryCode && (
                          <>
                            <span className="text-[#64748B]">·</span>
                            <span className="font-mono text-[#0F172A]">
                              {po.linkedInquiryCode}
                            </span>
                          </>
                        )}
                        {po.isDemoData && (
                          <>
                            <span className="text-[#64748B]">·</span>
                            <span className="text-[#B45309]">
                              {s.demoRecordNotice}
                            </span>
                          </>
                        )}
                        <span className="text-[#64748B]">·</span>
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            po.status === 'cancelled'
                              ? 'text-[#B91C1C]'
                              : isPending
                                ? 'text-[#B45309]'
                                : 'text-[#059669]'
                          }`}
                        >
                          {po.status === 'cancelled' ? (
                            <XCircle className="h-3.5 w-3.5 shrink-0" />
                          ) : isPending ? (
                            <Clock className="h-3.5 w-3.5 shrink-0" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                          )}
                          <span>{poStatusLabel(po.status)}</span>
                        </span>
                      </div>

                      <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
                        <ShoppingBag className="h-4 w-4 text-[#0F2942] shrink-0" />
                        <span>
                          {po.productName} ({po.variety} · {po.grade}) —{' '}
                          {po.supplierName}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-xs text-[#475569] font-mono tabular-nums">
                        <span>
                          Ordered: {po.orderedQuantityMt} MT | Received:{' '}
                          {po.receivedQuantityMt} MT
                        </span>
                        <span>·</span>
                        <span>
                          ${po.unitPriceUsdPerMt}/MT = {formatUsd(po.totalAmountUsd)} USD
                        </span>
                        <span>·</span>
                        <span>ETA {po.expectedDeliveryDate}</span>
                      </div>

                      {po.notes && (
                        <p className="text-xs text-[#64748B]">{po.notes}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {isPending && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => handleApprovePo(po.id)}
                          disabled={busyAction !== null}
                          className="whitespace-nowrap shrink-0"
                        >
                          {s.approvePoBtn}
                        </Button>
                      )}
                      {po.status !== 'cancelled' && po.receivedQuantityMt === 0 && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => handleCancelPo(po.id)}
                          disabled={busyAction !== null}
                          className="whitespace-nowrap shrink-0"
                        >
                          {s.cancelPoBtn}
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
  );
}
