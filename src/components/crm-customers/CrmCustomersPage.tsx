import { useEffect, useMemo, useState } from 'react';
import {
  Anchor,
  ArrowUpRight,
  Bot,
  CreditCard,
  Globe,
  Plus,
  RefreshCw,
  Search,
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
import { FormField } from '../ui/form-field';
import { Input } from '../ui/input';
import { Select } from '../ui/select';
import { EmptyState } from '../ui/states';
import { StatusBadge } from '../ui/status-badge';
import { TabsBar } from '../ui/tabs';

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

  const statusSemantic = (status: CustomerAccountStatus) => {
    if (status === 'credit_hold') return 'critical' as const;
    if (status === 'seasonal_pause') return 'review' as const;
    if (status === 'archived') return 'unknown' as const;
    return 'verified' as const;
  };

  const textareaClass =
    'w-full rounded-[var(--radius-base)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-[14px] leading-5 text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]';

  if (loading && !snapshot) {
    return (
      <div className="rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-12 text-center type-caption">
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
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="type-page-title">{c.title}</h1>
          <p className="mt-1 type-caption">{c.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onNavigateModule('lg_qualification')}
          >
            <Users className="h-3.5 w-3.5" />
            <span>{c.leadHubBtn}</span>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={loadSnapshot}
            disabled={loading || busyAction !== null}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{c.refreshBtn}</span>
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => setShowCreateForm((v) => !v)}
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
          className="flex items-center justify-between gap-3 rounded-[var(--radius-base)] border border-[var(--status-critical-border)] bg-[var(--status-critical-bg)] px-4 py-3 type-caption font-medium text-[var(--status-critical-fg)]"
        >
          <span>{errorMsg}</span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setErrorMsg(null)}
            className="text-[var(--status-critical-fg)]"
          >
            {locale === 'ar' ? 'إغلاق' : 'Dismiss'}
          </Button>
        </div>
      )}
      {statusNotice && !errorMsg && (
        <div className="flex items-center justify-between gap-3 rounded-[var(--radius-base)] border border-[var(--status-verified-border)] bg-[var(--status-verified-bg)] px-4 py-2.5 type-caption font-medium text-[var(--status-verified-fg)]">
          <span>{statusNotice}</span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setStatusNotice(null)}
            className="text-[var(--status-verified-fg)]"
          >
            {locale === 'ar' ? 'إغلاق' : 'Dismiss'}
          </Button>
        </div>
      )}

      {/* KPI Strip */}
      {snapshot && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {[
            {
              label: c.kpiTotal,
              value: String(snapshot.summary.totalCustomers),
              tone: 'text-[var(--text-primary)]',
            },
            {
              label: c.kpiActive,
              value: String(snapshot.summary.activeCount),
              tone: 'text-[var(--status-verified-fg)]',
            },
            {
              label: c.kpiOnHold,
              value: String(snapshot.summary.onHoldCount),
              tone:
                snapshot.summary.onHoldCount > 0
                  ? 'text-[var(--status-critical-fg)]'
                  : 'text-[var(--text-primary)]',
            },
            {
              label: c.kpiExposure,
              value: formatUsd(snapshot.summary.totalCreditExposureUsd),
              tone: 'text-[var(--text-primary)]',
            },
            {
              label: c.kpiCapacity,
              value: formatUsd(snapshot.summary.totalCreditCapacityUsd),
              tone: 'text-[var(--primary)]',
            },
          ].map((k) => (
            <Card key={k.label}>
              <CardContent className="px-4 py-3.5">
                <div className="type-caption">{k.label}</div>
                <div
                  className={`mt-1 text-2xl font-semibold tabular-nums tracking-tight ${k.tone}`}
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
            <CardTitle>{c.createTitle}</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleCreateCustomer}
              className="grid grid-cols-1 gap-3 md:grid-cols-3"
            >
              <FormField
                id="crm-legal-name"
                label={c.legalNameLabel}
                required
                className="md:col-span-2"
              >
                <Input
                  type="text"
                  required
                  value={newLegalName}
                  onChange={(e) => setNewLegalName(e.target.value)}
                  placeholder={c.legalNamePlaceholder}
                />
              </FormField>
              <FormField id="crm-trading-name" label={c.tradingNameLabel}>
                <Input
                  type="text"
                  value={newTradingName}
                  onChange={(e) => setNewTradingName(e.target.value)}
                />
              </FormField>
              <FormField id="crm-country" label={c.countryLabel} required>
                <Input
                  type="text"
                  required
                  value={newCountry}
                  onChange={(e) => setNewCountry(e.target.value)}
                />
              </FormField>
              <FormField id="crm-city" label={c.cityLabel}>
                <Input
                  type="text"
                  value={newCity}
                  onChange={(e) => setNewCity(e.target.value)}
                />
              </FormField>
              <FormField id="crm-buyer-type" label={c.buyerTypeLabel}>
                <Input
                  type="text"
                  value={newBuyerType}
                  onChange={(e) => setNewBuyerType(e.target.value)}
                />
              </FormField>
              <FormField id="crm-payment-term" label={c.paymentTermLabel}>
                <Select
                  value={newPaymentTerm}
                  onChange={(e) =>
                    setNewPaymentTerm(e.target.value as PaymentTermCode)
                  }
                >
                  {PAYMENT_TERMS.map((pt) => (
                    <option key={pt} value={pt}>
                      {pt}
                    </option>
                  ))}
                </Select>
              </FormField>
              <div className="grid grid-cols-2 gap-2">
                <FormField id="crm-incoterm" label={c.incotermLabel}>
                  <Select
                    value={newIncoterm}
                    onChange={(e) =>
                      setNewIncoterm(e.target.value as IncotermCode)
                    }
                  >
                    {INCOTERMS.map((inc) => (
                      <option key={inc} value={inc}>
                        {inc}
                      </option>
                    ))}
                  </Select>
                </FormField>
                <FormField id="crm-currency" label={c.currencyLabel}>
                  <Select
                    value={newCurrency}
                    onChange={(e) =>
                      setNewCurrency(
                        e.target.value as CrmCustomerAccount['preferredCurrency']
                      )
                    }
                  >
                    {CURRENCIES.map((cur) => (
                      <option key={cur} value={cur}>
                        {cur}
                      </option>
                    ))}
                  </Select>
                </FormField>
              </div>
              <FormField id="crm-credit-limit" label={c.creditLimitLabel}>
                <Input
                  type="number"
                  min={0}
                  value={newCreditLimit}
                  onChange={(e) => setNewCreditLimit(e.target.value)}
                />
              </FormField>
              <FormField id="crm-contact-name" label={c.contactNameLabel}>
                <Input
                  type="text"
                  value={newContactName}
                  onChange={(e) => setNewContactName(e.target.value)}
                />
              </FormField>
              <FormField id="crm-contact-email" label={c.contactEmailLabel}>
                <Input
                  type="email"
                  value={newContactEmail}
                  onChange={(e) => setNewContactEmail(e.target.value)}
                />
              </FormField>
              <FormField id="crm-manager" label={c.managerLabel}>
                <Input
                  type="text"
                  value={newManager}
                  onChange={(e) => setNewManager(e.target.value)}
                />
              </FormField>
              <FormField id="crm-port-name" label={c.portNameLabel}>
                <Input
                  type="text"
                  value={newPortName}
                  onChange={(e) => setNewPortName(e.target.value)}
                  placeholder="Port of Hamburg"
                />
              </FormField>
              <FormField id="crm-unlocode" label={c.unLocodeLabel}>
                <Input
                  type="text"
                  value={newUnLocode}
                  onChange={(e) => setNewUnLocode(e.target.value)}
                  placeholder="DEHAM"
                />
              </FormField>
              <FormField id="crm-products" label={c.productsLabel}>
                <Input
                  type="text"
                  value={newProducts}
                  onChange={(e) => setNewProducts(e.target.value)}
                />
              </FormField>
              <FormField
                id="crm-notes"
                label={c.notesLabel}
                className="md:col-span-3"
              >
                <Input
                  type="text"
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                />
              </FormField>
              <div className="md:col-span-3 flex justify-end gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowCreateForm(false)}
                >
                  {c.cancelBtn}
                </Button>
                <Button
                  type="submit"
                  variant="primary"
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
        <div className="inline-flex flex-wrap items-center gap-1 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-1">
          {(
            [
              { id: 'all', label: c.filterAll },
              { id: 'active', label: c.filterActive },
              { id: 'credit_hold', label: c.filterHold },
              { id: 'seasonal_pause', label: c.filterPaused },
            ] as Array<{ id: AccountFilter; label: string }>
          ).map((tab) => (
            <Button
              key={tab.id}
              type="button"
              size="sm"
              variant={accountFilter === tab.id ? 'primary' : 'ghost'}
              onClick={() => setAccountFilter(tab.id)}
            >
              {tab.label}
            </Button>
          ))}
        </div>

        <div className="relative w-full md:w-80">
          <Search className="pointer-events-none absolute top-1/2 start-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
          <Input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={c.searchPlaceholder}
            className="ps-8"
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
                <div className="divide-y divide-[var(--border-subtle)]">
                  {filteredCustomers.map((cust) => {
                    const selected = activeCustomer?.id === cust.id;
                    const linked = snapshot?.linkedInquiriesSummary[cust.id];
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
                        className={`w-full text-start p-4 transition-colors space-y-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
                          selected
                            ? 'bg-[var(--primary-tint)]'
                            : 'hover:bg-[var(--bg-surface-muted)]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 type-caption">
                          <span className="font-mono font-semibold text-[var(--primary)] tabular-nums">
                            {cust.customerCode}
                          </span>
                          <StatusBadge
                            status={statusSemantic(cust.status)}
                            label={statusLabel(cust.status)}
                          />
                        </div>

                        <div className="type-section-title">{cust.tradingName}</div>

                        <div className="flex flex-wrap items-center gap-2 type-caption text-[var(--text-secondary)]">
                          <span>
                            {cust.city}, {cust.country}
                          </span>
                          <span>·</span>
                          <span className="font-mono font-semibold text-[var(--text-primary)]">
                            {cust.preferredIncoterm} / {cust.paymentTerm}
                          </span>
                          <span>·</span>
                          <span className="font-mono tabular-nums">
                            {formatUsd(cust.openExposureUsd)} /{' '}
                            {formatUsd(cust.creditLimitUsd)} ({utilizationPct}%)
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 type-caption">
                          <span>
                            {cust.productFocus.slice(0, 3).join(', ') ||
                              cust.buyerType}
                          </span>
                          {linked && linked.inquiryCount > 0 && (
                            <span className="font-mono font-semibold text-[var(--primary)] tabular-nums">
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
            <Card>
              <CardHeader>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 type-caption">
                      <span className="font-mono font-semibold text-[var(--primary)]">
                        {activeCustomer.customerCode}
                      </span>
                      <span>·</span>
                      <span>{activeCustomer.buyerType}</span>
                      {activeCustomer.isDemoData && (
                        <StatusBadge
                          status="review"
                          label={c.demoRecordNotice}
                        />
                      )}
                      {activeCustomer.dueDiligenceVerified && (
                        <StatusBadge
                          status="verified"
                          label={c.verifiedDiligence}
                        />
                      )}
                    </div>
                    <CardTitle>{activeCustomer.legalName}</CardTitle>
                    <CardDescription>
                      {activeCustomer.city}, {activeCustomer.country} ·{' '}
                      {c.managerLabel}: {activeCustomer.accountManager}
                      {activeCustomer.sourceLeadCode && (
                        <>
                          {' '}
                          · {locale === 'ar' ? 'المصدر' : 'Source'}:{' '}
                          {activeCustomer.sourceLeadCode}
                        </>
                      )}
                    </CardDescription>
                  </div>

                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handleGenerateBrief}
                    disabled={busyAction === 'ai-brief'}
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[var(--primary)]" />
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
                  <div className="flex flex-wrap items-center justify-between gap-3 border-y border-[var(--border-subtle)] py-3 type-caption">
                    <div className="flex flex-wrap items-center gap-4">
                      <div>
                        <span>{c.linkedInquiriesCount}: </span>
                        <strong className="font-mono tabular-nums text-[var(--text-primary)]">
                          {activeLinked.inquiryCount}
                        </strong>
                      </div>
                      <div>
                        <span>{c.linkedApprovedCount}: </span>
                        <strong className="font-mono tabular-nums text-[var(--status-verified-fg)]">
                          {activeLinked.approvedQuotationCount}
                        </strong>
                      </div>
                      <div>
                        <span>{c.linkedApprovedValue}: </span>
                        <strong className="font-mono tabular-nums text-[var(--text-primary)]">
                          {formatUsd(activeLinked.totalApprovedUsd)}
                        </strong>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => onNavigateModule('sales_export_orders')}
                      >
                        <span>{c.openOrdersBtn}</span>
                        <ArrowUpRight className="h-3.5 w-3.5 rtl:-scale-x-100" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => onNavigateModule('lg_due_diligence')}
                      >
                        <span>{c.openDiligenceBtn}</span>
                        <ArrowUpRight className="h-3.5 w-3.5 rtl:-scale-x-100" />
                      </Button>
                    </div>
                  </div>
                )}

                {/* Quiet AI Advisory Brief Card */}
                {activeBrief && (
                  <div className="rounded-[var(--radius-base)] border border-[var(--primary-tint-border)] bg-[var(--primary-tint)] p-4 space-y-2 type-caption">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                        <Bot className="h-4 w-4 text-[var(--primary)]" />
                        <span>{c.aiBriefTitle}</span>
                        <StatusBadge
                          status="suggestion"
                          label={locale === 'ar' ? 'اقتراح' : 'Suggestion'}
                        />
                      </div>
                      <span className="font-mono">{activeBrief.providerLabel}</span>
                    </div>
                    <p className="text-[var(--text-primary)] leading-relaxed">
                      {activeBrief.summary}
                    </p>
                    <p className="text-[var(--text-secondary)]">
                      <strong className="text-[var(--text-primary)]">
                        {c.paymentGuidanceLabel}:{' '}
                      </strong>
                      {activeBrief.paymentGuidance}
                    </p>
                    {activeBrief.nextActions.length > 0 && (
                      <div>
                        <div className="font-semibold text-[var(--text-primary)] mb-1">
                          {c.nextActionsLabel}
                        </div>
                        <ul className="list-disc ps-4 space-y-0.5 text-[var(--text-secondary)]">
                          {activeBrief.nextActions.map((act, i) => (
                            <li key={i}>{act}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}

                {/* Account Detail Sub-Tabs */}
                <TabsBar
                  ariaLabel={activeCustomer.legalName}
                  activeId={detailTab}
                  onChange={setDetailTab}
                  items={[
                    { id: 'overview', label: c.tabOverview },
                    {
                      id: 'contacts',
                      label: c.tabContacts,
                      count: activeCustomer.contacts.length,
                    },
                    {
                      id: 'ports',
                      label: c.tabPorts,
                      count: activeCustomer.destinationPorts.length,
                    },
                    {
                      id: 'activity',
                      label: c.tabActivity,
                      count: customerActivities.length,
                    },
                  ]}
                />

                {/* TAB: COMMERCIAL TERMS & CREDIT GOVERNANCE */}
                {detailTab === 'overview' && (
                  <div className="space-y-5">
                    <form
                      onSubmit={handleSaveTerms}
                      className="grid grid-cols-1 gap-3 sm:grid-cols-2"
                    >
                      <div className="sm:col-span-2 type-caption font-semibold text-[var(--text-primary)]">
                        {c.editTermsTitle}
                      </div>

                      <FormField
                        id="crm-edit-status"
                        label={locale === 'ar' ? 'الحالة' : 'Status'}
                      >
                        <Select
                          value={editStatus}
                          onChange={(e) =>
                            setEditStatus(
                              e.target.value as CustomerAccountStatus
                            )
                          }
                        >
                          <option value="active">{c.statusActive}</option>
                          <option value="credit_hold">{c.statusCreditHold}</option>
                          <option value="seasonal_pause">
                            {c.statusSeasonalPause}
                          </option>
                          <option value="archived">{c.statusArchived}</option>
                        </Select>
                      </FormField>

                      <FormField
                        id="crm-edit-payment-term"
                        label={c.paymentTermLabel}
                      >
                        <Select
                          value={editPaymentTerm}
                          onChange={(e) =>
                            setEditPaymentTerm(
                              e.target.value as PaymentTermCode
                            )
                          }
                        >
                          {PAYMENT_TERMS.map((pt) => (
                            <option key={pt} value={pt}>
                              {pt}
                            </option>
                          ))}
                        </Select>
                      </FormField>

                      <FormField
                        id="crm-edit-incoterm"
                        label={c.incotermLabel}
                      >
                        <Select
                          value={editIncoterm}
                          onChange={(e) =>
                            setEditIncoterm(e.target.value as IncotermCode)
                          }
                        >
                          {INCOTERMS.map((inc) => (
                            <option key={inc} value={inc}>
                              {inc}
                            </option>
                          ))}
                        </Select>
                      </FormField>

                      <div className="grid grid-cols-2 gap-2">
                        <FormField
                          id="crm-edit-currency"
                          label={c.currencyLabel}
                        >
                          <Select
                            value={editCurrency}
                            onChange={(e) =>
                              setEditCurrency(
                                e.target
                                  .value as CrmCustomerAccount['preferredCurrency']
                              )
                            }
                          >
                            {CURRENCIES.map((cur) => (
                              <option key={cur} value={cur}>
                                {cur}
                              </option>
                            ))}
                          </Select>
                        </FormField>
                        <FormField
                          id="crm-edit-credit-limit"
                          label={c.creditLimitLabel}
                        >
                          <Input
                            type="number"
                            min={0}
                            value={editCreditLimit}
                            onChange={(e) => setEditCreditLimit(e.target.value)}
                            className="font-mono tabular-nums"
                          />
                        </FormField>
                      </div>

                      <FormField
                        id="crm-edit-notes"
                        label={c.notesLabel}
                        className="sm:col-span-2"
                      >
                        <textarea
                          rows={2}
                          value={editNotes}
                          onChange={(e) => setEditNotes(e.target.value)}
                          className={textareaClass}
                        />
                      </FormField>

                      <div className="sm:col-span-2 flex justify-between items-center type-caption">
                        <span>
                          {locale === 'ar'
                            ? 'الشهادات المطلوبة:'
                            : 'Required Certs:'}{' '}
                          <strong className="text-[var(--text-primary)]">
                            {activeCustomer.requiredCertifications.join(', ')}
                          </strong>
                        </span>
                        <Button
                          type="submit"
                          variant="primary"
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
                      className="border-t border-[var(--border-subtle)] pt-4 grid grid-cols-1 gap-3 sm:grid-cols-2"
                    >
                      <div className="sm:col-span-2 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 type-caption font-semibold text-[var(--text-primary)]">
                          <CreditCard className="h-4 w-4 text-[var(--primary)]" />
                          <span>{c.stageCreditTitle}</span>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => onNavigateModule('tasks_approvals')}
                        >
                          <span>{c.openTasksBtn}</span>
                          <ArrowUpRight className="h-3.5 w-3.5 rtl:-scale-x-100" />
                        </Button>
                      </div>

                      <FormField
                        id="crm-proposed-credit"
                        label={c.proposedCreditLabel}
                        required
                      >
                        <Input
                          type="number"
                          min={0}
                          required
                          value={proposedCreditUsd}
                          onChange={(e) => setProposedCreditUsd(e.target.value)}
                          className="font-mono tabular-nums"
                        />
                      </FormField>

                      <FormField
                        id="crm-credit-justification"
                        label={c.justificationLabel}
                        required
                      >
                        <Input
                          type="text"
                          required
                          value={creditJustification}
                          onChange={(e) =>
                            setCreditJustification(e.target.value)
                          }
                          placeholder="Seasonal citrus program volume expansion..."
                        />
                      </FormField>

                      <div className="sm:col-span-2 flex justify-end">
                        <Button
                          type="submit"
                          variant="secondary"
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
                    <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
                      {activeCustomer.contacts.length === 0 ? (
                        <div className="py-4 type-caption">
                          {locale === 'ar'
                            ? 'لا توجد جهات اتصال مسجلة بعد.'
                            : 'No contacts recorded yet.'}
                        </div>
                      ) : (
                        activeCustomer.contacts.map((cnt) => (
                          <div
                            key={cnt.id}
                            className="py-3 flex flex-wrap items-center justify-between gap-2 type-caption"
                          >
                            <div>
                              <div className="flex flex-wrap items-center gap-2 font-semibold text-[var(--text-primary)]">
                                <span>{cnt.fullName}</span>
                                {cnt.isPrimary && (
                                  <StatusBadge
                                    status="verified"
                                    label={locale === 'ar' ? 'رئيسي' : 'Primary'}
                                    showIcon={false}
                                  />
                                )}
                              </div>
                              <div className="text-[var(--text-secondary)]">
                                {cnt.roleTitle} · {cnt.receivingRole}
                              </div>
                            </div>
                            <div className="text-end font-mono text-[var(--text-secondary)]">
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
                      <div className="sm:col-span-2 flex items-center gap-2 type-caption font-semibold text-[var(--text-primary)]">
                        <UserPlus className="h-4 w-4 text-[var(--primary)]" />
                        <span>{c.addContactTitle}</span>
                      </div>
                      <FormField
                        id="crm-contact-fullname"
                        label={c.contactNameLabel}
                        required
                      >
                        <Input
                          type="text"
                          required
                          value={contactFullName}
                          onChange={(e) => setContactFullName(e.target.value)}
                        />
                      </FormField>
                      <FormField
                        id="crm-contact-role-title"
                        label={c.contactRoleTitleLabel}
                      >
                        <Input
                          type="text"
                          value={contactRoleTitle}
                          onChange={(e) => setContactRoleTitle(e.target.value)}
                        />
                      </FormField>
                      <FormField
                        id="crm-contact-email-input"
                        label={c.contactEmailLabel}
                      >
                        <Input
                          type="email"
                          value={contactEmail}
                          onChange={(e) => setContactEmail(e.target.value)}
                        />
                      </FormField>
                      <div className="grid grid-cols-2 gap-2">
                        <FormField
                          id="crm-contact-phone-input"
                          label={c.contactPhoneLabel}
                        >
                          <Input
                            type="text"
                            value={contactPhone}
                            onChange={(e) => setContactPhone(e.target.value)}
                          />
                        </FormField>
                        <FormField
                          id="crm-contact-scope-select"
                          label={c.contactScopeLabel}
                        >
                          <Select
                            value={contactScope}
                            onChange={(e) =>
                              setContactScope(
                                e.target
                                  .value as CrmCustomerContact['receivingRole']
                              )
                            }
                          >
                            <option value="commercial">commercial</option>
                            <option value="logistics">logistics</option>
                            <option value="finance">finance</option>
                            <option value="qc">qc</option>
                          </Select>
                        </FormField>
                      </div>
                      <div className="sm:col-span-2 flex items-center justify-between gap-2">
                        <label className="inline-flex items-center gap-2 type-caption text-[var(--text-secondary)]">
                          <input
                            type="checkbox"
                            checked={contactPrimary}
                            onChange={(e) =>
                              setContactPrimary(e.target.checked)
                            }
                            className="h-4 w-4 accent-[var(--primary)]"
                          />
                          <span>{c.makePrimaryLabel}</span>
                        </label>
                        <Button
                          type="submit"
                          variant="secondary"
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
                    <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
                      {activeCustomer.destinationPorts.length === 0 ? (
                        <div className="py-4 type-caption">
                          {locale === 'ar'
                            ? 'لم تُضف موانئ وصول بعد.'
                            : 'No destination ports added yet.'}
                        </div>
                      ) : (
                        activeCustomer.destinationPorts.map((prt) => (
                          <div key={prt.id} className="py-3 space-y-1 type-caption">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                                <Anchor className="h-3.5 w-3.5 text-[var(--primary)]" />
                                <span>{prt.portName}</span>
                              </div>
                              <span className="font-mono font-semibold text-[var(--primary)]">
                                {prt.unLocode} · {prt.preferredTransport}
                              </span>
                            </div>
                            {prt.customsBrokerNote && (
                              <p className="text-[var(--text-secondary)]">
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
                      <div className="sm:col-span-3 flex items-center gap-2 type-caption font-semibold text-[var(--text-primary)]">
                        <Globe className="h-4 w-4 text-[var(--primary)]" />
                        <span>{c.addPortTitle}</span>
                      </div>
                      <FormField
                        id="crm-add-port-name"
                        label={c.portNameLabel}
                        required
                      >
                        <Input
                          type="text"
                          required
                          value={portName}
                          onChange={(e) => setPortName(e.target.value)}
                        />
                      </FormField>
                      <FormField id="crm-add-port-locode" label={c.unLocodeLabel}>
                        <Input
                          type="text"
                          value={portLocode}
                          onChange={(e) => setPortLocode(e.target.value)}
                          placeholder="NLRTM"
                          className="font-mono"
                        />
                      </FormField>
                      <FormField
                        id="crm-add-port-transport"
                        label={c.transportLabel}
                      >
                        <Select
                          value={portTransport}
                          onChange={(e) =>
                            setPortTransport(
                              e.target
                                .value as CrmDestinationPort['preferredTransport']
                            )
                          }
                        >
                          <option value="sea_reefer">{c.transportSea}</option>
                          <option value="air_cargo">{c.transportAir}</option>
                          <option value="land_truck">{c.transportLand}</option>
                        </Select>
                      </FormField>
                      <FormField
                        id="crm-add-port-broker"
                        label={c.brokerNoteLabel}
                        className="sm:col-span-2"
                      >
                        <Input
                          type="text"
                          value={portBrokerNote}
                          onChange={(e) => setPortBrokerNote(e.target.value)}
                        />
                      </FormField>
                      <div className="flex items-end justify-end">
                        <Button
                          type="submit"
                          variant="secondary"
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
                  <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
                    {customerActivities.length === 0 ? (
                      <div className="py-4 type-caption">
                        {locale === 'ar'
                          ? 'لا توجد قيود نشاط مسجلة لهذا الحساب.'
                          : 'No account ledger entries recorded yet.'}
                      </div>
                    ) : (
                      customerActivities.map((act) => (
                        <div key={act.id} className="py-3 space-y-1 type-caption">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-[var(--primary)]">
                              {act.actor} · {act.eventType}
                            </span>
                            <span className="font-mono tabular-nums">
                              {act.timestampIso.slice(0, 16).replace('T', ' ')}
                            </span>
                          </div>
                          <p className="text-[var(--text-primary)]">{act.summary}</p>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
