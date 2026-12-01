import { useMemo, useState } from 'react';
import {
  Bell,
  ChevronRight,
  Globe,
  Menu,
  Search,
  Sparkles,
  User,
} from 'lucide-react';
import { getModuleById, MODULE_REGISTRY } from '../../config/modules';
import { getTranslations } from '../../i18n';
import { CurrencyCode, Locale, NotificationItem, OrgBranchUnit, TenantCompany } from '../../types/domain';
import { HermesStatusPayload } from '../../types/hermes';
import { ModuleId } from '../../types/navigation';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Select } from '../ui/select';

interface TopBarProps {
  locale: Locale;
  activeModuleId: ModuleId;
  companies: TenantCompany[];
  activeCompany: TenantCompany;
  branches: OrgBranchUnit[];
  activeBranchId: string | null;
  currency: CurrencyCode;
  globalSearch: string;
  notifications: NotificationItem[];
  onOpenMobileMenu: () => void;
  onSelectModule: (id: ModuleId) => void;
  onChangeLocale: (loc: Locale) => void;
  onChangeCompany: (companyId: string) => void;
  onChangeBranch: (branchId: string | null) => void;
  onChangeCurrency: (curr: CurrencyCode) => void;
  onChangeGlobalSearch: (query: string) => void;
  onMarkAllNotificationsRead: () => void;
  assistantOpen: boolean;
  onToggleAssistant: () => void;
  hermesStatus?: HermesStatusPayload | null;
}

export function TopBar({
  locale,
  activeModuleId,
  companies,
  activeCompany,
  branches,
  activeBranchId,
  currency,
  globalSearch,
  notifications,
  onOpenMobileMenu,
  onSelectModule,
  onChangeLocale,
  onChangeCompany,
  onChangeBranch,
  onChangeCurrency,
  onChangeGlobalSearch,
  onMarkAllNotificationsRead,
  assistantOpen,
  onToggleAssistant,
  hermesStatus,
}: TopBarProps) {
  const t = getTranslations(locale);
  const currentModule = getModuleById(activeModuleId);

  const [searchFocused, setSearchFocused] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const matchedModules = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return [];
    return MODULE_REGISTRY.filter((m) => {
      const title = t.modules[m.id].title.toLowerCase();
      const desc = t.modules[m.id].shortDesc.toLowerCase();
      return title.includes(q) || desc.includes(q) || m.routePath.includes(q);
    }).slice(0, 6);
  }, [globalSearch, t]);

  return (
    <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        {/* Left: Mobile drawer + Breadcrumb */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label={t.topBar.toggleSidebar}
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-[#F1F5F9] lg:hidden"
          >
            <Menu className="h-4 w-4" />
          </button>

          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs min-w-0">
            <span className="text-[#64748B] whitespace-nowrap">
              {t.navSections[currentModule.sectionId]}
            </span>
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#94A3B8] rtl:rotate-180" />
            <span className="font-semibold text-[#0F172A] truncate">
              {t.modules[currentModule.id].title}
            </span>
          </nav>
        </div>

        {/* Center/Right: Global Search, Company/Branch context, Notifications, Hermes, Profile */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Global Search */}
          <div className="relative w-52 sm:w-64">
            <Search className="pointer-events-none absolute start-2.5 top-2.5 h-3.5 w-3.5 text-[#94A3B8]" />
            <Input
              type="search"
              value={globalSearch}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setTimeout(() => setSearchFocused(false), 160)}
              onChange={(e) => onChangeGlobalSearch(e.target.value)}
              placeholder={t.topBar.searchPlaceholder}
              className="ps-8 h-8 text-xs"
            />
            {searchFocused && matchedModules.length > 0 && (
              <div className="absolute start-0 top-9 z-40 w-72 rounded-md border border-[#E2E8F0] bg-white py-1 shadow-md">
                {matchedModules.map((mod) => (
                  <button
                    key={mod.id}
                    type="button"
                    onMouseDown={() => {
                      onSelectModule(mod.id);
                      setSearchFocused(false);
                    }}
                    className="flex w-full flex-col px-3 py-2 text-start hover:bg-[#F8FAFC]"
                  >
                    <span className="text-xs font-semibold text-[#0F172A]">
                      {t.modules[mod.id].title}
                    </span>
                    <span className="text-[11px] text-[#64748B]">
                      {t.navSections[mod.sectionId]} · {mod.routePath}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Language Selector */}
          <div className="hidden sm:inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2 h-8">
            <Globe className="h-3.5 w-3.5 text-[#0D9488]" />
            <button
              type="button"
              onClick={() => onChangeLocale(locale === 'en' ? 'ar' : 'en')}
              className="text-xs font-semibold text-[#0F172A] hover:text-[#0D9488] whitespace-nowrap"
            >
              {locale === 'en' ? 'العربية' : 'English'}
            </button>
          </div>

          {/* Demo / Live Runtime Mode Switch Link */}
          <button
            type="button"
            onClick={() => onSelectModule('system_configuration')}
            data-testid="topbar-runtime-mode-btn"
            className={`hidden sm:inline-flex items-center gap-1.5 rounded-md border px-2.5 h-8 text-xs font-semibold transition-colors whitespace-nowrap ${
              hermesStatus?.appMode === 'live'
                ? 'border-[#0F2942] bg-[#0F2942] text-white hover:bg-[#1E3A5F]'
                : 'border-[#0D9488]/40 bg-[#F0FDFA] text-[#0F766E] hover:bg-[#CCFBF1]'
            }`}
          >
            <span
              className={`inline-block h-2 w-2 rounded-full ${
                hermesStatus?.appMode === 'live' ? 'bg-[#38BDF8]' : 'bg-[#0D9488]'
              }`}
            />
            <span>
              {hermesStatus?.appMode === 'live'
                ? t.systemSettings.activeBannerLive
                : t.systemSettings.activeBannerDemo}
            </span>
          </button>

          {/* Side Assistant Toggle */}
          <Button
            type="button"
            variant={assistantOpen ? 'secondary' : 'outline'}
            size="sm"
            onClick={onToggleAssistant}
            data-testid="toggle-assistant-btn"
            className="h-8 text-xs"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{t.hermesAssistant.toggleButton}</span>
          </Button>

          {/* Notifications Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setNotifOpen((v) => !v);
                setProfileOpen(false);
              }}
              aria-label={t.topBar.notifications}
              className="relative inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -end-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#0D9488] px-1 font-mono text-[10px] font-semibold text-white">
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute end-0 top-10 z-40 w-80 rounded-lg border border-[#E2E8F0] bg-white shadow-md">
                <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-2.5">
                  <span className="text-xs font-semibold text-[#0F172A]">
                    {t.topBar.notifications}
                  </span>
                  <button
                    type="button"
                    onClick={onMarkAllNotificationsRead}
                    className="text-[11px] font-medium text-[#0D9488] hover:underline"
                  >
                    {t.topBar.markAllRead}
                  </button>
                </div>
                <div className="divide-y divide-[#E2E8F0] max-h-72 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <p className="p-4 text-xs text-[#64748B]">
                      {t.topBar.noNotifications}
                    </p>
                  ) : (
                    notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          onSelectModule(n.moduleId as ModuleId);
                          setNotifOpen(false);
                        }}
                        className="flex w-full flex-col gap-0.5 px-4 py-2.5 text-start hover:bg-[#F8FAFC]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-xs ${
                              n.read
                                ? 'font-medium text-[#475569]'
                                : 'font-semibold text-[#0F172A]'
                            }`}
                          >
                            {n.title}
                          </span>
                          <span className="font-mono text-[10px] text-[#64748B] shrink-0">
                            {n.timeAgo}
                          </span>
                        </div>
                        <span className="text-[11px] text-[#64748B]">
                          {n.detail}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* User Profile Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setProfileOpen((v) => !v);
                setNotifOpen(false);
              }}
              aria-label={t.topBar.profileMenuTitle}
              className="inline-flex h-8 items-center gap-2 rounded-md border border-[#E2E8F0] bg-white px-2.5 text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9]"
            >
              <User className="h-3.5 w-3.5 text-[#0F2942]" />
              <span className="hidden md:inline whitespace-nowrap">
                {t.topBar.demoUserRole}
              </span>
            </button>

            {profileOpen && (
              <div className="absolute end-0 top-10 z-40 w-72 rounded-lg border border-[#E2E8F0] bg-white p-4 shadow-md space-y-3 text-xs">
                <div>
                  <p className="font-semibold text-[#0F172A]">
                    {t.topBar.profileMenuTitle}
                  </p>
                  <p className="mt-1 text-[11px] text-[#64748B] leading-relaxed">
                    {t.topBar.profileMenuNote}
                  </p>
                </div>

                <div className="border-t border-[#E2E8F0] pt-2.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[#64748B]">{t.topBar.companyLabel}</span>
                    <span className="font-mono font-semibold text-[#0F172A]">
                      {activeCompany.code}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#64748B]">Language</span>
                    <button
                      type="button"
                      onClick={() => onChangeLocale(locale === 'en' ? 'ar' : 'en')}
                      className="font-semibold text-[#0D9488] hover:underline"
                    >
                      {locale === 'en' ? 'Switch to العربية' : 'Switch to English'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Multi-Company / Multi-Branch / Multi-Currency Enterprise Context Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2 sm:px-6 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-medium text-[#64748B]">
              {t.topBar.companyLabel}:
            </span>
            <Select
              aria-label={t.topBar.companyLabel}
              value={activeCompany.id}
              onChange={(e) => onChangeCompany(e.target.value)}
              className="h-7 text-xs"
            >
              {companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {locale === 'ar' ? c.nameAr : c.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-medium text-[#64748B]">
              {t.topBar.branchLabel}:
            </span>
            <Select
              aria-label={t.topBar.branchLabel}
              value={activeBranchId || ''}
              onChange={(e) =>
                onChangeBranch(e.target.value ? e.target.value : null)
              }
              className="h-7 text-xs"
            >
              <option value="">{t.topBar.allBranches}</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  [{b.code}] {locale === 'ar' ? b.nameAr : b.name}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-medium text-[#64748B]">
              {t.topBar.currencyLabel}:
            </span>
            <Select
              aria-label={t.topBar.currencyLabel}
              value={currency}
              onChange={(e) => onChangeCurrency(e.target.value as CurrencyCode)}
              className="h-7 font-mono text-xs"
            >
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
              <option value="EGP">EGP</option>
            </Select>
          </div>
        </div>
      </div>
    </header>
  );
}
