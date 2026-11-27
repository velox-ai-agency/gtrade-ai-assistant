import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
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

  // Leads discovered over time (Demo monthly series derived cleanly + baseline)
  const leadsOverTimeData = [
    { period: 'Aug', leads: 2, qualified: 1 },
    { period: 'Sep', leads: 4, qualified: 2 },
    { period: 'Oct', leads: activeLeads.filter((l) => l.createdAt.startsWith('2026-10')).length + 3, qualified: 2 },
    { period: 'Nov', leads: newThisMonth, qualified: qualifiedBuyers },
  ];

  // Leads by country
  const countryCounts = Object.entries(
    activeLeads.reduce<Record<string, number>>((acc, lead) => {
      acc[lead.country] = (acc[lead.country] ?? 0) + 1;
      return acc;
    }, {})
  )
    .map(([country, count]) => ({ country, count }))
    .sort((a, b) => b.count - a.count);

  // Leads by buyer type
  const buyerTypeCounts = Object.entries(
    activeLeads.reduce<Record<string, number>>((acc, lead) => {
      const label = t.leadIntel.buyerCategories[lead.buyerType];
      acc[label] = (acc[label] ?? 0) + 1;
      return acc;
    }, {})
  ).map(([type, count]) => ({ type, count }));

  // Leads by product interest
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

  // DD Status Distribution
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

  // Qualification funnel
  const funnelData = [
    {
      stage: locale === 'ar' ? 'مكتشف' : 'Discovered',
      count: activeLeads.length,
      fill: '#0F2942',
    },
    {
      stage: locale === 'ar' ? 'بحث / فحص نشط' : 'In Research / DD',
      count: activeLeads.filter((l) => l.dueDiligenceStatus !== 'not_started').length,
      fill: '#1D4ED8',
    },
    {
      stage: locale === 'ar' ? 'مراجعة بشرية' : 'Under Review',
      count: activeLeads.filter((l) => l.qualificationStatus === 'under_review' || l.dueDiligenceStatus === 'pending_human_review').length,
      fill: '#D97706',
    },
    {
      stage: locale === 'ar' ? 'مؤهل / محتمل' : 'Qualified / Potential',
      count: activeLeads.filter(
        (l) =>
          l.qualificationStatus === 'qualified' ||
          l.qualificationStatus === 'potential' ||
          l.qualificationStatus === 'converted_to_crm'
      ).length,
      fill: '#0D9488',
    },
    {
      stage: locale === 'ar' ? 'محول إلى CRM' : 'Converted CRM',
      count: convertedToCustomers,
      fill: '#059669',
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
          <Button variant="outline" size="sm" onClick={() => onNavigate('lg_discover')}>
            <FileSearch className="h-3.5 w-3.5" />
            <span>{t.modules.lg_discover.title}</span>
          </Button>
          <Button variant="secondary" size="sm" onClick={() => onNavigate('lg_due_diligence')}>
            <ShieldAlert className="h-3.5 w-3.5" />
            <span>{t.modules.lg_due_diligence.title}</span>
          </Button>
        </>
      }
    >
      {/* 8 KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-4">
        {kpiCards.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label}>
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[11px] font-medium text-[#64748B] leading-snug">
                    {kpi.label}
                  </span>
                  <Icon className="h-4 w-4 shrink-0 text-[#0D9488]" />
                </div>
                <div className="mt-2 font-display text-2xl font-bold text-[#0F172A] tabular-nums">
                  {kpi.value}
                </div>
                <div className="mt-1 text-[11px] text-[#64748B]">{kpi.note}</div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Charts Row 1: Leads Discovered Over Time + Qualification Funnel */}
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
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="period" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={{ stroke: '#E2E8F0' }} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip contentStyle={{ fontSize: '12px', borderColor: '#E2E8F0' }} />
                  <Bar dataKey="leads" name={locale === 'ar' ? 'المكتشفون' : 'Discovered'} fill="#0F2942" radius={[3, 3, 0, 0]} barSize={24} />
                  <Bar dataKey="qualified" name={locale === 'ar' ? 'المؤهلون' : 'Qualified'} fill="#0D9488" radius={[3, 3, 0, 0]} barSize={24} />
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
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} allowDecimals={false} />
                  <YAxis type="category" dataKey="stage" width={125} tick={{ fontSize: 11, fill: '#475569' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ fontSize: '12px', borderColor: '#E2E8F0' }} />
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

      {/* Breakdowns Row: By Country, By Buyer Type, By Product, DD Status */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader className="py-3.5">
            <CardTitle>{locale === 'ar' ? 'العملاء حسب الدولة' : 'Leads by Country'}</CardTitle>
          </CardHeader>
          <CardContent className="p-4 space-y-2">
            {countryCounts.map((row) => (
              <div key={row.country} className="flex items-center justify-between text-xs">
                <span className="text-[#334155] truncate">{row.country}</span>
                <span className="font-mono font-semibold text-[#0F172A] tabular-nums">{row.count}</span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="py-3.5">
            <CardTitle>{locale === 'ar' ? 'العملاء حسب فئة المشتري' : 'Leads by Buyer Type'}</CardTitle>
          </CardHeader>
          <CardContent className="p-4 space-y-2">
            {buyerTypeCounts.map((row) => (
              <div key={row.type} className="flex items-center justify-between gap-2 text-xs">
                <span className="text-[#334155] truncate">{row.type}</span>
                <span className="font-mono font-semibold text-[#0F172A] tabular-nums">{row.count}</span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="py-3.5">
            <CardTitle>{locale === 'ar' ? 'حسب الاهتمام بالمنتج' : 'By Product Interest'}</CardTitle>
          </CardHeader>
          <CardContent className="p-4 space-y-2">
            {productCounts.slice(0, 7).map((row) => (
              <div key={row.product} className="flex items-center justify-between gap-2 text-xs">
                <span className="text-[#334155] truncate">{row.product}</span>
                <span className="font-mono font-semibold text-[#0F172A] tabular-nums">{row.count}</span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="py-3.5">
            <CardTitle>{locale === 'ar' ? 'توزيع حالة الفحص' : 'Due Diligence Status'}</CardTitle>
          </CardHeader>
          <CardContent className="p-4 space-y-2">
            {ddStatusCounts.map((row) => (
              <div key={row.status} className="flex items-center justify-between gap-2 text-xs">
                <span className="text-[#334155] truncate">{row.status}</span>
                <span className="font-mono font-semibold text-[#0F172A] tabular-nums">{row.count}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Bottom 3-Column Operational Panels */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Pending Reviews */}
        <Card>
          <CardHeader>
            <CardTitle>{locale === 'ar' ? 'مراجعات بانتظار القرار' : 'Pending Human Reviews'}</CardTitle>
            <CardDescription>
              {locale === 'ar'
                ? 'حالات عالية المخاطر أو بانتظار مستندات تكميلية.'
                : 'Escalated or paused cases requiring analyst/compliance sign-off.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="divide-y divide-[#E2E8F0] p-0">
            {pendingReviewCases.map((c) => {
              const lead = state.leads.find((l) => l.id === c.leadId);
              return (
                <div key={c.id} className="px-5 py-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold text-[#0F2942]">
                      {c.caseNumber}
                    </span>
                    <RiskIndicator level={c.riskAssessment.overallRiskLevel} locale={locale} />
                  </div>
                  <div className="text-xs font-semibold text-[#0F172A]">
                    {lead?.companyName ?? c.buyerCompanyId}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                    <span>{t.leadIntel.caseStatuses[c.status]}</span>
                    <button
                      type="button"
                      onClick={() => onInspectCase(c.id)}
                      className="font-semibold text-[#0D9488] hover:underline"
                    >
                      {locale === 'ar' ? 'مراجعة' : 'Review'}
                    </button>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>

        {/* Recent Research Activities */}
        <Card>
          <CardHeader>
            <CardTitle>{locale === 'ar' ? 'أحدث أنشطة البحث والفحص' : 'Recent Research Activities'}</CardTitle>
            <CardDescription>
              {locale === 'ar'
                ? 'سجل مهام المحللين والتقييمات الآلية الخلفية في بيئة العرض.'
                : 'Audit timeline across analysts, reviewers, and automated backend checks.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="divide-y divide-[#E2E8F0] p-0">
            {state.activities.slice(0, 5).map((act) => (
              <div key={act.id} className="px-5 py-3 space-y-1">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-semibold text-[#0F2942]">{act.activityType}</span>
                  <span className="text-[#64748B] tabular-nums">
                    {formatDateLabel(act.timestampIso, locale)}
                  </span>
                </div>
                <p className="text-xs text-[#334155] leading-relaxed">{act.summary}</p>
                <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                  <span>{act.actor}</span>
                  {act.leadId && (
                    <button
                      type="button"
                      onClick={() => onInspectLead(act.leadId!)}
                      className="font-medium text-[#0F2942] hover:underline"
                    >
                      {locale === 'ar' ? 'الملف' : 'Profile'}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Recommended Next Actions */}
        <Card>
          <CardHeader>
            <CardTitle>{locale === 'ar' ? 'الإجراءات الموصى بها التالية' : 'Recommended Next Actions'}</CardTitle>
            <CardDescription>
              {locale === 'ar'
                ? 'توصيات تشغيلية تعتمد على حالة المخاطر والأدلة.'
                : 'Deterministic priority cues based on risk gates and dossier completeness.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="divide-y divide-[#E2E8F0] p-0">
            {recommendedActions.map((item) => (
              <div key={item.title} className="px-5 py-3.5 space-y-2">
                <div className="text-xs font-semibold text-[#0F172A]">{item.title}</div>
                <p className="text-[11px] text-[#64748B] leading-relaxed">{item.detail}</p>
                <Button variant="outline" size="sm" onClick={item.onClick}>
                  <span>{item.actionLabel}</span>
                  <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </LeadModuleShell>
  );
}
