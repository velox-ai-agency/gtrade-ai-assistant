import { useState } from 'react';
import { ArrowDownRight, ArrowRight, ArrowUpRight, ChevronDown, ChevronUp } from 'lucide-react';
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
  const [showAll, setShowAll] = useState(false);

  const visibleKpis = showAll ? kpis : kpis.slice(0, 4);

  return (
    <section aria-label="Executive KPIs" className="space-y-3">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {visibleKpis.map((kpi) => {
          const label =
            t.dashboard.kpis[kpi.labelKey as keyof typeof t.dashboard.kpis] ??
            kpi.labelKey;

          const formattedValue =
            kpi.valueType === 'currency'
              ? formatCurrencyValue(kpi.numericValueUsd ?? 0, currency, true)
              : formatNumber(kpi.countValue ?? 0);

          const deltaColor =
            kpi.deltaDirection === 'up'
              ? 'text-[var(--status-verified-fg)]'
              : kpi.deltaDirection === 'down'
                ? 'text-[var(--status-review-fg)]'
                : 'text-[var(--text-muted)]';

          return (
            <Card key={kpi.id} title={kpi.contextNote} className="p-4 flex flex-col justify-between gap-2">
              <span className="type-caption font-medium text-[var(--text-muted)] truncate">
                {label}
              </span>

              <div className="font-mono text-[22px] leading-7 font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
                {formattedValue}
              </div>

              <div className={`flex items-center gap-1 type-caption font-medium ${deltaColor}`}>
                {kpi.deltaDirection === 'up' ? (
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                ) : kpi.deltaDirection === 'down' ? (
                  <ArrowDownRight className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                )}
                <span className="truncate">{kpi.deltaLabel}</span>
              </div>
            </Card>
          );
        })}
      </div>

      {kpis.length > 4 && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            className="inline-flex items-center gap-1 type-caption font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] whitespace-nowrap"
          >
            <span>
              {showAll
                ? locale === 'ar'
                  ? 'عرض أهم ٤ مؤشرات'
                  : 'Show top 4 metrics'
                : locale === 'ar'
                  ? `عرض كل المؤشرات (${kpis.length})`
                  : `Show all ${kpis.length} metrics`}
            </span>
            {showAll ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>
      )}
    </section>
  );
}
