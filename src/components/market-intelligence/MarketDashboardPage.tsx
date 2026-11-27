import {
  AlertTriangle,
  ArrowUpRight,
  CalendarRange,
  Cpu,
  FileText,
  Globe,
  ShieldAlert,
  TrendingUp,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getTranslations } from '../../i18n';
import { LeadIntelligenceState } from '../../services/leadIntelligenceService';
import {
  BackendMarketAnalyzeResponse,
  callBackendMarketIntelligence,
  findRegulationsDueForReview,
  MarketIntelligenceState,
} from '../../services/marketIntelligenceService';
import { Locale } from '../../types/domain';
import { ModuleId } from '../../types/navigation';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Select } from '../ui/select';
import {
  AttractivenessTierTag,
  MarketModuleShell,
  MarketProvenanceTag,
  VerificationTag,
} from './MarketModuleShell';

interface MarketDashboardPageProps {
  locale: Locale;
  state: MarketIntelligenceState;
  leadState: LeadIntelligenceState;
  onNavigate: (moduleId: ModuleId) => void;
  onOpenCountryProfile: (countryId: string) => void;
  onOpenBuyerProfile: (leadId: string) => void;
}

export function MarketDashboardPage({
  locale,
  state,
  leadState,
  onNavigate,
  onOpenCountryProfile,
  onOpenBuyerProfile,
}: MarketDashboardPageProps) {
  const t = getTranslations(locale);

  const monitoredCountries = state.countries.filter((c) => c.monitored);
  const targetMarkets = state.countries.filter((c) => c.role === 'target_market');
  const activeOpportunities = state.opportunities.filter(
    (o) => o.attractivenessTier !== 'blocked_incomplete'
  );
  const uniqueProductsAnalyzed = new Set(state.productDemand.map((d) => d.productId)).size;
  const risingDemandMarkets = new Set(
    state.productDemand
      .filter((d) => (d.estimatedGrowthPct ?? 0) >= 4)
      .map((d) => d.countryId)
  ).size;
  const favorableSeasonalMarkets = state.seasonalCalendars.filter((sc) =>
    sc.monthlyStates.some((m) => m.windowScore >= 85)
  ).length;
  const regulatoryAlerts = findRegulationsDueForReview(state.regulations);
  const marketsRequiringRegUpdate = new Set(regulatoryAlerts.map((r) => r.countryId)).size;

  // Average indicative prices per product (normalized USD/kg)
  const priceByProductMap = new Map<string, { productName: string; sum: number; count: number }>();
  for (const p of state.prices) {
    if (p.priceType === 'wholesale_market' || p.priceType === 'indicative_export' || p.priceType === 'import_price') {
      const prev = priceByProductMap.get(p.productId) ?? {
        productName: p.productName,
        sum: 0,
        count: 0,
      };
      priceByProductMap.set(p.productId, {
        productName: p.productName,
        sum: prev.sum + p.normalizedUsdPerKg,
        count: prev.count + 1,
      });
    }
  }
  const avgPriceRows = Array.from(priceByProductMap.entries()).map(([productId, v]) => ({
    productId,
    productName: v.productName,
    avgUsdKg: Number((v.sum / v.count).toFixed(2)),
  }));

  const demandChartData = targetMarkets.slice(0, 6).map((c) => {
    const demandSum = state.productDemand
      .filter((d) => d.countryId === c.id)
      .reduce((acc, row) => acc + (row.officialImportVolumeMt ?? row.estimatedTotalDemandMt ?? 0), 0);
    return {
      country: locale === 'ar' ? c.arabicName : c.name,
      volumeKmt: Number((demandSum / 1000).toFixed(1)),
    };
  });

  // Backend LLM Market Brief Runner (Server-Side Only — Zero UI Hermes Branding)
  const [briefCountryId, setBriefCountryId] = useState<string>(targetMarkets[0]?.id ?? 'cty-nl');
  const [briefProductName, setBriefProductName] = useState<string>('Fresh Oranges');
  const [briefLoading, setBriefLoading] = useState(false);
  const [briefError, setBriefError] = useState<string | null>(null);
  const [briefResult, setBriefResult] = useState<BackendMarketAnalyzeResponse | null>(null);

  const handleRunBackendBrief = async () => {
    const country = state.countries.find((c) => c.id === briefCountryId);
    if (!country) return;
    setBriefLoading(true);
    setBriefError(null);
    try {
      const demand = state.productDemand.filter(
        (d) => d.countryId === country.id && d.productName === briefProductName
      );
      const regs = state.regulations.filter((r) => r.countryId === country.id);
      const tariffs = state.tariffs.filter((tr) => tr.countryId === country.id);
      const res = await callBackendMarketIntelligence({
        skillId: 'international-market-research',
        destinationCountry: country.name,
        productName: briefProductName,
        originCountry: state.settings.defaultExportOriginName,
        locale,
        contextSummary: JSON.stringify({
          attractivenessTier: country.attractivenessTier,
          demandRecords: demand,
          regulationsCount: regs.length,
          tariffs,
        }),
      });
      setBriefResult(res);
    } catch (err) {
      setBriefError(
        err instanceof Error ? err.message : 'Unable to reach backend intelligence endpoint.'
      );
    } finally {
      setBriefLoading(false);
    }
  };

  return (
    <MarketModuleShell
      locale={locale}
      activeSubId="mi_dashboard"
      title={t.modules.mi_dashboard.title}
      subtitle={t.modules.mi_dashboard.shortDesc}
      originName={state.settings.defaultExportOriginName}
      onNavigate={onNavigate}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => onNavigate('mi_opportunities')}>
            <TrendingUp className="h-3.5 w-3.5 text-[#0D9488]" />
            <span>{t.modules.mi_opportunities.title}</span>
          </Button>
          <Button variant="default" size="sm" onClick={() => onNavigate('mi_reports')}>
            <FileText className="h-3.5 w-3.5" />
            <span>{t.modules.mi_reports.title}</span>
          </Button>
        </div>
      }
    >
      {/* 6 Primary KPI Tiles */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Card>
          <CardContent className="p-3.5">
            <div className="text-[11px] text-[#64748B]">
              {locale === 'ar' ? 'الدول المراقبة' : 'Countries Monitored'}
            </div>
            <div className="mt-1 font-display text-xl font-bold text-[#0F172A] tabular-nums">
              {monitoredCountries.length}
            </div>
            <div className="mt-0.5 text-[11px] text-[#0D9488] tabular-nums">
              {targetMarkets.length} {locale === 'ar' ? 'أسواق هدف' : 'target markets'}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <div className="text-[11px] text-[#64748B]">
              {locale === 'ar' ? 'فرص الأسواق النشطة' : 'Active Opportunities'}
            </div>
            <div className="mt-1 font-display text-xl font-bold text-[#0F172A] tabular-nums">
              {activeOpportunities.length}
            </div>
            <div className="mt-0.5 text-[11px] text-[#64748B] tabular-nums">
              {state.opportunities.length} {locale === 'ar' ? 'إجمالي التقييمات' : 'total assessed'}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <div className="text-[11px] text-[#64748B]">
              {locale === 'ar' ? 'المنتجات المحللة' : 'Products Analyzed'}
            </div>
            <div className="mt-1 font-display text-xl font-bold text-[#0F172A] tabular-nums">
              {uniqueProductsAnalyzed}
            </div>
            <div className="mt-0.5 text-[11px] text-[#64748B] tabular-nums">
              {state.hsCodes.length} {locale === 'ar' ? 'رموز HS' : 'HS codes tracked'}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <div className="text-[11px] text-[#64748B]">
              {locale === 'ar' ? 'أسواق بنمو طلب متصاعد' : 'Rising Import Demand'}
            </div>
            <div className="mt-1 font-display text-xl font-bold text-[#065F46] tabular-nums">
              {risingDemandMarkets}
            </div>
            <div className="mt-0.5 text-[11px] text-[#64748B]">
              {locale === 'ar' ? 'نمو >= ٤٪ سنوياً' : '>= 4% YoY growth'}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <div className="text-[11px] text-[#64748B]">
              {locale === 'ar' ? 'نوافذ موسمية مواتية' : 'Favorable Seasonality'}
            </div>
            <div className="mt-1 font-display text-xl font-bold text-[#0F2942] tabular-nums">
              {favorableSeasonalMarkets}
            </div>
            <div className="mt-0.5 text-[11px] text-[#0D9488]">
              {locale === 'ar' ? 'نوافذ ذروة التصدير' : 'Peak window fit >=85'}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <div className="text-[11px] text-[#64748B]">
              {locale === 'ar' ? 'أسواق تستحق تحديث اللوائح' : 'Regulatory Review Due'}
            </div>
            <div className="mt-1 font-display text-xl font-bold text-[#B45309] tabular-nums">
              {marketsRequiringRegUpdate}
            </div>
            <div className="mt-0.5 text-[11px] text-[#B45309] tabular-nums">
              {regulatoryAlerts.length} {locale === 'ar' ? 'تنبيه مراجعة' : 'rule alerts'}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Charts + Indicative Prices + Server-Side Backend Market Brief */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader className="py-3.5">
            <CardTitle>
              {locale === 'ar'
                ? 'حجم طلب الاستيراد المستهدف حسب السوق (ألف طن - عينة)'
                : 'Target Market Fresh Produce Import Volume (kMT · Sample Dataset)'}
            </CardTitle>
            <CardDescription>
              {locale === 'ar'
                ? 'إجمالي أحجام الطلب الرسمية والمقدرة عبر الدول المستهدفة.'
                : 'Aggregated tracked fresh produce import demand across monitored destination markets.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 pt-2">
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={demandChartData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="country" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                  <Tooltip />
                  <Bar dataKey="volumeKmt" fill="#0F2942" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader className="py-3.5">
            <CardTitle>
              {locale === 'ar'
                ? 'متوسط الأسعار الاسترشادية الموحدة (دولار/كجم)'
                : 'Average Indicative Prices by Product (USD/kg)'}
            </CardTitle>
            <CardDescription>
              {locale === 'ar'
                ? 'بيانات استرشادية موحدة — راجع ذكاء الأسعار للتفصيل حسب Incoterm.'
                : 'Normalized indicative benchmarks across tracked FOB/CIF/Wholesale tiers.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 pt-0 divide-y divide-[#F1F5F9]">
            {avgPriceRows.map((row) => (
              <div key={row.productId} className="flex items-center justify-between py-2.5 text-xs">
                <span className="font-medium text-[#0F172A]">{row.productName}</span>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-[#0F2942] tabular-nums">
                    ${row.avgUsdKg.toFixed(2)} / kg
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('mi_prices')}
                    className="text-[11px] font-medium text-[#0D9488] hover:underline whitespace-nowrap"
                  >
                    {locale === 'ar' ? 'تفاصيل' : 'Breakdown'}
                  </button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Server-Side Backend Market Intelligence LLM Brief (No UI Hermes Branding) */}
      <Card>
        <CardHeader className="py-3.5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <Cpu className="h-4 w-4 text-[#0D9488]" />
              <div>
                <CardTitle>{t.marketIntel.backendLlmBriefTitle}</CardTitle>
                <CardDescription>
                  {locale === 'ar'
                    ? 'يتم تشغيل التحليل عبر نقطة REST الخلفية فقط باستخدام بيانات مساحة العمل.'
                    : 'Executed strictly server-side via /api/intelligence/market-analyze using structured workspace records.'}
                </CardDescription>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Select
                value={briefCountryId}
                onChange={(e) => setBriefCountryId(e.target.value)}
                aria-label="Brief Target Country"
              >
                {targetMarkets.map((c) => (
                  <option key={c.id} value={c.id}>
                    {locale === 'ar' ? c.arabicName : c.name}
                  </option>
                ))}
              </Select>
              <Select
                value={briefProductName}
                onChange={(e) => setBriefProductName(e.target.value)}
                aria-label="Brief Produce Item"
              >
                <option value="Fresh Oranges">Fresh Oranges</option>
                <option value="Fresh Strawberries">Fresh Strawberries</option>
                <option value="Fresh Table Grapes">Fresh Table Grapes</option>
                <option value="Fresh Potatoes">Fresh Potatoes</option>
                <option value="Fresh Onions">Fresh Onions</option>
                <option value="Pomegranates">Pomegranates</option>
              </Select>
              <Button
                variant="default"
                size="sm"
                onClick={handleRunBackendBrief}
                disabled={briefLoading}
              >
                <span>
                  {briefLoading
                    ? t.marketIntel.runningBackendBrief
                    : t.marketIntel.runBackendBrief}
                </span>
              </Button>
            </div>
          </div>
        </CardHeader>
        {(briefError || briefResult) && (
          <CardContent className="p-4 pt-0 space-y-2.5 text-xs">
            {briefError && (
              <div className="rounded border border-[#FECACA] bg-[#FEF2F2] p-3 text-[#991B1B]">
                {briefError}
              </div>
            )}
            {briefResult && (
              <div className="rounded border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
                  <span className="font-semibold text-[#0F2942]">
                    {briefResult.skillId} · [{t.marketIntel.provenance[briefResult.provenance]}]
                  </span>
                  <span className="tabular-nums">{briefResult.modelUsed}</span>
                </div>
                <p className="text-[#0F172A] leading-relaxed">{briefResult.executiveFinding}</p>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 pt-1">
                  <div>
                    <div className="font-semibold text-[#065F46] mb-1">
                      {locale === 'ar' ? 'نقاط الدليل والفرص' : 'Evidence & Opportunity Points'}
                    </div>
                    <ul className="list-disc ps-4 space-y-0.5 text-[#334155]">
                      {briefResult.evidencePoints.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <div className="font-semibold text-[#B45309] mb-1">
                      {locale === 'ar' ? 'المخاطر وفجوات التحقق' : 'Risks & Verification Gaps'}
                    </div>
                    <ul className="list-disc ps-4 space-y-0.5 text-[#334155]">
                      {briefResult.risksAndGaps.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </div>
                </div>
                <div className="text-[11px] text-[#475569] pt-1 border-t border-[#E2E8F0]">
                  <strong>{locale === 'ar' ? 'الإجراء المقترح: ' : 'Next Step: '}</strong>
                  {briefResult.recommendedNextStep} · {briefResult.uncertaintyDisclosure}
                </div>
              </div>
            )}
          </CardContent>
        )}
      </Card>

      {/* Bottom 4 Operational Panels: Opportunities, Regulatory Alerts, Recent Buyers, Recent Reports */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Upcoming Seasonal Export Opportunities */}
        <Card>
          <CardHeader className="py-3.5 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <CalendarRange className="h-4 w-4 text-[#0D9488]" />
                <span>
                  {locale === 'ar'
                    ? 'فرص التصدير الموسمية القادمة'
                    : 'Upcoming Seasonal Export Opportunities'}
                </span>
              </CardTitle>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('mi_opportunities')}
              className="text-xs font-medium text-[#0D9488] hover:underline whitespace-nowrap"
            >
              {locale === 'ar' ? 'عرض الكل' : 'View all'}
            </button>
          </CardHeader>
          <CardContent className="p-4 pt-0 divide-y divide-[#F1F5F9]">
            {state.opportunities.slice(0, 4).map((opp) => {
              const c = state.countries.find((ct) => ct.id === opp.countryId);
              return (
                <div key={opp.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#0F172A] truncate">
                      {locale === 'ar' ? opp.arabicTitle : opp.title}
                    </div>
                    <div className="text-[11px] text-[#64748B]">
                      {locale === 'ar' ? c?.arabicName : c?.name} · {opp.seasonalPeakMonths} ·{' '}
                      <span className="tabular-nums">{opp.dataCompletenessPct}% completeness</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <AttractivenessTierTag tier={opp.attractivenessTier} locale={locale} />
                    <button
                      type="button"
                      onClick={() => onOpenCountryProfile(opp.countryId)}
                      aria-label={c?.name ?? 'Open Country'}
                      className="rounded border border-[#E2E8F0] p-1 text-[#475569] hover:text-[#0F172A]"
                    >
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>

        {/* Regulatory Review Alerts */}
        <Card>
          <CardHeader className="py-3.5 flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-[#B45309]" />
              <span>
                {locale === 'ar'
                  ? 'تنبيهات مراجعة اللوائح والمتطلبات'
                  : 'Markets Requiring Regulatory Updates'}
              </span>
            </CardTitle>
            <button
              type="button"
              onClick={() => onNavigate('mi_regulations')}
              className="text-xs font-medium text-[#0D9488] hover:underline whitespace-nowrap"
            >
              {locale === 'ar' ? 'إدارة اللوائح' : 'Manage rules'}
            </button>
          </CardHeader>
          <CardContent className="p-4 pt-0 divide-y divide-[#F1F5F9]">
            {regulatoryAlerts.slice(0, 4).map((reg) => {
              const c = state.countries.find((ct) => ct.id === reg.countryId);
              return (
                <div key={reg.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#0F172A] truncate">
                      {locale === 'ar' ? reg.arabicTitle : reg.title}
                    </div>
                    <div className="text-[11px] text-[#64748B]">
                      {locale === 'ar' ? c?.arabicName : c?.name} ·{' '}
                      <MarketProvenanceTag provenance={reg.regulationKind} locale={locale} />
                    </div>
                  </div>
                  <VerificationTag state={reg.verificationState} locale={locale} />
                </div>
              );
            })}
          </CardContent>
        </Card>

        {/* Recently Discovered Buyers (Cross-Module Sync) */}
        <Card>
          <CardHeader className="py-3.5 flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Users className="h-4 w-4 text-[#0D9488]" />
              <span>
                {locale === 'ar'
                  ? 'أحدث المشترين المكتشفين في الأسواق'
                  : 'Recently Discovered Buyers Across Markets'}
              </span>
            </CardTitle>
            <button
              type="button"
              onClick={() => onNavigate('lg_leads')}
              className="text-xs font-medium text-[#0D9488] hover:underline whitespace-nowrap"
            >
              {locale === 'ar' ? 'قاعدة العملاء' : 'Leads DB'}
            </button>
          </CardHeader>
          <CardContent className="p-4 pt-0 divide-y divide-[#F1F5F9]">
            {leadState.leads.slice(0, 4).map((lead) => (
              <div key={lead.id} className="py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => onOpenBuyerProfile(lead.id)}
                    className="text-xs font-semibold text-[#0F2942] hover:underline truncate block text-start"
                  >
                    {lead.companyName}
                  </button>
                  <div className="text-[11px] text-[#64748B]">
                    {lead.country} · {lead.productInterests.slice(0, 2).join(', ')}
                  </div>
                </div>
                <span className="text-[11px] font-medium text-[#475569] whitespace-nowrap">
                  {t.leadIntel.qualificationStatuses[lead.qualificationStatus]}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Recent Market Research Reports */}
        <Card>
          <CardHeader className="py-3.5 flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-[#0D9488]" />
              <span>
                {locale === 'ar' ? 'أحدث تقارير أبحاث الأسواق' : 'Recent Market Research Reports'}
              </span>
            </CardTitle>
            <button
              type="button"
              onClick={() => onNavigate('mi_reports')}
              className="text-xs font-medium text-[#0D9488] hover:underline whitespace-nowrap"
            >
              {locale === 'ar' ? 'منشئ التقارير' : 'Report Builder'}
            </button>
          </CardHeader>
          <CardContent className="p-4 pt-0 divide-y divide-[#F1F5F9]">
            {state.reports.map((rep) => {
              const c = state.countries.find((ct) => ct.id === rep.countryId);
              return (
                <div key={rep.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#0F172A] truncate">
                      {rep.title}
                    </div>
                    <div className="text-[11px] text-[#64748B]">
                      {rep.reportCode} · {locale === 'ar' ? c?.arabicName : c?.name} · v{rep.version} (
                      {rep.sections.length} sections)
                    </div>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => onNavigate('mi_reports')}>
                    <span>{locale === 'ar' ? 'معاينة' : 'Open'}</span>
                  </Button>
                </div>
              );
            })}
            {regulatoryAlerts.length > 0 && (
              <div className="pt-2.5 flex items-center gap-1.5 text-[11px] text-[#B45309]">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {locale === 'ar'
                    ? `${regulatoryAlerts.length} قواعد تنظيمية تنتظر إعادة التحقق.`
                    : `${regulatoryAlerts.length} regulatory requirements require periodic verification.`}
                </span>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </MarketModuleShell>
  );
}
