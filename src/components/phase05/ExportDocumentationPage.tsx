import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Bot,
  CheckCircle2,
  FileCheck2,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { getTranslations } from '../../i18n';
import {
  createExportDocumentPacketRequest,
  fetchPhase05AdvisoryRequest,
  fetchPhase05Snapshot,
  updateExportDocumentPacketRequest,
} from '../../services/phase05Service';
import { Locale } from '../../types/domain';
import { DataClassificationMode, ScopedRecordRef } from '../../types/hermes';
import { ModuleId } from '../../types/navigation';
import {
  DocumentPacketStatus,
  ExportDocumentPacket,
  Phase05AiAdvisory,
  Phase05Snapshot,
  PhytoDocStatus,
} from '../../types/phase05';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { EmptyState } from '../ui/states';

interface ExportDocumentationPageProps {
  locale: Locale;
  dataScope: DataClassificationMode;
  onNavigateModule: (moduleId: ModuleId) => void;
  onScopeChange?: (scope: ScopedRecordRef) => void;
}

type DocFilter = 'all' | 'pending_verification' | 'approved_final';

export function ExportDocumentationPage({
  locale,
  dataScope,
  onNavigateModule,
  onScopeChange,
}: ExportDocumentationPageProps) {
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
  const [filterMode, setFilterMode] = useState<DocFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);

  // Create Packet Form
  const [linkedOrderCode, setLinkedOrderCode] = useState('ORD-2026-105');
  const [buyerName, setBuyerName] = useState('Al-Riyadh Fresh Markets Co.');
  const [buyerCountry, setBuyerCountry] = useState('Saudi Arabia');
  const [destinationPort, setDestinationPort] = useState('Jeddah Islamic Port (SAJED)');
  const [incoterm, setIncoterm] = useState('CIF');
  const [paymentTerm, setPaymentTerm] = useState('CAD');
  const [invoiceTotalUsd, setInvoiceTotalUsd] = useState('22400');
  const [lcClauseCheckNote, setLcClauseCheckNote] = useState(
    'SABER conformity and Egyptian CAPQ phytosanitary required prior to sailing.'
  );

  // Edit active packet verification fields
  const [editCiReady, setEditCiReady] = useState(true);
  const [editPlReady, setEditPlReady] = useState(true);
  const [editPhyto, setEditPhyto] = useState<PhytoDocStatus>('capq_submitted');
  const [editEur1, setEditEur1] =
    useState<ExportDocumentPacket['originEur1Status']>('pending');
  const [editLcNote, setEditLcNote] = useState('');

  const loadSnapshot = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const next = await fetchPhase05Snapshot();
      setSnapshot(next);
      if (
        next.documentPackets.length > 0 &&
        !next.documentPackets.some((item) => item.id === selectedId)
      ) {
        setSelectedId(next.documentPackets[0].id);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to load export document packets.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSnapshot();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredPackets = useMemo(() => {
    if (!snapshot) return [];
    const q = searchQuery.trim().toLowerCase();
    return snapshot.documentPackets.filter((pkt) => {
      if (filterMode === 'pending_verification' && pkt.status === 'approved_final') {
        return false;
      }
      if (filterMode === 'approved_final' && pkt.status !== 'approved_final') {
        return false;
      }
      if (!q) return true;
      return (
        pkt.packetCode.toLowerCase().includes(q) ||
        pkt.linkedOrderCode.toLowerCase().includes(q) ||
        pkt.buyerName.toLowerCase().includes(q) ||
        pkt.commercialInvoiceNumber.toLowerCase().includes(q) ||
        pkt.destinationPort.toLowerCase().includes(q)
      );
    });
  }, [snapshot, filterMode, searchQuery]);

  const activePacket = useMemo(() => {
    if (!snapshot || snapshot.documentPackets.length === 0) return null;
    return (
      snapshot.documentPackets.find((d) => d.id === selectedId) ??
      filteredPackets[0] ??
      snapshot.documentPackets[0]
    );
  }, [snapshot, selectedId, filteredPackets]);

  useEffect(() => {
    if (!activePacket) return;
    setEditCiReady(activePacket.commercialInvoiceReady);
    setEditPlReady(activePacket.packingListReady);
    setEditPhyto(activePacket.phytoStatus);
    setEditEur1(activePacket.originEur1Status);
    setEditLcNote(activePacket.lcClauseCheckNote);
  }, [activePacket]);

  useEffect(() => {
    if (!onScopeChange || !activePacket) return;
    onScopeChange({
      recordType: 'workspace',
      recordId: `docs:${activePacket.packetCode}`,
      taskType: 'workspace_assist',
      screenName: p.docsTitle,
      label: `${activePacket.packetCode} · ${activePacket.buyerName}`,
      openDraftSnapshot: {
        packetCode: activePacket.packetCode,
        linkedOrderCode: activePacket.linkedOrderCode,
        commercialInvoiceNumber: activePacket.commercialInvoiceNumber,
        packingListNumber: activePacket.packingListNumber,
        phytoStatus: activePacket.phytoStatus,
        originEur1Status: activePacket.originEur1Status,
        status: activePacket.status,
      },
    });
  }, [onScopeChange, activePacket, p.docsTitle]);

  const statusLabel = (st: DocumentPacketStatus) => {
    if (st === 'approved_final') return p.packetApproved;
    if (st === 'drafting') return p.packetDrafting;
    return p.packetPending;
  };

  const handleCreatePacket = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('create-packet');
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const res = await createExportDocumentPacketRequest({
        linkedOrderCode,
        buyerName,
        buyerCountry,
        destinationPort,
        incoterm,
        paymentTerm,
        invoiceTotalUsd: Number(invoiceTotalUsd),
        lcClauseCheckNote,
      });
      setSnapshot(res.snapshot);
      setSelectedId(res.packet.id);
      setShowCreateForm(false);
      setStatusNotice(
        `${res.packet.packetCode} (${res.packet.commercialInvoiceNumber} / ${res.packet.packingListNumber})`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to create document packet.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleUpdatePacket = async (approveFinal: boolean) => {
    if (!activePacket) return;
    setBusyAction(approveFinal ? 'approve-packet' : 'save-packet');
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const next = await updateExportDocumentPacketRequest(activePacket.id, {
        commercialInvoiceReady: editCiReady,
        packingListReady: editPlReady,
        phytoStatus: editPhyto,
        originEur1Status: editEur1,
        lcClauseCheckNote: editLcNote,
        approveFinal,
      });
      setSnapshot(next);
      setStatusNotice(
        approveFinal
          ? `${activePacket.packetCode}: ${p.packetApproved}`
          : `${activePacket.packetCode}: ${p.saveBtn}`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to update document packet.'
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
        'export_documentation',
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

  const phytoIssuedCount =
    snapshot?.documentPackets.filter((d) => d.phytoStatus === 'issued').length ?? 0;
  const eur1StampedCount =
    snapshot?.documentPackets.filter(
      (d) => d.originEur1Status === 'stamped' || d.originEur1Status === 'not_required'
    ).length ?? 0;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#0F172A]">
            {p.docsTitle}
          </h1>
          <p className="mt-1 text-sm text-[#475569]">{p.docsSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onNavigateModule('shipping_logistics')}
            className="whitespace-nowrap shrink-0"
          >
            <span>{p.openLogisticsBtn}</span>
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
            <span>{p.newPacketBtn}</span>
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
              label: p.kpiApprovedPackets,
              value: String(snapshot.summary.approvedDocPacketsCount),
              tone: 'text-[#059669]',
            },
            {
              label: p.kpiPendingPackets,
              value: String(snapshot.summary.pendingDocPacketsCount),
              tone: 'text-[#B45309]',
            },
            {
              label: p.kpiPhytoIssued,
              value: String(phytoIssuedCount),
              tone: 'text-[#0F2942]',
            },
            {
              label: p.kpiEur1Stamped,
              value: String(eur1StampedCount),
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

      {/* Create Packet Form */}
      {showCreateForm && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{p.createPacketTitle}</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleCreatePacket}
              className="grid grid-cols-1 gap-3 md:grid-cols-3"
            >
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.linkedOrderCodeLabel}
                </label>
                <input
                  type="text"
                  required
                  value={linkedOrderCode}
                  onChange={(e) => setLinkedOrderCode(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono text-[#0F172A]"
                />
              </div>
              <div className="md:col-span-2">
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
                  {p.buyerCountryLabel}
                </label>
                <input
                  type="text"
                  value={buyerCountry}
                  onChange={(e) => setBuyerCountry(e.target.value)}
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
                  {p.invoiceValueUsdLabel}
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={invoiceTotalUsd}
                  onChange={(e) => setInvoiceTotalUsd(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono tabular-nums text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.incotermLabel}
                </label>
                <input
                  type="text"
                  value={incoterm}
                  onChange={(e) => setIncoterm(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.paymentTermLabel}
                </label>
                <input
                  type="text"
                  value={paymentTerm}
                  onChange={(e) => setPaymentTerm(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono text-[#0F172A]"
                />
              </div>
              <div className="md:col-span-3">
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {p.lcNoteLabel}
                </label>
                <input
                  type="text"
                  value={lcClauseCheckNote}
                  onChange={(e) => setLcClauseCheckNote(e.target.value)}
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
                  disabled={busyAction === 'create-packet'}
                  className="whitespace-nowrap shrink-0"
                >
                  <FileCheck2 className="h-3.5 w-3.5" />
                  <span>{p.submitPacketBtn}</span>
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Rule Banner */}
      <div className="flex items-start gap-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-xs text-[#475569]">
        <ShieldAlert className="h-4 w-4 text-[#0D9488] shrink-0 mt-0.5" />
        <span>{p.docsGateNotice}</span>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-white p-1">
          {(
            [
              { id: 'all', label: p.filterAllPackets },
              { id: 'pending_verification', label: p.filterPendingPackets },
              { id: 'approved_final', label: p.filterApprovedPackets },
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
          {filteredPackets.length === 0 ? (
            <Card>
              <CardContent className="p-6">
                <EmptyState title={p.emptyPackets} description={p.docsGateNotice} />
              </CardContent>
            </Card>
          ) : (
            filteredPackets.map((pkt) => {
              const selected = activePacket?.id === pkt.id;
              return (
                <button
                  key={pkt.id}
                  type="button"
                  onClick={() => setSelectedId(pkt.id)}
                  className={`w-full rounded-xl border p-4 text-start transition-colors ${
                    selected
                      ? 'border-[#0D9488] bg-[#F0FDFA]/50'
                      : 'border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono text-[11px] font-semibold text-[#0F2942]">
                        {pkt.packetCode} · {pkt.commercialInvoiceNumber}
                      </div>
                      <div className="mt-0.5 text-sm font-semibold text-[#0F172A] truncate">
                        {pkt.buyerName}
                      </div>
                      <div className="mt-0.5 text-xs text-[#64748B] truncate">
                        {pkt.linkedOrderCode} · {pkt.destinationPort}
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                        pkt.status === 'approved_final'
                          ? 'text-[#059669]'
                          : 'text-[#B45309]'
                      }`}
                    >
                      {statusLabel(pkt.status)}
                    </span>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-[#F1F5F9] pt-2 text-[11px] text-[#475569] tabular-nums">
                    <span>
                      ${pkt.invoiceTotalUsd.toLocaleString('en-US')} · {pkt.incoterm}
                    </span>
                    <span>
                      CAPQ: {pkt.phytoStatus} · EUR.1: {pkt.originEur1Status}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Verification & Approval Workbench */}
        <div className="lg:col-span-7">
          {activePacket ? (
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-xs font-semibold text-[#0D9488]">
                      {activePacket.packetCode} · {activePacket.commercialInvoiceNumber} ·{' '}
                      {activePacket.packingListNumber}
                    </div>
                    <CardTitle className="mt-1 text-base">
                      {activePacket.buyerName}
                    </CardTitle>
                    <p className="mt-0.5 text-xs text-[#64748B]">
                      {activePacket.linkedOrderCode} · {activePacket.destinationPort} ({activePacket.incoterm} / {activePacket.paymentTerm})
                    </p>
                  </div>
                  <span
                    className={`text-xs font-semibold ${
                      activePacket.status === 'approved_final'
                        ? 'text-[#059669]'
                        : 'text-[#B45309]'
                    }`}
                  >
                    {statusLabel(activePacket.status)}
                  </span>
                </div>
              </CardHeader>
              <CardContent className="space-y-4 text-xs">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5 font-medium text-[#0F172A]">
                    <input
                      type="checkbox"
                      checked={editCiReady}
                      onChange={(e) => setEditCiReady(e.target.checked)}
                    />
                    <span>
                      {p.ciVerifiedLabel} ({activePacket.commercialInvoiceNumber})
                    </span>
                  </label>
                  <label className="flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5 font-medium text-[#0F172A]">
                    <input
                      type="checkbox"
                      checked={editPlReady}
                      onChange={(e) => setEditPlReady(e.target.checked)}
                    />
                    <span>
                      {p.plVerifiedLabel} ({activePacket.packingListNumber})
                    </span>
                  </label>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-medium text-[#334155]">
                      CAPQ Phytosanitary Status
                    </label>
                    <select
                      value={editPhyto}
                      onChange={(e) =>
                        setEditPhyto(e.target.value as PhytoDocStatus)
                      }
                      className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                    >
                      <option value="not_started">{p.phytoNotStarted}</option>
                      <option value="capq_submitted">{p.phytoSubmitted}</option>
                      <option value="issued">{p.phytoIssued}</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-medium text-[#334155]">
                      Certificate of Origin / EUR.1
                    </label>
                    <select
                      value={editEur1}
                      onChange={(e) =>
                        setEditEur1(
                          e.target.value as ExportDocumentPacket['originEur1Status']
                        )
                      }
                      className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                    >
                      <option value="pending">{p.eur1Pending}</option>
                      <option value="stamped">{p.eur1Stamped}</option>
                      <option value="not_required">{p.eur1NotReq}</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block font-medium text-[#334155]">
                    {p.lcNoteLabel}
                  </label>
                  <textarea
                    rows={2}
                    value={editLcNote}
                    onChange={(e) => setEditLcNote(e.target.value)}
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#F1F5F9] pt-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busyAction !== null}
                    onClick={() => handleUpdatePacket(false)}
                    className="whitespace-nowrap shrink-0"
                  >
                    <span>{p.updateDocsBtn}</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={
                      busyAction !== null || activePacket.status === 'approved_final'
                    }
                    onClick={() => handleUpdatePacket(true)}
                    className="whitespace-nowrap shrink-0"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{p.approvePacketBtn}</span>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="p-8">
                <EmptyState title={p.emptyPackets} description={p.docsGateNotice} />
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
