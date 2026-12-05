import * as React from 'react';
import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileSpreadsheet,
  Loader2,
  Lock,
  Plus,
  Sparkles,
  Square,
  Trash2,
} from 'lucide-react';
import { getTranslations } from '../../i18n';
import {
  BuyerInquiryCreatePayload,
  createSellableItemRequest,
  deleteSellableItemRequest,
  extractBuyerInquiryRequest,
  fetchSellableItemsRequest,
  loadTestSellableItemsRequest,
} from '../../services/companyOnboardingService';
import {
  checkHermesOperationStatusRequest,
  fetchHermesOperationById,
  HermesActionError,
  initHermesOperationRequest,
  requestScreenHint,
  retryHermesOperationRequest,
  stopHermesOperationRequest,
} from '../../services/hermesStatusService';
import {
  BuyerInquiryRecord,
  CompanyOnboardingProfile,
  ExtractedInquiryFields,
  ExtractInquiryResponse,
  IncotermPricingInputs,
  SellableItemRecord,
} from '../../types/companyOnboarding';
import { Locale } from '../../types/domain';
import {
  DataClassificationMode,
  HermesAttemptStatus,
  HermesRecoveryAction,
  HermesStatusPayload,
  ScopedRecordRef,
} from '../../types/hermes';
import { ModuleId } from '../../types/navigation';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { FormField } from '../ui/form-field';
import { Input } from '../ui/input';
import { EmptyState } from '../ui/states';
import { StatusBadge } from '../ui/status-badge';
import { OfferedItemAndPricingPanel } from './OfferedItemAndPricingPanel';
import { QuotationWorkflowPanel } from './QuotationWorkflowPanel';

interface SalesInquiriesPageProps {
  locale: Locale;
  profiles: CompanyOnboardingProfile[];
  activeProfileId: string | null;
  inquiries: BuyerInquiryRecord[];
  loading: boolean;
  saving: boolean;
  hermesStatus?: HermesStatusPayload | null;
  dataScope?: DataClassificationMode;
  initialFocusInquiryId?: string | null;
  onScopeChange?: (scope: ScopedRecordRef) => void;
  onTriggerAssistantAction?: (prompt: string) => void;
  onNavigateModule: (id: ModuleId) => void;
  onCreateInquiry: (input: BuyerInquiryCreatePayload) => Promise<void>;
  onUpdateInquiry?: (
    inquiryId: string,
    patch: Partial<BuyerInquiryCreatePayload>
  ) => Promise<void>;
  onInquiryReplaced?: (updated: BuyerInquiryRecord) => void;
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
  initialFocusInquiryId = null,
  onScopeChange,
  onTriggerAssistantAction,
  onNavigateModule,
  onCreateInquiry,
  onUpdateInquiry,
  onInquiryReplaced,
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
        ? `${assistantCopy.statusAuthError}${hermesStatus.adminMessage ? ` — ${hermesStatus.adminMessage}` : ''}`
        : hermesStatus.status === 'unreachable'
          ? `${assistantCopy.statusUnavailable}${hermesStatus.adminMessage ? ` (${hermesStatus.adminMessage})` : ''}`
          : hermesStatus.status === 'degraded_missing_capability' || !hermesRunCapable
            ? assistantCopy.featureUnavailable
            : realDataBlocked
              ? assistantCopy.realDataBlockedAlert
              : assistantCopy.statusUnavailable;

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
  const [extractStopping, setExtractStopping] = useState(false);
  const [extractCheckingStatus, setExtractCheckingStatus] = useState(false);
  const [extractRetrying, setExtractRetrying] = useState(false);
  const [extractOperationId, setExtractOperationId] = useState<string | null>(null);
  const [extractProgressSteps, setExtractProgressSteps] = useState<string[]>([]);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [extractFailure, setExtractFailure] = useState<{
    operationId: string;
    attemptStatus?: HermesAttemptStatus;
    recoveryAction?: HermesRecoveryAction;
    code?: string;
    message: string;
    retryAvailableAt?: string;
    retryAfterSeconds?: number;
    rawOutputNote?: string;
    malformedOutput?: boolean;
    newOperationId?: string;
  } | null>(null);
  const [extractStillRunningMsg, setExtractStillRunningMsg] = useState<string | null>(
    null
  );
  const [extractCountdownSeconds, setExtractCountdownSeconds] = useState(0);

  const [reviewOpen, setReviewOpen] = useState(false);
  const [draftFields, setDraftFields] =
    useState<ExtractedInquiryFields>(EMPTY_DRAFT_FIELDS);
  const [quantityInputText, setQuantityInputText] = useState('');
  const [notesInput, setNotesInput] = useState('');
  const [extractionUsedAi, setExtractionUsedAi] = useState(false);
  const [extractionModel, setExtractionModel] = useState<string | null>(null);
  const [extractionIsPartial, setExtractionIsPartial] = useState(false);
  const [extractionPartialNotice, setExtractionPartialNotice] = useState<string | null>(
    null
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [expandedInquiryId, setExpandedInquiryId] = useState<string | null>(null);
  const [editingInquiryId, setEditingInquiryId] = useState<string | null>(null);
  const [editQtyText, setEditQtyText] = useState('');
  const [editUnitText, setEditUnitText] = useState('');
  const [editIncotermText, setEditIncotermText] = useState('');
  const [editDestinationText, setEditDestinationText] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [inquiryHintLoading, setInquiryHintLoading] = useState(false);
  const [inquiryHintsById, setInquiryHintsById] = useState<Record<string, string>>({});
  const [inquiryHintError, setInquiryHintError] = useState<string | null>(null);
  const [sellableItems, setSellableItems] = useState<SellableItemRecord[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);

  const stoppedExtractOpIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (
      initialFocusInquiryId &&
      inquiries.some((item) => item.id === initialFocusInquiryId)
    ) {
      setExpandedInquiryId(initialFocusInquiryId);
    }
  }, [initialFocusInquiryId, inquiries]);

  useEffect(() => {
    let cancelled = false;
    fetchSellableItemsRequest()
      .then((items) => {
        if (!cancelled) setSellableItems(items);
      })
      .catch(() => {
        // leave empty if unavailable
      })
      .finally(() => {
        if (!cancelled) setCatalogLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if ((!extracting && !extractRetrying) || !extractOperationId) return;
    let cancelled = false;
    const timer = window.setInterval(async () => {
      try {
        const op = await fetchHermesOperationById(extractOperationId);
        if (!cancelled && op) {
          const latest = op.attempts[op.attempts.length - 1];
          if (latest && Array.isArray(latest.progressSteps)) {
            setExtractProgressSteps(latest.progressSteps);
          }
        }
      } catch {
        // ignore transient poll failure
      }
    }, 350);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [extracting, extractRetrying, extractOperationId]);

  useEffect(() => {
    if (!extractFailure?.retryAvailableAt && !extractFailure?.retryAfterSeconds) {
      setExtractCountdownSeconds(0);
      return;
    }
    const computeRemaining = () => {
      if (extractFailure.retryAvailableAt) {
        const ms = new Date(extractFailure.retryAvailableAt).getTime();
        return Math.max(0, Math.ceil((ms - Date.now()) / 1000));
      }
      return Math.max(0, extractFailure.retryAfterSeconds ?? 0);
    };
    setExtractCountdownSeconds(computeRemaining());
    const timer = window.setInterval(() => {
      const rem = computeRemaining();
      setExtractCountdownSeconds(rem);
      if (rem <= 0) {
        window.clearInterval(timer);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [extractFailure?.retryAvailableAt, extractFailure?.retryAfterSeconds]);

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
      const statusPart =
        openInquiryRecord.status === 'approved'
          ? ` · v${openInquiryRecord.activeQuotationVersion || 1} (${copy.statusApprovedLabel})`
          : openInquiryRecord.status === 'draft'
            ? ` · v${openInquiryRecord.activeQuotationVersion || 1} (${copy.statusDraftLabel})`
            : '';
      onScopeChange({
        recordType: 'buyer_inquiry',
        recordId: openInquiryRecord.id,
        taskType: 'inquiry_assist',
        screenName: copy.pageTitle,
        label: `${openInquiryRecord.inquiryCode}${prodPart} · ${qtyPart} · ${incotermPart}${statusPart}`,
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
    openInquiryRecord?.status,
    openInquiryRecord?.activeQuotationVersion,
    openInquiryRecord?.offeredItemId,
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

  const applyExtractedSuccess = (res: ExtractInquiryResponse) => {
    setDraftFields(res.extracted);
    setQuantityInputText(
      res.extracted.quantityValue !== null ? String(res.extracted.quantityValue) : ''
    );
    setExtractionUsedAi(true);
    setExtractionModel(res.modelUsed);
    setExtractionIsPartial(Boolean(res.isPartial));
    setExtractionPartialNotice(res.partialNotice ?? null);
    setExtractError(null);
    setExtractFailure(null);
    setExtractStillRunningMsg(null);
    setExtractOperationId(null);
    setExtractProgressSteps([]);
    setReviewOpen(true);
  };

  const applyExtractionError = (err: unknown, fallbackOpId: string) => {
    if (err instanceof HermesActionError) {
      const resolvedOpId = err.operationId || fallbackOpId;
      const wasStopped =
        Boolean(resolvedOpId) && stoppedExtractOpIdsRef.current.has(resolvedOpId);
      setExtractError(null);
      setExtractFailure({
        operationId: err.newOperationId || resolvedOpId,
        attemptStatus: wasStopped ? 'cancelled' : err.attemptStatus,
        recoveryAction: wasStopped
          ? 'new_attempt'
          : err.recoveryAction ?? 'new_attempt',
        code: err.code,
        message: wasStopped ? assistantCopy.stoppedStatus : err.message,
        retryAvailableAt: err.retryAvailableAt,
        retryAfterSeconds: err.retryAfterSeconds,
        rawOutputNote: err.rawOutputNote,
        malformedOutput: err.malformedOutput,
        newOperationId: err.newOperationId,
      });
      return;
    }

    setExtractError(
      err instanceof Error
        ? err.message
        : `${copy.extractFailedPrefix} Unknown error.`
    );
  };

  const handleExtractEmail = async () => {
    if (!confirmedProfile) {
      setBlockedAlert(copy.blockedAlert);
      return;
    }
    if (!rawEmailText.trim()) {
      setExtractError(copy.emptyTextError);
      return;
    }

    if (!aiExtractAllowed) {
      setExtractError(aiUnavailableMessage ?? assistantCopy.statusUnavailable);
      return;
    }

    setExtracting(true);
    setExtractError(null);
    setExtractFailure(null);
    setExtractStillRunningMsg(null);
    setFormError(null);
    setExtractProgressSteps([assistantCopy.workingStatus]);

    let preAllocatedOpId = '';
    try {
      const initRes = await initHermesOperationRequest({
        kind: 'inquiry_extract',
        actionLabel: 'Extract Buyer Inquiry',
        requestedOperationId:
          extractFailure?.newOperationId || extractFailure?.operationId || null,
        screenName: copy.pageTitle,
        dataScope,
        recordType: 'buyer_inquiry',
        recordId: 'draft-new',
        taskType: 'inquiry_extract',
        exporterProfileId: confirmedProfile.id,
        openDraftSnapshot: {
          ...draftFields,
          rawEmailText,
        },
        rawText: rawEmailText,
      });
      preAllocatedOpId = initRes.operationId;
      setExtractOperationId(initRes.operationId);

      const res = await extractBuyerInquiryRequest({
        operationId: initRes.operationId,
        rawText: rawEmailText,
        exporterProfileId: confirmedProfile.id,
        dataScope,
      });
      applyExtractedSuccess(res);
    } catch (err) {
      applyExtractionError(err, preAllocatedOpId);
    } finally {
      setExtracting(false);
      setExtractStopping(false);
    }
  };

  const handleStopExtraction = async () => {
    if (!extractOperationId || extractStopping) return;
    setExtractStopping(true);
    stoppedExtractOpIdsRef.current.add(extractOperationId);
    try {
      const res = await stopHermesOperationRequest(extractOperationId);
      setExtractFailure({
        operationId: res.operation.operationId,
        attemptStatus: 'cancelled',
        recoveryAction: 'new_attempt',
        code: 'HERMES_RUN_CANCELLED',
        message: res.message || assistantCopy.stoppedStatus,
      });
    } catch {
      // ignore if stop arrives after extract rejected
    } finally {
      setExtractStopping(false);
      setExtracting(false);
      setExtractRetrying(false);
    }
  };

  const handleCheckExtractionStatus = async () => {
    const targetOpId = extractFailure?.operationId;
    if (!targetOpId || extractCheckingStatus || extracting || extractRetrying) {
      return;
    }
    setExtractCheckingStatus(true);
    setExtractStillRunningMsg(null);
    try {
      const res =
        await checkHermesOperationStatusRequest<ExtractInquiryResponse>(targetOpId);
      if (res.stillRunning) {
        setExtractStillRunningMsg(assistantCopy.stillRunningNotice);
        return;
      }
      if (res.extracted) {
        applyExtractedSuccess(res);
      }
    } catch (err) {
      applyExtractionError(err, targetOpId);
    } finally {
      setExtractCheckingStatus(false);
    }
  };

  const handleRetryExtraction = async (allowUnknownExplicitRetry = false) => {
    const targetOpId = extractFailure?.newOperationId || extractFailure?.operationId;
    if (!targetOpId || extractRetrying || extracting || extractCheckingStatus) {
      return;
    }
    setExtractRetrying(true);
    setExtractStillRunningMsg(null);
    setExtractOperationId(targetOpId);
    setExtractProgressSteps([assistantCopy.workingStatus]);
    try {
      const res = await retryHermesOperationRequest<ExtractInquiryResponse>(
        targetOpId,
        { allowUnknownExplicitRetry }
      );
      if (res.extracted) {
        applyExtractedSuccess(res);
      }
    } catch (err) {
      applyExtractionError(err, targetOpId);
    } finally {
      setExtractRetrying(false);
    }
  };

  const handleOpenManualEntry = () => {
    if (!confirmedProfile) {
      setBlockedAlert(copy.blockedAlert);
      return;
    }
    setExtractError(null);
    setExtractFailure(null);
    setExtractStillRunningMsg(null);
    setFormError(null);
    setDraftFields(EMPTY_DRAFT_FIELDS);
    setQuantityInputText('');
    setNotesInput('');
    setExtractionUsedAi(false);
    setExtractionModel(null);
    setExtractionIsPartial(false);
    setExtractionPartialNotice(null);
    setReviewOpen(true);
  };

  const handleDiscardDraft = () => {
    setReviewOpen(false);
    setDraftFields(EMPTY_DRAFT_FIELDS);
    setQuantityInputText('');
    setNotesInput('');
    setExtractionUsedAi(false);
    setExtractionModel(null);
    setExtractionIsPartial(false);
    setExtractionPartialNotice(null);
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
      <label className="block type-caption font-semibold text-[var(--text-secondary)]">
        {label}
      </label>
      {isMissing && (
        <span
          data-testid={`missing-flag-${fieldKey}`}
          data-missing="true"
          className="text-[11px] font-semibold text-[var(--status-review-fg)]"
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

  const renderInquiryStatusBadge = (inq: BuyerInquiryRecord) => {
    if (inq.status === 'approved') {
      return (
        <StatusBadge
          status="verified"
          label={`${copy.statusApprovedLabel} (v${inq.activeQuotationVersion || 1})`}
        />
      );
    }
    if (
      inq.status === 'draft' ||
      inq.quotationCalculation ||
      inq.quotationDraftText
    ) {
      return (
        <StatusBadge
          status="review"
          label={`${copy.statusDraftLabel} (v${inq.activeQuotationVersion || 1})`}
        />
      );
    }
    return <StatusBadge status="unknown" label={copy.statusInquiry} />;
  };

  const renderExpandedDetailContent = (inq: BuyerInquiryRecord) => (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="type-caption font-semibold text-[var(--text-primary)]">
          {copy.detailsTitle} · {inq.exporterCompanyName}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onUpdateInquiry &&
            inq.status !== 'approved' &&
            editingInquiryId !== inq.id && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={saving}
                onClick={() => {
                  setEditingInquiryId(inq.id);
                  setEditQtyText(
                    inq.quantityValue !== null ? String(inq.quantityValue) : ''
                  );
                  setEditUnitText(inq.quantityUnit || '');
                  setEditIncotermText(inq.incoterm || '');
                  setEditDestinationText(inq.destinationCountry || '');
                  setEditError(null);
                }}
                data-testid={`edit-inquiry-btn-${inq.inquiryCode}`}
              >
                <span>{copy.editInquiryButton}</span>
              </Button>
            )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={!aiExtractAllowed || inquiryHintLoading}
            onClick={() => void handleRequestInquiryReview(inq)}
            data-testid="inquiry-screen-hint-btn"
          >
            <Sparkles className="h-3.5 w-3.5 text-[var(--primary)]" aria-hidden="true" />
            <span>
              {inquiryHintLoading
                ? assistantCopy.screenHintLoading
                : assistantCopy.inquiryReviewButton}
            </span>
          </Button>
          {onTriggerAssistantAction && (
            <>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  onTriggerAssistantAction(assistantCopy.actionDraftReply)
                }
                data-testid={`inquiry-action-draft-reply-${inq.inquiryCode}`}
              >
                <span>{assistantCopy.actionDraftReply}</span>
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  onTriggerAssistantAction(assistantCopy.actionReviewQuote)
                }
                data-testid={`inquiry-action-review-quote-${inq.inquiryCode}`}
              >
                <span>{assistantCopy.actionReviewQuote}</span>
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  onTriggerAssistantAction(assistantCopy.actionWhatIsMissing)
                }
                data-testid={`inquiry-action-what-missing-${inq.inquiryCode}`}
              >
                <span>{assistantCopy.actionWhatIsMissing}</span>
              </Button>
            </>
          )}
        </div>
      </div>

      {editingInquiryId === inq.id && onUpdateInquiry && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const trimmedQ = editQtyText.replace(/,/g, '').trim();
            let parsedQ: number | null = null;
            if (trimmedQ !== '') {
              const num = Number(trimmedQ);
              if (!Number.isFinite(num) || num <= 0) {
                setEditError(copy.quantityValidationError);
                return;
              }
              parsedQ = num;
            }
            setEditError(null);
            try {
              await onUpdateInquiry(inq.id, {
                quantityValue: parsedQ,
                quantityUnit: editUnitText.trim(),
                incoterm: editIncotermText.trim().toUpperCase(),
                destinationCountry: editDestinationText.trim(),
              });
              setEditingInquiryId(null);
            } catch (err) {
              setEditError(
                err instanceof Error ? err.message : copy.validationError
              );
            }
          }}
          data-testid={`edit-inquiry-form-${inq.inquiryCode}`}
          className="space-y-3 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
        >
          {editError && (
            <div
              role="alert"
              className="rounded-[var(--radius-base)] border border-[var(--status-critical-border)] bg-[var(--status-critical-bg)] px-3 py-2 type-caption text-[var(--status-critical-fg)]"
            >
              {editError}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <FormField
              id={`edit-qty-${inq.id}`}
              label={copy.quantityValueLabel}
              error={editError && editError === copy.quantityValidationError ? editError : undefined}
            >
              <Input
                type="number"
                min="1"
                step="any"
                value={editQtyText}
                onChange={(e) => {
                  setEditQtyText(e.target.value);
                  if (editError) setEditError(null);
                }}
                data-testid="edit-inquiry-quantity-input"
                className="h-9 text-[13px] tabular-nums"
              />
            </FormField>
            <FormField id={`edit-unit-${inq.id}`} label={copy.quantityUnitLabel}>
              <Input
                value={editUnitText}
                onChange={(e) => setEditUnitText(e.target.value)}
                className="h-9 text-[13px]"
              />
            </FormField>
            <FormField id={`edit-incoterm-${inq.id}`} label={copy.incotermLabel}>
              <Input
                value={editIncotermText}
                onChange={(e) => setEditIncotermText(e.target.value)}
                data-testid="edit-inquiry-incoterm-input"
                className="h-9 text-[13px]"
              />
            </FormField>
            <FormField id={`edit-dest-${inq.id}`} label={copy.destinationLabel}>
              <Input
                value={editDestinationText}
                onChange={(e) => setEditDestinationText(e.target.value)}
                className="h-9 text-[13px]"
              />
            </FormField>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={saving}
              data-testid="save-inquiry-edit-btn"
            >
              {copy.saveChangesButton}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={saving}
              onClick={() => {
                setEditingInquiryId(null);
                setEditError(null);
              }}
            >
              {copy.cancelEditButton}
            </Button>
          </div>
        </form>
      )}

      {inquiryHintsById[inq.id] && (
        <div
          data-testid="inquiry-screen-hint-card"
          className="space-y-1.5 rounded-[var(--radius-base)] border border-[var(--primary-tint-border)] bg-[var(--primary-tint)] px-3 py-2.5 type-caption text-[var(--text-primary)]"
        >
          <div className="flex items-center gap-2">
            <StatusBadge status="suggestion" label={assistantCopy.aiSuggestionLabel} />
            <span className="font-semibold text-[var(--text-secondary)]">
              {assistantCopy.inquiryReviewTitle}
            </span>
          </div>
          <p className="whitespace-pre-wrap leading-relaxed text-[var(--text-secondary)]">
            {inquiryHintsById[inq.id]}
          </p>
        </div>
      )}

      {inquiryHintError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-[var(--radius-base)] border border-[var(--status-critical-border)] bg-[var(--status-critical-bg)] px-3 py-2 type-caption text-[var(--status-critical-fg)]"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{inquiryHintError}</span>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 type-caption sm:grid-cols-4 lg:grid-cols-6">
        <div>
          <div className="text-[var(--text-muted)]">{copy.buyerNameLabel}</div>
          <div className="font-medium text-[var(--text-primary)]">
            {inq.buyerName || copy.notSpecified}
          </div>
        </div>
        <div>
          <div className="text-[var(--text-muted)]">{copy.buyerCountryLabel}</div>
          <div className="font-medium text-[var(--text-primary)]">
            {inq.buyerCountry || copy.notSpecified}
          </div>
        </div>
        <div>
          <div className="text-[var(--text-muted)]">{copy.productLabel}</div>
          <div className="font-medium text-[var(--text-primary)]">
            {inq.productName || copy.notSpecified}
          </div>
        </div>
        <div>
          <div className="text-[var(--text-muted)]">{copy.varietyLabel}</div>
          <div className="font-medium text-[var(--text-primary)]">
            {inq.variety || copy.notSpecified}
          </div>
        </div>
        <div>
          <div className="text-[var(--text-muted)]">{copy.gradeLabel}</div>
          <div className="font-medium text-[var(--text-primary)]">
            {inq.grade || copy.notSpecified}
          </div>
        </div>
        <div>
          <div className="text-[var(--text-muted)]">{copy.sizeLabel}</div>
          <div className="font-medium text-[var(--text-primary)]">
            {inq.size || copy.notSpecified}
          </div>
        </div>
        <div>
          <div className="text-[var(--text-muted)]">{copy.packagingLabel}</div>
          <div className="font-medium text-[var(--text-primary)]">
            {inq.packaging || copy.notSpecified}
          </div>
        </div>
        <div>
          <div className="text-[var(--text-muted)]">{copy.quantityValueLabel}</div>
          <div className="font-mono font-medium tabular-nums text-[var(--text-primary)]">
            {formatInquiryQuantity(inq)}
          </div>
        </div>
        <div>
          <div className="text-[var(--text-muted)]">{copy.destinationLabel}</div>
          <div className="font-medium text-[var(--text-primary)]">
            {inq.destinationCountry || copy.notSpecified}
          </div>
        </div>
        <div>
          <div className="text-[var(--text-muted)]">{copy.incotermLabel}</div>
          <div className="font-mono font-medium text-[var(--text-primary)]">
            {inq.incoterm || copy.notSpecified}
          </div>
        </div>
        <div className="col-span-2">
          <div className="text-[var(--text-muted)]">
            {copy.specialRequirementsLabel}
          </div>
          <div className="font-medium text-[var(--text-primary)]">
            {inq.specialRequirements || copy.notSpecified}
          </div>
        </div>
      </div>

      <OfferedItemAndPricingPanel
        locale={locale}
        inquiry={inq}
        sellableItems={sellableItems}
        catalogLoading={catalogLoading}
        dataScope={dataScope}
        saving={saving}
        aiEnabled={aiExtractAllowed}
        onCreateSellableItem={async (input) => {
          const res = await createSellableItemRequest(input);
          setSellableItems(res.items);
          return res.item;
        }}
        onLoadTestData={async () => {
          const res = await loadTestSellableItemsRequest();
          setSellableItems(res.items);
        }}
        onDeleteSellableItem={async (itemId) => {
          const next = await deleteSellableItemRequest(itemId);
          setSellableItems(next);
        }}
        onSelectOfferedItem={async (itemId) => {
          if (!onUpdateInquiry) return;
          await onUpdateInquiry(inq.id, { offeredItemId: itemId });
        }}
        onSavePricingInputs={async (pricingInputs: IncotermPricingInputs) => {
          if (!onUpdateInquiry) return;
          await onUpdateInquiry(inq.id, { pricingInputs });
        }}
      />

      {(() => {
        const p = inq.pricingInputs;
        const missingList: string[] = [];
        if (!inq.offeredItem) missingList.push(copy.chosenItemLabel);
        if (!inq.incoterm.trim()) missingList.push(copy.incotermLabel);
        if (inq.quantityValue === null || inq.quantityValue <= 0) {
          missingList.push(copy.quantityValueLabel);
        }
        if (!p.costCurrency.trim()) missingList.push(copy.costCurrencyLabel);
        if (!p.unitBasis.trim()) missingList.push(copy.unitBasisLabel);
        if (
          p.costCurrency.trim() &&
          p.quoteCurrency.trim() &&
          p.costCurrency.trim().toUpperCase() !==
            p.quoteCurrency.trim().toUpperCase() &&
          (p.exchangeRate === null || p.exchangeRate <= 0)
        ) {
          missingList.push(
            `${copy.exchangeRateLabel} (${p.costCurrency} -> ${p.quoteCurrency})`
          );
        }
        const compLabels = [
          { key: 'productCostPerUnit' as const, label: copy.compProductCost },
          { key: 'packagingCostPerUnit' as const, label: copy.compPackagingCost },
          { key: 'inlandTransportFixed' as const, label: copy.compInlandTransport },
          { key: 'exportDocsFixed' as const, label: copy.compExportDocs },
          { key: 'freightFixed' as const, label: copy.compFreight },
          { key: 'insuranceFixed' as const, label: copy.compInsurance },
        ];
        const term = inq.incoterm.trim().toUpperCase();
        for (const comp of compLabels) {
          const mandatoryForTerm =
            ((term === 'CIF' || term === 'CIP') &&
              (comp.key === 'freightFixed' || comp.key === 'insuranceFixed')) ||
            ((term === 'CFR' || term === 'CPT') && comp.key === 'freightFixed');
          if (p.coveredComponents.includes(comp.key) || mandatoryForTerm) {
            const val = p[comp.key];
            if (val === null || val < 0) {
              missingList.push(comp.label);
            }
          }
        }
        return (
          <QuotationWorkflowPanel
            locale={locale}
            inquiry={inq}
            dataScope={dataScope}
            saving={saving}
            aiEnabled={aiExtractAllowed}
            pricingBlocked={missingList.length > 0}
            missingPricingInputs={missingList}
            onInquiryUpdated={(updated) => {
              setEditingInquiryId(null);
              onInquiryReplaced?.(updated);
            }}
          />
        );
      })()}

      {inq.rawEmailText && (
        <div className="border-t border-[var(--border-subtle)] pt-3">
          <div className="type-caption font-semibold text-[var(--text-muted)]">
            {copy.rawMessageHeading}
          </div>
          <p className="mt-1 whitespace-pre-wrap type-body text-[var(--text-secondary)]">
            {inq.rawEmailText}
          </p>
        </div>
      )}

      {Array.isArray(inq.history) && inq.history.length > 0 && (
        <div
          data-testid={`inquiry-history-${inq.inquiryCode}`}
          className="space-y-1.5 border-t border-[var(--border-subtle)] pt-3"
        >
          <div className="type-caption font-semibold text-[var(--text-muted)]">
            {copy.historyTitle}
          </div>
          <ul className="space-y-1 type-caption text-[var(--text-secondary)]">
            {inq.history.map((h) => (
              <li key={h.id} className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-[var(--primary)]">
                  {h.source === 'assistant_proposal'
                    ? copy.historyAssistantTag
                    : h.source === 'manual_edit'
                      ? copy.historyManualTag
                      : copy.statusInquiry}
                </span>
                <span>· {h.summary}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-[var(--border-subtle)] pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="type-page-title text-[var(--text-primary)]">
            {copy.pageTitle}
          </h1>
          <p className="mt-1 type-caption text-[var(--text-muted)]">{copy.pageSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="primary"
            size="sm"
            onClick={handleStartInquiryClick}
            data-testid="start-buyer-inquiry-btn"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{copy.startInquiryButton}</span>
          </Button>
        </div>
      </div>

      {/* Explicit Gate Notice when company profile is missing or still a draft */}
      {!confirmedProfile && (
        <Card data-testid="inquiry-profile-gate">
          <CardContent className="space-y-4">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-base)] border border-[var(--status-review-border)] bg-[var(--status-review-bg)] text-[var(--status-review-fg)]">
                <Lock className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <h2 className="type-section-title text-[var(--text-primary)]">
                  {copy.gateRequiredTitle}
                </h2>
                <p className="type-body text-[var(--text-secondary)]">
                  {hasDraftOnly ? copy.gateDraftMessage : copy.gateMissingMessage}
                </p>
              </div>
            </div>

            {blockedAlert && (
              <div
                role="alert"
                data-testid="inquiry-blocked-alert"
                className="flex items-center gap-2 rounded-[var(--radius-base)] border border-[var(--status-critical-border)] bg-[var(--status-critical-bg)] px-3 py-2 type-caption font-medium text-[var(--status-critical-fg)]"
              >
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{blockedAlert}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                variant="primary"
                size="sm"
                onClick={() => onNavigateModule('company_settings')}
                data-testid="gate-go-company-profile-btn"
              >
                <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {hasDraftOnly ? copy.goToProfileSummary : copy.goToStartProfile}
                </span>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Confirmed Exporter Identity Summary */}
      {confirmedProfile && (
        <Card data-testid="confirmed-exporter-context">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CheckCircle2
                  className="h-4 w-4 text-[var(--status-verified-fg)]"
                  aria-hidden="true"
                />
                <CardTitle>{copy.confirmedExporterLabel}</CardTitle>
              </div>
              {confirmedProfile.confirmedAt && (
                <span className="font-mono type-caption tabular-nums text-[var(--text-muted)]">
                  {copy.confirmedAtLabel}:{' '}
                  {new Date(confirmedProfile.confirmedAt).toLocaleString(
                    locale === 'ar' ? 'ar-EG' : 'en-US'
                  )}
                </span>
              )}
            </div>
          </CardHeader>
          <CardContent className="p-4 sm:p-6">
            <div className="grid grid-cols-1 gap-4 type-caption sm:grid-cols-4">
              <div>
                <div className="text-[var(--text-muted)]">
                  {t.companyOnboarding.fields.companyName}
                </div>
                <div className="mt-0.5 font-semibold text-[var(--text-primary)]">
                  {confirmedProfile.companyName.status === 'answered'
                    ? confirmedProfile.companyName.value
                    : t.companyOnboarding.unknownLabel}
                </div>
              </div>
              <div>
                <div className="text-[var(--text-muted)]">
                  {t.companyOnboarding.fields.country}
                </div>
                <div className="mt-0.5 font-semibold text-[var(--text-primary)]">
                  {confirmedProfile.country.status === 'answered'
                    ? confirmedProfile.country.value
                    : t.companyOnboarding.unknownLabel}
                </div>
              </div>
              <div>
                <div className="text-[var(--text-muted)]">
                  {t.companyOnboarding.fields.businessActivity}
                </div>
                <div className="mt-0.5 font-semibold text-[var(--text-primary)]">
                  {confirmedProfile.businessActivity.status === 'answered'
                    ? confirmedProfile.businessActivity.value
                    : t.companyOnboarding.unknownLabel}
                </div>
              </div>
              <div>
                <div className="text-[var(--text-muted)]">
                  {t.companyOnboarding.fields.mainProducts}
                </div>
                <div className="mt-0.5 font-semibold text-[var(--text-primary)]">
                  {confirmedProducts.length > 0
                    ? confirmedProducts.map((p) => p.name).join(', ')
                    : t.companyOnboarding.unknownLabel}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Paste Buyer Email & Extract */}
      {confirmedProfile && (
        <Card data-testid="paste-inquiry-card">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />
              <CardTitle>{copy.pasteSectionTitle}</CardTitle>
            </div>
            <CardDescription>{copy.pasteSectionSubtitle}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {aiUnavailableMessage && (
              <div
                role="status"
                data-testid="screen-ai-status-banner"
                data-ai-allowed="false"
                className="flex items-start gap-2 rounded-[var(--radius-base)] border border-[var(--status-review-border)] bg-[var(--status-review-bg)] px-3 py-2.5 type-caption text-[var(--status-review-fg)]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div className="space-y-0.5">
                  <div className="font-semibold">{aiUnavailableMessage}</div>
                  <div>{assistantCopy.manualFallbackNote}</div>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="inquiry-raw-email"
                className="block type-caption font-semibold text-[var(--text-secondary)]"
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
                  if (extractFailure) setExtractFailure(null);
                  if (extractStillRunningMsg) setExtractStillRunningMsg(null);
                  if (extractOperationId && !extracting && !extractRetrying) {
                    setExtractOperationId(null);
                  }
                }}
                placeholder={copy.rawEmailPlaceholder}
                data-testid="inquiry-raw-email-input"
                className="w-full rounded-[var(--radius-base)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              />
            </div>

            {(extracting || extractRetrying) && (
              <div
                role="status"
                data-testid="extract-working-progress"
                className="space-y-2 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 py-2.5 type-caption text-[var(--text-primary)]"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold">
                    <Loader2
                      className="h-3.5 w-3.5 shrink-0 animate-spin text-[var(--primary)]"
                      aria-hidden="true"
                    />
                    <span>{assistantCopy.workingStatus}</span>
                  </div>
                  {extractOperationId && (
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      disabled={extractStopping}
                      onClick={() => void handleStopExtraction()}
                      data-testid="extract-stop-btn"
                    >
                      <Square className="h-3 w-3" aria-hidden="true" />
                      <span>
                        {extractStopping
                          ? assistantCopy.stoppingLabel
                          : assistantCopy.stopButton}
                      </span>
                    </Button>
                  )}
                </div>
                {extractProgressSteps.length > 0 && (
                  <ul className="list-disc space-y-0.5 ps-5 text-[var(--text-secondary)]">
                    {extractProgressSteps.slice(-4).map((step, idx) => (
                      <li key={`${idx}-${step}`}>{step}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {extractError && (
              <div
                role="alert"
                data-testid="extract-error-alert"
                className="flex items-start gap-2 rounded-[var(--radius-base)] border border-[var(--status-critical-border)] bg-[var(--status-critical-bg)] px-3 py-2.5 type-caption text-[var(--status-critical-fg)]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{extractError}</span>
              </div>
            )}

            {extractFailure && (
              <div
                role="alert"
                data-testid="extract-error-alert"
                data-attempt-status={extractFailure.attemptStatus ?? 'failed'}
                data-operation-id={extractFailure.operationId}
                className="space-y-2 rounded-[var(--radius-base)] border border-[var(--status-critical-border)] bg-[var(--status-critical-bg)] px-3 py-2.5 type-caption text-[var(--status-critical-fg)]"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <div className="min-w-0 space-y-1">
                    <div className="font-semibold">
                      {extractFailure.attemptStatus === 'auth_error'
                        ? assistantCopy.statusAuthError
                        : extractFailure.attemptStatus === 'cancelled'
                          ? assistantCopy.stoppedStatus
                          : extractFailure.attemptStatus === 'interrupted'
                            ? assistantCopy.interruptedStatus
                            : extractFailure.attemptStatus === 'unknown'
                              ? assistantCopy.unknownStatus
                              : extractFailure.attemptStatus === 'uncertain_timeout'
                                ? assistantCopy.timeoutStatus
                                : extractFailure.attemptStatus === 'uncertain_connection'
                                  ? assistantCopy.connectionDroppedStatus
                                  : extractFailure.attemptStatus === 'malformed_output'
                                    ? assistantCopy.malformedOutputNotice
                                    : extractFailure.message}
                    </div>
                    {extractFailure.attemptStatus === 'malformed_output' && (
                      <div>{copy.malformedExtractionNote}</div>
                    )}
                    {extractFailure.message && <div>{extractFailure.message}</div>}
                    {extractFailure.attemptStatus === 'unknown' && (
                      <div>{assistantCopy.unknownNote}</div>
                    )}
                    {extractFailure.attemptStatus === 'conflict' && (
                      <div>{assistantCopy.conflictMessage}</div>
                    )}
                    {extractStillRunningMsg && (
                      <div className="font-medium text-[var(--text-primary)]">
                        {extractStillRunningMsg}
                      </div>
                    )}
                    {extractFailure.rawOutputNote && (
                      <div
                        data-testid="extract-malformed-raw-note"
                        className="mt-1.5 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[var(--text-secondary)]"
                      >
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                          {assistantCopy.rawOutputNoteLabel}
                        </div>
                        <p className="mt-0.5 whitespace-pre-wrap">
                          {extractFailure.rawOutputNote}
                        </p>
                      </div>
                    )}
                    {extractFailure.attemptStatus === 'busy_wait' &&
                      extractCountdownSeconds > 0 && (
                        <div
                          data-testid="extract-retry-countdown"
                          className="flex items-center gap-1.5 font-mono font-semibold tabular-nums"
                        >
                          <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>
                            {assistantCopy.retryAfterWaitPrefix}{' '}
                            {extractCountdownSeconds}s
                          </span>
                        </div>
                      )}
                  </div>
                </div>

                {extractFailure.attemptStatus !== 'auth_error' && (
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    {(extractFailure.recoveryAction === 'check_existing' ||
                      extractFailure.attemptStatus === 'unknown') && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={
                          extractCheckingStatus || extracting || extractRetrying
                        }
                        onClick={() => void handleCheckExtractionStatus()}
                        data-testid="extract-check-status-btn"
                      >
                        <span>
                          {extractCheckingStatus
                            ? assistantCopy.checkingRunStatus
                            : assistantCopy.checkStatusButton}
                        </span>
                      </Button>
                    )}

                    {extractFailure.attemptStatus === 'unknown' && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={
                          extractCheckingStatus || extracting || extractRetrying
                        }
                        onClick={() => void handleRetryExtraction(true)}
                        data-testid="extract-explicit-new-attempt-btn"
                      >
                        <span>{assistantCopy.startNewAttemptButton}</span>
                      </Button>
                    )}

                    {extractFailure.recoveryAction !== 'check_existing' &&
                      extractFailure.attemptStatus !== 'unknown' && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={
                            extractRetrying ||
                            extracting ||
                            extractCheckingStatus ||
                            (extractFailure.attemptStatus === 'busy_wait' &&
                              extractCountdownSeconds > 0)
                          }
                          onClick={() => void handleRetryExtraction(false)}
                          data-testid="extract-try-again-btn"
                        >
                          <span>{assistantCopy.tryAgainButton}</span>
                        </Button>
                      )}
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={!aiExtractAllowed || extracting || extractRetrying || saving}
                  onClick={() => void handleExtractEmail()}
                  data-testid="extract-inquiry-btn"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[var(--primary)]" aria-hidden="true" />
                  <span>{extracting ? copy.extractingLabel : copy.extractButton}</span>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={extracting || extractRetrying || saving}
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
                  disabled={extracting || extractRetrying}
                  onClick={() => {
                    setRawEmailText('');
                    setExtractError(null);
                    setExtractFailure(null);
                    setExtractStillRunningMsg(null);
                    setExtractOperationId(null);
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

      {/* Extracted Fields Review & Correction */}
      {confirmedProfile && reviewOpen && (
        <Card data-testid="extracted-review-panel">
          <CardHeader>
            <CardTitle>{copy.reviewSectionTitle}</CardTitle>
            <CardDescription data-testid="unsaved-draft-notice">
              {copy.unsavedNotice}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void handleSaveInquiry(e)} className="space-y-5">
              {extractionIsPartial && (
                <div
                  role="status"
                  data-testid="extract-partial-banner"
                  className="flex items-start gap-2 rounded-[var(--radius-base)] border border-[var(--status-review-border)] bg-[var(--status-review-bg)] px-3 py-2 type-caption text-[var(--status-review-fg)]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <div className="space-y-0.5">
                    <div className="font-semibold">{copy.partialExtractionBanner}</div>
                    {extractionPartialNotice && <div>{extractionPartialNotice}</div>}
                  </div>
                </div>
              )}
              {formError && (
                <div
                  role="alert"
                  data-testid="save-inquiry-error"
                  className="flex items-center gap-2 rounded-[var(--radius-base)] border border-[var(--status-critical-border)] bg-[var(--status-critical-bg)] px-3 py-2 type-caption text-[var(--status-critical-fg)]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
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

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block type-caption font-semibold text-[var(--text-secondary)]">
                      {copy.quantityValueLabel}
                    </label>
                    {draftFields.quantityValue !== null ? (
                      <span
                        data-testid="quantity-combined-display"
                        className="font-mono text-[12px] font-semibold tabular-nums text-[var(--primary)]"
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
                        className="text-[11px] font-semibold text-[var(--status-review-fg)]"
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
                      className="tabular-nums"
                    />
                    <Input
                      value={draftFields.quantityUnit}
                      onChange={(e) => updateField('quantityUnit', e.target.value)}
                      placeholder={copy.quantityUnitPlaceholder}
                      data-testid="field-input-quantityUnit"
                    />
                  </div>
                </div>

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

              <FormField id="draft-notes-input" label={copy.notesLabel}>
                <Input
                  value={notesInput}
                  onChange={(e) => setNotesInput(e.target.value)}
                  placeholder={copy.notesPlaceholder}
                  data-testid="field-input-notes"
                />
              </FormField>

              <div className="flex flex-wrap items-center gap-2.5 border-t border-[var(--border-subtle)] pt-4">
                <Button
                  type="submit"
                  variant="primary"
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

      {/* Recorded Inquiries Table (Desktop Sticky Table + Mobile Cards) */}
      <Card data-testid="saved-inquiries-card">
        <CardHeader>
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />
            <CardTitle>{copy.listTitle}</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-6 type-caption text-[var(--text-muted)]">
              {t.common.loading}
            </div>
          ) : inquiries.length === 0 ? (
            <div className="p-6" data-testid="inquiries-empty-state">
              <EmptyState title={copy.emptyInquiries} />
            </div>
          ) : (
            <>
              {/* Desktop Sticky Header Table */}
              <div className="hidden max-h-[640px] overflow-auto md:block">
                <table className="w-full border-collapse text-start text-[13px]">
                  <thead className="sticky top-0 z-10 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-[12px] text-[var(--text-secondary)]">
                    <tr>
                      <th scope="col" className="px-4 py-2.5 text-start font-semibold">
                        {copy.tableCode}
                      </th>
                      <th scope="col" className="px-4 py-2.5 text-start font-semibold">
                        {copy.tableBuyer}
                      </th>
                      <th scope="col" className="px-4 py-2.5 text-start font-semibold">
                        {copy.tableProduct}
                      </th>
                      <th scope="col" className="px-4 py-2.5 text-end font-semibold">
                        {copy.tableQuantity}
                      </th>
                      <th scope="col" className="px-4 py-2.5 text-start font-semibold">
                        {copy.tableDestination}
                      </th>
                      <th scope="col" className="px-4 py-2.5 text-start font-semibold">
                        {copy.tableIncoterm}
                      </th>
                      <th scope="col" className="px-4 py-2.5 text-start font-semibold">
                        {copy.tableStatus}
                      </th>
                      <th scope="col" className="px-4 py-2.5 text-end font-semibold" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)] bg-[var(--bg-surface)]">
                    {inquiries.map((inq) => {
                      const isExpanded = expandedInquiryId === inq.id;
                      const specParts = [
                        inq.variety,
                        inq.grade,
                        inq.size,
                        inq.packaging,
                      ].filter(Boolean);
                      return (
                        <React.Fragment key={inq.id}>
                          <tr
                            className="transition-colors hover:bg-[var(--bg-surface-subtle)]"
                            data-testid={`inquiry-row-${inq.inquiryCode}`}
                          >
                            <td className="px-4 py-2.5 font-mono font-semibold text-[var(--primary)] whitespace-nowrap">
                              {inq.inquiryCode}
                            </td>
                            <td className="px-4 py-2.5">
                              <div className="font-semibold text-[var(--text-primary)]">
                                {inq.buyerName || inq.buyerCompany || '—'}
                              </div>
                              {(inq.buyerCompany || inq.buyerCountry) && (
                                <div className="type-caption text-[var(--text-muted)]">
                                  {[
                                    inq.buyerName && inq.buyerCompany
                                      ? inq.buyerCompany
                                      : '',
                                    inq.buyerCountry,
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-2.5">
                              <div className="font-semibold text-[var(--text-primary)]">
                                {inq.productName || '—'}
                              </div>
                              {specParts.length > 0 && (
                                <div className="type-caption text-[var(--text-secondary)]">
                                  {specParts.join(' · ')}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-2.5 text-end font-mono tabular-nums text-[var(--text-primary)] whitespace-nowrap">
                              {formatInquiryQuantity(inq)}
                            </td>
                            <td className="px-4 py-2.5 text-[var(--text-secondary)]">
                              {inq.destinationCountry || '—'}
                            </td>
                            <td className="px-4 py-2.5 font-mono text-[var(--text-secondary)]">
                              {inq.incoterm || '—'}
                            </td>
                            <td className="px-4 py-2.5 whitespace-nowrap">
                              {renderInquiryStatusBadge(inq)}
                            </td>
                            <td className="px-4 py-2.5 text-end whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  onClick={() =>
                                    setExpandedInquiryId(isExpanded ? null : inq.id)
                                  }
                                  data-testid={`toggle-inquiry-details-${inq.inquiryCode}`}
                                >
                                  <span>
                                    {isExpanded ? copy.hideDetails : copy.viewDetails}
                                  </span>
                                  {isExpanded ? (
                                    <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                                  ) : (
                                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                                  )}
                                </Button>
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  onClick={() => void onDeleteInquiry(inq.id)}
                                  aria-label={copy.deleteInquiry}
                                  className="h-8 w-8 text-[var(--text-muted)] hover:text-[var(--status-critical-fg)]"
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                </Button>
                              </div>
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr
                              className="bg-[var(--bg-surface-muted)]"
                              data-testid={`inquiry-detail-${inq.inquiryCode}`}
                            >
                              <td colSpan={8} className="px-4 py-4">
                                {renderExpandedDetailContent(inq)}
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Collapsed Cards */}
              <div className="divide-y divide-[var(--border-subtle)] md:hidden">
                {inquiries.map((inq) => {
                  const isExpanded = expandedInquiryId === inq.id;
                  return (
                    <div
                      key={inq.id}
                      className="space-y-3 bg-[var(--bg-surface)] p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-mono type-caption font-semibold text-[var(--primary)]">
                            {inq.inquiryCode}
                          </div>
                          <div className="type-body font-semibold text-[var(--text-primary)]">
                            {inq.buyerName || inq.buyerCompany || '—'}
                          </div>
                          <div className="type-caption text-[var(--text-secondary)]">
                            {inq.productName || '—'} ·{' '}
                            <span className="tabular-nums">
                              {formatInquiryQuantity(inq)}
                            </span>{' '}
                            {inq.incoterm ? `· ${inq.incoterm}` : ''}
                          </div>
                        </div>
                        {renderInquiryStatusBadge(inq)}
                      </div>
                      <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            setExpandedInquiryId(isExpanded ? null : inq.id)
                          }
                        >
                          <span>
                            {isExpanded ? copy.hideDetails : copy.viewDetails}
                          </span>
                          {isExpanded ? (
                            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          onClick={() => void onDeleteInquiry(inq.id)}
                          aria-label={copy.deleteInquiry}
                          className="h-8 w-8 text-[var(--text-muted)] hover:text-[var(--status-critical-fg)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      </div>
                      {isExpanded && (
                        <div className="rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-3">
                          {renderExpandedDetailContent(inq)}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
