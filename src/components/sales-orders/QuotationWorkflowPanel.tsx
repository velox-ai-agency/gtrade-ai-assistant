import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  FileCheck2,
  FileText,
  History,
  Lock,
  PlusCircle,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { getTranslations } from '../../i18n';
import {
  approveQuotationRequest,
  checkQuotationConsistencyRequest,
  computeInquiryPriceRequest,
  createNewQuotationVersionRequest,
  draftQuotationRequest,
  saveQuotationDraftRequest,
} from '../../services/companyOnboardingService';
import {
  checkHermesOperationStatusRequest,
  retryHermesOperationRequest,
} from '../../services/hermesStatusService';
import {
  BuyerInquiryRecord,
  QuotationConsistencyIssue,
  QuotationVersionRecord,
} from '../../types/companyOnboarding';
import { Locale } from '../../types/domain';
import { DataClassificationMode } from '../../types/hermes';
import { Button } from '../ui/button';

interface QuotationWorkflowPanelProps {
  locale: Locale;
  inquiry: BuyerInquiryRecord;
  dataScope: DataClassificationMode;
  saving: boolean;
  aiEnabled: boolean;
  pricingBlocked: boolean;
  missingPricingInputs: string[];
  onInquiryUpdated: (updated: BuyerInquiryRecord) => void;
}

export function QuotationWorkflowPanel({
  locale,
  inquiry,
  dataScope,
  saving,
  aiEnabled,
  pricingBlocked,
  missingPricingInputs,
  onInquiryUpdated,
}: QuotationWorkflowPanelProps) {
  const t = getTranslations(locale);
  const copy = t.salesInquiries;
  const assistantCopy = t.hermesAssistant;

  const isApproved = inquiry.status === 'approved';
  const [computing, setComputing] = useState(false);
  const [computeError, setComputeError] = useState<string | null>(null);

  const [draftText, setDraftText] = useState(inquiry.quotationDraftText || '');
  const [drafting, setDrafting] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [checkingConsistency, setCheckingConsistency] = useState(false);
  const [draftNotice, setDraftNotice] = useState<string | null>(null);
  const [draftPartialNotice, setDraftPartialNotice] = useState<string | null>(null);
  const [draftFailure, setDraftFailure] = useState<{
    operationId?: string;
    recoveryAction?: 'check_existing' | 'new_attempt' | 'none';
    message: string;
  } | null>(null);
  const [recoveringDraft, setRecoveringDraft] = useState(false);

  const [dismissedIssueIds, setDismissedIssueIds] = useState<Set<string>>(
    () => new Set()
  );

  const [confirmingApproval, setConfirmingApproval] = useState(false);
  const [approving, setApproving] = useState(false);
  const [creatingVersion, setCreatingVersion] = useState(false);
  const [approvalError, setApprovalError] = useState<string | null>(null);

  const [inspectedVersionNumber, setInspectedVersionNumber] = useState<number | null>(
    null
  );

  useEffect(() => {
    setDraftText(inquiry.quotationDraftText || '');
    setConfirmingApproval(false);
    setApprovalError(null);
    setComputeError(null);
  }, [inquiry.id, inquiry.quotationDraftText, inquiry.activeQuotationVersion]);

  const versions = Array.isArray(inquiry.quotationVersions)
    ? inquiry.quotationVersions
    : [];
  const inspectedVersion: QuotationVersionRecord | null =
    inspectedVersionNumber !== null
      ? versions.find((v) => v.version === inspectedVersionNumber) ?? null
      : null;

  const activeCalc = inquiry.quotationCalculation;
  const hasCompletePrice = Boolean(activeCalc && !pricingBlocked);

  const handleComputePrice = async () => {
    if (isApproved || computing) return;
    setComputing(true);
    setComputeError(null);
    try {
      const res = await computeInquiryPriceRequest(inquiry.id);
      onInquiryUpdated(res.inquiry);
    } catch (err) {
      setComputeError(
        err instanceof Error ? err.message : 'Unable to compute price.'
      );
    } finally {
      setComputing(false);
    }
  };

  const handleDraftQuotation = async () => {
    if (!hasCompletePrice || isApproved || drafting || !aiEnabled) return;
    setDrafting(true);
    setDraftFailure(null);
    setDraftPartialNotice(null);
    setDraftNotice(null);
    const preOpId = `op-quote-${Date.now()}`;
    try {
      const res = await draftQuotationRequest({
        inquiryId: inquiry.id,
        operationId: preOpId,
        dataScope,
      });
      if (res.inquiry) {
        onInquiryUpdated(res.inquiry);
      }
      if (res.isPartial && res.partialNotice) {
        setDraftPartialNotice(res.partialNotice);
      }
    } catch (err) {
      const e = err as Error & {
        operationId?: string;
        recoveryAction?: 'check_existing' | 'new_attempt' | 'none';
      };
      // Preserves any existing draftText cleanly!
      setDraftFailure({
        operationId: e.operationId || preOpId,
        recoveryAction: e.recoveryAction || 'new_attempt',
        message: e.message || assistantCopy.statusUnavailable,
      });
    } finally {
      setDrafting(false);
    }
  };

  const handleRecoverDraft = async (mode: 'check_existing' | 'new_attempt') => {
    if (!draftFailure?.operationId || recoveringDraft) return;
    setRecoveringDraft(true);
    try {
      const res =
        mode === 'check_existing'
          ? await checkHermesOperationStatusRequest<{ inquiry?: BuyerInquiryRecord }>(
              draftFailure.operationId
            )
          : await retryHermesOperationRequest<{ inquiry?: BuyerInquiryRecord }>(
              draftFailure.operationId
            );
      if ('stillRunning' in res && res.stillRunning) {
        setDraftNotice(assistantCopy.stillRunningNotice);
        return;
      }
      if (res.inquiry) {
        onInquiryUpdated(res.inquiry);
        setDraftFailure(null);
      }
    } catch (err) {
      const e = err as Error & {
        operationId?: string;
        recoveryAction?: 'check_existing' | 'new_attempt' | 'none';
      };
      setDraftFailure({
        operationId: e.operationId || draftFailure.operationId,
        recoveryAction: e.recoveryAction || 'new_attempt',
        message: e.message || assistantCopy.statusUnavailable,
      });
    } finally {
      setRecoveringDraft(false);
    }
  };

  const handleSaveDraftText = async () => {
    if (isApproved || savingDraft) return;
    setSavingDraft(true);
    setDraftNotice(null);
    try {
      const res = await saveQuotationDraftRequest(inquiry.id, draftText, {
        source: 'manual_edit',
      });
      onInquiryUpdated(res.inquiry);
      setDraftNotice('Draft saved.');
    } catch (err) {
      setApprovalError(
        err instanceof Error ? err.message : 'Unable to save draft text.'
      );
    } finally {
      setSavingDraft(false);
    }
  };

  const handleCheckConsistency = async () => {
    if (checkingConsistency) return;
    setCheckingConsistency(true);
    setDraftNotice(null);
    try {
      // Save latest unsaved text first if editable and changed
      if (!isApproved && draftText.trim() !== (inquiry.quotationDraftText || '').trim()) {
        await saveQuotationDraftRequest(inquiry.id, draftText, {
          source: 'manual_edit',
        });
      }
      const res = await checkQuotationConsistencyRequest(inquiry.id);
      onInquiryUpdated(res.inquiry);
      setDismissedIssueIds(new Set());
    } catch (err) {
      setApprovalError(
        err instanceof Error ? err.message : 'Unable to check consistency.'
      );
    } finally {
      setCheckingConsistency(false);
    }
  };

  const handleApplyConsistencyProposal = async (issue: QuotationConsistencyIssue) => {
    if (!issue.proposal || isApproved || savingDraft) return;
    setSavingDraft(true);
    try {
      const res = await saveQuotationDraftRequest(
        inquiry.id,
        issue.proposal.proposedValue,
        { source: 'assistant_proposal' }
      );
      onInquiryUpdated(res.inquiry);
      setDraftText(res.inquiry.quotationDraftText);
    } catch (err) {
      setApprovalError(
        err instanceof Error ? err.message : 'Unable to apply consistency fix.'
      );
    } finally {
      setSavingDraft(false);
    }
  };

  const handleConfirmApprove = async () => {
    if (approving || isApproved) return;
    setApproving(true);
    setApprovalError(null);
    try {
      // Save any pending manual draft edit before locking snapshot
      if (draftText.trim() !== (inquiry.quotationDraftText || '').trim()) {
        await saveQuotationDraftRequest(inquiry.id, draftText, {
          source: 'manual_edit',
        });
      }
      const res = await approveQuotationRequest(inquiry.id);
      onInquiryUpdated(res.inquiry);
      setConfirmingApproval(false);
    } catch (err) {
      setApprovalError(
        err instanceof Error ? err.message : 'Unable to approve quotation.'
      );
    } finally {
      setApproving(false);
    }
  };

  const handleCreateNewVersion = async () => {
    if (creatingVersion) return;
    setCreatingVersion(true);
    setApprovalError(null);
    try {
      const res = await createNewQuotationVersionRequest(inquiry.id);
      setInspectedVersionNumber(null);
      onInquiryUpdated(res.inquiry);
    } catch (err) {
      setApprovalError(
        err instanceof Error ? err.message : 'Unable to create new version.'
      );
    } finally {
      setCreatingVersion(false);
    }
  };

  const visibleIssues = (inquiry.quotationConsistencyIssues ?? []).filter(
    (issue) => !dismissedIssueIds.has(issue.id)
  );

  const approveBlockedReason = !inquiry.offeredItem
    ? 'Select an offered item first.'
    : !hasCompletePrice
      ? 'Compute a complete price first.'
      : !draftText.trim()
        ? 'Enter or generate quotation text before approving.'
        : null;

  return (
    <div
      data-testid={`quotation-workflow-panel-${inquiry.inquiryCode}`}
      className="space-y-4 rounded-md border border-[#CBD5E1] bg-white p-4"
    >
      {/* US-2.3: Server-Side Code Price Computation & Breakdown */}
      <div className="space-y-3 border-b border-[#E2E8F0] pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Calculator className="h-4 w-4 text-[#0F2942]" />
            <h4 className="text-xs font-bold text-[#0F172A]">
              {copy.breakdownSectionTitle}
            </h4>
          </div>

          {!isApproved && (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={computing || saving}
              onClick={() => void handleComputePrice()}
              data-testid={`compute-price-btn-${inquiry.inquiryCode}`}
              className="h-7 px-3 text-[11px]"
            >
              <Calculator className="h-3 w-3" />
              <span>
                {computing ? copy.computingPriceLabel : copy.computePriceButton}
              </span>
            </Button>
          )}
        </div>

        {computeError && (
          <div
            role="alert"
            data-testid={`compute-price-error-${inquiry.inquiryCode}`}
            className="rounded border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B]"
          >
            {computeError}
          </div>
        )}

        {activeCalc && !pricingBlocked ? (
          <div
            data-testid={`price-breakdown-card-${inquiry.inquiryCode}`}
            className="rounded-md border border-[#99F6E4] bg-[#F0FDFA] p-3 space-y-2.5 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-[#0F2942]">
                {copy.formulaAppliedLabel}:{' '}
                <span className="font-mono text-[#0D9488]">{activeCalc.modeLabel}</span>
              </span>
              <span className="font-mono text-[11px] text-[#334155]">
                {activeCalc.incoterm} · {activeCalc.quantityValue}{' '}
                {activeCalc.quantityUnit} · {activeCalc.quoteCurrency}{' '}
                {activeCalc.unitBasis}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded border border-[#CCFBF1] bg-white p-2">
                <div className="text-[10px] text-[#64748B]">
                  {copy.perUnitCostsLabel}
                </div>
                <div className="mt-0.5 font-mono font-bold tabular-nums text-[#0F172A]">
                  {activeCalc.perUnitCostTotalQuoteCurr.toFixed(2)}{' '}
                  {activeCalc.quoteCurrency}
                </div>
              </div>
              <div className="rounded border border-[#CCFBF1] bg-white p-2">
                <div className="text-[10px] text-[#64748B]">
                  {copy.fixedCostsLabel}
                </div>
                <div className="mt-0.5 font-mono font-bold tabular-nums text-[#0F172A]">
                  {activeCalc.fixedCostTotalQuoteCurr.toFixed(2)}{' '}
                  {activeCalc.quoteCurrency}
                </div>
              </div>
              <div className="rounded border border-[#CCFBF1] bg-white p-2">
                <div className="text-[10px] text-[#64748B]">
                  {copy.totalCostLabel}
                </div>
                <div className="mt-0.5 font-mono font-bold tabular-nums text-[#0F172A]">
                  {activeCalc.totalCostQuoteCurr.toFixed(2)}{' '}
                  {activeCalc.quoteCurrency}
                </div>
              </div>
              <div className="rounded border border-[#CCFBF1] bg-white p-2">
                <div className="text-[10px] text-[#64748B]">
                  {copy.unroundedTotalLabel}
                </div>
                <div className="mt-0.5 font-mono font-bold tabular-nums text-[#0F172A]">
                  {activeCalc.unroundedTotalPrice.toFixed(2)}{' '}
                  {activeCalc.quoteCurrency}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div className="rounded border border-[#0D9488] bg-white p-2.5">
                <div className="text-[10px] text-[#64748B]">
                  {copy.authoritativeUnitPriceLabel}
                </div>
                <div className="mt-0.5 font-mono text-sm font-bold tabular-nums text-[#0D9488]">
                  {activeCalc.authoritativeUnitPrice.toFixed(4)}{' '}
                  {activeCalc.quoteCurrency} {activeCalc.unitBasis}
                </div>
                <div className="text-[10px] font-mono text-[#64748B]">
                  {copy.displayedUnitPriceLabel}:{' '}
                  {activeCalc.displayedUnitPrice.toFixed(2)}{' '}
                  {activeCalc.quoteCurrency}
                </div>
              </div>

              <div className="rounded border border-[#0D9488] bg-white p-2.5">
                <div className="text-[10px] text-[#64748B]">
                  {copy.reconciledTotalPriceLabel}
                </div>
                <div className="mt-0.5 font-mono text-sm font-bold tabular-nums text-[#0F2942]">
                  {activeCalc.reconciledTotalPrice.toFixed(2)}{' '}
                  {activeCalc.quoteCurrency}
                </div>
                <div className="text-[10px] font-mono text-[#64748B]">
                  {activeCalc.authoritativeUnitPrice.toFixed(4)} ×{' '}
                  {activeCalc.quantityValue}
                </div>
              </div>

              <div className="rounded border border-[#CCFBF1] bg-white p-2.5">
                <div className="text-[10px] text-[#64748B]">
                  {copy.roundingAdjustmentLabel}
                </div>
                <div className="mt-0.5 font-mono text-sm font-bold tabular-nums text-[#0F172A]">
                  {activeCalc.roundingAdjustment >= 0 ? '+' : ''}
                  {activeCalc.roundingAdjustment.toFixed(2)}{' '}
                  {activeCalc.quoteCurrency}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2.5 text-xs text-[#64748B]">
            {pricingBlocked
              ? `Blocked — complete missing inputs (${missingPricingInputs.join(', ')}) and save cost inputs before computing price.`
              : `Enter pricing rule & % above and press "${copy.computePriceButton}".`}
          </div>
        )}
      </div>

      {/* US-2.4: Quotation Draft & Advisory Consistency Check */}
      <div className="space-y-3 border-b border-[#E2E8F0] pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-[#0F2942]" />
            <h4 className="text-xs font-bold text-[#0F172A]">
              {copy.quotationSectionTitle}
            </h4>
            {inquiry.quotationAiGenerated && (
              <span
                data-testid={`ai-generated-badge-${inquiry.inquiryCode}`}
                className="rounded border border-[#99F6E4] bg-[#F0FDFA] px-2 py-0.5 text-[10px] font-bold text-[#0D9488]"
              >
                {copy.aiGeneratedDraftBadge}
              </span>
            )}
          </div>

          {!isApproved && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!hasCompletePrice || !aiEnabled || drafting || saving}
                title={!hasCompletePrice ? copy.draftDisabledBlockedReason : undefined}
                onClick={() => void handleDraftQuotation()}
                data-testid={`draft-quotation-btn-${inquiry.inquiryCode}`}
                className="h-7 px-2.5 text-[11px]"
              >
                <Sparkles className="h-3 w-3 text-[#0D9488]" />
                <span>
                  {drafting ? copy.draftingQuotationLabel : copy.draftQuotationButton}
                </span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!draftText.trim() || checkingConsistency || saving}
                onClick={() => void handleCheckConsistency()}
                data-testid={`check-consistency-btn-${inquiry.inquiryCode}`}
                className="h-7 px-2.5 text-[11px]"
              >
                <ShieldCheck className="h-3 w-3 text-[#0F2942]" />
                <span>{copy.checkConsistencyButton}</span>
              </Button>
            </div>
          )}
        </div>

        {!hasCompletePrice && !isApproved && (
          <p className="text-[11px] text-[#64748B]">
            {copy.draftDisabledBlockedReason}
          </p>
        )}

        {draftPartialNotice && (
          <div className="rounded border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-xs text-[#92400E]">
            {draftPartialNotice}
          </div>
        )}

        {draftFailure && (
          <div
            role="alert"
            data-testid={`draft-failure-alert-${inquiry.inquiryCode}`}
            className="rounded border border-[#FECACA] bg-[#FEF2F2] p-2.5 text-xs text-[#991B1B] space-y-2"
          >
            <div>{draftFailure.message}</div>
            <div className="flex flex-wrap gap-2">
              {draftFailure.recoveryAction === 'check_existing' && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={recoveringDraft}
                  onClick={() => void handleRecoverDraft('check_existing')}
                  className="h-7 bg-white px-2.5 text-[11px]"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>{assistantCopy.checkStatusButton}</span>
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={recoveringDraft}
                onClick={() => void handleRecoverDraft('new_attempt')}
                className="h-7 bg-white px-2.5 text-[11px]"
              >
                <span>{assistantCopy.tryAgainButton}</span>
              </Button>
            </div>
          </div>
        )}

        {draftNotice && (
          <div className="rounded border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-1.5 text-xs text-[#065F46]">
            {draftNotice}
          </div>
        )}

        {isApproved ? (
          <div
            data-testid={`approved-draft-readonly-${inquiry.inquiryCode}`}
            className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs whitespace-pre-wrap text-[#0F172A] leading-relaxed"
          >
            {inquiry.approvedSnapshot?.draftText || inquiry.quotationDraftText}
          </div>
        ) : (
          <div className="space-y-2">
            <label className="block text-[11px] font-semibold text-[#334155]">
              {copy.quotationTextLabel}
            </label>
            <textarea
              rows={5}
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              data-testid={`quotation-draft-textarea-${inquiry.inquiryCode}`}
              placeholder="Generate an AI-assisted draft from computed figures or enter your quotation text directly..."
              className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
            />
            <div className="flex justify-end">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={savingDraft || saving}
                onClick={() => void handleSaveDraftText()}
                data-testid={`save-quotation-draft-btn-${inquiry.inquiryCode}`}
                className="h-7 px-3 text-[11px]"
              >
                <span>{copy.saveQuotationDraftButton}</span>
              </Button>
            </div>
          </div>
        )}

        {/* Advisory Consistency Issues */}
        {visibleIssues.length > 0 && (
          <div
            data-testid={`consistency-issues-box-${inquiry.inquiryCode}`}
            className="space-y-2 rounded-md border border-[#FCD34D] bg-[#FFFBEB] p-3 text-xs text-[#92400E]"
          >
            <div className="flex items-center gap-1.5 font-bold">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#D97706]" />
              <span>{copy.consistencyIssuesTitle}</span>
            </div>
            <div className="space-y-2">
              {visibleIssues.map((issue) => (
                <div
                  key={issue.id}
                  className="rounded border border-[#FDE68A] bg-white p-2.5 text-[11px] text-[#0F172A] space-y-1.5"
                >
                  <div>{issue.message}</div>
                  {issue.proposal && !isApproved && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={savingDraft}
                        onClick={() => void handleApplyConsistencyProposal(issue)}
                        data-testid={`apply-consistency-fix-${issue.id}`}
                        className="h-6 px-2.5 text-[10px]"
                      >
                        {copy.applyFixButton}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          setDismissedIssueIds((prev) => new Set(prev).add(issue.id))
                        }
                        className="h-6 px-2 text-[10px]"
                      >
                        {copy.dismissIssueButton}
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* US-2.5: Quotation Approval, Immutable Snapshot, & Version History */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {isApproved ? (
              <Lock className="h-4 w-4 text-[#065F46]" />
            ) : (
              <FileCheck2 className="h-4 w-4 text-[#0F2942]" />
            )}
            <h4 className="text-xs font-bold text-[#0F172A]">
              {copy.approvalSectionTitle} · v{inquiry.activeQuotationVersion || 1}
            </h4>
          </div>

          <span
            data-testid={`quotation-version-status-${inquiry.inquiryCode}`}
            className={
              isApproved
                ? 'rounded border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-bold text-[#065F46]'
                : 'rounded border border-[#CBD5E1] bg-[#F8FAFC] px-2 py-0.5 text-[10px] font-bold text-[#334155]'
            }
          >
            {isApproved ? copy.statusApprovedLabel : copy.statusDraftLabel}
          </span>
        </div>

        <p className="text-[11px] text-[#64748B]">{copy.prototypeApprovalNotice}</p>

        {approvalError && (
          <div
            role="alert"
            className="rounded border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B]"
          >
            {approvalError}
          </div>
        )}

        {!isApproved ? (
          <div className="space-y-2">
            {approveBlockedReason && (
              <div className="text-[11px] text-[#92400E]">
                {approveBlockedReason}
              </div>
            )}

            {!confirmingApproval ? (
              <Button
                type="button"
                size="sm"
                variant="default"
                disabled={Boolean(approveBlockedReason) || approving || saving}
                onClick={() => setConfirmingApproval(true)}
                data-testid={`approve-quotation-btn-${inquiry.inquiryCode}`}
                className="h-8 px-3 text-xs"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{copy.approveButton}</span>
              </Button>
            ) : (
              <div
                data-testid={`approve-confirm-box-${inquiry.inquiryCode}`}
                className="rounded-md border border-[#0D9488] bg-[#F0FDFA] p-3 text-xs text-[#0F2942] space-y-2"
              >
                <div className="font-bold">{copy.approveConfirmTitle}</div>
                <p>
                  {copy.approveConfirmMessage.replace(
                    '{version}',
                    String(inquiry.activeQuotationVersion || 1)
                  )}
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={approving}
                    onClick={() => void handleConfirmApprove()}
                    data-testid={`confirm-approve-quotation-btn-${inquiry.inquiryCode}`}
                    className="h-7 px-3 text-[11px]"
                  >
                    <span>{copy.approveConfirmAction}</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={approving}
                    onClick={() => setConfirmingApproval(false)}
                    data-testid={`cancel-approve-quotation-btn-${inquiry.inquiryCode}`}
                    className="h-7 px-2.5 text-[11px]"
                  >
                    <span>{copy.cancelApprovalAction}</span>
                  </Button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#A7F3D0] bg-[#ECFDF5] p-3 text-xs text-[#065F46]">
              <span>{copy.readOnlySnapshotNotice}</span>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={creatingVersion}
                onClick={() => void handleCreateNewVersion()}
                data-testid={`create-new-version-btn-${inquiry.inquiryCode}`}
                className="h-7 px-3 text-[11px]"
              >
                <PlusCircle className="h-3.5 w-3.5" />
                <span>{copy.createNewVersionButton}</span>
              </Button>
            </div>

            {inquiry.approvedSnapshot && (
              <div
                data-testid={`approved-snapshot-card-${inquiry.inquiryCode}`}
                className="rounded-md border border-[#CBD5E1] bg-[#F8FAFC] p-3 text-xs space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 font-bold text-[#0F2942]">
                  <span>
                    {copy.approvedSnapshotTitle} · v
                    {inquiry.approvedSnapshot.version}
                  </span>
                  <span className="font-mono text-[11px] font-normal text-[#475569]">
                    {new Date(inquiry.approvedSnapshot.approvedAt).toLocaleString()}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 text-[11px]">
                  <div>
                    <span className="text-[#64748B]">Item: </span>
                    <span className="font-semibold">
                      {inquiry.approvedSnapshot.offeredItem.product} /{' '}
                      {inquiry.approvedSnapshot.offeredItem.variety}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#64748B]">Quantity: </span>
                    <span className="font-mono font-semibold">
                      {inquiry.approvedSnapshot.quantityValue}{' '}
                      {inquiry.approvedSnapshot.quantityUnit}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#64748B]">Incoterm: </span>
                    <span className="font-mono font-semibold">
                      {inquiry.approvedSnapshot.incoterm}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#64748B]">Approved Total: </span>
                    <span className="font-mono font-bold text-[#065F46]">
                      {inquiry.approvedSnapshot.calculation.reconciledTotalPrice.toFixed(2)}{' '}
                      {inquiry.approvedSnapshot.calculation.quoteCurrency}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Version History Viewer (US-2.5 / US-2.6) */}
        {versions.length > 0 && (
          <div
            data-testid={`quotation-version-history-${inquiry.inquiryCode}`}
            className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-2"
          >
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#0F2942]">
              <History className="h-3.5 w-3.5" />
              <span>{copy.versionHistoryTitle}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {versions.map((ver) => {
                const isSelected = inspectedVersionNumber === ver.version;
                return (
                  <button
                    key={ver.version}
                    type="button"
                    onClick={() =>
                      setInspectedVersionNumber((prev) =>
                        prev === ver.version ? null : ver.version
                      )
                    }
                    className={`rounded border px-2 py-1 text-[11px] font-medium ${
                      isSelected
                        ? 'border-[#0D9488] bg-[#F0FDFA] text-[#0F2942]'
                        : 'border-[#CBD5E1] bg-white text-[#334155]'
                    }`}
                  >
                    v{ver.version} ·{' '}
                    {ver.status === 'approved' ? 'Approved' : 'Draft'}
                    {ver.calculation
                      ? ` (${ver.calculation.reconciledTotalPrice.toFixed(2)} ${ver.calculation.quoteCurrency})`
                      : ''}
                  </button>
                );
              })}
            </div>

            {inspectedVersion && (
              <div
                data-testid={`inspected-version-detail-v${inspectedVersion.version}`}
                className="rounded border border-[#CBD5E1] bg-white p-2.5 text-[11px] space-y-1.5"
              >
                <div className="font-bold text-[#0F2942]">
                  v{inspectedVersion.version} ({inspectedVersion.status}) — Read-Only View
                </div>
                {inspectedVersion.snapshot ? (
                  <div className="space-y-1">
                    <div>
                      <span className="text-[#64748B]">Snapshot Total: </span>
                      <span className="font-mono font-bold">
                        {inspectedVersion.snapshot.calculation.reconciledTotalPrice.toFixed(
                          2
                        )}{' '}
                        {inspectedVersion.snapshot.calculation.quoteCurrency} (
                        {inspectedVersion.snapshot.calculation.authoritativeUnitPrice.toFixed(
                          4
                        )}{' '}
                        {inspectedVersion.snapshot.calculation.unitBasis},{' '}
                        {inspectedVersion.snapshot.calculation.modeLabel})
                      </span>
                    </div>
                    <div className="whitespace-pre-wrap text-[#334155]">
                      {inspectedVersion.snapshot.draftText}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <div>
                      <span className="text-[#64748B]">Quantity / Term: </span>
                      {inspectedVersion.quantityValue ?? '—'}{' '}
                      {inspectedVersion.quantityUnit} ·{' '}
                      {inspectedVersion.incoterm || '—'}
                    </div>
                    {inspectedVersion.draftText && (
                      <div className="whitespace-pre-wrap text-[#334155]">
                        {inspectedVersion.draftText}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
