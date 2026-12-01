import * as React from 'react';
import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  Clock,
  Edit3,
  HelpCircle,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { getTranslations } from '../../i18n';
import {
  countCompletedSteps,
  getNextStepAfter,
  getPreviousStepBefore,
  isUnknownAnswerText,
  ONBOARDING_QUESTION_STEPS,
  SaveCompanyDraftPatch,
  StagedEditPatchPayload,
} from '../../services/companyOnboardingService';
import { requestScreenHint } from '../../services/hermesStatusService';
import {
  CompanyOnboardingProfile,
  OnboardingStepId,
  ProductDraftEntry,
} from '../../types/companyOnboarding';
import { Locale } from '../../types/domain';
import {
  DataClassificationMode,
  HermesStatusPayload,
  ScopedRecordRef,
} from '../../types/hermes';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Input } from '../ui/input';
import { ConfirmedProfileWorkspace } from './ConfirmedProfileWorkspace';

interface CompanyProfileOnboardingPageProps {
  locale: Locale;
  profiles: CompanyOnboardingProfile[];
  activeProfile: CompanyOnboardingProfile | null;
  loading: boolean;
  saving: boolean;
  serverError: string | null;
  hermesStatus?: HermesStatusPayload | null;
  dataScope?: DataClassificationMode;
  onScopeChange?: (scope: ScopedRecordRef) => void;
  onStartEmptyDraft: () => Promise<void>;
  onSaveDraftStep: (
    profileId: string,
    patch: SaveCompanyDraftPatch
  ) => Promise<void>;
  onConfirmProfile: (profileId: string) => Promise<void>;
  onStartOrUpdateStagedEdit: (
    profileId: string,
    payload: StagedEditPatchPayload
  ) => Promise<void>;
  onApproveStagedEdit: (profileId: string) => Promise<void>;
  onCancelStagedEdit: (profileId: string) => Promise<void>;
  onSelectProfile: (profileId: string) => Promise<void>;
  onDeleteProfile: (profileId: string) => Promise<void>;
}

export function CompanyProfileOnboardingPage({
  locale,
  profiles,
  activeProfile,
  loading,
  saving,
  serverError,
  hermesStatus = null,
  dataScope = 'test_data',
  onScopeChange,
  onStartEmptyDraft,
  onSaveDraftStep,
  onConfirmProfile,
  onStartOrUpdateStagedEdit,
  onApproveStagedEdit,
  onCancelStagedEdit,
  onSelectProfile,
  onDeleteProfile,
}: CompanyProfileOnboardingPageProps) {
  const t = getTranslations(locale);
  const copy = t.companyOnboarding;
  const assistantCopy = t.hermesAssistant;

  const [textInput, setTextInput] = useState('');
  const [productNameInput, setProductNameInput] = useState('');
  const [productDescInput, setProductDescInput] = useState('');
  const [draftProducts, setDraftProducts] = useState<ProductDraftEntry[]>([]);
  const [marketInput, setMarketInput] = useState('');
  const [draftMarkets, setDraftMarkets] = useState<string[]>([]);
  const [notesInput, setNotesInput] = useState('');
  const [returnToReviewAfterEdit, setReturnToReviewAfterEdit] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(null);
  const [stepHintLoading, setStepHintLoading] = useState(false);
  const [stepHintText, setStepHintText] = useState<string | null>(null);
  const [stepHintIsPartial, setStepHintIsPartial] = useState(false);
  const [stepHintError, setStepHintError] = useState<string | null>(null);

  const currentStep: OnboardingStepId = activeProfile?.currentStep ?? 'companyName';

  const hermesRunCapable = hermesStatus
    ? Boolean(
        hermesStatus.capabilities?.runSubmission &&
          hermesStatus.capabilities?.runEvents
      )
    : false;
  const realDataBlocked = Boolean(
    hermesStatus &&
      dataScope === 'real_data' &&
      !hermesStatus.controlsVerification?.verified
  );
  const canRequestHint = Boolean(
    hermesStatus?.status === 'reachable' && hermesRunCapable && !realDataBlocked
  );

  // Sync active Company Profile record into ScopedRecordRef for SideAssistantPanel
  useEffect(() => {
    if (!onScopeChange) return;
    if (!activeProfile) {
      onScopeChange({
        recordType: 'company_profile',
        recordId: 'no-profile',
        taskType: 'profile_start',
        screenName: copy.pageTitle,
        label: copy.emptyTitle,
        exporterProfileId: null,
      });
      return;
    }
    const nameLabel =
      activeProfile.companyName.status === 'answered' && activeProfile.companyName.value
        ? activeProfile.companyName.value
        : copy.untitledCompany;
    onScopeChange({
      recordType: 'company_profile',
      recordId: activeProfile.id,
      taskType: activeProfile.status === 'draft' ? 'profile_start' : 'profile_review',
      screenName: copy.pageTitle,
      label:
        activeProfile.status === 'draft'
          ? `${nameLabel} (${copy.statusDraft})`
          : `${nameLabel} (v${activeProfile.version})`,
      exporterProfileId:
        activeProfile.status === 'confirmed' ? activeProfile.id : null,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    activeProfile?.id,
    activeProfile?.status,
    activeProfile?.version,
    activeProfile?.currentStep,
    activeProfile?.companyName.status,
    activeProfile?.companyName.value,
    locale,
  ]);

  const handleRequestStepHint = async () => {
    if (!activeProfile || !canRequestHint || stepHintLoading) return;
    setStepHintLoading(true);
    setStepHintError(null);
    try {
      const res = await requestScreenHint({
        screenName: copy.pageTitle,
        dataScope,
        recordType: 'company_profile',
        recordId: activeProfile.id,
        taskType: 'profile_start',
      });
      setStepHintText(res.hint);
      setStepHintIsPartial(Boolean(res.isPartial));
    } catch (err) {
      setStepHintError(
        err instanceof Error ? err.message : assistantCopy.statusUnavailable
      );
    } finally {
      setStepHintLoading(false);
    }
  };

  // Hydrate input state strictly from user-recorded values (never pre-fill empty/unanswered fields)
  useEffect(() => {
    setValidationError(null);
    if (!activeProfile) {
      setTextInput('');
      setProductNameInput('');
      setProductDescInput('');
      setDraftProducts([]);
      setMarketInput('');
      setDraftMarkets([]);
      setNotesInput('');
      setReturnToReviewAfterEdit(false);
      return;
    }

    setNotesInput(activeProfile.notes ?? '');

    if (currentStep === 'companyName') {
      setTextInput(
        activeProfile.companyName.status === 'answered'
          ? activeProfile.companyName.value ?? ''
          : ''
      );
    } else if (currentStep === 'country') {
      setTextInput(
        activeProfile.country.status === 'answered'
          ? activeProfile.country.value ?? ''
          : ''
      );
    } else if (currentStep === 'businessActivity') {
      setTextInput(
        activeProfile.businessActivity.status === 'answered'
          ? activeProfile.businessActivity.value ?? ''
          : ''
      );
    } else if (currentStep === 'mainProducts') {
      setProductNameInput('');
      setProductDescInput('');
      setDraftProducts(
        activeProfile.mainProducts.status === 'answered'
          ? activeProfile.mainProducts.items
          : []
      );
    } else if (currentStep === 'targetMarkets') {
      setMarketInput('');
      setDraftMarkets(
        activeProfile.targetMarkets.status === 'answered'
          ? activeProfile.targetMarkets.items
          : []
      );
    } else if (currentStep === 'review') {
      setReturnToReviewAfterEdit(false);
    }
  }, [activeProfile?.id, currentStep, activeProfile]);

  const stepIndex = ONBOARDING_QUESTION_STEPS.indexOf(
    currentStep as Exclude<OnboardingStepId, 'review'>
  );

  const resolveNextStep = (
    field: Exclude<OnboardingStepId, 'review'>
  ): OnboardingStepId => {
    if (returnToReviewAfterEdit) {
      return 'review';
    }
    return getNextStepAfter(field);
  };

  const handleSaveTextAnswer = async (
    field: 'companyName' | 'country' | 'businessActivity'
  ) => {
    if (!activeProfile) return;
    const trimmed = textInput.trim();
    if (!trimmed) {
      setValidationError(
        field === 'companyName'
          ? copy.validationCompanyNameRequired
          : copy.validationBlankError
      );
      return;
    }

    setValidationError(null);
    const nextStep = resolveNextStep(field);

    if (isUnknownAnswerText(trimmed)) {
      await onSaveDraftStep(activeProfile.id, {
        [field]: { status: 'unknown', value: null },
        currentStep: nextStep,
      });
      return;
    }

    await onSaveDraftStep(activeProfile.id, {
      [field]: { status: 'answered', value: trimmed },
      currentStep: nextStep,
    });
  };

  const handleMarkUnknown = async (
    field:
      | 'companyName'
      | 'country'
      | 'businessActivity'
      | 'mainProducts'
      | 'targetMarkets'
  ) => {
    if (!activeProfile) return;
    setValidationError(null);
    const nextStep = resolveNextStep(field);

    if (field === 'mainProducts' || field === 'targetMarkets') {
      await onSaveDraftStep(activeProfile.id, {
        [field]: { status: 'unknown', items: [] },
        currentStep: nextStep,
      });
      return;
    }

    await onSaveDraftStep(activeProfile.id, {
      [field]: { status: 'unknown', value: null },
      currentStep: nextStep,
    });
  };

  const handleAddProductItem = () => {
    const trimmedName = productNameInput.trim();
    if (!trimmedName) {
      setValidationError(copy.validationProductRequired);
      return;
    }
    if (isUnknownAnswerText(trimmedName)) {
      void handleMarkUnknown('mainProducts');
      return;
    }
    setValidationError(null);
    const entry: ProductDraftEntry = {
      id: `prd-${Date.now()}-${draftProducts.length}`,
      name: trimmedName,
      description: productDescInput.trim(),
    };
    setDraftProducts((prev) => [...prev, entry]);
    setProductNameInput('');
    setProductDescInput('');
  };

  const handleSaveProductsStep = async () => {
    if (!activeProfile) return;
    const trimmedName = productNameInput.trim();

    if (trimmedName && isUnknownAnswerText(trimmedName) && draftProducts.length === 0) {
      await handleMarkUnknown('mainProducts');
      return;
    }

    const combined = trimmedName
      ? [
          ...draftProducts,
          {
            id: `prd-${Date.now()}-${draftProducts.length}`,
            name: trimmedName,
            description: productDescInput.trim(),
          },
        ]
      : draftProducts;

    if (combined.length === 0) {
      setValidationError(copy.validationProductRequired);
      return;
    }

    setValidationError(null);
    await onSaveDraftStep(activeProfile.id, {
      mainProducts: { status: 'answered', items: combined },
      currentStep: resolveNextStep('mainProducts'),
    });
  };

  const parseMarketTokens = (raw: string): string[] =>
    raw
      .split(/[,،\n]+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

  const handleAddMarketItem = () => {
    const trimmed = marketInput.trim();
    if (!trimmed) {
      setValidationError(copy.validationBlankError);
      return;
    }
    if (isUnknownAnswerText(trimmed)) {
      void handleMarkUnknown('targetMarkets');
      return;
    }
    const tokens = parseMarketTokens(trimmed);
    if (tokens.length === 0) {
      setValidationError(copy.validationBlankError);
      return;
    }
    setValidationError(null);
    setDraftMarkets((prev) => Array.from(new Set([...prev, ...tokens])));
    setMarketInput('');
  };

  const handleSaveMarketsStep = async () => {
    if (!activeProfile) return;
    const trimmed = marketInput.trim();

    if (trimmed && isUnknownAnswerText(trimmed) && draftMarkets.length === 0) {
      await handleMarkUnknown('targetMarkets');
      return;
    }

    const combined = trimmed
      ? Array.from(new Set([...draftMarkets, ...parseMarketTokens(trimmed)]))
      : draftMarkets;

    if (combined.length === 0) {
      setValidationError(copy.validationBlankError);
      return;
    }

    setValidationError(null);
    await onSaveDraftStep(activeProfile.id, {
      targetMarkets: { status: 'answered', items: combined },
      currentStep: resolveNextStep('targetMarkets'),
    });
  };

  const handleJumpToStep = async (
    step: OnboardingStepId,
    fromSummary = false
  ) => {
    if (!activeProfile) return;
    setValidationError(null);
    setReturnToReviewAfterEdit(fromSummary && step !== 'review');
    await onSaveDraftStep(activeProfile.id, { currentStep: step });
  };

  const handleSaveNotes = async () => {
    if (!activeProfile) return;
    await onSaveDraftStep(activeProfile.id, { notes: notesInput });
  };

  const handleConfirmProfile = async () => {
    if (!activeProfile) return;
    setValidationError(null);
    await onConfirmProfile(activeProfile.id);
  };

  if (loading && !activeProfile && profiles.length === 0) {
    return (
      <div className="space-y-6">
        <div className="border-b border-[#E2E8F0] pb-4">
          <h1 className="font-display text-xl font-bold text-[#0F172A] sm:text-2xl">
            {copy.pageTitle}
          </h1>
          <p className="mt-1 text-xs text-[#64748B]">{copy.pageSubtitle}</p>
        </div>
        <Card>
          <CardContent className="p-8 text-xs text-[#64748B]">
            {t.common.loading}
          </CardContent>
        </Card>
      </div>
    );
  }

  // Empty State: No company profile exists yet
  if (!activeProfile) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col gap-4 border-b border-[#E2E8F0] pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="font-display text-xl font-bold tracking-tight text-[#0F172A] sm:text-2xl">
              {copy.pageTitle}
            </h1>
            <p className="mt-1 text-xs text-[#64748B]">{copy.pageSubtitle}</p>
          </div>
        </div>

        <Card>
          <CardContent className="p-8 sm:p-10">
            <div className="max-w-xl space-y-5">
              <div className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-[#E2E8F0] bg-[#F8FAFC] text-[#0F2942]">
                <Building2 className="h-5 w-5" />
              </div>

              <div className="space-y-2">
                <h2 className="font-display text-lg font-bold text-[#0F172A]">
                  {copy.emptyTitle}
                </h2>
                <p className="text-xs leading-relaxed text-[#475569]">
                  {copy.emptyDescription}
                </p>
              </div>

              <div className="border-t border-[#E2E8F0] pt-4 text-xs text-[#64748B]">
                {copy.fields.companyName} · {copy.fields.country} ·{' '}
                {copy.fields.businessActivity} · {copy.fields.mainProducts} ·{' '}
                {copy.fields.targetMarkets}
              </div>

              {serverError && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{serverError}</span>
                </div>
              )}

              <div>
                <Button
                  variant="secondary"
                  onClick={() => void onStartEmptyDraft()}
                  disabled={saving}
                  data-testid="start-company-profile-btn"
                >
                  <Plus className="h-4 w-4" />
                  <span>{saving ? copy.saving : copy.startButton}</span>
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const completedCount = countCompletedSteps(activeProfile);
  const displayProfileTitle =
    activeProfile.companyName.status === 'answered' && activeProfile.companyName.value
      ? activeProfile.companyName.value
      : copy.untitledCompany;

  const renderFieldSummaryValue = (
    field:
      | 'companyName'
      | 'country'
      | 'businessActivity'
      | 'mainProducts'
      | 'targetMarkets'
  ) => {
    if (field === 'mainProducts') {
      const f = activeProfile.mainProducts;
      if (f.status === 'unanswered') {
        return <span className="text-[#94A3B8]">{copy.unansweredLabel}</span>;
      }
      if (f.status === 'unknown') {
        return (
          <span
            className="inline-flex items-center gap-1.5 font-medium text-[#B45309]"
            data-testid={`field-status-${field}`}
            data-answer-status="unknown"
          >
            <HelpCircle className="h-3.5 w-3.5 shrink-0" />
            <span>{copy.unknownLabel}</span>
          </span>
        );
      }
      return (
        <ul className="space-y-1 text-[#0F172A]" data-answer-status="answered">
          {f.items.map((item) => (
            <li key={item.id} className="text-xs">
              <span className="font-semibold">{item.name}</span>
              {item.description ? (
                <span className="text-[#475569]"> — {item.description}</span>
              ) : null}
            </li>
          ))}
        </ul>
      );
    }

    if (field === 'targetMarkets') {
      const f = activeProfile.targetMarkets;
      if (f.status === 'unanswered') {
        return <span className="text-[#94A3B8]">{copy.unansweredLabel}</span>;
      }
      if (f.status === 'unknown') {
        return (
          <span
            className="inline-flex items-center gap-1.5 font-medium text-[#B45309]"
            data-testid={`field-status-${field}`}
            data-answer-status="unknown"
          >
            <HelpCircle className="h-3.5 w-3.5 shrink-0" />
            <span>{copy.unknownLabel}</span>
          </span>
        );
      }
      return (
        <span className="font-semibold text-[#0F172A]" data-answer-status="answered">
          {f.items.join(', ')}
        </span>
      );
    }

    const strField = activeProfile[field];
    if (strField.status === 'unanswered') {
      return <span className="text-[#94A3B8]">{copy.unansweredLabel}</span>;
    }
    if (strField.status === 'unknown') {
      return (
        <span
          className="inline-flex items-center gap-1.5 font-medium text-[#B45309]"
          data-testid={`field-status-${field}`}
          data-answer-status="unknown"
        >
          <HelpCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{copy.unknownLabel}</span>
        </span>
      );
    }
    return (
      <span className="font-semibold text-[#0F172A]" data-answer-status="answered">
        {strField.value}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header & Profile Controls */}
      <div className="flex flex-col gap-4 border-b border-[#E2E8F0] pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
            <span
              className={`inline-flex items-center gap-1 font-semibold ${
                activeProfile.status === 'confirmed'
                  ? 'text-[#0D9488]'
                  : 'text-[#B45309]'
              }`}
              data-testid="company-profile-status"
            >
              {activeProfile.status === 'confirmed' ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <Clock className="h-3.5 w-3.5" />
              )}
              <span>
                {copy.statusLabel}:{' '}
                {activeProfile.status === 'confirmed'
                  ? copy.statusConfirmed
                  : copy.statusDraft}
              </span>
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-[#0F172A]">
              {completedCount}/5
            </span>
            {profiles.length > 1 && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  {copy.savedProfilesLabel}:{' '}
                  <span className="font-mono tabular-nums">{profiles.length}</span>
                </span>
              </>
            )}
          </div>
          <h1 className="mt-1 font-display text-xl font-bold tracking-tight text-[#0F172A] sm:text-2xl">
            {displayProfileTitle}
          </h1>
          <p className="mt-0.5 text-xs text-[#64748B]">{copy.pageSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {profiles.length > 1 && (
            <select
              aria-label={copy.savedProfilesLabel}
              value={activeProfile.id}
              onChange={(e) => void onSelectProfile(e.target.value)}
              className="h-8 rounded-md border border-[#E2E8F0] bg-white px-2.5 text-xs text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F2942]"
            >
              {profiles.map((p) => {
                const label =
                  p.companyName.status === 'answered' && p.companyName.value
                    ? p.companyName.value
                    : copy.untitledCompany;
                return (
                  <option key={p.id} value={p.id}>
                    {label} ({p.status})
                  </option>
                );
              })}
            </select>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={() => void onStartEmptyDraft()}
            disabled={saving}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{copy.newDraftButton}</span>
          </Button>

          {confirmingDeleteId === activeProfile.id ? (
            <div className="inline-flex items-center gap-1.5">
              <Button
                variant="outline"
                size="sm"
                onClick={async () => {
                  const targetId = activeProfile.id;
                  setConfirmingDeleteId(null);
                  await onDeleteProfile(targetId);
                }}
                disabled={saving}
                className="border-[#FCA5A5] text-[#B91C1C] hover:bg-[#FEF2F2]"
              >
                <span>{copy.confirmDeleteButton}</span>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setConfirmingDeleteId(null)}
              >
                <span>{copy.cancelDeleteButton}</span>
              </Button>
            </div>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setConfirmingDeleteId(activeProfile.id)}
              disabled={saving}
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{copy.deleteDraftButton}</span>
            </Button>
          )}
        </div>
      </div>

      {/* Main Workspace: Confirmed Version + Staged Edits OR Sequential Draft Wizard */}
      {activeProfile.status === 'confirmed' ? (
        <ConfirmedProfileWorkspace
          locale={locale}
          profile={activeProfile}
          saving={saving}
          serverError={serverError}
          onStartOrUpdateStagedEdit={onStartOrUpdateStagedEdit}
          onApproveStagedEdit={onApproveStagedEdit}
          onCancelStagedEdit={onCancelStagedEdit}
        />
      ) : (
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Left: Strictly One Focused Question At A Time (or Review) */}
        <Card className="lg:col-span-7">
          <CardHeader className="border-b border-[#E2E8F0]">
            <div className="flex items-center justify-between gap-2 text-xs text-[#64748B]">
              <span className="font-mono tabular-nums font-semibold text-[#0D9488]">
                {currentStep === 'review'
                  ? '5 / 5'
                  : copy.questionOfTotal
                      .replace('{current}', String(stepIndex + 1))
                      .replace('{total}', String(ONBOARDING_QUESTION_STEPS.length))}
              </span>
              <div className="flex items-center gap-2">
                {saving && <span className="text-[#64748B]">{copy.saving}</span>}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={!canRequestHint || stepHintLoading}
                  onClick={() => void handleRequestStepHint()}
                  data-testid="profile-start-hint-btn"
                  className="h-7 px-2 text-[11px]"
                >
                  <Sparkles className="h-3 w-3 text-[#0D9488]" />
                  <span>
                    {stepHintLoading
                      ? assistantCopy.screenHintLoading
                      : assistantCopy.screenHintButton}
                  </span>
                </Button>
              </div>
            </div>
            <CardTitle className="mt-1 text-base sm:text-lg" data-testid="active-question-title">
              {copy.questions[currentStep].prompt}
            </CardTitle>
            <CardDescription>{copy.questions[currentStep].helper}</CardDescription>
          </CardHeader>

          <CardContent className="p-5 sm:p-6 space-y-5">
            {stepHintText && (
              <div
                data-testid="profile-start-hint-card"
                className="rounded-md border border-[#99F6E4] bg-[#F0FDFA] px-3 py-2.5 text-xs text-[#0F2942] space-y-1"
              >
                <div className="flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wide text-[#0D9488]">
                  <span>{assistantCopy.aiSuggestionLabel}</span>
                  {stepHintIsPartial && (
                    <span className="text-[#B45309]">
                      {assistantCopy.partialAnswerBadge}
                    </span>
                  )}
                </div>
                <p className="whitespace-pre-wrap leading-relaxed">{stepHintText}</p>
              </div>
            )}

            {stepHintError && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B]"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{stepHintError}</span>
              </div>
            )}

            {serverError && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B]"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{serverError}</span>
              </div>
            )}

            {validationError && (
              <div
                role="alert"
                data-testid="onboarding-validation-error"
                className="flex items-center gap-2 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B]"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{validationError}</span>
              </div>
            )}

            {/* Question 1: Company Name */}
            {currentStep === 'companyName' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSaveTextAnswer('companyName');
                }}
                className="space-y-4"
              >
                <div className="space-y-1.5">
                  <label
                    htmlFor="onboarding-company-name"
                    className="block text-xs font-semibold text-[#0F172A]"
                  >
                    {copy.fields.companyName}
                  </label>
                  <Input
                    id="onboarding-company-name"
                    data-testid="question-input-companyName"
                    value={textInput}
                    onChange={(e) => {
                      setTextInput(e.target.value);
                      if (validationError) setValidationError(null);
                    }}
                    placeholder={copy.questions.companyName.placeholder}
                    autoFocus
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-2">
                  <Button
                    type="submit"
                    variant="secondary"
                    disabled={saving}
                    data-testid="submit-answer-btn"
                  >
                    <span>{saving ? copy.saving : copy.saveAndContinue}</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={saving}
                    onClick={() => void handleMarkUnknown('companyName')}
                    data-testid="dont-know-btn"
                  >
                    <HelpCircle className="h-3.5 w-3.5" />
                    <span>{copy.dontKnowYet}</span>
                  </Button>
                </div>
              </form>
            )}

            {/* Question 2: Country */}
            {currentStep === 'country' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSaveTextAnswer('country');
                }}
                className="space-y-4"
              >
                <div className="space-y-1.5">
                  <label
                    htmlFor="onboarding-country"
                    className="block text-xs font-semibold text-[#0F172A]"
                  >
                    {copy.fields.country}
                  </label>
                  <Input
                    id="onboarding-country"
                    data-testid="question-input-country"
                    value={textInput}
                    onChange={(e) => {
                      setTextInput(e.target.value);
                      if (validationError) setValidationError(null);
                    }}
                    placeholder={copy.questions.country.placeholder}
                    autoFocus
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Button
                      type="submit"
                      variant="secondary"
                      disabled={saving}
                      data-testid="submit-answer-btn"
                    >
                      <span>{saving ? copy.saving : copy.saveAndContinue}</span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={saving}
                      onClick={() => void handleMarkUnknown('country')}
                      data-testid="dont-know-btn"
                    >
                      <HelpCircle className="h-3.5 w-3.5" />
                      <span>{copy.dontKnowYet}</span>
                    </Button>
                  </div>

                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={saving}
                    onClick={() =>
                      void handleJumpToStep(getPreviousStepBefore('country'))
                    }
                  >
                    <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
                    <span>{copy.previousQuestion}</span>
                  </Button>
                </div>
              </form>
            )}

            {/* Question 3: Business Activity */}
            {currentStep === 'businessActivity' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSaveTextAnswer('businessActivity');
                }}
                className="space-y-4"
              >
                <div className="space-y-1.5">
                  <label
                    htmlFor="onboarding-business-activity"
                    className="block text-xs font-semibold text-[#0F172A]"
                  >
                    {copy.fields.businessActivity}
                  </label>
                  <Input
                    id="onboarding-business-activity"
                    data-testid="question-input-businessActivity"
                    value={textInput}
                    onChange={(e) => {
                      setTextInput(e.target.value);
                      if (validationError) setValidationError(null);
                    }}
                    placeholder={copy.questions.businessActivity.placeholder}
                    autoFocus
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] text-[#64748B]">
                    {copy.activitySuggestionsLabel}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {copy.activitySuggestions.map((optionLabel) => (
                      <button
                        key={optionLabel}
                        type="button"
                        onClick={() => {
                          setTextInput(optionLabel);
                          if (validationError) setValidationError(null);
                        }}
                        className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9] whitespace-nowrap"
                      >
                        {optionLabel}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Button
                      type="submit"
                      variant="secondary"
                      disabled={saving}
                      data-testid="submit-answer-btn"
                    >
                      <span>{saving ? copy.saving : copy.saveAndContinue}</span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={saving}
                      onClick={() => void handleMarkUnknown('businessActivity')}
                      data-testid="dont-know-btn"
                    >
                      <HelpCircle className="h-3.5 w-3.5" />
                      <span>{copy.dontKnowYet}</span>
                    </Button>
                  </div>

                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={saving}
                    onClick={() =>
                      void handleJumpToStep(getPreviousStepBefore('businessActivity'))
                    }
                  >
                    <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
                    <span>{copy.previousQuestion}</span>
                  </Button>
                </div>
              </form>
            )}

            {/* Question 4: Main Products with Short Descriptions */}
            {currentStep === 'mainProducts' && (
              <div className="space-y-4">
                {draftProducts.length > 0 && (
                  <div className="divide-y divide-[#E2E8F0] border-t border-b border-[#E2E8F0]">
                    {draftProducts.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-start justify-between gap-3 py-2.5 text-xs"
                      >
                        <div>
                          <div className="font-semibold text-[#0F172A]">
                            {item.name}
                          </div>
                          {item.description && (
                            <div className="mt-0.5 text-[#475569]">
                              {item.description}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftProducts((prev) =>
                              prev.filter((p) => p.id !== item.id)
                            )
                          }
                          className="text-[11px] font-medium text-[#64748B] hover:text-[#B91C1C]"
                        >
                          {copy.removeItem}
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="onboarding-product-name"
                      className="block text-xs font-semibold text-[#0F172A]"
                    >
                      {copy.productNameLabel}
                    </label>
                    <Input
                      id="onboarding-product-name"
                      data-testid="question-input-mainProducts-name"
                      value={productNameInput}
                      onChange={(e) => {
                        setProductNameInput(e.target.value);
                        if (validationError) setValidationError(null);
                      }}
                      placeholder={copy.productNamePlaceholder}
                      autoFocus
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="onboarding-product-desc"
                      className="block text-xs font-semibold text-[#0F172A]"
                    >
                      {copy.productDescLabel}
                    </label>
                    <Input
                      id="onboarding-product-desc"
                      data-testid="question-input-mainProducts-desc"
                      value={productDescInput}
                      onChange={(e) => setProductDescInput(e.target.value)}
                      placeholder={copy.productDescPlaceholder}
                    />
                  </div>
                </div>

                <div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleAddProductItem}
                    disabled={saving}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{copy.addProductButton}</span>
                  </Button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#E2E8F0] pt-4">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={saving}
                      onClick={() => void handleSaveProductsStep()}
                      data-testid="submit-answer-btn"
                    >
                      <span>{saving ? copy.saving : copy.saveAndContinue}</span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={saving}
                      onClick={() => void handleMarkUnknown('mainProducts')}
                      data-testid="dont-know-btn"
                    >
                      <HelpCircle className="h-3.5 w-3.5" />
                      <span>{copy.dontKnowYet}</span>
                    </Button>
                  </div>

                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={saving}
                    onClick={() =>
                      void handleJumpToStep(getPreviousStepBefore('mainProducts'))
                    }
                  >
                    <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
                    <span>{copy.previousQuestion}</span>
                  </Button>
                </div>
              </div>
            )}

            {/* Question 5: Target Countries or Regions */}
            {currentStep === 'targetMarkets' && (
              <div className="space-y-4">
                {draftMarkets.length > 0 && (
                  <div className="divide-y divide-[#E2E8F0] border-t border-b border-[#E2E8F0]">
                    {draftMarkets.map((mkt) => (
                      <div
                        key={mkt}
                        className="flex items-center justify-between gap-3 py-2 text-xs"
                      >
                        <span className="font-semibold text-[#0F172A]">{mkt}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftMarkets((prev) => prev.filter((m) => m !== mkt))
                          }
                          className="text-[11px] font-medium text-[#64748B] hover:text-[#B91C1C]"
                        >
                          {copy.removeItem}
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleSaveMarketsStep();
                  }}
                  className="space-y-4"
                >
                  <div className="space-y-1.5">
                    <label
                      htmlFor="onboarding-target-markets"
                      className="block text-xs font-semibold text-[#0F172A]"
                    >
                      {copy.marketInputLabel}
                    </label>
                    <div className="flex gap-2">
                      <Input
                        id="onboarding-target-markets"
                        data-testid="question-input-targetMarkets"
                        value={marketInput}
                        onChange={(e) => {
                          setMarketInput(e.target.value);
                          if (validationError) setValidationError(null);
                        }}
                        placeholder={copy.marketInputPlaceholder}
                        autoFocus
                      />
                      <Button
                        type="button"
                        variant="outline"
                        onClick={handleAddMarketItem}
                        disabled={saving}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>{copy.addMarketButton}</span>
                      </Button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <Button
                        type="submit"
                        variant="secondary"
                        disabled={saving}
                        data-testid="submit-answer-btn"
                      >
                        <span>{saving ? copy.saving : copy.saveAndContinue}</span>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={saving}
                        onClick={() => void handleMarkUnknown('targetMarkets')}
                        data-testid="dont-know-btn"
                      >
                        <HelpCircle className="h-3.5 w-3.5" />
                        <span>{copy.dontKnowYet}</span>
                      </Button>
                    </div>

                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={saving}
                      onClick={() =>
                        void handleJumpToStep(getPreviousStepBefore('targetMarkets'))
                      }
                    >
                      <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
                      <span>{copy.previousQuestion}</span>
                    </Button>
                  </div>
                </form>
              </div>
            )}

            {/* Review & Explicit Confirmation Step */}
            {currentStep === 'review' && (
              <div className="space-y-5">
                <div className="divide-y divide-[#E2E8F0] border-t border-b border-[#E2E8F0]">
                  {ONBOARDING_QUESTION_STEPS.map((stepKey) => (
                    <div
                      key={stepKey}
                      className="flex items-start justify-between gap-4 py-3 text-xs"
                    >
                      <div className="space-y-1">
                        <div className="font-medium text-[#64748B]">
                          {copy.fields[stepKey]}
                        </div>
                        <div>{renderFieldSummaryValue(stepKey)}</div>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => void handleJumpToStep(stepKey, true)}
                        data-testid={`summary-edit-${stepKey}`}
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>{copy.editAnswer}</span>
                      </Button>
                    </div>
                  ))}
                </div>

                {/* Optional note box: free-text input here NEVER auto-confirms */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="onboarding-summary-notes"
                    className="block text-xs font-semibold text-[#0F172A]"
                  >
                    {copy.summaryNotesLabel}
                  </label>
                  <div className="flex gap-2">
                    <Input
                      id="onboarding-summary-notes"
                      data-testid="summary-notes-input"
                      value={notesInput}
                      onChange={(e) => setNotesInput(e.target.value)}
                      placeholder={copy.summaryNotesPlaceholder}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={saving}
                      onClick={() => void handleSaveNotes()}
                    >
                      <span>{copy.saveNotesButton}</span>
                    </Button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={saving}
                    onClick={() => void handleConfirmProfile()}
                    data-testid="confirm-profile-btn"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>{copy.confirmProfileButton}</span>
                  </Button>

                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={saving}
                    onClick={() =>
                      void handleJumpToStep(getPreviousStepBefore('review'))
                    }
                  >
                    <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
                    <span>{copy.previousQuestion}</span>
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Right: Always-Visible Saved Draft Summary */}
        <Card className="lg:col-span-5">
          <CardHeader className="border-b border-[#E2E8F0]">
            <CardTitle>{copy.recordedSummaryTitle}</CardTitle>
            <CardDescription>{copy.recordedSummarySubtitle}</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <div className="divide-y divide-[#E2E8F0]">
              {ONBOARDING_QUESTION_STEPS.map((stepKey, idx) => {
                const isActiveStep = currentStep === stepKey;
                return (
                  <div
                    key={stepKey}
                    className={`flex items-start justify-between gap-3 px-5 py-3.5 text-xs ${
                      isActiveStep ? 'bg-[#F8FAFC]' : 'bg-white'
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#64748B]">
                        <span className="font-mono tabular-nums">
                          {String(idx + 1).padStart(2, '0')}.
                        </span>
                        <span>{copy.fields[stepKey]}</span>
                      </div>
                      <div className="break-words">
                        {renderFieldSummaryValue(stepKey)}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleJumpToStep(stepKey)}
                      className="shrink-0 text-[11px] font-semibold text-[#0D9488] hover:underline whitespace-nowrap"
                    >
                      {copy.editAnswer}
                    </button>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </div>
      )}
    </div>
  );
}
