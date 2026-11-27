import { Radar } from 'lucide-react';
import { getTranslations } from '../../i18n';
import { MarketIntelligenceState } from '../../services/marketIntelligenceService';
import { Locale } from '../../types/domain';
import { ModuleId } from '../../types/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../ui/table';
import { MarketModuleShell } from './MarketModuleShell';

interface CompetitorOriginsPageProps {
  locale: Locale;
  state: MarketIntelligenceState;
  onNavigate: (moduleId: ModuleId) => void;
  onOpenCountryProfile: (countryId: string) => void;
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function CompetitorOriginsPage({
  locale,
  state,
  onNavigate,
  onOpenCountryProfile,
}: CompetitorOriginsPageProps) {
  const t = getTranslations(locale);

  return (
    <MarketModuleShell
      locale={locale}
      activeSubId="mi_competitors"
      title={t.modules.mi_competitors.title}
      subtitle={t.modules.mi_competitors.shortDesc}
      originName={state.settings.defaultExportOriginName}
      onNavigate={onNavigate}
    >
      {/* Competing Supplier Country Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {state.competitors.map((comp) => (
          <Card key={comp.id}>
            <CardHeader className="py-3.5">
              <CardTitle className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <Radar className="h-4 w-4 text-[#0D9488]" />
                  <span>{locale === 'ar' ? comp.arabicName : comp.countryName}</span>
                </span>
                <span className="font-mono text-xs text-[#64748B]">{comp.flagCode}</span>
              </CardTitle>
              <CardDescription>{comp.keyCompetingProducts.join(' · ')}</CardDescription>
            </CardHeader>
            <CardContent className="p-4 pt-0 space-y-2.5 text-xs">
              <div>
                <span className="font-semibold text-[#0F172A]">Active Export Months: </span>
                <span className="text-[#475569]">
                  {comp.activeExportMonths.map((m) => MONTHS_SHORT[m - 1]).join(', ')}
                </span>
              </div>
              <div>
                <span className="font-semibold text-[#065F46]">Strengths: </span>
                <span className="text-[#334155]">{comp.strengths}</span>
              </div>
              <div>
                <span className="font-semibold text-[#B45309]">Constraints: </span>
                <span className="text-[#334155]">{comp.weaknesses}</span>
              </div>
              <div className="border-t border-[#E2E8F0] pt-2 text-[11px] text-[#475569]">
                Logistics: {comp.logisticsAdvantageSummary}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Overlap vs Counter-Season Origin Comparison Matrix */}
      <Card>
        <CardHeader className="py-3.5">
          <CardTitle>
            {locale === 'ar'
              ? 'مصفوفة مقارنة المنافسة الفعلية وتداخل المواسم'
              : 'Origin Competitiveness & Seasonal Overlap Comparison'}
          </CardTitle>
          <CardDescription>
            {locale === 'ar'
              ? 'التمييز الدقيق بين المنافسة المباشرة في نفس الموسم والمواسم غير المتداخلة.'
              : 'Explicitly distinguishes true overlapping export windows from counter-seasonal non-competing periods.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Target Market</TableHead>
                <TableHead>Product</TableHead>
                <TableHead>Comparison</TableHead>
                <TableHead>Overlapping Months</TableHead>
                <TableHead>Overlap Classification</TableHead>
                <TableHead>Transit (Days)</TableHead>
                <TableHead>Price Gap ($/kg)</TableHead>
                <TableHead>Tariff & Strategy Note</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {state.originComparisons.map((oc) => {
                const dest = state.countries.find((c) => c.id === oc.targetMarketCountryId);
                return (
                  <TableRow key={oc.id}>
                    <TableCell>
                      <button
                        type="button"
                        onClick={() => onOpenCountryProfile(oc.targetMarketCountryId)}
                        className="font-semibold text-[#0F2942] hover:underline"
                      >
                        {locale === 'ar' ? dest?.arabicName : dest?.name}
                      </button>
                    </TableCell>
                    <TableCell className="text-xs">{oc.productName}</TableCell>
                    <TableCell className="text-xs font-medium">
                      {oc.baseOriginCountryName} vs {oc.competitorCountryName}
                    </TableCell>
                    <TableCell className="text-xs">
                      {oc.overlappingMonths.map((m) => MONTHS_SHORT[m - 1]).join(', ')}
                    </TableCell>
                    <TableCell>
                      <span
                        className={
                          oc.isDirectOverlap
                            ? 'text-[11px] font-semibold text-[#B45309]'
                            : 'text-[11px] font-semibold text-[#065F46]'
                        }
                      >
                        {oc.isDirectOverlap
                          ? 'Direct Window Overlap'
                          : 'Mostly Counter-Seasonal'}
                      </span>
                    </TableCell>
                    <TableCell className="tabular-nums text-xs">
                      {oc.transitDaysBaseOrigin ?? '?'}d vs {oc.transitDaysCompetitor ?? '?'}d
                    </TableCell>
                    <TableCell className="tabular-nums text-xs font-semibold text-[#0F2942]">
                      {oc.priceGapUsdPerKg !== null
                        ? `${oc.priceGapUsdPerKg >= 0 ? '+' : ''}$${oc.priceGapUsdPerKg.toFixed(2)}`
                        : t.marketIntel.notReported}
                    </TableCell>
                    <TableCell className="text-xs text-[#475569] max-w-[260px]">
                      {oc.tariffAdvantageSummary}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </MarketModuleShell>
  );
}
