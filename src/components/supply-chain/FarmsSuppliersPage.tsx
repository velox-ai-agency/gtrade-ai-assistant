import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Bot,
  CheckCircle2,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  Sprout,
} from 'lucide-react';
import { getTranslations } from '../../i18n';
import {
  addSupplierBlockRequest,
  createSupplyChainSupplierRequest,
  fetchSupplyChainAdvisoryRequest,
  fetchSupplyChainSnapshot,
  updateSupplyChainSupplierRequest,
} from '../../services/supplyChainService';
import { Locale } from '../../types/domain';
import { DataClassificationMode, ScopedRecordRef } from '../../types/hermes';
import { ModuleId } from '../../types/navigation';
import {
  GgnComplianceStatus,
  SupplierKind,
  SupplierPaymentTerm,
  SupplierStatus,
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

interface FarmsSuppliersPageProps {
  locale: Locale;
  dataScope: DataClassificationMode;
  onNavigateModule: (moduleId: ModuleId) => void;
  onScopeChange?: (scope: ScopedRecordRef) => void;
}

type SupplierFilter =
  | 'all'
  | 'farm_grower'
  | 'raw_aggregator'
  | 'outsource_packhouse';

const PAYMENT_TERMS: SupplierPaymentTerm[] = [
  'CASH_GATE',
  'TT_7_DAYS',
  'TT_14_DAYS',
  'LC_DOMESTIC',
];

export function FarmsSuppliersPage({
  locale,
  dataScope,
  onNavigateModule,
  onScopeChange,
}: FarmsSuppliersPageProps) {
  const t = getTranslations(locale);
  const s = t.supplyChain;

  const [snapshot, setSnapshot] = useState<SupplyChainSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [advisory, setAdvisory] = useState<SupplyChainAiAdvisory | null>(null);

  const [selectedId, setSelectedId] = useState<string>('');
  const [filterKind, setFilterKind] = useState<SupplierFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);

  // Create form
  const [newLegalName, setNewLegalName] = useState('');
  const [newTradingName, setNewTradingName] = useState('');
  const [newKind, setNewKind] = useState<SupplierKind>('farm_grower');
  const [newRegion, setNewRegion] = useState('');
  const [newCountry, setNewCountry] = useState('Egypt');
  const [newGgn, setNewGgn] = useState('');
  const [newGgnExpiry, setNewGgnExpiry] = useState('');
  const [newCapacity, setNewCapacity] = useState('85');
  const [newPaymentTerm, setNewPaymentTerm] =
    useState<SupplierPaymentTerm>('TT_7_DAYS');
  const [newCrops, setNewCrops] = useState('Valencia Oranges, Table Grapes');
  const [newBlockCode, setNewBlockCode] = useState('');
  const [newContactName, setNewContactName] = useState('');
  const [newContactPhone, setNewContactPhone] = useState('');
  const [newNotes, setNewNotes] = useState('');

  // Edit governance buffer
  const [editStatus, setEditStatus] = useState<SupplierStatus>('approved');
  const [editGgn, setEditGgn] = useState('');
  const [editGgnExpiry, setEditGgnExpiry] = useState('');
  const [editCapacity, setEditCapacity] = useState('0');
  const [editNotes, setEditNotes] = useState('');

  // Add farm block buffer
  const [blkCode, setBlkCode] = useState('');
  const [blkCrop, setBlkCrop] = useState('');
  const [blkAcreage, setBlkAcreage] = useState('45');
  const [blkPlotRef, setBlkPlotRef] = useState('');

  const loadSnapshot = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const next = await fetchSupplyChainSnapshot();
      setSnapshot(next);
      if (
        next.suppliers.length > 0 &&
        !next.suppliers.some((item) => item.id === selectedId)
      ) {
        setSelectedId(next.suppliers[0].id);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to load farm and supplier data.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSnapshot();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredSuppliers = useMemo(() => {
    if (!snapshot) return [];
    const q = searchQuery.trim().toLowerCase();
    return snapshot.suppliers.filter((sup) => {
      if (filterKind !== 'all' && sup.kind !== filterKind) return false;
      if (!q) return true;
      return (
        sup.supplierCode.toLowerCase().includes(q) ||
        sup.legalName.toLowerCase().includes(q) ||
        sup.tradingName.toLowerCase().includes(q) ||
        sup.ggnNumber.toLowerCase().includes(q) ||
        sup.governorateOrRegion.toLowerCase().includes(q) ||
        sup.cropsSupplied.some((c) => c.toLowerCase().includes(q))
      );
    });
  }, [snapshot, filterKind, searchQuery]);

  const activeSupplier = useMemo(() => {
    if (!snapshot || snapshot.suppliers.length === 0) return null;
    return (
      snapshot.suppliers.find((x) => x.id === selectedId) ??
      filteredSuppliers[0] ??
      snapshot.suppliers[0]
    );
  }, [snapshot, selectedId, filteredSuppliers]);

  useEffect(() => {
    if (!activeSupplier) return;
    setEditStatus(activeSupplier.status);
    setEditGgn(activeSupplier.ggnNumber);
    setEditGgnExpiry(activeSupplier.ggnExpiryDate);
    setEditCapacity(String(activeSupplier.capacityMtPerWeek));
    setEditNotes(activeSupplier.notes);
  }, [activeSupplier]);

  useEffect(() => {
    if (!onScopeChange || !activeSupplier) return;
    onScopeChange({
      recordType: 'workspace',
      recordId: `sup:${activeSupplier.supplierCode}`,
      taskType: 'workspace_assist',
      screenName: s.farmsTitle,
      label: `${activeSupplier.supplierCode} · ${activeSupplier.tradingName}`,
      openDraftSnapshot: {
        supplierCode: activeSupplier.supplierCode,
        kind: activeSupplier.kind,
        status: activeSupplier.status,
        ggnNumber: activeSupplier.ggnNumber,
        ggnStatus: activeSupplier.ggnStatus,
        ggnExpiryDate: activeSupplier.ggnExpiryDate,
        cropsSupplied: activeSupplier.cropsSupplied,
      },
    });
  }, [onScopeChange, activeSupplier, s.farmsTitle]);

  const kindLabel = (k: SupplierKind) => {
    if (k === 'raw_aggregator') return s.kindAggregator;
    if (k === 'outsource_packhouse') return s.kindPackhouse;
    return s.kindFarm;
  };

  const ggnStatusLabel = (g: GgnComplianceStatus) => {
    if (g === 'expired') return s.ggnExpired;
    if (g === 'expiring_soon') return s.ggnExpiringSoon;
    if (g === 'pending_audit') return s.ggnPending;
    return s.ggnValid;
  };

  const supplierStatusLabel = (st: SupplierStatus) => {
    if (st === 'probation') return s.statusProbation;
    if (st === 'suspended') return s.statusSuspended;
    return s.statusApproved;
  };

  const handleCreateSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('create');
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const cap = Number(newCapacity);
      const res = await createSupplyChainSupplierRequest({
        legalName: newLegalName,
        tradingName: newTradingName || undefined,
        kind: newKind,
        governorateOrRegion: newRegion,
        country: newCountry,
        ggnNumber: newGgn,
        ggnExpiryDate: newGgnExpiry,
        capacityMtPerWeek: Number.isFinite(cap) ? cap : 50,
        defaultPaymentTerm: newPaymentTerm,
        cropsSupplied: newCrops
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean),
        initialBlockCode: newBlockCode || undefined,
        primaryContactName: newContactName || undefined,
        primaryContactPhone: newContactPhone || undefined,
        notes: newNotes || undefined,
      });
      setSnapshot(res.snapshot);
      setSelectedId(res.supplier.id);
      setShowCreateForm(false);
      setNewLegalName('');
      setNewTradingName('');
      setNewRegion('');
      setNewGgn('');
      setNewGgnExpiry('');
      setNewBlockCode('');
      setNewContactName('');
      setNewContactPhone('');
      setNewNotes('');
      setStatusNotice(`${res.supplier.supplierCode}: ${res.supplier.legalName}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to register supplier.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleUpdateSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSupplier) return;
    setBusyAction('update');
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const cap = Number(editCapacity);
      const next = await updateSupplyChainSupplierRequest(activeSupplier.id, {
        status: editStatus,
        ggnNumber: editGgn,
        ggnExpiryDate: editGgnExpiry,
        capacityMtPerWeek: Number.isFinite(cap)
          ? cap
          : activeSupplier.capacityMtPerWeek,
        notes: editNotes,
      });
      setSnapshot(next);
      setStatusNotice(`${activeSupplier.supplierCode}: ${s.saveBtn} OK`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update supplier.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleAddBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSupplier) return;
    setBusyAction('block');
    setErrorMsg(null);
    try {
      const acreage = Number(blkAcreage);
      const next = await addSupplierBlockRequest(activeSupplier.id, {
        blockCode: blkCode,
        cropFocus: blkCrop,
        acreageFeddans: Number.isFinite(acreage) ? acreage : 0,
        ggnPlotRef: blkPlotRef || undefined,
      });
      setSnapshot(next);
      setBlkCode('');
      setBlkCrop('');
      setBlkPlotRef('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to add farm block.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleAdvisory = async () => {
    setBusyAction('advisory');
    setErrorMsg(null);
    try {
      const res = await fetchSupplyChainAdvisoryRequest('farms_suppliers', dataScope);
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

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#0F172A]">
            {s.farmsTitle}
          </h1>
          <p className="mt-1 text-sm text-[#475569]">{s.farmsSubtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onNavigateModule('procurement_sourcing')}
            className="whitespace-nowrap shrink-0"
          >
            <span>{s.openProcurementBtn}</span>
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
            <span>{s.registerSupplierBtn}</span>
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

      {/* KPI Row */}
      {snapshot && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            {
              label: s.kpiTotalSuppliers,
              value: String(snapshot.summary.totalSuppliers),
              tone: 'text-[#0F2942]',
            },
            {
              label: s.kpiApprovedSuppliers,
              value: String(snapshot.summary.approvedSuppliersCount),
              tone: 'text-[#059669]',
            },
            {
              label: s.kpiExpiringGgn,
              value: String(snapshot.summary.expiringGgnCount),
              tone:
                snapshot.summary.expiringGgnCount > 0
                  ? 'text-[#B45309]'
                  : 'text-[#0F172A]',
            },
            {
              label: s.kpiSuspended,
              value: String(snapshot.summary.suspendedSuppliersCount),
              tone:
                snapshot.summary.suspendedSuppliersCount > 0
                  ? 'text-[#B91C1C]'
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
              <div>
                <div className="font-semibold text-[#B45309] mb-1">
                  {s.alertsLabel}
                </div>
                <ul className="list-disc ps-4 space-y-0.5 text-[#334155]">
                  {advisory.alerts.map((a, i) => (
                    <li key={i}>{a}</li>
                  ))}
                </ul>
              </div>
            )}
            {advisory.recommendations.length > 0 && (
              <div>
                <div className="font-semibold text-[#0F2942] mb-1">
                  {s.recommendationsLabel}
                </div>
                <ul className="list-disc ps-4 space-y-0.5 text-[#334155]">
                  {advisory.recommendations.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Create Supplier Form */}
      {showCreateForm && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{s.registerSupplierTitle}</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleCreateSupplier}
              className="grid grid-cols-1 gap-3 md:grid-cols-3"
            >
              <div className="md:col-span-2">
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {s.legalNameLabel}
                </label>
                <input
                  type="text"
                  required
                  value={newLegalName}
                  onChange={(e) => setNewLegalName(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {s.supplierKindLabel}
                </label>
                <select
                  value={newKind}
                  onChange={(e) => setNewKind(e.target.value as SupplierKind)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                >
                  <option value="farm_grower">{s.kindFarm}</option>
                  <option value="raw_aggregator">{s.kindAggregator}</option>
                  <option value="outsource_packhouse">{s.kindPackhouse}</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {s.tradingNameLabel}
                </label>
                <input
                  type="text"
                  value={newTradingName}
                  onChange={(e) => setNewTradingName(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {s.regionLabel}
                </label>
                <input
                  type="text"
                  required
                  value={newRegion}
                  onChange={(e) => setNewRegion(e.target.value)}
                  placeholder="Beheira / Nubariya"
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {s.countryLabel}
                </label>
                <input
                  type="text"
                  value={newCountry}
                  onChange={(e) => setNewCountry(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {s.ggnNumberLabel}
                </label>
                <input
                  type="text"
                  value={newGgn}
                  onChange={(e) => setNewGgn(e.target.value)}
                  placeholder="4059883000001"
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {s.ggnExpiryLabel}
                </label>
                <input
                  type="date"
                  value={newGgnExpiry}
                  onChange={(e) => setNewGgnExpiry(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono text-[#0F172A]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#334155]">
                    {s.weeklyCapLabel}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={newCapacity}
                    onChange={(e) => setNewCapacity(e.target.value)}
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono text-[#0F172A]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#334155]">
                    {s.paymentTermLabel}
                  </label>
                  <select
                    value={newPaymentTerm}
                    onChange={(e) =>
                      setNewPaymentTerm(e.target.value as SupplierPaymentTerm)
                    }
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                  >
                    {PAYMENT_TERMS.map((pt) => (
                      <option key={pt} value={pt}>
                        {pt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {s.cropsLabel}
                </label>
                <input
                  type="text"
                  value={newCrops}
                  onChange={(e) => setNewCrops(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {s.initialBlockLabel}
                </label>
                <input
                  type="text"
                  value={newBlockCode}
                  onChange={(e) => setNewBlockCode(e.target.value)}
                  placeholder="BLK-NUB-09"
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono text-[#0F172A]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#334155]">
                    {s.contactNameLabel}
                  </label>
                  <input
                    type="text"
                    value={newContactName}
                    onChange={(e) => setNewContactName(e.target.value)}
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#334155]">
                    {s.contactPhoneLabel}
                  </label>
                  <input
                    type="text"
                    value={newContactPhone}
                    onChange={(e) => setNewContactPhone(e.target.value)}
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                  />
                </div>
              </div>
              <div className="md:col-span-3">
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {s.notesLabel}
                </label>
                <input
                  type="text"
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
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
                  disabled={busyAction === 'create'}
                >
                  {busyAction === 'create' ? s.savingBtn : s.saveSupplierBtn}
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
              { id: 'all', label: s.supplierFilterAll },
              { id: 'farm_grower', label: s.supplierFilterFarm },
              { id: 'raw_aggregator', label: s.supplierFilterAggregator },
              { id: 'outsource_packhouse', label: s.supplierFilterPackhouse },
            ] as Array<{ id: SupplierFilter; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterKind(tab.id)}
              className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                filterKind === tab.id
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
            placeholder={s.supplierSearchPlaceholder}
            className="w-full rounded-lg border border-[#CBD5E1] bg-white py-1.5 ps-8 pe-3 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F2942] focus:outline-none"
          />
        </div>
      </div>

      {/* Master Detail */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <Card>
            <CardContent className="p-0">
              {filteredSuppliers.length === 0 ? (
                <EmptyState title={s.emptySuppliers} />
              ) : (
                <div className="divide-y divide-[#E2E8F0]">
                  {filteredSuppliers.map((sup) => {
                    const selected = activeSupplier?.id === sup.id;
                    return (
                      <button
                        key={sup.id}
                        type="button"
                        onClick={() => setSelectedId(sup.id)}
                        className={`w-full text-start p-4 space-y-2 transition-colors ${
                          selected ? 'bg-[#F8FAFC]' : 'hover:bg-[#F8FAFC]/60'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-mono font-semibold text-[#0F2942] tabular-nums">
                            {sup.supplierCode}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 font-semibold ${
                              sup.status === 'suspended' ||
                              sup.ggnStatus === 'expired'
                                ? 'text-[#B91C1C]'
                                : sup.status === 'probation' ||
                                    sup.ggnStatus === 'expiring_soon'
                                  ? 'text-[#B45309]'
                                  : 'text-[#059669]'
                            }`}
                          >
                            {sup.ggnStatus === 'expired' ||
                            sup.status === 'suspended' ? (
                              <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                            ) : sup.ggnStatus === 'expiring_soon' ||
                              sup.status === 'probation' ? (
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            ) : (
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            )}
                            <span>{supplierStatusLabel(sup.status)}</span>
                          </span>
                        </div>

                        <div className="text-sm font-semibold text-[#0F172A]">
                          {sup.tradingName}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#475569]">
                          <span>{kindLabel(sup.kind)}</span>
                          <span>·</span>
                          <span>{sup.governorateOrRegion}</span>
                          <span>·</span>
                          <span className="font-mono tabular-nums">
                            {sup.capacityMtPerWeek} MT/wk
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
                          <span className="font-mono">
                            GGN: {sup.ggnNumber || '—'} ·{' '}
                            {ggnStatusLabel(sup.ggnStatus)}
                          </span>
                          <span>{sup.cropsSupplied.slice(0, 2).join(', ')}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-7 space-y-4">
          {!activeSupplier ? (
            <Card>
              <CardContent className="p-8">
                <EmptyState title={s.emptySuppliers} />
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                  <span className="font-mono font-semibold text-[#0F2942]">
                    {activeSupplier.supplierCode}
                  </span>
                  <span>·</span>
                  <span>{kindLabel(activeSupplier.kind)}</span>
                  {activeSupplier.isDemoData && (
                    <>
                      <span>·</span>
                      <span className="font-medium text-[#B45309]">
                        {s.demoRecordNotice}
                      </span>
                    </>
                  )}
                  <span>·</span>
                  <span
                    className={`font-semibold ${
                      activeSupplier.ggnStatus === 'expired'
                        ? 'text-[#B91C1C]'
                        : activeSupplier.ggnStatus === 'expiring_soon'
                          ? 'text-[#B45309]'
                          : 'text-[#059669]'
                    }`}
                  >
                    {ggnStatusLabel(activeSupplier.ggnStatus)}
                  </span>
                </div>
                <CardTitle>{activeSupplier.legalName}</CardTitle>
                <CardDescription>
                  {activeSupplier.governorateOrRegion}, {activeSupplier.country} ·{' '}
                  {activeSupplier.primaryContactName || '—'} ·{' '}
                  {activeSupplier.primaryContactPhone || '—'}
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-5">
                <form
                  onSubmit={handleUpdateSupplier}
                  className="grid grid-cols-1 gap-3 sm:grid-cols-2 border-t border-[#E2E8F0] pt-4"
                >
                  <div className="sm:col-span-2 text-xs font-semibold text-[#0F2942]">
                    {s.editGovernanceTitle}
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#334155]">
                      {locale === 'ar' ? 'الحالة' : 'Supplier Status'}
                    </label>
                    <select
                      value={editStatus}
                      onChange={(e) =>
                        setEditStatus(e.target.value as SupplierStatus)
                      }
                      className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                    >
                      <option value="approved">{s.statusApproved}</option>
                      <option value="probation">{s.statusProbation}</option>
                      <option value="suspended">{s.statusSuspended}</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#334155]">
                      {s.weeklyCapLabel}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={editCapacity}
                      onChange={(e) => setEditCapacity(e.target.value)}
                      className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono tabular-nums text-[#0F172A]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#334155]">
                      {s.ggnNumberLabel}
                    </label>
                    <input
                      type="text"
                      value={editGgn}
                      onChange={(e) => setEditGgn(e.target.value)}
                      className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono text-[#0F172A]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#334155]">
                      {s.ggnExpiryLabel}
                    </label>
                    <input
                      type="date"
                      value={editGgnExpiry}
                      onChange={(e) => setEditGgnExpiry(e.target.value)}
                      className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono text-[#0F172A]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-[#334155]">
                      {s.notesLabel}
                    </label>
                    <textarea
                      rows={2}
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                      className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                    />
                  </div>
                  <div className="sm:col-span-2 flex justify-between items-center text-xs text-[#64748B]">
                    <span>
                      {activeSupplier.certifications.join(' · ') || '—'}
                    </span>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={busyAction === 'update'}
                    >
                      {busyAction === 'update' ? s.savingBtn : s.saveBtn}
                    </Button>
                  </div>
                </form>

                {/* Traceable Farm Blocks */}
                <div className="border-t border-[#E2E8F0] pt-4 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#0F2942]">
                    <Sprout className="h-4 w-4 text-[#0D9488]" />
                    <span>
                      {s.blocksTitle} ({activeSupplier.blocks.length})
                    </span>
                  </div>

                  <div className="divide-y divide-[#E2E8F0] border-y border-[#E2E8F0]">
                    {activeSupplier.blocks.length === 0 ? (
                      <div className="py-3 text-xs text-[#64748B]">
                        {locale === 'ar'
                          ? 'لم تُسجل قطع زراعية لهذا المورد بعد.'
                          : 'No traceable farm blocks recorded yet.'}
                      </div>
                    ) : (
                      activeSupplier.blocks.map((b) => (
                        <div
                          key={b.id}
                          className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <MapPin className="h-3.5 w-3.5 text-[#0F2942] shrink-0" />
                            <span className="font-mono font-semibold text-[#0F2942]">
                              {b.blockCode}
                            </span>
                            <span className="text-[#475569]">· {b.cropFocus}</span>
                          </div>
                          <div className="font-mono text-[11px] text-[#64748B] tabular-nums">
                            {b.acreageFeddans} Feddans · {b.ggnPlotRef}
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  <form
                    onSubmit={handleAddBlock}
                    className="grid grid-cols-1 gap-2 sm:grid-cols-4 items-end"
                  >
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#334155]">
                        {s.blockCodeLabel}
                      </label>
                      <input
                        type="text"
                        required
                        value={blkCode}
                        onChange={(e) => setBlkCode(e.target.value)}
                        placeholder="BLK-05"
                        className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-mono text-[#0F172A]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#334155]">
                        {s.cropFocusLabel}
                      </label>
                      <input
                        type="text"
                        required
                        value={blkCrop}
                        onChange={(e) => setBlkCrop(e.target.value)}
                        placeholder="Crimson Grapes"
                        className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0F172A]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#334155]">
                        {s.acreageLabel}
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={blkAcreage}
                        onChange={(e) => setBlkAcreage(e.target.value)}
                        className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-mono tabular-nums text-[#0F172A]"
                      />
                    </div>
                    <Button
                      type="submit"
                      size="sm"
                      variant="outline"
                      disabled={busyAction === 'block'}
                      className="whitespace-nowrap shrink-0"
                    >
                      {s.addBlockBtn}
                    </Button>
                  </form>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
