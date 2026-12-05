import { useEffect, useState } from 'react';
import { CompanyProfileOnboardingPage } from './components/company-onboarding/CompanyProfileOnboardingPage';
import { CrmCustomersPage } from './components/crm-customers/CrmCustomersPage';
import { ExecutiveDashboard } from './components/dashboard/ExecutiveDashboard';
import { AiSkillsKnowledgePage } from './components/intelligence/AiSkillsKnowledgePage';
import { AiWorkforcePage } from './components/intelligence/AiWorkforcePage';
import { AutomationWorkflowsPage } from './components/intelligence/AutomationWorkflowsPage';
import { AppShell } from './components/layout/AppShell';
import { BuyerProfilePage } from './components/lead-intelligence/BuyerProfilePage';
import { DiscoverBuyersPage } from './components/lead-intelligence/DiscoverBuyersPage';
import { DueDiligenceReportsPage } from './components/lead-intelligence/DueDiligenceReportsPage';
import { DueDiligenceWorkspacePage } from './components/lead-intelligence/DueDiligenceWorkspacePage';
import { LeadDashboardPage } from './components/lead-intelligence/LeadDashboardPage';
import { LeadQualificationPage } from './components/lead-intelligence/LeadQualificationPage';
import { LeadSourcesPage } from './components/lead-intelligence/LeadSourcesPage';
import { LeadsDatabasePage } from './components/lead-intelligence/LeadsDatabasePage';
import { OutreachFollowUpsPage } from './components/lead-intelligence/OutreachFollowUpsPage';
import { ResearchSettingsPage } from './components/lead-intelligence/ResearchSettingsPage';
import { CompetitorOriginsPage } from './components/market-intelligence/CompetitorOriginsPage';
import { CountriesDirectoryPage } from './components/market-intelligence/CountriesDirectoryPage';
import { CountryProfilePage } from './components/market-intelligence/CountryProfilePage';
import { ImportExportStatsPage } from './components/market-intelligence/ImportExportStatsPage';
import { ImportRegulationsPage } from './components/market-intelligence/ImportRegulationsPage';
import { MarketDashboardPage } from './components/market-intelligence/MarketDashboardPage';
import { MarketOpportunitiesPage } from './components/market-intelligence/MarketOpportunitiesPage';
import { MarketPricesPage } from './components/market-intelligence/MarketPricesPage';
import { MarketReportsPage } from './components/market-intelligence/MarketReportsPage';
import { PortsTradeRoutesPage } from './components/market-intelligence/PortsTradeRoutesPage';
import { ProductDemandPage } from './components/market-intelligence/ProductDemandPage';
import {
  MarketSettingsPage,
  ResearchSourcesPage,
} from './components/market-intelligence/ResearchSourcesAndSettingsPages';
import { SeasonalMarketCalendarPage } from './components/market-intelligence/SeasonalMarketCalendarPage';
import { TariffsAgreementsPage } from './components/market-intelligence/TariffsAgreementsPage';
import { ModulePlaceholderPage } from './components/modules/ModulePlaceholderPage';
import { CertificationsPage } from './components/product-catalog/CertificationsPage';
import { MarketRequirementsPage } from './components/product-catalog/MarketRequirementsPage';
import { PackagingConfigPage } from './components/product-catalog/PackagingConfigPage';
import { ProductCategoriesPage } from './components/product-catalog/ProductCategoriesPage';
import { ProductDashboardPage } from './components/product-catalog/ProductDashboardPage';
import { ProductDetailPage } from './components/product-catalog/ProductDetailPage';
import { ProductDocumentsPage } from './components/product-catalog/ProductDocumentsPage';
import { ProductGradesPage } from './components/product-catalog/ProductGradesPage';
import { ProductMasterCatalogPage } from './components/product-catalog/ProductMasterCatalogPage';
import { ProductSettingsPage } from './components/product-catalog/ProductSettingsPage';
import { ProductSizesPage } from './components/product-catalog/ProductSizesPage';
import { ProductSpecsPage } from './components/product-catalog/ProductSpecsPage';
import { QualityStandardsPage } from './components/product-catalog/QualityStandardsPage';
import { SeasonalityCalendarPage } from './components/product-catalog/SeasonalityCalendarPage';
import { VarietiesCultivarsPage } from './components/product-catalog/VarietiesCultivarsPage';
import { SalesInquiriesPage } from './components/sales-orders/SalesInquiriesPage';
import { SystemConfigurationPage } from './components/settings/SystemConfigurationPage';
import { FarmsSuppliersPage } from './components/supply-chain/FarmsSuppliersPage';
import { ProcurementSourcingPage } from './components/supply-chain/ProcurementSourcingPage';
import { ReceivingQcPage } from './components/supply-chain/ReceivingQcPage';
import { PackingHousePage } from './components/phase05/PackingHousePage';
import { InventoryWarehousingPage } from './components/phase05/InventoryWarehousingPage';
import { ExportDocumentationPage } from './components/phase05/ExportDocumentationPage';
import { ShippingLogisticsPage } from './components/phase05/ShippingLogisticsPage';
import { ComplianceTraceabilityPage } from './components/phase06/ComplianceTraceabilityPage';
import { FinanceAccountingPage } from './components/phase06/FinanceAccountingPage';
import { CostingProfitabilityPage } from './components/phase06/CostingProfitabilityPage';
import { ReportsAnalyticsPage } from './components/phase06/ReportsAnalyticsPage';
import { UsersPermissionsPage } from './components/phase08/UsersPermissionsPage';
import { AuditLogsPage } from './components/phase08/AuditLogsPage';
import { TasksApprovalsPage } from './components/tasks-approvals/TasksApprovalsPage';
import { getModuleById, MODULE_REGISTRY } from './config/modules';
import { getTranslations } from './i18n';
import { INITIAL_NOTIFICATIONS } from './data/sampleErpData';
import {
  approveStagedEditRequest,
  BuyerInquiryCreatePayload,
  cancelStagedEditRequest,
  confirmCompanyProfileById,
  createBuyerInquiryRequest,
  deleteBuyerInquiryRequest,
  deleteCompanyProfileById,
  fetchBuyerInquiries,
  fetchCompanyProfilesSnapshot,
  readCachedCompanyProfiles,
  saveCompanyDraftProgress,
  SaveCompanyDraftPatch,
  saveQuotationDraftRequest,
  saveStagedEditRequest,
  selectCompanyProfile,
  StagedEditPatchPayload,
  startEmptyCompanyDraft,
  updateBuyerInquiryRequest,
  writeCachedCompanyProfiles,
} from './services/companyOnboardingService';
import { convertLeadToCrmCustomerRequest } from './services/crmService';
import {
  fetchExecutiveDashboard,
  listCompanies,
  listOrgUnitsForCompany,
} from './services/erpService';
import {
  addManualEvidenceToCase,
  createInitialLeadIntelligenceState,
  generateDueDiligenceReportVersion,
  LeadIntelligenceState,
  mergeDuplicateLeadPair,
  overrideOverallRiskWithJustification,
  recordReviewerDecision,
  saveQualificationAndEvaluate,
  startOrEnsureDueDiligenceCase,
  transitionCaseWorkflow,
  updateRiskCategoryAndRecalculate,
} from './services/leadIntelligenceService';
import {
  calculateOpportunityAssessment,
  createInitialMarketIntelligenceState,
  MarketIntelligenceState,
} from './services/marketIntelligenceService';
import {
  approveSpecification,
  cloneSpecificationToNewVersion,
  createInitialProductCatalogState,
  getCatalogEntriesForLeadIntelligence,
  ProductCatalogState,
} from './services/productCatalogService';
import {
  companyFetch,
  setActiveCompanyContext,
} from './services/companyContext';
import {
  DiscoveredBuyerCandidateItem,
  fetchHermesStatus,
  saveCustomLeadRequest,
  verifyHermesControlsRequest,
} from './services/hermesStatusService';
import {
  BuyerInquiryRecord,
  CompanyProfilesStoreSnapshot,
} from './types/companyOnboarding';
import {
  CurrencyCode,
  ExecutiveDashboardPayload,
  FulfillmentMode,
  Locale,
  NotificationItem,
} from './types/domain';
import {
  AssistantProposal,
  DataClassificationMode,
  HermesStatusPayload,
  ScopedRecordRef,
} from './types/hermes';
import { BuyerCompany, Lead, ResearchActivity } from './types/leadIntelligence';
import { ModuleId } from './types/navigation';
import { Product, ProductSpecification } from './types/productCatalog';

function resolveInitialModuleId(): ModuleId {
  if (typeof window !== 'undefined') {
    const pathname = window.location.pathname;
    const matched = MODULE_REGISTRY.find((m) => m.routePath === pathname);
    if (matched) {
      return matched.id;
    }
    const saved = window.localStorage.getItem('smart_ai_trader_active_module');
    if (saved && MODULE_REGISTRY.some((m) => m.id === saved)) {
      return saved as ModuleId;
    }
  }
  return 'executive_dashboard';
}

export default function App() {
  const companies = listCompanies();

  const [locale, setLocale] = useState<Locale>('en');
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('smart_ai_trader_theme');
      if (saved === 'dark' || saved === 'light') return saved;
    }
    return 'light';
  });
  const [activeModuleId, setActiveModuleId] = useState<ModuleId>(() =>
    resolveInitialModuleId()
  );
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [pendingAssistantAction, setPendingAssistantAction] = useState<{
    prompt: string;
    nonce: number;
  } | null>(null);
  const [focusedInquiryId, setFocusedInquiryId] = useState<string | null>(null);
  const [hermesStatus, setHermesStatus] = useState<HermesStatusPayload | null>(
    null
  );
  const [hermesChecking, setHermesChecking] = useState(true);
  const [hermesVerifyingControls, setHermesVerifyingControls] = useState(false);
  const [dataScope, setDataScope] =
    useState<DataClassificationMode>('test_data');
  const [moduleScopes, setModuleScopes] = useState<
    Partial<Record<ModuleId, ScopedRecordRef>>
  >({});

  const updateModuleScope = (moduleId: ModuleId, nextScope: ScopedRecordRef) => {
    setModuleScopes((prev) => {
      const existing = prev[moduleId];
      if (
        existing &&
        existing.recordType === nextScope.recordType &&
        existing.recordId === nextScope.recordId &&
        existing.taskType === nextScope.taskType &&
        existing.label === nextScope.label &&
        existing.exporterProfileId === nextScope.exporterProfileId &&
        JSON.stringify(existing.openDraftSnapshot ?? null) ===
          JSON.stringify(nextScope.openDraftSnapshot ?? null)
      ) {
        return prev;
      }
      return { ...prev, [moduleId]: nextScope };
    });
  };

  // Exporter Company Onboarding Drafts State (starts strictly empty when none exist)
  const [companyProfilesSnapshot, setCompanyProfilesSnapshot] =
    useState<CompanyProfilesStoreSnapshot>(() => readCachedCompanyProfiles());
  const [onboardingLoading, setOnboardingLoading] = useState(true);
  const [onboardingSaving, setOnboardingSaving] = useState(false);
  const [onboardingError, setOnboardingError] = useState<string | null>(null);
  const [buyerInquiries, setBuyerInquiries] = useState<BuyerInquiryRecord[]>([]);
  const [inquiriesLoading, setInquiriesLoading] = useState(true);
  const [inquiriesSaving, setInquiriesSaving] = useState(false);

  const [activeCompanyId, setActiveCompanyId] = useState<string>(
    companies[0].id
  );
  const [activeBranchId, setActiveBranchId] = useState<string | null>(null);
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [timeframe, setTimeframe] = useState<'30d' | '90d' | 'ytd'>('90d');
  const [globalSearch, setGlobalSearch] = useState('');
  const [fulfillmentFilter, setFulfillmentFilter] = useState<
    FulfillmentMode | 'all'
  >('all');

  const [notifications, setNotifications] = useState<NotificationItem[]>(
    INITIAL_NOTIFICATIONS
  );

  const [dashboardPayload, setDashboardPayload] =
    useState<ExecutiveDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Lead Generation & Buyer Due Diligence State
  const [leadState, setLeadState] = useState<LeadIntelligenceState>(() =>
    createInitialLeadIntelligenceState(companies[0].id)
  );
  const [selectedLeadId, setSelectedLeadId] = useState<string>(
    () => createInitialLeadIntelligenceState(companies[0].id).leads[0]?.id ?? ''
  );
  const [selectedCaseId, setSelectedCaseId] = useState<string>(
    () => createInitialLeadIntelligenceState(companies[0].id).cases[0]?.id ?? ''
  );
  const [discoveryPreset, setDiscoveryPreset] = useState<{
    country?: string;
    product?: string;
    opportunityTitle?: string;
  } | null>(null);

  // Product Catalog & Agricultural Product Intelligence State
  const [productState, setProductState] = useState<ProductCatalogState>(() =>
    createInitialProductCatalogState(companies[0].id)
  );
  const [selectedProductId, setSelectedProductId] = useState<string>(
    () => createInitialProductCatalogState(companies[0].id).products[0]?.id ?? ''
  );
  const [selectedSpecId, setSelectedSpecId] = useState<string>(
    () => createInitialProductCatalogState(companies[0].id).specifications[0]?.id ?? ''
  );

  // Markets, Countries & International Trade Intelligence State
  const [marketState, setMarketState] = useState<MarketIntelligenceState>(() =>
    createInitialMarketIntelligenceState()
  );
  const [selectedCountryId, setSelectedCountryId] = useState<string>('cty-nl');

  // Single Source of Truth: sync active Product Catalog items & varieties into Lead Intelligence
  const syncedLeadState: LeadIntelligenceState = {
    ...leadState,
    settings: {
      ...leadState.settings,
      productCatalog: getCatalogEntriesForLeadIntelligence(productState),
    },
  };

  const activeCompany =
    companies.find((c) => c.id === activeCompanyId) ?? companies[0];
  const branches = listOrgUnitsForCompany(activeCompany.id);

  // Synchronously propagate active company & branch context before child effects execute
  setActiveCompanyContext(activeCompany.id, activeBranchId);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
  }, [locale]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('smart_ai_trader_theme', theme);
    }
  }, [theme]);

  const triggerAssistantAction = (prompt: string) => {
    setAssistantOpen(true);
    setPendingAssistantAction({ prompt, nonce: Date.now() });
  };

  const handleApplyEditedProposal = async (
    proposal: AssistantProposal,
    editedValue: string
  ) => {
    if (proposal.recordType !== 'buyer_inquiry') {
      return;
    }
    const existing = buyerInquiries.find((i) => i.id === proposal.recordId);
    if (!existing) return;

    const patch: Partial<BuyerInquiryCreatePayload> = {};
    if (proposal.field === 'quantityValue') {
      const parsed = Number(editedValue.replace(/,/g, '').trim());
      if (!Number.isFinite(parsed) || parsed <= 0) {
        throw new Error('Quantity must be a positive number.');
      }
      patch.quantityValue = parsed;
    } else if (proposal.field === 'incoterm') {
      patch.incoterm = editedValue.trim().toUpperCase();
    } else if (proposal.field === 'destinationCountry') {
      patch.destinationCountry = editedValue.trim();
    } else if (proposal.field === 'quantityUnit') {
      patch.quantityUnit = editedValue.trim();
    } else if (proposal.field === 'notes') {
      patch.notes = editedValue.trim();
    } else if (proposal.field === 'specialRequirements') {
      patch.specialRequirements = editedValue.trim();
    } else if (proposal.field === 'quotationDraftText') {
      const res = await saveQuotationDraftRequest(existing.id, editedValue, {
        source: 'assistant_proposal',
        proposalId: proposal.id,
      });
      setBuyerInquiries((prev) =>
        prev.map((item) => (item.id === res.inquiry.id ? res.inquiry : item))
      );
      return;
    }

    if (Object.keys(patch).length > 0) {
      const res = await updateBuyerInquiryRequest(existing.id, patch);
      setBuyerInquiries(res.inquiries);
    }
  };

  const handleAcceptReplySuggestion = async (
    scope: ScopedRecordRef,
    finalText: string
  ) => {
    if (
      scope.recordType !== 'buyer_inquiry' ||
      !scope.recordId ||
      scope.recordId === 'new-inquiry' ||
      scope.recordId === 'draft-new'
    ) {
      return;
    }
    const existing = buyerInquiries.find((i) => i.id === scope.recordId);
    if (!existing || existing.status === 'approved') return;

    try {
      const res = await saveQuotationDraftRequest(existing.id, finalText, {
        source: 'assistant_proposal',
      });
      setBuyerInquiries((prev) =>
        prev.map((item) => (item.id === res.inquiry.id ? res.inquiry : item))
      );
    } catch {
      // Fallback: attach as inquiry note if quotation pricing is not unlocked yet
      const res = await updateBuyerInquiryRequest(existing.id, {
        notes: existing.notes
          ? `${existing.notes}\n\n[Approved Reply Draft]\n${finalText}`
          : `[Approved Reply Draft]\n${finalText}`,
      });
      setBuyerInquiries(res.inquiries);
    }
  };

  // Reload all company-scoped stores and reset local states whenever activeCompany.id changes
  useEffect(() => {
    let cancelled = false;
    setActiveCompanyContext(activeCompany.id, activeBranchId);

    const scopedInitialLeads = createInitialLeadIntelligenceState(activeCompany.id);
    const scopedInitialProducts = createInitialProductCatalogState(activeCompany.id);

    setModuleScopes({});
    setDiscoveryPreset(null);
    setLeadState(scopedInitialLeads);
    setSelectedLeadId(scopedInitialLeads.leads[0]?.id ?? '');
    setSelectedCaseId(scopedInitialLeads.cases[0]?.id ?? '');
    setProductState(scopedInitialProducts);
    setSelectedProductId(scopedInitialProducts.products[0]?.id ?? '');
    setSelectedSpecId(scopedInitialProducts.specifications[0]?.id ?? '');
    setMarketState(createInitialMarketIntelligenceState());
    setSelectedCountryId('cty-nl');

    setCompanyProfilesSnapshot(readCachedCompanyProfiles());
    setOnboardingLoading(true);
    setOnboardingError(null);
    setBuyerInquiries([]);
    setInquiriesLoading(true);

    fetchCompanyProfilesSnapshot()
      .then((snapshot) => {
        if (!cancelled) {
          setCompanyProfilesSnapshot(snapshot);
          setOnboardingError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setOnboardingError(
            err instanceof Error ? err.message : 'Unable to load saved company profiles.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setOnboardingLoading(false);
      });

    fetchBuyerInquiries()
      .then((list) => {
        if (!cancelled) setBuyerInquiries(list);
      })
      .catch(() => {
        // leave empty if unavailable
      })
      .finally(() => {
        if (!cancelled) setInquiriesLoading(false);
      });

    companyFetch('/api/products/custom')
      .then((r) => (r.ok ? r.json() : { products: [] }))
      .then((data: { products?: Product[] }) => {
        if (!cancelled && Array.isArray(data.products) && data.products.length > 0) {
          setProductState((prev) => {
            const existingIds = new Set(prev.products.map((p) => p.id));
            const fresh = data.products!.filter((p) => !existingIds.has(p.id));
            if (fresh.length === 0) return prev;
            return {
              ...prev,
              products: [...fresh, ...prev.products],
            };
          });
          setSelectedProductId((prevId) => prevId || data.products![0].id);
        }
      })
      .catch(() => undefined);

    companyFetch('/api/leads/custom')
      .then((r) => (r.ok ? r.json() : { companies: [], leads: [], activities: [] }))
      .then(
        (data: {
          companies?: BuyerCompany[];
          leads?: Lead[];
          activities?: ResearchActivity[];
        }) => {
          if (cancelled) return;
          const customCompanies = Array.isArray(data.companies) ? data.companies : [];
          const customLeads = Array.isArray(data.leads) ? data.leads : [];
          const customActivities = Array.isArray(data.activities) ? data.activities : [];
          if (customLeads.length === 0 && customCompanies.length === 0) return;

          setLeadState((prev) => {
            const existingLeadIds = new Set(prev.leads.map((l) => l.id));
            const existingCompanyIds = new Set(prev.companies.map((c) => c.id));
            const existingActIds = new Set(prev.activities.map((a) => a.id));
            const freshLeads = customLeads.filter((l) => !existingLeadIds.has(l.id));
            const freshCompanies = customCompanies.filter(
              (c) => !existingCompanyIds.has(c.id)
            );
            const freshActs = customActivities.filter(
              (a) => !existingActIds.has(a.id)
            );
            return {
              ...prev,
              companies: [...freshCompanies, ...prev.companies],
              leads: [...freshLeads, ...prev.leads],
              activities: [...freshActs, ...prev.activities],
            };
          });
          if (customLeads.length > 0) {
            setSelectedLeadId((prevId) => prevId || customLeads[0].id);
          }
        }
      )
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCompany.id]);

  // Load AI runtime status once on mount
  useEffect(() => {
    let cancelled = false;
    fetchHermesStatus()
      .then((statusPayload) => {
        if (!cancelled) setHermesStatus(statusPayload);
      })
      .catch(() => {
        if (!cancelled) {
          setHermesStatus({
            status: 'unreachable',
            configured: false,
            reachable: false,
            runtimeKind: 'unconfigured',
            capabilities: {
              runSubmission: false,
              runEvents: false,
              chatCompletions: false,
              responses: false,
              idempotencyKey: false,
              streaming: false,
            },
            missingRequiredCapabilities: ['run_submission', 'run_events'],
            controlsVerification: {
              verified: false,
              checkedAt: null,
              terminalToolBlocked: false,
              fileToolBlocked: false,
              webToolBlocked: false,
              summary: 'Backend Hermes status unreachable.',
            },
            userMessage: 'AI is unavailable right now',
            adminMessage: null,
            checkedAt: new Date().toISOString(),
          });
        }
      })
      .finally(() => {
        if (!cancelled) setHermesChecking(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleRefreshHermesStatus = async () => {
    setHermesChecking(true);
    try {
      const next = await fetchHermesStatus();
      setHermesStatus(next);
    } catch {
      setHermesStatus((prev) => ({
        status: 'unreachable',
        configured: prev?.configured ?? false,
        reachable: false,
        runtimeKind: 'unconfigured',
        capabilities: {
          runSubmission: false,
          runEvents: false,
          chatCompletions: false,
          responses: false,
          idempotencyKey: false,
          streaming: false,
        },
        missingRequiredCapabilities: ['run_submission', 'run_events'],
        controlsVerification: prev?.controlsVerification ?? {
          verified: false,
          checkedAt: null,
          terminalToolBlocked: false,
          fileToolBlocked: false,
          webToolBlocked: false,
          summary: 'Backend Hermes status unreachable.',
        },
        userMessage: 'AI is unavailable right now',
        adminMessage: null,
        checkedAt: new Date().toISOString(),
      }));
    } finally {
      setHermesChecking(false);
    }
  };

  const handleVerifyHermesControls = async () => {
    setHermesVerifyingControls(true);
    try {
      const next = await verifyHermesControlsRequest();
      setHermesStatus(next);
    } catch {
      await handleRefreshHermesStatus();
    } finally {
      setHermesVerifyingControls(false);
    }
  };

  const activeCompanyProfile =
    companyProfilesSnapshot.profiles.find(
      (p) => p.id === companyProfilesSnapshot.activeProfileId
    ) ??
    companyProfilesSnapshot.profiles[0] ??
    null;

  const navigateToModule = (targetId: ModuleId) => {
    setActiveModuleId(targetId);
    if (typeof window !== 'undefined') {
      const mod = getModuleById(targetId);
      window.localStorage.setItem('smart_ai_trader_active_module', targetId);
      if (window.location.pathname !== mod.routePath) {
        window.history.replaceState(null, '', mod.routePath);
      }
    }
  };

  const handleStartEmptyCompanyDraft = async () => {
    setOnboardingSaving(true);
    setOnboardingError(null);
    try {
      const res = await startEmptyCompanyDraft();
      setCompanyProfilesSnapshot(res.snapshot);
      navigateToModule('company_settings');
    } catch (err) {
      setOnboardingError(
        err instanceof Error ? err.message : 'Unable to start empty draft.'
      );
    } finally {
      setOnboardingSaving(false);
    }
  };

  const handleSaveCompanyDraftStep = async (
    profileId: string,
    patch: SaveCompanyDraftPatch
  ) => {
    setOnboardingSaving(true);
    setOnboardingError(null);
    try {
      const res = await saveCompanyDraftProgress(profileId, patch);
      setCompanyProfilesSnapshot(res.snapshot);
    } catch (err) {
      setOnboardingError(
        err instanceof Error ? err.message : 'Unable to save draft answer.'
      );
    } finally {
      setOnboardingSaving(false);
    }
  };

  const handleSelectCompanyProfile = async (profileId: string) => {
    setOnboardingSaving(true);
    setOnboardingError(null);
    try {
      const snapshot = await selectCompanyProfile(profileId);
      setCompanyProfilesSnapshot(snapshot);
    } catch (err) {
      setOnboardingError(
        err instanceof Error ? err.message : 'Unable to select company profile.'
      );
    } finally {
      setOnboardingSaving(false);
    }
  };

  const handleDeleteCompanyProfile = async (profileId: string) => {
    setOnboardingSaving(true);
    setOnboardingError(null);
    try {
      const snapshot = await deleteCompanyProfileById(profileId);
      setCompanyProfilesSnapshot(snapshot);
    } catch (err) {
      setOnboardingError(
        err instanceof Error ? err.message : 'Unable to delete company profile.'
      );
    } finally {
      setOnboardingSaving(false);
    }
  };

  const handleConfirmCompanyProfile = async (profileId: string) => {
    setOnboardingSaving(true);
    setOnboardingError(null);
    try {
      const res = await confirmCompanyProfileById(profileId);
      setCompanyProfilesSnapshot(res.snapshot);
    } catch (err) {
      setOnboardingError(
        err instanceof Error ? err.message : 'Unable to confirm company profile.'
      );
    } finally {
      setOnboardingSaving(false);
    }
  };

  const handleStartOrUpdateStagedEdit = async (
    profileId: string,
    payload: StagedEditPatchPayload
  ) => {
    setOnboardingSaving(true);
    setOnboardingError(null);
    try {
      const res = await saveStagedEditRequest(profileId, payload);
      setCompanyProfilesSnapshot(res.snapshot);
    } catch (err) {
      setOnboardingError(
        err instanceof Error ? err.message : 'Unable to save staged edit.'
      );
    } finally {
      setOnboardingSaving(false);
    }
  };

  const handleApproveStagedEdit = async (profileId: string) => {
    setOnboardingSaving(true);
    setOnboardingError(null);
    try {
      const res = await approveStagedEditRequest(profileId);
      setCompanyProfilesSnapshot(res.snapshot);
    } catch (err) {
      setOnboardingError(
        err instanceof Error ? err.message : 'Unable to approve staged edit.'
      );
    } finally {
      setOnboardingSaving(false);
    }
  };

  const handleCancelStagedEdit = async (profileId: string) => {
    setOnboardingSaving(true);
    setOnboardingError(null);
    try {
      const res = await cancelStagedEditRequest(profileId);
      setCompanyProfilesSnapshot(res.snapshot);
    } catch (err) {
      setOnboardingError(
        err instanceof Error ? err.message : 'Unable to cancel staged edit.'
      );
    } finally {
      setOnboardingSaving(false);
    }
  };

  const handleCreateBuyerInquiry = async (input: BuyerInquiryCreatePayload) => {
    setInquiriesSaving(true);
    try {
      const res = await createBuyerInquiryRequest(input);
      setBuyerInquiries(res.inquiries);
    } finally {
      setInquiriesSaving(false);
    }
  };

  const handleUpdateBuyerInquiry = async (
    inquiryId: string,
    patch: Partial<BuyerInquiryCreatePayload>
  ) => {
    setInquiriesSaving(true);
    try {
      const res = await updateBuyerInquiryRequest(inquiryId, patch);
      setBuyerInquiries(res.inquiries);
    } finally {
      setInquiriesSaving(false);
    }
  };

  const handleDeleteBuyerInquiry = async (inquiryId: string) => {
    setInquiriesSaving(true);
    try {
      const next = await deleteBuyerInquiryRequest(inquiryId);
      setBuyerInquiries(next);
    } finally {
      setInquiriesSaving(false);
    }
  };

  const loadDashboard = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetchExecutiveDashboard({
        companyId: activeCompany.id,
        branchId: activeBranchId,
        timeframe,
      });
      setDashboardPayload(response.data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load dashboard data.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCompany.id, activeBranchId, timeframe]);

  const handleChangeCompany = (nextCompanyId: string) => {
    const nextComp = companies.find((c) => c.id === nextCompanyId);
    setActiveCompanyContext(nextCompanyId, null);
    setActiveCompanyId(nextCompanyId);
    setActiveBranchId(null);
    if (nextComp) {
      setCurrency(nextComp.baseCurrency);
    }
  };

  const handleSelectModule = (id: ModuleId) => {
    if (id === 'lead_generation') {
      navigateToModule('lg_dashboard');
      return;
    }
    if (id === 'buyer_due_diligence') {
      navigateToModule('lg_due_diligence');
      return;
    }
    if (id === 'products_catalog') {
      navigateToModule('pc_dashboard');
      return;
    }
    if (id === 'markets_pricing') {
      navigateToModule('mi_dashboard');
      return;
    }
    navigateToModule(id);
  };

  const handleOpenCountryProfile = (countryId: string) => {
    setSelectedCountryId(countryId);
    setActiveModuleId('mi_country_profile');
  };

  const handleConvertOpportunityToLead = (oppId: string) => {
    const opp = marketState.opportunities.find((o) => o.id === oppId);
    if (!opp) return;
    const country = marketState.countries.find((c) => c.id === opp.countryId);
    const taskId = opp.convertedLeadTaskId ?? `LD-TSK-${Date.now().toString().slice(-4)}`;
    const nowIso = new Date().toISOString();

    setMarketState((prev) => ({
      ...prev,
      opportunities: prev.opportunities.map((o) =>
        o.id === oppId ? { ...o, convertedLeadTaskId: taskId, updatedAt: nowIso.slice(0, 10) } : o
      ),
      history: [
        {
          id: `mhist-${Date.now()}`,
          countryId: opp.countryId,
          actor: 'Commercial Team',
          eventType: 'opportunity_converted_to_lead',
          summary: `Converted opportunity "${opp.title}" to Lead Discovery task ${taskId}.`,
          timestampIso: nowIso,
        },
        ...prev.history,
      ],
    }));

    setDiscoveryPreset({
      country: country?.name,
      product: opp.productName,
      opportunityTitle: opp.title,
    });
    setActiveModuleId('lg_discover');
  };

  const handleOpenProductDetail = (productId: string) => {
    setSelectedProductId(productId);
    setActiveModuleId('pc_product_detail');
  };

  const handleViewCompany = (leadId: string) => {
    setSelectedLeadId(leadId);
    setActiveModuleId('lg_buyer_profile');
  };

  const handleStartDueDiligence = (leadId: string) => {
    const { nextState, caseId } = startOrEnsureDueDiligenceCase(leadState, leadId);
    setLeadState(nextState);
    setSelectedLeadId(leadId);
    if (caseId) setSelectedCaseId(caseId);
    setActiveModuleId('lg_due_diligence');
  };

  const handleBulkStartDueDiligence = (leadIds: string[]) => {
    let working = leadState;
    let lastCaseId = selectedCaseId;
    leadIds.forEach((lid) => {
      const res = startOrEnsureDueDiligenceCase(working, lid);
      working = res.nextState;
      if (res.caseId) lastCaseId = res.caseId;
    });
    setLeadState(working);
    setSelectedCaseId(lastCaseId);
    setActiveModuleId('lg_due_diligence');
  };

  const handleAddManualLead = (input: {
    legalName: string;
    country: string;
    regionOrCity: string;
    buyerType: Lead['buyerType'];
    product: string;
    variety: string;
    estimatedPurchasingPotentialUsd: number;
  }) => {
    const nowIso = new Date().toISOString();
    const companyId = `buyer-manual-${Date.now()}`;
    const leadId = `lead-manual-${Date.now()}`;
    const leadCode = `LD-2026-${String(leadState.leads.length + 1).padStart(3, '0')}`;

    const newBuyer: BuyerCompany = {
      id: companyId,
      tenantId: activeCompany.tenantId,
      erpCompanyId: activeCompany.id,
      isDemoData: true,
      legalName: input.legalName,
      tradingName: input.legalName,
      registrationCountry: input.country,
      regionOrCity: input.regionOrCity,
      registrationNumber: null,
      taxIdNumber: null,
      website: null,
      corporateEmail: null,
      phoneNumbers: [],
      yearEstablished: null,
      companySize: 'medium',
      employeeCountRange: null,
      buyerType: input.buyerType,
      targetMarkets: [input.country],
      importActivityLevel: 'unknown',
      estimatedPurchasingPotentialUsd: input.estimatedPurchasingPotentialUsd,
      certificationsRequired: ['Phytosanitary Certificate'],
      businessDescription: 'Manually entered unverified buyer record awaiting due diligence.',
      addresses: [],
      businessActivity: {
        id: `ba-${Date.now()}`,
        buyerCompanyId: companyId,
        businessModel: 'Manual Entry',
        industryClassification: 'Fresh Produce Trade',
        productsHandled: [input.product],
        freshProduceCategories: [input.product],
        importingActivities: 'Pending research.',
        distributionChannels: ['Pending verification'],
        geographicMarketsServed: [input.country],
        coldChainCapabilities: 'Unknown',
        warehousingLogisticsCapabilities: 'Unknown',
        provenance: 'unverified_claim',
      },
      contacts: [],
      tradeRecords: [],
      documents: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const newLead: Lead = {
      id: leadId,
      tenantId: activeCompany.tenantId,
      erpCompanyId: activeCompany.id,
      branchId: activeBranchId,
      leadCode,
      buyerCompanyId: companyId,
      companyName: input.legalName,
      country: input.country,
      buyerType: input.buyerType,
      productInterests: [input.product],
      productVarieties: [input.variety],
      leadSourceId: 'src-inbound-rfq',
      leadSourceName: 'Direct Export Desk / Inbound RFQs (Manual Entry)',
      assignedSalesperson: 'Tarek El-Masry',
      researchStatus: 'not_started',
      dueDiligenceStatus: 'not_started',
      riskLevel: 'unknown',
      commercialPriority: 'priority_c',
      qualificationStatus: 'new',
      lastContactAt: null,
      nextFollowUpAt: '2026-12-03',
      lastResearchAt: null,
      markedIrrelevant: false,
      convertedCustomerId: null,
      createdAt: nowIso.slice(0, 10),
      updatedAt: nowIso.slice(0, 10),
    };

    saveCustomLeadRequest({
      legalName: input.legalName,
      country: input.country,
      regionOrCity: input.regionOrCity,
      buyerType: input.buyerType,
      product: input.product,
      variety: input.variety,
      estimatedPurchasingPotentialUsd: input.estimatedPurchasingPotentialUsd,
      sourceKind: 'manual_entry',
    })
      .then((res) => {
        setLeadState((prev) => ({
          ...prev,
          companies: prev.companies.some((c) => c.id === res.company.id)
            ? prev.companies
            : [res.company, ...prev.companies],
          leads: prev.leads.some((l) => l.id === res.lead.id)
            ? prev.leads
            : [res.lead, ...prev.leads],
          activities: prev.activities.some((a) => a.id === res.activity.id)
            ? prev.activities
            : [res.activity, ...prev.activities],
        }));
        setSelectedLeadId(res.lead.id);
      })
      .catch(() => {
        setLeadState((prev) => ({
          ...prev,
          companies: [newBuyer, ...prev.companies],
          leads: [newLead, ...prev.leads],
          activities: [
            {
              id: `act-${Date.now()}`,
              tenantId: activeCompany.tenantId,
              erpCompanyId: activeCompany.id,
              leadId,
              buyerCompanyId: companyId,
              actor: 'Export Desk User',
              actorKind: 'salesperson',
              activityType: 'Manual Buyer Added',
              summary: `Added manual buyer record ${input.legalName} (${input.country}).`,
              timestampIso: nowIso,
            },
            ...prev.activities,
          ],
        }));
        setSelectedLeadId(leadId);
      });
  };

  const handleSaveDiscoveredCandidate = async (
    candidate: DiscoveredBuyerCandidateItem
  ): Promise<string> => {
    const res = await saveCustomLeadRequest({
      legalName: candidate.legalName,
      country: candidate.country,
      regionOrCity: candidate.regionOrCity,
      buyerType: candidate.buyerType,
      products: candidate.products,
      varieties: candidate.varieties,
      website: candidate.website,
      companySize: candidate.companySize,
      estimatedPurchasingPotentialUsd: candidate.estimatedPurchasingPotentialUsd,
      certificationsRequired: candidate.certificationsRequired,
      notes: candidate.rationale,
      sourceUrl: candidate.sourceUrl,
      sourceKind: 'ai_discovery',
    });

    setLeadState((prev) => ({
      ...prev,
      companies: prev.companies.some((c) => c.id === res.company.id)
        ? prev.companies
        : [res.company, ...prev.companies],
      leads: prev.leads.some((l) => l.id === res.lead.id)
        ? prev.leads
        : [res.lead, ...prev.leads],
      activities: prev.activities.some((a) => a.id === res.activity.id)
        ? prev.activities
        : [res.activity, ...prev.activities],
    }));
    setSelectedLeadId(res.lead.id);
    return res.lead.id;
  };

  const renderModuleContent = () => {
    switch (activeModuleId) {
      case 'executive_dashboard':
        return (
          <ExecutiveDashboard
            locale={locale}
            currency={currency}
            timeframe={timeframe}
            globalSearch={globalSearch}
            fulfillmentFilter={fulfillmentFilter}
            payload={dashboardPayload}
            loading={loading}
            error={error}
            activeCompanyId={activeCompany.id}
            activeCompanyProfile={activeCompanyProfile}
            buyerInquiries={buyerInquiries}
            leadState={syncedLeadState}
            onStartCompanyProfile={handleStartEmptyCompanyDraft}
            onChangeTimeframe={setTimeframe}
            onChangeFulfillmentFilter={setFulfillmentFilter}
            onResetFilters={() => {
              setGlobalSearch('');
              setFulfillmentFilter('all');
            }}
            onRetry={loadDashboard}
            onNavigateModule={handleSelectModule}
            onOpenInquiry={(inquiryId) => {
              setFocusedInquiryId(inquiryId);
              navigateToModule('sales_export_orders');
            }}
            onOpenDueDiligenceCase={(caseId) => {
              setSelectedCaseId(caseId);
              navigateToModule('lg_due_diligence');
            }}
            onStartDueDiligenceForLead={(leadId) => {
              handleStartDueDiligence(leadId);
            }}
            onOpenAssistantOnRecord={(moduleId, scope) => {
              updateModuleScope(moduleId, scope);
              if (moduleId === 'sales_export_orders' && scope.recordId) {
                setFocusedInquiryId(scope.recordId);
              }
              navigateToModule(moduleId);
              setAssistantOpen(true);
            }}
          />
        );

      case 'tasks_approvals':
        return (
          <TasksApprovalsPage
            locale={locale}
            dataScope={dataScope}
            onNavigateModule={handleSelectModule}
            onScopeChange={(scope) => updateModuleScope('tasks_approvals', scope)}
            onCrossModuleSync={() => {
              fetchBuyerInquiries()
                .then((list) => setBuyerInquiries(list))
                .catch(() => undefined);
              fetchCompanyProfilesSnapshot()
                .then((snap) => setCompanyProfilesSnapshot(snap))
                .catch(() => undefined);
            }}
          />
        );

      case 'crm_customers':
        return (
          <CrmCustomersPage
            locale={locale}
            dataScope={dataScope}
            onNavigateModule={handleSelectModule}
            onScopeChange={(scope) => updateModuleScope('crm_customers', scope)}
          />
        );

      case 'lead_generation':
      case 'lg_dashboard':
        return (
          <LeadDashboardPage
            locale={locale}
            state={syncedLeadState}
            onNavigate={handleSelectModule}
            onInspectLead={handleViewCompany}
            onInspectCase={(caseId) => {
              setSelectedCaseId(caseId);
              setActiveModuleId('lg_due_diligence');
            }}
          />
        );

      case 'lg_discover':
        return (
          <DiscoverBuyersPage
            locale={locale}
            currency={currency}
            dataScope={dataScope}
            state={syncedLeadState}
            presetFilter={discoveryPreset}
            onNavigate={handleSelectModule}
            onViewCompany={handleViewCompany}
            onStartDueDiligence={handleStartDueDiligence}
            onBulkStartDueDiligence={handleBulkStartDueDiligence}
            onMarkIrrelevant={(leadId, irrelevant) =>
              setLeadState((prev) => ({
                ...prev,
                leads: prev.leads.map((l) =>
                  l.id === leadId
                    ? {
                        ...l,
                        markedIrrelevant: irrelevant,
                        researchStatus: irrelevant ? 'irrelevant' : 'not_started',
                      }
                    : l
                ),
              }))
            }
            onAddNewLeadRecord={handleAddManualLead}
            onAddDiscoveredCandidate={handleSaveDiscoveredCandidate}
            onScopeChange={(scope) => updateModuleScope('lg_discover', scope)}
          />
        );

      case 'lg_leads':
        return (
          <LeadsDatabasePage
            locale={locale}
            state={syncedLeadState}
            onNavigate={handleSelectModule}
            onViewCompany={handleViewCompany}
            onStartDueDiligence={handleStartDueDiligence}
            onAssignSalesperson={(leadIds, salesperson) =>
              setLeadState((prev) => ({
                ...prev,
                leads: prev.leads.map((l) =>
                  leadIds.includes(l.id)
                    ? { ...l, assignedSalesperson: salesperson }
                    : l
                ),
              }))
            }
            onMergeDuplicate={(primaryId, dupId) =>
              setLeadState((prev) => mergeDuplicateLeadPair(prev, primaryId, dupId))
            }
            onSaveFilter={(sf) =>
              setLeadState((prev) => ({
                ...prev,
                savedFilters: [...prev.savedFilters, sf],
              }))
            }
          />
        );

      case 'lg_buyer_profile':
        return (
          <BuyerProfilePage
            locale={locale}
            currency={currency}
            state={leadState}
            selectedLeadId={selectedLeadId}
            onSelectLeadId={setSelectedLeadId}
            onNavigate={handleSelectModule}
            onStartDueDiligence={handleStartDueDiligence}
            onScopeChange={(scope) => updateModuleScope('lg_buyer_profile', scope)}
            onTriggerAssistantAction={triggerAssistantAction}
          />
        );

      case 'buyer_due_diligence':
      case 'lg_due_diligence':
        return (
          <DueDiligenceWorkspacePage
            locale={locale}
            state={leadState}
            selectedCaseId={selectedCaseId}
            onSelectCaseId={setSelectedCaseId}
            onNavigate={handleSelectModule}
            onViewBuyerProfile={handleViewCompany}
            onUpdateWorkflow={(caseId, updates) =>
              setLeadState((prev) => transitionCaseWorkflow(prev, caseId, updates))
            }
            onUpdateCheckStatus={(caseId, checkId, status, notes) =>
              setLeadState((prev) => ({
                ...prev,
                cases: prev.cases.map((c) =>
                  c.id === caseId
                    ? {
                        ...c,
                        checks: c.checks.map((chk) =>
                          chk.id === checkId
                            ? {
                                ...chk,
                                status,
                                notes,
                                provenance:
                                  status === 'verified' ? 'verified_fact' : chk.provenance,
                                updatedAt: new Date().toISOString(),
                              }
                            : chk
                        ),
                      }
                    : c
                ),
              }))
            }
            onAddManualEvidence={(caseId, input) =>
              setLeadState((prev) => addManualEvidenceToCase(prev, caseId, input))
            }
            onUpdateRiskCategory={(caseId, riskCat, level, rationale, missingOnly) =>
              setLeadState((prev) =>
                updateRiskCategoryAndRecalculate(
                  prev,
                  caseId,
                  riskCat,
                  level,
                  rationale,
                  missingOnly
                )
              )
            }
            onOverrideRisk={(caseId, newLevel, justification) =>
              setLeadState((prev) =>
                overrideOverallRiskWithJustification(
                  prev,
                  caseId,
                  newLevel,
                  justification,
                  'Mostafa Mansour (Compliance Lead)'
                )
              )
            }
            onReviewerDecision={(caseId, decision, comments) =>
              setLeadState((prev) =>
                recordReviewerDecision(prev, caseId, decision, comments)
              )
            }
            onGenerateReport={(caseId) => {
              const res = generateDueDiligenceReportVersion(leadState, caseId);
              setLeadState(res.nextState);
              setSelectedCaseId(caseId);
              setActiveModuleId('lg_reports');
            }}
            onScopeChange={(scope) => updateModuleScope('lg_due_diligence', scope)}
            onTriggerAssistantAction={triggerAssistantAction}
          />
        );

      case 'lg_reports':
        return (
          <DueDiligenceReportsPage
            locale={locale}
            currency={currency}
            state={leadState}
            selectedCaseId={selectedCaseId}
            onSelectCaseId={setSelectedCaseId}
            onNavigate={handleSelectModule}
            onGenerateNewVersion={(caseId) =>
              setLeadState((prev) => generateDueDiligenceReportVersion(prev, caseId).nextState)
            }
          />
        );

      case 'lg_qualification':
        return (
          <LeadQualificationPage
            locale={locale}
            state={syncedLeadState}
            selectedLeadId={selectedLeadId}
            onSelectLeadId={setSelectedLeadId}
            onNavigate={handleSelectModule}
            onSaveQualification={(input) =>
              setLeadState((prev) => saveQualificationAndEvaluate(prev, input).nextState)
            }
            onConvertToCrm={(leadId) => {
              const targetLead = leadState.leads.find((l) => l.id === leadId);
              const company = targetLead
                ? leadState.companies.find((c) => c.id === targetLead.buyerCompanyId)
                : undefined;
              const ddCase = leadState.cases.find((c) => c.leadId === leadId);
              const primaryContact = company?.contacts[0];
              const fallbackCode = `CRM-CUST-${1050 + leadState.leads.length}`;

              setLeadState((prev) => ({
                ...prev,
                leads: prev.leads.map((l) =>
                  l.id === leadId
                    ? {
                        ...l,
                        qualificationStatus: 'converted_to_crm',
                        convertedCustomerId: fallbackCode,
                      }
                    : l
                ),
              }));

              if (targetLead) {
                convertLeadToCrmCustomerRequest({
                  sourceLeadId: targetLead.id,
                  sourceLeadCode: targetLead.leadCode,
                  legalName: company?.legalName ?? targetLead.companyName,
                  country: targetLead.country,
                  city: company?.regionOrCity,
                  buyerType: targetLead.buyerType,
                  accountManager: targetLead.assignedSalesperson,
                  riskTier:
                    targetLead.riskLevel === 'high' ||
                    targetLead.riskLevel === 'critical'
                      ? 'high'
                      : targetLead.riskLevel === 'medium'
                        ? 'medium'
                        : 'low',
                  dueDiligenceApproved:
                    targetLead.dueDiligenceStatus === 'approved' ||
                    ddCase?.status === 'approved' ||
                    Boolean(
                      ddCase?.reviewerDecisions.some(
                        (d) => d.decision === 'approved'
                      )
                    ),
                  productFocus: targetLead.productInterests,
                  requiredCertifications: company?.certificationsRequired,
                  primaryContact: primaryContact
                    ? {
                        fullName: primaryContact.fullName,
                        roleTitle: primaryContact.position,
                        email: primaryContact.businessEmail ?? undefined,
                        phone: primaryContact.phone ?? undefined,
                      }
                    : undefined,
                  portName: company?.tradeRecords[0]?.portOfEntry,
                })
                  .then((res) => {
                    setLeadState((prev) => ({
                      ...prev,
                      leads: prev.leads.map((l) =>
                        l.id === leadId
                          ? {
                              ...l,
                              qualificationStatus: 'converted_to_crm',
                              convertedCustomerId: res.customer.customerCode,
                            }
                          : l
                      ),
                    }));
                  })
                  .catch(() => undefined);
              }
            }}
          />
        );

      case 'lg_outreach':
        return (
          <OutreachFollowUpsPage
            locale={locale}
            state={leadState}
            onNavigate={handleSelectModule}
            onApproveOutreachDraft={(fuId) =>
              setLeadState((prev) => ({
                ...prev,
                followUps: prev.followUps.map((f) =>
                  f.id === fuId ? { ...f, status: 'approved_ready_to_send' } : f
                ),
              }))
            }
            onLogContactAttempt={(fuId, summary) =>
              setLeadState((prev) => ({
                ...prev,
                followUps: prev.followUps.map((f) =>
                  f.id === fuId
                    ? {
                        ...f,
                        contactAttemptCount: f.contactAttemptCount + 1,
                        lastResponseSummary: summary,
                        status: 'logged_attempt',
                        updatedAt: new Date().toISOString().slice(0, 10),
                      }
                    : f
                ),
              }))
            }
            onCreateOutreachDraft={(input) =>
              setLeadState((prev) => {
                const targetLead = prev.leads.find((l) => l.id === input.leadId);
                if (!targetLead) return prev;
                return {
                  ...prev,
                  followUps: [
                    {
                      id: `fu-${Date.now()}`,
                      tenantId: targetLead.tenantId,
                      erpCompanyId: targetLead.erpCompanyId,
                      leadId: targetLead.id,
                      buyerCompanyId: targetLead.buyerCompanyId,
                      companyName: targetLead.companyName,
                      channel: input.channel,
                      subject: input.subject,
                      draftBody: input.draftBody,
                      templateName: input.templateName,
                      assignedSalesperson: targetLead.assignedSalesperson,
                      status: 'draft_pending_approval',
                      requiresExplicitApproval: true,
                      externalSendEnabled: false,
                      contactAttemptCount: 0,
                      nextActionDate: input.nextActionDate,
                      lastResponseSummary: null,
                      createdAt: new Date().toISOString().slice(0, 10),
                      updatedAt: new Date().toISOString().slice(0, 10),
                    },
                    ...prev.followUps,
                  ],
                };
              })
            }
          />
        );

      case 'lg_sources':
        return (
          <LeadSourcesPage
            locale={locale}
            state={leadState}
            onNavigate={handleSelectModule}
            onAddLeadSource={(input) =>
              setLeadState((prev) => ({
                ...prev,
                sources: [
                  ...prev.sources,
                  {
                    id: `src-${Date.now()}`,
                    tenantId: activeCompany.tenantId,
                    name: input.name,
                    sourceType: input.sourceType,
                    integrationConnected: input.sourceType === 'manual_entry',
                    statusNote: input.statusNote,
                    leadsCount: 0,
                    lastSyncAt: null,
                  },
                ],
              }))
            }
          />
        );

      case 'lg_settings':
        return (
          <ResearchSettingsPage
            locale={locale}
            state={syncedLeadState}
            onNavigate={handleSelectModule}
            onAddCatalogProduct={(entry) => {
              const now = new Date().toISOString().slice(0, 10);
              const newProd: Product = {
                id: entry.id,
                tenantId: activeCompany.tenantId,
                erpCompanyId: activeCompany.id,
                internalCode: `PRD-${String(productState.products.length + 1).padStart(3, '0')}`,
                name: entry.name,
                commercialName: entry.name,
                arabicName: entry.name,
                botanicalName: null,
                categoryId: productState.categories[0]?.id ?? 'cat-citrus',
                subcategory: 'Export Produce',
                description: 'Added via Lead Research catalog sync.',
                originCountry: 'Egypt',
                status: entry.active ? 'active' : 'draft',
                primaryImageUrl: null,
                imageIds: [],
                productType: 'fresh',
                productFormDetail: 'Fresh Whole',
                defaultQualityClass: 'Class I',
                salesDescription: entry.name,
                exportMarkets: ['European Union', 'GCC'],
                preferredIncoterms: ['FOB', 'CIF'],
                commercialUnit: 'MT / Carton',
                minimumOrderQuantity: '1 x 40ft Reefer HC',
                targetCustomerSegments: ['Fresh Produce Importers'],
                hsCode: entry.hsPrefix,
                commercialStatus: 'open_for_quotes',
                growingSeason: 'Seasonal',
                harvestPeriod: 'Seasonal',
                harvestRegions: ['Nile Delta'],
                growingConditions: 'Irrigated delta soils',
                typicalAvailabilityWindow: 'Seasonal export',
                storageTemperatureRange: '+2°C to +4°C',
                relativeHumidityRange: '85% - 92%',
                shelfLifeInfo: '21 days',
                postHarvestHandling: 'Pre-cooled after harvest.',
                customAttributes: [],
                provenanceNote: 'company_defined',
                isDemoData: true,
                createdAt: now,
                updatedAt: now,
              };
              setProductState((prev) => ({
                ...prev,
                products: [...prev.products, newProd],
              }));
            }}
            onToggleCatalogProduct={(productId) =>
              setProductState((prev) => ({
                ...prev,
                products: prev.products.map((p) =>
                  p.id === productId
                    ? { ...p, status: p.status === 'active' ? 'seasonal_hold' : 'active' }
                    : p
                ),
              }))
            }
            onUpdateDuplicateRules={(rules) =>
              setLeadState((prev) => ({
                ...prev,
                settings: { ...prev.settings, duplicateRules: rules },
              }))
            }
          />
        );

      case 'products_catalog':
      case 'pc_dashboard':
        return (
          <ProductDashboardPage
            locale={locale}
            state={productState}
            onNavigate={handleSelectModule}
            onOpenProductDetail={handleOpenProductDetail}
          />
        );

      case 'pc_master':
        return (
          <ProductMasterCatalogPage
            locale={locale}
            state={productState}
            onNavigate={handleSelectModule}
            onOpenProductDetail={handleOpenProductDetail}
            onSaveProduct={(prod, isNew) => {
              const nowIso = new Date().toISOString();
              setProductState((prev) => ({
                ...prev,
                products: isNew
                  ? [prod, ...prev.products]
                  : prev.products.map((p) => (p.id === prod.id ? prod : p)),
                history: [
                  {
                    id: `phist-${Date.now()}`,
                    tenantId: prod.tenantId,
                    productId: prod.id,
                    entityType: 'product',
                    entityId: prod.id,
                    action: isNew ? 'PRODUCT_CREATED' : 'PRODUCT_UPDATED',
                    actor: 'Product Catalog Lead',
                    summary: `${isNew ? 'Created' : 'Updated'} ${prod.internalCode} (${prod.name}).`,
                    timestampIso: nowIso,
                  },
                  ...prev.history,
                ],
              }));
            }}
          />
        );

      case 'pc_product_detail':
        return (
          <ProductDetailPage
            locale={locale}
            state={productState}
            selectedProductId={selectedProductId}
            onSelectProductId={setSelectedProductId}
            onNavigate={handleSelectModule}
            onCloneSpec={(specId) => {
              const res = cloneSpecificationToNewVersion(productState, specId);
              setProductState(res.nextState);
              setSelectedSpecId(res.newSpecId);
            }}
            onApproveSpec={(specId) =>
              setProductState((prev) => approveSpecification(prev, specId))
            }
          />
        );

      case 'pc_categories':
        return (
          <ProductCategoriesPage
            locale={locale}
            state={productState}
            onNavigate={handleSelectModule}
            onAddCategory={(cat) =>
              setProductState((prev) => ({
                ...prev,
                categories: [...prev.categories, cat],
              }))
            }
          />
        );

      case 'pc_varieties':
        return (
          <VarietiesCultivarsPage
            locale={locale}
            state={productState}
            onNavigate={handleSelectModule}
            onOpenProductDetail={handleOpenProductDetail}
            onAddVariety={(variety) =>
              setProductState((prev) => ({
                ...prev,
                varieties: [variety, ...prev.varieties],
                history: [
                  {
                    id: `phist-${Date.now()}`,
                    tenantId: variety.tenantId,
                    productId: variety.productId,
                    entityType: 'variety',
                    entityId: variety.id,
                    action: 'VARIETY_ADDED',
                    actor: 'Product Catalog Lead',
                    summary: `Added variety ${variety.varietyCode} (${variety.name}).`,
                    timestampIso: new Date().toISOString(),
                  },
                  ...prev.history,
                ],
              }))
            }
          />
        );

      case 'pc_grades':
        return (
          <ProductGradesPage
            locale={locale}
            state={productState}
            onNavigate={handleSelectModule}
            onAddGrade={(grade) =>
              setProductState((prev) => ({
                ...prev,
                grades: [...prev.grades, grade],
              }))
            }
          />
        );

      case 'pc_sizes':
        return (
          <ProductSizesPage
            locale={locale}
            state={productState}
            onNavigate={handleSelectModule}
            onAddSize={(sz) =>
              setProductState((prev) => ({
                ...prev,
                sizes: [...prev.sizes, sz],
              }))
            }
          />
        );

      case 'pc_packaging':
        return (
          <PackagingConfigPage
            locale={locale}
            state={productState}
            onNavigate={handleSelectModule}
            onAddPackaging={(pk) =>
              setProductState((prev) => ({
                ...prev,
                packagingConfigs: [pk, ...prev.packagingConfigs],
                history: [
                  {
                    id: `phist-${Date.now()}`,
                    tenantId: pk.tenantId,
                    productId: pk.productId,
                    entityType: 'packaging',
                    entityId: pk.id,
                    action: 'PACKAGING_ADDED',
                    actor: 'Packaging Engineer',
                    summary: `Added packaging configuration ${pk.packagingCode} (${pk.name}).`,
                    timestampIso: new Date().toISOString(),
                  },
                  ...prev.history,
                ],
              }))
            }
          />
        );

      case 'pc_specifications':
        return (
          <ProductSpecsPage
            locale={locale}
            state={productState}
            selectedSpecId={selectedSpecId}
            onSelectSpecId={setSelectedSpecId}
            onNavigate={handleSelectModule}
            onCloneSpecToNewVersion={(specId) => {
              const res = cloneSpecificationToNewVersion(productState, specId);
              setProductState(res.nextState);
              setSelectedSpecId(res.newSpecId);
            }}
            onApproveSpec={(specId) =>
              setProductState((prev) => approveSpecification(prev, specId))
            }
            onCreateDraftSpec={(spec) => {
              setProductState((prev) => ({
                ...prev,
                specifications: [spec, ...prev.specifications],
                specificationVersions: [
                  {
                    id: `sver-${Date.now()}`,
                    specificationId: spec.id,
                    versionNumber: 1,
                    changeSummary: 'Created draft specification.',
                    changedBy: 'Salma Hegazy',
                    approvalStatus: 'draft',
                    snapshotJson: JSON.stringify({ specCode: spec.specCode }),
                    createdAt: new Date().toISOString(),
                  },
                  ...prev.specificationVersions,
                ],
                history: [
                  {
                    id: `phist-${Date.now()}`,
                    tenantId: spec.tenantId,
                    productId: spec.productId,
                    entityType: 'specification',
                    entityId: spec.id,
                    action: 'SPECIFICATION_DRAFT_CREATED',
                    actor: 'Salma Hegazy',
                    summary: `Created draft specification ${spec.specCode}.`,
                    timestampIso: new Date().toISOString(),
                  },
                  ...prev.history,
                ],
              }));
              setSelectedSpecId(spec.id);
            }}
            onUpdateDraftSpec={(specId, patch: Partial<ProductSpecification>) =>
              setProductState((prev) => ({
                ...prev,
                specifications: prev.specifications.map((sp) =>
                  sp.id === specId && sp.approvalStatus !== 'approved'
                    ? { ...sp, ...patch, updatedAt: new Date().toISOString().slice(0, 10) }
                    : sp
                ),
              }))
            }
          />
        );

      case 'pc_quality_standards':
        return (
          <QualityStandardsPage
            locale={locale}
            state={productState}
            onNavigate={handleSelectModule}
          />
        );

      case 'pc_certifications':
        return (
          <CertificationsPage
            locale={locale}
            state={productState}
            onNavigate={handleSelectModule}
            onAddCertification={(cert) =>
              setProductState((prev) => ({
                ...prev,
                certificationRecords: [cert, ...prev.certificationRecords],
              }))
            }
          />
        );

      case 'pc_market_requirements':
        return (
          <MarketRequirementsPage
            locale={locale}
            state={productState}
            onNavigate={handleSelectModule}
            onAddMarketRequirement={(req) =>
              setProductState((prev) => ({
                ...prev,
                marketRequirements: [req, ...prev.marketRequirements],
              }))
            }
            onVerifyMarketRequirement={(reqId) =>
              setProductState((prev) => ({
                ...prev,
                marketRequirements: prev.marketRequirements.map((mr) =>
                  mr.id === reqId
                    ? {
                        ...mr,
                        lastVerifiedDate: new Date().toISOString().slice(0, 10),
                        provenance: 'verified_reference',
                      }
                    : mr
                ),
              }))
            }
          />
        );

      case 'pc_seasonality':
        return (
          <SeasonalityCalendarPage
            locale={locale}
            state={productState}
            onNavigate={handleSelectModule}
            onAddSeason={(sn) =>
              setProductState((prev) => ({
                ...prev,
                seasons: [...prev.seasons, sn],
              }))
            }
          />
        );

      case 'pc_documents':
        return (
          <ProductDocumentsPage
            locale={locale}
            state={productState}
            onNavigate={handleSelectModule}
            onAddDocument={(doc) =>
              setProductState((prev) => ({
                ...prev,
                documents: [doc, ...prev.documents],
              }))
            }
          />
        );

      case 'pc_settings':
        return (
          <ProductSettingsPage
            locale={locale}
            state={productState}
            onNavigate={handleSelectModule}
            onAddMeasurementUnit={(unit) =>
              setProductState((prev) => ({
                ...prev,
                measurementUnits: [...prev.measurementUnits, unit],
              }))
            }
            onUpdateSettings={(patch) =>
              setProductState((prev) => ({
                ...prev,
                settings: { ...prev.settings, ...patch },
              }))
            }
          />
        );

      case 'markets_pricing':
      case 'mi_dashboard':
        return (
          <MarketDashboardPage
            locale={locale}
            state={marketState}
            leadState={syncedLeadState}
            onNavigate={handleSelectModule}
            onOpenCountryProfile={handleOpenCountryProfile}
            onOpenBuyerProfile={handleViewCompany}
          />
        );

      case 'mi_countries':
        return (
          <CountriesDirectoryPage
            locale={locale}
            state={marketState}
            catalogProducts={productState.products}
            onNavigate={handleSelectModule}
            onOpenCountryProfile={handleOpenCountryProfile}
            onAddCountry={(country) =>
              setMarketState((prev) => ({
                ...prev,
                countries: [country, ...prev.countries],
              }))
            }
          />
        );

      case 'mi_country_profile':
        return (
          <CountryProfilePage
            locale={locale}
            state={marketState}
            leadState={syncedLeadState}
            selectedCountryId={selectedCountryId}
            onSelectCountryId={setSelectedCountryId}
            onNavigate={handleSelectModule}
            onOpenBuyerProfile={handleViewCompany}
            onConvertOpportunityToLead={handleConvertOpportunityToLead}
          />
        );

      case 'mi_opportunities':
        return (
          <MarketOpportunitiesPage
            locale={locale}
            state={marketState}
            onNavigate={handleSelectModule}
            onUpdateOpportunityDimensions={(oppId, dimensions, analystNotes, saved) => {
              const evalRes = calculateOpportunityAssessment(
                dimensions,
                marketState.settings.minimumCompletenessForTierAPct
              );
              const today = new Date().toISOString().slice(0, 10);
              setMarketState((prev) => ({
                ...prev,
                opportunities: prev.opportunities.map((o) =>
                  o.id === oppId
                    ? {
                        ...o,
                        analystNotes,
                        saved,
                        dataCompletenessPct: evalRes.completenessPct,
                        attractivenessTier: evalRes.tier,
                        updatedAt: today,
                      }
                    : o
                ),
                opportunityScores: prev.opportunityScores.map((sc) =>
                  sc.opportunityId === oppId
                    ? {
                        ...sc,
                        dimensions,
                        rawWeightedScore: evalRes.rawWeightedScore,
                        completenessRatio: evalRes.completenessRatio,
                        adjustedAttractivenessScore: evalRes.adjustedAttractivenessScore,
                        tier: evalRes.tier,
                      }
                    : sc
                ),
              }));
            }}
            onConvertOpportunityToLead={handleConvertOpportunityToLead}
          />
        );

      case 'mi_demand':
        return (
          <ProductDemandPage
            locale={locale}
            state={marketState}
            onNavigate={handleSelectModule}
            onOpenCountryProfile={handleOpenCountryProfile}
          />
        );

      case 'mi_trade_stats':
        return (
          <ImportExportStatsPage
            locale={locale}
            state={marketState}
            onNavigate={handleSelectModule}
            onOpenCountryProfile={handleOpenCountryProfile}
          />
        );

      case 'mi_competitors':
        return (
          <CompetitorOriginsPage
            locale={locale}
            state={marketState}
            onNavigate={handleSelectModule}
            onOpenCountryProfile={handleOpenCountryProfile}
          />
        );

      case 'mi_prices':
        return (
          <MarketPricesPage
            locale={locale}
            state={marketState}
            onNavigate={handleSelectModule}
            onAddPriceObservation={(obs) =>
              setMarketState((prev) => ({
                ...prev,
                prices: [obs, ...prev.prices],
                history: [
                  {
                    id: `mhist-${Date.now()}`,
                    countryId: obs.countryId,
                    actor: 'Commercial Pricing Analyst',
                    eventType: 'price_recorded',
                    summary: `Recorded ${obs.priceType} for ${obs.productName} ($${obs.normalizedUsdPerKg}/kg USD).`,
                    timestampIso: new Date().toISOString(),
                  },
                  ...prev.history,
                ],
              }))
            }
          />
        );

      case 'mi_seasonality':
        return (
          <SeasonalMarketCalendarPage
            locale={locale}
            state={marketState}
            onNavigate={handleSelectModule}
          />
        );

      case 'mi_regulations':
        return (
          <ImportRegulationsPage
            locale={locale}
            state={marketState}
            onNavigate={handleSelectModule}
            onVerifyRegulation={(regId) => {
              const today = new Date().toISOString().slice(0, 10);
              const nextDue = new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10);
              setMarketState((prev) => ({
                ...prev,
                regulations: prev.regulations.map((r) =>
                  r.id === regId
                    ? {
                        ...r,
                        verificationState: 'verified',
                        isOutdatedAlert: false,
                        lastVerifiedDate: today,
                        reviewDueDate: nextDue,
                      }
                    : r
                ),
              }));
            }}
            onAddRegulation={(reg) =>
              setMarketState((prev) => ({
                ...prev,
                regulations: [reg, ...prev.regulations],
              }))
            }
          />
        );

      case 'mi_tariffs':
        return (
          <TariffsAgreementsPage
            locale={locale}
            state={marketState}
            onNavigate={handleSelectModule}
            onToggleTariffFlag={(tariffId, flag) =>
              setMarketState((prev) => ({
                ...prev,
                tariffs: prev.tariffs.map((tr) =>
                  tr.id === tariffId ? { ...tr, [flag]: !tr[flag] } : tr
                ),
              }))
            }
          />
        );

      case 'mi_ports_routes':
        return (
          <PortsTradeRoutesPage
            locale={locale}
            state={marketState}
            onNavigate={handleSelectModule}
          />
        );

      case 'mi_reports':
        return (
          <MarketReportsPage
            locale={locale}
            state={marketState}
            onNavigate={handleSelectModule}
            onSaveNewReport={(rep) =>
              setMarketState((prev) => ({
                ...prev,
                reports: [rep, ...prev.reports],
                history: [
                  {
                    id: `mhist-${Date.now()}`,
                    countryId: rep.countryId,
                    actor: rep.preparedBy,
                    eventType: 'report_generated',
                    summary: `Generated ${rep.reportCode} (${rep.sections.length} sections).`,
                    timestampIso: new Date().toISOString(),
                  },
                  ...prev.history,
                ],
              }))
            }
            onApproveReport={(reportId, approverName) =>
              setMarketState((prev) => ({
                ...prev,
                reports: prev.reports.map((r) =>
                  r.id === reportId
                    ? {
                        ...r,
                        approvalStatus: 'approved',
                        approvedBy: approverName,
                        updatedAt: new Date().toISOString().slice(0, 10),
                      }
                    : r
                ),
              }))
            }
          />
        );

      case 'mi_sources':
        return (
          <ResearchSourcesPage
            locale={locale}
            state={marketState}
            onNavigate={handleSelectModule}
          />
        );

      case 'mi_settings':
        return (
          <MarketSettingsPage
            locale={locale}
            state={marketState}
            onNavigate={handleSelectModule}
            onUpdateSettings={(patch) =>
              setMarketState((prev) => ({
                ...prev,
                settings: { ...prev.settings, ...patch },
              }))
            }
          />
        );

      case 'sales_export_orders':
        return (
          <SalesInquiriesPage
            locale={locale}
            profiles={companyProfilesSnapshot.profiles}
            activeProfileId={companyProfilesSnapshot.activeProfileId}
            inquiries={buyerInquiries}
            loading={inquiriesLoading}
            saving={inquiriesSaving}
            hermesStatus={hermesStatus}
            dataScope={dataScope}
            initialFocusInquiryId={focusedInquiryId}
            onScopeChange={(scope) =>
              updateModuleScope('sales_export_orders', scope)
            }
            onTriggerAssistantAction={triggerAssistantAction}
            onNavigateModule={handleSelectModule}
            onCreateInquiry={handleCreateBuyerInquiry}
            onUpdateInquiry={handleUpdateBuyerInquiry}
            onInquiryReplaced={(updated) =>
              setBuyerInquiries((prev) =>
                prev.map((item) => (item.id === updated.id ? updated : item))
              )
            }
            onDeleteInquiry={handleDeleteBuyerInquiry}
          />
        );

      case 'company_settings':
        return (
          <CompanyProfileOnboardingPage
            locale={locale}
            profiles={companyProfilesSnapshot.profiles}
            activeProfile={activeCompanyProfile}
            loading={onboardingLoading}
            saving={onboardingSaving}
            serverError={onboardingError}
            hermesStatus={hermesStatus}
            dataScope={dataScope}
            onScopeChange={(scope) =>
              updateModuleScope('company_settings', scope)
            }
            onStartEmptyDraft={handleStartEmptyCompanyDraft}
            onSaveDraftStep={handleSaveCompanyDraftStep}
            onConfirmProfile={handleConfirmCompanyProfile}
            onStartOrUpdateStagedEdit={handleStartOrUpdateStagedEdit}
            onApproveStagedEdit={handleApproveStagedEdit}
            onCancelStagedEdit={handleCancelStagedEdit}
            onSelectProfile={handleSelectCompanyProfile}
            onDeleteProfile={handleDeleteCompanyProfile}
          />
        );

      case 'ai_workforce':
        return (
          <AiWorkforcePage
            locale={locale}
            hermesStatus={hermesStatus}
            dataScope={dataScope}
          />
        );

      case 'ai_skills_knowledge':
        return <AiSkillsKnowledgePage locale={locale} />;

      case 'automation_workflows':
        return <AutomationWorkflowsPage locale={locale} />;

      case 'system_configuration':
        return (
          <SystemConfigurationPage
            locale={locale}
            hermesStatus={hermesStatus}
            onStatusUpdated={(nextStatus) => setHermesStatus(nextStatus)}
          />
        );

      case 'farms_suppliers':
        return (
          <FarmsSuppliersPage
            locale={locale}
            dataScope={dataScope}
            onNavigateModule={handleSelectModule}
            onScopeChange={(scope) => updateModuleScope('farms_suppliers', scope)}
          />
        );

      case 'procurement_sourcing':
        return (
          <ProcurementSourcingPage
            locale={locale}
            dataScope={dataScope}
            onNavigateModule={handleSelectModule}
            onScopeChange={(scope) =>
              updateModuleScope('procurement_sourcing', scope)
            }
          />
        );

      case 'receiving_qc':
        return (
          <ReceivingQcPage
            locale={locale}
            dataScope={dataScope}
            onNavigateModule={handleSelectModule}
            onScopeChange={(scope) => updateModuleScope('receiving_qc', scope)}
          />
        );

      case 'packing_house_production':
        return (
          <PackingHousePage
            locale={locale}
            dataScope={dataScope}
            onNavigateModule={handleSelectModule}
            onScopeChange={(scope) =>
              updateModuleScope('packing_house_production', scope)
            }
          />
        );

      case 'inventory_warehousing':
        return (
          <InventoryWarehousingPage
            locale={locale}
            dataScope={dataScope}
            onNavigateModule={handleSelectModule}
            onScopeChange={(scope) =>
              updateModuleScope('inventory_warehousing', scope)
            }
          />
        );

      case 'export_documentation':
        return (
          <ExportDocumentationPage
            locale={locale}
            dataScope={dataScope}
            onNavigateModule={handleSelectModule}
            onScopeChange={(scope) =>
              updateModuleScope('export_documentation', scope)
            }
          />
        );

      case 'shipping_logistics':
        return (
          <ShippingLogisticsPage
            locale={locale}
            dataScope={dataScope}
            onNavigateModule={handleSelectModule}
            onScopeChange={(scope) =>
              updateModuleScope('shipping_logistics', scope)
            }
          />
        );

      case 'compliance_traceability':
        return (
          <ComplianceTraceabilityPage
            locale={locale}
            dataScope={dataScope}
            onNavigateModule={handleSelectModule}
            onScopeChange={(scope) =>
              updateModuleScope('compliance_traceability', scope)
            }
          />
        );

      case 'finance_accounting':
        return (
          <FinanceAccountingPage
            locale={locale}
            dataScope={dataScope}
            onNavigateModule={handleSelectModule}
            onScopeChange={(scope) =>
              updateModuleScope('finance_accounting', scope)
            }
          />
        );

      case 'costing_profitability':
        return (
          <CostingProfitabilityPage
            locale={locale}
            dataScope={dataScope}
            onNavigateModule={handleSelectModule}
            onScopeChange={(scope) =>
              updateModuleScope('costing_profitability', scope)
            }
          />
        );

      case 'reports_analytics':
        return (
          <ReportsAnalyticsPage
            locale={locale}
            dataScope={dataScope}
            onNavigateModule={handleSelectModule}
            onScopeChange={(scope) =>
              updateModuleScope('reports_analytics', scope)
            }
          />
        );

      case 'users_permissions':
        return (
          <UsersPermissionsPage
            locale={locale}
            dataScope={dataScope}
            onNavigateModule={handleSelectModule}
            onScopeChange={(scope) =>
              updateModuleScope('users_permissions', scope)
            }
          />
        );

      case 'audit_logs':
        return (
          <AuditLogsPage
            locale={locale}
            dataScope={dataScope}
            onNavigateModule={handleSelectModule}
            onScopeChange={(scope) => updateModuleScope('audit_logs', scope)}
          />
        );

      default:
        return (
          <ModulePlaceholderPage
            locale={locale}
            module={getModuleById(activeModuleId)}
            onReturnDashboard={() => navigateToModule('executive_dashboard')}
          />
        );
    }
  };

  const activeModuleTitle = getTranslations(locale).modules[activeModuleId].title;
  const fallbackDueDiligenceCase =
    leadState.cases.find((c) => c.id === selectedCaseId) ?? leadState.cases[0];
  const fallbackSelectedLead =
    leadState.leads.find((l) => l.id === selectedLeadId) ?? leadState.leads[0];
  const activeScope: ScopedRecordRef =
    moduleScopes[activeModuleId] ??
    (activeModuleId === 'company_settings'
      ? {
          recordType: 'company_profile',
          recordId: activeCompanyProfile?.id ?? 'no-profile',
          taskType:
            activeCompanyProfile?.status === 'draft'
              ? 'profile_start'
              : 'profile_review',
          screenName: activeModuleTitle,
          label: activeCompanyProfile
            ? activeCompanyProfile.companyName.status === 'answered' &&
              activeCompanyProfile.companyName.value
              ? activeCompanyProfile.companyName.value
              : 'Company Draft'
            : 'Company Profile',
          exporterProfileId:
            activeCompanyProfile?.status === 'confirmed'
              ? activeCompanyProfile.id
              : null,
        }
      : activeModuleId === 'sales_export_orders'
        ? {
            recordType: 'buyer_inquiry',
            recordId: 'new-inquiry',
            taskType: 'inquiry_assist',
            screenName: activeModuleTitle,
            label: activeModuleTitle,
            exporterProfileId:
              companyProfilesSnapshot.profiles.find(
                (p) => p.status === 'confirmed'
              )?.id ?? null,
          }
        : activeModuleId === 'lg_due_diligence' ||
            activeModuleId === 'buyer_due_diligence'
          ? (() => {
              const fallbackDdCompany = fallbackDueDiligenceCase
                ? leadState.companies.find(
                    (c) => c.id === fallbackDueDiligenceCase.buyerCompanyId
                  )?.legalName ??
                  leadState.leads.find(
                    (l) => l.id === fallbackDueDiligenceCase.leadId
                  )?.companyName ??
                  fallbackDueDiligenceCase.caseNumber
                : '';
              return {
                recordType: 'workspace' as const,
                recordId: fallbackDueDiligenceCase?.id ?? 'dd-workspace',
                taskType: 'workspace_assist' as const,
                screenName: activeModuleTitle,
                label: fallbackDueDiligenceCase
                  ? `${fallbackDueDiligenceCase.caseNumber} · ${fallbackDdCompany}`
                  : activeModuleTitle,
                openDraftSnapshot: fallbackDueDiligenceCase
                  ? {
                      caseNumber: fallbackDueDiligenceCase.caseNumber,
                      companyName: fallbackDdCompany,
                      overallRiskLevel:
                        fallbackDueDiligenceCase.riskAssessment.overallRiskLevel,
                      status: fallbackDueDiligenceCase.status,
                    }
                  : null,
              };
            })()
          : activeModuleId === 'lg_buyer_profile' && fallbackSelectedLead
            ? {
                recordType: 'workspace',
                recordId: fallbackSelectedLead.id,
                taskType: 'workspace_assist',
                screenName: activeModuleTitle,
                label: `${fallbackSelectedLead.leadCode} · ${fallbackSelectedLead.companyName}`,
                openDraftSnapshot: {
                  leadCode: fallbackSelectedLead.leadCode,
                  companyName: fallbackSelectedLead.companyName,
                  country: fallbackSelectedLead.country,
                  riskLevel: fallbackSelectedLead.riskLevel,
                },
              }
            : {
                recordType: 'workspace',
                recordId: activeModuleId,
                taskType: 'workspace_assist',
                screenName: activeModuleTitle,
                label: activeModuleTitle,
              });

  return (
    <AppShell
      locale={locale}
      theme={theme}
      onToggleTheme={() =>
        setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))
      }
      activeModuleId={activeModuleId}
      sidebarCollapsed={sidebarCollapsed}
      mobileMenuOpen={mobileMenuOpen}
      companies={companies}
      activeCompany={activeCompany}
      branches={branches}
      activeBranchId={activeBranchId}
      currency={currency}
      globalSearch={globalSearch}
      notifications={notifications}
      assistantOpen={assistantOpen}
      activeScope={activeScope}
      hermesStatus={hermesStatus}
      hermesChecking={hermesChecking}
      hermesVerifyingControls={hermesVerifyingControls}
      dataScope={dataScope}
      pendingAssistantAction={pendingAssistantAction}
      onToggleAssistant={() => setAssistantOpen((v) => !v)}
      onCloseAssistant={() => setAssistantOpen(false)}
      onRefreshHermesStatus={handleRefreshHermesStatus}
      onVerifyHermesControls={handleVerifyHermesControls}
      onChangeDataScope={setDataScope}
      onApplyEditedProposal={handleApplyEditedProposal}
      onAcceptReplySuggestion={handleAcceptReplySuggestion}
      onProposalApplied={(payload) => {
        if (payload.updatedInquiry) {
          const updated = payload.updatedInquiry;
          setBuyerInquiries((prev) =>
            prev.map((item) => (item.id === updated.id ? updated : item))
          );
        }
        if (payload.createdInquiry) {
          const created = payload.createdInquiry;
          setBuyerInquiries((prev) =>
            prev.some((item) => item.id === created.id)
              ? prev
              : [created, ...prev]
          );
        }
        if (payload.updatedProfileSnapshot) {
          setCompanyProfilesSnapshot(payload.updatedProfileSnapshot);
          writeCachedCompanyProfiles(payload.updatedProfileSnapshot);
        }
        if (payload.createdProduct) {
          const prod = payload.createdProduct;
          const nowIso = new Date().toISOString();
          setProductState((prev) => {
            if (prev.products.some((p) => p.id === prod.id)) {
              return prev;
            }
            return {
              ...prev,
              products: [prod, ...prev.products],
              history: [
                {
                  id: `phist-${Date.now()}`,
                  tenantId: prod.tenantId,
                  productId: prod.id,
                  entityType: 'product',
                  entityId: prod.id,
                  action: 'PRODUCT_CREATED',
                  actor: 'AI Assistant Proposal (Confirmed)',
                  summary: `Created ${prod.internalCode} (${prod.name}) from AI Assistant proposal.`,
                  timestampIso: nowIso,
                },
                ...prev.history,
              ],
            };
          });
        }
        if (payload.createdLead && payload.createdCompany) {
          const newLead = payload.createdLead;
          const newCompany = payload.createdCompany;
          const newAct = payload.createdLeadActivity;
          setLeadState((prev) => ({
            ...prev,
            companies: prev.companies.some((c) => c.id === newCompany.id)
              ? prev.companies
              : [newCompany, ...prev.companies],
            leads: prev.leads.some((l) => l.id === newLead.id)
              ? prev.leads
              : [newLead, ...prev.leads],
            activities:
              newAct && !prev.activities.some((a) => a.id === newAct.id)
                ? [newAct, ...prev.activities]
                : prev.activities,
          }));
          setSelectedLeadId(newLead.id);
        }
        if (payload.createdTask) {
          window.dispatchEvent(new CustomEvent('smart-ai-trader:workflow-updated'));
        }
      }}
      onToggleSidebarCollapse={() => setSidebarCollapsed((v) => !v)}
      onSetMobileMenuOpen={setMobileMenuOpen}
      onSelectModule={handleSelectModule}
      onChangeLocale={setLocale}
      onChangeCompany={handleChangeCompany}
      onChangeBranch={setActiveBranchId}
      onChangeCurrency={setCurrency}
      onChangeGlobalSearch={setGlobalSearch}
      onMarkAllNotificationsRead={() =>
        setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
      }
    >
      <div key={activeCompany.id}>{renderModuleContent()}</div>
    </AppShell>
  );
}
