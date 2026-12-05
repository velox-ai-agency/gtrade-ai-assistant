import {
  AlertCircle,
  Ban,
  Building2,
  CheckCircle2,
  ExternalLink,
  GitCompare,
  Loader2,
  PlusCircle,
  RotateCcw,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { BUYER_CATEGORIES_ORDER } from '../../data/sampleLeadData';
import { getTranslations } from '../../i18n';
import { formatCurrencyValue } from '../../lib/utils';
import {
  DiscoveredBuyerCandidateItem,
  discoverBuyersRequest,
} from '../../services/hermesStatusService';
import {
  filterDiscoveryLeads,
  LeadIntelligenceState,
} from '../../services/leadIntelligenceService';
import { CurrencyCode, Locale } from '../../types/domain';
import { DataClassificationMode, ScopedRecordRef } from '../../types/hermes';
import {
  BuyerCompany,
  DiscoverySearchFilters,
  Lead,
} from '../../types/leadIntelligence';
import { ModuleId } from '../../types/navigation';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { DataTable, DataTableColumn } from '../ui/data-table';
import { ConfirmDialog } from '../ui/dialog';
import { FormField } from '../ui/form-field';
import { Input } from '../ui/input';
import { Select } from '../ui/select';
import { StatusBadge } from '../ui/status-badge';
import { LeadModuleShell, RiskIndicator } from './LeadModuleShell';

interface DiscoverBuyersPageProps {
  locale: Locale;
  currency: CurrencyCode;
  dataScope?: DataClassificationMode;
  state: LeadIntelligenceState;
  presetFilter?: { country?: string; product?: string; opportunityTitle?: string } | null;
  onNavigate: (moduleId: ModuleId) => void;
  onViewCompany: (leadId: string) => void;
  onStartDueDiligence: (leadId: string) => void;
  onBulkStartDueDiligence: (leadIds: string[]) => void;
  onMarkIrrelevant: (leadId: string, irrelevant: boolean) => void;
  onAddNewLeadRecord: (input: {
    legalName: string;
    country: string;
    regionOrCity: string;
    buyerType: Lead['buyerType'];
    product: string;
    variety: string;
    estimatedPurchasingPotentialUsd: number;
  }) => void;
  onAddDiscoveredCandidate?: (
    candidate: DiscoveredBuyerCandidateItem
  ) => Promise<string>;
  onScopeChange?: (scope: ScopedRecordRef) => void;
}

const DEFAULT_FILTERS: DiscoverySearchFilters = {
  query: '',
  country: 'all',
  regionOrCity: '',
  product: 'all',
  variety: 'all',
  buyerType: 'all',
  targetMarket: 'all',
  companySize: 'all',
  importActivity: 'all',
  minPurchasingPotentialUsd: '',
  certification: 'all',
};

export function DiscoverBuyersPage({
  locale,
  currency,
  dataScope = 'test_data',
  state,
  presetFilter,
  onNavigate,
  onViewCompany,
  onStartDueDiligence,
  onBulkStartDueDiligence,
  onMarkIrrelevant,
  onAddNewLeadRecord,
  onAddDiscoveredCandidate,
  onScopeChange,
}: DiscoverBuyersPageProps) {
  const t = getTranslations(locale);
  const [filters, setFilters] = useState<DiscoverySearchFilters>(() => ({
    ...DEFAULT_FILTERS,
    country: presetFilter?.country || 'all',
    product: presetFilter?.product || 'all',
  }));

  useEffect(() => {
    if (presetFilter?.country || presetFilter?.product) {
      setFilters((prev) => ({
        ...prev,
        country: presetFilter.country || prev.country,
        product: presetFilter.product || prev.product,
      }));
    }
  }, [presetFilter]);

  const [selectedLeadIds, setSelectedLeadIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

  // AI Discovery Search state
  const [aiQuery, setAiQuery] = useState('');
  const [searchingAi, setSearchingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiSummary, setAiSummary] = useState<string | null>(null);
  const [aiProvenanceNote, setAiProvenanceNote] = useState<string | null>(null);
  const [aiCandidates, setAiCandidates] = useState<DiscoveredBuyerCandidateItem[]>([]);
  const [aiSources, setAiSources] = useState<Array<{ title: string; uri: string }>>([]);
  const [addedMap, setAddedMap] = useState<Record<string, string>>({});
  const [addingCandidateKey, setAddingCandidateKey] = useState<string | null>(null);
  const [addingAll, setAddingAll] = useState(false);

  const [newCompanyName, setNewCompanyName] = useState('');
  const [newCountry, setNewCountry] = useState('Netherlands');
  const [newCity, setNewCity] = useState('Rotterdam');
  const [newBuyerType, setNewBuyerType] = useState<Lead['buyerType']>('fresh_produce_importer');
  const [newProduct, setNewProduct] = useState(
    state.settings.productCatalog[0]?.name ?? 'Fresh Oranges'
  );
  const [newVariety, setNewVariety] = useState(
    state.settings.productCatalog[0]?.varieties[0] ?? 'Valencia'
  );
  const [newPotential, setNewPotential] = useState('650000');

  const countries = Array.from(
    new Set(state.companies.map((c) => c.registrationCountry))
  ).sort();
  const targetMarkets = Array.from(
    new Set(state.companies.flatMap((c) => c.targetMarkets))
  ).sort();
  const certifications = Array.from(
    new Set(state.companies.flatMap((c) => c.certificationsRequired))
  ).sort();

  const selectedProductCatalog = state.settings.productCatalog.find(
    (p) => p.name === filters.product
  );
  const availableVarieties = selectedProductCatalog
    ? selectedProductCatalog.varieties
    : Array.from(
        new Set(state.settings.productCatalog.flatMap((p) => p.varieties))
      );

  const results = filterDiscoveryLeads(state.leads, state.companies, filters);

  const onScopeChangeRef = useRef(onScopeChange);
  onScopeChangeRef.current = onScopeChange;

  // Sync active filters/criteria to global AI Side Assistant scope
  useEffect(() => {
    if (!onScopeChangeRef.current) return;
    onScopeChangeRef.current({
      recordType: 'workspace',
      recordId: 'lg_discover',
      taskType: 'workspace_assist',
      screenName: t.modules.lg_discover.title,
      label:
        filters.country !== 'all' || filters.product !== 'all'
          ? `${t.modules.lg_discover.title} (${[
              filters.product !== 'all' ? filters.product : '',
              filters.country !== 'all' ? filters.country : '',
            ]
              .filter(Boolean)
              .join(' · ')})`
          : t.modules.lg_discover.title,
      openDraftSnapshot: {
        screen: 'DiscoverBuyers',
        activeFilters: filters,
        aiSearchQuery: aiQuery.trim() || null,
        matchingExistingLeads: results.length,
        totalDatabaseLeads: state.leads.length,
      },
    });
  }, [
    t.modules.lg_discover.title,
    filters,
    aiQuery,
    results.length,
    state.leads.length,
  ]);

  const toggleSelection = (leadId: string) => {
    setSelectedLeadIds((prev) =>
      prev.includes(leadId) ? prev.filter((id) => id !== leadId) : [...prev, leadId]
    );
  };

  const selectedPairs: Array<{ lead: Lead; company: BuyerCompany }> = results.filter((r) =>
    selectedLeadIds.includes(r.lead.id)
  );

  const handleCreateLead = () => {
    if (!newCompanyName.trim()) return;
    onAddNewLeadRecord({
      legalName: newCompanyName.trim(),
      country: newCountry.trim() || 'Egypt',
      regionOrCity: newCity.trim() || 'Main Port',
      buyerType: newBuyerType,
      product: newProduct,
      variety: newVariety,
      estimatedPurchasingPotentialUsd: Number(newPotential) || 250000,
    });
    setNewCompanyName('');
    setAddOpen(false);
  };

  const handleRunAiDiscovery = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (searchingAi) return;
    setSearchingAi(true);
    setAiError(null);
    try {
      const response = await discoverBuyersRequest({
        query: aiQuery.trim() || filters.query.trim() || undefined,
        country: filters.country,
        regionOrCity: filters.regionOrCity.trim() || undefined,
        product: filters.product,
        variety: filters.variety,
        buyerType: filters.buyerType,
        targetMarket: filters.targetMarket,
        dataScope,
        limit: 5,
      });
      setAiSummary(response.searchSummary);
      setAiProvenanceNote(response.provenanceNote);
      setAiCandidates(response.candidates);
      setAiSources(response.groundingSources ?? []);
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : locale === 'ar'
            ? 'تعذر البحث الذكي عن مشترين حالياً.'
            : 'AI buyer discovery is unavailable right now.'
      );
    } finally {
      setSearchingAi(false);
    }
  };

  const candidateKey = (c: DiscoveredBuyerCandidateItem) =>
    `${c.legalName.toLowerCase()}::${c.country.toLowerCase()}`;

  const isCandidateInDb = (c: DiscoveredBuyerCandidateItem) =>
    Boolean(addedMap[candidateKey(c)]) ||
    c.alreadyInDatabase ||
    state.companies.some(
      (existing) =>
        existing.legalName.trim().toLowerCase() === c.legalName.trim().toLowerCase() &&
        existing.registrationCountry.trim().toLowerCase() ===
          c.country.trim().toLowerCase()
    );

  const handleAddDiscovered = async (
    candidate: DiscoveredBuyerCandidateItem,
    startDdAfter = false
  ) => {
    const key = candidateKey(candidate);
    if (addingCandidateKey || isCandidateInDb(candidate)) return;
    setAddingCandidateKey(key);
    setAiError(null);
    try {
      if (onAddDiscoveredCandidate) {
        const newLeadId = await onAddDiscoveredCandidate(candidate);
        setAddedMap((prev) => ({ ...prev, [key]: newLeadId }));
        if (startDdAfter && newLeadId) {
          onStartDueDiligence(newLeadId);
        }
      } else {
        onAddNewLeadRecord({
          legalName: candidate.legalName,
          country: candidate.country,
          regionOrCity: candidate.regionOrCity,
          buyerType: candidate.buyerType,
          product: candidate.products[0] ?? 'Fresh Oranges',
          variety: candidate.varieties[0] ?? 'Export Grade',
          estimatedPurchasingPotentialUsd:
            candidate.estimatedPurchasingPotentialUsd ?? 300000,
        });
        setAddedMap((prev) => ({ ...prev, [key]: 'added' }));
      }
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : 'Unable to add discovered buyer candidate.'
      );
    } finally {
      setAddingCandidateKey(null);
    }
  };

  const handleAddAllNewCandidates = async () => {
    const pending = aiCandidates.filter((c) => !isCandidateInDb(c));
    if (pending.length === 0 || addingAll) return;
    setAddingAll(true);
    setAiError(null);
    try {
      for (const candidate of pending) {
        const key = candidateKey(candidate);
        if (onAddDiscoveredCandidate) {
          const newLeadId = await onAddDiscoveredCandidate(candidate);
          setAddedMap((prev) => ({ ...prev, [key]: newLeadId }));
        }
      }
    } catch (err) {
      setAiError(
        err instanceof Error ? err.message : 'Unable to add some candidates.'
      );
    } finally {
      setAddingAll(false);
    }
  };

  const unaddedCount = aiCandidates.filter((c) => !isCandidateInDb(c)).length;

  const columns: DataTableColumn<{ lead: Lead; company: BuyerCompany }>[] = [
    {
      id: 'select',
      hideOnMobile: true,
      header: (
        <input
          type="checkbox"
          aria-label="Select all discovered buyers"
          checked={
            results.length > 0 &&
            results.every((r) => selectedLeadIds.includes(r.lead.id))
          }
          onChange={(e) =>
            setSelectedLeadIds(
              e.target.checked ? results.map((r) => r.lead.id) : []
            )
          }
        />
      ),
      render: ({ lead }) => (
        <input
          type="checkbox"
          checked={selectedLeadIds.includes(lead.id)}
          onChange={() => toggleSelection(lead.id)}
          aria-label={`Select ${lead.companyName}`}
        />
      ),
    },
    {
      id: 'company',
      header: locale === 'ar' ? 'الشركة والدولة' : 'Company & Country',
      render: ({ lead, company }) => {
        const isAiUnverified =
          lead.dueDiligenceStatus === 'not_started' &&
          (lead.leadSourceName.toLowerCase().includes('ai') ||
            company.businessActivity.provenance === 'ai_inference');
        return (
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onViewCompany(lead.id)}
                className="text-start font-semibold text-[var(--text-primary)] hover:text-[var(--primary)] hover:underline"
              >
                {company.legalName}
              </button>
              {isAiUnverified && (
                <StatusBadge
                  status="review"
                  label={t.dashboard.decisions.unverifiedTag}
                />
              )}
            </div>
            <div className="type-caption text-[var(--text-muted)]">
              {company.regionOrCity}, {company.registrationCountry} · {company.companySize}
            </div>
          </div>
        );
      },
    },
    {
      id: 'buyerType',
      header: locale === 'ar' ? 'فئة المشتري' : 'Buyer Type',
      render: ({ company }) => (
        <div>
          <div className="text-[var(--text-primary)]">{t.leadIntel.buyerCategories[company.buyerType]}</div>
          <div className="type-caption text-[var(--text-muted)]">
            {company.certificationsRequired.slice(0, 2).join(', ') || '—'}
          </div>
        </div>
      ),
    },
    {
      id: 'products',
      header: locale === 'ar' ? 'المنتجات والأصناف' : 'Products & Varieties',
      render: ({ lead }) => (
        <div>
          <div className="text-[var(--text-primary)]">{lead.productInterests.join(', ')}</div>
          <div className="type-caption text-[var(--text-muted)]">
            {lead.productVarieties.join(', ')}
          </div>
        </div>
      ),
    },
    {
      id: 'potential',
      header: locale === 'ar' ? 'القدرة التقديرية' : 'Est. Potential',
      align: 'end',
      cellClassName: 'font-mono type-caption font-semibold',
      render: ({ company }) =>
        company.estimatedPurchasingPotentialUsd
          ? formatCurrencyValue(company.estimatedPurchasingPotentialUsd, currency)
          : 'Unknown',
    },
    {
      id: 'riskStatus',
      header: locale === 'ar' ? 'المخاطر والتأهيل' : 'Risk & Status',
      render: ({ lead }) => (
        <div className="flex flex-col items-start gap-1">
          <RiskIndicator level={lead.riskLevel} locale={locale} />
          <span className="type-caption text-[var(--text-muted)]">
            {t.leadIntel.caseStatuses[lead.dueDiligenceStatus]}
          </span>
        </div>
      ),
    },
  ];

  return (
    <LeadModuleShell
      locale={locale}
      activeSubId="lg_discover"
      title={t.modules.lg_discover.title}
      subtitle={t.modules.lg_discover.shortDesc}
      onNavigate={onNavigate}
      actions={
        <Button variant="secondary" size="sm" onClick={() => setAddOpen(true)}>
          <PlusCircle className="h-3.5 w-3.5" />
          <span>{locale === 'ar' ? 'إضافة مشتري يدوياً' : 'Add Manual Buyer'}</span>
        </Button>
      }
    >
      {/* Clean AI Buyer Discovery Bar */}
      <Card>
        <CardHeader className="py-4">
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[var(--primary)]" />
            <span>
              {locale === 'ar'
                ? 'البحث الذكي عن عملاء ومستوردين جدد'
                : 'Find New Buyers with AI'}
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 pt-0">
          <form
            onSubmit={(e) => void handleRunAiDiscovery(e)}
            className="flex flex-col gap-2 sm:flex-row"
          >
            <Input
              value={aiQuery}
              onChange={(e) => setAiQuery(e.target.value)}
              data-testid="ai-discover-query-input"
              placeholder={
                locale === 'ar'
                  ? 'مثال: مستوردو ثوم وبصل طازج في هولندا وألمانيا، أو سلاسل سوبرماركت في الخليج...'
                  : 'e.g., Fresh garlic & onion importers in Rotterdam or supermarkets in UAE...'
              }
              className="flex-1"
            />
            <Button
              type="submit"
              variant="primary"
              size="default"
              disabled={searchingAi}
              data-testid="ai-discover-run-btn"
              className="whitespace-nowrap shrink-0"
            >
              {searchingAi ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Search className="h-4 w-4" />
              )}
              <span>
                {searchingAi
                  ? locale === 'ar'
                    ? 'جارٍ البحث...'
                    : 'Discovering...'
                  : locale === 'ar'
                    ? 'ابحث بالذكاء الاصطناعي'
                    : 'Search New Leads'}
              </span>
            </Button>
          </form>

          {aiError && (
            <div
              role="alert"
              className="flex items-center justify-between gap-2 rounded-[var(--radius-base)] border border-[var(--status-critical-border)] bg-[var(--status-critical-bg)] px-3 py-2 type-caption text-[var(--status-critical-fg)]"
            >
              <span className="flex items-center gap-1.5">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{aiError}</span>
              </span>
              <button
                type="button"
                onClick={() => setAiError(null)}
                className="hover:opacity-75"
                aria-label="Dismiss error"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {aiCandidates.length > 0 && (
            <div className="space-y-3 rounded-[var(--radius-base)] border border-[var(--primary-tint-border)] bg-[var(--primary-tint)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge
                      status="suggestion"
                      label={t.dashboard.decisions.kindLabels.suggestion}
                    />
                    <span className="type-body font-semibold text-[var(--text-primary)]">
                      {aiSummary}
                    </span>
                  </div>
                  {aiProvenanceNote && (
                    <div className="type-caption font-medium text-[var(--status-review-fg)]">
                      {aiProvenanceNote}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {unaddedCount > 0 && (
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={addingAll || Boolean(addingCandidateKey)}
                      onClick={() => void handleAddAllNewCandidates()}
                      data-testid="ai-discover-add-all-btn"
                    >
                      <PlusCircle className="h-3.5 w-3.5" />
                      <span>
                        {addingAll
                          ? locale === 'ar'
                            ? 'جارٍ الإضافة...'
                            : 'Adding...'
                          : locale === 'ar'
                            ? `إضافة الكل (${unaddedCount})`
                            : `Add All New (${unaddedCount})`}
                      </span>
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setAiCandidates([]);
                      setAiSummary(null);
                      setAiSources([]);
                    }}
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {aiCandidates.map((cand) => {
                  const key = candidateKey(cand);
                  const alreadyAdded = isCandidateInDb(cand);
                  const isBusy = addingCandidateKey === key;

                  return (
                    <div
                      key={key}
                      data-testid={`ai-candidate-card-${cand.legalName}`}
                      className="flex flex-col justify-between gap-3 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="type-body font-semibold text-[var(--text-primary)]">
                            {cand.legalName}
                          </div>
                          <StatusBadge
                            status="review"
                            label={locale === 'ar' ? 'مرشح غير موثق' : 'Unverified Lead'}
                          />
                        </div>
                        <div className="type-caption text-[var(--text-muted)]">
                          {cand.regionOrCity}, {cand.country} ·{' '}
                          {t.leadIntel.buyerCategories[cand.buyerType]} ·{' '}
                          <span className="font-mono tabular-nums">
                            {cand.estimatedPurchasingPotentialUsd
                              ? formatCurrencyValue(
                                  cand.estimatedPurchasingPotentialUsd,
                                  currency
                                )
                              : 'Unknown'}
                          </span>
                        </div>
                        <div className="type-caption font-medium text-[var(--text-primary)]">
                          {cand.products.join(', ')}
                        </div>
                        <p className="type-caption text-[var(--text-secondary)] leading-relaxed">
                          {cand.rationale}
                        </p>
                        {(cand.website || cand.sourceUrl) && (
                          <div className="flex flex-wrap items-center gap-3 pt-0.5 type-caption">
                            {cand.website && (
                              <a
                                href={cand.website}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-[var(--primary)] hover:underline"
                              >
                                <span>{locale === 'ar' ? 'الموقع' : 'Website'}</span>
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                            {cand.sourceUrl && (
                              <a
                                href={cand.sourceUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-[var(--text-secondary)] hover:underline"
                              >
                                <span>{locale === 'ar' ? 'المصدر' : 'Source'}</span>
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {alreadyAdded ? (
                          <StatusBadge
                            status="verified"
                            label={locale === 'ar' ? 'مضاف إلى قاعدة العملاء' : 'Added to Leads'}
                          />
                        ) : (
                          <>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={isBusy || addingAll}
                              onClick={() => void handleAddDiscovered(cand, false)}
                            >
                              <PlusCircle className="h-3.5 w-3.5" />
                              <span>
                                {isBusy
                                  ? locale === 'ar'
                                    ? 'جارٍ الحفظ...'
                                    : 'Adding...'
                                  : locale === 'ar'
                                    ? 'إضافة للعملاء'
                                    : 'Add to Leads'}
                              </span>
                            </Button>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              disabled={isBusy || addingAll}
                              onClick={() => void handleAddDiscovered(cand, true)}
                            >
                              <ShieldAlert className="h-3.5 w-3.5" />
                              <span>
                                {locale === 'ar'
                                  ? 'إضافة وبدء الفحص'
                                  : 'Add & Start DD'}
                              </span>
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {aiSources.length > 0 && (
                <div className="border-t border-[var(--border-subtle)] pt-2 type-caption text-[var(--text-muted)]">
                  <span className="font-semibold text-[var(--text-secondary)]">
                    {locale === 'ar' ? 'مصادر الويب: ' : 'Grounded web sources: '}
                  </span>
                  {aiSources.slice(0, 5).map((src, idx) => (
                    <span key={`${src.uri}-${idx}`}>
                      {idx > 0 ? ' · ' : ''}
                      <a
                        href={src.uri}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[var(--primary)] hover:underline"
                      >
                        {src.title}
                      </a>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Compact Search & Progressive Filter Bar */}
      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5 items-center">
            <div className="relative lg:col-span-2">
              <Search className="pointer-events-none absolute top-3 start-3 h-4 w-4 text-[var(--text-muted)]" />
              <Input
                value={filters.query}
                onChange={(e) => setFilters({ ...filters, query: e.target.value })}
                placeholder={
                  locale === 'ar'
                    ? 'بحث باسم الشركة، المدينة، المنتج...'
                    : 'Search company, city, commodity...'
                }
                className="ps-9"
              />
            </div>

            <Select
              value={filters.country}
              onChange={(e) => setFilters({ ...filters, country: e.target.value })}
              aria-label="Filter by Country"
            >
              <option value="all">{locale === 'ar' ? 'كل الدول' : 'All Countries'}</option>
              {countries.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>

            <Select
              value={filters.product}
              onChange={(e) =>
                setFilters({ ...filters, product: e.target.value, variety: 'all' })
              }
              aria-label="Filter by Product"
            >
              <option value="all">
                {locale === 'ar' ? 'كل المنتجات' : 'All Products'}
              </option>
              {state.settings.productCatalog
                .filter((p) => p.active)
                .map((p) => (
                  <option key={p.id} value={p.name}>
                    {p.name}
                  </option>
                ))}
            </Select>

            <div className="flex items-center justify-end gap-2">
              <Button
                type="button"
                variant={showAdvancedFilters ? 'secondary' : 'ghost'}
                size="sm"
                onClick={() => setShowAdvancedFilters((v) => !v)}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>{locale === 'ar' ? 'فلاتر إضافية' : 'More Filters'}</span>
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setFilters(DEFAULT_FILTERS)}
                title={t.common.reset}
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>

          {showAdvancedFilters && (
            <div className="grid grid-cols-1 gap-2.5 border-t border-[var(--border-subtle)] pt-3 sm:grid-cols-2 lg:grid-cols-4">
              <Input
                value={filters.regionOrCity}
                onChange={(e) => setFilters({ ...filters, regionOrCity: e.target.value })}
                placeholder={locale === 'ar' ? 'الإقليم أو المدينة...' : 'Region / City...'}
              />

              <Select
                value={filters.variety}
                onChange={(e) => setFilters({ ...filters, variety: e.target.value })}
                aria-label="Filter by Variety"
              >
                <option value="all">{locale === 'ar' ? 'كل الأصناف' : 'All Varieties'}</option>
                {availableVarieties.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </Select>

              <Select
                value={filters.buyerType}
                onChange={(e) =>
                  setFilters({
                    ...filters,
                    buyerType: e.target.value as DiscoverySearchFilters['buyerType'],
                  })
                }
                aria-label="Filter by Buyer Type"
              >
                <option value="all">
                  {locale === 'ar' ? 'كل فئات المشترين' : 'All Buyer Types'}
                </option>
                {BUYER_CATEGORIES_ORDER.map((cat) => (
                  <option key={cat} value={cat}>
                    {t.leadIntel.buyerCategories[cat]}
                  </option>
                ))}
              </Select>

              <Select
                value={filters.targetMarket}
                onChange={(e) => setFilters({ ...filters, targetMarket: e.target.value })}
                aria-label="Filter by Target Market"
              >
                <option value="all">{locale === 'ar' ? 'كل الأسواق المستهدفة' : 'All Target Markets'}</option>
                {targetMarkets.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </Select>

              <Select
                value={filters.companySize}
                onChange={(e) =>
                  setFilters({
                    ...filters,
                    companySize: e.target.value as DiscoverySearchFilters['companySize'],
                  })
                }
                aria-label="Filter by Company Size"
              >
                <option value="all">{locale === 'ar' ? 'كل أحجام الشركات' : 'All Company Sizes'}</option>
                <option value="small">Small</option>
                <option value="medium">Medium</option>
                <option value="large">Large</option>
                <option value="enterprise">Enterprise</option>
              </Select>

              <Select
                value={filters.importActivity}
                onChange={(e) =>
                  setFilters({
                    ...filters,
                    importActivity: e.target.value as DiscoverySearchFilters['importActivity'],
                  })
                }
                aria-label="Filter by Import Activity"
              >
                <option value="all">{locale === 'ar' ? 'كل مستويات الاستيراد' : 'All Import Activity'}</option>
                <option value="high">High Import Activity</option>
                <option value="moderate">Moderate Import Activity</option>
                <option value="occasional">Occasional</option>
                <option value="unknown">Unknown</option>
              </Select>

              <Input
                type="number"
                min="0"
                value={filters.minPurchasingPotentialUsd}
                onChange={(e) =>
                  setFilters({ ...filters, minPurchasingPotentialUsd: e.target.value })
                }
                placeholder={
                  locale === 'ar'
                    ? 'الحد الأدنى للقوة الشرائية ($)...'
                    : 'Min Potential (USD)...'
                }
              />

              <Select
                value={filters.certification}
                onChange={(e) => setFilters({ ...filters, certification: e.target.value })}
                aria-label="Filter by Certification"
              >
                <option value="all">{locale === 'ar' ? 'كل الشهادات المطلوبة' : 'All Certifications'}</option>
                {certifications.map((cert) => (
                  <option key={cert} value={cert}>
                    {cert}
                  </option>
                ))}
              </Select>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Contextual Multi-Select Action Bar */}
      {selectedLeadIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-4 py-2.5 type-caption">
          <span className="font-semibold text-[var(--text-primary)] tabular-nums">
            {locale === 'ar'
              ? `تم تحديد ${selectedLeadIds.length} عميل`
              : `${selectedLeadIds.length} buyers selected`}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {selectedPairs.length >= 2 && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setCompareOpen(true)}
              >
                <GitCompare className="h-3.5 w-3.5" />
                <span>
                  {locale === 'ar'
                    ? `مقارنة (${selectedPairs.length})`
                    : `Compare (${selectedPairs.length})`}
                </span>
              </Button>
            )}
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                onBulkStartDueDiligence(selectedLeadIds);
                setSelectedLeadIds([]);
              }}
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              <span>
                {locale === 'ar'
                  ? `بدء فحص جماعي (${selectedLeadIds.length})`
                  : `Start Due Diligence (${selectedLeadIds.length})`}
              </span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setSelectedLeadIds([])}
            >
              {locale === 'ar' ? 'إلغاء التحديد' : 'Clear'}
            </Button>
          </div>
        </div>
      )}

      {/* Results Table (Desktop sticky table -> Mobile cards) */}
      <Card className="overflow-hidden">
        <CardContent className="p-0">
          <DataTable
            data={results}
            columns={columns}
            getRowKey={({ lead }) => lead.id}
            rowClassName={({ lead }) => (lead.markedIrrelevant ? 'opacity-55' : undefined)}
            actionsHeader={locale === 'ar' ? 'الإجراءات' : 'Actions'}
            emptyTitle={
              locale === 'ar'
                ? 'لا توجد شركات مطابقة للفلاتر الحالية'
                : 'No buyer records match these discovery filters'
            }
            emptyDescription={
              locale === 'ar'
                ? 'عدّل معايير البحث أو استخدم البحث الذكي أعلاه لاكتشاف مشترين جدد.'
                : 'Adjust filter criteria, run AI buyer discovery above, or add a manual buyer record.'
            }
            emptyActionLabel={t.common.reset}
            onEmptyAction={() => setFilters(DEFAULT_FILTERS)}
            renderRowActions={({ lead }) => (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onViewCompany(lead.id)}
                >
                  <Building2 className="h-3.5 w-3.5" />
                  <span>{locale === 'ar' ? 'عرض' : 'View'}</span>
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onStartDueDiligence(lead.id)}
                >
                  <ShieldAlert className="h-3.5 w-3.5" />
                  <span>{locale === 'ar' ? 'فحص' : 'Due Diligence'}</span>
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onMarkIrrelevant(lead.id, !lead.markedIrrelevant)}
                  title={locale === 'ar' ? 'تحديد كغير مطابق' : 'Mark irrelevant'}
                >
                  <Ban className="h-3.5 w-3.5" />
                </Button>
              </>
            )}
          />
        </CardContent>
      </Card>

      {/* Compare Companies Dialog */}
      <ConfirmDialog
        open={compareOpen}
        title={locale === 'ar' ? 'مقارنة الشركات المختارة' : 'Compare Selected Buyer Companies'}
        description={
          locale === 'ar'
            ? 'مقارنة جانبية بين الملاءمة التجارية ومستوى المخاطر والقدرة الشرائية التقديرية.'
            : 'Side-by-side comparison of commercial fit, risk profile, and estimated demand (Demo).'
        }
        confirmLabel={t.common.close}
        onConfirm={() => setCompareOpen(false)}
        onCancel={() => setCompareOpen(false)}
      >
        <div className="max-h-72 overflow-y-auto divide-y divide-[var(--border-subtle)] rounded-[var(--radius-base)] border border-[var(--border-subtle)]">
          {selectedPairs.map(({ lead, company }) => (
            <div key={lead.id} className="p-3 type-caption space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[var(--text-primary)]">{company.legalName}</span>
                <RiskIndicator level={lead.riskLevel} locale={locale} />
              </div>
              <div className="text-[var(--text-muted)]">
                {company.registrationCountry} · {t.leadIntel.buyerCategories[company.buyerType]} ·{' '}
                {company.estimatedPurchasingPotentialUsd
                  ? formatCurrencyValue(company.estimatedPurchasingPotentialUsd, currency)
                  : 'Unknown'}
              </div>
              <div className="text-[var(--text-secondary)]">
                {lead.productInterests.join(', ')} · {company.certificationsRequired.join(', ')}
              </div>
            </div>
          ))}
        </div>
      </ConfirmDialog>

      {/* Add Manual Buyer Record Dialog */}
      <ConfirmDialog
        open={addOpen}
        title={locale === 'ar' ? 'إضافة سجل مشترٍ جديد (يدوي)' : 'Add Manual Buyer Record'}
        description={
          locale === 'ar'
            ? 'أضف شركة مستوردة جديدة إلى قاعدة العملاء المحتملين لبدء البحث والفحص.'
            : 'Registers an unverified manual entry in the lead database.'
        }
        confirmLabel={t.common.save}
        cancelLabel={t.common.cancel}
        onConfirm={handleCreateLead}
        onCancel={() => setAddOpen(false)}
      >
        <div className="space-y-3">
          <FormField
            id="manual-buyer-name"
            label={locale === 'ar' ? 'الاسم القانوني للشركة' : 'Legal Company Name'}
            required
          >
            <Input
              value={newCompanyName}
              onChange={(e) => setNewCompanyName(e.target.value)}
              placeholder={locale === 'ar' ? 'الاسم القانوني للشركة...' : 'Legal company name...'}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-2.5">
            <FormField id="manual-buyer-country" label={locale === 'ar' ? 'الدولة' : 'Country'}>
              <Input
                value={newCountry}
                onChange={(e) => setNewCountry(e.target.value)}
                placeholder="Country"
              />
            </FormField>
            <FormField id="manual-buyer-city" label={locale === 'ar' ? 'المدينة' : 'Region / City'}>
              <Input
                value={newCity}
                onChange={(e) => setNewCity(e.target.value)}
                placeholder="Region / City"
              />
            </FormField>
          </div>
          <FormField id="manual-buyer-type" label={locale === 'ar' ? 'فئة المشتري' : 'Buyer Category'}>
            <Select
              className="w-full"
              value={newBuyerType}
              onChange={(e) => setNewBuyerType(e.target.value as Lead['buyerType'])}
            >
              {BUYER_CATEGORIES_ORDER.map((cat) => (
                <option key={cat} value={cat}>
                  {t.leadIntel.buyerCategories[cat]}
                </option>
              ))}
            </Select>
          </FormField>
          <div className="grid grid-cols-2 gap-2.5">
            <FormField id="manual-buyer-product" label={locale === 'ar' ? 'المنتج' : 'Product'}>
              <Select
                className="w-full"
                value={newProduct}
                onChange={(e) => setNewProduct(e.target.value)}
              >
                {state.settings.productCatalog.map((p) => (
                  <option key={p.id} value={p.name}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField id="manual-buyer-variety" label={locale === 'ar' ? 'الصنف' : 'Variety'}>
              <Input
                value={newVariety}
                onChange={(e) => setNewVariety(e.target.value)}
                placeholder="Variety"
              />
            </FormField>
          </div>
          <FormField
            id="manual-buyer-potential"
            label={locale === 'ar' ? 'القدرة الشرائية السنوية التقديرية ($)' : 'Est. Annual Potential (USD)'}
          >
            <Input
              type="number"
              value={newPotential}
              onChange={(e) => setNewPotential(e.target.value)}
              placeholder="650000"
            />
          </FormField>
        </div>
      </ConfirmDialog>
    </LeadModuleShell>
  );
}
