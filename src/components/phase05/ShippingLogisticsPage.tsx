import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Bot,
  Plane,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Ship,
  Sparkles,
} from 'lucide-react';
import { getTranslations } from '../../i18n';
import {
  advanceShipmentMilestoneRequest,
  createShipmentBookingRequest,
  fetchPhase05AdvisoryRequest,
  fetchPhase05Snapshot,
} from '../../services/phase05Service';
import { Locale } from '../../types/domain';
import { DataClassificationMode, ScopedRecordRef } from '../../types/hermes';
import { ModuleId } from '../../types/navigation';
import {
  FreightMode,
  Phase05AiAdvisory,
  Phase05Snapshot,
  ShipmentMilestoneStatus,
} from '../../types/phase05';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { EmptyState } from '../ui/states';

interface ShippingLogisticsPageProps {
  locale: Locale;
  dataScope: DataClassificationMode;
  onNavigateModule: (moduleId: ModuleId) => void;
  onScopeChange?: (scope: ScopedRecordRef) => void;
}

type ShipmentFilter = 'all' | 'booked_gate' | 'in_transit' | 'arrived';

export function ShippingLogisticsPage({
  locale,
  dataScope,
  onNavigateModule,
  onScopeChange,
}: ShippingLogisticsPageProps) {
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
  const [filterMode, setFilterMode] = useState<ShipmentFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);

  // New Booking Form State
  const [freightMode, setFreightMode] =
    useState<FreightMode>('sea_reefer_40hc');
  const [bookingRef, setBookingRef] = useState('HLAG-EG-994210');
  const [carrierName, setCarrierName] = useState('Hapag-Lloyd Reefer');
  const [vesselOrFlight, setVesselOrFlight] = useState('MV Damietta Express V.318W');
  const [containerOrAwbNumber, setContainerOrAwbNumber] = useState('HLXU7823114');
  const [originPort, setOriginPort] = useState('Port of Alexandria (EGALY)');
  const [destinationPort, setDestinationPort] = useState('Port of Hamburg (DEHAM)');
  const [destinationCountry, setDestinationCountry] = useState('Germany');
  const [buyerName, setBuyerName] = useState('Hanseatic Fresh Import GmbH');
  const [linkedOrderCode, setLinkedOrderCode] = useState('ORD-2026-104');
  const [linkedPacketId, setLinkedPacketId] = useState('');
  const [totalNetWeightKg, setTotalNetWeightKg] = useState('21000');
  const [reeferTempSetpointC, setReeferTempSetpointC] = useState('4.5');
  const [ventilationCbmPerHr, setVentilationCbmPerHr] = useState('25');

  const loadSnapshot = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const next = await fetchPhase05Snapshot();
      setSnapshot(next);
      if (
        next.shipments.length > 0 &&
        !next.shipments.some((s) => s.id === selectedId)
      ) {
        setSelectedId(next.shipments[0].id);
      }
      if (!linkedPacketId && next.documentPackets.length > 0) {
        setLinkedPacketId(next.documentPackets[0].id);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to load shipments and freight bookings.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSnapshot();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredShipments = useMemo(() => {
    if (!snapshot) return [];
    const q = searchQuery.trim().toLowerCase();
    return snapshot.shipments.filter((s) => {
      if (
        filterMode === 'booked_gate' &&
        s.milestoneStatus !== 'booked' &&
        s.milestoneStatus !== 'gate_in'
      ) {
        return false;
      }
      if (
        filterMode === 'in_transit' &&
        s.milestoneStatus !== 'loaded_on_vessel' &&
        s.milestoneStatus !== 'in_transit'
      ) {
        return false;
      }
      if (
        filterMode === 'arrived' &&
        s.milestoneStatus !== 'arrived_destination'
      ) {
        return false;
      }
      if (!q) return true;
      return (
        s.shipmentCode.toLowerCase().includes(q) ||
        s.bookingRef.toLowerCase().includes(q) ||
        s.carrierName.toLowerCase().includes(q) ||
        s.containerOrAwbNumber.toLowerCase().includes(q) ||
        s.destinationPort.toLowerCase().includes(q) ||
        s.buyerName.toLowerCase().includes(q)
      );
    });
  }, [snapshot, filterMode, searchQuery]);

  const activeShipment = useMemo(() => {
    if (!snapshot || snapshot.shipments.length === 0) return null;
    return (
      snapshot.shipments.find((s) => s.id === selectedId) ??
      filteredShipments[0] ??
      snapshot.shipments[0]
    );
  }, [snapshot, selectedId, filteredShipments]);

  useEffect(() => {
    if (!onScopeChange || !activeShipment) return;
    onScopeChange({
      recordType: 'workspace',
      recordId: `shipment:${activeShipment.shipmentCode}`,
      taskType: 'workspace_assist',
      screenName: p.logisticsTitle,
      label: `${activeShipment.shipmentCode} · ${activeShipment.destinationPort}`,
      openDraftSnapshot: {
        shipmentCode: activeShipment.shipmentCode,
        freightMode: activeShipment.freightMode,
        carrierName: activeShipment.carrierName,
        containerOrAwbNumber: activeShipment.containerOrAwbNumber,
        linkedPacketCode: activeShipment.linkedPacketCode,
        reeferTempSetpointC: activeShipment.reeferTempSetpointC,
        milestoneStatus: activeShipment.milestoneStatus,
      },
    });
  }, [onScopeChange, activeShipment, p.logisticsTitle]);

  const milestoneLabel = (m: ShipmentMilestoneStatus) => {
    if (m === 'gate_in') return p.milestoneGateIn;
    if (m === 'loaded_on_vessel') return p.milestoneLoaded;
    if (m === 'in_transit') return p.milestoneTransit;
    if (m === 'arrived_destination') return p.milestoneArrived;
    return p.milestoneBooked;
  };

  const handleCreateBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('create-booking');
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const res = await createShipmentBookingRequest({
        bookingRef,
        freightMode,
        carrierName,
        vesselOrFlight,
        containerOrAwbNumber,
        originPort,
        destinationPort,
        destinationCountry,
        buyerName,
        linkedOrderCode,
        linkedPacketId: linkedPacketId || null,
        totalNetWeightKg: Number(totalNetWeightKg),
        reeferTempSetpointC: Number(reeferTempSetpointC),
        ventilationCbmPerHr: Number(ventilationCbmPerHr),
      });
      setSnapshot(res.snapshot);
      setSelectedId(res.shipment.id);
      setShowCreateForm(false);
      setStatusNotice(`${res.shipment.shipmentCode} · ${res.shipment.bookingRef}`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to create booking.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleAdvanceMilestone = async (nextMilestone: ShipmentMilestoneStatus) => {
    if (!activeShipment) return;
    setBusyAction(`milestone:${nextMilestone}`);
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const next = await advanceShipmentMilestoneRequest(
        activeShipment.id,
        nextMilestone
      );
      setSnapshot(next);
      setStatusNotice(
        `${activeShipment.shipmentCode}: ${milestoneLabel(nextMilestone)}`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to advance shipment milestone.'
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
        'shipping_logistics',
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

  const seaCount =
    snapshot?.shipments.filter((s) => s.freightMode === 'sea_reefer_40hc').length ??
    0;
  const airCount =
    snapshot?.shipments.filter((s) => s.freightMode === 'air_cargo').length ?? 0;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#0F172A]">
            {p.logisticsTitle}
          </h1>
          <p className="mt-1 text-sm text-[#475569]">{p.logisticsSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
            <span>{p.newBookingBtn}</span>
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
              label: p.kpiActiveShipments,
              value: String(snapshot.summary.activeShipmentsCount),
              tone: 'text-[#0F2942]',
            },
            {
              label: p.kpiInTransitShipments,
              value: String(snapshot.summary.inTransitShipmentsCount),
              tone: 'text-[#0D9488]',
            },
            {
              label: p.kpiSeaReefers,
              value: String(seaCount),
              tone: 'text-[#0284C7]',
            },
            {
              label: p.kpiAirCargo,
              value: String(airCount),
              tone: 'text-[#059669]',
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

      {/* Create Booking Form */}
      {showCreateForm && snapshot && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{p.createBookingTitle}</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleCreateBooking}
              className="grid grid-cols-1 gap-3 md:grid-cols-3"
            >
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.freightModeLabel}
                </label>
                <select
                  value={freightMode}
                  onChange={(e) => setFreightMode(e.target.value as FreightMode)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                >
                  <option value="sea_reefer_40hc">{p.modeSeaReefer}</option>
                  <option value="air_cargo">{p.modeAirCargo}</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.bookingRefLabel}
                </label>
                <input
                  type="text"
                  required
                  value={bookingRef}
                  onChange={(e) => setBookingRef(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.carrierNameLabel}
                </label>
                <input
                  type="text"
                  required
                  value={carrierName}
                  onChange={(e) => setCarrierName(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.vesselFlightLabel}
                </label>
                <input
                  type="text"
                  value={vesselOrFlight}
                  onChange={(e) => setVesselOrFlight(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.containerAwbLabel}
                </label>
                <input
                  type="text"
                  value={containerOrAwbNumber}
                  onChange={(e) => setContainerOrAwbNumber(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.linkedPacketLabel}
                </label>
                <select
                  value={linkedPacketId}
                  onChange={(e) => setLinkedPacketId(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                >
                  <option value="">{p.noPacketLabel}</option>
                  {snapshot.documentPackets.map((pkt) => (
                    <option key={pkt.id} value={pkt.id}>
                      {pkt.packetCode} · {pkt.linkedOrderCode} ({pkt.status})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.originPortLabel}
                </label>
                <input
                  type="text"
                  required
                  value={originPort}
                  onChange={(e) => setOriginPort(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.destinationPortLabel}
                </label>
                <input
                  type="text"
                  required
                  value={destinationPort}
                  onChange={(e) => setDestinationPort(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.buyerCountryLabel}
                </label>
                <input
                  type="text"
                  value={destinationCountry}
                  onChange={(e) => setDestinationCountry(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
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
                  {p.linkedOrderCodeLabel}
                </label>
                <input
                  type="text"
                  value={linkedOrderCode}
                  onChange={(e) => setLinkedOrderCode(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono text-[#0F172A]"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#334155]">
                    {p.netWeightKgLabel}
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={totalNetWeightKg}
                    onChange={(e) => setTotalNetWeightKg(e.target.value)}
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2 py-2 text-xs font-mono tabular-nums text-[#0F172A]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#334155]">
                    {p.reeferSetpointLabel}
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    required
                    value={reeferTempSetpointC}
                    onChange={(e) => setReeferTempSetpointC(e.target.value)}
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2 py-2 text-xs font-mono tabular-nums text-[#0F172A]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#334155]">
                    {p.ventilationLabel}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={ventilationCbmPerHr}
                    onChange={(e) => setVentilationCbmPerHr(e.target.value)}
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2 py-2 text-xs font-mono tabular-nums text-[#0F172A]"
                  />
                </div>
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
                  disabled={busyAction === 'create-booking'}
                  className="whitespace-nowrap shrink-0"
                >
                  <Ship className="h-3.5 w-3.5" />
                  <span>{p.submitBookingBtn}</span>
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Rule Banner */}
      <div className="flex items-start gap-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-xs text-[#475569]">
        <ShieldAlert className="h-4 w-4 text-[#0D9488] shrink-0 mt-0.5" />
        <span>{p.portGateRuleNotice}</span>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-white p-1">
          {(
            [
              { id: 'all', label: p.filterAllShipments },
              { id: 'booked_gate', label: p.filterBooked },
              { id: 'in_transit', label: p.filterInTransit },
              { id: 'arrived', label: p.filterArrived },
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
          {filteredShipments.length === 0 ? (
            <Card>
              <CardContent className="p-6">
                <EmptyState
                  title={p.emptyShipments}
                  description={p.portGateRuleNotice}
                />
              </CardContent>
            </Card>
          ) : (
            filteredShipments.map((s) => {
              const selected = activeShipment?.id === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSelectedId(s.id)}
                  className={`w-full rounded-xl border p-4 text-start transition-colors ${
                    selected
                      ? 'border-[#0D9488] bg-[#F0FDFA]/50'
                      : 'border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[#0F2942]">
                        {s.freightMode === 'air_cargo' ? (
                          <Plane className="h-3.5 w-3.5 text-[#0D9488]" />
                        ) : (
                          <Ship className="h-3.5 w-3.5 text-[#0284C7]" />
                        )}
                        <span>
                          {s.shipmentCode} · {s.bookingRef}
                        </span>
                      </div>
                      <div className="mt-0.5 text-sm font-semibold text-[#0F172A] truncate">
                        {s.originPort} &rarr; {s.destinationPort}
                      </div>
                      <div className="mt-0.5 text-xs text-[#64748B] truncate">
                        {s.carrierName} · {s.containerOrAwbNumber}
                      </div>
                    </div>
                    <span className="text-[11px] font-semibold text-[#0D9488] whitespace-nowrap shrink-0">
                      {milestoneLabel(s.milestoneStatus)}
                    </span>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-[#F1F5F9] pt-2 text-[11px] text-[#475569] tabular-nums">
                    <span>
                      {s.totalNetWeightKg.toLocaleString('en-US')} kg · {s.reeferTempSetpointC}°C
                    </span>
                    <span>
                      ETD {s.etdDate} · {s.linkedPacketCode ?? '—'}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Shipment Detail & Milestone Gate */}
        <div className="lg:col-span-7">
          {activeShipment ? (
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-xs font-semibold text-[#0D9488]">
                      {activeShipment.shipmentCode} · {activeShipment.bookingRef}
                    </div>
                    <CardTitle className="mt-1 text-base">
                      {activeShipment.carrierName} — {activeShipment.vesselOrFlight}
                    </CardTitle>
                    <p className="mt-0.5 text-xs text-[#64748B]">
                      {activeShipment.buyerName} · {activeShipment.linkedOrderCode}
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-[#0F2942]">
                    {milestoneLabel(activeShipment.milestoneStatus)}
                  </span>
                </div>
              </CardHeader>
              <CardContent className="space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 sm:grid-cols-4">
                  <div>
                    <div className="text-[#64748B]">{p.containerAwbLabel}</div>
                    <div className="mt-0.5 font-mono font-bold text-[#0F172A]">
                      {activeShipment.containerOrAwbNumber}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#64748B]">{p.netWeightKgLabel}</div>
                    <div className="mt-0.5 font-mono font-bold text-[#0F172A] tabular-nums">
                      {activeShipment.totalNetWeightKg.toLocaleString('en-US')} kg
                    </div>
                  </div>
                  <div>
                    <div className="text-[#64748B]">{p.reeferSetpointLabel}</div>
                    <div className="mt-0.5 font-mono font-bold text-[#0D9488] tabular-nums">
                      {activeShipment.reeferTempSetpointC}°C ({activeShipment.ventilationCbmPerHr} CBM/h)
                    </div>
                  </div>
                  <div>
                    <div className="text-[#64748B]">{p.linkedPacketLabel}</div>
                    <div className="mt-0.5 font-mono font-bold text-[#0F2942]">
                      {activeShipment.linkedPacketCode ?? p.noPacketLabel}
                    </div>
                  </div>
                </div>

                {activeShipment.notes && (
                  <p className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[#475569]">
                    {activeShipment.notes}
                  </p>
                )}

                <div className="space-y-2 border-t border-[#F1F5F9] pt-3">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                    Transit Milestone Gate
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        'booked',
                        'gate_in',
                        'loaded_on_vessel',
                        'in_transit',
                        'arrived_destination',
                      ] as const
                    ).map((m) => {
                      const isCurrent = activeShipment.milestoneStatus === m;
                      return (
                        <Button
                          key={m}
                          type="button"
                          size="sm"
                          variant={isCurrent ? 'default' : 'outline'}
                          disabled={busyAction !== null || isCurrent}
                          onClick={() => handleAdvanceMilestone(m)}
                          className="whitespace-nowrap shrink-0"
                        >
                          {milestoneLabel(m)}
                        </Button>
                      );
                    })}
                  </div>
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="p-8">
                <EmptyState
                  title={p.emptyShipments}
                  description={p.portGateRuleNotice}
                />
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
