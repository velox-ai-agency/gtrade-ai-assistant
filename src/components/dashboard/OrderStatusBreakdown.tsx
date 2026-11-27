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
import { formatCurrencyValue } from '../../lib/utils';
import {
  CurrencyCode,
  Locale,
  OrderStatusMetric,
} from '../../types/domain';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../ui/card';

interface OrderStatusBreakdownProps {
  locale: Locale;
  currency: CurrencyCode;
  data: OrderStatusMetric[];
}

export function OrderStatusBreakdown({
  locale,
  currency,
  data,
}: OrderStatusBreakdownProps) {
  const t = getTranslations(locale);

  const chartData = data.map((item) => ({
    label: t.dashboard.statuses[item.status],
    count: item.count,
    valueUsd: item.valueUsd,
  }));

  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle>{t.dashboard.charts.ordersByStatusTitle}</CardTitle>
        <CardDescription>
          {t.dashboard.charts.ordersByStatusSubtitle}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="h-44 w-full" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              margin={{ top: 4, right: 8, left: -16, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 10, fill: '#64748B' }}
                axisLine={{ stroke: '#E2E8F0' }}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 10, fill: '#64748B' }}
                axisLine={false}
                tickLine={false}
                allowDecimals={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  borderColor: '#E2E8F0',
                  borderRadius: '6px',
                  fontSize: '12px',
                }}
              />
              <Bar
                dataKey="count"
                name={t.dashboard.charts.orderCount}
                fill="#0D9488"
                radius={[3, 3, 0, 0]}
                barSize={24}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="divide-y divide-[#E2E8F0] border-t border-[#E2E8F0] text-xs">
          {data.map((item) => (
            <div
              key={item.status}
              className="flex items-center justify-between py-2"
            >
              <span className="font-medium text-[#334155]">
                {t.dashboard.statuses[item.status]}
              </span>
              <div className="flex items-center gap-4 font-mono tabular-nums">
                <span className="text-[#0F172A] font-semibold">
                  {item.count}
                </span>
                <span className="w-24 text-end text-[#64748B]">
                  {formatCurrencyValue(item.valueUsd, currency, true)}
                </span>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
