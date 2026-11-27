import { CalendarRange } from 'lucide-react';
import { useState } from 'react';
import { getTranslations } from '../../i18n';
import { cn } from '../../lib/utils';
import { MarketIntelligenceState } from '../../services/marketIntelligenceService';
import { Locale } from '../../types/domain';
import { ModuleId } from '../../types/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Select } from '../ui/select';
import { MarketModuleShell } from './MarketModuleShell';

interface SeasonalMarketCalendarPageProps {
  locale: Locale;
  state: MarketIntelligenceState;
  onNavigate: (moduleId: ModuleId) => void;
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function SeasonalMarketCalendarPage({
  locale,
  state,
  onNavigate,
}: SeasonalMarketCalendarPageProps) {
  const t = getTranslations(locale);
  const [selectedCalId, setSelectedCalId] = useState<string>(
    state.seasonalCalendars[0]?.id ?? ''
  );

  const activeCal =
    state.seasonalCalendars.find((sc) => sc.id === selectedCalId) ??
    state.seasonalCalendars[0];
  const destCountry = state.countries.find((c) => c.id === activeCal?.countryId);

  const quarters = [
    { label: 'Q1 (Jan–Mar)', months: [1, 2, 3] },
    { label: 'Q2 (Apr–Jun)', months: [4, 5, 6] },
    { label: 'Q3 (Jul–Sep)', months: [7, 8, 9] },
    { label: 'Q4 (Oct–Dec)', months: [10, 11, 12] },
  ];

  return (
    <MarketModuleShell
      locale={locale}
      activeSubId="mi_seasonality"
      title={t.modules.mi_seasonality.title}
      subtitle={t.modules.mi_seasonality.shortDesc}
      originName={state.settings.defaultExportOriginName}
      onNavigate={onNavigate}
    >
      <Card>
        <CardHeader className="py-3.5 flex flex-row flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2">
              <CalendarRange className="h-4 w-4 text-[#0D9488]" />
              <span>
                {activeCal?.baseOriginName} → {locale === 'ar' ? destCountry?.arabicName : destCountry?.name} ·{' '}
                {activeCal?.productName}
              </span>
            </CardTitle>
            <CardDescription>{activeCal?.summaryWindowNote}</CardDescription>
          </div>
          <Select
            value={activeCal?.id ?? ''}
            onChange={(e) => setSelectedCalId(e.target.value)}
          >
            {state.seasonalCalendars.map((sc) => {
              const ct = state.countries.find((c) => c.id === sc.countryId);
              return (
                <option key={sc.id} value={sc.id}>
                  {ct?.name} · {sc.productName}
                </option>
              );
            })}
          </Select>
        </CardHeader>

        {activeCal && (
          <CardContent className="p-4 pt-0 space-y-4">
            {/* 12-Month Matrix */}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
              {activeCal.monthlyStates.map((m) => (
                <div
                  key={m.month}
                  className={cn(
                    'rounded-md border p-3 text-xs space-y-1.5',
                    m.windowScore >= 85
                      ? 'border-[#0D9488] bg-[#F0FDFA]'
                      : m.windowScore >= 55
                        ? 'border-[#CBD5E1] bg-white'
                        : 'border-[#E2E8F0] bg-[#F8FAFC]'
                  )}
                >
                  <div className="flex items-center justify-between font-semibold text-[#0F172A]">
                    <span>{MONTH_NAMES[m.month - 1]}</span>
                    <span className="tabular-nums text-[#0F2942]">{m.windowScore}/100</span>
                  </div>
                  <div className="text-[11px] text-[#334155]">
                    Harvest: <span className="font-medium">{m.originHarvest}</span>
                  </div>
                  <div className="text-[11px] text-[#334155]">
                    Demand: <span className="font-medium">{m.destinationDemand}</span>
                  </div>
                  <div className="text-[11px] text-[#334155]">
                    Competitors: <span className="font-medium">{m.competitorPresence}</span>
                  </div>
                  <div className="text-[10px] font-medium text-[#64748B] pt-1 border-t border-[#E2E8F0]">
                    Basis: {m.dataBasis.replace('_', ' ')}
                  </div>
                </div>
              ))}
            </div>

            {/* Quarterly Rollup Distinguishing Historical vs Current vs Forecast */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {quarters.map((q) => {
                const rows = activeCal.monthlyStates.filter((m) =>
                  q.months.includes(m.month)
                );
                const avg = Math.round(
                  rows.reduce((acc, r) => acc + r.windowScore, 0) / rows.length
                );
                const bases = Array.from(new Set(rows.map((r) => r.dataBasis))).join(' / ');
                return (
                  <div key={q.label} className="rounded border border-[#E2E8F0] p-3 text-xs">
                    <div className="font-semibold text-[#0F172A]">{q.label}</div>
                    <div className="mt-1 font-display text-lg font-bold text-[#0F2942] tabular-nums">
                      {avg} / 100
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#64748B]">
                      Data Basis: {bases.replace(/_/g, ' ')}
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        )}
      </Card>
    </MarketModuleShell>
  );
}
