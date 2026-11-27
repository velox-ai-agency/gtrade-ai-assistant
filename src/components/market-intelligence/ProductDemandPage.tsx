import { AlertTriangle, BarChart3 } from 'lucide-react';
import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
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

interface ProductDemandPageProps {
  locale: Locale;
  state: MarketIntelligenceState;
  onNavigate: (moduleId: ModuleId) => void;
  onOpenCountryProfile: (countryId: string) => void;
}

export function ProductDemandPage({
  locale,
  state,
  onNavigate,
  onOpenCountryProfile,
}: ProductDemandPageProps) {
  const t = getTranslations(locale);
  const [productFilter, setProductFilter] = useState<string>('all');
  const [hsScheduleVersion, setHsScheduleVersion] = useState<string>(
    state.settings.defaultHsScheduleVersion
  );

  const products = Array.from(new Set(state.hsCodes.map((h) => h.productName)));
  const filteredDemand = state.productDemand.filter(
    (d) => productFilter === 'all' || d.productName === productFilter
  );
  const filteredHs = state.hsCodes.filter(
    (h) => productFilter === 'all' || h.productName === productFilter
  );

  const chartData = filteredDemand.map((d) => {
    const c = state.countries.find((ct) => ct.id === d.countryId);
    return {
      market: locale === 'ar' ? c?.arabicName ?? d.countryId : c?.name ?? d.countryId,
      officialMt: d.officialImportVolumeMt ?? 0,
      estimatedMt: d.estimatedTotalDemandMt ?? 0,
    };
  });

  return (
    <MarketModuleShell
      locale={locale}
      activeSubId="mi_demand"
      title={t.modules.mi_demand.title}
      subtitle={t.modules.mi_demand.shortDesc}
      originName={state.settings.defaultExportOriginName}
      onNavigate={onNavigate}
    >
      {/* Filters & Configurable HS Version Notice */}
      <Card>
        <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={productFilter}
              onChange={(e) => setProductFilter(e.target.value)}
            >
              <option value="all">{locale === 'ar' ? 'جميع المنتجات' : 'All Tracked Produce'}</option>
              {products.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </Select>
            <Select
              value={hsScheduleVersion}
              onChange={(e) => setHsScheduleVersion(e.target.value)}
            >
              <option value="HS 2022">HS 2022 (Global WCO)</option>
              <option value="EU CN 2026">EU Combined Nomenclature 2026</option>
              <option value="GCC Unified Tariff">GCC Unified Customs Tariff</option>
            </Select>
          </div>
          <div className="text-[11px] text-[#475569]">
            Active Classification Version: <span className="font-mono font-semibold text-[#0F172A]">{hsScheduleVersion}</span>
          </div>
        </CardContent>
      </Card>

      {/* Chart comparing Official Trade Statistics vs Estimated Demand */}
      <Card>
        <CardHeader className="py-3.5">
          <CardTitle className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-[#0D9488]" />
            <span>
              {locale === 'ar'
                ? 'مقارنة الإحصاءات الرسمية للواردات مع إجمالي الطلب المقدر (طن متري)'
                : 'Official Reported Imports vs. Estimated Market Demand (MT)'}
            </span>
          </CardTitle>
          <CardDescription>
            {locale === 'ar'
              ? 'فصل واضح بين الأرقام الجمركية الرسمية وتقديرات الطلب.'
              : 'Distinct separation between reported customs import statistics and third-party demand estimates.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="p-4 pt-2">
          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="market" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="officialMt" name="Official Stats (MT)" fill="#0F2942" radius={[3, 3, 0, 0]} />
                <Bar dataKey="estimatedMt" name="Estimated Demand (MT)" fill="#0D9488" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* Demand Table */}
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Market</TableHead>
                <TableHead>Product / HS</TableHead>
                <TableHead>Official Import (MT)</TableHead>
                <TableHead>Est. Total Demand (MT)</TableHead>
                <TableHead>YoY Growth</TableHead>
                <TableHead>Preferred Packaging</TableHead>
                <TableHead>Provenance</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredDemand.map((row) => {
                const c = state.countries.find((ct) => ct.id === row.countryId);
                return (
                  <TableRow key={row.id}>
                    <TableCell>
                      <button
                        type="button"
                        onClick={() => onOpenCountryProfile(row.countryId)}
                        className="font-semibold text-[#0F2942] hover:underline"
                      >
                        {locale === 'ar' ? c?.arabicName : c?.name}
                      </button>
                    </TableCell>
                    <TableCell className="text-xs">
                      {row.productName} · <span className="font-mono">{row.hsCode}</span>
                    </TableCell>
                    <TableCell className="tabular-nums text-xs">
                      {row.officialImportVolumeMt !== null
                        ? row.officialImportVolumeMt.toLocaleString()
                        : t.marketIntel.notReported}
                    </TableCell>
                    <TableCell className="tabular-nums text-xs">
                      {row.estimatedTotalDemandMt !== null
                        ? row.estimatedTotalDemandMt.toLocaleString()
                        : t.marketIntel.notReported}
                    </TableCell>
                    <TableCell className="tabular-nums text-xs">
                      {row.estimatedGrowthPct !== null
                        ? `+${row.estimatedGrowthPct}%`
                        : t.marketIntel.notReported}
                    </TableCell>
                    <TableCell className="text-xs text-[#475569]">
                      {row.preferredSizesAndPackaging}
                    </TableCell>
                    <TableCell>
                      <MarketProvenanceTag provenance={row.demandProvenance} locale={locale} />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Configurable HS Code Mapping & Multi-Variety Caveats */}
      <Card>
        <CardHeader className="py-3.5">
          <CardTitle className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-[#B45309]" />
            <span>
              {locale === 'ar'
                ? 'دليل رموز HS القابلة للتخصيص وتنبيهات تداخل الأصناف'
                : 'Configurable HS Codes & Multi-Variety Scope Caveats'}
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4 pt-0 space-y-2 text-xs">
          {filteredHs.map((hs) => (
            <div key={hs.id} className="rounded border border-[#E2E8F0] p-3 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-[#0F172A]">
                  <span className="font-mono text-[#0D9488] me-2">{hs.code}</span>
                  {hs.productName}
                </span>
                <span className="text-[11px] text-[#64748B]">{hs.scheduleVersion}</span>
              </div>
              <div className="text-[#475569]">{hs.description}</div>
              <div className="text-[11px] font-medium text-[#B45309]">{hs.multiVarietyCaveat}</div>
            </div>
          ))}
        </CardContent>
      </Card>
    </MarketModuleShell>
  );
}
