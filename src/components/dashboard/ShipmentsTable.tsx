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
import { DataTable, DataTableColumn } from '../ui/data-table';
import { Select } from '../ui/select';
import { SemanticStatus, StatusBadge } from '../ui/status-badge';

interface ShipmentsTableProps {
  locale: Locale;
  currency: CurrencyCode;
  shipments: UpcomingShipmentRow[];
  fulfillmentFilter: FulfillmentMode | 'all';
  onChangeFulfillmentFilter: (mode: FulfillmentMode | 'all') => void;
  onResetFilters: () => void;
}

const SHIPMENT_SEMANTIC_STATUS: Record<OrderLifecycleStatus, SemanticStatus> = {
  delivered: 'verified',
  docs_customs: 'review',
  in_transit: 'unknown',
  sourcing_packing: 'unknown',
  confirmed: 'unknown',
  inquiry: 'unknown',
  quoted: 'unknown',
};

export function ShipmentsTable({
  locale,
  currency,
  shipments,
  fulfillmentFilter,
  onChangeFulfillmentFilter,
  onResetFilters,
}: ShipmentsTableProps) {
  const t = getTranslations(locale);

  const columns: DataTableColumn<UpcomingShipmentRow>[] = [
    {
      id: 'orderDoc',
      header: t.dashboard.table.orderDoc,
      render: (row) => (
        <div>
          <div className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
            {row.documentNumber}
          </div>
          <div className="font-mono type-caption text-[var(--text-muted)] tabular-nums">
            {row.orderNumber} · {row.traceabilityLotCode}
          </div>
        </div>
      ),
    },
    {
      id: 'buyerDest',
      header: t.dashboard.table.buyerDest,
      render: (row) => (
        <div>
          <div className="font-medium text-[var(--text-primary)]">
            {row.buyerName}
          </div>
          <div className="type-caption text-[var(--text-muted)]">
            {row.destinationPort}, {row.destinationCountry} · {row.incoterm}
          </div>
        </div>
      ),
    },
    {
      id: 'commodityQty',
      header: t.dashboard.table.commodityQty,
      render: (row) => (
        <div>
          <div className="font-medium text-[var(--text-primary)]">
            {row.productSummary}
          </div>
          <div className="font-mono type-caption text-[var(--text-muted)] tabular-nums">
            {formatNumber(row.quantityValue)} {row.uom}
          </div>
        </div>
      ),
    },
    {
      id: 'fulfillment',
      header: t.dashboard.table.fulfillment,
      render: (row) => (
        <div>
          <div className="font-medium text-[var(--text-primary)]">
            {t.dashboard.fulfillmentModes[row.fulfillmentMode]}
          </div>
          <div className="type-caption text-[var(--text-muted)]">
            {row.facilityOrSupplier}
          </div>
        </div>
      ),
    },
    {
      id: 'etdVessel',
      header: t.dashboard.table.etdVessel,
      render: (row) => (
        <div>
          <div className="font-mono type-caption text-[var(--text-primary)] tabular-nums">
            {row.etdDate}
          </div>
          <div className="type-caption text-[var(--text-muted)]">
            {row.carrierOrVessel}
          </div>
        </div>
      ),
    },
    {
      id: 'value',
      header: t.dashboard.table.value,
      align: 'end',
      cellClassName: 'font-mono font-semibold whitespace-nowrap',
      render: (row) => formatCurrencyValue(row.orderValueUsd, currency),
    },
    {
      id: 'status',
      header: t.dashboard.table.status,
      render: (row) => (
        <StatusBadge
          status={SHIPMENT_SEMANTIC_STATUS[row.status]}
          label={t.dashboard.statuses[row.status]}
        />
      ),
    },
  ];

  return (
    <Card className="overflow-hidden">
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
          className="h-9 text-xs"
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
        <DataTable
          data={shipments}
          columns={columns}
          getRowKey={(row) => row.id}
          emptyTitle={t.dashboard.table.emptySearch}
          emptyActionLabel={t.dashboard.table.resetFilter}
          onEmptyAction={onResetFilters}
        />
      </CardContent>
    </Card>
  );
}
