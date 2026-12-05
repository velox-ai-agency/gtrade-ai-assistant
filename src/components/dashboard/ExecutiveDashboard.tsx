import {
  Building2,
  ChevronDown,
  ChevronUp,
  FilePlus2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { getTranslations } from '../../i18n';
import { cn } from '../../lib/utils';
import { countCompletedSteps } from '../../services/companyOnboardingService';
import { filterShipments } from '../../services/erpService';
import { fetchAssistantHistory } from '../../services/hermesStatusService';
import { LeadIntelligenceState } from '../../services/leadIntelligenceService';
import { fetchWorkflowEngineSnapshot } from '../../services/workflowService';
import {
  BuyerInquiryRecord,
  CompanyOnboardingProfile,
} from '../../types/companyOnboarding';
import {
  CurrencyCode,
  ExecutiveDashboardPayload,
  FulfillmentMode,
  Locale,
} from '../../types/domain';
import { AssistantProposal, ScopedRecordRef } from '../../types/hermes';
import { ModuleId } from '../../types/navigation';
import { UnifiedApprovalItem } from '../../types/workflow';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { EmptyState, ErrorBanner, LoadingDashboardSkeleton } from '../ui/states';
import { SemanticStatus, StatusBadge } from '../ui/status-badge';
import { TabsBar } from '../ui/tabs';
import { HermesInsightsPanel } from './HermesInsightsPanel';
import { KpiGrid } from './KpiGrid';
import { OrderStatusBreakdown } from './OrderStatusBreakdown';
import { RecentActivitiesPanel } from './RecentActivitiesPanel';
import { SalesPerformanceChart } from './SalesPerformanceChart';
import { ShipmentsTable } from './ShipmentsTable';
import { TasksAttentionPanel } from './TasksAttentionPanel';

type DecisionKind =
  | 'approval'
  | 'inquiry'
  | 'quotation'
  | 'buyer_hold'
  | 'suggestion';

type DecisionFilter = 'all' | DecisionKind;

interface DecisionQueueItem {
  id: string;
  kind: DecisionKind;
  title: string;
  code?: string;
  subtitle: string;
  notice?: string;
  unverifiedAiBuyer?: boolean;
  actionLabel: string;
  onAction: () => void;
}

interface PendingProposalEntry {
  moduleId: ModuleId;
  scope: ScopedRecordRef;
  proposal: AssistantProposal;
}

interface ExecutiveDashboardProps {
  locale: Locale;
  currency: CurrencyCode;
  timeframe: '30d' | '90d' | 'ytd';
  globalSearch: string;
  fulfillmentFilter: FulfillmentMode | 'all';
  payload: ExecutiveDashboardPayload | null;
  loading: boolean;
  error: string | null;
  activeCompanyId?: string;
  activeCompanyProfile?: CompanyOnboardingProfile | null;
  buyerInquiries?: BuyerInquiryRecord[];
  leadState?: LeadIntelligenceState;
  onStartCompanyProfile?: () => Promise<void> | void;
  onChangeTimeframe: (tf: '30d' | '90d' | 'ytd') => void;
  onChangeFulfillmentFilter: (mode: FulfillmentMode | 'all') => void;
  onResetFilters: () => void;
  onRetry: () => void;
  onNavigateModule: (id: ModuleId) => void;
  onOpenInquiry?: (inquiryId: string) => void;
  onOpenDueDiligenceCase?: (caseId: string) => void;
  onStartDueDiligenceForLead?: (leadId: string) => void;
  onOpenAssistantOnRecord?: (moduleId: ModuleId, scope: ScopedRecordRef) => void;
}

const KIND_STATUS_MAP: Record<DecisionKind, SemanticStatus> = {
  approval: 'review',
  inquiry: 'unknown',
  quotation: 'review',
  buyer_hold: 'critical',
  suggestion: 'suggestion',
};

export function ExecutiveDashboard({
  locale,
  currency,
  timeframe,
  globalSearch,
  fulfillmentFilter,
  payload,
  loading,
  error,
  activeCompanyId,
  activeCompanyProfile = null,
  buyerInquiries = [],
  leadState,
  onStartCompanyProfile,
  onChangeTimeframe,
  onChangeFulfillmentFilter,
  onResetFilters,
  onRetry,
  onNavigateModule,
  onOpenInquiry,
  onOpenDueDiligenceCase,
  onStartDueDiligenceForLead,
  onOpenAssistantOnRecord,
}: ExecutiveDashboardProps) {
  const t = getTranslations(locale);
  const dCopy = t.dashboard.decisions;

  const [activeFilter, setActiveFilter] = useState<DecisionFilter>('all');
  const [showOverview, setShowOverview] = useState(false);
  const [pendingApprovals, setPendingApprovals] = useState<UnifiedApprovalItem[]>([]);
  const [pendingProposals, setPendingProposals] = useState<PendingProposalEntry[]>([]);

  useEffect(() => {
    let cancelled = false;

    fetchWorkflowEngineSnapshot()
      .then((snap) => {
        if (!cancelled) {
          setPendingApprovals(
            snap.approvals.filter(
              (a) =>
                a.status === 'pending_approval' || a.status === 'in_review'
            )
          );
        }
      })
      .catch(() => {
        if (!cancelled) setPendingApprovals([]);
      });

    const inquiryTargets = buyerInquiries
      .filter((inq) => inq.status !== 'approved')
      .slice(0, 6);

    const historyLookups: Array<Promise<PendingProposalEntry[]>> = [];

    if (activeCompanyProfile) {
      historyLookups.push(
        fetchAssistantHistory('company_profile', activeCompanyProfile.id)
          .then((msgs) =>
            msgs
              .flatMap((m) => m.proposals ?? [])
              .filter((p) => p.status === 'pending')
              .map((proposal) => ({
                moduleId: 'company_settings' as ModuleId,
                scope: {
                  recordType: 'company_profile' as const,
                  recordId: activeCompanyProfile.id,
                  taskType: 'profile_review' as const,
                  screenName: t.modules.company_settings.title,
                  label:
                    activeCompanyProfile.companyName.value ||
                    t.companyOnboarding.untitledCompany,
                  exporterProfileId:
                    activeCompanyProfile.status === 'confirmed'
                      ? activeCompanyProfile.id
                      : null,
                },
                proposal,
              }))
          )
          .catch(() => [])
      );
    }

    for (const inq of inquiryTargets) {
      historyLookups.push(
        fetchAssistantHistory('buyer_inquiry', inq.id)
          .then((msgs) =>
            msgs
              .flatMap((m) => m.proposals ?? [])
              .filter((p) => p.status === 'pending')
              .map((proposal) => ({
                moduleId: 'sales_export_orders' as ModuleId,
                scope: {
                  recordType: 'buyer_inquiry' as const,
                  recordId: inq.id,
                  taskType: 'inquiry_assist' as const,
                  screenName: t.modules.sales_export_orders.title,
                  label: `${inq.inquiryCode} · ${inq.buyerCompany || inq.buyerName}`,
                  exporterProfileId: inq.exporterProfileId,
                },
                proposal,
              }))
          )
          .catch(() => [])
      );
    }

    Promise.all(historyLookups)
      .then((groups) => {
        if (!cancelled) {
          setPendingProposals(groups.flat());
        }
      })
      .catch(() => {
        if (!cancelled) setPendingProposals([]);
      });

    return () => {
      cancelled = true;
    };
  }, [
    activeCompanyId,
    activeCompanyProfile?.id,
    activeCompanyProfile?.status,
    buyerInquiries,
    t.companyOnboarding.untitledCompany,
    t.modules.company_settings.title,
    t.modules.sales_export_orders.title,
  ]);

  const queueItems = useMemo<DecisionQueueItem[]>(() => {
    const items: DecisionQueueItem[] = [];

    // 1. Company profile onboarding draft awaiting confirmation
    if (!activeCompanyProfile || activeCompanyProfile.status === 'draft') {
      items.push({
        id: 'decision-company-profile',
        kind: 'approval',
        title: !activeCompanyProfile
          ? t.companyOnboarding.dashboardBannerEmpty
          : activeCompanyProfile.companyName.value || t.companyOnboarding.untitledCompany,
        subtitle: !activeCompanyProfile
          ? t.companyOnboarding.startButton
          : t.companyOnboarding.dashboardBannerDraft
              .replace('{answered}', String(countCompletedSteps(activeCompanyProfile)))
              .replace(
                '{step}',
                activeCompanyProfile.currentStep === 'review'
                  ? t.companyOnboarding.questions.review.prompt
                  : t.companyOnboarding.fields[activeCompanyProfile.currentStep]
              ),
        actionLabel: dCopy.actions.completeProfile,
        onAction: () =>
          activeCompanyProfile
            ? onNavigateModule('company_settings')
            : onStartCompanyProfile
              ? void onStartCompanyProfile()
              : onNavigateModule('company_settings'),
      });
    }

    // 2. Workflow engine approvals & AI-originated suggestions
    for (const apr of pendingApprovals) {
      const isAiSuggestion = apr.source === 'ai_workforce';
      items.push({
        id: `apr-${apr.source}-${apr.id}`,
        kind: isAiSuggestion ? 'suggestion' : 'approval',
        code: apr.referenceCode,
        title: apr.title,
        subtitle: `${apr.requestedBy} · ${apr.summary}`,
        notice: isAiSuggestion ? dCopy.suggestionNotice : undefined,
        actionLabel: isAiSuggestion
          ? dCopy.actions.reviewSuggestion
          : dCopy.actions.reviewApprove,
        onAction: () => onNavigateModule(apr.linkedModuleId || 'tasks_approvals'),
      });
    }

    // 3. Open assistant proposals on active inquiries / company profile
    for (const entry of pendingProposals) {
      items.push({
        id: `prop-${entry.proposal.id}`,
        kind: 'suggestion',
        code: entry.scope.label,
        title: entry.proposal.fieldLabel,
        subtitle: `${entry.proposal.proposedValue ?? ''} — ${entry.proposal.reason}`,
        notice: dCopy.suggestionNotice,
        actionLabel: dCopy.actions.reviewSuggestion,
        onAction: () => {
          if (onOpenAssistantOnRecord) {
            onOpenAssistantOnRecord(entry.moduleId, entry.scope);
          } else {
            onNavigateModule(entry.moduleId);
          }
        },
      });
    }

    // 4. Inquiries without a reply vs. Quotations awaiting sending
    for (const inq of buyerInquiries) {
      if (inq.status === 'approved') continue;
      const hasQuotation = Boolean(
        inq.quotationCalculation || inq.quotationDraftText
      );
      if (!hasQuotation) {
        items.push({
          id: `inq-${inq.id}`,
          kind: 'inquiry',
          code: inq.inquiryCode,
          title: `${inq.buyerCompany || inq.buyerName} — ${inq.productName || inq.destinationCountry}`,
          subtitle: `${inq.quantityValue ?? '—'} ${inq.quantityUnit || ''} · ${inq.incoterm || '—'} · ${inq.destinationCountry || '—'}`,
          actionLabel: dCopy.actions.openPrepareQuote,
          onAction: () =>
            onOpenInquiry
              ? onOpenInquiry(inq.id)
              : onNavigateModule('sales_export_orders'),
        });
      } else {
        items.push({
          id: `quote-${inq.id}`,
          kind: 'quotation',
          code: inq.inquiryCode,
          title: `${inq.buyerCompany || inq.buyerName} — ${inq.productName || inq.destinationCountry}`,
          subtitle: `${inq.quotationCalculation?.reconciledTotalPrice ? `${currency} ${inq.quotationCalculation.reconciledTotalPrice.toLocaleString()}` : inq.incoterm} · ${inq.destinationCountry || '—'}`,
          actionLabel: dCopy.actions.reviewAndSend,
          onAction: () =>
            onOpenInquiry
              ? onOpenInquiry(inq.id)
              : onNavigateModule('sales_export_orders'),
        });
      }
    }

    // 5. Buyers on hold & unverified AI-discovered leads awaiting screening
    if (leadState) {
      for (const ddCase of leadState.cases) {
        if (
          ddCase.status !== 'paused' &&
          ddCase.status !== 'additional_investigation_requested' &&
          ddCase.status !== 'pending_human_review'
        ) {
          continue;
        }
        const company = leadState.companies.find(
          (c) => c.id === ddCase.buyerCompanyId
        );
        const lead = leadState.leads.find((l) => l.id === ddCase.leadId);
        const isAiBuyer = Boolean(
          lead?.leadSourceName.toLowerCase().includes('ai') ||
            company?.businessActivity.provenance === 'ai_inference'
        );
        items.push({
          id: `dd-${ddCase.id}`,
          kind: 'buyer_hold',
          code: ddCase.caseNumber,
          title: company?.legalName ?? lead?.companyName ?? ddCase.caseNumber,
          subtitle: `${t.leadIntel.caseStatuses[ddCase.status]} · ${ddCase.partialInvestigationReason || ddCase.riskAssessment.overallRationale}`,
          notice: dCopy.evidenceNote,
          unverifiedAiBuyer: isAiBuyer,
          actionLabel: dCopy.actions.openDueDiligence,
          onAction: () =>
            onOpenDueDiligenceCase
              ? onOpenDueDiligenceCase(ddCase.id)
              : onNavigateModule('lg_due_diligence'),
        });
      }

      for (const lead of leadState.leads) {
        if (lead.markedIrrelevant || lead.convertedCustomerId) continue;
        if (lead.dueDiligenceStatus !== 'not_started') continue;
        const company = leadState.companies.find(
          (c) => c.id === lead.buyerCompanyId
        );
        const isAiBuyer =
          lead.leadSourceName.toLowerCase().includes('ai') ||
          company?.businessActivity.provenance === 'ai_inference';
        if (!isAiBuyer) continue;

        items.push({
          id: `ai-lead-${lead.id}`,
          kind: 'buyer_hold',
          code: lead.leadCode,
          title: lead.companyName,
          subtitle: `${lead.country} · ${lead.productInterests.join(', ')}`,
          notice: dCopy.evidenceNote,
          unverifiedAiBuyer: true,
          actionLabel: dCopy.actions.openDueDiligence,
          onAction: () =>
            onStartDueDiligenceForLead
              ? onStartDueDiligenceForLead(lead.id)
              : onNavigateModule('lg_due_diligence'),
        });
      }
    }

    return items;
  }, [
    activeCompanyProfile,
    buyerInquiries,
    currency,
    dCopy,
    leadState,
    onNavigateModule,
    onOpenAssistantOnRecord,
    onOpenDueDiligenceCase,
    onOpenInquiry,
    onStartCompanyProfile,
    onStartDueDiligenceForLead,
    pendingApprovals,
    pendingProposals,
    t.companyOnboarding,
    t.leadIntel.caseStatuses,
  ]);

  if (loading && !payload) {
    return <LoadingDashboardSkeleton />;
  }

  if (error && !payload) {
    return (
      <ErrorBanner
        message={error}
        retryLabel={t.common.retry}
        onRetry={onRetry}
      />
    );
  }

  if (!payload) return null;

  const query = globalSearch.trim().toLowerCase();
  const visibleItems = queueItems.filter((item) => {
    if (activeFilter !== 'all' && item.kind !== activeFilter) return false;
    if (!query) return true;
    return (
      item.title.toLowerCase().includes(query) ||
      item.subtitle.toLowerCase().includes(query) ||
      (item.code ?? '').toLowerCase().includes(query)
    );
  });

  const filterTabs: Array<{ id: DecisionFilter; label: string; count: number }> = [
    { id: 'all', label: dCopy.filterAll, count: queueItems.length },
    {
      id: 'approval',
      label: dCopy.filterApprovals,
      count: queueItems.filter((i) => i.kind === 'approval').length,
    },
    {
      id: 'inquiry',
      label: dCopy.filterInquiries,
      count: queueItems.filter((i) => i.kind === 'inquiry').length,
    },
    {
      id: 'quotation',
      label: dCopy.filterQuotations,
      count: queueItems.filter((i) => i.kind === 'quotation').length,
    },
    {
      id: 'buyer_hold',
      label: dCopy.filterBuyersOnHold,
      count: queueItems.filter((i) => i.kind === 'buyer_hold').length,
    },
    {
      id: 'suggestion',
      label: dCopy.filterSuggestions,
      count: queueItems.filter((i) => i.kind === 'suggestion').length,
    },
  ];

  const filteredShipments = filterShipments(
    payload.upcomingShipments,
    globalSearch,
    fulfillmentFilter
  );

  return (
    <div className="space-y-6">
      {/* Calm Decision-First Header (Single Primary CTA) */}
      <div className="flex flex-col gap-4 border-b border-[var(--border-subtle)] pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 type-caption text-[var(--text-muted)]">
            <Building2 className="h-3.5 w-3.5 text-[var(--primary)]" />
            <span className="font-medium text-[var(--text-primary)]">
              {activeCompanyProfile?.companyName.value || payload.company.name}
            </span>
            {payload.activeBranch && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{payload.activeBranch.code}</span>
              </>
            )}
          </div>
          <h1 className="type-page-title text-[var(--text-primary)]">
            {dCopy.title}
          </h1>
          <p className="type-body text-[var(--text-muted)]">{dCopy.subtitle}</p>
        </div>

        <Button
          variant="primary"
          size="default"
          onClick={() => onNavigateModule('sales_export_orders')}
          className="self-start sm:self-auto"
        >
          <FilePlus2 className="h-4 w-4" />
          <span>{t.dashboard.newInquiryAction}</span>
        </Button>
      </div>

      {/* Category Filter Strip */}
      <TabsBar
        items={filterTabs}
        activeId={activeFilter}
        onChange={setActiveFilter}
        ariaLabel={dCopy.title}
      />

      {/* Needs Your Decision Today List — Generous Whitespace for Decisions */}
      {visibleItems.length === 0 ? (
        <Card>
          <EmptyState
            title={dCopy.emptyTitle}
            description={dCopy.emptyDesc}
          />
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div
            data-testid="decisions-today-list"
            className="divide-y divide-[var(--border-subtle)]"
          >
            {visibleItems.map((item) => {
              const isSuggestion = item.kind === 'suggestion';
              return (
                <div
                  key={item.id}
                  data-testid={`decision-row-${item.id}`}
                  className={cn(
                    'flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-5 transition-colors',
                    isSuggestion
                      ? 'bg-[var(--primary-tint)] border-s-2 border-s-[var(--primary)]'
                      : 'bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-subtle)]'
                  )}
                >
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge
                        status={KIND_STATUS_MAP[item.kind]}
                        label={dCopy.kindLabels[item.kind]}
                      />
                      {item.unverifiedAiBuyer && (
                        <StatusBadge
                          status="review"
                          label={dCopy.unverifiedTag}
                        />
                      )}
                      {item.code && (
                        <span className="font-mono type-caption font-semibold text-[var(--text-secondary)] tabular-nums">
                          {item.code}
                        </span>
                      )}
                    </div>

                    <div className="type-section-title text-[var(--text-primary)] truncate">
                      {item.title}
                    </div>
                    <div className="type-body text-[var(--text-secondary)] line-clamp-2">
                      {item.subtitle}
                    </div>
                    {item.notice && (
                      <div className="type-caption font-medium text-[var(--text-muted)]">
                        {item.notice}
                      </div>
                    )}
                  </div>

                  <div className="shrink-0">
                    <Button
                      type="button"
                      variant={isSuggestion ? 'ghost' : 'secondary'}
                      size="sm"
                      onClick={item.onAction}
                      className="whitespace-nowrap"
                    >
                      <span>{item.actionLabel}</span>
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* Progressive Disclosure: Secondary KPIs, Charts & Shipments Overview */}
      <div className="border-t border-[var(--border-subtle)] pt-4">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setShowOverview((v) => !v)}
          data-testid="toggle-executive-overview-btn"
        >
          {showOverview ? (
            <ChevronUp className="h-4 w-4" />
          ) : (
            <ChevronDown className="h-4 w-4" />
          )}
          <span>
            {showOverview
              ? dCopy.hideOverviewToggle
              : dCopy.showOverviewToggle}
          </span>
        </Button>

        {showOverview && (
          <div className="mt-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="type-caption text-[var(--text-muted)]">
                {t.dashboard.operatingModels[payload.company.operatingModel]}
              </div>
              <div className="inline-flex items-center rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-0.5">
                {(['30d', '90d', 'ytd'] as const).map((tf) => {
                  const active = timeframe === tf;
                  return (
                    <button
                      key={tf}
                      type="button"
                      onClick={() => onChangeTimeframe(tf)}
                      className={cn(
                        'rounded-[6px] px-3 py-1.5 type-caption font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]',
                        active
                          ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      )}
                    >
                      {t.dashboard.timeframeLabels[tf]}
                    </button>
                  );
                })}
              </div>
            </div>

            <KpiGrid locale={locale} currency={currency} kpis={payload.kpis} />

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
              <div className="lg:col-span-7">
                <SalesPerformanceChart
                  locale={locale}
                  currency={currency}
                  data={payload.salesPerformance}
                />
              </div>
              <div className="lg:col-span-5">
                <OrderStatusBreakdown
                  locale={locale}
                  currency={currency}
                  data={payload.ordersByStatus}
                />
              </div>
            </div>

            <ShipmentsTable
              locale={locale}
              currency={currency}
              shipments={filteredShipments}
              fulfillmentFilter={fulfillmentFilter}
              onChangeFulfillmentFilter={onChangeFulfillmentFilter}
              onResetFilters={onResetFilters}
            />

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
              <div className="lg:col-span-4">
                <TasksAttentionPanel
                  locale={locale}
                  tasks={payload.tasksRequiringAttention}
                  onNavigateModule={onNavigateModule}
                />
              </div>
              <div className="lg:col-span-4">
                <RecentActivitiesPanel
                  locale={locale}
                  activities={payload.recentActivities}
                />
              </div>
              <div className="lg:col-span-4">
                <HermesInsightsPanel
                  locale={locale}
                  insights={payload.aiInsights}
                  onNavigateModule={onNavigateModule}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
