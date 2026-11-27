import * as React from 'react';
import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  Lock,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { getTranslations } from '../../i18n';
import {
  BuyerInquiryCreatePayload,
  extractBuyerInquiryRequest,
} from '../../services/companyOnboardingService';
import { requestScreenHint } from '../../services/hermesStatusService';
import {
  BuyerInquiryRecord,
  CompanyOnboardingProfile,
  ExtractedInquiryFields,
} from '../../types/companyOnboarding';
import { Locale } from '../../types/domain';
import {
  DataClassificationMode,
  HermesStatusPayload,
  ScopedRecordRef,
} from '../../types/hermes';
import { ModuleId } from '../../types/navigation';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Input } from '../ui/input';

interface SalesInquiriesPageProps {
  locale: Locale;
  profiles: CompanyOnboardingProfile[];
  activeProfileId: string | null;
  inquiries: BuyerInquiryRecord[];
  loading: boolean;
  saving: boolean;
  hermesStatus?: HermesStatusPayload | null;
  dataScope?: DataClassificationMode;
  onScopeChange?: (scope: ScopedRecordRef) => void;
  onNavigateModule: (id: ModuleId) => void;
  onCreateInquiry: (input: BuyerInquiryCreatePayload) => Promise<void>;
  onDeleteInquiry: (inquiryId: string) => Promise<void>;
}

const EMPTY_DRAFT_FIELDS: ExtractedInquiryFields = {
  buyerName: '',
  buyerCompany: '',
  buyerCountry: '',
  product: '',
  variety: '',
  grade: '',
  size: '',
  packaging: '',
  quantityValue: null,
  quantityUnit: '',
  destination: '',
  incoterm: '',
  specialRequirements: '',
};

export function SalesInquiriesPage({
  locale,
  profiles,
  activeProfileId,
  inquiries,
  loading,
  saving,
  hermesStatus = null,
  dataScope = 'test_data',
  onScopeChange,
  onNavigateModule,
  onCreateInquiry,
  onDeleteInquiry,
}: SalesInquiriesPageProps) {
  const t = getTranslations(locale);
  const copy = t.salesInquiries;
  const assistantCopy = t.hermesAssistant;

  const hermesRunCapable = hermesStatus
    ? Boolean(
        hermesStatus.capabilities?.runSubmission &&
          hermesStatus.capabilities?.runEvents
      )
    : true;
  const realDataBlocked = Boolean(
    hermesStatus &&
      dataScope === 'real_data' &&
      !hermesStatus.controlsVerification?.verified
  );
  const aiExtractAllowed = !hermesStatus
    ? true
    : hermesStatus.status === 'reachable' && hermesRunCapable && !realDataBlocked;

  const aiUnavailableMessage = !hermesStatus || aiExtractAllowed
    ? null
    : hermesStatus.status === 'missing_config'
      ? `${assistantCopy.statusMissingConfig}${hermesStatus.adminMessage ? ` — ${hermesStatus.adminMessage}` : ''}`
      : hermesStatus.status === 'auth_error'
        ? assistantCopy.statusAuthError
        : hermesStatus.status === 'unreachable'
          ? assistantCopy.statusUnavailable
          : hermesStatus.status === 'degraded_missing_capability' || !hermesRunCapable
            ? assistantCopy.featureUnavailable
            : realDataBlocked
              ? assistantCopy.realDataBlockedAlert
              : assistantCopy.statusUnavailable;

  // Strictly read ONLY confirmed profiles (drafts are NEVER read by quotations/inquiries)
  const activeCandidate = profiles.find((p) => p.id === activeProfileId);
  const confirmedProfile =
    activeCandidate && activeCandidate.status === 'confirmed'
      ? activeCandidate
      : profiles.find((p) => p.status === 'confirmed') ?? null;

  const hasDraftOnly =
    !confirmedProfile && profiles.some((p) => p.status === 'draft');

  const emailTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const [blockedAlert, setBlockedAlert] = useState<string | null>(null);
  const [rawEmailText, setRawEmailText] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);

  const [reviewOpen, setReviewOpen] = useState(false);
  const [draftFields, setDraftFields] =
    useState<ExtractedInquiryFields>(EMPTY_DRAFT_FIELDS);
  const [quantityInputText, setQuantityInputText] = useState('');
  const [notesInput, setNotesInput] = useState('');
  const [extractionUsedAi, setExtractionUsedAi] = useState(false);
  const [extractionModel, setExtractionModel] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [expandedInquiryId, setExpandedInquiryId] = useState<string | null>(null);
  const [inquiryHintLoading, setInquiryHintLoading] = useState(false);
  const [inquiryHintsById, setInquiryHintsById] = useState<Record<string, string>>({});
  const [inquiryHintError, setInquiryHintError] = useState<string | null>(null);

  const openInquiryRecord =
    inquiries.find((i) => i.id === expandedInquiryId) ?? null;

  useEffect(() => {
    if (!onScopeChange) return;
    if (openInquiryRecord) {
      const qtyPart =
        openInquiryRecord.quantityValue !== null
          ? `${openInquiryRecord.quantityValue}${openInquiryRecord.quantityUnit ? ` ${openInquiryRecord.quantityUnit}` : ''}`
          : copy.missingBadge;
      const incotermPart = openInquiryRecord.incoterm || copy.missingBadge;
      const prodPart = openInquiryRecord.productName
        ? ` · ${openInquiryRecord.productName}`
        : '';
      onScopeChange({
        recordType: 'buyer_inquiry',
        recordId: openInquiryRecord.id,
        taskType: 'inquiry_assist',
        screenName: copy.pageTitle,
        label: `${openInquiryRecord.inquiryCode}${prodPart} · ${qtyPart} · ${incotermPart}`,
        exporterProfileId: confirmedProfile?.id ?? null,
      });
      return;
    }

    if (reviewOpen) {
      onScopeChange({
        recordType: 'buyer_inquiry',
        recordId: 'draft-new',
        taskType: 'inquiry_assist',
        screenName: copy.pageTitle,
        label: draftFields.product.trim()
          ? `New Inquiry Draft · ${draftFields.product.trim()}`
          : 'New Inquiry Draft',
        exporterProfileId: confirmedProfile?.id ?? null,
        openDraftSnapshot: {
          ...draftFields,
          rawEmailText,
        },
      });
      return;
    }

    onScopeChange({
      recordType: 'buyer_inquiry',
      recordId: 'new-inquiry',
      taskType: 'inquiry_assist',
      screenName: copy.pageTitle,
      label: confirmedProfile
        ? copy.pasteSectionTitle
        : copy.gateRequiredTitle,
      exporterProfileId: confirmedProfile?.id ?? null,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    openInquiryRecord?.id,
    openInquiryRecord?.inquiryCode,
    openInquiryRecord?.productName,
    openInquiryRecord?.quantityValue,
    openInquiryRecord?.quantityUnit,
    openInquiryRecord?.incoterm,
    reviewOpen,
    draftFields,
    rawEmailText,
    confirmedProfile?.id,
    locale,
  ]);

  const handleRequestInquiryReview = async (inq: BuyerInquiryRecord) => {
    if (!aiExtractAllowed || inquiryHintLoading) return;
    setInquiryHintLoading(true);
    setInquiryHintError(null);
    try {
      const res = await requestScreenHint({
        screenName: copy.pageTitle,
        dataScope,
        recordType: 'buyer_inquiry',
        recordId: inq.id,
        taskType: 'inquiry_assist',
        exporterProfileId: confirmedProfile?.id ?? null,
      });
      setInquiryHintsById((prev) => ({ ...prev, [inq.id]: res.hint }));
    } catch (err) {
      setInquiryHintError(
        err instanceof Error ? err.message : assistantCopy.statusUnavailable
      );
    } finally {
      setInquiryHintLoading(false);
    }
  };

  const handleStartInquiryClick = () => {
    if (!confirmedProfile) {
      setBlockedAlert(copy.blockedAlert);
      setReviewOpen(false);
      return;
    }
    setBlockedAlert(null);
    setExtractError(null);
    setFormError(null);
    emailTextareaRef.current?.focus();
  };

  const handleExtractEmail = async () => {
    if (!confirmedProfile) {
      setBlockedAlert(copy.blockedAlert);
      return;
    }
    if (!rawEmailText.trim()) {
      // Never call server / Gemini on empty input
      setExtractError(copy.emptyTextError);
      return;
    }

    if (!aiExtractAllowed) {
      setExtractError(aiUnavailableMessage ?? assistantCopy.statusUnavailable);
      return;
    }

    setExtracting(true);
    setExtractError(null);
    setFormError(null);

    try {
      const res = await extractBuyerInquiryRequest({
        rawText: rawEmailText,
        exporterProfileId: confirmedProfile.id,
        dataScope,
      });
      setDraftFields(res.extracted);
      setQuantityInputText(
        res.extracted.quantityValue !== null ? String(res.extracted.quantityValue) : ''
      );
      setExtractionUsedAi(true);
      setExtractionModel(res.modelUsed);
      setReviewOpen(true);
    } catch (err) {
      // Preserve rawEmailText on extraction failure
      setExtractError(
        err instanceof Error
          ? err.message
          : `${copy.extractFailedPrefix} Unknown error.`
      );
    } finally {
      setExtracting(false);
    }
  };

  const handleOpenManualEntry = () => {
    if (!confirmedProfile) {
      setBlockedAlert(copy.blockedAlert);
      return;
    }
    setExtractError(null);
    setFormError(null);
    setDraftFields(EMPTY_DRAFT_FIELDS);
    setQuantityInputText('');
    setNotesInput('');
    setExtractionUsedAi(false);
    setExtractionModel(null);
    setReviewOpen(true);
  };

  const handleDiscardDraft = () => {
    setReviewOpen(false);
    setDraftFields(EMPTY_DRAFT_FIELDS);
    setQuantityInputText('');
    setNotesInput('');
    setExtractionUsedAi(false);
    setExtractionModel(null);
    setFormError(null);
  };

  const updateField = <K extends keyof ExtractedInquiryFields>(
    key: K,
    value: ExtractedInquiryFields[K]
  ) => {
    setDraftFields((prev) => ({ ...prev, [key]: value }));
    if (formError) setFormError(null);
  };

  const handleQuantityChange = (val: string) => {
    setQuantityInputText(val);
    const cleaned = val.replace(/,/g, '').trim();
    if (!cleaned) {
      updateField('quantityValue', null);
      return;
    }
    const num = Number(cleaned);
    updateField('quantityValue', Number.isFinite(num) ? num : null);
  };

  const handleSaveInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmedProfile) {
      setBlockedAlert(copy.blockedAlert);
      return;
    }

    const trimmedBuyer = draftFields.buyerName.trim();
    const trimmedCompany = draftFields.buyerCompany.trim();
    const trimmedProduct = draftFields.product.trim();
    const trimmedQty = quantityInputText.replace(/,/g, '').trim();

    let parsedQty: number | null = null;
    if (trimmedQty !== '') {
      const n = Number(trimmedQty);
      if (!Number.isFinite(n) || n <= 0) {
        setFormError(copy.quantityValidationError);
        return;
      }
      parsedQty = n;
    }

    if (!trimmedBuyer && !trimmedCompany && !trimmedProduct) {
      setFormError(copy.validationError);
      return;
    }

    setFormError(null);
    try {
      await onCreateInquiry({
        exporterProfileId: confirmedProfile.id,
        rawEmailText: rawEmailText.trim(),
        buyerName: trimmedBuyer,
        buyerCompany: trimmedCompany,
        buyerCountry: draftFields.buyerCountry.trim(),
        destination: draftFields.destination.trim(),
        product: trimmedProduct,
        variety: draftFields.variety.trim(),
        grade: draftFields.grade.trim(),
        size: draftFields.size.trim(),
        packaging: draftFields.packaging.trim(),
        quantityValue: parsedQty,
        quantityUnit: draftFields.quantityUnit.trim(),
        incoterm: draftFields.incoterm.trim().toUpperCase(),
        specialRequirements: draftFields.specialRequirements.trim(),
        notes: notesInput.trim(),
        extractionUsedAi,
        extractionModel,
      });
      setRawEmailText('');
      setDraftFields(EMPTY_DRAFT_FIELDS);
      setQuantityInputText('');
      setNotesInput('');
      setExtractionUsedAi(false);
      setExtractionModel(null);
      setReviewOpen(false);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : copy.validationError
      );
    }
  };

  const confirmedProducts =
    confirmedProfile?.mainProducts.status === 'answered'
      ? confirmedProfile.mainProducts.items
      : [];

  const renderFieldLabel = (
    label: string,
    fieldKey: string,
    isMissing: boolean
  ) => (
    <div className="flex items-center justify-between gap-2">
      <label className="block text-xs font-semibold text-[#0F172A]">{label}</label>
      {isMissing && (
        <span
          data-testid={`missing-flag-${fieldKey}`}
          data-missing="true"
          className="text-[11px] font-semibold text-[#B45309]"
        >
          {copy.missingBadge}
        </span>
      )}
    </div>
  );

  const formatInquiryQuantity = (inq: BuyerInquiryRecord) => {
    if (inq.quantityValue === null) return '—';
    return `${inq.quantityValue}${inq.quantityUnit ? ` ${inq.quantityUnit}` : ''}`;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-[#E2E8F0] pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="font-display text-xl font-bold tracking-tight text-[#0F172A] sm:text-2xl">
            {copy.pageTitle}
          </h1>
          <p className="mt-1 text-xs text-[#64748B]">{copy.pageSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="secondary"
            size="sm"
            onClick={handleStartInquiryClick}
            data-testid="start-buyer-inquiry-btn"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{copy.startInquiryButton}</span>
          </Button>
        </div>
      </div>

      {/* Explicit Gate Notice when company profile is missing or still a draft */}
      {!confirmedProfile && (
        <Card data-testid="inquiry-profile-gate">
          <CardContent className="p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]">
                <Lock className="h-4 w-4" />
              </div>
              <div className="space-y-1.5">
                <h2 className="font-display text-sm font-bold text-[#0F172A]">
                  {copy.gateRequiredTitle}
                </h2>
                <p className="text-xs leading-relaxed text-[#475569]">
                  {hasDraftOnly ? copy.gateDraftMessage : copy.gateMissingMessage}
                </p>
              </div>
            </div>

            {blockedAlert && (
              <div
                role="alert"
                data-testid="inquiry-blocked-alert"
                className="flex items-center gap-2 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#991B1B]"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{blockedAlert}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                variant="default"
                size="sm"
                onClick={() => onNavigateModule('company_settings')}
                data-testid="gate-go-company-profile-btn"
              >
                <Building2 className="h-3.5 w-3.5" />
                <span>
                  {hasDraftOnly ? copy.goToProfileSummary : copy.goToStartProfile}
                </span>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Confirmed Exporter Identity Summary (strictly read from confirmed profile) */}
      {confirmedProfile && (
        <Card data-testid="confirmed-exporter-context">
          <CardHeader className="border-b border-[#E2E8F0]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#0D9488]" />
                <CardTitle>{copy.confirmedExporterLabel}</CardTitle>
              </div>
              {confirmedProfile.confirmedAt && (
                <span className="font-mono text-[11px] tabular-nums text-[#64748B]">
                  {copy.confirmedAtLabel}:{' '}
                  {new Date(confirmedProfile.confirmedAt).toLocaleString(
                    locale === 'ar' ? 'ar-EG' : 'en-US'
                  )}
                </span>
              )}
            </div>
          </CardHeader>
          <CardContent className="p-4 sm:p-5">
            <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-4">
              <div>
                <div className="text-[#64748B]">
                  {t.companyOnboarding.fields.companyName}
                </div>
                <div className="mt-0.5 font-semibold text-[#0F172A]">
                  {confirmedProfile.companyName.status === 'answered'
                    ? confirmedProfile.companyName.value
                    : t.companyOnboarding.unknownLabel}
                </div>
              </div>
              <div>
                <div className="text-[#64748B]">
                  {t.companyOnboarding.fields.country}
                </div>
                <div className="mt-0.5 font-semibold text-[#0F172A]">
                  {confirmedProfile.country.status === 'answered'
                    ? confirmedProfile.country.value
                    : t.companyOnboarding.unknownLabel}
                </div>
              </div>
              <div>
                <div className="text-[#64748B]">
                  {t.companyOnboarding.fields.businessActivity}
                </div>
                <div className="mt-0.5 font-semibold text-[#0F172A]">
                  {confirmedProfile.businessActivity.status === 'answered'
                    ? confirmedProfile.businessActivity.value
                    : t.companyOnboarding.unknownLabel}
                </div>
              </div>
              <div>
                <div className="text-[#64748B]">
                  {t.companyOnboarding.fields.mainProducts}
                </div>
                <div className="mt-0.5 font-semibold text-[#0F172A]">
                  {confirmedProducts.length > 0
                    ? confirmedProducts.map((p) => p.name).join(', ')
                    : t.companyOnboarding.unknownLabel}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* US-2.1 Step 1: Paste Buyer Email & Server-Side Gemini Extract */}
      {confirmedProfile && (
        <Card data-testid="paste-inquiry-card">
          <CardHeader className="border-b border-[#E2E8F0]">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#0D9488]" />
              <CardTitle>{copy.pasteSectionTitle}</CardTitle>
            </div>
            <CardDescription>{copy.pasteSectionSubtitle}</CardDescription>
          </CardHeader>
          <CardContent className="p-5 space-y-4">
            {aiUnavailableMessage && (
              <div
                role="status"
                data-testid="screen-ai-status-banner"
                data-ai-allowed="false"
                className="flex items-start gap-2 rounded-md border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2.5 text-xs text-[#92400E]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <div className="space-y-0.5">
                  <div className="font-semibold">{aiUnavailableMessage}</div>
                  <div className="text-[11px] text-[#78350F]">
                    {assistantCopy.manualFallbackNote}
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="inquiry-raw-email"
                className="block text-xs font-semibold text-[#0F172A]"
              >
                {copy.rawEmailLabel}
              </label>
              <textarea
                ref={emailTextareaRef}
                id="inquiry-raw-email"
                rows={4}
                value={rawEmailText}
                onChange={(e) => {
                  setRawEmailText(e.target.value);
                  if (extractError) setExtractError(null);
                }}
                placeholder={copy.rawEmailPlaceholder}
                data-testid="inquiry-raw-email-input"
                className="w-full rounded-md border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0D9488] focus:outline-none focus:ring-1 focus:ring-[#0D9488]"
              />
            </div>

            {extractError && (
              <div
                role="alert"
                data-testid="extract-error-alert"
                className="flex items-start gap-2 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-2.5 text-xs text-[#991B1B]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{extractError}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={!aiExtractAllowed || extracting || saving}
                  onClick={() => void handleExtractEmail()}
                  data-testid="extract-inquiry-btn"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{extracting ? copy.extractingLabel : copy.extractButton}</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={extracting || saving}
                  onClick={handleOpenManualEntry}
                  data-testid="manual-inquiry-btn"
                >
                  <span>{copy.manualEntryButton}</span>
                </Button>
              </div>

              {rawEmailText.length > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={extracting}
                  onClick={() => {
                    setRawEmailText('');
                    setExtractError(null);
                  }}
                  data-testid="clear-email-btn"
                >
                  <span>{copy.clearTextButton}</span>
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* US-2.1 Step 2: Extracted Fields Review & Correction (Before Saving) */}
      {confirmedProfile && reviewOpen && (
        <Card data-testid="extracted-review-panel">
          <CardHeader className="border-b border-[#E2E8F0]">
            <CardTitle>{copy.reviewSectionTitle}</CardTitle>
            <CardDescription data-testid="unsaved-draft-notice">
              {copy.unsavedNotice}
            </CardDescription>
          </CardHeader>
          <CardContent className="p-5">
            <form onSubmit={(e) => void handleSaveInquiry(e)} className="space-y-5">
              {formError && (
                <div
                  role="alert"
                  data-testid="save-inquiry-error"
                  className="flex items-center gap-2 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {/* Buyer Name */}
                <div className="space-y-1.5">
                  {renderFieldLabel(
                    copy.buyerNameLabel,
                    'buyerName',
                    !draftFields.buyerName.trim()
                  )}
                  <Input
                    value={draftFields.buyerName}
                    onChange={(e) => updateField('buyerName', e.target.value)}
                    placeholder={copy.buyerNamePlaceholder}
                    data-testid="field-input-buyerName"
                  />
                </div>

                {/* Buyer Company */}
                <div className="space-y-1.5">
                  {renderFieldLabel(
                    copy.buyerCompanyLabel,
                    'buyerCompany',
                    !draftFields.buyerCompany.trim()
                  )}
                  <Input
                    value={draftFields.buyerCompany}
                    onChange={(e) => updateField('buyerCompany', e.target.value)}
                    placeholder={copy.buyerCompanyPlaceholder}
                    data-testid="field-input-buyerCompany"
                  />
                </div>

                {/* Buyer Country */}
                <div className="space-y-1.5">
                  {renderFieldLabel(
                    copy.buyerCountryLabel,
                    'buyerCountry',
                    !draftFields.buyerCountry.trim()
                  )}
                  <Input
                    value={draftFields.buyerCountry}
                    onChange={(e) => updateField('buyerCountry', e.target.value)}
                    placeholder={copy.buyerCountryPlaceholder}
                    data-testid="field-input-buyerCountry"
                  />
                </div>

                {/* Product */}
                <div className="space-y-1.5">
                  {renderFieldLabel(
                    copy.productLabel,
                    'product',
                    !draftFields.product.trim()
                  )}
                  <Input
                    list="confirmed-exporter-products"
                    value={draftFields.product}
                    onChange={(e) => updateField('product', e.target.value)}
                    placeholder={copy.productPlaceholder}
                    data-testid="field-input-product"
                  />
                  {confirmedProducts.length > 0 && (
                    <datalist id="confirmed-exporter-products">
                      {confirmedProducts.map((p) => (
                        <option key={p.id} value={p.name} />
                      ))}
                    </datalist>
                  )}
                </div>

                {/* Variety */}
                <div className="space-y-1.5">
                  {renderFieldLabel(
                    copy.varietyLabel,
                    'variety',
                    !draftFields.variety.trim()
                  )}
                  <Input
                    value={draftFields.variety}
                    onChange={(e) => updateField('variety', e.target.value)}
                    placeholder={copy.varietyPlaceholder}
                    data-testid="field-input-variety"
                  />
                </div>

                {/* Grade */}
                <div className="space-y-1.5">
                  {renderFieldLabel(
                    copy.gradeLabel,
                    'grade',
                    !draftFields.grade.trim()
                  )}
                  <Input
                    value={draftFields.grade}
                    onChange={(e) => updateField('grade', e.target.value)}
                    placeholder={copy.gradePlaceholder}
                    data-testid="field-input-grade"
                  />
                </div>

                {/* Size */}
                <div className="space-y-1.5">
                  {renderFieldLabel(
                    copy.sizeLabel,
                    'size',
                    !draftFields.size.trim()
                  )}
                  <Input
                    value={draftFields.size}
                    onChange={(e) => updateField('size', e.target.value)}
                    placeholder={copy.sizePlaceholder}
                    data-testid="field-input-size"
                  />
                </div>

                {/* Packaging */}
                <div className="space-y-1.5">
                  {renderFieldLabel(
                    copy.packagingLabel,
                    'packaging',
                    !draftFields.packaging.trim()
                  )}
                  <Input
                    value={draftFields.packaging}
                    onChange={(e) => updateField('packaging', e.target.value)}
                    placeholder={copy.packagingPlaceholder}
                    data-testid="field-input-packaging"
                  />
                </div>

                {/* Quantity Value + Unit */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-xs font-semibold text-[#0F172A]">
                      {copy.quantityValueLabel}
                    </label>
                    {draftFields.quantityValue !== null ? (
                      <span
                        data-testid="quantity-combined-display"
                        className="font-mono text-[11px] font-semibold tabular-nums text-[#0F2942]"
                      >
                        {draftFields.quantityValue}
                        {draftFields.quantityUnit.trim()
                          ? ` ${draftFields.quantityUnit.trim()}`
                          : ''}
                      </span>
                    ) : (
                      <span
                        data-testid="missing-flag-quantity"
                        data-missing="true"
                        className="text-[11px] font-semibold text-[#B45309]"
                      >
                        {copy.missingBadge}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      type="number"
                      min="1"
                      step="any"
                      value={quantityInputText}
                      onChange={(e) => handleQuantityChange(e.target.value)}
                      placeholder={copy.quantityValuePlaceholder}
                      data-testid="field-input-quantityValue"
                    />
                    <Input
                      value={draftFields.quantityUnit}
                      onChange={(e) => updateField('quantityUnit', e.target.value)}
                      placeholder={copy.quantityUnitPlaceholder}
                      data-testid="field-input-quantityUnit"
                    />
                  </div>
                </div>

                {/* Destination Country / Port */}
                <div className="space-y-1.5">
                  {renderFieldLabel(
                    copy.destinationLabel,
                    'destination',
                    !draftFields.destination.trim()
                  )}
                  <Input
                    value={draftFields.destination}
                    onChange={(e) => updateField('destination', e.target.value)}
                    placeholder={copy.destinationPlaceholder}
                    data-testid="field-input-destination"
                  />
                </div>

                {/* Incoterm (strictly empty when missing — never guessed) */}
                <div className="space-y-1.5">
                  {renderFieldLabel(
                    copy.incotermLabel,
                    'incoterm',
                    !draftFields.incoterm.trim()
                  )}
                  <Input
                    list="standard-incoterms"
                    value={draftFields.incoterm}
                    onChange={(e) => updateField('incoterm', e.target.value)}
                    placeholder={copy.incotermPlaceholder}
                    data-testid="field-input-incoterm"
                  />
                  <datalist id="standard-incoterms">
                    <option value="CIF" />
                    <option value="FOB" />
                    <option value="CFR" />
                    <option value="DDP" />
                    <option value="EXW" />
                    <option value="FCA" />
                  </datalist>
                </div>

                {/* Special Requirements */}
                <div className="space-y-1.5 sm:col-span-2 lg:col-span-1">
                  {renderFieldLabel(
                    copy.specialRequirementsLabel,
                    'specialRequirements',
                    !draftFields.specialRequirements.trim()
                  )}
                  <Input
                    value={draftFields.specialRequirements}
                    onChange={(e) =>
                      updateField('specialRequirements', e.target.value)
                    }
                    placeholder={copy.specialRequirementsPlaceholder}
                    data-testid="field-input-specialRequirements"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#0F172A]">
                  {copy.notesLabel}
                </label>
                <Input
                  value={notesInput}
                  onChange={(e) => setNotesInput(e.target.value)}
                  placeholder={copy.notesPlaceholder}
                  data-testid="field-input-notes"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5 border-t border-[#E2E8F0] pt-4">
                <Button
                  type="submit"
                  variant="secondary"
                  size="sm"
                  disabled={saving}
                  data-testid="save-inquiry-btn"
                >
                  <span>{copy.saveInquiryButton}</span>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={saving}
                  onClick={handleDiscardDraft}
                  data-testid="discard-extracted-btn"
                >
                  <span>{copy.discardDraftButton}</span>
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Recorded Inquiries Table */}
      <Card data-testid="saved-inquiries-card">
        <CardHeader className="border-b border-[#E2E8F0]">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-[#0F2942]" />
            <CardTitle>{copy.listTitle}</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-6 text-xs text-[#64748B]">{t.common.loading}</div>
          ) : inquiries.length === 0 ? (
            <div className="p-6 text-xs text-[#64748B]" data-testid="inquiries-empty-state">
              {copy.emptyInquiries}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-start text-xs">
                <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
                  <tr>
                    <th className="px-4 py-2.5 text-start font-semibold">{copy.tableCode}</th>
                    <th className="px-4 py-2.5 text-start font-semibold">{copy.tableBuyer}</th>
                    <th className="px-4 py-2.5 text-start font-semibold">{copy.tableProduct}</th>
                    <th className="px-4 py-2.5 text-end font-semibold">{copy.tableQuantity}</th>
                    <th className="px-4 py-2.5 text-start font-semibold">{copy.tableDestination}</th>
                    <th className="px-4 py-2.5 text-start font-semibold">{copy.tableIncoterm}</th>
                    <th className="px-4 py-2.5 text-start font-semibold">{copy.tableStatus}</th>
                    <th className="px-4 py-2.5 text-end font-semibold" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {inquiries.map((inq) => {
                    const isExpanded = expandedInquiryId === inq.id;
                    const specParts = [inq.variety, inq.grade, inq.size, inq.packaging].filter(
                      Boolean
                    );
                    return (
                      <React.Fragment key={inq.id}>
                        <tr
                          className="hover:bg-[#F8FAFC]"
                          data-testid={`inquiry-row-${inq.inquiryCode}`}
                        >
                          <td className="px-4 py-2.5 font-mono font-semibold text-[#0F2942] whitespace-nowrap">
                            {inq.inquiryCode}
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="font-semibold text-[#0F172A]">
                              {inq.buyerName || inq.buyerCompany || '—'}
                            </div>
                            {(inq.buyerCompany || inq.buyerCountry) && (
                              <div className="text-[11px] text-[#64748B]">
                                {[
                                  inq.buyerName && inq.buyerCompany ? inq.buyerCompany : '',
                                  inq.buyerCountry,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="font-semibold text-[#0F172A]">
                              {inq.productName || '—'}
                            </div>
                            {specParts.length > 0 && (
                              <div className="text-[11px] text-[#475569]">
                                {specParts.join(' · ')}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-end font-mono tabular-nums text-[#0F172A] whitespace-nowrap">
                            {formatInquiryQuantity(inq)}
                          </td>
                          <td className="px-4 py-2.5 text-[#475569]">
                            {inq.destinationCountry || '—'}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-[#475569]">
                            {inq.incoterm || '—'}
                          </td>
                          <td className="px-4 py-2.5 font-semibold text-[#0D9488] whitespace-nowrap">
                            {copy.statusInquiry}
                          </td>
                          <td className="px-4 py-2.5 text-end whitespace-nowrap">
                            <div className="inline-flex items-center gap-3">
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedInquiryId(isExpanded ? null : inq.id)
                                }
                                data-testid={`toggle-inquiry-details-${inq.inquiryCode}`}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F2942] hover:text-[#0D9488]"
                              >
                                <span>
                                  {isExpanded ? copy.hideDetails : copy.viewDetails}
                                </span>
                                {isExpanded ? (
                                  <ChevronUp className="h-3.5 w-3.5" />
                                ) : (
                                  <ChevronDown className="h-3.5 w-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => void onDeleteInquiry(inq.id)}
                                aria-label={copy.deleteInquiry}
                                className="inline-flex items-center gap-1 text-[#64748B] hover:text-[#B91C1C]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr
                            className="bg-[#F8FAFC]"
                            data-testid={`inquiry-detail-${inq.inquiryCode}`}
                          >
                            <td colSpan={8} className="px-4 py-4">
                              <div className="space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="text-xs font-semibold text-[#0F172A]">
                                    {copy.detailsTitle} · {inq.exporterCompanyName}
                                  </div>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={!aiExtractAllowed || inquiryHintLoading}
                                    onClick={() => void handleRequestInquiryReview(inq)}
                                    data-testid="inquiry-screen-hint-btn"
                                    className="h-7 px-2.5 text-[11px]"
                                  >
                                    <Sparkles className="h-3 w-3 text-[#0D9488]" />
                                    <span>
                                      {inquiryHintLoading
                                        ? assistantCopy.screenHintLoading
                                        : assistantCopy.inquiryReviewButton}
                                    </span>
                                  </Button>
                                </div>

                                {inquiryHintsById[inq.id] && (
                                  <div
                                    data-testid="inquiry-screen-hint-card"
                                    className="rounded-md border border-[#99F6E4] bg-[#F0FDFA] px-3 py-2.5 text-xs text-[#0F2942] space-y-1"
                                  >
                                    <div className="text-[10px] font-semibold uppercase tracking-wide text-[#0D9488]">
                                      {assistantCopy.inquiryReviewTitle} · {assistantCopy.aiSuggestionLabel}
                                    </div>
                                    <p className="whitespace-pre-wrap leading-relaxed">
                                      {inquiryHintsById[inq.id]}
                                    </p>
                                  </div>
                                )}

                                {inquiryHintError && (
                                  <div
                                    role="alert"
                                    className="flex items-center gap-2 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B]"
                                  >
                                    <AlertCircle className="h-4 w-4 shrink-0" />
                                    <span>{inquiryHintError}</span>
                                  </div>
                                )}
                                <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4 lg:grid-cols-6">
                                  <div>
                                    <div className="text-[11px] text-[#64748B]">
                                      {copy.buyerNameLabel}
                                    </div>
                                    <div className="font-medium text-[#0F172A]">
                                      {inq.buyerName || copy.notSpecified}
                                    </div>
                                  </div>
                                  <div>
                                    <div className="text-[11px] text-[#64748B]">
                                      {copy.buyerCountryLabel}
                                    </div>
                                    <div className="font-medium text-[#0F172A]">
                                      {inq.buyerCountry || copy.notSpecified}
                                    </div>
                                  </div>
                                  <div>
                                    <div className="text-[11px] text-[#64748B]">
                                      {copy.productLabel}
                                    </div>
                                    <div className="font-medium text-[#0F172A]">
                                      {inq.productName || copy.notSpecified}
                                    </div>
                                  </div>
                                  <div>
                                    <div className="text-[11px] text-[#64748B]">
                                      {copy.varietyLabel}
                                    </div>
                                    <div className="font-medium text-[#0F172A]">
                                      {inq.variety || copy.notSpecified}
                                    </div>
                                  </div>
                                  <div>
                                    <div className="text-[11px] text-[#64748B]">
                                      {copy.gradeLabel}
                                    </div>
                                    <div className="font-medium text-[#0F172A]">
                                      {inq.grade || copy.notSpecified}
                                    </div>
                                  </div>
                                  <div>
                                    <div className="text-[11px] text-[#64748B]">
                                      {copy.sizeLabel}
                                    </div>
                                    <div className="font-medium text-[#0F172A]">
                                      {inq.size || copy.notSpecified}
                                    </div>
                                  </div>
                                  <div>
                                    <div className="text-[11px] text-[#64748B]">
                                      {copy.packagingLabel}
                                    </div>
                                    <div className="font-medium text-[#0F172A]">
                                      {inq.packaging || copy.notSpecified}
                                    </div>
                                  </div>
                                  <div>
                                    <div className="text-[11px] text-[#64748B]">
                                      {copy.quantityValueLabel}
                                    </div>
                                    <div className="font-mono font-medium tabular-nums text-[#0F172A]">
                                      {formatInquiryQuantity(inq)}
                                    </div>
                                  </div>
                                  <div>
                                    <div className="text-[11px] text-[#64748B]">
                                      {copy.destinationLabel}
                                    </div>
                                    <div className="font-medium text-[#0F172A]">
                                      {inq.destinationCountry || copy.notSpecified}
                                    </div>
                                  </div>
                                  <div>
                                    <div className="text-[11px] text-[#64748B]">
                                      {copy.incotermLabel}
                                    </div>
                                    <div className="font-mono font-medium text-[#0F172A]">
                                      {inq.incoterm || copy.notSpecified}
                                    </div>
                                  </div>
                                  <div className="col-span-2">
                                    <div className="text-[11px] text-[#64748B]">
                                      {copy.specialRequirementsLabel}
                                    </div>
                                    <div className="font-medium text-[#0F172A]">
                                      {inq.specialRequirements || copy.notSpecified}
                                    </div>
                                  </div>
                                </div>
                                {inq.rawEmailText && (
                                  <div className="border-t border-[#E2E8F0] pt-2.5">
                                    <div className="text-[11px] font-semibold text-[#64748B]">
                                      {copy.rawMessageHeading}
                                    </div>
                                    <p className="mt-1 whitespace-pre-wrap text-xs text-[#334155]">
                                      {inq.rawEmailText}
                                    </p>
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
