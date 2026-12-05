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
  pendingAssistantAction?: { prompt: string; nonce: number } | null;
  onToggleAssistant: () => void;
  onCloseAssistant: () => void;
  onRefreshHermesStatus: () => Promise<void>;
  onVerifyHermesControls: () => Promise<void>;
  onChangeDataScope: (mode: DataClassificationMode) => void;
  onProposalApplied?: (payload: ProposalAppliedCallbackPayload) => void;
  onApplyEditedProposal?: (
    proposal: import('../../types/hermes').AssistantProposal,
    editedValue: string
  ) => Promise<void>;
  onAcceptReplySuggestion?: (
    scope: ScopedRecordRef,
    finalText: string
  ) => Promise<void> | void;
  onToggleSidebarCollapse: () => void;
  onSetMobileMenuOpen: (open: boolean) => void;
  onSelectModule: (id: ModuleId) => void;
  onChangeLocale: (loc: Locale) => void;
  onChangeCompany: (companyId: string) => void;
  onChangeBranch: (branchId: string | null) => void;
  onChangeCurrency: (curr: CurrencyCode) => void;
  onChangeGlobalSearch: (q: string) => void;
  onMarkAllNotificationsRead: () => void;
  theme?: 'light' | 'dark';
  onToggleTheme?: () => void;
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
  pendingAssistantAction = null,
  onToggleAssistant,
  onCloseAssistant,
  onRefreshHermesStatus,
  onVerifyHermesControls,
  onChangeDataScope,
  onProposalApplied,
  onApplyEditedProposal,
  onAcceptReplySuggestion,
  onToggleSidebarCollapse,
  onSetMobileMenuOpen,
  onSelectModule,
  onChangeLocale,
  onChangeCompany,
  onChangeBranch,
  onChangeCurrency,
  onChangeGlobalSearch,
  onMarkAllNotificationsRead,
  theme = 'light',
  onToggleTheme,
  children,
}: AppShellProps) {
  const t = getTranslations(locale);
  const currentModule = getModuleById(activeModuleId);

  return (
    <div className="min-h-screen flex bg-[var(--bg-canvas)] text-[var(--text-primary)]">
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
          theme={theme}
          onToggleTheme={onToggleTheme}
        />

        <div className="flex min-h-0 flex-1">
          <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 sm:px-6 min-w-0">
            {children}
          </main>

          <SideAssistantPanel
            key={`${activeCompany.id}:${activeScope.recordType}:${activeScope.recordId}`}
            locale={locale}
            open={assistantOpen}
            screenName={t.modules[currentModule.id].title}
            activeScope={activeScope}
            hermesStatus={hermesStatus}
            checkingStatus={hermesChecking}
            verifyingControls={hermesVerifyingControls}
            dataScope={dataScope}
            pendingAssistantAction={pendingAssistantAction}
            onChangeDataScope={onChangeDataScope}
            onRefreshStatus={onRefreshHermesStatus}
            onVerifyControls={onVerifyHermesControls}
            onProposalApplied={onProposalApplied}
            onApplyEditedProposal={onApplyEditedProposal}
            onAcceptReplySuggestion={onAcceptReplySuggestion}
            onOpenSystemSettings={() => {
              onSelectModule('system_configuration');
              onCloseAssistant();
            }}
            onClose={onCloseAssistant}
          />
        </div>
      </div>
    </div>
  );
}
