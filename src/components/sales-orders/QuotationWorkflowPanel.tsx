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
import { StatusBadge } from '../ui/status-badge';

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
      className="space-y-4 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
    >
      {/* Code Price Computation */}
      <div className="space-y-3 border-b border-[var(--border-subtle)] pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Calculator className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />
            <h4 className="type-caption font-semibold text-[var(--text-primary)]">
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
            >
              <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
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
            className="rounded-[var(--radius-base)] border border-[var(--status-critical-border)] bg-[var(--status-critical-bg)] px-3 py-2 type-caption text-[var(--status-critical-fg)]"
          >
            {computeError}
          </div>
        )}

        {activeCalc && !pricingBlocked ? (
          <div
            data-testid={`price-breakdown-card-${inquiry.inquiryCode}`}
            className="space-y-3 rounded-[var(--radius-base)] border border-[var(--status-verified-border)] bg-[var(--status-verified-bg)] p-3 type-caption"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-[var(--text-primary)]">
                {copy.formulaAppliedLabel}:{' '}
                <span className="font-mono text-[var(--primary)]">{activeCalc.modeLabel}</span>
              </span>
              <span className="font-mono text-[var(--text-secondary)] tabular-nums">
                {activeCalc.incoterm} · {activeCalc.quantityValue}{' '}
                {activeCalc.quantityUnit} · {activeCalc.quoteCurrency}{' '}
                {activeCalc.unitBasis}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
                <div className="text-[11px] text-[var(--text-muted)]">
                  {copy.perUnitCostsLabel}
                </div>
                <div className="mt-0.5 font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                  {activeCalc.perUnitCostTotalQuoteCurr.toFixed(2)}{' '}
                  {activeCalc.quoteCurrency}
                </div>
              </div>
              <div className="rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
                <div className="text-[11px] text-[var(--text-muted)]">
                  {copy.fixedCostsLabel}
                </div>
                <div className="mt-0.5 font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                  {activeCalc.fixedCostTotalQuoteCurr.toFixed(2)}{' '}
                  {activeCalc.quoteCurrency}
                </div>
              </div>
              <div className="rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
                <div className="text-[11px] text-[var(--text-muted)]">
                  {copy.totalCostLabel}
                </div>
                <div className="mt-0.5 font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                  {activeCalc.totalCostQuoteCurr.toFixed(2)}{' '}
                  {activeCalc.quoteCurrency}
                </div>
              </div>
              <div className="rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
                <div className="text-[11px] text-[var(--text-muted)]">
                  {copy.unroundedTotalLabel}
                </div>
                <div className="mt-0.5 font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                  {activeCalc.unroundedTotalPrice.toFixed(2)}{' '}
                  {activeCalc.quoteCurrency}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div className="rounded-[var(--radius-base)] border border-[var(--primary)] bg-[var(--bg-surface)] p-2.5">
                <div className="text-[11px] text-[var(--text-muted)]">
                  {copy.authoritativeUnitPriceLabel}
                </div>
                <div className="mt-0.5 font-mono text-[14px] font-semibold tabular-nums text-[var(--primary)]">
                  {activeCalc.authoritativeUnitPrice.toFixed(4)}{' '}
                  {activeCalc.quoteCurrency} {activeCalc.unitBasis}
                </div>
                <div className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                  {copy.displayedUnitPriceLabel}:{' '}
                  {activeCalc.displayedUnitPrice.toFixed(2)}{' '}
                  {activeCalc.quoteCurrency}
                </div>
              </div>

              <div className="rounded-[var(--radius-base)] border border-[var(--primary)] bg-[var(--bg-surface)] p-2.5">
                <div className="text-[11px] text-[var(--text-muted)]">
                  {copy.reconciledTotalPriceLabel}
                </div>
                <div className="mt-0.5 font-mono text-[14px] font-semibold tabular-nums text-[var(--text-primary)]">
                  {activeCalc.reconciledTotalPrice.toFixed(2)}{' '}
                  {activeCalc.quoteCurrency}
                </div>
                <div className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                  {activeCalc.authoritativeUnitPrice.toFixed(4)} ×{' '}
                  {activeCalc.quantityValue}
                </div>
              </div>

              <div className="rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
                <div className="text-[11px] text-[var(--text-muted)]">
                  {copy.roundingAdjustmentLabel}
                </div>
                <div className="mt-0.5 font-mono text-[14px] font-semibold tabular-nums text-[var(--text-primary)]">
                  {activeCalc.roundingAdjustment >= 0 ? '+' : ''}
                  {activeCalc.roundingAdjustment.toFixed(2)}{' '}
                  {activeCalc.quoteCurrency}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-[var(--radius-base)] border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface-muted)] px-3 py-2.5 type-caption text-[var(--text-muted)]">
            {pricingBlocked
              ? `Blocked — complete missing inputs (${missingPricingInputs.join(', ')}) and save cost inputs before computing price.`
              : `Enter pricing rule & % above and press "${copy.computePriceButton}".`}
          </div>
        )}
      </div>

      {/* Quotation Draft & Consistency Check */}
      <div className="space-y-3 border-b border-[var(--border-subtle)] pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />
            <h4 className="type-caption font-semibold text-[var(--text-primary)]">
              {copy.quotationSectionTitle}
            </h4>
            {inquiry.quotationAiGenerated && (
              <span data-testid={`ai-generated-badge-${inquiry.inquiryCode}`}>
                <StatusBadge status="suggestion" label={copy.aiGeneratedDraftBadge} />
              </span>
            )}
          </div>

          {!isApproved && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={!hasCompletePrice || !aiEnabled || drafting || saving}
                title={!hasCompletePrice ? copy.draftDisabledBlockedReason : undefined}
                onClick={() => void handleDraftQuotation()}
                data-testid={`draft-quotation-btn-${inquiry.inquiryCode}`}
              >
                <Sparkles className="h-3.5 w-3.5 text-[var(--primary)]" aria-hidden="true" />
                <span>
                  {drafting ? copy.draftingQuotationLabel : copy.draftQuotationButton}
                </span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={!draftText.trim() || checkingConsistency || saving}
                onClick={() => void handleCheckConsistency()}
                data-testid={`check-consistency-btn-${inquiry.inquiryCode}`}
              >
                <ShieldCheck className="h-3.5 w-3.5 text-[var(--primary)]" aria-hidden="true" />
                <span>{copy.checkConsistencyButton}</span>
              </Button>
            </div>
          )}
        </div>

        {!hasCompletePrice && !isApproved && (
          <p className="type-caption text-[var(--text-muted)]">
            {copy.draftDisabledBlockedReason}
          </p>
        )}

        {draftPartialNotice && (
          <div className="rounded-[var(--radius-base)] border border-[var(--status-review-border)] bg-[var(--status-review-bg)] px-3 py-2 type-caption text-[var(--status-review-fg)]">
            {draftPartialNotice}
          </div>
        )}

        {draftFailure && (
          <div
            role="alert"
            data-testid={`draft-failure-alert-${inquiry.inquiryCode}`}
            className="space-y-2 rounded-[var(--radius-base)] border border-[var(--status-critical-border)] bg-[var(--status-critical-bg)] p-3 type-caption text-[var(--status-critical-fg)]"
          >
            <div>{draftFailure.message}</div>
            <div className="flex flex-wrap gap-2">
              {draftFailure.recoveryAction === 'check_existing' && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={recoveringDraft}
                  onClick={() => void handleRecoverDraft('check_existing')}
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{assistantCopy.checkStatusButton}</span>
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={recoveringDraft}
                onClick={() => void handleRecoverDraft('new_attempt')}
              >
                <span>{assistantCopy.tryAgainButton}</span>
              </Button>
            </div>
          </div>
        )}

        {draftNotice && (
          <div className="rounded-[var(--radius-base)] border border-[var(--status-verified-border)] bg-[var(--status-verified-bg)] px-3 py-2 type-caption text-[var(--status-verified-fg)]">
            {draftNotice}
          </div>
        )}

        {isApproved ? (
          <div
            data-testid={`approved-draft-readonly-${inquiry.inquiryCode}`}
            className="rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-3 type-body whitespace-pre-wrap text-[var(--text-primary)]"
          >
            {inquiry.approvedSnapshot?.draftText || inquiry.quotationDraftText}
          </div>
        ) : (
          <div className="space-y-2">
            <label
              htmlFor={`quotation-draft-textarea-${inquiry.inquiryCode}`}
              className="block type-caption font-semibold text-[var(--text-secondary)]"
            >
              {copy.quotationTextLabel}
            </label>
            <textarea
              id={`quotation-draft-textarea-${inquiry.inquiryCode}`}
              rows={5}
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              data-testid={`quotation-draft-textarea-${inquiry.inquiryCode}`}
              placeholder="Generate an AI-assisted draft from computed figures or enter your quotation text directly..."
              className="w-full rounded-[var(--radius-base)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            />
            <div className="flex justify-end">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={savingDraft || saving}
                onClick={() => void handleSaveDraftText()}
                data-testid={`save-quotation-draft-btn-${inquiry.inquiryCode}`}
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
            className="space-y-2 rounded-[var(--radius-base)] border border-[var(--status-review-border)] bg-[var(--status-review-bg)] p-3 type-caption text-[var(--status-review-fg)]"
          >
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{copy.consistencyIssuesTitle}</span>
            </div>
            <div className="space-y-2">
              {visibleIssues.map((issue) => (
                <div
                  key={issue.id}
                  className="space-y-1.5 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 text-[var(--text-primary)]"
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

      {/* Quotation Approval, Immutable Snapshot & Version History */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {isApproved ? (
              <Lock className="h-4 w-4 text-[var(--status-verified-fg)]" aria-hidden="true" />
            ) : (
              <FileCheck2 className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />
            )}
            <h4 className="type-caption font-semibold text-[var(--text-primary)] tabular-nums">
              {copy.approvalSectionTitle} · v{inquiry.activeQuotationVersion || 1}
            </h4>
          </div>

          <div data-testid={`quotation-version-status-${inquiry.inquiryCode}`}>
            <StatusBadge
              status={isApproved ? 'verified' : 'unknown'}
              label={isApproved ? copy.statusApprovedLabel : copy.statusDraftLabel}
            />
          </div>
        </div>

        <p className="type-caption text-[var(--text-muted)]">
          {copy.prototypeApprovalNotice}
        </p>

        {approvalError && (
          <div
            role="alert"
            className="rounded-[var(--radius-base)] border border-[var(--status-critical-border)] bg-[var(--status-critical-bg)] px-3 py-2 type-caption text-[var(--status-critical-fg)]"
          >
            {approvalError}
          </div>
        )}

        {!isApproved ? (
          <div className="space-y-2">
            {approveBlockedReason && (
              <div className="type-caption text-[var(--status-review-fg)]">
                {approveBlockedReason}
              </div>
            )}

            {!confirmingApproval ? (
              <Button
                type="button"
                size="sm"
                variant="primary"
                disabled={Boolean(approveBlockedReason) || approving || saving}
                onClick={() => setConfirmingApproval(true)}
                data-testid={`approve-quotation-btn-${inquiry.inquiryCode}`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{copy.approveButton}</span>
              </Button>
            ) : (
              <div
                data-testid={`approve-confirm-box-${inquiry.inquiryCode}`}
                className="space-y-2 rounded-[var(--radius-base)] border border-[var(--primary-tint-border)] bg-[var(--primary-tint)] p-3 type-caption text-[var(--text-primary)]"
              >
                <div className="font-semibold">{copy.approveConfirmTitle}</div>
                <p className="text-[var(--text-secondary)]">
                  {copy.approveConfirmMessage.replace(
                    '{version}',
                    String(inquiry.activeQuotationVersion || 1)
                  )}
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    disabled={approving}
                    onClick={() => void handleConfirmApprove()}
                    data-testid={`confirm-approve-quotation-btn-${inquiry.inquiryCode}`}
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
                  >
                    <span>{copy.cancelApprovalAction}</span>
                  </Button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-base)] border border-[var(--status-verified-border)] bg-[var(--status-verified-bg)] p-3 type-caption text-[var(--status-verified-fg)]">
              <span>{copy.readOnlySnapshotNotice}</span>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={creatingVersion}
                onClick={() => void handleCreateNewVersion()}
                data-testid={`create-new-version-btn-${inquiry.inquiryCode}`}
              >
                <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{copy.createNewVersionButton}</span>
              </Button>
            </div>

            {inquiry.approvedSnapshot && (
              <div
                data-testid={`approved-snapshot-card-${inquiry.inquiryCode}`}
                className="space-y-2 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-3 type-caption"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-[var(--text-primary)]">
                  <span className="tabular-nums">
                    {copy.approvedSnapshotTitle} · v
                    {inquiry.approvedSnapshot.version}
                  </span>
                  <span className="font-mono font-normal tabular-nums text-[var(--text-muted)]">
                    {new Date(inquiry.approvedSnapshot.approvedAt).toLocaleString()}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <div>
                    <span className="text-[var(--text-muted)]">Item: </span>
                    <span className="font-semibold text-[var(--text-primary)]">
                      {inquiry.approvedSnapshot.offeredItem.product} /{' '}
                      {inquiry.approvedSnapshot.offeredItem.variety}
                    </span>
                  </div>
                  <div>
                    <span className="text-[var(--text-muted)]">Quantity: </span>
                    <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                      {inquiry.approvedSnapshot.quantityValue}{' '}
                      {inquiry.approvedSnapshot.quantityUnit}
                    </span>
                  </div>
                  <div>
                    <span className="text-[var(--text-muted)]">Incoterm: </span>
                    <span className="font-mono font-semibold text-[var(--text-primary)]">
                      {inquiry.approvedSnapshot.incoterm}
                    </span>
                  </div>
                  <div>
                    <span className="text-[var(--text-muted)]">Approved Total: </span>
                    <span className="font-mono font-semibold tabular-nums text-[var(--status-verified-fg)]">
                      {inquiry.approvedSnapshot.calculation.reconciledTotalPrice.toFixed(2)}{' '}
                      {inquiry.approvedSnapshot.calculation.quoteCurrency}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Version History Viewer */}
        {versions.length > 0 && (
          <div
            data-testid={`quotation-version-history-${inquiry.inquiryCode}`}
            className="space-y-2 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-3"
          >
            <div className="flex items-center gap-1.5 type-caption font-semibold text-[var(--text-primary)]">
              <History className="h-3.5 w-3.5 text-[var(--primary)]" aria-hidden="true" />
              <span>{copy.versionHistoryTitle}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {versions.map((ver) => {
                const isSelected = inspectedVersionNumber === ver.version;
                return (
                  <Button
                    key={ver.version}
                    type="button"
                    size="sm"
                    variant={isSelected ? 'secondary' : 'ghost'}
                    onClick={() =>
                      setInspectedVersionNumber((prev) =>
                        prev === ver.version ? null : ver.version
                      )
                    }
                    className={
                      isSelected
                        ? 'border-[var(--primary-tint-border)] bg-[var(--primary-tint)] text-[var(--primary)] tabular-nums'
                        : 'tabular-nums'
                    }
                  >
                    v{ver.version} · {ver.status === 'approved' ? 'Approved' : 'Draft'}
                    {ver.calculation
                      ? ` (${ver.calculation.reconciledTotalPrice.toFixed(2)} ${ver.calculation.quoteCurrency})`
                      : ''}
                  </Button>
                );
              })}
            </div>

            {inspectedVersion && (
              <div
                data-testid={`inspected-version-detail-v${inspectedVersion.version}`}
                className="space-y-1.5 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 type-caption"
              >
                <div className="font-semibold text-[var(--text-primary)] tabular-nums">
                  v{inspectedVersion.version} ({inspectedVersion.status}) — Read-Only View
                </div>
                {inspectedVersion.snapshot ? (
                  <div className="space-y-1">
                    <div>
                      <span className="text-[var(--text-muted)]">Snapshot Total: </span>
                      <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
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
                    <div className="whitespace-pre-wrap text-[var(--text-secondary)]">
                      {inspectedVersion.snapshot.draftText}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <div>
                      <span className="text-[var(--text-muted)]">Quantity / Term: </span>
                      <span className="tabular-nums text-[var(--text-primary)]">
                        {inspectedVersion.quantityValue ?? '—'}{' '}
                        {inspectedVersion.quantityUnit} ·{' '}
                        {inspectedVersion.incoterm || '—'}
                      </span>
                    </div>
                    {inspectedVersion.draftText && (
                      <div className="whitespace-pre-wrap text-[var(--text-secondary)]">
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
