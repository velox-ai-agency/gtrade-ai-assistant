import * as React from 'react';
import { getModuleById } from '../../config/modules';
import { getTranslations } from '../../i18n';
import {
  CurrencyCode,
  Locale,
  NotificationItem,
  OrgBranchUnit,
  TenantCompany,
} from '../../types/domain';
import {
  DataClassificationMode,
  HermesStatusPayload,
  ScopedRecordRef,
} from '../../types/hermes';
import { ModuleId } from '../../types/navigation';
import {
  ProposalAppliedCallbackPayload,
  SideAssistantPanel,
} from '../assistant/SideAssistantPanel';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';

interface AppShellProps {
  locale: Locale;
  activeModuleId: ModuleId;
  sidebarCollapsed: boolean;
  mobileMenuOpen: boolean;
  companies: TenantCompany[];
  activeCompany: TenantCompany;
  branches: OrgBranchUnit[];
  activeBranchId: string | null;
  currency: CurrencyCode;
  globalSearch: string;
  notifications: NotificationItem[];
  assistantOpen: boolean;
  activeScope: ScopedRecordRef;
  hermesStatus: HermesStatusPayload | null;
  hermesChecking: boolean;
  hermesVerifyingControls: boolean;
  dataScope: DataClassificationMode;
  onToggleAssistant: () => void;
  onCloseAssistant: () => void;
  onRefreshHermesStatus: () => Promise<void>;
  onVerifyHermesControls: () => Promise<void>;
  onChangeDataScope: (mode: DataClassificationMode) => void;
  onProposalApplied?: (payload: ProposalAppliedCallbackPayload) => void;
  onToggleSidebarCollapse: () => void;
  onSetMobileMenuOpen: (open: boolean) => void;
  onSelectModule: (id: ModuleId) => void;
  onChangeLocale: (loc: Locale) => void;
  onChangeCompany: (companyId: string) => void;
  onChangeBranch: (branchId: string | null) => void;
  onChangeCurrency: (curr: CurrencyCode) => void;
  onChangeGlobalSearch: (q: string) => void;
  onMarkAllNotificationsRead: () => void;
  children: React.ReactNode;
}

export function AppShell({
  locale,
  activeModuleId,
  sidebarCollapsed,
  mobileMenuOpen,
  companies,
  activeCompany,
  branches,
  activeBranchId,
  currency,
  globalSearch,
  notifications,
  assistantOpen,
  activeScope,
  hermesStatus,
  hermesChecking,
  hermesVerifyingControls,
  dataScope,
  onToggleAssistant,
  onCloseAssistant,
  onRefreshHermesStatus,
  onVerifyHermesControls,
  onChangeDataScope,
  onProposalApplied,
  onToggleSidebarCollapse,
  onSetMobileMenuOpen,
  onSelectModule,
  onChangeLocale,
  onChangeCompany,
  onChangeBranch,
  onChangeCurrency,
  onChangeGlobalSearch,
  onMarkAllNotificationsRead,
  children,
}: AppShellProps) {
  const t = getTranslations(locale);
  const currentModule = getModuleById(activeModuleId);

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] text-[#0F172A]">
      <Sidebar
        locale={locale}
        activeModuleId={activeModuleId}
        collapsed={sidebarCollapsed}
        mobileOpen={mobileMenuOpen}
        onSelectModule={onSelectModule}
        onToggleCollapse={onToggleSidebarCollapse}
        onCloseMobile={() => onSetMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          locale={locale}
          activeModuleId={activeModuleId}
          companies={companies}
          activeCompany={activeCompany}
          branches={branches}
          activeBranchId={activeBranchId}
          currency={currency}
          globalSearch={globalSearch}
          notifications={notifications}
          onOpenMobileMenu={() => onSetMobileMenuOpen(true)}
          onSelectModule={onSelectModule}
          onChangeLocale={onChangeLocale}
          onChangeCompany={onChangeCompany}
          onChangeBranch={onChangeBranch}
          onChangeCurrency={onChangeCurrency}
          onChangeGlobalSearch={onChangeGlobalSearch}
          onMarkAllNotificationsRead={onMarkAllNotificationsRead}
          assistantOpen={assistantOpen}
          onToggleAssistant={onToggleAssistant}
          hermesStatus={hermesStatus}
        />

        {/* Honest Sample-Data & Architecture Notice */}
        <div className="border-b border-[#E2E8F0] bg-[#EFF6FF] px-4 py-2 text-[11px] text-[#1E3A5F] sm:px-6">
          <div className="mx-auto max-w-[1440px]">{t.demoNotice}</div>
        </div>

        <div className="flex min-h-0 flex-1">
          <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6 min-w-0">
            {children}
          </main>

          <SideAssistantPanel
            locale={locale}
            open={assistantOpen}
            screenName={t.modules[currentModule.id].title}
            activeScope={activeScope}
            hermesStatus={hermesStatus}
            checkingStatus={hermesChecking}
            verifyingControls={hermesVerifyingControls}
            dataScope={dataScope}
            onChangeDataScope={onChangeDataScope}
            onRefreshStatus={onRefreshHermesStatus}
            onVerifyControls={onVerifyHermesControls}
            onProposalApplied={onProposalApplied}
            onClose={onCloseAssistant}
          />
        </div>
      </div>
    </div>
  );
}
