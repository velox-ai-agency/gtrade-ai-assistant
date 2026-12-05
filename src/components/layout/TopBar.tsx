import { useMemo, useState } from 'react';
import {
  Bell,
  Building2,
  ChevronDown,
  ChevronRight,
  Globe,
  Menu,
  Moon,
  Search,
  Sparkles,
  Sun,
  User,
} from 'lucide-react';
import { getModuleById, MODULE_REGISTRY } from '../../config/modules';
import { getTranslations } from '../../i18n';
import {
  CurrencyCode,
  Locale,
  NotificationItem,
  OrgBranchUnit,
  TenantCompany,
} from '../../types/domain';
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
  theme?: 'light' | 'dark';
  onToggleTheme?: () => void;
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
  theme = 'light',
  onToggleTheme,
}: TopBarProps) {
  const t = getTranslations(locale);
  const currentModule = getModuleById(activeModuleId);

  const [searchFocused, setSearchFocused] = useState(false);
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const activeBranch = branches.find((b) => b.id === activeBranchId) ?? null;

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
    <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
      <div className="flex h-14 items-center justify-between gap-4 px-4 sm:px-6">
        {/* Zone 1: Mobile Drawer + Breadcrumb */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label={t.topBar.toggleSidebar}
            className="inline-flex h-9 w-9 items-center justify-center rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] lg:hidden shrink-0"
          >
            <Menu className="h-4 w-4" />
          </button>

          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 type-caption min-w-0">
            <span className="hidden sm:inline text-[var(--text-muted)] whitespace-nowrap">
              {t.navSections[currentModule.sectionId]}
            </span>
            <ChevronRight className="hidden sm:inline h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] rtl:rotate-180" />
            <span className="type-body font-semibold text-[var(--text-primary)] truncate">
              {t.modules[currentModule.id].title}
            </span>
          </nav>
        </div>

        {/* Zone 2 & 3: Search + Theme + Consolidated Workspace & Primary Ask Action */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Quick Module Search */}
          <div className="relative hidden md:block w-48 lg:w-56">
            <Search className="pointer-events-none absolute start-2.5 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
            <Input
              type="search"
              value={globalSearch}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setTimeout(() => setSearchFocused(false), 160)}
              onChange={(e) => onChangeGlobalSearch(e.target.value)}
              placeholder={t.topBar.searchPlaceholder}
              className="ps-8 h-9 text-[12px]"
            />
            {searchFocused && matchedModules.length > 0 && (
              <div className="absolute start-0 top-10 z-40 w-72 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-1 shadow-[var(--shadow-popover)]">
                {matchedModules.map((mod) => (
                  <button
                    key={mod.id}
                    type="button"
                    onMouseDown={() => {
                      onSelectModule(mod.id);
                      setSearchFocused(false);
                    }}
                    className="flex w-full flex-col px-3 py-2 text-start hover:bg-[var(--bg-surface-muted)]"
                  >
                    <span className="text-[13px] font-semibold text-[var(--text-primary)]">
                      {t.modules[mod.id].title}
                    </span>
                    <span className="type-caption text-[var(--text-muted)]">
                      {t.navSections[mod.sectionId]}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Unified Workspace Context Dropdown (Company, Branch, Currency, Language, Mode) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setWorkspaceOpen((v) => !v);
                setNotifOpen(false);
                setProfileOpen(false);
              }}
              data-testid="topbar-workspace-btn"
              className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-2.5 text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] whitespace-nowrap shrink-0"
            >
              <Building2 className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" />
              <span className="font-mono font-semibold tabular-nums">{activeCompany.code}</span>
              {activeBranch && (
                <span className="hidden xl:inline text-[var(--text-muted)]">· {activeBranch.code}</span>
              )}
              <span className="text-[var(--text-muted)]" aria-hidden="true">·</span>
              <span className="font-mono text-[var(--text-secondary)]">{currency}</span>
              <ChevronDown className="h-3 w-3 text-[var(--text-muted)]" />
            </button>

            {workspaceOpen && (
              <div className="absolute end-0 top-10 z-40 w-72 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-popover)] space-y-3 text-[12px]">
                <div className="space-y-1">
                  <label className="block type-caption font-medium">
                    {t.topBar.companyLabel}
                  </label>
                  <Select
                    aria-label={t.topBar.companyLabel}
                    value={activeCompany.id}
                    onChange={(e) => onChangeCompany(e.target.value)}
                    className="h-9 w-full text-[12px]"
                  >
                    {companies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {locale === 'ar' ? c.nameAr : c.name}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="space-y-1">
                  <label className="block type-caption font-medium">
                    {t.topBar.branchLabel}
                  </label>
                  <Select
                    aria-label={t.topBar.branchLabel}
                    value={activeBranchId || ''}
                    onChange={(e) =>
                      onChangeBranch(e.target.value ? e.target.value : null)
                    }
                    className="h-9 w-full text-[12px]"
                  >
                    <option value="">{t.topBar.allBranches}</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        [{b.code}] {locale === 'ar' ? b.nameAr : b.name}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="block type-caption font-medium">
                      {t.topBar.currencyLabel}
                    </label>
                    <Select
                      aria-label={t.topBar.currencyLabel}
                      value={currency}
                      onChange={(e) => onChangeCurrency(e.target.value as CurrencyCode)}
                      className="h-9 w-full font-mono text-[12px]"
                    >
                      <option value="USD">USD ($)</option>
                      <option value="EUR">EUR (€)</option>
                      <option value="EGP">EGP</option>
                    </Select>
                  </div>

                  <div className="space-y-1">
                    <span className="block type-caption font-medium">
                      {locale === 'ar' ? 'اللغة' : 'Language'}
                    </span>
                    <button
                      type="button"
                      onClick={() => onChangeLocale(locale === 'en' ? 'ar' : 'en')}
                      className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-[var(--radius-base)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] whitespace-nowrap"
                    >
                      <Globe className="h-3.5 w-3.5 text-[var(--primary)]" />
                      <span>{locale === 'en' ? 'العربية' : 'English'}</span>
                    </button>
                  </div>
                </div>

                <div className="border-t border-[var(--border-subtle)] pt-2.5 flex items-center justify-between">
                  <span className="type-caption text-[var(--text-muted)]">
                    {hermesStatus?.appMode === 'live'
                      ? t.systemSettings.activeBannerLive
                      : t.systemSettings.activeBannerDemo}
                  </span>
                  <button
                    type="button"
                    data-testid="topbar-runtime-mode-btn"
                    onClick={() => {
                      onSelectModule('system_configuration');
                      setWorkspaceOpen(false);
                    }}
                    className="text-[12px] font-semibold text-[var(--primary)] hover:underline"
                  >
                    {locale === 'ar' ? 'تغيير الوضع' : 'Configure'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Light / Dark Theme Option */}
          {onToggleTheme && (
            <button
              type="button"
              onClick={onToggleTheme}
              data-testid="theme-toggle-btn"
              aria-label={
                theme === 'dark'
                  ? locale === 'ar'
                    ? 'التبديل للوضع الفاتح'
                    : 'Switch to light theme'
                  : locale === 'ar'
                    ? 'التبديل للوضع الداكن'
                    : 'Switch to dark theme'
              }
              title={
                theme === 'dark'
                  ? locale === 'ar'
                    ? 'الوضع الفاتح'
                    : 'Light theme'
                  : locale === 'ar'
                    ? 'الوضع الداكن'
                    : 'Dark theme'
              }
              className="inline-flex h-9 w-9 items-center justify-center rounded-[var(--radius-base)] text-[var(--text-muted)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] shrink-0"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
          )}

          {/* Notifications Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setNotifOpen((v) => !v);
                setWorkspaceOpen(false);
                setProfileOpen(false);
              }}
              aria-label={t.topBar.notifications}
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-[var(--radius-base)] text-[var(--text-muted)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] shrink-0"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute end-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--primary)] px-1 font-mono text-[10px] font-semibold text-[var(--primary-foreground)] tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute end-0 top-10 z-40 w-80 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-popover)]">
                <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-2.5">
                  <span className="text-[12px] font-semibold text-[var(--text-primary)]">
                    {t.topBar.notifications}
                  </span>
                  <button
                    type="button"
                    onClick={onMarkAllNotificationsRead}
                    className="text-[12px] font-medium text-[var(--primary)] hover:underline"
                  >
                    {t.topBar.markAllRead}
                  </button>
                </div>
                <div className="divide-y divide-[var(--border-subtle)] max-h-72 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <p className="p-4 type-caption">{t.topBar.noNotifications}</p>
                  ) : (
                    notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          onSelectModule(n.moduleId as ModuleId);
                          setNotifOpen(false);
                        }}
                        className="flex w-full flex-col gap-0.5 px-4 py-2.5 text-start hover:bg-[var(--bg-surface-muted)]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-[12px] ${
                              n.read
                                ? 'font-medium text-[var(--text-secondary)]'
                                : 'font-semibold text-[var(--text-primary)]'
                            }`}
                          >
                            {n.title}
                          </span>
                          <span className="font-mono text-[11px] text-[var(--text-muted)] shrink-0 tabular-nums">
                            {n.timeAgo}
                          </span>
                        </div>
                        <span className="type-caption">{n.detail}</span>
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
                setWorkspaceOpen(false);
                setNotifOpen(false);
              }}
              aria-label={t.topBar.profileMenuTitle}
              className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-base)] px-2.5 text-[12px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] whitespace-nowrap shrink-0"
            >
              <User className="h-4 w-4 text-[var(--text-muted)]" />
              <span className="hidden lg:inline">{t.topBar.demoUserRole}</span>
            </button>

            {profileOpen && (
              <div className="absolute end-0 top-10 z-40 w-72 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-popover)] space-y-3 text-[12px]">
                <div>
                  <p className="font-semibold text-[var(--text-primary)]">
                    {t.topBar.profileMenuTitle}
                  </p>
                  <p className="mt-1 type-caption leading-relaxed">
                    {t.topBar.profileMenuNote}
                  </p>
                </div>

                <div className="border-t border-[var(--border-subtle)] pt-2.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--text-muted)]">{t.topBar.companyLabel}</span>
                    <span className="font-mono font-semibold text-[var(--text-primary)]">
                      {activeCompany.code}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--text-muted)]">
                      {locale === 'ar' ? 'اللغة' : 'Language'}
                    </span>
                    <button
                      type="button"
                      onClick={() => onChangeLocale(locale === 'en' ? 'ar' : 'en')}
                      className="font-semibold text-[var(--primary)] hover:underline"
                    >
                      {locale === 'en' ? 'Switch to العربية' : 'Switch to English'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Primary Topbar Action: Ask Assistant Toggle */}
          <Button
            type="button"
            variant={assistantOpen ? 'primary' : 'secondary'}
            size="sm"
            onClick={onToggleAssistant}
            data-testid="toggle-assistant-btn"
            className="h-9 text-[12px] whitespace-nowrap shrink-0"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.hermesAssistant.askButton}</span>
          </Button>
        </div>
      </div>
    </header>
  );
}
