import { useEffect, useMemo, useState } from 'react';
import {
  Anchor,
  ArrowUpRight,
  Bot,
  CheckCircle2,
  CreditCard,
  Globe,
  PauseCircle,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import { getTranslations } from '../../i18n';
import {
  addCustomerContactRequest,
  addCustomerPortRequest,
  createCrmCustomerRequest,
  fetchCrmCustomersSnapshot,
  generateCrmCustomerBriefRequest,
  stageCustomerCreditReviewRequest,
  updateCrmCustomerRequest,
} from '../../services/crmService';
import {
  CrmAccountBrief,
  CrmCustomerAccount,
  CrmCustomerContact,
  CrmCustomersSnapshot,
  CrmDestinationPort,
  CustomerAccountStatus,
  IncotermCode,
  PaymentTermCode,
} from '../../types/crm';
import { Locale } from '../../types/domain';
import { DataClassificationMode, ScopedRecordRef } from '../../types/hermes';
import { ModuleId } from '../../types/navigation';
import { Button } from '../ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../ui/card';
import { EmptyState } from '../ui/states';

interface CrmCustomersPageProps {
  locale: Locale;
  dataScope: DataClassificationMode;
  onNavigateModule: (moduleId: ModuleId) => void;
  onScopeChange?: (scope: ScopedRecordRef) => void;
}

type AccountFilter = 'all' | 'active' | 'credit_hold' | 'seasonal_pause';
type DetailTab = 'overview' | 'contacts' | 'ports' | 'activity';

const PAYMENT_TERMS: PaymentTermCode[] = [
  'CAD',
  'LC_AT_SIGHT',
  'LC_USANCE_30',
  'TT_ADVANCE',
  'TT_30',
  'DP',
];

const INCOTERMS: IncotermCode[] = ['EXW', 'FOB', 'CIF', 'CFR', 'CIP', 'DAP'];

const CURRENCIES: Array<CrmCustomerAccount['preferredCurrency']> = [
  'USD',
  'EUR',
  'GBP',
  'SAR',
];

export function CrmCustomersPage({
  locale,
  dataScope,
  onNavigateModule,
  onScopeChange,
}: CrmCustomersPageProps) {
  const t = getTranslations(locale);
  const c = t.crmCustomers;

  const [snapshot, setSnapshot] = useState<CrmCustomersSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [accountFilter, setAccountFilter] = useState<AccountFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [detailTab, setDetailTab] = useState<DetailTab>('overview');
  const [showCreateForm, setShowCreateForm] = useState(false);

  // Brief state per customer
  const [briefById, setBriefById] = useState<Record<string, CrmAccountBrief>>({});

  // Create customer form
  const [newLegalName, setNewLegalName] = useState('');
  const [newTradingName, setNewTradingName] = useState('');
  const [newCountry, setNewCountry] = useState('');
  const [newCity, setNewCity] = useState('');
  const [newBuyerType, setNewBuyerType] = useState('Fresh Produce Importer');
  const [newManager, setNewManager] = useState('Tarek El-Masry');
  const [newPaymentTerm, setNewPaymentTerm] =
    useState<PaymentTermCode>('LC_AT_SIGHT');
  const [newIncoterm, setNewIncoterm] = useState<IncotermCode>('FOB');
  const [newCurrency, setNewCurrency] =
    useState<CrmCustomerAccount['preferredCurrency']>('USD');
  const [newCreditLimit, setNewCreditLimit] = useState('150000');
  const [newProducts, setNewProducts] = useState('Valencia Oranges, Table Grapes');
  const [newContactName, setNewContactName] = useState('');
  const [newContactEmail, setNewContactEmail] = useState('');
  const [newPortName, setNewPortName] = useState('');
  const [newUnLocode, setNewUnLocode] = useState('');
  const [newNotes, setNewNotes] = useState('');

  // Inline term edit buffer for selected customer
  const [editStatus, setEditStatus] = useState<CustomerAccountStatus>('active');
  const [editPaymentTerm, setEditPaymentTerm] =
    useState<PaymentTermCode>('CAD');
  const [editIncoterm, setEditIncoterm] = useState<IncotermCode>('FOB');
  const [editCurrency, setEditCurrency] =
    useState<CrmCustomerAccount['preferredCurrency']>('USD');
  const [editCreditLimit, setEditCreditLimit] = useState('0');
  const [editNotes, setEditNotes] = useState('');

  // Stage credit review form
  const [proposedCreditUsd, setProposedCreditUsd] = useState('');
  const [creditJustification, setCreditJustification] = useState('');

  // Add contact form
  const [contactFullName, setContactFullName] = useState('');
  const [contactRoleTitle, setContactRoleTitle] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactScope, setContactScope] =
    useState<CrmCustomerContact['receivingRole']>('commercial');
  const [contactPrimary, setContactPrimary] = useState(false);

  // Add destination port form
  const [portName, setPortName] = useState('');
  const [portLocode, setPortLocode] = useState('');
  const [portTransport, setPortTransport] =
    useState<CrmDestinationPort['preferredTransport']>('sea_reefer');
  const [portBrokerNote, setPortBrokerNote] = useState('');

  const loadSnapshot = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const next = await fetchCrmCustomersSnapshot();
      setSnapshot(next);
      if (
        next.customers.length > 0 &&
        !next.customers.some((item) => item.id === selectedCustomerId)
      ) {
        setSelectedCustomerId(next.customers[0].id);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to load CRM accounts.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSnapshot();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredCustomers = useMemo(() => {
    if (!snapshot) return [];
    const q = searchQuery.trim().toLowerCase();
    return snapshot.customers.filter((cust) => {
      if (accountFilter !== 'all' && cust.status !== accountFilter) {
        return false;
      }
      if (!q) return true;
      return (
        cust.customerCode.toLowerCase().includes(q) ||
        cust.legalName.toLowerCase().includes(q) ||
        cust.tradingName.toLowerCase().includes(q) ||
        cust.country.toLowerCase().includes(q) ||
        cust.destinationPorts.some(
          (p) =>
            p.unLocode.toLowerCase().includes(q) ||
            p.portName.toLowerCase().includes(q)
        )
      );
    });
  }, [snapshot, accountFilter, searchQuery]);

  const activeCustomer = useMemo(() => {
    if (!snapshot || snapshot.customers.length === 0) return null;
    return (
      snapshot.customers.find((item) => item.id === selectedCustomerId) ??
      filteredCustomers[0] ??
      snapshot.customers[0]
    );
  }, [snapshot, selectedCustomerId, filteredCustomers]);

  useEffect(() => {
    if (!activeCustomer) return;
    setEditStatus(activeCustomer.status);
    setEditPaymentTerm(activeCustomer.paymentTerm);
    setEditIncoterm(activeCustomer.preferredIncoterm);
    setEditCurrency(activeCustomer.preferredCurrency);
    setEditCreditLimit(String(activeCustomer.creditLimitUsd));
    setEditNotes(activeCustomer.notes);
    setProposedCreditUsd(String(activeCustomer.creditLimitUsd + 50000));
  }, [activeCustomer]);

  useEffect(() => {
    if (!onScopeChange || !activeCustomer) return;
    onScopeChange({
      recordType: 'workspace',
      recordId: `crm:${activeCustomer.customerCode}`,
      taskType: 'workspace_assist',
      screenName: c.title,
      label: `${activeCustomer.customerCode} · ${activeCustomer.tradingName}`,
      openDraftSnapshot: {
        customerCode: activeCustomer.customerCode,
        legalName: activeCustomer.legalName,
        country: activeCustomer.country,
        paymentTerm: activeCustomer.paymentTerm,
        preferredIncoterm: activeCustomer.preferredIncoterm,
        creditLimitUsd: activeCustomer.creditLimitUsd,
        openExposureUsd: activeCustomer.openExposureUsd,
      },
    });
  }, [onScopeChange, activeCustomer, c.title]);

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('create-customer');
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const parsedCap = Number(newCreditLimit);
      const res = await createCrmCustomerRequest({
        legalName: newLegalName,
        tradingName: newTradingName || undefined,
        country: newCountry,
        city: newCity || undefined,
        buyerType: newBuyerType,
        accountManager: newManager,
        paymentTerm: newPaymentTerm,
        preferredIncoterm: newIncoterm,
        preferredCurrency: newCurrency,
        creditLimitUsd: Number.isFinite(parsedCap) ? parsedCap : 100000,
        productFocus: newProducts
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        primaryContactName: newContactName || undefined,
        primaryContactEmail: newContactEmail || undefined,
        portName: newPortName || undefined,
        unLocode: newUnLocode || undefined,
        notes: newNotes || undefined,
      });
      setSnapshot(res.snapshot);
      setSelectedCustomerId(res.customer.id);
      setShowCreateForm(false);
      setNewLegalName('');
      setNewTradingName('');
      setNewCountry('');
      setNewCity('');
      setNewContactName('');
      setNewContactEmail('');
      setNewPortName('');
      setNewUnLocode('');
      setNewNotes('');
      setStatusNotice(`${res.customer.customerCode}: ${res.customer.legalName}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save customer.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveTerms = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCustomer) return;
    setBusyAction('save-terms');
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const parsedCap = Number(editCreditLimit);
      const next = await updateCrmCustomerRequest(activeCustomer.id, {
        status: editStatus,
        paymentTerm: editPaymentTerm,
        preferredIncoterm: editIncoterm,
        preferredCurrency: editCurrency,
        creditLimitUsd: Number.isFinite(parsedCap)
          ? parsedCap
          : activeCustomer.creditLimitUsd,
        notes: editNotes,
      });
      setSnapshot(next);
      setStatusNotice(`${activeCustomer.customerCode}: ${c.saveTermsBtn} OK`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update terms.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleStageCreditReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCustomer) return;
    setBusyAction('stage-credit');
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const next = await stageCustomerCreditReviewRequest(activeCustomer.id, {
        proposedCreditLimitUsd: Number(proposedCreditUsd),
        proposedPaymentTerm: editPaymentTerm,
        justification: creditJustification,
      });
      setSnapshot(next);
      setCreditJustification('');
      setStatusNotice(
        locale === 'ar'
          ? `تم إرسال مراجعة الحد الائتماني للحساب ${activeCustomer.customerCode} إلى المهام والاعتمادات.`
          : `Staged credit limit review for ${activeCustomer.customerCode} in Tasks & Approvals.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to stage credit review.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCustomer) return;
    setBusyAction('add-contact');
    setErrorMsg(null);
    try {
      const next = await addCustomerContactRequest(activeCustomer.id, {
        fullName: contactFullName,
        roleTitle: contactRoleTitle,
        email: contactEmail,
        phone: contactPhone,
        receivingRole: contactScope,
        isPrimary: contactPrimary,
      });
      setSnapshot(next);
      setContactFullName('');
      setContactRoleTitle('');
      setContactEmail('');
      setContactPhone('');
      setContactPrimary(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to add contact.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleAddPort = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCustomer) return;
    setBusyAction('add-port');
    setErrorMsg(null);
    try {
      const next = await addCustomerPortRequest(activeCustomer.id, {
        portName,
        unLocode: portLocode,
        preferredTransport: portTransport,
        customsBrokerNote: portBrokerNote,
      });
      setSnapshot(next);
      setPortName('');
      setPortLocode('');
      setPortBrokerNote('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to add port.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleGenerateBrief = async () => {
    if (!activeCustomer) return;
    setBusyAction('ai-brief');
    setErrorMsg(null);
    try {
      const brief = await generateCrmCustomerBriefRequest(
        activeCustomer.id,
        dataScope
      );
      setBriefById((prev) => ({ ...prev, [activeCustomer.id]: brief }));
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to generate account brief.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const formatUsd = (val: number) =>
    `$${val.toLocaleString('en-US', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    })}`;

  const statusLabel = (status: CustomerAccountStatus) => {
    if (status === 'credit_hold') return c.statusCreditHold;
    if (status === 'seasonal_pause') return c.statusSeasonalPause;
    if (status === 'archived') return c.statusArchived;
    return c.statusActive;
  };

  if (loading && !snapshot) {
    return (
      <div className="rounded-xl border border-[#E2E8F0] bg-white px-6 py-12 text-center text-sm text-[#475569]">
        {c.loading}
      </div>
    );
  }

  const activeLinked =
    activeCustomer && snapshot
      ? snapshot.linkedInquiriesSummary[activeCustomer.id] ?? {
          inquiryCount: 0,
          approvedQuotationCount: 0,
          totalApprovedUsd: 0,
          latestInquiryCode: null,
        }
      : null;

  const activeBrief = activeCustomer ? briefById[activeCustomer.id] : undefined;

  const customerActivities =
    snapshot && activeCustomer
      ? snapshot.activities.filter(
          (a) => a.customerCode === activeCustomer.customerCode
        )
      : [];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#0F172A]">
            {c.title}
          </h1>
          <p className="mt-1 text-sm text-[#475569]">{c.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onNavigateModule('lg_qualification')}
            className="whitespace-nowrap shrink-0"
          >
            <Users className="h-3.5 w-3.5" />
            <span>{c.leadHubBtn}</span>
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
            <span>{c.refreshBtn}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => setShowCreateForm((v) => !v)}
            className="whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{c.newCustomerBtn}</span>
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
            {locale === 'ar' ? 'إغلاق' : 'Dismiss'}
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
            {locale === 'ar' ? 'إغلاق' : 'Dismiss'}
          </button>
        </div>
      )}

      {/* KPI Strip */}
      {snapshot && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {[
            {
              label: c.kpiTotal,
              value: String(snapshot.summary.totalCustomers),
              tone: 'text-[#0F2942]',
            },
            {
              label: c.kpiActive,
              value: String(snapshot.summary.activeCount),
              tone: 'text-[#059669]',
            },
            {
              label: c.kpiOnHold,
              value: String(snapshot.summary.onHoldCount),
              tone:
                snapshot.summary.onHoldCount > 0
                  ? 'text-[#B91C1C]'
                  : 'text-[#0F172A]',
            },
            {
              label: c.kpiExposure,
              value: formatUsd(snapshot.summary.totalCreditExposureUsd),
              tone: 'text-[#0F2942]',
            },
            {
              label: c.kpiCapacity,
              value: formatUsd(snapshot.summary.totalCreditCapacityUsd),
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

      {/* Collapsible New Customer Form */}
      {showCreateForm && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{c.createTitle}</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleCreateCustomer}
              className="grid grid-cols-1 gap-3 md:grid-cols-3"
            >
              <div className="md:col-span-2">
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {c.legalNameLabel}
                </label>
                <input
                  type="text"
                  required
                  value={newLegalName}
                  onChange={(e) => setNewLegalName(e.target.value)}
                  placeholder={c.legalNamePlaceholder}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {c.tradingNameLabel}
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
                  {c.countryLabel}
                </label>
                <input
                  type="text"
                  required
                  value={newCountry}
                  onChange={(e) => setNewCountry(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {c.cityLabel}
                </label>
                <input
                  type="text"
                  value={newCity}
                  onChange={(e) => setNewCity(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {c.buyerTypeLabel}
                </label>
                <input
                  type="text"
                  value={newBuyerType}
                  onChange={(e) => setNewBuyerType(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {c.paymentTermLabel}
                </label>
                <select
                  value={newPaymentTerm}
                  onChange={(e) =>
                    setNewPaymentTerm(e.target.value as PaymentTermCode)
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
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#334155]">
                    {c.incotermLabel}
                  </label>
                  <select
                    value={newIncoterm}
                    onChange={(e) =>
                      setNewIncoterm(e.target.value as IncotermCode)
                    }
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                  >
                    {INCOTERMS.map((inc) => (
                      <option key={inc} value={inc}>
                        {inc}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#334155]">
                    {c.currencyLabel}
                  </label>
                  <select
                    value={newCurrency}
                    onChange={(e) =>
                      setNewCurrency(
                        e.target.value as CrmCustomerAccount['preferredCurrency']
                      )
                    }
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                  >
                    {CURRENCIES.map((cur) => (
                      <option key={cur} value={cur}>
                        {cur}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {c.creditLimitLabel}
                </label>
                <input
                  type="number"
                  min={0}
                  value={newCreditLimit}
                  onChange={(e) => setNewCreditLimit(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {c.contactNameLabel}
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
                  {c.contactEmailLabel}
                </label>
                <input
                  type="email"
                  value={newContactEmail}
                  onChange={(e) => setNewContactEmail(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {c.managerLabel}
                </label>
                <input
                  type="text"
                  value={newManager}
                  onChange={(e) => setNewManager(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {c.portNameLabel}
                </label>
                <input
                  type="text"
                  value={newPortName}
                  onChange={(e) => setNewPortName(e.target.value)}
                  placeholder="Port of Hamburg"
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {c.unLocodeLabel}
                </label>
                <input
                  type="text"
                  value={newUnLocode}
                  onChange={(e) => setNewUnLocode(e.target.value)}
                  placeholder="DEHAM"
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {c.productsLabel}
                </label>
                <input
                  type="text"
                  value={newProducts}
                  onChange={(e) => setNewProducts(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div className="md:col-span-3">
                <label className="mb-1 block text-xs font-medium text-[#334155]">
                  {c.notesLabel}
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
                  {c.cancelBtn}
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={busyAction === 'create-customer'}
                >
                  {busyAction === 'create-customer'
                    ? c.savingBtn
                    : c.saveCustomerBtn}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Search & Status Filters */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F1F5F9] p-1">
          {(
            [
              { id: 'all', label: c.filterAll },
              { id: 'active', label: c.filterActive },
              { id: 'credit_hold', label: c.filterHold },
              { id: 'seasonal_pause', label: c.filterPaused },
            ] as Array<{ id: AccountFilter; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setAccountFilter(tab.id)}
              className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                accountFilter === tab.id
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
            placeholder={c.searchPlaceholder}
            className="w-full rounded-lg border border-[#CBD5E1] bg-white py-1.5 ps-8 pe-3 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F2942] focus:outline-none"
          />
        </div>
      </div>

      {/* Master-Detail Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left Account Roster */}
        <div className="lg:col-span-5">
          <Card>
            <CardContent className="p-0">
              {filteredCustomers.length === 0 ? (
                <EmptyState title={c.emptyCustomers} />
              ) : (
                <div className="divide-y divide-[#E2E8F0]">
                  {filteredCustomers.map((cust) => {
                    const selected = activeCustomer?.id === cust.id;
                    const linked =
                      snapshot?.linkedInquiriesSummary[cust.id];
                    const utilizationPct =
                      cust.creditLimitUsd > 0
                        ? Math.round(
                            (cust.openExposureUsd / cust.creditLimitUsd) * 100
                          )
                        : 0;

                    return (
                      <button
                        key={cust.id}
                        type="button"
                        onClick={() => setSelectedCustomerId(cust.id)}
                        className={`w-full text-start p-4 transition-colors space-y-2 ${
                          selected ? 'bg-[#F8FAFC]' : 'hover:bg-[#F8FAFC]/60'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-mono font-semibold text-[#0F2942] tabular-nums">
                            {cust.customerCode}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 font-semibold ${
                              cust.status === 'credit_hold'
                                ? 'text-[#B91C1C]'
                                : cust.status === 'seasonal_pause'
                                  ? 'text-[#B45309]'
                                  : 'text-[#059669]'
                            }`}
                          >
                            {cust.status === 'credit_hold' ? (
                              <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                            ) : cust.status === 'seasonal_pause' ? (
                              <PauseCircle className="h-3.5 w-3.5 shrink-0" />
                            ) : (
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            )}
                            <span>{statusLabel(cust.status)}</span>
                          </span>
                        </div>

                        <div className="text-sm font-semibold text-[#0F172A]">
                          {cust.tradingName}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#475569]">
                          <span>
                            {cust.city}, {cust.country}
                          </span>
                          <span>·</span>
                          <span className="font-mono font-semibold text-[#0F2942]">
                            {cust.preferredIncoterm} / {cust.paymentTerm}
                          </span>
                          <span>·</span>
                          <span className="font-mono tabular-nums">
                            {formatUsd(cust.openExposureUsd)} /{' '}
                            {formatUsd(cust.creditLimitUsd)} ({utilizationPct}%)
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
                          <span>
                            {cust.productFocus.slice(0, 3).join(', ') ||
                              cust.buyerType}
                          </span>
                          {linked && linked.inquiryCount > 0 && (
                            <span className="font-mono font-semibold text-[#0D9488] tabular-nums">
                              {linked.inquiryCount} {c.linkedInquiriesCount}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Detail Inspector */}
        <div className="lg:col-span-7 space-y-4">
          {!activeCustomer ? (
            <Card>
              <CardContent className="p-8">
                <EmptyState title={c.emptyCustomers} />
              </CardContent>
            </Card>
          ) : (
            <>
              <Card>
                <CardHeader>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                        <span className="font-mono font-semibold text-[#0F2942]">
                          {activeCustomer.customerCode}
                        </span>
                        <span>·</span>
                        <span>{activeCustomer.buyerType}</span>
                        {activeCustomer.isDemoData && (
                          <>
                            <span>·</span>
                            <span className="font-medium text-[#B45309]">
                              {c.demoRecordNotice}
                            </span>
                          </>
                        )}
                        {activeCustomer.dueDiligenceVerified && (
                          <>
                            <span>·</span>
                            <span className="font-medium text-[#059669]">
                              {c.verifiedDiligence}
                            </span>
                          </>
                        )}
                      </div>
                      <CardTitle>{activeCustomer.legalName}</CardTitle>
                      <CardDescription>
                        {activeCustomer.city}, {activeCustomer.country} ·{' '}
                        {c.managerLabel}: {activeCustomer.accountManager}
                        {activeCustomer.sourceLeadCode && (
                          <> · {locale === 'ar' ? 'المصدر' : 'Source'}: {activeCustomer.sourceLeadCode}</>
                        )}
                      </CardDescription>
                    </div>

                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={handleGenerateBrief}
                      disabled={busyAction === 'ai-brief'}
                      className="whitespace-nowrap shrink-0"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-[#0D9488]" />
                      <span>
                        {busyAction === 'ai-brief'
                          ? c.generatingBriefBtn
                          : c.aiBriefBtn}
                      </span>
                    </Button>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  {/* Live Linked Inquiries Strip */}
                  {activeLinked && (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-y border-[#E2E8F0] py-3 text-xs">
                      <div className="flex flex-wrap items-center gap-4">
                        <div>
                          <span className="text-[#64748B]">
                            {c.linkedInquiriesCount}:{' '}
                          </span>
                          <strong className="font-mono tabular-nums text-[#0F172A]">
                            {activeLinked.inquiryCount}
                          </strong>
                        </div>
                        <div>
                          <span className="text-[#64748B]">
                            {c.linkedApprovedCount}:{' '}
                          </span>
                          <strong className="font-mono tabular-nums text-[#059669]">
                            {activeLinked.approvedQuotationCount}
                          </strong>
                        </div>
                        <div>
                          <span className="text-[#64748B]">
                            {c.linkedApprovedValue}:{' '}
                          </span>
                          <strong className="font-mono tabular-nums text-[#0F2942]">
                            {formatUsd(activeLinked.totalApprovedUsd)}
                          </strong>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            onNavigateModule('sales_export_orders')
                          }
                          className="inline-flex items-center gap-1 font-semibold text-[#0D9488] hover:underline whitespace-nowrap shrink-0"
                        >
                          <span>{c.openOrdersBtn}</span>
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onNavigateModule('lg_due_diligence')}
                          className="inline-flex items-center gap-1 font-semibold text-[#0F2942] hover:underline whitespace-nowrap shrink-0"
                        >
                          <span>{c.openDiligenceBtn}</span>
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* AI Advisory Brief Box if generated */}
                  {activeBrief && (
                    <div className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-4 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 font-semibold text-[#0F2942]">
                          <Bot className="h-4 w-4 text-[#0D9488]" />
                          <span>{c.aiBriefTitle}</span>
                        </div>
                        <span className="font-mono text-[11px] text-[#64748B]">
                          {activeBrief.providerLabel}
                        </span>
                      </div>
                      <p className="text-[#0F172A] leading-relaxed">
                        {activeBrief.summary}
                      </p>
                      <p className="text-[#475569]">
                        <strong className="text-[#0F2942]">
                          {c.paymentGuidanceLabel}:{' '}
                        </strong>
                        {activeBrief.paymentGuidance}
                      </p>
                      {activeBrief.nextActions.length > 0 && (
                        <div>
                          <div className="font-semibold text-[#0F2942] mb-1">
                            {c.nextActionsLabel}
                          </div>
                          <ul className="list-disc ps-4 space-y-0.5 text-[#334155]">
                            {activeBrief.nextActions.map((act, i) => (
                              <li key={i}>{act}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Account Detail Sub-Tabs */}
                  <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F1F5F9] p-1">
                    {(
                      [
                        { id: 'overview', label: c.tabOverview },
                        {
                          id: 'contacts',
                          label: `${c.tabContacts} (${activeCustomer.contacts.length})`,
                        },
                        {
                          id: 'ports',
                          label: `${c.tabPorts} (${activeCustomer.destinationPorts.length})`,
                        },
                        {
                          id: 'activity',
                          label: `${c.tabActivity} (${customerActivities.length})`,
                        },
                      ] as Array<{ id: DetailTab; label: string }>
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setDetailTab(tab.id)}
                        className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-semibold ${
                          detailTab === tab.id
                            ? 'bg-white text-[#0F2942] shadow-xs'
                            : 'text-[#475569] hover:text-[#0F172A]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {/* TAB: COMMERCIAL TERMS & CREDIT GOVERNANCE */}
                  {detailTab === 'overview' && (
                    <div className="space-y-5">
                      <form
                        onSubmit={handleSaveTerms}
                        className="grid grid-cols-1 gap-3 sm:grid-cols-2"
                      >
                        <div className="sm:col-span-2 text-xs font-semibold text-[#0F2942]">
                          {c.editTermsTitle}
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-medium text-[#334155]">
                            {locale === 'ar' ? 'الحالة' : 'Status'}
                          </label>
                          <select
                            value={editStatus}
                            onChange={(e) =>
                              setEditStatus(
                                e.target.value as CustomerAccountStatus
                              )
                            }
                            className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                          >
                            <option value="active">{c.statusActive}</option>
                            <option value="credit_hold">
                              {c.statusCreditHold}
                            </option>
                            <option value="seasonal_pause">
                              {c.statusSeasonalPause}
                            </option>
                            <option value="archived">{c.statusArchived}</option>
                          </select>
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-medium text-[#334155]">
                            {c.paymentTermLabel}
                          </label>
                          <select
                            value={editPaymentTerm}
                            onChange={(e) =>
                              setEditPaymentTerm(
                                e.target.value as PaymentTermCode
                              )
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

                        <div>
                          <label className="mb-1 block text-xs font-medium text-[#334155]">
                            {c.incotermLabel}
                          </label>
                          <select
                            value={editIncoterm}
                            onChange={(e) =>
                              setEditIncoterm(e.target.value as IncotermCode)
                            }
                            className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                          >
                            {INCOTERMS.map((inc) => (
                              <option key={inc} value={inc}>
                                {inc}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="mb-1 block text-xs font-medium text-[#334155]">
                              {c.currencyLabel}
                            </label>
                            <select
                              value={editCurrency}
                              onChange={(e) =>
                                setEditCurrency(
                                  e.target
                                    .value as CrmCustomerAccount['preferredCurrency']
                                )
                              }
                              className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                            >
                              {CURRENCIES.map((cur) => (
                                <option key={cur} value={cur}>
                                  {cur}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-medium text-[#334155]">
                              {c.creditLimitLabel}
                            </label>
                            <input
                              type="number"
                              min={0}
                              value={editCreditLimit}
                              onChange={(e) =>
                                setEditCreditLimit(e.target.value)
                              }
                              className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono tabular-nums text-[#0F172A]"
                            />
                          </div>
                        </div>

                        <div className="sm:col-span-2">
                          <label className="mb-1 block text-xs font-medium text-[#334155]">
                            {c.notesLabel}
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
                            {locale === 'ar' ? 'الشهادات المطلوبة:' : 'Required Certs:'}{' '}
                            <strong className="text-[#0F172A]">
                              {activeCustomer.requiredCertifications.join(', ')}
                            </strong>
                          </span>
                          <Button
                            type="submit"
                            size="sm"
                            disabled={busyAction === 'save-terms'}
                          >
                            {c.saveTermsBtn}
                          </Button>
                        </div>
                      </form>

                      {/* Credit Limit Workflow Escalation Bridge */}
                      <form
                        onSubmit={handleStageCreditReview}
                        className="border-t border-[#E2E8F0] pt-4 grid grid-cols-1 gap-3 sm:grid-cols-2"
                      >
                        <div className="sm:col-span-2 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs font-semibold text-[#0F2942]">
                            <CreditCard className="h-4 w-4 text-[#0D9488]" />
                            <span>{c.stageCreditTitle}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => onNavigateModule('tasks_approvals')}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D9488] hover:underline whitespace-nowrap shrink-0"
                          >
                            <span>{c.openTasksBtn}</span>
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-medium text-[#334155]">
                            {c.proposedCreditLabel}
                          </label>
                          <input
                            type="number"
                            min={0}
                            required
                            value={proposedCreditUsd}
                            onChange={(e) =>
                              setProposedCreditUsd(e.target.value)
                            }
                            className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono tabular-nums text-[#0F172A]"
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-medium text-[#334155]">
                            {c.justificationLabel}
                          </label>
                          <input
                            type="text"
                            required
                            value={creditJustification}
                            onChange={(e) =>
                              setCreditJustification(e.target.value)
                            }
                            placeholder="Seasonal citrus program volume expansion..."
                            className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                          />
                        </div>

                        <div className="sm:col-span-2 flex justify-end">
                          <Button
                            type="submit"
                            variant="outline"
                            size="sm"
                            disabled={busyAction === 'stage-credit'}
                          >
                            {c.stageCreditBtn}
                          </Button>
                        </div>
                      </form>
                    </div>
                  )}

                  {/* TAB: BUYER CONTACTS */}
                  {detailTab === 'contacts' && (
                    <div className="space-y-4">
                      <div className="divide-y divide-[#E2E8F0] border-y border-[#E2E8F0]">
                        {activeCustomer.contacts.length === 0 ? (
                          <div className="py-4 text-xs text-[#64748B]">
                            {locale === 'ar' ? 'لا توجد جهات اتصال مسجلة بعد.' : 'No contacts recorded yet.'}
                          </div>
                        ) : (
                          activeCustomer.contacts.map((cnt) => (
                            <div
                              key={cnt.id}
                              className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                            >
                              <div>
                                <div className="font-semibold text-[#0F172A]">
                                  {cnt.fullName}{' '}
                                  {cnt.isPrimary && (
                                    <span className="font-mono text-[11px] text-[#0D9488]">
                                      · {locale === 'ar' ? 'رئيسي' : 'Primary'}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[#475569]">
                                  {cnt.roleTitle} · {cnt.receivingRole}
                                </div>
                              </div>
                              <div className="text-end font-mono text-[11px] text-[#475569]">
                                <div>{cnt.email || '—'}</div>
                                <div>{cnt.phone || '—'}</div>
                              </div>
                            </div>
                          ))
                        )}
                      </div>

                      <form
                        onSubmit={handleAddContact}
                        className="grid grid-cols-1 gap-3 sm:grid-cols-2"
                      >
                        <div className="sm:col-span-2 flex items-center gap-2 text-xs font-semibold text-[#0F2942]">
                          <UserPlus className="h-4 w-4 text-[#0D9488]" />
                          <span>{c.addContactTitle}</span>
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-medium text-[#334155]">
                            {c.contactNameLabel}
                          </label>
                          <input
                            type="text"
                            required
                            value={contactFullName}
                            onChange={(e) => setContactFullName(e.target.value)}
                            className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-medium text-[#334155]">
                            {c.contactRoleTitleLabel}
                          </label>
                          <input
                            type="text"
                            value={contactRoleTitle}
                            onChange={(e) =>
                              setContactRoleTitle(e.target.value)
                            }
                            className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-medium text-[#334155]">
                            {c.contactEmailLabel}
                          </label>
                          <input
                            type="email"
                            value={contactEmail}
                            onChange={(e) => setContactEmail(e.target.value)}
                            className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="mb-1 block text-xs font-medium text-[#334155]">
                              {c.contactPhoneLabel}
                            </label>
                            <input
                              type="text"
                              value={contactPhone}
                              onChange={(e) => setContactPhone(e.target.value)}
                              className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-medium text-[#334155]">
                              {c.contactScopeLabel}
                            </label>
                            <select
                              value={contactScope}
                              onChange={(e) =>
                                setContactScope(
                                  e.target
                                    .value as CrmCustomerContact['receivingRole']
                                )
                              }
                              className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                            >
                              <option value="commercial">commercial</option>
                              <option value="logistics">logistics</option>
                              <option value="finance">finance</option>
                              <option value="qc">qc</option>
                            </select>
                          </div>
                        </div>
                        <div className="sm:col-span-2 flex items-center justify-between gap-2">
                          <label className="inline-flex items-center gap-2 text-xs text-[#334155]">
                            <input
                              type="checkbox"
                              checked={contactPrimary}
                              onChange={(e) =>
                                setContactPrimary(e.target.checked)
                              }
                            />
                            <span>{c.makePrimaryLabel}</span>
                          </label>
                          <Button
                            type="submit"
                            size="sm"
                            disabled={busyAction === 'add-contact'}
                          >
                            {c.addContactBtn}
                          </Button>
                        </div>
                      </form>
                    </div>
                  )}

                  {/* TAB: DESTINATION PORTS */}
                  {detailTab === 'ports' && (
                    <div className="space-y-4">
                      <div className="divide-y divide-[#E2E8F0] border-y border-[#E2E8F0]">
                        {activeCustomer.destinationPorts.length === 0 ? (
                          <div className="py-4 text-xs text-[#64748B]">
                            {locale === 'ar' ? 'لم تُضف موانئ وصول بعد.' : 'No destination ports added yet.'}
                          </div>
                        ) : (
                          activeCustomer.destinationPorts.map((prt) => (
                            <div
                              key={prt.id}
                              className="py-3 space-y-1 text-xs"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2 font-semibold text-[#0F172A]">
                                  <Anchor className="h-3.5 w-3.5 text-[#0F2942]" />
                                  <span>{prt.portName}</span>
                                </div>
                                <span className="font-mono font-semibold text-[#0D9488]">
                                  {prt.unLocode} · {prt.preferredTransport}
                                </span>
                              </div>
                              {prt.customsBrokerNote && (
                                <p className="text-[#475569]">
                                  {prt.customsBrokerNote}
                                </p>
                              )}
                            </div>
                          ))
                        )}
                      </div>

                      <form
                        onSubmit={handleAddPort}
                        className="grid grid-cols-1 gap-3 sm:grid-cols-3"
                      >
                        <div className="sm:col-span-3 flex items-center gap-2 text-xs font-semibold text-[#0F2942]">
                          <Globe className="h-4 w-4 text-[#0D9488]" />
                          <span>{c.addPortTitle}</span>
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-medium text-[#334155]">
                            {c.portNameLabel}
                          </label>
                          <input
                            type="text"
                            required
                            value={portName}
                            onChange={(e) => setPortName(e.target.value)}
                            className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-medium text-[#334155]">
                            {c.unLocodeLabel}
                          </label>
                          <input
                            type="text"
                            value={portLocode}
                            onChange={(e) => setPortLocode(e.target.value)}
                            placeholder="NLRTM"
                            className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-mono text-[#0F172A]"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-medium text-[#334155]">
                            {c.transportLabel}
                          </label>
                          <select
                            value={portTransport}
                            onChange={(e) =>
                              setPortTransport(
                                e.target
                                  .value as CrmDestinationPort['preferredTransport']
                              )
                            }
                            className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                          >
                            <option value="sea_reefer">
                              {c.transportSea}
                            </option>
                            <option value="air_cargo">{c.transportAir}</option>
                            <option value="land_truck">
                              {c.transportLand}
                            </option>
                          </select>
                        </div>
                        <div className="sm:col-span-2">
                          <label className="mb-1 block text-xs font-medium text-[#334155]">
                            {c.brokerNoteLabel}
                          </label>
                          <input
                            type="text"
                            value={portBrokerNote}
                            onChange={(e) => setPortBrokerNote(e.target.value)}
                            className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A]"
                          />
                        </div>
                        <div className="flex items-end justify-end">
                          <Button
                            type="submit"
                            size="sm"
                            disabled={busyAction === 'add-port'}
                          >
                            {c.addPortBtn}
                          </Button>
                        </div>
                      </form>
                    </div>
                  )}

                  {/* TAB: ACCOUNT ACTIVITY LEDGER */}
                  {detailTab === 'activity' && (
                    <div className="divide-y divide-[#E2E8F0] border-y border-[#E2E8F0]">
                      {customerActivities.length === 0 ? (
                        <div className="py-4 text-xs text-[#64748B]">
                          {locale === 'ar' ? 'لا توجد قيود نشاط مسجلة لهذا الحساب.' : 'No account ledger entries recorded yet.'}
                        </div>
                      ) : (
                        customerActivities.map((act) => (
                          <div key={act.id} className="py-3 space-y-1 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[#64748B]">
                              <span className="font-semibold text-[#0F2942]">
                                {act.actor} · {act.eventType}
                              </span>
                              <span className="font-mono tabular-nums text-[11px]">
                                {act.timestampIso.slice(0, 16).replace('T', ' ')}
                              </span>
                            </div>
                            <p className="text-[#0F172A]">{act.summary}</p>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
