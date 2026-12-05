import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Bot,
  CheckCircle2,
  Cpu,
  Database,
  KeyRound,
  RefreshCw,
  Save,
  Server,
  SlidersHorizontal,
} from 'lucide-react';
import { getTranslations } from '../../i18n';
import {
  fetchSystemRuntimeSettings,
  saveSystemRuntimeSettings,
  testSystemRuntimeConnection,
} from '../../services/systemSettingsService';
import { Locale } from '../../types/domain';
import { HermesStatusPayload } from '../../types/hermes';
import {
  AppEnvironmentMode,
  LiveAiProvider,
  LiveDatabaseTarget,
  SystemRuntimeSettingsPayload,
} from '../../types/systemSettings';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { FormField } from '../ui/form-field';
import { Input } from '../ui/input';
import { Select } from '../ui/select';
import { StatusBadge } from '../ui/status-badge';

interface SystemConfigurationPageProps {
  locale: Locale;
  hermesStatus: HermesStatusPayload | null;
  onStatusUpdated: (nextStatus: HermesStatusPayload) => void;
}

export function SystemConfigurationPage({
  locale,
  hermesStatus,
  onStatusUpdated,
}: SystemConfigurationPageProps) {
  const t = getTranslations(locale);
  const copy = t.systemSettings;

  const [payload, setPayload] = useState<SystemRuntimeSettingsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [testedStatus, setTestedStatus] = useState<HermesStatusPayload | null>(
    hermesStatus
  );

  const [mode, setMode] = useState<AppEnvironmentMode>('demo');
  const [liveProvider, setLiveProvider] = useState<LiveAiProvider>('hermes');
  const [hermesBaseUrl, setHermesBaseUrl] = useState('');
  const [hermesRuntimeMode, setHermesRuntimeMode] = useState<'live' | 'stub'>('live');
  const [customLlmBaseUrl, setCustomLlmBaseUrl] = useState('');
  const [customLlmModel, setCustomLlmModel] = useState('gpt-4o-mini');
  const [requestTimeoutMs, setRequestTimeoutMs] = useState('15000');
  const [databaseTarget, setDatabaseTarget] =
    useState<LiveDatabaseTarget>('local_json');

  const hydrateForm = (next: SystemRuntimeSettingsPayload) => {
    setPayload(next);
    setMode(next.settings.mode);
    setLiveProvider(next.settings.liveProvider);
    setHermesBaseUrl(next.settings.hermesBaseUrl);
    setHermesRuntimeMode(next.settings.hermesRuntimeMode);
    setCustomLlmBaseUrl(next.settings.customLlmBaseUrl);
    setCustomLlmModel(next.settings.customLlmModel);
    setRequestTimeoutMs(String(next.settings.requestTimeoutMs));
    setDatabaseTarget(next.settings.databaseTarget);
  };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchSystemRuntimeSettings()
      .then((res) => {
        if (!cancelled) {
          hydrateForm(res);
          setErrorMsg(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'Unable to load system runtime configuration.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (hermesStatus) {
      setTestedStatus(hermesStatus);
    }
  }, [hermesStatus]);

  const handleSave = async (overrideMode?: AppEnvironmentMode) => {
    setSaving(true);
    setErrorMsg(null);
    setSavedNotice(null);
    const targetMode = overrideMode ?? mode;
    if (overrideMode) {
      setMode(overrideMode);
    }
    try {
      const parsedTimeout = Number(requestTimeoutMs);
      const res = await saveSystemRuntimeSettings({
        mode: targetMode,
        liveProvider,
        hermesBaseUrl,
        hermesRuntimeMode,
        customLlmBaseUrl,
        customLlmModel,
        requestTimeoutMs: Number.isFinite(parsedTimeout) ? parsedTimeout : 15000,
        databaseTarget: targetMode === 'demo' ? 'local_json' : databaseTarget,
      });
      hydrateForm(res);
      setTestedStatus(res.status);
      onStatusUpdated(res.status);
      setSavedNotice(copy.savedNotice);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to save runtime settings.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setErrorMsg(null);
    try {
      const res = await testSystemRuntimeConnection();
      hydrateForm(res.runtime);
      setTestedStatus(res.status);
      onStatusUpdated(res.status);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Connection test failed.'
      );
    } finally {
      setTesting(false);
    }
  };

  const activeStatus = testedStatus ?? hermesStatus;
  const isHealthy = Boolean(activeStatus?.reachable && activeStatus?.status === 'reachable');

  return (
    <div className="space-y-6" data-testid="system-configuration-page">
      {/* Header & Action Bar */}
      <Card>
        <CardContent className="flex flex-col gap-4 p-6 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 type-caption font-semibold uppercase tracking-wider text-[var(--primary)]">
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.modules.system_configuration.title}</span>
            </div>
            <h1 className="type-page-title text-[var(--text-primary)]">
              {copy.pageTitle}
            </h1>
            <p className="max-w-3xl type-body text-[var(--text-secondary)]">
              {copy.pageSubtitle}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => void handleTestConnection()}
              disabled={loading || testing || saving}
              data-testid="test-runtime-connection-btn"
            >
              <RefreshCw
                className={`h-4 w-4 ${testing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{testing ? copy.testingButton : copy.testConnectionButton}</span>
            </Button>
            <Button
              type="button"
              variant="primary"
              onClick={() => void handleSave()}
              disabled={loading || saving || testing}
              data-testid="save-runtime-settings-btn"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              <span>{saving ? copy.savingButton : copy.saveButton}</span>
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Feedback Alerts */}
      {errorMsg && (
        <div
          role="alert"
          data-testid="settings-error-banner"
          className="flex items-start gap-2.5 rounded-[var(--radius-base)] border border-[var(--status-critical-border)] bg-[var(--status-critical-bg)] px-4 py-3 type-caption text-[var(--status-critical-fg)]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {savedNotice && (
        <div
          role="status"
          data-testid="settings-saved-banner"
          className="flex items-center gap-2.5 rounded-[var(--radius-base)] border border-[var(--status-verified-border)] bg-[var(--status-verified-bg)] px-4 py-3 type-caption font-medium text-[var(--status-verified-fg)]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{savedNotice}</span>
        </div>
      )}

      {/* Active Runtime Summary Strip */}
      {payload && (
        <Card data-testid="effective-runtime-summary">
          <CardContent className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <div className="type-caption font-medium uppercase tracking-wide text-[var(--text-muted)]">
                {copy.effectiveModeLabel}
              </div>
              <div className="flex items-center gap-2 type-body font-semibold text-[var(--text-primary)]">
                <StatusBadge
                  status={payload.effective.mode === 'live' ? 'verified' : 'suggestion'}
                  label={
                    payload.effective.mode === 'demo'
                      ? copy.activeBannerDemo
                      : copy.activeBannerLive
                  }
                />
              </div>
            </div>

            <div className="space-y-1">
              <div className="type-caption font-medium uppercase tracking-wide text-[var(--text-muted)]">
                {copy.effectiveAiLabel}
              </div>
              <div className="type-body font-semibold text-[var(--text-primary)]">
                {payload.effective.activeAiLabel}
              </div>
            </div>

            <div className="space-y-1">
              <div className="type-caption font-medium uppercase tracking-wide text-[var(--text-muted)]">
                {copy.effectiveDbLabel}
              </div>
              <div className="type-body font-semibold text-[var(--text-primary)]">
                {payload.effective.activeDatabaseLabel}
              </div>
            </div>

            <div className="space-y-1">
              <div className="type-caption font-medium uppercase tracking-wide text-[var(--text-muted)]">
                {copy.lastUpdatedLabel}
              </div>
              <div data-testid="runtime-connection-health">
                <StatusBadge
                  status={isHealthy ? 'verified' : 'review'}
                  label={isHealthy ? copy.connectionHealthy : copy.connectionWarning}
                />
              </div>
              {activeStatus?.userMessage && (
                <p className="type-caption text-[var(--text-muted)]">
                  {activeStatus.adminMessage || activeStatus.userMessage}
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Demo / Live Mode Selector */}
      <Card>
        <CardHeader>
          <CardTitle>{copy.modeSectionTitle}</CardTitle>
          <CardDescription>{copy.modeSectionSubtitle}</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div
            data-testid="mode-card-demo"
            className={`space-y-3 rounded-[var(--radius-base)] border p-5 transition-colors ${
              mode === 'demo'
                ? 'border-[var(--primary-tint-border)] bg-[var(--primary-tint)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-base)] border border-[var(--primary-tint-border)] bg-[var(--primary-tint)] text-[var(--primary)]">
                  <Cpu className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="type-section-title text-[var(--text-primary)]">
                  {copy.demoCardTitle}
                </h3>
              </div>
              {mode === 'demo' && (
                <StatusBadge status="suggestion" label={copy.selectedBadge} showIcon={false} />
              )}
            </div>

            <p className="type-caption leading-relaxed text-[var(--text-secondary)]">
              {copy.demoCardDesc}
            </p>

            <div className="pt-1">
              <Button
                type="button"
                variant={mode === 'demo' ? 'secondary' : 'ghost'}
                size="sm"
                onClick={() => void handleSave('demo')}
                disabled={saving}
                data-testid="activate-demo-mode-btn"
              >
                {copy.selectDemoButton}
              </Button>
            </div>
          </div>

          <div
            data-testid="mode-card-live"
            className={`space-y-3 rounded-[var(--radius-base)] border p-5 transition-colors ${
              mode === 'live'
                ? 'border-[var(--primary-tint-border)] bg-[var(--primary-tint)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-[var(--text-primary)]">
                  <Server className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="type-section-title text-[var(--text-primary)]">
                  {copy.liveCardTitle}
                </h3>
              </div>
              {mode === 'live' && (
                <StatusBadge status="verified" label={copy.selectedBadge} showIcon={false} />
              )}
            </div>

            <p className="type-caption leading-relaxed text-[var(--text-secondary)]">
              {copy.liveCardDesc}
            </p>

            <div className="pt-1">
              <Button
                type="button"
                variant={mode === 'live' ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setMode('live')}
                disabled={saving}
                data-testid="select-live-mode-btn"
              >
                {copy.selectLiveButton}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Main Configuration Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          {mode === 'demo' ? (
            <Card data-testid="demo-mode-panel">
              <CardHeader>
                <CardTitle>{copy.demoPanelTitle}</CardTitle>
                <CardDescription>{copy.demoPanelSubtitle}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-4">
                    <div className="flex items-center gap-2 type-caption font-semibold text-[var(--text-secondary)]">
                      <Bot className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />
                      <span>{copy.demoAiEngineLabel}</span>
                    </div>
                    <div className="type-body font-semibold text-[var(--text-primary)]">
                      {copy.demoAiEngineValue}
                    </div>
                  </div>

                  <div className="space-y-1 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-4">
                    <div className="flex items-center gap-2 type-caption font-semibold text-[var(--text-secondary)]">
                      <Database className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />
                      <span>{copy.demoDatabaseLabel}</span>
                    </div>
                    <div className="type-body font-semibold text-[var(--text-primary)]">
                      {copy.demoDatabaseValue}
                    </div>
                  </div>
                </div>

                <div className="rounded-[var(--radius-base)] border border-[var(--primary-tint-border)] bg-[var(--primary-tint)] p-3.5 type-caption leading-relaxed text-[var(--text-primary)]">
                  {copy.demoCapabilitiesNote}
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card data-testid="live-mode-panel">
              <CardHeader>
                <CardTitle>{copy.livePanelTitle}</CardTitle>
                <CardDescription>{copy.livePanelSubtitle}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="space-y-2">
                  <label className="block type-caption font-semibold text-[var(--text-secondary)]">
                    {copy.liveProviderLabel}
                  </label>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    {(
                      [
                        {
                          id: 'hermes',
                          title: copy.providerHermesTitle,
                          desc: copy.providerHermesDesc,
                        },
                        {
                          id: 'custom_llm',
                          title: copy.providerCustomLlmTitle,
                          desc: copy.providerCustomLlmDesc,
                        },
                        {
                          id: 'gemini',
                          title: copy.providerGeminiTitle,
                          desc: copy.providerGeminiDesc,
                        },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`live-provider-${opt.id}`}
                        onClick={() => setLiveProvider(opt.id)}
                        className={`flex flex-col items-start gap-1 rounded-[var(--radius-base)] border p-3 text-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
                          liveProvider === opt.id
                            ? 'border-[var(--primary-tint-border)] bg-[var(--primary-tint)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-muted)]'
                        }`}
                      >
                        <span className="type-caption font-semibold text-[var(--text-primary)]">
                          {opt.title}
                        </span>
                        <span className="type-caption leading-snug text-[var(--text-muted)]">
                          {opt.desc}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {liveProvider === 'hermes' && (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <FormField id="hermes-base-url" label={copy.hermesBaseUrlLabel}>
                        <Input
                          type="url"
                          value={hermesBaseUrl}
                          onChange={(e) => setHermesBaseUrl(e.target.value)}
                          placeholder={copy.hermesBaseUrlPlaceholder}
                        />
                      </FormField>
                    </div>

                    <FormField id="hermes-runtime-mode" label={copy.hermesRuntimeModeLabel}>
                      <Select
                        value={hermesRuntimeMode}
                        onChange={(e) =>
                          setHermesRuntimeMode(
                            e.target.value === 'stub' ? 'stub' : 'live'
                          )
                        }
                      >
                        <option value="live">{copy.hermesRuntimeLive}</option>
                        <option value="stub">{copy.hermesRuntimeStub}</option>
                      </Select>
                    </FormField>
                  </div>
                )}

                {liveProvider === 'custom_llm' && (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <FormField id="custom-llm-base-url" label={copy.customLlmBaseUrlLabel}>
                        <Input
                          type="url"
                          value={customLlmBaseUrl}
                          onChange={(e) => setCustomLlmBaseUrl(e.target.value)}
                          placeholder={copy.customLlmBaseUrlPlaceholder}
                        />
                      </FormField>
                    </div>

                    <FormField id="custom-llm-model" label={copy.customLlmModelLabel}>
                      <Input
                        type="text"
                        value={customLlmModel}
                        onChange={(e) => setCustomLlmModel(e.target.value)}
                        placeholder={copy.customLlmModelPlaceholder}
                      />
                    </FormField>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-4 border-t border-[var(--border-subtle)] pt-4 sm:grid-cols-2">
                  <FormField id="runtime-timeout-ms" label={copy.requestTimeoutLabel}>
                    <Input
                      type="number"
                      min={2000}
                      max={120000}
                      step={1000}
                      value={requestTimeoutMs}
                      onChange={(e) => setRequestTimeoutMs(e.target.value)}
                      className="tabular-nums"
                    />
                  </FormField>

                  <FormField id="live-database-target" label={copy.databaseTargetLabel}>
                    <Select
                      value={databaseTarget}
                      onChange={(e) =>
                        setDatabaseTarget(
                          e.target.value === 'postgres_external'
                            ? 'postgres_external'
                            : 'local_json'
                        )
                      }
                    >
                      <option value="local_json">{copy.dbLocalJson}</option>
                      <option value="postgres_external">
                        {copy.dbPostgresExternal}
                      </option>
                    </Select>
                  </FormField>
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        <div className="lg:col-span-5">
          <Card data-testid="server-secrets-readiness-panel">
            <CardHeader>
              <div className="flex items-start gap-2.5">
                <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary)]" aria-hidden="true" />
                <div className="space-y-1">
                  <CardTitle>{copy.secretsPanelTitle}</CardTitle>
                  <CardDescription>{copy.secretsPanelNote}</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {payload && (
                <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
                  {[
                    {
                      label: copy.secretGeminiLabel,
                      present: payload.secretsReadiness.hasGeminiApiKey,
                    },
                    {
                      label: copy.secretHermesUrlLabel,
                      present: payload.secretsReadiness.hasHermesEnvUrl,
                    },
                    {
                      label: copy.secretHermesKeyLabel,
                      present: payload.secretsReadiness.hasHermesApiKey,
                    },
                    {
                      label: copy.secretCustomLlmUrlLabel,
                      present: payload.secretsReadiness.hasCustomLlmEnvUrl,
                    },
                    {
                      label: copy.secretCustomLlmKeyLabel,
                      present: payload.secretsReadiness.hasCustomLlmApiKey,
                    },
                    {
                      label: copy.secretDatabaseUrlLabel,
                      present: payload.secretsReadiness.hasDatabaseUrl,
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="flex items-center justify-between gap-2 py-2.5 type-caption"
                    >
                      <span className="font-medium text-[var(--text-secondary)]">
                        {item.label}
                      </span>
                      <StatusBadge
                        status={item.present ? 'verified' : 'unknown'}
                        label={item.present ? copy.secretConfigured : copy.secretMissing}
                      />
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-1 type-caption text-[var(--text-muted)] tabular-nums">
                {payload?.settings.updatedAt
                  ? `${copy.lastUpdatedLabel}: ${new Date(
                      payload.settings.updatedAt
                    ).toLocaleString()}`
                  : copy.neverSavedLabel}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
