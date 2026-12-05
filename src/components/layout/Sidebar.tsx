import * as React from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  FolderKanban,
  Inbox,
  LayoutGrid,
  Package,
  ReceiptText,
  ShieldCheck,
  X,
} from 'lucide-react';
import { getTranslations } from '../../i18n';
import { cn } from '../../lib/utils';
import { Locale } from '../../types/domain';
import { ModuleId } from '../../types/navigation';

interface SidebarProps {
  locale: Locale;
  activeModuleId: ModuleId;
  collapsed: boolean;
  mobileOpen: boolean;
  onSelectModule: (id: ModuleId) => void;
  onToggleCollapse: () => void;
  onCloseMobile: () => void;
}

const BUYER_CHECKS_SUBMODULES: ModuleId[] = [
  'lg_due_diligence',
  'lg_leads',
  'crm_customers',
  'lg_qualification',
  'lg_reports',
  'lg_outreach',
];

const CATALOG_MARKETS_SUBMODULES: ModuleId[] = [
  'pc_master',
  'pc_specifications',
  'mi_dashboard',
  'mi_prices',
  'mi_regulations',
];

const MORE_GROUPS: Array<{
  groupKey:
    | 'workflows'
    | 'supplyChain'
    | 'exportOps'
    | 'financeReports'
    | 'catalogMarketSetup'
    | 'adminTools';
  modules: ModuleId[];
}> = [
  {
    groupKey: 'workflows',
    modules: ['tasks_approvals', 'lg_dashboard', 'lg_sources', 'lg_settings'],
  },
  {
    groupKey: 'supplyChain',
    modules: [
      'farms_suppliers',
      'procurement_sourcing',
      'receiving_qc',
      'packing_house_production',
      'inventory_warehousing',
    ],
  },
  {
    groupKey: 'exportOps',
    modules: ['export_documentation', 'shipping_logistics', 'compliance_traceability'],
  },
  {
    groupKey: 'financeReports',
    modules: ['finance_accounting', 'costing_profitability', 'reports_analytics'],
  },
  {
    groupKey: 'catalogMarketSetup',
    modules: [
      'pc_dashboard',
      'pc_categories',
      'pc_varieties',
      'pc_grades',
      'pc_sizes',
      'pc_packaging',
      'pc_quality_standards',
      'pc_certifications',
      'pc_market_requirements',
      'pc_seasonality',
      'pc_documents',
      'pc_settings',
      'mi_countries',
      'mi_opportunities',
      'mi_demand',
      'mi_trade_stats',
      'mi_competitors',
      'mi_seasonality',
      'mi_tariffs',
      'mi_ports_routes',
      'mi_reports',
      'mi_sources',
      'mi_settings',
    ],
  },
  {
    groupKey: 'adminTools',
    modules: [
      'company_settings',
      'users_permissions',
      'system_configuration',
      'audit_logs',
      'ai_workforce',
      'ai_skills_knowledge',
      'automation_workflows',
    ],
  },
];

export function Sidebar({
  locale,
  activeModuleId,
  collapsed,
  mobileOpen,
  onSelectModule,
  onToggleCollapse,
  onCloseMobile,
}: SidebarProps) {
  const t = getTranslations(locale);
  const sCopy = t.sidebarSimplified;

  const isInBuyerChecks =
    BUYER_CHECKS_SUBMODULES.includes(activeModuleId) ||
    activeModuleId === 'buyer_due_diligence' ||
    activeModuleId === 'lg_buyer_profile';

  const isInCatalogMarkets =
    CATALOG_MARKETS_SUBMODULES.includes(activeModuleId) ||
    activeModuleId === 'products_catalog' ||
    activeModuleId === 'markets_pricing' ||
    activeModuleId === 'pc_product_detail';

  const isInMore = MORE_GROUPS.some(
    (g) =>
      g.modules.includes(activeModuleId) ||
      (activeModuleId === 'mi_country_profile' && g.groupKey === 'catalogMarketSetup') ||
      (activeModuleId === 'lead_generation' && g.groupKey === 'workflows')
  );

  const [expandedTop, setExpandedTop] = React.useState<{
    buyers: boolean;
    catalog: boolean;
    more: boolean;
  }>({
    buyers: false,
    catalog: false,
    more: false,
  });

  const handleSelect = (id: ModuleId) => {
    onSelectModule(id);
    onCloseMobile();
  };

  const renderNav = (isMobileDrawer: boolean) => {
    const isCollapsed = collapsed && !isMobileDrawer;
    const showBuyersChildren = !isCollapsed && (expandedTop.buyers || isInBuyerChecks);
    const showCatalogChildren = !isCollapsed && (expandedTop.catalog || isInCatalogMarkets);
    const showMoreChildren = !isCollapsed && expandedTop.more;

    const topItemBase =
      'flex w-full items-center gap-2.5 rounded-[var(--radius-base)] px-3 py-2 text-[13px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]';
    const topItemActive =
      'bg-[var(--bg-sidebar-active)] border border-[var(--border-subtle)] font-semibold text-[var(--text-primary)]';
    const topItemIdle =
      'border border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-sidebar-hover)] hover:text-[var(--text-primary)]';

    return (
      <div className="flex h-full flex-col bg-[var(--bg-sidebar)] text-[var(--text-secondary)]">
        {/* Brand Header */}
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--border-sidebar)] px-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-base)] bg-[var(--primary)] text-[var(--primary-foreground)] text-[12px] font-bold">
              ST
            </div>
            {!isCollapsed && (
              <span className="type-body font-semibold tracking-tight text-[var(--text-primary)] whitespace-nowrap truncate">
                {t.brand.name}
              </span>
            )}
          </div>

          {isMobileDrawer ? (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label={t.common.close}
              className="rounded-[var(--radius-base)] p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-sidebar-hover)] hover:text-[var(--text-primary)] lg:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={t.topBar.toggleSidebar}
              title={t.topBar.toggleSidebar}
              className="hidden lg:inline-flex rounded-[var(--radius-base)] p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-sidebar-hover)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              {isCollapsed ? (
                <ChevronRight className="h-4 w-4 rtl:rotate-180" />
              ) : (
                <ChevronLeft className="h-4 w-4 rtl:rotate-180" />
              )}
            </button>
          )}
        </div>

        {/* Simplified 6-Item Journey Navigation */}
        <nav
          aria-label="Core Journeys Navigation"
          data-testid="sidebar-nav"
          className="flex-1 overflow-y-auto px-2 py-4 space-y-1"
        >
          {/* 1. Decisions Today */}
          <button
            type="button"
            data-testid="nav-item-decisions"
            onClick={() => handleSelect('executive_dashboard')}
            title={isCollapsed ? sCopy.decisionsToday : undefined}
            className={cn(
              topItemBase,
              isCollapsed && 'justify-center px-0',
              activeModuleId === 'executive_dashboard' ? topItemActive : topItemIdle
            )}
          >
            <Inbox
              className={cn(
                'h-4 w-4 shrink-0',
                activeModuleId === 'executive_dashboard'
                  ? 'text-[var(--primary)]'
                  : 'text-[var(--text-muted)]'
              )}
            />
            {!isCollapsed && (
              <span className="flex-1 text-start truncate whitespace-nowrap">
                {sCopy.decisionsToday}
              </span>
            )}
          </button>

          {/* 2. Inquiries & Quotes */}
          <button
            type="button"
            data-testid="nav-item-inquiries"
            onClick={() => handleSelect('sales_export_orders')}
            title={isCollapsed ? sCopy.inquiriesQuotes : undefined}
            className={cn(
              topItemBase,
              isCollapsed && 'justify-center px-0',
              activeModuleId === 'sales_export_orders' ? topItemActive : topItemIdle
            )}
          >
            <ReceiptText
              className={cn(
                'h-4 w-4 shrink-0',
                activeModuleId === 'sales_export_orders'
                  ? 'text-[var(--primary)]'
                  : 'text-[var(--text-muted)]'
              )}
            />
            {!isCollapsed && (
              <span className="flex-1 text-start truncate whitespace-nowrap">
                {sCopy.inquiriesQuotes}
              </span>
            )}
          </button>

          {/* 3. Discover Buyers */}
          <button
            type="button"
            data-testid="nav-item-discover"
            onClick={() => handleSelect('lg_discover')}
            title={isCollapsed ? sCopy.discoverBuyers : undefined}
            className={cn(
              topItemBase,
              isCollapsed && 'justify-center px-0',
              activeModuleId === 'lg_discover' ? topItemActive : topItemIdle
            )}
          >
            <Compass
              className={cn(
                'h-4 w-4 shrink-0',
                activeModuleId === 'lg_discover'
                  ? 'text-[var(--primary)]'
                  : 'text-[var(--text-muted)]'
              )}
            />
            {!isCollapsed && (
              <span className="flex-1 text-start truncate whitespace-nowrap">
                {sCopy.discoverBuyers}
              </span>
            )}
          </button>

          {/* 4. Due Diligence & Buyers */}
          <div className="space-y-0.5">
            <button
              type="button"
              data-testid="nav-item-buyers"
              onClick={() => {
                setExpandedTop((prev) => ({ ...prev, buyers: !prev.buyers }));
                handleSelect('lg_due_diligence');
              }}
              title={isCollapsed ? sCopy.dueDiligenceBuyers : undefined}
              className={cn(
                topItemBase,
                isCollapsed && 'justify-center px-0',
                isInBuyerChecks ? topItemActive : topItemIdle
              )}
            >
              <ShieldCheck
                className={cn(
                  'h-4 w-4 shrink-0',
                  isInBuyerChecks ? 'text-[var(--primary)]' : 'text-[var(--text-muted)]'
                )}
              />
              {!isCollapsed && (
                <>
                  <span className="flex-1 text-start truncate whitespace-nowrap">
                    {sCopy.dueDiligenceBuyers}
                  </span>
                  <ChevronDown
                    className={cn(
                      'h-3.5 w-3.5 text-[var(--text-muted)] transition-transform',
                      showBuyersChildren ? 'rotate-0' : '-rotate-90 rtl:rotate-90'
                    )}
                  />
                </>
              )}
            </button>

            {showBuyersChildren && (
              <div className="ms-3 space-y-0.5 border-s border-[var(--border-subtle)] ps-2 py-0.5">
                {BUYER_CHECKS_SUBMODULES.map((subId) => {
                  const subActive =
                    activeModuleId === subId ||
                    (subId === 'lg_due_diligence' && activeModuleId === 'buyer_due_diligence') ||
                    (subId === 'lg_leads' && activeModuleId === 'lg_buyer_profile');
                  return (
                    <button
                      key={subId}
                      type="button"
                      onClick={() => handleSelect(subId)}
                      className={cn(
                        'flex w-full items-center rounded-[6px] px-2.5 py-1.5 text-[12px] font-medium transition-colors text-start truncate whitespace-nowrap',
                        subActive
                          ? 'bg-[var(--primary-tint)] font-semibold text-[var(--primary)]'
                          : 'text-[var(--text-muted)] hover:bg-[var(--bg-sidebar-hover)] hover:text-[var(--text-primary)]'
                      )}
                    >
                      {t.modules[subId].title}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* 5. Catalog & Markets */}
          <div className="space-y-0.5">
            <button
              type="button"
              data-testid="nav-item-catalog"
              onClick={() => {
                setExpandedTop((prev) => ({ ...prev, catalog: !prev.catalog }));
                handleSelect('pc_master');
              }}
              title={isCollapsed ? sCopy.catalogMarkets : undefined}
              className={cn(
                topItemBase,
                isCollapsed && 'justify-center px-0',
                isInCatalogMarkets ? topItemActive : topItemIdle
              )}
            >
              <Package
                className={cn(
                  'h-4 w-4 shrink-0',
                  isInCatalogMarkets ? 'text-[var(--primary)]' : 'text-[var(--text-muted)]'
                )}
              />
              {!isCollapsed && (
                <>
                  <span className="flex-1 text-start truncate whitespace-nowrap">
                    {sCopy.catalogMarkets}
                  </span>
                  <ChevronDown
                    className={cn(
                      'h-3.5 w-3.5 text-[var(--text-muted)] transition-transform',
                      showCatalogChildren ? 'rotate-0' : '-rotate-90 rtl:rotate-90'
                    )}
                  />
                </>
              )}
            </button>

            {showCatalogChildren && (
              <div className="ms-3 space-y-0.5 border-s border-[var(--border-subtle)] ps-2 py-0.5">
                {CATALOG_MARKETS_SUBMODULES.map((subId) => {
                  const subActive =
                    activeModuleId === subId ||
                    (subId === 'pc_master' && activeModuleId === 'pc_product_detail');
                  return (
                    <button
                      key={subId}
                      type="button"
                      onClick={() => handleSelect(subId)}
                      className={cn(
                        'flex w-full items-center rounded-[6px] px-2.5 py-1.5 text-[12px] font-medium transition-colors text-start truncate whitespace-nowrap',
                        subActive
                          ? 'bg-[var(--primary-tint)] font-semibold text-[var(--primary)]'
                          : 'text-[var(--text-muted)] hover:bg-[var(--bg-sidebar-hover)] hover:text-[var(--text-primary)]'
                      )}
                    >
                      {t.modules[subId].title}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* 6. More (Collapsed by default) */}
          <div className="pt-2 border-t border-[var(--border-sidebar)] space-y-1">
            <button
              type="button"
              data-testid="nav-item-more"
              aria-expanded={showMoreChildren}
              onClick={() => {
                if (isCollapsed) {
                  onToggleCollapse();
                  setExpandedTop((prev) => ({ ...prev, more: true }));
                } else {
                  setExpandedTop((prev) => ({ ...prev, more: !prev.more }));
                }
              }}
              title={isCollapsed ? sCopy.more : undefined}
              className={cn(
                topItemBase,
                isCollapsed && 'justify-center px-0',
                isInMore ? topItemActive : topItemIdle
              )}
            >
              {isInMore ? (
                <FolderKanban className="h-4 w-4 shrink-0 text-[var(--primary)]" />
              ) : (
                <LayoutGrid className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
              )}
              {!isCollapsed && (
                <>
                  <span className="flex-1 text-start truncate whitespace-nowrap">
                    {sCopy.more}
                  </span>
                  <ChevronDown
                    className={cn(
                      'h-3.5 w-3.5 text-[var(--text-muted)] transition-transform',
                      showMoreChildren ? 'rotate-0' : '-rotate-90 rtl:rotate-90'
                    )}
                  />
                </>
              )}
            </button>

            {showMoreChildren && (
              <div
                data-testid="nav-more-drawer"
                className="ms-2 space-y-3 border-s border-[var(--border-subtle)] ps-2.5 py-1.5"
              >
                {MORE_GROUPS.map((group) => (
                  <div key={group.groupKey} className="space-y-0.5">
                    <div className="px-2 pb-0.5 text-[11px] font-semibold text-[var(--text-muted)]">
                      {sCopy.moreGroups[group.groupKey]}
                    </div>
                    {group.modules.map((subId) => {
                      const subActive =
                        activeModuleId === subId ||
                        (subId === 'mi_countries' &&
                          activeModuleId === 'mi_country_profile') ||
                        (subId === 'lg_dashboard' &&
                          activeModuleId === 'lead_generation');
                      return (
                        <button
                          key={subId}
                          type="button"
                          onClick={() => handleSelect(subId)}
                          className={cn(
                            'flex w-full items-center rounded-[6px] px-2 py-1 text-[12px] font-medium transition-colors text-start truncate whitespace-nowrap',
                            subActive
                              ? 'bg-[var(--primary-tint)] font-semibold text-[var(--primary)]'
                              : 'text-[var(--text-muted)] hover:bg-[var(--bg-sidebar-hover)] hover:text-[var(--text-primary)]'
                          )}
                        >
                          {t.modules[subId].title}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}
          </div>
        </nav>
      </div>
    );
  };

  return (
    <>
      {/* Desktop Sticky Sidebar */}
      <aside
        className={cn(
          'hidden lg:block lg:shrink-0 border-e border-[var(--border-sidebar)] transition-[width] duration-150',
          collapsed ? 'lg:w-[68px]' : 'lg:w-[252px]'
        )}
      >
        <div className="sticky top-0 h-screen">{renderNav(false)}</div>
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[var(--backdrop-scrim)]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full w-[280px] max-w-[85vw]">
            {renderNav(true)}
          </div>
        </div>
      )}
    </>
  );
}
