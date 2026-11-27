import * as React from 'react';
import {
  ArrowLeftRight,
  Award,
  BadgeCheck,
  BarChart3,
  BookOpen,
  Bot,
  Box,
  Building2,
  Calculator,
  CalendarRange,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Database,
  DollarSign,
  Factory,
  FileBadge,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  FolderTree,
  Globe,
  Landmark,
  Layers,
  LayoutDashboard,
  Mail,
  Package,
  Percent,
  Radar,
  Ruler,
  Scale,
  ScanBarcode,
  ScrollText,
  Search,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Ship,
  ShoppingBag,
  SlidersHorizontal,
  Sprout,
  TrendingUp,
  UserCog,
  Users,
  Warehouse,
  Waypoints,
  Workflow,
  X,
} from 'lucide-react';
import { MODULE_REGISTRY, NAV_SECTIONS } from '../../config/modules';
import { getTranslations } from '../../i18n';
import { cn } from '../../lib/utils';
import { Locale } from '../../types/domain';
import { ModuleId } from '../../types/navigation';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  ArrowLeftRight,
  Award,
  BadgeCheck,
  BarChart3,
  BookOpen,
  Bot,
  Box,
  Building2,
  Calculator,
  CalendarRange,
  CheckSquare,
  ClipboardCheck,
  ClipboardList,
  Database,
  DollarSign,
  Factory,
  FileBadge,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  FolderTree,
  Globe,
  Landmark,
  Layers,
  LayoutDashboard,
  Mail,
  Package,
  Percent,
  Radar,
  Ruler,
  Scale,
  ScanBarcode,
  ScrollText,
  Search,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Ship,
  ShoppingBag,
  SlidersHorizontal,
  Sprout,
  TrendingUp,
  UserCog,
  Users,
  Warehouse,
  Waypoints,
  Workflow,
};

interface SidebarProps {
  locale: Locale;
  activeModuleId: ModuleId;
  collapsed: boolean;
  mobileOpen: boolean;
  onSelectModule: (id: ModuleId) => void;
  onToggleCollapse: () => void;
  onCloseMobile: () => void;
}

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
  const isInLeadModule =
    activeModuleId === 'lead_generation' || activeModuleId.startsWith('lg_');
  const isInProductModule =
    activeModuleId === 'products_catalog' || activeModuleId.startsWith('pc_');
  const isInMarketModule =
    activeModuleId === 'markets_pricing' || activeModuleId.startsWith('mi_');
  const [expandedMenus, setExpandedMenus] = React.useState<Record<string, boolean>>({
    lead_generation: true,
    products_catalog: true,
    markets_pricing: true,
  });

  const handleSelect = (id: ModuleId) => {
    onSelectModule(id);
    onCloseMobile();
  };

  const renderNav = (isMobileDrawer: boolean) => {
    const isCollapsed = collapsed && !isMobileDrawer;

    return (
      <div className="flex h-full flex-col bg-[#0B1C2E] text-slate-100">
        {/* Brand Header */}
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-[#1B324B] px-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#0D9488] text-white font-display text-sm font-bold">
              ST
            </div>
            {!isCollapsed && (
              <div className="min-w-0">
                <div className="font-display text-sm font-bold tracking-tight text-white whitespace-nowrap truncate">
                  {t.brand.name}
                </div>
                <div className="text-[11px] text-slate-400 whitespace-nowrap truncate">
                  {t.brand.subtitle}
                </div>
              </div>
            )}
          </div>

          {isMobileDrawer ? (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label={t.common.close}
              className="rounded-md p-1.5 text-slate-400 hover:bg-[#15314F] hover:text-white lg:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={t.topBar.toggleSidebar}
              title={t.topBar.toggleSidebar}
              className="hidden lg:inline-flex rounded-md p-1.5 text-slate-400 hover:bg-[#15314F] hover:text-white"
            >
              {isCollapsed ? (
                <ChevronRight className="h-4 w-4 rtl:rotate-180" />
              ) : (
                <ChevronLeft className="h-4 w-4 rtl:rotate-180" />
              )}
            </button>
          )}
        </div>

        {/* Scrollable 7-Section Module Tree */}
        <nav
          aria-label="Enterprise Modules Navigation"
          className="flex-1 overflow-y-auto px-2.5 py-4 space-y-5"
        >
          {NAV_SECTIONS.map((section) => {
            const topLevelModules = MODULE_REGISTRY.filter(
              (m) =>
                m.sectionId === section.id &&
                !m.parentModuleId &&
                !m.hiddenInSidebar
            );

            return (
              <div key={section.id} className="space-y-1">
                {!isCollapsed ? (
                  <div className="px-2.5 pb-1 text-[11px] font-semibold tracking-wide text-slate-400">
                    {t.navSections[section.id]}
                  </div>
                ) : (
                  <div className="mx-2 my-1 border-t border-[#1B324B]" />
                )}

                {topLevelModules.map((mod) => {
                  const Icon = ICON_MAP[mod.iconName] ?? LayoutDashboard;
                  const childModules = MODULE_REGISTRY.filter(
                    (child) =>
                      child.parentModuleId === mod.id && !child.hiddenInSidebar
                  );
                  const isActive =
                    activeModuleId === mod.id ||
                    (mod.id === 'lead_generation' && isInLeadModule) ||
                    (mod.id === 'products_catalog' && isInProductModule) ||
                    (mod.id === 'markets_pricing' && isInMarketModule);
                  const showChildren =
                    childModules.length > 0 &&
                    !isCollapsed &&
                    (Boolean(expandedMenus[mod.id]) ||
                      (mod.id === 'lead_generation' && isInLeadModule) ||
                      (mod.id === 'products_catalog' && isInProductModule) ||
                      (mod.id === 'markets_pricing' && isInMarketModule));
                  const label = t.modules[mod.id].title;

                  return (
                    <div key={mod.id} className="space-y-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          if (childModules.length > 0) {
                            setExpandedMenus((prev) => ({
                              ...prev,
                              [mod.id]: !prev[mod.id],
                            }));
                            handleSelect(
                              mod.id === 'lead_generation'
                                ? 'lg_dashboard'
                                : mod.id === 'products_catalog'
                                  ? 'pc_dashboard'
                                  : mod.id === 'markets_pricing'
                                    ? 'mi_dashboard'
                                    : mod.id
                            );
                          } else {
                            handleSelect(mod.id);
                          }
                        }}
                        title={isCollapsed ? label : undefined}
                        className={cn(
                          'flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-xs font-medium transition-colors duration-150',
                          isCollapsed && 'justify-center px-0',
                          isActive
                            ? 'bg-[#15314F] text-white'
                            : 'text-slate-300 hover:bg-[#11273F] hover:text-white'
                        )}
                      >
                        <Icon
                          className={cn(
                            'h-4 w-4 shrink-0',
                            isActive ? 'text-[#2DD4BF]' : 'text-slate-400'
                          )}
                        />
                        {!isCollapsed && (
                          <>
                            <span className="flex-1 text-start truncate whitespace-nowrap">
                              {label}
                            </span>
                            {childModules.length > 0 && (
                              <ChevronDown
                                className={cn(
                                  'h-3.5 w-3.5 text-slate-400 transition-transform',
                                  showChildren ? 'rotate-0' : '-rotate-90 rtl:rotate-90'
                                )}
                              />
                            )}
                          </>
                        )}
                      </button>

                      {showChildren && (
                        <div className="ms-3 space-y-0.5 border-s border-[#1B324B] ps-2 py-0.5">
                          {childModules.map((sub) => {
                            const SubIcon = ICON_MAP[sub.iconName] ?? LayoutDashboard;
                            const subActive =
                              activeModuleId === sub.id ||
                              (sub.id === 'lg_leads' &&
                                activeModuleId === 'lg_buyer_profile') ||
                              (sub.id === 'pc_master' &&
                                activeModuleId === 'pc_product_detail') ||
                              (sub.id === 'mi_countries' &&
                                activeModuleId === 'mi_country_profile');
                            const subLabel = t.modules[sub.id].title;

                            return (
                              <button
                                key={sub.id}
                                type="button"
                                onClick={() => handleSelect(sub.id)}
                                className={cn(
                                  'flex w-full items-center gap-2 rounded px-2 py-1.5 text-[11px] font-medium transition-colors',
                                  subActive
                                    ? 'bg-[#1B3A5C] text-white'
                                    : 'text-slate-400 hover:bg-[#11273F] hover:text-slate-200'
                                )}
                              >
                                <SubIcon
                                  className={cn(
                                    'h-3.5 w-3.5 shrink-0',
                                    subActive ? 'text-[#2DD4BF]' : 'text-slate-500'
                                  )}
                                />
                                <span className="flex-1 text-start truncate whitespace-nowrap">
                                  {subLabel}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </nav>

        {/* Footer Architecture Scope */}
        {!isCollapsed && (
          <div className="shrink-0 border-t border-[#1B324B] px-4 py-3 text-[11px] text-slate-400">
            <div className="font-medium text-slate-300">Phase 04 · Market Intel Active</div>
            <div className="mt-0.5 text-slate-400">
              {MODULE_REGISTRY.filter((m) => m.status === 'implemented').length} active ·{' '}
              {MODULE_REGISTRY.filter((m) => !m.hiddenInSidebar).length} nav routes
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      {/* Desktop Sticky Sidebar */}
      <aside
        className={cn(
          'hidden lg:block lg:shrink-0 border-e border-[#1B324B] transition-[width] duration-150',
          collapsed ? 'lg:w-[68px]' : 'lg:w-[264px]'
        )}
      >
        <div className="sticky top-0 h-screen">{renderNav(false)}</div>
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50"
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
