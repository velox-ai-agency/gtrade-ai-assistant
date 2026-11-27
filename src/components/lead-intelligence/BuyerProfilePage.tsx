import { ArrowLeft, Globe, Mail, Phone, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { getTranslations } from '../../i18n';
import { formatCurrencyValue, formatDateLabel } from '../../lib/utils';
import { LeadIntelligenceState } from '../../services/leadIntelligenceService';
import { CurrencyCode, Locale } from '../../types/domain';
import { ModuleId } from '../../types/navigation';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { Select } from '../ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../ui/table';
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
}: BuyerProfilePageProps) {
  const t = getTranslations(locale);
  const [activeTab, setActiveTab] = useState<ProfileTabId>('company_info');

  const lead =
    state.leads.find((l) => l.id === selectedLeadId) ?? state.leads[0];
  const company = state.companies.find((c) => c.id === lead.buyerCompanyId);
  const ddCase = state.cases.find((c) => c.leadId === lead.id);
  const leadActivities = state.activities.filter(
    (a) => a.leadId === lead.id || a.buyerCompanyId === lead.buyerCompanyId
  );

  if (!company) return null;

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
          <Button variant="outline" size="sm" onClick={() => onNavigate('lg_leads')}>
            <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
            <span>{locale === 'ar' ? 'العودة للقاعدة' : 'Back to Leads'}</span>
          </Button>
          <Button
            variant="secondary"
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
        <CardContent className="p-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <div className="text-[11px] text-[#64748B]">
              {locale === 'ar' ? 'حالة التأهيل والمخاطر' : 'Qualification & Risk'}
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <RiskIndicator level={lead.riskLevel} locale={locale} />
              <span className="text-xs font-semibold text-[#0F172A]">
                {t.leadIntel.qualificationStatuses[lead.qualificationStatus]}
              </span>
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#64748B]">
              {locale === 'ar' ? 'القدرة الشرائية التقديرية' : 'Est. Purchasing Potential'}
            </div>
            <div className="mt-1 font-display text-base font-bold text-[#0F172A] tabular-nums">
              {company.estimatedPurchasingPotentialUsd
                ? formatCurrencyValue(company.estimatedPurchasingPotentialUsd, currency)
                : 'Unknown'}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#64748B]">
              {locale === 'ar' ? 'السجل التجاري والضريبي' : 'Registration & Tax ID'}
            </div>
            <div className="mt-1 font-mono text-xs text-[#0F172A]">
              {company.registrationNumber ?? 'Not Provided'}
            </div>
            <div className="font-mono text-[11px] text-[#64748B]">
              {company.taxIdNumber ?? 'Tax ID Missing'}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#64748B]">
              {locale === 'ar' ? 'مسؤول المبيعات والمصدر' : 'Owner & Source'}
            </div>
            <div className="mt-1 text-xs font-semibold text-[#0F172A]">
              {lead.assignedSalesperson}
            </div>
            <div className="text-[11px] text-[#64748B] truncate">
              {lead.leadSourceName}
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
            <CardContent className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="text-[#64748B]">Legal Name</span>
                  <div className="font-semibold text-[#0F172A]">{company.legalName}</div>
                </div>
                <div>
                  <span className="text-[#64748B]">Trading Name</span>
                  <div className="font-semibold text-[#0F172A]">{company.tradingName}</div>
                </div>
                <div>
                  <span className="text-[#64748B]">Year Established</span>
                  <div className="font-mono text-[#0F172A] tabular-nums">
                    {company.yearEstablished ?? 'Unknown'}
                  </div>
                </div>
                <div>
                  <span className="text-[#64748B]">Employee Range</span>
                  <div className="text-[#0F172A]">{company.employeeCountRange ?? 'Unknown'}</div>
                </div>
              </div>
              <p className="text-[#334155] leading-relaxed border-t border-[#E2E8F0] pt-3">
                {company.businessDescription}
              </p>
              <div className="space-y-1.5 border-t border-[#E2E8F0] pt-3 text-[#334155]">
                <div className="flex items-center gap-2">
                  <Globe className="h-3.5 w-3.5 text-[#0D9488]" />
                  <span>{company.website ?? 'No website recorded'}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Mail className="h-3.5 w-3.5 text-[#0D9488]" />
                  <span>{company.corporateEmail ?? 'No corporate email'}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Phone className="h-3.5 w-3.5 text-[#0D9488]" />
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
            <CardContent className="divide-y divide-[#E2E8F0] p-0">
              {company.addresses.length === 0 ? (
                <div className="p-5 text-xs text-[#64748B]">
                  No physical facility addresses documented yet.
                </div>
              ) : (
                company.addresses.map((addr) => (
                  <div key={addr.id} className="px-5 py-3.5 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold uppercase text-[11px] text-[#0F2942]">
                        {addr.addressType.replace(/_/g, ' ')}
                      </span>
                      <VerificationIndicator
                        status={addr.verified ? 'verified' : 'unverified'}
                        locale={locale}
                      />
                    </div>
                    <div className="text-[#0F172A]">{addr.street}</div>
                    <div className="text-[#64748B]">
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
            <div className="flex items-center justify-between">
              <CardTitle>
                {locale === 'ar' ? 'الأنشطة التجارية وسلسلة التبريد' : 'Business Model & Cold-Chain Operations'}
              </CardTitle>
              <ProvenanceTag provenance={company.businessActivity.provenance} locale={locale} />
            </div>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2 text-xs">
            <div>
              <span className="text-[#64748B]">Business Model</span>
              <div className="mt-0.5 font-semibold text-[#0F172A]">
                {company.businessActivity.businessModel}
              </div>
            </div>
            <div>
              <span className="text-[#64748B]">Industry Classification</span>
              <div className="mt-0.5 text-[#0F172A]">
                {company.businessActivity.industryClassification}
              </div>
            </div>
            <div>
              <span className="text-[#64748B]">Fresh Produce Handled</span>
              <div className="mt-0.5 text-[#0F172A]">
                {company.businessActivity.productsHandled.join(', ')}
              </div>
            </div>
            <div>
              <span className="text-[#64748B]">Required Certifications & Compliance</span>
              <div className="mt-0.5 text-[#0F172A]">
                {company.certificationsRequired.join(', ') || 'None specified'}
              </div>
            </div>
            <div>
              <span className="text-[#64748B]">Cold-Chain Capabilities</span>
              <div className="mt-0.5 text-[#334155]">
                {company.businessActivity.coldChainCapabilities}
              </div>
            </div>
            <div>
              <span className="text-[#64748B]">Warehousing & Logistics</span>
              <div className="mt-0.5 text-[#334155]">
                {company.businessActivity.warehousingLogisticsCapabilities}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {activeTab === 'key_contacts' && (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{locale === 'ar' ? 'الاسم والمنصب' : 'Contact Name & Role'}</TableHead>
                  <TableHead>{locale === 'ar' ? 'البريد والهاتف' : 'Email & Phone'}</TableHead>
                  <TableHead>{locale === 'ar' ? 'صلاحية القرار' : 'Authority'}</TableHead>
                  <TableHead>{locale === 'ar' ? 'حالة التحقق' : 'Verification & Method'}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {company.contacts.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center text-xs text-[#64748B]">
                      No named contacts captured yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  company.contacts.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell>
                        <div className="font-semibold text-[#0F172A]">{c.fullName}</div>
                        <div className="text-[11px] text-[#64748B]">
                          {c.position} · {c.department}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs">
                        <div>{c.businessEmail ?? '—'}</div>
                        <div className="text-[11px] text-[#64748B]">{c.phone ?? '—'}</div>
                      </TableCell>
                      <TableCell className="text-xs font-medium text-[#0F2942]">
                        {c.decisionAuthority.replace(/_/g, ' ')}
                      </TableCell>
                      <TableCell className="text-xs">
                        <div className="font-semibold text-[#0F172A]">
                          {c.verificationStatus.replace(/_/g, ' ')}
                        </div>
                        <div className="text-[11px] text-[#64748B]">
                          {c.verificationMethodNote}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {activeTab === 'trade_intelligence' && (
        <Card>
          <CardHeader>
            <CardTitle>
              {locale === 'ar'
                ? 'سجلات الاستيراد — التمييز بين الحقائق الموثقة والتقديرات'
                : 'Trade Intelligence — Provenance-Tagged Import Records'}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>HS Code & Product</TableHead>
                  <TableHead>Corridor & Port</TableHead>
                  <TableHead className="text-end">Est. Volume</TableHead>
                  <TableHead>Seasonality</TableHead>
                  <TableHead>Provenance & Source</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {company.tradeRecords.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-xs text-[#64748B]">
                      No customs or trade volume records attached yet (customs feed disconnected).
                    </TableCell>
                  </TableRow>
                ) : (
                  company.tradeRecords.map((tr) => (
                    <TableRow key={tr.id}>
                      <TableCell>
                        <div className="font-mono text-xs font-semibold text-[#0F2942]">
                          {tr.hsCode}
                        </div>
                        <div className="text-xs text-[#0F172A]">{tr.productDescription}</div>
                      </TableCell>
                      <TableCell className="text-xs">
                        <div>
                          {tr.originCountry} → {tr.destinationCountry}
                        </div>
                        <div className="text-[11px] text-[#64748B]">{tr.portOfEntry}</div>
                      </TableCell>
                      <TableCell className="text-end font-mono text-xs font-semibold tabular-nums">
                        {tr.estimatedQuantity.toLocaleString()} {tr.uom}
                      </TableCell>
                      <TableCell className="text-xs text-[#475569]">
                        <div>{tr.periodLabel}</div>
                        <div className="text-[11px] text-[#64748B]">{tr.importFrequency}</div>
                      </TableCell>
                      <TableCell className="text-xs">
                        <ProvenanceTag provenance={tr.provenance} locale={locale} />
                        <div className="mt-0.5 text-[11px] text-[#64748B]">{tr.sourceName}</div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {activeTab === 'documents' && (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Document Title</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Reference #</TableHead>
                  <TableHead>Verification</TableHead>
                  <TableHead>Provenance</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {company.documents.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-xs text-[#64748B]">
                      No verified company documents uploaded yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  company.documents.map((doc) => (
                    <TableRow key={doc.id}>
                      <TableCell className="text-xs font-semibold text-[#0F172A]">
                        {doc.title}
                      </TableCell>
                      <TableCell className="text-xs text-[#475569]">
                        {doc.category.replace(/_/g, ' ')}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-[#0F2942]">
                        {doc.referenceCode}
                      </TableCell>
                      <TableCell>
                        <VerificationIndicator status={doc.verificationStatus} locale={locale} />
                      </TableCell>
                      <TableCell>
                        <ProvenanceTag provenance={doc.provenance} locale={locale} />
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {activeTab === 'timeline' && (
        <Card>
          <CardHeader>
            <CardTitle>
              {locale === 'ar' ? 'التسلسل الزمني للبحث والتحقق' : 'Activity & Research Timeline'}
            </CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-[#E2E8F0] p-0">
            {leadActivities.length === 0 ? (
              <div className="p-5 text-xs text-[#64748B]">No timeline entries recorded yet.</div>
            ) : (
              leadActivities.map((act) => (
                <div key={act.id} className="px-5 py-3 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#0F2942]">{act.activityType}</span>
                    <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                      {formatDateLabel(act.timestampIso, locale)}
                    </span>
                  </div>
                  <p className="text-[#334155]">{act.summary}</p>
                  <div className="text-[11px] text-[#64748B]">{act.actor}</div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}
    </LeadModuleShell>
  );
}
