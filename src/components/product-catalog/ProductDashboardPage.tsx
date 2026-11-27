import {
  AlertTriangle,
  ArrowUpRight,
  Bot,
  Box,
  ClipboardList,
  FolderTree,
  Package,
  ShieldAlert,
  Sparkles,
  Sprout,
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
import { formatDateLabel } from '../../lib/utils';
import {
  HERMES_PRODUCT_SKILLS,
  HermesProductSkillId,
  ProductSkillExecutionResult,
  runSimulatedHermesProductSkill,
} from '../../services/hermesProductSkills';
import {
  findIncompleteSpecificationProducts,
  ProductCatalogState,
} from '../../services/productCatalogService';
import { Locale } from '../../types/domain';
import { ModuleId } from '../../types/navigation';
import {
  CertVerificationTag,
  ProductModuleShell,
  ProductStatusLabel,
  ProductThumbnail,
} from './ProductModuleShell';

interface ProductDashboardPageProps {
  locale: Locale;
  state: ProductCatalogState;
  onNavigate: (id: ModuleId) => void;
  onOpenProductDetail: (productId: string) => void;
}

const MONTH_SHORT_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_SHORT_AR = ['ينا', 'فبر', 'مار', 'أبر', 'ماي', 'يون', 'يول', 'أغس', 'سبت', 'أكت', 'نوف', 'ديس'];

export function ProductDashboardPage({
  locale,
  state,
  onNavigate,
  onOpenProductDetail,
}: ProductDashboardPageProps) {
  const t = getTranslations(locale);
  const [selectedSkillId, setSelectedSkillId] = useState<HermesProductSkillId>(
    'product-specification-analysis'
  );
  const [selectedProductId, setSelectedProductId] = useState<string>(
    state.products[0]?.id ?? 'prod-orange'
  );
  const [skillResult, setSkillResult] = useState<ProductSkillExecutionResult>(() =>
    runSimulatedHermesProductSkill(
      'product-specification-analysis',
      state,
      state.products[0]?.id ?? 'prod-orange'
    )
  );

  const activeProducts = state.products.filter((p) => p.status === 'active');
  const activeVarieties = state.varieties.filter((v) => v.status === 'active');
  const activePackaging = state.packagingConfigs.filter((pk) => pk.status === 'active');
  const incompleteProducts = findIncompleteSpecificationProducts(state);
  const expiringCerts = state.certificationRecords.filter(
    (c) => c.verificationStatus === 'expiring_soon' || c.verificationStatus === 'expired'
  );

  const marketCounts = new Map<string, number>();
  state.products.forEach((p) => {
    p.exportMarkets.forEach((m) => {
      marketCounts.set(m, (marketCounts.get(m) ?? 0) + 1);
    });
  });
  const marketChartData = Array.from(marketCounts.entries())
    .map(([market, count]) => ({ market, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  const recentlyUpdated = [...state.products]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 5);

  const handleRunSkill = (skillId: HermesProductSkillId, prodId: string) => {
    setSelectedSkillId(skillId);
    setSelectedProductId(prodId);
    setSkillResult(runSimulatedHermesProductSkill(skillId, state, prodId));
  };

  const monthNames = locale === 'ar' ? MONTH_SHORT_AR : MONTH_SHORT_EN;

  const kpis = [
    {
      label: locale === 'ar' ? 'إجمالي المنتجات' : 'Total Products',
      value: state.products.length,
      sub: `${activeProducts.length} ${locale === 'ar' ? 'نشط' : 'active'}`,
      icon: Package,
      action: () => onNavigate('pc_master'),
    },
    {
      label: locale === 'ar' ? 'الفئات النشطة' : 'Categories',
      value: state.categories.filter((c) => c.status === 'active').length,
      sub: `${state.categories.length} ${locale === 'ar' ? 'إجمالي' : 'configured'}`,
      icon: FolderTree,
      action: () => onNavigate('pc_categories'),
    },
    {
      label: locale === 'ar' ? 'الأصناف والسلالات' : 'Active Varieties',
      value: activeVarieties.length,
      sub: `${state.varieties.length} ${locale === 'ar' ? 'مسجل' : 'total cultivars'}`,
      icon: Sprout,
      action: () => onNavigate('pc_varieties'),
    },
    {
      label: locale === 'ar' ? 'نماذج التعبئة' : 'Packaging Configs',
      value: activePackaging.length,
      sub: `${state.packagingConfigs.length} ${locale === 'ar' ? 'مواصفة عبوة' : 'templates'}`,
      icon: Box,
      action: () => onNavigate('pc_packaging'),
    },
    {
      label: locale === 'ar' ? 'مواصفات غير مكتملة' : 'Incomplete Specs',
      value: incompleteProducts.length,
      sub:
        incompleteProducts.length > 0
          ? locale === 'ar'
            ? 'منتجات بدون مواصفة معتمدة'
            : 'Need approved spec'
          : locale === 'ar'
            ? 'الكل مكتمل'
            : 'All covered',
      icon: ClipboardList,
      alert: incompleteProducts.length > 0,
      action: () => onNavigate('pc_specifications'),
    },
    {
      label: locale === 'ar' ? 'شهادات قريبة الانتهاء' : 'Expiring Certs',
      value: expiringCerts.length,
      sub:
        expiringCerts.length > 0
          ? locale === 'ar'
            ? 'يتطلب متابعة وتجديد'
            : 'Renewal attention'
          : locale === 'ar'
            ? 'سارية'
            : 'All valid',
      icon: ShieldAlert,
      alert: expiringCerts.length > 0,
      action: () => onNavigate('pc_certifications'),
    },
  ];

  return (
    <ProductModuleShell
      locale={locale}
      activeSubId="pc_dashboard"
      title={t.modules.pc_dashboard.title}
      subtitle={t.modules.pc_dashboard.shortDesc}
      onNavigate={onNavigate}
      actions={
        <>
          <button
            type="button"
            onClick={() => onNavigate('pc_master')}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] whitespace-nowrap shrink-0"
          >
            <Package className="h-3.5 w-3.5 text-[#0D9488]" />
            <span>{locale === 'ar' ? 'استعراض الكتالوج' : 'Browse Catalog'}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('pc_specifications')}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#0F2942] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#153657] whitespace-nowrap shrink-0"
          >
            <ClipboardList className="h-3.5 w-3.5" />
            <span>{locale === 'ar' ? 'مراجعة المواصفات' : 'Review Specifications'}</span>
          </button>
        </>
      }
    >
      {/* KPI Grid */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={kpi.action}
              className="flex flex-col justify-between rounded-md border border-[#E2E8F0] bg-white p-3.5 text-start transition-colors hover:border-[#94A3B8]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-[#64748B] truncate">
                  {kpi.label}
                </span>
                <Icon
                  className={
                    kpi.alert ? 'h-4 w-4 shrink-0 text-[#D97706]' : 'h-4 w-4 shrink-0 text-[#0D9488]'
                  }
                />
              </div>
              <div className="mt-2 font-display text-2xl font-bold text-[#0F172A] tabular-nums">
                {kpi.value}
              </div>
              <div className="mt-0.5 text-[11px] text-[#64748B] truncate">{kpi.sub}</div>
            </button>
          );
        })}
      </div>

      {/* Main Analytics + Action Queues */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Chart: Products by Destination Market */}
        <div className="lg:col-span-7 rounded-md border border-[#E2E8F0] bg-white p-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#F1F5F9]">
            <div>
              <h2 className="font-display text-sm font-semibold text-[#0F172A]">
                {locale === 'ar'
                  ? 'المنتجات حسب الأسواق التصديرية المستهدفة'
                  : 'Catalog Coverage by Destination Market'}
              </h2>
              <p className="text-[11px] text-[#64748B]">
                {locale === 'ar'
                  ? 'عدد الحاصلات المهيأة للتصدير لكل ممر سوقي رئيسي'
                  : 'Number of configured produce items eligible per export destination'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('pc_market_requirements')}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0D9488] hover:underline whitespace-nowrap shrink-0"
            >
              <span>{locale === 'ar' ? 'متطلبات الأسواق' : 'Market Rules'}</span>
              <ArrowUpRight className="h-3 w-3" />
            </button>
          </div>
          <div className="mt-3 h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={marketChartData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="market"
                  tick={{ fontSize: 11, fill: '#475569' }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#475569' }}
                  axisLine={false}
                  tickLine={false}
                  width={28}
                />
                <Tooltip
                  contentStyle={{
                    fontSize: '12px',
                    borderRadius: '6px',
                    borderColor: '#CBD5E1',
                  }}
                />
                <Bar dataKey="count" name={locale === 'ar' ? 'المنتجات' : 'Products'} fill="#0F2942" radius={[3, 3, 0, 0]} barSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Incomplete Specs + Expiring Certs Attention Panel */}
        <div className="lg:col-span-5 rounded-md border border-[#E2E8F0] bg-white p-4 space-y-4">
          <div>
            <div className="flex items-center justify-between pb-2 border-b border-[#F1F5F9]">
              <h2 className="font-display text-sm font-semibold text-[#0F172A]">
                {locale === 'ar' ? 'منتجات بدون مواصفة معتمدة' : 'Products Missing Approved Spec'}
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('pc_specifications')}
                className="text-[11px] font-medium text-[#0D9488] hover:underline whitespace-nowrap shrink-0"
              >
                {locale === 'ar' ? 'فتح المواصفات' : 'Specs Workspace'}
              </button>
            </div>
            <div className="divide-y divide-[#F1F5F9]">
              {incompleteProducts.length === 0 ? (
                <p className="py-3 text-xs text-[#64748B]">
                  {locale === 'ar'
                    ? 'جميع المنتجات النشطة لديها مواصفة تصدير معتمدة.'
                    : 'All non-archived products currently have at least one approved specification.'}
                </p>
              ) : (
                incompleteProducts.map((prod) => (
                  <div key={prod.id} className="flex items-center justify-between gap-2 py-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ProductThumbnail src={prod.primaryImageUrl} alt={prod.name} className="h-8 w-8" />
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[#0F172A] truncate">
                          {locale === 'ar' ? prod.arabicName : prod.name}
                        </div>
                        <div className="text-[11px] text-[#64748B] font-mono">
                          {prod.internalCode} · HS {prod.hsCode}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenProductDetail(prod.id)}
                      className="inline-flex items-center gap-1 rounded border border-[#FDE68A] bg-[#FFFBEB] px-2 py-1 text-[11px] font-medium text-[#92400E] hover:bg-[#FEF3C7] whitespace-nowrap shrink-0"
                    >
                      <AlertTriangle className="h-3 w-3" />
                      <span>{locale === 'ar' ? 'استكمال' : 'Complete Spec'}</span>
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="pt-2 border-t border-[#E2E8F0]">
            <div className="flex items-center justify-between pb-2 border-b border-[#F1F5F9]">
              <h2 className="font-display text-sm font-semibold text-[#0F172A]">
                {locale === 'ar' ? 'الشهادات القريبة من الانتهاء' : 'Expiring & Attention Certificates'}
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('pc_certifications')}
                className="text-[11px] font-medium text-[#0D9488] hover:underline whitespace-nowrap shrink-0"
              >
                {locale === 'ar' ? 'إدارة الشهادات' : 'Manage Certs'}
              </button>
            </div>
            <div className="divide-y divide-[#F1F5F9]">
              {expiringCerts.map((cert) => (
                <div key={cert.id} className="flex items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-[#0F172A] truncate">
                      {cert.certificationName} · {cert.applicableEntityName}
                    </div>
                    <div className="text-[11px] text-[#64748B] tabular-nums">
                      {cert.certificateNumber} · {locale === 'ar' ? 'تنتهي:' : 'Expires:'}{' '}
                      {formatDateLabel(cert.expiryDate, locale)}
                    </div>
                  </div>
                  <CertVerificationTag status={cert.verificationStatus} locale={locale} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Seasonality Overview + Recently Updated */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Compact Seasonal Availability Matrix */}
        <div className="lg:col-span-7 rounded-md border border-[#E2E8F0] bg-white p-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#F1F5F9]">
            <div>
              <h2 className="font-display text-sm font-semibold text-[#0F172A]">
                {locale === 'ar' ? 'مصفوفة الموسمية التصديرية (تقديرية)' : 'Seasonal Export Windows Overview (Estimated)'}
              </h2>
              <p className="text-[11px] text-[#64748B]">
                {locale === 'ar'
                  ? 'نوافذ الحصاد والذروة حسب المحصول — منفصلة تماماً عن رصيد المخزون الفعلي.'
                  : 'Regional harvest & peak export schedules — distinct from live warehouse stock.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('pc_seasonality')}
              className="text-[11px] font-medium text-[#0D9488] hover:underline whitespace-nowrap shrink-0"
            >
              {locale === 'ar' ? 'التقويم الكامل' : 'Full Calendar'}
            </button>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-[11px]">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[#64748B]">
                  <th className="py-1.5 text-start font-medium">
                    {locale === 'ar' ? 'المحصول / المنطقة' : 'Product / Region'}
                  </th>
                  {monthNames.map((m) => (
                    <th key={m} className="px-1 py-1.5 text-center font-medium">
                      {m}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {state.seasons.slice(0, 6).map((season) => {
                  const prod = state.products.find((p) => p.id === season.productId);
                  return (
                    <tr key={season.id}>
                      <td className="py-2 pe-2 font-medium text-[#0F172A] whitespace-nowrap">
                        {locale === 'ar' ? prod?.arabicName : prod?.name}{' '}
                        <span className="text-[#64748B] font-normal">· {season.productionRegion}</span>
                      </td>
                      {monthNames.map((_, idx) => {
                        const mNum = idx + 1;
                        const isPeak = season.peakMonths.includes(mNum);
                        const isExport = season.exportMonths.includes(mNum);
                        return (
                          <td key={mNum} className="px-0.5 py-1.5 text-center">
                            <div
                              title={`Month ${mNum}`}
                              className={
                                isPeak
                                  ? 'mx-auto h-3 w-4 rounded-sm bg-[#0F2942]'
                                  : isExport
                                    ? 'mx-auto h-3 w-4 rounded-sm bg-[#0D9488]/60'
                                    : 'mx-auto h-3 w-4 rounded-sm bg-[#F1F5F9]'
                              }
                            />
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Recently Updated Products */}
        <div className="lg:col-span-5 rounded-md border border-[#E2E8F0] bg-white p-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#F1F5F9]">
            <h2 className="font-display text-sm font-semibold text-[#0F172A]">
              {locale === 'ar' ? 'أحدث التحديثات في الكتالوج' : 'Recently Updated Catalog Items'}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('pc_master')}
              className="text-[11px] font-medium text-[#0D9488] hover:underline whitespace-nowrap shrink-0"
            >
              {locale === 'ar' ? 'كل المنتجات' : 'All Products'}
            </button>
          </div>
          <div className="divide-y divide-[#F1F5F9]">
            {recentlyUpdated.map((prod) => (
              <div key={prod.id} className="flex items-center justify-between gap-2 py-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <ProductThumbnail src={prod.primaryImageUrl} alt={prod.name} className="h-9 w-9" />
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onOpenProductDetail(prod.id)}
                      className="text-xs font-semibold text-[#0F172A] hover:text-[#0D9488] truncate block text-start"
                    >
                      {locale === 'ar' ? prod.arabicName : prod.name}
                    </button>
                    <div className="text-[11px] text-[#64748B] tabular-nums">
                      {prod.internalCode} · {formatDateLabel(prod.updatedAt, locale)}
                    </div>
                  </div>
                </div>
                <ProductStatusLabel status={prod.status} locale={locale} />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Hermes AI 10 Product Intelligence Skills Console */}
      <div className="rounded-md border border-[#E2E8F0] bg-white p-4 space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-[#F1F5F9] pb-3">
          <div className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-[#0D9488]" />
            <div>
              <h2 className="font-display text-sm font-semibold text-[#0F172A]">
                {t.productIntel.hermesProductSkillsTitle}
              </h2>
              <p className="text-[11px] text-[#64748B]">
                {locale === 'ar'
                  ? 'مساعدات ذكاء اصطناعي محكومة بواجهات ERP API — لا تقوم بتعديل المواصفات المعتمدة تلقائياً.'
                  : 'API-mediated AI skills. Recommendations are non-binding drafts and never overwrite approved specifications.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedProductId}
              onChange={(e) => handleRunSkill(selectedSkillId, e.target.value)}
              aria-label="Target Product"
              className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0F172A]"
            >
              {state.products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.internalCode} — {locale === 'ar' ? p.arabicName : p.name}
                </option>
              ))}
            </select>
            <select
              value={selectedSkillId}
              onChange={(e) =>
                handleRunSkill(e.target.value as HermesProductSkillId, selectedProductId)
              }
              aria-label="Product Intelligence Skill"
              className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0F172A]"
            >
              {HERMES_PRODUCT_SKILLS.map((sk) => (
                <option key={sk.id} value={sk.id}>
                  {locale === 'ar' ? sk.titleAr : sk.title}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => handleRunSkill(selectedSkillId, selectedProductId)}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#0F2942] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#153657] whitespace-nowrap shrink-0"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#2DD4BF]" />
              <span>{locale === 'ar' ? 'تشغيل التحليل التجريبي' : 'Simulate Skill'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
          <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {HERMES_PRODUCT_SKILLS.map((sk) => {
              const active = sk.id === selectedSkillId;
              return (
                <button
                  key={sk.id}
                  type="button"
                  onClick={() => handleRunSkill(sk.id, selectedProductId)}
                  className={
                    active
                      ? 'rounded border border-[#0D9488] bg-[#F0FDFA] px-2.5 py-2 text-start'
                      : 'rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-2 text-start hover:border-[#CBD5E1]'
                  }
                >
                  <div className="font-mono text-[11px] font-semibold text-[#0F172A] truncate">
                    {sk.title}
                  </div>
                  <div className="text-[11px] text-[#64748B] truncate">
                    {locale === 'ar' ? sk.titleAr : sk.erpBoundary}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-7 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="font-mono font-semibold text-[#0F2942]">
                {skillResult.skillId}
              </span>
              <span className="text-[#4338CA] font-medium">
                {locale === 'ar' ? 'مسودة استشارية محاكاة' : 'Simulated Advisory Draft'}
              </span>
            </div>
            <div className="divide-y divide-[#E2E8F0] rounded border border-[#E2E8F0] bg-white">
              {skillResult.provenanceBreakdown.map((item, idx) => (
                <div key={idx} className="p-2.5 text-xs">
                  <span className="font-semibold text-[#0D9488] me-1.5">
                    [{item.provenance}]
                  </span>
                  <span className="text-[#0F172A]">{item.finding}</span>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-[#64748B]">{skillResult.governanceNotice}</p>
          </div>
        </div>
      </div>
    </ProductModuleShell>
  );
}
