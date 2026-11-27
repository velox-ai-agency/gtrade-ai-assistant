import { CheckCircle2, Clock, FileText, Ship, Truck } from 'lucide-react';
import { getTranslations } from '../../i18n';
import { formatCurrencyValue, formatNumber } from '../../lib/utils';
import {
  CurrencyCode,
  FulfillmentMode,
  Locale,
  OrderLifecycleStatus,
  UpcomingShipmentRow,
} from '../../types/domain';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../ui/card';
import { Select } from '../ui/select';
import { EmptyState } from '../ui/states';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../ui/table';

interface ShipmentsTableProps {
  locale: Locale;
  currency: CurrencyCode;
  shipments: UpcomingShipmentRow[];
  fulfillmentFilter: FulfillmentMode | 'all';
  onChangeFulfillmentFilter: (mode: FulfillmentMode | 'all') => void;
  onResetFilters: () => void;
}

function StatusCell({
  status,
  label,
}: {
  status: OrderLifecycleStatus;
  label: string;
}) {
  if (status === 'in_transit') {
    return (
      <span className="inline-flex items-center gap-1.5 font-medium text-[#0D9488] whitespace-nowrap">
        <Ship className="h-3.5 w-3.5 shrink-0" />
        <span>{label}</span>
      </span>
    );
  }
  if (status === 'docs_customs') {
    return (
      <span className="inline-flex items-center gap-1.5 font-medium text-[#D97706] whitespace-nowrap">
        <FileText className="h-3.5 w-3.5 shrink-0" />
        <span>{label}</span>
      </span>
    );
  }
  if (status === 'sourcing_packing') {
    return (
      <span className="inline-flex items-center gap-1.5 font-medium text-[#0F2942] whitespace-nowrap">
        <Truck className="h-3.5 w-3.5 shrink-0" />
        <span>{label}</span>
      </span>
    );
  }
  if (status === 'delivered') {
    return (
      <span className="inline-flex items-center gap-1.5 font-medium text-[#059669] whitespace-nowrap">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
        <span>{label}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 font-medium text-[#475569] whitespace-nowrap">
      <Clock className="h-3.5 w-3.5 shrink-0" />
      <span>{label}</span>
    </span>
  );
}

export function ShipmentsTable({
  locale,
  currency,
  shipments,
  fulfillmentFilter,
  onChangeFulfillmentFilter,
  onResetFilters,
}: ShipmentsTableProps) {
  const t = getTranslations(locale);

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle>{t.dashboard.sections.shipmentsTitle}</CardTitle>
          <CardDescription>
            {t.dashboard.sections.shipmentsSubtitle}
          </CardDescription>
        </div>

        <Select
          aria-label={t.dashboard.table.fulfillment}
          value={fulfillmentFilter}
          onChange={(e) =>
            onChangeFulfillmentFilter(e.target.value as FulfillmentMode | 'all')
          }
          className="h-8 text-xs"
        >
          <option value="all">{t.dashboard.sections.filterAllFulfillment}</option>
          <option value="internal_packing">
            {t.dashboard.fulfillmentModes.internal_packing}
          </option>
          <option value="purchased_packed">
            {t.dashboard.fulfillmentModes.purchased_packed}
          </option>
          <option value="outsourced_packing">
            {t.dashboard.fulfillmentModes.outsourced_packing}
          </option>
          <option value="inventory_fulfillment">
            {t.dashboard.fulfillmentModes.inventory_fulfillment}
          </option>
        </Select>
      </CardHeader>

      <CardContent className="p-0">
        {shipments.length === 0 ? (
          <EmptyState
            title={t.dashboard.table.emptySearch}
            actionLabel={t.dashboard.table.resetFilter}
            onAction={onResetFilters}
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t.dashboard.table.orderDoc}</TableHead>
                <TableHead>{t.dashboard.table.buyerDest}</TableHead>
                <TableHead>{t.dashboard.table.commodityQty}</TableHead>
                <TableHead>{t.dashboard.table.fulfillment}</TableHead>
                <TableHead>{t.dashboard.table.etdVessel}</TableHead>
                <TableHead className="text-end">{t.dashboard.table.value}</TableHead>
                <TableHead>{t.dashboard.table.status}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shipments.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="whitespace-nowrap">
                    <div className="font-mono font-semibold text-[#0F172A]">
                      {row.documentNumber}
                    </div>
                    <div className="font-mono text-[11px] text-[#64748B]">
                      {row.orderNumber} · {row.traceabilityLotCode}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="font-medium text-[#0F172A]">
                      {row.buyerName}
                    </div>
                    <div className="text-[11px] text-[#64748B]">
                      {row.destinationPort}, {row.destinationCountry} · {row.incoterm}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="font-medium text-[#0F172A]">
                      {row.productSummary}
                    </div>
                    <div className="font-mono text-[11px] text-[#64748B] tabular-nums">
                      {formatNumber(row.quantityValue)} {row.uom}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="font-medium text-[#0F172A]">
                      {t.dashboard.fulfillmentModes[row.fulfillmentMode]}
                    </div>
                    <div className="text-[11px] text-[#64748B]">
                      {row.facilityOrSupplier}
                    </div>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <div className="font-mono text-xs text-[#0F172A] tabular-nums">
                      {row.etdDate}
                    </div>
                    <div className="text-[11px] text-[#64748B]">
                      {row.carrierOrVessel}
                    </div>
                  </TableCell>
                  <TableCell className="text-end font-mono font-semibold text-[#0F172A] tabular-nums whitespace-nowrap">
                    {formatCurrencyValue(row.orderValueUsd, currency)}
                  </TableCell>
                  <TableCell>
                    <StatusCell
                      status={row.status}
                      label={t.dashboard.statuses[row.status]}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
