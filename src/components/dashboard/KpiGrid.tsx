import { ArrowDownRight, ArrowRight, ArrowUpRight } from 'lucide-react';
import { getTranslations } from '../../i18n';
import { formatCurrencyValue, formatNumber } from '../../lib/utils';
import { CurrencyCode, ExecutiveKpi, Locale } from '../../types/domain';
import { Card } from '../ui/card';

interface KpiGridProps {
  locale: Locale;
  currency: CurrencyCode;
  kpis: ExecutiveKpi[];
}

export function KpiGrid({ locale, currency, kpis }: KpiGridProps) {
  const t = getTranslations(locale);

  return (
    <section aria-label="Executive KPIs">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {kpis.map((kpi) => {
          const label =
            t.dashboard.kpis[kpi.labelKey as keyof typeof t.dashboard.kpis] ??
            kpi.labelKey;

          const formattedValue =
            kpi.valueType === 'currency'
              ? formatCurrencyValue(kpi.numericValueUsd ?? 0, currency, true)
              : formatNumber(kpi.countValue ?? 0);

          const deltaColor =
            kpi.deltaDirection === 'up'
              ? 'text-[#059669]'
              : kpi.deltaDirection === 'down'
                ? 'text-[#D97706]'
                : 'text-[#475569]';

          return (
            <Card key={kpi.id} className="p-4 flex flex-col justify-between gap-2.5">
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-medium text-[#475569] leading-snug">
                  {label}
                </span>
              </div>

              <div className="font-mono text-2xl font-bold tracking-tight text-[#0F172A] tabular-nums">
                {formattedValue}
              </div>

              <div className="space-y-0.5">
                <div className={`flex items-center gap-1 text-[11px] font-medium ${deltaColor}`}>
                  {kpi.deltaDirection === 'up' ? (
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                  ) : kpi.deltaDirection === 'down' ? (
                    <ArrowDownRight className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <ArrowRight className="h-3 w-3 shrink-0" />
                  )}
                  <span className="truncate">{kpi.deltaLabel}</span>
                </div>
                <p className="text-[11px] text-[#64748B] truncate">
                  {kpi.contextNote}
                </p>
              </div>
            </Card>
          );
        })}
      </div>
    </section>
  );
}
