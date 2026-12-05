import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Clock,
  FileSearch,
  ShieldAlert,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getTranslations } from '../../i18n';
import { formatDateLabel } from '../../lib/utils';
import { LeadIntelligenceState } from '../../services/leadIntelligenceService';
import { Locale } from '../../types/domain';
import { ModuleId } from '../../types/navigation';
import { Button } from '../ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../ui/card';
import { TabsBar } from '../ui/tabs';
import { LeadModuleShell, RiskIndicator } from './LeadModuleShell';

interface LeadDashboardPageProps {
  locale: Locale;
  state: LeadIntelligenceState;
  onNavigate: (moduleId: ModuleId) => void;
  onInspectLead: (leadId: string) => void;
  onInspectCase: (caseId: string) => void;
}

export function LeadDashboardPage({
  locale,
  state,
  onNavigate,
  onInspectLead,
  onInspectCase,
}: LeadDashboardPageProps) {
  const t = getTranslations(locale);
  const [showAllKpis, setShowAllKpis] = useState(false);
  const [breakdownTab, setBreakdownTab] = useState<'country' | 'buyerType' | 'product' | 'ddStatus'>('country');
  const activeLeads = state.leads.filter((l) => !l.markedIrrelevant);

  const totalDiscovered = activeLeads.length;
  const newThisMonth = activeLeads.filter((l) => l.createdAt.startsWith('2026-11')).length;
  const awaitingDD = activeLeads.filter(
    (l) =>
      l.dueDiligenceStatus === 'not_started' ||
      l.dueDiligenceStatus === 'paused' ||
      l.dueDiligenceStatus === 'additional_investigation_requested'
  ).length;
  const verifiedCompanies = state.cases.filter((c) =>
    c.checks.some((chk) => chk.category === 'company_identity' && chk.status === 'verified')
  ).length;
  const qualifiedBuyers = activeLeads.filter(
    (l) => l.qualificationStatus === 'qualified' || l.qualificationStatus === 'converted_to_crm'
  ).length;
  const highRiskLeads = activeLeads.filter(
    (l) => l.riskLevel === 'high' || l.riskLevel === 'critical'
  ).length;
  const manualReviewRequired = state.cases.filter(
    (c) =>
      c.status === 'pending_human_review' ||
      c.riskAssessment.requiresAuthorizedHumanReview
  ).length;
  const convertedToCustomers = activeLeads.filter(
    (l) => l.qualificationStatus === 'converted_to_crm' || Boolean(l.convertedCustomerId)
  ).length;

  const kpiCards = [
    {
      label: locale === 'ar' ? 'إجمالي العملاء المكتشفين' : 'Total Discovered Leads',
      value: totalDiscovered,
      note: locale === 'ar' ? 'بيانات نموذجية' : 'Demo dataset',
      icon: Users,
    },
    {
      label: locale === 'ar' ? 'عملاء جدد هذا الشهر' : 'New Leads This Month',
      value: newThisMonth,
      note: 'Nov 2026 (Demo)',
      icon: TrendingUp,
    },
    {
      label: locale === 'ar' ? 'بانتظار الفحص النافي للجهالة' : 'Awaiting Due Diligence',
      value: awaitingDD,
      note: locale === 'ar' ? 'يتطلب إجراءً' : 'Action queue',
      icon: Clock,
    },
    {
      label: locale === 'ar' ? 'شركات تم التحقق من هويتها' : 'Verified Companies',
      value: verifiedCompanies,
      note: locale === 'ar' ? 'فحص الهوية القانونية' : 'Identity checked',
      icon: CheckCircle2,
    },
    {
      label: locale === 'ar' ? 'مشترون مؤهلون' : 'Qualified Buyers',
      value: qualifiedBuyers,
      note: locale === 'ar' ? 'تشمل المحوّلين' : 'Incl. converted',
      icon: UserCheck,
    },
    {
      label: locale === 'ar' ? 'عملاء عالي المخاطر / حرج' : 'High / Critical Risk Leads',
      value: highRiskLeads,
      note: locale === 'ar' ? 'محظور التأهيل التلقائي' : 'Auto-qualify blocked',
      icon: ShieldAlert,
    },
    {
      label: locale === 'ar' ? 'يتطلب مراجعة بشرية' : 'Requires Manual Review',
      value: manualReviewRequired,
      note: locale === 'ar' ? 'بانتظار الاعتماد' : 'Human gate active',
      icon: AlertTriangle,
    },
    {
      label: locale === 'ar' ? 'تم التحويل إلى عميل CRM' : 'Converted to CRM',
      value: convertedToCustomers,
      note: locale === 'ar' ? 'حسابات معتمدة' : 'Approved accounts',
      icon: ClipboardCheck,
    },
  ];

  const leadsOverTimeData = [
    { period: 'Aug', leads: 2, qualified: 1 },
    { period: 'Sep', leads: 4, qualified: 2 },
    { period: 'Oct', leads: activeLeads.filter((l) => l.createdAt.startsWith('2026-10')).length + 3, qualified: 2 },
    { period: 'Nov', leads: newThisMonth, qualified: qualifiedBuyers },
  ];

  const countryCounts = Object.entries(
    activeLeads.reduce<Record<string, number>>((acc, lead) => {
      acc[lead.country] = (acc[lead.country] ?? 0) + 1;
      return acc;
    }, {})
  )
    .map(([country, count]) => ({ country, count }))
    .sort((a, b) => b.count - a.count);

  const buyerTypeCounts = Object.entries(
    activeLeads.reduce<Record<string, number>>((acc, lead) => {
      const label = t.leadIntel.buyerCategories[lead.buyerType];
      acc[label] = (acc[label] ?? 0) + 1;
      return acc;
    }, {})
  ).map(([type, count]) => ({ type, count }));

  const productCounts = Object.entries(
    activeLeads.reduce<Record<string, number>>((acc, lead) => {
      lead.productInterests.forEach((p) => {
        acc[p] = (acc[p] ?? 0) + 1;
      });
      return acc;
    }, {})
  )
    .map(([product, count]) => ({ product, count }))
    .sort((a, b) => b.count - a.count);

  const ddStatusCounts = Object.entries(
    activeLeads.reduce<Record<string, number>>((acc, lead) => {
      const key = lead.dueDiligenceStatus;
      acc[key] = (acc[key] ?? 0) + 1;
      return acc;
    }, {})
  ).map(([status, count]) => ({
    status: t.leadIntel.caseStatuses[status as keyof typeof t.leadIntel.caseStatuses],
    count,
  }));

  const funnelData = [
    {
      stage: locale === 'ar' ? 'مكتشف' : 'Discovered',
      count: activeLeads.length,
      fill: '#334155',
    },
    {
      stage: locale === 'ar' ? 'بحث / فحص نشط' : 'In Research / DD',
      count: activeLeads.filter((l) => l.dueDiligenceStatus !== 'not_started').length,
      fill: '#0f766e',
    },
    {
      stage: locale === 'ar' ? 'مراجعة بشرية' : 'Under Review',
      count: activeLeads.filter((l) => l.qualificationStatus === 'under_review' || l.dueDiligenceStatus === 'pending_human_review').length,
      fill: '#b45309',
    },
    {
      stage: locale === 'ar' ? 'مؤهل / محتمل' : 'Qualified / Potential',
      count: activeLeads.filter(
        (l) =>
          l.qualificationStatus === 'qualified' ||
          l.qualificationStatus === 'potential' ||
          l.qualificationStatus === 'converted_to_crm'
      ).length,
      fill: '#0d9488',
    },
    {
      stage: locale === 'ar' ? 'محول إلى CRM' : 'Converted CRM',
      count: convertedToCustomers,
      fill: '#15803d',
    },
  ];

  const pendingReviewCases = state.cases.filter(
    (c) =>
      c.status === 'pending_human_review' ||
      c.status === 'additional_investigation_requested' ||
      c.riskAssessment.requiresAuthorizedHumanReview
  );

  const recommendedActions = [
    {
      title:
        locale === 'ar'
          ? 'مراجعة تصعيد العقوبات لشركة Baltic EuroTrade (بيانات عرض)'
          : 'Adjudicate Critical Sanctions Escalation — Baltic EuroTrade (Demo)',
      detail:
        locale === 'ar'
          ? 'محظور تأهيله تلقائياً رغم حجم الطلب التقديري $2.8M؛ يتطلب قرار مسؤول الامتثال.'
          : 'Blocked from auto-qualification despite $2.8M inquiry; requires authorized Compliance Officer decision.',
      actionLabel: locale === 'ar' ? 'فتح ملف الفحص' : 'Inspect Case',
      onClick: () => onInspectCase('dd-002'),
    },
    {
      title:
        locale === 'ar'
          ? 'تحويل Nordic Citrus Rotterdam إلى عميل في CRM'
          : 'Convert Verified Buyer — Nordic Citrus Rotterdam to CRM',
      detail:
        locale === 'ar'
          ? 'تم اعتماد الفحص DD-2026-001 بمخاطر منخفضة وأولوية A.'
          : 'DD-2026-001 approved with Low risk across all 9 domains and Priority A qualification.',
      actionLabel: locale === 'ar' ? 'فتح شاشة التأهيل' : 'Open Qualification',
      onClick: () => onNavigate('lg_qualification'),
    },
    {
      title:
        locale === 'ar'
          ? 'دمج السجل المكرر Thames Valley Fresh (معرض Fruit Logistica)'
          : 'Review Duplicate Match — Thames Valley Fresh Retail Group',
      detail:
        locale === 'ar'
          ? 'تطابق رقم التسجيل والدومين بين LD-2026-004 و LD-2026-005.'
          : 'Registration number and domain match detected between LD-2026-004 and LD-2026-005.',
      actionLabel: locale === 'ar' ? 'فحص التكرارات' : 'Review Duplicates',
      onClick: () => onNavigate('lg_leads'),
    },
  ];

  return (
    <LeadModuleShell
      locale={locale}
      activeSubId="lg_dashboard"
      title={t.modules.lg_dashboard.title}
      subtitle={t.modules.lg_dashboard.shortDesc}
      onNavigate={onNavigate}
      actions={
        <>
          <Button variant="ghost" size="sm" onClick={() => onNavigate('lg_discover')}>
            <FileSearch className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.modules.lg_discover.title}</span>
          </Button>
          <Button variant="primary" size="sm" onClick={() => onNavigate('lg_due_diligence')}>
            <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.modules.lg_due_diligence.title}</span>
          </Button>
        </>
      }
    >
      {/* 4 Primary KPIs with Expandable Toggle */}
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {(showAllKpis ? kpiCards : [kpiCards[0], kpiCards[2], kpiCards[3], kpiCards[7]]).map((kpi) => {
            const Icon = kpi.icon;
            return (
              <Card key={kpi.label}>
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <span className="type-caption font-medium text-[var(--text-muted)]">
                      {kpi.label}
                    </span>
                    <Icon className="h-4 w-4 shrink-0 text-[var(--primary)]" aria-hidden="true" />
                  </div>
                  <div className="mt-2 type-page-title text-[var(--text-primary)] tabular-nums">
                    {kpi.value}
                  </div>
                  <div className="mt-1 type-caption text-[var(--text-muted)]">{kpi.note}</div>
                </CardContent>
              </Card>
            );
          })}
        </div>
        <div className="flex justify-end">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setShowAllKpis((v) => !v)}
          >
            <span>
              {showAllKpis
                ? locale === 'ar'
                  ? 'عرض أهم ٤ مؤشرات'
                  : 'Show top 4 metrics'
                : locale === 'ar'
                  ? `عرض كل المؤشرات (${kpiCards.length})`
                  : `Show all ${kpiCards.length} metrics`}
            </span>
            {showAllKpis ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </Button>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>
              {locale === 'ar'
                ? 'العملاء المكتشفون بمرور الوقت (بيانات نموذجية)'
                : 'Leads Discovered Over Time (Sample Data)'}
            </CardTitle>
            <CardDescription>
              {locale === 'ar'
                ? 'مقارنة حجم الاكتشاف الشهري بالعملاء المؤهلين.'
                : 'Monthly discovered buyer accounts vs. qualified accounts.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-60 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={leadsOverTimeData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                  <XAxis dataKey="period" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={{ stroke: 'var(--border-subtle)' }} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      fontSize: '12px',
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--text-primary)',
                    }}
                  />
                  <Bar dataKey="leads" name={locale === 'ar' ? 'المكتشفون' : 'Discovered'} fill="#475569" radius={[3, 3, 0, 0]} barSize={24} />
                  <Bar dataKey="qualified" name={locale === 'ar' ? 'المؤهلون' : 'Qualified'} fill="#0f766e" radius={[3, 3, 0, 0]} barSize={24} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>
              {locale === 'ar' ? 'قمع تأهيل المشترين (بيانات نموذجية)' : 'Lead Qualification Funnel (Sample Data)'}
            </CardTitle>
            <CardDescription>
              {locale === 'ar'
                ? 'انتقال العملاء من الاكتشاف إلى الفحص والتحويل إلى CRM.'
                : 'Progression from discovery through human review and CRM conversion.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-60 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={funnelData} layout="vertical" margin={{ top: 4, right: 18, left: 10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} allowDecimals={false} />
                  <YAxis type="category" dataKey="stage" width={125} tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      fontSize: '12px',
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--text-primary)',
                    }}
                  />
                  <Bar dataKey="count" barSize={18} radius={[0, 4, 4, 0]}>
                    {funnelData.map((entry) => (
                      <Cell key={entry.stage} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Single Tabbed Breakdown Card */}
      <Card>
        <CardHeader className="pb-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle>{locale === 'ar' ? 'توزيع قاعدة العملاء' : 'Lead Distribution'}</CardTitle>
            <TabsBar
              items={[
                { id: 'country', label: locale === 'ar' ? 'الدولة' : 'By Country' },
                { id: 'buyerType', label: locale === 'ar' ? 'فئة المشتري' : 'Buyer Type' },
                { id: 'product', label: locale === 'ar' ? 'المنتج' : 'Product Interest' },
                { id: 'ddStatus', label: locale === 'ar' ? 'حالة الفحص' : 'DD Status' },
              ]}
              activeId={breakdownTab}
              onChange={(id) => setBreakdownTab(id as typeof breakdownTab)}
            />
          </div>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-x-8 gap-y-2 p-6 sm:grid-cols-2 lg:grid-cols-3">
          {(breakdownTab === 'country'
            ? countryCounts.map((r) => ({ label: r.country, count: r.count }))
            : breakdownTab === 'buyerType'
              ? buyerTypeCounts.map((r) => ({ label: r.type, count: r.count }))
              : breakdownTab === 'product'
                ? productCounts.slice(0, 9).map((r) => ({ label: r.product, count: r.count }))
                : ddStatusCounts.map((r) => ({ label: r.status, count: r.count }))
          ).map((row) => (
            <div
              key={row.label}
              className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] py-1.5 type-caption"
            >
              <span className="truncate text-[var(--text-secondary)]">{row.label}</span>
              <span className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                {row.count}
              </span>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Operational Panels */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>{locale === 'ar' ? 'مراجعات بانتظار القرار' : 'Pending Human Reviews'}</CardTitle>
            <CardDescription>
              {locale === 'ar'
                ? 'حالات عالية المخاطر أو بانتظار مستندات تكميلية.'
                : 'Escalated or paused cases requiring analyst/compliance sign-off.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="divide-y divide-[var(--border-subtle)] p-0">
            {pendingReviewCases.map((c) => {
              const lead = state.leads.find((l) => l.id === c.leadId);
              return (
                <div key={c.id} className="space-y-2 px-5 py-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono type-caption font-semibold text-[var(--primary)]">
                      {c.caseNumber}
                    </span>
                    <RiskIndicator level={c.riskAssessment.overallRiskLevel} locale={locale} />
                  </div>
                  <div className="type-body font-semibold text-[var(--text-primary)]">
                    {lead?.companyName ?? c.buyerCompanyId}
                  </div>
                  <div className="flex items-center justify-between type-caption text-[var(--text-muted)]">
                    <span>{t.leadIntel.caseStatuses[c.status]}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => onInspectCase(c.id)}
                    >
                      {locale === 'ar' ? 'مراجعة' : 'Review'}
                    </Button>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{locale === 'ar' ? 'أحدث أنشطة البحث والفحص' : 'Recent Research Activities'}</CardTitle>
            <CardDescription>
              {locale === 'ar'
                ? 'سجل مهام المحللين والتقييمات الآلية الخلفية في بيئة العرض.'
                : 'Audit timeline across analysts, reviewers, and automated backend checks.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="divide-y divide-[var(--border-subtle)] p-0">
            {state.activities.slice(0, 5).map((act) => (
              <div key={act.id} className="space-y-1 px-5 py-3">
                <div className="flex items-center justify-between gap-2 type-caption">
                  <span className="font-semibold text-[var(--primary)]">{act.activityType}</span>
                  <span className="text-[var(--text-muted)] tabular-nums">
                    {formatDateLabel(act.timestampIso, locale)}
                  </span>
                </div>
                <p className="type-caption leading-relaxed text-[var(--text-secondary)]">
                  {act.summary}
                </p>
                <div className="flex items-center justify-between type-caption text-[var(--text-muted)]">
                  <span>{act.actor}</span>
                  {act.leadId && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => onInspectLead(act.leadId!)}
                    >
                      {locale === 'ar' ? 'الملف' : 'Profile'}
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{locale === 'ar' ? 'الإجراءات الموصى بها التالية' : 'Recommended Next Actions'}</CardTitle>
            <CardDescription>
              {locale === 'ar'
                ? 'توصيات تشغيلية تعتمد على حالة المخاطر والأدلة.'
                : 'Deterministic priority cues based on risk gates and dossier completeness.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="divide-y divide-[var(--border-subtle)] p-0">
            {recommendedActions.map((item) => (
              <div key={item.title} className="space-y-2 px-5 py-3.5">
                <div className="type-body font-semibold text-[var(--text-primary)]">
                  {item.title}
                </div>
                <p className="type-caption leading-relaxed text-[var(--text-muted)]">
                  {item.detail}
                </p>
                <Button variant="secondary" size="sm" onClick={item.onClick}>
                  <span>{item.actionLabel}</span>
                  <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </LeadModuleShell>
  );
}
