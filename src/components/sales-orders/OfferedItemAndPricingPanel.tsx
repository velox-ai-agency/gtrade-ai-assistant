import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  Lock,
  Package,
  Plus,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { getTranslations } from '../../i18n';
import { explainItemPricingRequest } from '../../services/companyOnboardingService';
import {
  BuyerInquiryRecord,
  CostComponentKey,
  IncotermPricingInputs,
  ItemSpecMismatch,
  SellableItemRecord,
} from '../../types/companyOnboarding';
import { Locale } from '../../types/domain';
import { DataClassificationMode } from '../../types/hermes';
import { Button } from '../ui/button';
import { Input } from '../ui/input';

interface OfferedItemAndPricingPanelProps {
  locale: Locale;
  inquiry: BuyerInquiryRecord;
  sellableItems: SellableItemRecord[];
  catalogLoading: boolean;
  dataScope: DataClassificationMode;
  saving: boolean;
  aiEnabled: boolean;
  onCreateSellableItem: (input: {
    product: string;
    variety: string;
    grade: string;
    size: string;
    packaging: string;
  }) => Promise<SellableItemRecord>;
  onLoadTestData: () => Promise<void>;
  onDeleteSellableItem: (itemId: string) => Promise<void>;
  onSelectOfferedItem: (itemId: string | null) => Promise<void>;
  onSavePricingInputs: (pricingInputs: IncotermPricingInputs) => Promise<void>;
}

function normalizeToken(val: string): string {
  return val
    .trim()
    .toLowerCase()
    .replace(/\bcartons\b/g, 'carton')
    .replace(/\bbags\b/g, 'bag')
    .replace(/\bpunnets\b/g, 'punnet')
    .replace(/\s+/g, ' ');
}

function detectClientMismatches(
  inquiry: BuyerInquiryRecord,
  item: SellableItemRecord | null
): ItemSpecMismatch[] {
  if (!item) return [];
  const pairs: Array<{
    field: ItemSpecMismatch['field'];
    inqVal: string;
    itemVal: string;
  }> = [
    { field: 'product', inqVal: inquiry.productName, itemVal: item.product },
    { field: 'variety', inqVal: inquiry.variety, itemVal: item.variety },
    { field: 'grade', inqVal: inquiry.grade, itemVal: item.grade },
    { field: 'size', inqVal: inquiry.size, itemVal: item.size },
    { field: 'packaging', inqVal: inquiry.packaging, itemVal: item.packaging },
  ];

  const out: ItemSpecMismatch[] = [];
  for (const p of pairs) {
    if (!p.inqVal.trim() || !p.itemVal.trim()) continue;
    const normInq = normalizeToken(p.inqVal);
    const normItem = normalizeToken(p.itemVal);
    if (normInq !== normItem && !normItem.includes(normInq) && !normInq.includes(normItem)) {
      out.push({
        field: p.field,
        inquiryValue: p.inqVal.trim(),
        itemValue: p.itemVal.trim(),
      });
    }
  }
  return out;
}

export function OfferedItemAndPricingPanel({
  locale,
  inquiry,
  sellableItems,
  catalogLoading,
  dataScope,
  saving,
  aiEnabled,
  onCreateSellableItem,
  onLoadTestData,
  onDeleteSellableItem,
  onSelectOfferedItem,
  onSavePricingInputs,
}: OfferedItemAndPricingPanelProps) {
  const t = getTranslations(locale);
  const copy = t.salesInquiries;
  const isApproved = inquiry.status === 'approved';

  // Inline item creation form (starts blank; never pre-filled without user intent)
  const [newProduct, setNewProduct] = useState('');
  const [newVariety, setNewVariety] = useState('');
  const [newGrade, setNewGrade] = useState('');
  const [newSize, setNewSize] = useState('');
  const [newPackaging, setNewPackaging] = useState('');
  const [itemFormError, setItemFormError] = useState<string | null>(null);
  const [creatingItem, setCreatingItem] = useState(false);
  const [loadingFixtures, setLoadingFixtures] = useState(false);

  // User-supplied Incoterm coverage & cost inputs
  const [draftPricing, setDraftPricing] = useState<IncotermPricingInputs>(
    inquiry.pricingInputs
  );
  const [pricingError, setPricingError] = useState<string | null>(null);
  const [pricingSavedNotice, setPricingSavedNotice] = useState(false);

  // AI Explanation state (subject to backend numeric verification guard)
  const [explaining, setExplaining] = useState(false);
  const [explainError, setExplainError] = useState<string | null>(null);
  const [explainResult, setExplainResult] = useState<{
    verified: boolean;
    explanationText: string;
    unverifiedNumbers: string[];
  } | null>(null);

  useEffect(() => {
    setDraftPricing(inquiry.pricingInputs);
    setPricingSavedNotice(false);
  }, [inquiry.id, inquiry.pricingInputs]);

  const groupedProducts = useMemo(() => {
    const groups = new Map<string, SellableItemRecord[]>();
    for (const item of sellableItems) {
      const key = item.product.trim() || 'Uncategorized';
      const list = groups.get(key) ?? [];
      list.push(item);
      groups.set(key, list);
    }
    return Array.from(groups.entries());
  }, [sellableItems]);

  const mismatches = useMemo(
    () => detectClientMismatches(inquiry, inquiry.offeredItem),
    [inquiry]
  );

  const componentLabels = useMemo<Array<{ key: CostComponentKey; label: string }>>(
    () => [
      { key: 'productCostPerUnit', label: copy.compProductCost },
      { key: 'packagingCostPerUnit', label: copy.compPackagingCost },
      { key: 'inlandTransportFixed', label: copy.compInlandTransport },
      { key: 'exportDocsFixed', label: copy.compExportDocs },
      { key: 'freightFixed', label: copy.compFreight },
      { key: 'insuranceFixed', label: copy.compInsurance },
    ],
    [
      copy.compProductCost,
      copy.compPackagingCost,
      copy.compInlandTransport,
      copy.compExportDocs,
      copy.compFreight,
      copy.compInsurance,
    ]
  );

  const missingInputs = useMemo(() => {
    const list: string[] = [];
    if (!inquiry.offeredItem) list.push(copy.chosenItemLabel);
    if (!inquiry.incoterm.trim()) list.push(copy.incotermLabel);
    if (inquiry.quantityValue === null || inquiry.quantityValue <= 0) {
      list.push(copy.quantityValueLabel);
    }
    if (!draftPricing.costCurrency.trim()) list.push(copy.costCurrencyLabel);
    if (!draftPricing.unitBasis.trim()) list.push(copy.unitBasisLabel);
    if (
      draftPricing.costCurrency.trim() &&
      draftPricing.quoteCurrency.trim() &&
      draftPricing.costCurrency.trim().toUpperCase() !==
        draftPricing.quoteCurrency.trim().toUpperCase() &&
      (draftPricing.exchangeRate === null || draftPricing.exchangeRate <= 0)
    ) {
      list.push(
        `${copy.exchangeRateLabel} (${draftPricing.costCurrency} -> ${draftPricing.quoteCurrency})`
      );
    }
    const term = inquiry.incoterm.trim().toUpperCase();
    for (const comp of componentLabels) {
      const mandatoryForTerm =
        ((term === 'CIF' || term === 'CIP') &&
          (comp.key === 'freightFixed' || comp.key === 'insuranceFixed')) ||
        ((term === 'CFR' || term === 'CPT') && comp.key === 'freightFixed');
      if (draftPricing.coveredComponents.includes(comp.key) || mandatoryForTerm) {
        const val = draftPricing[comp.key];
        if (val === null || val < 0) {
          list.push(comp.label);
        }
      }
    }
    return list;
  }, [
    componentLabels,
    copy,
    draftPricing,
    inquiry.incoterm,
    inquiry.offeredItem,
    inquiry.quantityValue,
  ]);

  const handleDefineAndSelect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isApproved) return;
    if (!newProduct.trim()) {
      setItemFormError(copy.productRequiredError);
      return;
    }
    setItemFormError(null);
    setCreatingItem(true);
    try {
      const created = await onCreateSellableItem({
        product: newProduct.trim(),
        variety: newVariety.trim(),
        grade: newGrade.trim(),
        size: newSize.trim(),
        packaging: newPackaging.trim(),
      });
      await onSelectOfferedItem(created.id);
      setNewProduct('');
      setNewVariety('');
      setNewGrade('');
      setNewSize('');
      setNewPackaging('');
    } catch (err) {
      setItemFormError(
        err instanceof Error ? err.message : copy.productRequiredError
      );
    } finally {
      setCreatingItem(false);
    }
  };

  const handleLoadFixtures = async () => {
    if (isApproved) return;
    setLoadingFixtures(true);
    setItemFormError(null);
    try {
      await onLoadTestData();
    } catch (err) {
      setItemFormError(
        err instanceof Error ? err.message : 'Unable to load test data items.'
      );
    } finally {
      setLoadingFixtures(false);
    }
  };

  const toggleCoverageComponent = (key: CostComponentKey) => {
    if (isApproved) return;
    setDraftPricing((prev) => {
      const exists = prev.coveredComponents.includes(key);
      return {
        ...prev,
        coveredComponents: exists
          ? prev.coveredComponents.filter((k) => k !== key)
          : [...prev.coveredComponents, key],
      };
    });
    setPricingSavedNotice(false);
  };

  const parseNumericField = (raw: string): number | null => {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : null;
  };

  const handleSavePricing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isApproved) return;
    setPricingError(null);
    setPricingSavedNotice(false);

    for (const comp of componentLabels) {
      const val = draftPricing[comp.key];
      if (val !== null && val < 0) {
        setPricingError(`${comp.label} cannot be negative.`);
        return;
      }
    }
    if (draftPricing.exchangeRate !== null && draftPricing.exchangeRate <= 0) {
      setPricingError(`${copy.exchangeRateLabel} must be greater than zero.`);
      return;
    }
    const mode = draftPricing.pricingMode === 'margin' ? 'margin' : 'markup';
    if (draftPricing.pricingPercent !== null) {
      if (draftPricing.pricingPercent < 0) {
        setPricingError(
          `${mode === 'margin' ? copy.pricingModeMargin : copy.pricingModeMarkup} (%) cannot be negative.`
        );
        return;
      }
      if (mode === 'margin' && draftPricing.pricingPercent >= 100) {
        setPricingError('Margin percentage must be strictly less than 100%.');
        return;
      }
    }

    try {
      await onSavePricingInputs(draftPricing);
      setPricingSavedNotice(true);
    } catch (err) {
      setPricingError(
        err instanceof Error ? err.message : 'Unable to save pricing inputs.'
      );
    }
  };

  const handleExplainPricing = async () => {
    setExplaining(true);
    setExplainError(null);
    try {
      const res = await explainItemPricingRequest(inquiry.id, dataScope);
      setExplainResult({
        verified: res.verified,
        explanationText: res.explanationText,
        unverifiedNumbers: res.unverifiedNumbers,
      });
    } catch (err) {
      setExplainError(
        err instanceof Error
          ? err.message
          : 'Unable to explain item and pricing inputs right now.'
      );
    } finally {
      setExplaining(false);
    }
  };

  return (
    <div
      data-testid={`offered-item-panel-${inquiry.inquiryCode}`}
      className="space-y-4 rounded-md border border-[#CBD5E1] bg-white p-4"
    >
      {/* Header + Explicit Load Test Data Button */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
        <div className="flex items-center gap-2">
          <Package className="h-4 w-4 text-[#0F2942]" />
          <h4 className="text-xs font-bold text-[#0F172A]">
            {copy.offeredItemSectionTitle}
          </h4>
        </div>

        {!isApproved && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={loadingFixtures || saving}
            onClick={handleLoadFixtures}
            data-testid={`load-test-items-btn-${inquiry.inquiryCode}`}
            className="h-7 px-2.5 text-[11px]"
          >
            <FlaskConical className="h-3 w-3 text-[#0D9488]" />
            <span>
              {loadingFixtures ? copy.loadingTestDataButton : copy.loadTestDataButton}
            </span>
          </Button>
        )}
      </div>

      {/* Currently Chosen Offered Item Summary */}
      <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-semibold text-[#64748B]">
              {copy.chosenItemLabel}
            </div>
            {inquiry.offeredItem ? (
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs font-bold text-[#0F172A]">
                <span>
                  {[
                    inquiry.offeredItem.product,
                    inquiry.offeredItem.variety,
                    inquiry.offeredItem.grade,
                    inquiry.offeredItem.size,
                    inquiry.offeredItem.packaging,
                  ]
                    .filter(Boolean)
                    .join(' / ')}
                </span>
                {inquiry.offeredItem.isTestData && (
                  <span className="rounded border border-[#FDE68A] bg-[#FFFBEB] px-1.5 py-0.5 text-[10px] font-bold text-[#92400E]">
                    {copy.testDataBadge}
                  </span>
                )}
              </div>
            ) : (
              <div className="mt-1 text-xs font-medium text-[#64748B]">
                {copy.noChosenItemLabel}
              </div>
            )}
          </div>

          {inquiry.offeredItem && !isApproved && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={saving}
              onClick={() => void onSelectOfferedItem(null)}
              className="h-7 px-2.5 text-[11px]"
            >
              {copy.clearItemButton}
            </Button>
          )}
        </div>
      </div>

      {/* US-2.2b Mismatch Alert (never auto-changes chosen item) */}
      {mismatches.length > 0 && (
        <div
          role="alert"
          data-testid={`item-mismatch-alert-${inquiry.inquiryCode}`}
          className="rounded-md border border-[#FCD34D] bg-[#FFFBEB] p-3 text-xs text-[#92400E]"
        >
          <div className="flex items-center gap-2 font-bold">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#D97706]" />
            <span>{copy.mismatchWarningTitle}</span>
          </div>
          <p className="mt-1 text-[11px]">{copy.mismatchWarningNote}</p>
          <ul className="mt-1.5 list-disc space-y-0.5 ps-5 text-[11px]">
            {mismatches.map((m) => (
              <li key={m.field}>
                <strong className="capitalize">{m.field}:</strong> "{m.inquiryValue}" vs "{m.itemValue}"
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Catalog Picker Grouped by Product */}
      <div className="space-y-2">
        <div className="text-[11px] font-semibold text-[#334155]">
          {copy.selectCatalogItemLabel}
        </div>

        {catalogLoading ? (
          <div className="text-xs text-[#64748B]">{t.common.loading}</div>
        ) : groupedProducts.length === 0 ? (
          <div
            data-testid="sellable-catalog-empty"
            className="rounded-md border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-3 text-xs text-[#64748B]"
          >
            {copy.offeredItemEmptyCatalog}
          </div>
        ) : (
          <div className="space-y-2.5">
            {groupedProducts.map(([productName, variants]) => (
              <div
                key={productName}
                data-testid={`product-group-${productName}`}
                className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-2.5"
              >
                <div className="mb-1.5 text-xs font-bold text-[#0F2942]">
                  {productName} ({variants.length})
                </div>
                <div className="space-y-1.5">
                  {variants.map((item) => {
                    const isSelected = inquiry.offeredItemId === item.id;
                    const specLabel = [
                      item.variety,
                      item.grade,
                      item.size,
                      item.packaging,
                    ]
                      .filter(Boolean)
                      .join(' · ');

                    return (
                      <div
                        key={item.id}
                        className={`flex flex-wrap items-center justify-between gap-2 rounded border px-2.5 py-1.5 text-xs ${
                          isSelected
                            ? 'border-[#0D9488] bg-[#F0FDFA]'
                            : 'border-[#E2E8F0] bg-white'
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-[#0F172A]">
                            {specLabel || item.product}
                          </span>
                          {item.isTestData && (
                            <span className="rounded border border-[#FDE68A] bg-[#FFFBEB] px-1.5 py-0.5 text-[10px] font-bold text-[#92400E]">
                              {copy.testDataBadge}
                            </span>
                          )}
                        </div>

                        {!isApproved && (
                          <div className="flex items-center gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              variant={isSelected ? 'secondary' : 'outline'}
                              disabled={saving || isSelected}
                              onClick={() => void onSelectOfferedItem(item.id)}
                              data-testid={`select-sellable-item-${item.id}`}
                              className="h-7 px-2.5 text-[11px]"
                            >
                              {isSelected ? (
                                <>
                                  <CheckCircle2 className="h-3 w-3" />
                                  <span>{copy.chosenItemLabel}</span>
                                </>
                              ) : (
                                <span>{copy.attachItemButton}</span>
                              )}
                            </Button>
                            <button
                              type="button"
                              onClick={() => void onDeleteSellableItem(item.id)}
                              aria-label={copy.deleteInquiry}
                              className="p-1 text-[#94A3B8] hover:text-[#B91C1C]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Define New Sellable Item Inline (locked once quotation version is approved) */}
      {!isApproved && (
        <form
          onSubmit={handleDefineAndSelect}
          data-testid={`define-inline-item-form-${inquiry.inquiryCode}`}
          className="space-y-2.5 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3"
        >
          <div className="text-[11px] font-bold text-[#0F172A]">
            {copy.defineInlineTitle}
          </div>
          {itemFormError && (
            <div
              role="alert"
              className="rounded border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-1.5 text-xs text-[#991B1B]"
            >
              {itemFormError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
            <Input
              value={newProduct}
              onChange={(e) => setNewProduct(e.target.value)}
              placeholder={`${copy.productLabel} * (${copy.productPlaceholder})`}
              data-testid="inline-item-product"
              className="h-8 text-xs"
            />
            <Input
              value={newVariety}
              onChange={(e) => setNewVariety(e.target.value)}
              placeholder={`${copy.varietyLabel} (${copy.varietyPlaceholder})`}
              data-testid="inline-item-variety"
              className="h-8 text-xs"
            />
            <Input
              value={newGrade}
              onChange={(e) => setNewGrade(e.target.value)}
              placeholder={`${copy.gradeLabel} (${copy.gradePlaceholder})`}
              data-testid="inline-item-grade"
              className="h-8 text-xs"
            />
            <Input
              value={newSize}
              onChange={(e) => setNewSize(e.target.value)}
              placeholder={`${copy.sizeLabel} (${copy.sizePlaceholder})`}
              data-testid="inline-item-size"
              className="h-8 text-xs"
            />
            <Input
              value={newPackaging}
              onChange={(e) => setNewPackaging(e.target.value)}
              placeholder={`${copy.packagingLabel} (${copy.packagingPlaceholder})`}
              data-testid="inline-item-packaging"
              className="h-8 text-xs"
            />
          </div>
          <div className="flex justify-end">
            <Button
              type="submit"
              size="sm"
              variant="default"
              disabled={creatingItem || saving}
              data-testid="inline-item-submit-btn"
              className="h-7 px-3 text-[11px]"
            >
              <Plus className="h-3 w-3" />
              <span>
                {creatingItem ? copy.savingItemButton : copy.defineInlineButton}
              </span>
            </Button>
          </div>
        </form>
      )}

      {/* US-2.2b: Incoterm Coverage, Missing Inputs Blocking & Verified Explanation */}
      <form
        onSubmit={handleSavePricing}
        data-testid={`pricing-readiness-form-${inquiry.inquiryCode}`}
        className="space-y-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Lock className="h-3.5 w-3.5 text-[#0F2942]" />
            <span className="text-xs font-bold text-[#0F172A]">
              {copy.pricingReadinessTitle}
            </span>
          </div>
          <span
            data-testid={`price-readiness-status-${inquiry.inquiryCode}`}
            className={
              missingInputs.length > 0
                ? 'rounded border border-[#FECACA] bg-[#FEF2F2] px-2 py-0.5 text-[10px] font-bold text-[#991B1B]'
                : 'rounded border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-bold text-[#065F46]'
            }
          >
            {missingInputs.length > 0 ? copy.priceBlockedBadge : copy.priceReadyBadge}
          </span>
        </div>

        <p className="text-[11px] text-[#475569]">{copy.aiCannotSupplyCostNote}</p>

        {missingInputs.length > 0 && (
          <div className="rounded border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-[11px] text-[#92400E]">
            <strong>Missing for {inquiry.incoterm || 'Quote'}:</strong>{' '}
            {missingInputs.join(', ')}
          </div>
        )}

        {pricingError && (
          <div
            role="alert"
            className="rounded border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-1.5 text-xs text-[#991B1B]"
          >
            {pricingError}
          </div>
        )}

        {pricingSavedNotice && (
          <div className="rounded border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-1.5 text-xs text-[#065F46]">
            {copy.savePricingInputsButton}: Saved.
          </div>
        )}

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#334155]">
              {copy.costCurrencyLabel}
            </label>
            <Input
              disabled={isApproved}
              value={draftPricing.costCurrency}
              onChange={(e) =>
                setDraftPricing((p) => ({ ...p, costCurrency: e.target.value.toUpperCase() }))
              }
              className="h-8 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#334155]">
              {copy.quoteCurrencyLabel}
            </label>
            <Input
              disabled={isApproved}
              value={draftPricing.quoteCurrency}
              onChange={(e) =>
                setDraftPricing((p) => ({ ...p, quoteCurrency: e.target.value.toUpperCase() }))
              }
              className="h-8 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#334155]">
              {copy.unitBasisLabel}
            </label>
            <Input
              disabled={isApproved}
              value={draftPricing.unitBasis}
              onChange={(e) =>
                setDraftPricing((p) => ({ ...p, unitBasis: e.target.value }))
              }
              className="h-8 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#334155]">
              {copy.exchangeRateLabel}
            </label>
            <Input
              type="number"
              step="any"
              disabled={isApproved}
              value={draftPricing.exchangeRate ?? ''}
              onChange={(e) =>
                setDraftPricing((p) => ({
                  ...p,
                  exchangeRate: parseNumericField(e.target.value),
                }))
              }
              placeholder="1.0"
              className="h-8 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#334155]">
              {copy.pricingModeLabel}
            </label>
            <select
              disabled={isApproved}
              value={draftPricing.pricingMode || 'markup'}
              onChange={(e) =>
                setDraftPricing((p) => ({
                  ...p,
                  pricingMode: e.target.value === 'margin' ? 'margin' : 'markup',
                }))
              }
              data-testid={`pricing-mode-select-${inquiry.inquiryCode}`}
              className="h-8 w-full rounded-md border border-[#CBD5E1] bg-white px-2 text-xs text-[#0F172A] disabled:bg-[#F1F5F9] disabled:text-[#64748B]"
            >
              <option value="markup">{copy.pricingModeMarkup}</option>
              <option value="margin">{copy.pricingModeMargin}</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#334155]">
              {copy.pricingPercentLabel}
            </label>
            <Input
              type="number"
              step="any"
              disabled={isApproved}
              value={draftPricing.pricingPercent ?? ''}
              onChange={(e) =>
                setDraftPricing((p) => ({
                  ...p,
                  pricingPercent: parseNumericField(e.target.value),
                }))
              }
              placeholder="20"
              data-testid={`pricing-percent-input-${inquiry.inquiryCode}`}
              className="h-8 text-xs font-mono"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold text-[#334155]">
            {copy.coveredComponentsLabel}
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {componentLabels.map((comp) => {
              const isCovered = draftPricing.coveredComponents.includes(comp.key);
              return (
                <div
                  key={comp.key}
                  className="rounded border border-[#E2E8F0] bg-white p-2 space-y-1.5"
                >
                  <label className="flex cursor-pointer items-center justify-between gap-2 text-[11px] font-medium text-[#0F172A]">
                    <span>{comp.label}</span>
                    <input
                      type="checkbox"
                      disabled={isApproved}
                      checked={isCovered}
                      onChange={() => toggleCoverageComponent(comp.key)}
                      className="h-3.5 w-3.5 accent-[#0D9488]"
                    />
                  </label>
                  <Input
                    type="number"
                    step="any"
                    disabled={isApproved || !isCovered}
                    value={draftPricing[comp.key] ?? ''}
                    onChange={(e) =>
                      setDraftPricing((p) => ({
                        ...p,
                        [comp.key]: parseNumericField(e.target.value),
                      }))
                    }
                    placeholder={isCovered ? '0.00' : '—'}
                    data-testid={`cost-input-${comp.key}`}
                    className="h-7 text-xs font-mono"
                  />
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!aiEnabled || explaining}
            onClick={() => void handleExplainPricing()}
            data-testid={`explain-pricing-btn-${inquiry.inquiryCode}`}
            className="h-7 px-2.5 text-[11px]"
          >
            <Sparkles className="h-3 w-3 text-[#0D9488]" />
            <span>
              {explaining ? copy.explainingPricingButton : copy.explainPricingButton}
            </span>
          </Button>

          {!isApproved && (
            <Button
              type="submit"
              size="sm"
              variant="secondary"
              disabled={saving}
              data-testid={`save-pricing-inputs-btn-${inquiry.inquiryCode}`}
              className="h-7 px-3 text-[11px]"
            >
              <span>{copy.savePricingInputsButton}</span>
            </Button>
          )}
        </div>

        {explainError && (
          <div
            role="alert"
            className="rounded border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-1.5 text-xs text-[#991B1B]"
          >
            {explainError}
          </div>
        )}

        {explainResult && (
          <div
            data-testid={`pricing-explanation-box-${inquiry.inquiryCode}`}
            className={
              explainResult.verified
                ? 'rounded border border-[#99F6E4] bg-[#F0FDFA] p-2.5 text-xs text-[#0F2942]'
                : 'rounded border border-[#FECACA] bg-[#FEF2F2] p-2.5 text-xs text-[#991B1B]'
            }
          >
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide">
              <ShieldAlert className="h-3.5 w-3.5" />
              <span>
                {explainResult.verified
                  ? copy.aiExplanationLabel
                  : copy.aiExplanationUnverifiedLabel}
              </span>
            </div>
            <p className="mt-1 whitespace-pre-wrap leading-relaxed">
              {explainResult.explanationText}
            </p>
          </div>
        )}
      </form>
    </div>
  );
}
