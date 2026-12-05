import {
  ArrowLeft,
  Globe,
  HelpCircle,
  Mail,
  Phone,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { getTranslations } from '../../i18n';
import { formatCurrencyValue, formatDateLabel } from '../../lib/utils';
import { LeadIntelligenceState } from '../../services/leadIntelligenceService';
import { CurrencyCode, Locale } from '../../types/domain';
import { ScopedRecordRef } from '../../types/hermes';
import { ModuleId } from '../../types/navigation';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { DataTable, DataTableColumn } from '../ui/data-table';
import { Select } from '../ui/select';
import { StatusBadge } from '../ui/status-badge';
import { TabsBar } from '../ui/tabs';
import {
  LeadModuleShell,
  ProvenanceTag,
  RiskIndicator,
  VerificationIndicator,
} from './LeadModuleShell';

interface BuyerProfilePageProps {
  locale: Locale;
  currency: CurrencyCode;
  state: LeadIntelligenceState;
  selectedLeadId: string;
  onSelectLeadId: (leadId: string) => void;
  onNavigate: (moduleId: ModuleId) => void;
  onStartDueDiligence: (leadId: string) => void;
  onScopeChange?: (scope: ScopedRecordRef) => void;
  onTriggerAssistantAction?: (prompt: string) => void;
}

type ProfileTabId =
  | 'company_info'
  | 'business_activities'
  | 'key_contacts'
  | 'trade_intelligence'
  | 'documents'
  | 'timeline';

export function BuyerProfilePage({
  locale,
  currency,
  state,
  selectedLeadId,
  onSelectLeadId,
  onNavigate,
  onStartDueDiligence,
  onScopeChange,
  onTriggerAssistantAction,
}: BuyerProfilePageProps) {
  const t = getTranslations(locale);
  const [activeTab, setActiveTab] = useState<ProfileTabId>('company_info');

  const lead =
    state.leads.find((l) => l.id === selectedLeadId) ?? state.leads[0];
  const company = state.companies.find((c) => c.id === lead?.buyerCompanyId);
  const ddCase = lead ? state.cases.find((c) => c.leadId === lead.id) : undefined;
  const leadActivities = lead
    ? state.activities.filter(
        (a) => a.leadId === lead.id || a.buyerCompanyId === lead.buyerCompanyId
      )
    : [];

  const isAiDiscovered = Boolean(
    lead?.leadSourceName.toLowerCase().includes('ai') ||
      company?.businessActivity.provenance === 'ai_inference'
  );

  useEffect(() => {
    if (!onScopeChange || !lead || !company) return;
    onScopeChange({
      recordType: 'workspace',
      recordId: ddCase?.id ?? lead.id,
      taskType: 'workspace_assist',
      screenName: t.modules.lg_buyer_profile.title,
      label: `${lead.leadCode} · ${company.legalName}`,
      openDraftSnapshot: {
        leadCode: lead.leadCode,
        companyName: company.legalName,
        country: company.registrationCountry,
        website: company.website,
        riskLevel: lead.riskLevel,
        qualificationStatus: lead.qualificationStatus,
        dueDiligenceStatus: lead.dueDiligenceStatus,
        unverifiedAiLead: isAiDiscovered,
      },
    });
  }, [
    ddCase?.id,
    lead?.id,
    lead?.leadCode,
    lead?.riskLevel,
    lead?.qualificationStatus,
    lead?.dueDiligenceStatus,
    company?.legalName,
    company?.registrationCountry,
    company?.website,
    isAiDiscovered,
    onScopeChange,
    t.modules.lg_buyer_profile.title,
  ]);

  if (!lead || !company) return null;

  const tabs: Array<{ id: ProfileTabId; label: string; count?: number }> = [
    {
      id: 'company_info',
      label: locale === 'ar' ? 'بيانات الشركة' : 'Company Information',
    },
    {
      id: 'business_activities',
      label: locale === 'ar' ? 'الأنشطة التجارية' : 'Business Activities',
    },
    {
      id: 'key_contacts',
      label: locale === 'ar' ? 'جهات الاتصال' : 'Key Contacts',
      count: company.contacts.length,
    },
    {
      id: 'trade_intelligence',
      label: locale === 'ar' ? 'الذكاء التجاري والاستيراد' : 'Trade Intelligence',
      count: company.tradeRecords.length,
    },
    {
      id: 'documents',
      label: locale === 'ar' ? 'المستندات' : 'Company Documents',
      count: company.documents.length,
    },
    {
      id: 'timeline',
      label: locale === 'ar' ? 'سجل البحث والنشاط' : 'Research Timeline',
      count: leadActivities.length,
    },
  ];

  const contactColumns: DataTableColumn<(typeof company.contacts)[number]>[] = [
    {
      id: 'name',
      header: locale === 'ar' ? 'الاسم والمنصب' : 'Contact Name & Role',
      render: (c) => (
        <div>
          <div className="font-semibold text-[var(--text-primary)]">{c.fullName}</div>
          <div className="type-caption text-[var(--text-muted)]">
            {c.position} · {c.department}
          </div>
        </div>
      ),
    },
    {
      id: 'channels',
      header: locale === 'ar' ? 'البريد والهاتف' : 'Email & Phone',
      render: (c) => (
        <div className="type-caption">
          <div className="text-[var(--text-primary)]">{c.businessEmail ?? '—'}</div>
          <div className="text-[var(--text-muted)]">{c.phone ?? '—'}</div>
        </div>
      ),
    },
    {
      id: 'authority',
      header: locale === 'ar' ? 'صلاحية القرار' : 'Authority',
      render: (c) => (
        <span className="type-caption font-medium text-[var(--text-secondary)]">
          {c.decisionAuthority.replace(/_/g, ' ')}
        </span>
      ),
    },
    {
      id: 'verification',
      header: locale === 'ar' ? 'حالة التحقق' : 'Verification & Method',
      render: (c) => (
        <div>
          <StatusBadge
            status={c.verificationStatus.includes('verified') && !c.verificationStatus.includes('unverified') ? 'verified' : 'review'}
            label={c.verificationStatus.replace(/_/g, ' ')}
          />
          <div className="mt-0.5 type-caption text-[var(--text-muted)]">
            {c.verificationMethodNote}
          </div>
        </div>
      ),
    },
  ];

  const tradeColumns: DataTableColumn<(typeof company.tradeRecords)[number]>[] = [
    {
      id: 'hs',
      header: 'HS Code & Product',
      render: (tr) => (
        <div>
          <div className="font-mono type-caption font-semibold text-[var(--text-secondary)] tabular-nums">
            {tr.hsCode}
          </div>
          <div className="type-body text-[var(--text-primary)]">{tr.productDescription}</div>
        </div>
      ),
    },
    {
      id: 'corridor',
      header: 'Corridor & Port',
      render: (tr) => (
        <div>
          <div>
            {tr.originCountry} → {tr.destinationCountry}
          </div>
          <div className="type-caption text-[var(--text-muted)]">{tr.portOfEntry}</div>
        </div>
      ),
    },
    {
      id: 'volume',
      header: 'Est. Volume',
      align: 'end',
      cellClassName: 'font-mono font-semibold',
      render: (tr) => `${tr.estimatedQuantity.toLocaleString()} ${tr.uom}`,
    },
    {
      id: 'season',
      header: 'Seasonality',
      render: (tr) => (
        <div>
          <div>{tr.periodLabel}</div>
          <div className="type-caption text-[var(--text-muted)]">{tr.importFrequency}</div>
        </div>
      ),
    },
    {
      id: 'source',
      header: 'Provenance & Source',
      render: (tr) => (
        <div>
          <ProvenanceTag provenance={tr.provenance} locale={locale} />
          <div className="mt-0.5 type-caption text-[var(--text-muted)]">{tr.sourceName}</div>
        </div>
      ),
    },
  ];

  const docColumns: DataTableColumn<(typeof company.documents)[number]>[] = [
    {
      id: 'title',
      header: 'Document Title',
      render: (doc) => (
        <span className="font-semibold text-[var(--text-primary)]">{doc.title}</span>
      ),
    },
    {
      id: 'cat',
      header: 'Category',
      render: (doc) => (
        <span className="text-[var(--text-secondary)]">{doc.category.replace(/_/g, ' ')}</span>
      ),
    },
    {
      id: 'ref',
      header: 'Reference #',
      cellClassName: 'font-mono type-caption tabular-nums',
      render: (doc) => doc.referenceCode,
    },
    {
      id: 'ver',
      header: 'Verification',
      render: (doc) => <VerificationIndicator status={doc.verificationStatus} locale={locale} />,
    },
    {
      id: 'prov',
      header: 'Provenance',
      render: (doc) => <ProvenanceTag provenance={doc.provenance} locale={locale} />,
    },
  ];

  return (
    <LeadModuleShell
      locale={locale}
      activeSubId="lg_buyer_profile"
      title={company.legalName}
      subtitle={`${company.regionOrCity}, ${company.registrationCountry} · ${t.leadIntel.buyerCategories[company.buyerType]}`}
      onNavigate={onNavigate}
      actions={
        <>
          <Select
            value={lead.id}
            onChange={(e) => onSelectLeadId(e.target.value)}
            aria-label="Switch Buyer Profile"
          >
            {state.leads.map((l) => (
              <option key={l.id} value={l.id}>
                {l.leadCode} · {l.companyName}
              </option>
            ))}
          </Select>
          <Button variant="ghost" size="sm" onClick={() => onNavigate('lg_leads')}>
            <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
            <span>{locale === 'ar' ? 'العودة للقاعدة' : 'Back to Leads'}</span>
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => onStartDueDiligence(lead.id)}
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            <span>
              {ddCase
                ? `${locale === 'ar' ? 'فتح الفحص' : 'Open DD Case'} (${ddCase.caseNumber})`
                : locale === 'ar'
                  ? 'بدء الفحص النافي للجهالة'
                  : 'Start Due Diligence'}
            </span>
          </Button>
        </>
      }
    >
      {/* Profile Summary Header Strip */}
      <Card>
        <CardContent className="p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
            <div className="flex flex-wrap items-center gap-2">
              {isAiDiscovered && (
                <StatusBadge
                  status="review"
                  label={t.dashboard.decisions.unverifiedTag}
                />
              )}
              <RiskIndicator level={lead.riskLevel} locale={locale} />
              <StatusBadge
                status={
                  lead.qualificationStatus === 'converted_to_crm' ||
                  lead.qualificationStatus === 'qualified'
                    ? 'verified'
                    : lead.qualificationStatus === 'disqualified'
                      ? 'critical'
                      : 'unknown'
                }
                label={t.leadIntel.qualificationStatuses[lead.qualificationStatus]}
              />
            </div>

            {onTriggerAssistantAction && (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    onTriggerAssistantAction(t.hermesAssistant.actionSummarizeBuyer)
                  }
                >
                  <Sparkles className="h-3.5 w-3.5 text-[var(--primary)]" />
                  <span>{t.hermesAssistant.actionSummarizeBuyer}</span>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    onTriggerAssistantAction(t.hermesAssistant.actionWhatIsMissing)
                  }
                >
                  <HelpCircle className="h-3.5 w-3.5" />
                  <span>{t.hermesAssistant.actionWhatIsMissing}</span>
                </Button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <div className="type-caption text-[var(--text-muted)]">
                {locale === 'ar' ? 'حالة الفحص النافي للجهالة' : 'Due Diligence Status'}
              </div>
              <div className="mt-1 type-body font-semibold text-[var(--text-primary)]">
                {t.leadIntel.caseStatuses[lead.dueDiligenceStatus]}
              </div>
            </div>
            <div>
              <div className="type-caption text-[var(--text-muted)]">
                {locale === 'ar' ? 'القدرة الشرائية التقديرية' : 'Est. Purchasing Potential'}
              </div>
              <div className="mt-1 font-mono type-section-title font-bold text-[var(--text-primary)] tabular-nums">
                {company.estimatedPurchasingPotentialUsd
                  ? formatCurrencyValue(company.estimatedPurchasingPotentialUsd, currency)
                  : 'Unknown'}
              </div>
            </div>
            <div>
              <div className="type-caption text-[var(--text-muted)]">
                {locale === 'ar' ? 'السجل التجاري والضريبي' : 'Registration & Tax ID'}
              </div>
              <div className="mt-1 font-mono type-caption text-[var(--text-primary)] tabular-nums">
                {company.registrationNumber ?? 'Not Provided'}
              </div>
              <div className="font-mono type-caption text-[var(--text-muted)] tabular-nums">
                {company.taxIdNumber ?? 'Tax ID Missing'}
              </div>
            </div>
            <div>
              <div className="type-caption text-[var(--text-muted)]">
                {locale === 'ar' ? 'مسؤول المبيعات والمصدر' : 'Owner & Source'}
              </div>
              <div className="mt-1 type-body font-semibold text-[var(--text-primary)]">
                {lead.assignedSalesperson}
              </div>
              <div className="type-caption text-[var(--text-muted)] truncate">
                {lead.leadSourceName}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <TabsBar items={tabs} activeId={activeTab} onChange={setActiveTab} />

      {activeTab === 'company_info' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>
                {locale === 'ar' ? 'الهوية القانونية وبيانات الاتصال' : 'Legal Identity & Contact Channels'}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 type-body">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="type-caption text-[var(--text-muted)]">Legal Name</span>
                  <div className="font-semibold text-[var(--text-primary)]">{company.legalName}</div>
                </div>
                <div>
                  <span className="type-caption text-[var(--text-muted)]">Trading Name</span>
                  <div className="font-semibold text-[var(--text-primary)]">{company.tradingName}</div>
                </div>
                <div>
                  <span className="type-caption text-[var(--text-muted)]">Year Established</span>
                  <div className="font-mono text-[var(--text-primary)] tabular-nums">
                    {company.yearEstablished ?? 'Unknown'}
                  </div>
                </div>
                <div>
                  <span className="type-caption text-[var(--text-muted)]">Employee Range</span>
                  <div className="text-[var(--text-primary)]">{company.employeeCountRange ?? 'Unknown'}</div>
                </div>
              </div>
              <p className="type-body text-[var(--text-secondary)] leading-relaxed border-t border-[var(--border-subtle)] pt-3">
                {company.businessDescription}
              </p>
              <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-3 type-caption text-[var(--text-secondary)]">
                <div className="flex items-center gap-2">
                  <Globe className="h-3.5 w-3.5 text-[var(--primary)]" />
                  <span>{company.website ?? 'No website recorded'}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Mail className="h-3.5 w-3.5 text-[var(--primary)]" />
                  <span>{company.corporateEmail ?? 'No corporate email'}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Phone className="h-3.5 w-3.5 text-[var(--primary)]" />
                  <span>{company.phoneNumbers.join(', ') || 'No phone recorded'}</span>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>
                {locale === 'ar' ? 'العناوين والمرافق المسجلة' : 'Registered & Operating Facilities'}
              </CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-[var(--border-subtle)] p-0">
              {company.addresses.length === 0 ? (
                <div className="p-5 type-caption text-[var(--text-muted)]">
                  No physical facility addresses documented yet.
                </div>
              ) : (
                company.addresses.map((addr) => (
                  <div key={addr.id} className="px-5 py-3.5 type-body space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold uppercase type-caption text-[var(--text-secondary)]">
                        {addr.addressType.replace(/_/g, ' ')}
                      </span>
                      <VerificationIndicator
                        status={addr.verified ? 'verified' : 'unverified'}
                        locale={locale}
                      />
                    </div>
                    <div className="text-[var(--text-primary)]">{addr.street}</div>
                    <div className="type-caption text-[var(--text-muted)]">
                      {addr.city}, {addr.region}, {addr.country}
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {activeTab === 'business_activities' && (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>
                {locale === 'ar' ? 'الأنشطة التجارية وسلسلة التبريد' : 'Business Model & Cold-Chain Operations'}
              </CardTitle>
              <ProvenanceTag provenance={company.businessActivity.provenance} locale={locale} />
            </div>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2 type-body">
            <div>
              <span className="type-caption text-[var(--text-muted)]">Business Model</span>
              <div className="mt-0.5 font-semibold text-[var(--text-primary)]">
                {company.businessActivity.businessModel}
              </div>
            </div>
            <div>
              <span className="type-caption text-[var(--text-muted)]">Industry Classification</span>
              <div className="mt-0.5 text-[var(--text-primary)]">
                {company.businessActivity.industryClassification}
              </div>
            </div>
            <div>
              <span className="type-caption text-[var(--text-muted)]">Fresh Produce Handled</span>
              <div className="mt-0.5 text-[var(--text-primary)]">
                {company.businessActivity.productsHandled.join(', ')}
              </div>
            </div>
            <div>
              <span className="type-caption text-[var(--text-muted)]">Required Certifications & Compliance</span>
              <div className="mt-0.5 text-[var(--text-primary)]">
                {company.certificationsRequired.join(', ') || 'None specified'}
              </div>
            </div>
            <div>
              <span className="type-caption text-[var(--text-muted)]">Cold-Chain Capabilities</span>
              <div className="mt-0.5 text-[var(--text-secondary)]">
                {company.businessActivity.coldChainCapabilities}
              </div>
            </div>
            <div>
              <span className="type-caption text-[var(--text-muted)]">Warehousing & Logistics</span>
              <div className="mt-0.5 text-[var(--text-secondary)]">
                {company.businessActivity.warehousingLogisticsCapabilities}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {activeTab === 'key_contacts' && (
        <Card className="overflow-hidden">
          <CardContent className="p-0">
            <DataTable
              data={company.contacts}
              columns={contactColumns}
              getRowKey={(c) => c.id}
              emptyTitle="No named contacts captured yet."
            />
          </CardContent>
        </Card>
      )}

      {activeTab === 'trade_intelligence' && (
        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle>
              {locale === 'ar'
                ? 'سجلات الاستيراد — التمييز بين الحقائق الموثقة والتقديرات'
                : 'Trade Intelligence — Provenance-Tagged Import Records'}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <DataTable
              data={company.tradeRecords}
              columns={tradeColumns}
              getRowKey={(tr) => tr.id}
              emptyTitle="No customs or trade volume records attached yet (customs feed disconnected)."
            />
          </CardContent>
        </Card>
      )}

      {activeTab === 'documents' && (
        <Card className="overflow-hidden">
          <CardContent className="p-0">
            <DataTable
              data={company.documents}
              columns={docColumns}
              getRowKey={(doc) => doc.id}
              emptyTitle="No verified company documents uploaded yet."
            />
          </CardContent>
        </Card>
      )}

      {activeTab === 'timeline' && (
        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle>
              {locale === 'ar' ? 'التسلسل الزمني للبحث والتحقق' : 'Activity & Research Timeline'}
            </CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-[var(--border-subtle)] p-0">
            {leadActivities.length === 0 ? (
              <div className="p-5 type-caption text-[var(--text-muted)]">No timeline entries recorded yet.</div>
            ) : (
              leadActivities.map((act) => (
                <div key={act.id} className="px-5 py-3.5 type-body space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--text-primary)]">{act.activityType}</span>
                    <span className="font-mono type-caption text-[var(--text-muted)] tabular-nums">
                      {formatDateLabel(act.timestampIso, locale)}
                    </span>
                  </div>
                  <p className="text-[var(--text-secondary)]">{act.summary}</p>
                  <div className="type-caption text-[var(--text-muted)]">{act.actor}</div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}
    </LeadModuleShell>
  );
}
