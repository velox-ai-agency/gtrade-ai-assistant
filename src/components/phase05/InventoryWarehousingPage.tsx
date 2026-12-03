import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Bot,
  PackageCheck,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  Thermometer,
} from 'lucide-react';
import { getTranslations } from '../../i18n';
import {
  fetchPhase05AdvisoryRequest,
  fetchPhase05Snapshot,
  recordColdRoomTelemetryRequest,
  reserveInventoryLotRequest,
} from '../../services/phase05Service';
import { Locale } from '../../types/domain';
import { DataClassificationMode, ScopedRecordRef } from '../../types/hermes';
import { ModuleId } from '../../types/navigation';
import {
  ColdRoomStatus,
  InventoryLotHealth,
  Phase05AiAdvisory,
  Phase05Snapshot,
} from '../../types/phase05';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { EmptyState } from '../ui/states';

interface InventoryWarehousingPageProps {
  locale: Locale;
  dataScope: DataClassificationMode;
  onNavigateModule: (moduleId: ModuleId) => void;
  onScopeChange?: (scope: ScopedRecordRef) => void;
}

type LotFilter = 'all' | 'finished_produce' | 'packaging_material' | 'alerts';

export function InventoryWarehousingPage({
  locale,
  dataScope,
  onNavigateModule,
  onScopeChange,
}: InventoryWarehousingPageProps) {
  const t = getTranslations(locale);
  const p = t.phase05;
  const dismissLabel = t.supplyChain.dismissBtn;

  const [snapshot, setSnapshot] = useState<Phase05Snapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [advisory, setAdvisory] = useState<Phase05AiAdvisory | null>(null);

  const [selectedLotId, setSelectedLotId] = useState<string>('');
  const [lotFilter, setLotFilter] = useState<LotFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Cold-room telemetry input map
  const [telemetryRoomId, setTelemetryRoomId] = useState('');
  const [telemetryTemp, setTelemetryTemp] = useState('4.2');
  const [telemetryHumidity, setTelemetryHumidity] = useState('88');

  // Stock reservation buffer
  const [reserveQtyKg, setReserveQtyKg] = useState('1200');
  const [reserveOrderCode, setReserveOrderCode] = useState('ORD-2026-103');

  const loadSnapshot = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const next = await fetchPhase05Snapshot();
      setSnapshot(next);
      if (
        next.inventoryLots.length > 0 &&
        !next.inventoryLots.some((item) => item.id === selectedLotId)
      ) {
        setSelectedLotId(next.inventoryLots[0].id);
      }
      if (!telemetryRoomId && next.coldRooms.length > 0) {
        setTelemetryRoomId(next.coldRooms[0].id);
        setTelemetryTemp(String(next.coldRooms[0].currentTempC));
        setTelemetryHumidity(String(next.coldRooms[0].relativeHumidityPct));
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to load inventory and cold-room status.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSnapshot();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredLots = useMemo(() => {
    if (!snapshot) return [];
    const q = searchQuery.trim().toLowerCase();
    return snapshot.inventoryLots.filter((lot) => {
      if (lotFilter === 'finished_produce' && lot.category !== 'finished_produce') {
        return false;
      }
      if (
        lotFilter === 'packaging_material' &&
        lot.category !== 'packaging_material'
      ) {
        return false;
      }
      if (
        lotFilter === 'alerts' &&
        lot.healthStatus === 'fresh' &&
        lot.shelfLifeDaysRemaining > 10
      ) {
        return false;
      }
      if (!q) return true;
      return (
        lot.inventoryCode.toLowerCase().includes(q) ||
        lot.traceLotCode.toLowerCase().includes(q) ||
        lot.productName.toLowerCase().includes(q) ||
        lot.coldRoomCode.toLowerCase().includes(q)
      );
    });
  }, [snapshot, lotFilter, searchQuery]);

  const activeLot = useMemo(() => {
    if (!snapshot || snapshot.inventoryLots.length === 0) return null;
    return (
      snapshot.inventoryLots.find((l) => l.id === selectedLotId) ??
      filteredLots[0] ??
      snapshot.inventoryLots[0]
    );
  }, [snapshot, selectedLotId, filteredLots]);

  useEffect(() => {
    if (!onScopeChange || !activeLot) return;
    onScopeChange({
      recordType: 'workspace',
      recordId: `inventory:${activeLot.inventoryCode}`,
      taskType: 'workspace_assist',
      screenName: p.inventoryTitle,
      label: `${activeLot.inventoryCode} · ${activeLot.productName}`,
      openDraftSnapshot: {
        inventoryCode: activeLot.inventoryCode,
        coldRoomCode: activeLot.coldRoomCode,
        totalQuantityKg: activeLot.totalQuantityKg,
        availableQuantityKg: activeLot.availableQuantityKg,
        healthStatus: activeLot.healthStatus,
        shelfLifeDaysRemaining: activeLot.shelfLifeDaysRemaining,
      },
    });
  }, [onScopeChange, activeLot, p.inventoryTitle]);

  const roomStatusLabel = (st: ColdRoomStatus) => {
    if (st === 'excursion_alert') return p.roomExcursion;
    if (st === 'maintenance') return p.roomMaintenance;
    return p.roomNominal;
  };

  const lotHealthLabel = (h: InventoryLotHealth) => {
    if (h === 'hold_excursion') return p.lotHoldExcursion;
    if (h === 'aging_priority') return p.lotAging;
    return p.lotFresh;
  };

  const handleRecordTelemetry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!telemetryRoomId) return;
    setBusyAction('telemetry');
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const next = await recordColdRoomTelemetryRequest(telemetryRoomId, {
        currentTempC: Number(telemetryTemp),
        relativeHumidityPct: Number(telemetryHumidity),
      });
      setSnapshot(next);
      const updatedRoom = next.coldRooms.find((r) => r.id === telemetryRoomId);
      setStatusNotice(
        updatedRoom
          ? `${updatedRoom.roomCode}: ${updatedRoom.currentTempC}°C (${roomStatusLabel(updatedRoom.status)})`
          : p.saveBtn
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to save telemetry reading.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleReserveStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLot) return;
    setBusyAction('reserve');
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const next = await reserveInventoryLotRequest(activeLot.id, {
        quantityKg: Number(reserveQtyKg),
        orderCode: reserveOrderCode,
      });
      setSnapshot(next);
      setStatusNotice(
        `${activeLot.inventoryCode}: ${Number(reserveQtyKg).toLocaleString('en-US')} kg → ${reserveOrderCode.toUpperCase()}`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to reserve inventory lot.'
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
        'inventory_warehousing',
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
            {p.inventoryTitle}
          </h1>
          <p className="mt-1 text-sm text-[#475569]">{p.inventorySubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onNavigateModule('packing_house_production')}
            className="whitespace-nowrap shrink-0"
          >
            <span>{p.openPackingBtn}</span>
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
              label: p.kpiTotalStockKg,
              value: snapshot.summary.totalColdStockKg.toLocaleString('en-US'),
              tone: 'text-[#0F2942]',
            },
            {
              label: p.kpiReservedKg,
              value: snapshot.summary.reservedStockKg.toLocaleString('en-US'),
              tone: 'text-[#0D9488]',
            },
            {
              label: p.kpiExcursionRooms,
              value: String(snapshot.summary.excursionRoomsCount),
              tone:
                snapshot.summary.excursionRoomsCount > 0
                  ? 'text-[#B91C1C]'
                  : 'text-[#059669]',
            },
            {
              label: p.kpiAgingLots,
              value: String(snapshot.summary.agingLotsCount),
              tone:
                snapshot.summary.agingLotsCount > 0
                  ? 'text-[#B45309]'
                  : 'text-[#0F172A]',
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
                {advisory.risks.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            )}
            {advisory.recommendations.length > 0 && (
              <ul className="list-disc ps-4 space-y-0.5 text-[#334155]">
                {advisory.recommendations.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      {/* Cold-Room Telemetry Strip + Quick Sensor Update */}
      {snapshot && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:col-span-8">
            {snapshot.coldRooms.map((room) => {
              const excursion = room.status === 'excursion_alert';
              return (
                <Card
                  key={room.id}
                  className={excursion ? 'border-[#FECACA]' : undefined}
                >
                  <CardContent className="p-4 space-y-2 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-mono text-[11px] font-semibold text-[#0F2942]">
                          {room.roomCode}
                        </div>
                        <div className="mt-0.5 font-semibold text-[#0F172A]">
                          {room.roomName}
                        </div>
                      </div>
                      <span
                        className={`font-semibold whitespace-nowrap shrink-0 ${
                          excursion ? 'text-[#B91C1C]' : 'text-[#059669]'
                        }`}
                      >
                        {roomStatusLabel(room.status)}
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between border-t border-[#F1F5F9] pt-2">
                      <span className="text-lg font-bold font-mono tabular-nums text-[#0F172A]">
                        {room.currentTempC}°C
                      </span>
                      <span className="text-[11px] text-[#64748B] tabular-nums">
                        {p.targetTempLabel}: {room.targetTempC}°C · {p.humidityLabel}: {room.relativeHumidityPct}%
                      </span>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          <Card className="lg:col-span-4">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-1.5 text-xs">
                <Thermometer className="h-3.5 w-3.5 text-[#0D9488]" />
                <span>{p.recordTelemetryBtn}</span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleRecordTelemetry} className="space-y-2.5 text-xs">
                <select
                  value={telemetryRoomId}
                  onChange={(e) => {
                    const room = snapshot.coldRooms.find(
                      (r) => r.id === e.target.value
                    );
                    setTelemetryRoomId(e.target.value);
                    if (room) {
                      setTelemetryTemp(String(room.currentTempC));
                      setTelemetryHumidity(String(room.relativeHumidityPct));
                    }
                  }}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0F172A]"
                >
                  {snapshot.coldRooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.roomCode} · {r.targetTempC}°C
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] text-[#475569]">
                      {p.newTempLabel}
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      required
                      value={telemetryTemp}
                      onChange={(e) => setTelemetryTemp(e.target.value)}
                      className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-mono tabular-nums text-[#0F172A]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-[#475569]">
                      {p.newHumidityLabel}
                    </label>
                    <input
                      type="number"
                      min={10}
                      max={100}
                      value={telemetryHumidity}
                      onChange={(e) => setTelemetryHumidity(e.target.value)}
                      className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-mono tabular-nums text-[#0F172A]"
                    />
                  </div>
                </div>
                <Button
                  type="submit"
                  size="sm"
                  disabled={busyAction === 'telemetry'}
                  className="w-full whitespace-nowrap shrink-0"
                >
                  {p.recordTelemetryBtn}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Rule Banner */}
      <div className="flex items-start gap-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-xs text-[#475569]">
        <ShieldAlert className="h-4 w-4 text-[#0D9488] shrink-0 mt-0.5" />
        <span>{p.excursionGateNotice}</span>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="inline-flex flex-wrap rounded-lg border border-[#E2E8F0] bg-white p-1">
          {(
            [
              { id: 'all', label: p.filterAllLots },
              { id: 'finished_produce', label: p.filterProduceLots },
              { id: 'packaging_material', label: p.filterPackagingLots },
              { id: 'alerts', label: p.filterExcursionLots },
            ] as const
          ).map((tab) => {
            const active = lotFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setLotFilter(tab.id)}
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

      {/* Inventory Lots + Reservation & Movements */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-2.5 lg:col-span-6">
          {filteredLots.length === 0 ? (
            <Card>
              <CardContent className="p-6">
                <EmptyState
                  title={p.emptyInventoryLots}
                  description={p.excursionGateNotice}
                />
              </CardContent>
            </Card>
          ) : (
            filteredLots.map((lot) => {
              const selected = activeLot?.id === lot.id;
              return (
                <button
                  key={lot.id}
                  type="button"
                  onClick={() => setSelectedLotId(lot.id)}
                  className={`w-full rounded-xl border p-4 text-start transition-colors ${
                    selected
                      ? 'border-[#0D9488] bg-[#F0FDFA]/50'
                      : 'border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono text-[11px] font-semibold text-[#0F2942]">
                        {lot.inventoryCode} · {lot.coldRoomCode} · {lot.traceLotCode}
                      </div>
                      <div className="mt-0.5 text-sm font-semibold text-[#0F172A] truncate">
                        {lot.productName} ({lot.variety})
                      </div>
                      <div className="mt-0.5 text-xs text-[#64748B] truncate">
                        {lot.packagingSpec}
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                        lot.healthStatus === 'hold_excursion'
                          ? 'text-[#B91C1C]'
                          : lot.healthStatus === 'aging_priority'
                            ? 'text-[#B45309]'
                            : 'text-[#059669]'
                      }`}
                    >
                      {lotHealthLabel(lot.healthStatus)}
                    </span>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-[#F1F5F9] pt-2 text-[11px] text-[#475569] tabular-nums">
                    <span>
                      {p.availableKgLabel}:{' '}
                      <strong className="text-[#0F172A]">
                        {lot.availableQuantityKg.toLocaleString('en-US')} kg
                      </strong>
                    </span>
                    <span>
                      {p.reservedKgLabel}: {lot.reservedQuantityKg.toLocaleString('en-US')} kg · {lot.shelfLifeDaysRemaining}d
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="space-y-4 lg:col-span-6">
          {activeLot && (
            <Card>
              <CardHeader>
                <div className="font-mono text-xs font-semibold text-[#0D9488]">
                  {activeLot.inventoryCode} · {activeLot.coldRoomCode}
                </div>
                <CardTitle className="text-base">{p.reserveForOrderTitle}</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleReserveStock} className="space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                    <div>
                      <div className="text-[#64748B]">{p.availableKgLabel}</div>
                      <div className="mt-0.5 font-mono font-bold text-[#059669] tabular-nums">
                        {activeLot.availableQuantityKg.toLocaleString('en-US')} kg
                      </div>
                    </div>
                    <div>
                      <div className="text-[#64748B]">{p.shelfLifeLabel}</div>
                      <div className="mt-0.5 font-mono font-bold text-[#0F172A] tabular-nums">
                        {activeLot.shelfLifeDaysRemaining} days
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block font-medium text-[#334155]">
                        {p.reserveQtyKgLabel}
                      </label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={reserveQtyKg}
                        onChange={(e) => setReserveQtyKg(e.target.value)}
                        className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono tabular-nums text-[#0F172A]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-medium text-[#334155]">
                        {p.reserveOrderCodeLabel}
                      </label>
                      <input
                        type="text"
                        required
                        value={reserveOrderCode}
                        onChange={(e) => setReserveOrderCode(e.target.value)}
                        className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono text-[#0F172A]"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <Button
                      type="submit"
                      size="sm"
                      disabled={busyAction === 'reserve'}
                      className="whitespace-nowrap shrink-0"
                    >
                      <PackageCheck className="h-3.5 w-3.5" />
                      <span>{p.reserveBtn}</span>
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          {/* Stock Movements Ledger */}
          {snapshot && (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">{p.movementLedgerTitle}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {snapshot.movements.slice(0, 8).map((mov) => (
                  <div
                    key={mov.id}
                    className="flex items-start justify-between gap-2 border-b border-[#F1F5F9] pb-2 last:border-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <div className="font-mono text-[11px] font-semibold text-[#0F2942]">
                        {mov.inventoryCode} · {mov.referenceCode}
                      </div>
                      <div className="mt-0.5 text-[#334155]">{mov.summary}</div>
                    </div>
                    <span
                      className={`font-mono text-[11px] font-semibold tabular-nums whitespace-nowrap shrink-0 ${
                        mov.quantityDeltaKg > 0
                          ? 'text-[#059669]'
                          : mov.quantityDeltaKg < 0
                            ? 'text-[#0284C7]'
                            : 'text-[#B91C1C]'
                      }`}
                    >
                      {mov.quantityDeltaKg > 0 ? `+${mov.quantityDeltaKg}` : mov.quantityDeltaKg} kg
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
