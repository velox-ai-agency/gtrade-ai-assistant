export type PackingLineStage =
  | 'scheduled'
  | 'sorting_grading'
  | 'washing_waxing'
  | 'carton_packing'
  | 'palletized_completed';

export interface ProductionBatchRecord {
  id: string;
  batchCode: string;
  facilityName: string;
  lineName: string;
  sourceLotCode: string;
  sourcePoCode: string;
  supplierName: string;
  productName: string;
  variety: string;
  grade: string;
  cartonSpec: string;
  rawInputKg: number;
  packedOutputKg: number;
  cullsWasteKg: number;
  yieldPercent: number;
  cartonCount: number;
  palletCount: number;
  stage: PackingLineStage;
  targetColdRoomId: string;
  transferredToInventory: boolean;
  supervisorName: string;
  notes: string;
  isDemoData: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ColdRoomStatus = 'nominal' | 'excursion_alert' | 'maintenance';

export interface ColdRoomUnit {
  id: string;
  roomCode: string;
  roomName: string;
  facilityName: string;
  targetTempC: number;
  currentTempC: number;
  relativeHumidityPct: number;
  capacityMt: number;
  status: ColdRoomStatus;
  lastReadingIso: string;
}

export type InventoryItemCategory = 'finished_produce' | 'packaging_material';
export type InventoryLotHealth = 'fresh' | 'aging_priority' | 'hold_excursion';

export interface ColdInventoryLot {
  id: string;
  inventoryCode: string;
  category: InventoryItemCategory;
  coldRoomId: string;
  coldRoomCode: string;
  sourceBatchCode: string | null;
  traceLotCode: string;
  productName: string;
  variety: string;
  packagingSpec: string;
  totalQuantityKg: number;
  reservedQuantityKg: number;
  availableQuantityKg: number;
  palletCount: number;
  shelfLifeDaysRemaining: number;
  reservedForOrderCode: string | null;
  healthStatus: InventoryLotHealth;
  isDemoData: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StockMovementRecord {
  id: string;
  timestampIso: string;
  inventoryCode: string;
  movementType:
    | 'intake_from_packing'
    | 'reserved_for_order'
    | 'dispatched_shipment'
    | 'temp_excursion_alert'
    | 'adjustment';
  quantityDeltaKg: number;
  referenceCode: string;
  actor: string;
  summary: string;
}

export type DocumentPacketStatus =
  | 'drafting'
  | 'pending_verification'
  | 'approved_final';

export type PhytoDocStatus = 'not_started' | 'capq_submitted' | 'issued';

export interface ExportDocumentPacket {
  id: string;
  packetCode: string;
  linkedOrderCode: string;
  linkedShipmentCode: string | null;
  buyerName: string;
  buyerCountry: string;
  destinationPort: string;
  incoterm: string;
  paymentTerm: string;
  commercialInvoiceNumber: string;
  packingListNumber: string;
  invoiceTotalUsd: number;
  commercialInvoiceReady: boolean;
  packingListReady: boolean;
  phytoStatus: PhytoDocStatus;
  originEur1Status: 'not_required' | 'pending' | 'stamped';
  lcClauseCheckNote: string;
  status: DocumentPacketStatus;
  approvedBy: string | null;
  approvedAt: string | null;
  isDemoData: boolean;
  createdAt: string;
  updatedAt: string;
}

export type FreightMode = 'sea_reefer_40hc' | 'air_cargo';

export type ShipmentMilestoneStatus =
  | 'booked'
  | 'gate_in'
  | 'loaded_on_vessel'
  | 'in_transit'
  | 'arrived_destination';

export interface ShipmentBookingRecord {
  id: string;
  shipmentCode: string;
  bookingRef: string;
  freightMode: FreightMode;
  carrierName: string;
  vesselOrFlight: string;
  containerOrAwbNumber: string;
  originPort: string;
  destinationPort: string;
  destinationCountry: string;
  buyerName: string;
  linkedOrderCode: string;
  linkedPacketId: string | null;
  linkedPacketCode: string | null;
  allocatedInventoryIds: string[];
  totalNetWeightKg: number;
  reeferTempSetpointC: number;
  ventilationCbmPerHr: number;
  etdDate: string;
  etaDate: string;
  milestoneStatus: ShipmentMilestoneStatus;
  notes: string;
  isDemoData: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Phase05AiAdvisory {
  moduleId:
    | 'packing_house_production'
    | 'inventory_warehousing'
    | 'export_documentation'
    | 'shipping_logistics';
  generatedAt: string;
  providerLabel: string;
  summary: string;
  risks: string[];
  recommendations: string[];
}

export interface AvailableReleasedQcLot {
  id: string;
  lotCode: string;
  poCode: string;
  supplierName: string;
  productName: string;
  variety: string;
  netWeightKg: number;
}

export interface Phase05Snapshot {
  batches: ProductionBatchRecord[];
  coldRooms: ColdRoomUnit[];
  inventoryLots: ColdInventoryLot[];
  movements: StockMovementRecord[];
  documentPackets: ExportDocumentPacket[];
  shipments: ShipmentBookingRecord[];
  availableReleasedQcLots: AvailableReleasedQcLot[];
  summary: {
    activeBatchesCount: number;
    completedBatchesCount: number;
    averagePackingYieldPct: number;
    totalColdStockKg: number;
    reservedStockKg: number;
    excursionRoomsCount: number;
    agingLotsCount: number;
    approvedDocPacketsCount: number;
    pendingDocPacketsCount: number;
    activeShipmentsCount: number;
    inTransitShipmentsCount: number;
  };
}
