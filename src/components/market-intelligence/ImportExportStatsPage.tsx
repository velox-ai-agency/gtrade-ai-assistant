import { ArrowLeftRight, Info } from 'lucide-react';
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
import { MarketIntelligenceState } from '../../services/marketIntelligenceService';
import { Locale } from '../../types/domain';
import { ModuleId } from '../../types/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Select } from '../ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../ui/table';
import { MarketModuleShell, MarketProvenanceTag } from './MarketModuleShell';

interface ImportExportStatsPageProps {
  locale: Locale;
  state: MarketIntelligenceState;
  onNavigate: (moduleId: ModuleId) => void;
  onOpenCountryProfile: (countryId: string) => void;
}

export function ImportExportStatsPage({
  locale,
  state,
  onNavigate,
  onOpenCountryProfile,
}: ImportExportStatsPageProps) {
  const t = getTranslations(locale);
  const [countryFilter, setCountryFilter] = useState<string>('all');
  const [productFilter, setProductFilter] = useState<string>('all');

  const filteredImports = state.importStats.filter((row) => {
    if (countryFilter !== 'all' && row.countryId !== countryFilter) return false;
    if (productFilter !== 'all' && row.productName !== productFilter) return false;
    return true;
  });

  // Supplier concentration chart for Netherlands Fresh Oranges (or filtered)
  const supplierMixData = filteredImports
    .filter((r) => r.volumeMt !== null)
    .map((r) => {
      const dest = state.countries.find((c) => c.id === r.countryId);
      return {
        label: `${r.partnerOriginCountryName} → ${dest?.isoCode2 ?? r.countryId}`,
        volumeMt: r.volumeMt ?? 0,
      };
    });

  const uniqueProducts = Array.from(new Set(state.importStats.map((r) => r.productName)));

  return (
    <MarketModuleShell
      locale={locale}
      activeSubId="mi_trade_stats"
      title={t.modules.mi_trade_stats.title}
      subtitle={t.modules.mi_trade_stats.shortDesc}
      originName={state.settings.defaultExportOriginName}
      onNavigate={onNavigate}
    >
      {/* Filters & Methodology Banner */}
      <Card>
        <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Select value={countryFilter} onChange={(e) => setCountryFilter(e.target.value)}>
              <option value="all">{locale === 'ar' ? 'جميع الأسواق' : 'All Destination Markets'}</option>
              {state.countries
                .filter((c) => c.role === 'target_market')
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {locale === 'ar' ? c.arabicName : c.name}
                  </option>
                ))}
            </Select>
            <Select value={productFilter} onChange={(e) => setProductFilter(e.target.value)}>
              <option value="all">{locale === 'ar' ? 'جميع المنتجات' : 'All Products'}</option>
              {uniqueProducts.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-[#475569]">
            <Info className="h-3.5 w-3.5 text-[#0D9488]" />
            <span>
              {locale === 'ar'
                ? 'الحقول المفقودة تظهر كـ "غير متاح" ولا تُعوَّض أبداً بقيمة 0 · قيمة الوحدة = القيمة USD ÷ (الكمية طن × 1000).'
                : 'Missing customs periods render as Not Reported (never 0) · Unit Value = Value USD / (Volume MT * 1,000 kg).'}
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Supplier Concentration Chart */}
      <Card>
        <CardHeader className="py-3.5">
          <CardTitle className="flex items-center gap-2">
            <ArrowLeftRight className="h-4 w-4 text-[#0D9488]" />
            <span>
              {locale === 'ar'
                ? 'تركّز الموردين وأحجام التدفقات الثنائية المُبلغ عنها (طن متري)'
                : 'Reported Bilateral Import Flows & Supplier Concentration (MT)'}
            </span>
          </CardTitle>
          <CardDescription>
            {locale === 'ar'
              ? 'يُستبعد من الرسم البياني السجلات غير المُبلغ عنها بدلاً من تمثيلها كصفر.'
              : 'Unreported periods are excluded from bar plotting rather than falsely plotted as zero.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="p-4 pt-2">
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={supplierMixData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip />
                <Bar dataKey="volumeMt" fill="#0F2942" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* Bilateral Import Statistics Table */}
      <Card>
        <CardHeader className="py-3.5">
          <CardTitle>
            {locale === 'ar' ? 'إحصائيات الاستيراد التفصيلية' : 'Destination Country Import Statistics'}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Destination</TableHead>
                <TableHead>Partner Origin</TableHead>
                <TableHead>Product / HS</TableHead>
                <TableHead>Period</TableHead>
                <TableHead>Volume (MT)</TableHead>
                <TableHead>Value (USD)</TableHead>
                <TableHead>Derived Unit Value</TableHead>
                <TableHead>YoY</TableHead>
                <TableHead>Source</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredImports.map((row) => {
                const dest = state.countries.find((c) => c.id === row.countryId);
                return (
                  <TableRow key={row.id}>
                    <TableCell>
                      <button
                        type="button"
                        onClick={() => onOpenCountryProfile(row.countryId)}
                        className="font-semibold text-[#0F2942] hover:underline"
                      >
                        {locale === 'ar' ? dest?.arabicName : dest?.name}
                      </button>
                    </TableCell>
                    <TableCell className="text-xs font-medium">{row.partnerOriginCountryName}</TableCell>
                    <TableCell className="text-xs">
                      {row.productName} · <span className="font-mono">{row.hsCode}</span>
                    </TableCell>
                    <TableCell className="tabular-nums text-xs">
                      {row.year} {row.quarterOrMonth}
                    </TableCell>
                    <TableCell className="tabular-nums text-xs">
                      {row.volumeMt !== null ? (
                        row.volumeMt.toLocaleString()
                      ) : (
                        <span className="font-medium text-[#B45309]">{t.marketIntel.notReported}</span>
                      )}
                    </TableCell>
                    <TableCell className="tabular-nums text-xs">
                      {row.valueUsd !== null ? (
                        `$${row.valueUsd.toLocaleString()}`
                      ) : (
                        <span className="font-medium text-[#B45309]">{t.marketIntel.notReported}</span>
                      )}
                    </TableCell>
                    <TableCell className="tabular-nums text-xs" title={row.unitValueFormulaNote}>
                      {row.derivedUnitValueUsdPerKg !== null ? (
                        `$${row.derivedUnitValueUsdPerKg.toFixed(2)}/kg`
                      ) : (
                        <span className="text-[#64748B]">{t.marketIntel.notReported}</span>
                      )}
                    </TableCell>
                    <TableCell className="tabular-nums text-xs">
                      {row.yoyVolumeChangePct !== null
                        ? `${row.yoyVolumeChangePct >= 0 ? '+' : ''}${row.yoyVolumeChangePct}%`
                        : t.marketIntel.notReported}
                    </TableCell>
                    <TableCell>
                      <MarketProvenanceTag provenance={row.provenance} locale={locale} />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Origin Export Statistics */}
      <Card>
        <CardHeader className="py-3.5">
          <CardTitle>
            {locale === 'ar'
              ? `إحصائيات صادرات ${state.settings.defaultExportOriginName} مقارنةً بطلب الوجهة`
              : `${state.settings.defaultExportOriginName} Export Statistics vs. Destination Intakes`}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Destination</TableHead>
                <TableHead>Product / HS</TableHead>
                <TableHead>Season</TableHead>
                <TableHead>Export Volume (MT)</TableHead>
                <TableHead>FOB Value (USD)</TableHead>
                <TableHead>Avg FOB ($/kg)</TableHead>
                <TableHead>Dest. Market Share</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {state.exportStats.map((ex) => (
                <TableRow key={ex.id}>
                  <TableCell className="font-semibold text-[#0F172A]">
                    {ex.destinationCountryName}
                  </TableCell>
                  <TableCell className="text-xs">
                    {ex.productName} · <span className="font-mono">{ex.hsCode}</span>
                  </TableCell>
                  <TableCell className="text-xs">{ex.periodLabel}</TableCell>
                  <TableCell className="tabular-nums text-xs">
                    {ex.volumeMt !== null ? ex.volumeMt.toLocaleString() : t.marketIntel.notReported}
                  </TableCell>
                  <TableCell className="tabular-nums text-xs">
                    {ex.fobValueUsd !== null ? `$${ex.fobValueUsd.toLocaleString()}` : t.marketIntel.notReported}
                  </TableCell>
                  <TableCell className="tabular-nums text-xs font-semibold text-[#0F2942]">
                    {ex.derivedUnitFobUsdPerKg !== null
                      ? `$${ex.derivedUnitFobUsdPerKg.toFixed(2)}/kg`
                      : t.marketIntel.notReported}
                  </TableCell>
                  <TableCell className="tabular-nums text-xs">
                    {ex.marketSharePct !== null ? `${ex.marketSharePct}%` : t.marketIntel.notReported}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </MarketModuleShell>
  );
}
