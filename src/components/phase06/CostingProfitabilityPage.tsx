import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Bot,
  Calculator,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import { getTranslations } from '../../i18n';
import {
  fetchPhase06AdvisoryRequest,
  fetchPhase06Snapshot,
  upsertShipmentCostSheetRequest,
} from '../../services/phase06Service';
import { Locale } from '../../types/domain';
import { DataClassificationMode, ScopedRecordRef } from '../../types/hermes';
import { ModuleId } from '../../types/navigation';
import { Phase06AiAdvisory, Phase06Snapshot } from '../../types/phase06';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { EmptyState } from '../ui/states';

interface CostingProfitabilityPageProps {
  locale: Locale;
  dataScope: DataClassificationMode;
  onNavigateModule: (moduleId: ModuleId) => void;
  onScopeChange?: (scope: ScopedRecordRef) => void;
}

type CostFilter = 'all' | 'alerts';

export function CostingProfitabilityPage({
  locale,
  dataScope,
  onNavigateModule,
  onScopeChange,
}: CostingProfitabilityPageProps) {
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
  const [filterMode, setFilterMode] = useState<CostFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);

  // New / Edit Cost Sheet Form State
  const [shipmentCode, setShipmentCode] = useState('SHP-2026-503');
  const [linkedOrderCode, setLinkedOrderCode] = useState('ORD-2026-103');
  const [buyerName, setBuyerName] = useState('Hanseatic Fresh Import GmbH');
  const [destinationPort, setDestinationPort] = useState('Port of Hamburg (DEHAM)');
  const [productName, setProductName] = useState('Valencia Oranges (40ft HC)');
  const [netWeightKg, setNetWeightKg] = useState('21000');
  const [quotedMarginPct, setQuotedMarginPct] = useState('19');
  const [revenueUsd, setRevenueUsd] = useState('17200');
  const [rawProcurementCostUsd, setRawProcurementCostUsd] = useState('8900');
  const [packingLaborOverheadUsd, setPackingLaborOverheadUsd] = useState('1300');
  const [packagingMaterialsUsd, setPackagingMaterialsUsd] = useState('1450');
  const [coldStorageLocalTransportUsd, setColdStorageLocalTransportUsd] =
    useState('520');
  const [freightInsuranceFeesUsd, setFreightInsuranceFeesUsd] = useState('1280');

  const loadSnapshot = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const next = await fetchPhase06Snapshot();
      setSnapshot(next);
      if (
        next.costSheets.length > 0 &&
        !next.costSheets.some((c) => c.id === selectedId)
      ) {
        setSelectedId(next.costSheets[0].id);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to load container cost sheets.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSnapshot();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredSheets = useMemo(() => {
    if (!snapshot) return [];
    const q = searchQuery.trim().toLowerCase();
    return snapshot.costSheets.filter((c) => {
      if (filterMode === 'alerts' && !c.marginAlert) return false;
      if (!q) return true;
      return (
        c.costSheetCode.toLowerCase().includes(q) ||
        c.shipmentCode.toLowerCase().includes(q) ||
        c.buyerName.toLowerCase().includes(q) ||
        c.destinationPort.toLowerCase().includes(q) ||
        c.productName.toLowerCase().includes(q)
      );
    });
  }, [snapshot, filterMode, searchQuery]);

  const activeSheet = useMemo(() => {
    if (!snapshot || snapshot.costSheets.length === 0) return null;
    return (
      snapshot.costSheets.find((c) => c.id === selectedId) ??
      filteredSheets[0] ??
      snapshot.costSheets[0]
    );
  }, [snapshot, selectedId, filteredSheets]);

  useEffect(() => {
    if (!onScopeChange || !activeSheet) return;
    onScopeChange({
      recordType: 'workspace',
      recordId: `costing:${activeSheet.costSheetCode}`,
      taskType: 'workspace_assist',
      screenName: p.costingTitle,
      label: `${activeSheet.costSheetCode} · ${activeSheet.shipmentCode}`,
      openDraftSnapshot: {
        costSheetCode: activeSheet.costSheetCode,
        shipmentCode: activeSheet.shipmentCode,
        revenueUsd: activeSheet.revenueUsd,
        totalLandedCostUsd: activeSheet.totalLandedCostUsd,
        grossProfitUsd: activeSheet.grossProfitUsd,
        actualMarginPct: activeSheet.actualMarginPct,
        quotedMarginPct: activeSheet.quotedMarginPct,
        marginAlert: activeSheet.marginAlert,
      },
    });
  }, [onScopeChange, activeSheet, p.costingTitle]);

  const handleSaveSheet = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('save-cost-sheet');
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const res = await upsertShipmentCostSheetRequest({
        shipmentCode,
        linkedOrderCode,
        buyerName,
        destinationPort,
        productName,
        netWeightKg: Number(netWeightKg),
        quotedMarginPct: Number(quotedMarginPct),
        revenueUsd: Number(revenueUsd),
        rawProcurementCostUsd: Number(rawProcurementCostUsd),
        packingLaborOverheadUsd: Number(packingLaborOverheadUsd),
        packagingMaterialsUsd: Number(packagingMaterialsUsd),
        coldStorageLocalTransportUsd: Number(coldStorageLocalTransportUsd),
        freightInsuranceFeesUsd: Number(freightInsuranceFeesUsd),
      });
      setSnapshot(res.snapshot);
      setSelectedId(res.sheet.id);
      setShowCreateForm(false);
      setStatusNotice(
        `${res.sheet.costSheetCode}: $${res.sheet.grossProfitUsd.toLocaleString('en-US')} GP (${res.sheet.actualMarginPct}%)`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to save landed cost sheet.'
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
        'costing_profitability',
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
            {p.costingTitle}
          </h1>
          <p className="mt-1 text-sm text-[#475569]">{p.costingSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onNavigateModule('finance_accounting')}
            className="whitespace-nowrap shrink-0"
          >
            <span>{p.openFinanceBtn}</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onNavigateModule('reports_analytics')}
            className="whitespace-nowrap shrink-0"
          >
            <span>{p.openReportsBtn}</span>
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
            <span>{p.newCostSheetBtn}</span>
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
              label: p.kpiTotalRevenue,
              value: `$${snapshot.summary.totalRevenueUsd.toLocaleString('en-US')}`,
              tone: 'text-[#0F2942]',
            },
            {
              label: p.kpiGrossProfit,
              value: `$${snapshot.summary.totalGrossProfitUsd.toLocaleString('en-US')}`,
              tone: 'text-[#059669]',
            },
            {
              label: p.kpiAvgMargin,
              value: `${snapshot.summary.avgActualMarginPct}%`,
              tone: 'text-[#0D9488]',
            },
            {
              label: p.kpiMarginAlerts,
              value: String(snapshot.summary.marginAlertCount),
              tone:
                snapshot.summary.marginAlertCount > 0
                  ? 'text-[#B91C1C]'
                  : 'text-[#059669]',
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

      {/* Create Cost Sheet Form */}
      {showCreateForm && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{p.createSheetTitle}</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleSaveSheet}
              className="grid grid-cols-1 gap-3 md:grid-cols-3"
            >
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.shipmentCodeLabel}
                </label>
                <input
                  type="text"
                  required
                  value={shipmentCode}
                  onChange={(e) => setShipmentCode(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.orderCodeLabel}
                </label>
                <input
                  type="text"
                  value={linkedOrderCode}
                  onChange={(e) => setLinkedOrderCode(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.buyerNameLabel}
                </label>
                <input
                  type="text"
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.destPortLabel}
                </label>
                <input
                  type="text"
                  value={destinationPort}
                  onChange={(e) => setDestinationPort(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.productLabel}
                </label>
                <input
                  type="text"
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#334155]">
                    {p.netWeightKgLabel}
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={netWeightKg}
                    onChange={(e) => setNetWeightKg(e.target.value)}
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono tabular-nums text-[#0F172A]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#334155]">
                    {p.quotedMarginPctLabel}
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    required
                    value={quotedMarginPct}
                    onChange={(e) => setQuotedMarginPct(e.target.value)}
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono tabular-nums text-[#0F172A]"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.revenueUsdLabel}
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={revenueUsd}
                  onChange={(e) => setRevenueUsd(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono tabular-nums text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.rawCostLabel}
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={rawProcurementCostUsd}
                  onChange={(e) => setRawProcurementCostUsd(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono tabular-nums text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.packingCostLabel}
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={packingLaborOverheadUsd}
                  onChange={(e) => setPackingLaborOverheadUsd(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono tabular-nums text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.packagingCostLabel}
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={packagingMaterialsUsd}
                  onChange={(e) => setPackagingMaterialsUsd(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono tabular-nums text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.coldTransportCostLabel}
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={coldStorageLocalTransportUsd}
                  onChange={(e) =>
                    setColdStorageLocalTransportUsd(e.target.value)
                  }
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono tabular-nums text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.freightCostLabel}
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={freightInsuranceFeesUsd}
                  onChange={(e) => setFreightInsuranceFeesUsd(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono tabular-nums text-[#0F172A]"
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
                  disabled={busyAction === 'save-cost-sheet'}
                  className="whitespace-nowrap shrink-0"
                >
                  <Calculator className="h-3.5 w-3.5" />
                  <span>{p.saveSheetBtn}</span>
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Filters & Search */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-white p-1">
          {(
            [
              { id: 'all', label: p.filterAllSheets },
              { id: 'alerts', label: p.filterAlertSheets },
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
          {filteredSheets.length === 0 ? (
            <Card>
              <CardContent className="p-6">
                <EmptyState
                  title={p.emptyCostSheets}
                  description={p.costingSubtitle}
                />
              </CardContent>
            </Card>
          ) : (
            filteredSheets.map((c) => {
              const selected = activeSheet?.id === c.id;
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
                        {c.costSheetCode} · {c.shipmentCode}
                      </div>
                      <div className="mt-0.5 text-sm font-semibold text-[#0F172A] truncate">
                        {c.productName}
                      </div>
                      <div className="mt-0.5 text-xs text-[#64748B] truncate">
                        {c.buyerName} · {c.destinationPort}
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                        c.marginAlert ? 'text-[#B91C1C]' : 'text-[#059669]'
                      }`}
                    >
                      {c.marginAlert ? p.marginAlertText : p.marginHealthyText}
                    </span>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-[#F1F5F9] pt-2 text-[11px] text-[#475569] tabular-nums">
                    <span>
                      Rev ${c.revenueUsd.toLocaleString('en-US')} / Cost $
                      {c.totalLandedCostUsd.toLocaleString('en-US')}
                    </span>
                    <span className="font-semibold text-[#0F172A]">
                      {c.actualMarginPct}% (vs {c.quotedMarginPct}%)
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Landed Cost Waterfall Breakdown */}
        <div className="lg:col-span-7">
          {activeSheet && (
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-xs font-semibold text-[#0D9488]">
                      {activeSheet.costSheetCode} · {activeSheet.shipmentCode} ·{' '}
                      {activeSheet.linkedOrderCode}
                    </div>
                    <CardTitle className="mt-1 text-base">
                      {activeSheet.productName}
                    </CardTitle>
                    <p className="mt-0.5 text-xs text-[#64748B]">
                      {activeSheet.buyerName} · {activeSheet.destinationPort}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-semibold ${
                      activeSheet.marginAlert
                        ? 'text-[#B91C1C]'
                        : 'text-[#059669]'
                    }`}
                  >
                    {activeSheet.actualMarginPct}% ({activeSheet.marginVariancePct >= 0 ? '+' : ''}
                    {activeSheet.marginVariancePct}%)
                  </span>
                </div>
              </CardHeader>
              <CardContent className="space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 sm:grid-cols-4">
                  <div>
                    <div className="text-[#64748B]">{p.revenueUsdLabel}</div>
                    <div className="mt-0.5 font-mono font-bold text-[#0F172A] tabular-nums">
                      ${activeSheet.revenueUsd.toLocaleString('en-US')}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#64748B]">{p.totalLandedLabel}</div>
                    <div className="mt-0.5 font-mono font-bold text-[#B45309] tabular-nums">
                      ${activeSheet.totalLandedCostUsd.toLocaleString('en-US')}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#64748B]">{p.grossProfitLabel}</div>
                    <div className="mt-0.5 font-mono font-bold text-[#059669] tabular-nums">
                      ${activeSheet.grossProfitUsd.toLocaleString('en-US')}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#64748B]">{p.costPerKgLabel}</div>
                    <div className="mt-0.5 font-mono font-bold text-[#0D9488] tabular-nums">
                      ${activeSheet.costPerKgUsd.toFixed(3)}/kg
                    </div>
                  </div>
                </div>

                {/* Component Table */}
                <div className="divide-y divide-[#F1F5F9] rounded-lg border border-[#E2E8F0]">
                  {[
                    {
                      label: p.rawCostLabel,
                      amount: activeSheet.rawProcurementCostUsd,
                    },
                    {
                      label: p.packingCostLabel,
                      amount: activeSheet.packingLaborOverheadUsd,
                    },
                    {
                      label: p.packagingCostLabel,
                      amount: activeSheet.packagingMaterialsUsd,
                    },
                    {
                      label: p.coldTransportCostLabel,
                      amount: activeSheet.coldStorageLocalTransportUsd,
                    },
                    {
                      label: p.freightCostLabel,
                      amount: activeSheet.freightInsuranceFeesUsd,
                    },
                  ].map((row) => (
                    <div
                      key={row.label}
                      className="flex items-center justify-between px-3 py-2"
                    >
                      <span className="text-[#334155]">{row.label}</span>
                      <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
                        ${row.amount.toLocaleString('en-US')}
                      </span>
                    </div>
                  ))}
                </div>

                {activeSheet.notes && (
                  <p className="text-[#475569]">{activeSheet.notes}</p>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
