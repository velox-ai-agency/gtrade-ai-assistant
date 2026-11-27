import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getTranslations } from '../../i18n';
import { convertFromUsd, formatCurrencyValue } from '../../lib/utils';
import {
  CurrencyCode,
  Locale,
  SalesPerformancePoint,
} from '../../types/domain';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../ui/card';

interface SalesPerformanceChartProps {
  locale: Locale;
  currency: CurrencyCode;
  data: SalesPerformancePoint[];
}

export function SalesPerformanceChart({
  locale,
  currency,
  data,
}: SalesPerformanceChartProps) {
  const t = getTranslations(locale);

  const chartData = data.map((point) => ({
    month: point.month,
    exportSales: Math.round(convertFromUsd(point.exportSalesUsd, currency)),
    procurementCost: Math.round(convertFromUsd(point.procurementCostUsd, currency)),
    grossProfit: Math.round(convertFromUsd(point.grossProfitUsd, currency)),
    rawUsd: point.exportSalesUsd,
  }));

  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle>{t.dashboard.charts.salesPerformanceTitle}</CardTitle>
        <CardDescription>
          {t.dashboard.charts.salesPerformanceSubtitle}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="h-72 w-full" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={chartData}
              margin={{ top: 8, right: 12, left: 4, bottom: 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis
                dataKey="month"
                tick={{ fontSize: 11, fill: '#64748B' }}
                axisLine={{ stroke: '#E2E8F0' }}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 11, fill: '#64748B' }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(val: number) =>
                  new Intl.NumberFormat('en-US', {
                    notation: 'compact',
                    maximumFractionDigits: 1,
                  }).format(val)
                }
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  borderColor: '#E2E8F0',
                  borderRadius: '6px',
                  fontSize: '12px',
                }}
                formatter={(value, name) => {
                  const num = Number(value ?? 0);
                  const usdApprox =
                    currency === 'USD'
                      ? num
                      : currency === 'EUR'
                        ? num / 0.92
                        : num / 49.5;
                  return [formatCurrencyValue(usdApprox, currency), String(name)];
                }}
              />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              <Bar
                dataKey="procurementCost"
                name={t.dashboard.charts.procurementSeries}
                fill="#CBD5E1"
                radius={[3, 3, 0, 0]}
                barSize={22}
              />
              <Line
                type="monotone"
                dataKey="exportSales"
                name={t.dashboard.charts.exportSalesSeries}
                stroke="#0F2942"
                strokeWidth={2.5}
                dot={{ r: 3, fill: '#0F2942' }}
              />
              <Line
                type="monotone"
                dataKey="grossProfit"
                name={t.dashboard.charts.grossProfitSeries}
                stroke="#0D9488"
                strokeWidth={2.5}
                dot={{ r: 3, fill: '#0D9488' }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}
