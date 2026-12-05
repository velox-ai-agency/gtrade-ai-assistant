import * as React from 'react';
import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Edit3,
  Eye,
  HelpCircle,
  History,
  Lock,
  Plus,
  X,
} from 'lucide-react';
import { getTranslations } from '../../i18n';
import {
  areValuesSnapshotsDifferent,
  isUnknownAnswerText,
  ONBOARDING_QUESTION_STEPS,
  StagedEditPatchPayload,
} from '../../services/companyOnboardingService';
import {
  CompanyOnboardingProfile,
  CompanyProfileValuesSnapshot,
  OnboardingFieldKey,
  ProductDraftEntry,
} from '../../types/companyOnboarding';
import { Locale } from '../../types/domain';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { FormField } from '../ui/form-field';
import { Input } from '../ui/input';
import { StatusBadge } from '../ui/status-badge';

interface ConfirmedProfileWorkspaceProps {
  locale: Locale;
  profile: CompanyOnboardingProfile;
  saving: boolean;
  serverError: string | null;
  onStartOrUpdateStagedEdit: (
    profileId: string,
    payload: StagedEditPatchPayload
  ) => Promise<void>;
  onApproveStagedEdit: (profileId: string) => Promise<void>;
  onCancelStagedEdit: (profileId: string) => Promise<void>;
}

export function ConfirmedProfileWorkspace({
  locale,
  profile,
  saving,
  serverError,
  onStartOrUpdateStagedEdit,
  onApproveStagedEdit,
  onCancelStagedEdit,
}: ConfirmedProfileWorkspaceProps) {
  const t = getTranslations(locale);
  const copy = t.companyOnboarding;

  const [viewingVersionNumber, setViewingVersionNumber] = useState<number | null>(
    null
  );
  const [activeField, setActiveField] = useState<OnboardingFieldKey>(
    profile.stagedEdit?.activeField ?? 'country'
  );
  const [textInput, setTextInput] = useState('');
  const [productNameInput, setProductNameInput] = useState('');
  const [productDescInput, setProductDescInput] = useState('');
  const [draftProducts, setDraftProducts] = useState<ProductDraftEntry[]>([]);
  const [marketInput, setMarketInput] = useState('');
  const [draftMarkets, setDraftMarkets] = useState<string[]>([]);
  const [validationError, setValidationError] = useState<string | null>(null);
  const autoStageTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const staged = profile.stagedEdit;

  useEffect(() => {
    if (staged?.activeField) {
      setActiveField(staged.activeField);
    }
  }, [staged?.id, staged?.activeField]);

  // Hydrate staged field editor from staged.draftValues
  useEffect(() => {
    setValidationError(null);
    if (!staged) {
      setTextInput('');
      setProductNameInput('');
      setProductDescInput('');
      setDraftProducts([]);
      setMarketInput('');
      setDraftMarkets([]);
      return;
    }

    const vals = staged.draftValues;
    if (
      activeField === 'companyName' ||
      activeField === 'country' ||
      activeField === 'businessActivity'
    ) {
      setTextInput(vals[activeField].status === 'answered' ? vals[activeField].value ?? '' : '');
    } else if (activeField === 'mainProducts') {
      setProductNameInput('');
      setProductDescInput('');
      setDraftProducts(vals.mainProducts.status === 'answered' ? vals.mainProducts.items : []);
    } else if (activeField === 'targetMarkets') {
      setMarketInput('');
      setDraftMarkets(vals.targetMarkets.status === 'answered' ? vals.targetMarkets.items : []);
    }
  }, [staged?.id, activeField, staged]);

  useEffect(() => {
    return () => {
      if (autoStageTimerRef.current) clearTimeout(autoStageTimerRef.current);
    };
  }, []);

  const confirmedValues: CompanyProfileValuesSnapshot = {
    companyName: profile.companyName,
    country: profile.country,
    businessActivity: profile.businessActivity,
    mainProducts: profile.mainProducts,
    targetMarkets: profile.targetMarkets,
    notes: profile.notes ?? '',
  };

  const formatFieldText = (
    snap: CompanyProfileValuesSnapshot,
    field: OnboardingFieldKey
  ): string => {
    if (field === 'mainProducts') {
      if (snap.mainProducts.status === 'unknown') return copy.unknownLabel;
      if (snap.mainProducts.status === 'unanswered') return copy.unansweredLabel;
      return snap.mainProducts.items
        .map((p) => (p.description ? `${p.name} (${p.description})` : p.name))
        .join(', ');
    }
    if (field === 'targetMarkets') {
      if (snap.targetMarkets.status === 'unknown') return copy.unknownLabel;
      if (snap.targetMarkets.status === 'unanswered') return copy.unansweredLabel;
      return snap.targetMarkets.items.join(', ');
    }
    const f = snap[field];
    if (f.status === 'unknown') return copy.unknownLabel;
    if (f.status === 'unanswered') return copy.unansweredLabel;
    return f.value ?? '';
  };

  const renderSnapshotFieldContent = (
    snap: CompanyProfileValuesSnapshot,
    field: OnboardingFieldKey
  ) => {
    if (field === 'mainProducts') {
      if (snap.mainProducts.status === 'unanswered') {
        return <span className="text-[var(--text-muted)]">{copy.unansweredLabel}</span>;
      }
      if (snap.mainProducts.status === 'unknown') {
        return (
          <span className="inline-flex items-center gap-1.5 font-medium text-[var(--status-review-fg)]">
            <HelpCircle className="h-3.5 w-3.5 shrink-0" />
            <span>{copy.unknownLabel}</span>
          </span>
        );
      }
      return (
        <ul className="space-y-1 text-[var(--text-primary)]">
          {snap.mainProducts.items.map((item) => (
            <li key={item.id}>
              <span className="font-semibold">{item.name}</span>
              {item.description ? (
                <span className="text-[var(--text-secondary)]"> — {item.description}</span>
              ) : null}
            </li>
          ))}
        </ul>
      );
    }
    if (field === 'targetMarkets') {
      if (snap.targetMarkets.status === 'unanswered') {
        return <span className="text-[var(--text-muted)]">{copy.unansweredLabel}</span>;
      }
      if (snap.targetMarkets.status === 'unknown') {
        return (
          <span className="inline-flex items-center gap-1.5 font-medium text-[var(--status-review-fg)]">
            <HelpCircle className="h-3.5 w-3.5 shrink-0" />
            <span>{copy.unknownLabel}</span>
          </span>
        );
      }
      return (
        <span className="font-semibold text-[var(--text-primary)]">
          {snap.targetMarkets.items.join(', ')}
        </span>
      );
    }
    const f = snap[field];
    if (f.status === 'unanswered') {
      return <span className="text-[var(--text-muted)]">{copy.unansweredLabel}</span>;
    }
    if (f.status === 'unknown') {
      return (
        <span className="inline-flex items-center gap-1.5 font-medium text-[var(--status-review-fg)]">
          <HelpCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{copy.unknownLabel}</span>
        </span>
      );
    }
    return <span className="font-semibold text-[var(--text-primary)]">{f.value}</span>;
  };

  const handleOpenStagedEdit = async (field: OnboardingFieldKey) => {
    setViewingVersionNumber(null);
    setActiveField(field);
    setValidationError(null);
    await onStartOrUpdateStagedEdit(profile.id, { activeField: field });
  };

  const handleTextInputChange = (
    field: 'companyName' | 'country' | 'businessActivity',
    nextVal: string
  ) => {
    setTextInput(nextVal);
    if (validationError) setValidationError(null);

    if (autoStageTimerRef.current) {
      clearTimeout(autoStageTimerRef.current);
    }
    const trimmed = nextVal.trim();
    if (!trimmed) return;

    autoStageTimerRef.current = setTimeout(() => {
      if (isUnknownAnswerText(trimmed)) {
        void onStartOrUpdateStagedEdit(profile.id, {
          activeField: field,
          [field]: { status: 'unknown', value: null },
        });
      } else {
        void onStartOrUpdateStagedEdit(profile.id, {
          activeField: field,
          [field]: { status: 'answered', value: trimmed },
        });
      }
    }, 250);
  };

  const handleStageTextField = async (
    field: 'companyName' | 'country' | 'businessActivity'
  ) => {
    if (autoStageTimerRef.current) clearTimeout(autoStageTimerRef.current);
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
    if (isUnknownAnswerText(trimmed)) {
      await onStartOrUpdateStagedEdit(profile.id, {
        activeField: field,
        [field]: { status: 'unknown', value: null },
      });
      return;
    }
    await onStartOrUpdateStagedEdit(profile.id, {
      activeField: field,
      [field]: { status: 'answered', value: trimmed },
    });
  };

  const handleStageUnknown = async (field: OnboardingFieldKey) => {
    if (autoStageTimerRef.current) clearTimeout(autoStageTimerRef.current);
    setValidationError(null);
    if (field === 'mainProducts' || field === 'targetMarkets') {
      await onStartOrUpdateStagedEdit(profile.id, {
        activeField: field,
        [field]: { status: 'unknown', items: [] },
      });
      return;
    }
    await onStartOrUpdateStagedEdit(profile.id, {
      activeField: field,
      [field]: { status: 'unknown', value: null },
    });
  };

  const handleStageProducts = async () => {
    const trimmedName = productNameInput.trim();
    if (trimmedName && isUnknownAnswerText(trimmedName) && draftProducts.length === 0) {
      await handleStageUnknown('mainProducts');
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
    setDraftProducts(combined);
    setProductNameInput('');
    setProductDescInput('');
    await onStartOrUpdateStagedEdit(profile.id, {
      activeField: 'mainProducts',
      mainProducts: { status: 'answered', items: combined },
    });
  };

  const parseMarketTokens = (raw: string): string[] =>
    raw
      .split(/[,،\n]+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

  const handleStageMarkets = async () => {
    const trimmed = marketInput.trim();
    if (trimmed && isUnknownAnswerText(trimmed) && draftMarkets.length === 0) {
      await handleStageUnknown('targetMarkets');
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
    setDraftMarkets(combined);
    setMarketInput('');
    await onStartOrUpdateStagedEdit(profile.id, {
      activeField: 'targetMarkets',
      targetMarkets: { status: 'answered', items: combined },
    });
  };

  // Build effective staged preview (includes live un-debounced text input for immediate feedback)
  const previewValues: CompanyProfileValuesSnapshot | null = staged
    ? (() => {
        const base = staged.draftValues;
        if (
          (activeField === 'companyName' ||
            activeField === 'country' ||
            activeField === 'businessActivity') &&
          textInput.trim().length > 0
        ) {
          const trimmed = textInput.trim();
          return {
            ...base,
            [activeField]: isUnknownAnswerText(trimmed)
              ? { status: 'unknown' as const, value: null }
              : { status: 'answered' as const, value: trimmed },
          };
        }
        return base;
      })()
    : null;

  const changedFields = previewValues
    ? ONBOARDING_QUESTION_STEPS.filter((fk) =>
        areValuesSnapshotsDifferent(confirmedValues, previewValues, fk)
      )
    : [];

  // Read-Only Historical Version View (ZERO edit controls)
  const selectedVersionSnapshot =
    viewingVersionNumber !== null
      ? profile.versions.find((v) => v.version === viewingVersionNumber) ?? null
      : null;

  if (selectedVersionSnapshot) {
    return (
      <div className="space-y-6" data-testid="readonly-version-viewer">
        <div className="flex flex-col gap-3 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 type-caption">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary)]" />
            <div>
              <div className="font-semibold text-[var(--text-primary)]">
                {copy.readOnlyVersionBanner.replace(
                  '{version}',
                  String(selectedVersionSnapshot.version)
                )}
              </div>
              <div className="mt-0.5 text-[var(--text-secondary)]">
                {copy.readOnlyVersionNote} · {copy.confirmedAtLabel}:{' '}
                <span className="font-mono tabular-nums">
                  {new Date(selectedVersionSnapshot.confirmedAt).toLocaleString(
                    locale === 'ar' ? 'ar-EG' : 'en-US'
                  )}
                </span>
              </div>
            </div>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setViewingVersionNumber(null)}
            data-testid="back-to-current-version-btn"
          >
            <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
            <span>
              {copy.backToCurrentProfile.replace(
                '{version}',
                String(profile.version)
              )}
            </span>
          </Button>
        </div>

        <Card>
          <CardHeader className="border-b border-[var(--border-subtle)]">
            <CardTitle>
              {selectedVersionSnapshot.companyName.status === 'answered'
                ? selectedVersionSnapshot.companyName.value
                : copy.untitledCompany}{' '}
              · v{selectedVersionSnapshot.version}
            </CardTitle>
            <CardDescription>{copy.readOnlyVersionNote}</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <div className="divide-y divide-[var(--border-subtle)]">
              {ONBOARDING_QUESTION_STEPS.map((fk) => (
                <div
                  key={fk}
                  className="grid grid-cols-1 gap-2 px-5 py-3.5 type-caption sm:grid-cols-12"
                >
                  <div className="font-medium text-[var(--text-muted)] sm:col-span-4">
                    {copy.fields[fk]}
                  </div>
                  <div className="sm:col-span-8">
                    {renderSnapshotFieldContent(selectedVersionSnapshot, fk)}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
      {/* Left/Main: Untouched Confirmed Profile + Active Staged Edit */}
      <div className="space-y-6 lg:col-span-7">
        {/* Current Confirmed Version Card */}
        <Card data-testid="confirmed-profile-card">
          <CardHeader className="border-b border-[var(--border-subtle)]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge
                    status="verified"
                    label={copy.confirmedBannerTitle}
                  />
                  <span className="font-mono type-caption tabular-nums text-[var(--text-primary)]">
                    {copy.versionLabel}{' '}
                    <span data-testid="confirmed-version-number">
                      {profile.version}
                    </span>
                  </span>
                </div>
                <CardDescription className="mt-1">
                  {copy.confirmedBannerNote}
                </CardDescription>
                {profile.confirmedAt && (
                  <div
                    className="mt-1 font-mono type-caption tabular-nums"
                    data-testid="confirmed-timestamp"
                    data-confirmed-at={profile.confirmedAt}
                  >
                    {copy.confirmedAtLabel}:{' '}
                    {new Date(profile.confirmedAt).toLocaleString(
                      locale === 'ar' ? 'ar-EG' : 'en-US'
                    )}
                  </div>
                )}
              </div>

              {!staged && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={saving}
                  onClick={() => void handleOpenStagedEdit('country')}
                  data-testid="start-staged-edit-btn"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>{copy.startEditButton}</span>
                </Button>
              )}
            </div>
          </CardHeader>

          <CardContent className="p-0">
            <div className="divide-y divide-[var(--border-subtle)]">
              {ONBOARDING_QUESTION_STEPS.map((fk) => (
                <div
                  key={fk}
                  className="flex items-start justify-between gap-4 px-5 py-3.5 type-caption"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="font-medium text-[var(--text-muted)]">{copy.fields[fk]}</div>
                    <div data-testid={`confirmed-value-${fk}`}>
                      {renderSnapshotFieldContent(confirmedValues, fk)}
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={saving}
                    onClick={() => void handleOpenStagedEdit(fk)}
                    data-testid={`staged-edit-btn-${fk}`}
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>{copy.editAnswer}</span>
                  </Button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Staged Edit & Before/After Diff Preview */}
        {staged && previewValues && (
          <Card data-testid="staged-edit-panel">
            <CardHeader className="border-b border-[var(--border-subtle)]">
              <CardTitle>{copy.stagedEditTitle}</CardTitle>
              <CardDescription>{copy.stagedEditSubtitle}</CardDescription>

              {/* Field Selector Tabs */}
              <div className="flex flex-wrap gap-1.5 pt-2">
                {ONBOARDING_QUESTION_STEPS.map((fk) => {
                  const selected = activeField === fk;
                  return (
                    <Button
                      key={fk}
                      type="button"
                      size="sm"
                      variant={selected ? 'primary' : 'secondary'}
                      onClick={() => {
                        setActiveField(fk);
                        void onStartOrUpdateStagedEdit(profile.id, { activeField: fk });
                      }}
                    >
                      {copy.fields[fk]}
                    </Button>
                  );
                })}
              </div>
            </CardHeader>

            <CardContent className="p-5 space-y-5">
              {serverError && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-[var(--radius-base)] border border-[var(--status-critical-border)] bg-[var(--status-critical-bg)] px-3 py-2 type-caption text-[var(--status-critical-fg)]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{serverError}</span>
                </div>
              )}

              {validationError && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-[var(--radius-base)] border border-[var(--status-critical-border)] bg-[var(--status-critical-bg)] px-3 py-2 type-caption text-[var(--status-critical-fg)]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{validationError}</span>
                </div>
              )}

              {/* Staged Editor for activeField */}
              {(activeField === 'companyName' ||
                activeField === 'country' ||
                activeField === 'businessActivity') && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleStageTextField(activeField);
                  }}
                  className="space-y-3"
                >
                  <FormField
                    id={`staged-field-${activeField}`}
                    label={copy.fields[activeField]}
                  >
                    <Input
                      data-testid={`staged-input-${activeField}`}
                      value={textInput}
                      onChange={(e) => handleTextInputChange(activeField, e.target.value)}
                      placeholder={copy.questions[activeField].placeholder}
                    />
                  </FormField>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="submit"
                      variant="secondary"
                      size="sm"
                      disabled={saving}
                      data-testid="stage-change-btn"
                    >
                      <span>{copy.stageFieldButton}</span>
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={saving}
                      onClick={() => void handleStageUnknown(activeField)}
                    >
                      <HelpCircle className="h-3.5 w-3.5" />
                      <span>{copy.dontKnowYet}</span>
                    </Button>
                  </div>
                </form>
              )}

              {activeField === 'mainProducts' && (
                <div className="space-y-3">
                  {draftProducts.length > 0 && (
                    <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
                      {draftProducts.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between py-2 type-caption"
                        >
                          <span className="text-[var(--text-primary)]">
                            <strong>{item.name}</strong>
                            {item.description ? ` — ${item.description}` : ''}
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              setDraftProducts((prev) =>
                                prev.filter((p) => p.id !== item.id)
                              )
                            }
                            className="text-[var(--status-critical-fg)]"
                          >
                            {copy.removeItem}
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <Input
                      value={productNameInput}
                      onChange={(e) => setProductNameInput(e.target.value)}
                      placeholder={copy.productNamePlaceholder}
                      data-testid="staged-input-mainProducts-name"
                    />
                    <Input
                      value={productDescInput}
                      onChange={(e) => setProductDescInput(e.target.value)}
                      placeholder={copy.productDescPlaceholder}
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={saving}
                      onClick={() => void handleStageProducts()}
                      data-testid="stage-change-btn"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>{copy.stageFieldButton}</span>
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={saving}
                      onClick={() => void handleStageUnknown('mainProducts')}
                    >
                      <HelpCircle className="h-3.5 w-3.5" />
                      <span>{copy.dontKnowYet}</span>
                    </Button>
                  </div>
                </div>
              )}

              {activeField === 'targetMarkets' && (
                <div className="space-y-3">
                  {draftMarkets.length > 0 && (
                    <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
                      {draftMarkets.map((mkt) => (
                        <div
                          key={mkt}
                          className="flex items-center justify-between py-2 type-caption"
                        >
                          <span className="font-semibold text-[var(--text-primary)]">{mkt}</span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              setDraftMarkets((prev) => prev.filter((m) => m !== mkt))
                            }
                            className="text-[var(--status-critical-fg)]"
                          >
                            {copy.removeItem}
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                  <Input
                    value={marketInput}
                    onChange={(e) => setMarketInput(e.target.value)}
                    placeholder={copy.marketInputPlaceholder}
                    data-testid="staged-input-targetMarkets"
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={saving}
                      onClick={() => void handleStageMarkets()}
                      data-testid="stage-change-btn"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>{copy.stageFieldButton}</span>
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={saving}
                      onClick={() => void handleStageUnknown('targetMarkets')}
                    >
                      <HelpCircle className="h-3.5 w-3.5" />
                      <span>{copy.dontKnowYet}</span>
                    </Button>
                  </div>
                </div>
              )}

              {/* Before / After Preview */}
              <div
                className="border-t border-[var(--border-subtle)] pt-4 space-y-2.5"
                data-testid="staged-diff-preview"
              >
                <div className="type-caption font-semibold text-[var(--text-primary)]">
                  {copy.beforeAfterPreviewTitle}
                </div>
                {changedFields.length === 0 ? (
                  <p className="type-caption">{copy.noPendingChangesYet}</p>
                ) : (
                  <div className="divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-[var(--radius-base)]">
                    {changedFields.map((fk) => {
                      const beforeStr = formatFieldText(confirmedValues, fk);
                      const afterStr = formatFieldText(previewValues, fk);
                      return (
                        <div
                          key={fk}
                          data-testid={`diff-row-${fk}`}
                          data-before={beforeStr}
                          data-after={afterStr}
                          className="flex flex-wrap items-center gap-2 px-3 py-2.5 type-caption"
                        >
                          <span className="font-semibold text-[var(--text-secondary)]">
                            {copy.fields[fk]}:
                          </span>
                          <span className="text-[var(--text-muted)] line-through">
                            {beforeStr}
                          </span>
                          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[var(--primary)] rtl:rotate-180" />
                          <span className="font-semibold text-[var(--text-primary)]">
                            {afterStr}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Approve / Cancel Actions */}
              <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-4">
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={saving}
                  onClick={async () => {
                    if (
                      activeField === 'companyName' ||
                      activeField === 'country' ||
                      activeField === 'businessActivity'
                    ) {
                      const trimmed = textInput.trim();
                      if (trimmed) {
                        await onStartOrUpdateStagedEdit(profile.id, {
                          activeField,
                          [activeField]: isUnknownAnswerText(trimmed)
                            ? { status: 'unknown', value: null }
                            : { status: 'answered', value: trimmed },
                        });
                      }
                    }
                    await onApproveStagedEdit(profile.id);
                  }}
                  data-testid="approve-staged-edit-btn"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{copy.approveEditButton}</span>
                </Button>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={saving}
                  onClick={() => {
                    if (autoStageTimerRef.current) clearTimeout(autoStageTimerRef.current);
                    void onCancelStagedEdit(profile.id);
                  }}
                  data-testid="cancel-staged-edit-btn"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>{copy.cancelEditButton}</span>
                </Button>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Right Column: Version History */}
      <Card className="lg:col-span-5" data-testid="version-history-panel">
        <CardHeader className="border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-[var(--primary)]" />
            <CardTitle>{copy.versionHistoryTitle}</CardTitle>
          </div>
          <CardDescription>{copy.versionHistorySubtitle}</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <div className="divide-y divide-[var(--border-subtle)]">
            {profile.versions.map((ver) => {
              const isCurrent = ver.version === profile.version;
              const countryLabel =
                ver.country.status === 'answered'
                  ? ver.country.value
                  : copy.unknownLabel;
              return (
                <div
                  key={ver.version}
                  data-testid={`version-history-item-${ver.version}`}
                  className="flex items-center justify-between gap-3 px-5 py-3.5 type-caption"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2 font-semibold text-[var(--text-primary)]">
                      <span className="font-mono tabular-nums">
                        {copy.versionLabel} {ver.version}
                      </span>
                      {isCurrent && (
                        <StatusBadge status="verified" label={copy.currentVersionTag} showIcon={false} />
                      )}
                    </div>
                    <div className="text-[var(--text-secondary)] truncate">
                      {ver.companyName.status === 'answered'
                        ? ver.companyName.value
                        : copy.untitledCompany}{' '}
                      · {countryLabel}
                    </div>
                    <div className="font-mono tabular-nums text-[var(--text-muted)]">
                      {new Date(ver.confirmedAt).toLocaleString(
                        locale === 'ar' ? 'ar-EG' : 'en-US'
                      )}
                    </div>
                  </div>

                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setViewingVersionNumber(ver.version)}
                    data-testid={`view-version-${ver.version}`}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>{copy.openReadOnlyButton}</span>
                  </Button>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
